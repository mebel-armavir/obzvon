/* Магазин «Секунда»: вся логика витрины.
   Состояние (корзина, избранное, сравнение, заказы, профиль, отзывы) хранится в localStorage.
   Все операции с заказами, входом и отзывами идут через объект API: сейчас — LocalAPI (демо, в браузере),
   после подключения сервера (SHOP.api = "https://…") — RemoteAPI с теми же методами (см. ARCHITECTURE.md). */
(() => {
"use strict";
const S = window.SHOP, P = window.CATALOG.products;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NB = " ";
const rub = n => Math.round(n).toLocaleString("ru-RU").replace(/\s/g, NB) + NB + S.currency;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (n, c = "ic") => `<svg class="${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const img = (p, v, small) => `img/${p.slug}_${v}${small ? "_s" : ""}.webp`;
const byId = id => P.find(p => p.id === id);
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const page = document.body.dataset.page;
const qs = new URLSearchParams(location.search);

/* ---------------- хранилище ---------------- */
const KEY = "sekunda.shop.v1";
const st = Object.assign({ cart: [], fav: [], cmp: [], orders: [], user: null, reviews: [], viewed: [], deliv: "pickup" },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
const subs = [];
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} subs.forEach(f => f()); }
const onChange = f => subs.push(f);
addEventListener("storage", e => { if (e.key === KEY) location.reload(); });

const Cart = {
  count: () => st.cart.reduce((s, i) => s + i.qty, 0),
  items: () => st.cart.map(i => ({ ...i, p: byId(i.id) })).filter(i => i.p),
  sum: () => Cart.items().reduce((s, i) => s + i.p.price * i.qty, 0),
  has: id => st.cart.some(i => i.id === id),
  add(id, qty = 1) {
    const p = byId(id), it = st.cart.find(i => i.id === id);
    if (it) it.qty = Math.min(it.qty + qty, p.stock || 99); else st.cart.push({ id, qty: Math.min(qty, p.stock || 99) });
    save(); bump("cart");
  },
  set(id, qty) { const it = st.cart.find(i => i.id === id); if (!it) return; it.qty = Math.max(1, Math.min(qty, byId(id).stock || 99)); save(); },
  remove(id) { st.cart = st.cart.filter(i => i.id !== id); save(); },
  clear() { st.cart = []; save(); }
};
const toggleIn = (key, id, max) => {
  const a = st[key], i = a.indexOf(id);
  if (i >= 0) { a.splice(i, 1); save(); return false; }
  if (max && a.length >= max) { toast(`В сравнении максимум ${max} модели`, "sravnenie.html", "Открыть"); return null; }
  a.push(id); save(); bump(key); return true;
};

/* ---------------- API: демо в браузере / сервер ---------------- */
const STATUSES = ["Принят", "Подтверждён", "Собран", "Передан в доставку", "Доставлен"];
const STATUSES_PICKUP = ["Принят", "Подтверждён", "Собран", "Готов к выдаче", "Выдан"];
const normPhone = s => { const d = String(s || "").replace(/\D/g, ""); return d.length === 11 ? "7" + d.slice(1) : d.length === 10 ? "7" + d : d; };
const LocalAPI = {
  demo: true,
  async createOrder(o) {
    const d = new Date();
    const num = "SK-" + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "-" + Math.floor(1000 + Math.random() * 9000);
    const order = { ...o, number: num, created: Date.now(), payStatus: o.payment.online ? "awaiting" : "on_delivery" };
    st.orders.unshift(order); save();
    return order;
  },
  /* В демо статус продвигается сам: шаг каждые 2 минуты после оформления (на сервере его меняет менеджер/CRM) */
  status(o) { const step = Math.min(4, Math.floor((Date.now() - o.created) / 120000)); return { step, list: o.delivery.id === "pickup" ? STATUSES_PICKUP : STATUSES }; },
  async track(num, phone) { return st.orders.find(o => o.number.toUpperCase() === num.trim().toUpperCase() && normPhone(o.contact.phone) === normPhone(phone)) || null; },
  async myOrders() { return st.user ? st.orders.filter(o => normPhone(o.contact.phone) === normPhone(st.user.phone)) : []; },
  async requestCode(phone) { const code = String(Math.floor(1000 + Math.random() * 9000)); sessionStorage.setItem("sk.code", phone + ":" + code); return { demoCode: code }; },
  async verify(phone, code) { const v = sessionStorage.getItem("sk.code"); if (v !== phone + ":" + code) throw new Error("Неверный код"); st.user = { phone, name: st.user?.name || "", email: "" }; save(); return st.user; },
  async saveProfile(p) { st.user = { ...st.user, ...p }; save(); return st.user; },
  async logout() { st.user = null; save(); },
  async reviews(pid) { return st.reviews.filter(r => !pid || r.pid === pid); },
  async addReview(r) { const rv = { ...r, id: Date.now(), date: Date.now(), status: "moderation", own: true }; st.reviews.unshift(rv); save(); return rv; },
  async subscribe(email) { return { ok: true }; }
};
const RemoteAPI = {
  demo: false,
  async call(path, opt = {}) {
    const r = await fetch(S.api + path, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opt, body: opt.body ? JSON.stringify(opt.body) : undefined });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "Ошибка сервера");
    return r.json();
  },
  createOrder: o => RemoteAPI.call("/orders", { method: "POST", body: o }),            // → {number, payment_url?}
  status: o => ({ step: o.statusStep ?? 0, list: o.statusList || STATUSES }),
  track: (num, phone) => RemoteAPI.call(`/orders/track?number=${encodeURIComponent(num)}&phone=${encodeURIComponent(normPhone(phone))}`),
  myOrders: () => RemoteAPI.call("/me/orders"),
  requestCode: phone => RemoteAPI.call("/auth/code", { method: "POST", body: { phone: normPhone(phone) } }),
  verify: (phone, code) => RemoteAPI.call("/auth/verify", { method: "POST", body: { phone: normPhone(phone), code } }).then(u => (st.user = u, save(), u)),
  saveProfile: p => RemoteAPI.call("/me", { method: "PATCH", body: p }).then(u => (st.user = u, save(), u)),
  logout: () => RemoteAPI.call("/auth/logout", { method: "POST" }).finally(() => { st.user = null; save(); }),
  reviews: pid => RemoteAPI.call("/reviews" + (pid ? "?product=" + pid : "")),
  addReview: r => RemoteAPI.call("/reviews", { method: "POST", body: r }),
  subscribe: email => RemoteAPI.call("/subscribe", { method: "POST", body: { email } })
};
const API = S.api ? RemoteAPI : LocalAPI;

/* ---------------- общие элементы ---------------- */
let tt;
function toast(text, href, label) {
  const t = $("#toast"); if (!t) return;
  t.innerHTML = esc(text) + (href ? ` <a href="${href}">${esc(label)}</a>` : "");
  t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 3200);
}
function bump(k) { $$(`[data-count="${k}"]`).forEach(e => { e.classList.remove("bump"); void e.offsetWidth; e.classList.add("bump"); }); }
function counters() {
  const v = { cart: Cart.count(), fav: st.fav.length, cmp: st.cmp.length };
  $$("[data-count]").forEach(e => { const n = v[e.dataset.count]; e.textContent = n || ""; e.classList.toggle("has", n > 0); });
  $$("[data-fav]").forEach(b => { const on = st.fav.includes(b.dataset.fav); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Убрать из избранного" : "В избранное"); });
  $$("[data-cmp]").forEach(b => { const on = st.cmp.includes(b.dataset.cmp); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Убрать из сравнения" : "Сравнить"); });
  $$("[data-add]").forEach(b => { if (b.dataset.keep) return; const on = Cart.has(b.dataset.add); b.classList.toggle("done", on); b.innerHTML = on ? `${ic("check")} В корзине` : (b.dataset.label || "В корзину"); });
}
onChange(counters);

function flyToCart(fromImg) {
  const target = $(".tabbar [href='korzina.html'] .ic") && getComputedStyle($(".tabbar")).display !== "none" ? $(".tabbar [href='korzina.html'] .ic") : $("#cartIcon");
  if (!fromImg || !target || RM) return;
  const a = fromImg.getBoundingClientRect(), b = target.getBoundingClientRect();
  const f = document.createElement("img"); f.src = fromImg.currentSrc || fromImg.src; f.className = "fly";
  Object.assign(f.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
  document.body.appendChild(f);
  requestAnimationFrame(() => {
    const s = 28 / a.width;
    f.style.transform = `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${s})`;
    f.style.opacity = ".3";
  });
  setTimeout(() => f.remove(), 850);
}

/* делегирование кнопок по всему сайту */
document.addEventListener("click", e => {
  const t = e.target.closest("[data-fav],[data-cmp],[data-add],[data-open],[data-close],[data-bot]");
  if (!t) return;
  if (t.dataset.fav) { e.preventDefault(); const r = toggleIn("fav", t.dataset.fav); toast(r ? "Добавлено в избранное" : "Убрано из избранного", r ? "izbrannoe.html" : null, "Открыть"); }
  else if (t.dataset.cmp) { e.preventDefault(); const r = toggleIn("cmp", t.dataset.cmp, 4); if (r !== null) toast(r ? "Добавлено к сравнению" : "Убрано из сравнения", r ? "sravnenie.html" : null, "Сравнить"); }
  else if (t.dataset.add) {
    e.preventDefault();
    if (Cart.has(t.dataset.add) && !t.dataset.keep) { location.href = "korzina.html"; return; }
    const qty = +(t.dataset.qtyFrom ? $(t.dataset.qtyFrom).value : 1) || 1;
    Cart.add(t.dataset.add, qty);
    const card = t.closest(".card,.pr,.cmp td,.buybar");
    flyToCart(card && (card.querySelector(".card-img img, .main-img img:not(.out), .ph img") || $(".main-img img:not(.out)")));
    toast(`«${byId(t.dataset.add).name}» в корзине`, "korzina.html", "Оформить");
  }
  else if (t.dataset.open) { openSearch(); }
  else if (t.dataset.close) { closeSearch(); }
  else if (t.hasAttribute("data-bot")) { toggleBot(); }
});

/* шапка: тень при прокрутке */
const hd = $(".hd");
addEventListener("scroll", () => hd && hd.classList.toggle("sc", scrollY > 8), { passive: true });

/* появление при прокрутке */
const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" }) : null;
const reveal = (root = document) => $$(".rv:not(.in)", root).forEach(el => io ? io.observe(el) : el.classList.add("in"));

/* картинки по data-img */
$$("[data-img]").forEach(i => { i.src = `img/${i.dataset.img}.webp`; });

/* контакты в подвале */
$$("[data-contacts]").forEach(el => {
  const rows = [];
  if (S.phone) rows.push(`<p><a href="tel:${S.phone}">${esc(fmtPhone(S.phone))}</a></p>`);
  if (S.address) rows.push(`<p>${esc((S.city ? S.city + ", " : "") + S.address)}</p>`);
  if (S.hours) rows.push(`<p>${esc(S.hours)}</p>`);
  if (S.whatsapp) rows.push(`<p><a href="https://wa.me/${normPhone(S.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a></p>`);
  if (S.telegram) rows.push(`<p><a href="https://t.me/${S.telegram}" target="_blank" rel="noopener">Telegram</a></p>`);
  el.innerHTML = rows.join("") || `<p class="muted">Телефон, адрес шоурума и часы работы владелец указывает в js/data.js</p>`;
});
function fmtPhone(p) { const d = normPhone(p); return d.length === 11 ? `+7${NB}(${d.slice(1, 4)})${NB}${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}` : p; }

