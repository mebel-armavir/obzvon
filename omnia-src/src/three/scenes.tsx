import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { Scene } from './Scene'
import { lightBlend } from './avatar/materials'

const A = new THREE.Color('#22d3ee'), B = new THREE.Color('#8b5cff')

// ---------- Цели: кристаллы, наполненные светом по прогрессу ----------
function Crystal({ x, progress, label, onClick, active, low }: { low: boolean; x: number; progress: number; label: string; onClick: () => void; active: boolean }) {
  const g = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  const shell = useMemo(() => new THREE.OctahedronGeometry(0.42, 0), [])
  const edges = useMemo(() => new THREE.EdgesGeometry(shell), [shell])
  useFrame(({ clock }, dt) => {
    if (!g.current) return
    g.current.rotation.y += dt * (hover || active ? 1.2 : 0.35)
    g.current.position.y = Math.sin(clock.elapsedTime * 0.8 + x) * 0.08
    const s = THREE.MathUtils.lerp(g.current.scale.x, hover || active ? 1.15 : 1, 0.1)
    g.current.scale.setScalar(s)
  })
  return (
    <group position={[x, 0, 0]}>
      <group ref={g} onClick={onClick} onPointerOver={() => setHover(true)} onPointerOut={() => setHover(false)} scale={1}>
        <group scale={[1, 1.5, 1]}>
          <mesh geometry={shell}>
            <meshStandardMaterial color={B} emissive={B} emissiveIntensity={0.25} transparent opacity={0.15} depthWrite={false} roughness={0.1} metalness={0.5} />
          </mesh>
          <lineSegments geometry={edges}><lineBasicMaterial color={progress >= 1 ? '#ffffff' : A} toneMapped={false} /></lineSegments>
          {/* ядро растёт с прогрессом */}
          <mesh scale={0.08 + progress * 0.28}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={progress >= 1 ? '#ffffff' : A} toneMapped={false} />
          </mesh>
        </group>
      </group>
      <mesh position={[0, -0.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.33, 48, 1, 0, Math.PI * 2 * Math.max(0.001, progress)]} />
        <meshBasicMaterial color={A} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <Html position={[0, low ? -1.5 : -1.12, 0]} center style={{ pointerEvents: 'none' }}>
        <div className={`w-24 text-center text-[10.5px] leading-tight ${active ? 'text-white' : 'text-silver'}`}>{label}<br /><span className="text-cyan">{Math.round(progress * 100)}%</span></div>
      </Html>
    </group>
  )
}

export function GoalCrystals({ goals, active, onPick, className }: { goals: { id: string; title: string; progress: number }[]; active?: string; onPick: (id: string) => void; className?: string }) {
  const list = goals.slice(0, 7)
  const gap = 1.25
  return (
    <Scene className={className} camera={[0, -0.05, 5.4]} fov={42} interactive>
      {list.map((g, i) => (
        <Crystal key={g.id} x={(i - (list.length - 1) / 2) * gap} progress={g.progress} label={g.title} low={i % 2 === 1} active={g.id === active} onClick={() => onPick(g.id)} />
      ))}
    </Scene>
  )
}

