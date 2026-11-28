/* «Корица»: вступительная 3D-сцена (чашка → наклон → объёмная струя → капли → лужа) и 3D-карусель меню.
 * Three.js — сцена, GSAP — таймлайн вступления, ScrollTrigger — камера привязана к прокрутке,
 * ScrollToPlugin — автопрокрутка вслед за кофе (её прерывает любое действие пользователя).
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Stream, Drops, Pool, CupLiquid } from "./fluid.js";
import { Carousel } from "./carousel.js";
import { DRINKS } from "./drinks.js";

const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger, window.ScrollToPlugin);
gsap.ticker.lagSmoothing(0);          // сценарий вступления идёт строго по секундам
const $ = s => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------- уровень качества ---------------- */
const mobile = matchMedia("(pointer: coarse)").matches;
const weak = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4;
const LOW = mobile && weak || new URLSearchParams(location.search).has("lite");
const Q = LOW ? { dpr: 1.25, streamNodes: 170, radial: 12, drops: 60, poolRings: 26, poolSeg: 96, shadows: false }
              : { dpr: Math.min(devicePixelRatio, 2), streamNodes: 280, radial: 18, drops: 180, poolRings: 44, poolSeg: 160, shadows: true };

/* ---------------- рендер ---------------- */
const canvas = $("#scene");
const R = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: "high-performance" });
R.setPixelRatio(Q.dpr); R.setSize(innerWidth, innerHeight);
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
R.localClippingEnabled = true;
R.shadowMap.enabled = Q.shadows; R.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const BG = new THREE.Color("#140d09");
scene.background = BG; scene.fog = new THREE.Fog(BG, 7, 17);
scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(R), .04).texture;
scene.environmentIntensity = .85;

const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, .05, 60);

// свет: тёплый ключ сверху-слева (тени), контровой сзади, мягкое заполнение
const hemi = new THREE.HemisphereLight(0xfff1e0, 0x2a1a10, .22); scene.add(hemi);
const key = new THREE.SpotLight(0xffe7cc, 220, 30, .55, .6, 1.6); key.position.set(-3.5, 9, 5); key.target.position.set(.6, 0, 0);
key.castShadow = Q.shadows; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.radius = 6;
scene.add(key, key.target);
const cupLight = new THREE.DirectionalLight(0xfff0de, 2.2); cupLight.position.set(-2, 8, 6); cupLight.target.position.set(1.55, 5.4, 0); scene.add(cupLight, cupLight.target);
const rim = new THREE.DirectionalLight(0xffc68a, 1.4); rim.position.set(4, 6, -6); scene.add(rim);
const accentLight = new THREE.PointLight(0xc0773a, 6, 8, 2); accentLight.position.set(.6, 1.6, 1.6); scene.add(accentLight);

// сцена-«стол»: тёплый кремовый пол, уходящий в темноту
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 96), new THREE.MeshStandardMaterial({ color: 0x8c7360, roughness: .62 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

/* ---------------- модели ---------------- */
const loader = new GLTFLoader(), cache = new Map();
function webGlass(root) {                // стекло и лёд из Blender (transmission) → лёгкий прозрачный материал для браузера
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m && m.transmission > 0) {
      const ice = /ice/i.test(o.name);
      o.material = new THREE.MeshPhysicalMaterial({ color: ice ? 0xf2f8ff : 0xffffff, roughness: ice ? .08 : .02, clearcoat: 1, clearcoatRoughness: .03,
        transparent: true, opacity: ice ? .45 : .16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: ice ? 1.6 : 2.6 });
      o.renderOrder = 2; o.castShadow = false;
    } else if (m) { m.envMapIntensity = 1; }
  });
}
function loadModel(url) {
  if (!cache.has(url)) cache.set(url, new Promise((res, rej) => loader.load(url, g => { webGlass(g.scene); res(g.scene); }, undefined, rej)));
  return cache.get(url).then(m => m.clone(true));
}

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
}
function finishIntro() {
  if (introDone) return; introDone = true;
  carousel.start(pool && pool.active ? pool.center : new THREE.Vector3(.7, 0, 0));
  gsap.to(".menu-ui", { opacity: 1, duration: 1, delay: .3 });
  $("#skip").classList.add("hide");
}
$("#skip").onclick = () => {          // пропустить: мгновенно ставим финальное состояние и едем к меню
  stopAuto(); gsap.globalTimeline.getChildren().forEach(t => t !== autoTween && t.progress && t.progress(1));
  flowScale.v = 0; tilt.v = 1.62; cup.visible = false;
  if (pool) { pool.start(new THREE.Vector3(.7, 0, 0)); pool.volume = Math.max(pool.volume, .5); }
  if (stream) stream.nodes.length = 0;
  gsap.to(window, { scrollTo: menuEl.offsetTop, duration: 1.2, ease: "power2.inOut" });
  finishIntro();
};

