from datetime import datetime, time
from decimal import Decimal, ROUND_HALF_UP
import hashlib
from math import pi
import uuid

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from .audit import get_current_user


User = get_user_model()

FIELD_METHODS = [
    "NMX-C-161-ONNCCE-2013",
    "NMX-C-156-ONNCCE-2010",
    "NMX-C-159-ONNCCE-2016",
    "NMX-C-109-ONNCCE-2013",
    "NMX-C-083-ONNCCE-2014",
    "NMX-C-157-ONNCCE-2006",
    "NMX-C-162-ONNCCE-2014",
    "NMX-C-435-ONNCCE-2010",
]


def default_field_methods():
    return FIELD_METHODS.copy()


class Status(models.TextChoices):
    DRAFT = "draft", "Borrador"
    ACTIVE = "active", "Activo"
    REVIEW = "review", "En revision"
    APPROVED = "approved", "Aprobado"
    ISSUED = "issued", "Emitido"
    CANCELED = "canceled", "Cancelado"
    CLOSED = "closed", "Cerrado"


class AuditLog(models.Model):
    class Action(models.TextChoices):
        CREATE = "create", "Creacion"
        UPDATE = "update", "Actualizacion"
        DELETE = "delete", "Eliminacion"
        ISSUE = "issue", "Emision"
        APPROVE = "approve", "Aprobacion"
        CANCEL = "cancel", "Cancelacion"
        WITHDRAW = "withdraw", "Retiro"
        DISCARD = "discard", "Descarte"

    actor = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=20, choices=Action.choices)
    object_type = models.CharField(max_length=120)
    object_id = models.CharField(max_length=64)
    summary = models.CharField(max_length=255)
    changes = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.action} {self.object_type} {self.object_id}"


