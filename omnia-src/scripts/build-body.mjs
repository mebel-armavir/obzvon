// Генерирует базовое тело неонового аватара (public/models/omnia-body.glb).
// Тело описано функцией расстояния (SDF) из анатомических примитивов с мягким
// объединением, поверхность строится марширующими кубами. Две сетки: Body и Head
// (голова отдельно, чтобы поворачивать её вокруг шеи). Без сторонних моделей.
import { writeFileSync, mkdirSync } from 'node:fs'
import { edgeTable, triTable } from 'three/examples/jsm/objects/MarchingCubes.js'

// ---------- примитивы ----------
const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z)
function roundCone(p, a, b, r1, r2) {
  // конус со скруглёнными концами между a и b (iq)
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2]
  const l2 = bax * bax + bay * bay + baz * baz
  const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2
  const pax = p[0] - a[0], pay = p[1] - a[1], paz = p[2] - a[2]
  const y = pax * bax + pay * bay + paz * baz
  const z = y - l2
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y
  const x2 = xx * xx + xy * xy + xz * xz, y2 = y * y * l2, z2 = z * z * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1
}
function ellipsoid(p, c, r) {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2]
  const k0 = len(x, y, z)
  const k1 = len(x / r[0], y / r[1], z / r[2])
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const smax = (a, b, k) => -smin(-a, -b, k)

// зеркальная пара: x берём по модулю
const mir = (p) => [Math.abs(p[0]), p[1], p[2]]

// ---------- тело (рост ~1.65 м, ступни на y=0, лицо смотрит в +z) ----------
function bodySDF(p) {
  const m = mir(p)
  let d = ellipsoid(p, [0, 1.2, 0], [0.158, 0.165, 0.096]) // грудная клетка
  d = smin(d, ellipsoid(p, [0, 1.035, 0.004], [0.134, 0.13, 0.08]), 0.06) // живот
  d = smin(d, ellipsoid(p, [0, 0.905, -0.004], [0.13, 0.1, 0.088]), 0.06) // таз
  d = smin(d, ellipsoid(m, [0.06, 0.87, -0.04], [0.062, 0.07, 0.05]), 0.04) // ягодицы
  d = smin(d, ellipsoid(m, [0.07, 1.245, 0.04], [0.072, 0.05, 0.03]), 0.04) // грудные
  d = smin(d, roundCone(m, [0.03, 1.375, -0.012], [0.168, 1.34, -0.012], 0.048, 0.046), 0.05) // трапеция
  d = smin(d, roundCone(p, [0, 1.31, -0.008], [0, 1.4, -0.016], 0.054, 0.046), 0.03) // шея
  d = smin(d, ellipsoid(m, [0.192, 1.302, -0.004], [0.056, 0.06, 0.055]), 0.03) // дельты
  // руки (отдельное мягкое объединение, чтобы не слипались с корпусом)
  let arm = roundCone(m, [0.198, 1.3, -0.006], [0.232, 1.04, -0.018], 0.046, 0.035) // плечо
  arm = smin(arm, ellipsoid(m, [0.206, 1.2, -0.004], [0.038, 0.075, 0.04]), 0.03) // бицепс/трицепс
  arm = smin(arm, roundCone(m, [0.232, 1.04, -0.018], [0.25, 0.8, 0.022], 0.035, 0.024), 0.02) // предплечье
  arm = smin(arm, ellipsoid(m, [0.24, 0.96, -0.01], [0.034, 0.06, 0.036]), 0.02)
  arm = smin(arm, ellipsoid(m, [0.257, 0.735, 0.032], [0.019, 0.052, 0.038]), 0.022) // кисть
  arm = smin(arm, roundCone(m, [0.256, 0.75, 0.065], [0.245, 0.705, 0.075], 0.011, 0.009), 0.01) // большой палец
  d = smin(d, arm, 0.035)
  // ноги
  let leg = roundCone(m, [0.082, 0.88, 0.0], [0.084, 0.47, 0.004], 0.07, 0.045) // бедро
  leg = smin(leg, ellipsoid(m, [0.083, 0.47, 0.02], [0.04, 0.035, 0.035]), 0.02) // колено
  leg = smin(leg, roundCone(m, [0.085, 0.47, 0.0], [0.08, 0.075, -0.012], 0.046, 0.028), 0.02) // голень
  leg = smin(leg, ellipsoid(m, [0.086, 0.35, -0.028], [0.043, 0.09, 0.044]), 0.04) // икра
  let foot = roundCone(m, [0.08, 0.045, -0.035], [0.094, 0.026, 0.125], 0.036, 0.026)
  foot = smin(foot, ellipsoid(m, [0.09, 0.03, 0.06], [0.04, 0.03, 0.07]), 0.02)
  leg = smin(leg, foot, 0.03)
  d = smin(d, leg, 0.05)
  return smax(d, -p[1], 0.01) // срез по полу
}

