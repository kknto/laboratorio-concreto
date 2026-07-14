from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from lab.backups import restore_backup_archive


class Command(BaseCommand):
    help = "Restaura un respaldo ZIP de Concrete LIMS. Requiere --confirm."

    def add_arguments(self, parser):
        parser.add_argument("backup_path", help="Ruta del ZIP de respaldo a restaurar.")
        parser.add_argument("--confirm", action="store_true", help="Confirma reemplazo de base de datos y media.")
        parser.add_argument(
            "--safety-backup-dir",
            default=str(settings.BACKUP_ROOT),
            help="Directorio donde se guardara el respaldo previo automatico.",
        )

    def handle(self, *args, **options):
        database = settings.DATABASES["default"]
        engine = database.get("ENGINE", "")
        if "sqlite3" not in engine:
            raise CommandError("restore_backup soporta SQLite. Para PostgreSQL se debe configurar pg_restore en una fase posterior.")

        safety_backup = restore_backup_archive(
            backup_path=options["backup_path"],
            database_path=database["NAME"],
            media_root=settings.MEDIA_ROOT,
            safety_backup_dir=options["safety_backup_dir"],
            confirm=options["confirm"],
        )
        self.stdout.write(self.style.SUCCESS(f"Restauracion completada. Respaldo previo: {safety_backup}"))
