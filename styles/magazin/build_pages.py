"""Собирает HTML-страницы магазина «Секунда» (styles/magazin/sekunda/) из общего каркаса.
Запуск: python3 styles/magazin/build_pages.py
Шапка, меню, нижняя панель вкладок, поиск, помощник, плашка демо и кнопка «Хочу этот сайт» — общие;
содержимое страниц (main) — ниже в PAGES. Динамику рисует js/shop.js по атрибуту body[data-page]."""
import json, os, urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "sekunda")
CFG = json.load(open(os.path.join(ROOT, "..", "..", "tools", "config.json"), encoding="utf-8"))
URL = "https://mebel-armavir.github.io/obzvon/styles/magazin/sekunda/"
TG = "https://t.me/%s?text=%s" % (CFG["telegram"], urllib.parse.quote(
    "Здравствуйте! Хочу сайт-магазин как «Секунда». Пример: " + URL, safe=""))

ICONS = {
    "search": '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    "heart": '<path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5C19 15.6 12 20 12 20z"/>',
    "bag": '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    "cmp": '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    "home": '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
    "grid": '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    "arr": '<path d="M4 12h16M14 6l6 6-6 6"/>',
    "arl": '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    "chl": '<path d="m15 5-7 7 7 7"/>',
    "chr": '<path d="m9 5 7 7-7 7"/>',
    "x": '<path d="M6 6l12 12M18 6 6 18"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "minus": '<path d="M5 12h14"/>',
    "trash": '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    "shield": '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    "truck": '<path d="M2 6h11v10H2zM13 10h5l3 3v3h-8z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    "gem": '<path d="M6 4h12l3 5-9 11L3 9l3-5z"/><path d="M3 9h18M9 4l3 16M15 4l-3 16"/>',
    "ret": '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.6"/><path d="M4 4v4.6h4.6"/>',
    "star": '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    "phone": '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    "filter": '<path d="M3 5h18M6 12h12M10 19h4"/>',
    "check": '<path d="m5 12 4.5 4.5L19 7"/>',
    "box": '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
    "clock": '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    "send": '<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 4-4"/>',
    "wa": '<path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>',
    "rot": '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/><ellipse cx="12" cy="12" rx="3" ry="8"/>',
    "lock": '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
}
SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + "".join(
    '<symbol id="i-%s" viewBox="0 0 24 24">%s</symbol>' % (k, v) for k, v in ICONS.items()) + "</svg>"

def ic(n, cls="ic"):
    return '<svg class="%s" aria-hidden="true"><use href="#i-%s"/></svg>' % (cls, n)

NAV = [("index.html", "Главная"), ("katalog.html", "Каталог"), ("katalog.html?f=new", "Новинки"),
       ("katalog.html?sort=pop", "Популярное"), ("dostavka.html", "Доставка и гарантия"), ("otzyvy.html", "Отзывы")]
TABS = [("index.html", "home", "Главная"), ("katalog.html", "grid", "Каталог"), ("izbrannoe.html", "heart", "Избранное", "fav"),
        ("korzina.html", "bag", "Корзина", "cart"), ("kabinet.html", "user", "Кабинет")]

