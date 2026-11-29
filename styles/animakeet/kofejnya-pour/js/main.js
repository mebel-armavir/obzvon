/* «Корица»: вступительная 3D-сцена (чашка → наклон → объёмная струя → капли → лужа) и 3D-карусель меню.
 * Three.js — сцена, GSAP — таймлайн вступления, ScrollTrigger — камера привязана к прокрутке,
 * ScrollToPlugin — автопрокрутка вслед за кофе (её прерывает любое действие пользователя).
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Stream, Drops, Pool, CupLiquid } from "./fluid.js";
import { Carousel } from "./carousel.js";
import { DRINKS } from "./drinks.js";
import { Props } from "./props.js";
import { Stage } from "./stage.js";
import { PALETTES } from "./palettes.js";
import { Mirror, Steam, puddleMaterial, NO_MIRROR } from "./puddle.js";

const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger, window.ScrollToPlugin);
gsap.ticker.lagSmoothing(0);          // сценарий вступления идёт строго по секундам
const $ = s => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------- уровень качества ----------------
 * Раньше телефоны считались «слабыми» по числу ядер (Safari на iPhone всегда сообщает мало ядер),
 * и сайт рисовал 3D в разрешении 1.25 вместо 3 и БЕЗ сглаживания — отсюда «лесенки» по краям.
 * Теперь сглаживание (MSAA) включено всегда, а чёткость подстраивается по реальной частоте кадров
 * (адаптивное разрешение): быстрое устройство получает максимум, медленное — плавно снижает, но не ниже порога. */
const params = new URLSearchParams(location.search);
const mobile = matchMedia("(pointer: coarse)").matches;
const LOW = params.has("lite") || (navigator.deviceMemory || 8) <= 2;
const DPR = devicePixelRatio || 1;
const RES = mobile ? { max: Math.min(DPR, 2.6), min: Math.min(DPR, 1.6) }
                   : { max: DPR >= 1.5 ? Math.min(DPR, 2) : 1.5, min: Math.min(DPR, 1) };   // на обычном мониторе — суперсэмплинг ×1.5
const Q = LOW ? { streamNodes: 170, radial: 12, drops: 60, poolRings: 28, poolSeg: 140, shadows: false, shadowMap: 1024 }
     : mobile ? { streamNodes: 220, radial: 14, drops: 110, poolRings: 34, poolSeg: 180, shadows: true, shadowMap: 1024 }
              : { streamNodes: 280, radial: 18, drops: 180, poolRings: 44, poolSeg: 240, shadows: true, shadowMap: 2048 };

/* ---------------- рендер ---------------- */
const canvas = $("#scene");
const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", stencil: false });
let dpr = LOW ? RES.min : RES.max;
const view = { w: 0, h: 0 };
let mirror = null;
function resize(force) {           // размер по самому canvas (100lvh): адресная строка iOS не пересоздаёт буферы
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  if (!force && w === view.w && h === view.h) return false;
  view.w = w; view.h = h; R.setPixelRatio(dpr); R.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  mirror && mirror.resize();
  return true;
}
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
R.localClippingEnabled = true;
R.shadowMap.enabled = Q.shadows; R.shadowMap.type = THREE.PCFSoftShadowMap;
const ANISO = Math.min(8, R.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, .05, 60);
resize(true);

// свет: тёплый ключ сверху-слева (тени), контровой сзади, мягкое заполнение
const hemi = new THREE.HemisphereLight(0xffe2c0, 0x1a0f08, .12); scene.add(hemi);
const key = new THREE.SpotLight(0xffd8a8, 240, 30, .55, .6, 1.6); key.position.set(-3.5, 9, 5); key.target.position.set(.6, 0, 0);
key.castShadow = Q.shadows; key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap); key.shadow.bias = -.0004; key.shadow.radius = 6;
scene.add(key, key.target);
const cupLight = new THREE.DirectionalLight(0xfff0de, 2.2); cupLight.position.set(-2, 8, 6); cupLight.target.position.set(1.55, 5.4, 0); scene.add(cupLight, cupLight.target);
const rim = new THREE.DirectionalLight(0xffa955, 3.2); rim.position.set(4, 6, -6); scene.add(rim);
const rim2 = new THREE.DirectionalLight(0xffb873, 1.6); rim2.position.set(-5, 3, -5); scene.add(rim2);
const accentLight = new THREE.PointLight(0xc0773a, 6, 8, 2); accentLight.position.set(.6, 1.6, 1.6); scene.add(accentLight);

