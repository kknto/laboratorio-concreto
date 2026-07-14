from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from lab.management.commands.seed_initial_data import ROLES
from lab.models import (
    Calibration,
    Client,
    CompressionTest,
    ConcreteCylinder,
    Document,
    Equipment,
    FieldSheet,
    InventoryItem,
    InventoryMovement,
    NonConformity,
    Project,
    RequirementCatalog,
    Sample,
    ServiceRequest,
    Status,
)


PILOT_USERS = {
    "admin_piloto": "Administrador",
    "calidad": "Calidad",
    "jefe_laboratorio": "Jefe de laboratorio",
    "tecnico_campo": "Tecnico de campo",
    "tecnico_laboratorio": "Tecnico de laboratorio",
    "capturista": "Capturista",
    "revisor": "Revisor",
    "consulta": "Cliente/consulta",
}


class Command(BaseCommand):
    help = "Crea usuarios por rol y un expediente piloto reproducible para validacion operativa."

    def add_arguments(self, parser):
        parser.add_argument("--password", default="Piloto2026!", help="Contrasena para usuarios piloto nuevos.")
        parser.add_argument(
            "--reset-passwords",
            action="store_true",
            help="Actualiza tambien la contrasena de usuarios piloto existentes.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        password = options["password"]
        reset_passwords = options["reset_passwords"]
        User = get_user_model()

        groups = {role: Group.objects.get_or_create(name=role)[0] for role in ROLES}
        for username, role in PILOT_USERS.items():
            user, created = User.objects.get_or_create(
                username=username,
                defaults={"email": f"{username}@laboratorio.local"},
            )
            if created or reset_passwords:
                user.set_password(password)
            user.is_active = True
            user.save()
            user.groups.set([groups[role]])

        requirement, _ = RequirementCatalog.objects.get_or_create(
            code="PIL-REQ-17025-7.5",
            defaults={
                "clause": "7.5",
                "title": "Registros tecnicos del piloto",
                "source": "ISO/IEC 17025:2017 / EMA",
                "evidence_hint": "Expediente piloto, bitacora y datos fuente.",
            },
        )
        document, _ = Document.objects.get_or_create(
            code="PIL-DOC-001",
            defaults={
                "title": "Procedimiento piloto de cilindros a compresion",
                "document_type": Document.DocumentType.PROCEDURE,
                "revision": "0",
                "effective_date": timezone.localdate(),
                "status": Status.REVIEW,
            },
        )
        document.requirements.add(requirement)

        client, _ = Client.objects.get_or_create(
            code="PIL-CLI-001",
            defaults={
                "name": "Constructora Caribe Piloto",
                "contact_name": "Ing. Laura Mendoza",
                "email": "obra.piloto@example.com",
                "phone": "9980000001",
            },
        )
        project, _ = Project.objects.get_or_create(
            code="PIL-OBR-001",
            defaults={
                "client": client,
                "name": "Edificio Administrativo Piloto",
                "location": "Cancun, Quintana Roo",
                "contract_number": "PIL-CT-2026-001",
            },
        )
        service_request, _ = ServiceRequest.objects.get_or_create(
            code="PIL-SOL-001",
            defaults={
                "project": project,
                "requested_by": "Ing. Laura Mendoza",
                "service_description": "Muestreo y ensayo de cilindros de concreto a compresion",
            },
        )
        cast_at = timezone.now() - timezone.timedelta(days=28)
        field_sheet, _ = FieldSheet.objects.get_or_create(
            code="PIL-HC-001",
            defaults={
                "service_request": service_request,
                "sampled_at": cast_at,
                "sampler": "Tecnico de campo piloto",
                "concrete_element": "Losa nivel 2, eje B-4",
                "slump_cm": Decimal("11.50"),
                "temperature_c": Decimal("28.00"),
                "notes": "Muestreo piloto sin desviaciones.",
            },
        )
        sample, _ = Sample.objects.get_or_create(
            code="PIL-MUE-001",
            defaults={
                "service_request": service_request,
                "field_sheet": field_sheet,
                "cast_at": cast_at,
                "concrete_mix": "f'c 250 kg/cm2",
                "custody_notes": "Cadena de custodia completa; recepcion sin danos.",
            },
        )

        equipment, _ = Equipment.objects.get_or_create(
            code="PIL-EQ-COMP-001",
            defaults={
                "name": "Prensa de compresion piloto",
                "equipment_type": Equipment.EquipmentType.COMPRESSION_MACHINE,
                "serial_number": "PIL-SN-2026-001",
                "location": "Area de ensayos",
            },
        )
        Calibration.objects.get_or_create(
            code="PIL-CAL-001",
            defaults={
                "equipment": equipment,
                "provider": "Laboratorio de calibracion piloto",
                "certificate_number": "PIL-CERT-2026-001",
                "valid_from": timezone.localdate() - timezone.timedelta(days=30),
                "valid_until": timezone.localdate() + timezone.timedelta(days=335),
            },
        )

        curing, _ = ConcreteCylinder.objects.get_or_create(
            code="PIL-MUE-001-C01",
            defaults={
                "sample": sample,
                "specimen_number": 1,
                "target_age_days": 28,
                "pool_location": "Pileta Piloto-01",
                "state": ConcreteCylinder.CylinderState.CURING,
            },
        )
        if curing.state not in {ConcreteCylinder.CylinderState.TESTED, ConcreteCylinder.CylinderState.DISCARDED}:
            curing.state = ConcreteCylinder.CylinderState.CURING
            curing.save()

        awaiting, _ = ConcreteCylinder.objects.get_or_create(
            code="PIL-MUE-001-C02",
            defaults={
                "sample": sample,
                "specimen_number": 2,
                "target_age_days": 28,
                "pool_location": "Pileta Piloto-02",
                "state": ConcreteCylinder.CylinderState.AWAITING_TEST,
                "withdrawn_at": timezone.now(),
                "withdrawal_notes": "Retiro preparado para prueba piloto.",
            },
        )
        if awaiting.state not in {ConcreteCylinder.CylinderState.TESTED, ConcreteCylinder.CylinderState.DISCARDED}:
            awaiting.state = ConcreteCylinder.CylinderState.AWAITING_TEST
            awaiting.withdrawn_at = awaiting.withdrawn_at or timezone.now()
            awaiting.save()

        tested, _ = ConcreteCylinder.objects.get_or_create(
            code="PIL-MUE-001-C03",
            defaults={
                "sample": sample,
                "specimen_number": 3,
                "target_age_days": 28,
                "pool_location": "Pileta Piloto-03",
                "state": ConcreteCylinder.CylinderState.AWAITING_TEST,
                "withdrawn_at": timezone.now(),
            },
        )
        CompressionTest.objects.get_or_create(
            code="PIL-ENS-001",
            defaults={
                "cylinder": tested,
                "equipment": equipment,
                "max_load_kn": Decimal("615.00"),
                "fracture_type": "Tipo 2",
                "status": Status.REVIEW,
            },
        )

        item, _ = InventoryItem.objects.get_or_create(
            code="PIL-INV-001",
            defaults={
                "name": "Moldes cilindricos 15x30",
                "category": "Moldes",
                "unit": "pieza",
                "minimum_quantity": Decimal("6.00"),
                "supplier": "Proveedor piloto",
                "lot_number": "PIL-LOTE-001",
            },
        )
        if not item.movements.filter(code="PIL-MOV-001").exists():
            InventoryMovement.objects.create(
                code="PIL-MOV-001",
                item=item,
                movement_type=InventoryMovement.MovementType.IN,
                quantity=Decimal("12.00"),
                reason="Existencia inicial para prueba piloto",
            )

        NonConformity.objects.get_or_create(
            code="PIL-NC-001",
            defaults={
                "source": NonConformity.Source.INTERNAL_AUDIT,
                "description": "Verificar evidencia de capacitacion del personal piloto.",
                "root_cause": "Expediente de capacitacion pendiente de integrar.",
                "corrective_action": "Adjuntar constancia y registrar revision por Calidad.",
                "due_date": timezone.localdate() + timezone.timedelta(days=15),
                "status": Status.REVIEW,
            },
        )

        self.stdout.write(self.style.SUCCESS("Piloto listo e idempotente."))
        self.stdout.write(f"Contrasena piloto: {password}")
        for username, role in PILOT_USERS.items():
            self.stdout.write(f"- {username}: {role}")