def head(title, desc, page):
    nav = "".join('<a href="%s"%s>%s</a>' % (h, ' aria-current="page"' if (h == page) else "", t) for h, t in NAV)
    tabs = ""
    for t in TABS:
        h, i, label = t[0], t[1], t[2]
        cnt = '<i class="cnt" data-count="%s"></i>' % t[3] if len(t) > 3 else ""
        tabs += '<a href="%s"%s><span class="tb-i">%s%s</span><span>%s</span></a>' % (
            h, ' aria-current="page"' if h == page else "", ic(i), cnt, label)
    return """<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#f3ede4">
<title>%(title)s — «Секунда», магазин часов (демо)</title>
<meta name="description" content="%(desc)s">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,300;1,400;1,500&family=Inter+Tight:wght@200;300;400;500;600&family=Manrope:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="css/shop.css">
</head>
<body data-page="%(pid)s">
<div class="pre" id="pre" aria-hidden="true"><div class="pre-in">
  <svg class="pre-dial" viewBox="0 0 120 120"><circle cx="60" cy="60" r="57"/><g class="pre-t"><line x1="60" y1="8" x2="60" y2="15" transform="rotate(0 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(6 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(12 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(18 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(24 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(30 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(36 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(42 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(48 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(54 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(60 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(66 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(72 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(78 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(84 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(90 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(96 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(102 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(108 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(114 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(120 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(126 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(132 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(138 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(144 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(150 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(156 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(162 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(168 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(174 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(180 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(186 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(192 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(198 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(204 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(210 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(216 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(222 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(228 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(234 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(240 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(246 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(252 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(258 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(264 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(270 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(276 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(282 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(288 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(294 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(300 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(306 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(312 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(318 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(324 60 60)"/><line x1="60" y1="8" x2="60" y2="15" transform="rotate(330 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(336 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(342 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(348 60 60)"/><line x1="60" y1="9" x2="60" y2="12" transform="rotate(354 60 60)"/></g><g class="pre-hand"><line x1="60" y1="72" x2="60" y2="12"/><circle cx="60" cy="60" r="2.6"/></g></svg>
  <b>Секунда</b><span class="pre-n">000</span>
</div></div>
<script>try{if(sessionStorage.getItem("sk.pre")||matchMedia("(prefers-reduced-motion: reduce)").matches)document.getElementById("pre").remove()}catch(e){}</script>
%(sprite)s
<div class="demo">Демо-концепт, не официальный сайт. «Секунда» — вымышленная марка: модели и цены — образцы для показа работы магазина.</div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="index.html" aria-label="Секунда — на главную"><b>Секунда</b><small>часы, которые вдохновляют</small></a>
  <nav class="nav" aria-label="Разделы">%(nav)s</nav>
  <div class="hd-ic">
    <button class="icb" data-open="search" aria-label="Поиск">%(i_search)s</button>
    <a class="icb hide-m" href="sravnenie.html" aria-label="Сравнение">%(i_cmp)s<i class="cnt" data-count="cmp"></i></a>
    <a class="icb" href="izbrannoe.html" aria-label="Избранное">%(i_heart)s<i class="cnt" data-count="fav"></i></a>
    <a class="icb" href="korzina.html" aria-label="Корзина" id="cartIcon">%(i_bag)s<i class="cnt" data-count="cart"></i></a>
    <a class="icb hide-m" href="kabinet.html" aria-label="Личный кабинет">%(i_user)s</a>
  </div>
</div></header>
<div class="srch" id="search" hidden><div class="srch-box wrap">
  <div class="srch-row">%(i_search)s<input type="search" id="q" placeholder="Поиск: модель, цвет, механизм, браслет…" autocomplete="off" aria-label="Поиск часов"><button class="icb" data-close="search" aria-label="Закрыть">%(i_x)s</button></div>
  <div class="srch-hints">Например: <button>синий</button><button>автоматический</button><button>рифлёный безель</button><button>до 25 000</button></div>
  <div class="srch-res" id="qres"></div>
</div></div>
<nav class="tabbar" aria-label="Нижнее меню">%(tabs)s</nav>
""" % dict(title=title, desc=desc, pid=page.split(".")[0], sprite=SPRITE, nav=nav, tabs=tabs,
           i_search=ic("search"), i_cmp=ic("cmp"), i_heart=ic("heart"), i_bag=ic("bag"), i_user=ic("user"), i_x=ic("x"))

