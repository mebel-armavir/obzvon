/* Жидкость для вступления: кофе в чашке, объёмная струя, капли, брызги и лужа с волнами.
 *
 * Струя — цепочка «узлов», каждый вылетает из кромки чашки и летит баллистически (гравитация).
 * Поэтому поток сам изгибается, когда чашка двигается, и красиво отрывается, когда налив заканчивается.
 * Вокруг цепочки строится настоящая трубчатая геометрия переменной толщины (тоньше там, где быстрее:
 * сохранение расхода), с колебаниями и бегущими бликами по карте нормалей.
 */
import * as THREE from "three";

const G = new THREE.Vector3(0, -9.8, 0);
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

/* ---------- текстуры ---------- */
function noiseCanvas(w, h, seed = 1, octaves = 4) {
  // value-noise на canvas: высоты для карты нормалей и разводов
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.fillStyle = "#808080"; x.fillRect(0, 0, w, h);
  for (let o = 0; o < octaves; o++) {
    const n = 18 * (o + 1) * (o + 1);
    for (let i = 0; i < n; i++) {
      const r = (w / (2 + o * 2)) * (0.4 + rnd());
      const px = rnd() * w, py = rnd() * h, v = rnd() > .5 ? 255 : 0;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(${v},${v},${v},${0.16 / (o + 1)})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      x.fillStyle = g;
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { x.save(); x.translate(dx, dy); x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.restore(); }
    }
  }
  return c;
}
function normalFromHeight(c, strength = 2.5) {
  const w = c.width, h = c.height, src = c.getContext("2d").getImageData(0, 0, w, h).data;
  const out = document.createElement("canvas"); out.width = w; out.height = h;
  const o = out.getContext("2d"), img = o.createImageData(w, h), d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), k = (y * w + x) * 4;
    d[k] = (-dx / l * .5 + .5) * 255; d[k + 1] = (-dy / l * .5 + .5) * 255; d[k + 2] = (1 / l * .5 + .5) * 255; d[k + 3] = 255;
  }
  o.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function cremaTexture() {
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d");
  const g = x.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2);
  g.addColorStop(0, "#9a5a2a"); g.addColorStop(.55, "#6e3815"); g.addColorStop(.9, "#4a230c"); g.addColorStop(1, "#3a1a08");
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const n = noiseCanvas(S, S, 7, 4); x.globalCompositeOperation = "overlay"; x.globalAlpha = .55; x.drawImage(n, 0, 0);
  x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
  for (let i = 0; i < 900; i++) { const r = Math.random() * 2.2 + .3, a = Math.random() * 6.28, d = Math.random() * S * .48;
    x.fillStyle = `rgba(${200 + Math.random() * 40},${140 + Math.random() * 30},${90},${Math.random() * .25})`;
    x.beginPath(); x.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, r, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- материалы ---------- */
export function coffeeMaterial(normalMap) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x5a260a, roughness: .2, metalness: 0, clearcoat: .55, clearcoatRoughness: .08, specularIntensity: .55,
    sheen: .5, sheenColor: new THREE.Color(0xc0773a), sheenRoughness: .4,
    normalMap, normalScale: new THREE.Vector2(.3, .3), envMapIntensity: .28,
  });
}

