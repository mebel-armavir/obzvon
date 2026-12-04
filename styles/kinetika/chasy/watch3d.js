/* 3D-часы на сайте (Three.js r160). Модель: styles/3d/watch/watch_steel.glb (собрана в Blender).
   1) Первый экран: часы поворачиваются при прокрутке (--p от app.js) и чуть следуют за мышью.
   2) Блок «Часы в 3D»: вращение пальцем/мышью, ракурсы, авто-вращение, живое время на стрелках.
   Если WebGL нет или включено «меньше анимаций» — остаются SVG-часы. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MODEL = "../../3d/watch/watch_steel.glb";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = Math.min(innerWidth, innerHeight) < 700;
const DPR = Math.min(devicePixelRatio || 1, small ? 1.5 : 2);

function hasGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch (e) { return false; }
}

/* ---------- материалы (заменяем экспортные на настроенные под WebGL) ---------- */
function sunburstMap() {
  // карта анизотропии: направление шлифовки по окружности + тонкие радиальные штрихи (как «солнечный луч»)
  const N = 1024, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d"), img = g.createImageData(N, N), d = img.data;
  const streak = new Float32Array(2048);
  for (let i = 0; i < streak.length; i++) streak[i] = Math.random();
  for (let k = 0; k < 3; k++) for (let i = 0; i < streak.length; i++) streak[i] = (streak[i] + streak[(i + 1) % streak.length]) / 2;
  for (let py = 0; py < N; py++) {
    for (let px = 0; px < N; px++) {
      const u = (px + 0.5) / N, v = 1 - (py + 0.5) / N, x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) || 1e-6;
      const a = Math.atan2(y, x), s = streak[Math.floor(((a + Math.PI) / (2 * Math.PI)) * streak.length) % streak.length];
      const o = (py * N + px) * 4;
      d[o] = (-y / r * 0.5 + 0.5) * 255;
      d[o + 1] = (x / r * 0.5 + 0.5) * 255;
      d[o + 2] = (0.65 + 0.35 * s) * 255;
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

let MATS = null;
function materials() {
  if (MATS) return MATS;
  const steel = (hex, rough) => new THREE.MeshPhysicalMaterial({ color: hex, metalness: 1, roughness: rough });
  const dial = new THREE.MeshPhysicalMaterial({
    color: 0xd2d5da, metalness: 1, roughness: 0.34, anisotropy: 0.9, anisotropyMap: sunburstMap(), envMapIntensity: 0.6
  });
  const glass = small
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0, transparent: true, opacity: 0.12, envMapIntensity: 1.4 })
    : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0, transmission: 1, thickness: 1.5, ior: 1.76, specularIntensity: 0.35, envMapIntensity: 0.5 });
  MATS = {
    Steel_Polished: steel(0xd6d8dc, 0.1),
    Steel_Brushed: steel(0xc4c7cb, 0.34),
    Steel_Brushed_Circular: steel(0xc4c7cb, 0.3),
    Steel_Engraved: steel(0x7d8085, 0.55),
    Sapphire_Glass: glass,
    Dial_Sunburst: dial,
    Print_Ink: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5 }),
    Gasket: new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.7 })
  };
  return MATS;
}

function planarUV(geo) {
  // UV по плоскости циферблата (в glTF циферблат лежит в плоскости XZ, размеры в мм)
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / 34 + 0.5;
    uv[i * 2 + 1] = -p.getZ(i) / 34 + 0.5;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/* ---------- загрузка один раз, копии для каждой сцены ---------- */
let gltfPromise = null;
function loadModel() {
  if (!gltfPromise) gltfPromise = new GLTFLoader().loadAsync(MODEL).then((g) => {
    const M = materials();
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.material && o.material.name;
      if (name === "Dial_Sunburst") planarUV(o.geometry);
      if (M[name]) o.material = M[name];
    });
    return g.scene;
  });
  return gltfPromise;
}

function makeWatch(src) {
  const root = src.clone(true);
  // часы «лицом» к камере (+Z), 12 часов вверху, размер ≈ 1 единица на 40 мм
  const holder = new THREE.Group();
  root.rotation.x = Math.PI / 2;
  root.scale.setScalar(25);
  holder.add(root);
  // стрелки
  const find = (n) => root.getObjectByName(n);
  const H = { h: find("Hand_Hour"), m: find("Hand_Minute"), s: find("Hand_Second") };
  const cw = find("Hand_Second_Counterweight");
  if (cw && H.s) {
    const piv = new THREE.Group();
    cw.parent.add(piv);
    piv.attach(cw);
    H.cw = piv;
    H.s0 = H.s.rotation.y;
  }
  holder.userData.hands = H;
  return holder;
}

function setTime(holder, live) {
  const H = holder.userData.hands;
  if (!H || !H.h) return;
  let h, m, s;
  if (live) {
    const d = new Date(), ms = d.getMilliseconds() / 1000;
    s = d.getSeconds() + (reduce ? 0 : Math.floor(ms * 8) / 8);
    m = d.getMinutes() + s / 60;
    h = (d.getHours() % 12) + m / 60;
  } else { h = 10 + 9.6 / 60; m = 9.6; s = 36; }
  const R = (deg) => -THREE.MathUtils.degToRad(deg);
  H.h.rotation.set(0, R(h * 30), 0);
  H.m.rotation.set(0, R(m * 6), 0);
  H.s.rotation.set(0, R(s * 6), 0);
  if (H.cw) H.cw.rotation.set(0, R(s * 6) - H.s0, 0);
}

function makeStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(DPR);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(renderer), 0.03).texture;
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xfff1dc, 1.4); rim.position.set(4, 2, -3); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  size();
  addEventListener("resize", size);
  return { renderer, scene, camera, size };
}

/* видимость: рисуем только то, что на экране */
function onVisible(el, cb) {
  if (!("IntersectionObserver" in window)) { cb(true); return; }
  new IntersectionObserver((es) => es.forEach((e) => cb(e.isIntersecting)), { rootMargin: "120px" }).observe(el);
}

/* ---------- 1. первый экран ---------- */
function heroScene() {
  const hero = document.querySelector(".hero");
  const cv = hero && hero.querySelector(".w3d");
  if (!cv) return;
  const st = makeStage(cv);
  const hint = hero.querySelector(".w3d-load");
  let watch = null, vis = true, mx = 0, my = 0, sx = 0, sy = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  function fit() {
    // ширина кадра под циферблат: часы занимают ~60% высоты экрана
    const d = st.camera.aspect < 0.8 ? 7.2 : 3.6;
    st.camera.position.set(0, 0, d);
    st.camera.lookAt(0, 0, 0);
  }
  fit(); addEventListener("resize", fit);
  loadModel().then((src) => {
    watch = makeWatch(src);
    st.scene.add(watch);
    hero.classList.add("has3d");
    if (hint) hint.remove();
    loop();
  }).catch(() => { if (hint) hint.remove(); });
  onVisible(cv, (v) => { const was = vis; vis = v; if (v && !was && watch) loop(); });
  function loop() {
    if (!vis || !watch) return;
    const p = parseFloat(getComputedStyle(hero).getPropertyValue("--p")) || 0;
    sx += (mx - sx) * 0.06; sy += (my - sy) * 0.06;
    // прокрутка: часы разворачиваются из наклона к боку и обратно, мышь — лёгкий параллакс
    watch.rotation.set(
      -0.35 + p * 0.55 + sy * 0.25,
      -0.5 + p * 1.4 + sx * 0.4,
      0.12 - p * 0.25
    );
    watch.position.set(0, 0.05 - p * 0.1, 0);
    watch.scale.setScalar(1 - p * 0.1);
    setTime(watch, true);
    st.renderer.render(st.scene, st.camera);
    if (!reduce) requestAnimationFrame(loop);
  }
}

/* ---------- 2. блок «Часы в 3D» ---------- */
function viewerScene() {
  const box = document.querySelector(".viewer3d");
  if (!box) return;
  const cv = box.querySelector("canvas");
  const sec = box.closest(".v3d") || box;
  let started = false;
  onVisible(box, (v) => { if (v && !started) { started = true; start(); } });
  function start() {
    const st = makeStage(cv);
    const ctl = new OrbitControls(st.camera, cv);
    ctl.enableDamping = true;
    ctl.enablePan = false;
    ctl.minDistance = 1.6;
    ctl.maxDistance = 9;
    ctl.autoRotate = !reduce;
    ctl.autoRotateSpeed = 1.2;
    st.camera.position.set(2.4, 2.9, 3.4);
    const status = box.querySelector(".v-status");
    let watch = null, live = true, vis = true, anim = null;
    loadModel().then((src) => {
      watch = makeWatch(src);
      // в просмотрщике часы лежат «лицом вверх», как на столе
      watch.rotation.x = -Math.PI / 2;
      st.scene.add(watch);
      if (status) status.hidden = true;
      loop();
    }).catch(() => { if (status) status.textContent = "Не удалось загрузить модель"; });
    const VIEWS = { front: [0, 5.2, 0.001], side: [5.2, 0.3, 0], back: [0, -5.2, -0.001], angle45: [2.4, 2.9, 3.4] };
    sec.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
      sec.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
      const to = new THREE.Vector3(...VIEWS[b.dataset.view]), from = st.camera.position.clone(), t0 = performance.now();
      ctl.autoRotate = false;
      const auto = sec.querySelector("#v-auto"); if (auto) auto.checked = false;
      anim = (t) => {
        const k = Math.min((t - t0) / 900, 1), e = 1 - Math.pow(1 - k, 3);
        // по сфере, чтобы камера не пролетала сквозь часы
        const r = from.length() + (to.length() - from.length()) * e;
        st.camera.position.copy(from.clone().normalize().lerp(to.clone().normalize(), e).normalize().multiplyScalar(r));
        if (k >= 1) anim = null;
      };
    }));
    const auto = sec.querySelector("#v-auto");
    if (auto) { auto.checked = ctl.autoRotate; auto.addEventListener("change", () => { ctl.autoRotate = auto.checked; }); }
    const lv = sec.querySelector("#v-live");
    if (lv) lv.addEventListener("change", () => { live = lv.checked; });
    box.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.zoom === "in" ? 0.8 : 1.25;
      const d = THREE.MathUtils.clamp(st.camera.position.length() * k, ctl.minDistance, ctl.maxDistance);
      st.camera.position.setLength(d);
    }));
    onVisible(box, (v) => { const was = vis; vis = v; if (v && !was && watch) loop(); });
    function loop(t) {
      if (!vis) return;
      if (anim) anim(t || performance.now());
      ctl.update();
      setTime(watch, live);
      st.renderer.render(st.scene, st.camera);
      requestAnimationFrame(loop);
    }
  }
}

if (hasGL()) {
  if (!reduce) heroScene();
  viewerScene();
} else {
  document.querySelectorAll(".viewer3d .v-status").forEach((s) => { s.textContent = "Браузер не поддерживает 3D (WebGL). Ниже — фото модели."; });
}
