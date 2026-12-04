import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitImpl } from 'three-stdlib'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import type { AvatarSettings, FaceCapture, ViewFit } from '../../types/avatar'
import { buildHeadFromFace } from '../../three/avatar/faceShell'
import { faceMaterial, hologramMaterial, makeUniforms } from '../../three/avatar/materials'
import { Segmented } from '../../components/Controls'
import { VIEW_LABELS } from './faceCapture'
import { hasWebGL } from '../../utils/device'

export type LabMode = 'photo' | 'plain' | 'neon' | 'compare'
const TARGET = new THREE.Vector3(0, 1.54, 0.02)

function useObjectUrl(b?: Blob | null) {
  const [u, setU] = useState<string | null>(null)
  useEffect(() => {
    if (!b) return setU(null)
    const x = URL.createObjectURL(b)
    setU(x)
    return () => URL.revokeObjectURL(x)
  }, [b])
  return u
}

function Head({ face, texUrl, mode, s }: { face: FaceCapture; texUrl: string; mode: 'plain' | 'neon'; s: AvatarSettings }) {
  const tex = useLoader(THREE.TextureLoader, texUrl)
  const head = useMemo(() => buildHeadFromFace(face, { depth: s.faceDepth, scale: s.faceScale, offsetY: s.faceOffsetY }), [face, s.faceDepth, s.faceScale, s.faceOffsetY])
  const u = useMemo(makeUniforms, [])
  useEffect(() => {
    u.uColorA.value.set(s.colorA)
    u.uColorB.value.set(s.colorB)
    u.uAppear.value = 1
    u.uFaceMask.value = 1
    u.uFaceTop.value = head.top
    u.uFaceHalfW.value = head.halfW
  }, [u, s.colorA, s.colorB, head])
  useEffect(() => () => { head.shell.dispose(); head.skull.dispose() }, [head])
  const mats = useMemo(() => {
    if (mode === 'plain') {
      const t = tex.clone()
      t.colorSpace = THREE.SRGBColorSpace
      t.needsUpdate = true
      return {
        shell: new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, metalness: 0, side: THREE.DoubleSide }),
        skull: new THREE.MeshStandardMaterial({ color: '#3a3f4d', roughness: 0.9, transparent: true, opacity: 0.55 }),
      }
    }
    const t = tex.clone()
    t.colorSpace = THREE.NoColorSpace
    t.needsUpdate = true
    return { shell: faceMaterial(u, t), skull: hologramMaterial(u, { head: true }) }
  }, [mode, tex, u])
  useFrame((_, dt) => { u.uTime.value += dt })
  // голова стоит на той же высоте, что и на теле, — цвета свечения совпадают с аватаром
  return (
    <group position={[0, 1.44, 0]}>
      <mesh geometry={head.skull} material={mats.skull} />
      <mesh geometry={head.shell} material={mats.shell} renderOrder={2} />
    </group>
  )
}

/** Камера: плавно встаёт на угол выбранного снимка */
function Rig({ yaw, controls }: { yaw: number | null; controls: React.RefObject<OrbitImpl> }) {
  const { camera } = useThree()
  const fly = useRef(false)
  useEffect(() => { fly.current = yaw !== null }, [yaw])
  useFrame((_, dt) => {
    const c = controls.current
    if (!fly.current || yaw === null || !c) return
    const r = 0.62
    const a = (-yaw * Math.PI) / 180
    const to = new THREE.Vector3(Math.sin(a) * r, TARGET.y + 0.01, Math.cos(a) * r)
    const k = 1 - Math.exp(-dt * 4)
    camera.position.lerp(to, k)
    c.target.lerp(TARGET, k)
    c.update()
    if (camera.position.distanceTo(to) < 0.002) fly.current = false
  })
  return null
}

