#!/usr/bin/env python3
"""Генератор демо-сайтов.

Берёт клиентов из data/leads.json и собирает:
  demos/<slug>.html     — демо-сайт для каждого клиента
  index.html            — каталог всех демо, новые сверху
  reports/<date>.md     — отчёт со ссылками за каждый день

Запуск: python3 tools/build.py
"""
import html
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


def render_site(lead, n):
    name = e(lead["name"])
    city = e(lead.get("city", ""))
    addr = e(lead.get("address", ""))
    phone = e(lead.get("phone") or "+7 (___) ___-__-__")
    services = "".join(
        f'<div class="svc"><h3>{e(t)}</h3><p class="muted">{e(d)}</p><span class="from">{e(p)}</span></div>'
        for t, d, p in n["services"])
    steps = "".join(
        f'<div class="step"><h3>{e(t)}</h3><span class="muted">{e(w)}</span></div>' for t, w in n["steps"])
    facts = []
    if lead.get("rating"):
        facts.append(f'<span>★ <b>{e(lead["rating"])}</b> на картах</span>')
    if addr:
        facts.append(f'<span>{addr}</span>')
    facts_html = "".join(facts)
    return f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>{name}: демо-сайт</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700&family=Golos+Text:wght@400;500;600&display=swap">
<style>
:root{{--bg:#f4f5f3;--surface:#fff;--fg:#1c2220;--muted:#5d6762;--line:#d6dbd7;--accent:{n["accent"]};--accent-fg:#fff;--demo:#fff3c4;--demo-fg:#5a4500;
--display:"Unbounded","Arial Black",system-ui,sans-serif;--body:"Golos Text",system-ui,-apple-system,"Segoe UI",sans-serif}}
@media (prefers-color-scheme:dark){{:root{{--bg:#131716;--surface:#1b211f;--fg:#e8ecea;--muted:#9aa4a0;--line:#2e3734;--accent:{n["accent_dark"]};--accent-fg:#101413;--demo:#3a3215;--demo-fg:#f2dd9a;color-scheme:dark}}}}
*{{box-sizing:border-box}}
body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 var(--body)}}
.wrap{{max-width:1080px;margin:0 auto;padding-left:16px;padding-right:16px}}
h1,h2,h3{{font-family:var(--display);line-height:1.15;margin:0;text-wrap:balance}}
h1{{font-size:clamp(28px,5vw,48px)}} h2{{font-size:clamp(22px,3.2vw,32px)}} h3{{font-size:16px;font-weight:500}}
p{{margin:0}} .muted{{color:var(--muted)}}
.eyebrow{{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);font-weight:600}}
.demo{{background:var(--demo);color:var(--demo-fg);font-size:13px;text-align:center}} .demo .wrap{{padding-block:8px}}
header .wrap{{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-block:18px}}
.logo{{font-family:var(--display);font-weight:700;font-size:18px}}
.phone{{font-weight:600;font-variant-numeric:tabular-nums;user-select:all}}
.btn{{display:inline-flex;border:0;border-radius:10px;padding:13px 20px;font:inherit;font-weight:600;text-decoration:none;cursor:pointer;background:var(--accent);color:var(--accent-fg)}}
.hero .wrap{{display:grid;gap:20px;padding-block:40px 64px;max-width:760px;margin-left:max(16px,calc((100% - 1080px)/2))}}
.lead{{font-size:18px;color:var(--muted)}}
.facts{{display:flex;flex-wrap:wrap;gap:8px 20px;font-size:14px}}
section .wrap{{display:grid;gap:24px;padding-block:48px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}}
.svc{{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:20px;display:grid;gap:8px;align-content:start}}
.from{{color:var(--accent);font-weight:600;font-variant-numeric:tabular-nums}}
.steps{{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px;counter-reset:s;border-top:2px solid var(--fg);padding-top:16px}}
.step{{display:grid;gap:4px}} .step::before{{counter-increment:s;content:counter(s);font-family:var(--display);font-size:26px;color:var(--accent)}}
.contact{{display:grid;grid-template-columns:1fr 1fr;gap:32px;align-items:start}}
dl{{display:grid;grid-template-columns:auto 1fr;gap:8px 20px;margin:0}} dt{{color:var(--muted)}} dd{{margin:0;font-weight:500}}
form{{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:24px;display:grid;gap:12px}}
input{{font:inherit;padding:12px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--fg);width:100%}}
.ok{{background:var(--demo);color:var(--demo-fg);border-radius:8px;padding:12px;font-size:14px}}
[hidden]{{display:none!important}}
.offer{{position:sticky;bottom:0;background:#111;color:#fff;z-index:5;padding-bottom:env(safe-area-inset-bottom,0px)}}
.offer .wrap{{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;padding-block:12px}}
.offer b{{display:block}} .offer span{{font-size:13px;opacity:.8}}
.offer-btn{{background:#ffd43b;color:#111}} .offer-tg{{font-size:12px;opacity:.8}}
@media (max-width:600px){{.offer .wrap>div span,.offer .wrap>div b{{display:none}} .offer .wrap{{padding-block:8px}} .offer-btn{{padding:10px 14px}}}}
footer{{border-top:1px solid var(--line);color:var(--muted);font-size:14px}} footer .wrap{{padding-block:24px}}
:focus-visible{{outline:2px solid var(--accent);outline-offset:2px}}
@media (max-width:760px){{.contact{{grid-template-columns:1fr}}}}
</style>
</head>
<body>
<div class="demo"><div class="wrap">Демо-концепт сайта для «{name}». Это не официальный сайт компании, а пример того, как он может выглядеть.</div></div>
<header><div class="wrap"><span class="logo">{name}</span><span class="phone">{phone}</span></div></header>
<div class="hero"><div class="wrap">
  <span class="eyebrow">{e(n["label"])}{" · " + city if city else ""}</span>
  <h1>{e(n["headline"])}{" " + e(lead["city_in"]) if lead.get("city_in") else ""}</h1>
  <p class="lead">{e(n["lead"])}</p>
  <div class="facts">{facts_html}</div>
  <div><a class="btn" href="#zayavka">{e(n["cta"])}</a></div>
</div></div>
<section><div class="wrap"><div><span class="eyebrow">Услуги и цены</span><h2>Что мы делаем</h2></div><div class="grid">{services}</div>
<p class="muted">Цены примерные, на настоящем сайте будет ваш прайс.</p></div></section>
<section><div class="wrap"><div><span class="eyebrow">Как работаем</span><h2>Просто и понятно</h2></div><div class="steps">{steps}</div></div></section>
<section id="zayavka"><div class="wrap contact">
  <div style="display:grid;gap:16px"><span class="eyebrow">Контакты</span><h2>Ждём вас</h2>
    <dl><dt>Телефон</dt><dd class="phone">{phone}</dd>{f"<dt>Адрес</dt><dd>{addr}</dd>" if addr else ""}</dl></div>
  <form id="f" novalidate><h3>{e(n["cta"])}</h3>
    <input id="fn" placeholder="Как вас зовут" autocomplete="name">
    <input id="fp" type="tel" placeholder="+7 (___) ___-__-__" autocomplete="tel">
    <button class="btn" type="submit">Отправить</button>
    <div class="ok" id="ok" hidden>Это демо, заявка никуда не ушла. На настоящем сайте она сразу придёт владельцу в Telegram.</div></form>
</div></section>
<footer><div class="wrap">© {name}{", " + city if city else ""} · демо-концепт</div></footer>
{offer_html(lead)}
<script>document.getElementById("f").addEventListener("submit",function(ev){{ev.preventDefault();document.getElementById("ok").hidden=false}});</script>
</body>
</html>
"""


def main():
    leads_path = ROOT / "data/leads.json"
    leads = json.loads(leads_path.read_text(encoding="utf-8")) if leads_path.exists() else []
    used = set()
    for lead in leads:
        slug = lead.get("slug") or slugify(f'{lead["name"]}-{lead.get("city", "")}')
        base, i = slug, 2
        while slug in used:
            slug, i = f"{base}-{i}", i + 1
        lead["slug"] = slug
        used.add(slug)
        niche = NICHES.get(lead.get("niche"), NICHES["default"])
        (ROOT / "demos" / f"{slug}.html").write_text(render_site(lead, niche), encoding="utf-8")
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
            lines.append(f'  - Демо: {BASE_URL}demos/{x["slug"]}.html')
            if x.get("phone"):
                lines.append(f'  - Телефон: {x["phone"]}')
            if x.get("source"):
                lines.append(f'  - Карточка: {x["source"]}')
        (ROOT / "reports" / f"{date}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    # каталог
    blocks = ['<a class="card" href="demos/mebel-demo.html"><b>Мебель на заказ (образец)</b><span>Мастерская «Рейка» · калькулятор кухни</span></a>']
    for date in sorted(by_date, reverse=True):
        blocks.append(f'<h2>{e(date)} · {len(by_date[date])} шт.</h2>')
        for x in by_date[date]:
            nl = NICHES.get(x.get("niche"), NICHES["default"])["label"]
            blocks.append(f'<a class="card" href="demos/{e(x["slug"])}.html"><b>{e(x["name"])}</b>'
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
