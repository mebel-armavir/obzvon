#!/usr/bin/env python3
"""Запуск NEXUS AI на своём компьютере. Нужен только Python 3.11+ (python.org).

  python nexus.py                    запустить (первый раз сам всё установит)
  python nexus.py --port 8010        другой порт
  python nexus.py --no-browser       не открывать браузер
  python nexus.py backup             сделать резервную копию сейчас
  python nexus.py restore ФАЙЛ.zip   восстановить из копии (сначала закройте NEXUS)
  python nexus.py import-obzvon      клиенты из data/leads.json в CRM
  python nexus.py reset-password E   сменить пароль владельца E
  python nexus.py migrate-from URL   перенести данные из другой базы (например PostgreSQL) в локальную
  python nexus.py build-ui           пересобрать интерфейс (нужен Node.js; только для разработки)

Данные хранятся в папке NEXUS-AI-data в вашей домашней папке (или в NEXUS_DATA_DIR).
Скрипт использует только стандартную библиотеку Python.
"""
from __future__ import annotations

import hashlib
import os
import secrets
import shutil
import subprocess
import sys
import urllib.request
import venv
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
VENV = ROOT / ".venv-local"
DATA = Path(os.environ.get("NEXUS_DATA_DIR") or Path.home() / "NEXUS-AI-data").expanduser().resolve()
ENV_FILE = DATA / ".env"

ENV_TEMPLATE = """# Настройки NEXUS AI на этом компьютере. Файл не отправляется в интернет и не попадает в git.
# После изменения перезапустите NEXUS.

SECRET_KEY={secret}

# --- ИИ ---
# Claude (платно по факту использования, без абонентской платы): ключ на console.anthropic.com → API Keys.
ANTHROPIC_API_KEY=
# Бесплатная альтернатива — локальная модель Ollama (ollama.com). Работает без интернета, но без веб-поиска
# и инструментов агентов. Включается в «Настройки → ИИ-модели → Провайдер».
# OLLAMA_URL=http://localhost:11434

# --- необязательные бесплатные каналы ---
# Telegram-бот для отчётов и тревог (бесплатно): @BotFather → токен; свой chat id — у @userinfobot
# TELEGRAM_BOT_TOKEN=
# TELEGRAM_OWNER_CHAT_ID=

# Сколько дней хранить резервные копии (последние 5 не удаляются никогда)
BACKUP_KEEP_DAYS=14
"""


def say(msg: str = "") -> None:
    print(msg, flush=True)


def fail(msg: str) -> None:
    say(f"\n  ОШИБКА: {msg}\n")
    sys.exit(1)


def venv_python() -> Path:
    return VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def ensure_python() -> None:
    if sys.version_info < (3, 11):
        fail(f"нужен Python 3.11 или новее, у вас {sys.version.split()[0]}. Скачайте с https://www.python.org/downloads/")


def ensure_venv() -> None:
    req = BACKEND / "requirements.txt"
    digest = hashlib.sha256(req.read_bytes()).hexdigest()
    marker = VENV / ".requirements.sha256"
    if venv_python().exists() and marker.exists() and marker.read_text().strip() == digest:
        return
    if not venv_python().exists():
        say("  Первый запуск: готовлю окружение Python (один раз, 1–3 минуты)…")
        venv.EnvBuilder(with_pip=True, clear=False).create(VENV)
    say("  Устанавливаю компоненты NEXUS…")
    r = subprocess.call([str(venv_python()), "-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", str(req)])
    if r != 0:
        fail("не удалось установить компоненты. Проверьте интернет и запустите ещё раз.")
    marker.write_text(digest)


def ensure_data() -> None:
    for d in (DATA, DATA / "backups", DATA / "published"):
        d.mkdir(parents=True, exist_ok=True)
    if not ENV_FILE.exists():
        ENV_FILE.write_text(ENV_TEMPLATE.format(secret=secrets.token_urlsafe(48)), encoding="utf-8")
        try:
            os.chmod(ENV_FILE, 0o600)
        except OSError:
            pass
        say(f"  Создан файл настроек: {ENV_FILE}")