/* ---------- струя ---------- */
export class Stream {
  constructor(scene, q) {
    this.MAXN = q.streamNodes; this.RAD = q.radial;
    this.nodes = [];               // {p, v, age, phase}
    this.emitAcc = 0;
    this.normal = normalFromHeight(noiseCanvas(256, 512, 3, 4), 3);
    this.normal.repeat.set(1, 3);
    this.mat = coffeeMaterial(this.normal);
    const ringVerts = this.RAD + 1;
    const pos = new Float32Array(this.MAXN * ringVerts * 3), nor = new Float32Array(pos.length), uv = new Float32Array(this.MAXN * ringVerts * 2);
    const idx = [];
    for (let i = 0; i < this.MAXN - 1; i++) for (let j = 0; j < this.RAD; j++) {
      const a = i * ringVerts + j, b = a + ringVerts;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    for (let i = 0; i < this.MAXN; i++) for (let j = 0; j <= this.RAD; j++) { const k = (i * ringVerts + j) * 2; uv[k] = j / this.RAD; uv[k + 1] = i / (this.MAXN - 1); }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    scene.add(this.mesh);
    // «кромка» — сферы в начале и в голове, чтобы торцы трубы были круглыми
    this.capA = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), this.mat); this.capB = this.capA.clone();
    scene.add(this.capA, this.capB);
  }
  emit(dt, lip, vel, flow) {
    // flow 0..1: интенсивность налива; узлы вылетают с постоянным шагом времени
    this.flow = flow;
    if (flow <= 0.001) return;
    this.emitAcc += dt;
    const step = 1 / 120;
    while (this.emitAcc >= step) {
      this.emitAcc -= step;
      this.nodes.unshift({ p: lip.clone(), v: vel.clone(), age: 0, w: flow, phase: (this.nodes[0] ? this.nodes[0].phase + .05 : 0) });
    }
    if (this.nodes.length > this.MAXN) this.nodes.length = this.MAXN;
  }
  update(dt, t, floorY, onHit) {
    for (const n of this.nodes) { n.v.addScaledVector(G, dt); n.p.addScaledVector(n.v, dt); n.age += dt; }
    while (this.nodes.length && this.nodes[this.nodes.length - 1].p.y < floorY) { const n = this.nodes.pop(); onHit && onHit(n); }
  }
  radiusAt(n, t) {
    const sp = Math.max(n.v.length(), .6);
    const base = .085 * Math.sqrt(n.w) * Math.pow(1.1 / sp, .38);     // тоньше там, где быстрее (сохранение расхода)
    return Math.max(base * (1 + .055 * Math.sin(n.age * 22 + n.phase * .3 + t * 2.5) + .025 * Math.sin(n.age * 61 + t * 5)), .004);
  }
  build(t) {
    const N = this.nodes.length, pos = this.geo.attributes.position.array, nor = this.geo.attributes.normal.array, R = this.RAD;
    this.mesh.visible = N > 2; this.capA.visible = this.capB.visible = N > 2;
    if (N < 3) return;
    let prevN = new THREE.Vector3(1, 0, 0);
    const T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3();
    for (let i = 0; i < this.MAXN; i++) {
      const k = Math.min(i, N - 1), n = this.nodes[k];
      const a = this.nodes[Math.max(k - 1, 0)].p, b = this.nodes[Math.min(k + 1, N - 1)].p;
      T.subVectors(b, a).normalize();
      // параллельный перенос рамки — без перекручивания трубы
      Nn.copy(prevN).sub(tmp.copy(T).multiplyScalar(prevN.dot(T))).normalize();
      if (Nn.lengthSq() < .5) Nn.set(0, 0, 1);
      B.crossVectors(T, Nn); prevN.copy(Nn);
      const r = i < N ? this.radiusAt(n, t) : 0.0001;
      for (let j = 0; j <= R; j++) {
        const ang = j / R * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang);
        const squash = 1 + .035 * Math.sin(ang * 2 + n.age * 9);         // сечение чуть «дышит», не идеальный круг
        const ox = (Nn.x * c + B.x * s), oy = (Nn.y * c + B.y * s), oz = (Nn.z * c + B.z * s);
        const q = (i * (R + 1) + j) * 3;
        pos[q] = n.p.x + ox * r * squash; pos[q + 1] = n.p.y + oy * r * squash; pos[q + 2] = n.p.z + oz * r * squash;
        nor[q] = ox; nor[q + 1] = oy; nor[q + 2] = oz;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
    this.geo.computeBoundingSphere();
    const n0 = this.nodes[0], nL = this.nodes[N - 1];
    this.capA.position.copy(n0.p); this.capA.scale.setScalar(this.radiusAt(n0, t) * .9); this.capA.visible = false;
    this.capB.position.copy(nL.p); this.capB.scale.setScalar(this.radiusAt(nL, t) * 1.15);
    this.normal.offset.y -= .045;                                       // блики бегут вниз по потоку
    this.normal.needsUpdate = false;
  }
  get head() { return this.nodes.length ? this.nodes[this.nodes.length - 1] : null; }
  randomNode() { return this.nodes[Math.floor(Math.random() * this.nodes.length)]; }
}

