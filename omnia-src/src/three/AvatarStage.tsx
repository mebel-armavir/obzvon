import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ScanFace, PersonStanding } from 'lucide-react'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useAvatar } from '../store/avatarStore'
import { autoQuality, hasWebGL, prefersReducedMotion, QUALITY_PRESET } from '../utils/device'
import { AvatarModel } from './avatar/AvatarModel'
import { Dust, Platform, Rings } from './avatar/StageFx'
import { AvatarFallback } from './AvatarFallback'

interface Props {
  /** Компактный режим — для превью в настройках */
  compact?: boolean
  /** Где показать переключатель ракурса */
  togglePos?: string
  className?: string
}

/** Сцена со стоп-кадром, когда её не видно (вкладка скрыта или блок за экраном) */
function useVisible(ref: React.RefObject<HTMLElement>) {
  const [inView, setInView] = useState(true)
  const [tab, setTab] = useState(!document.hidden)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.01 })
    io.observe(el)
    const onVis = () => setTab(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', onVis) }
  }, [ref])
  return inView && tab
}

type View = 'full' | 'face'
const VIEWS: Record<View, { pos: [number, number, number]; target: [number, number, number] }> = {
  full: { pos: [0, 1.0, 4.3], target: [0, 0.93, 0] },
  face: { pos: [0, 1.57, 0.85], target: [0, 1.53, 0] },
}

/** Плавный перелёт камеры между ракурсами; после прилёта управление снова у пользователя */
function CameraRig({ view, controls }: { view: View; controls: React.RefObject<OrbitImpl> }) {
  const { camera } = useThree()
  const flying = useRef(true)
  useEffect(() => { flying.current = true }, [view])
  useFrame((_, dt) => {
    const c = controls.current
    if (!flying.current || !c) return
    const v = VIEWS[view]
    const k = 1 - Math.exp(-dt * 3.2)
    const tp = new THREE.Vector3(...v.pos), tt = new THREE.Vector3(...v.target)
    camera.position.lerp(tp, k)
    c.target.lerp(tt, k)
    c.update()
    if (camera.position.distanceTo(tp) < 0.005) flying.current = false
  })
  return null
}

export default function AvatarStage({ compact, className, togglePos = 'right-4 top-4' }: Props) {
  const { avatar, app, face, faceUrl, glbUrl } = useAvatar()
  const box = useRef<HTMLDivElement>(null)
  const visible = useVisible(box)
  const quality = app.quality === 'auto' ? autoQuality() : app.quality
  const q = QUALITY_PRESET[quality]
  const reduce = app.reduceMotion || prefersReducedMotion()
  const [lost, setLost] = useState(false)
  const [view, setView] = useState<View>('full')
  const controls = useRef<OrbitImpl>(null)

  if (!hasWebGL() || lost) return <AvatarFallback className={className} />

  return (
    <div ref={box} className={className} style={{ touchAction: 'pan-y' }}>
      <div className={`absolute ${togglePos} z-10 flex gap-1 rounded-xl border border-white/10 bg-[#0b0c14]/70 p-1 backdrop-blur-md`}>
        {([['full', 'Во весь рост', PersonStanding], ['face', 'Лицо', ScanFace]] as const).map(([v, label, Icon]) => (
          <button key={v} onClick={() => setView(v)} title={label}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-all ${view === v ? 'bg-violet/25 text-white' : 'text-mute hover:text-silver'}`}>
            <Icon size={14} /><span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={q.dpr}
        gl={{ antialias: quality !== 'low', alpha: true, powerPreference: 'high-performance' }}
        camera={{ position: VIEWS.full.pos, fov: 30, near: 0.05, far: 50 }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0)
          gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setLost(true) })
        }}
      >
        <Suspense fallback={null}>
          <AvatarModel
            settings={avatar}
            face={face}
            faceUrl={faceUrl}
            glbUrl={glbUrl}
            particleCount={Math.round(q.particles * avatar.particles)}
            hairCount={q.hair}
            reduceMotion={reduce}
          />
          <Rings colorA={avatar.colorA} colorB={avatar.colorB} speed={reduce ? 0.2 : avatar.animSpeed} />
          <Platform colorA={avatar.colorA} colorB={avatar.colorB} />
          <Dust count={Math.round(q.dust * avatar.particles)} colorA={avatar.colorA} colorB={avatar.colorB} />
          {q.bloom && (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur intensity={quality === 'high' ? 1.25 : 0.95} luminanceThreshold={0.08} luminanceSmoothing={0.3} radius={0.72} />
              <Vignette darkness={0.55} offset={0.25} />
            </EffectComposer>
          )}
        </Suspense>
        <CameraRig view={view} controls={controls} />
        <OrbitControls
          ref={controls}
          target={VIEWS.full.target}
          enablePan={false}
          enableZoom={!compact}
          minDistance={0.5}
          maxDistance={6}
          minPolarAngle={Math.PI * 0.3}
          maxPolarAngle={Math.PI * 0.56}
          enableDamping
          dampingFactor={0.06}
          autoRotate={avatar.autoRotate && !reduce}
          autoRotateSpeed={avatar.rotateSpeed * 2}
          rotateSpeed={0.6}
        />
      </Canvas>
    </div>
  )
}
