/* Объёмные 3D-детали сцены: кофейные зёрна (с бороздкой) и палочки корицы (свёрнутая кора).
 * Настоящая геометрия, освещается сценой; медленно парят и вращаются. */
import * as THREE from "three";

// Зерно: эллипсоид, плоская сторона с S-образной бороздкой
function beanGeometry() {
  const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    x *= .78; z *= .56;
    if (z > 0) z *= .62;                                         // уплощаем «живот» зерна
    const curve = Math.sin(y * 2.4) * .09;                       // бороздка слегка изогнута
    const d = Math.abs(x - curve);
    if (z > 0) z -= Math.exp(-(d * d) / .006) * .2 * (1 - y * y * .6);
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

// Палочка корицы: спираль коры (2 витка) вытянута в длину, неровный край
function cinnamonGeometry() {
  const s = new THREE.Shape(), turns = 2.15, N = 90, t0 = .25;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const a = t0 + i / N * turns * Math.PI * 2, r = .5 - i / N * .24;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const th = .055;
  s.moveTo(pts[0].x, pts[0].y);
  pts.forEach(q => s.lineTo(q.x, q.y));
  for (let i = N; i >= 0; i--) {
    const a = t0 + i / N * turns * Math.PI * 2, r = .5 - i / N * .24 - th;
    s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 5.2, bevelEnabled: true, bevelThickness: .03, bevelSize: .02, bevelSegments: 2, curveSegments: 4, steps: 26 });
  g.translate(0, 0, -2.6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {                       // лёгкая неровность коры по длине
    const z = p.getZ(i), k = 1 + Math.sin(z * 3.1) * .025 + Math.sin(z * 7.3 + 1) * .015;
    p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

export class Props {
  constructor(scene, { beans = 16, sticks = 2, shadows = true, size = 1 } = {}) {
    this.shadows = shadows; this.size = size;
    this.group = new THREE.Group(); scene.add(this.group);
    this.items = [];
    const beanMat = new THREE.MeshPhysicalMaterial({ color: 0x3a1d0d, roughness: .38, clearcoat: .7, clearcoatRoughness: .25, sheen: .4, sheenColor: new THREE.Color(0x8a4a20) });
    const barkMat = new THREE.MeshPhysicalMaterial({ color: 0x8a4521, roughness: .72, sheen: .5, sheenColor: new THREE.Color(0xd08850), side: THREE.DoubleSide });
    this.beanGeo = beanGeometry(); this.stickGeo = cinnamonGeometry();
    for (let i = 0; i < beans; i++) this.add(new THREE.Mesh(this.beanGeo, beanMat), .07 + Math.random() * .05);
    for (let i = 0; i < sticks; i++) this.add(new THREE.Mesh(this.stickGeo, barkMat), .11 + Math.random() * .03);
  }
  add(mesh, s) {
    mesh.scale.setScalar(s * this.size); mesh.castShadow = this.shadows;
    mesh.rotation.set(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3);
    this.group.add(mesh);
    this.items.push({ mesh, home: new THREE.Vector3(), spin: new THREE.Vector3((Math.random() - .5) * .6, (Math.random() - .5) * .6, (Math.random() - .5) * .4), ph: Math.random() * 6.3 });
  }
  // раскладываем вокруг точки: эллипс rx×ry×rz, центр c; не ближе minR к центру
  // avoid: [{ p: Vector3, r }] — зоны, куда детали не ставим (чашка, напиток)
  scatter(c, rx, ry, rz, minR = .35, avoid = []) {
    this.items.forEach(it => {
      let v, tries = 0;
      do { v = new THREE.Vector3((Math.random() * 2 - 1) * rx, (Math.random() * 2 - 1) * ry, (Math.random() * 2 - 1) * rz); tries++; }
      while (tries < 200 && (Math.hypot(v.x / rx, v.y / ry) < minR || avoid.some(a => a.p.distanceTo(v.clone().add(c)) < a.r)));
      it.home.copy(c).add(v);
      it.mesh.position.copy(it.home);
    });
  }
  update(dt, t) {
    this.items.forEach(it => {
      it.mesh.rotation.x += it.spin.x * dt; it.mesh.rotation.y += it.spin.y * dt; it.mesh.rotation.z += it.spin.z * dt;
      it.mesh.position.y = it.home.y + Math.sin(t * .7 + it.ph) * .06;
      it.mesh.position.x = it.home.x + Math.cos(t * .5 + it.ph) * .03;
    });
  }
}