FOOT = """
<footer class="ft"><div class="wrap">
  <div class="ft-top">
    <a class="logo" href="index.html"><b>Секунда</b><small>часы, которые вдохновляют</small></a>
    <form class="ft-sub" data-sub><label>Новинки и закрытые предложения — раз в месяц</label><div><input type="email" placeholder="Ваш e-mail" required aria-label="E-mail"><button class="btn">Подписаться</button></div></form>
  </div>
  <div class="ft-cols">
    <div><h4>Магазин</h4><a href="katalog.html">Каталог</a><a href="katalog.html?f=new">Новинки</a><a href="katalog.html?sort=pop">Популярное</a><a href="sravnenie.html">Сравнение</a></div>
    <div><h4>Покупателям</h4><a href="dostavka.html#dostavka">Доставка</a><a href="dostavka.html#oplata">Оплата</a><a href="dostavka.html#garantiya">Гарантия</a><a href="dostavka.html#vozvrat">Обмен и возврат</a></div>
    <div><h4>Аккаунт</h4><a href="kabinet.html">Личный кабинет</a><a href="kabinet.html#track">Где мой заказ</a><a href="izbrannoe.html">Избранное</a><a href="korzina.html">Корзина</a></div>
    <div class="ft-contact"><h4>Контакты</h4><div data-contacts></div></div>
  </div>
  <p class="ft-note">Демо-концепт интернет-магазина. «Секунда» — вымышленная марка; часы смоделированы и сняты в 3D-студии, это не фото реальных товаров. Ассортимент, цены и контакты владелец заменяет на свои.</p>
</div></footer>
<div class="offer"><a class="btn gold" href="%(tg)s" target="_blank" rel="noopener">Хочу этот сайт · %(price)s</a></div>
<button class="bot-btn" aria-label="Открыть помощника" data-bot>%(i_chat)s<i></i></button>
<section class="bot" id="bot" aria-label="Помощник" hidden>
  <header><b>Помощник «Секунды»</b><small>Демо-помощник. Настоящий ИИ-консультант подключается к сайту отдельно</small><button class="icb" data-bot aria-label="Закрыть">%(i_x)s</button></header>
  <div class="bot-log" id="botLog"></div>
  <div class="bot-q" id="botQ"></div>
  <form class="bot-f" id="botF"><input id="botI" placeholder="Спросите про доставку, гарантию, размер…" autocomplete="off" aria-label="Вопрос"><button class="icb" aria-label="Отправить">%(i_send)s</button></form>
</section>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script src="js/data.js"></script>
<script src="js/shop.js"></script>
<script src="js/fx.js"></script>
%(extra)s</body>
</html>
""" % dict(tg=TG, price=CFG["price_start"], i_chat=ic("chat"), i_x=ic("x"), i_send=ic("send"), extra="%(extra)s")

def crumbs(*items):
    out = '<nav class="crumbs" aria-label="Навигация"><a href="index.html">Главная</a>'
    for it in items:
        out += "<span>/</span>" + ('<a href="%s">%s</a>' % it if isinstance(it, tuple) else "<b>%s</b>" % it)
    return out + "</nav>"

PAGES = {}

