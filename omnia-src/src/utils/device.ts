import type { Quality } from '../types/avatar'

let webgl: boolean | null = null
export function hasWebGL() {
  if (webgl !== null) return webgl
  try {
    const c = document.createElement('canvas')
    webgl = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    webgl = false
  }
  return webgl
}

/** Автовыбор качества: по числу ядер, памяти и размеру экрана */
export function autoQuality(): Quality {
  const n = navigator as Navigator & { deviceMemory?: number }
  const cores = n.hardwareConcurrency || 4
  const mem = n.deviceMemory || 4
  const small = Math.min(window.innerWidth, window.innerHeight) < 600
  if (cores <= 4 || mem <= 2) return 'low'
  if (small || cores <= 6) return 'medium'
  return 'high'
}

export function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

export const QUALITY_PRESET: Record<Quality, { dpr: [number, number]; particles: number; hair: number; dust: number; bloom: boolean; reflect: boolean }> = {
  low: { dpr: [1, 1.25], particles: 1800, hair: 1600, dust: 250, bloom: false, reflect: false },
  medium: { dpr: [1, 1.6], particles: 4500, hair: 3200, dust: 600, bloom: true, reflect: false },
  high: { dpr: [1, 2], particles: 9000, hair: 5000, dust: 1200, bloom: true, reflect: true },
}