/* подписка */
$$("[data-sub]").forEach(f => f.addEventListener("submit", async e => { e.preventDefault(); await API.subscribe(f.querySelector("input").value); f.querySelector("input").value = ""; toast(API.demo ? "Готово! В демо письма не отправляются" : "Подписка оформлена"); }));

/* маска телефона */
function phoneMask(inp) {
  inp.addEventListener("input", () => {
    let d = inp.value.replace(/\D/g, ""); if (d[0] === "8") d = "7" + d.slice(1); if (d[0] !== "7") d = "7" + d; d = d.slice(0, 11);
    let s = "+7"; if (d.length > 1) s += " (" + d.slice(1, 4); if (d.length >= 4) s += ") " + d.slice(4, 7); if (d.length >= 7) s += "-" + d.slice(7, 9); if (d.length >= 9) s += "-" + d.slice(9, 11);
    inp.value = s;
  });
  inp.addEventListener("focus", () => { if (!inp.value) inp.value = "+7 ("; });
}
const phoneOk = v => /^79\d{9}$/.test(normPhone(v));
$$("[data-phone]").forEach(phoneMask);

/* ---------------- карточка товара ---------------- */
const avgRating = pid => { const r = st.reviews.filter(x => x.pid === pid); return r.length ? { avg: r.reduce((s, x) => s + x.rating, 0) / r.length, n: r.length } : null; };
const stars = (v, size) => `<span class="stars" aria-label="Оценка ${v.toFixed ? v.toFixed(1) : v} из 5">${[1, 2, 3, 4, 5].map(i => ic("star", "ic" + (i <= Math.round(v) ? "" : " off"))).join("")}</span>`;
function card(p, i = 0) {
  const r = avgRating(p.id);
  return `<article class="card" style="animation-delay:${Math.min(i, 8) * 60}ms">
    <a class="card-img" href="tovar.html?id=${p.id}" aria-label="${esc(p.name)}">
      <img src="${img(p, "p34", 1)}" alt="${esc(p.name)}, вид три четверти" loading="lazy" decoding="async">
      <img class="alt" src="${img(p, "pside", 1)}" alt="" loading="lazy" decoding="async">
      <span class="badges">${p.isNew ? '<span class="badge">Новинка</span>' : ""}${p.rank <= 2 ? '<span class="badge lt">Хит</span>' : ""}</span>
    </a>
    <div class="card-act"><button class="icb" data-fav="${p.id}">${ic("heart")}</button><button class="icb" data-cmp="${p.id}">${ic("cmp")}</button></div>
    <div class="card-b">
      <small>${esc(p.brand)} · ${esc(p.line)}</small>
      <h3><a href="tovar.html?id=${p.id}">${esc(p.name)}</a></h3>
      <p class="meta"><span class="swatch" style="background:${p.colorHex}"></span>${esc(p.mechanism)} · ${esc(p.specs["Диаметр корпуса"])}${r ? " · " + stars(r.avg) : ""}</p>
      <div class="card-f"><span class="price">${rub(p.price)}</span><button class="btn sm" data-add="${p.id}">В корзину</button></div>
    </div></article>`;
}
function fillList(el, list) { el.innerHTML = list.map(card).join(""); counters(); }
$$("[data-list]").forEach(el => {
  const k = el.dataset.list;
  if (k === "new") fillList(el, P.filter(p => p.isNew).slice(0, 3));
  if (k === "pop") fillList(el, [...P].sort((a, b) => a.rank - b.rank).slice(0, 3));
});

