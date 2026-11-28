"""Многостраничные демо-сайты: главная, услуги, калькулятор, контакты.

Каждая страница: демо-плашка, шапка с меню (бургер на телефоне), содержимое, подвал,
плашка «Хочу этот сайт», чат-помощник. Общие стили и скрипты лежат в demos/_assets/.
"""
import html
import json
from urllib.parse import quote

from icons import icon

PAGES = [("index.html", "Главная"), ("uslugi.html", "Услуги"), ("kalkulyator.html", "Калькулятор"), ("kontakty.html", "Контакты")]
PLACEHOLDER_PHONE = "+7 (___) ___-__-__"


def e(x):
    return html.escape(str(x or ""), quote=True)


def digits(phone):
    d = "".join(c for c in str(phone or "") if c.isdigit())
    if len(d) == 11 and d[0] == "8":
        d = "7" + d[1:]
    if len(d) == 10:
        d = "7" + d
    return d if len(d) == 11 else ""


def where(lead):
    return ", ".join(x for x in (lead.get("city"), lead.get("address")) if x)


def layout(lead, n, page, title, body, cfg, base_url):
    name = e(lead["name"])
    phone = lead.get("phone") or ""
    nav = "".join(f'<a href="{f}"{" aria-current=page" if f == page else ""}>{t}</a>' for f, t in PAGES)
    tg = (cfg.get("telegram") or "").lstrip("@")
    offer = ""
    if tg:
        msg = lead.get("offer_msg") or f'Здравствуйте! Хочу сайт для «{lead["name"]}» ({lead.get("city", "")}). Демо: {base_url}'
        offer = f'''<div class="offer"><div class="wrap">
<div class="txt"><b>Это может быть ваш сайт уже завтра</b><span>Подставим ваши фото, цены и контакты. {e(cfg["price_start"])} разово.</span></div>
<a class="btn" href="https://t.me/{e(tg)}?text={quote(msg)}" target="_blank" rel="noopener">Хочу этот сайт · {e(cfg["price_start"])}</a>
<span class="tg">Telegram: <b>@{e(tg)}</b></span></div></div>'''
    data = {
        "name": lead["name"], "city": lead.get("city", ""), "where": where(lead) or lead.get("city", ""),
        "phone": phone, "calc": n["calc"], "faq": n["faq"], "quick": n["quick"],
    }
    call = f'<a class="btn btn-sm head-call" href="tel:+{digits(phone)}">Позвонить</a>' if digits(phone) else '<a class="btn btn-sm head-call" href="kontakty.html">Записаться</a>'
    return f'''<!doctype html>
<html lang="ru" style="--a:{n["accent"]};--a-dark:{n["accent_dark"]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>{e(title)} — {name}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;600;700&family=Golos+Text:wght@400;500;600&display=swap">
<link rel="stylesheet" href="../_assets/site.css">
<script>document.documentElement.classList.add("js")</script>
</head>
<body>
<div class="demo"><div class="wrap">{e(lead["banner"]) if lead.get("banner") else f"Демо-концепт сайта для «{name}». Это не официальный сайт компании, а пример того, как он может выглядеть."}</div></div>
<header class="top"><div class="wrap">
<a class="logo" href="index.html"><span class="ico">{icon(lead.get("niche"))}</span><span>{name}</span></a>
<nav class="nav" aria-label="Меню">{nav}</nav>{call}
<button class="burger" aria-label="Меню" aria-expanded="false"><i></i></button>
</div></header>
<main>{body}</main>
<footer><div class="wrap"><span>© {name}{", " + e(lead["city"]) if lead.get("city") else ""}</span><span>{e(lead.get("footer_note") or "Демо-концепт · не официальный сайт")}</span></div></footer>
<button class="bot-btn" aria-label="Открыть онлайн-помощника" aria-expanded="false"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/></svg></button>
<div class="bot" role="dialog" aria-label="Онлайн-помощник" hidden>
<div class="bot-head"><span class="av">{icon(lead.get("niche"))}</span><div><b>Помощник «{name}»</b><span>онлайн · отвечает сразу</span></div><button aria-label="Закрыть">×</button></div>
<div class="bot-log" aria-live="polite"></div>
<div class="bot-quick"></div>
<form class="bot-form"><input type="text" placeholder="Напишите вопрос…" aria-label="Ваш вопрос" autocomplete="off"><button aria-label="Отправить">➤</button></form>
<div class="bot-note">Демо-помощник. Настоящий ИИ-консультант подключается к сайту отдельно.</div>
</div>
{offer}
<script>window.SITE={json.dumps(data, ensure_ascii=False)};</script>
<script src="../_assets/site.js" defer></script>
</body>
</html>
'''


