/* «Один оборот»: на главной блок закреплён, прокрутка поворачивает часы на 360°.
   Это не 3D в браузере, а 72 кадра настоящего студийного рендера (Blender, Cycles) — как съёмка на поворотном столе.
   Кадры: img/turn/grafit_000…071.webp (watch_photo.py --views turn). Подписи вылетают по ходу оборота. */
(() => {
  const sec = document.getElementById("film");
  if (!sec) return;
  const F = 72, SLUG = sec.dataset.slug || "grafit";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cv = sec.querySelector(".film-cv"), g = cv.getContext("2d");
  const deg = sec.querySelector(".film-deg b"), bar = sec.querySelector(".film-bar i");
  const caps = [...sec.querySelectorAll("[data-at]")];
  const frames = new Array(F);
  let W = 0, H = 0, want = 0, shown = -1, drawn = false;
  let vis = false;
  const src = (i) => `img/turn/${SLUG}_${String(i).padStart(3, "0")}.webp`;

  // порядок загрузки: сначала каждый 8-й кадр (оборот уже читается), потом остальные
  const order = [];
  for (const step of [8, 4, 2, 1]) for (let i = 0; i < F; i += step) if (!order.includes(i)) order.push(i);
  let started = false;
  function load() {
    if (started) return; started = true;
    let k = 0;
    const next = () => {
      if (k >= order.length) return;
      const i = order[k++], im = new Image();
      im.decoding = "async";
      im.onload = () => { frames[i] = im; if (i === want || !drawn) draw(true); next(); };
      im.onerror = next;
      im.src = src(i);
    };
    for (let p = 0; p < 4; p++) next();       // 4 потока
  }
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { if (es[0].isIntersecting) load(); }, { rootMargin: "120% 0px" }).observe(sec);
  else load();

  function size() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.round(r.width * dpr); H = Math.round(r.height * dpr);
    cv.width = W; cv.height = H; shown = -1; draw(true);
  }
  function nearest(i) {
    for (let d = 0; d < F; d++) {
      if (frames[(i + d) % F]) return (i + d) % F;
      if (frames[(i - d + F) % F]) return (i - d + F) % F;
    }
    return -1;
  }
  function draw(force) {
    const i = nearest(want);
    if (i < 0 || (i === shown && !force)) return;
    const im = frames[i], s = Math.min(W / im.width, H / im.height);
    const w = im.width * s, h = im.height * s;
    g.clearRect(0, 0, W, H);
    g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
    shown = i; drawn = true;
  }
  addEventListener("resize", size);
  size();

  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function progress() {
    const r = sec.getBoundingClientRect(), span = r.height - innerHeight;
    return span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
  }
  let last = -1;
  function frame() {
    const p = progress();
    if (p !== last) {
      last = p;
      // оборот занимает 8–92 % пути; первый кадр — тот же ракурс, что и последний
      const t = sm(0.06, 0.94, p);
      want = Math.round(t * (F - 1));
      draw(false);
      if (deg) deg.textContent = String(Math.round(t * 360)).padStart(3, "0");
      if (bar) bar.style.transform = `scaleX(${t})`;
      caps.forEach((c) => {
        const [a, b] = c.dataset.at.split("-").map(Number);
        c.classList.toggle("on", p >= a && p < b);
        c.classList.toggle("out", p >= b);
      });
      sec.style.setProperty("--p", p.toFixed(4));
    }
    if (vis) requestAnimationFrame(frame);
  }
  if (reduce) { sec.classList.add("static"); load(); want = F - 1; caps.forEach((c) => c.classList.add("on")); return; }
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { const was = vis; vis = es[0].isIntersecting; if (vis && !was) requestAnimationFrame(frame); }).observe(sec);
  else { vis = true; frame(); }
})();
