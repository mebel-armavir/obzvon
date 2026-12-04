import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { rng } from './geometry'
import { lightBlend } from './materials'

/** Тонкие голографические кольца вокруг аватара */
export function Rings({ colorA, colorB, speed }: { colorA: string; colorB: string; speed: number }) {
  const g = useRef<THREE.Group>(null)
  const rings = useMemo(
    () => [
      { r: 0.62, y: 1.05, tilt: [1.35, 0, 0.18], c: colorA, w: 0.0016, s: 0.18 },
      { r: 0.74, y: 0.95, tilt: [1.72, 0.1, -0.22], c: colorB, w: 0.0014, s: -0.12 },
      { r: 0.5, y: 1.25, tilt: [1.5, 0, 0.05], c: colorA, w: 0.0011, s: 0.26 },
      { r: 0.86, y: 0.6, tilt: [1.62, 0, 0.1], c: colorB, w: 0.0012, s: -0.08 },
    ],
    [colorA, colorB],
  )
  useFrame((_, dt) => {
    g.current?.children.forEach((ch, i) => (ch.rotation.z += dt * rings[i].s * speed))
  })
  return (
    <group ref={g}>
      {rings.map((r, i) => (
        <group key={i} position={[0, r.y, 0]} rotation={r.tilt as [number, number, number]}>
          <mesh>
            <torusGeometry args={[r.r, r.w, 6, 220]} />
            <meshBasicMaterial ref={(m) => { if (m) lightBlend(m) }} color={new THREE.Color(r.c).multiplyScalar(0.75)} toneMapped={false} />
          </mesh>
          {/* «бусина» на орбите */}
          {i < 2 && (
            <mesh position={[r.r, 0, 0]}>
              <sphereGeometry args={[0.012, 16, 16]} />
              <meshBasicMaterial ref={(m) => { if (m) lightBlend(m) }} color="#ffffff" toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  )
}

/** Платформа: концентрические кольца-шкалы и световое пятно под ногами */
export function Platform({ colorA, colorB }: { colorA: string; colorB: string }) {
  const mat = useMemo(
    () =>
      lightBlend(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uA: { value: new THREE.Color(colorA) }, uB: { value: new THREE.Color(colorB) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uA; uniform vec3 uB; varying vec2 vUv;
          void main(){
            vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float a = atan(p.y, p.x);
            float glow = exp(-r * r * 9.0) * 0.55;
            float ring1 = smoothstep(0.006, 0.0, abs(r - 0.34)) ;
            float ring2 = smoothstep(0.004, 0.0, abs(r - 0.52)) * (0.5 + 0.5 * step(0.5, fract(a * 24.0 / 6.2832 + uTime * 0.05)));
            float ring3 = smoothstep(0.003, 0.0, abs(r - 0.78)) * 0.6;
            float ticks = smoothstep(0.03, 0.0, abs(r - 0.9)) * step(0.85, fract(a * 72.0 / 6.2832)) * 0.5;
            float sweep = smoothstep(0.25, 0.0, abs(mod(a - uTime * 0.6, 6.2832) - 3.1416) ) * smoothstep(0.9, 0.2, r) * 0.18;
            vec3 c = uA * (glow + ring1 * 0.9 + ring3 + sweep) + uB * (ring2 * 0.8 + ticks + glow * 0.6);
            gl_FragColor = vec4(c * smoothstep(1.0, 0.85, r), 1.0);
          }`,
      })),
    [colorA, colorB],
  )
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt))
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.002} material={mat}>
        <planeGeometry args={[2.4, 2.4]} />
      </mesh>
    </group>
  )
}

/** Медленно поднимающаяся световая пыль вокруг */
export function Dust({ count, colorA, colorB }: { count: number; colorA: string; colorB: string }) {
  const { geo, mat } = useMemo(() => {
    const rand = rng(3)
    const pos = new Float32Array(count * 3), seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const r = 0.35 + Math.pow(rand(), 0.7) * 1.6, a = rand() * Math.PI * 2
      pos.set([Math.cos(a) * r, rand() * 2.4, Math.sin(a) * r - 0.2], i * 3)
      seed[i] = rand()
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const mat = lightBlend(new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uA: { value: new THREE.Color(colorA) }, uB: { value: new THREE.Color(colorB) }, uPx: { value: Math.min(devicePixelRatio, 2) } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uPx; attribute float aSeed; varying float vS; varying float vA;
        void main(){
          vec3 p = position; p.y = mod(p.y + uTime * (0.02 + aSeed * 0.04), 2.4);
          p.x += sin(uTime * 0.3 + aSeed * 20.0) * 0.03;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vS = aSeed; vA = smoothstep(0.0, 0.3, p.y) * smoothstep(2.4, 1.6, p.y);
          gl_PointSize = (2.0 + aSeed * 5.0) * uPx * (3.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uA; uniform vec3 uB; varying float vS; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA * 0.55;
          gl_FragColor = vec4(mix(uA, uB, step(0.5, vS)) * a, 1.0); }`,
    }))
    return { geo, mat }
  }, [count, colorA, colorB])
  useFrame((_, dt) => (mat.uniforms.uTime.value += dt))
  return <points geometry={geo} material={mat} frustumCulled={false} />
}