PAGES["index.html"] = ("Главная", "Интернет-магазин наручных часов «Секунда»: каталог, новинки, доставка по России.", """
<main>
<section class="show" id="show" aria-label="Коллекция: листайте, часы сменяют друг друга"><div class="stick">
  <div class="sh-words" aria-hidden="true"></div>
  <div class="sh-floor" aria-hidden="true"></div>
  <div class="sh-photos" aria-hidden="true"></div>
  <canvas class="sh-3d" aria-label="Часы крупным планом"></canvas>
  <div class="sh-intro" data-step="0">
    <span class="kick">Премиальные часы</span>
    <h1>Точность<br><b>в каждой детали</b></h1>
    <p>Листайте — часы сами покажут каждую модель коллекции.</p>
    <div class="acts"><a class="btn" href="katalog.html">Каталог %(arr)s</a></div>
    <div class="hint"><i></i>листайте</div>
  </div>
  <div class="sh-panels"></div>
  <div class="sh-final">
    <h2>Выберите <b>свои</b></h2>
    <div class="acts"><a class="btn" href="katalog.html">Весь каталог %(arr)s</a><a class="btn ghost" href="sravnenie.html">Сравнить модели</a></div>
  </div>
  <div class="sh-bot"><span class="sh-count"></span><nav class="sh-rail" aria-label="Модели"></nav></div>
</div></section>

<section class="film" id="film" data-slug="grafit" aria-label="Классик Графит: оборот на 360 градусов" data-cursor="Листайте"><div class="film-stick">
  <canvas class="film-cv" aria-label="Часы «Классик Графит» поворачиваются при прокрутке"></canvas>
  <div class="film-h" data-at="0-0.16"><small>Один оборот</small><h2 data-split>Классик <b>Графит</b><br>со всех сторон</h2><p>Не 3D в браузере, а 72 кадра студийного рендера — как съёмка на поворотном столе.</p></div>
  <div class="film-c l" data-at="0.16-0.36"><span>01</span><h3>Циферблат</h3><p>Графитовый «солнечный луч»: от угольного до серого, когда на него падает свет.</p></div>
  <div class="film-c r" data-at="0.36-0.56"><span>02</span><h3>Безель</h3><p>Рифлёный, полированный: 60 граней ловят свет при каждом повороте.</p></div>
  <div class="film-c l" data-at="0.56-0.76"><span>03</span><h3>Браслет</h3><p>«Юбилей» из пяти звеньев, скрытая складная застёжка.</p></div>
  <div class="film-c r" data-at="0.76-1.01"><span>04</span><h3>40 мм · сапфир · 100 м</h3><p>Сапфировое стекло с лупой над датой, автоматический механизм.</p><a class="btn" href="tovar.html?id=klassik-grafit">Смотреть модель %(arr)s</a></div>
  <div class="film-meta"><span class="film-deg"><b>000</b>°</span><span class="film-bar"><i></i></span><span>360°</span></div>
</div></section>

<section class="perks wrap rv">
  <div>%(shield)s<b>Гарантия магазина</b><span>срок — в карточке каждой модели</span></div>
  <div>%(truck)s<b>Доставка по России</b><span>курьер, СДЭК, самовывоз</span></div>
  <div>%(gem)s<b>Сапфир и сталь</b><span>стекло не боится царапин</span></div>
  <div>%(ret)s<b>Обмен и возврат</b><span>по закону о защите прав потребителей</span></div>
</section>

<section class="sec wrap">
  <div class="sec-h rv"><h2><span>Новинки</span></h2><a class="more" href="katalog.html?f=new">Все новинки %(arr)s</a></div>
  <div class="grid cards" data-list="new"></div>
</section>

<section class="sec wrap">
  <div class="lines rv">
    <a class="line-tile" href="katalog.html?bracelet=Юбилей"><img data-img="grafit_pfront" alt="Линия «Классик»: браслет «Юбилей», рифлёный безель" loading="lazy"><div><small>Линия</small><h3>Классик</h3><p>Рифлёный безель, браслет «Юбилей» из пяти звеньев</p><span class="more">Смотреть %(arr)s</span></div></a>
    <a class="line-tile" href="katalog.html?bracelet=Устрица"><img data-img="okean_pfront" alt="Линия «Спорт»: браслет «Устрица», гладкий безель" loading="lazy"><div><small>Линия</small><h3>Спорт</h3><p>Гладкий безель, браслет «Устрица» из трёх широких звеньев</p><span class="more">Смотреть %(arr)s</span></div></a>
  </div>
</section>

<section class="sec wrap">
  <div class="sec-h rv"><h2><span>Популярное</span></h2><a class="more" href="katalog.html?sort=pop">Весь каталог %(arr)s</a></div>
  <div class="grid cards" data-list="pop"></div>
</section>

<section class="craft rv" aria-label="О часах">
  <div class="wrap craft-in">
    <div class="craft-txt">
      <small>Высокое качество и дизайн, проверенный временем</small>
      <h2>Каждая деталь —<br><b>на своём месте</b></h2>
      <ul class="craft-list">
        <li><b>Сапфировое стекло</b><span>с лупой над датой: число видно без усилий</span></li>
        <li><b>Рифлёный безель</b><span>60 полированных граней ловят свет</span></li>
        <li><b>Браслет из стали</b><span>каждое звено отдельно, скрытая складная застёжка</span></li>
        <li><b>Метки с люминофором</b><span>время читается и в темноте</span></li>
      </ul>
      <a class="btn light" href="katalog.html">Выбрать часы %(arr)s</a>
    </div>
    <div class="craft-img"><img data-img="izumrud_p34" alt="Часы «Классик Изумруд» крупно" loading="lazy"></div>
  </div>
</section>

<section class="sec wrap" id="otzyvy">
  <div class="sec-h rv"><h2><span>Отзывы покупателей</span></h2><a class="more" href="otzyvy.html">Все отзывы %(arr)s</a></div>
  <div data-reviews="all" data-limit="3"></div>
</section>

<section class="sec wrap">
  <div class="sec-h rv"><h2><span>Доставка, оплата, гарантия</span></h2></div>
  <div class="info3 rv">
    <a href="dostavka.html#dostavka">%(truck)s<h3>Доставка</h3><p>Курьером по городу, СДЭК по всей России или самовывоз из шоурума. Стоимость видна при оформлении.</p><span class="more">Подробнее %(arr)s</span></a>
    <a href="dostavka.html#oplata">%(lock)s<h3>Оплата</h3><p>Картой онлайн, по СБП или при получении. Онлайн-оплата идёт через защищённую страницу банка.</p><span class="more">Подробнее %(arr)s</span></a>
    <a href="dostavka.html#garantiya">%(shield)s<h3>Гарантия</h3><p>Гарантия магазина на механизм и сборку, гарантийный талон в коробке, сервис по гарантии.</p><span class="more">Подробнее %(arr)s</span></a>
  </div>
</section>
</main>
""")

