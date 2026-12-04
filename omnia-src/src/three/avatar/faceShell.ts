import * as THREE from 'three'
import type { FaceCapture } from '../../types/avatar'
import { HEAD_PIVOT } from './geometry'

/** Подбородок ставим туда же, где он у базового тела (координаты головы) */
const CHIN_Y = 1.414 - HEAD_PIVOT.y

export interface HeadFromFace {
  /** поверхность лица и волос с фото, координаты головы */
  shell: THREE.BufferGeometry
  /** затылок и макушка — эллипсоид, подогнанный под размеры лица */
  skull: THREE.BufferGeometry
  top: number
  halfW: number
  /** метров в одной доле кадра */
  M: number
}

export interface ShellOptions {
  depth: number // множитель глубины (ползунок «Объём»)
  scale: number // множитель размера
  offsetY: number
}

/**
 * Голова из реконструкции: плотная сетка по карте глубины, только по маске
 * «кожа + волосы». Края сетки плавно ложатся на эллипсоид затылка — без
 * ступенек, а всё, что видно на фото, берётся из фото.
 */
export function buildHeadFromFace(face: FaceCapture, opt: ShellOptions): HeadFromFace {
  const G = face.grid
  const P = face.points
  const pt = (i: number) => [P[i * 3], P[i * 3 + 1]]
  const L = pt(234), R = pt(454)
  const faceW = Math.hypot(R[0] - L[0], R[1] - L[1])
  const M = (0.132 * opt.scale) / faceW
  const zMul = face.depthScale * opt.depth * M

  // сглаживаем глубину внутри маски (убираем шум нейросети, не трогая края)
  const z = Float32Array.from(face.z)
  // чистим маску: срезаем 2 клетки по краю (там глубина ненадёжна) и мелкие островки
  const cls = Uint8Array.from(face.cls)
  for (let pass = 0; pass < 2; pass++) {
    const src = Uint8Array.from(cls)
    for (let j = 0; j < G; j++)
      for (let i = 0; i < G; i++) {
        const id = j * G + i
        if (!src[id]) continue
        let n = 0
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj
          if (ni >= 0 && nj >= 0 && ni < G && nj < G && src[nj * G + ni]) n++
        }
        if (n < 4) cls[id] = 0
      }
  }
  {
    // оставляем только самую большую связную область
    const comp = new Int32Array(G * G).fill(-1)
    let best = -1, bestSize = 0, c = 0
    for (let s0 = 0; s0 < G * G; s0++) {
      if (!cls[s0] || comp[s0] >= 0) continue
      const st = [s0]
      comp[s0] = c
      let size = 0
      while (st.length) {
        const id = st.pop()!
        size++
        const i = id % G, j = (id / G) | 0
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj
          if (ni < 0 || nj < 0 || ni >= G || nj >= G) continue
          const nid = nj * G + ni
          if (cls[nid] && comp[nid] < 0) { comp[nid] = c; st.push(nid) }
        }
      }
      if (size > bestSize) { bestSize = size; best = c }
      c++
    }
    for (let id = 0; id < G * G; id++) if (comp[id] !== best) cls[id] = 0
  }
  const valid = (i: number, j: number) => i >= 0 && j >= 0 && i < G && j < G && cls[j * G + i] > 0
  for (let pass = 0; pass < 2; pass++) {
    const src = Float32Array.from(z)
    for (let j = 0; j < G; j++)
      for (let i = 0; i < G; i++) {
        if (!valid(i, j)) continue
        let s = 0, n = 0
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (valid(i + di, j + dj)) { s += src[(j + dj) * G + i + di]; n++ }
        z[j * G + i] = s / n
      }
  }

  // расстояние до края маски (в клетках)
  const dist = new Float32Array(G * G).fill(1e9)
  const queue: number[] = []
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const id = j * G + i
      if (!valid(i, j)) { dist[id] = 0; queue.push(id) }
      else if (i === 0 || j === 0 || i === G - 1 || j === G - 1) { dist[id] = 1; queue.push(id) }
    }
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q], i = id % G, j = (id / G) | 0
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj
      if (ni < 0 || nj < 0 || ni >= G || nj >= G) continue
      const nid = nj * G + ni
      if (dist[nid] > dist[id] + 1) { dist[nid] = dist[id] + 1; queue.push(nid) }
    }
  }

  // размещение: глаза по центру, подбородок — на место подбородка тела
  const eu = (P[33 * 3] + P[263 * 3] + P[133 * 3] + P[362 * 3]) / 4
  const ev = (P[33 * 3 + 1] + P[263 * 3 + 1] + P[133 * 3 + 1] + P[362 * 3 + 1]) / 4
  const chinV = P[152 * 3 + 1]
  const eyeY = CHIN_Y + (chinV - ev) * M + opt.offsetY
  const X = (u: number) => (u - eu) * M
  const Y = (v: number) => -(v - ev) * M + eyeY

  // габариты по маске
  let top = -Infinity, halfW = 0
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      if (!valid(i, j)) continue
      const u = (i + 0.5) / G, v = (j + 0.5) / G
      top = Math.max(top, Y(v))
      if (Y(v) > CHIN_Y + 0.02) halfW = Math.max(halfW, Math.abs(X(u)))
    }
  // глубина края маски (линия ушей и висков) — там лицо стыкуется с затылком
  const edgeZ: number[] = []
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const id = j * G + i
      if (cls[id] && dist[id] >= 2 && dist[id] <= 8) edgeZ.push(z[id] * zMul)
    }
  edgeZ.sort((p, q) => p - q)
  const zEdge = edgeZ.length ? edgeZ[Math.floor(edgeZ.length * 0.35)] : 0
  // линия стыка — на плоскости ушей (z ≈ 0.01 в координатах головы)
  const shift = 0.01 - zEdge

  // затылок: задняя половина эллипсоида; ширина и высота — по силуэту с фото
  const ell = {
    cy: (top + CHIN_Y) / 2 + 0.012,
    cz: 0.01,
    rx: Math.max(0.06, halfW * 0.98),
    ry: Math.max(0.09, (top - CHIN_Y) / 2 - 0.002),
    rzBack: Math.max(0.09, halfW * 1.35),
  }
  // поверхность, к которой притягиваются края лица: почти плоская линия стыка
  const seam = (x: number, y: number) => {
    const t = 1 - (x / ell.rx) ** 2 - ((y - ell.cy) / ell.ry) ** 2
    return ell.cz + 0.025 * Math.sqrt(Math.max(0, t))
  }

  const pos = new Float32Array(G * G * 3)
  const uv = new Float32Array(G * G * 2)
  const fade = new Float32Array(G * G)
  const hair = new Float32Array(G * G)
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const id = j * G + i
      const u = (i + 0.5) / G, v = (j + 0.5) / G
      const x = X(u), y = Y(v)
      let zz = z[id] * zMul + shift
      const e = seam(x, y)
      const k = THREE.MathUtils.smoothstep(dist[id], 0, 7)
      zz = e + (zz - e) * k
      pos.set([x, y, zz], id * 3)
      uv[id * 2] = u
      uv[id * 2 + 1] = 1 - v
      fade[id] = THREE.MathUtils.smoothstep(dist[id], 0, 4)
      hair[id] = cls[id] === 1 ? 1 : 0
    }

  // треугольники только внутри маски и без разрывов по глубине
  const maxJump = 0.012
  const idx: number[] = []
  const zAt = (id: number) => pos[id * 3 + 2]
  for (let j = 0; j < G - 1; j++)
    for (let i = 0; i < G - 1; i++) {
      const a = j * G + i, b = a + 1, c = a + G, d = c + 1
      const ok = (p: number, q: number, r: number) =>
        cls[p] && cls[q] && cls[r] && Math.abs(zAt(p) - zAt(q)) < maxJump && Math.abs(zAt(q) - zAt(r)) < maxJump && Math.abs(zAt(p) - zAt(r)) < maxJump
      if (ok(a, c, b)) idx.push(a, c, b)
      if (ok(b, c, d)) idx.push(b, c, d)
    }

  const shell = new THREE.BufferGeometry()
  shell.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  shell.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  shell.setAttribute('aFade', new THREE.BufferAttribute(fade, 1))
  shell.setAttribute('aHair', new THREE.BufferAttribute(hair, 1))
  shell.setIndex(idx)
  shell.computeVertexNormals()

  // phi ∈ [π, 2π] — половина сферы с z ≤ 0
  const skull = new THREE.SphereGeometry(1, 64, 48, Math.PI, Math.PI)
  skull.scale(ell.rx, ell.ry, ell.rzBack)
  skull.translate(0, ell.cy, ell.cz)

  return { shell, skull, top, halfW, M }
}