/* ---------------- карусель ---------------- */
const info = { key: $("#d-key"), name: $("#d-name"), desc: $("#d-desc"), price: $("#d-price"), meta: $("#d-meta"), comp: $("#d-comp"), vol: $("#d-vol"), count: $("#d-count") };
const carousel = new Carousel({ scene, camera, loadModel, drinks: DRINKS, el: menuEl, info,
  onTheme: d => { const c = new THREE.Color(d.accent); gsap.to(accentLight.color, { r: c.r, g: c.g, b: c.b, duration: 1 }); document.documentElement.style.setProperty("--accent", d.accent); } });
$("#next").onclick = () => carousel.go(1); $("#prev").onclick = () => carousel.go(-1);
$("#order").onclick = () => { const d = DRINKS[carousel.index]; toast(`${d.name} добавлен в заказ · ${d.price} ₽`); };
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 1800); }

/* ---------------- кадр ---------------- */
const clock = new THREE.Clock();
const P = new THREE.Vector3(), T = new THREE.Vector3();
let simAcc = 0, simT = 0;
function frame() {
  const realDt = Math.min(clock.getDelta(), .25), dt = Math.min(realDt, 1 / 30), t = clock.elapsedTime;
  // камера по прогрессу прокрутки, плюс наезд в начале и приближение к выбранному напитку
  const p = scrollState.p;
  camPos.getPoint(p, P); camTgt.getPoint(p, T);
  P.z += camPush.v * 1.1; P.y += camPush.v * .25;
  if (introDone) {
    const c = carousel.center, z = carousel.zoom.v;
    const shift = (innerWidth / innerHeight > 1 ? -.95 : 0);          // на широком экране напиток правее центра, слева текст
    T.x += (c.x - .7 + shift) * Math.min(1, p * 1.2); P.x += (c.x - .7 + shift) * Math.min(1, p * 1.2);
    if (innerWidth / innerHeight < 1) { const k = Math.min(1, p * 1.2); T.y -= .82 * k; P.z += 1.3 * k; P.y += .2 * k; }   // телефон: напиток выше текста
    P.lerp(new THREE.Vector3(c.x, 1.25, c.z + 3.3), z * .75); T.lerp(new THREE.Vector3(c.x, .62, c.z), z);
  }
  camera.position.copy(P); camera.lookAt(T);

  if (cupModel && liquid) {
    cup.rotation.z = tilt.v;
    simAcc += realDt;
    let steps = 0;
    while (simAcc >= 1 / 60 && steps < 15) { simAcc -= 1 / 60; steps++; simT += 1 / 60; simulate(1 / 60, simT); }
    stream.build(simT); pool.update(simT, realDt, 0);   // сетки строим один раз за кадр
  }
  carousel.update(dt, t);
  R.render(scene, camera);
  requestAnimationFrame(frame);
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

addEventListener("resize", () => { R.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); ScrollTrigger.refresh(); });

/* ---------------- старт ---------------- */
history.scrollRestoration = "manual"; scrollTo(0, 0);
buildFluid();
loadModel("../../3d/glb/hero_cup.glb").then(m => {
  m.scale.setScalar(CUP_S); m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  cup.add(m); cupModel = m;            // жидкость считается в единицах модели Blender (метры), мир — через matrixWorld
  $("#loading").classList.add("hide");
  if (reduce) { $("#skip").click(); return; }
  startIntro();
}).catch(() => { $("#loading").textContent = "Не удалось загрузить 3D. Обновите страницу."; });
// модели меню начинаем грузить сразу, пока идёт вступление
DRINKS.slice(0, 3).forEach(d => loadModel(d.model));
requestAnimationFrame(frame);
