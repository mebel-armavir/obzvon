"""Робот-палец для планшета с голосовым управлением.

Запуск:
  python robot.py              — настоящий робот, голосом
  python robot.py --text       — команды с клавиатуры вместо микрофона
  python robot.py --sim        — без железа (проверить голос и команды)
  python robot.py --phone      — работать с телефоном вместо iPad
"""
import sys

# Русские буквы и эмодзи в любой консоли Windows
for _s in (sys.stdout, sys.stderr, sys.stdin):
    try:
        _s.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

from brain import understand, find_number
from paths import config_path
from tasks import Broadcast, load_state

MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"]
WEEKDAYS = ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"]

HELP = ("Я умею: разошли сообщения, разошли пять, стоп, сколько осталось, который час, "
        "калибровка, запомни отправить, нажми отправить, листай вниз, листай вверх, назад, домой, пока.")


def plural(n, one, few, many):
    n = abs(n) % 100
    if 11 <= n <= 19:
        return many
    return one if n % 10 == 1 else few if 2 <= n % 10 <= 4 else many


def main():
    ap = argparse.ArgumentParser(description="Робот-палец для планшета")
    ap.add_argument("--sim", action="store_true", help="без железа и камеры")
    ap.add_argument("--text", action="store_true", help="команды с клавиатуры")
    ap.add_argument("--phone", action="store_true", help="телефон вместо iPad")
    ap.add_argument("--silent", action="store_true", help="без голоса, только текст")
    args = ap.parse_args()

    cfg = json.loads(config_path().read_text(encoding="utf-8"))
    from voice import Mouth, Ears
    mouth = Mouth(silent=args.silent)
    say = mouth.say

    from hand import Hand
    from eyes import Eyes
    try:
        hand = Hand(cfg, sim=args.sim)
    except Exception as ex:
        say(f"Не получилось подключить руку: {ex}")
        say("Запускаю режим без железа.")
        args.sim = True
        hand = Hand(cfg, sim=True)
    eyes = Eyes(cfg, device="phone" if args.phone else "ipad", sim=args.sim)
    job = Broadcast(cfg, hand, eyes, say, sim=args.sim)

    try:
        ears = Ears(text_mode=args.text)
    except Exception as ex:
        print(f"(микрофон недоступен: {ex}; перехожу на ввод с клавиатуры)")
        ears = Ears(text_mode=True)

    owner, wake = cfg.get("owner", "друг"), cfg.get("wake_word", "робот")
    say(f"Привет, {owner}! Я готов. " + ("" if eyes.ready or args.sim else "Сначала скажи: робот, калибровка."))

    for phrase in ears.phrases():
        intent, rest = understand(phrase, wake, require_wake=not ears.text_mode)
        if intent is None:
            continue
        try:
            if intent == "stop":
                job.stop()
            elif intent == "broadcast":
                job.start(find_number(phrase))
            elif intent == "status":
                left = job.remaining_today()
                sent = load_state()["sent"]
                say(f"Сегодня отправил {sent} {plural(sent, 'сообщение', 'сообщения', 'сообщений')}, лимит ещё на {left}." + (" Рассылка идёт." if job.running else ""))
            elif intent == "time":
                now = dt.datetime.now()
                say(f"Сейчас {now.hour} {plural(now.hour, 'час', 'часа', 'часов')} {now.minute} {plural(now.minute, 'минута', 'минуты', 'минут')}.")
            elif intent == "date":
                d = dt.date.today()
                say(f"Сегодня {WEEKDAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]}.")
            elif intent == "calibrate":
                if args.sim:
                    say("В режиме без железа калибровка не нужна.")
                else:
                    eyes.calibrate(hand, say)
            elif intent == "teach":
                name = rest or "точка"
                if args.sim:
                    eyes.points[name] = [50, 50]
                    say(f"Запомнил точку «{name}» (в симуляции).")
                else:
                    eyes.teach(name, say)
            elif intent == "tap":
                name = rest
                if name in eyes.points:
                    say(f"Нажимаю «{name}».")
                    hand.tap(*eyes.points[name])
                else:
                    say(f"Я не знаю, где «{name}». Скажи: робот, запомни {name}." if name else "Что нажать?")
            elif intent in ("swipe_down", "swipe_up"):
                if args.sim or eyes.screen:
                    a = eyes.screen_point(0.5, 0.75) if eyes.screen else (100, 300)
                    b = eyes.screen_point(0.5, 0.3) if eyes.screen else (100, 100)
                    if intent == "swipe_up":
                        a, b = b, a
                    hand.swipe(*a, *b)
                else:
                    say("Сначала откалибруй экран.")
            elif intent == "back":
                if "назад" in eyes.points:
                    hand.tap(*eyes.points["назад"])
                else:
                    say("Скажи: робот, запомни назад.")
            elif intent == "home":
                hand.home()
                say("Отъехал в угол.")
            elif intent == "points":
                say("Я знаю точки: " + ", ".join(eyes.points) + "." if eyes.points else "Я пока не знаю ни одной точки.")
            elif intent == "help":
                say(HELP)
            elif intent == "hello":
                say(f"Привет, {owner}! Всё работает. Чем займёмся?")
            elif intent == "bye":
                job.stop_flag.set()
                say(f"Пока, {owner}!")
                break
            else:
                say("Не понял. Скажи: робот, помощь.")
        except Exception as ex:
            say(f"Ошибка: {ex}")

    mouth.wait()
    hand.close()
    eyes.close()
    sys.exit(0)


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as ex:
        print(f"Ошибка: {ex}")
        if getattr(sys, "frozen", False):
            input("Сфотографируй это окно и пришли в чат. Нажми Enter, чтобы закрыть.")
        raise
