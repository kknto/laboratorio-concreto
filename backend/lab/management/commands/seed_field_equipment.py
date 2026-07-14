from django.core.management.base import BaseCommand

from lab.models import Equipment, Status


FIELD_EQUIPMENT = [
    ("EQ-CAM-PLACA-01", "Placa de revenimiento", Equipment.EquipmentType.SLUMP_PLATE),
    ("EQ-CAM-CONO-01", "Cono de revenimiento", Equipment.EquipmentType.SLUMP_CONE),
    ("EQ-CAM-VARILLA-01", "Varilla larga", Equipment.EquipmentType.TAMPING_ROD),
    ("EQ-CAM-VARILLA-CORTA-01", "Varilla corta", Equipment.EquipmentType.TAMPING_ROD),
    ("EQ-CAM-CUCHARON-01", "Cucharon", Equipment.EquipmentType.SCOOP),
    ("EQ-CAM-TERM-01", "Termometro de inmersion", Equipment.EquipmentType.THERMOMETER),
    ("EQ-CAM-TERM-AMB-01", "Termometro ambiente", Equipment.EquipmentType.THERMOMETER),
    ("EQ-CAM-CARRETILLA-01", "Carretilla", Equipment.EquipmentType.WHEELBARROW),
    ("EQ-CAM-AIRE-01", "Equipo de contenido de aire", Equipment.EquipmentType.AIR_METER),
    ("EQ-CAM-MAZO-01", "Mazo de goma", Equipment.EquipmentType.RUBBER_MALLET),
    ("EQ-CAM-ENRASADOR-01", "Enrasador", Equipment.EquipmentType.STRIKE_OFF_BAR),
    ("EQ-CAM-FLEX-01", "Flexometro", Equipment.EquipmentType.TAPE_MEASURE),
    ("EQ-CAM-BASCULA-01", "Bascula digital", Equipment.EquipmentType.SCALE),
    ("EQ-CAM-TARA-01", "Tara de masa unitaria", Equipment.EquipmentType.UNIT_WEIGHT_BUCKET),
    ("EQ-CAM-PLACA-ENR-01", "Placa enrasadora", Equipment.EquipmentType.STRIKE_OFF_PLATE),
]


class Command(BaseCommand):
    help = "Crea el catalogo base de equipo de campo bloqueado hasta registrar identificacion y vigencia."

    def handle(self, *args, **options):
        created_count = 0
        for code, name, equipment_type in FIELD_EQUIPMENT:
            equipment, created = Equipment.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "equipment_type": equipment_type,
                    "location": "Equipo de campo",
                    "blocked": True,
                    "status": Status.DRAFT,
                    "notes": "Completar identificacion y control metrologico antes de liberar.",
                },
            )
            if not created and equipment.blocked and not equipment.serial_number:
                equipment.name = name
                equipment.equipment_type = equipment_type
                equipment.save(update_fields=["name", "equipment_type", "updated_at"])
            created_count += int(created)
        self.stdout.write(
            self.style.SUCCESS(
                f"Catalogo de campo listo: {len(FIELD_EQUIPMENT)} registros, {created_count} nuevos. "
                "Permanecen bloqueados hasta su liberacion por Calidad."
            )
        )
