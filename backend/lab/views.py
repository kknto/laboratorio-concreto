from pathlib import Path

from django.contrib.auth import authenticate
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, F
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework import decorators, permissions, response, status, viewsets
from rest_framework.exceptions import APIException, AuthenticationFailed, PermissionDenied, ValidationError

from .audit import set_current_user
from .models import (
    AuditLog,
    Calibration,
    Client,
    CompressionTest,
    ConcreteCylinder,
    Document,
    Equipment,
    FieldEquipmentUsage,
    FieldSample,
    FieldSheet,
    FieldSheetSignature,
    FieldSpecimen,
    InventoryItem,
    InventoryMovement,
    NonConformity,
    Project,
    Report,
    RequirementCatalog,
    Sample,
    ServiceRequest,
    Status,
)
from .permissions import (
    ADMIN,
    APPROVER_ROLES,
    CAPTURIST,
    FIELD_TECH,
    LAB_MANAGER,
    LAB_TECH,
    MASTER_DATA_ROLES,
    QUALITY,
    QUALITY_ROLES,
    REVIEWER,
    RolePermission,
    can_approve,
)
from .serializers import (
    AuditLogSerializer,
    CalibrationSerializer,
    ClientSerializer,
    CompressionTestSerializer,
    ConcreteCylinderSerializer,
    CylinderBatchCreateSerializer,
    DocumentSerializer,
    EquipmentSerializer,
    FieldSheetSerializer,
    FieldSheetSignatureSerializer,
    InventoryItemSerializer,
    InventoryMovementSerializer,
    NonConformitySerializer,
    ProjectSerializer,
    ReportSerializer,
    RequirementCatalogSerializer,
    SampleSerializer,
    ServiceRequestSerializer,
)


@decorators.api_view(["GET"])
@decorators.permission_classes([permissions.AllowAny])
def health(request):
    return response.Response({"status": "ok"})


def serialize_user_session(user, token):
    return {
        "token": token.key,
        "username": user.username,
        "groups": list(user.groups.values_list("name", flat=True)),
        "is_superuser": user.is_superuser,
    }


class StorageUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "No fue posible almacenar el documento. Verifica el espacio disponible y reintenta."
    default_code = "storage_unavailable"


@decorators.api_view(["POST"])
@decorators.permission_classes([permissions.AllowAny])
def login(request):
    username = request.data.get("username", "")
    password = request.data.get("password", "")
    user = authenticate(request, username=username, password=password)
    if not user or not user.is_active:
        raise AuthenticationFailed("Usuario o contrasena invalidos.")
    token, _ = Token.objects.get_or_create(user=user)
    return response.Response(serialize_user_session(user, token))


@decorators.api_view(["POST"])
@decorators.permission_classes([permissions.IsAuthenticated])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return response.Response({"detail": "Sesion cerrada."})


class AuditedModelViewSet(viewsets.ModelViewSet):
    permission_classes = [RolePermission]
    write_roles = {ADMIN}

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        set_current_user(request.user if request.user.is_authenticated else None)

    def finalize_response(self, request, response, *args, **kwargs):
        try:
            return super().finalize_response(request, response, *args, **kwargs)
        finally:
            set_current_user(None)


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.select_related("actor")
    serializer_class = AuditLogSerializer
    permission_classes = [RolePermission]
    read_roles = QUALITY_ROLES | {REVIEWER}


class RequirementCatalogViewSet(AuditedModelViewSet):
    queryset = RequirementCatalog.objects.all()
    serializer_class = RequirementCatalogSerializer
    write_roles = {ADMIN, QUALITY}


class DocumentViewSet(AuditedModelViewSet):
    queryset = Document.objects.prefetch_related("requirements")
    serializer_class = DocumentSerializer
    write_roles = QUALITY_ROLES
    role_permissions = {"approve": APPROVER_ROLES}

    @decorators.action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        if not can_approve(request.user):
            raise PermissionDenied("Solo Calidad, Jefe de laboratorio, Revisor o Administrador pueden aprobar.")
        document = self.get_object()
        document.approve(request.user)
        return response.Response(self.get_serializer(document).data)


class ClientViewSet(AuditedModelViewSet):
    queryset = Client.objects.all()
    serializer_class = ClientSerializer
    write_roles = MASTER_DATA_ROLES


class ProjectViewSet(AuditedModelViewSet):
    queryset = Project.objects.select_related("client")
    serializer_class = ProjectSerializer
    write_roles = MASTER_DATA_ROLES


class ServiceRequestViewSet(AuditedModelViewSet):
    queryset = ServiceRequest.objects.select_related("project", "project__client")
    serializer_class = ServiceRequestSerializer
    write_roles = MASTER_DATA_ROLES


