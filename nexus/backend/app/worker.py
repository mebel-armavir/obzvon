"""Фоновый воркер: планировщик + очередь задач в базе.

Отдельный процесс: python -m app.worker.
Локальный режим (python -m app.local) запускает тот же цикл в потоке внутри приложения.
"""
from __future__ import annotations

import logging
import os
import signal
import socket
import time
from collections.abc import Callable
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import db as dbmod
from .models import Job
from .services import missions, reports, scheduler
from .services import settings as st
from .services.audit import audit, notify

log = logging.getLogger("nexus.worker")
WORKER_ID = f"{socket.gethostname()}:{os.getpid()}"
STALE_AFTER = timedelta(hours=2)
_stop = False


def claim_job(db: Session) -> Job | None:
    now = datetime.now(timezone.utc)
    q = (select(Job).where(Job.status == "queued", Job.run_after <= now).order_by(Job.id).limit(1))
    if db.bind.dialect.name == "postgresql":
        q = q.with_for_update(skip_locked=True)
    job = db.execute(q).scalar_one_or_none()
    if job is None:
        return None
    job.status, job.locked_by, job.attempts = "running", WORKER_ID, job.attempts + 1
    db.commit()
    return job


def requeue_stale(db: Session) -> None:
    cutoff = datetime.now(timezone.utc) - STALE_AFTER
    for j in db.query(Job).filter(Job.status == "running", Job.updated_at < cutoff).all():
        j.status, j.error = ("queued", "Перезапуск после сбоя воркера") if j.attempts < j.max_attempts else ("failed", "Зависла")
    db.commit()


def process(db: Session, job: Job) -> None:
    if job.kind == "run_mission":
        missions.run_mission(db, job.payload["mission_id"])
    elif job.kind == "daily_report":
        reports.generate(db, "daily")
    elif job.kind == "weekly_report":
        reports.generate(db, "weekly")
    elif job.kind == "autonomous_cycle":
        scheduler.autonomous_cycle(db, job.payload.get("slot", 0))
    else:
        raise ValueError(f"Неизвестный тип задачи: {job.kind}")


def run_once(db: Session) -> bool:
    """Обработать одну задачу. Возвращает True, если задача была."""
    if st.get(db, "emergency_stop"):
        return False
    job = claim_job(db)
    if job is None:
        return False
    try:
        process(db, job)
        job.status = "done"
        db.commit()
    except Exception as e:  # noqa: BLE001 — любая ошибка фиксируется, воркер продолжает работу
        db.rollback()
        job = db.get(Job, job.id)
        log.exception("job %s failed", job.id)
        if job.attempts < job.max_attempts:
            job.status, job.run_after = "queued", datetime.now(timezone.utc) + timedelta(minutes=5 * job.attempts)
        else:
            job.status = "failed"
            notify(db, f"Фоновая задача «{job.kind}» завершилась ошибкой", str(e)[:500], "error", "/automation")
        job.error = str(e)[:2000]
        audit(db, "worker", "job.error", "job", job.id, {"error": str(e)[:500]})
        db.commit()
    return True


def run_loop(should_stop: Callable[[], bool]) -> None:
    """Основной цикл: раз в 30 с планировщик, в остальное время — задачи из очереди."""
    log.info("NEXUS worker %s запущен", WORKER_ID)
    last_tick = 0.0
    while not should_stop():
        with dbmod.SessionLocal() as db:
            try:
                if time.monotonic() - last_tick > 30:
                    requeue_stale(db)
                    scheduler.tick(db)
                    last_tick = time.monotonic()
                worked = run_once(db)
            except Exception:  # noqa: BLE001
                log.exception("worker loop error")
                worked = False
        if not worked:
            for _ in range(30):  # пауза 3 с, но быстро реагируем на остановку
                if should_stop():
                    break
                time.sleep(0.1)
    log.info("NEXUS worker остановлен")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    def _sig(*_):
        global _stop
        _stop = True

    signal.signal(signal.SIGTERM, _sig)
    signal.signal(signal.SIGINT, _sig)
    run_loop(lambda: _stop)


if __name__ == "__main__":
    main()
