#!/usr/bin/env python3
"""Агент «Заказы на сайты»: ищет свежие (не старше 24 часов) заказы, где люди сами просят сделать сайт за деньги.

Только источники, где написать заказчику можно бесплатно: Kwork (категория «Создание сайта»),
Freelance.ru (лента заданий), открытые Telegram-каналы из списка TG_CHANNELS.
FL.ru (отклики там платные) — только с флагом --fl.

Запуск:  python3 tools/zakazy.py            — отчёт за последние 24 часа
         python3 tools/zakazy.py --new      — только то, чего ещё не было в прошлых запусках
         python3 tools/zakazy.py --fl       — добавить FL.ru (платные отклики)
Отчёт пишется в zakazy/<дата-время>.md (папка в .gitignore: там чужие заказы и контакты,
в публичный репозиторий их не кладём). Учёт показанных заказов — zakazy/seen.json.
"""
import html
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "zakazy"
SEEN = OUT / "seen.json"
MSK = timezone(timedelta(hours=3))
MAX_AGE = timedelta(hours=24)
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
PORTFOLIO = "https://mebel-armavir.github.io/obzvon/"

# Открытые каналы, куда публикуют заказы. Добавляйте свои имена каналов (без @).
TG_CHANNELS = ["freelancetaverna"]

# Что считаем заказом на сайт
WANT = re.compile(
    r"сайт|лендинг|landing|интернет[- ]магазин|tilda|тильд|wordpress|вордпресс|битрикс|bitrix|"
    r"одностраничн|многостраничн|визитк[аиу] сайт|веб[- ]?разработ|web[- ]?develop|конструктор[а-я]* сайт|"
    r"modx|opencart|joomla|webflow|wix",
    re.I,
)
# Что точно не наше: продвижение, тексты, вакансии в штат, разовые мелочи
SKIP = re.compile(
    r"\bseo\b|сео\b|продвижени|директ|контекстн|таргет|smm|копирайт|рерайт|статьи для сайта|наполнени|"
    r"карточ[ек]+ товар|парсинг|парсер|html[-‐‑ ]?письм|e-?mail|рассылк|вакансия|в штат|полный день|"
    r"\bjava\b|1с\b|1c\b|мобильн[а-я]* приложен|android|ios|telegram[- ]бот|телеграм[- ]бот|бот для|"
    r"отзыв|накрут|без опыта|помощник по|регистрация на сайте|аудит|мониторинг|ищу работу|сделаю сайт|предлагаю услуги|мое портфолио|моё портфолио",
    re.I,
)
PHONE = re.compile(r"(?:\+7|8)[\s(-]*9\d{2}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}")
TGNICK = re.compile(r"(?<![\w/])@[A-Za-z][A-Za-z0-9_]{4,31}\b")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ru-RU,ru;q=0.9"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def clean(s):
    s = re.sub(r"<br\s*/?>", "\n", s or "")
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(html.unescape(s))
    s = s.replace("​", "")
    return re.sub(r"[ \t]+", " ", s).strip()


def budget_from_text(t):
    m = re.search(r"Бюджет:\s*([\d\s]+)", t)
    return int(re.sub(r"\D", "", m.group(1))) if m and re.sub(r"\D", "", m.group(1)) else None


# ---------- источники ----------

def fl_ru():
    items = []
    for cat in (2, 3):  # 2 — Сайты, 3 — Дизайн (там дизайн сайтов)
        xml = get(f"https://www.fl.ru/rss/all.xml?category={cat}")
        for it in re.findall(r"<item>(.*?)</item>", xml, re.S):
            def tag(name):
                m = re.search(rf"<{name}>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</{name}>", it, re.S)
                return m.group(1) if m else ""
            title = clean(tag("title"))
            items.append({
                "src": "FL.ru",
                "id": "fl:" + tag("link").strip(),
                "title": re.sub(r"\s*\((?:Бюджет|для всех).*\)\s*$", "", title),
                "budget": budget_from_text(title),
                "text": clean(tag("description")),
                "cat": clean(tag("category")),
                "url": tag("link").strip(),
                "at": parsedate_to_datetime(tag("pubDate").strip()),
                "who": "",
            })
    return items