/* ---------------- поиск ---------------- */
const norm = s => String(s).toLowerCase().replace(/ё/g, "е").replace(/[«»"]/g, "");
const SYN = { "автомат": "автоматический", "механик": "автоматический", "кварц": "кварцевый", "батарейк": "кварцевый", "зелен": "зеленый изумруд", "син": "синий океан", "черн": "черный графит ночь", "серебр": "серебристый", "золот": "золотистый шампань", "рифлен": "рифленый", "гладк": "гладкий", "юбиле": "юбилей", "устриц": "устрица" };
function haystack(p) { return norm([p.name, p.brand, p.line, p.color, p.mechanism, p.bezel, p.bracelet, p.short, ...Object.values(p.specs)].join(" ")); }
function search(q) {
  q = norm(q).trim(); if (!q) return P.slice();
  let max = null;
  q = q.replace(/(до|дешевле)\s*(\d[\d\s]*)/, (m, a, n) => { max = +n.replace(/\s/g, ""); return ""; }).trim();
  const words = q.split(/\s+/).filter(Boolean);
  return P.filter(p => {
    if (max && p.price > max) return false;
    const h = haystack(p);
    return words.every(w => h.includes(w) || Object.entries(SYN).some(([k, v]) => w.startsWith(k) && v.split(" ").some(x => h.includes(x))));
  });
}
const mark = (text, q) => { let out = esc(text); norm(q).split(/\s+/).filter(w => w.length > 1).forEach(w => { out = out.replace(new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"), "<mark>$1</mark>"); }); return out; };
function openSearch() { const s = $("#search"); s.hidden = false; document.documentElement.style.overflow = "hidden"; setTimeout(() => $("#q").focus(), 50); runSearch(); }
function closeSearch() { $("#search").hidden = true; document.documentElement.style.overflow = ""; }
function runSearch() {
  const q = $("#q").value, res = q.trim() ? search(q) : [];
  $("#qres").innerHTML = !q.trim() ? "" : res.length ? res.map((p, i) => `<a class="sr-item" style="animation-delay:${i * 40}ms" href="tovar.html?id=${p.id}"><img src="${img(p, "p34", 1)}" alt=""><span><b>${mark(p.name, q)}</b><small class="muted">${mark(p.mechanism + " · " + p.color + " · " + p.bracelet, q)}</small><br><span class="price" style="font-size:18px">${rub(p.price)}</span></span></a>`).join("") + `<a class="sr-item" href="katalog.html?q=${encodeURIComponent(q)}"><span><b>Все результаты в каталоге</b><small class="muted">${res.length} ${plural(res.length, "модель", "модели", "моделей")}</small></span></a>` : `<p class="sr-empty">По запросу «${esc(q)}» ничего нет. Попробуйте: «синий», «кварцевый», «до 25 000».</p>`;
}
if ($("#q")) {
  $("#q").addEventListener("input", runSearch);
  $("#q").addEventListener("keydown", e => { if (e.key === "Enter") location.href = "katalog.html?q=" + encodeURIComponent($("#q").value); });
  $$(".srch-hints button").forEach(b => b.addEventListener("click", () => { $("#q").value = b.textContent; runSearch(); }));
  $("#search").addEventListener("click", e => { if (e.target.id === "search") closeSearch(); });
  addEventListener("keydown", e => { if (e.key === "Escape") { closeSearch(); } if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); } });
}

const FAQ = [
  ["Как подобрать размер браслета?", "Измерьте обхват запястья гибкой лентой и укажите его в комментарии к заказу. При самовывозе подгоним браслет на месте; при доставке приложим инструкцию по снятию звеньев."],
  ["Можно ли примерить часы до оплаты?", "Да, при самовывозе из шоурума. При доставке курьером возможность примерки уточняет менеджер при подтверждении заказа."],
  ["Сколько идёт доставка?", "По городу — 1–2 дня. По России — по тарифу СДЭК, срок и стоимость показываются при подтверждении заказа."],
  ["Как оплатить заказ?", "Картой онлайн, по СБП или при получении. Онлайн-оплата проходит на защищённой странице банка: сайт не видит данные карты."],
  ["Что делать, если часы спешат или отстают?", "Для автоматических часов нормально отклонение в несколько секунд в сутки. Если отклонение больше — обратитесь по гарантии, мы проверим и отрегулируем механизм."],
  ["Как отследить заказ?", "В личном кабинете или в разделе «Где мой заказ» по номеру заказа и телефону."]
];

/* ---------------- главная: слайдер первого экрана ---------------- */
const HERO = [
  { slug: "grafit", kick: "Премиальные часы", title: "Точность<br>в каждой детали", text: "Стиль. Надёжность.<br>Время с характером." },
  { slug: "izumrud", kick: "Новинка", title: "Изумруд,<br>который ловит свет", text: "Циферблат «солнечный луч»: в тени почти чёрный, на солнце — зелёный." },
  { slug: "okean", kick: "Линия «Спорт»", title: "Глубина<br>синего", text: "Гладкий безель и браслет из трёх широких звеньев." }
];
if (page === "index" && $("#hero")) {
  const media = $("#heroMedia"), txt = $("#heroTxt");
  media.innerHTML = HERO.map((h, i) => `<div class="hero-slide${i ? "" : " on"}"><picture><source media="(max-width:980px)" srcset="img/${h.slug}_herom.webp"><img src="img/${h.slug}_hero.webp" alt="Часы ${esc(P.find(p => p.slug === h.slug).name)} на камне в студийном свете" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></picture></div>`).join("");
  $("#heroT").textContent = String(HERO.length).padStart(2, "0");
  let cur = 0, timer;
  const show = n => {
    cur = (n + HERO.length) % HERO.length;
    const h = HERO[cur], p = P.find(x => x.slug === h.slug);
    $$(".hero-slide", media).forEach((s, i) => s.classList.toggle("on", i === cur));
    txt.innerHTML = `<span class="kick">${h.kick}</span><h1>${h.title}</h1><p>${h.text}</p>
      <div class="hero-prod"><span>${esc(p.name)}</span><b>${rub(p.price)}</b></div>
      <div class="acts"><a class="btn" href="tovar.html?id=${p.id}">Купить сейчас ${ic("arr")}</a><a class="btn ghost" href="katalog.html">Каталог</a></div>`;
    $("#heroN").textContent = String(cur + 1).padStart(2, "0");
    const bar = $("#heroBar"); bar.classList.remove("run"); void bar.offsetWidth; if (!RM) bar.classList.add("run");
    clearTimeout(timer); if (!RM) timer = setTimeout(() => show(cur + 1), 7000);
  };
  show(0);
  $$("[data-hero]").forEach(b => b.addEventListener("click", () => show(cur + +b.dataset.hero)));
  let x0 = null;
  media.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  media.addEventListener("touchend", e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); x0 = null; });
  /* лёгкий параллакс фото от курсора */
  if (!RM && matchMedia("(pointer:fine)").matches) $("#hero").addEventListener("mousemove", e => {
    const r = e.currentTarget.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width - .5, dy = (e.clientY - r.top) / r.height - .5;
    media.style.transform = `translate3d(${-dx * 12}px,${-dy * 8}px,0) scale(1.02)`;
  });
  media.style.transition = "transform 1.2s cubic-bezier(.2,.7,.1,1)";
}

/* ---------------- каталог ---------------- */
if (page === "katalog") {
  const F = { q: qs.get("q") || "", min: null, max: null, brand: [], color: [], mech: [], bezel: [], bracelet: [], f: qs.get("f") || "", sort: qs.get("sort") || "pop" };
  ["brand", "color", "mech", "bezel", "bracelet"].forEach(k => { const v = qs.get(k); if (v) F[k] = v.split(","); });
  if (qs.get("min")) F.min = +qs.get("min"); if (qs.get("max")) F.max = +qs.get("max");
  const PMIN = Math.floor(Math.min(...P.map(p => p.price)) / 1000) * 1000, PMAX = Math.ceil(Math.max(...P.map(p => p.price)) / 1000) * 1000;
  const FIELDS = [["brand", "Бренд", "brand"], ["mech", "Механизм", "mechanism"], ["bezel", "Безель", "bezel"], ["bracelet", "Браслет", "bracelet"]];
  const apply = (skip) => {
    let list = search(F.q);
    if (F.f === "new") list = list.filter(p => p.isNew);
    list = list.filter(p => (F.min == null || p.price >= F.min) && (F.max == null || p.price <= F.max));
    if (skip !== "color" && F.color.length) list = list.filter(p => F.color.includes(p.color));
    FIELDS.forEach(([k, , f]) => { if (skip !== k && F[k].length) list = list.filter(p => F[k].includes(p[f])); });
    return list;
  };
  const sortL = l => l.sort((a, b) => F.sort === "asc" ? a.price - b.price : F.sort === "desc" ? b.price - a.price : F.sort === "new" ? (b.isNew - a.isNew) || a.rank - b.rank : a.rank - b.rank);
  const body = $("#fBody");
  function buildFilters() {
    const colors = [...new Map(P.map(p => [p.color, p.colorHex])).entries()];
    body.innerHTML = `
      <div class="fg"><b>Цена, ${S.currency}</b>
        <div class="range"><div class="trk"></div><div class="fill" id="rFill"></div><input type="range" id="rMin" min="${PMIN}" max="${PMAX}" step="500" aria-label="Цена от"><input type="range" id="rMax" min="${PMIN}" max="${PMAX}" step="500" aria-label="Цена до"></div>
        <div class="prices"><label>от<input type="number" id="pMin" inputmode="numeric"></label><label>до<input type="number" id="pMax" inputmode="numeric"></label></div></div>
      <div class="fg"><b>Цвет циферблата</b><div class="colors">${colors.map(([c, h]) => `<button class="col" style="background:${h}" data-c="${esc(c)}" title="${esc(c)}" aria-label="${esc(c)}" aria-pressed="false"></button>`).join("")}</div></div>
      ${FIELDS.map(([k, t, f]) => `<div class="fg" data-fg="${k}"><b>${t}</b>${[...new Set(P.map(p => p[f]))].map(v => `<label class="ck"><input type="checkbox" data-k="${k}" value="${esc(v)}"> ${esc(v)} <em></em></label>`).join("")}</div>`).join("")}
      <div class="fg"><label class="ck"><input type="checkbox" id="fNew"> Только новинки</label></div>`;
    const rMin = $("#rMin"), rMax = $("#rMax"), pMin = $("#pMin"), pMax = $("#pMax");
    const syncR = () => {
      let a = +rMin.value, b = +rMax.value; if (a > b) [a, b] = [b, a];
      $("#rFill").style.left = (a - PMIN) / (PMAX - PMIN) * 100 + "%"; $("#rFill").style.right = (PMAX - b) / (PMAX - PMIN) * 100 + "%";
      pMin.value = a; pMax.value = b; F.min = a > PMIN ? a : null; F.max = b < PMAX ? b : null;
    };
    rMin.value = F.min ?? PMIN; rMax.value = F.max ?? PMAX; syncR();
    [rMin, rMax].forEach(r => r.addEventListener("input", () => { syncR(); render(); }));
    [pMin, pMax].forEach(r => r.addEventListener("change", () => { rMin.value = pMin.value || PMIN; rMax.value = pMax.value || PMAX; syncR(); render(); }));
    $$(".col", body).forEach(b => b.addEventListener("click", () => { const c = b.dataset.c; F.color = F.color.includes(c) ? F.color.filter(x => x !== c) : [...F.color, c]; render(); }));
    $$("[data-k]", body).forEach(i => i.addEventListener("change", () => { const k = i.dataset.k; F[k] = i.checked ? [...F[k], i.value] : F[k].filter(x => x !== i.value); render(); }));
    $("#fNew").addEventListener("change", e => { F.f = e.target.checked ? "new" : ""; render(); });
  }
  function render() {
    const list = sortL(apply());
    $("#grid").innerHTML = list.map(card).join(""); counters();
    $("#catEmpty").hidden = list.length > 0;
    $("#catCount").textContent = `${list.length} ${plural(list.length, "модель", "модели", "моделей")}`;
    $("#catTitle").textContent = F.q ? `Поиск: «${F.q}»` : F.f === "new" ? "Новинки" : F.sort === "pop" && qs.get("sort") ? "Популярные модели" : "Каталог часов";
    // счётчики у фильтров с учётом остальных условий
    FIELDS.forEach(([k, , f]) => { const base = apply(k); $$(`[data-k="${k}"]`, body).forEach(i => { const n = base.filter(p => p[f] === i.value).length; i.checked = F[k].includes(i.value); i.closest(".ck").querySelector("em").textContent = n; i.closest(".ck").setAttribute("aria-disabled", n === 0 && !i.checked); }); });
    $$(".col", body).forEach(b => b.setAttribute("aria-pressed", F.color.includes(b.dataset.c)));
    $("#fNew").checked = F.f === "new";
    // чипы активных фильтров
    const chips = [];
    if (F.q) chips.push(["q", "", `«${F.q}»`]);
    if (F.min != null || F.max != null) chips.push(["price", "", `${F.min ? "от " + rub(F.min) : ""} ${F.max ? "до " + rub(F.max) : ""}`.trim()]);
    F.color.forEach(c => chips.push(["color", c, c]));
    FIELDS.forEach(([k]) => F[k].forEach(v => chips.push([k, v, v])));
    if (F.f === "new") chips.push(["f", "", "Новинки"]);
    $("#chips").innerHTML = chips.map(([k, v, t]) => `<button class="chip" data-chip="${k}" data-v="${esc(v)}">${esc(t)} ${ic("x")}</button>`).join("") + (chips.length > 1 ? `<button class="chip clr" data-chip="all">Сбросить всё</button>` : "");
    const nF = chips.filter(c => c[0] !== "q").length; $("#fCnt").textContent = nF || ""; $("#fCnt").classList.toggle("has", nF > 0);
    $("#fApply").textContent = `Показать ${list.length}`;
    // адрес страницы повторяет фильтры — ссылкой можно поделиться
    const u = new URLSearchParams(); if (F.q) u.set("q", F.q); if (F.f) u.set("f", F.f); if (F.sort !== "pop") u.set("sort", F.sort);
    if (F.min != null) u.set("min", F.min); if (F.max != null) u.set("max", F.max);
    ["brand", "color", "mech", "bezel", "bracelet"].forEach(k => F[k].length && u.set(k, F[k].join(",")));
    history.replaceState(null, "", "katalog.html" + (u.toString() ? "?" + u : ""));
  }
  const reset = () => { Object.assign(F, { q: "", min: null, max: null, brand: [], color: [], mech: [], bezel: [], bracelet: [], f: "" }); $("#catQ").value = ""; buildFilters(); render(); };
  $("#chips").addEventListener("click", e => {
    const c = e.target.closest("[data-chip]"); if (!c) return; const k = c.dataset.chip, v = c.dataset.v;
    if (k === "all") return reset();
    if (k === "q") { F.q = ""; $("#catQ").value = ""; } else if (k === "price") { F.min = F.max = null; buildFilters(); } else if (k === "f") F.f = ""; else F[k] = F[k].filter(x => x !== v);
    render();
  });
  $("#catQ").value = F.q;
  let qt; $("#catQ").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { F.q = e.target.value; render(); }, 180); });
  $("#sort").value = F.sort; $("#sort").addEventListener("change", e => { F.sort = e.target.value; render(); });
  ["#fReset", "#fReset2"].forEach(s => $(s).addEventListener("click", reset));
  const fl = $("#filters");
  const openF = () => { fl.classList.add("open"); const sc = document.createElement("div"); sc.className = "scrim"; sc.onclick = closeF; document.body.appendChild(sc); document.documentElement.style.overflow = "hidden"; };
  const closeF = () => { fl.classList.remove("open"); $(".scrim")?.remove(); document.documentElement.style.overflow = ""; };
  $("#fOpen").addEventListener("click", openF); $("#fClose").addEventListener("click", closeF); $("#fApply").addEventListener("click", closeF);
  buildFilters(); render();
}

