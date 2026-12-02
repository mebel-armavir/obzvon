"""Собирает обучающий набор для DELIKSAN ИИ из текстов Дениса.

Источники: prodazhi.md (первые сообщения и ответы на возражения), deliksan/obuchenie/moi_teksty.md
(свои переписки), data/leads.json + шаблоны сообщений из klienty/ (реальные сообщения клиентам),
tools/niches.json (ответы консультанта по нишам), ii/pamyat.md (что мы сделали).
Результат: deliksan/obuchenie/dataset.jsonl — по строке на пример в формате {"messages": [...]}.
Запуск: python3 tools/deliksan_dataset.py
"""
import json
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "deliksan" / "obuchenie" / "dataset.jsonl"
ME = "Денис"

SYSTEM = ("Ты — DELIKSAN ИИ, собственная нейросеть Дениса. Отвечай по-русски, коротко, просто и по делу, "
          "в стиле Дениса: вежливо, без давления, с конкретикой. Не выдумывай факты.")

rnd = random.Random(42)
examples = []


def add(user, answer):
    user, answer = user.strip(), answer.strip()
    if user and answer:
        examples.append({"messages": [{"role": "system", "content": SYSTEM},
                                      {"role": "user", "content": user},
                                      {"role": "assistant", "content": answer}]})


def unquote(block):
    """Текст из цитаты Markdown «> ...» без знаков цитаты."""
    return "\n".join(l[1:].strip() if l.startswith(">") else l.strip() for l in block.strip().splitlines()).strip()


# ---------- 1. Сообщения клиентам по реальным бизнесам (шаблоны из klienty/index.html) ----------
niches = json.loads((ROOT / "tools" / "niches.json").read_text(encoding="utf-8"))
leads = json.loads((ROOT / "data" / "leads.json").read_text(encoding="utf-8"))


def label(l):
    return (niches.get(l.get("niche")) or niches["default"])["label"]


def message(l, tpl):
    n, url, niche = f"«{l['name']}»", l.get("url", ""), label(l).lower()
    addr = f" ({l['city']}, {l['address']})" if l.get("address") else (f" ({l['city']})" if l.get("city") else "")
    city_in = l.get("city_in") or "в вашем городе"
    if tpl == "b":
        return (f"Добрый день! Меня зовут {ME}, я делаю сайты для местного бизнеса.\nИскал {niche} {city_in} и заметил, "
                f"что у {n}{addr} нет сайта. Сейчас клиенты сначала ищут в Яндексе и видят конкурентов.\n\n"
                f"Я сделал вам пример сайта с калькулятором цены и онлайн-консультантом:\n{url}\n\n"
                "Посмотрите, это бесплатно и ни к чему не обязывает.")
    if tpl == "c":
        return (f"Здравствуйте! Меня зовут {ME}. У {n}{addr} отличный рейтинг на картах, {l['rating']}★, а сайта, "
                f"где клиенты могут посмотреть цены и записаться, пока нет.\n\nЯ сделал вам пример сайта:\n{url}\n\n"
                "Подключу за 1 день, от 4 990 ₽.")
    if tpl == "d":
        return f"Здравствуйте! Я {ME}, сделал для {n} сайт 👉 {url}\nНравится? Ответьте «да», расскажу, как запустить."
    if tpl == "r":
        return (f"Добрый день! Это {ME}, писал вам про сайт для {n}. Удалось посмотреть? {url}\n"
                "Если неинтересно, просто напишите, больше не побеспокою.")
    return (f"Здравствуйте! Меня зовут {ME}, я делаю сайты для бизнеса.\nСделал для {n}{addr} пример сайта, посмотрите:\n"
            f"{url}\n\nЕсли понравится, за 1 день подставлю ваши фото, цены и телефон. Стоимость от 4 990 ₽.")


ASK = {
    "a": ["Напиши первое сообщение в WhatsApp для {who}. Ссылка на демо: {url}",
          "Сообщение клиенту: {who}, демо {url}"],
    "b": ["Напиши сообщение через выгоду для {who}. Демо: {url}",
          "Убеди {who} посмотреть сайт, ссылка {url}"],
    "c": ["У {who} рейтинг {rating}★. Напиши им про сайт, ссылка {url}"],
    "d": ["Совсем коротко напиши {who} про сайт {url}",
          "Короткое сообщение для {who}, они не отвечают на длинные. Ссылка {url}"],
    "r": ["{who} не ответили 3 дня. Напиши напоминание, ссылка {url}",
          "Напомни {who} про сайт {url}"],
}
for l in leads:
    if not l.get("url"):
        continue
    who = f"«{l['name']}» ({label(l).lower()}, {l.get('city', '')}{', ' + l['address'] if l.get('address') else ''})"
    tpls = ["a", rnd.choice(["b", "d", "r"])] + (["c"] if l.get("rating") else [])
    for t in tpls:
        q = rnd.choice(ASK[t]).format(who=who, url=l["url"], rating=l.get("rating", ""))
        add(q, message(l, t))

