import type { FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision'
import type { FaceCapture, FaceReconstructor, PhotoSet, ViewFit, ViewKind } from '../../types/avatar'

/*
 * Реконструкция лица по фотографиям, полностью в браузере:
 *  1. MediaPipe Face Landmarker — опорные точки (только для кадрирования и привязки масштаба);
 *  2. MediaPipe Selfie Multiclass — маска «волосы / кожа лица / кожа тела / фон»;
 *  3. Depth Anything V2 Small (ONNX) — глубина каждого пикселя кадра: из неё строится форма;
 *  4. снимки под углом — подбор поворота и масштаба глубины, при котором 3D-точки
 *     модели совпадают с точками на этих снимках.
 * Ничего не отправляется в интернет: модели лежат рядом с сайтом.
 */

const BASE = import.meta.env.BASE_URL
const DEPTH_SIZE = 518
const TEX_SIZE = 1024
export const GRID = 168

// ---------- загрузка моделей (один раз) ----------
let filesetP: ReturnType<typeof import('@mediapipe/tasks-vision').FilesetResolver.forVisionTasks> | null = null
const fileset = async () => {
  const { FilesetResolver } = await import('@mediapipe/tasks-vision')
  return (filesetP ??= FilesetResolver.forVisionTasks(BASE + 'mediapipe'))
}

async function withDelegate<T>(make: (d: 'GPU' | 'CPU') => Promise<T>) {
  try {
    return await make('GPU')
  } catch {
    return await make('CPU')
  }
}

let landmarkerP: Promise<FaceLandmarker> | null = null
function landmarker() {
  return (landmarkerP ??= (async () => {
    const { FaceLandmarker } = await import('@mediapipe/tasks-vision')
    const fs = await fileset()
    return withDelegate((delegate) =>
      FaceLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: BASE + 'mediapipe/face_landmarker.task', delegate },
        runningMode: 'IMAGE',
        numFaces: 1,
        minFaceDetectionConfidence: 0.3,
        minFacePresenceConfidence: 0.3,
      }),
    )
  })().catch((e) => { landmarkerP = null; throw e }))
}

let segmenterP: Promise<ImageSegmenter> | null = null
function segmenter() {
  return (segmenterP ??= (async () => {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision')
    const fs = await fileset()
    return withDelegate((delegate) =>
      ImageSegmenter.createFromOptions(fs, {
        baseOptions: { modelAssetPath: BASE + 'models/selfie_multiclass.tflite', delegate },
        runningMode: 'IMAGE',
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      }),
    )
  })().catch((e) => { segmenterP = null; throw e }))
}

type OrtSession = import('onnxruntime-web').InferenceSession
let depthP: Promise<{ ort: typeof import('onnxruntime-web'); session: OrtSession }> | null = null
function depthModel() {
  return (depthP ??= (async () => {
    const ort = await import('onnxruntime-web')
    ort.env.wasm.wasmPaths = BASE + 'ort/'
    ort.env.wasm.numThreads = (self as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1
    const session = await ort.InferenceSession.create(BASE + 'models/depth/onnx/model_quantized.onnx', { executionProviders: ['wasm'] })
    return { ort, session }
  })().catch((e) => { depthP = null; throw e }))
}

// ---------- утилиты изображений ----------
async function toCanvas(file: Blob, max = 1800) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c
}

const blobOf = (c: HTMLCanvasElement, q = 0.92) =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('Не удалось сохранить кадр'))), 'image/jpeg', q))

interface Detected { P: number[][]; W: number; H: number }
async function detect(c: HTMLCanvasElement): Promise<Detected | null> {
  const r = (await landmarker()).detect(c)
  const pts = r.faceLandmarks?.[0]
  if (!pts) return null
  return { P: pts.map((p) => [p.x * c.width, p.y * c.height, p.z * c.width]), W: c.width, H: c.height }
}