class FieldSheetViewSet(AuditedModelViewSet):
    queryset = FieldSheet.objects.select_related(
        "service_request",
        "service_request__project",
        "service_request__project__client",
        "submitted_by",
        "reviewed_by",
        "approved_by",
    ).prefetch_related(
        "field_samples__specimens",
        "equipment_usages__equipment",
        "signatures__user",
    )
    serializer_class = FieldSheetSerializer
    write_roles = {ADMIN, LAB_MANAGER, FIELD_TECH, CAPTURIST}
    role_permissions = {
        "sync": {ADMIN, LAB_MANAGER, FIELD_TECH, CAPTURIST},
        "submit": {ADMIN, LAB_MANAGER, FIELD_TECH, CAPTURIST},
        "review": {ADMIN, LAB_MANAGER, QUALITY, REVIEWER},
        "return_to_draft": {ADMIN, LAB_MANAGER, QUALITY, REVIEWER},
        "approve": APPROVER_ROLES,
        "resident_signature": {ADMIN, LAB_MANAGER, FIELD_TECH},
        "revise": {ADMIN, LAB_MANAGER, FIELD_TECH, CAPTURIST},
        "pdf": {ADMIN, LAB_MANAGER, FIELD_TECH, CAPTURIST, QUALITY, REVIEWER},
    }

    def require_reauthentication(self, request):
        password = request.data.get("password", "")
        if not password or not request.user.check_password(password):
            raise AuthenticationFailed("La firma interna requiere reautenticacion.")

    def perform_destroy(self, instance):
        if instance.is_locked:
            raise ValidationError("La hoja de campo aprobada esta bloqueada.")
        super().perform_destroy(instance)

    @decorators.action(detail=False, methods=["post"])
    def sync(self, request):
        local_uuid = request.data.get("local_uuid")
        if not local_uuid:
            raise ValidationError("local_uuid es obligatorio para sincronizar.")
        instance = FieldSheet.objects.filter(local_uuid=local_uuid).first()
        if instance and instance.is_locked:
            return response.Response(self.get_serializer(instance).data)
        if instance and request.data.get("version") is None:
            return response.Response(self.get_serializer(instance).data)
        if instance:
            try:
                client_version = int(request.data.get("version"))
            except (TypeError, ValueError):
                raise ValidationError("version debe ser un entero.")
            if client_version != instance.version:
                return response.Response(
                    {
                        "detail": "Conflicto de version; los datos del servidor no fueron sobrescritos.",
                        "server_version": instance.version,
                        "server": self.get_serializer(instance).data,
                    },
                    status=status.HTTP_409_CONFLICT,
                )
        serializer = self.get_serializer(instance, data=request.data, partial=bool(instance))
        serializer.is_valid(raise_exception=True)
        field_sheet = serializer.save()
        return response.Response(
            self.get_serializer(field_sheet).data,
            status=status.HTTP_200_OK if instance else status.HTTP_201_CREATED,
        )

    @decorators.action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        self.require_reauthentication(request)
        field_sheet = self.get_object()
        try:
            field_sheet.submit(request.user)
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(field_sheet).data)

    @decorators.action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        self.require_reauthentication(request)
        field_sheet = self.get_object()
        try:
            field_sheet.review(request.user)
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(field_sheet).data)

    @decorators.action(detail=True, methods=["post"], url_path="return")
    def return_to_draft(self, request, pk=None):
        field_sheet = self.get_object()
        try:
            field_sheet.return_to_draft(request.user, request.data.get("reason", "").strip())
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(field_sheet).data)

    @decorators.action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        if not can_approve(request.user):
            raise PermissionDenied("Solo roles aprobadores pueden aprobar hojas de campo.")
        self.require_reauthentication(request)
        field_sheet = self.get_object()
        try:
            with transaction.atomic():
                provision_field_sheet_records(field_sheet)
                field_sheet.approve(request.user)
                relative_path = generate_field_sheet_pdf(field_sheet)
                FieldSheet.objects.filter(pk=field_sheet.pk).update(pdf=relative_path)
                field_sheet.refresh_from_db()
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        except OSError as exc:
            raise StorageUnavailable() from exc
        return response.Response(self.get_serializer(field_sheet).data)

    @decorators.action(detail=True, methods=["post"], url_path="resident-signature")
    def resident_signature(self, request, pk=None):
        field_sheet = self.get_object()
        if field_sheet.is_locked:
            raise ValidationError("La hoja aprobada esta bloqueada.")
        signer_name = request.data.get("signer_name", "").strip()
        signature_data = request.data.get("signature_data", "").strip()
        if not signer_name or not signature_data:
            raise ValidationError("La firma del residente requiere nombre y trazo.")
        signature, _ = FieldSheetSignature.objects.update_or_create(
            field_sheet=field_sheet,
            signature_type=FieldSheetSignature.SignatureType.RESIDENT,
            defaults={
                "signer_name": signer_name,
                "signature_data": signature_data,
                "device_info": request.data.get("device_info", "")[:255],
                "witnessed_by": request.user,
                "signed_at": timezone.now(),
                "signature_hash": "",
            },
        )
        return response.Response(FieldSheetSignatureSerializer(signature).data)

    @decorators.action(detail=True, methods=["post"])
    def revise(self, request, pk=None):
        field_sheet = self.get_object()
        try:
            with transaction.atomic():
                revision = field_sheet.create_revision()
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(revision).data, status=status.HTTP_201_CREATED)

    @decorators.action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        field_sheet = self.get_object()
        root = field_sheet
        while root.supersedes_id:
            root = root.supersedes
        chain = []
        pending = [root]
        while pending:
            current = pending.pop(0)
            chain.append(current)
            pending.extend(current.revisions.order_by("created_at"))
        return response.Response(self.get_serializer(chain, many=True).data)

    @decorators.action(detail=True, methods=["get"])
    def pdf(self, request, pk=None):
        field_sheet = self.get_object()
        try:
            relative_path = generate_field_sheet_pdf(field_sheet)
        except OSError as exc:
            raise StorageUnavailable() from exc
        FieldSheet.objects.filter(pk=field_sheet.pk).update(pdf=relative_path)
        field_sheet.refresh_from_db()
        return response.Response(self.get_serializer(field_sheet).data)


class SampleViewSet(AuditedModelViewSet):
    queryset = Sample.objects.select_related("service_request", "field_sheet")
    serializer_class = SampleSerializer
    write_roles = {ADMIN, LAB_MANAGER, FIELD_TECH, LAB_TECH, CAPTURIST}


