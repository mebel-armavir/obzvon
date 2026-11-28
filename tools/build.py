#!/usr/bin/env python3
"""Генератор демо-сайтов.

Берёт клиентов из data/leads.json и собирает:
  demos/<slug>.html     — демо-сайт для каждого клиента
  index.html            — каталог всех демо, новые сверху
  reports/<date>.md     — отчёт со ссылками за каждый день

Запуск: python3 tools/build.py
"""
import html
import shutil
import sys
import json
import re
from urllib.parse import quote
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = "https://mebel-armavir.github.io/obzvon/"
NICHES = json.loads((ROOT / "tools/niches.json").read_text(encoding="utf-8"))
CONFIG = json.loads((ROOT / "tools/config.json").read_text(encoding="utf-8"))

TRANSLIT = dict(zip(
    "абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
    ["a", "b", "v", "g", "d", "e", "e", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s", "t",
     "u", "f", "h", "c", "ch", "sh", "sch", "", "y", "", "e", "yu", "ya"]))


def slugify(text):
    s = "".join(TRANSLIT.get(c, c) for c in text.lower())
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:60] or "client"


def e(x):
    return html.escape(str(x or ""), quote=True)


def offer_html(lead):
    tg = CONFIG.get("telegram", "").lstrip("@").strip()
    if not tg:
        return ""
    text = f'Здравствуйте! Хочу сайт для «{lead["name"]}» ({lead.get("city", "")}). Ссылка на демо: {BASE_URL}demos/{lead["slug"]}.html'
    url = f"https://t.me/{tg}?text={quote(text)}"
    return f"""<div class="offer"><div class="wrap">
  <div><b>Это может быть ваш сайт уже завтра</b><span>Подставим ваши фото, цены и контакты. {e(CONFIG["price_start"])} разово, поддержка {e(CONFIG["price_support"])}.</span></div>
  <a class="btn offer-btn" href="{e(url)}" target="_blank" rel="noopener">Хочу этот сайт · {e(CONFIG["price_start"])}</a>
  <span class="offer-tg">Telegram: <b>@{e(tg)}</b></span>
</div></div>"""


sys.path.insert(0, str(ROOT / "tools"))
from pages import build_site  # noqa: E402

TEMPLATE = (ROOT / "tools/template.html").read_text(encoding="utf-8")


def render_site(lead, n):
    name = e(lead["name"])
    city = e(lead.get("city", ""))
    addr = e(lead.get("address", ""))
    phone = e(lead.get("phone") or "+7 (___) ___-__-__")
    words = n["headline"].split()
    if lead.get("city_in"):
        words += lead["city_in"].split()
    # последние слова (город или конец фразы) выделяем градиентом
    hl = len(lead["city_in"].split()) if lead.get("city_in") else 1
    parts = []
    for i, w in enumerate(words):
        cls = "w grad" if i >= len(words) - hl else "w"
        parts.append(f'<span class="{cls}" style="animation-delay:{0.08 * i:.2f}s">{e(w)}</span>')
    headline = " ".join(parts)
    stats = []
    if lead.get("rating"):
        stats.append(f'<div class="stat"><b data-count="{e(lead["rating"])}">0</b><span>рейтинг на картах</span></div>')
    stats.append('<div class="stat"><b>15 мин</b><span>перезвоним после заявки</span></div>')
    stats.append('<div class="stat"><b>24/7</b><span>заявки на сайте</span></div>')
    services = "".join(
        f'<div class="card reveal" style="--d:{i}"><span class="num">0{i + 1}</span><h3>{e(t)}</h3><p>{e(d)}</p><span class="price">{e(pr)}</span></div>'
        for i, (t, d, pr) in enumerate(n["services"]))
    steps = "".join(
        f'<div class="step" style="--i:{i}"><span class="k">{i + 1}</span><h3>{e(t)}</h3><span>{e(w)}</span></div>'
        for i, (t, w) in enumerate(n["steps"]))
    marquee = "".join(f"<span>{e(t)}</span>" for t, _, _ in n["services"]) * 2
    vals = {
        "NAME": name, "PHONE": phone, "ACCENT": n["accent"], "CTA": e(n["cta"]), "LABEL": e(n["label"]),
        "CITY_DOT": f" · {city}" if city else "", "CITY_COMMA": f", {city}" if city else "",
        "HEADLINE": headline, "LEAD": e(n["lead"]), "STATS": "".join(stats), "MARQUEE": marquee,
        "SERVICES": services, "STEPS": steps, "STEPS_N": str(len(n["steps"])),
        "ADDRESS_ROW": f"<dt>Адрес</dt><dd>{addr}</dd>" if addr else "", "OFFER": offer_html(lead),
    }
    out = TEMPLATE
    for k, v in vals.items():
        out = out.replace("{{" + k + "}}", v)
    return out


