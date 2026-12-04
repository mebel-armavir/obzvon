/* Страница модели как история: «Детали крупно» (прокрутка ведёт камеру по циферблату, дате, безелю, головке, браслету),
   просмотр 360°, «Примерить на руку» по обхвату запястья, гравировка на задней крышке.
   Точки деталей на фото посчитаны в Blender при рендере (js/anchors.js ← watch_photo.py, anchors.json). */
(() => {
  const host = document.getElementById("story");
  if (!host || !window.CATALOG) return;
  const P = window.CATALOG.products, A = window.ANCH || {};
  const qs = new URLSearchParams(location.search);
  const p = P.find((x) => x.id === qs.get("id")) || P[0];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ic = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const F = A.fronthi || { dial: [0.5, 0.5], date: [0.6, 0.5], bezel: [0.5, 0.4], crown: [0.72, 0.5], bracelet: [0.5, 0.15] };

  /* ---------- шаги наезда: из характеристик модели, без выдуманных свойств ---------- */
  const sp = p.specs;
  const STEPS = [
    { k: null, s: 1, t: "", d: "" },
    { k: "dial", s: 2.3, t: "Циферблат", d: `${sp["Циферблат"]}. Полированные метки с люминесцентной вставкой, тонкие стрелки.` },
    { k: "date", s: 3.4, t: "Окно даты", d: `${sp["Стекло"]}: число на 3 часах видно без усилий.` },
    { k: "bezel", s: 2.7, t: "Безель", d: `${sp["Безель"]}. ${p.bezel === "Рифлёный" ? "Свет бежит по граням при каждом движении руки." : "Спокойная зеркальная полировка."}` },
    { k: "crown", s: 3.2, t: "Заводная головка", d: `Механизм: ${p.mechanism.toLowerCase()}. Корпус ${sp["Диаметр корпуса"]}, толщина ${sp["Толщина"]}, водозащита ${sp["Водозащита"]}.` },
    { k: "bracelet", s: 2.4, t: "Браслет", d: `${sp["Браслет"]}. Застёжка — ${sp["Застёжка"].toLowerCase()}.` },
    { k: null, s: 1, t: "", d: "" }
  ];
  const K = STEPS.length;

  host.innerHTML = `
  <section class="st-zoom" style="--len:${K * 80}vh" aria-label="Детали модели крупно">
    <div class="st-stick">
      <div class="st-h" data-k="0"><small>Детали крупно</small><h2>${esc(p.name.split(" ")[0])} <b>${esc(p.name.split(" ").slice(1).join(" "))}</b> вблизи</h2><p>Листайте — камера пройдёт по циферблату, дате, безелю, головке и браслету.</p></div>
      <div class="st-stage"><div class="st-img"><img src="img/${p.slug}_fronthi.webp" alt="${esc(p.name)} спереди, крупно" decoding="async"></div><i class="st-ring" aria-hidden="true"></i></div>
      ${STEPS.map((s, i) => s.k ? `<div class="st-cap" data-k="${i}"><span>${String(i).padStart(2, "0")} / ${String(K - 2).padStart(2, "0")}</span><h3>${s.t}</h3><p>${esc(s.d)}</p></div>` : "").join("")}
      <div class="st-end" data-k="${K - 1}"><h2>Нравится? <b>Покрутите сами</b></h2><button class="btn" data-360>${ic("rot")} Смотреть в 360°</button></div>
      <div class="st-dots" aria-hidden="true">${STEPS.slice(1, -1).map(() => "<i></i>").join("")}</div>
    </div>
  </section>

  <section class="wrap st-tools">
    <div class="st-h st-h2 rv"><small>Попробуйте</small><h2>Три способа <b>познакомиться</b></h2></div>
    <div class="st-grid">
      <article class="st-card st-360 rv">
        <button class="st-360-btn" data-360 data-cursor="Покрутить" aria-label="Открыть просмотр 360°">
          <img src="img/${p.slug}_coll.webp" alt="" loading="lazy" decoding="async"><span class="st-badge">360°</span>
        </button>
        <div class="st-c"><h3>Просмотр 360°</h3><p>Та же модель, что в студии: вращайте, приближайте, смотрите на стрелки — они идут по вашему времени.</p><button class="btn ghost sm" data-360>Открыть ${ic("arr")}</button></div>
      </article>

      <article class="st-card st-wrist rv">
        <div class="wr-stage" id="wrStage" aria-hidden="true">
          <svg class="wr-arm" viewBox="0 0 400 400" preserveAspectRatio="none"><defs>
            <linearGradient id="wrSkin" x1="0" x2="1"><stop offset="0" stop-color="#c79c7d"/><stop offset=".16" stop-color="#e2bfa2"/><stop offset=".5" stop-color="#ecd0b6"/><stop offset=".84" stop-color="#dcb597"/><stop offset="1" stop-color="#bf9374"/></linearGradient></defs>
            <path id="wrPath" fill="url(#wrSkin)"/></svg>
          <img class="wr-watch" src="img/${p.slug}_fronthi.webp" alt="" decoding="async" loading="lazy">
          <span class="wr-w"><i></i><b id="wrW"></b></span>
        </div>
        <div class="st-c">
          <h3>Примерить на руку</h3>
          <p>Обхват запястья — сантиметровой лентой или ниткой чуть ниже косточки.</p>
          <label class="wr-in"><span>Обхват <b id="wrV">17</b> см</span><input type="range" id="wrR" min="14" max="22" step="0.5" value="17" aria-label="Обхват запястья, см"></label>
          <p class="wr-say" id="wrSay" aria-live="polite"></p>
        </div>
      </article>

      <article class="st-card st-eng rv">
        <div class="eng-stage">
          <img src="img/grafit_back.webp" alt="Задняя крышка часов" loading="lazy" decoding="async">
          <svg class="eng-svg" viewBox="0 0 1000 1250" aria-hidden="true"><g id="engG"></g></svg>
        </div>
        <div class="st-c">
          <h3>Гравировка на крышке</h3>
          <p>Напишите пару слов — надпись появится на стали.</p>
          <input id="eng1" maxlength="18" value="На память" aria-label="Первая строка гравировки">
          <input id="eng2" maxlength="18" value="" placeholder="дата или инициалы" aria-label="Вторая строка гравировки">
          <div class="eng-f" role="radiogroup" aria-label="Шрифт">
            <button role="radio" aria-checked="true" data-font="serif">Антиква</button><button role="radio" aria-checked="false" data-font="caps">ПРОПИСИ</button><button role="radio" aria-checked="false" data-font="script">Курсив</button>
          </div>
          <small class="muted">Пример возможности. Есть ли гравировка, сколько она стоит и сколько делается — решает магазин.</small>
        </div>
      </article>
    </div>
  </section>

  <div class="v360" id="v360" hidden role="dialog" aria-modal="true" aria-label="Просмотр 360°">
    <canvas data-cursor="Покрутить"></canvas>
    <div class="v360-top"><div><small>Просмотр 360°</small><b>${esc(p.name)}</b></div><button class="icb" data-v360x aria-label="Закрыть">${ic("x")}</button></div>
    <div class="v360-bot"><span>Тяните — вращать · колесо или щипок — приблизить</span><button class="btn ghost sm" data-v360r>Сбросить вид</button></div>
    <div class="v360-load"><i></i>Загружаю модель…</div>
  </div>`;

  if (typeof reveal === "function") reveal(host);
  // кнопка 360° в галерее
  const gal = document.querySelector(".main-img");
  if (gal) gal.insertAdjacentHTML("afterend", `<button class="gal-360" data-360>${ic("rot")} 360°</button>`);

  /* ---------- «Детали крупно» ---------- */
  const zs = host.querySelector(".st-zoom"), stage = host.querySelector(".st-stage"), box = host.querySelector(".st-img");
  const ring = host.querySelector(".st-ring"), parts = [...host.querySelectorAll("[data-k]")], dots = [...host.querySelectorAll(".st-dots i")];
  // безель и браслет: точка между центром и краем, чтобы в кадре была сама деталь, а не пустой фон
  const PULL = { date: 1.16, bezel: 0.86, bracelet: 0.62 };
  const at = (s) => {
    if (!s.k || !F[s.k]) return [0.5, 0.5];
    const k = PULL[s.k] || 1, c = F.dial;
    return [c[0] + (F[s.k][0] - c[0]) * k, c[1] + (F[s.k][1] - c[1]) * k];
  };
  function zoom() {
    const r = zs.getBoundingClientRect(), span = r.height - innerHeight;
    const pr = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
    const q = pr * (K - 1), a = Math.min(K - 2, Math.floor(q)), t = sm(0.3, 0.8, q - a);
    const S0 = STEPS[a], S1 = STEPS[a + 1], A0 = at(S0), A1 = at(S1);
    const s = lerp(S0.s, S1.s, t), ax = lerp(A0[0], A1[0], t), ay = lerp(A0[1], A1[1], t);
    const w = box.offsetWidth, h = box.offsetHeight;
    box.style.transform = `translate3d(${-(ax - 0.5) * w * s}px,${-(ay - 0.5) * h * s}px,0) scale(${s})`;
    const near = Math.round(q);
    ring.style.opacity = STEPS[near].k ? Math.max(0, 1 - Math.abs(q - near) * 3) : 0;
    parts.forEach((el) => { const k = +el.dataset.k; el.classList.toggle("on", k === near); el.classList.toggle("out", k < near); });
    dots.forEach((d, i) => d.classList.toggle("on", i + 1 === near));
  }
  let zvis = false;
  if (reduce) { zs.classList.add("static"); }
  else if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => { const was = zvis; zvis = es[0].isIntersecting; if (zvis && !was) (function f() { zoom(); if (zvis) requestAnimationFrame(f); })(); }).observe(zs);
  }

  /* ---------- примерка: масштаб 1 мм = k пикселей, корпус 40 мм ---------- */
  const wrS = host.querySelector("#wrStage"), wrR = host.querySelector("#wrR"), wrImg = host.querySelector(".wr-watch"), wrPath = host.querySelector("#wrPath");
  const CASE = parseFloat(sp["Диаметр корпуса"]) || 40;
  function wrist() {
    const C = +wrR.value, Wmm = C * 10 * 0.355;                         // ширина запястья сверху ≈ 0,355 обхвата
    host.querySelector("#wrV").textContent = String(C).replace(".", ",");
    const SW = wrS.clientWidth, SH = wrS.clientHeight, k = SW / 100;      // 100 мм на ширину сцены
    const ww = Wmm * k;
    // рука снизу вверх: предплечье чуть шире запястья, к кисти расширяется
    const cx = 200, wx = ww / SW * 400 / 2, fx = wx * 1.16, hx = wx * 1.32;
    wrPath.setAttribute("d", `M${cx - fx} 400 C${cx - fx} 300 ${cx - wx} 260 ${cx - wx} 200 C${cx - wx} 140 ${cx - hx} 90 ${cx - hx} 0 L${cx + hx} 0 C${cx + hx} 90 ${cx + wx} 140 ${cx + wx} 200 C${cx + wx} 260 ${cx + fx} 300 ${cx + fx} 400 Z`);
    // фото: сколько пикселей картинки приходится на 1 мм (по точкам центра и безеля, радиус безеля 19,2 мм)
    const nw = wrImg.naturalWidth || 1400, nh = wrImg.naturalHeight || 1750;
    const dpx = Math.hypot((F.bezel[0] - F.dial[0]) * nw, (F.bezel[1] - F.dial[1]) * nh) || 0.13 * nh;
    const scale = k / (dpx / 19.2);
    const iw = nw * scale, ih = nh * scale;
    wrImg.style.width = iw + "px";
    wrImg.style.left = (SW / 2 - F.dial[0] * iw) + "px";
    wrImg.style.top = (SH / 2 - F.dial[1] * ih) + "px";
    host.querySelector("#wrW").textContent = `запястье ≈ ${Math.round(Wmm)} мм`;
    host.querySelector(".wr-w i").style.width = ww + "px";
    const ratio = CASE / Wmm;
    host.querySelector("#wrSay").innerHTML = ratio < 0.66
      ? `<b>Сядут в самый раз.</b> Корпус ${CASE} мм займёт около ${Math.round(ratio * 100)} % ширины запястья.`
      : ratio < 0.76
        ? `<b>Будут заметными.</b> Корпус ${CASE} мм займёт около ${Math.round(ratio * 100)} % ширины — выразительно, но не через край.`
        : `<b>Крупно для такого запястья.</b> Около ${Math.round(ratio * 100)} % ширины: проушины могут выйти за край руки.`;
  }
  wrR.addEventListener("input", wrist);
  wrImg.addEventListener("load", wrist);
  addEventListener("resize", wrist);
  if ("ResizeObserver" in window) new ResizeObserver(wrist).observe(wrS);
  wrist();

  /* ---------- гравировка ---------- */
  const B = A.back || { back: [0.5, 0.5], back_r: [0.35, 0.5] };
  const g = host.querySelector("#engG");
  let font = "serif";
  const FONTS = { serif: ["'Cormorant Garamond',serif", 500, "italic", 0], caps: ["'Inter Tight',sans-serif", 400, "normal", 0.22], script: ["'Cormorant Garamond',serif", 400, "italic", 0.02] };
  function engrave() {
    const cx = B.back[0] * 1000, cy = B.back[1] * 1250;
    const R = Math.hypot((B.back_r[0] - B.back[0]) * 1000, (B.back_r[1] - B.back[1]) * 1250);
    const l1 = host.querySelector("#eng1").value.trim(), l2 = host.querySelector("#eng2").value.trim();
    const lines = [l1, l2].filter(Boolean).map((t) => font === "caps" ? t.toUpperCase() : t);
    const [ff, fw, fs, ls] = FONTS[font];
    const longest = Math.max(1, ...lines.map((t) => t.length));
    const size = Math.min(R * 0.34, (R * 1.5) / (longest * (font === "caps" ? 0.78 : 0.5)));
    const gap = size * 1.15, y0 = cy - ((lines.length - 1) * gap) / 2 + size * 0.34;
    const txt = (dx, dy, fill) => lines.map((t, i) => `<text x="${cx + dx}" y="${y0 + i * gap + dy}" fill="${fill}">${esc(t)}</text>`).join("");
    g.setAttribute("style", `font-family:${ff};font-weight:${fw};font-style:${fs};letter-spacing:${ls}em;font-size:${size}px;text-anchor:middle`);
    // гравировка: светлая кромка снизу, тень сверху, тёмная выемка
    g.innerHTML = txt(0, size * 0.035, "rgba(255,255,255,.75)") + txt(0, -size * 0.03, "rgba(20,22,26,.55)") + txt(0, 0, "#7b7f85");
  }
  host.querySelectorAll("#eng1, #eng2").forEach((i) => i.addEventListener("input", engrave));
  host.querySelectorAll("[data-font]").forEach((b) => b.addEventListener("click", () => {
    font = b.dataset.font;
    host.querySelectorAll("[data-font]").forEach((x) => x.setAttribute("aria-checked", x === b));
    engrave();
  }));
  engrave();
  if (document.fonts) document.fonts.ready.then(engrave);

  /* ---------- 360° ---------- */
  const V = document.getElementById("v360");
  let view = null, opening = false;
  const hasGL = () => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } };
  async function open360() {
    if (opening) return;
    if (!hasGL()) { alert("Браузер не поддерживает 3D (WebGL). Посмотрите фото в галерее."); return; }
    opening = true;
    V.hidden = false; V.classList.remove("ready");
    document.documentElement.style.overflow = "hidden";
    requestAnimationFrame(() => V.classList.add("open"));
    try {
      const m = await import("./viewer.js");
      view = await m.mount(V.querySelector("canvas"), p, () => V.classList.add("ready"));
    } catch (e) {
      V.querySelector(".v360-load").textContent = "Не удалось загрузить 3D-модель.";
    }
    opening = false;
  }
  function close360() {
    V.classList.remove("open");
    document.documentElement.style.overflow = "";
    setTimeout(() => { V.hidden = true; if (view) { view.dispose(); view = null; const c = V.querySelector("canvas"); c.replaceWith(c.cloneNode()); } }, 400);
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-360]")) { e.preventDefault(); open360(); }
    else if (e.target.closest("[data-v360x]")) close360();
    else if (e.target.closest("[data-v360r]") && view) view.reset();
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !V.hidden) close360(); });
})();
