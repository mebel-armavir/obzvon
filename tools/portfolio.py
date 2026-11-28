#!/usr/bin/env python3
"""Портфолио: 6 примеров сайтов для вымышленных компаний + витрина portfolio/index.html.

Запуск: python3 tools/portfolio.py
Ссылка: https://mebel-armavir.github.io/obzvon/portfolio/
"""
import html
import json
import shutil
import sys
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from pages import build_site  # noqa: E402
from icons import icon  # noqa: E402

BASE = "https://mebel-armavir.github.io/obzvon/portfolio/"
NICHES = json.loads((ROOT / "tools/niches.json").read_text(encoding="utf-8"))
CONFIG = json.loads((ROOT / "tools/config.json").read_text(encoding="utf-8"))
OUT = ROOT / "portfolio"

# Вымышленные компании: это примеры работ, а не реальные заказчики.
WORKS = [
    {"slug": "dubrava", "name": "Дубрава", "niche": "mebel", "city": "Краснодар", "city_in": "в Краснодаре",
     "tag": "Кухни и шкафы на заказ", "feat": "Калькулятор кухни по метрам и фасадам"},
    {"slug": "shinnyj-dvor", "name": "Шинный двор", "niche": "shinomontazh", "city": "Ставрополь", "city_in": "в Ставрополе",
     "tag": "Шиномонтаж и хранение шин", "feat": "Онлайн-запись без очереди и расчёт по радиусу"},
    {"slug": "britva", "name": "Бритва", "niche": "barber", "city": "Ростов-на-Дону", "city_in": "в Ростове",
     "tag": "Барбершоп", "feat": "Выбор мастера и запись на время"},
    {"slug": "lavanda", "name": "Лаванда", "niche": "krasota", "city": "Сочи", "city_in": "в Сочи",
     "tag": "Салон красоты", "feat": "Калькулятор услуг и онлайн-консультант"},
    {"slug": "nebo", "name": "Небо", "niche": "potolki", "city": "Воронеж", "city_in": "в Воронеже",
     "tag": "Натяжные потолки", "feat": "Расчёт потолка по площади и полотну"},
    {"slug": "chistyj-dom", "name": "Чистый дом", "niche": "klining", "city": "Волгоград", "city_in": "в Волгограде",
     "tag": "Клининг", "feat": "Цена уборки за минуту и запись на дату"},
]


def e(x):
    return html.escape(str(x or ""), quote=True)


def build_sites():
    sites = OUT / "sites"
    (sites / "_assets").mkdir(parents=True, exist_ok=True)
    for f in ("site.css", "site.js"):
        shutil.copy(ROOT / "tools/site" / f, sites / "_assets" / f)
    for w in WORKS:
        lead = dict(w)
        lead["banner"] = "Пример работы. Компания вымышленная: такой сайт можно сделать для вашего бизнеса за 1 день."
        lead["footer_note"] = "Пример работы · компания вымышленная"
        lead["offer_msg"] = f"Здравствуйте! Хочу такой же сайт, как пример «{w['name']}» ({w['tag'].lower()}), для своего бизнеса."
        build_site(lead, NICHES[w["niche"]], CONFIG, sites / w["slug"], f"{BASE}sites/{w['slug']}/")


