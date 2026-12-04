import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useLoader } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import type { AvatarSettings, FaceCapture } from '../../types/avatar'
import { faceMaterial, hairMaterial, hologramMaterial, makeUniforms, particleMaterial, type AvatarUniforms } from './materials'
import { buildHair, HEAD_PIVOT, samplePoints } from './geometry'
import { buildHeadFromFace } from './faceShell'

export const BASE_BODY_URL = import.meta.env.BASE_URL + 'models/omnia-body.glb'
const HEIGHT = 1.65

interface Props {
  settings: AvatarSettings
  face: FaceCapture | null
  faceUrl: string | null
  glbUrl: string | null
  particleCount: number
  hairCount: number
  reduceMotion: boolean
}

/** Общая анимация: время, дыхание, проявление, цвета */
function useAvatarUniforms(s: AvatarSettings, reduceMotion: boolean, resetKey: string) {
  const u = useMemo(makeUniforms, [])
  const t = useRef(0)
  useEffect(() => {
    u.uAppear.value = 0
  }, [resetKey, u])
  useEffect(() => {
    u.uColorA.value.set(s.colorA)
    u.uColorB.value.set(s.colorB)
  }, [s.colorA, s.colorB, u])
  useFrame((_, dt) => {
    const speed = s.animSpeed * (reduceMotion ? 0.35 : 1)
    t.current += Math.min(dt, 0.05) * speed
    u.uTime.value = t.current
    u.uBreath.value = Math.sin((t.current * Math.PI * 2) / 4.6)
    u.uAppear.value = reduceMotion ? 1 : Math.min(1, u.uAppear.value + dt / 2.4)
    // свечение мягко «дышит» вместе с телом
    u.uIntensity.value = s.intensity * (1 + 0.06 * Math.sin(t.current * 1.3))
  })
  return { u, t }
}

/** Поворот головы за курсором + естественные микродвижения */
function useHeadMotion(target: React.MutableRefObject<THREE.Object3D | null>, s: AvatarSettings, t: React.MutableRefObject<number>, base?: THREE.Euler) {
  useFrame(({ pointer }, dt) => {
    const o = target.current
    if (!o) return
    const tt = t.current
    const idleY = Math.sin(tt * 0.23) * 0.12 + Math.sin(tt * 0.61) * 0.03
    const idleX = Math.sin(tt * 0.31) * 0.03
    const ty = (s.mouseFollow ? pointer.x * 0.45 : 0) + idleY
    const tx = (s.mouseFollow ? -pointer.y * 0.2 : 0) + idleX
    const k = 1 - Math.exp(-dt * 3)
    o.rotation.y += ((base?.y ?? 0) + ty - o.rotation.y) * k
    o.rotation.x += ((base?.x ?? 0) + tx - o.rotation.x) * k
    o.rotation.z = (base?.z ?? 0) + Math.sin(tt * 0.4) * 0.015
  })
}

