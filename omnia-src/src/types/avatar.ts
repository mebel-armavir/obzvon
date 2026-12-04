export type Quality = 'low' | 'medium' | 'high'

export interface HairSettings {
  show: boolean
  length: number // 0.5..1.6
  lift: number // насколько волосы подняты вверх, 0..1.5
  density: number // 0.3..1.5
  messy: number // 0..1
}

export interface AvatarSettings {
  colorA: string // основной (голубой)
  colorB: string // вторичный (фиолетовый)
  intensity: number // 0.3..2
  particles: number // 0..2
  animSpeed: number // 0..2
  autoRotate: boolean
  rotateSpeed: number
  mouseFollow: boolean
  showFace: boolean
  faceDepth: number // 0.5..1.8
  faceScale: number // 0.8..1.25
  faceOffsetY: number // -0.02..0.02 м
  hair: HairSettings
  source: 'base' | 'glb'
}

export interface AppSettings {
  userName: string
  quality: Quality | 'auto'
  reduceMotion: boolean
}

/**
 * Результат «реконструкции» лица. Сейчас его строит локальный детектор
 * MediaPipe Face Landmarker (478 точек). Позже сюда же может вернуть
 * результат настоящая реконструкция (например, своя сетка с текстурой):
 * сцена работает только с этим форматом и не знает, кто его построил.
 */
export interface FaceCapture {
  method: string
  /** u,v,w для каждой точки: u,v в долях кадра лица [0..1], w — глубина в тех же единицах */
  points: number[]
  /** треугольники по индексам точек */
  triangles: number[]
  /** квадратный кадр лица (PNG) */
  image: Blob
  createdAt: number
}

export interface FaceReconstructor {
  id: string
  title: string
  reconstruct(file: Blob, onStep?: (step: string, progress: number) => void): Promise<FaceCapture>
}