// сцена-«стол»: тёмная полированная поверхность, уходящая в темноту (в ней отражается золотой свет)
// пол не обрывается краем, а плавно растворяется в фоне студии (радиальная прозрачность)
function floorFade() {
  const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d");
  const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
  g.addColorStop(0, "#fff"); g.addColorStop(.3, "#fff"); g.addColorStop(.62, "rgba(255,255,255,.55)"); g.addColorStop(.86, "rgba(255,255,255,.12)"); g.addColorStop(1, "#000");
  x.fillStyle = "#000"; x.fillRect(0, 0, 512, 512); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.anisotropy = ANISO; return t;
}
const floorMat = new THREE.MeshPhysicalMaterial({ color: 0x1c110a, roughness: .42, specularIntensity: .45, clearcoat: .4, clearcoatRoughness: .35,
  alphaMap: floorFade(), transparent: true, depthWrite: false });
const floor = new THREE.Mesh(new THREE.CircleGeometry(13, 160), floorMat);
floor.rotation.x = -Math.PI / 2; floor.position.x = .7; floor.receiveShadow = true; floor.renderOrder = -10; floor.layers.set(NO_MIRROR); scene.add(floor);
camera.layers.enable(NO_MIRROR);

// зеркальное отражение для лужи: на телефоне в половинном разрешении, на мониторе — чуть выше
mirror = new Mirror(R, { scale: LOW ? .35 : mobile ? .45 : .55 }); mirror.y = .028; mirror.resize();
const PUDDLE_R = mobile ? .88 : 1.2;                            // радиус лужи под напитком (раньше растекалась на весь экран)
const steam = new Steam(scene, { count: LOW ? 3 : 5, octaves: mobile ? 3 : 4 });

// фон, туман, отражения и свет в палитре текущего напитка (palettes.js)
const stage = new Stage(R, scene, { floorMat, rims: [rim, rim2], hemi, palette: PALETTES.intro });
const paletteOf = d => PALETTES[d.id] || PALETTES.intro;

/* ---------------- модели ---------------- */
const loader = new GLTFLoader(), cache = new Map(), texLoader = new THREE.TextureLoader();
const glassCache = {};               // один материал стекла на всю сцену (меньше переключений шейдеров)
const glassMat = (ice = false) => glassCache[ice] || (glassCache[ice] = new THREE.MeshPhysicalMaterial({ color: ice ? 0xf4f9ff : 0xffffff, metalness: 0, roughness: ice ? .06 : .02,
  transmission: 1, thickness: ice ? .012 : .005, ior: ice ? 1.31 : 1.5, specularIntensity: 1, envMapIntensity: 1.2,
  attenuationColor: new THREE.Color(1, .96, .9), attenuationDistance: .3 }));
