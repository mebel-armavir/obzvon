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
  hair: HairSettings
  source: 'base' | 'glb'
}

export interface AppSettings {
  userName: string
  quality: Quality | 'auto'
  reduceMotion: boolean
}