class ConcreteCylinderViewSet(AuditedModelViewSet):
    queryset = ConcreteCylinder.objects.select_related(
        "sample", "sample__service_request", "sample__service_request__project", "sample__service_request__project__client"
    )
    serializer_class = ConcreteCylinderSerializer
    write_roles = {ADMIN, LAB_MANAGER, LAB_TECH, CAPTURIST}
    role_permissions = {
        "batch_create": {ADMIN, LAB_MANAGER, FIELD_TECH, LAB_TECH, CAPTURIST},
        "withdraw": {ADMIN, LAB_MANAGER, LAB_TECH},
        "discard": {ADMIN, LAB_MANAGER, LAB_TECH},
    }

    @decorators.action(detail=False, methods=["get"], url_path="due-for-withdrawal")
    def due_for_withdrawal(self, request):
        now = timezone.now()
        due = [
            c
            for c in self.get_queryset().filter(
                state__in=[ConcreteCylinder.CylinderState.CURING, ConcreteCylinder.CylinderState.READY]
            )
            if c.due_at <= now
        ]
        serializer = self.get_serializer(due, many=True)
        return response.Response(serializer.data)

    @decorators.action(detail=False, methods=["get"], url_path="awaiting-test")
    def awaiting_test(self, request):
        cylinders = self.get_queryset().filter(state=ConcreteCylinder.CylinderState.AWAITING_TEST)
        serializer = self.get_serializer(cylinders, many=True)
        return response.Response(serializer.data)

    @decorators.action(detail=False, methods=["post"], url_path="batch-create")
    def batch_create(self, request):
        serializer = CylinderBatchCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cylinders = serializer.save()
        return response.Response(self.get_serializer(cylinders, many=True).data, status=status.HTTP_201_CREATED)

    @decorators.action(detail=True, methods=["post"])
    def withdraw(self, request, pk=None):
        cylinder = self.get_object()
        try:
            cylinder.withdraw(request.data.get("notes", ""))
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(cylinder).data)

    @decorators.action(detail=True, methods=["post"])
    def discard(self, request, pk=None):
        cylinder = self.get_object()
        try:
            cylinder.discard(request.data.get("reason", ""))
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(cylinder).data)


class EquipmentViewSet(AuditedModelViewSet):
    queryset = Equipment.objects.all()
    serializer_class = EquipmentSerializer
    write_roles = QUALITY_ROLES

    @decorators.action(detail=False, methods=["get"], url_path="field-readiness")
    def field_readiness(self, request):
        field_types = {
            Equipment.EquipmentType.SCALE,
            Equipment.EquipmentType.THERMOMETER,
            Equipment.EquipmentType.SLUMP_PLATE,
            Equipment.EquipmentType.SLUMP_CONE,
            Equipment.EquipmentType.TAMPING_ROD,
            Equipment.EquipmentType.SCOOP,
            Equipment.EquipmentType.WHEELBARROW,
            Equipment.EquipmentType.RUBBER_MALLET,
            Equipment.EquipmentType.STRIKE_OFF_BAR,
            Equipment.EquipmentType.TAPE_MEASURE,
            Equipment.EquipmentType.AIR_METER,
            Equipment.EquipmentType.UNIT_WEIGHT_BUCKET,
            Equipment.EquipmentType.STRIKE_OFF_PLATE,
        }
        equipment = list(self.get_queryset().filter(equipment_type__in=field_types).order_by("name", "code"))
        items = []
        for item in equipment:
            calibration_valid = item.has_valid_calibration()
            ready = not item.blocked and calibration_valid and bool(item.serial_number)
            reasons = []
            if item.blocked:
                reasons.append("Bloqueado")
            if not item.serial_number:
                reasons.append("Sin identificacion/serie")
            if not calibration_valid:
                reasons.append("Sin vigencia")
            items.append(
                {
                    "id": item.id,
                    "code": item.code,
                    "name": item.name,
                    "equipment_type": item.equipment_type,
                    "serial_number": item.serial_number,
                    "blocked": item.blocked,
                    "calibration_valid": calibration_valid,
                    "ready": ready,
                    "reasons": reasons,
                }
            )
        return response.Response(
            {
                "total": len(items),
                "ready": sum(1 for item in items if item["ready"]),
                "pending": sum(1 for item in items if not item["ready"]),
                "items": items,
            }
        )


class CalibrationViewSet(AuditedModelViewSet):
    queryset = Calibration.objects.select_related("equipment")
    serializer_class = CalibrationSerializer
    write_roles = QUALITY_ROLES


class CompressionTestViewSet(AuditedModelViewSet):
    queryset = CompressionTest.objects.select_related(
        "cylinder",
        "cylinder__sample",
        "cylinder__sample__service_request",
        "cylinder__sample__service_request__project",
        "cylinder__sample__service_request__project__client",
        "equipment",
    )
    serializer_class = CompressionTestSerializer
    write_roles = {ADMIN, LAB_MANAGER, LAB_TECH}
    role_permissions = {
        "record": {ADMIN, LAB_MANAGER, LAB_TECH},
        "approve": APPROVER_ROLES,
    }

    @decorators.action(detail=False, methods=["post"])
    def record(self, request):
        cylinder_id = request.data.get("cylinder")
        equipment_id = request.data.get("equipment")
        max_load_kn = request.data.get("max_load_kn")
        if not cylinder_id or not equipment_id or not max_load_kn:
            raise ValidationError("Cilindro, equipo y carga maxima son obligatorios.")
        timestamp = timezone.now().strftime("%Y%m%d%H%M%S")
        payload = {
            "code": f"ENS-{cylinder_id}-{timestamp}",
            "cylinder": cylinder_id,
            "equipment": equipment_id,
            "max_load_kn": max_load_kn,
            "fracture_type": request.data.get("fracture_type", ""),
            "status": Status.REVIEW,
        }
        serializer = self.get_serializer(data=payload)
        serializer.is_valid(raise_exception=True)
        try:
            test = serializer.save()
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(test).data, status=status.HTTP_201_CREATED)

    @decorators.action(detail=False, methods=["get"], url_path="pending-review")
    def pending_review(self, request):
        tests = self.get_queryset().filter(status=Status.REVIEW)
        return response.Response(self.get_serializer(tests, many=True).data)

    @decorators.action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        if not can_approve(request.user):
            raise PermissionDenied("Solo roles aprobadores pueden aprobar ensayos.")
        test = self.get_object()
        test.approve(request.user)
        return response.Response(self.get_serializer(test).data)