function LabCanvas({ face, texUrl, mode, s, yaw }: { face: FaceCapture; texUrl: string; mode: 'plain' | 'neon'; s: AvatarSettings; yaw: number | null }) {
  const controls = useRef<OrbitImpl>(null)
  if (!hasWebGL()) return <div className="grid h-full place-items-center text-sm text-mute">3D недоступно на этом устройстве</div>
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0, TARGET.y + 0.01, 0.62], fov: 24, near: 0.01, far: 10 }} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[0.6, 0.8, 1.2]} intensity={1.6} />
      <directionalLight position={[-0.8, 0.2, 0.6]} intensity={0.5} color="#a9c4ff" />
      <Suspense fallback={null}>
        <Head face={face} texUrl={texUrl} mode={mode} s={s} />
        {mode === 'neon' && (
          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.1} radius={0.6} />
          </EffectComposer>
        )}
      </Suspense>
      <Rig yaw={yaw} controls={controls} />
      <OrbitControls ref={controls} target={TARGET} enablePan={false} minDistance={0.3} maxDistance={1.4} enableDamping />
    </Canvas>
  )
}

/**
 * Лаборатория лица: исходное фото, модель без эффектов, неоновая версия
 * и сравнение «снимок ↔ модель под тем же углом».
 */
export default function FaceLab({ face, photoUrl, s, initial = 'plain' }: { face: FaceCapture; photoUrl: string | null; s: AvatarSettings; initial?: LabMode }) {
  const [mode, setMode] = useState<LabMode>(initial)
  const texUrl = useObjectUrl(face.image)
  const usable = face.views.filter((v) => v.image)
  const [vi, setVi] = useState(0)
  const view: ViewFit | undefined = usable[Math.min(vi, usable.length - 1)]
  const viewUrl = useObjectUrl(view?.image)

  return (
    <div className="space-y-3">
      <Segmented<LabMode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'photo', label: 'Фото' },
          { value: 'plain', label: 'Без эффектов' },
          { value: 'neon', label: 'Неон' },
          { value: 'compare', label: 'Сравнение' },
        ]}
      />
      {mode === 'compare' && usable.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {usable.map((v, i) => (
            <button key={i} onClick={() => setVi(i)}
              className={`rounded-lg px-2.5 py-1 text-xs ${i === vi ? 'bg-cyan/20 text-white' : 'bg-white/[0.04] text-mute hover:text-silver'}`}>
              {VIEW_LABELS[v.kind]}{v.yaw ? ` · ${Math.abs(v.yaw).toFixed(0)}°` : ''}
            </button>
          ))}
        </div>
      )}
      <div className={`grid gap-2 ${mode === 'compare' ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {(mode === 'photo' || mode === 'compare') && (
          <div className="relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-black">
            {mode === 'photo' && photoUrl && <img src={photoUrl} alt="Исходное фото" className="h-full w-full object-contain" />}
            {mode === 'compare' && viewUrl && <img src={viewUrl} alt="Снимок" className="h-full w-full object-cover" />}
            <span className="absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-[11px] text-silver">{mode === 'photo' ? 'Исходное фото' : `Снимок: ${view ? VIEW_LABELS[view.kind] : ''}`}</span>
          </div>
        )}
        {mode !== 'photo' && texUrl && (
          <div className="relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-[#07080d]">
            <LabCanvas face={face} texUrl={texUrl} mode={mode === 'neon' ? 'neon' : 'plain'} s={s} yaw={mode === 'compare' ? view?.yaw ?? 0 : null} />
            <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-[11px] text-silver">
              {mode === 'neon' ? 'Неоновая версия' : mode === 'compare' ? 'Модель под тем же углом' : 'Модель без эффектов'}
            </span>
          </div>
        )}
      </div>
      {mode === 'plain' && (
        <p className="text-xs leading-relaxed text-mute">Вращай пальцем или мышью, приближай колесом или щипком. Серым показан затылок: на фото его не видно, поэтому он построен приблизительно.</p>
      )}
    </div>
  )
}
