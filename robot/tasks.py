"""Рассылка в WhatsApp через пульт клиентов на планшете.

На планшете открыт пульт https://mebel-armavir.github.io/obzvon/klienty/ с включённым «Скрыть написанных».
Тогда следующий клиент всегда в первой карточке: робот жмёт «Написать в WhatsApp», в WhatsApp жмёт
«Отправить», возвращается назад, ждёт случайную паузу и повторяет.

Защита номера от бана: дневной лимит, случайные паузы, работа только в рабочие часы.
"""
import datetime as dt
import json
import random
import threading
import time
from pathlib import Path

STATE = Path(__file__).resolve().parent / "data" / "state.json"


def load_state():
    today = dt.date.today().isoformat()
    try:
        s = json.loads(STATE.read_text(encoding="utf-8"))
    except Exception:
        s = {}
    if s.get("date") != today:
        s = {"date": today, "sent": 0}
    return s


def save_state(s):
    STATE.parent.mkdir(exist_ok=True)
    STATE.write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")


class Broadcast:
    def __init__(self, cfg, hand, eyes, say, sim=False):
        self.cfg = cfg["broadcast"]
        self.hand, self.eyes, self.say, self.sim = hand, eyes, say, sim
        self.stop_flag = threading.Event()
        self.thread = None

    @property
    def running(self):
        return self.thread is not None and self.thread.is_alive()

    def remaining_today(self):
        return max(0, self.cfg["daily_limit"] - load_state()["sent"])

    def check_ready(self):
        need = {name for kind, name in self.cfg["steps"] if kind == "tap"}
        missing = [n for n in need if n not in self.eyes.points]
        if self.sim:
            return []
        return missing

    def start(self, count=None):
        if self.running:
            self.say("Я уже делаю рассылку.")
            return
        missing = self.check_ready()
        if missing:
            self.say("Не знаю, где кнопки: " + ", ".join(missing) + ". Скажи, например: робот, запомни " + missing[0] + ".")
            return
        h1, h2 = self.cfg["work_hours"]
        if not self.sim and not (h1 <= dt.datetime.now().hour < h2):
            self.say(f"Сейчас нерабочее время. Пишу клиентам только с {h1} до {h2} часов, чтобы не раздражать людей.")
            return
        left = self.remaining_today()
        if left == 0:
            self.say(f"Лимит на сегодня уже выполнен: {self.cfg['daily_limit']} сообщений. Так номер не заблокируют.")
            return
        n = min(count or left, left)
        self.stop_flag.clear()
        self.thread = threading.Thread(target=self._run, args=(n,), daemon=True)
        self.thread.start()

    def stop(self):
        if self.running:
            self.stop_flag.set()
            self.say("Останавливаю рассылку после текущего шага.")
        else:
            self.say("Я сейчас ничего не рассылаю.")

    def _sleep(self, seconds):
        """Пауза, которую можно прервать командой «стоп»."""
        return not self.stop_flag.wait(seconds)

    def _tap_point(self, name):
        x, y = self.eyes.points.get(name, (10, 10))
        self.hand.tap(x, y)

    def _one(self):
        """Один клиент. Возвращает True, если сообщение, скорее всего, ушло."""
        for kind, arg in self.cfg["steps"]:
            if self.stop_flag.is_set():
                return False
            optional = kind.endswith("?")
            kind = kind.rstrip("?")
            if optional and kind == "tap" and arg not in self.eyes.points and not self.sim:
                continue
            if optional and kind == "wait" and "продолжить" not in self.eyes.points and not self.sim:
                continue
            if kind == "wait":
                if not self._sleep(0.2 if self.sim else float(arg)):
                    return False
            elif kind == "tap":
                before = self.eyes.frame()
                self._tap_point(arg)
                time.sleep(1.5)
                after = self.eyes.frame()
                if arg == "написать" and not self.eyes.screen_changed(before, after):
                    self.say("После нажатия экран не изменился. Похоже, клиенты закончились или кнопка сместилась.")
                    return None
        return True

    def _run(self, n):
        self.say(f"Начинаю рассылку. Сегодня отправлю {n}.")
        done = 0
        for i in range(n):
            ok = self._one()
            if ok is None or self.stop_flag.is_set():
                break
            if ok:
                done += 1
                s = load_state()
                s["sent"] += 1
                save_state(s)
                self.say(f"Отправил {done} из {n}.")
            if i < n - 1:
                pause = random.randint(self.cfg["pause_min_s"], self.cfg["pause_max_s"])
                if self.sim:
                    pause = 1
                self.say(f"Пауза {pause // 60 or 1} мин, чтобы WhatsApp не заподозрил робота.")
                if not self._sleep(pause):
                    break
        self.hand.home()
        self.say(f"Рассылка закончена. Отправлено {done}. На сегодня осталось {self.remaining_today()}.")
