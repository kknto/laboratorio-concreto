import base64
from io import StringIO
import tempfile
import zipfile
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from .backups import create_backup_archive, restore_backup_archive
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
from .management.commands.seed_pilot_data import PILOT_USERS
from .management.commands.seed_field_equipment import FIELD_EQUIPMENT
from .serializers import CylinderBatchCreateSerializer


class LimsRulesTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user("tester", password="pass12345")
        self.api_client = APIClient()
        self.client = Client.objects.create(code="CLI-T", name="Cliente")
        self.project = Project.objects.create(code="OBR-T", client=self.client, name="Obra")
        self.request = ServiceRequest.objects.create(code="SOL-T", project=self.project, requested_by="QA")
        self.sample = Sample.objects.create(
            code="MUE-T",
            service_request=self.request,
            cast_at=timezone.now() - timezone.timedelta(days=28),
        )
        self.cylinder = ConcreteCylinder.objects.create(code="CIL-T", sample=self.sample, pool_location="A-01")
        self.equipment = Equipment.objects.create(
            code="EQ-T",
            name="Prensa",
            equipment_type=Equipment.EquipmentType.COMPRESSION_MACHINE,
        )
        Calibration.objects.create(
            code="CAL-T",
            equipment=self.equipment,
            provider="Proveedor",
            certificate_number="CERT",
            valid_from=timezone.localdate() - timezone.timedelta(days=1),
            valid_until=timezone.localdate() + timezone.timedelta(days=365),
        )

    def grant_role(self, role):
        group, _ = Group.objects.get_or_create(name=role)
        self.user.groups.add(group)

    def test_compression_strength_is_calculated_in_mpa(self):
        test = CompressionTest.objects.create(
            code="ENS-T",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
        )
        self.assertEqual(test.strength_mpa, Decimal("35.08"))

    def test_audit_log_is_created_for_technical_records(self):
        Client.objects.create(code="CLI-AUD", name="Auditable")
        self.assertTrue(AuditLog.objects.filter(object_type="Client", action="create").exists())

    def test_expired_calibration_blocks_compression_test(self):
        expired_equipment = Equipment.objects.create(
            code="EQ-EXP",
            name="Prensa expirada",
            equipment_type=Equipment.EquipmentType.COMPRESSION_MACHINE,
        )
        Calibration.objects.create(
            code="CAL-EXP",
            equipment=expired_equipment,
            provider="Proveedor",
            certificate_number="EXP",
            valid_from=timezone.localdate() - timezone.timedelta(days=30),
            valid_until=timezone.localdate() - timezone.timedelta(days=1),
        )
        test = CompressionTest(code="ENS-EXP", cylinder=self.cylinder, equipment=expired_equipment, max_load_kn=1)
        with self.assertRaisesMessage(Exception, "calibracion vigente"):
            test.clean()

    def test_issued_report_requires_replacement_or_cancellation(self):
        test = CompressionTest.objects.create(
            code="ENS-REP",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
            status=Status.APPROVED,
        )
        report = Report.objects.create(
            code="REP-T",
            service_request=self.request,
            compression_test=test,
            folio="INF-T",
            status=Status.ISSUED,
        )
        report.cancel(self.user, "Correccion solicitada por calidad")
        report.refresh_from_db()
        self.assertEqual(report.status, Status.CANCELED)
        self.assertIn("Correccion", report.cancellation_reason)

    def test_batch_cylinder_creation_assigns_labels_and_pool_locations(self):
        serializer = CylinderBatchCreateSerializer(
            data={
                "sample": self.sample.id,
                "count": 3,
                "start_number": 2,
                "target_age_days": 7,
                "pool_location_prefix": "Pileta B",
                "pool_start_position": 4,
            }
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        cylinders = serializer.save()
        self.assertEqual([c.specimen_number for c in cylinders], [2, 3, 4])
        self.assertEqual(cylinders[0].label_code, "MUE-T-02-7D")
        self.assertEqual(cylinders[-1].pool_location, "Pileta B-06")

    def test_cylinder_withdrawal_moves_to_awaiting_test(self):
        self.cylinder.withdraw("Retiro programado")
        self.cylinder.refresh_from_db()
        self.assertEqual(self.cylinder.state, ConcreteCylinder.CylinderState.AWAITING_TEST)
        self.assertIsNotNone(self.cylinder.withdrawn_at)
        self.assertEqual(self.cylinder.withdrawal_notes, "Retiro programado")

    def test_cylinder_discard_requires_reason_and_preserves_traceability(self):
        with self.assertRaisesMessage(Exception, "requiere motivo"):
            self.cylinder.discard("")
        self.cylinder.discard("Especimen danado durante traslado")
        self.cylinder.refresh_from_db()
        self.assertEqual(self.cylinder.state, ConcreteCylinder.CylinderState.DISCARDED)
        self.assertIn("danado", self.cylinder.discard_reason)
        self.assertTrue(AuditLog.objects.filter(object_type="ConcreteCylinder", action="discard").exists())

    def test_api_withdraw_requires_authentication(self):
        response = self.api_client.post(f"/api/cylinders/{self.cylinder.id}/withdraw/", {"notes": "sin login"}, format="json")
        self.assertIn(response.status_code, [401, 403])
        self.cylinder.refresh_from_db()
        self.assertEqual(self.cylinder.state, ConcreteCylinder.CylinderState.CURING)

    def test_dashboard_requires_authentication(self):
        response = self.api_client.get("/api/dashboard/")
        self.assertIn(response.status_code, [401, 403])

    def test_health_check_is_public(self):
        response = self.api_client.get("/api/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"status": "ok"})

    def test_authenticated_reader_can_load_dashboard(self):
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.get("/api/dashboard/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("active_requests", response.data)

    def test_audit_package_requires_authentication(self):
        response = self.api_client.get("/api/audit-package/")
        self.assertIn(response.status_code, [401, 403])

    def test_authenticated_reader_can_load_audit_package(self):
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.get("/api/audit-package/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("counts", response.data)
        self.assertIn("issued_reports", response.data)
        self.assertIn("equipment_without_valid_calibration", response.data)
        self.assertIn("inventory_below_minimum", response.data)
        self.assertIn("open_nonconformities", response.data)
        self.assertIn("approved_documents", response.data)
        self.assertIn("recent_audit", response.data)

    def test_token_login_returns_session_payload(self):
        response = self.api_client.post(
            "/api/auth/login/",
            {"username": "tester", "password": "pass12345"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn("token", response.data)
        self.assertEqual(response.data["username"], "tester")
        self.assertIn("groups", response.data)

    def test_token_auth_can_load_dashboard(self):
        login = self.api_client.post(
            "/api/auth/login/",
            {"username": "tester", "password": "pass12345"},
            format="json",
        )
        token = login.data["token"]
        self.api_client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        response = self.api_client.get("/api/dashboard/")
        self.assertEqual(response.status_code, 200)

    def test_logout_invalidates_token(self):
        login = self.api_client.post(
            "/api/auth/login/",
            {"username": "tester", "password": "pass12345"},
            format="json",
        )
        token = login.data["token"]
        self.api_client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        logout = self.api_client.post("/api/auth/logout/", {}, format="json")
        self.assertEqual(logout.status_code, 200)
        response = self.api_client.get("/api/dashboard/")
        self.assertIn(response.status_code, [401, 403])

    def test_authenticated_user_without_role_cannot_withdraw(self):
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            f"/api/cylinders/{self.cylinder.id}/withdraw/",
            {"notes": "sin rol operativo"},
            format="json",
        )
        self.assertIn(response.status_code, [401, 403])
        self.cylinder.refresh_from_db()
        self.assertEqual(self.cylinder.state, ConcreteCylinder.CylinderState.CURING)

    def test_authenticated_api_withdraw_records_actor(self):
        self.grant_role("Tecnico de laboratorio")
        token = base64.b64encode(b"tester:pass12345").decode("ascii")
        self.api_client.credentials(HTTP_AUTHORIZATION=f"Basic {token}")
        response = self.api_client.post(
            f"/api/cylinders/{self.cylinder.id}/withdraw/",
            {"notes": "retiro desde prueba API"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.cylinder.refresh_from_db()
        self.assertEqual(self.cylinder.state, ConcreteCylinder.CylinderState.AWAITING_TEST)
        self.assertTrue(
            AuditLog.objects.filter(
                object_type="ConcreteCylinder",
                object_id=str(self.cylinder.id),
                action="withdraw",
                actor=self.user,
            ).exists()
        )

    def test_authenticated_api_batch_create_registers_multiple_cylinders(self):
        self.grant_role("Capturista")
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/cylinders/batch-create/",
            {
                "sample": self.sample.id,
                "count": 2,
                "start_number": 5,
                "target_age_days": 14,
                "pool_location_prefix": "Pileta C",
                "pool_start_position": 10,
                "diameter_mm": "150.00",
                "height_mm": "300.00",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(response.data), 2)
        self.assertEqual(response.data[0]["label_code"], "MUE-T-05-14D")

    def test_authenticated_api_records_compression_test_and_marks_cylinder_tested(self):
        self.grant_role("Tecnico de laboratorio")
        self.cylinder.withdraw("Listo para ruptura")
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/compression-tests/record/",
            {
                "cylinder": self.cylinder.id,
                "equipment": self.equipment.id,
                "max_load_kn": "620.00",
                "fracture_type": "Tipo 2",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["strength_mpa"], "35.08")
        self.cylinder.refresh_from_db()
        self.assertEqual(self.cylinder.state, ConcreteCylinder.CylinderState.TESTED)

    def test_discarded_cylinder_cannot_be_tested(self):
        self.grant_role("Tecnico de laboratorio")
        self.cylinder.discard("Danado")
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/compression-tests/record/",
            {
                "cylinder": self.cylinder.id,
                "equipment": self.equipment.id,
                "max_load_kn": "620.00",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("descartado", str(response.data).lower())

    def test_pending_review_endpoint_lists_review_tests(self):
        CompressionTest.objects.create(
            code="ENS-REV",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
            status=Status.REVIEW,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.get("/api/compression-tests/pending-review/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["status"], Status.REVIEW)

    def test_create_and_issue_approves_test_and_generates_report(self):
        group = Group.objects.create(name="Revisor")
        self.user.groups.add(group)
        test = CompressionTest.objects.create(
            code="ENS-ISSUE",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
            status=Status.REVIEW,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/reports/create-and-issue/",
            {"compression_test": test.id},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        test.refresh_from_db()
        self.assertEqual(test.status, Status.APPROVED)
        self.assertEqual(response.data["status"], Status.ISSUED)
        self.assertTrue(response.data["pdf"].endswith(".pdf"))

    def test_issued_report_pdf_contains_auditable_sections(self):
        group = Group.objects.create(name="Revisor")
        self.user.groups.add(group)
        test = CompressionTest.objects.create(
            code="ENS-PDF",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
            status=Status.REVIEW,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/reports/create-and-issue/",
            {"compression_test": test.id},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        report = Report.objects.get(id=response.data["id"])
        with open(report.pdf.path, "rb") as pdf_file:
            pdf_bytes = pdf_file.read()
        self.assertIn(b"Resultado tecnico", pdf_bytes)
        self.assertIn(b"Trazabilidad metrologica", pdf_bytes)
        self.assertIn(b"Control del informe", pdf_bytes)
        self.assertIn(b"Documento controlado", pdf_bytes)

    def test_create_and_issue_requires_approver_role(self):
        test = CompressionTest.objects.create(
            code="ENS-NO-ROLE",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
            status=Status.REVIEW,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/reports/create-and-issue/",
            {"compression_test": test.id},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_cancel_and_replace_requires_reason(self):
        group = Group.objects.create(name="Revisor")
        self.user.groups.add(group)
        test = CompressionTest.objects.create(
            code="ENS-REPL-REQ",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
            status=Status.APPROVED,
        )
        report = Report.objects.create(
            code="REP-REPL-REQ",
            service_request=self.request,
            compression_test=test,
            folio="INF-REPL-REQ",
            status=Status.ISSUED,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(f"/api/reports/{report.id}/cancel-and-replace/", {"reason": ""}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_cancel_and_replace_keeps_original_and_issues_replacement(self):
        group = Group.objects.create(name="Revisor")
        self.user.groups.add(group)
        test = CompressionTest.objects.create(
            code="ENS-REPL",
            cylinder=self.cylinder,
            equipment=self.equipment,
            max_load_kn=Decimal("620.00"),
            status=Status.APPROVED,
        )
        report = Report.objects.create(
            code="REP-REPL",
            service_request=self.request,
            compression_test=test,
            folio="INF-REPL",
            status=Status.ISSUED,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            f"/api/reports/{report.id}/cancel-and-replace/",
            {"reason": "Correccion de datos de cliente"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        report.refresh_from_db()
        replacement = Report.objects.get(id=response.data["id"])
        self.assertEqual(report.status, Status.CANCELED)
        self.assertEqual(replacement.status, Status.ISSUED)
        self.assertEqual(replacement.replaces, report)
        self.assertIn("INF-REPL-S", replacement.folio)
        self.assertTrue(replacement.pdf.name.endswith(".pdf"))

    def test_inventory_out_movement_decreases_quantity(self):
        item = InventoryItem.objects.create(
            code="INV-T",
            name="Moldes",
            category="Moldes",
            current_quantity=Decimal("10.00"),
            minimum_quantity=Decimal("2.00"),
        )
        InventoryMovement.objects.create(
            code="MOV-T",
            item=item,
            movement_type=InventoryMovement.MovementType.OUT,
            quantity=Decimal("3.00"),
            reason="Uso en campo",
        )
        item.refresh_from_db()
        self.assertEqual(item.current_quantity, Decimal("7.00"))

    def test_inventory_out_cannot_exceed_available_stock(self):
        self.grant_role("Capturista")
        item = InventoryItem.objects.create(
            code="INV-LOW",
            name="Tapas",
            category="Consumible",
            current_quantity=Decimal("2.00"),
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/inventory-movements/",
            {
                "code": "MOV-LOW",
                "item": item.id,
                "movement_type": InventoryMovement.MovementType.OUT,
                "quantity": "3.00",
                "reason": "Salida mayor a stock",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        item.refresh_from_db()
        self.assertEqual(item.current_quantity, Decimal("2.00"))

    def test_inventory_adjustment_sets_quantity(self):
        item = InventoryItem.objects.create(
            code="INV-ADJ",
            name="Azufre",
            category="Consumible",
            current_quantity=Decimal("4.00"),
        )
        InventoryMovement.objects.create(
            code="MOV-ADJ",
            item=item,
            movement_type=InventoryMovement.MovementType.ADJUSTMENT,
            quantity=Decimal("9.00"),
            reason="Conteo fisico",
        )
        item.refresh_from_db()
        self.assertEqual(item.current_quantity, Decimal("9.00"))

    def test_capturist_can_create_inventory_item(self):
        self.grant_role("Capturista")
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/inventory/",
            {
                "code": "INV-API",
                "name": "Almohadillas de neopreno",
                "category": "Consumible",
                "unit": "pieza",
                "minimum_quantity": "4.00",
                "supplier": "Proveedor API",
                "lot_number": "LOT-API",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["current_quantity"], "0.00")
        self.assertEqual(response.data["minimum_quantity"], "4.00")

    def test_user_without_role_cannot_create_inventory_item(self):
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/inventory/",
            {
                "code": "INV-DENY",
                "name": "Item denegado",
                "category": "Consumible",
                "unit": "pieza",
                "minimum_quantity": "1.00",
                "supplier": "",
                "lot_number": "",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_capturist_can_create_operational_intake_chain(self):
        self.grant_role("Capturista")
        self.api_client.force_authenticate(user=self.user)
        client = self.api_client.post(
            "/api/clients/",
            {"code": "CLI-API", "name": "Cliente API", "contact_name": "Contacto", "email": "", "phone": ""},
            format="json",
        )
        self.assertEqual(client.status_code, 201)
        project = self.api_client.post(
            "/api/projects/",
            {
                "code": "OBR-API",
                "client": client.data["id"],
                "name": "Obra API",
                "location": "Cancun",
                "contract_number": "CT-API",
            },
            format="json",
        )
        self.assertEqual(project.status_code, 201)
        service_request = self.api_client.post(
            "/api/service-requests/",
            {
                "code": "SOL-API",
                "project": project.data["id"],
                "requested_by": "Residente",
                "service_description": "Ensayo de cilindros a compresion",
            },
            format="json",
        )
        self.assertEqual(service_request.status_code, 201)
        field_sheet = self.api_client.post(
            "/api/field-sheets/",
            {
                "code": "HC-API",
                "service_request": service_request.data["id"],
                "sampled_at": timezone.now().isoformat(),
                "sampler": "Tecnico",
                "concrete_element": "Columna C1",
                "slump_cm": "12.00",
                "temperature_c": "26.50",
            },
            format="json",
        )
        self.assertEqual(field_sheet.status_code, 201)
        sample = self.api_client.post(
            "/api/samples/",
            {
                "code": "MUE-API",
                "service_request": service_request.data["id"],
                "field_sheet": field_sheet.data["id"],
                "cast_at": timezone.now().isoformat(),
                "concrete_mix": "f'c 300 kg/cm2",
                "custody_notes": "Recepcion sin desviaciones",
            },
            format="json",
        )
        self.assertEqual(sample.status_code, 201)
        self.assertEqual(sample.data["service_request_code"], "SOL-API")
        self.assertTrue(AuditLog.objects.filter(object_type="Sample", object_id=str(sample.data["id"])).exists())

    def test_quality_role_can_create_equipment_and_calibration(self):
        self.grant_role("Calidad")
        self.api_client.force_authenticate(user=self.user)
        equipment = self.api_client.post(
            "/api/equipment/",
            {
                "code": "EQ-QA",
                "name": "Prensa QA",
                "equipment_type": Equipment.EquipmentType.COMPRESSION_MACHINE,
                "serial_number": "SN-QA",
                "location": "Laboratorio",
                "blocked": False,
            },
            format="json",
        )
        self.assertEqual(equipment.status_code, 201)
        calibration = self.api_client.post(
            "/api/calibrations/",
            {
                "code": "CAL-QA",
                "equipment": equipment.data["id"],
                "provider": "Proveedor QA",
                "certificate_number": "CERT-QA",
                "valid_from": timezone.localdate().isoformat(),
                "valid_until": (timezone.localdate() + timezone.timedelta(days=365)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(calibration.status_code, 201)
        self.assertEqual(calibration.data["equipment_name"], "Prensa QA")

    def test_user_without_quality_role_cannot_create_equipment(self):
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/equipment/",
            {
                "code": "EQ-DENY",
                "name": "Equipo denegado",
                "equipment_type": Equipment.EquipmentType.TOOL,
                "serial_number": "",
                "location": "",
                "blocked": False,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_quality_role_can_create_nonconformity(self):
        self.grant_role("Calidad")
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/nonconformities/",
            {
                "code": "NC-API",
                "source": NonConformity.Source.WORK,
                "description": "Registro de trabajo no conforme desde API",
                "root_cause": "Causa en investigacion",
                "corrective_action": "Accion inicial",
                "due_date": timezone.localdate().isoformat(),
                "status": Status.ACTIVE,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["code"], "NC-API")
        self.assertTrue(AuditLog.objects.filter(object_type="NonConformity", object_id=str(response.data["id"])).exists())

    def test_user_without_quality_role_cannot_create_nonconformity(self):
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/nonconformities/",
            {
                "code": "NC-DENY",
                "source": NonConformity.Source.WORK,
                "description": "No debe crearse",
                "status": Status.ACTIVE,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_quality_role_can_close_nonconformity_with_corrective_action(self):
        self.grant_role("Calidad")
        nonconformity = NonConformity.objects.create(
            code="NC-CLOSE",
            source=NonConformity.Source.WORK,
            description="Trabajo no conforme",
            corrective_action="Repetir ensayo y documentar criterio",
            status=Status.ACTIVE,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(f"/api/nonconformities/{nonconformity.id}/close/", {}, format="json")
        self.assertEqual(response.status_code, 200)
        nonconformity.refresh_from_db()
        self.assertEqual(nonconformity.status, Status.CLOSED)
        self.assertIsNotNone(nonconformity.closed_at)
        self.assertTrue(
            AuditLog.objects.filter(object_type="NonConformity", object_id=str(nonconformity.id), summary__icontains="cerrada").exists()
        )

    def test_nonconformity_close_requires_corrective_action(self):
        self.grant_role("Calidad")
        nonconformity = NonConformity.objects.create(
            code="NC-NO-ACTION",
            source=NonConformity.Source.WORK,
            description="Trabajo no conforme",
            status=Status.ACTIVE,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(f"/api/nonconformities/{nonconformity.id}/close/", {}, format="json")
        self.assertEqual(response.status_code, 400)
        nonconformity.refresh_from_db()
        self.assertEqual(nonconformity.status, Status.ACTIVE)

    def test_user_without_quality_role_cannot_close_nonconformity(self):
        nonconformity = NonConformity.objects.create(
            code="NC-CLOSE-DENY",
            source=NonConformity.Source.WORK,
            description="Trabajo no conforme",
            corrective_action="Accion",
            status=Status.ACTIVE,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(f"/api/nonconformities/{nonconformity.id}/close/", {}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_quality_role_can_update_nonconformity_followup(self):
        self.grant_role("Calidad")
        nonconformity = NonConformity.objects.create(
            code="NC-FOLLOW",
            source=NonConformity.Source.WORK,
            description="Trabajo no conforme",
            status=Status.ACTIVE,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.patch(
            f"/api/nonconformities/{nonconformity.id}/",
            {
                "root_cause": "Falla de control documental",
                "corrective_action": "Actualizar procedimiento y capacitar personal",
                "due_date": timezone.localdate().isoformat(),
                "status": Status.REVIEW,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        nonconformity.refresh_from_db()
        self.assertEqual(nonconformity.status, Status.REVIEW)
        self.assertIn("capacitar", nonconformity.corrective_action)

    def test_user_without_quality_role_cannot_update_nonconformity_followup(self):
        nonconformity = NonConformity.objects.create(
            code="NC-FOLLOW-DENY",
            source=NonConformity.Source.WORK,
            description="Trabajo no conforme",
            status=Status.ACTIVE,
        )
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.patch(
            f"/api/nonconformities/{nonconformity.id}/",
            {"corrective_action": "No debe actualizar"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_quality_role_can_create_and_approve_document(self):
        self.grant_role("Calidad")
        self.api_client.force_authenticate(user=self.user)
        created = self.api_client.post(
            "/api/documents/",
            {
                "code": "DOC-API",
                "title": "Procedimiento de ensayo API",
                "document_type": Document.DocumentType.PROCEDURE,
                "revision": "0",
                "effective_date": timezone.localdate().isoformat(),
                "requirements": [],
                "status": Status.REVIEW,
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        approved = self.api_client.post(f"/api/documents/{created.data['id']}/approve/", {}, format="json")
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(approved.data["status"], Status.APPROVED)
        self.assertTrue(AuditLog.objects.filter(object_type="Document", object_id=str(created.data["id"]), action="approve").exists())

    def test_user_without_quality_role_cannot_create_document(self):
        self.api_client.force_authenticate(user=self.user)
        response = self.api_client.post(
            "/api/documents/",
            {
                "code": "DOC-DENY",
                "title": "Documento denegado",
                "document_type": Document.DocumentType.FORMAT,
                "revision": "0",
                "requirements": [],
                "status": Status.DRAFT,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)


class FieldWorkTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser(
            username="field-admin",
            email="field@example.com",
            password="pass12345",
        )
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.user)
        self.client_record = Client.objects.create(code="FW-CLI", name="Cliente campo")
        self.project = Project.objects.create(code="FW-OBR", client=self.client_record, name="Obra campo")
        self.request_record = ServiceRequest.objects.create(
            code="FW-SOL",
            project=self.project,
            requested_by="Residente",
        )
        self.sampled_at = timezone.make_aware(
            timezone.datetime(2026, 6, 18, 10, 0),
            timezone.get_current_timezone(),
        )
        self.equipment = Equipment.objects.create(
            code="FW-EQ",
            name="Termometro de campo",
            equipment_type=Equipment.EquipmentType.THERMOMETER,
        )
        Calibration.objects.create(
            code="FW-CAL",
            equipment=self.equipment,
            provider="Proveedor",
            certificate_number="FW-CERT",
            valid_from=self.sampled_at.date() - timezone.timedelta(days=1),
            valid_until=self.sampled_at.date() + timezone.timedelta(days=365),
        )

    def payload(self):
        sample_identifier = "FW-HC-001-M01"
        return {
            "local_uuid": "d31d9727-06c6-4f09-9dbd-754e22dfdfd8",
            "code": "FW-HC-001",
            "service_request": self.request_record.id,
            "sampled_at": self.sampled_at.isoformat(),
            "sampler": "Tecnico de campo",
            "concrete_element": "Losa nivel 2",
            "location": "Eje A-4",
            "origin": "Planta Cancun",
            "slump_cm": "12.00",
            "temperature_c": "30.00",
            "specified_strength_kg_cm2": "250.00",
            "concrete_type": "Premezclado",
            "concrete_supplier": "Concretera prueba",
            "max_aggregate_mm": "19.00",
            "cement": "CPC 30R",
            "resident_name": "Residente de prueba",
            "field_samples": [
                {
                    "sequence": 1,
                    "sample_number": "1",
                    "sample_identifier": sample_identifier,
                    "delivery_note": "REM-01",
                    "truck": "ECO-01",
                    "volume_m3": "7.00",
                    "location": "Eje A-4",
                    "collection_status": "pending",
                    "specimens": [
                        {
                            "sequence": 1,
                            "specimen_identifier": f"{sample_identifier}-C01-28D",
                            "mold_type": "cylinder_15x30",
                            "mold_identifier": "M-01",
                            "age_days": 28,
                            "scheduled_test_date": (
                                self.sampled_at + timezone.timedelta(days=28)
                            ).date().isoformat(),
                            "date_override_reason": "",
                        }
                    ],
                }
            ],
            "equipment_usages": [
                {
                    "equipment": self.equipment.id,
                    "equipment_name": self.equipment.name,
                    "equipment_identifier": self.equipment.code,
                    "used": True,
                    "verification_notes": "Verificacion visual satisfactoria",
                }
            ],
        }

    def test_offline_sync_is_idempotent_and_creates_nested_records(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        self.assertEqual(created.status_code, 201, created.data)
        repeated = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        self.assertEqual(repeated.status_code, 200, repeated.data)
        self.assertEqual(FieldSheet.objects.filter(code="FW-HC-001").count(), 1)
        sheet = FieldSheet.objects.get(code="FW-HC-001")
        self.assertEqual(sheet.field_samples.count(), 1)
        self.assertEqual(FieldSpecimen.objects.filter(field_sample__field_sheet=sheet).count(), 1)
        self.assertEqual(FieldEquipmentUsage.objects.filter(field_sheet=sheet).count(), 1)
        self.assertFalse(FieldSheetSignature.objects.filter(field_sheet=sheet).exists())

    def test_complete_field_workflow_generates_operational_records_and_pdf(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        sheet_id = created.data["id"]
        submitted = self.api_client.post(
            f"/api/field-sheets/{sheet_id}/submit/",
            {"password": "pass12345"},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200, submitted.data)
        self.assertEqual(submitted.data["workflow_status"], FieldSheet.WorkflowStatus.SUBMITTED)
        reviewed = self.api_client.post(
            f"/api/field-sheets/{sheet_id}/review/",
            {"password": "pass12345"},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200, reviewed.data)
        approved = self.api_client.post(
            f"/api/field-sheets/{sheet_id}/approve/",
            {"password": "pass12345"},
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data["workflow_status"], FieldSheet.WorkflowStatus.APPROVED)
        self.assertTrue(approved.data["pdf"].endswith(".pdf"))
        self.assertEqual(len(approved.data["content_hash"]), 64)

        field_sample = FieldSample.objects.get(field_sheet_id=sheet_id)
        specimen = FieldSpecimen.objects.get(field_sample=field_sample)
        self.assertIsNotNone(field_sample.sample_id)
        self.assertIsNotNone(specimen.cylinder_id)
        self.assertEqual(specimen.cylinder.target_test_date, specimen.scheduled_test_date)
        approved_sheet = FieldSheet.objects.get(id=sheet_id)
        self.assertTrue(Path(approved_sheet.pdf.path).exists())
        pdf_bytes = Path(approved_sheet.pdf.path).read_bytes()
        self.assertIn(b"/Count 2", pdf_bytes)
        self.assertIn(b"NMX-C-161-ONNCCE-2013", pdf_bytes)
        self.assertIn(b"NMX-C-435-ONNCCE-2010", pdf_bytes)
        self.assertIn(b"C-1861-357/24", pdf_bytes)
        self.assertNotIn(b"BORRADOR - DOCUMENTO NO CONTROLADO", pdf_bytes)

        locked = self.api_client.patch(
            f"/api/field-sheets/{sheet_id}/",
            {"general_observations": "Cambio posterior"},
            format="json",
        )
        self.assertEqual(locked.status_code, 400)

        revised = self.api_client.post(f"/api/field-sheets/{sheet_id}/revise/", {}, format="json")
        self.assertEqual(revised.status_code, 201, revised.data)
        self.assertEqual(revised.data["workflow_status"], FieldSheet.WorkflowStatus.DRAFT)
        self.assertEqual(revised.data["supersedes"], sheet_id)
        self.assertEqual(len(revised.data["field_samples"]), 1)

    def test_specimen_date_override_requires_reason(self):
        payload = self.payload()
        payload["field_samples"][0]["specimens"][0]["scheduled_test_date"] = (
            self.sampled_at + timezone.timedelta(days=30)
        ).date().isoformat()
        response = self.api_client.post("/api/field-sheets/sync/", payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("motivo", str(response.data).lower())

    def test_return_to_draft_requires_reason(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        sheet_id = created.data["id"]
        self.api_client.post(
            f"/api/field-sheets/{sheet_id}/submit/",
            {"password": "pass12345"},
            format="json",
        )
        rejected = self.api_client.post(f"/api/field-sheets/{sheet_id}/return/", {"reason": ""}, format="json")
        self.assertEqual(rejected.status_code, 400)
        returned = self.api_client.post(
            f"/api/field-sheets/{sheet_id}/return/",
            {"reason": "Corregir identificacion del molde"},
            format="json",
        )
        self.assertEqual(returned.status_code, 200)
        self.assertEqual(returned.data["workflow_status"], FieldSheet.WorkflowStatus.DRAFT)
        self.assertIn("molde", returned.data["return_reason"])

    def test_sync_rejects_stale_version_without_overwriting_server(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        sheet = FieldSheet.objects.get(id=created.data["id"])
        sheet.general_observations = "Cambio en servidor"
        sheet.save()
        stale = self.payload()
        stale["version"] = 1
        stale["general_observations"] = "Cambio movil obsoleto"
        response = self.api_client.post("/api/field-sheets/sync/", stale, format="json")
        self.assertEqual(response.status_code, 409)
        sheet.refresh_from_db()
        self.assertEqual(sheet.general_observations, "Cambio en servidor")

    def test_internal_signature_requires_reauthentication(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        response = self.api_client.post(
            f"/api/field-sheets/{created.data['id']}/submit/",
            {"password": "incorrecta"},
            format="json",
        )
        self.assertIn(response.status_code, [401, 403])

    def test_resident_signature_records_internal_witness(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        response = self.api_client.post(
            f"/api/field-sheets/{created.data['id']}/resident-signature/",
            {
                "signer_name": "Residente de prueba",
                "signature_data": "data:image/png;base64,ZmlybWE=",
                "device_info": "tablet",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        signature = FieldSheetSignature.objects.get(
            field_sheet_id=created.data["id"],
            signature_type=FieldSheetSignature.SignatureType.RESIDENT,
        )
        self.assertEqual(signature.witnessed_by, self.user)
        self.assertEqual(len(signature.signature_hash), 64)

    def test_draft_pdf_is_marked_uncontrolled(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        response = self.api_client.get(f"/api/field-sheets/{created.data['id']}/pdf/")
        self.assertEqual(response.status_code, 200)
        sheet = FieldSheet.objects.get(id=created.data["id"])
        pdf_bytes = Path(sheet.pdf.path).read_bytes()
        self.assertIn(b"BORRADOR - DOCUMENTO NO CONTROLADO", pdf_bytes)
        self.assertNotIn(b"Pendiente", pdf_bytes)

    def test_pdf_adds_pages_after_eight_samples(self):
        payload = self.payload()
        base_sample = payload["field_samples"][0]
        payload["field_samples"] = []
        for sequence in range(1, 10):
            sample = {
                **base_sample,
                "sequence": sequence,
                "sample_number": str(sequence),
                "sample_identifier": f"FW-HC-001-M{sequence:02d}",
                "delivery_note": f"REM-{sequence:02d}",
                "specimens": [
                    {
                        **base_sample["specimens"][0],
                        "specimen_identifier": f"FW-HC-001-M{sequence:02d}-C01-28D",
                    }
                ],
            }
            payload["field_samples"].append(sample)
        created = self.api_client.post("/api/field-sheets/sync/", payload, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        response = self.api_client.get(f"/api/field-sheets/{created.data['id']}/pdf/")
        self.assertEqual(response.status_code, 200)
        pdf_bytes = Path(FieldSheet.objects.get(id=created.data["id"]).pdf.path).read_bytes()
        self.assertIn(b"/Count 3", pdf_bytes)
        self.assertIn(b"REM-09", pdf_bytes)

    def test_valid_version_updates_existing_draft(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        payload = self.payload()
        payload["version"] = created.data["version"]
        payload["general_observations"] = "Actualizacion movil vigente"
        updated = self.api_client.post("/api/field-sheets/sync/", payload, format="json")
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data["general_observations"], "Actualizacion movil vigente")

    def test_expired_field_equipment_prevents_submission(self):
        expired = Equipment.objects.create(
            code="FW-EQ-EXP",
            name="Termometro vencido",
            equipment_type=Equipment.EquipmentType.THERMOMETER,
        )
        Calibration.objects.create(
            code="FW-CAL-EXP",
            equipment=expired,
            provider="Proveedor",
            certificate_number="VENCIDO",
            valid_from=self.sampled_at.date() - timezone.timedelta(days=30),
            valid_until=self.sampled_at.date() - timezone.timedelta(days=1),
        )
        payload = self.payload()
        payload["equipment_usages"] = [
            {
                "equipment": expired.id,
                "equipment_name": expired.name,
                "equipment_identifier": expired.code,
                "used": True,
                "verification_notes": "",
            }
        ]
        created = self.api_client.post("/api/field-sheets/sync/", payload, format="json")
        self.assertEqual(created.status_code, 400)
        self.assertIn("calibracion vigente", str(created.data).lower())

    def test_field_equipment_readiness_reports_pending_reasons(self):
        pending = Equipment.objects.create(
            code="FW-EQ-PENDING",
            name="Cono pendiente",
            equipment_type=Equipment.EquipmentType.SLUMP_CONE,
            blocked=True,
        )
        response = self.api_client.get("/api/equipment/field-readiness/")
        self.assertEqual(response.status_code, 200)
        item = next(record for record in response.data["items"] if record["id"] == pending.id)
        self.assertFalse(item["ready"])
        self.assertIn("Bloqueado", item["reasons"])
        self.assertIn("Sin identificacion/serie", item["reasons"])
        self.assertIn("Sin vigencia", item["reasons"])

    def test_field_workflow_enforces_separated_roles(self):
        def role_user(username, role):
            user = get_user_model().objects.create_user(username, password="RolePass123!")
            group, _ = Group.objects.get_or_create(name=role)
            user.groups.add(group)
            return user

        field_tech = role_user("field-role", "Tecnico de campo")
        quality = role_user("quality-role", "Calidad")
        reviewer = role_user("review-role", "Revisor")
        field_api = APIClient()
        field_api.force_authenticate(field_tech)
        quality_api = APIClient()
        quality_api.force_authenticate(quality)
        reviewer_api = APIClient()
        reviewer_api.force_authenticate(reviewer)

        created = field_api.post("/api/field-sheets/sync/", self.payload(), format="json")
        self.assertEqual(created.status_code, 201, created.data)
        sheet_id = created.data["id"]
        submitted = field_api.post(
            f"/api/field-sheets/{sheet_id}/submit/",
            {"password": "RolePass123!"},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)
        denied_review = field_api.post(
            f"/api/field-sheets/{sheet_id}/review/",
            {"password": "RolePass123!"},
            format="json",
        )
        self.assertEqual(denied_review.status_code, 403)
        reviewed = quality_api.post(
            f"/api/field-sheets/{sheet_id}/review/",
            {"password": "RolePass123!"},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200)
        approved = reviewer_api.post(
            f"/api/field-sheets/{sheet_id}/approve/",
            {"password": "RolePass123!"},
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data["workflow_status"], FieldSheet.WorkflowStatus.APPROVED)

    def test_revision_history_keeps_approved_original(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        sheet_id = created.data["id"]
        for action in ["submit", "review", "approve"]:
            response = self.api_client.post(
                f"/api/field-sheets/{sheet_id}/{action}/",
                {"password": "pass12345"},
                format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
        revised = self.api_client.post(f"/api/field-sheets/{sheet_id}/revise/", {}, format="json")
        self.assertEqual(revised.status_code, 201)
        history = self.api_client.get(f"/api/field-sheets/{revised.data['id']}/history/")
        self.assertEqual(history.status_code, 200)
        self.assertEqual(len(history.data), 2)
        self.assertEqual(history.data[0]["workflow_status"], FieldSheet.WorkflowStatus.APPROVED)
        self.assertEqual(history.data[1]["supersedes"], sheet_id)

    def test_repeated_offline_retry_without_version_does_not_overwrite_server(self):
        original = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        self.assertEqual(original.status_code, 201)
        sheet = FieldSheet.objects.get(id=original.data["id"])
        sheet.general_observations = "Dato confirmado en servidor"
        sheet.save()

        retry = self.payload()
        retry["general_observations"] = "Copia offline anterior"
        repeated = self.api_client.post("/api/field-sheets/sync/", retry, format="json")

        self.assertEqual(repeated.status_code, 200)
        sheet.refresh_from_db()
        self.assertEqual(sheet.general_observations, "Dato confirmado en servidor")
        self.assertEqual(FieldSheet.objects.filter(local_uuid=sheet.local_uuid).count(), 1)

    def test_approval_is_atomic_when_pdf_write_fails(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        sheet_id = created.data["id"]
        for action in ["submit", "review"]:
            response = self.api_client.post(
                f"/api/field-sheets/{sheet_id}/{action}/",
                {"password": "pass12345"},
                format="json",
            )
            self.assertEqual(response.status_code, 200)

        with patch("pathlib.Path.write_bytes", side_effect=OSError("Disco sin espacio")):
            failed = self.api_client.post(
                f"/api/field-sheets/{sheet_id}/approve/",
                {"password": "pass12345"},
                format="json",
            )
        self.assertEqual(failed.status_code, 503)
        self.assertIn("almacenar", str(failed.data).lower())

        sheet = FieldSheet.objects.get(id=sheet_id)
        self.assertEqual(sheet.workflow_status, FieldSheet.WorkflowStatus.REVIEWED)
        field_sample = sheet.field_samples.get()
        self.assertIsNone(field_sample.sample_id)
        self.assertIsNone(field_sample.specimens.get().cylinder_id)

    def test_repeated_approval_cannot_duplicate_operational_records(self):
        created = self.api_client.post("/api/field-sheets/sync/", self.payload(), format="json")
        sheet_id = created.data["id"]
        for action in ["submit", "review", "approve"]:
            response = self.api_client.post(
                f"/api/field-sheets/{sheet_id}/{action}/",
                {"password": "pass12345"},
                format="json",
            )
            self.assertEqual(response.status_code, 200)
        repeated = self.api_client.post(
            f"/api/field-sheets/{sheet_id}/approve/",
            {"password": "pass12345"},
            format="json",
        )
        self.assertEqual(repeated.status_code, 400)
        self.assertEqual(Sample.objects.filter(field_sheet_id=sheet_id).count(), 1)
        self.assertEqual(ConcreteCylinder.objects.filter(field_specimen__field_sample__field_sheet_id=sheet_id).count(), 1)

    def test_maximum_supported_load_creates_six_specimens_per_sample(self):
        payload = self.payload()
        base_sample = payload["field_samples"][0]
        payload["field_samples"] = []
        for sample_sequence in range(1, 10):
            sample_identifier = f"FW-HC-001-M{sample_sequence:02d}"
            specimens = []
            for specimen_sequence in range(1, 7):
                age_days = 7 if specimen_sequence <= 2 else 28
                specimens.append(
                    {
                        "sequence": specimen_sequence,
                        "specimen_identifier": (
                            f"{sample_identifier}-C{specimen_sequence:02d}-{age_days}D"
                        ),
                        "mold_type": "cylinder_15x30",
                        "mold_identifier": f"M-{sample_sequence:02d}-{specimen_sequence:02d}",
                        "age_days": age_days,
                        "scheduled_test_date": (
                            self.sampled_at + timezone.timedelta(days=age_days)
                        ).date().isoformat(),
                        "date_override_reason": "",
                    }
                )
            payload["field_samples"].append(
                {
                    **base_sample,
                    "sequence": sample_sequence,
                    "sample_number": str(sample_sequence),
                    "sample_identifier": sample_identifier,
                    "delivery_note": f"REM-{sample_sequence:02d}",
                    "specimens": specimens,
                }
            )

        created = self.api_client.post("/api/field-sheets/sync/", payload, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        sheet_id = created.data["id"]
        self.assertEqual(FieldSpecimen.objects.filter(field_sample__field_sheet_id=sheet_id).count(), 54)
        pdf = self.api_client.get(f"/api/field-sheets/{sheet_id}/pdf/")
        self.assertEqual(pdf.status_code, 200)
        self.assertIn(b"/Count 3", Path(FieldSheet.objects.get(id=sheet_id).pdf.path).read_bytes())

    def test_invalid_specimen_seventh_position_is_rejected(self):
        payload = self.payload()
        specimen = payload["field_samples"][0]["specimens"][0].copy()
        specimen["sequence"] = 7
        specimen["specimen_identifier"] = "FW-HC-001-M01-C07-28D"
        payload["field_samples"][0]["specimens"] = [specimen]
        response = self.api_client.post("/api/field-sheets/sync/", payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("1 y 6", str(response.data))

    def test_midnight_local_sampling_keeps_expected_calendar_date(self):
        local_sampled_at = timezone.make_aware(
            timezone.datetime(2026, 6, 18, 23, 30),
            timezone.get_current_timezone(),
        )
        payload = self.payload()
        payload["sampled_at"] = local_sampled_at.isoformat()
        payload["field_samples"][0]["specimens"][0]["scheduled_test_date"] = "2026-07-16"
        response = self.api_client.post("/api/field-sheets/sync/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        specimen = FieldSpecimen.objects.get(field_sample__field_sheet_id=response.data["id"])
        self.assertEqual(specimen.expected_test_date().isoformat(), "2026-07-16")


class PilotSeedTests(TestCase):
    def test_seed_pilot_data_is_idempotent_and_creates_role_users(self):
        output = StringIO()
        call_command("seed_pilot_data", password="Temporal123!", stdout=output)
        call_command("seed_pilot_data", password="Temporal123!", stdout=output)

        User = get_user_model()
        for username, role in PILOT_USERS.items():
            user = User.objects.get(username=username)
            self.assertTrue(user.check_password("Temporal123!"))
            self.assertTrue(user.groups.filter(name=role).exists())

        self.assertEqual(Client.objects.filter(code="PIL-CLI-001").count(), 1)
        self.assertEqual(ServiceRequest.objects.filter(code="PIL-SOL-001").count(), 1)
        self.assertEqual(FieldSheet.objects.filter(code="PIL-HC-001").count(), 1)
        self.assertEqual(Sample.objects.filter(code="PIL-MUE-001").count(), 1)
        self.assertEqual(ConcreteCylinder.objects.filter(code__startswith="PIL-MUE-001-C").count(), 3)
        self.assertEqual(CompressionTest.objects.filter(code="PIL-ENS-001").count(), 1)
        self.assertEqual(InventoryMovement.objects.filter(code="PIL-MOV-001").count(), 1)
        self.assertEqual(RequirementCatalog.objects.filter(code="PIL-REQ-17025-7.5").count(), 1)

    def test_seed_field_equipment_creates_blocked_catalog_idempotently(self):
        call_command("seed_field_equipment")
        call_command("seed_field_equipment")
        self.assertEqual(
            Equipment.objects.filter(code__in=[item[0] for item in FIELD_EQUIPMENT]).count(),
            len(FIELD_EQUIPMENT),
        )
        self.assertFalse(
            Equipment.objects.filter(code__in=[item[0] for item in FIELD_EQUIPMENT], blocked=False).exists()
        )


class PilotWorkflowTests(TestCase):
    password = "PilotPass123!"

    def create_role_user(self, username, role):
        user = get_user_model().objects.create_user(username=username, password=self.password)
        group, _ = Group.objects.get_or_create(name=role)
        user.groups.add(group)
        return user

    def client_for(self, user):
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    def test_complete_role_separated_workflow(self):
        capturist = self.create_role_user("pilot_capturist", "Capturista")
        field_tech = self.create_role_user("pilot_field", "Tecnico de campo")
        lab_tech = self.create_role_user("pilot_lab", "Tecnico de laboratorio")
        quality = self.create_role_user("pilot_quality", "Calidad")
        reviewer = self.create_role_user("pilot_reviewer", "Revisor")
        reader = self.create_role_user("pilot_reader", "Cliente/consulta")

        quality_api = self.client_for(quality)
        equipment = quality_api.post(
            "/api/equipment/",
            {
                "code": "FLOW-EQ-001",
                "name": "Prensa flujo piloto",
                "equipment_type": Equipment.EquipmentType.COMPRESSION_MACHINE,
                "serial_number": "FLOW-SN-001",
                "location": "Laboratorio",
                "blocked": False,
            },
            format="json",
        )
        self.assertEqual(equipment.status_code, 201)
        calibration = quality_api.post(
            "/api/calibrations/",
            {
                "code": "FLOW-CAL-001",
                "equipment": equipment.data["id"],
                "provider": "Proveedor acreditado",
                "certificate_number": "FLOW-CERT-001",
                "valid_from": (timezone.localdate() - timezone.timedelta(days=1)).isoformat(),
                "valid_until": (timezone.localdate() + timezone.timedelta(days=365)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(calibration.status_code, 201)

        capturist_api = self.client_for(capturist)
        client = capturist_api.post(
            "/api/clients/",
            {"code": "FLOW-CLI-001", "name": "Cliente flujo piloto"},
            format="json",
        )
        self.assertEqual(client.status_code, 201)
        project = capturist_api.post(
            "/api/projects/",
            {
                "code": "FLOW-OBR-001",
                "client": client.data["id"],
                "name": "Obra flujo piloto",
                "location": "Cancun",
            },
            format="json",
        )
        self.assertEqual(project.status_code, 201)
        service_request = capturist_api.post(
            "/api/service-requests/",
            {
                "code": "FLOW-SOL-001",
                "project": project.data["id"],
                "requested_by": "Residente piloto",
                "service_description": "Ensayo de cilindros a compresion",
            },
            format="json",
        )
        self.assertEqual(service_request.status_code, 201)

        cast_at = timezone.now() - timezone.timedelta(days=28)
        field_api = self.client_for(field_tech)
        field_sheet = field_api.post(
            "/api/field-sheets/",
            {
                "code": "FLOW-HC-001",
                "service_request": service_request.data["id"],
                "sampled_at": cast_at.isoformat(),
                "sampler": "Tecnico de campo",
                "concrete_element": "Losa piloto",
                "slump_cm": "12.00",
                "temperature_c": "27.50",
            },
            format="json",
        )
        self.assertEqual(field_sheet.status_code, 201)
        sample = field_api.post(
            "/api/samples/",
            {
                "code": "FLOW-MUE-001",
                "service_request": service_request.data["id"],
                "field_sheet": field_sheet.data["id"],
                "cast_at": cast_at.isoformat(),
                "concrete_mix": "f'c 250 kg/cm2",
                "custody_notes": "Sin desviaciones",
            },
            format="json",
        )
        self.assertEqual(sample.status_code, 201)

        cylinders = capturist_api.post(
            "/api/cylinders/batch-create/",
            {
                "sample": sample.data["id"],
                "count": 1,
                "start_number": 1,
                "target_age_days": 28,
                "pool_location_prefix": "Pileta Flujo",
                "pool_start_position": 1,
                "diameter_mm": "150.00",
                "height_mm": "300.00",
            },
            format="json",
        )
        self.assertEqual(cylinders.status_code, 201)
        cylinder_id = cylinders.data[0]["id"]

        lab_api = self.client_for(lab_tech)
        withdrawn = lab_api.post(
            f"/api/cylinders/{cylinder_id}/withdraw/",
            {"notes": "Retiro programado por edad"},
            format="json",
        )
        self.assertEqual(withdrawn.status_code, 200)
        test = lab_api.post(
            "/api/compression-tests/record/",
            {
                "cylinder": cylinder_id,
                "equipment": equipment.data["id"],
                "max_load_kn": "620.00",
                "fracture_type": "Tipo 2",
            },
            format="json",
        )
        self.assertEqual(test.status_code, 201)
        self.assertEqual(test.data["strength_mpa"], "35.08")

        reviewer_api = self.client_for(reviewer)
        report = reviewer_api.post(
            "/api/reports/create-and-issue/",
            {"compression_test": test.data["id"]},
            format="json",
        )
        self.assertEqual(report.status_code, 201)
        self.assertEqual(report.data["status"], Status.ISSUED)
        self.assertTrue(report.data["pdf"].endswith(".pdf"))

        reader_api = self.client_for(reader)
        visible = reader_api.get("/api/reports/")
        self.assertEqual(visible.status_code, 200)
        self.assertTrue(any(item["id"] == report.data["id"] for item in visible.data))
        denied = reader_api.post(
            f"/api/cylinders/{cylinder_id}/discard/",
            {"reason": "No autorizado"},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)

        self.assertTrue(
            AuditLog.objects.filter(
                object_type="ConcreteCylinder",
                object_id=str(cylinder_id),
                action=AuditLog.Action.WITHDRAW,
                actor=lab_tech,
            ).exists()
        )
        self.assertTrue(
            AuditLog.objects.filter(
                object_type="Report",
                object_id=str(report.data["id"]),
                action=AuditLog.Action.ISSUE,
                actor=reviewer,
            ).exists()
        )


class BackupTests(TestCase):
    def test_create_backup_archive_contains_database_media_and_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            database = root / "db.sqlite3"
            media = root / "media"
            output = root / "backups"
            database.write_text("sqlite bytes", encoding="utf-8")
            report = media / "reports" / "INF-T.pdf"
            report.parent.mkdir(parents=True)
            report.write_bytes(b"pdf")

            backup = create_backup_archive(database, media, output, filename="test-backup.zip")

            self.assertTrue(backup.exists())
            with zipfile.ZipFile(backup) as archive:
                names = set(archive.namelist())
            self.assertIn("manifest.json", names)
            self.assertIn("database/db.sqlite3", names)
            self.assertIn("media/reports/INF-T.pdf", names)

    def test_create_backup_archive_requires_database_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(CommandError):
                create_backup_archive(root / "missing.sqlite3", root / "media", root / "backups")

    def test_restore_backup_requires_confirmation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            database = root / "db.sqlite3"
            media = root / "media"
            backup_dir = root / "backups"
            database.write_text("current", encoding="utf-8")
            backup = create_backup_archive(database, media, backup_dir, filename="restore.zip")

            with self.assertRaises(CommandError):
                restore_backup_archive(backup, database, media, backup_dir, confirm=False)

    def test_restore_backup_rejects_invalid_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            database = root / "db.sqlite3"
            media = root / "media"
            backup = root / "bad.zip"
            database.write_text("current", encoding="utf-8")
            with zipfile.ZipFile(backup, "w") as archive:
                archive.writestr("database/db.sqlite3", "backup")

            with self.assertRaises(CommandError):
                restore_backup_archive(backup, database, media, root / "safety", confirm=True)

    def test_restore_backup_replaces_database_and_media_and_creates_safety_backup(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source_db = root / "source" / "db.sqlite3"
            source_media = root / "source" / "media"
            source_db.parent.mkdir(parents=True)
            source_db.write_text("backup-db", encoding="utf-8")
            source_file = source_media / "reports" / "backup.pdf"
            source_file.parent.mkdir(parents=True)
            source_file.write_bytes(b"backup-pdf")
            backup = create_backup_archive(source_db, source_media, root / "source-backups", filename="restore.zip")

            target_db = root / "target" / "db.sqlite3"
            target_media = root / "target" / "media"
            target_db.parent.mkdir(parents=True)
            target_db.write_text("current-db", encoding="utf-8")
            stale_file = target_media / "reports" / "stale.pdf"
            stale_file.parent.mkdir(parents=True)
            stale_file.write_bytes(b"stale")

            safety_backup = restore_backup_archive(backup, target_db, target_media, root / "safety", confirm=True)

            self.assertTrue(safety_backup.exists())
            self.assertEqual(target_db.read_text(encoding="utf-8"), "backup-db")
            self.assertTrue((target_media / "reports" / "backup.pdf").exists())
            self.assertFalse((target_media / "reports" / "stale.pdf").exists())