/** Квадратный кадр: поворот по линии глаз, центр и размер — по точкам лица */
function cropFrame(d: Detected, k: number, up: number, levelEyes = true) {
  const l = d.P[33], r = d.P[263]
  const ang = levelEyes ? Math.atan2(r[1] - l[1], r[0] - l[0]) : 0
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of d.P) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]) }
  const size = Math.max(maxX - minX, maxY - minY)
  return { ang, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 - size * up, L: size * k }
}

function drawCrop(src: HTMLCanvasElement, f: ReturnType<typeof cropFrame>, out: number) {
  const c = document.createElement('canvas')
  c.width = c.height = out
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, out, out)
  g.translate(out / 2, out / 2)
  g.scale(out / f.L, out / f.L)
  g.rotate(-f.ang)
  g.translate(-f.cx, -f.cy)
  g.drawImage(src, 0, 0)
  return c
}

/** точки в долях кадра */
function toCrop(P: number[][], f: ReturnType<typeof cropFrame>) {
  const cos = Math.cos(-f.ang), sin = Math.sin(-f.ang)
  return P.map((p) => {
    const dx = p[0] - f.cx, dy = p[1] - f.cy
    return [(dx * cos - dy * sin) / f.L + 0.5, (dx * sin + dy * cos) / f.L + 0.5, p[2] / f.L]
  })
}

// устойчивые точки для сравнения ракурсов: нос, углы глаз, брови, овал, подбородок
const STABLE = [1, 4, 6, 168, 197, 195, 5, 33, 133, 263, 362, 70, 300, 105, 334, 10, 152, 234, 454, 93, 323, 132, 361, 58, 288, 172, 397, 136, 365, 149, 378, 176, 400, 148, 377, 21, 251, 54, 284, 103, 332, 67, 297, 109, 338]

/**
 * Подбор поворота головы (yaw) и масштаба глубины s, при которых точки модели
 * (u, v, s·z), повёрнутые на yaw, лучше всего совпадают с точками на снимке.
 */
function fitView(Q: number[][], P2: number[][]) {
  let best = { err: Infinity, yaw: 0, s: 1 }
  const n = STABLE.length
  const pm = [0, 0]
  for (const i of STABLE) { pm[0] += P2[i][0] / n; pm[1] += P2[i][1] / n }
  let prms = 0
  for (const i of STABLE) prms += (P2[i][0] - pm[0]) ** 2 + (P2[i][1] - pm[1]) ** 2
  prms = Math.sqrt(prms / n)
  const tryOne = (yawDeg: number, s: number) => {
    const t = (yawDeg * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t)
    const q: number[][] = []
    const qm = [0, 0]
    for (const i of STABLE) {
      const x = Q[i][0] * c + Q[i][2] * s * sn, y = Q[i][1]
      q.push([x, y]); qm[0] += x / n; qm[1] += y / n
    }
    let num = 0, den = 0
    STABLE.forEach((i, k) => {
      const ax = q[k][0] - qm[0], ay = q[k][1] - qm[1]
      num += ax * (P2[i][0] - pm[0]) + ay * (P2[i][1] - pm[1])
      den += ax * ax + ay * ay
    })
    const sc = num / den
    let e = 0
    STABLE.forEach((i, k) => {
      e += Math.hypot((q[k][0] - qm[0]) * sc - (P2[i][0] - pm[0]), (q[k][1] - qm[1]) * sc - (P2[i][1] - pm[1]))
    })
    e = e / n / prms
    if (e < best.err) best = { err: e, yaw: yawDeg, s }
  }
  for (let y = -85; y <= 85; y += 2.5) for (let s = 0.5; s <= 1.8; s += 0.05) tryOne(y, s)
  // уточнение
  const b0 = { ...best }
  for (let y = b0.yaw - 2.5; y <= b0.yaw + 2.5; y += 0.5) for (let s = b0.s - 0.05; s <= b0.s + 0.05; s += 0.01) tryOne(y, s)
  return best
}