def env_keys() -> set[str]:
    keys = set()
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            keys.add(line.split("=", 1)[0].strip().upper())
    return keys


def frontend_dir() -> Path:
    for d in (ROOT / "frontend" / "out", ROOT / "frontend-build"):
        if (d / "index.html").is_file():
            return d
    fail("не найдена сборка интерфейса (папка frontend-build). Скачайте проект заново.")
    raise SystemExit


def child_env(port: int, open_browser: bool) -> dict:
    env = dict(os.environ)
    defaults = {
        "DATABASE_URL": f"sqlite:///{(DATA / 'nexus.db').as_posix()}",
        "PUBLISH_DIR": str(DATA / "published"),
        "BACKUP_DIR": str(DATA / "backups"),
        "FRONTEND_DIR": str(frontend_dir()),
        "OBZVON_LEADS_PATH": str(ROOT.parent / "data" / "leads.json"),
        "EMBEDDED_WORKER": "true",
        "COOKIE_SECURE": "false",
    }
    own = env_keys()
    for k, v in defaults.items():
        if k not in own:  # значение из .env важнее (например, своя база PostgreSQL)
            env[k] = v
    env.update({"NEXUS_ENV_FILE": str(ENV_FILE), "NEXUS_PORT": str(port), "NEXUS_OPEN_BROWSER": "1" if open_browser else "0",
                "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"})
    return env


def already_running(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1.5) as r:
            return r.status == 200
    except Exception:  # noqa: BLE001
        return False


def build_ui() -> None:
    front = ROOT / "frontend"
    npm = shutil.which("npm")
    if not npm:
        fail("для сборки интерфейса нужен Node.js (nodejs.org). Для обычного запуска он не нужен.")
    subprocess.check_call([npm, "ci", "--no-audit", "--no-fund"], cwd=front)
    subprocess.check_call([npm, "exec", "--", "next", "build"], cwd=front)
    target = ROOT / "frontend-build"
    shutil.rmtree(target, ignore_errors=True)
    shutil.copytree(front / "out", target)
    say(f"  Интерфейс собран: {target}")


def main(argv: list[str]) -> int:
    ensure_python()
    port, open_browser, rest = 8000, True, []
    it = iter(argv)
    for a in it:
        if a == "--port":
            port = int(next(it, "8000"))
        elif a == "--no-browser":
            open_browser = False
        elif a in ("-h", "--help", "help"):
            say(__doc__)
            return 0
        else:
            rest.append(a)

    if rest[:1] == ["build-ui"]:
        build_ui()
        return 0

    say("\n  ── NEXUS AI · локальный запуск ──")
    ensure_data()
    ensure_venv()
    env = child_env(port, open_browser)
    py = str(venv_python())

    if rest:
        cmd = rest[0]
        if cmd in ("restore", "migrate-from") and already_running(port):
            fail("сначала закройте работающий NEXUS (окно с ним), затем повторите команду.")
        if cmd == "migrate-from" and len(rest) == 2:
            target = env["DATABASE_URL"]
            db_file = DATA / "nexus.db"
            if db_file.exists():
                fail(f"локальная база уже есть ({db_file}). Переименуйте её, если хотите перенести данные заново.")
            args = ["copy-db", rest[1], target]
        elif cmd in ("backup", "restore", "import-obzvon", "reset-password", "create-owner"):
            args = rest
        else:
            say(__doc__)
            return 2
        return subprocess.call([py, "-m", "app.cli", *args], cwd=BACKEND, env=env)

    if already_running(port):
        say(f"  NEXUS уже запущен: http://localhost:{port}/")
        if open_browser:
            webbrowser.open(f"http://localhost:{port}/")
        return 0
    try:
        return subprocess.call([py, "-m", "app.local"], cwd=BACKEND, env=env)
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