def floaters(niche):
    spots = [(6, 70, 22, 0, 30), (22, 44, 26, -6, -50), (40, 56, 20, -12, 60), (58, 38, 24, -3, -40), (76, 60, 19, -9, 45), (90, 46, 23, -15, -30)]
    svg = icon(niche)
    return '<div class="floaters" aria-hidden="true">' + "".join(
        f'<span style="left:{x}%;--s:{s}px;--t:{t}s;--dl:{d}s;--rot:{r}deg">{svg}</span>' for x, s, t, d, r in spots) + "</div>"


def page_head(lead, eyebrow, title, text):
    return f'''<section class="page-hero" style="padding:0"><div class="wrap">
<div class="sec-head rv"><span class="eyebrow">{eyebrow}</span><h1 style="font-size:clamp(28px,4.4vw,48px)">{title}</h1><p>{text}</p></div>
</div></section>'''


def page_index(lead, n):
    city_in = f' {e(lead["city_in"])}' if lead.get("city_in") else ""
    chips = []
    if lead.get("rating"):
        chips.append(f'<span class="chip">★ <b data-count="{e(lead["rating"])}">0</b> на картах</span>')
    if lead.get("address"):
        chips.append(f'<span class="chip">📍 {e(lead["address"])}</span>')
    chips.append('<span class="chip">⚡ Ответ за 15 минут</span>')
    services = "".join(
        f'<a class="card rv" style="--d:{i}" href="uslugi.html#s{i}"><span class="num">0{i + 1}</span><h3>{e(t)}</h3><p>{e(d)}</p><span class="price">{e(p)}</span></a>'
        for i, (t, d, p) in enumerate(n["services"]))
    steps = "".join(f'<div class="step"><h3>{e(t)}</h3><span class="muted">{e(w)}</span></div>' for t, w in n["steps"])
    faq = "".join(f'<details class="rv"><summary>{e(q)}</summary><p>{e(a.replace("{name}", lead["name"]).replace("{phone}", lead.get("phone") or "на сайте").replace("{where}", where(lead) or lead.get("city", "")).replace("{city}", lead.get("city", "")))}</p></details>' for _, q, a in n["faq"][:4])
    badge = f'<div class="badge"><b>{e(n["services"][0][2])}</b>{e(n["services"][0][0])}</div>'
    return f'''
<section class="hero" style="padding:0"><div class="wrap">
<div class="hero-text">
<span class="eyebrow">{e(n["label"])}{" · " + e(lead["city"]) if lead.get("city") else ""}</span>
<h1>{e(n["headline"])}{city_in}</h1>
<p class="lead">{e(n["lead"])}</p>
<div class="chips">{"".join(chips)}</div>
<div class="ctas"><a class="btn" href="kalkulyator.html">Рассчитать стоимость →</a><a class="btn btn-ghost" href="kontakty.html">{e(n["cta"])}</a></div>
</div>
<div class="art"><div class="plate">{icon(lead.get("niche"))}</div>{badge}</div>
</div></section>

<section><div class="wrap">
<div class="perks">
<div class="perk rv"><span class="dot">₽</span><div><h3>Цена заранее</h3><p class="muted">Калькулятор на сайте и смета до начала работ.</p></div></div>
<div class="perk rv" style="--d:1"><span class="dot">✓</span><div><h3>Гарантия</h3><p class="muted">Отвечаем за качество каждой работы.</p></div></div>
<div class="perk rv" style="--d:2"><span class="dot">24</span><div><h3>Онлайн-помощник</h3><p class="muted">Ответит на вопросы в любое время, кнопка справа внизу.</p></div></div>
</div></div></section>

<section style="padding-top:0"><div class="wrap">
<div class="sec-head rv"><span class="eyebrow">Услуги</span><h2>Что мы делаем</h2><p>Понятные цены без скрытых доплат. Подробнее на странице «Услуги».</p></div>
<div class="grid">{services}</div>
</div></section>

<section style="padding-top:0"><div class="wrap">
<div class="sec-head rv"><span class="eyebrow">Как работаем</span><h2>Всё просто</h2></div>
<div class="steps">{steps}</div>
</div></section>

<section style="padding-top:0"><div class="wrap">
<div class="sec-head rv"><span class="eyebrow">Вопросы</span><h2>Часто спрашивают</h2></div>
<div class="faq">{faq}</div>
</div></section>

<section style="padding-top:0"><div class="wrap">
<div class="band rv"><h2>Узнайте точную цену за минуту</h2><a class="btn" href="kalkulyator.html">Открыть калькулятор</a></div>
</div></section>'''


