import { Delaunay } from 'd3-delaunay'
import type { FaceCapture, FaceReconstructor } from '../../types/avatar'

const BASE = import.meta.env.BASE_URL + 'mediapipe/'
const CROP = 768

async function loadImage(file: Blob) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
  // ограничиваем размер, чтобы детектор работал быстро и на телефоне
  const max = 1600
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c
}

let landmarkerP: Promise<import('@mediapipe/tasks-vision').FaceLandmarker> | null = null
function getLandmarker() {
  if (!landmarkerP) {
    landmarkerP = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const fileset = await FilesetResolver.forVisionTasks(BASE.replace(/\/$/, ''))
      const opts = (delegate: 'GPU' | 'CPU') =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: BASE + 'face_landmarker.task', delegate },
          runningMode: 'IMAGE',
          numFaces: 1,
        })
      try {
        return await opts('GPU')
      } catch {
        return await opts('CPU')
      }
    })()
    landmarkerP.catch(() => (landmarkerP = null))
  }
  return landmarkerP
}

/**
 * Локальная реконструкция: MediaPipe находит 478 точек лица с глубиной,
 * из них строится 3D-сетка, а кадр лица становится её текстурой.
 * Всё считается в браузере, фото никуда не отправляется.
 */
export const mediapipeReconstructor: FaceReconstructor = {
  id: 'mediapipe-landmarks',
  title: 'Локальная сетка лица (478 точек)',
  async reconstruct(file, onStep) {
    onStep?.('Подготовка фотографии', 0.1)
    const src = await loadImage(file)
    onStep?.('Загрузка модели распознавания лица', 0.25)
    const lm = await getLandmarker()
    onStep?.('Поиск лица и 478 опорных точек', 0.5)
    const res = lm.detect(src)
    const pts = res.faceLandmarks?.[0]
    if (!pts) throw new Error('Лицо не найдено. Нужна чёткая фотография анфас при хорошем свете.')

    const W = src.width, H = src.height
    const P = pts.map((p) => [p.x * W, p.y * H, p.z * W])

    // выравниваем наклон головы по линии глаз
    const l = P[33], r = P[263]
    const ang = Math.atan2(r[1] - l[1], r[0] - l[0])
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const p of P) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0])
      minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1])
    }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
    const L = Math.max(maxX - minX, maxY - minY) * 1.35

    onStep?.('Выравнивание и кадрирование лица', 0.7)
    const c = document.createElement('canvas')
    c.width = c.height = CROP
    const g = c.getContext('2d')!
    const s = CROP / L
    g.translate(CROP / 2, CROP / 2)
    g.scale(s, s)
    g.rotate(-ang)
    g.translate(-cx, -cy)
    g.drawImage(src, 0, 0)

    const cos = Math.cos(-ang), sin = Math.sin(-ang)
    const points: number[] = []
    for (const p of P) {
      const dx = p[0] - cx, dy = p[1] - cy
      const x = dx * cos - dy * sin, y = dx * sin + dy * cos
      points.push(x / L + 0.5, y / L + 0.5, p[2] / L)
    }

    onStep?.('Построение 3D-сетки лица', 0.85)
    const flat = new Float64Array(pts.length * 2)
    for (let i = 0; i < pts.length; i++) { flat[i * 2] = points[i * 3]; flat[i * 2 + 1] = points[i * 3 + 1] }
    const triangles = Array.from(new Delaunay(flat).triangles)

    const image = await new Promise<Blob>((ok, fail) =>
      c.toBlob((b) => (b ? ok(b) : fail(new Error('Не удалось сохранить кадр лица'))), 'image/jpeg', 0.92),
    )
    onStep?.('Готово', 1)
    const capture: FaceCapture = { method: this.id, points, triangles, image, createdAt: Date.now() }
    return capture
  },
}

/** Точки для подсказки поверх фото (контуры глаз, губ, овала) */
export const KEY_POINTS = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 33, 133, 263, 362, 1, 61, 291, 13, 14]