class AuditedModel(models.Model):
    code = models.CharField(max_length=64, unique=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    version = models.PositiveIntegerField(default=1)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        User, null=True, blank=True, related_name="%(class)s_created", on_delete=models.SET_NULL
    )
    updated_by = models.ForeignKey(
        User, null=True, blank=True, related_name="%(class)s_updated", on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["code"]

    def save(self, *args, **kwargs):
        user = get_current_user()
        if user and not self.pk:
            self.created_by = user
        if user:
            self.updated_by = user
        super().save(*args, **kwargs)


class RequirementCatalog(AuditedModel):
    clause = models.CharField(max_length=64)
    title = models.CharField(max_length=255)
    source = models.CharField(max_length=255, default="ISO/IEC 17025:2017 / EMA")
    evidence_hint = models.TextField(blank=True)

    class Meta(AuditedModel.Meta):
        verbose_name = "requisito EMA/ISO"

    def __str__(self):
        return f"{self.clause} - {self.title}"


class Document(AuditedModel):
    class DocumentType(models.TextChoices):
        PROCEDURE = "procedure", "Procedimiento"
        FORMAT = "format", "Formato"
        METHOD = "method", "Metodo de ensayo"
        POLICY = "policy", "Politica"

    title = models.CharField(max_length=255)
    document_type = models.CharField(max_length=30, choices=DocumentType.choices)
    revision = models.CharField(max_length=30, default="0")
    effective_date = models.DateField(null=True, blank=True)
    file = models.FileField(upload_to="documents/", blank=True)
    approved_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    approved_at = models.DateTimeField(null=True, blank=True)
    requirements = models.ManyToManyField(RequirementCatalog, blank=True)

    def approve(self, user):
        self.status = Status.APPROVED
        self.approved_by = user
        self.approved_at = timezone.now()
        self.version += 1
        self.save()
        write_audit(self, AuditLog.Action.APPROVE, "Documento aprobado")

    def __str__(self):
        return f"{self.code} {self.title}"


class Client(AuditedModel):
    name = models.CharField(max_length=255)
    tax_id = models.CharField(max_length=40, blank=True)
    contact_name = models.CharField(max_length=120, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)

    def __str__(self):
        return self.name


class Project(AuditedModel):
    client = models.ForeignKey(Client, related_name="projects", on_delete=models.PROTECT)
    name = models.CharField(max_length=255)
    location = models.CharField(max_length=255, blank=True)
    contract_number = models.CharField(max_length=80, blank=True)

    def __str__(self):
        return f"{self.client.name} - {self.name}"


class ServiceRequest(AuditedModel):
    project = models.ForeignKey(Project, related_name="service_requests", on_delete=models.PROTECT)
    requested_by = models.CharField(max_length=120)
    requested_at = models.DateTimeField(default=timezone.now)
    service_description = models.CharField(max_length=255, default="Ensayo de cilindros a compresion")

    def __str__(self):
        return self.code


class FieldSheet(AuditedModel):
    class WorkflowStatus(models.TextChoices):
        DRAFT = "draft", "Borrador"
        SUBMITTED = "submitted", "Enviada"
        REVIEWED = "reviewed", "Revisada"
        APPROVED = "approved", "Aprobada"

    service_request = models.ForeignKey(ServiceRequest, related_name="field_sheets", on_delete=models.PROTECT)
    supersedes = models.ForeignKey(
        "self", null=True, blank=True, related_name="revisions", on_delete=models.PROTECT
    )
    local_uuid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    folio = models.CharField(max_length=80, unique=True, null=True, blank=True)
    workflow_status = models.CharField(
        max_length=20, choices=WorkflowStatus.choices, default=WorkflowStatus.DRAFT
    )
    legacy_format = models.BooleanField(default=False)
    format_code = models.CharField(max_length=40, default="MC-LBS-CC-MO-04-DIG")
    format_revision = models.CharField(max_length=20, default="0")
    format_effective_date = models.DateField(null=True, blank=True)
    methods = models.JSONField(default=default_field_methods, blank=True)
    accreditation_reference = models.CharField(
        max_length=160, default="Acreditacion EMA No. C-1861-357/24", blank=True
    )
    sampled_at = models.DateTimeField()
    sampler = models.CharField(max_length=120)
    concrete_element = models.CharField(max_length=255)
    slump_cm = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    temperature_c = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    location = models.CharField(max_length=255, blank=True)
    origin = models.CharField(max_length=160, blank=True)
    specified_strength_kg_cm2 = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    concrete_type = models.CharField(max_length=120, blank=True)
    concrete_supplier = models.CharField(max_length=160, blank=True)
    max_aggregate_mm = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    cement = models.CharField(max_length=120, blank=True)
    resident_name = models.CharField(max_length=160, blank=True)
    general_observations = models.TextField(blank=True)
    source_device = models.CharField(max_length=255, blank=True)
    return_reason = models.TextField(blank=True)
    submitted_by = models.ForeignKey(
        User, null=True, blank=True, related_name="submitted_field_sheets", on_delete=models.SET_NULL
    )
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        User, null=True, blank=True, related_name="reviewed_field_sheets", on_delete=models.SET_NULL
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        User, null=True, blank=True, related_name="approved_field_sheets", on_delete=models.SET_NULL
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    pdf = models.FileField(upload_to="field-sheets/", blank=True)
    content_hash = models.CharField(max_length=64, blank=True)
    evidence = models.FileField(upload_to="field-evidence/", blank=True)

    @property
    def is_locked(self):
        return self.workflow_status == self.WorkflowStatus.APPROVED

    def calculate_content_hash(self):
        rows = [
            str(self.local_uuid),
            self.code,
            str(self.version),
            self.service_request.code,
            self.sampled_at.isoformat(),
            self.sampler,
            self.concrete_element,
            self.location,
            self.origin,
            str(self.slump_cm),
            str(self.temperature_c),
            str(self.specified_strength_kg_cm2),
            self.concrete_type,
            self.concrete_supplier,
            str(self.max_aggregate_mm),
            self.cement,
            self.resident_name,
            self.general_observations,
            "|".join(self.methods),
            self.accreditation_reference,
        ]
        rows.extend(
            "|".join(
                str(value)
                for value in (
                    item.sequence,
                    item.sample_number,
                    item.sample_identifier,
                    item.delivery_note,
                    item.truck,
                    item.volume_m3,
                    item.plant_departure_at,
                    item.site_arrival_at,
                    item.discharge_start_at,
                    item.discharge_end_at,
                    item.sample_prepared_at,
                    item.obtained_slump_1_cm,
                    item.obtained_slump_2_cm,
                    item.concrete_temperature_c,
                    item.air_content_percent,
                    item.location,
                    item.observations,
                )
            )
            for item in self.field_samples.order_by("sequence")
        )
        rows.extend(
            f"{item.field_sample_id}|{item.sequence}|{item.mold_type}|{item.age_days}|{item.scheduled_test_date}"
            for item in FieldSpecimen.objects.filter(field_sample__field_sheet=self).order_by(
                "field_sample__sequence", "sequence"
            )
        )
        return hashlib.sha256("\n".join(rows).encode("utf-8")).hexdigest()

    def validate_for_submission(self):
        required = {
            "localizacion": self.location,
            "procedencia": self.origin,
            "revenimiento especificado": self.slump_cm,
            "f'c": self.specified_strength_kg_cm2,
            "tipo de concreto": self.concrete_type,
            "concretera": self.concrete_supplier,
            "TMA": self.max_aggregate_mm,
            "cemento": self.cement,
            "laboratorista": self.sampler,
            "residente de obra": self.resident_name,
        }
        missing = [label for label, value in required.items() if value in {None, ""}]
        if missing:
            raise ValidationError(f"Faltan campos obligatorios: {', '.join(missing)}.")
        if not self.methods:
            raise ValidationError("La hoja requiere los metodos de prueba aplicables.")
        for field_sample in self.field_samples.prefetch_related("specimens"):
            sample_required = {
                "numero": field_sample.sample_number,
                "ID": field_sample.sample_identifier,
                "remision": field_sample.delivery_note,
                "camion": field_sample.truck,
                "volumen": field_sample.volume_m3,
                "ubicacion": field_sample.location,
            }
            sample_missing = [label for label, value in sample_required.items() if value in {None, ""}]
            if sample_missing:
                raise ValidationError(
                    f"La muestra {field_sample.sequence} requiere: {', '.join(sample_missing)}."
                )

    def ensure_editable(self):
        if self.is_locked:
            raise ValidationError("La hoja de campo aprobada esta bloqueada.")

    def submit(self, user):
        self.ensure_editable()
        if self.workflow_status != self.WorkflowStatus.DRAFT:
            raise ValidationError("Solo una hoja en borrador puede enviarse.")
        if not self.field_samples.exists():
            raise ValidationError("La hoja requiere al menos una muestra.")
        self.validate_for_submission()
        for field_sample in self.field_samples.prefetch_related("specimens"):
            specimen_count = field_sample.specimens.count()
            if specimen_count < 1 or specimen_count > 6:
                raise ValidationError("Cada muestra debe tener entre 1 y 6 especimenes.")
            for specimen in field_sample.specimens.all():
                specimen.full_clean()
        for usage in self.equipment_usages.select_related("equipment"):
            usage.full_clean()
        if not self.folio:
            self.folio = f"HC-{timezone.localdate():%Y}-{self.pk:05d}"
        self.workflow_status = self.WorkflowStatus.SUBMITTED
        self.status = Status.REVIEW
        self.submitted_by = user
        self.submitted_at = timezone.now()
        self.return_reason = ""
        self.save()
        FieldSheetSignature.objects.get_or_create(
            field_sheet=self,
            signature_type=FieldSheetSignature.SignatureType.PERFORMED,
            defaults={
                "user": user,
                "signer_name": user.get_full_name() or user.username,
                "device_info": self.source_device,
            },
        )
        write_audit(self, AuditLog.Action.UPDATE, f"Hoja de campo enviada {self.folio}")

    def review(self, user):
        if self.workflow_status != self.WorkflowStatus.SUBMITTED:
            raise ValidationError("Solo una hoja enviada puede revisarse.")
        self.workflow_status = self.WorkflowStatus.REVIEWED
        self.reviewed_by = user
        self.reviewed_at = timezone.now()
        self.return_reason = ""
        self.save()
        FieldSheetSignature.objects.update_or_create(
            field_sheet=self,
            signature_type=FieldSheetSignature.SignatureType.REVIEWED,
            defaults={
                "user": user,
                "signer_name": user.get_full_name() or user.username,
                "signed_at": timezone.now(),
                "signature_hash": "",
                "device_info": self.source_device,
            },
        )
        write_audit(self, AuditLog.Action.APPROVE, f"Hoja de campo revisada {self.folio or self.code}")

    def return_to_draft(self, user, reason):
        if self.is_locked:
            raise ValidationError("Una hoja aprobada no puede devolverse.")
        if self.workflow_status not in {self.WorkflowStatus.SUBMITTED, self.WorkflowStatus.REVIEWED}:
            raise ValidationError("Solo una hoja enviada o revisada puede devolverse.")
        if not reason:
            raise ValidationError("La devolucion requiere motivo.")
        self.workflow_status = self.WorkflowStatus.DRAFT
        self.status = Status.DRAFT
        self.return_reason = reason
        self.reviewed_by = None
        self.reviewed_at = None
        self.save()
        write_audit(self, AuditLog.Action.UPDATE, f"Hoja de campo devuelta: {reason}")

    def approve(self, user):
        if self.workflow_status != self.WorkflowStatus.REVIEWED:
            raise ValidationError("Solo una hoja revisada puede aprobarse.")
        self.workflow_status = self.WorkflowStatus.APPROVED
        self.status = Status.APPROVED
        self.approved_by = user
        self.approved_at = timezone.now()
        self.content_hash = self.calculate_content_hash()
        self.save()
        FieldSheetSignature.objects.update_or_create(
            field_sheet=self,
            signature_type=FieldSheetSignature.SignatureType.AUTHORIZED,
            defaults={
                "user": user,
                "signer_name": user.get_full_name() or user.username,
                "signed_at": timezone.now(),
                "signature_hash": "",
                "device_info": self.source_device,
            },
        )
        write_audit(self, AuditLog.Action.APPROVE, f"Hoja de campo aprobada {self.folio or self.code}")

    def create_revision(self):
        if not self.is_locked:
            raise ValidationError("Solo una hoja aprobada puede generar una nueva version.")
        revision_number = self.revisions.count() + 2
        revision = FieldSheet.objects.create(
            code=f"{self.code}-V{revision_number}",
            service_request=self.service_request,
            supersedes=self,
            legacy_format=False,
            format_code=self.format_code,
            format_revision=str(revision_number),
            format_effective_date=self.format_effective_date,
            methods=self.methods,
            accreditation_reference=self.accreditation_reference,
            sampled_at=self.sampled_at,
            sampler=self.sampler,
            concrete_element=self.concrete_element,
            slump_cm=self.slump_cm,
            temperature_c=self.temperature_c,
            location=self.location,
            origin=self.origin,
            specified_strength_kg_cm2=self.specified_strength_kg_cm2,
            concrete_type=self.concrete_type,
            concrete_supplier=self.concrete_supplier,
            max_aggregate_mm=self.max_aggregate_mm,
            cement=self.cement,
            resident_name=self.resident_name,
            general_observations=self.general_observations,
            source_device=self.source_device,
            notes=f"Nueva version de {self.folio or self.code}",
            status=Status.DRAFT,
        )
        for source_sample in self.field_samples.prefetch_related("specimens"):
            source_sample.pk = None
            source_sample.field_sheet = revision
            source_sample.sample = None
            source_specimens = list(
                FieldSpecimen.objects.filter(field_sample__field_sheet=self, field_sample__sequence=source_sample.sequence)
            )
            source_sample.save()
            for source_specimen in source_specimens:
                source_specimen.pk = None
                source_specimen.field_sample = source_sample
                source_specimen.cylinder = None
                source_specimen.save()
        for usage in self.equipment_usages.all():
            usage.pk = None
            usage.field_sheet = revision
            usage.save()
        return revision

    def __str__(self):
        return self.folio or self.code


class FieldSample(models.Model):
    class CollectionStatus(models.TextChoices):
        PENDING = "pending", "Pendiente"
        SCHEDULED = "scheduled", "Programada"
        COLLECTED = "collected", "Recolectada"
        RECEIVED = "received", "Recibida"
        CANCELED = "canceled", "Cancelada"

    field_sheet = models.ForeignKey(FieldSheet, related_name="field_samples", on_delete=models.CASCADE)
    sample = models.OneToOneField(
        "Sample", related_name="field_sample_record", null=True, blank=True, on_delete=models.SET_NULL
    )
    sequence = models.PositiveSmallIntegerField()
    sample_number = models.CharField(max_length=40)
    sample_identifier = models.CharField(max_length=64)
    delivery_note = models.CharField(max_length=80, blank=True)
    truck = models.CharField(max_length=80, blank=True)
    volume_m3 = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    specified_strength_kg_cm2 = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    plant_departure_at = models.DateTimeField(null=True, blank=True)
    site_arrival_at = models.DateTimeField(null=True, blank=True)
    discharge_start_at = models.DateTimeField(null=True, blank=True)
    discharge_end_at = models.DateTimeField(null=True, blank=True)
    sample_prepared_at = models.DateTimeField(null=True, blank=True)
    obtained_slump_1_cm = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    obtained_slump_2_cm = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    concrete_temperature_c = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    air_content_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    location = models.CharField(max_length=255, blank=True)
    observations = models.TextField(blank=True)
    collection_status = models.CharField(
        max_length=20, choices=CollectionStatus.choices, default=CollectionStatus.PENDING
    )

    class Meta:
        ordering = ["sequence"]
        constraints = [
            models.UniqueConstraint(fields=["field_sheet", "sequence"], name="unique_field_sample_sequence"),
            models.UniqueConstraint(
                fields=["field_sheet", "sample_identifier"], name="unique_field_sample_identifier"
            ),
        ]

    def __str__(self):
        return f"{self.field_sheet.code} - {self.sample_identifier}"


class FieldEquipmentUsage(models.Model):
    field_sheet = models.ForeignKey(FieldSheet, related_name="equipment_usages", on_delete=models.CASCADE)
    equipment = models.ForeignKey(
        "Equipment", related_name="field_usages", null=True, blank=True, on_delete=models.PROTECT
    )
    equipment_name = models.CharField(max_length=120)
    equipment_identifier = models.CharField(max_length=80, blank=True)
    used = models.BooleanField(default=True)
    verification_notes = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["equipment_name"]

    def clean(self):
        if self.used and self.equipment:
            if self.equipment.blocked:
                raise ValidationError(f"El equipo {self.equipment.code} esta bloqueado.")
            if not self.equipment.has_valid_calibration(self.field_sheet.sampled_at.date()):
                raise ValidationError(f"El equipo {self.equipment.code} no tiene calibracion vigente.")

    def __str__(self):
        return f"{self.field_sheet.code} - {self.equipment_name}"


class FieldSpecimen(models.Model):
    class MoldType(models.TextChoices):
        CYLINDER_15X30 = "cylinder_15x30", "Cilindro 15x30 cm"
        CYLINDER_10X20 = "cylinder_10x20", "Cilindro 10x20 cm"
        BEAM_50X15X15 = "beam_50x15x15", "Viga 50x15x15 cm"

    field_sample = models.ForeignKey(FieldSample, related_name="specimens", on_delete=models.CASCADE)
    cylinder = models.OneToOneField(
        "ConcreteCylinder", related_name="field_specimen", null=True, blank=True, on_delete=models.SET_NULL
    )
    sequence = models.PositiveSmallIntegerField()
    specimen_identifier = models.CharField(max_length=96)
    mold_type = models.CharField(max_length=30, choices=MoldType.choices)
    mold_identifier = models.CharField(max_length=80, blank=True)
    age_days = models.PositiveIntegerField()
    scheduled_test_date = models.DateField()
    date_override_reason = models.TextField(blank=True)

    class Meta:
        ordering = ["sequence"]
        constraints = [
            models.UniqueConstraint(fields=["field_sample", "sequence"], name="unique_field_specimen_sequence"),
            models.CheckConstraint(
                condition=models.Q(sequence__gte=1, sequence__lte=6),
                name="field_specimen_sequence_1_to_6",
            ),
        ]

    def expected_test_date(self):
        sampled_at = self.field_sample.field_sheet.sampled_at
        if timezone.is_aware(sampled_at):
            sampled_at = timezone.localtime(sampled_at)
        return sampled_at.date() + timezone.timedelta(days=self.age_days)

    def clean(self):
        if self.sequence < 1 or self.sequence > 6:
            raise ValidationError("Cada muestra admite entre 1 y 6 especimenes.")
        if self.scheduled_test_date != self.expected_test_date() and not self.date_override_reason:
            raise ValidationError("El ajuste de fecha de ensayo requiere motivo.")

    def __str__(self):
        return self.specimen_identifier


class FieldSheetSignature(models.Model):
    class SignatureType(models.TextChoices):
        PERFORMED = "performed", "Realiza"
        REVIEWED = "reviewed", "Revisa"
        AUTHORIZED = "authorized", "Autoriza"
        RESIDENT = "resident", "Residente de obra"

    field_sheet = models.ForeignKey(FieldSheet, related_name="signatures", on_delete=models.CASCADE)
    signature_type = models.CharField(max_length=20, choices=SignatureType.choices)
    user = models.ForeignKey(User, null=True, blank=True, related_name="field_sheet_signatures", on_delete=models.SET_NULL)
    signer_name = models.CharField(max_length=160)
    signed_at = models.DateTimeField(default=timezone.now)
    signature_hash = models.CharField(max_length=64)
    signature_data = models.TextField(blank=True)
    device_info = models.CharField(max_length=255, blank=True)
    witnessed_by = models.ForeignKey(
        User, null=True, blank=True, related_name="witnessed_field_signatures", on_delete=models.SET_NULL
    )

    class Meta:
        ordering = ["signed_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["field_sheet", "signature_type"], name="unique_field_sheet_signature_type"
            )
        ]

    def save(self, *args, **kwargs):
        if not self.signature_hash:
            raw = "|".join(
                [
                    str(self.field_sheet.local_uuid),
                    self.signature_type,
                    self.signer_name,
                    self.signed_at.isoformat(),
                    self.signature_data,
                ]
            )
            self.signature_hash = hashlib.sha256(raw.encode("utf-8")).hexdigest()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.field_sheet.code} - {self.get_signature_type_display()}"