/* ---------------- страница модели ---------------- */
if (page === "tovar") {
  const p = byId(qs.get("id")) || P[0];
  document.title = `${p.name} — «Секунда», магазин часов (демо)`;
  st.viewed = [p.id, ...st.viewed.filter(x => x !== p.id)].slice(0, 8); save();
  const views = [["p34", "три четверти"], ["pfront", "спереди"], ["pside", "сбоку, заводная головка"]];
  const r = avgRating(p.id);
  $("#product").innerHTML = `
    <nav class="crumbs"><a href="index.html">Главная</a><span>/</span><a href="katalog.html">Каталог</a><span>/</span><a href="katalog.html?bracelet=${encodeURIComponent(p.bracelet)}">${esc(p.line)}</a><span>/</span><b>${esc(p.name)}</b></nav>
    <div class="pr">
      <div class="gal">
        <div class="thumbs">${views.map(([v, t], i) => `<button aria-current="${!i}" data-i="${i}" aria-label="Фото: ${t}"><img src="${img(p, v, 1)}" alt=""></button>`).join("")}</div>
        <div class="main-img" id="mainImg" role="button" tabindex="0" aria-label="Открыть фото крупно">
          ${views.map(([v, t], i) => `<img src="${img(p, v)}" alt="${esc(p.name)}: вид ${t}" class="${i ? "out" : ""}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>`).join("")}
          <div class="dots">${views.map((v, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>
        </div>
      </div>
      <div class="pi">
        <small class="line">${esc(p.brand)} · линия «${esc(p.line)}»</small>
        <h1>${esc(p.name)}</h1>
        <div class="rate">${r ? `${stars(r.avg)} ${r.avg.toFixed(1)} · <a href="#tabs" data-goto="rev">${r.n} ${plural(r.n, "отзыв", "отзыва", "отзывов")}</a>` : `<a href="#tabs" data-goto="rev">Пока нет отзывов — оставить первый</a>`}</div>
        <div><span class="price">${rub(p.price)}</span>${S.demo ? '<span class="demo-note">демо-цена</span>' : ""}</div>
        <p class="lead">${esc(p.short)}</p>
        ${p.stock > 0 ? `<span class="stock">В наличии</span>` : `<span class="muted">Под заказ</span>`}
        <div class="buy">
          <div class="qty"><button data-q="-1" aria-label="Меньше">${ic("minus")}</button><output id="qty" value="1">1</output><button data-q="1" aria-label="Больше">${ic("plus")}</button></div>
          <button class="btn main" data-add="${p.id}" data-qty-from="#qtyV" data-label="Добавить в корзину">Добавить в корзину</button>
          <button class="icb" data-fav="${p.id}">${ic("heart")}</button>
          <button class="icb" data-cmp="${p.id}">${ic("cmp")}</button>
          <input type="hidden" id="qtyV" value="1">
        </div>
        <a class="btn ghost wide" href="oformlenie.html?buy=${p.id}">Купить в один клик ${ic("arr")}</a>
        <ul class="pbul">
          <li>${ic("truck")} Доставка: самовывоз, курьер по городу, СДЭК по России</li>
          <li>${ic("shield")} Гарантия магазина ${esc(p.warranty)}</li>
          <li>${ic("ret")} Отказ от покупки в течение 7 дней после получения</li>
          <li>${ic("box")} Фирменная коробка, гарантийный талон, инструкция</li>
        </ul>
        <div class="ptabs" id="tabs">
          <div role="tablist">
            <button role="tab" aria-selected="true" data-tab="desc">Описание</button>
            <button role="tab" aria-selected="false" data-tab="spec">Характеристики</button>
            <button role="tab" aria-selected="false" data-tab="deliv">Доставка и оплата</button>
            <button role="tab" aria-selected="false" data-tab="rev">Отзывы${r ? " (" + r.n + ")" : ""}</button>
          </div>
          <div role="tabpanel" data-pane="desc"><p>${esc(p.text)}</p></div>
          <div role="tabpanel" data-pane="spec" hidden><table class="specs">${Object.entries(p.specs).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}<tr><th>Гарантия</th><td>${esc(p.warranty)}</td></tr></table></div>
          <div role="tabpanel" data-pane="deliv" hidden><div class="opts static" style="grid-template-columns:1fr">${S.delivery.map(d => `<div class="opt"><b>${esc(d.name)}</b><span>${esc(d.note)}</span><em>${d.price === 0 ? "Бесплатно" : d.price ? rub(d.price) : "По тарифу"} · ${esc(d.days)}</em></div>`).join("")}</div><p class="muted" style="margin-top:12px">Оплата: ${S.payment.map(x => x.name.toLowerCase()).join(", ")}.</p></div>
          <div role="tabpanel" data-pane="rev" hidden><div data-reviews="${p.id}"></div><div class="card-box" style="margin-top:14px"><h3>Ваш отзыв о модели</h3><div data-review-form="${p.id}"></div></div></div>
        </div>
      </div>
    </div>`;
  // галерея: миниатюры, свайп, увеличение под курсором, полноэкранный просмотр
  const mi = $("#mainImg"), ims = $$("img", mi); let gi = 0;
  const go = i => { gi = (i + ims.length) % ims.length; ims.forEach((m, k) => m.classList.toggle("out", k !== gi)); $$(".thumbs button").forEach((b, k) => b.setAttribute("aria-current", k === gi)); $$(".dots i", mi).forEach((d, k) => d.classList.toggle("on", k === gi)); };
  $$(".thumbs button").forEach(b => b.addEventListener("click", () => go(+b.dataset.i)));
  const fine = matchMedia("(pointer:fine)").matches;
  if (fine) {
    mi.addEventListener("mousemove", e => { const rc = mi.getBoundingClientRect(); ims[gi].style.transformOrigin = `${(e.clientX - rc.left) / rc.width * 100}% ${(e.clientY - rc.top) / rc.height * 100}%`; });
    mi.addEventListener("mouseenter", () => mi.classList.add("zoom")); mi.addEventListener("mouseleave", () => mi.classList.remove("zoom"));
  }
  let sx = null;
  mi.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
  mi.addEventListener("touchend", e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 35) go(gi + (dx < 0 ? 1 : -1)); else openLb(); sx = null; });
  const lb = $("#lb");
  const openLb = () => { lb.hidden = false; $("img", lb).src = ims[gi].src; $("img", lb).alt = ims[gi].alt; };
  mi.addEventListener("click", () => { if (fine) openLb(); });
  mi.addEventListener("keydown", e => { if (e.key === "Enter") openLb(); if (e.key === "ArrowRight") go(gi + 1); if (e.key === "ArrowLeft") go(gi - 1); });
  lb.addEventListener("click", e => {
    if (e.target.closest(".lb-p")) { go(gi - 1); $("img", lb).src = ims[gi].src; }
    else if (e.target.closest(".lb-n")) { go(gi + 1); $("img", lb).src = ims[gi].src; }
    else if (e.target.tagName !== "IMG") lb.hidden = true;
  });
  addEventListener("keydown", e => { if (!lb.hidden && e.key === "Escape") lb.hidden = true; });
  // количество
  const q = $("#qty"), qv = $("#qtyV");
  $$("[data-q]").forEach(b => b.addEventListener("click", () => { const n = Math.max(1, Math.min((+qv.value) + (+b.dataset.q), p.stock || 99)); qv.value = n; q.textContent = n; if (n === p.stock) toast(`Доступно ${p.stock} шт.`); }));
  // вкладки
  const tabs = id => { $$("[data-tab]").forEach(t => t.setAttribute("aria-selected", t.dataset.tab === id)); $$("[data-pane]").forEach(x => x.hidden = x.dataset.pane !== id); };
  $$("[data-tab]").forEach(t => t.addEventListener("click", () => tabs(t.dataset.tab)));
  $$("[data-goto]").forEach(a => a.addEventListener("click", () => tabs(a.dataset.goto)));
  // похожие
  const rel = P.filter(x => x.id !== p.id).sort((a, b) => (b.line === p.line) - (a.line === p.line) || a.rank - b.rank).slice(0, 3);
  $("#related").hidden = false; fillList($("[data-list=related]"), rel);
  // нижняя панель покупки на телефоне
  const bb = $("#buybar"); bb.hidden = false;
  bb.innerHTML = `<span class="price">${rub(p.price)}</span><button class="icb" data-fav="${p.id}">${ic("heart")}</button><button class="btn" data-add="${p.id}" data-qty-from="#qtyV">В корзину</button>`;
  const buyBtn = $(".buy .btn.main");
  if ("IntersectionObserver" in window) new IntersectionObserver(([en]) => { const on = !en.isIntersecting && en.boundingClientRect.top < 0; bb.classList.toggle("on", on); document.body.classList.toggle("bb", on); }).observe(buyBtn);
}

/* ---------------- отзывы ---------------- */
async function renderReviews(el) {
  const pid = el.dataset.reviews === "all" ? null : el.dataset.reviews, limit = +el.dataset.limit || 0;
  const list = await API.reviews(pid);
  if (!list.length) {
    el.innerHTML = `<div class="rv-empty rv">${ic("star")}<div><h3>Отзывов пока нет</h3><p>Мы не публикуем выдуманные отзывы. Здесь появятся отзывы настоящих покупателей — после подключения сервера с отметкой «Покупка подтверждена».</p>${el.closest("[data-pane]") || page === "otzyvy" ? "" : '<a class="btn sm" href="otzyvy.html">Оставить отзыв</a>'}</div></div>`;
    reveal(el); return;
  }
  const avg = list.reduce((s, r) => s + r.rating, 0) / list.length;
  const dist = [5, 4, 3, 2, 1].map(n => [n, list.filter(r => r.rating === n).length]);
  el.innerHTML = `<div class="rv-sum rv"><div><div class="big">${avg.toFixed(1)}</div>${stars(avg)}<div class="muted" style="font-size:13px">${list.length} ${plural(list.length, "отзыв", "отзыва", "отзывов")}</div></div>
    <div class="rv-bars">${dist.map(([n, c]) => `<div><span>${n}</span><i><b style="width:${c / list.length * 100}%"></b></i><span>${c}</span></div>`).join("")}</div></div>
    <div class="rv-list">${(limit ? list.slice(0, limit) : list).map((r, i) => `<article class="rv-item" style="animation-delay:${i * 60}ms"><header><b>${esc(r.name)}</b>${stars(r.rating)}<small>${new Date(r.date).toLocaleDateString("ru-RU")}</small>${!pid && byId(r.pid) ? `<a class="muted" href="tovar.html?id=${r.pid}" style="font-size:13px">${esc(byId(r.pid).name)}</a>` : ""}${r.status === "moderation" ? '<span class="mod">виден только вам — на модерации</span>' : ""}</header><p>${esc(r.text)}</p></article>`).join("")}</div>`;
  reveal(el);
}
function reviewForm(el) {
  const pid = el.dataset.reviewForm;
  el.innerHTML = `<form novalidate>
    ${pid === "any" ? `<label class="fld">Модель<select name="pid">${P.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label>` : ""}
    <div class="fld">Оценка<div class="rate-in">${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" value="${n}" id="r${n}-${pid}"><label for="r${n}-${pid}" title="${n}">${ic("star")}</label>`).join("")}</div><span class="err"></span></div>
    <label class="fld">Имя<input name="name" value="${esc(st.user?.name || "")}" autocomplete="given-name"><span class="err"></span></label>
    <label class="fld">Отзыв<textarea name="text" placeholder="Что понравилось, как сидят на руке, как прошла доставка"></textarea><span class="err"></span></label>
    <button class="btn wide">Отправить отзыв</button>
    <p class="muted" style="font-size:12px;margin-top:10px">Отзыв появится после проверки модератором.${API.demo ? " В демо он сохраняется только в вашем браузере." : ""}</p></form>`;
  const f = $("form", el);
  f.addEventListener("submit", async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)); let ok = true;
    const err = (n, m) => { const box = f.querySelector(`[name=${n}]`).closest(".fld"); box.classList.toggle("bad", !!m); box.querySelector(".err").textContent = m || ""; if (m) ok = false; };
    err("rating", d.rating ? "" : "Поставьте оценку"); err("name", d.name.trim().length > 1 ? "" : "Как вас зовут?"); err("text", d.text.trim().length >= 10 ? "" : "Напишите хотя бы пару предложений");
    if (!ok) return;
    await API.addReview({ pid: pid === "any" ? d.pid : pid, rating: +d.rating, name: d.name.trim(), text: d.text.trim() });
    f.reset(); toast("Спасибо! Отзыв отправлен на модерацию");
    $$("[data-reviews]").forEach(renderReviews);
  });
}
$$("[data-reviews]").forEach(renderReviews);
$$("[data-review-form]").forEach(reviewForm);

/* ---------------- корзина ---------------- */
const delivCost = d => d.price == null ? null : d.price;
function summary(items, delivId, btn) {
  const d = S.delivery.find(x => x.id === delivId) || S.delivery[0];
  const goods = items.reduce((s, i) => s + i.p.price * i.qty, 0), n = items.reduce((s, i) => s + i.qty, 0), dc = delivCost(d);
  return `<div class="ln"><span>Товары, ${n} шт.</span><b>${rub(goods)}</b></div>
    <div class="ln"><span>Доставка: ${esc(d.name.toLowerCase())}</span><b>${dc === 0 ? "бесплатно" : dc ? rub(dc) : "по тарифу"}</b></div>
    <div class="ln tot"><span>Итого</span><b>${rub(goods + (dc || 0))}</b></div>
    ${dc == null ? `<p class="muted" style="font-size:12px;margin:6px 0 0">Стоимость доставки рассчитается по тарифу ${d.id === "cdek" ? "СДЭК" : "курьерской службы"} — менеджер сообщит её до оплаты.</p>` : ""}${btn || ""}`;
}
if (page === "korzina") {
  const box = $("#cart");
  const render = () => {
    const items = Cart.items();
    $("#cartCount").textContent = items.length ? `${Cart.count()} ${plural(Cart.count(), "товар", "товара", "товаров")}` : "";
    if (!items.length) {
      box.innerHTML = `<div class="empty">${ic("bag")}<h3>Корзина пуста</h3><p>Добавьте часы из каталога — они появятся здесь.</p><a class="btn" href="katalog.html">Перейти в каталог</a></div>
        <section class="sec"><div class="sec-h"><h2><span>Популярное</span></h2></div><div class="grid cards" id="cartPop"></div></section>`;
      fillList($("#cartPop"), [...P].sort((a, b) => a.rank - b.rank).slice(0, 3)); return;
    }
    box.innerHTML = `<div class="cart"><div class="ci-list">${items.map((i, k) => `
      <div class="ci" data-id="${i.id}" style="animation-delay:${k * 60}ms">
        <a href="tovar.html?id=${i.id}"><img src="${img(i.p, "p34", 1)}" alt="${esc(i.p.name)}"></a>
        <div><h3><a href="tovar.html?id=${i.id}">${esc(i.p.name)}</a></h3><div class="meta">${esc(i.p.mechanism)} · ${esc(i.p.bracelet)} · ${esc(i.p.color)}</div><div class="price" style="font-size:20px;margin-top:6px">${rub(i.p.price)}</div></div>
        <div class="ci-r"><div class="qty"><button data-d="-1" aria-label="Меньше">${ic("minus")}</button><output>${i.qty}</output><button data-d="1" aria-label="Больше">${ic("plus")}</button></div>
          <b>${rub(i.p.price * i.qty)}</b>
          <span style="display:flex;gap:12px"><button class="lnk" data-fav="${i.id}" style="color:inherit">${ic("heart")}</button><button class="lnk" data-rm>${ic("trash")} Удалить</button></span></div>
      </div>`).join("")}</div>
      <aside class="sum"><h3>Ваш заказ</h3>
        <div class="opts" style="grid-template-columns:1fr;gap:8px;margin-bottom:10px">${S.delivery.map(d => `<label class="opt" style="padding:12px 12px 12px 46px;box-shadow:inset 0 0 0 1px var(--line)"><input type="radio" name="dl" value="${d.id}" ${st.deliv === d.id ? "checked" : ""} style="left:14px;top:14px"><b style="font-size:14px">${esc(d.name)}</b><span>${d.price === 0 ? "бесплатно" : d.price ? rub(d.price) : "по тарифу"} · ${esc(d.days)}</span></label>`).join("")}</div>
        <div id="sumBox">${summary(items, st.deliv, `<a class="btn wide" href="oformlenie.html">Оформить заказ ${ic("arr")}</a>`)}</div>
      </aside></div>`;
    counters();
  };
  box.addEventListener("click", e => {
    const row = e.target.closest(".ci"); if (!row) return; const id = row.dataset.id;
    const d = e.target.closest("[data-d]");
    if (d) { const it = st.cart.find(i => i.id === id); const n = it.qty + +d.dataset.d; if (n > (byId(id).stock || 99)) toast(`Доступно ${byId(id).stock} шт.`); Cart.set(id, n); render(); }
    if (e.target.closest("[data-rm]")) {
      const keep = st.cart.find(i => i.id === id);
      row.classList.add("rm");
      setTimeout(() => { Cart.remove(id); render(); toast("Товар удалён"); const t = $("#toast"); const u = document.createElement("a"); u.href = "#"; u.textContent = "Вернуть"; u.onclick = ev => { ev.preventDefault(); st.cart.push(keep); save(); render(); t.classList.remove("on"); }; t.appendChild(u); }, 300);
    }
  });
  box.addEventListener("change", e => { if (e.target.name === "dl") { st.deliv = e.target.value; save(); $("#sumBox").innerHTML = summary(Cart.items(), st.deliv, `<a class="btn wide" href="oformlenie.html">Оформить заказ ${ic("arr")}</a>`); } });
  render();
}

/* ---------------- избранное ---------------- */
if (page === "izbrannoe") {
  const render = () => {
    const list = st.fav.map(byId).filter(Boolean);
    $("#favGrid").innerHTML = list.map(card).join(""); $("#favEmpty").hidden = list.length > 0; $("#favAll").hidden = !list.length;
    $("#favCount").textContent = list.length ? `${list.length} ${plural(list.length, "модель", "модели", "моделей")}` : ""; counters();
  };
  $("#favAll").addEventListener("click", () => { st.fav.forEach(id => { if (!Cart.has(id)) Cart.add(id); }); toast("Избранное добавлено в корзину", "korzina.html", "Открыть"); });
  onChange(() => { if ($$("#favGrid .card").length !== st.fav.length) render(); });
  render();
}

/* ---------------- сравнение ---------------- */
if (page === "sravnenie") {
  const box = $("#cmp");
  const render = () => {
    const list = st.cmp.map(byId).filter(Boolean);
    $("#cmpClear").hidden = !list.length;
    if (!list.length) { box.innerHTML = `<div class="empty">${ic("cmp")}<h3>Нечего сравнивать</h3><p>Нажмите на значок сравнения у моделей в каталоге — до 4 моделей.</p><a class="btn" href="katalog.html">В каталог</a></div>`; return; }
    const keys = [...new Set(list.flatMap(p => Object.keys(p.specs)))];
    const row = (t, vals, raw) => { const same = raw ? raw.every(v => v === raw[0]) : false; return `<tr class="${list.length > 1 ? (same ? "same" : "diff") : ""}"><th>${t}</th>${vals.map(v => `<td>${v}</td>`).join("")}</tr>`; };
    box.innerHTML = `<div class="cmp-wrap"><table class="cmp"><tr><th></th>${list.map(p => `<td class="ph"><button class="icb" data-cmp="${p.id}" title="Убрать">${ic("x")}</button><a href="tovar.html?id=${p.id}"><img src="${img(p, "p34", 1)}" alt=""><h3>${esc(p.name)}</h3></a><div class="price" style="font-size:20px;margin-bottom:10px">${rub(p.price)}</div><button class="btn sm" data-add="${p.id}">В корзину</button></td>`).join("")}</tr>
      ${row("Цена", list.map(p => rub(p.price)), list.map(p => p.price))}
      ${row("Линия", list.map(p => esc(p.line)), list.map(p => p.line))}
      ${row("Цвет циферблата", list.map(p => `<span class="swatch" style="background:${p.colorHex}"></span>${esc(p.color)}`), list.map(p => p.color))}
      ${keys.map(k => row(esc(k), list.map(p => esc(p.specs[k] ?? "—")), list.map(p => p.specs[k] ?? "—"))).join("")}
      ${row("Гарантия", list.map(p => esc(p.warranty)), list.map(p => p.warranty))}
      ${row("Отзывы", list.map(p => { const r = avgRating(p.id); return r ? stars(r.avg) + " " + r.avg.toFixed(1) : '<span class="muted">нет</span>'; }), list.map(p => (avgRating(p.id) || {}).avg || 0))}
    </table></div>${list.length < 2 ? '<p class="muted" style="margin-top:14px">Добавьте ещё модель, чтобы увидеть различия.</p>' : ""}`;
    applyDiff(); counters();
  };
  const applyDiff = () => $$(".cmp tr.same").forEach(r => r.classList.toggle("hide", $("#diffOnly").checked));
  $("#diffOnly").addEventListener("change", applyDiff);
  $("#cmpClear").addEventListener("click", () => { st.cmp = []; save(); render(); });
  onChange(() => { if ($$(".cmp .ph").length !== st.cmp.length) render(); });
  render();
}

/* ---------------- оформление заказа ---------------- */
if (page === "oformlenie") {
  const box = $("#checkout");
  const oneClick = qs.get("buy") && byId(qs.get("buy"));
  const items = oneClick ? [{ id: oneClick.id, qty: 1, p: oneClick }] : Cart.items();
  if (!items.length) box.innerHTML = `<div class="empty">${ic("bag")}<h3>В корзине нет товаров</h3><p>Выберите часы в каталоге, затем вернитесь к оформлению.</p><a class="btn" href="katalog.html">В каталог</a></div>`;
  else {
    const u = st.user || {};
    box.innerHTML = `<form class="co" id="coF" novalidate><div>
      <section class="co-step"><h2><i>1</i>Контакты</h2>
        <div class="row2"><label class="fld">Имя и фамилия<input name="name" autocomplete="name" value="${esc(u.name || "")}"><span class="err"></span></label>
        <label class="fld">Телефон<input name="phone" type="tel" autocomplete="tel" data-phone value="${u.phone ? esc(fmtPhone(u.phone)) : ""}" placeholder="+7 (9__) ___-__-__"><span class="err"></span></label></div>
        <label class="fld">E-mail для чека (необязательно)<input name="email" type="email" autocomplete="email" value="${esc(u.email || "")}"><span class="err"></span></label></section>
      <section class="co-step" style="animation-delay:.08s"><h2><i>2</i>Доставка</h2>
        <div class="opts">${S.delivery.map(d => `<label class="opt"><input type="radio" name="delivery" value="${d.id}" ${st.deliv === d.id ? "checked" : ""}><b>${esc(d.name)}</b><span>${esc(d.note)}</span><em>${d.price === 0 ? "Бесплатно" : d.price ? rub(d.price) : "По тарифу"} · ${esc(d.days)}</em></label>`).join("")}</div>
        <div class="addr" id="addr" style="margin-top:14px"><div class="row2"><label class="fld">Город<input name="city" autocomplete="address-level2" value="${esc(S.city || "")}"><span class="err"></span></label><label class="fld">Улица, дом<input name="street" autocomplete="address-line1"><span class="err"></span></label></div>
          <div class="row2"><label class="fld">Квартира / офис<input name="flat" autocomplete="address-line2"></label><label class="fld">Удобное время<select name="slot"><option>В любое время</option><option>10:00–14:00</option><option>14:00–18:00</option><option>18:00–21:00</option></select></label></div></div>
        <p class="muted" id="pickupNote" style="font-size:13px;margin-top:12px">${S.address ? "Шоурум: " + esc((S.city ? S.city + ", " : "") + S.address) + (S.hours ? " · " + esc(S.hours) : "") : "Адрес шоурума и время выдачи менеджер подтвердит по телефону."}</p></section>
      <section class="co-step" style="animation-delay:.16s"><h2><i>3</i>Оплата</h2>
        <div class="opts">${S.payment.map((x, i) => `<label class="opt"><input type="radio" name="payment" value="${x.id}" ${i ? "" : "checked"}><b>${esc(x.name)}</b><span>${esc(x.note)}</span></label>`).join("")}</div>
        <label class="fld" style="margin-top:14px">Комментарий к заказу<textarea name="comment" placeholder="Например: подарочная упаковка, позвонить заранее"></textarea></label>
        <label class="consent"><input type="checkbox" name="agree"> <span>Согласен на обработку персональных данных и с условиями покупки. <span class="err" style="color:var(--err)"></span></span></label></section>
    </div>
    <aside class="sum"><h3>${oneClick ? "Покупка в один клик" : "Ваш заказ"}</h3>${items.map(i => `<div class="mini"><img src="${img(i.p, "p34", 1)}" alt=""><span>${esc(i.p.name)} × ${i.qty}</span><b>${rub(i.p.price * i.qty)}</b></div>`).join("")}
      <div id="coSum"></div>
      <button class="btn wide" id="coBtn">${ic("lock")} Подтвердить заказ</button>
      ${API.demo ? '<div class="warn-box">Демо-режим: заказ сохранится в вашем браузере, деньги не списываются. Онлайн-оплата заработает после подключения платёжного сервиса (см. ARCHITECTURE.md).</div>' : ""}</aside></form>`;
    const f = $("#coF");
    $$("[data-phone]", f).forEach(phoneMask);
    const upd = () => { const dl = f.delivery.value; st.deliv = dl; save(); $("#addr").hidden = dl === "pickup"; $("#pickupNote").hidden = dl !== "pickup"; $("#coSum").innerHTML = summary(items, dl, ""); };
    f.addEventListener("change", e => { if (e.target.name === "delivery") upd(); });
    upd();
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f)); let first = null;
      const err = (n, m) => { const el = f.querySelector(`[name=${n}]`); const fl = el.closest(".fld") || el.closest(".consent"); fl.classList.toggle("bad", !!m); const er = fl.querySelector(".err"); if (er) er.textContent = m || ""; if (m && !first) first = el; };
      err("name", d.name.trim().length > 1 ? "" : "Укажите имя");
      err("phone", phoneOk(d.phone) ? "" : "Нужен мобильный номер: +7 9XX XXX-XX-XX");
      err("email", !d.email || /^\S+@\S+\.\S+$/.test(d.email) ? "" : "Проверьте e-mail");
      if (d.delivery !== "pickup") { err("city", d.city.trim() ? "" : "Укажите город"); err("street", d.street.trim() ? "" : "Укажите улицу и дом"); }
      err("agree", d.agree ? "" : "Нужно согласие");
      if (first) { first.focus(); first.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      const btn = $("#coBtn"); btn.disabled = true; btn.textContent = "Оформляем…";
      const dl = S.delivery.find(x => x.id === d.delivery), pm = S.payment.find(x => x.id === d.payment);
      try {
        const order = await API.createOrder({
          items: items.map(i => ({ id: i.id, name: i.p.name, price: i.p.price, qty: i.qty })),
          contact: { name: d.name.trim(), phone: normPhone(d.phone), email: d.email.trim() },
          delivery: { id: dl.id, name: dl.name, price: dl.price, address: d.delivery === "pickup" ? null : { city: d.city, street: d.street, flat: d.flat, slot: d.slot } },
          payment: { id: pm.id, name: pm.name, online: pm.online }, comment: d.comment,
          total: items.reduce((s, i) => s + i.p.price * i.qty, 0) + (dl.price || 0)
        });
        if (order.payment_url) { location.href = order.payment_url; return; }     // сервер вернул страницу оплаты банка
        if (!oneClick) Cart.clear();
        if (!st.user) { st.user = { phone: normPhone(d.phone), name: d.name.trim(), email: d.email.trim() }; save(); }
        box.innerHTML = `<div class="done-box"><div class="tick">${ic("check")}</div><h2>Спасибо, заказ оформлен!</h2><p class="muted">Номер заказа</p><div class="num">${order.number}</div>
          <p>${pm.online ? (API.demo ? "Онлайн-оплата в демо не подключена: заказ ждёт оплаты, менеджер свяжется с вами." : "После оплаты придёт чек на e-mail.") : "Оплата при получении. Менеджер позвонит, чтобы подтвердить заказ."}</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:20px"><a class="btn" href="kabinet.html#orders">Отследить заказ ${ic("arr")}</a><a class="btn ghost" href="katalog.html">Продолжить покупки</a></div></div>`;
        scrollTo({ top: 0, behavior: "smooth" });
      } catch (ex) { btn.disabled = false; btn.innerHTML = `${ic("lock")} Подтвердить заказ`; toast(ex.message || "Не удалось оформить заказ"); }
    });
  }
}

