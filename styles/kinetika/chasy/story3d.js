/* «История часов»: 3D-часы (застёгнутый браслет) стоят в центре, при прокрутке поворачиваются и приближаются,
   к деталям вылетают подписи с линиями-указателями. Модель: styles/3d/watch/watch_lux.glb (Blender, watch_lux.py).
   Прогресс прокрутки --p (0…1) считает app.js. Без WebGL остаются SVG-часы, подписи работают без линий. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MODEL = "../../3d/watch/watch_lux.glb";
const sec = document.querySelector(".story");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = Math.min(innerWidth, innerHeight) < 700;

/* шаги: поворот (x, y, z), масштаб, сдвиг (x, y) */
const POSES = [
  [-0.22, 0.38, 0.04, 1.0, 0.0, -0.02],   // 0 вступление
  [-0.5, -0.8, 0.1, 1.2, 0.3, 0.0],       // 1 корпус
  [-0.18, -0.3, 0.0, 1.75, -0.55, 0.3],   // 2 безель
  [0.0, 0.0, 0.0, 2.1, -0.15, 0.0],       // 3 циферблат и лупа
  [-0.12, -1.3, 0.0, 1.6, 0.55, 0.05],    // 4 головка
  [-1.2, 0.55, 0.2, 0.95, 0.0, 0.32],     // 5 браслет
  [-0.3, 6.0, 0.05, 1.05, -0.35, 0.0],    // 6 механизм (оборот)
  [-0.22, 6.66, 0.04, 1.0, 0.0, 0.1]      // 7 финал
];
const N = POSES.length;
/* точки на модели (мм, координаты Blender: x вправо, y к 12 часам, z к стеклу) */
const ANCHORS = {
  case: [-12.0, 20.0, 2.4], bezel: [13.6, 13.0, 5.6], dial: [-7.5, -6.0, 1.6], cyclops: [12.1, 0, 7.45],
  crown: [26.3, 0, -0.4], bracelet: [6.5, 34.6, -2.0], clasp: [0, 0, -49.0]
};

const steps = [...sec.querySelectorAll("[data-step]")];
const words = [...sec.querySelectorAll(".bw")];
const callouts = [...sec.querySelectorAll(".co[data-anchor]")];
const prog = sec.querySelector(".s-prog b");
const svg = sec.querySelector(".s-lines");
const NS = "http://www.w3.org/2000/svg";
const lines = callouts.map((co) => {
  const g = document.createElementNS(NS, "g");
  const path = document.createElementNS(NS, "path");
  const ring = document.createElementNS(NS, "circle"); ring.setAttribute("r", "7"); ring.setAttribute("class", "ring");
  const dot = document.createElementNS(NS, "circle"); dot.setAttribute("r", "5");
  g.append(path, ring, dot);
  svg.appendChild(g);
  return { co, g, path, ring, dot, len: 0 };
});

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let active = -1;
function setStep(i) {
  if (i === active) return;
  steps.forEach((el) => el.classList.toggle("on", +el.dataset.step === i));
  words.forEach((w) => {
    const k = +w.dataset.step;
    w.classList.toggle("on", k === i);
    w.classList.toggle("out", k < i);
  });
  lines.forEach((l) => l.g.classList.toggle("on", +l.co.dataset.step === i));
  if (prog) prog.textContent = String(Math.min(i + 1, N)).padStart(2, "0");
  active = i;
}
function progress() {
  return reduce ? 0 : parseFloat(getComputedStyle(sec).getPropertyValue("--p")) || 0;
}

/* без 3D: только подписи по шагам */
function textOnly() {
  const f = () => { const q = progress() * (N - 1); setStep(Math.round(q)); requestAnimationFrame(f); };
  if (reduce) steps.forEach((el) => el.classList.add("on")); else f();
}

function hasGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
}

function sunburstMap() {
  const S = 1024, c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d"), img = g.createImageData(S, S), d = img.data;
  const st = new Float32Array(2048);
  for (let i = 0; i < st.length; i++) st[i] = Math.random();
  for (let k = 0; k < 3; k++) for (let i = 0; i < st.length; i++) st[i] = (st[i] + st[(i + 1) % st.length]) / 2;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const x = (px + 0.5) / S - 0.5, y = 0.5 - (py + 0.5) / S, r = Math.hypot(x, y) || 1e-6;
    const s = st[Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * st.length) % st.length], o = (py * S + px) * 4;
    d[o] = (-y / r * 0.5 + 0.5) * 255; d[o + 1] = (x / r * 0.5 + 0.5) * 255; d[o + 2] = (0.65 + 0.35 * s) * 255; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}
function planarUV(geo) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 34.5 + 0.5; uv[i * 2 + 1] = -p.getZ(i) / 34.5 + 0.5; }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
function materials() {
  const steel = (hex, rough) => new THREE.MeshPhysicalMaterial({ color: hex, metalness: 1, roughness: rough });
  const ink = (hex, rough) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
  return {
    Steel_Polished: steel(0xd8dadd, 0.08),
    Steel_Brushed: steel(0xc3c6ca, 0.32),
    Steel_Brushed_Circular: steel(0xc3c6ca, 0.3),
    Steel_Engraved: steel(0x7d8085, 0.55),
    Sapphire_Glass: small
      ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transparent: true, opacity: 0.1, envMapIntensity: 1.2 })
      : new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transmission: 1, thickness: 1.2, ior: 1.76, specularIntensity: 0.4, envMapIntensity: 0.6 }),
    Dial_Slate: new THREE.MeshPhysicalMaterial({ color: 0x6d7279, metalness: 1, roughness: 0.32, anisotropy: 0.9, anisotropyMap: sunburstMap(), envMapIntensity: 0.9 }),
    Print_Ink: ink(0x15171a, 0.5), Print_White: ink(0xe4e6e8, 0.45), Lume: ink(0xeef0ea, 0.35),
    Date_Disc: ink(0xf3f3ef, 0.45), Gasket: ink(0x08090a, 0.7)
  };
}