# ---------- 2. prodazhi.md: варианты первых сообщений и ответы на возражения ----------
prod = (ROOT / "prodazhi.md").read_text(encoding="utf-8")
OBJ_ASK = ["Клиент пишет: {q} Что ответить?", "Мне ответили {q}", "Как ответить на {q}?", "{q}"]
for title, body in re.findall(r"^### (.+?)\n(.*?)(?=^### |^---|^## |\Z)", prod, re.S | re.M):
    ans = unquote(body)
    if not ans or "{" in ans and title.startswith("Вариант"):
        continue
    if title.startswith("«"):
        for f in rnd.sample(OBJ_ASK, 3):
            add(f.format(q=title), ans)
    elif "Если не ответили" in title:
        add("Клиент не ответил, напиши напоминание (шаблон)", ans)
for tip in re.findall(r"^- (.+)$", prod.split("## 3. Советы")[-1], re.M):
    add("Дай совет, как лучше писать клиентам", tip)
add("Как лучше писать клиентам? Дай все советы", "\n".join("- " + t for t in re.findall(r"^- (.+)$", prod.split("## 3. Советы")[-1], re.M)))

# ---------- 3. Свои тексты Дениса ----------
mine = (ROOT / "deliksan" / "obuchenie" / "moi_teksty.md").read_text(encoding="utf-8")
for q, a in re.findall(r"^## (.+?)\n(.*?)(?=^## |\Z)", mine, re.S | re.M):
    q2 = re.sub(r"^Клиент:\s*", "", q.strip())
    add(f"Клиент пишет: {q2} Что ответить?", a)
    add(q2.strip("«»"), a)

# ---------- 4. Консультант на сайте клиента (ответы по нишам) ----------
for key, n in niches.items():
    for keys, q, a in n["faq"]:
        add(f"Ты консультант на сайте ({n['label'].lower()}). Покупатель спрашивает: {q}", a)

# ---------- 5. Кто ты и что умеешь ----------
ABOUT = [
    ("Кто ты?", "Я DELIKSAN ИИ — собственная нейросеть Дениса. Работаю прямо на компьютере: бесплатно, без лимитов и без интернета. Помогаю писать клиентам, отвечать на возражения, делать и править сайты."),
    ("Как тебя зовут?", "DELIKSAN ИИ."),
    ("Ты ChatGPT?", "Нет, я DELIKSAN ИИ — нейросеть Дениса, работаю у него на компьютере."),
    ("Что ты умеешь?", "Пишу сообщения клиентам для WhatsApp и Telegram, отвечаю на возражения, считаю цены, составляю планы, помогаю с кодом сайтов (HTML, CSS, JavaScript) и объясняю простыми словами."),
    ("Какие у нас цены?", "«Старт» 4 990 ₽, «Бизнес» 9 900 ₽ (со своим доменом), «Премиум» 14 990 ₽. Поддержка по желанию 790 ₽ в месяц. Оплата после готовности, без предоплаты."),
    ("Что входит в сайт?", "Сайт из 4+ страниц: главная, услуги, калькулятор цены, контакты. Онлайн-консультант, кнопки звонка и мессенджеров, адаптация под телефон. Срок 1 день после того, как клиент пришлёт фото и цены."),
    ("Где наши сайты?", "Всё публикуется бесплатно через GitHub Pages: https://mebel-armavir.github.io/obzvon/"),
    ("Как со мной связаться клиенту?", "Через Telegram @mogmogmog или WhatsApp, кнопка «Хочу этот сайт» есть на каждом демо."),
    ("Каких бизнесов брать в работу?", "Только с мобильным номером (+7 9xx), чтобы можно было написать в WhatsApp. Городские номера и 8 800 не берём. Ничего не выдумываем: данные только из источника."),
    ("Сколько клиентов писать в день?", "Лучше 20 личных сообщений, чем 100 одинаковых: меньше блокировок и больше ответов. Писать в 10:00–18:00 по времени клиента."),
]
for q, a in ABOUT:
    add(q, a)
pam = (ROOT / "ii" / "pamyat.md").read_text(encoding="utf-8")
add("Что мы уже сделали?", "\n".join(re.findall(r"^\d+\..+$", pam, re.M)))

rnd.shuffle(examples)
OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open("w", encoding="utf-8") as f:
    for e in examples:
        f.write(json.dumps(e, ensure_ascii=False) + "\n")
print(f"Готово: {len(examples)} примеров → {OUT.relative_to(ROOT)}")