class Sample(AuditedModel):
    service_request = models.ForeignKey(ServiceRequest, related_name="samples", on_delete=models.PROTECT)
    field_sheet = models.ForeignKey(FieldSheet, null=True, blank=True, on_delete=models.SET_NULL)
    received_at = models.DateTimeField(default=timezone.now)
    cast_at = models.DateTimeField()
    concrete_mix = models.CharField(max_length=120, blank=True)
    custody_notes = models.TextField(blank=True)

    def __str__(self):
        return self.code


class ConcreteCylinder(AuditedModel):
    class CylinderState(models.TextChoices):
        CURING = "curing", "En curado"
        READY = "ready", "Listo para retiro"
        WITHDRAWN = "withdrawn", "Retirado"
        AWAITING_TEST = "awaiting_test", "En espera de ruptura"
        TESTED = "tested", "Ensayado"
        DISCARDED = "discarded", "Descartado"

    sample = models.ForeignKey(Sample, related_name="cylinders", on_delete=models.PROTECT)
    specimen_number = models.PositiveIntegerField(default=1)
    label_code = models.CharField(max_length=96, blank=True, db_index=True)
    target_age_days = models.PositiveIntegerField(default=28)
    target_test_date = models.DateField(null=True, blank=True)
    diameter_mm = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("150.00"))
    height_mm = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("300.00"))
    pool_location = models.CharField(max_length=80)
    state = models.CharField(max_length=20, choices=CylinderState.choices, default=CylinderState.CURING)
    withdrawn_at = models.DateTimeField(null=True, blank=True)
    withdrawal_notes = models.TextField(blank=True)
    discarded_at = models.DateTimeField(null=True, blank=True)
    discard_reason = models.TextField(blank=True)

    @property
    def due_at(self):
        if self.target_test_date:
            return timezone.make_aware(datetime.combine(self.target_test_date, time.min))
        return self.sample.cast_at + timezone.timedelta(days=self.target_age_days)

    @property
    def age_days(self):
        reference = self.withdrawn_at or timezone.now()
        return (reference.date() - self.sample.cast_at.date()).days

    def save(self, *args, **kwargs):
        if not self.target_test_date:
            self.target_test_date = (self.sample.cast_at + timezone.timedelta(days=self.target_age_days)).date()
        if not self.label_code:
            self.label_code = f"{self.sample.code}-{self.specimen_number:02d}-{self.target_age_days}D"
        super().save(*args, **kwargs)

    def withdraw(self, notes=""):
        if self.state in {ConcreteCylinder.CylinderState.TESTED, ConcreteCylinder.CylinderState.DISCARDED}:
            raise ValidationError("No se puede retirar un cilindro ensayado o descartado.")
        self.state = ConcreteCylinder.CylinderState.AWAITING_TEST
        self.withdrawn_at = timezone.now()
        self.withdrawal_notes = notes
        self.save()
        write_audit(self, AuditLog.Action.WITHDRAW, f"Cilindro retirado de pileta {self.code}")

    def discard(self, reason):
        if not reason:
            raise ValidationError("El descarte requiere motivo.")
        if self.state == ConcreteCylinder.CylinderState.TESTED:
            raise ValidationError("No se puede descartar un cilindro ya ensayado.")
        self.state = ConcreteCylinder.CylinderState.DISCARDED
        self.discard_reason = reason
        self.discarded_at = timezone.now()
        self.save()
        write_audit(self, AuditLog.Action.DISCARD, f"Cilindro descartado {self.code}: {reason}")

    def __str__(self):
        return self.code