class InventoryItemViewSet(AuditedModelViewSet):
    queryset = InventoryItem.objects.all()
    serializer_class = InventoryItemSerializer
    write_roles = {ADMIN, LAB_MANAGER, CAPTURIST}


class InventoryMovementViewSet(AuditedModelViewSet):
    queryset = InventoryMovement.objects.select_related("item")
    serializer_class = InventoryMovementSerializer
    write_roles = {ADMIN, LAB_MANAGER, FIELD_TECH, LAB_TECH, CAPTURIST}

    def perform_create(self, serializer):
        try:
            serializer.save()
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)


class ReportViewSet(AuditedModelViewSet):
    queryset = Report.objects.select_related(
        "service_request",
        "service_request__project",
        "service_request__project__client",
        "compression_test",
        "compression_test__cylinder",
    )
    serializer_class = ReportSerializer
    write_roles = APPROVER_ROLES
    role_permissions = {
        "create_and_issue": APPROVER_ROLES,
        "cancel_and_replace": APPROVER_ROLES,
        "issue": APPROVER_ROLES,
        "cancel": APPROVER_ROLES,
    }

    @decorators.action(detail=False, methods=["post"], url_path="create-and-issue")
    def create_and_issue(self, request):
        if not can_approve(request.user):
            raise PermissionDenied("Solo roles aprobadores pueden aprobar ensayos y emitir reportes.")
        test_id = request.data.get("compression_test")
        if not test_id:
            raise ValidationError("El ensayo es obligatorio.")
        try:
            test = CompressionTest.objects.select_related("cylinder__sample__service_request").get(pk=test_id)
        except CompressionTest.DoesNotExist:
            raise ValidationError("El ensayo no existe.")
        if test.status != Status.APPROVED:
            test.approve(request.user)
        service_request = test.cylinder.sample.service_request
        report, _ = Report.objects.get_or_create(
            compression_test=test,
            defaults={
                "code": f"REP-{test.code}",
                "folio": f"INF-{timezone.now():%Y}-{test.id:04d}",
                "service_request": service_request,
                "status": Status.DRAFT,
            },
        )
        if report.status == Status.CANCELED:
            raise ValidationError("El reporte esta cancelado; crea una sustitucion desde el modulo de reportes.")
        relative_path = generate_report_pdf(report)
        report.issue(request.user, relative_path)
        return response.Response(self.get_serializer(report).data, status=status.HTTP_201_CREATED)

    @decorators.action(detail=True, methods=["post"], url_path="cancel-and-replace")
    def cancel_and_replace(self, request, pk=None):
        if not can_approve(request.user):
            raise PermissionDenied("Solo roles aprobadores pueden cancelar y sustituir reportes.")
        reason = request.data.get("reason", "")
        if not reason:
            raise ValidationError("La sustitucion requiere motivo.")
        report = self.get_object()
        if report.status == Status.CANCELED:
            raise ValidationError("El reporte ya esta cancelado.")
        try:
            report.cancel(request.user, reason)
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        replacement = Report.objects.create(
            code=f"{report.code}-S{report.version}",
            folio=f"{report.folio}-S{report.version}",
            service_request=report.service_request,
            compression_test=report.compression_test,
            replaces=report,
            status=Status.DRAFT,
            notes=f"Sustituye a {report.folio}. Motivo: {reason}",
        )
        relative_path = generate_report_pdf(replacement)
        replacement.issue(request.user, relative_path)
        return response.Response(self.get_serializer(replacement).data, status=status.HTTP_201_CREATED)

    @decorators.action(detail=True, methods=["post"])
    def issue(self, request, pk=None):
        if not can_approve(request.user):
            raise PermissionDenied("Solo roles aprobadores pueden emitir reportes.")
        report = self.get_object()
        if report.compression_test.status != Status.APPROVED:
            raise ValidationError("El ensayo debe estar aprobado antes de emitir el reporte.")
        relative_path = generate_report_pdf(report)
        report.issue(request.user, relative_path)
        return response.Response(self.get_serializer(report).data)

    @decorators.action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        if not can_approve(request.user):
            raise PermissionDenied("Solo roles aprobadores pueden cancelar reportes.")
        reason = request.data.get("reason", "")
        report = self.get_object()
        try:
            report.cancel(request.user, reason)
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(report).data)


class NonConformityViewSet(AuditedModelViewSet):
    queryset = NonConformity.objects.select_related("owner")
    serializer_class = NonConformitySerializer
    write_roles = QUALITY_ROLES
    role_permissions = {"close": QUALITY_ROLES}

    @decorators.action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        nonconformity = self.get_object()
        try:
            nonconformity.close()
        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)
        return response.Response(self.get_serializer(nonconformity).data)


