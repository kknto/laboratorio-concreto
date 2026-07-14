from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve
from rest_framework.routers import DefaultRouter

from lab import views

router = DefaultRouter()
router.register("audit-logs", views.AuditLogViewSet, basename="audit-log")
router.register("requirements", views.RequirementCatalogViewSet, basename="requirement")
router.register("documents", views.DocumentViewSet, basename="document")
router.register("clients", views.ClientViewSet, basename="client")
router.register("projects", views.ProjectViewSet, basename="project")
router.register("service-requests", views.ServiceRequestViewSet, basename="service-request")
router.register("field-sheets", views.FieldSheetViewSet, basename="field-sheet")
router.register("samples", views.SampleViewSet, basename="sample")
router.register("cylinders", views.ConcreteCylinderViewSet, basename="cylinder")
router.register("equipment", views.EquipmentViewSet, basename="equipment")
router.register("calibrations", views.CalibrationViewSet, basename="calibration")
router.register("compression-tests", views.CompressionTestViewSet, basename="compression-test")
router.register("inventory", views.InventoryItemViewSet, basename="inventory")
router.register("inventory-movements", views.InventoryMovementViewSet, basename="inventory-movement")
router.register("reports", views.ReportViewSet, basename="report")
router.register("nonconformities", views.NonConformityViewSet, basename="nonconformity")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", views.health, name="api-health"),
    path("api/", include(router.urls)),
    path("api/dashboard/", views.dashboard, name="dashboard"),
    path("api/audit-package/", views.audit_package, name="audit-package"),
    path("api/auth/login/", views.login, name="api-login"),
    path("api/auth/logout/", views.logout, name="api-logout"),
    path("api/auth/", include("rest_framework.urls")),
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
