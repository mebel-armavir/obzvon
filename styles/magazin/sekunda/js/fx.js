/* «Секунда»: слой движения для всех страниц (портфолио-эффекты).
   Прелоадер с секундной стрелкой (раз за сессию), инерционная прокрутка колесом, появление заголовков по словам,
   курсор с подписью, «магнитные» кнопки, переход карточка → страница модели (View Transitions).
   Всё отключается при «уменьшить движение» и на сенсорных экранах там, где эффект не нужен. */
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer:fine)").matches;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- прелоадер ---------- */
  const pre = document.getElementById("pre");
  if (pre) {
    const t0 = performance.now(), num = pre.querySelector(".pre-n");
    let shown = 0, loaded = false, done = false;
    // ждём разметку и шрифты, но не картинки и 3D: они догружаются уже за занавесом
    const ready = () => { (document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 900))]) : Promise.resolve()).then(() => { loaded = true; }); };
    if (document.readyState !== "loading") ready(); else document.addEventListener("DOMContentLoaded", ready);
    const finish = () => {
      if (done) return; done = true;
      pre.classList.add("go");
      try { sessionStorage.setItem("sk.pre", "1"); } catch (e) {}
      setTimeout(() => pre.remove(), 1100);
    };
    (function tick() {
      if (done) return;
      const el = performance.now() - t0;
      const goal = loaded ? 100 : Math.min(92, el / 22);          // пока страница грузится — до 92 %
      shown += (goal - shown) * (loaded ? 0.16 : 0.08);
      if (num) num.textContent = String(Math.round(shown)).padStart(3, "0");
      if (loaded && shown > 99.4 && el > 1200) return finish();
      if (el > 3200) return finish();                            // не держим дольше 3 с
      requestAnimationFrame(tick);
    })();
  }

  /* ---------- заголовки по словам ---------- */
  function split(el) {
    if (el.dataset.split === "done") return;
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(" ")); return; }
            const o = document.createElement("span"); o.className = "w";
            const s = document.createElement("span"); s.textContent = w; s.style.setProperty("--i", i++);
            o.appendChild(s); frag.appendChild(o);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR" && n.tagName !== "svg") walk(n);
      });
    };
    walk(el);
    el.dataset.split = "done";
    el.classList.add("split");
  }
  const SPLIT = ".page-h h1, .craft-txt h2, .film-h h2, .st-h h2, .pi h1, [data-split]";
  const sio = "IntersectionObserver" in window && !reduce
    ? new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); sio.unobserve(en.target); } }), { rootMargin: "0px 0px -6% 0px" })
    : null;
  function splitAll(root = document) {
    if (!sio) return;
    $$(SPLIT, root).forEach((el) => { if (el.dataset.split === "done") return; split(el); sio.observe(el); });
  }
  window.FX = { splitAll };
  splitAll();
  // страница модели и другие блоки рисуются скриптом — заголовки подхватываем по мере появления
  if (sio && "MutationObserver" in window) {
    let q = 0;
    new MutationObserver(() => { cancelAnimationFrame(q); q = requestAnimationFrame(() => splitAll()); }).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- переход карточка → модель ---------- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="tovar.html"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    $$("[style*=view-transition-name]").forEach((x) => { x.style.viewTransitionName = ""; });
    const box = a.closest(".card, .sh-r, .line-tile") || a;
    const img = box.querySelector(".card-img img:not(.alt)") || (a.matches(".card-img") ? a.querySelector("img") : null);
    if (img) img.style.viewTransitionName = "watch-photo";
  }, true);
  addEventListener("pageshow", () => $$("[style*=view-transition-name]").forEach((x) => { x.style.viewTransitionName = ""; }));

  if (reduce) return;

  /* ---------- инерционная прокрутка колесом (мышь/тачпад на компьютере) ---------- */
  if (fine) {
    let target = scrollY, cur = scrollY, run = false;
    const max = () => document.documentElement.scrollHeight - innerHeight;
    const skip = (e) => e.ctrlKey || document.documentElement.style.overflow === "hidden" ||
      e.target.closest(".bot, .srch, .filters, .lb, .v360, select, textarea, [data-native-scroll]") ||
      Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const tick = () => {
      cur += (target - cur) * 0.11;
      if (Math.abs(target - cur) < 0.4) { cur = target; run = false; }
      scrollTo({ top: cur, behavior: "instant" });
      if (run) requestAnimationFrame(tick);
    };
    addEventListener("wheel", (e) => {
      if (skip(e)) return;
      e.preventDefault();
      if (!run) { target = cur = scrollY; }
      const d = e.deltaMode === 1 ? e.deltaY * 36 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
      target = Math.max(0, Math.min(max(), target + d));
      if (!run) { run = true; requestAnimationFrame(tick); }
    }, { passive: false });
    addEventListener("scroll", () => { if (!run) target = cur = scrollY; }, { passive: true });
    // клавиатура, якоря и полоса прокрутки идут обычным путём — инерция просто сбрасывается
    addEventListener("keydown", () => { run = false; }, true);
  }

  /* ---------- курсор с подписью ---------- */
  if (fine) {
    const c = document.createElement("div");
    c.className = "cur"; c.innerHTML = "<i></i><span></span>";
    document.body.appendChild(c);
    document.body.classList.add("has-cur");
    const lab = c.querySelector("span");
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, on = false;
    addEventListener("pointermove", (e) => {
      x = e.clientX; y = e.clientY;
      if (!on) { on = true; rx = x; ry = y; c.classList.add("on"); }
      const t = e.target.closest && e.target.closest("[data-cursor], a, button, label, [role=button], input, select, textarea");
      const txt = t && t.dataset.cursor ? t.dataset.cursor : "";
      c.classList.toggle("hot", !!t && !txt && !t.matches("input, select, textarea"));
      c.classList.toggle("lab", !!txt);
      c.classList.toggle("txt", !!t && t.matches("input, textarea"));
      if (txt && lab.textContent !== txt) lab.textContent = txt;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { on = false; c.classList.remove("on"); });
    addEventListener("pointerdown", () => c.classList.add("down"));
    addEventListener("pointerup", () => c.classList.remove("down"));
    (function loop() {
      rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
      c.style.transform = `translate3d(${rx}px,${ry}px,0)`;
      c.style.setProperty("--dx", `${x - rx}px`); c.style.setProperty("--dy", `${y - ry}px`);
      requestAnimationFrame(loop);
    })();
    // подписи по умолчанию
    const label = () => {
      $$(".card-img:not([data-cursor])").forEach((a) => a.dataset.cursor = "Смотреть");
      $$(".show .stick:not([data-cursor])").forEach((a) => a.dataset.cursor = "Листайте");
      $$(".main-img:not([data-cursor])").forEach((a) => a.dataset.cursor = "Увеличить");
      $$(".line-tile:not([data-cursor])").forEach((a) => a.dataset.cursor = "Открыть");
    };
    label();
    new MutationObserver(label).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- магнитные кнопки ---------- */
  if (fine) {
    let cur = null;
    addEventListener("pointermove", (e) => {
      const b = e.target.closest && e.target.closest(".btn, .icb, .bot-btn, [data-magnet]");
      if (cur && cur !== b) { cur.style.translate = ""; cur = null; }
      if (!b || b.closest(".bot, .srch, .filters")) return;
      const r = b.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const k = b.classList.contains("btn") ? 0.22 : 0.3;
      b.style.translate = `${dx * k}px ${dy * k * 1.2}px`;
      cur = b;
    }, { passive: true });
  }
})();
