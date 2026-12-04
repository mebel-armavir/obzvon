"""Локальный запуск NEXUS AI на своём компьютере: python -m app.local

Один процесс: сайт + API + фоновый исполнитель (поток). База — SQLite в папке данных.
Обычно вызывается из nexus/nexus.py (скрипт запуска), который готовит окружение и переменные.
"""
from __future__ import annotations

import getpass
import logging
import os
import sys
import threading
import webbrowser
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory

from . import db as dbmod
from .config import get_settings
from .models import User
from .security import hash_password, validate_password_strength
from .services import backup

log = logging.getLogger("nexus.local")
BACKEND = Path(__file__).resolve().parent.parent


def _alembic_cfg() -> Config:
    return Config(str(BACKEND / "alembic.ini"))


def migrate() -> None:
    """Обновить структуру базы. Перед обновлением существующей базы — резервная копия."""
    cfg = _alembic_cfg()
    head = ScriptDirectory.from_config(cfg).get_current_head()
    with dbmod.engine.connect() as conn:
        current = MigrationContext.configure(conn).get_current_revision()
    if current == head:
        return
    db_file = backup.sqlite_path()
    if current is not None and db_file and db_file.exists():
        path = backup.make_backup("before-update")
        print(f"  Перед обновлением базы сделана копия: {path}")
    command.upgrade(cfg, "head")


def ensure_owner() -> None:
    with dbmod.SessionLocal() as db:
        if db.query(User).count():
            return
        cfg = get_settings()
        if cfg.owner_email and cfg.owner_password:
            return  # владельца создаст bootstrap из .env
        if not sys.stdin or not sys.stdin.isatty():
            sys.exit("Нет владельца. Запустите NEXUS из окна терминала, чтобы задать логин и пароль.")
        print("\n  Первый запуск: создайте вход владельца (данные хранятся только на этом компьютере).")
        while True:
            email = input("  Логин (e-mail): ").strip().lower()
            if "@" in email:
                break
            print("  Введите e-mail, например denis@mail.ru")
        while True:
            p1 = getpass.getpass("  Пароль (не короче 10 символов, буквы и цифры; при вводе не отображается): ")
            if err := validate_password_strength(p1):
                print(f"  {err}")
                continue
            if getpass.getpass("  Повторите пароль: ") != p1:
                print("  Пароли не совпадают")
                continue
            break
        db.add(User(email=email, password_hash=hash_password(p1), role="owner"))
        db.commit()
        print("  Владелец создан.\n")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    cfg = get_settings()
    host = os.environ.get("NEXUS_HOST", "127.0.0.1")
    port = int(os.environ.get("NEXUS_PORT", "8000"))

    migrate()
    ensure_owner()
    from .bootstrap import bootstrap
    with dbmod.SessionLocal() as db:
        bootstrap(db)  # агенты и автоматизации — до старта фонового исполнителя

    import uvicorn

    from .main import app
    from .worker import run_loop

    stop = threading.Event()
    worker = None
    if cfg.embedded_worker:
        worker = threading.Thread(target=run_loop, args=(stop.is_set,), name="nexus-worker", daemon=True)
        worker.start()

    url = f"http://{'localhost' if host in ('127.0.0.1', '0.0.0.0') else host}:{port}/"
    print(f"\n  NEXUS AI работает: {url}\n  Данные: {backup.sqlite_path() or cfg.database_url}\n"
          "  Чтобы остановить — закройте это окно или нажмите Ctrl+C.\n")
    if os.environ.get("NEXUS_OPEN_BROWSER", "1") == "1":
        threading.Timer(2.0, lambda: webbrowser.open(url)).start()
    try:
        uvicorn.run(app, host=host, port=port, log_level="warning")
    finally:
        stop.set()
        if worker:
            worker.join(timeout=10)


if __name__ == "__main__":
    main()
