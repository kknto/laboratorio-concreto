from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand
from django.utils import timezone

from lab.models import (
    Calibration,
    Client,
    CompressionTest,
    ConcreteCylinder,
    Equipment,
    FieldSheet,
    InventoryItem,
    InventoryMovement,
    Project,
    Report,
    RequirementCatalog,
    Sample,
    ServiceRequest,
    Status,
)


ROLES = [
    "Administrador",
    "Calidad",
    "Jefe de laboratorio",
    "Tecnico de campo",
    "Tecnico de laboratorio",
    "Capturista",
    "Revisor",
    "Cliente/consulta",
]


class Command(BaseCommand):
    help = "Crea roles, usuario demo y datos iniciales del laboratorio."

    def handle(self, *args, **options):
        User = get_user_model()
        for role in ROLES:
            Group.objects.get_or_create(name=role)

        admin, created = User.objects.get_or_create(username="admin", defaults={"email": "admin@laboratorio.local"})
        if created:
            admin.set_password("admin12345")
            admin.is_staff = True
            admin.is_superuser = True
            admin.save()
        admin.groups.add(Group.objects.get(name="Administrador"))

        clauses = [
            ("REQ-17025-7.5", "7.5", "Registros tecnicos", "Bitacora, datos fuente y control de cambios."),
            ("REQ-17025-7.6", "7.6", "Evaluacion de incertidumbre", "Criterio documentado por metodo cuando aplique."),
            ("REQ-17025-7.8", "7.8", "Informes de resultados", "Folio, revision, aprobacion y emision controlada."),
            ("REQ-EMA-TRAZ", "EMA", "Trazabilidad metrologica", "Certificados y vigencias de equipos criticos."),
            ("REQ-EMA-EA", "EMA", "Ensayos de aptitud", "Plan, resultados y acciones derivadas."),
        ]
        for code, clause, title, hint in clauses:
            RequirementCatalog.objects.get_or_create(
                code=code,
                defaults={"clause": clause, "title": title, "evidence_hint": hint, "created_by": admin},
            )

        client, _ = Client.objects.get_or_create(
            code="CLI-0001",
            defaults={"name": "Cliente demo", "contact_name": "Responsable de obra", "email": "cliente@example.com"},
        )
        project, _ = Project.objects.get_or_create(
            code="OBR-0001",
            defaults={"client": client, "name": "Obra demo", "location": "Cancun, Q. Roo", "contract_number": "CT-001"},
        )
        request, _ = ServiceRequest.objects.get_or_create(
            code="SOL-0001",
            defaults={"project": project, "requested_by": "Residente de obra"},
        )
        cast_at = timezone.now() - timezone.timedelta(days=28)
        field_sheet, _ = FieldSheet.objects.get_or_create(
            code="HC-0001",
            defaults={
                "service_request": request,
                "sampled_at": cast_at,
                "sampler": "Tecnico demo",
                "concrete_element": "Losa nivel 1",
                "slump_cm": Decimal("12.00"),
                "temperature_c": Decimal("27.50"),
            },
        )
        sample, _ = Sample.objects.get_or_create(
            code="MUE-0001",
            defaults={
                "service_request": request,
                "field_sheet": field_sheet,
                "cast_at": cast_at,
                "concrete_mix": "f'c 250 kg/cm2",
                "custody_notes": "Recepcion sin desviaciones.",
            },
        )
        cylinder, _ = ConcreteCylinder.objects.get_or_create(
            code="CIL-0001",
            defaults={
                "sample": sample,
                "specimen_number": 1,
                "pool_location": "Pileta A-01",
                "state": ConcreteCylinder.CylinderState.READY,
            },
        )
        cylinder.specimen_number = 1
        cylinder.label_code = "MUE-0001-01-28D"
        cylinder.save()
        cylinder_due, _ = ConcreteCylinder.objects.get_or_create(
            code="CIL-0002",
            defaults={
                "sample": sample,
                "specimen_number": 2,
                "pool_location": "Pileta A-02",
                "state": ConcreteCylinder.CylinderState.CURING,
            },
        )
        cylinder_due.specimen_number = 2
        cylinder_due.label_code = "MUE-0001-02-28D"
        cylinder_due.save()
        cylinder_due_next, _ = ConcreteCylinder.objects.get_or_create(
            code="CIL-0003",
            defaults={
                "sample": sample,
                "specimen_number": 3,
                "pool_location": "Pileta A-03",
                "state": ConcreteCylinder.CylinderState.CURING,
            },
        )
        if cylinder_due_next.state not in {
            ConcreteCylinder.CylinderState.TESTED,
            ConcreteCylinder.CylinderState.DISCARDED,
        }:
            cylinder_due_next.specimen_number = 3
            cylinder_due_next.label_code = "MUE-0001-03-28D"
            cylinder_due_next.state = ConcreteCylinder.CylinderState.CURING
            cylinder_due_next.save()
        cylinder_due_extra, _ = ConcreteCylinder.objects.get_or_create(
            code="CIL-0004",
            defaults={
                "sample": sample,
                "specimen_number": 4,
                "pool_location": "Pileta A-04",
                "state": ConcreteCylinder.CylinderState.CURING,
            },
        )
        if cylinder_due_extra.state not in {
            ConcreteCylinder.CylinderState.TESTED,
            ConcreteCylinder.CylinderState.DISCARDED,
        }:
            cylinder_due_extra.specimen_number = 4
            cylinder_due_extra.label_code = "MUE-0001-04-28D"
            cylinder_due_extra.state = ConcreteCylinder.CylinderState.CURING
            cylinder_due_extra.save()
        equipment, _ = Equipment.objects.get_or_create(
            code="EQ-COMP-001",
            defaults={
                "name": "Prensa de compresion demo",
                "equipment_type": Equipment.EquipmentType.COMPRESSION_MACHINE,
                "serial_number": "SN-DEMO-001",
            },
        )
        Calibration.objects.get_or_create(
            code="CAL-0001",
            defaults={
                "equipment": equipment,
                "provider": "Proveedor acreditado demo",
                "certificate_number": "CERT-0001",
                "valid_from": timezone.localdate() - timezone.timedelta(days=30),
                "valid_until": timezone.localdate() + timezone.timedelta(days=335),
            },
        )
        test, _ = CompressionTest.objects.get_or_create(
            code="ENS-0001",
            defaults={
                "cylinder": cylinder,
                "equipment": equipment,
                "max_load_kn": Decimal("620.00"),
                "status": Status.REVIEW,
            },
        )
        Report.objects.get_or_create(
            code="REP-0001",
            defaults={"service_request": request, "compression_test": test, "folio": "INF-2026-0001", "status": Status.DRAFT},
        )
        item, _ = InventoryItem.objects.get_or_create(
            code="INV-0001",
            defaults={"name": "Moldes cilindricos 15x30", "category": "Moldes", "unit": "pieza", "minimum_quantity": 6},
        )
        if item.current_quantity == 0:
            InventoryMovement.objects.create(
                code="MOV-0001",
                item=item,
                movement_type=InventoryMovement.MovementType.IN,
                quantity=12,
                reason="Carga inicial",
            )

        self.stdout.write(self.style.SUCCESS("Datos iniciales listos. Usuario: admin / admin12345"))
