from django.contrib import admin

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
)


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "actor", "action", "object_type", "object_id", "summary")
    list_filter = ("action", "object_type")
    search_fields = ("summary", "object_type", "object_id")
    readonly_fields = ("actor", "action", "object_type", "object_id", "summary", "changes", "created_at")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


for model in [
    RequirementCatalog,
    Document,
    Client,
    Project,
    ServiceRequest,
    FieldSheet,
    FieldSample,
    FieldEquipmentUsage,
    FieldSpecimen,
    FieldSheetSignature,
    Sample,
    ConcreteCylinder,
    Equipment,
    Calibration,
    CompressionTest,
    InventoryItem,
    InventoryMovement,
    Report,
    NonConformity,
]:
    admin.site.register(model)
