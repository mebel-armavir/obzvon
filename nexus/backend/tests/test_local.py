"""Локальный режим: резервные копии SQLite, восстановление, перенос данных между базами, миграции на SQLite."""
import os
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext

from app import db as dbmod
from app.models import Automation, Company, Lead, Memory
from app.services import backup, dbcopy, scheduler

MORNING = datetime(2026, 12, 7, 7, 0, tzinfo=timezone.utc)
BACKEND = Path(__file__).resolve().parents[1]


def test_migrations_build_same_schema_on_sqlite(tmp_path):
    url = f"sqlite:///{tmp_path}/m.db"
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.attributes["database_url"] = url
    command.upgrade(cfg, "head")
    eng = dbmod.make_engine(url)
    with eng.connect() as c:
        diff = compare_metadata(MigrationContext.configure(c), dbmod.Base.metadata)
    eng.dispose()
    assert diff == [], diff


def test_backup_contains_data_and_daily_once(db):
    db.add(Memory(kind="goal", title="Цель", content="10 клиентов в месяц", source="owner", content_hash="h1"))
    db.commit()
    acts = scheduler.tick(db, MORNING)
    made = [a for a in acts if a.startswith("backup:")]
    assert len(made) == 1
    assert not [a for a in scheduler.tick(db, MORNING) if a.startswith("backup:")]  # не чаще раза в день
    assert db.query(Automation).filter_by(key="local_backup").one().last_status == "ok"
    arch = Path(backup.backup_dir()) / made[0].split(":", 1)[1]
    with zipfile.ZipFile(arch) as z:
        assert {"nexus.db", "manifest.json"} <= set(z.namelist())


def test_backup_api_and_restore(auth, db):
    r = auth.get("/api/backups")
    assert r.status_code == 200 and r.json()["available"] is True
    db.add(Memory(kind="goal", title="До копии", content="x", source="owner", content_hash="h2"))
    db.commit()
    r = auth.post("/api/backups")
    assert r.status_code == 200
    name = r.json()["file"]
    db.add(Memory(kind="goal", title="После копии", content="y", source="owner", content_hash="h3"))
    db.commit()
    db.close()
    dbmod.engine.dispose()  # как при остановленном NEXUS
    safety = backup.restore(Path(backup.backup_dir()) / name)
    assert "before-restore" in safety.name
    with dbmod.SessionLocal() as s:
        titles = {m.title for m in s.query(Memory)}
    assert "До копии" in titles and "После копии" not in titles


def test_copy_database_moves_everything(db, tmp_path):
    c = Company(name="Шиномонтаж Колесо", city="Армавир", category="шиномонтаж", dedupe_key="koleso-armavir")
    db.add(c)
    db.flush()
    db.add(Lead(company_id=c.id, stage="found"))
    db.commit()
    target = f"sqlite:///{tmp_path}/copy.db"
    counts = dbcopy.copy_database(os.environ["DATABASE_URL"], target)
    assert counts["companies"] == 1 and counts["leads"] == 1 and counts["agents"] >= 16
    eng = dbmod.make_engine(target)
    with eng.connect() as conn:
        assert conn.exec_driver_sql("select name from companies").scalar() == "Шиномонтаж Колесо"
    eng.dispose()
    # повторный перенос в непустую базу запрещён
    try:
        dbcopy.copy_database(os.environ["DATABASE_URL"], target)
        raise AssertionError("ожидалась ошибка")
    except RuntimeError as e:
        assert "не пустая" in str(e)