/* ---------- капли и брызги ---------- */
export class Drops {
  constructor(scene, q, mat) {
    this.max = q.drops; this.list = [];
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), mat, this.max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.mesh.count = 0; scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
  }
  spawn(p, v, r) { if (this.list.length < this.max) this.list.push({ p: p.clone(), v: v.clone(), r }); }
  update(dt, floorY, onLand) {
    const keep = [];
    for (const d of this.list) {
      d.v.addScaledVector(G, dt); d.p.addScaledVector(d.v, dt);
      if (d.p.y < floorY + d.r * .5) { onLand && onLand(d); continue; }
      keep.push(d);
    }
    this.list = keep;
    this.list.forEach((d, i) => {
      const sp = d.v.length();
      this.q.setFromUnitVectors(this.up, tmp2.copy(d.v).normalize());
      const st = 1 + Math.min(sp * .07, 1.4);                         // капля вытягивается по скорости
      this.s.set(d.r / Math.sqrt(st), d.r * st, d.r / Math.sqrt(st));
      this.m.compose(d.p, this.q, this.s); this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.count = this.list.length; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- лужа ---------- */
export class Pool {
  constructor(scene, q, normalMap) {
    this.rings = q.poolRings; this.seg = q.poolSeg;
    this.center = new THREE.Vector3(); this.R = 0; this.volume = 0; this.waves = []; this.active = false;
    this.phase = Array.from({ length: 7 }, () => Math.random() * 6.28);
    const n = (this.rings + 1) * this.seg + 1;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    for (let i = 0; i < this.seg; i++) idx.push(0, 1 + (i + 1) % this.seg, 1 + i);
    for (let r = 0; r < this.rings; r++) for (let i = 0; i < this.seg; i++) {
      const a = 1 + r * this.seg + i, b = 1 + r * this.seg + (i + 1) % this.seg, c = a + this.seg, d = b + this.seg;
      idx.push(a, b, c, b, d, c);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.geo.setIndex(idx);
    this.mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .1, clearcoat: .7, clearcoatRoughness: .05, envMapIntensity: .32, specularIntensity: .6,
      normalMap, normalScale: new THREE.Vector2(.12, .12) });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.cDark = new THREE.Color(0x2e1206); this.cEdge = new THREE.Color(0x8a4516); this.cCrema = new THREE.Color(0xa8622a);
  }
  start(p) { if (this.active) return; this.active = true; this.center.set(p.x, 0, p.z); this.mesh.visible = true; }
  add(vol) { this.volume += vol; }
  wave(x, z, amp, t) { this.waves.push({ x, z, amp, t0: t }); if (this.waves.length > 40) this.waves.shift(); }
  edge(a, t) {   // неровный край лужи
    const ph = this.phase;
    return 1 + .09 * Math.sin(a * 3 + ph[0]) + .06 * Math.sin(a * 5 + ph[1] + t * .2) + .035 * Math.sin(a * 9 + ph[2]) + .02 * Math.sin(a * 17 + ph[3]);
  }
  grow(dt) {                       // физика растекания (мелкими шагами)
    if (!this.active) return;
    const target = Math.sqrt(this.volume / (Math.PI * .03));
    this.R += (target - this.R) * Math.min(1, dt * 2.2);                // растекается с задержкой
  }
  update(t, dt, floorY) {          // геометрия (раз в кадр, пока лужа «живая»)
    if (!this.active) return;
    this.mat.normalMap && (this.mat.normalMap.offset.x += dt * .01);   // блики медленно плывут даже у застывшей лужи (дёшево)
    this.waves = this.waves.filter(w => t - w.t0 < 4);
    // после вступления лужа застывает: если нет волн и она не растекается — сетку не пересчитываем
    const target = Math.sqrt(this.volume / (Math.PI * .03));
    if (this.live === false) this.grow(dt);
    if (this.live === false && !this.waves.length && Math.abs(target - this.R) < 1e-4 && this.built) return;
    this.built = true;
    const pos = this.geo.attributes.position.array, col = this.geo.attributes.color.array;
    const H = .028, cx = this.center.x, cz = this.center.z;
    const writeV = (k, x, z, rn) => {
      // толщина: скруглённый мениск у края
      const e = Math.min(1, Math.max(0, (1 - rn) / .16)), base = H * e * e * (3 - 2 * e);
      let h = 0;
      for (const w of this.waves) {
        const dx = x - w.x, dz = z - w.z, d = Math.sqrt(dx * dx + dz * dz), age = t - w.t0, front = age * 1.6;
        if (d > front) continue;
        h += w.amp * Math.sin(d * 26 - age * 42) * Math.exp(-d * 1.4 - age * 1.1) * Math.min(1, (front - d) * 4);
      }
      h += .0025 * Math.sin(x * 9 + t * 1.3) * Math.sin(z * 7 - t);       // лёгкая живая рябь
      pos[k * 3] = x; pos[k * 3 + 1] = floorY + .002 + base + h * (base / H); pos[k * 3 + 2] = z;
      const c = tmp.set(0, 0, 0);
      const thin = 1 - e;                                                 // у тонкого края кофе светлее, янтарный
      const cr = Math.max(0, 1 - rn * 3) * .25;                           // у центра падения — пятно крема
      col[k * 3] = this.cDark.r + (this.cEdge.r - this.cDark.r) * thin + (this.cCrema.r - this.cDark.r) * cr;
      col[k * 3 + 1] = this.cDark.g + (this.cEdge.g - this.cDark.g) * thin + (this.cCrema.g - this.cDark.g) * cr;
      col[k * 3 + 2] = this.cDark.b + (this.cEdge.b - this.cDark.b) * thin + (this.cCrema.b - this.cDark.b) * cr;
    };
    writeV(0, cx, cz, 0);
    for (let r = 0; r <= this.rings; r++) {
      const rn = (r + 1) / (this.rings + 1);
      for (let i = 0; i < this.seg; i++) {
        const a = i / this.seg * Math.PI * 2, rr = this.R * rn * this.edge(a, t);
        writeV(1 + r * this.seg + i, cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, rn);
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/* ---------- кофе в чашке: поверхность всегда горизонтальна ----------
 * Каждый кадр считаем точный контур, по которому горизонтальная плоскость кофе пересекает внутреннюю
 * стенку чашки (в координатах модели), и строим поверхность веером по этому контуру. Поэтому кофе
 * никогда не «вылезает» сквозь стенку, а у кромки поверхность доходит ровно до края. */
export class CupLiquid {
  constructor(scene, rIn, H, level, seg = 96) {
    this.rIn = rIn; this.H = H; this.level = level; this.seg = seg; this.base = .009;
    const pos = new Float32Array((seg + 1) * 3), uv = new Float32Array((seg + 1) * 2), idx = [];
    for (let i = 0; i < seg; i++) idx.push(0, 1 + (i + 1) % seg, 1 + i);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    this.mat = new THREE.MeshPhysicalMaterial({ map: cremaTexture(), roughness: .25, clearcoat: .6, clearcoatRoughness: .1, envMapIntensity: .5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false;
    this.attached = false;
  }
  update(cup, dt) {
    if (!this.attached) { cup.add(this.mesh); this.attached = true; }
    cup.updateMatrixWorld(true);
    const wq = cup.getWorldQuaternion(new THREE.Quaternion()), s = cup.getWorldScale(new THREE.Vector3()).y;
    const inv = wq.clone().invert();
    const g = new THREE.Vector3(0, 1, 0).applyQuaternion(inv);           // «вверх» в координатах чашки
    const theta = Math.acos(Math.min(1, Math.max(-1, g.y)));
    const lean = new THREE.Vector3(-g.x, 0, -g.z);                       // куда опускается кромка (в координатах чашки)
    const ll = lean.length(); ll > 1e-5 ? lean.divideScalar(ll) : lean.set(-1, 0, 0);
    const rTop = this.rIn(this.H);
    // сколько кофе над кромкой со стороны наклона → расход
    const over = this.level + rTop * Math.tan(Math.min(theta, 1.45)) - this.H;
    let flow = 0;
    if (over > 0 && theta < 1.55) {
      flow = Math.min(1, over / (this.H * .18));
      this.level = Math.max(this.level - flow * dt * this.H * .085, this.base + .004);
    }
    // контур пересечения плоскости (центр на оси на высоте level, нормаль g) с внутренней стенкой
    const pos = this.geo.attributes.position.array, uv = this.geo.attributes.uv.array, hc = this.level;
    const gy = Math.max(g.y, .05);
    pos[0] = 0; pos[1] = Math.min(hc, this.H); pos[2] = 0; uv[0] = .5; uv[1] = .5;
    for (let i = 0; i < this.seg; i++) {
      const a = i / this.seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let y = hc;
      for (let k = 0; k < 6; k++) { const r = this.rIn(y); y = hc - r * (ca * g.x + sa * g.z) / gy; y = Math.min(this.H, Math.max(this.base, y)); }
      const r = this.rIn(y) * .995, q = (i + 1) * 3;
      pos[q] = r * ca; pos[q + 1] = y; pos[q + 2] = r * sa;
      uv[(i + 1) * 2] = .5 + ca * .5; uv[(i + 1) * 2 + 1] = .5 + sa * .5;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true;
    this.geo.computeVertexNormals();
    // кромка, откуда льётся: точка обода в сторону наклона
    const lip = new THREE.Vector3(lean.x * rTop * 1.02, this.H, lean.z * rTop * 1.02).applyMatrix4(cup.matrixWorld);
    const dirW = lean.clone().applyQuaternion(wq); dirW.y = 0; dirW.normalize();
    const vel = dirW.multiplyScalar(.55).add(new THREE.Vector3(0, -.15, 0)).multiplyScalar(1 + flow * .6);
    return { flow, lip, vel, theta, scale: s };
  }
}