def page_services(lead, n):
    tabs = "".join(f'<button class="tab" role="tab" id="t{i}" aria-controls="s{i}" aria-selected="{"true" if i == 0 else "false"}">{e(t)}</button>' for i, (t, _, _) in enumerate(n["services"]))
    panels = []
    for i, (t, d, p) in enumerate(n["services"]):
        inc = [d, "Консультация и подбор решения", "Работа опытного мастера", "Гарантия на выполненную работу", "Цена фиксируется до начала работ"]
        panels.append(f'''<div class="panel" id="s{i}" role="tabpanel" aria-labelledby="t{i}"{"" if i == 0 else " hidden"}>
<div style="display:grid;gap:14px"><h3 style="font-size:24px">{e(t)}</h3><p class="muted">{e(d)}. {e(n["lead"])}</p>
<ul>{"".join(f"<li>{e(x)}</li>" for x in inc)}</ul></div>
<div class="side"><span class="muted">Стоимость</span><span class="price">{e(p)}</span><a class="btn" href="kalkulyator.html">Рассчитать точно</a><a class="btn btn-ghost" href="kontakty.html">{e(n["cta"])}</a></div>
</div>''')
    table = "".join(f'<div class="card rv" style="--d:{i}"><h3>{e(t)}</h3><p>{e(d)}</p><span class="price">{e(p)}</span></div>' for i, (t, d, p) in enumerate(n["services"]))
    return f'''
{page_head(lead, "Услуги и цены", f"Услуги «{e(lead['name'])}»", "Выберите услугу, чтобы посмотреть, что в неё входит.")}
<section><div class="wrap">
<div class="tabs" role="tablist">{tabs}</div>
{"".join(panels)}
</div></section>
<section style="padding-top:0"><div class="wrap">
<div class="sec-head rv"><h2>Прайс</h2><p>Цены примерные. На настоящем сайте будет ваш прайс.</p></div>
<div class="grid">{table}</div>
</div></section>'''


def page_calc(lead, n):
    return f'''
{page_head(lead, "Калькулятор", e(n["calc"]["title"]), "Подвигайте ползунки и выберите варианты: цена пересчитается сразу.")}
<section><div class="wrap">
<div class="calc" id="calc">
<div class="calc-form"></div>
<aside class="calc-res" aria-live="polite"><span>Примерная стоимость</span><div class="sum">0 ₽</div><div class="rows"></div>
<a class="btn calc-book" href="kontakty.html">Записаться с этим расчётом</a>
<p class="note">Расчёт ориентировочный. Точную цену назовём после консультации.</p></aside>
</div></div></section>'''


def page_contacts(lead, n):
    phone = lead.get("phone") or ""
    d = digits(phone)
    addr = where(lead)
    rows = [f'<dt>Телефон</dt><dd class="phone">{e(phone or PLACEHOLDER_PHONE)}</dd>']
    if addr:
        rows.append(f'<dt>Адрес</dt><dd>{e(addr)}</dd>')
    rows.append('<dt>Часы работы</dt><dd>уточняйте по телефону</dd>')
    btns = []
    if d:
        btns.append(f'<a class="btn" href="tel:+{d}">Позвонить</a>')
        btns.append(f'<a class="btn btn-wa" href="https://wa.me/{d}" target="_blank" rel="noopener">Написать в WhatsApp</a>')
    if addr:
        btns.append(f'<a class="btn btn-ghost" href="https://yandex.ru/maps/?text={quote(addr)}" target="_blank" rel="noopener">Маршрут на карте</a>')
    faq = "".join(f'<details class="rv"><summary>{e(q)}</summary><p>{e(a.replace("{name}", lead["name"]).replace("{phone}", phone or "на сайте").replace("{where}", addr or lead.get("city", "")).replace("{city}", lead.get("city", "")))}</p></details>' for _, q, a in n["faq"])
    return f'''
{page_head(lead, "Контакты", e(n["cta"]), "Выберите удобный день и время, оставьте номер, и администратор подтвердит запись.")}
<section><div class="wrap">
<div class="contact">
<div class="info rv"><h3>{e(lead["name"])}</h3><dl>{"".join(rows)}</dl><div class="ctas">{"".join(btns)}</div></div>
<form class="book rv" novalidate>
<h3>Онлайн-запись</h3>
<span class="muted">День</span><div class="days" role="group" aria-label="День"></div>
<span class="muted">Время</span><div class="slots" role="group" aria-label="Время"></div>
<input type="text" id="f-name" placeholder="Как вас зовут" autocomplete="name">
<input type="tel" id="f-phone" placeholder="+7 (___) ___-__-__" autocomplete="tel">
<textarea id="f-note" rows="2" placeholder="Комментарий (необязательно)"></textarea>
<button class="btn" type="submit">Записаться</button>
<div class="ok" hidden></div>
</form>
</div></div></section>
<section style="padding-top:0"><div class="wrap">
<div class="sec-head rv"><span class="eyebrow">Вопросы и ответы</span><h2>Ответы на частые вопросы</h2></div>
<div class="faq">{faq}</div>
</div></section>'''


def build_site(lead, n, cfg, out_dir, base_url):
    out_dir.mkdir(parents=True, exist_ok=True)
    bodies = {"index.html": page_index, "uslugi.html": page_services, "kalkulyator.html": page_calc, "kontakty.html": page_contacts}
    for f, title in PAGES:
        out_dir.joinpath(f).write_text(layout(lead, n, f, title, bodies[f](lead, n), cfg, base_url), encoding="utf-8")