class Equipment(AuditedModel):
    class EquipmentType(models.TextChoices):
        COMPRESSION_MACHINE = "compression_machine", "Maquina de compresion"
        SCALE = "scale", "Bascula"
        THERMOMETER = "thermometer", "Termometro"
        SLUMP_PLATE = "slump_plate", "Placa de revenimiento"
        SLUMP_CONE = "slump_cone", "Cono de revenimiento"
        TAMPING_ROD = "tamping_rod", "Varilla"
        SCOOP = "scoop", "Cucharon"
        WHEELBARROW = "wheelbarrow", "Carretilla"
        RUBBER_MALLET = "rubber_mallet", "Mazo de goma"
        STRIKE_OFF_BAR = "strike_off_bar", "Enrasador"
        TAPE_MEASURE = "tape_measure", "Flexometro"
        AIR_METER = "air_meter", "Equipo de contenido de aire"
        UNIT_WEIGHT_BUCKET = "unit_weight_bucket", "Tara de masa unitaria"
        STRIKE_OFF_PLATE = "strike_off_plate", "Placa enrasadora"
        TOOL = "tool", "Herramienta"

    name = models.CharField(max_length=160)
    equipment_type = models.CharField(max_length=40, choices=EquipmentType.choices)
    serial_number = models.CharField(max_length=100, blank=True)
    location = models.CharField(max_length=120, blank=True)
    blocked = models.BooleanField(default=False)

    def has_valid_calibration(self, on_date=None):
        on_date = on_date or timezone.localdate()
        return self.calibrations.filter(valid_from__lte=on_date, valid_until__gte=on_date).exists()

    def __str__(self):
        return f"{self.code} {self.name}"


