"""Команды обслуживания NEXUS AI:

  python -m app.cli bootstrap                  начальное заполнение (агенты, автоматизации)
  python -m app.cli create-owner EMAIL         создать владельца
  python -m app.cli reset-password EMAIL       сменить пароль и завершить все сессии
  python -m app.cli import-obzvon              клиенты из data/leads.json в CRM
  python -m app.cli backup                     резервная копия локальной базы сейчас
  python -m app.cli restore ФАЙЛ.zip           восстановить из копии (NEXUS должен быть остановлен)
  python -m app.cli copy-db ИСТОЧНИК ЦЕЛЬ      перенести все данные между базами, например
                                               из PostgreSQL в SQLite (целевая база должна быть пустой)
"""
import getpass
import sys
from pathlib import Path

from .bootstrap import bootstrap
from .config import get_settings
from .db import SessionLocal
from .models import AuthSession, User
from .security import hash_password, validate_password_strength
from .services import backup, crm, dbcopy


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
    if cmd == "backup":
        print(backup.make_backup("manual"))
        return
    if cmd == "restore" and len(argv) == 2:
        print("Сохранено текущее состояние:", backup.restore(Path(argv[1])))
        print("Готово. Запустите NEXUS снова.")
        return
    if cmd == "copy-db" and len(argv) == 3:
        for table, n in dbcopy.copy_database(argv[1], argv[2]).items():
            print(f"  {table}: {n}")
        print("Перенос завершён.")
        return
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
