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

export type ViewKind = 'front' | 'left45' | 'right45' | 'profile' | 'extra'

export interface ViewFit {
  kind: ViewKind
  ok: boolean
  /** поворот головы на снимке относительно анфаса, градусы */
  yaw?: number
  /** во сколько раз снимок уточнил глубину лица */
  scale?: number
  /** средняя ошибка совпадения точек, доля размера лица */
  error?: number
  note: string
  /** кадр лица с этого снимка (для сравнения) */
  image?: Blob
}

/**
 * Реконструкция лица по фотографиям (версия 2).
 * Форма — плотная карта глубины кадра (нейросеть Depth Anything V2, локально),
 * контур лица и волос — маска сегментации, масштаб глубины — по опорным точкам
 * и (если есть) по снимкам под углом. Сцена работает только с этим форматом:
 * позже сюда можно подставить результат более точной реконструкции.
 */
export interface FaceCapture {
  version: 2
  method: string
  createdAt: number
  /** размер сетки G×G, покрывающей кадр */
  grid: number
  /** класс каждой вершины: 0 — нет, 1 — волосы, 2 — кожа */
  cls: Uint8Array
  /** глубина каждой вершины к камере, в долях кадра */
  z: Float32Array
  /** опорные точки u,v,w в долях кадра (для привязки к телу) */
  points: number[]
  /** уточнение глубины по снимкам под углом (1 — только анфас) */
  depthScale: number
  views: ViewFit[]
  /** кадр анфаса (JPEG) — текстура модели */
  image: Blob
}

export interface PhotoSet {
  front: Blob
  left45?: Blob
  right45?: Blob
  profile?: Blob
  extra?: Blob[]
}

export interface FaceReconstructor {
  id: string
  title: string
  reconstruct(photos: PhotoSet, onStep?: (step: string, progress: number) => void): Promise<FaceCapture>
}
