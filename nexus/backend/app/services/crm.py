"""CRM: компании, контакты, сделки. Дедупликация по сайту, телефону и названию+городу."""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from sqlalchemy.orm import Session

from ..models import LEAD_STAGES, Company, Contact, CrmActivity, Lead

STAGE_LABELS = {
    "found": "Найден", "researched": "Исследован", "verified": "Проверен",
    "proposal_ready": "Подготовлено предложение", "awaiting_approval": "Ожидает подтверждения",
    "contacted": "Связались", "replied": "Получен ответ", "negotiation": "Переговоры",
    "won": "Сделка выиграна", "lost": "Сделка проиграна",
}


def normalize_phone(raw: str) -> str | None:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        digits = "7" + digits
    if len(digits) == 11 and digits[0] == "8":
        digits = "7" + digits[1:]
    if len(digits) < 10 or len(digits) > 15:
        return None
    return "+" + digits


def is_ru_mobile(phone: str | None) -> bool:
    return bool(phone) and bool(re.fullmatch(r"\+79\d{9}", phone))


def normalize_site(url: str | None) -> str | None:
    if not url:
        return None
    s = url.strip().lower()
    s = re.sub(r"^https?://", "", s)
    s = re.sub(r"^www\.", "", s)
    s = s.split("/")[0].split("?")[0]
    return s or None


def _norm_text(s: str) -> str:
    return re.sub(r"[^a-zа-яё0-9]+", " ", (s or "").lower().replace("ё", "е")).strip()


def company_key(name: str, city: str, website: str | None, phone: str | None) -> str:
    site = normalize_site(website)
    if site:
        return f"site:{site}"
    if phone:
        return f"phone:{phone}"
    return f"name:{_norm_text(name)}|{_norm_text(city)}"


def find_company(db: Session, name: str, city: str, website: str | None, phones: list[str]) -> Company | None:
    site = normalize_site(website)
    if site:
        c = db.query(Company).filter_by(dedupe_key=f"site:{site}").first()
        if c:
            return c
        for c in db.query(Company).filter(Company.website.isnot(None)).all():
            if normalize_site(c.website) == site:
                return c
    for p in phones:
        ct = db.query(Contact).filter(Contact.kind.in_(["phone", "whatsapp"]), Contact.value == p).first()
        if ct:
            return ct.company
        c = db.query(Company).filter_by(dedupe_key=f"phone:{p}").first()
        if c:
            return c
    return db.query(Company).filter_by(dedupe_key=f"name:{_norm_text(name)}|{_norm_text(city)}").first()


def upsert_lead(db: Session, *, name: str, city: str = "", category: str = "", address: str = "",
                website: str | None = None, source_url: str = "", contacts: list[dict] | None = None,
                needs: str = "", offered_service: str = "", estimated_value: float | None = None,
                score: int = 0, score_reason: str = "", tags: list[str] | None = None, notes: str = "",
                stage: str = "found", actor: str = "owner", mission_id: int | None = None,
                demo_url: str | None = None) -> tuple[Lead, bool]:
    """Создать или обновить клиента. Возвращает (lead, created)."""
    if not name.strip():
        raise ValueError("Не указано название компании")
    if stage not in LEAD_STAGES:
        raise ValueError(f"Неизвестный этап: {stage}")
    norm_contacts = []
    for c in contacts or []:
        kind = (c.get("kind") or "").lower()
        value = (c.get("value") or "").strip()
        if not value or kind not in {"phone", "whatsapp", "email", "telegram", "site", "vk", "instagram"}:
            continue
        if kind in {"phone", "whatsapp"}:
            value = normalize_phone(value)
            if not value:
                continue
        norm_contacts.append({"kind": kind, "value": value, "source_url": c.get("source_url") or source_url})
    phones = [c["value"] for c in norm_contacts if c["kind"] in {"phone", "whatsapp"}]

    company = find_company(db, name, city, website, phones)
    created = company is None
    if created:
        company = Company(name=name.strip()[:300], city=city[:120], category=category[:200], address=address[:500],
                          website=website, source_url=source_url[:1000],
                          dedupe_key=company_key(name, city, website, phones[0] if phones else None))
        db.add(company)
        db.flush()
    else:
        company.website = company.website or website
        company.address = company.address or address
        company.category = company.category or category
        company.city = company.city or city
    existing = {(c.kind, c.value) for c in company.contacts}
    for c in norm_contacts:
        if (c["kind"], c["value"]) not in existing:
            company.contacts.append(Contact(kind=c["kind"], value=c["value"], source_url=c["source_url"][:1000]))
            existing.add((c["kind"], c["value"]))

    lead = db.query(Lead).filter_by(company_id=company.id).first()
    if lead is None:
        lead = Lead(company_id=company.id, stage=stage, score=max(0, min(100, int(score or 0))),
                    score_reason=score_reason, needs=needs, offered_service=offered_service,
                    estimated_value=Decimal(str(estimated_value)) if estimated_value else None,
                    tags=list(tags or []), notes=notes, mission_id=mission_id, demo_url=demo_url)
        db.add(lead)
        db.flush()
        add_activity(db, lead, "note", f"Добавлен в CRM. Источник: {source_url or '—'}", actor)
        created = True
    else:
        if needs and needs not in lead.needs:
            lead.needs = (lead.needs + "\n" + needs).strip()
        lead.offered_service = lead.offered_service or offered_service
        if score and score > lead.score:
            lead.score, lead.score_reason = min(100, int(score)), score_reason
        lead.tags = sorted(set(lead.tags or []) | set(tags or []))
        lead.demo_url = lead.demo_url or demo_url
        if notes:
            lead.notes = (lead.notes + "\n" + notes).strip()
    if any(is_ru_mobile(p) for p in phones) and "mobile" not in (lead.tags or []):
        lead.tags = sorted(set(lead.tags or []) | {"mobile"})
    db.flush()
    return lead, created