def main():
    # общие стили и скрипты демо-сайтов
    assets = ROOT / "demos" / "_assets"
    assets.mkdir(parents=True, exist_ok=True)
    for f in ("site.css", "site.js"):
        shutil.copy(ROOT / "tools" / "site" / f, assets / f)
    leads_path = ROOT / "data/leads.json"
    leads = json.loads(leads_path.read_text(encoding="utf-8")) if leads_path.exists() else []
    used = set()
    for lead in leads:
        slug = lead.get("slug") or slugify(f'{lead["name"]}-{lead.get("city", "")}')
        base, i = slug, 2
        while slug in used:
            slug, i = f"{base}-{i}", i + 1
        lead["slug"] = slug
        lead["url"] = f"{BASE_URL}demos/{slug}/"
        used.add(slug)
        niche = NICHES.get(lead.get("niche"), NICHES["default"])
        build_site(lead, niche, CONFIG, ROOT / "demos" / slug, lead["url"])
    leads_path.write_text(json.dumps(leads, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    by_date = defaultdict(list)
    for lead in leads:
        by_date[lead.get("date", "без даты")].append(lead)

    # отчёты по дням
    for date, items in by_date.items():
        lines = [f"# Демо-сайты за {date}", "", f"Всего: {len(items)}", ""]
        for x in items:
            nl = NICHES.get(x.get("niche"), NICHES["default"])["label"]
            lines.append(f'- **{x["name"]}** ({nl}, {x.get("address") or x.get("city", "")})')
            lines.append(f'  - Демо: {x["url"]}')
            if x.get("phone"):
                lines.append(f'  - Телефон: {x["phone"]}')
            if x.get("source"):
                lines.append(f'  - Карточка: {x["source"]}')
        (ROOT / "reports" / f"{date}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    # каталог
    blocks = ['<a class="card" href="demos/obrazec-shinomontazh.html"><b>Образец нового дизайна</b><span>Шиномонтаж · анимации, живой фон</span></a>',
              '<a class="card" href="demos/mebel-demo.html"><b>Мебель на заказ (образец)</b><span>Мастерская «Рейка» · калькулятор кухни</span></a>']
    for date in sorted(by_date, reverse=True):
        blocks.append(f'<h2>{e(date)} · {len(by_date[date])} шт.</h2>')
        for x in by_date[date]:
            nl = NICHES.get(x.get("niche"), NICHES["default"])["label"]
            blocks.append(f'<a class="card" href="demos/{e(x["slug"])}/"><b>{e(x["name"])}</b>'
                          f'<span>{e(nl)} · {e(x.get("address") or x.get("city", ""))}</span></a>')
    index = f"""<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Демо-сайты</title>
<style>
:root{{--bg:#f3f4f1;--fg:#1d2420;--muted:#5d6862;--line:#d5dad5;--card:#fff;--accent:#2f5d50}}
@media (prefers-color-scheme:dark){{:root{{--bg:#141917;--fg:#e8ece9;--muted:#9aa59f;--line:#2f3934;--card:#1c2320;--accent:#7fbfa9;color-scheme:dark}}}}
body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}}
.wrap{{max-width:720px;margin:0 auto;padding:40px 16px}} h1{{font-size:28px;margin:0 0 8px}} h2{{font-size:16px;color:var(--muted);margin:28px 0 12px}}
p{{color:var(--muted);margin:0 0 24px}}
a.card{{display:block;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 18px;color:inherit;text-decoration:none;margin-bottom:10px}}
a.card:hover{{border-color:var(--accent)}} a.card b{{display:block}} a.card span{{color:var(--muted);font-size:14px}}
</style></head><body><div class="wrap"><h1>Демо-сайты</h1><p>Всего клиентов: {len(leads)}</p>
{"".join(blocks)}
</div></body></html>
"""
    (ROOT / "index.html").write_text(index, encoding="utf-8")
    print(f"Собрано сайтов: {len(leads)}")


if __name__ == "__main__":
    main()
