"""Пути программы: работает и как обычный скрипт, и как собранный Robot.exe."""
import shutil
import sys
from pathlib import Path

if getattr(sys, "frozen", False):
    APP_DIR = Path(sys.executable).resolve().parent          # рядом с Robot.exe: настройки и данные
    RES_DIR = Path(getattr(sys, "_MEIPASS", APP_DIR))         # внутри exe: модель речи и настройки по умолчанию
else:
    APP_DIR = RES_DIR = Path(__file__).resolve().parent

DATA = APP_DIR / "robot_data"
DATA.mkdir(exist_ok=True)


def config_path():
    """config.json лежит рядом с программой; при первом запуске копируется из exe, чтобы его можно было менять."""
    p = APP_DIR / "config.json"
    if not p.exists() and (RES_DIR / "config.json").exists():
        shutil.copy(RES_DIR / "config.json", p)
    return p
