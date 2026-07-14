from rest_framework import serializers
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction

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


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username", read_only=True)

    class Meta:
        model = AuditLog
        fields = (
            "id",
            "actor",
            "actor_name",
            "action",
            "object_type",
            "object_id",
            "summary",
            "changes",
            "created_at",
        )
        read_only_fields = (
            "id",
            "actor",
            "action",
            "object_type",
            "object_id",
            "summary",
            "changes",
            "created_at",
        )


class RequirementCatalogSerializer(serializers.ModelSerializer):
    class Meta:
        model = RequirementCatalog
        fields = "__all__"


class DocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Document
        fields = "__all__"
        read_only_fields = ("approved_by", "approved_at", "created_by", "updated_by", "version")


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")


class ProjectSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)

    class Meta:
        model = Project
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")


class ServiceRequestSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True)
    client_name = serializers.CharField(source="project.client.name", read_only=True)

    class Meta:
        model = ServiceRequest
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")


class FieldSpecimenSerializer(serializers.ModelSerializer):
    expected_test_date = serializers.DateField(read_only=True)

    class Meta:
        model = FieldSpecimen
        fields = "__all__"
        read_only_fields = ("field_sample", "cylinder")


class FieldSampleSerializer(serializers.ModelSerializer):
    specimens = FieldSpecimenSerializer(many=True, required=False)

    class Meta:
        model = FieldSample
        fields = "__all__"
        read_only_fields = ("field_sheet", "sample")


class FieldEquipmentUsageSerializer(serializers.ModelSerializer):
    equipment_code = serializers.CharField(source="equipment.code", read_only=True)
    calibration_valid = serializers.SerializerMethodField()

    class Meta:
        model = FieldEquipmentUsage
        fields = "__all__"
        read_only_fields = ("field_sheet",)

    def get_calibration_valid(self, obj):
        if not obj.used or not obj.equipment:
            return True
        return obj.equipment.has_valid_calibration(obj.field_sheet.sampled_at.date())


class FieldSheetSignatureSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = FieldSheetSignature
        fields = "__all__"
        read_only_fields = ("field_sheet", "user", "signature_hash", "signed_at", "witnessed_by")


class FieldSheetSerializer(serializers.ModelSerializer):
    service_request_code = serializers.CharField(source="service_request.code", read_only=True)
    project_name = serializers.CharField(source="service_request.project.name", read_only=True)
    client_name = serializers.CharField(source="service_request.project.client.name", read_only=True)
    local_uuid = serializers.UUIDField(required=False)
    is_locked = serializers.BooleanField(read_only=True)
    field_samples = FieldSampleSerializer(many=True, required=False)
    equipment_usages = FieldEquipmentUsageSerializer(many=True, required=False)
    signatures = FieldSheetSignatureSerializer(many=True, read_only=True)

    class Meta:
        model = FieldSheet
        fields = "__all__"
        read_only_fields = (
            "created_by",
            "updated_by",
            "version",
            "folio",
            "workflow_status",
            "submitted_by",
            "submitted_at",
            "reviewed_by",
            "reviewed_at",
            "approved_by",
            "approved_at",
            "pdf",
            "content_hash",
        )

    def validate(self, attrs):
        if self.instance and self.instance.is_locked:
            raise serializers.ValidationError("La hoja de campo aprobada esta bloqueada.")
        service_request = attrs.get("service_request", getattr(self.instance, "service_request", None))
        field_samples = attrs.get("field_samples", [])
        identifiers = [item.get("sample_identifier") for item in field_samples]
        if len(identifiers) != len(set(identifiers)):
            raise serializers.ValidationError("Los identificadores de muestra no pueden repetirse.")
        if service_request and self.instance and service_request != self.instance.service_request:
            if self.instance.field_samples.exists():
                raise serializers.ValidationError("No se puede cambiar la solicitud de una hoja con muestras.")
        return attrs

    def _save_nested(self, field_sheet, samples, equipment, signatures):
        if samples is not None:
            field_sheet.field_samples.all().delete()
            for sample_data in samples:
                specimens = sample_data.pop("specimens", [])
                field_sample = FieldSample(field_sheet=field_sheet, **sample_data)
                field_sample.full_clean()
                field_sample.save()
                for specimen_data in specimens:
                    specimen = FieldSpecimen(field_sample=field_sample, **specimen_data)
                    specimen.full_clean()
                    specimen.save()
        if equipment is not None:
            field_sheet.equipment_usages.all().delete()
            for usage_data in equipment:
                usage = FieldEquipmentUsage(field_sheet=field_sheet, **usage_data)
                usage.full_clean()
                usage.save()
        if signatures is not None:
            field_sheet.signatures.all().delete()
            request = self.context.get("request")
            for signature_data in signatures:
                signature = FieldSheetSignature(
                    field_sheet=field_sheet,
                    user=request.user if request and request.user.is_authenticated else None,
                    **signature_data,
                )
                signature.full_clean(exclude=["signature_hash"])
                signature.save()

    @transaction.atomic
    def create(self, validated_data):
        samples = validated_data.pop("field_samples", None)
        equipment = validated_data.pop("equipment_usages", None)
        signatures = None
        try:
            field_sheet = FieldSheet.objects.create(**validated_data)
            self._save_nested(field_sheet, samples, equipment, signatures)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)
        return field_sheet

    @transaction.atomic
    def update(self, instance, validated_data):
        samples = validated_data.pop("field_samples", None)
        equipment = validated_data.pop("equipment_usages", None)
        signatures = None
        for key, value in validated_data.items():
            setattr(instance, key, value)
        try:
            instance.full_clean()
            instance.save()
            self._save_nested(instance, samples, equipment, signatures)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)
        return instance