@decorators.api_view(["GET"])
@decorators.permission_classes([permissions.IsAuthenticated])
def dashboard(request):
    today = timezone.now()
    due_cylinders = [
        c
        for c in ConcreteCylinder.objects.select_related("sample").filter(
            state__in=[ConcreteCylinder.CylinderState.CURING, ConcreteCylinder.CylinderState.READY]
        )
        if c.due_at <= today
    ]
    data = {
        "clients": Client.objects.count(),
        "active_requests": ServiceRequest.objects.exclude(status__in=[Status.CLOSED, Status.CANCELED]).count(),
        "cylinders_due": len(due_cylinders),
        "cylinders_waiting_test": ConcreteCylinder.objects.filter(
            state=ConcreteCylinder.CylinderState.AWAITING_TEST
        ).count(),
        "tests_pending_review": CompressionTest.objects.exclude(status=Status.APPROVED).count(),
        "reports_issued": Report.objects.filter(status=Status.ISSUED).count(),
        "inventory_alerts": InventoryItem.objects.filter(current_quantity__lte=F("minimum_quantity")).count(),
        "equipment_without_valid_calibration": sum(1 for equipment in Equipment.objects.all() if not equipment.has_valid_calibration()),
        "nonconformities_open": NonConformity.objects.exclude(status=Status.CLOSED).count(),
        "cylinders_by_state": dict(ConcreteCylinder.objects.values_list("state").annotate(total=Count("id"))),
        "recent_audit": AuditLogSerializer(AuditLog.objects.all()[:8], many=True).data,
    }
    return response.Response(data)


@decorators.api_view(["GET"])
@decorators.permission_classes([permissions.IsAuthenticated])
def audit_package(request):
    invalid_equipment = [equipment for equipment in Equipment.objects.all() if not equipment.has_valid_calibration()]
    issued_reports = Report.objects.select_related(
        "service_request",
        "service_request__project",
        "service_request__project__client",
        "compression_test",
        "compression_test__cylinder",
    ).filter(status=Status.ISSUED)
    inventory_below_minimum = InventoryItem.objects.filter(current_quantity__lte=F("minimum_quantity"))
    open_nonconformities = NonConformity.objects.exclude(status=Status.CLOSED)
    approved_documents = Document.objects.filter(status=Status.APPROVED)
    data = {
        "generated_at": timezone.now(),
        "counts": {
            "issued_reports": issued_reports.count(),
            "equipment_without_valid_calibration": len(invalid_equipment),
            "inventory_below_minimum": inventory_below_minimum.count(),
            "open_nonconformities": open_nonconformities.count(),
            "approved_documents": approved_documents.count(),
        },
        "issued_reports": ReportSerializer(issued_reports[:10], many=True).data,
        "equipment_without_valid_calibration": EquipmentSerializer(invalid_equipment[:10], many=True).data,
        "inventory_below_minimum": InventoryItemSerializer(inventory_below_minimum[:10], many=True).data,
        "open_nonconformities": NonConformitySerializer(open_nonconformities[:10], many=True).data,
        "approved_documents": DocumentSerializer(approved_documents[:10], many=True).data,
        "recent_audit": AuditLogSerializer(AuditLog.objects.all()[:10], many=True).data,
    }
    return response.Response(data)


def provision_field_sheet_records(field_sheet):
    for field_sample in field_sheet.field_samples.prefetch_related("specimens"):
        sample_code = f"{field_sheet.code}-M{field_sample.sequence:02d}"
        sample, _ = Sample.objects.get_or_create(
            code=sample_code,
            defaults={
                "service_request": field_sheet.service_request,
                "field_sheet": field_sheet,
                "cast_at": field_sample.sample_prepared_at or field_sheet.sampled_at,
                "concrete_mix": field_sheet.concrete_type,
                "custody_notes": field_sample.observations,
                "status": Status.ACTIVE,
            },
        )
        if sample.service_request_id != field_sheet.service_request_id:
            raise DjangoValidationError("La muestra generada pertenece a otra solicitud.")
        if sample.field_sheet_id not in {None, field_sheet.id}:
            raise DjangoValidationError("La muestra generada ya esta vinculada con otra hoja.")
        if sample.field_sheet_id is None:
            sample.field_sheet = field_sheet
            sample.save(update_fields=["field_sheet", "updated_at"])
        field_sample.sample = sample
        field_sample.collection_status = FieldSample.CollectionStatus.SCHEDULED
        field_sample.save(update_fields=["sample", "collection_status"])

        for specimen in field_sample.specimens.all():
            if not specimen.mold_type.startswith("cylinder_"):
                continue
            diameter, height = (
                ("100.00", "200.00")
                if specimen.mold_type == FieldSpecimen.MoldType.CYLINDER_10X20
                else ("150.00", "300.00")
            )
            cylinder_code = specimen.specimen_identifier[:64]
            cylinder, _ = ConcreteCylinder.objects.get_or_create(
                code=cylinder_code,
                defaults={
                    "sample": sample,
                    "specimen_number": specimen.sequence,
                    "label_code": specimen.specimen_identifier,
                    "target_age_days": specimen.age_days,
                    "target_test_date": specimen.scheduled_test_date,
                    "diameter_mm": diameter,
                    "height_mm": height,
                    "pool_location": "Pendiente de recepcion",
                },
            )
            if cylinder.sample_id != sample.id:
                raise DjangoValidationError(
                    f"El identificador {specimen.specimen_identifier} ya pertenece a otra muestra."
                )
            specimen.cylinder = cylinder
            specimen.save(update_fields=["cylinder"])


