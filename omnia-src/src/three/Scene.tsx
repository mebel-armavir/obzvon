import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { useAvatar } from '../store/avatarStore'
import { autoQuality, hasWebGL, prefersReducedMotion } from '../utils/device'

/** Общая обёртка 3D-сцен OMNIA: пауза вне экрана, качество, запасной вид без WebGL */
export function Scene({ children, className = '', camera = [0, 0, 4] as [number, number, number], fov = 40, bloom = true, fallback, interactive = false }: {
  children: ReactNode; className?: string; camera?: [number, number, number]; fov?: number; bloom?: boolean; fallback?: ReactNode; interactive?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [vis, setVis] = useState(false)
  const app = useAvatar((s) => s.app)
  const q = app.quality === 'auto' ? autoQuality() : app.quality
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  if (!hasWebGL()) return <div className={className}>{fallback}</div>
  const still = app.reduceMotion || prefersReducedMotion()
  return (
    <div ref={ref} className={className} style={interactive ? undefined : { pointerEvents: 'none' }}>
      {vis && (
        <Canvas frameloop={still ? 'demand' : 'always'} dpr={q === 'low' ? [1, 1] : [1, 1.6]} camera={{ position: camera, fov }} gl={{ alpha: true, antialias: q !== 'low' }}>
          <ambientLight intensity={0.4} />
          <pointLight position={[3, 3, 4]} intensity={30} color="#a78bfa" />
          <pointLight position={[-3, -1, 3]} intensity={20} color="#22d3ee" />
          <Suspense fallback={null}>
            {children}
            {bloom && q !== 'low' && (
              <EffectComposer multisampling={0}>
                <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.2} radius={0.6} />
              </EffectComposer>
            )}
          </Suspense>
        </Canvas>
      )}
    </div>
  )
}