function start() {
  const cv = sec.querySelector(".s3d");
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.03).texture;
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xfff1dc, 1.6); rim.position.set(4, 2, -3); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 60);
  const holder = new THREE.Group(); scene.add(holder);
  let W = 1, H = 1;
  function size() {
    W = cv.clientWidth; H = cv.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    camera.position.set(0, 0, camera.aspect < 0.8 ? 9.5 : 6.4);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  }
  size(); addEventListener("resize", size);

  let hands = null; const anchors = {};
  new GLTFLoader().loadAsync(MODEL).then((g) => {
    const M = materials(), root = g.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const nm = o.material && o.material.name;
      if (nm === "Dial_Slate") planarUV(o.geometry);
      if (M[nm]) o.material = M[nm];
    });
    root.rotation.x = Math.PI / 2;           // циферблат к камере, 12 часов вверх
    root.scale.setScalar(25);                // 40 мм ≈ 1 единица
    holder.add(root);
    const watchNode = root.getObjectByName("Watch") || root;
    for (const [k, [x, y, z]] of Object.entries(ANCHORS)) {
      const a = new THREE.Object3D(); a.position.set(x, z, -y); watchNode.add(a); anchors[k] = a;
    }
    const f = (n) => root.getObjectByName(n);
    hands = { h: f("Hand_Hour"), m: f("Hand_Minute"), s: f("Hand_Second") };
    const cw = f("Hand_Second_Counterweight");
    if (cw && hands.s) { const piv = new THREE.Group(); cw.parent.add(piv); piv.attach(cw); hands.cw = piv; hands.s0 = hands.s.rotation.y; }
    sec.classList.add("has3d");
  }).catch(() => {});

  const v = new THREE.Vector3();
  let vis = true, mx = 0, my = 0, sx = 0, sy = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { const was = vis; vis = es[0].isIntersecting; if (vis && !was) loop(); }).observe(sec);

  function pose(q) {
    const i = Math.min(N - 2, Math.floor(q)), t = sm(0.18, 0.82, q - i);
    const A = POSES[i], B = POSES[i + 1];
    return A.map((a, k) => a + (B[k] - a) * t);
  }
  function setTime() {
    if (!hands || !hands.h) return;
    const d = new Date(), s = d.getSeconds() + Math.floor(d.getMilliseconds() / 125) / 8, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    const R = (deg) => -THREE.MathUtils.degToRad(deg);
    hands.h.rotation.set(0, R(h * 30), 0); hands.m.rotation.set(0, R(m * 6), 0); hands.s.rotation.set(0, R(s * 6), 0);
    if (hands.cw) hands.cw.rotation.set(0, R(s * 6) - hands.s0, 0);
  }
  function drawLines() {
    const portrait = W < 760;
    lines.forEach((l) => {
      const a = anchors[l.co.dataset.anchor];
      if (!a || +l.co.dataset.step !== active) return;
      a.getWorldPosition(v); v.project(camera);
      const px = (v.x * 0.5 + 0.5) * W, py = (-v.y * 0.5 + 0.5) * H;
      const br = l.co.getBoundingClientRect(), cr = cv.getBoundingClientRect();
      let bx, by;
      if (portrait) { bx = br.left - cr.left + br.width / 2; by = (br.top > H / 2 ? br.top : br.bottom) - cr.top; }
      else if (l.co.dataset.pos === "l") { bx = br.right - cr.left; by = br.top - cr.top + 40; }
      else { bx = br.left - cr.left; by = br.top - cr.top + 40; }
      const ex = portrait ? bx : bx + (px > bx ? 40 : -40);
      const ey = portrait ? by + (py > by ? 30 : -30) : by;
      l.path.setAttribute("d", `M${bx.toFixed(1)},${by.toFixed(1)} L${ex.toFixed(1)},${ey.toFixed(1)} L${px.toFixed(1)},${py.toFixed(1)}`);
      const len = Math.hypot(ex - bx, ey - by) + Math.hypot(px - ex, py - ey);
      if (Math.abs(len - l.len) > 1) { l.len = len; l.path.style.setProperty("--len", Math.ceil(len) + 2); }
      for (const c of [l.dot, l.ring]) { c.setAttribute("cx", px.toFixed(1)); c.setAttribute("cy", py.toFixed(1)); }
    });
  }
  function loop() {
    if (!vis) return;
    const q = progress() * (N - 1);
    setStep(Math.round(q));
    sx += (mx - sx) * 0.05; sy += (my - sy) * 0.05;
    const [rx, ry, rz, s, x, y] = pose(q);
    holder.rotation.set(rx + sy * 0.12, ry + sx * 0.2, rz);
    holder.scale.setScalar(s);
    holder.position.set(W < 760 ? x * 0.4 : x, y + (W < 760 ? 0.25 : 0), 0);
    // лёгкое «дыхание» в покое
    holder.position.y += Math.sin(performance.now() / 1400) * 0.012;
    setTime();
    renderer.render(scene, camera);
    drawLines();
    requestAnimationFrame(loop);
  }
  loop();
}

if (sec) {
  if (reduce) textOnly();
  else if (hasGL()) start();
  else { svg.style.display = "none"; textOnly(); }
}
