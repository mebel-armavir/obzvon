import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Scene } from './Scene'

export type EmblemKind = 'crystal' | 'orbits' | 'cubes' | 'gyro' | 'knot' | 'helix' | 'bars' | 'sun' | 'idea' | 'network' | 'hourglass' | 'shield' | 'avatar'

const A = new THREE.Color('#22d3ee'), B = new THREE.Color('#8b5cff')

/** Стекло с неоновым краем: полупрозрачная заливка + светящийся каркас */
function Glass({ geo, color = B, edge = A, opacity = 0.18 }: { geo: THREE.BufferGeometry; color?: THREE.Color; edge?: THREE.Color; opacity?: number }) {
  const edges = useMemo(() => new THREE.EdgesGeometry(geo, 15), [geo])
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} transparent opacity={opacity} roughness={0.15} metalness={0.4} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={edge} toneMapped={false} />
      </lineSegments>
    </group>
  )
}

function Spin({ children, speed = 0.4, tilt = 0.3 }: { children: React.ReactNode; speed?: number; tilt?: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => {
    if (!g.current) return
    g.current.rotation.y += dt * speed
    g.current.rotation.x = tilt + Math.sin(clock.elapsedTime * 0.6) * 0.08
    g.current.position.y = Math.sin(clock.elapsedTime * 0.9) * 0.05
  })
  return <group ref={g}>{children}</group>
}