PAGES["katalog.html"] = ("Каталог", "Каталог наручных часов: фильтры по цене, бренду, цвету и механизму, поиск.", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1 id="catTitle">Каталог часов</h1><span class="muted" id="catCount"></span></div>
  <div class="cat-bar">
    <label class="cat-q">%(search)s<input type="search" id="catQ" placeholder="Найти в каталоге" aria-label="Поиск в каталоге"></label>
    <button class="btn ghost fbtn" id="fOpen">%(filter)s Фильтры <i class="cnt" id="fCnt"></i></button>
    <label class="sel">Сортировка<select id="sort"><option value="pop">Сначала популярные</option><option value="new">Сначала новинки</option><option value="asc">Сначала дешевле</option><option value="desc">Сначала дороже</option></select></label>
  </div>
  <div class="chips" id="chips"></div>
  <div class="cat">
    <aside class="filters" id="filters" aria-label="Фильтры">
      <div class="f-head"><b>Фильтры</b><button class="icb" id="fClose" aria-label="Закрыть фильтры">%(x)s</button></div>
      <div class="f-body" id="fBody"></div>
      <div class="f-foot"><button class="btn ghost" id="fReset">Сбросить</button><button class="btn" id="fApply">Показать</button></div>
    </aside>
    <div><div class="grid cards" id="grid"></div><div class="empty" id="catEmpty" hidden><h3>Ничего не нашлось</h3><p>Попробуйте убрать часть фильтров или изменить запрос.</p><button class="btn" id="fReset2">Сбросить фильтры</button></div></div>
  </div>
</main>
""")

PAGES["tovar.html"] = ("Модель", "Страница модели: фотографии, характеристики, отзывы, доставка.", """
<main class="wrap page" id="product"></main>
<div id="story"></div>
<section class="wrap sec" id="related" hidden><div class="sec-h"><h2><span>Посмотрите также</span></h2></div><div class="grid cards" data-list="related"></div></section>
<div class="buybar" id="buybar" hidden></div>
<div class="lb" id="lb" hidden><button class="icb lb-x" aria-label="Закрыть">%(x)s</button><img alt=""><button class="icb lb-p" aria-label="Назад">%(chl)s</button><button class="icb lb-n" aria-label="Вперёд">%(chr)s</button></div>
""")

PAGES["korzina.html"] = ("Корзина", "Корзина магазина часов «Секунда».", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1>Корзина</h1><span class="muted" id="cartCount"></span></div>
  <div id="cart"></div>
</main>
""")

PAGES["izbrannoe.html"] = ("Избранное", "Избранные модели часов.", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1>Избранное</h1><span class="muted" id="favCount"></span><button class="btn ghost" id="favAll" hidden>%(bag)s Всё в корзину</button></div>
  <div class="grid cards" id="favGrid"></div>
  <div class="empty" id="favEmpty" hidden>%(heart)s<h3>Здесь пока пусто</h3><p>Нажмите на сердечко у модели, и она сохранится здесь.</p><a class="btn" href="katalog.html">В каталог</a></div>
</main>
""")

PAGES["sravnenie.html"] = ("Сравнение", "Сравнение моделей часов по характеристикам.", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1>Сравнение</h1><label class="sw"><input type="checkbox" id="diffOnly"><span></span>Только различия</label><button class="btn ghost" id="cmpClear" hidden>Очистить</button></div>
  <div id="cmp"></div>
</main>
""")

PAGES["oformlenie.html"] = ("Оформление заказа", "Оформление заказа: контакты, доставка, оплата.", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1>Оформление заказа</h1></div>
  <div id="checkout"></div>
</main>
""")

PAGES["kabinet.html"] = ("Личный кабинет", "Личный кабинет: заказы, отслеживание, профиль.", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1>Личный кабинет</h1></div>
  <div class="acc" id="acc"></div>
  <section class="track card-box rv" id="track">
    <h2>Где мой заказ?</h2>
    <p class="muted">Введите номер заказа из письма или SMS и телефон, указанный при оформлении.</p>
    <form class="track-f" id="trackF"><input name="num" placeholder="Номер заказа, например SK-261204-1234" required aria-label="Номер заказа"><input name="phone" type="tel" placeholder="+7 (9__) ___-__-__" required aria-label="Телефон" data-phone><button class="btn">Найти</button></form>
    <div id="trackRes"></div>
  </section>
</main>
""")