def generate_field_sheet_pdf(field_sheet):
    root = Path(settings.MEDIA_ROOT) / "field-sheets"
    root.mkdir(parents=True, exist_ok=True)
    filename = f"{field_sheet.folio or field_sheet.code}.pdf"
    absolute_path = root / filename
    service_request = field_sheet.service_request
    project = service_request.project
    client = project.client
    samples = list(field_sheet.field_samples.prefetch_related("specimens"))
    sample_chunks = [samples[index : index + 8] for index in range(0, len(samples), 8)] or [[]]
    page_count = len(sample_chunks) + 1
    streams = []

    for page_index, chunk in enumerate(sample_chunks, start=1):
        commands = field_pdf_header(field_sheet, page_index, page_count)
        if page_index == 1:
            commands.extend(
                field_pdf_pairs(
                    [
                        ("Cliente", client.name),
                        ("Obra", project.name),
                        ("Fecha de muestreo", timezone.localtime(field_sheet.sampled_at).strftime("%Y-%m-%d %H:%M")),
                        ("Localizacion", field_sheet.location or project.location),
                        ("Procedencia", field_sheet.origin),
                        ("Elemento", field_sheet.concrete_element),
                        ("Revenimiento", f"{field_sheet.slump_cm or '-'} cm"),
                        ("f'c", f"{field_sheet.specified_strength_kg_cm2 or '-'} kg/cm2"),
                        ("Temp. ambiente", f"{field_sheet.temperature_c or '-'} C"),
                        ("Tipo de concreto", field_sheet.concrete_type),
                        ("Concretera", field_sheet.concrete_supplier),
                        ("TMA", f"{field_sheet.max_aggregate_mm or '-'} mm"),
                        ("Cemento", field_sheet.cement),
                    ],
                    508,
                )
            )
            table_y = 374
        else:
            table_y = 520
        commands.extend(field_sample_table(chunk, table_y))
        streams.append("\n".join(commands).encode("latin-1", errors="replace"))

    detail_page_number = page_count
    commands = field_pdf_header(field_sheet, detail_page_number, page_count)
    y = 488
    commands.extend(field_section_title("Equipo utilizado", y))
    y -= 22
    usages = list(field_sheet.equipment_usages.select_related("equipment"))
    for usage in usages:
        commands.extend(
            field_pdf_line(
                f"{usage.equipment_name}: {usage.equipment_identifier or (usage.equipment.code if usage.equipment else '-')} "
                f"{usage.verification_notes}",
                y,
            )
        )
        y -= 14
    if not usages:
        commands.extend(field_pdf_line("Sin equipo registrado", y))
        y -= 14

    y -= 6
    commands.extend(field_section_title("Moldes y programacion de especimenes", y))
    y -= 22
    for sample in samples:
        for specimen in sample.specimens.all():
            commands.extend(
                field_pdf_line(
                    f"{sample.sample_identifier} | {specimen.specimen_identifier} | "
                    f"{specimen.get_mold_type_display()} | ID {specimen.mold_identifier or '-'} | "
                    f"{specimen.age_days} dias | Ensaye {specimen.scheduled_test_date}",
                    y,
                )
            )
            y -= 14
            if y < 250:
                break
        if y < 250:
            break

    commands.extend(field_section_title("Metodos y acreditacion", 226))
    method_y = 204
    for method_chunk in [field_sheet.methods[index : index + 4] for index in range(0, len(field_sheet.methods), 4)]:
        commands.extend(field_pdf_line(" | ".join(method_chunk), method_y, size=7))
        method_y -= 12
    commands.extend(field_pdf_line(field_sheet.accreditation_reference, method_y - 2, size=8, bold=True))
    commands.extend(field_section_title("Observaciones", 158))
    commands.extend(field_pdf_line(field_sheet.general_observations or "Sin observaciones", 136, size=8))

    signatures = {signature.signature_type: signature for signature in field_sheet.signatures.all()}
    signature_y = 94
    for index, signature_type in enumerate(
        [
            FieldSheetSignature.SignatureType.PERFORMED,
            FieldSheetSignature.SignatureType.REVIEWED,
            FieldSheetSignature.SignatureType.AUTHORIZED,
            FieldSheetSignature.SignatureType.RESIDENT,
        ]
    ):
        x = 42 + (index * 184)
        signature = signatures.get(signature_type)
        commands.append(f"0.55 0.55 0.55 RG {x} {signature_y} m {x + 160} {signature_y} l S")
        label = dict(FieldSheetSignature.SignatureType.choices)[signature_type]
        name = signature.signer_name if signature else ""
        commands.append(f"BT /F2 8 Tf 0.1 0.14 0.12 rg {x} {signature_y - 14} Td ({escape_pdf_text(label)}) Tj ET")
        commands.append(f"BT /F1 7 Tf 0.1 0.14 0.12 rg {x} {signature_y - 26} Td ({escape_pdf_text(name)}) Tj ET")
    streams.append("\n".join(commands).encode("latin-1", errors="replace"))

    absolute_path.write_bytes(build_pdf_pages(streams, media_box=(0, 0, 792, 612)))
    return f"field-sheets/{filename}"