class Calibration(AuditedModel):
    equipment = models.ForeignKey(Equipment, related_name="calibrations", on_delete=models.PROTECT)
    provider = models.CharField(max_length=160)
    certificate_number = models.CharField(max_length=100)
    valid_from = models.DateField()
    valid_until = models.DateField()
    certificate_file = models.FileField(upload_to="calibrations/", blank=True)

    def clean(self):
        if self.valid_until < self.valid_from:
            raise ValidationError("La fecha final de calibracion no puede ser anterior a la inicial.")


class CompressionTest(AuditedModel):
    cylinder = models.OneToOneField(ConcreteCylinder, related_name="compression_test", on_delete=models.PROTECT)
    equipment = models.ForeignKey(Equipment, related_name="compression_tests", on_delete=models.PROTECT)
    tested_at = models.DateTimeField(default=timezone.now)
    max_load_kn = models.DecimalField(max_digits=10, decimal_places=2)
    fracture_type = models.CharField(max_length=120, blank=True)
    strength_mpa = models.DecimalField(max_digits=10, decimal_places=2, editable=False)
    reviewed_by = models.ForeignKey(User, null=True, blank=True, related_name="reviewed_tests", on_delete=models.SET_NULL)
    approved_by = models.ForeignKey(User, null=True, blank=True, related_name="approved_tests", on_delete=models.SET_NULL)
    approved_at = models.DateTimeField(null=True, blank=True)

    def clean(self):
        if self.equipment.blocked:
            raise ValidationError("El equipo esta bloqueado y no puede usarse para ensayo.")
        if not self.equipment.has_valid_calibration(self.tested_at.date()):
            raise ValidationError("El equipo no tiene calibracion vigente en la fecha del ensayo.")
        if self.cylinder.state == ConcreteCylinder.CylinderState.DISCARDED:
            raise ValidationError("No se puede ensayar un cilindro descartado.")

    def calculate_strength(self):
        area_mm2 = Decimal(str(pi)) * (self.cylinder.diameter_mm / Decimal("2")) ** 2
        return ((self.max_load_kn * Decimal("1000")) / area_mm2).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def save(self, *args, **kwargs):
        self.clean()
        self.strength_mpa = self.calculate_strength()
        super().save(*args, **kwargs)
        if self.cylinder.state != ConcreteCylinder.CylinderState.TESTED:
            self.cylinder.state = ConcreteCylinder.CylinderState.TESTED
            self.cylinder.save(update_fields=["state", "updated_at"])

    def approve(self, user):
        self.status = Status.APPROVED
        self.approved_by = user
        self.approved_at = timezone.now()
        self.version += 1
        self.save()
        write_audit(self, AuditLog.Action.APPROVE, "Ensayo de compresion aprobado")


