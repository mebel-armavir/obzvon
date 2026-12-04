import * as THREE from 'three'
import type { FaceCapture, HairSettings } from '../../types/avatar'

/** Опорная точка головы (шарнир шеи) в координатах тела — совпадает с генератором тела */
export const HEAD_PIVOT = new THREE.Vector3(0, 1.44, -0.012)

/** Детерминированный генератор случайных чисел: образ не «прыгает» при перерисовке */
export function rng(seed = 1) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

// --- форма «чистой» головы (как в scripts/build-body.mjs, без черт лица) ---
type V3 = [number, number, number]
function ellipsoidSd(p: V3, c: V3, r: V3) {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2]
  const k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2])
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}
function capsuleSd(p: V3, a: V3, b: V3, r1: number, r2: number) {
  const pa = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const h = Math.max(0, Math.min(1, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2)))
  return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - (r1 + (r2 - r1) * h)
}
const sminJs = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
/** Расстояние до поверхности головы; точка в координатах головы (от шарнира шеи) */
function plainHeadSd(q: V3) {
  const p: V3 = [q[0] + HEAD_PIVOT.x, q[1] + HEAD_PIVOT.y, q[2] + HEAD_PIVOT.z]
  let d = ellipsoidSd(p, [0, 1.555, -0.01], [0.077, 0.1, 0.095])
  d = sminJs(d, ellipsoidSd(p, [0, 1.5, 0.022], [0.066, 0.075, 0.075]), 0.04)
  d = sminJs(d, capsuleSd(p, [0, 1.485, 0.02], [0, 1.432, 0.05], 0.058, 0.026), 0.04)
  return d
}
/** Глубина передней поверхности головы в точке (x, y): трассировка луча спереди назад */
function headFrontZ(x: number, y: number): number | null {
  let z = 0.2
  for (let i = 0; i < 64; i++) {
    const d = plainHeadSd([x, y, z])
    if (d < 0.0003) return z
    z -= Math.max(d, 0.0008)
    if (z < -0.05) return null
  }
  return null
}

/** 3D-сетка лица из точек реконструкции, подогнанная под голову базового тела */
export function buildFaceGeometry(face: FaceCapture, opt: { depth: number; scale: number; offsetY: number }) {
  const P = face.points
  const n = P.length / 3
  const at = (i: number) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]
  const eyes = [33, 263, 133, 362].map(at)
  const eu = eyes.reduce((s, p) => s + p[0], 0) / 4
  const ev = eyes.reduce((s, p) => s + p[1], 0) / 4
  const L = at(234), R = at(454)
  const width = Math.hypot(R[0] - L[0], R[1] - L[1])
  const S = (0.132 * opt.scale) / width
  // вертикаль: подбородок с фото ставим на подбородок головы, глаза — по пропорциям лица
  const chin = at(152)
  const CHIN_Y = 1.414 - HEAD_PIVOT.y
  const eyeY = THREE.MathUtils.clamp(CHIN_Y + (chin[1] - ev) * S, 0.085, 0.112)
  const wRef = (L[2] + R[2]) / 2

  // овал лица — для мягкого затухания краёв
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  for (let i = 0; i < Math.min(n, 468); i++) {
    const [u, v] = at(i)
    minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v)
  }
  const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2, ru = (maxU - minU) / 2, rv = (maxV - minV) / 2

  const pos = new Float32Array(n * 3)
  const uv = new Float32Array(n * 2)
  const fade = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const [u, v, w] = at(i)
    pos[i * 3] = (u - eu) * S
    pos[i * 3 + 1] = -(v - ev) * S + eyeY + opt.offsetY
    pos[i * 3 + 2] = -(w - wRef) * S * opt.depth
    uv[i * 2] = u
    uv[i * 2 + 1] = 1 - v
    const r = Math.hypot((u - cu) / ru, (v - cv) / rv)
    fade[i] = THREE.MathUtils.smoothstep(1.02 - r, 0, 0.3)
  }
  // «обтягиваем» края лица по поверхности головы: центр сохраняет рельеф с фото,
  // а к краям сетка плавно ложится на голову — без ступеньки и двойного контура
  const head = new Float32Array(n).fill(NaN)
  let off = 0, offN = 0
  for (let i = 0; i < n; i++) {
    const hz = headFrontZ(pos[i * 3], pos[i * 3 + 1])
    if (hz === null) continue
    head[i] = hz
    if (fade[i] < 0.35) { off += hz - pos[i * 3 + 2]; offN++ }
  }
  off = offN ? off / offN : 0.03
  for (let i = 0; i < n; i++) {
    const fz = pos[i * 3 + 2] + off
    const hz = head[i]
    const k = THREE.MathUtils.smoothstep(fade[i], 0.05, 0.6)
    pos[i * 3 + 2] = Number.isNaN(hz) ? fz : hz + 0.0012 + (fz - hz - 0.0012) * k
  }

  // границы лица — по ним голова гасит свой контур под лицом
  let top = -Infinity, halfW = 0
  for (let i = 0; i < n; i++) if (fade[i] > 0.5) { top = Math.max(top, pos[i * 3 + 1]); halfW = Math.max(halfW, Math.abs(pos[i * 3])) }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1))
  g.setIndex(face.triangles)
  g.computeVertexNormals()
  // Delaunay обходит треугольники в своём порядке — разворачиваем нормали к зрителю
  const nor = g.getAttribute('normal') as THREE.BufferAttribute
  let sz = 0
  for (let i = 0; i < n; i++) sz += nor.getZ(i)
  if (sz < 0) {
    const idx = g.getIndex()!.array as Uint32Array | Uint16Array
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
    g.computeVertexNormals()
  }
  g.userData = { top, halfW }
  return g
}

