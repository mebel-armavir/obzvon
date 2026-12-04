import logging

from sqlalchemy.orm import Session

from ..models import AuditLog, Notification

log = logging.getLogger("nexus.audit")


def audit(db: Session, actor: str, action: str, entity: str | None = None, entity_id: int | None = None,
          details: dict | None = None, ip: str | None = None) -> None:
    db.add(AuditLog(actor=actor, action=action, entity=entity, entity_id=entity_id, details=details, ip=ip))
    log.info("%s %s %s#%s %s", actor, action, entity, entity_id, details or "")


def notify(db: Session, title: str, body: str = "", level: str = "info", link: str | None = None) -> Notification:
    n = Notification(title=title, body=body, level=level, link=link)
    db.add(n)
    db.flush()
    try:
        from .notifier import send_telegram_to_owner
        send_telegram_to_owner(db, f"{title}\n{body}".strip(), level)
    except Exception as exc:  # уведомление не должно ломать основную работу
        log.warning("telegram notify failed: %s", exc)
    return n
