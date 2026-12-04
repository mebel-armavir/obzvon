"""Подтверждение внешних действий.

Правила:
- агенты НЕ могут выполнять внешние действия, только создавать запрос на подтверждение;
- выполняет действие только владелец, нажав «Подтвердить» (молчание ≠ согласие, запросы не исполняются сами);
- повторное выполнение невозможно: статус меняется атомарно, у каждого действия уникальный ключ идемпотентности;
- при экстренной остановке никакие внешние действия не выполняются.
"""
from __future__ import annotations

import hashlib
import json
import smtplib
import urllib.parse
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

import httpx
from sqlalchemy import update
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import Approval, Document, Lead, Proposal
from . import crm
from . import settings as st
from .audit import audit

ACTION_LABELS = {
    "send_whatsapp": "Отправка сообщения в WhatsApp (через WhatsApp Business Platform)",
    "whatsapp_link": "Сообщение в WhatsApp вручную (ссылка wa.me)",
    "send_email": "Отправка письма",
    "publish_site": "Публикация сайта",
    "purchase": "Покупка / оплата",
    "other": "Внешнее действие",
}


class ApprovalError(Exception):
    pass


def idem_key(action_type: str, payload: dict) -> str:
    raw = action_type + json.dumps(payload, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()


def request_approval(db: Session, *, action_type: str, title: str, description: str, consequences: str,
                     payload: dict, key_fields: dict | None = None, recipient: str = "", channel: str = "", contact_source: str = "",
                     reason: str = "", cost_estimate: str = "", requested_by: str = "system",
                     proposal_id: int | None = None, lead_id: int | None = None,
                     mission_id: int | None = None) -> tuple[Approval, bool]:
    key = idem_key(action_type, key_fields if key_fields is not None else payload)
    existing = db.query(Approval).filter_by(idempotency_key=key).first()
    if existing:
        return existing, False
    a = Approval(action_type=action_type, title=title[:300], description=description, consequences=consequences,
                 payload=payload, recipient=recipient[:300], channel=channel, contact_source=contact_source[:1000],
                 reason=reason, cost_estimate=cost_estimate, requested_by=requested_by, idempotency_key=key,
                 proposal_id=proposal_id, lead_id=lead_id, mission_id=mission_id)
    db.add(a)
    db.flush()
    audit(db, requested_by, "approval.requested", "approval", a.id, {"action": action_type, "recipient": recipient})
    return a, True


def draft_outreach(db: Session, *, lead: Lead, text: str, reason: str, channel: str = "whatsapp_link",
                   actor: str = "owner", mission_id: int | None = None) -> tuple[Proposal, Approval]:
    """Подготовить сообщение клиенту и поставить его в очередь на подтверждение."""
    if channel not in {"whatsapp_link", "send_whatsapp", "send_email"}:
        raise ApprovalError("Неизвестный канал")
    contacts = lead.company.contacts
    if channel == "send_email":
        contact = next((c for c in contacts if c.kind == "email"), None)
    else:
        # WhatsApp — только мобильные номера (+7 9xx) или явно указанный WhatsApp; городские номера не подходят.
        contact = next((c for c in contacts if c.kind == "whatsapp"), None) or \
            next((c for c in contacts if c.kind == "phone" and crm.is_ru_mobile(c.value)), None)
    if contact is None:
        raise ApprovalError("У клиента нет подходящего публичного контакта: для WhatsApp нужен мобильный номер +7 9xx, "
                            "для письма — email." if channel != "send_email" else "У клиента нет публичного email.")
    existing = db.query(Approval).filter_by(idempotency_key=idem_key(channel, {"to": contact.value, "text": text})).first()
    if existing:  # такое же сообщение этому получателю уже готовилось — второй раз не создаём
        return db.get(Proposal, existing.proposal_id), existing
    prop = Proposal(lead_id=lead.id, channel=channel, title=f"Сообщение для {lead.company.name}", text=text,
                    reason=reason, status="awaiting_approval", created_by=actor)
    db.add(prop)
    db.flush()
    cost = {"whatsapp_link": "0 ₽ (отправляете сами)",
            "send_whatsapp": "по тарифу Meta за шаблонный диалог",
            "send_email": "0 ₽"}[channel]
    appr, _ = request_approval(
        db, action_type=channel, title=f"Написать «{lead.company.name}»",
        description=f"Канал: {ACTION_LABELS[channel]}.\nПолучатель: {lead.company.name}, {contact.value}.\n\nТекст:\n{text}",
        consequences="Компания получит сообщение от вашего имени. Отменить отправленное сообщение нельзя. "
                     "Повторные холодные сообщения могут восприниматься как спам — пишите один раз.",
        payload={"proposal_id": prop.id, "to": contact.value, "text": text},
        key_fields={"to": contact.value, "text": text},
        recipient=f"{lead.company.name} ({contact.value})", channel=channel,
        contact_source=contact.source_url or lead.company.source_url, reason=reason, cost_estimate=cost,
        requested_by=actor, proposal_id=prop.id, lead_id=lead.id, mission_id=mission_id)
    crm.set_stage(db, lead, "awaiting_approval", actor)
    crm.add_activity(db, lead, "message_drafted", f"Подготовлено сообщение ({channel}), ждёт подтверждения.", actor)
    return prop, appr


def reject(db: Session, approval_id: int, note: str = "", ip: str | None = None) -> Approval:
    a = db.get(Approval, approval_id)
    if a is None:
        raise ApprovalError("Запрос не найден")
    if a.status != "pending":
        raise ApprovalError("Запрос уже обработан")
    a.status, a.decided_at = "rejected", datetime.now(timezone.utc)
    a.result = {"note": note}
    if a.proposal_id:
        p = db.get(Proposal, a.proposal_id)
        if p:
            p.status = "rejected"
    if a.lead_id:
        lead = db.get(Lead, a.lead_id)
        if lead and lead.stage == "awaiting_approval":
            crm.set_stage(db, lead, "proposal_ready")
    audit(db, "owner", "approval.rejected", "approval", a.id, {"note": note}, ip)
    db.commit()
    return a


def approve_and_execute(db: Session, approval_id: int, ip: str | None = None) -> Approval:
    if st.get(db, "emergency_stop"):
        raise ApprovalError("Экстренная остановка включена: внешние действия заблокированы.")
    # Атомарный переход pending → approved: второй клик / повторный запрос ничего не выполнит.
    res = db.execute(update(Approval).where(Approval.id == approval_id, Approval.status == "pending")
                     .values(status="approved", decided_at=datetime.now(timezone.utc)))
    db.commit()
    a = db.get(Approval, approval_id)
    if a is None:
        raise ApprovalError("Запрос не найден")
    if res.rowcount != 1:
        raise ApprovalError(f"Запрос уже обработан (статус: {a.status})")
    db.refresh(a)
    audit(db, "owner", "approval.approved", "approval", a.id, {"action": a.action_type}, ip)
    try:
        result = EXECUTORS.get(a.action_type, _exec_manual)(db, a)
        a.status, a.result = "executed", result
    except Exception as e:  # noqa: BLE001 — показываем владельцу реальную причину
        a.status, a.result = "failed", {"error": str(e)}
    a.executed_at = datetime.now(timezone.utc)
    _after_execute(db, a)
    audit(db, "owner", f"approval.{a.status}", "approval", a.id, a.result, ip)
    db.commit()
    return a


def _after_execute(db: Session, a: Approval) -> None:
    prop = db.get(Proposal, a.proposal_id) if a.proposal_id else None
    lead = db.get(Lead, a.lead_id) if a.lead_id else None
    if a.status == "executed":
        if prop:
            prop.status = "sent"
        if lead and a.action_type in {"send_whatsapp", "send_email", "whatsapp_link"}:
            how = "открыта ссылка WhatsApp для отправки вручную" if a.action_type == "whatsapp_link" else "сообщение отправлено"
            crm.add_activity(db, lead, "message_sent", f"Подтверждено владельцем: {how}.", "owner")
            crm.set_stage(db, lead, "contacted", "owner")
    elif lead:
        crm.add_activity(db, lead, "note", f"Ошибка выполнения: {(a.result or {}).get('error')}", "system")


# ───────────────────────────── Исполнители ─────────────────────────────

def _exec_whatsapp_link(db: Session, a: Approval) -> dict:
    """Безопасный режим: система ничего не отправляет сама, а даёт ссылку wa.me — вы отправляете со своего телефона."""
    phone = a.payload["to"].lstrip("+")
    link = f"https://wa.me/{phone}?text={urllib.parse.quote(a.payload['text'])}"
    return {"mode": "manual", "link": link, "message": "Откройте ссылку и нажмите «Отправить» в WhatsApp."}


def _exec_whatsapp_api(db: Session, a: Approval) -> dict:
    cfg = get_settings()
    if not (cfg.whatsapp_token and cfg.whatsapp_phone_number_id):
        raise ApprovalError("WhatsApp Business Platform не подключён (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID). "
                            "Используйте канал «вручную через wa.me».")
    template = a.payload.get("template")
    body: dict = {"messaging_product": "whatsapp", "to": a.payload["to"].lstrip("+")}
    if template:  # первое сообщение компании по правилам Meta — только одобренный шаблон
        body.update({"type": "template", "template": template})
    else:
        body.update({"type": "text", "text": {"body": a.payload["text"]}})
    r = httpx.post(f"https://graph.facebook.com/v21.0/{cfg.whatsapp_phone_number_id}/messages",
                   headers={"Authorization": f"Bearer {cfg.whatsapp_token}"}, json=body, timeout=30)
    if r.status_code >= 400:
        raise ApprovalError(f"WhatsApp API ответил {r.status_code}: {r.text[:300]}")
    return {"mode": "api", "response": r.json()}


def _exec_email(db: Session, a: Approval) -> dict:
    cfg = get_settings()
    if not (cfg.smtp_host and cfg.smtp_from):
        raise ApprovalError("Почта не подключена (SMTP_HOST, SMTP_FROM, SMTP_USER, SMTP_PASSWORD).")
    msg = EmailMessage()
    msg["From"], msg["To"] = cfg.smtp_from, a.payload["to"]
    msg["Subject"] = a.payload.get("subject") or "Предложение"
    msg.set_content(a.payload["text"])
    with smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=30) as s:
        s.starttls()
        if cfg.smtp_user:
            s.login(cfg.smtp_user, cfg.smtp_password or "")
        s.send_message(msg)
    return {"mode": "smtp", "to": a.payload["to"]}


def _exec_publish_site(db: Session, a: Approval) -> dict:
    doc = db.get(Document, a.payload["document_id"])
    if doc is None or doc.kind != "site":
        raise ApprovalError("Черновик сайта не найден")
    out = Path(get_settings().publish_dir) / f"site-{doc.id}"
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(doc.content, encoding="utf-8")
    return {"mode": "local", "path": str(out.resolve()),
            "message": "Сайт сохранён в папку публикации. Загрузите её на хостинг (GitHub Pages и т.п.)."}


def _exec_manual(db: Session, a: Approval) -> dict:
    return {"mode": "manual", "message": "Действие подтверждено. Автоматического исполнителя нет — выполните его вручную."}


EXECUTORS = {
    "whatsapp_link": _exec_whatsapp_link,
    "send_whatsapp": _exec_whatsapp_api,
    "send_email": _exec_email,
    "publish_site": _exec_publish_site,
}
