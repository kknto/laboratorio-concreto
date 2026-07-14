import json
import shutil
import zipfile
from pathlib import Path

from django.core.management.base import CommandError
from django.utils import timezone


def create_backup_archive(database_path, media_root, output_dir, filename=None):
    database_path = Path(database_path)
    media_root = Path(media_root)
    output_dir = Path(output_dir)

    if not database_path.exists():
        raise CommandError(f"No existe la base de datos: {database_path}")

    output_dir.mkdir(parents=True, exist_ok=True)
    timestamp = timezone.now().strftime("%Y%m%d-%H%M%S")
    backup_name = filename or f"concrete-lims-backup-{timestamp}.zip"
    if not backup_name.endswith(".zip"):
        backup_name = f"{backup_name}.zip"
    backup_path = output_dir / backup_name

    manifest = {
        "created_at": timezone.now().isoformat(),
        "database_file": database_path.name,
        "media_root": str(media_root),
        "format": "concrete-lims-backup-v1",
    }

    with zipfile.ZipFile(backup_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("manifest.json", json.dumps(manifest, indent=2, sort_keys=True))
        archive.write(database_path, f"database/{database_path.name}")
        if media_root.exists():
            for file_path in sorted(path for path in media_root.rglob("*") if path.is_file()):
                archive.write(file_path, f"media/{file_path.relative_to(media_root).as_posix()}")

    return backup_path


def restore_backup_archive(backup_path, database_path, media_root, safety_backup_dir, confirm=False):
    if not confirm:
        raise CommandError("Restauracion cancelada. Ejecuta con --confirm para reemplazar datos.")

    backup_path = Path(backup_path)
    database_path = Path(database_path)
    media_root = Path(media_root)
    safety_backup_dir = Path(safety_backup_dir)

    if not backup_path.exists():
        raise CommandError(f"No existe el respaldo: {backup_path}")

    with zipfile.ZipFile(backup_path) as archive:
        names = set(archive.namelist())
        if "manifest.json" not in names:
            raise CommandError("El respaldo no contiene manifest.json.")
        try:
            manifest = json.loads(archive.read("manifest.json").decode("utf-8"))
        except json.JSONDecodeError as exc:
            raise CommandError("manifest.json no es JSON valido.") from exc
        if manifest.get("format") != "concrete-lims-backup-v1":
            raise CommandError("Formato de respaldo no soportado.")

        database_entries = [name for name in names if name.startswith("database/") and not name.endswith("/")]
        if len(database_entries) != 1:
            raise CommandError("El respaldo debe contener exactamente una base en database/.")

        safety_backup = create_backup_archive(
            database_path=database_path,
            media_root=media_root,
            output_dir=safety_backup_dir,
            filename=f"pre-restore-{timezone.now():%Y%m%d-%H%M%S}.zip",
        )

        database_path.parent.mkdir(parents=True, exist_ok=True)
        with archive.open(database_entries[0]) as source, database_path.open("wb") as target:
            shutil.copyfileobj(source, target)

        if media_root.exists():
            shutil.rmtree(media_root)
        media_root.mkdir(parents=True, exist_ok=True)
        for name in sorted(names):
            if not name.startswith("media/") or name.endswith("/"):
                continue
            relative = Path(name).relative_to("media")
            target_path = media_root / relative
            target_path.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(name) as source, target_path.open("wb") as target:
                shutil.copyfileobj(source, target)

    return safety_backup