/* ---------------- личный кабинет ---------------- */
function timeline(o) {
  const { step, list } = API.status(o);
  return `<ol class="tl"><span class="bar" style="width:${step / (list.length - 1) * 80}%"></span>${list.map((s, i) => `<li class="${i <= step ? "done" : ""} ${i === step ? "cur" : ""}">${s}${i === 0 ? `<small>${new Date(o.created).toLocaleDateString("ru-RU")}</small>` : ""}</li>`).join("")}</ol>`;
}
function orderCard(o) {
  const { step, list } = API.status(o);
  return `<article class="order"><header><b>${o.number}</b><span class="st">${list[step]}</span></header>
    <div class="muted" style="font-size:13px">${new Date(o.created).toLocaleString("ru-RU", { dateStyle: "long", timeStyle: "short" })} · ${esc(o.delivery.name)} · ${esc(o.payment.name)}${o.payment.online ? (o.payStatus === "paid" ? " · оплачен" : " · ожидает оплаты") : ""}</div>
    <div class="items">${o.items.map(i => { const p = byId(i.id); return p ? `<a href="tovar.html?id=${p.id}" title="${esc(p.name)} × ${i.qty}"><img src="${img(p, "p34", 1)}" alt=""></a>` : ""; }).join("")}<span style="margin-left:auto;font:400 22px var(--f1)">${rub(o.total)}</span></div>
    ${timeline(o)}${API.demo ? '<p class="muted" style="font-size:11.5px;margin:10px 0 0">Демо: статус сам переходит на следующий шаг каждые 2 минуты. На сервере его меняет менеджер или CRM, покупатель получает SMS.</p>' : ""}</article>`;
}
if (page === "kabinet") {
  const acc = $("#acc");
  let tab = location.hash === "#orders" ? "orders" : "orders";
  const render = async () => {
    if (!st.user) {
      acc.innerHTML = `<div class="card-box login" style="grid-column:1/-1"><h2 style="margin-bottom:6px">Вход по номеру телефона</h2><p class="muted">Без пароля: пришлём код в SMS. Заказы, избранное и адреса сохранятся в кабинете.</p>
        <form id="lgF" novalidate><label class="fld">Телефон<input name="phone" type="tel" data-phone placeholder="+7 (9__) ___-__-__" autocomplete="tel"><span class="err"></span></label>
        <div id="codeBox" hidden><label class="fld">Код из SMS<input name="code" inputmode="numeric" maxlength="4" autocomplete="one-time-code" placeholder="____"><span class="err"></span></label></div>
        <button class="btn wide" id="lgBtn">Получить код</button></form></div>`;
      const f = $("#lgF"); phoneMask(f.phone); let sent = false;
      f.addEventListener("submit", async e => {
        e.preventDefault(); const fl = f.phone.closest(".fld");
        if (!phoneOk(f.phone.value)) { fl.classList.add("bad"); fl.querySelector(".err").textContent = "Нужен мобильный номер +7 9XX"; return; }
        fl.classList.remove("bad"); fl.querySelector(".err").textContent = "";
        if (!sent) {
          const r = await API.requestCode(normPhone(f.phone.value)); sent = true; $("#codeBox").hidden = false; $("#lgBtn").textContent = "Войти"; f.code.focus();
          if (r.demoCode) { const cf = f.code.closest(".fld"); cf.insertAdjacentHTML("afterend", `<div class="warn-box">Демо: SMS не отправляется. Ваш код: <b>${r.demoCode}</b></div>`); }
          return;
        }
        try { await API.verify(normPhone(f.phone.value), f.code.value.trim()); toast("Вы вошли в кабинет"); render(); }
        catch (ex) { const cf = f.code.closest(".fld"); cf.classList.add("bad"); cf.querySelector(".err").textContent = ex.message; }
      });
      return;
    }
    const u = st.user, orders = await API.myOrders();
    acc.innerHTML = `<nav class="acc-nav"><div class="who"><span class="ava">${esc((u.name || "Г")[0].toUpperCase())}</span><div><b>${esc(u.name || "Гость")}</b><div class="muted" style="font-size:13px">${esc(fmtPhone(u.phone))}</div></div></div>
        <button data-at="orders" aria-current="${tab === "orders"}">${ic("box")} Мои заказы <span class="muted" style="margin-left:auto">${orders.length}</span></button>
        <button data-at="profile" aria-current="${tab === "profile"}">${ic("user")} Профиль</button>
        <a href="izbrannoe.html">${ic("heart")} Избранное <span class="muted" style="margin-left:auto">${st.fav.length}</span></a>
        <a href="sravnenie.html">${ic("cmp")} Сравнение <span class="muted" style="margin-left:auto">${st.cmp.length}</span></a>
        <a href="#track">${ic("truck")} Где мой заказ</a>
        <button data-at="logout">${ic("ret")} Выйти</button></nav>
      <div id="accBody"></div>`;
    const b = $("#accBody");
    if (tab === "orders") b.innerHTML = orders.length ? orders.map(orderCard).join("") : `<div class="empty">${ic("box")}<h3>Заказов пока нет</h3><p>Оформленные заказы и их статусы появятся здесь.</p><a class="btn" href="katalog.html">В каталог</a></div>`;
    else b.innerHTML = `<form class="card-box" id="prF"><h3 style="margin-bottom:16px">Профиль</h3><div class="row2"><label class="fld">Имя<input name="name" value="${esc(u.name || "")}"></label><label class="fld">E-mail<input name="email" type="email" value="${esc(u.email || "")}"></label></div><label class="fld">Телефон<input value="${esc(fmtPhone(u.phone))}" disabled></label><button class="btn">Сохранить</button></form>`;
    $$("[data-at]").forEach(x => x.addEventListener("click", async () => { if (x.dataset.at === "logout") { await API.logout(); toast("Вы вышли"); } else tab = x.dataset.at; render(); }));
    const pf = $("#prF"); if (pf) pf.addEventListener("submit", async e => { e.preventDefault(); await API.saveProfile(Object.fromEntries(new FormData(pf))); toast("Профиль сохранён"); render(); });
  };
  render();
  $("#trackF").addEventListener("submit", async e => {
    e.preventDefault(); const f = e.target;
    const o = await API.track(f.num.value, f.phone.value);
    $("#trackRes").innerHTML = o ? orderCard(o) : `<div class="warn-box">Заказ не найден. Проверьте номер и телефон${API.demo ? " (в демо ищутся заказы, оформленные в этом браузере)" : ""}.</div>`;
  });
  // статус в демо идёт сам — обновляем раз в 20 секунд
  if (API.demo) setInterval(() => { if (st.user && tab === "orders" && !document.hidden) render(); }, 20000);
}

