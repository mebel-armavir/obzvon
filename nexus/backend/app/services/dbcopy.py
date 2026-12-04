"""Перенос всех данных NEXUS между базами (например, PostgreSQL → локальная SQLite) без потерь.

Структура целевой базы создаётся теми же миграциями, что и обычно, затем таблицы копируются по порядку
зависимостей. Целевая база должна быть пустой. Исходная база не изменяется.
"""
from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Integer, func, insert, select, text

from .. import models  # noqa: F401 — регистрирует таблицы
from ..db import Base, make_engine

BACKEND = Path(__file__).resolve().parents[2]
CHUNK = 500


def copy_database(source_url: str, target_url: str) -> dict[str, int]:
    if source_url == target_url:
        raise RuntimeError("Источник и цель совпадают")
    src = make_engine(source_url)
    dst = make_engine(target_url)
    tables = Base.metadata.sorted_tables

    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.attributes["database_url"] = target_url
    command.upgrade(cfg, "head")

    with dst.connect() as c:
        busy = [t.name for t in tables if c.execute(select(func.count()).select_from(t)).scalar()]
    if busy:
        raise RuntimeError(f"Целевая база не пустая (таблицы: {', '.join(busy[:5])}). Укажите новый файл.")

    counts: dict[str, int] = {}
    with src.connect() as s, dst.begin() as d:
        if d.dialect.name == "sqlite":
            d.exec_driver_sql("PRAGMA foreign_keys=OFF")
        for t in tables:
            n = 0
            result = s.execution_options(stream_results=True).execute(select(t))
            while rows := result.fetchmany(CHUNK):
                d.execute(insert(t), [dict(r._mapping) for r in rows])
                n += len(rows)
            counts[t.name] = n
        if d.dialect.name == "postgresql":  # счётчики id после ручной вставки
            for t in tables:
                pk = list(t.primary_key.columns)
                if len(pk) == 1 and isinstance(pk[0].type, Integer) and counts.get(t.name):
                    d.execute(text(f"SELECT setval(pg_get_serial_sequence('{t.name}', '{pk[0].name}'), "
                                   f"(SELECT MAX({pk[0].name}) FROM {t.name}))"))
    # проверка: количество строк совпадает
    with src.connect() as s, dst.connect() as d:
        for t in tables:
            a = s.execute(select(func.count()).select_from(t)).scalar()
            b = d.execute(select(func.count()).select_from(t)).scalar()
            if a != b:
                raise RuntimeError(f"Не совпало количество строк в {t.name}: {a} → {b}")
    return counts