function Content({ kind }: { kind: EmblemKind }) {
  const geo = useMemo(() => ({
    oct: new THREE.OctahedronGeometry(1, 0),
    ico: new THREE.IcosahedronGeometry(0.95, 0),
    box: new THREE.BoxGeometry(0.7, 0.7, 0.7),
    knot: new THREE.TorusKnotGeometry(0.6, 0.18, 120, 12),
    sph: new THREE.SphereGeometry(0.5, 32, 32),
    small: new THREE.SphereGeometry(0.12, 16, 16),
    cone: new THREE.ConeGeometry(0.6, 0.8, 6),
    dod: new THREE.DodecahedronGeometry(0.9, 0),
  }), [])
  switch (kind) {
    case 'crystal':
      return <Spin><group scale={[0.8, 1.25, 0.8]}><Glass geo={geo.oct} /></group></Spin>
    case 'orbits':
      return <Spin speed={0.8} tilt={0.5}>
        <Glass geo={geo.sph} color={A} edge={B} opacity={0.25} />
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1, 0.008, 8, 96]} /><meshBasicMaterial color={i % 2 ? A : B} toneMapped={false} /></mesh>
            <mesh position={[1, 0, 0]} geometry={geo.small}><meshBasicMaterial color="#fff" toneMapped={false} /></mesh>
          </group>
        ))}
      </Spin>
    case 'cubes':
      return <Spin speed={0.5}>
        {[[-0.4, -0.4, 0], [0.4, -0.4, 0], [0, -0.4, 0.4], [0, 0.35, 0], [0, 1.05, 0]].map((p, i) => (
          <group key={i} position={p as [number, number, number]}><Glass geo={geo.box} color={i > 2 ? A : B} edge={i > 2 ? B : A} /></group>
        ))}
      </Spin>
    case 'gyro':
      return <Spin speed={0.6}>
        {[1, 0.78, 0.56].map((r, i) => (
          <mesh key={i} rotation={[i * 1.1, i * 0.7, 0]}><torusGeometry args={[r, 0.02, 10, 96]} /><meshStandardMaterial color={i % 2 ? A : B} emissive={i % 2 ? A : B} emissiveIntensity={1.4} /></mesh>
        ))}
        <mesh geometry={geo.small}><meshBasicMaterial color="#fff" toneMapped={false} /></mesh>
      </Spin>
    case 'knot':
      return <Spin speed={0.5}><Glass geo={geo.knot} opacity={0.2} /></Spin>
    case 'helix':
      return <Spin speed={0.7} tilt={0.1}>
        {Array.from({ length: 14 }, (_, i) => {
          const a = i * 0.55, y = (i - 7) * 0.15
          return <group key={i}>
            <mesh position={[Math.cos(a) * 0.55, y, Math.sin(a) * 0.55]} geometry={geo.small}><meshBasicMaterial color={A} toneMapped={false} /></mesh>
            <mesh position={[-Math.cos(a) * 0.55, y, -Math.sin(a) * 0.55]} geometry={geo.small}><meshBasicMaterial color={B} toneMapped={false} /></mesh>
          </group>
        })}
      </Spin>
    case 'bars':
      return <Spin speed={0.4} tilt={0.45}>
        {[0.5, 0.9, 0.7, 1.3, 1.0].map((h, i) => (
          <group key={i} position={[(i - 2) * 0.38, h / 2 - 0.6, 0]} scale={[0.28, h, 0.28]}><Glass geo={new THREE.BoxGeometry(1, 1, 1)} color={i % 2 ? A : B} edge={i % 2 ? B : A} opacity={0.3} /></group>
        ))}
      </Spin>
    case 'sun':
      return <Spin speed={0.3}>
        <Glass geo={geo.ico} color={A} edge={B} opacity={0.25} />
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} rotation={[0, 0, (i / 12) * Math.PI * 2]} position={[Math.cos((i / 12) * Math.PI * 2) * 1.35, Math.sin((i / 12) * Math.PI * 2) * 1.35, 0]}>
            <boxGeometry args={[0.25, 0.03, 0.03]} /><meshBasicMaterial color={B} toneMapped={false} />
          </mesh>
        ))}
      </Spin>
    case 'idea':
      return <Spin speed={0.6}><Glass geo={geo.dod} color={new THREE.Color('#a78bfa')} edge={A} opacity={0.22} /><mesh geometry={geo.small} scale={2}><meshBasicMaterial color="#fff" toneMapped={false} /></mesh></Spin>
    case 'network':
      return <Spin speed={0.5}>
        {(() => {
          const pts = [[0, 0, 0], [0.9, 0.4, 0], [-0.8, 0.5, 0.3], [0.3, -0.8, 0.4], [-0.5, -0.6, -0.5], [0.6, 0.2, -0.8]].map((p) => new THREE.Vector3(...p))
          const lines = new THREE.BufferGeometry().setFromPoints(pts.slice(1).flatMap((p) => [pts[0], p]))
          return <>
            <lineSegments geometry={lines}><lineBasicMaterial color={B} toneMapped={false} /></lineSegments>
            {pts.map((p, i) => <mesh key={i} position={p} geometry={geo.small} scale={i ? 1 : 1.8}><meshBasicMaterial color={i ? A : '#fff'} toneMapped={false} /></mesh>)}
          </>
        })()}
      </Spin>
    case 'hourglass':
      return <Spin speed={0.4}><group position={[0, 0.42, 0]} rotation={[Math.PI, 0, 0]}><Glass geo={geo.cone} /></group><group position={[0, -0.42, 0]}><Glass geo={geo.cone} color={A} edge={B} /></group></Spin>
    case 'shield':
      return <Spin speed={0.5}><Glass geo={new THREE.CylinderGeometry(0.8, 0.8, 0.2, 6)} /><mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.05, 0.015, 8, 96]} /><meshBasicMaterial color={A} toneMapped={false} /></mesh></Spin>
    default:
      return <Spin><Glass geo={geo.ico} /></Spin>
  }
}

/** Небольшой 3D-знак раздела */
export function Emblem({ kind, className = 'h-full w-full' }: { kind: EmblemKind; className?: string }) {
  return (
    <Scene className={className} camera={[0, 0, 3.6]} fallback={<div className="h-full w-full rounded-2xl bg-gradient-to-br from-violet/30 to-cyan/20" />}>
      <Content kind={kind} />
    </Scene>
  )
}