const VIEW_NAMES: Record<ViewKind, string> = { front: 'Анфас', left45: '45° влево', right45: '45° вправо', profile: 'Профиль', extra: 'Доп. фото' }

export const photoReconstructor: FaceReconstructor = {
  id: 'depth-anything-v2+mediapipe',
  title: 'Глубина по пикселям + маска волос + ракурсы',
  async reconstruct(photos: PhotoSet, onStep) {
    const step = (t: string, p: number) => onStep?.(t, p)

    step('Подготовка фото анфас', 0.04)
    const src = await toCanvas(photos.front)
    step('Загрузка модели опорных точек', 0.08)
    const det = await detect(src)
    if (!det) throw new Error('На фото анфас лицо не найдено. Нужна чёткая фотография: лицо целиком, прямо в камеру, ровный свет.')

    // кадр с запасом: волосы, уши, подбородок
    const frame = cropFrame(det, 1.75, 0.16)
    const crop = drawCrop(src, frame, DEPTH_SIZE)
    const tex = drawCrop(src, frame, TEX_SIZE)
    const points = toCrop(det.P, frame)

    step('Загрузка модели сегментации (волосы / кожа)', 0.15)
    const seg = await segmenter()
    step('Выделение лица, волос и ушей', 0.22)
    const segRes = seg.segment(crop)
    const mask = segRes.categoryMask!
    const mw = mask.width, mh = mask.height
    const cat = mask.getAsUint8Array().slice()
    mask.close()

    step('Загрузка нейросети глубины (~27 МБ, один раз)', 0.3)
    const { ort, session } = await depthModel()
    step('Расчёт глубины каждого пикселя лица', 0.45)
    const img = crop.getContext('2d')!.getImageData(0, 0, DEPTH_SIZE, DEPTH_SIZE).data
    const N = DEPTH_SIZE * DEPTH_SIZE
    const input = new Float32Array(3 * N)
    const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225]
    for (let i = 0; i < N; i++) for (let ch = 0; ch < 3; ch++) input[ch * N + i] = (img[i * 4 + ch] / 255 - mean[ch]) / std[ch]
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, DEPTH_SIZE, DEPTH_SIZE]) })
    const dt = out[session.outputNames[0]]
    const disp = dt.data as Float32Array
    const dh = dt.dims[dt.dims.length - 2], dw = dt.dims[dt.dims.length - 1]
    const sampleD = (u: number, v: number) => {
      const x = Math.min(dw - 1, Math.max(0, u * dw - 0.5)), y = Math.min(dh - 1, Math.max(0, v * dh - 0.5))
      const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(dw - 1, x0 + 1), y1 = Math.min(dh - 1, y0 + 1)
      const fx = x - x0, fy = y - y0
      const a = disp[y0 * dw + x0], b = disp[y0 * dw + x1], c = disp[y1 * dw + x0], d = disp[y1 * dw + x1]
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
    }
    const catAt = (u: number, v: number) => cat[Math.min(mh - 1, Math.max(0, Math.floor(v * mh))) * mw + Math.min(mw - 1, Math.max(0, Math.floor(u * mw)))]

    step('Привязка масштаба глубины', 0.62)
    // переводим глубину нейросети в единицы кадра по опорным точкам лица: z ≈ a·d + b
    let sx = 0, sy = 0, sxx = 0, sxy = 0, cnt = 0
    for (let i = 0; i < 468; i++) {
      const [u, v, w] = points[i]
      if (catAt(u, v) !== 3) continue
      const d = sampleD(u, v), z = -w
      sx += d; sy += z; sxx += d * d; sxy += d * z; cnt++
    }
    let a = (cnt * sxy - sx * sy) / (cnt * sxx - sx * sx)
    let b = (sy - a * sx) / cnt
    if (!(a > 0) || !Number.isFinite(a)) {
      // запасной вариант: диапазон глубины лица ≈ 0.45 ширины лица
      const faceW = Math.hypot(points[454][0] - points[234][0], points[454][1] - points[234][1])
      let lo = Infinity, hi = -Infinity
      for (let i = 0; i < 468; i++) { const d = sampleD(points[i][0], points[i][1]); lo = Math.min(lo, d); hi = Math.max(hi, d) }
      a = (faceW * 0.45) / (hi - lo || 1)
      b = -a * hi
    }

    // сетка
    const G = GRID
    const cls = new Uint8Array(G * G)
    const z = new Float32Array(G * G)
    const chinV = points[152][1]
    for (let j = 0; j < G; j++)
      for (let i = 0; i < G; i++) {
        const u = (i + 0.5) / G, v = (j + 0.5) / G
        const c = catAt(u, v)
        let k = 0
        if (c === 1) k = 1
        else if (c === 3) k = 2
        else if ((c === 2 || c === 5) && v < chinV) k = 2 // уши и очки — выше подбородка
        cls[j * G + i] = k
        z[j * G + i] = a * sampleD(u, v) + b
      }
    // точки модели — по той же глубине (для сравнения ракурсов)
    const Q = points.map((p) => [p[0], p[1], a * sampleD(p[0], p[1]) + b])

    // ---------- уточнение по другим ракурсам ----------
    const views: ViewFit[] = [{ kind: 'front', ok: true, yaw: 0, scale: 1, error: 0, note: 'Основа формы и текстуры', image: await blobOf(drawCrop(src, cropFrame(det, 1.5, 0.08), 512), 0.85) }]
    const extra: [ViewKind, Blob][] = []
    if (photos.left45) extra.push(['left45', photos.left45])
    if (photos.right45) extra.push(['right45', photos.right45])
    if (photos.profile) extra.push(['profile', photos.profile])
    photos.extra?.forEach((e) => extra.push(['extra', e]))
    let wsum = 0, ssum = 0
    for (let vi = 0; vi < extra.length; vi++) {
      const [kind, blob] = extra[vi]
      step(`Сравнение с ракурсом «${VIEW_NAMES[kind]}»`, 0.7 + (0.2 * vi) / extra.length)
      const c = await toCanvas(blob)
      const d2 = await detect(c)
      if (!d2) {
        views.push({ kind, ok: false, note: kind === 'profile' ? 'Строгий профиль детектор точек не распознаёт — снимок не использован. Лучше поворот 60–70°.' : 'Лицо не найдено — снимок не использован' })
        continue
      }
      const f2 = cropFrame(d2, 1.5, 0.08, false)
      const P2 = toCrop(d2.P, f2)
      const fit = fitView(Q, P2)
      const ok = fit.err < 0.12 && Math.abs(fit.yaw) > 12
      views.push({
        kind, ok, yaw: fit.yaw, scale: fit.s, error: fit.err,
        note: ok ? `Поворот ${Math.abs(fit.yaw).toFixed(0)}°, глубина ×${fit.s.toFixed(2)}` : Math.abs(fit.yaw) <= 12 ? 'Почти анфас — для уточнения глубины не подходит' : 'Плохое совпадение точек — снимок не использован',
        image: await blobOf(drawCrop(c, f2, 512), 0.85),
      })
      if (ok) {
        const w = Math.sin((Math.abs(fit.yaw) * Math.PI) / 180) / (fit.err + 0.02)
        wsum += w; ssum += w * fit.s
      }
    }
    const depthScale = wsum > 0 ? ssum / wsum : 1

    step('Сохранение модели', 0.95)
    const capture: FaceCapture = {
      version: 2,
      method: this.id,
      createdAt: Date.now(),
      grid: G,
      cls,
      z,
      points: points.flat(),
      depthScale,
      views,
      image: await blobOf(tex),
    }
    step('Готово', 1)
    return capture
  },
}

export const VIEW_LABELS = VIEW_NAMES