// ---------- голова (опорная точка — основание черепа) ----------
function headSDF(p, features = true) {
  const m = mir(p)
  let d = ellipsoid(p, [0, 1.555, -0.01], [0.077, 0.1, 0.095]) // череп
  d = smin(d, ellipsoid(p, [0, 1.5, 0.022], [0.066, 0.075, 0.075]), 0.04) // лицевая часть
  d = smin(d, roundCone(p, [0, 1.485, 0.02], [0, 1.432, 0.05], 0.058, 0.026), 0.04) // челюсть/подбородок
  d = smin(d, ellipsoid(m, [0.079, 1.525, -0.006], [0.011, 0.03, 0.019]), 0.008) // уши
  if (features) {
    d = smin(d, ellipsoid(m, [0.048, 1.505, 0.058], [0.026, 0.024, 0.02]), 0.025) // скулы
    d = smin(d, roundCone(p, [0, 1.548, 0.086], [0, 1.5, 0.108], 0.011, 0.016), 0.012) // нос
    d = smin(d, ellipsoid(m, [0.03, 1.568, 0.082], [0.026, 0.009, 0.012]), 0.012) // надбровья
    d = smax(d, -ellipsoid(m, [0.031, 1.543, 0.094], [0.017, 0.011, 0.012]), 0.012) // глазницы
    d = smin(d, ellipsoid(m, [0.031, 1.543, 0.084], [0.011, 0.008, 0.009]), 0.004) // глаза
    d = smin(d, ellipsoid(p, [0, 1.47, 0.083], [0.022, 0.009, 0.011]), 0.01) // губы
  }
  d = smin(d, roundCone(p, [0, 1.43, -0.03], [0, 1.41, -0.018], 0.038, 0.044), 0.03) // верх шеи
  return smax(d, 1.41 - p[1], 0.01)
}

// ---------- марширующие кубы со сваркой вершин по рёбрам ----------
function polygonize(sdf, min, max, step) {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1
  const ny = Math.ceil((max[1] - min[1]) / step) + 1
  const nz = Math.ceil((max[2] - min[2]) / step) + 1
  const field = new Float32Array(nx * ny * nz)
  const idx = (i, j, k) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        field[idx(i, j, k)] = sdf([min[0] + i * step, min[1] + j * step, min[2] + k * step])

  const pos = [], nor = [], ind = []
  const edgeMap = new Map()
  const cornerOff = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]]
  const edgeCorners = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]
  const grad = (x, y, z) => {
    const e = step * 0.5
    const gx = sdf([x + e, y, z]) - sdf([x - e, y, z])
    const gy = sdf([x, y + e, z]) - sdf([x, y - e, z])
    const gz = sdf([x, y, z + e]) - sdf([x, y, z - e])
    const l = len(gx, gy, gz) || 1
    return [gx / l, gy / l, gz / l]
  }
  const vals = new Float32Array(8)
  const edgeVert = new Int32Array(12)
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let cube = 0
        for (let c = 0; c < 8; c++) {
          const o = cornerOff[c]
          vals[c] = field[idx(i + o[0], j + o[1], k + o[2])]
          if (vals[c] < 0) cube |= 1 << c
        }
        const edges = edgeTable[cube]
        if (!edges) continue
        for (let e = 0; e < 12; e++) {
          if (!(edges & (1 << e))) continue
          const [c0, c1] = edgeCorners[e]
          const o0 = cornerOff[c0], o1 = cornerOff[c1]
          const g0 = idx(i + o0[0], j + o0[1], k + o0[2]), g1 = idx(i + o1[0], j + o1[1], k + o1[2])
          const key = g0 < g1 ? g0 * 8 + (g1 - g0 === 1 ? 0 : g1 - g0 === nx ? 1 : 2) : g1 * 8 + (g0 - g1 === 1 ? 0 : g0 - g1 === nx ? 1 : 2)
          let v = edgeMap.get(key)
          if (v === undefined) {
            const t = vals[c0] / (vals[c0] - vals[c1])
            const x = min[0] + (i + o0[0] + (o1[0] - o0[0]) * t) * step
            const y = min[1] + (j + o0[1] + (o1[1] - o0[1]) * t) * step
            const z = min[2] + (k + o0[2] + (o1[2] - o0[2]) * t) * step
            v = pos.length / 3
            pos.push(x, y, z)
            nor.push(...grad(x, y, z))
            edgeMap.set(key, v)
          }
          edgeVert[e] = v
        }
        const base = cube * 16
        for (let t = 0; triTable[base + t] !== -1; t += 3) {
          // порядок обхода для внешних нормалей
          ind.push(edgeVert[triTable[base + t]], edgeVert[triTable[base + t + 2]], edgeVert[triTable[base + t + 1]])
        }
      }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), ind: new Uint32Array(ind) }
}

