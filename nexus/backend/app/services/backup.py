"""Резервные копии локальной базы SQLite.

Копия — zip-архив: снимок базы (через встроенный механизм SQLite backup, безопасно во время работы),
опубликованные сайты и файл manifest.json. Хранятся в BACKUP_DIR, старше BACKUP_KEEP_DAYS удаляются
(последние 5 копий не удаляются никогда). Для PostgreSQL копии делает отдельный сервис docker-compose.
"""
from __future__ import annotations

import json
import shutil
import sqlite3
import tempfile
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy.engine import make_url

from ..config import get_settings

KEEP_ALWAYS = 5


def sqlite_path(url: str | None = None) -> Path | None:
    """Путь к файлу SQLite или None, если база не SQLite (или в памяти)."""
    u = make_url(url or get_settings().database_url)
    if u.get_backend_name() != "sqlite" or not u.database or u.database == ":memory:":
        return None
    return Path(u.database).expanduser().resolve()


def backup_dir() -> Path:
    d = Path(get_settings().backup_dir).expanduser().resolve()
    d.mkdir(parents=True, exist_ok=True)
    return d


def available() -> bool:
    return sqlite_path() is not None


def make_backup(reason: str = "manual") -> Path:
    db_file = sqlite_path()
    if db_file is None:
        raise RuntimeError("Встроенные копии делаются только для локальной базы SQLite. Для PostgreSQL работает сервис backup в docker-compose.")
    if not db_file.exists():
        raise RuntimeError(f"Файл базы не найден: {db_file}")
    stamp = datetime.now().strftime("%Y-%m-%d_%H%M%S")
    target = backup_dir() / f"nexus-{stamp}-{reason}.zip"
    publish = Path(get_settings().publish_dir).expanduser().resolve()
    with tempfile.TemporaryDirectory() as tmp:
        snap = Path(tmp) / "nexus.db"
        src = sqlite3.connect(str(db_file), timeout=30)
        dst = sqlite3.connect(str(snap))
        try:
            src.backup(dst)  # целостный снимок даже во время записи
        finally:
            dst.close()
            src.close()
        files = 0
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(snap, "nexus.db")
            if publish.is_dir():
                for f in publish.rglob("*"):
                    if f.is_file():
                        z.write(f, f"published/{f.relative_to(publish).as_posix()}")
                        files += 1
            z.writestr("manifest.json", json.dumps({
                "created_at": datetime.now().isoformat(timespec="seconds"), "reason": reason,
                "database": db_file.name, "published_files": files, "format": 1}, ensure_ascii=False, indent=1))
    prune()
    return target


def list_backups() -> list[dict]:
    d = backup_dir()
    out = []
    for f in sorted(d.glob("nexus-*.zip"), key=lambda p: p.stat().st_mtime, reverse=True):
        st = f.stat()
        out.append({"name": f.name, "size": st.st_size, "created_at": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds")})
    return out


def prune() -> list[str]:
    keep_days = max(1, int(get_settings().backup_keep_days))
    cutoff = datetime.now() - timedelta(days=keep_days)
    files = sorted(backup_dir().glob("nexus-*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)
    removed = []
    for f in files[KEEP_ALWAYS:]:
        if datetime.fromtimestamp(f.stat().st_mtime) < cutoff:
            f.unlink(missing_ok=True)
            removed.append(f.name)
    return removed


def restore(archive: Path) -> Path:
    """Восстановить базу и опубликованные сайты из архива. Запускать при ОСТАНОВЛЕННОМ NEXUS.

    Перед восстановлением текущее состояние сохраняется в отдельную копию «before-restore».
    """
    db_file = sqlite_path()
    if db_file is None:
        raise RuntimeError("Восстановление из архива поддерживается только для локальной базы SQLite.")
    archive = Path(archive).expanduser().resolve()
    with zipfile.ZipFile(archive) as z:
        names = z.namelist()
        if "nexus.db" not in names:
            raise RuntimeError("В архиве нет nexus.db — это не копия NEXUS.")
        safety = make_backup("before-restore") if db_file.exists() else None
        for suffix in ("-wal", "-shm"):
            Path(str(db_file) + suffix).unlink(missing_ok=True)
        db_file.parent.mkdir(parents=True, exist_ok=True)
        with z.open("nexus.db") as src, open(db_file, "wb") as dst:
            shutil.copyfileobj(src, dst)
        publish = Path(get_settings().publish_dir).expanduser().resolve()
        pub = [n for n in names if n.startswith("published/") and not n.endswith("/")]
        if pub:
            publish.mkdir(parents=True, exist_ok=True)
            for n in pub:
                rel = Path(n).relative_to("published")
                dest = (publish / rel).resolve()
                if publish not in dest.parents:  # защита от путей вида ../
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                with z.open(n) as src, open(dest, "wb") as dst:
                    shutil.copyfileobj(src, dst)
    return safety or archive