class InventoryItem(AuditedModel):
    name = models.CharField(max_length=160)
    category = models.CharField(max_length=80)
    unit = models.CharField(max_length=30, default="pieza")
    current_quantity = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    minimum_quantity = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    supplier = models.CharField(max_length=160, blank=True)
    lot_number = models.CharField(max_length=80, blank=True)

    @property
    def below_minimum(self):
        return self.current_quantity <= self.minimum_quantity


class InventoryMovement(AuditedModel):
    class MovementType(models.TextChoices):
        IN = "in", "Entrada"
        OUT = "out", "Salida"
        ADJUSTMENT = "adjustment", "Ajuste"

    item = models.ForeignKey(InventoryItem, related_name="movements", on_delete=models.PROTECT)
    movement_type = models.CharField(max_length=20, choices=MovementType.choices)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    reason = models.CharField(max_length=255)

    def clean(self):
        if self.quantity < 0:
            raise ValidationError("La cantidad no puede ser negativa.")
        if self.movement_type != self.MovementType.ADJUSTMENT and self.quantity == 0:
            raise ValidationError("La cantidad debe ser mayor a cero.")
        if self.movement_type == self.MovementType.OUT and self.quantity > self.item.current_quantity:
            raise ValidationError("La salida excede la existencia disponible.")

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        self.clean()
        super().save(*args, **kwargs)
        if is_new:
            sign = Decimal("1") if self.movement_type == self.MovementType.IN else Decimal("-1")
            if self.movement_type == self.MovementType.ADJUSTMENT:
                self.item.current_quantity = self.quantity
            else:
                self.item.current_quantity += sign * self.quantity
            self.item.save(update_fields=["current_quantity", "updated_at"])