class SampleSerializer(serializers.ModelSerializer):
    service_request_code = serializers.CharField(source="service_request.code", read_only=True)

    class Meta:
        model = Sample
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")


class ConcreteCylinderSerializer(serializers.ModelSerializer):
    sample_code = serializers.CharField(source="sample.code", read_only=True)
    service_request_code = serializers.CharField(source="sample.service_request.code", read_only=True)
    project_name = serializers.CharField(source="sample.service_request.project.name", read_only=True)
    client_name = serializers.CharField(source="sample.service_request.project.client.name", read_only=True)
    state_display = serializers.CharField(source="get_state_display", read_only=True)
    due_at = serializers.DateTimeField(read_only=True)
    age_days = serializers.IntegerField(read_only=True)

    class Meta:
        model = ConcreteCylinder
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version", "due_at", "age_days")


class CylinderBatchCreateSerializer(serializers.Serializer):
    sample = serializers.PrimaryKeyRelatedField(queryset=Sample.objects.all())
    count = serializers.IntegerField(min_value=1, max_value=40)
    target_age_days = serializers.IntegerField(min_value=1, max_value=365, default=28)
    start_number = serializers.IntegerField(min_value=1, default=1)
    pool_location_prefix = serializers.CharField(max_length=40, default="Pileta A")
    pool_start_position = serializers.IntegerField(min_value=1, default=1)
    diameter_mm = serializers.DecimalField(max_digits=8, decimal_places=2, default="150.00")
    height_mm = serializers.DecimalField(max_digits=8, decimal_places=2, default="300.00")

    def validate(self, attrs):
        numbers = range(attrs["start_number"], attrs["start_number"] + attrs["count"])
        existing = ConcreteCylinder.objects.filter(sample=attrs["sample"], specimen_number__in=numbers)
        if existing.exists():
            raise serializers.ValidationError("Ya existen cilindros con esa numeracion para la muestra seleccionada.")
        return attrs

    def create(self, validated_data):
        sample = validated_data["sample"]
        cylinders = []
        for offset in range(validated_data["count"]):
            specimen_number = validated_data["start_number"] + offset
            position = validated_data["pool_start_position"] + offset
            cylinders.append(
                ConcreteCylinder.objects.create(
                    code=f"{sample.code}-C{specimen_number:02d}",
                    sample=sample,
                    specimen_number=specimen_number,
                    target_age_days=validated_data["target_age_days"],
                    diameter_mm=validated_data["diameter_mm"],
                    height_mm=validated_data["height_mm"],
                    pool_location=f"{validated_data['pool_location_prefix']}-{position:02d}",
                )
            )
        return cylinders


class EquipmentSerializer(serializers.ModelSerializer):
    calibration_valid_today = serializers.BooleanField(source="has_valid_calibration", read_only=True)

    class Meta:
        model = Equipment
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")


class CalibrationSerializer(serializers.ModelSerializer):
    equipment_name = serializers.CharField(source="equipment.name", read_only=True)

    class Meta:
        model = Calibration
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")


class CompressionTestSerializer(serializers.ModelSerializer):
    cylinder_code = serializers.CharField(source="cylinder.code", read_only=True)
    cylinder_label = serializers.CharField(source="cylinder.label_code", read_only=True)
    equipment_name = serializers.CharField(source="equipment.name", read_only=True)
    sample_code = serializers.CharField(source="cylinder.sample.code", read_only=True)
    service_request = serializers.IntegerField(source="cylinder.sample.service_request.id", read_only=True)
    service_request_code = serializers.CharField(source="cylinder.sample.service_request.code", read_only=True)
    project_name = serializers.CharField(source="cylinder.sample.service_request.project.name", read_only=True)
    client_name = serializers.CharField(source="cylinder.sample.service_request.project.client.name", read_only=True)

    class Meta:
        model = CompressionTest
        fields = "__all__"
        read_only_fields = (
            "strength_mpa",
            "approved_by",
            "approved_at",
            "created_by",
            "updated_by",
            "version",
        )


class InventoryItemSerializer(serializers.ModelSerializer):
    below_minimum = serializers.BooleanField(read_only=True)

    class Meta:
        model = InventoryItem
        fields = "__all__"
        read_only_fields = ("current_quantity", "created_by", "updated_by", "version")


class InventoryMovementSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(source="item.name", read_only=True)

    class Meta:
        model = InventoryMovement
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")


class ReportSerializer(serializers.ModelSerializer):
    service_request_code = serializers.CharField(source="service_request.code", read_only=True)
    test_code = serializers.CharField(source="compression_test.code", read_only=True)
    cylinder_label = serializers.CharField(source="compression_test.cylinder.label_code", read_only=True)
    project_name = serializers.CharField(source="service_request.project.name", read_only=True)
    client_name = serializers.CharField(source="service_request.project.client.name", read_only=True)
    replaces_folio = serializers.CharField(source="replaces.folio", read_only=True)
    strength_mpa = serializers.DecimalField(source="compression_test.strength_mpa", max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = Report
        fields = "__all__"
        read_only_fields = ("issued_at", "approved_by", "pdf", "created_by", "updated_by", "version")

    def validate(self, attrs):
        if self.instance and self.instance.status in {Status.ISSUED, Status.CANCELED}:
            raise serializers.ValidationError("Un reporte emitido o cancelado no se edita; se sustituye o cancela con trazabilidad.")
        return attrs


class NonConformitySerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.username", read_only=True)

    class Meta:
        model = NonConformity
        fields = "__all__"
        read_only_fields = ("created_by", "updated_by", "version")
