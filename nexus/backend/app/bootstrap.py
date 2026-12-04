"""Начальное заполнение базы: агенты, автоматизации, владелец (из переменных окружения)."""
import logging

from sqlalchemy.orm import Session

from .agents import registry
from .config import get_settings
from .models import User
from .security import hash_password, validate_password_strength
from .services import scheduler

log = logging.getLogger("nexus")


def bootstrap(db: Session) -> None:
    registry.seed(db)
    scheduler.seed_automations(db)
    cfg = get_settings()
    if db.query(User).count() == 0 and cfg.owner_email and cfg.owner_password:
        if err := validate_password_strength(cfg.owner_password):
            log.error("OWNER_PASSWORD слишком простой: %s", err)
        else:
            db.add(User(email=cfg.owner_email.strip().lower(), password_hash=hash_password(cfg.owner_password), role="owner"))
            log.info("Создан владелец %s", cfg.owner_email)
    db.commit()