// ---------- Проекты: планеты на орбитах вокруг ядра ----------
function Planet({ r, speed, phase, size, color, progress, label, onClick, active }: { r: number; speed: number; phase: number; size: number; color: string; progress: number; label: string; onClick: () => void; active: boolean }) {
  const g = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  useFrame(({ clock }) => {
    if (!g.current) return
    const a = phase + clock.elapsedTime * speed
    g.current.position.set(Math.cos(a) * r, Math.sin(a * 0.7) * 0.15, Math.sin(a) * r)
  })
  const c = new THREE.Color(color)
  return (
    <>
      <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r, 0.004, 6, 160]} /><meshBasicMaterial color={c} transparent opacity={0.35} toneMapped={false} /></mesh>
      <group ref={g}>
        <mesh onClick={onClick} onPointerOver={() => setHover(true)} onPointerOut={() => setHover(false)} scale={hover || active ? 1.25 : 1}>
          <sphereGeometry args={[size, 32, 32]} />
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.5 + progress} transparent opacity={0.85} roughness={0.3} />
        </mesh>
        <mesh rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[size * 1.6, 0.006, 6, 64, Math.PI * 2 * Math.max(0.01, progress)]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <Html position={[0, size + 0.18, 0]} center style={{ pointerEvents: 'none' }}>
          <div className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] ${active ? 'bg-violet/40 text-white' : 'text-silver'}`}>{label} · {Math.round(progress * 100)}%</div>
        </Html>
      </group>
    </>
  )
}

export function ProjectSpace({ projects, active, onPick, className }: { projects: { id: string; title: string; color: string; progress: number; status: string }[]; active?: string; onPick: (id: string) => void; className?: string }) {
  return (
    <Scene className={className} camera={[0, 2.4, 5.4]} fov={40} interactive>
      <mesh><icosahedronGeometry args={[0.35, 1]} /><meshStandardMaterial color={B} emissive={B} emissiveIntensity={1.2} wireframe /></mesh>
      <mesh><sphereGeometry args={[0.18, 24, 24]} /><meshBasicMaterial color="#fff" toneMapped={false} /></mesh>
      {projects.map((p, i) => (
        <Planet key={p.id} r={0.9 + i * 0.42} speed={(p.status === 'active' ? 0.25 : 0.08) / (1 + i * 0.3)} phase={i * 2.1} size={0.12 + p.progress * 0.1}
          color={p.color} progress={p.progress} label={p.title} active={p.id === active} onClick={() => onPick(p.id)} />
      ))}
      <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={0.4} />
    </Scene>
  )
}

// ---------- Фокус: живая сфера, меняется по ходу таймера ----------
function FocusOrb({ progress, running }: { progress: number; running: boolean }) {
  const mat = useMemo(() => lightBlend(new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uP: { value: 0 }, uRun: { value: 0 }, uA: { value: A }, uB: { value: B } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uP; uniform float uRun;
      varying vec3 vN; varying vec3 vP; varying float vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      float n3(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        float amp = mix(0.05, 0.22, uRun) * (1.0 - uP * 0.6);
        float d = n3(normal * 2.2 + uTime * (0.25 + uRun * 0.5)) * amp;
        vec3 p = position + normal * d;
        vN = normalize(normalMatrix * normal); vP = p; vD = d;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uP; uniform vec3 uA; uniform vec3 uB; uniform float uTime;
      varying vec3 vN; varying vec3 vP; varying float vD;
      void main(){
        float f = pow(1.0 - abs(vN.z), 2.0);
        // заполнение снизу вверх по прогрессу
        float fill = smoothstep(uP * 2.0 - 1.02, uP * 2.0 - 0.98, vP.y);
        vec3 c = mix(uA, uB, fill);
        float lines = smoothstep(0.92, 1.0, abs(sin(vP.y * 40.0 + uTime)));
        gl_FragColor = vec4(c * (0.15 + f * 1.4 + vD * 3.0 + lines * 0.2), 1.0);
      }`,
  })), [])
  const g = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += dt
    mat.uniforms.uP.value += (progress - mat.uniforms.uP.value) * 0.05
    mat.uniforms.uRun.value += ((running ? 1 : 0) - mat.uniforms.uRun.value) * 0.03
    if (g.current) g.current.rotation.y += dt * (running ? 0.3 : 0.08)
  })
  return (
    <group>
      <mesh ref={g} material={mat}><icosahedronGeometry args={[1, 24]} /></mesh>
      {[1.35, 1.55].map((r, i) => (
        <mesh key={r} rotation={[Math.PI / 2 + (i ? 0.4 : -0.3), 0, 0]}>
          <torusGeometry args={[r, 0.006, 6, 160, Math.PI * 2 * (i ? 1 : Math.max(0.001, progress))]} />
          <meshBasicMaterial color={i ? B : A} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

export function FocusSphere({ progress, running, className }: { progress: number; running: boolean; className?: string }) {
  return (
    <Scene className={className} camera={[0, 0, 4.2]} fov={45}>
      <FocusOrb progress={progress} running={running} />
    </Scene>
  )
}
