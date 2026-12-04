"""Разговор с главным ИИ (NEXUS CORE)."""
from __future__ import annotations

from decimal import Decimal

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..agents.runner import run_agent
from ..models import ApiUsage, ChatMessage, Conversation

HISTORY_LIMIT = 20


def send(db: Session, conv: Conversation, text: str) -> ChatMessage:
    history = [{"role": m.role, "content": m.content} for m in conv.messages[-HISTORY_LIMIT:]]
    if history and history[0]["role"] == "assistant":
        history = history[1:]
    user_msg = ChatMessage(conversation_id=conv.id, role="user", content=text)
    db.add(user_msg)
    if conv.title == "Новый разговор":
        conv.title = text[:80]
    db.commit()
    before = db.query(func.max(ApiUsage.id)).scalar() or 0
    run = run_agent(db, "core", text, history=history, purpose="chat")
    cost = db.query(func.coalesce(func.sum(ApiUsage.cost_usd), 0)).filter(ApiUsage.id > before,
                                                                          ApiUsage.agent_key == "core").scalar()
    reply = ChatMessage(conversation_id=conv.id, role="assistant", content=run.text or "(пустой ответ)",
                        meta={"sources": run.sources[:30], "tool_calls": run.tool_calls, "created": run.created,
                              "cost_usd": float(Decimal(str(cost or 0))), "stopped": run.stopped_reason})
    db.add(reply)
    db.commit()
    return reply