def field_pdf_header(field_sheet, page_number, page_count):
    commands = [
        "0.10 0.17 0.14 rg 0 566 792 46 re f",
        "0.92 0.78 0.24 rg 632 574 126 24 re f",
        "BT /F2 14 Tf 1 1 1 rg 34 588 Td (REPORTE DE MUESTREO DE CONCRETO EN OBRA) Tj ET",
        f"BT /F2 8 Tf 0.12 0.12 0.10 rg 640 588 Td ({escape_pdf_text(field_sheet.format_code)}) Tj ET",
        f"BT /F1 7 Tf 1 1 1 rg 34 573 Td ({escape_pdf_text(field_sheet.folio or field_sheet.code)} | Rev. {escape_pdf_text(field_sheet.format_revision)} | Version {field_sheet.version}) Tj ET",
        f"BT /F1 7 Tf 1 1 1 rg 700 573 Td (Pagina {page_number} de {page_count}) Tj ET",
    ]
    if field_sheet.workflow_status != FieldSheet.WorkflowStatus.APPROVED:
        commands.append("BT /F2 18 Tf 0.75 0.12 0.12 rg 250 535 Td (BORRADOR - DOCUMENTO NO CONTROLADO) Tj ET")
    return commands


def field_pdf_pairs(rows, start_y):
    commands = []
    for index, (label, value) in enumerate(rows):
        column = index % 3
        row = index // 3
        x = 34 + (column * 250)
        y = start_y - (row * 25)
        commands.append(f"0.92 0.95 0.93 rg {x} {y - 5} 238 20 re f")
        commands.append(f"BT /F2 7 Tf 0.15 0.22 0.18 rg {x + 5} {y + 2} Td ({escape_pdf_text(label + ':')}) Tj ET")
        commands.append(f"BT /F1 7 Tf 0.08 0.12 0.10 rg {x + 75} {y + 2} Td ({escape_pdf_text(value)}) Tj ET")
    return commands


def field_sample_table(samples, start_y):
    headers = ["No.", "ID / Remision", "Camion / Vol.", "Horarios", "Rev. 1/2", "Temp./Aire", "Moldes"]
    widths = [36, 142, 92, 184, 72, 72, 120]
    commands = [f"0.16 0.24 0.20 rg 34 {start_y} 718 24 re f"]
    x = 34
    for header, width in zip(headers, widths):
        commands.append(f"BT /F2 7 Tf 1 1 1 rg {x + 4} {start_y + 8} Td ({escape_pdf_text(header)}) Tj ET")
        x += width
    y = start_y - 22
    for sample in samples:
        specimen_text = ", ".join(
            f"{specimen.get_mold_type_display().split()[0]} {specimen.age_days}d"
            for specimen in sample.specimens.all()
        )
        values = [
            sample.sample_number,
            f"{sample.sample_identifier} / {sample.delivery_note}",
            f"{sample.truck} / {sample.volume_m3 or '-'}",
            " ".join(
                [
                    format_field_time(sample.plant_departure_at),
                    format_field_time(sample.site_arrival_at),
                    format_field_time(sample.discharge_start_at),
                    format_field_time(sample.discharge_end_at),
                ]
            ),
            f"{sample.obtained_slump_1_cm or '-'} / {sample.obtained_slump_2_cm or '-'}",
            f"{sample.concrete_temperature_c or '-'} / {sample.air_content_percent or '-'}",
            specimen_text or "-",
        ]
        x = 34
        commands.append(f"0.86 0.86 0.86 RG 34 {y - 4} m 752 {y - 4} l S")
        for value, width in zip(values, widths):
            commands.append(f"BT /F1 6 Tf 0.08 0.12 0.10 rg {x + 3} {y + 5} Td ({escape_pdf_text(value)}) Tj ET")
            x += width
        y -= 30
    return commands


def format_field_time(value):
    return timezone.localtime(value).strftime("%H:%M") if value else "-"


def field_section_title(title, y):
    return [
        f"0.88 0.93 0.90 rg 34 {y - 3} 718 20 re f",
        f"BT /F2 9 Tf 0.10 0.16 0.13 rg 40 {y + 3} Td ({escape_pdf_text(title)}) Tj ET",
    ]


def field_pdf_line(value, y, size=7, bold=False):
    font = "F2" if bold else "F1"
    return [f"BT /{font} {size} Tf 0.08 0.12 0.10 rg 42 {y} Td ({escape_pdf_text(value)}) Tj ET"]