def add_activity(db: Session, lead: Lead, kind: str, text: str, actor: str = "owner") -> CrmActivity:
    a = CrmActivity(lead_id=lead.id, kind=kind, text=text, actor=actor)
    db.add(a)
    lead.updated_at = datetime.now(timezone.utc)
    db.flush()
    return a


def set_stage(db: Session, lead: Lead, stage: str, actor: str = "owner") -> None:
    if stage not in LEAD_STAGES:
        raise ValueError(f"Неизвестный этап: {stage}")
    if stage != lead.stage:
        add_activity(db, lead, "stage", f"{STAGE_LABELS[lead.stage]} → {STAGE_LABELS[stage]}", actor)
        lead.stage = stage


def lead_dict(lead: Lead, full: bool = False) -> dict:
    c = lead.company
    d = {
        "id": lead.id, "company_id": c.id, "name": c.name, "website": c.website, "category": c.category,
        "city": c.city, "address": c.address, "source_url": c.source_url, "stage": lead.stage,
        "stage_label": STAGE_LABELS[lead.stage], "score": lead.score, "score_reason": lead.score_reason,
        "needs": lead.needs, "offered_service": lead.offered_service,
        "estimated_value": float(lead.estimated_value) if lead.estimated_value is not None else None,
        "next_action": lead.next_action, "next_action_at": lead.next_action_at.isoformat() if lead.next_action_at else None,
        "tags": lead.tags or [], "notes": lead.notes, "demo_url": lead.demo_url,
        "contacts": [{"id": x.id, "kind": x.kind, "value": x.value, "source_url": x.source_url} for x in c.contacts],
        "created_at": lead.created_at.isoformat(), "updated_at": lead.updated_at.isoformat(),
    }
    if full:
        d["activities"] = [{"id": a.id, "kind": a.kind, "text": a.text, "actor": a.actor,
                            "created_at": a.created_at.isoformat()} for a in lead.activities]
    return d


NICHE_RU = {"shinomontazh": "шиномонтаж", "mebel": "мебель на заказ", "kuhni": "кухни на заказ",
            "parikmaherskaya": "парикмахерская", "remont": "ремонт", "potolki": "натяжные потолки"}


def import_obzvon_leads(db: Session, path: str | Path) -> dict:
    """Импорт реальных клиентов из data/leads.json проекта obzvon (с их демо-сайтами)."""
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Файл не найден: {p}")
    rows = json.loads(p.read_text(encoding="utf-8"))
    created = updated = 0
    for r in rows:
        contacts = []
        if r.get("phone"):
            contacts.append({"kind": "phone", "value": r["phone"], "source_url": r.get("source", "")})
        if r.get("whatsapp"):
            contacts.append({"kind": "whatsapp", "value": r["whatsapp"], "source_url": r.get("source", "")})
        lead, was_created = upsert_lead(
            db, name=r.get("name", ""), city=r.get("city", ""), category=NICHE_RU.get(r.get("niche", ""), r.get("niche", "")),
            address=r.get("address", ""), source_url=r.get("source", ""), contacts=contacts,
            needs="Нет сайта (по данным карточки на картах).", offered_service="Сайт для бизнеса (демо уже готово)",
            tags=["obzvon", r.get("niche", "")], demo_url=r.get("url"), stage="proposal_ready" if r.get("url") else "found",
            actor="import")
        created += was_created
        updated += not was_created
    return {"created": created, "updated": updated, "total": len(rows)}