PAGES["dostavka.html"] = ("Доставка, оплата и гарантия", "Условия доставки, оплаты, гарантии, обмена и возврата.", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1>Доставка, оплата и гарантия</h1></div>
  <div class="dtabs" role="tablist"><button role="tab" data-t="dostavka" aria-selected="true">%(truck)s Доставка</button><button role="tab" data-t="oplata">%(lock)s Оплата</button><button role="tab" data-t="garantiya">%(shield)s Гарантия</button><button role="tab" data-t="vozvrat">%(ret)s Обмен и возврат</button></div>
  <section class="dpane" id="dostavka"><div class="opts" data-opts="delivery"></div>
    <div class="card-box"><h3>Как это работает</h3><ol class="steps"><li><b>Оформляете заказ</b><span>на сайте или через помощника</span></li><li><b>Менеджер подтверждает</b><span>наличие, адрес и время</span></li><li><b>Упаковываем</b><span>в фирменную коробку, со страховкой</span></li><li><b>Получаете</b><span>проверяете часы при получении</span></li></ol></div>
  </section>
  <section class="dpane" id="oplata" hidden><div class="opts" data-opts="payment"></div>
    <div class="card-box"><h3>Безопасность</h3><p>Данные карты вводятся только на защищённой странице банка-эквайера: сайт магазина их не видит и не хранит. Чек приходит на e-mail или по SMS.</p></div>
  </section>
  <section class="dpane" id="garantiya" hidden><div class="card-box">
    <h3>Гарантия магазина</h3>
    <p>На каждую модель действует гарантия магазина; её срок указан в карточке товара и в гарантийном талоне.</p>
    <ul class="ticks"><li>Покрывает: дефекты механизма, сборки и материалов.</li><li>Не покрывает: последствия ударов, попадание воды при нарушенной герметичности, естественный износ браслета и покрытия.</li><li>Обслуживание по гарантии — через магазин: принимаем часы в шоуруме или отправкой СДЭК.</li></ul>
    <p class="muted">Это образец условий: точные сроки и правила владелец магазина задаёт сам.</p></div>
  </section>
  <section class="dpane" id="vozvrat" hidden><div class="card-box">
    <h3>Обмен и возврат</h3>
    <ul class="ticks"><li>При покупке онлайн вы можете отказаться от часов в течение 7 дней после получения, если сохранены товарный вид, пломбы, упаковка и документы (ст. 26.1 Закона «О защите прав потребителей»).</li><li>Если обнаружился дефект — обратитесь в течение гарантийного срока: проверим часы и починим, заменим или вернём деньги по закону.</li><li>Деньги возвращаем тем же способом, которым была оплата.</li></ul>
  </div></section>
  <section class="sec"><div class="sec-h"><h2><span>Вопросы и ответы</span></h2></div><div class="faq" id="faq"></div></section>
</main>
""")

PAGES["otzyvy.html"] = ("Отзывы покупателей", "Отзывы покупателей магазина часов «Секунда».", """
<main class="wrap page">
  %(crumbs)s
  <div class="page-h"><h1>Отзывы покупателей</h1></div>
  <div class="rv-layout">
    <div data-reviews="all"></div>
    <aside class="card-box" id="revFormBox"><h3>Оставить отзыв</h3><div data-review-form="any"></div></aside>
  </div>
</main>
""")

CRUMB = {
    "katalog.html": crumbs("Каталог"), "korzina.html": crumbs("Корзина"), "izbrannoe.html": crumbs("Избранное"),
    "sravnenie.html": crumbs("Сравнение"), "oformlenie.html": crumbs(("korzina.html", "Корзина"), "Оформление"),
    "kabinet.html": crumbs("Личный кабинет"), "dostavka.html": crumbs("Доставка, оплата и гарантия"),
    "otzyvy.html": crumbs("Отзывы"),
}

for fn, (title, desc, body) in PAGES.items():
    d = {k: ic(k) for k in ICONS}
    d["crumbs"] = CRUMB.get(fn, "")
    IMAP = '<script type="importmap">{"imports":{"three":"../../vendor/three/three.module.js","three/addons/":"../../vendor/three/addons/"}}</script>\n'
    extra = {"index.html": IMAP + '<script type="module" src="js/show.js"></script>\n<script src="js/film.js"></script>\n',
             "tovar.html": IMAP + '<script src="js/anchors.js"></script>\n<script src="js/story.js"></script>\n'}.get(fn, "")
    html = head(title, desc, fn) + (body % d) + FOOT.replace("%(extra)s", extra)
    open(os.path.join(OUT, fn), "w", encoding="utf-8").write(html)
    print("ok", fn)
