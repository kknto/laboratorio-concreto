from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from lab.backups import create_backup_archive


class Command(BaseCommand):
    help = "Genera un respaldo ZIP de la base SQLite y la carpeta media."

    def add_arguments(self, parser):
        parser.add_argument("--output-dir", default=str(settings.BACKUP_ROOT), help="Directorio donde se guardara el ZIP.")
        parser.add_argument("--filename", default="", help="Nombre opcional del archivo ZIP.")

    def handle(self, *args, **options):
        database = settings.DATABASES["default"]
        engine = database.get("ENGINE", "")
        if "sqlite3" not in engine:
            raise CommandError("create_backup soporta SQLite. Para PostgreSQL se debe configurar pg_dump en una fase posterior.")

        backup_path = create_backup_archive(
            database_path=database["NAME"],
            media_root=settings.MEDIA_ROOT,
            output_dir=options["output_dir"],
            filename=options["filename"] or None,
        )
        self.stdout.write(self.style.SUCCESS(f"Respaldo creado: {backup_path}"))
