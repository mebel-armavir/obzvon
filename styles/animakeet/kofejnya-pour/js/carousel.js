/* 3D-карусель напитков.
 * Единая система: индекс → модель в центре, соседи по бокам, и вся информация (название, описание, цена,
 * состав, объём) меняются одним таймлайном GSAP. Вращение 360° перетаскиванием, свайп/стрелки/клавиши,
 * приближение при наведении, увеличение при выборе.
 */
import * as THREE from "three";

const gsap = window.gsap;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), box = new THREE.Box3();

export class Carousel {
  constructor({ scene, camera, loadModel, drinks, el, info, onTheme, onTransition, onSettled, gpu, keep = 2 }) {
    Object.assign(this, { scene, camera, loadModel, drinks, el, info, onTheme, onTransition, onSettled, gpu, keep });
    this.index = 0; this.items = drinks.map(() => null); this.pending = {}; this.busy = false; this.enabled = false;
    this.center = new THREE.Vector3(0.7, 0, 0);
    this.zoom = { v: 0 };            // 0 — обычный вид, 1 — напиток выбран (камера ближе)
    this.hover = 0;
    this.bindInput();
  }
  slot(k) {                         // k: -1 слева, 0 центр, +1 справа, ±2 за экраном
    const c = this.center, wide = innerWidth / innerHeight > 1;
    const dx = wide ? 2.2 : 1.45, dz = wide ? -1.35 : -1.6;
    // слева — панель с текстом, поэтому левый сосед уходит глубже назад, правый виден частично
    const map = wide ? { "-2": [-dx * 1.6, dz * 3.2, .3], "-1": [-dx * .7, dz * 2.4, .42], "0": [0, 0, 1], "1": [dx, dz, .6], "2": [dx * 2.2, dz * 1.4, .35] }
                     : { "-2": [-dx * 2.1, dz * 1.4, .35], "-1": [-dx, dz, .55], "0": [0, 0, 1], "1": [dx, dz, .55], "2": [dx * 2.1, dz * 1.4, .35] };
    const [x, z, s] = map[String(k)];
    return { x: c.x + x, y: 0, z: c.z + z, s };
  }
  async ensure(i) {
    i = (i + this.drinks.length) % this.drinks.length;
    if (this.items[i]) return this.pending[i] || this.items[i];
    const holder = new THREE.Group(); holder.visible = false; this.scene.add(holder);
    this.items[i] = holder;
    const done = this.pending[i] = this.build(i, holder).then(h => { delete this.pending[i]; return h; });
    return done;
  }
  async build(i, holder) {
    let model;
    try { model = await this.loadModel(this.drinks[i].model, this.drinks[i].shadow); }
    catch (e) { console.warn("Модель не загрузилась:", this.drinks[i].model); model = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1)); m.visible = false; model.add(m); }
    // нормируем размер: все напитки примерно одного визуального роста, ставим на пол (тень в размер не входит)
    const box = new THREE.Box3();
    model.updateMatrixWorld(true);
    model.traverse(o => { if (o.isMesh && !o.userData.shadow) box.expandByObject(o); });
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const k = 1.25 / Math.max(size.y, size.x * .78, size.z * .78);
    model.scale.setScalar(k);
    model.position.set(-ctr.x * k, -box.min.y * k + .03, -ctr.z * k);
    const spin = new THREE.Group(); spin.add(model); holder.add(spin);
    holder.userData = { spin, model, baseRot: 0, userRot: 0, userTilt: 0, vel: 0, hover: 0 };
    // тени запечены в текстуры и <id>_shadow.png: живые тени от 100-150 тыс. треугольников не нужны
    holder.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    holder.userData.loaded = true;
    return holder;
  }
  place(h, k, extraRot = 0) {
    const s = this.slot(k);
    h.position.set(s.x, s.y, s.z); h.scale.setScalar(s.s); h.userData.spin.rotation.y = (k === 0 ? 0 : k * -.6) + extraRot;
    h.visible = Math.abs(k) <= 1;
  }
  async start(center) {
    if (center) this.center.copy(center).setY(0);
    const n = this.drinks.length, i = this.index;
    const [c, r, l] = await Promise.all([this.ensure(i), this.ensure(i + 1), this.ensure(i - 1)]);
    [c, r, l].forEach(h => this.gpu && this.gpu.warm(h.userData.model));
    this.place(c, 0); this.place(r, 1); this.place(l, -1);
    this.onTransition && this.onTransition(this.drinks[i], { duration: 2, delay: .15 });
    // кинематографичное появление: модели «вырастают» из лужи
    [l, c, r].forEach((h, j) => {
      h.visible = true; const s = h.scale.x;
      gsap.fromTo(h.scale, { x: s * .2, y: s * .2, z: s * .2 }, { x: s, y: s, z: s, duration: 1.4, delay: .15 * j, ease: "expo.out" });
      gsap.fromTo(h.position, { y: -.6 }, { y: 0, duration: 1.4, delay: .15 * j, ease: "expo.out" });
      gsap.fromTo(h.userData.spin.rotation, { y: h.userData.spin.rotation.y - 2.4 }, { y: h.userData.spin.rotation.y, duration: 1.8, delay: .15 * j, ease: "power3.out" });
    });
    this.writeInfo(i, true);
    this.enabled = true;
    // остальные модели догружаем в фоне по одной, с паузами — чтобы разбор файлов не дёргал анимацию
    const order = []; for (let k = 2; k <= n / 2; k++) order.push(i + k, i - k);
    const next = () => { if (!order.length) return; const j = order.shift();
      Promise.resolve(this.ensure(j)).then(() => setTimeout(() => (window.requestIdleCallback || setTimeout)(next), 250)); };
    setTimeout(next, 1800);
    setTimeout(() => this.settle(), 2500);
  }
  ring(a, b) { const n = this.drinks.length, d = Math.abs(a - b) % n; return Math.min(d, n - d); }
  // видеопамять: текстуры держим только у напитков рядом с текущим, ближайших подгружаем заранее
  settle() {
    if (!this.gpu) return;
    this.items.forEach((h, j) => {
      if (!h || !h.userData.loaded) return;
      const d = this.ring(j, this.index);
      if (d <= this.keep) this.gpu.warm(h.userData.model); else if (!h.visible) this.gpu.release(h.userData.model);
    });
    this.onSettled && this.onSettled(this.index);
  }
  go(dir) {
    if (!this.enabled) return;
    if (this.busy) { this.queued = dir; return; }          // нажали во время перехода — выполним сразу после него
    this.busy = true;
    const n = this.drinks.length, i = this.index, ni = (i + dir + n) % n;
    Promise.all([this.ensure(i - dir), this.ensure(i), this.ensure(ni), this.ensure(ni + dir)]).then(([far, cur, nxt, incoming]) => {
      if (this.zoom.v > 0) this.setZoom(0);
      [nxt, incoming].forEach(h => this.gpu && this.gpu.warm(h.userData.model));   // обычно уже загружены заранее
      // палитра фона начинает перетекать вместе с вылетом новой модели и заканчивается, когда она встаёт в центр
      this.onTransition && this.onTransition(this.drinks[ni], { duration: 1.5, delay: .2 });
      const tl = gsap.timeline({ defaults: { ease: "power3.inOut" }, onComplete: () => {
        this.busy = false;
        if (this.queued) { const q = this.queued; this.queued = 0; this.go(q); } else setTimeout(() => this.settle(), 60);
      } });
      const out = this.slot(-dir * 2), side = this.slot(-dir), mid = this.slot(0), ns = this.slot(dir), from = this.slot(dir * 2);
      // 1. текущая модель вращается и улетает в сторону
      tl.to(cur.userData.spin.rotation, { y: cur.userData.spin.rotation.y - dir * 3.4, duration: 1.15, ease: "power2.in" }, 0)
        .to(cur.position, { x: out.x, z: out.z + 1.2, y: .35, duration: 1.15, ease: "power3.in" }, 0)
        .to(cur.scale, { x: out.s, y: out.s, z: out.s, duration: 1.15, ease: "power3.in" }, 0)
        .set(cur, { visible: false });
      // соседняя с другой стороны уходит дальше
      tl.to(far.position, { x: out.x * 1.3, z: out.z, duration: .9 }, 0).to(far.scale, { x: .2, y: .2, z: .2, duration: .9 }, 0).set(far, { visible: false });
      // 2. следующая выезжает в центр, приближается и поворачивается, показывая форму
      nxt.visible = true;
      tl.to(nxt.position, { x: mid.x, z: mid.z, y: 0, duration: 1.35, ease: "power3.out" }, .3)
        .to(nxt.scale, { x: 1, y: 1, z: 1, duration: 1.35, ease: "power3.out" }, .3)
        .fromTo(nxt.userData.spin.rotation, { y: dir * 2.6 }, { y: -dir * .35, duration: 1.35, ease: "power3.out" }, .3)
        .to(nxt.userData.spin.rotation, { y: 0, duration: 1.1, ease: "elastic.out(1, .55)" }, 1.6);
      nxt.userData.userRot = 0; nxt.userData.userTilt = 0;
      // 3. новая соседняя появляется издалека
      this.place(incoming, dir * 2); incoming.visible = true;
      tl.to(incoming.position, { x: ns.x, z: ns.z, duration: 1.2, ease: "power3.out" }, .45)
        .to(incoming.scale, { x: ns.s, y: ns.s, z: ns.s, duration: 1.2, ease: "power3.out" }, .45);
      this.index = ni;
      this.writeInfo(ni, false, dir);
    });
  }
  writeInfo(i, first, dir = 1) {
    const d = this.drinks[i], I = this.info;
    const parts = [I.key, I.name, I.desc, I.price, I.meta, I.feats].filter(Boolean);
    const fill = () => {
      I.key.innerHTML = d.name.split(" ").map(w => `<span class="w">${[...w].map(ch => `<span>${ch}</span>`).join("")}</span>`).join(" ");
      I.name.textContent = d.key; I.desc.textContent = d.desc;
      I.price.innerHTML = `${d.price}<small> ₽</small>`;
      I.comp.textContent = d.comp; I.vol.textContent = d.volume;
      I.count.textContent = `${String(i + 1).padStart(2, "0")} / ${String(this.drinks.length).padStart(2, "0")}`;
      if (I.hit) I.hit.hidden = !d.hit;
      if (I.dots) [...I.dots.children].forEach((b, k) => b.classList.toggle("on", k === i));
      this.onTheme && this.onTheme(d);
    };
    if (first) {
      fill();
      gsap.from(I.key.querySelectorAll(".w > span"), { yPercent: 110, opacity: 0, duration: 1, stagger: .035, ease: "expo.out", delay: .4 });
      gsap.from(parts.slice(1), { y: 24, opacity: 0, duration: .9, stagger: .08, ease: "power3.out", delay: .6 });
      return;
    }
    const tl = gsap.timeline();
    tl.to(I.key.querySelectorAll(".w > span"), { yPercent: -110 * dir, opacity: 0, duration: .45, stagger: .02, ease: "power2.in" }, 0)
      .to(parts.slice(1), { y: -16, opacity: 0, duration: .4, stagger: .04, ease: "power2.in" }, 0)
      .add(fill)
      .add(() => gsap.fromTo(I.key.querySelectorAll(".w > span"), { yPercent: 110 * dir, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .9, stagger: .035, ease: "expo.out" }))
      .fromTo(parts.slice(1), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .07, ease: "power3.out" }, "<.1")
      .fromTo(I.price, { scale: .8 }, { scale: 1, duration: .9, ease: "back.out(2)" }, "<.1");
  }
  setZoom(v) {
    gsap.to(this.zoom, { v, duration: 1.1, ease: "power3.inOut" });
    this.el.classList.toggle("zoomed", v > 0);
  }
  current() { return this.items[this.index]; }
  pick(x, y) {
    const h = this.current(); if (!h || !h.visible) return false;
    ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, this.camera);
    // попадание по габаритам модели, а не по 150 тыс. треугольников на каждое движение мыши
    box.makeEmpty(); h.traverse(o => { if (o.isMesh && !o.userData.shadow) { o.geometry.boundingBox || o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    return ray.ray.intersectsBox(box);
  }
  bindInput() {
    const el = this.el; let down = null, moved = 0, lastX = 0, lastT = 0;
    el.addEventListener("pointerdown", e => {
      if (!this.enabled || e.target.closest("button,a")) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), onModel: this.pick(e.clientX, e.clientY) }; moved = 0; lastX = e.clientX; lastT = down.t;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", e => {
      if (!this.enabled) return;
      const h = this.current();
      if (!down) {                                    // наведение проверяем не чаще раза в кадр
        if (this.hoverQ) return; this.hoverQ = requestAnimationFrame(() => { this.hoverQ = 0;
          this.hover = this.pick(e.clientX, e.clientY) ? 1 : 0; el.style.cursor = this.hover ? "grab" : ""; });
        return;
      }
      const dx = e.clientX - lastX, now = performance.now();
      moved += Math.abs(dx) + Math.abs(e.movementY || 0);
      if (h) {                                       // вращение на 360° и наклон для других ракурсов
        h.userData.userRot += dx * .011;
        h.userData.userTilt = Math.max(-.55, Math.min(.55, h.userData.userTilt + (e.movementY || 0) * .006));
        h.userData.vel = dx * .011 / Math.max((now - lastT) / 16.7, .5);
      }
      lastX = e.clientX; lastT = now; el.style.cursor = "grabbing";
    });
    const up = e => {
      if (!down) return;
      const dt = performance.now() - down.t, dx = e.clientX - down.x;
      const touch = e.pointerType !== "mouse";
      if (touch && Math.abs(dx) > 55 && dt < 420) { const h = this.current(); if (h) h.userData.vel = 0; this.go(dx < 0 ? 1 : -1); }   // быстрый свайп — следующий напиток
      else if (!touch && !down.onModel && Math.abs(dx) > 70 && dt < 700) this.go(dx < 0 ? 1 : -1);   // мышью: протянуть мимо напитка
      else if (moved < 6 && dt < 400 && down.onModel) this.setZoom(this.zoom.v > .5 ? 0 : 1);     // выбор
      down = null; el.style.cursor = "";
    };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", () => { down = null; });
    addEventListener("keydown", e => {
      if (!this.enabled) return;
      if (e.key === "ArrowRight") this.go(1); if (e.key === "ArrowLeft") this.go(-1);
      if (e.key === "Escape" && this.zoom.v > .5) this.setZoom(0);
    });
  }
  update(dt, t) {
    this.items.forEach((h, i) => {
      if (!h || !h.visible) return;
      const u = h.userData, isC = i === this.index;
      if (isC) {
        u.hover += ((this.hover ? 1 : 0) - u.hover) * Math.min(1, dt * 6);
        u.userRot += u.vel; u.vel *= .93;                                   // инерция после броска
        if (Math.abs(u.vel) < .0005) u.userRot += dt * .12;                 // медленное вращение на витрине
        u.userTilt *= .97;
      }
      u.model.rotation.y = u.userRot;
      u.model.rotation.x = u.userTilt * .6;
      u.model.position.y = u.model.position.y;
      const hs = 1 + u.hover * .07 + (isC ? this.zoom.v * .12 : 0);
      u.spin.scale.setScalar(hs);
      u.spin.position.y = Math.sin(t * 1.3 + i) * .015;
    });
  }
}
