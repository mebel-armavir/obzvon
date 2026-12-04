/* Витрина-история на главной: блок закреплён, прокрутка листает модели.
   Часы в центре делают оборот, и на развороте циферблат, безель и браслет перетекают в следующую модель;
   слева и справа вылетают название, описание, цена, характеристики. Модель: styles/3d/watch/watch_shop.glb
   (watch_photo.py --glb: оба безеля и оба браслета). Без WebGL или при «меньше анимаций» — студийные фото. */
const sec = document.getElementById("show");
const S = window.SHOP, P = window.CATALOG.products;
const MODEL = "../../3d/watch/watch_shop.glb";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const NB = " ";
const rub = (n) => n.toLocaleString("ru-RU").replace(/\s/g, NB) + NB + S.currency;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (n) => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* цвет циферблата в 3D и цвет надписей для каждой модели */
const LOOK = {
  grafit: { dial: 0x3b3f45, ink: 0xe6e8ea, word: "Графит" },
  izumrud: { dial: 0x1f6a43, ink: 0xe6e8ea, word: "Изумруд" },
  okean: { dial: 0x234a9a, ink: 0xe6e8ea, word: "Океан" },
  serebro: { dial: 0xdfe2e6, ink: 0x1c1d20, word: "Серебро" },
  shampan: { dial: 0xd9b884, ink: 0x2a2116, word: "Шампань" },
  noch: { dial: 0x151518, ink: 0xe6e8ea, word: "Ночь" }
};
const MODELS = [...P].sort((a, b) => a.rank - b.rank).filter((p) => LOOK[p.slug]);
const NM = MODELS.length, N = NM + 2;           // вступление + модели + финал

/* ---------- разметка ---------- */
const $ = (s) => sec.querySelector(s);
sec.style.setProperty("--len", N * 92 + "vh");
$(".sh-words").innerHTML = MODELS.map((p, i) => `<span class="bw" data-step="${i + 1}">${LOOK[p.slug].word}</span>`).join("");
$(".sh-photos").innerHTML = MODELS.map((p, i) => `<img data-step="${i + 1}" src="img/${p.slug}_coll_s.webp" alt="" decoding="async">`).join("");
$(".sh-panels").innerHTML = MODELS.map((p, i) => `
  <div class="sh-l" data-step="${i + 1}">
    <span class="sh-k">${String(i + 1).padStart(2, "0")} — линия «${esc(p.line)}»${p.isNew ? ' <em>новинка</em>' : ""}</span>
    <h2>${esc(p.name.split(" ")[0])} <br><b>${esc(p.name.split(" ").slice(1).join(" "))}</b></h2>
    <p>${esc(p.short)}</p>
  </div>
  <div class="sh-r" data-step="${i + 1}">
    <div class="sh-price">${rub(p.price)}</div>
    <ul class="sh-spec">
      <li><span>Механизм</span><b>${esc(p.mechanism)}</b></li>
      <li><span>Безель</span><b>${esc(p.bezel)}</b></li>
      <li><span>Браслет</span><b>${esc(p.bracelet)}</b></li>
      <li><span>Корпус</span><b>${esc(p.specs["Диаметр корпуса"])}, сталь</b></li>
    </ul>
    <div class="sh-act"><button class="btn" data-add="${p.id}">В корзину</button><a class="btn ghost" href="tovar.html?id=${p.id}">Подробнее ${ic("arr")}</a></div>
  </div>`).join("");
$(".sh-rail").innerHTML = MODELS.map((p, i) => `<button data-go="${i + 1}" aria-label="${esc(p.name)}"><i style="background:${p.colorHex}"></i><span>${esc(p.name)}</span></button>`).join("");
$(".sh-final").dataset.step = N - 1;
$(".sh-count").innerHTML = `<b>01</b> / ${String(NM).padStart(2, "0")}`;
const stepped = [...sec.querySelectorAll("[data-step]")];
const railB = [...sec.querySelectorAll("[data-go]")];

/* ---------- прокрутка ---------- */
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function progress() {
  const r = sec.getBoundingClientRect(), span = r.height - $(".stick").offsetHeight;
  return span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
}
const qOf = () => progress() * (N - 1);
railB.forEach((b) => b.addEventListener("click", () => {
  const r = sec.getBoundingClientRect(), span = r.height - $(".stick").offsetHeight;
  scrollTo({ top: scrollY + r.top + span * (+b.dataset.go) / (N - 1) + 2, behavior: reduce ? "auto" : "smooth" });
}));
let active = -1;
function setStep(i) {
  if (i === active) return;
  stepped.forEach((el) => { const k = +el.dataset.step; el.classList.toggle("on", k === i); el.classList.toggle("out", k < i); });
  railB.forEach((b) => b.setAttribute("aria-current", +b.dataset.go === i));
  const m = Math.min(NM, Math.max(1, i));
  $(".sh-count b").textContent = String(m).padStart(2, "0");
  sec.dataset.step = i;
  active = i;
}
/* оттенок сцены плавно идёт за моделью */
const hex = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
function tint(q) {
  const m = Math.min(NM - 1, Math.max(0, q - 1)), a = Math.floor(m), t = sm(0.3, 0.7, m - a);
  const A = hex(parseInt(MODELS[a].colorHex.slice(1), 16)), B = hex(parseInt(MODELS[Math.min(NM - 1, a + 1)].colorHex.slice(1), 16));
  sec.style.setProperty("--tint", `rgb(${A.map((v, k) => Math.round(v + (B[k] - v) * t)).join(",")})`);
}