def generate_report_pdf(report):
    root = Path(settings.GENERATED_REPORTS_ROOT)
    root.mkdir(parents=True, exist_ok=True)
    filename = f"{report.folio}.pdf"
    absolute_path = root / filename
    test = report.compression_test
    cylinder = test.cylinder
    sample = cylinder.sample
    service_request = report.service_request
    project = service_request.project
    client = project.client
    tested_at = timezone.localtime(test.tested_at)
    issued_at = timezone.localtime(report.issued_at or timezone.now())
    calibration = (
        test.equipment.calibrations.filter(valid_from__lte=tested_at.date(), valid_until__gte=tested_at.date())
        .order_by("-valid_until")
        .first()
    )
    sections = [
        (
            "Datos del cliente y obra",
            [
                ("Cliente", client.name),
                ("Contacto", client.contact_name or "No registrado"),
                ("Obra", project.name),
                ("Ubicacion", project.location or "No registrada"),
                ("Contrato", project.contract_number or "No registrado"),
                ("Solicitud", service_request.code),
            ],
        ),
        (
            "Identificacion de muestra",
            [
                ("Muestra", sample.code),
                ("Mezcla", sample.concrete_mix or "No registrada"),
                ("Fecha de colado", timezone.localtime(sample.cast_at).strftime("%Y-%m-%d %H:%M")),
                ("Fecha de recepcion", timezone.localtime(sample.received_at).strftime("%Y-%m-%d %H:%M")),
                ("Cilindro", cylinder.label_code or cylinder.code),
                ("Edad de ensayo", f"{cylinder.age_days} dias"),
            ],
        ),
        (
            "Resultado tecnico",
            [
                ("Metodo", "Compresion de cilindros de concreto"),
                ("Fecha de ensayo", tested_at.strftime("%Y-%m-%d %H:%M")),
                ("Diametro", f"{cylinder.diameter_mm} mm"),
                ("Altura", f"{cylinder.height_mm} mm"),
                ("Carga maxima", f"{test.max_load_kn} kN"),
                ("Resistencia", f"{test.strength_mpa} MPa"),
                ("Tipo de falla", test.fracture_type or "No registrado"),
            ],
        ),
        (
            "Trazabilidad metrologica",
            [
                ("Equipo", f"{test.equipment.code} - {test.equipment.name}"),
                ("Serie", test.equipment.serial_number or "No registrada"),
                ("Certificado", calibration.certificate_number if calibration else "Sin certificado vigente registrado"),
                ("Proveedor", calibration.provider if calibration else "Sin proveedor registrado"),
                ("Vigencia", f"{calibration.valid_from} a {calibration.valid_until}" if calibration else "No disponible"),
            ],
        ),
        (
            "Control del informe",
            [
                ("Folio", report.folio),
                ("Version", str(report.version)),
                ("Estado", report.get_status_display()),
                ("Emitido", issued_at.strftime("%Y-%m-%d %H:%M")),
                ("Aprobado por", report.approved_by.username if report.approved_by else "No registrado"),
                ("Reporte sustituido", report.replaces.folio if report.replaces else "No aplica"),
            ],
        ),
    ]
    footer = [
        "Documento controlado. Los datos fuente permanecen trazables en la base de datos del laboratorio.",
        "La reproduccion parcial de este informe requiere autorizacion del laboratorio emisor.",
        "La incertidumbre y criterios de decision se reportaran cuando el metodo, cliente o sistema de calidad lo requiera.",
    ]
    absolute_path.write_bytes(
        build_report_pdf(
            title="Informe de ensayo de compresion de concreto",
            subtitle=f"{report.folio} | {client.name} | {project.name}",
            sections=sections,
            footer=footer,
        )
    )
    return f"reports/{filename}"


def build_report_pdf(title, subtitle, sections, footer):
    commands = [
        "0.12 0.18 0.15 rg 0 742 612 50 re f",
        "0.95 0.78 0.24 rg 42 754 34 26 re f",
        f"BT /F2 16 Tf 1 1 1 rg 90 766 Td ({escape_pdf_text(title)}) Tj ET",
        f"BT /F1 8 Tf 1 1 1 rg 90 750 Td ({escape_pdf_text(subtitle)}) Tj ET",
    ]
    y = 710
    for title, rows in sections:
        commands.extend(draw_section(title, rows, y))
        y -= 24 + (len(rows) * 16) + 12
    commands.extend(
        [
            "0.8 0.8 0.8 RG 72 108 m 238 108 l S",
            "0.8 0.8 0.8 RG 374 108 m 540 108 l S",
            "BT /F1 8 Tf 0.25 0.32 0.28 rg 105 94 Td (Reviso tecnicamente) Tj ET",
            "BT /F1 8 Tf 0.25 0.32 0.28 rg 415 94 Td (Aprobo y emitio) Tj ET",
        ]
    )
    footer_y = 62
    for line in footer:
        commands.append(f"BT /F1 7 Tf 0.35 0.42 0.38 rg 42 {footer_y} Td ({escape_pdf_text(line)}) Tj ET")
        footer_y -= 10
    stream = "\n".join(commands).encode("latin-1", errors="replace")
    return build_pdf_document(stream)


def draw_section(title, rows, y):
    commands = [
        f"0.92 0.95 0.93 rg 42 {y - 2} 528 20 re f",
        f"BT /F2 10 Tf 0.1 0.16 0.13 rg 52 {y + 4} Td ({escape_pdf_text(title)}) Tj ET",
    ]
    row_y = y - 20
    for label, value in rows:
        commands.extend(
            [
                f"BT /F2 8 Tf 0.20 0.28 0.24 rg 52 {row_y} Td ({escape_pdf_text(label + ':')}) Tj ET",
                f"BT /F1 8 Tf 0.08 0.12 0.10 rg 170 {row_y} Td ({escape_pdf_text(value)}) Tj ET",
            ]
        )
        row_y -= 16
    return commands


def build_pdf_document(stream):
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
    ]
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{number} 0 obj\n".encode())
        pdf.extend(obj)
        pdf.extend(b"\nendobj\n")
    xref = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets:
        pdf.extend(f"{offset:010d} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(pdf)


def build_pdf_pages(streams, media_box=(0, 0, 612, 792)):
    page_count = len(streams)
    first_page_object = 3
    font_regular_object = first_page_object + page_count
    font_bold_object = font_regular_object + 1
    first_stream_object = font_bold_object + 1
    page_refs = " ".join(f"{first_page_object + index} 0 R" for index in range(page_count))
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        f"<< /Type /Pages /Kids [{page_refs}] /Count {page_count} >>".encode(),
    ]
    media = " ".join(str(value) for value in media_box)
    for index in range(page_count):
        stream_object = first_stream_object + index
        objects.append(
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [{media}] "
                f"/Resources << /Font << /F1 {font_regular_object} 0 R /F2 {font_bold_object} 0 R >> >> "
                f"/Contents {stream_object} 0 R >>"
            ).encode()
        )
    objects.extend(
        [
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
        ]
    )
    objects.extend(
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream"
        for stream in streams
    )
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{number} 0 obj\n".encode())
        pdf.extend(obj)
        pdf.extend(b"\nendobj\n")
    xref = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets:
        pdf.extend(f"{offset:010d} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(pdf)


def escape_pdf_text(value):
    return str(value).replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")[:115]