def build_showcase():
    tg = (CONFIG.get("telegram") or "").lstrip("@")
    tg_link = f"https://t.me/{tg}?text=" + quote("Здравствуйте! Посмотрел портфолио, хочу сайт для своего бизнеса.")
    cards = []
    for i, w in enumerate(WORKS):
        n = NICHES[w["niche"]]
        cards.append(f'''<article class="work rv" style="--a:{n["accent"]};--d:{i % 3}">
<a class="shot" href="sites/{w["slug"]}/" target="_blank" rel="noopener" aria-label="Открыть сайт «{e(w["name"])}»">
<div class="bar"><i></i><i></i><i></i><span>пример сайта · {e(w["name"])}</span></div>
<div class="frame"><iframe src="sites/{w["slug"]}/index.html" loading="lazy" tabindex="-1" title="Сайт «{e(w["name"])}»"></iframe></div>
<span class="open">Открыть сайт ↗</span></a>
<div class="meta"><span class="ico">{icon(w["niche"])}</span><div><h3>{e(w["name"])}</h3><p>{e(w["tag"])} · {e(w["city"])}</p></div></div>
<p class="feat">{e(w["feat"])}</p>
<div class="pages"><a href="sites/{w["slug"]}/index.html" target="_blank" rel="noopener">Главная</a><a href="sites/{w["slug"]}/uslugi.html" target="_blank" rel="noopener">Услуги</a><a href="sites/{w["slug"]}/kalkulyator.html" target="_blank" rel="noopener">Калькулятор</a><a href="sites/{w["slug"]}/kontakty.html" target="_blank" rel="noopener">Контакты</a></div>
</article>''')
    page = f'''<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Денис — сайты для бизнеса</title>
<meta name="description" content="Сайты для малого бизнеса за 1 день: калькулятор цены, онлайн-запись, онлайн-консультант. Примеры работ и цены.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700;800&family=Golos+Text:wght@400;500;600&display=swap">
<style>
:root{{--ink:#0d0f14;--paper:#fff;--muted:#a4abb8;--line:rgba(255,255,255,.12);--y:#ffd43b;
--display:"Unbounded","Arial Black",system-ui,sans-serif;--body:"Golos Text",system-ui,-apple-system,"Segoe UI",sans-serif;--ease:cubic-bezier(.2,.7,.2,1)}}
*{{box-sizing:border-box}}
html{{scroll-behavior:smooth;color-scheme:dark}}
body{{margin:0;background:var(--ink);color:#f3f4f7;font:16px/1.6 var(--body);overflow-x:hidden}}
body::before{{content:"";position:fixed;inset:-50%;z-index:-2;pointer-events:none;
 background:linear-gradient(120deg,#1b2a6b 0%,#5b1f6e 18%,#0e5a6b 36%,#1b2a6b 52%,#6b3a12 70%,#3c1b6b 86%,#1b2a6b 100%);
 background-size:200% 200%;animation:ether 20s ease-in-out infinite alternate,hue 30s linear infinite}}
body::after{{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:rgba(10,12,18,.55)}}
@keyframes ether{{0%{{background-position:0% 0%;transform:rotate(0)}}50%{{background-position:100% 60%;transform:rotate(6deg) scale(1.08)}}100%{{background-position:40% 100%;transform:rotate(-4deg)}}}}
@keyframes hue{{to{{filter:hue-rotate(360deg)}}}}
a{{color:inherit}}
.wrap{{max-width:1180px;margin:0 auto;padding-left:max(18px,env(safe-area-inset-left,0px));padding-right:max(18px,env(safe-area-inset-right,0px))}}
h1,h2,h3{{font-family:var(--display);margin:0;line-height:1.05;text-wrap:balance}}
.top .wrap{{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-block:18px}}
.logo{{font-family:var(--display);font-weight:800;font-size:18px}}
.logo b{{color:var(--y)}}
.btn{{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:999px;padding:15px 26px;font:600 16px var(--body);text-decoration:none;cursor:pointer;background:var(--y);color:#111;transition:transform .25s var(--ease),box-shadow .25s var(--ease)}}
.btn:hover{{transform:translateY(-2px);box-shadow:0 14px 34px -12px rgba(255,212,59,.7)}}
.btn-ghost{{background:rgba(255,255,255,.08);color:#fff;border:1px solid var(--line)}}
.btn-sm{{padding:10px 18px;font-size:14px}}
.hero .wrap{{padding-block:56px 72px;display:grid;gap:22px}}
.hero h1{{font-size:clamp(36px,7vw,86px);font-weight:800;max-width:14ch}}
.hero h1 span{{background:linear-gradient(90deg,#ffd43b,#ff7ac6,#7ad8ff,#ffd43b);background-size:300% auto;-webkit-background-clip:text;background-clip:text;color:transparent;animation:flow 8s linear infinite}}
@keyframes flow{{to{{background-position:300% center}}}}
.hero p{{font-size:clamp(17px,2vw,20px);color:#c9cfdb;max-width:38em}}
.facts{{display:flex;flex-wrap:wrap;gap:10px}}
.facts span{{padding:8px 14px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid var(--line);font-size:14px}}
.ctas{{display:flex;flex-wrap:wrap;gap:12px}}
section{{padding-block:64px}}
.head{{display:grid;gap:10px;margin-bottom:32px;max-width:720px}}
.head h2{{font-size:clamp(26px,4vw,44px)}}
.head p{{color:#c9cfdb}}
.eyebrow{{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:var(--y);font-weight:600}}
.works{{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:22px}}
.work{{background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:24px;padding:14px;display:grid;gap:14px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:transform .4s var(--ease),border-color .4s,box-shadow .4s}}
.work:hover{{transform:translateY(-6px);border-color:var(--a);box-shadow:0 30px 60px -30px var(--a)}}
.shot{{position:relative;display:block;border-radius:16px;overflow:hidden;background:#fff;text-decoration:none}}
.bar{{display:flex;align-items:center;gap:6px;padding:8px 10px;background:#eceef2;color:#666;font-size:11px}}
.bar i{{width:9px;height:9px;border-radius:50%;background:#d4d7de}}.bar i:first-child{{background:#ff5f57}}.bar i:nth-child(2){{background:#febc2e}}.bar i:nth-child(3){{background:#28c840}}
.bar span{{margin-left:8px;background:#fff;border-radius:6px;padding:2px 10px}}
.frame{{position:relative;height:300px;overflow:hidden}}
.frame iframe{{position:absolute;top:0;left:0;width:1280px;height:1150px;border:0;transform:scale(.27);transform-origin:0 0;pointer-events:none;transition:transform 6s ease-in-out}}
.work:hover .frame iframe{{transform:scale(.27) translateY(-560px)}}
.open{{position:absolute;right:12px;bottom:12px;background:var(--ink);color:#fff;border-radius:999px;padding:8px 14px;font-size:13px;opacity:0;transform:translateY(8px);transition:all .3s var(--ease)}}
.work:hover .open,.shot:focus-visible .open{{opacity:1;transform:none}}
.meta{{display:flex;gap:12px;align-items:center;padding:0 6px}}
.meta .ico{{flex:none;width:46px;height:46px;border-radius:14px;background:#fff;padding:5px;display:grid;place-items:center}}
.meta h3{{font-size:18px}}.meta p{{margin:2px 0 0;color:var(--muted);font-size:14px}}
.feat{{margin:0;padding:0 6px;color:#dfe3ea;font-size:15px}}
.pages{{display:flex;flex-wrap:wrap;gap:6px;padding:0 6px 6px}}
.pages a{{font-size:13px;text-decoration:none;padding:6px 12px;border-radius:999px;border:1px solid var(--line);transition:all .2s}}
.pages a:hover{{background:var(--a);border-color:var(--a)}}
.inc{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}}
.inc div{{background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:18px;padding:20px}}
.inc b{{display:block;font-family:var(--display);font-size:16px;margin-bottom:6px}}
.inc span{{color:#c9cfdb;font-size:15px}}
.prices{{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}}
.price{{background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:22px;padding:26px;display:grid;gap:12px;align-content:start}}
.price.hot{{border-color:var(--y);background:linear-gradient(160deg,rgba(255,212,59,.16),rgba(255,255,255,.04))}}
.price h3{{font-size:20px}}.price .sum{{font-family:var(--display);font-size:34px;font-weight:800}}
.price ul{{margin:0;padding:0;list-style:none;display:grid;gap:8px;color:#dfe3ea;font-size:15px}}
.price li::before{{content:"✓ ";color:var(--y)}}
.steps{{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;counter-reset:s}}
.steps div{{padding-top:14px;border-top:2px solid var(--line)}}
.steps div::before{{counter-increment:s;content:counter(s);display:block;font-family:var(--display);font-size:32px;color:var(--y)}}
.steps span{{color:#c9cfdb}}
.final{{text-align:center;display:grid;gap:18px;justify-items:center;padding-block:80px 120px}}
.final h2{{font-size:clamp(28px,5vw,56px);max-width:16ch}}
footer{{color:var(--muted);font-size:13px;text-align:center;padding-bottom:40px}}
.js .rv{{opacity:0;transform:translateY(28px);transition:opacity .8s var(--ease),transform .8s var(--ease);transition-delay:calc(var(--d,0)*100ms)}}
.js .rv.in{{opacity:1;transform:none}}
:focus-visible{{outline:3px solid var(--y);outline-offset:3px}}
@media (max-width:720px){{.works{{grid-template-columns:1fr}}.frame{{height:260px}}.frame iframe{{transform:scale(.265)}}.work:hover .frame iframe{{transform:scale(.265)}}.top .btn-sm{{display:none}}}}
@media (prefers-reduced-motion:reduce){{*,*::before,*::after{{animation:none!important;transition:none!important}}.js .rv{{opacity:1;transform:none}}}}
</style>
<script>document.documentElement.classList.add("js")</script>
</head>
<body>
<header class="top"><div class="wrap"><span class="logo">Денис<b>.</b>сайты</span><a class="btn btn-sm" href="{e(tg_link)}" target="_blank" rel="noopener">Написать в Telegram</a></div></header>

<section class="hero" style="padding:0"><div class="wrap">
<span class="eyebrow">Сайты для малого бизнеса</span>
<h1>Сайт, который <span>приводит клиентов</span>, за 1 день</h1>
<p>Делаю современные сайты для мастерских, салонов, автосервисов и сервисных компаний: с калькулятором цены, онлайн-записью и консультантом, который отвечает клиентам круглосуточно.</p>
<div class="facts"><span>⚡ Готово за 1 день</span><span>📱 Идеально на телефоне</span><span>💬 Онлайн-консультант 24/7</span><span>₽ Оплата после готовности</span></div>
<div class="ctas"><a class="btn" href="#works">Смотреть примеры ↓</a><a class="btn btn-ghost" href="#prices">Цены</a></div>
</div></section>

<section id="works"><div class="wrap">
<div class="head rv"><span class="eyebrow">Примеры работ</span><h2>6 сайтов для разных ниш</h2><p>Нажмите на сайт, чтобы открыть и полистать его. В каждом 4 страницы: главная, услуги, калькулятор и контакты. Компании в примерах вымышленные, ваш сайт будет с вашими фото, ценами и контактами.</p></div>
<div class="works">{"".join(cards)}</div>
</div></section>

<section><div class="wrap">
<div class="head rv"><span class="eyebrow">Что внутри</span><h2>Каждый сайт уже умеет</h2></div>
<div class="inc">
<div class="rv"><b>Калькулятор цены</b><span>Клиент сам считает стоимость и сразу записывается.</span></div>
<div class="rv" style="--d:1"><b>Онлайн-запись</b><span>Выбор дня и времени, заявка приходит вам в мессенджер.</span></div>
<div class="rv" style="--d:2"><b>Онлайн-консультант</b><span>Отвечает на частые вопросы клиентов днём и ночью.</span></div>
<div class="rv"><b>Кнопки WhatsApp и звонка</b><span>Клиент пишет или звонит в один клик.</span></div>
<div class="rv" style="--d:1"><b>Красивый дизайн</b><span>Анимации, цветной фон в стиле вашего бизнеса.</span></div>
<div class="rv" style="--d:2"><b>Под телефон</b><span>Большинство клиентов заходят с телефона, всё удобно.</span></div>
</div></div></section>

<section id="prices"><div class="wrap">
<div class="head rv"><span class="eyebrow">Цены</span><h2>Три пакета</h2></div>
<div class="prices">
<div class="price rv"><h3>Старт</h3><span class="sum">4 990 ₽</span><ul><li>Сайт из 4 страниц</li><li>Ваши фото, цены и контакты</li><li>Кнопки звонка и WhatsApp</li><li>Заявки в мессенджер</li><li>Готово за 1 день</li></ul></div>
<div class="price hot rv" style="--d:1"><h3>Бизнес ⭐</h3><span class="sum">9 900 ₽</span><ul><li>Всё из «Старт»</li><li>Свой домен на год</li><li>Онлайн-консультант</li><li>Онлайн-запись и калькулятор под ваши цены</li><li>Отзывы с карт и добавление в Яндекс</li></ul></div>
<div class="price rv" style="--d:2"><h3>Премиум</h3><span class="sum">14 990 ₽</span><ul><li>Всё из «Бизнес»</li><li>До 8 страниц</li><li>Оформление карточек на Яндекс.Картах и в 2ГИС</li><li>Тексты под поиск</li><li>Месяц поддержки бесплатно</li></ul></div>
</div></div></section>

<section><div class="wrap">
<div class="head rv"><span class="eyebrow">Как работаем</span><h2>Всё просто</h2></div>
<div class="steps">
<div class="rv"><b>Пишете мне</b><br><span>Рассказываете о бизнесе</span></div>
<div class="rv" style="--d:1"><b>Присылаете фото и цены</b><br><span>5–10 фото и прайс</span></div>
<div class="rv" style="--d:2"><b>Получаете сайт</b><br><span>На следующий день</span></div>
<div class="rv" style="--d:3"><b>Оплачиваете</b><br><span>Когда всё понравилось</span></div>
</div></div></section>

<section class="final"><div class="wrap" style="display:grid;gap:18px;justify-items:center">
<h2 class="rv">Хотите такой сайт для своего бизнеса?</h2>
<a class="btn rv" href="{e(tg_link)}" target="_blank" rel="noopener">Написать в Telegram @{e(tg)}</a>
</div></section>
<footer>Примеры работ: компании и их данные вымышленные.</footer>
<script>
(function(){{var els=document.querySelectorAll(".rv");
if("IntersectionObserver" in window){{var io=new IntersectionObserver(function(es){{es.forEach(function(e){{if(e.isIntersecting){{e.target.classList.add("in");io.unobserve(e.target)}}}})}},{{threshold:.12}});els.forEach(function(el){{io.observe(el)}})}}
setTimeout(function(){{els.forEach(function(el){{el.classList.add("in")}})}},3000);}})();
</script>
</body>
</html>
'''
    (OUT / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    build_sites()
    build_showcase()
    print("Портфолио собрано:", BASE)