// Запечённые модели: свет, тени и цветокоррекция Blender уже в текстуре (emissive, без повторной цветокоррекции),
// живые только блики (specular) и стекло/лёд с преломлением.
function prepare(root, shadowUrl) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material, ud = o.userData;
    if (ud.baked) {
      // анизотропная фильтрация: боковые стенки стакана видны под острым углом — без неё запечённая текстура «мылится»
      if (m.map) { m.map.anisotropy = ANISO; m.map.generateMipmaps = true; m.map.minFilter = THREE.LinearMipmapLinearFilter; m.map.magFilter = THREE.LinearFilter; }
      o.castShadow = false; o.receiveShadow = false;   // тени уже запечены в текстуру и <id>_shadow.png
      const inside = /liquid/.test(o.name), cream = /cream|foam|crema/.test(o.name);
      o.material = new THREE.MeshPhysicalMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: m.map, emissiveIntensity: 1 / (ud.bake_gain || 1),
        roughness: cream ? .45 : .22, specularIntensity: inside ? 0 : cream ? .3 : .55, clearcoat: inside || cream ? 0 : .6, clearcoatRoughness: .12,
        envMapIntensity: .9, toneMapped: false });
    } else if (m && m.transmission > 0) {
      o.material = glassMat(/ice/i.test(o.name)); o.castShadow = false; o.receiveShadow = false;
    }
  });
  if (shadowUrl) {
    const t = texLoader.load(shadowUrl); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
    const box = new THREE.Box3().setFromObject(root);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(.36, .36), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .85, depthWrite: false, toneMapped: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = box.min.y + .0004; sh.userData.shadow = true; sh.renderOrder = -1; sh.layers.set(NO_MIRROR);
    root.add(sh);
  }
}
function loadModel(url, shadowUrl) {
  if (!cache.has(url)) cache.set(url, new Promise((res, rej) => loader.load(url, g => {
    prepare(g.scene, shadowUrl);
    // шейдеры компилируем заранее (параллельно), чтобы первое появление напитка не дёргало кадр
    if (R.extensions.has("KHR_parallel_shader_compile")) R.compileAsync(g.scene, camera, scene).catch(() => {}).then(() => res(g.scene));
    else { R.compile(g.scene, camera, scene); res(g.scene); }
  }, undefined, rej)));
  return cache.get(url).then(m => m.clone(true));
}
// Память GPU: текстуры держим только у ближайших напитков. dispose() освобождает видеопамять,
// а картинка остаётся в JS — warm() заранее загружает её обратно, до того как напиток понадобится.
function texturesOf(root) {
  const s = new Set();
  root.traverse(o => { if (o.isMesh) ["map", "emissiveMap", "normalMap", "roughnessMap"].forEach(k => o.material[k] && s.add(o.material[k])); });
  return s;
}
const gpu = {
  warm(root) { if (root.userData.resident) return; root.userData.resident = true; texturesOf(root).forEach(t => t.image && R.initTexture(t)); },
  release(root) { if (root.userData.resident === false) return; root.userData.resident = false; texturesOf(root).forEach(t => t.dispose()); },
};

/* ---------------- вступление ---------------- */
const CUP_POS = new THREE.Vector3(1.55, 5.35, 0), CUP_S = 10;
const cup = new THREE.Group(); cup.position.copy(CUP_POS); scene.add(cup);
// внутренний радиус чашки (как в Blender: rb=.029, rt=.047, H=.072, belly=.009, стенка .0032, ножка .004)
const rIn = y => { const t = Math.min(1, Math.max(0, (y - .004) / (.072 - .004))); return .029 + (.047 - .029) * t + .009 * Math.sin(Math.PI * t) * (1 - t * .35) - .0032; };
let liquid = null, stream = null, drops = null, pool = null, cupModel = null;
const flowScale = { v: 1 }, tilt = { v: 0 }, camPush = { v: 1 };
let introDone = false, pourStarted = false;

const intro = $("#intro"), menuEl = $("#menu");
const introEnd = () => intro.offsetTop + intro.offsetHeight - innerHeight;

// путь камеры по прогрессу прокрутки вступления
const camPos = new THREE.CatmullRomCurve3([new THREE.Vector3(.35, 6.75, 4.7), new THREE.Vector3(.3, 4.9, 5.6), new THREE.Vector3(.4, 2.9, 6.3), new THREE.Vector3(.7, 1.85, 5.5)]);
const camTgt = new THREE.CatmullRomCurve3([new THREE.Vector3(.75, 5.2, 0), new THREE.Vector3(.75, 3.7, 0), new THREE.Vector3(.7, 1.7, 0), new THREE.Vector3(.7, .62, 0)]);
const scrollState = { p: 0 };
ScrollTrigger.create({ trigger: intro, start: "top top", end: "bottom bottom", scrub: .6, onUpdate: s => { scrollState.p = s.progress; } });