/* ---------------- доставка ---------------- */
if (page === "dostavka") {
  $$("[data-opts]").forEach(el => {
    const list = S[el.dataset.opts];
    el.className = "opts static";
    el.innerHTML = list.map(d => `<div class="opt"><b>${esc(d.name)}</b><span>${esc(d.note)}</span>${"price" in d ? `<em>${d.price === 0 ? "Бесплатно" : d.price ? rub(d.price) : "По тарифу"} · ${esc(d.days)}</em>` : `<em>${d.online ? "Онлайн" : "При получении"}</em>`}</div>`).join("");
  });
  const tabs = id => { $$(".dtabs [data-t]").forEach(b => b.setAttribute("aria-selected", b.dataset.t === id)); $$(".dpane").forEach(p => p.hidden = p.id !== id); };
  $$(".dtabs [data-t]").forEach(b => b.addEventListener("click", () => { tabs(b.dataset.t); history.replaceState(null, "", "#" + b.dataset.t); }));
  if (location.hash && $(location.hash + ".dpane")) tabs(location.hash.slice(1));
  addEventListener("hashchange", () => { if ($(location.hash + ".dpane")) tabs(location.hash.slice(1)); });
  $("#faq").innerHTML = FAQ.map(([q, a], i) => `<details class="rv"${i ? "" : " open"}><summary>${q}</summary><p>${a}</p></details>`).join("");
}