class Report(AuditedModel):
    service_request = models.ForeignKey(ServiceRequest, related_name="reports", on_delete=models.PROTECT)
    compression_test = models.ForeignKey(CompressionTest, related_name="reports", on_delete=models.PROTECT)
    folio = models.CharField(max_length=80, unique=True)
    pdf = models.FileField(upload_to="reports/", blank=True)
    issued_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    cancellation_reason = models.TextField(blank=True)
    replaces = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL)

    def issue(self, user, pdf_path):
        self.status = Status.ISSUED
        self.approved_by = user
        self.issued_at = timezone.now()
        self.pdf = pdf_path
        self.version += 1
        self.save()
        write_audit(self, AuditLog.Action.ISSUE, f"Reporte emitido {self.folio}")

    def cancel(self, user, reason):
        if not reason:
            raise ValidationError("La cancelacion requiere motivo.")
        self.status = Status.CANCELED
        self.cancellation_reason = reason
        self.version += 1
        self.save()
        write_audit(self, AuditLog.Action.CANCEL, f"Reporte cancelado {self.folio}: {reason}")

    def __str__(self):
        return self.folio


class NonConformity(AuditedModel):
    class Source(models.TextChoices):
        COMPLAINT = "complaint", "Queja"
        INTERNAL_AUDIT = "internal_audit", "Auditoria interna"
        WORK = "work", "Trabajo no conforme"
        CORRECTIVE_ACTION = "corrective_action", "Accion correctiva"

    source = models.CharField(max_length=40, choices=Source.choices)
    description = models.TextField()
    root_cause = models.TextField(blank=True)
    corrective_action = models.TextField(blank=True)
    due_date = models.DateField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    owner = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)

    def close(self):
        if not self.corrective_action:
            raise ValidationError("La no conformidad requiere accion correctiva antes de cerrar.")
        self.status = Status.CLOSED
        self.closed_at = timezone.now()
        self.save()
        write_audit(self, AuditLog.Action.APPROVE, f"No conformidad cerrada {self.code}")


