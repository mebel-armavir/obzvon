/* Просмотр 360° на странице модели: та же 3D-модель, что на главной (styles/3d/watch/watch_shop.glb),
   с циферблатом, безелем и браслетом выбранной модели. Тянуть — вращать, колесо/щипок — приблизить. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const MODEL = "../../3d/watch/watch_shop.glb";
const LOOK = {
  grafit: { dial: 0x3b3f45, ink: 0xe6e8ea }, izumrud: { dial: 0x1f6a43, ink: 0xe6e8ea }, okean: { dial: 0x234a9a, ink: 0xe6e8ea },
  serebro: { dial: 0xdfe2e6, ink: 0x1c1d20 }, shampan: { dial: 0xd9b884, ink: 0x2a2116 }, noch: { dial: 0x151518, ink: 0xe6e8ea }
};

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
const groupOf = (name) => {
  if (/^Bezel_Fluted/.test(name)) return "fluted";
  if (/^Bezel_Smooth/.test(name)) return "smooth";
  if (/^Bracelet_.*_OysterCenter/.test(name)) return "oys";
  if (/^Bracelet_.*(_Small[LR]|_Center)(_|$)/.test(name)) return "jub";
  return null;
};

export async function mount(canvas, p, onReady) {
  const look = LOOK[p.slug] || LOOK.grafit;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.03).texture;
  const key = new THREE.DirectionalLight(0xfff4e6, 2.6); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(4, 2, -3); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 60);
  camera.position.set(0.6, 0.5, 6.4);
  const steel = (hex, rough) => new THREE.MeshPhysicalMaterial({ color: hex, metalness: 1, roughness: rough, envMapIntensity: 1.1 });
  const ink = (hex, rough) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
  const M = {
    Steel_Polished: steel(0xdcdee1, 0.07), Steel_Brushed: steel(0xc6c9cd, 0.3), Steel_Brushed_Circular: steel(0xc6c9cd, 0.3),
    Steel_Engraved: steel(0x7d8085, 0.55),
    Sapphire_Glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transparent: true, opacity: 0.08, envMapIntensity: 1.3 }),
    Dial_Slate: new THREE.MeshPhysicalMaterial({ color: look.dial, metalness: 1, roughness: 0.3, anisotropy: 0.9, anisotropyMap: sunburst(), envMapIntensity: 1 }),
    Print_Ink: ink(0x15171a, 0.5), Print_White: ink(look.ink, 0.45), Lume: ink(0xeef0ea, 0.35),
    Date_Disc: ink(0xf3f3ef, 0.45), Gasket: ink(0x08090a, 0.7)
  };
  const show = { fluted: p.bezel === "Рифлёный", smooth: p.bezel !== "Рифлёный", jub: p.bracelet === "Юбилей", oys: p.bracelet !== "Юбилей" };
  const g = await new GLTFLoader().loadAsync(MODEL);
  const root = g.scene;
  root.traverse((o) => {
    let n = o, grp = null;
    while (n && !grp) { grp = groupOf(n.name || ""); n = n.parent; }
    if (grp && !show[grp]) o.visible = false;
    if (!o.isMesh) return;
    const nm = o.material && o.material.name;
    if (nm === "Dial_Slate") planarUV(o.geometry);
    o.material = M[nm] || o.material;
  });
  root.rotation.x = Math.PI / 2;
  root.scale.setScalar(25);
  const holder = new THREE.Group(); holder.add(root); scene.add(holder);
  holder.rotation.set(-0.2, 0.5, 0.04);
  const f = (n) => root.getObjectByName(n);
  const hands = { h: f("Hand_Hour"), m: f("Hand_Minute"), s: f("Hand_Second") };
  const cw = f("Hand_Second_Counterweight");
  if (cw && hands.s) { const piv = new THREE.Group(); cw.parent.add(piv); piv.attach(cw); hands.cw = piv; hands.s0 = hands.s.rotation.y; }

  const ctl = new OrbitControls(camera, canvas);
  ctl.enableDamping = true; ctl.dampingFactor = 0.07; ctl.enablePan = false;
  ctl.minDistance = 3.2; ctl.maxDistance = 9; ctl.autoRotate = true; ctl.autoRotateSpeed = 1.4;
  ctl.addEventListener("start", () => { ctl.autoRotate = false; });

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 34 : 26; camera.updateProjectionMatrix();
  }
  size();
  const ro = new ResizeObserver(size); ro.observe(canvas);
  let alive = true;
  const R = (deg) => -THREE.MathUtils.degToRad(deg);
  (function loop() {
    if (!alive) return;
    if (hands.h) {
      const d = new Date(), s = d.getSeconds() + Math.floor(d.getMilliseconds() / 125) / 8, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
      hands.h.rotation.set(0, R(h * 30), 0); hands.m.rotation.set(0, R(m * 6), 0); hands.s.rotation.set(0, R(s * 6), 0);
      if (hands.cw) hands.cw.rotation.set(0, R(s * 6) - hands.s0, 0);
    }
    ctl.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
  onReady && onReady();
  return {
    reset() { ctl.reset(); camera.position.set(0.6, 0.5, 6.4); ctl.autoRotate = true; },
    dispose() { alive = false; ro.disconnect(); ctl.dispose(); renderer.dispose(); renderer.forceContextLoss(); }
  };
}