/** Равномерные точки на поверхности (по площади треугольников) */
export function samplePoints(geoms: THREE.BufferGeometry[], count: number, seed = 7, withUv = false) {
  const rand = rng(seed)
  const tris: { g: THREE.BufferGeometry; a: number; b: number; c: number; area: number }[] = []
  let total = 0
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3()
  for (const g of geoms) {
    const p = g.getAttribute('position')
    const idx = g.getIndex()
    const tc = idx ? idx.count / 3 : p.count / 3
    for (let t = 0; t < tc; t++) {
      const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
      va.fromBufferAttribute(p, a); vb.fromBufferAttribute(p, b); vc.fromBufferAttribute(p, c)
      const area = vb.clone().sub(va).cross(vc.clone().sub(va)).length() / 2
      total += area
      tris.push({ g, a, b, c, area: total })
    }
  }
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), seeds = new Float32Array(count)
  const uvs = withUv ? new Float32Array(count * 2) : null
  const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    const r = rand() * total
    let lo = 0, hi = tris.length - 1
    while (lo < hi) { const m = (lo + hi) >> 1; if (tris[m].area < r) lo = m + 1; else hi = m }
    const t = tris[lo]
    let u = rand(), v = rand()
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    const w = 1 - u - v
    const p = t.g.getAttribute('position'), nAttr = t.g.getAttribute('normal')
    va.fromBufferAttribute(p, t.a); vb.fromBufferAttribute(p, t.b); vc.fromBufferAttribute(p, t.c)
    pos[i * 3] = va.x * w + vb.x * u + vc.x * v
    pos[i * 3 + 1] = va.y * w + vb.y * u + vc.y * v
    pos[i * 3 + 2] = va.z * w + vb.z * u + vc.z * v
    if (nAttr) {
      na.fromBufferAttribute(nAttr, t.a); nb.fromBufferAttribute(nAttr, t.b); nc.fromBufferAttribute(nAttr, t.c)
      const nn = na.multiplyScalar(w).add(nb.multiplyScalar(u)).add(nc.multiplyScalar(v)).normalize()
      nor.set([nn.x, nn.y, nn.z], i * 3)
    }
    if (uvs) {
      const uvA = t.g.getAttribute('uv')
      uvs[i * 2] = uvA.getX(t.a) * w + uvA.getX(t.b) * u + uvA.getX(t.c) * v
      uvs[i * 2 + 1] = uvA.getY(t.a) * w + uvA.getY(t.b) * u + uvA.getY(t.c) * v
    }
    seeds[i] = rand()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aNormal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  if (uvs) g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  return g
}

/**
 * Причёска из светящихся нитей в координатах головы.
 * Волосы растут прядями: у каждой пряди есть ведущая нить, остальные нити пряди
 * повторяют её и к кончику сходятся. По умолчанию — короткие виски и затылок,
 * объёмный верх, чёлка поднята вверх и чуть набок.
 */