// текст первого экрана уезжает вверх и растворяется при прокрутке
gsap.to(".hero .copy", { opacity: 0, y: -90, ease: "none", scrollTrigger: { trigger: intro, start: "top top", end: "+=55%", scrub: true } });
// story-блоки проявляются по мере прокрутки
gsap.utils.toArray(".story").forEach(el => gsap.fromTo(el, { opacity: 0, y: 50 }, { opacity: 1, y: 0, ease: "power2.out",
  scrollTrigger: { trigger: el, start: "top 80%", end: "top 45%", scrub: true } }));

let autoTween = null;
function stopAuto() { if (autoTween) { autoTween.kill(); autoTween = null; } }
addEventListener("wheel", stopAuto, { passive: true }); addEventListener("touchstart", stopAuto, { passive: true });
addEventListener("keydown", e => { if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Space", "Home", "End"].includes(e.code)) stopAuto(); });

function buildFluid() {
  liquid = new CupLiquid(scene, rIn, .072, .072 * .84);
  stream = new Stream(scene, Q);
  drops = new Drops(scene, Q, stream.mat);
  pool = new Pool(scene, Q, stream.normal.clone());
  pool.mesh.layers.set(NO_MIRROR);                               // лужа не отражается сама в себе
  pool.maxVolume = Math.PI * .03 * PUDDLE_R * PUDDLE_R;
  stage.puddle = puddleMaterial(pool.mat, mirror); stage.steamU = steam.uniforms; stage.apply();
}

function startIntro() {
  const tl = gsap.timeline({ defaults: { ease: "power2.inOut" } });
  // 0–1 с: появление, камера приближается, чашка почти неподвижна
  tl.to("#veil", { opacity: 0, duration: 1.1, ease: "power1.out" }, 0)
    .from(".hero .reveal", { y: 40, opacity: 0, duration: 1.1, stagger: .12, ease: "power3.out" }, .2)
    .to(camPush, { v: 0, duration: 1.6, ease: "power2.out" }, 0)
  // 1–2 с: медленный наклон, кофе подходит к краю (уровень и поверхность считаются физически)
    .to(tilt, { v: 1.32, duration: 2.3, ease: "power1.inOut" }, 1.0)
  // ~2 с: страница начинает ехать вниз вслед за потоком (медленнее, чем течёт кофе)
    .add(() => { autoTween = gsap.to(window, { scrollTo: { y: menuEl.offsetTop, autoKill: true }, duration: 4.6, ease: "power1.inOut" }); }, 2.0)
  // 4–5 с: налив заканчивается, чашка плавно уходит из кадра
    .to(flowScale, { v: 0, duration: .5, ease: "power1.in" }, 4.4)
    .to(tilt, { v: 1.62, duration: 1.2 }, 4.4)
    .to(cup.position, { x: CUP_POS.x + 2.4, y: CUP_POS.y + 1.6, duration: 1.4, ease: "power2.in" }, 4.7)
    .add(finishIntro, 5.4);
  const pause = new URLSearchParams(location.search).get("pause");   // для проверки: ?pause=2.6 — остановить заставку на 2,6 с
  if (pause) tl.seek(+pause).pause();
}
function finishIntro() {
  if (introDone) return; introDone = true;
  const c0 = pool && pool.active ? pool.center : new THREE.Vector3(.7, 0, 0);
  carousel.start(c0);
  steam.place(new THREE.Vector3(c0.x, 0, c0.z), PUDDLE_R);
  // зёрна и корица — только вокруг и позади напитка, не над текстом и не на соседних напитках
  const wideScr = view.w / view.h > 1;
  const avoid = [{ p: new THREE.Vector3(c0.x, .7, c0.z), r: wideScr ? 1.05 : 1.25 }, { p: new THREE.Vector3(c0.x + (wideScr ? 2.2 : 1.45), .6, c0.z + (wideScr ? -1.35 : -1.6)), r: .85 },
                 { p: new THREE.Vector3(c0.x - (wideScr ? 1.54 : 1.45), .6, c0.z + (wideScr ? -3.24 : -1.6)), r: .85 }];
  if (wideScr) menuProps.scatter(new THREE.Vector3(c0.x + .9, 1.3, c0.z - 1.1), 1.9, .7, .8, .2, avoid);
  else menuProps.scatter(new THREE.Vector3(c0.x, .95, c0.z - 2.1), 1.5, .35, .45, .3, avoid);   // за напитком, ниже шапки
  menuProps.group.visible = true;
  menuProps.group.scale.setScalar(.001); gsap.to(menuProps.group.scale, { x: 1, y: 1, z: 1, duration: 1.6, delay: .4, ease: "expo.out" });
  gsap.to(".menu-ui", { opacity: 1, duration: 1, delay: .3 });
  $("#skip").classList.add("hide");
}
$("#skip").onclick = () => {          // пропустить: мгновенно ставим финальное состояние и едем к меню
  stopAuto(); gsap.globalTimeline.getChildren().forEach(t => t !== autoTween && t.progress && t.progress(1));
  flowScale.v = 0; tilt.v = 1.62; cup.visible = false;
  if (pool) { pool.start(new THREE.Vector3(.7, 0, 0)); pool.volume = pool.maxVolume; }
  if (stream) stream.nodes.length = 0;
  gsap.to(window, { scrollTo: menuEl.offsetTop, duration: 1.2, ease: "power2.inOut" });
  finishIntro();
};

/* ---------------- карусель ---------------- */
const dotsEl = $("#dots");
DRINKS.forEach((d, i) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", d.name);
  b.onclick = () => { const n = DRINKS.length, k = ((i - carousel.index) % n + n) % n; if (k) carousel.go(k <= n / 2 ? 1 : -1); }; dotsEl.appendChild(b); });
const info = { key: $("#d-key"), name: $("#d-name"), desc: $("#d-desc"), price: $("#d-price"), meta: $("#d-meta"), comp: $("#d-comp"), vol: $("#d-vol"), count: $("#d-count"),
  hit: $("#d-hit"), dots: dotsEl, feats: $("#d-feats") };
const carousel = new Carousel({ scene, camera, loadModel, drinks: DRINKS, el: menuEl, info, gpu,
  keep: 2,                                                   // сколько соседей держать в видеопамяти с каждой стороны
  // смена напитка: фон, свет и отражения перетекают в его палитру синхронно с вылетом модели
  onTransition: (d, { duration, delay }) => {
    stage.setPalette(paletteOf(d), { duration, delay });
    const c = new THREE.Color(d.accent); gsap.to(accentLight.color, { r: c.r, g: c.g, b: c.b, duration, delay, ease: "power2.inOut" });
  },
  onSettled: i => {                                          // после перехода готовим отражения соседей, пока ничего не движется
    const n = DRINKS.length; setTimeout(() => { stage.prewarm(paletteOf(DRINKS[(i + 1) % n])); stage.prewarm(paletteOf(DRINKS[(i - 1 + n) % n])); }, 120);
  },
  onTheme: d => document.documentElement.style.setProperty("--accent", d.accent) });
$("#next").onclick = () => carousel.go(1); $("#prev").onclick = () => carousel.go(-1);
/* ---------------- корзина ---------------- */
const cart = new Map();   // id → количество
const cupSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/></svg>`;
function renderCart() {
  const list = $("#cartList"); let sum = 0, cnt = 0;
  list.innerHTML = "";
  cart.forEach((q, id) => {
    const d = DRINKS.find(x => x.id === id); sum += d.price * q; cnt += q;
    const li = document.createElement("li");
    li.innerHTML = `<span class="thumb" style="--c:${d.accent}">${cupSvg}</span><span><span class="nm">${d.name}</span><br><span class="pr">${d.price} ₽</span></span>
      <span class="qty"><button type="button" data-a="-" aria-label="Меньше">−</button><span>${q}</span><button type="button" data-a="+" aria-label="Больше">+</button></span>
      <button type="button" class="del" data-a="x" aria-label="Удалить">🗑</button>`;
    li.onclick = e => { const a = e.target.closest("button")?.dataset.a; if (!a) return;
      const v = a === "+" ? q + 1 : a === "-" ? q - 1 : 0; v > 0 ? cart.set(id, v) : cart.delete(id); renderCart(); };
    list.appendChild(li);
  });
  if (!cart.size) list.innerHTML = `<li class="empty" style="display:block">Корзина пуста. Выберите напиток в меню.</li>`;
  $("#cartTotal").textContent = `${sum.toLocaleString("ru-RU")} ₽`;
  const c = $("#cartCnt"); c.textContent = cnt || ""; c.classList.add("bump"); setTimeout(() => c.classList.remove("bump"), 300);
  $("#checkout").disabled = !cart.size;
}
function openCart(v) { $("#cart").classList.toggle("open", v); $("#cartShade").classList.toggle("open", v); $("#cart").setAttribute("aria-hidden", String(!v)); }
$("#cartBtn").onclick = () => openCart(true); $("#cartClose").onclick = () => openCart(false); $("#cartShade").onclick = () => openCart(false);
addEventListener("keydown", e => { if (e.key === "Escape") openCart(false); });
$("#checkout").onclick = () => { cart.clear(); renderCart(); openCart(false); toast("Это демо: заказ не отправляется. Спасибо!"); };
$("#order").onclick = () => {
  const d = DRINKS[carousel.index]; cart.set(d.id, (cart.get(d.id) || 0) + 1); renderCart();
  toast(`${d.name} в корзине · ${d.price} ₽`);
  const h = carousel.current(); if (h && h.userData.spin) gsap.fromTo(h.userData.spin.scale, { x: 1.12, y: 1.12, z: 1.12 }, { x: 1, y: 1, z: 1, duration: .8, ease: "elastic.out(1,.5)" });
};
renderCart();
$("#toMenu").onclick = e => { e.preventDefault(); if (!introDone) $("#skip").click(); else gsap.to(window, { scrollTo: menuEl.offsetTop, duration: 1.2, ease: "power2.inOut" }); };

/* ---------------- 3D-зёрна и корица ---------------- */
const introProps = new Props(scene, { beans: LOW ? 8 : 14, sticks: 2 });
introProps.scatter(CUP_POS.clone().add(new THREE.Vector3(.5, -.5, -.6)), 2.3, 1.7, 1.2, .3, [{ p: CUP_POS, r: 1.35 }]);
const menuProps = new Props(scene, { beans: LOW ? 5 : mobile ? 6 : 8, sticks: mobile ? 1 : 2, shadows: false, size: mobile ? .72 : .8 });   // парящие детали меню без тени: тёмные пятна на луже отвлекали от напитка
menuProps.group.visible = false;
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 1800); }

/* ---------------- кадр ---------------- */
const clock = new THREE.Clock();
const P = new THREE.Vector3(), T = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), FOCUS = new THREE.Vector3();
let simAcc = 0, simT = 0, fluidDone = false;
// после вступления жидкость больше не нужна: убираем струю, капли и чашку из сцены и освобождаем видеопамять
function retireFluid() {
  fluidDone = true;
  [stream.mesh, stream.capA, stream.capB, drops.mesh, liquid.mesh].forEach(m => { m.removeFromParent(); m.geometry.dispose(); });
  stream.mat.dispose(); stream.normal.dispose(); liquid.mat.map && liquid.mat.map.dispose(); liquid.mat.dispose();
  if (cupModel) { cup.removeFromParent(); cupModel.traverse(o => o.isMesh && o.geometry.dispose()); }
  pool.live = false;                       // лужа застывает: геометрию больше не пересчитываем каждый кадр
}

/* адаптивное разрешение: держим плавные 60 кадров, жертвуя пикселями только при реальной нехватке скорости */
const perf = { acc: 0, n: 0, last: 0, cool: 0, ceil: RES.max, fps: 60 };
function adapt(realDt, now) {
  if (document.hidden || realDt > .2) return;
  perf.acc += realDt; perf.n++;
  if (perf.acc < 1.2) return;
  const avg = perf.acc / perf.n; perf.fps = 1 / avg; perf.acc = 0; perf.n = 0;
  if (now < perf.cool || carousel.busy) return;                        // не меняем буферы во время перехода
  if (avg > 1 / 45 && dpr > RES.min + .01) {                           // медленно: снижаем на шаг
    perf.ceil = dpr - .1; dpr = Math.max(RES.min, dpr - (avg > 1 / 30 ? .4 : .2)); resize(true); perf.cool = now + 2.5;
  } else if (avg < 1 / 57 && dpr < Math.min(perf.ceil, RES.max) - .01) {  // запас есть: осторожно повышаем
    dpr = Math.min(perf.ceil, RES.max, dpr + .1); resize(true); perf.cool = now + 4;
  }
}

let visible = true;
const hideGlass = () => { for (const k in glassCache) glassCache[k].visible = false; };
const showGlass = () => { for (const k in glassCache) glassCache[k].visible = true; };
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(clock.getDelta(), .25), dt = Math.min(realDt, 1 / 30), t = clock.elapsedTime;
  adapt(realDt, t);
  // меню прокручено далеко вниз (о нас, контакты): сцена закрыта блоками — не рисуем
  visible = !introDone || scrollY < menuEl.offsetTop + menuEl.offsetHeight * 1.15;
  if (!visible) return;
  // камера по прогрессу прокрутки, плюс наезд в начале и приближение к выбранному напитку
  const p = scrollState.p, aspect = view.w / view.h;
  camPos.getPoint(p, P); camTgt.getPoint(p, T);
  P.z += camPush.v * 1.1; P.y += camPush.v * .25;
  FOCUS.copy(T);
  if (introDone) {
    const c = carousel.center, z = carousel.zoom.v;
    const shift = (aspect > 1 ? -.95 : 0);                               // на широком экране напиток правее центра, слева текст
    T.x += (c.x - .7 + shift) * Math.min(1, p * 1.2); P.x += (c.x - .7 + shift) * Math.min(1, p * 1.2);
    if (aspect < 1) { const k = Math.min(1, p * 1.2); T.y -= .74 * k; P.z += .55 * k; P.y += .12 * k; }   // телефон: напиток крупнее и выше текста
    P.lerp(V1.set(c.x, 1.25, c.z + 3.3), z * .75); T.lerp(V2.set(c.x, .62, c.z), z);
    FOCUS.set(c.x, .62, c.z).lerp(T, 1 - Math.min(1, p * 1.2));
  }
  camera.position.copy(P); camera.lookAt(T);

  if (!fluidDone && cupModel && liquid) {
    cup.rotation.z = tilt.v;
    simAcc += realDt;
    let steps = 0;
    while (simAcc >= 1 / 60 && steps < 6) { simAcc -= 1 / 60; steps++; simT += 1 / 60; simulate(1 / 60, simT); }
    if (steps >= 6) simAcc = 0;                                          // после долгого кадра не «догоняем» симуляцию лавиной шагов
    stream.build(simT);
    if (introDone && stream.nodes.length < 3 && !drops.list.length && flowScale.v === 0) retireFluid();
  }
  if (pool) pool.update(simT += fluidDone ? realDt : 0, realDt, 0);
  carousel.update(dt, t);
  if (!introDone || p < .98) introProps.update(dt, t);
  if (menuProps.group.visible) menuProps.update(dt, t);
  stage.update(camera, FOCUS, aspect);
  steam.update(t, camera);
  // отражение в луже: только когда она видна; стекло с преломлением в отражении скрываем (иначе ещё один дорогой проход)
  if (pool && pool.active) {
    if (stage.puddle) stage.puddle.uTexel.value.set(1.5 / mirror.rt.width, 1.5 / mirror.rt.height);
    mirror.render(scene, camera, hideGlass, showGlass);
  }
  R.render(scene, camera);
}
function simulate(dt, t) {
  {
    const o = liquid.update(cupModel, dt);
    const flow = o.flow * flowScale.v;
    if (flow > 0 && !pourStarted) pourStarted = true;
    // скорость вылета: вдоль кромки наружу + немного вниз; масштаб мира (чашка ×13)
    const v0 = o.vel.multiplyScalar(1.15);
    stream.emit(dt, o.lip, v0, flow);
    stream.update(dt, t, 0.02, n => {                         // узел долетел до пола
      if (!pool.active) pool.start(n.p);
      pool.add(n.w * .0021);
      if (Math.random() < .5) for (let k = 0; k < 2; k++) {   // корона брызг в месте падения
        const a = Math.random() * 6.28, sp = .6 + Math.random() * 1.1;
        drops.spawn(n.p.clone().setY(.05), new THREE.Vector3(Math.cos(a) * sp, 1 + Math.random() * 1.6, Math.sin(a) * sp), .009 + Math.random() * .012);
      }
      if (Math.random() < .12) pool.wave(n.p.x, n.p.z, .01, t);
    });
    // капли отрываются от потока
    if (stream.nodes.length > 10 && Math.random() < flow * dt * 22) {
      const n = stream.randomNode(), side = new THREE.Vector3(Math.random() - .5, Math.random() * .3, Math.random() - .5).multiplyScalar(.9);
      drops.spawn(n.p, n.v.clone().add(side), .014 + Math.random() * .022);
    }
    drops.update(dt, 0.03, d => {
      if (pool.active && d.p.distanceTo(pool.center) < pool.R * 1.1) { pool.wave(d.p.x, d.p.z, d.r * .35, t); pool.add(d.r * .002); }
    });
    pool.grow(dt);
  }
}

let rsT = 0, lastW = innerWidth;
addEventListener("resize", () => {          // с задержкой: при вращении/адресной строке не пересоздаём буферы десятки раз
  clearTimeout(rsT);
  rsT = setTimeout(() => { resize(); if (innerWidth !== lastW) { lastW = innerWidth; ScrollTrigger.refresh(); } }, 150);
});
// для проверки качества: window.__korica() в консоли
window.__korica = () => ({ dpr: +dpr.toFixed(2), fps: Math.round(perf.fps), size: [view.w, view.h], buffer: [R.domElement.width, R.domElement.height],
  msaa: R.getContext().getContextAttributes().antialias, textures: R.info.memory.textures, geometries: R.info.memory.geometries,
  resident: carousel.items.map((h, i) => h && h.userData.model && h.userData.model.userData.resident ? i : null).filter(v => v !== null).join(","),
  palette: +stage.mix.t.toFixed(2), modelX: carousel.current() ? +carousel.current().position.x.toFixed(2) : null,
  programs: R.info.programs.length, calls: R.info.render.calls, triangles: R.info.render.triangles, drink: introDone ? DRINKS[carousel.index].name : "intro" });

/* ---------------- старт ---------------- */
history.scrollRestoration = "manual"; scrollTo(0, 0);
buildFluid();
loadModel("../../3d/glb/hero_cup.glb").then(m => {
  m.scale.setScalar(CUP_S);
  m.traverse(o => { if (o.isMesh) { o.material = glassMat(); o.castShadow = false; } });   // прозрачная стеклянная чашка, кофе виден сквозь стенки
  cup.add(m); cupModel = m;            // жидкость считается в единицах модели Blender (метры), мир — через matrixWorld
  $("#loading").classList.add("hide");
  if (reduce) { $("#skip").click(); return; }
  startIntro();
}).catch(() => { $("#loading").textContent = "Не удалось загрузить 3D. Обновите страницу."; });
// модели меню начинаем грузить сразу, пока идёт вступление
DRINKS.slice(0, 3).forEach(d => loadModel(d.model, d.shadow));
requestAnimationFrame(frame);
