"""Долговременная память команды: запись с дедупликацией, поиск, редактирование."""
from __future__ import annotations

import hashlib
import re

from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..models import Memory

KINDS = {"preference": "Предпочтение", "goal": "Цель", "project": "Проект", "research": "Исследование",
         "decision": "Решение", "client": "Клиент", "lesson": "Вывод/ошибка", "agent_log": "Работа агента"}


def _hash(kind: str, content: str) -> str:
    norm = re.sub(r"\s+", " ", content.lower().replace("ё", "е")).strip(" .")
    return hashlib.sha256(f"{kind}|{norm}".encode()).hexdigest()


def remember(db: Session, kind: str, title: str, content: str, source: str = "owner",
             tags: list[str] | None = None, created_by: str = "owner") -> tuple[Memory, bool]:
    if kind not in KINDS:
        raise ValueError(f"Неизвестный тип памяти: {kind}")
    if not content.strip():
        raise ValueError("Пустая запись")
    h = _hash(kind, content)
    existing = db.query(Memory).filter_by(content_hash=h).first()
    if existing:
        return existing, False
    m = Memory(kind=kind, title=title[:300] or content[:80], content=content, source=source[:1000] or "owner",
               tags=tags or [], content_hash=h, created_by=created_by)
    db.add(m)
    db.flush()
    return m, True


def update_memory(db: Session, m: Memory, **fields) -> Memory:
    for k in ("title", "content", "source", "tags", "pinned", "kind"):
        if k in fields and fields[k] is not None:
            setattr(m, k, fields[k])
    m.content_hash = _hash(m.kind, m.content)
    db.flush()
    return m


def search(db: Session, query: str = "", kind: str | None = None, limit: int = 20) -> list[Memory]:
    q = db.query(Memory)
    if kind:
        q = q.filter(Memory.kind == kind)
    words = [w for w in re.split(r"\s+", query.strip()) if len(w) > 2][:6]
    if words:
        q = q.filter(or_(*[or_(Memory.content.ilike(f"%{w}%"), Memory.title.ilike(f"%{w}%")) for w in words]))
    return q.order_by(Memory.pinned.desc(), Memory.updated_at.desc()).limit(limit).all()


def context_block(db: Session, limit: int = 15) -> str:
    """Короткая выжимка памяти для системного промпта: предпочтения, цели, решения, уроки."""
    rows = (db.query(Memory).filter(Memory.kind.in_(["preference", "goal", "decision", "lesson", "project"]))
            .order_by(Memory.pinned.desc(), Memory.updated_at.desc()).limit(limit).all())
    if not rows:
        return "(память пока пуста)"
    return "\n".join(f"- [{KINDS[m.kind]}] {m.title}: {m.content[:300]}" for m in rows)


def memory_dict(m: Memory) -> dict:
    return {"id": m.id, "kind": m.kind, "kind_label": KINDS.get(m.kind, m.kind), "title": m.title, "content": m.content,
            "source": m.source, "tags": m.tags or [], "pinned": m.pinned, "created_by": m.created_by,
            "created_at": m.created_at.isoformat(), "updated_at": m.updated_at.isoformat()}