export function buildHair(h: HairSettings, count: number) {
  const rand = rng(42)
  const SEG = 8
  const C = new THREE.Vector3(0, 0.115, 0.002) // центр черепа относительно шарнира
  const R = new THREE.Vector3(0.081, 0.104, 0.099)
  const up = new THREE.Vector3(0, 1, 0)

  const onScalp = (out: THREE.Vector3, nrm: THREE.Vector3) => {
    for (let k = 0; k < 50; k++) {
      const th = Math.acos(1 - 2 * rand()), ph = rand() * Math.PI * 2
      nrm.set(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph))
      out.set(C.x + nrm.x * R.x, C.y + nrm.y * R.y, C.z + nrm.z * R.z)
      const hairline = nrm.z > 0.25 ? 0.172 - Math.abs(nrm.x) * 0.02 : 0.07 + Math.max(0, nrm.z) * 0.32
      if (out.y < hairline) continue
      if (Math.abs(nrm.x) > 0.88 && out.y < 0.14) continue // над ушами
      return true
    }
    return false
  }
  const keepOut = (v: THREE.Vector3, min = 1.015) => {
    const q = v.clone().sub(C).divide(R)
    if (q.length() < min) v.copy(C).add(q.setLength(min).multiply(R))
  }

  /** путь ведущей нити пряди */
  const guidePath = (root: THREE.Vector3, nrm: THREE.Vector3) => {
    const front = THREE.MathUtils.clamp(nrm.z, 0, 1)
    // 0 — виски/затылок, 1 — макушка; спереди (чёлка) всегда «верх»
    const top = Math.max(THREE.MathUtils.smoothstep(nrm.y, 0.05, 0.65), THREE.MathUtils.smoothstep(nrm.z, 0.1, 0.3))
    // короткие стороны, длинный верх, чёлка ещё длиннее
    const len = (0.009 + 0.042 * top * (0.8 + 0.45 * front)) * h.length * (0.85 + rand() * 0.3)
    const dir = new THREE.Vector3()
    if (top < 0.35) {
      // виски и затылок: прижаты к голове, направлены вниз-назад по коже
      dir.set(0, -1, -0.6).projectOnPlane(nrm).normalize().addScaledVector(nrm, 0.25)
    } else {
      // верх: от кожи вверх, вперёд и немного набок
      dir.copy(nrm).multiplyScalar(0.5).addScaledVector(up, (0.28 + 0.55 * front) * h.lift).add(new THREE.Vector3(0.26, 0, 0.2 + front * 0.12))
    }
    dir.normalize()
    const pts = [root.clone().addScaledVector(nrm, -0.001)]
    const cur = pts[0].clone()
    const bendUp = top >= 0.35 ? 0.05 * h.lift : 0
    for (let s = 0; s < SEG; s++) {
      dir.y += bendUp
      dir.x += (rand() - 0.5) * 0.25 * h.messy
      dir.z += (rand() - 0.5) * 0.2 * h.messy
      dir.normalize()
      cur.addScaledVector(dir, len / SEG)
      keepOut(cur, top < 0.35 ? 1.01 : 1.02)
      pts.push(cur.clone())
    }
    return pts
  }

  const guides: { root: THREE.Vector3; pts: THREE.Vector3[] }[] = []
  const nG = Math.round(220 * Math.sqrt(h.density))
  const r0 = new THREE.Vector3(), n0 = new THREE.Vector3()
  for (let i = 0; i < nG; i++) if (onScalp(r0, n0)) guides.push({ root: r0.clone(), pts: guidePath(r0, n0) })

  const pos: number[] = [], ts: number[] = [], seeds: number[] = []
  const n = Math.round(count * h.density)
  const p = new THREE.Vector3(), nrm = new THREE.Vector3(), off = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    if (!onScalp(p, nrm)) continue
    let best = guides[0], bd = Infinity
    for (const g of guides) { const d = g.root.distanceToSquared(p); if (d < bd) { bd = d; best = g } }
    off.copy(p).sub(best.root)
    const clump = 0.45 + rand() * 0.35
    const lenK = 0.8 + rand() * 0.35
    const sd = rand()
    for (let s = 0; s < SEG; s++) {
      const t0 = s / SEG, t1 = (s + 1) / SEG
      a.copy(best.pts[0]).lerp(best.pts[s], lenK).addScaledVector(off, 1 - clump * t0)
      b.copy(best.pts[0]).lerp(best.pts[s + 1], lenK).addScaledVector(off, 1 - clump * t1)
      keepOut(a); keepOut(b)
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z)
      ts.push(t0, t1)
      seeds.push(sd, sd)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1))
  return g
}