/* ---------------- помощник ---------------- */
const where = S.address ? `Шоурум: ${(S.city ? S.city + ", " : "") + S.address}${S.hours ? ", " + S.hours : ""}.` : "Адрес шоурума менеджер подскажет по телефону.";
const BOT = [
  { k: ["цена", "стоит", "сколько", "стоимост", "дорог", "дешев", "прайс"], a: () => `Цены — в каталоге, от ${rub(Math.min(...P.map(p => p.price)))} до ${rub(Math.max(...P.map(p => p.price)))}. В фильтре можно задать диапазон.`, link: ["katalog.html", "Открыть каталог"] },
  { k: ["достав", "привез", "курьер", "сдэк", "отправ", "срок"], a: () => "Доставляем: " + S.delivery.map(d => `${d.name.toLowerCase()} (${d.price === 0 ? "бесплатно" : d.price ? rub(d.price) : "по тарифу"}, ${d.days})`).join("; ") + ".", link: ["dostavka.html#dostavka", "Подробнее о доставке"] },
  { k: ["оплат", "карт", "сбп", "налич", "рассроч"], a: () => "Оплатить можно: " + S.payment.map(p => p.name.toLowerCase()).join(", ") + ". Данные карты вводятся только на странице банка.", link: ["dostavka.html#oplata", "Об оплате"] },
  { k: ["гарант", "слома", "ремонт", "сервис"], a: () => `На каждую модель — гарантия магазина, срок указан в карточке (у демо-моделей — ${P[0].warranty}). По гарантии часы принимаем в шоуруме или через СДЭК.`, link: ["dostavka.html#garantiya", "Условия гарантии"] },
  { k: ["возврат", "вернуть", "обмен", "не подош", "передумал"], a: () => "При покупке онлайн можно отказаться от часов в течение 7 дней после получения, если сохранены товарный вид, упаковка и документы.", link: ["dostavka.html#vozvrat", "Обмен и возврат"] },
  { k: ["заказ", "где мой", "отслед", "статус", "трек"], a: () => "Статус заказа виден в личном кабинете или по номеру заказа и телефону в разделе «Где мой заказ».", link: ["kabinet.html#track", "Отследить заказ"] },
  { k: ["размер", "запясть", "звень", "укорот", "подогн", "длин"], a: () => "Браслет подгоняем по запястью бесплатно при получении в шоуруме; при доставке приложим инструкцию. Укажите обхват запястья в комментарии к заказу." },
  { k: ["автомат", "механи", "кварц", "батар", "завод"], a: () => "Автоматические часы заводятся от движения руки, батарейка не нужна. Кварцевые точнее и не требуют завода, батарейку меняют раз в несколько лет. В каталоге есть фильтр «Механизм».", link: ["katalog.html?mech=Автоматический", "Автоматические модели"] },
  { k: ["вод", "плава", "душ", "влаг", "бассейн"], a: () => "У моделей водозащита 100 м: можно мыть руки, попадать под дождь и плавать. Перед водой проверьте, что заводная головка закручена до упора." },
  { k: ["стекл", "сапфир", "царап"], a: () => "Стекло сапфировое — его почти невозможно поцарапать в быту. Над датой — выпуклая лупа." },
  { k: ["подлин", "оригинал", "подделк", "документ", "чек", "талон"], a: () => "С каждыми часами — гарантийный талон, инструкция и кассовый чек. Демо-марка «Секунда» вымышленная; в настоящем магазине здесь будет информация о поставщиках." },
  { k: ["сравн", "отлич", "разниц", "выбрать", "какие лучше", "посовет"], a: () => "Добавьте 2–4 модели в сравнение (значок со столбиками на карточке) — таблица подсветит различия.", link: ["sravnenie.html", "Открыть сравнение"] },
  { k: ["нов", "новинк"], a: () => "Новинки: " + P.filter(p => p.isNew).map(p => p.name).join(", ") + ".", link: ["katalog.html?f=new", "Все новинки"] },
  { k: ["популяр", "хит", "лучш"], a: () => "Чаще всего выбирают: " + [...P].sort((a, b) => a.rank - b.rank).slice(0, 3).map(p => p.name).join(", ") + ".", link: ["katalog.html?sort=pop", "Популярное"] },
  { k: ["адрес", "шоурум", "где вы", "магазин наход", "самовывоз", "примерк", "посмотреть вживую"], a: () => "Можно забрать заказ самовывозом и примерить часы. " + where },
  { k: ["подар", "упаков", "коробк"], a: () => "Часы приходят в фирменной коробке. Если это подарок — напишите в комментарии к заказу, вложим открытку и уберём чек." },
  { k: ["отзыв"], a: () => "Отзывы покупателей — на странице «Отзывы» и в карточке каждой модели. Публикуем только настоящие отзывы после модерации.", link: ["otzyvy.html", "Отзывы"] },
  { k: ["кабинет", "войти", "регистрац", "аккаунт", "пароль"], a: () => "Вход в кабинет — по номеру телефона и коду из SMS, без пароля. Там заказы, статусы, избранное и профиль.", link: ["kabinet.html", "Личный кабинет"] },
  { k: ["привет", "здравств", "добрый"], a: () => "Здравствуйте! Подскажу по моделям, доставке, оплате и гарантии. Спросите что угодно или нажмите быстрый вопрос ниже." }
];
const QUICK = ["Сколько стоят часы?", "Как доставляете?", "Какая гарантия?", "Можно вернуть?", "Где мой заказ?", "Автомат или кварц?"];