function BodyParticles({ geoms, count, u }: { geoms: THREE.BufferGeometry[]; count: number; u: AvatarUniforms }) {
  const geo = useMemo(() => (count > 0 ? samplePoints(geoms, count, 11) : null), [geoms, count])
  const mat = useMemo(() => particleMaterial(u, 7), [u])
  useEffect(() => () => geo?.dispose(), [geo])
  if (!geo) return null
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

/** Голова, восстановленная по фото: поверхность лица и волос + подогнанный затылок */
function FaceHead({ face, faceUrl, s, u, headMat }: { face: FaceCapture; faceUrl: string; s: AvatarSettings; u: AvatarUniforms; headMat: THREE.Material }) {
  const map = useLoader(THREE.TextureLoader, faceUrl)
  map.colorSpace = THREE.NoColorSpace
  const head = useMemo(
    () => buildHeadFromFace(face, { depth: s.faceDepth, scale: s.faceScale, offsetY: s.faceOffsetY }),
    [face, s.faceDepth, s.faceScale, s.faceOffsetY],
  )
  const mat = useMemo(() => faceMaterial(u, map), [u, map])
  useEffect(() => {
    u.uFaceTop.value = head.top
    u.uFaceHalfW.value = head.halfW
    return () => { head.shell.dispose(); head.skull.dispose() }
  }, [head, u])
  return (
    <>
      <mesh geometry={head.skull} material={headMat} />
      <mesh geometry={head.shell} material={mat} renderOrder={2} />
    </>
  )
}

function Hair({ s, u, count }: { s: AvatarSettings; u: AvatarUniforms; count: number }) {
  const geo = useMemo(() => buildHair(s.hair, count), [s.hair, count])
  const mat = useMemo(() => hairMaterial(u), [u])
  useEffect(() => () => geo.dispose(), [geo])
  return <lineSegments geometry={geo} material={mat} frustumCulled={false} />
}

/** Базовое тело OMNIA + лицо с фото + причёска */
function BaseAvatar(p: Props) {
  const { nodes } = useGLTF(BASE_BODY_URL) as unknown as { nodes: Record<string, THREE.Mesh> }
  const key = `${p.face?.createdAt ?? 0}`
  const { u, t } = useAvatarUniforms(p.settings, p.reduceMotion, key)
  const bodyMat = useMemo(() => hologramMaterial(u), [u])
  const headMat = useMemo(() => hologramMaterial(u, { head: true }), [u])
  const head = useRef<THREE.Group>(null)
  const root = useRef<THREE.Group>(null)
  const hasFace = !!(p.face && p.faceUrl && p.settings.showFace)
  u.uFaceMask.value = hasFace ? 1 : 0

  useHeadMotion(head as React.MutableRefObject<THREE.Object3D | null>, p.settings, t)
  useFrame(() => {
    if (!root.current) return
    const tt = t.current
    // перенос веса и лёгкое покачивание
    root.current.rotation.z = Math.sin(tt * 0.35) * 0.006
    root.current.position.y = Math.sin((tt * Math.PI * 2) / 4.6) * 0.0015
  })

  const bodyGeoms = useMemo(() => [nodes.Body.geometry], [nodes])
  return (
    <group ref={root}>
      <mesh geometry={nodes.Body.geometry} material={bodyMat} />
      <group ref={head} position={HEAD_PIVOT}>
        {hasFace ? (
          <FaceHead face={p.face!} faceUrl={p.faceUrl!} s={p.settings} u={u} headMat={headMat} />
        ) : (
          <mesh geometry={nodes.Head.geometry} material={headMat} />
        )}
        {p.settings.hair.show && !hasFace && <Hair s={p.settings} u={u} count={p.hairCount} />}
      </group>
      <BodyParticles geoms={bodyGeoms} count={p.particleCount} u={u} />
    </group>
  )
}

/** Своя модель GLB/GLTF: нормализуем размер, заменяем материалы на неоновые, играем анимацию */
function CustomAvatar(p: Props & { url: string }) {
  const gltf = useGLTF(p.url)
  const { u, t } = useAvatarUniforms(p.settings, p.reduceMotion, p.url)
  const mat = useMemo(() => hologramMaterial(u, { head: false }), [u])
  const mixer = useRef<THREE.AnimationMixer | null>(null)
  const head = useRef<THREE.Object3D | null>(null)
  const headBase = useRef(new THREE.Euler())

  const { scene, geoms } = useMemo(() => {
    const scene = gltf.scene.clone(true)
    const geoms: THREE.BufferGeometry[] = []
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.material = mat
        m.frustumCulled = false
        if (!m.geometry.getAttribute('normal')) m.geometry.computeVertexNormals()
        if (!(m as THREE.SkinnedMesh).isSkinnedMesh) {
          m.updateWorldMatrix(true, false)
          geoms.push(m.geometry.clone().applyMatrix4(m.matrixWorld))
        }
      }
      if ((o as THREE.Bone).isBone && /head/i.test(o.name) && !head.current) head.current = o
    })
    const box = new THREE.Box3().setFromObject(scene)
    const size = box.getSize(new THREE.Vector3())
    const k = HEIGHT / (size.y || 1)
    scene.scale.setScalar(k)
    scene.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k)
    return { scene, geoms }
  }, [gltf, mat])

  useEffect(() => {
    if (head.current) headBase.current.copy(head.current.rotation)
    if (gltf.animations.length) {
      mixer.current = new THREE.AnimationMixer(scene)
      mixer.current.clipAction(gltf.animations[0]).play()
    }
    return () => { mixer.current?.stopAllAction(); mixer.current = null }
  }, [gltf, scene])
  useFrame((_, dt) => mixer.current?.update(dt * p.settings.animSpeed))
  useHeadMotion(head, { ...p.settings, mouseFollow: p.settings.mouseFollow && !gltf.animations.length }, t, headBase.current)

  return (
    <group>
      <primitive object={scene} />
      {geoms.length > 0 && <BodyParticles geoms={geoms} count={p.particleCount} u={u} />}
    </group>
  )
}

export function AvatarModel(p: Props) {
  if (p.settings.source === 'glb' && p.glbUrl) return <CustomAvatar {...p} url={p.glbUrl} />
  return <BaseAvatar {...p} />
}

useGLTF.preload(BASE_BODY_URL)