// ---------- запись GLB ----------
function writeGLB(meshes, file) {
  const chunks = []
  let offset = 0
  const bufferViews = [], accessors = [], gltfMeshes = [], nodes = []
  const pushView = (arr, target) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)
    const pad = (4 - (bytes.length % 4)) % 4
    chunks.push(bytes, new Uint8Array(pad))
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target })
    offset += bytes.length + pad
    return bufferViews.length - 1
  }
  meshes.forEach((m) => {
    const p = m.pos
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < p.length; i += 3)
      for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[i + a]); mx[a] = Math.max(mx[a], p[i + a]) }
    const pv = pushView(p, 34962), nv = pushView(m.nor, 34962), iv = pushView(m.ind, 34963)
    accessors.push({ bufferView: pv, componentType: 5126, count: p.length / 3, type: 'VEC3', min: mn, max: mx })
    accessors.push({ bufferView: nv, componentType: 5126, count: m.nor.length / 3, type: 'VEC3' })
    accessors.push({ bufferView: iv, componentType: 5125, count: m.ind.length, type: 'SCALAR' })
    const a = accessors.length
    gltfMeshes.push({ name: m.name, primitives: [{ attributes: { POSITION: a - 3, NORMAL: a - 2 }, indices: a - 1 }] })
    nodes.push({ name: m.name, mesh: gltfMeshes.length - 1, ...(m.translation ? { translation: m.translation } : {}) })
  })
  const json = {
    asset: { version: '2.0', generator: 'OMNIA body generator' },
    scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes, meshes: gltfMeshes, accessors, bufferViews, buffers: [{ byteLength: offset }],
  }
  let jsonBytes = Buffer.from(JSON.stringify(json))
  const jpad = (4 - (jsonBytes.length % 4)) % 4
  jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(jpad, 0x20)])
  const bin = Buffer.concat(chunks.map((c) => Buffer.from(c)))
  const total = 12 + 8 + jsonBytes.length + 8 + bin.length
  const head = Buffer.alloc(12)
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8)
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBytes.length, 0); jh.writeUInt32LE(0x4e4f534a, 4)
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4)
  writeFileSync(file, Buffer.concat([head, jh, jsonBytes, bh, bin]))
}

// голова хранится относительно шарнира шеи, чтобы её можно было поворачивать
const PIVOT = [0, 1.44, -0.012]
const t0 = Date.now()
const body = polygonize(bodySDF, [-0.34, -0.01, -0.17], [0.34, 1.49, 0.2], 0.0065)
const head = polygonize(headSDF, [-0.1, 1.4, -0.12], [0.1, 1.67, 0.13], 0.0032)
const headPlain = polygonize((p) => headSDF(p, false), [-0.1, 1.4, -0.12], [0.1, 1.67, 0.13], 0.004)
for (const h of [head, headPlain]) for (let i = 0; i < h.pos.length; i += 3) for (let a = 0; a < 3; a++) h.pos[i + a] -= PIVOT[a]
mkdirSync(new URL('../public/models/', import.meta.url), { recursive: true })
writeGLB(
  [{ name: 'Body', ...body }, { name: 'Head', ...head, translation: PIVOT }, { name: 'HeadPlain', ...headPlain, translation: PIVOT }],
  new URL('../public/models/omnia-body.glb', import.meta.url),
)
console.log(`body ${body.ind.length / 3} tris, head ${head.ind.length / 3} tris, ${(Date.now() - t0) / 1000}s`)