def write_audit(instance, action, summary, changes=None):
    AuditLog.objects.create(
        actor=get_current_user(),
        action=action,
        object_type=instance.__class__.__name__,
        object_id=str(instance.pk),
        summary=summary,
        changes=changes or {},
    )


@receiver(pre_save)
def increment_version_on_update(sender, instance, **kwargs):
    if not isinstance(instance, AuditedModel) or instance.pk is None:
        return
    try:
        old = sender.objects.get(pk=instance.pk)
    except sender.DoesNotExist:
        return
    if old.updated_at != instance.updated_at:
        return
    changed = False
    for field in sender._meta.fields:
        if field.name in {"id", "created_at", "updated_at", "created_by", "updated_by", "version"}:
            continue
        if getattr(old, field.name) != getattr(instance, field.name):
            changed = True
            break
    if changed:
        instance.version = old.version + 1


@receiver(post_save)
def audit_save(sender, instance, created, **kwargs):
    if not isinstance(instance, AuditedModel):
        return
    action = AuditLog.Action.CREATE if created else AuditLog.Action.UPDATE
    write_audit(instance, action, f"{sender.__name__} {'creado' if created else 'actualizado'}")


@receiver(post_delete)
def audit_delete(sender, instance, **kwargs):
    if isinstance(instance, AuditedModel):
        write_audit(instance, AuditLog.Action.DELETE, f"{sender.__name__} eliminado")