function photosOnly() {
  sec.classList.add("photo");
  if (reduce) { sec.classList.add("static"); return; }
  const f = () => { const q = qOf(); setStep(Math.round(q)); tint(q); requestAnimationFrame(f); };
  f();
}

function hasGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}

async function start3d() {
  sec.classList.add("photo");                    // пока грузится модель — фото, подписи уже листаются
  let loading = true;
  (function pre() { if (!loading) return; const q = qOf(); setStep(Math.round(q)); tint(q); requestAnimationFrame(pre); })();
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");
  const small = Math.min(innerWidth, innerHeight) < 700;
  const cv = $(".sh-3d");
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.6 : 2));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.03).texture;
  const key = new THREE.DirectionalLight(0xfff4e6, 2.6); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(4, 2, -3); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 60);
  const holder = new THREE.Group(); scene.add(holder);
  let W = 1, H = 1;
  function size() {
    W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    camera.position.set(0, 0, innerWidth <= 980 ? 6.9 : 6.6);
  }
  size(); addEventListener("resize", size);

  /* материалы: сталь, сапфир, циферблат «солнечный луч» */
  function sunburst() {
    const Sz = 512, c = document.createElement("canvas"); c.width = c.height = Sz;
    const g = c.getContext("2d"), img = g.createImageData(Sz, Sz), d = img.data;
    const st = new Float32Array(1024); for (let i = 0; i < st.length; i++) st[i] = Math.random();
    for (let k = 0; k < 3; k++) for (let i = 0; i < st.length; i++) st[i] = (st[i] + st[(i + 1) % st.length]) / 2;
    for (let py = 0; py < Sz; py++) for (let px = 0; px < Sz; px++) {
      const x = (px + 0.5) / Sz - 0.5, y = 0.5 - (py + 0.5) / Sz, r = Math.hypot(x, y) || 1e-6;
      const s = st[Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * st.length) % st.length], o = (py * Sz + px) * 4;
      d[o] = (-y / r * 0.5 + 0.5) * 255; d[o + 1] = (x / r * 0.5 + 0.5) * 255; d[o + 2] = (0.65 + 0.35 * s) * 255; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
  }
  function planarUV(geo) {
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 34.5 + 0.5; uv[i * 2 + 1] = -p.getZ(i) / 34.5 + 0.5; }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  const steel = (hex, rough) => new THREE.MeshPhysicalMaterial({ color: hex, metalness: 1, roughness: rough, envMapIntensity: 1.1 });
  const ink = (hex, rough) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
  const M = {
    Steel_Polished: steel(0xdcdee1, 0.07), Steel_Brushed: steel(0xc6c9cd, 0.3), Steel_Brushed_Circular: steel(0xc6c9cd, 0.3),
    Steel_Engraved: steel(0x7d8085, 0.55),
    Sapphire_Glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transparent: true, opacity: 0.08, envMapIntensity: 1.3 }),
    Dial_Slate: new THREE.MeshPhysicalMaterial({ color: LOOK[MODELS[0].slug].dial, metalness: 1, roughness: 0.3, anisotropy: 0.9, anisotropyMap: sunburst(), envMapIntensity: 1 }),
    Print_Ink: ink(0x15171a, 0.5), Print_White: ink(LOOK[MODELS[0].slug].ink, 0.45), Lume: ink(0xeef0ea, 0.35),
    Date_Disc: ink(0xf3f3ef, 0.45), Gasket: ink(0x08090a, 0.7)
  };
  /* группы для перетекания: у каждой свой экземпляр материала, чтобы менять прозрачность отдельно */
  const groups = { fluted: [], smooth: [], jub: [], oys: [] };
  const fadeMats = { fluted: new Map(), smooth: new Map(), jub: new Map(), oys: new Map() };
  const groupOf = (name) => {
    if (/^Bezel_Fluted/.test(name)) return "fluted";
    if (/^Bezel_Smooth/.test(name)) return "smooth";
    if (/^Bracelet_.*_OysterCenter/.test(name)) return "oys";
    if (/^Bracelet_.*(_Small[LR]|_Center)(_|$)/.test(name)) return "jub";
    return null;
  };
  const g = await new GLTFLoader().loadAsync(MODEL);
  const root = g.scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const nm = o.material && o.material.name;
    if (nm === "Dial_Slate") planarUV(o.geometry);
    let mat = M[nm] || o.material;
    let n = o, grp = null;
    while (n && !grp) { grp = groupOf(n.name || ""); n = n.parent; }
    if (grp) {
      if (!fadeMats[grp].has(mat)) { const c = mat.clone(); c.transparent = true; fadeMats[grp].set(mat, c); }
      mat = fadeMats[grp].get(mat);
      groups[grp].push(o);
    }
    o.material = mat;
  });
  root.rotation.x = Math.PI / 2;
  root.scale.setScalar(25);
  holder.add(root);
  const f = (n) => root.getObjectByName(n);
  const hands = { h: f("Hand_Hour"), m: f("Hand_Minute"), s: f("Hand_Second") };
  const cw = f("Hand_Second_Counterweight");
  if (cw && hands.s) { const piv = new THREE.Group(); cw.parent.add(piv); piv.attach(cw); hands.cw = piv; hands.s0 = hands.s.rotation.y; }
  const cA = new THREE.Color(), cB = new THREE.Color();
  const fade = (grp, a) => {
    for (const m of fadeMats[grp].values()) { m.opacity = a; m.depthWrite = a > 0.98; }
    for (const o of groups[grp]) o.visible = a > 0.01;
  };
  sec.classList.add("has3d");

  let vis = true, mx = 0, my = 0, sx = 0, sy = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { const was = vis; vis = es[0].isIntersecting; if (vis && !was) loop(); }).observe(sec);

  function setTime() {
    if (!hands.h) return;
    const d = new Date(), s = d.getSeconds() + Math.floor(d.getMilliseconds() / 125) / 8, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    const R = (deg) => -THREE.MathUtils.degToRad(deg);
    hands.h.rotation.set(0, R(h * 30), 0); hands.m.rotation.set(0, R(m * 6), 0); hands.s.rotation.set(0, R(s * 6), 0);
    if (hands.cw) hands.cw.rotation.set(0, R(s * 6) - hands.s0, 0);
  }
  function loop() {
    if (!vis) return;
    const q = qOf();
    setStep(Math.round(q)); tint(q);
    // модель: a → b, t — ход перехода (часы разворачиваются, на развороте всё перетекает)
    const m = Math.min(NM - 1, Math.max(0, q - 1)), a = Math.floor(m), b = Math.min(NM - 1, a + 1), t = sm(0.15, 0.85, m - a);
    const A = MODELS[a], B = MODELS[b], LA = LOOK[A.slug], LB = LOOK[B.slug], mix = sm(0.35, 0.65, t);
    M.Dial_Slate.color.copy(cA.setHex(LA.dial)).lerp(cB.setHex(LB.dial), mix);
    M.Print_White.color.copy(cA.setHex(LA.ink)).lerp(cB.setHex(LB.ink), mix);
    const fl = (A.bezel === "Рифлёный" ? 1 : 0) * (1 - mix) + (B.bezel === "Рифлёный" ? 1 : 0) * mix;
    const ju = (A.bracelet === "Юбилей" ? 1 : 0) * (1 - mix) + (B.bracelet === "Юбилей" ? 1 : 0) * mix;
    fade("fluted", fl); fade("smooth", 1 - fl); fade("jub", ju); fade("oys", 1 - ju);
    // поза: вступление — крупно по центру; модели — оборот на каждом переходе; финал — отъезд
    const intro = 1 - sm(0.2, 1, q), fin = sm(N - 2.2, N - 1, q);
    const portrait = innerWidth <= 980;
    let ry = 0.42 + (a + t) * Math.PI * 2 - intro * 0.9 + fin * 0.3;
    let rx = -0.24 + Math.sin(t * Math.PI) * 0.18 - intro * 0.1;
    let s = (1 - Math.sin(t * Math.PI) * 0.14) * (1 + intro * 0.12) * (1 - fin * 0.32) * (portrait ? 0.92 : 1);
    sx += (mx - sx) * 0.05; sy += (my - sy) * 0.05;
    holder.rotation.set(rx + sy * 0.1, ry + sx * 0.25, 0.04);
    holder.scale.setScalar(s);
    holder.position.set(portrait ? 0 : (intro * 0.9 - fin * 0), (portrait ? 0.1 : 0) + Math.sin(performance.now() / 1400) * 0.012 + fin * (portrait ? 0.12 : 0.42), 0);
    setTime();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loading = false;
  sec.classList.remove("photo");
  loop();
}

if (sec) {
  setStep(0);
  if (reduce || !hasGL()) photosOnly();
  else start3d().catch(() => photosOnly());
}
