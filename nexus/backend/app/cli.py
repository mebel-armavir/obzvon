"""Команды обслуживания: python -m app.cli create-owner EMAIL | reset-password EMAIL | import-obzvon | bootstrap"""
import getpass
import sys

from .bootstrap import bootstrap
from .config import get_settings
from .db import SessionLocal
from .models import AuthSession, User
from .security import hash_password, validate_password_strength
from .services import crm


def _ask_password() -> str:
    p1 = getpass.getpass("Пароль: ")
    p2 = getpass.getpass("Повторите: ")
    if p1 != p2:
        sys.exit("Пароли не совпадают")
    if err := validate_password_strength(p1):
        sys.exit(err)
    return p1


def main(argv: list[str]) -> None:
    if not argv:
        sys.exit(__doc__)
    cmd = argv[0]
    with SessionLocal() as db:
        if cmd == "bootstrap":
            bootstrap(db)
            print("ok")
        elif cmd == "create-owner":
            email = argv[1].strip().lower()
            if db.query(User).filter_by(email=email).first():
                sys.exit("Такой пользователь уже есть")
            db.add(User(email=email, password_hash=hash_password(_ask_password()), role="owner"))
            db.commit()
            print("Владелец создан")
        elif cmd == "reset-password":
            u = db.query(User).filter_by(email=argv[1].strip().lower()).first() or sys.exit("Нет такого пользователя")
            u.password_hash, u.failed_logins, u.locked_until = hash_password(_ask_password()), 0, None
            db.query(AuthSession).filter_by(user_id=u.id).update({"revoked": True})
            db.commit()
            print("Пароль изменён, все сессии завершены")
        elif cmd == "import-obzvon":
            print(crm.import_obzvon_leads(db, get_settings().obzvon_leads_path))
            db.commit()
        else:
            sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