def kwork():
    items = []
    for page in (1, 2, 3, 4):
        h = get(f"https://kwork.ru/projects?c=37&page={page}")
        i = h.find("window.stateData")
        if i < 0:
            break
        s = h[i:]
        data, _ = json.JSONDecoder().raw_decode(s[s.find("=") + 1:].lstrip())
        wants = (data.get("wantsListData") or {}).get("wants") or []
        if not wants:
            break
        for w in wants:
            # date_create — настоящая дата создания (date_active обновляется, когда старый заказ поднимают)
            at = datetime.strptime(w["date_create"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=MSK)
            price = w.get("priceLimit")
            items.append({
                "src": "Kwork",
                "id": f"kwork:{w['id']}",
                "title": clean(w.get("name")),
                "budget": int(float(price)) if price else None,
                "text": clean(w.get("description")),
                "cat": "Создание сайта",
                "url": f"https://kwork.ru/projects/{w['id']}",
                "at": at,
                "who": (w.get("user") or {}).get("username", ""),
            })
    return items


def freelance_ru():
    items = []
    for page in (1, 2, 3, 4):
        h = get(f"https://freelance.ru/task?page={page}")
        cards = re.findall(r'<article class="task-card.*?</article>', h, re.S)
        if not cards:
            break
        oldest = None
        for a in cards:
            t = re.search(r'title-link" href="([^"]+)" title="([^"]*)"', a)
            d = re.search(r'foot-item" title="(\d\d\.\d\d\.\d{4} \d\d:\d\d)"', a)
            if not (t and d):
                continue
            at = datetime.strptime(d.group(1), "%d.%m.%Y %H:%M").replace(tzinfo=MSK)
            oldest = at
            if "task-badge--premium" in a or "task-badge--all" not in a:
                continue  # «Только для Премиум» — откликнуться бесплатно нельзя
            cat = re.search(r'task-chip--cat">(.*?)<', a)
            desc = re.search(r'task-card__desc">(.*?)</p>', a, re.S)
            bud = re.search(r'task-card__budget">\s*<span class="bold">([^<]+)<', a)
            digits = re.sub(r"\D", "", html.unescape(bud.group(1))) if bud else ""
            items.append({
                "src": "Freelance.ru",
                "id": "frl:" + t.group(1),
                "title": clean(t.group(2)),
                "budget": int(digits) if digits else None,
                "text": clean(desc.group(1)) if desc else "",
                "cat": clean(cat.group(1)) if cat else "",
                "url": "https://freelance.ru" + t.group(1),
                "at": at,
                "who": "",
            })
        if oldest and datetime.now(timezone.utc) - oldest > MAX_AGE:
            break
    return items


def telegram():
    items = []
    for ch in TG_CHANNELS:
        h = get(f"https://t.me/s/{ch}")
        for m in re.split(r'(?=<div class="tgme_widget_message_wrap)', h)[1:]:
            t = re.search(r'<time datetime="([^"]+)"', m)
            post = re.search(r'data-post="([^"]+)"', m)
            tx = re.search(r'<div class="tgme_widget_message_text[^>]*>(.*?)</div>', m, re.S)
            if not (t and post and tx):
                continue
            text = clean(tx.group(1))
            items.append({
                "src": "Telegram @" + ch,
                "id": "tg:" + post.group(1),
                "title": text.split("\n")[0][:120],
                "budget": None,
                "text": text,
                "cat": "",
                "url": "https://t.me/" + post.group(1),
                "at": datetime.fromisoformat(t.group(1)),
                "who": "",
            })
    return items


# ---------- отбор и отчёт ----------

MAKE = re.compile(r"(созда|разработ|сделать|сделайте|нужен|нужна|требуется|под ключ|с нуля|новый сайт|редизайн)[^.!?\n]{0,40}"
                  r"(сайт|лендинг|интернет[- ]магазин)|сайт[^.!?\n]{0,20}под ключ", re.I)


def is_site_order(it):
    title = it["title"]
    make = bool(MAKE.search(title))
    if SKIP.search(title + " " + it["cat"]) and not make:
        return False
    if it["src"] in ("Kwork", "FL.ru") and (it["cat"].startswith("Сайты") or it["cat"] == "Создание сайта"):
        return True
    if it["src"] == "Freelance.ru":
        return it["cat"].startswith("Веб-разработка") and bool(WANT.search(title)) or make
    # Telegram и прочее: явная просьба сделать сайт в первых строках
    return bool(MAKE.search(title + " " + it["text"][:300]))


def contacts(it):
    t = it["text"]
    found = sorted(set(PHONE.findall(t)) | set(TGNICK.findall(t)))
    return ", ".join(found)


def reply(it):
    return (
        f"Здравствуйте! Увидел ваш заказ «{it['title'][:80]}». Делаю современные сайты для малого бизнеса: "
        f"несколько страниц, калькулятор стоимости, онлайн-заявка, кнопки WhatsApp и Telegram, адаптация под телефон."
        f" Примеры работ: {PORTFOLIO} Могу сделать демо-версию под ваш бизнес бесплатно, чтобы вы сразу увидели результат. "
        f"Подскажите, есть ли пример сайта, который вам нравится? Денис"
    )


def ago(dt, now):
    m = int((now - dt).total_seconds() // 60)
    return f"{m} мин назад" if m < 60 else f"{m // 60} ч {m % 60} мин назад"


def main():
    only_new = "--new" in sys.argv
    now = datetime.now(timezone.utc)
    OUT.mkdir(exist_ok=True)
    try:
        seen = set(json.loads(SEEN.read_text()))
    except Exception:
        seen = set()

    all_items, errors = [], []
    sources = [("Kwork", kwork), ("Freelance.ru", freelance_ru), ("Telegram", telegram)]
    if "--fl" in sys.argv:
        sources.append(("FL.ru", fl_ru))
    for name, fn in sources:
        try:
            all_items += fn()
        except Exception as e:  # один источник упал — остальные работают
            errors.append(f"{name}: {e}")

    fresh, uniq = [], set()
    for it in all_items:
        if it["id"] in uniq:
            continue
        uniq.add(it["id"])
        if now - it["at"] > MAX_AGE or it["at"] > now + timedelta(minutes=10):
            continue
        if not is_site_order(it):
            continue
        if only_new and it["id"] in seen:
            continue
        fresh.append(it)
    fresh.sort(key=lambda x: x["at"], reverse=True)

    stamp = now.astimezone(MSK)
    lines = [f"# Заказы на сайты — {stamp:%d.%m.%Y %H:%M} МСК",
             "",
             f"Только заказы не старше 24 часов{' и ещё не показанные' if only_new else ''}. Найдено: **{len(fresh)}**.",
             ""]
    if errors:
        lines += ["> Не ответили источники: " + "; ".join(errors), ""]
    for n, it in enumerate(fresh, 1):
        bud = f"{it['budget']:,} ₽".replace(",", " ") if it["budget"] else "не указан"
        lines += [
            f"## {n}. {it['title']}",
            f"- **Где:** {it['src']}{' · ' + it['cat'] if it['cat'] and it['src'] != 'Kwork' else ''}",
            f"- **Когда:** {it['at'].astimezone(MSK):%d.%m %H:%M} МСК ({ago(it['at'], now)})",
            f"- **Бюджет:** {bud}",
            f"- **Ссылка:** {it['url']}",
        ]
        c = contacts(it)
        if c:
            lines.append(f"- **Контакты в тексте:** {c}")
        desc = it["text"][:500] + ("…" if len(it["text"]) > 500 else "")
        lines += ["", "> " + desc.replace("\n", "\n> "), "", "**Готовый отклик:**", "", reply(it), ""]
    report = "\n".join(lines)
    path = OUT / f"{stamp:%Y-%m-%d_%H%M}.md"
    path.write_text(report, encoding="utf-8")
    (OUT / "latest.md").write_text(report, encoding="utf-8")
    SEEN.write_text(json.dumps(sorted(seen | {i["id"] for i in fresh})))
    print(f"Найдено свежих заказов: {len(fresh)}. Отчёт: {path}")
    if errors:
        print("Ошибки источников:", *errors, sep="\n  ")


if __name__ == "__main__":
    main()