function norm2(s) { return norm(s).replace(/[^a-zа-я0-9\s]/g, " ").replace(/\s+/g, " ").trim(); }
function answer(q) {
  const t = norm2(q); let best = null, score = 0;
  BOT.forEach(b => { const s = b.k.reduce((n, k) => n + (t.includes(k) ? k.length : 0), 0); if (s > score) { score = s; best = b; } });
  const hit = search(q).filter((p, i, a) => a.length < P.length);
  if (!best && hit.length) return { a: "Нашёл подходящие модели: " + hit.map(p => p.name).join(", ") + ".", link: ["katalog.html?q=" + encodeURIComponent(q), "Показать в каталоге"] };
  if (!best) return { a: "Не нашёл точного ответа. Оставьте телефон в оформлении заказа или напишите нам — менеджер ответит." + (S.whatsapp ? "" : " (Мессенджеры владелец подключает в js/data.js.)"), link: S.whatsapp ? ["https://wa.me/" + normPhone(S.whatsapp), "Написать в WhatsApp"] : ["kabinet.html#track", "Где мой заказ"] };
  return { a: best.a(), link: best.link };
}
let botInit = false;
function toggleBot() {
  const b = $("#bot"); if (!b) return; b.hidden = !b.hidden;
  if (!b.hidden && !botInit) { botInit = true; say("b", "Здравствуйте! Я помощник магазина «Секунда». Подскажу по моделям, доставке, оплате и гарантии."); $("#botQ").innerHTML = QUICK.map(q => `<button>${q}</button>`).join(""); }
  if (!b.hidden) setTimeout(() => $("#botI").focus(), 100);
}
function say(who, text, link) {
  const m = document.createElement("div"); m.className = "msg " + who; m.textContent = text;
  if (link) { m.append(document.createElement("br")); const a = document.createElement("a"); a.href = link[0]; a.textContent = link[1] + " →"; if (/^https?:/.test(link[0])) { a.target = "_blank"; a.rel = "noopener"; } m.append(a); }
  $("#botLog").append(m); $("#botLog").scrollTop = 1e6;
}
function ask(q) {
  if (!q.trim()) return; say("u", q);
  const ty = document.createElement("div"); ty.className = "msg b typing"; ty.innerHTML = "<i></i><i></i><i></i>"; $("#botLog").append(ty); $("#botLog").scrollTop = 1e6;
  setTimeout(() => { ty.remove(); const r = answer(q); say("b", r.a, r.link); }, 650 + Math.random() * 500);
}
if ($("#botF")) {
  $("#botF").addEventListener("submit", e => { e.preventDefault(); ask($("#botI").value); $("#botI").value = ""; });
  $("#botQ").addEventListener("click", e => { if (e.target.tagName === "BUTTON") ask(e.target.textContent); });
}

counters();
reveal();
})();
