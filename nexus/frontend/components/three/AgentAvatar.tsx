"use client";
import { PerspectiveCamera, View } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { createPortal } from "react-dom";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { useGfx } from "./gfx";
import { lookFor, STATE_META, type AgentState, type Shape } from "./looks";
import { Halo, useEnergyMaterial } from "./materials";

/* ─────────── Общий холст: один WebGL-контекст на все аватары страницы ─────────── */

export function AvatarStage({ children }: { children: ReactNode }) {
  const gfx = useGfx();
  const [lost, setLost] = useState(false);
  const can3d = gfx.ready && gfx.webgl && !lost;
  return (
    <AvatarCtx.Provider value={{ can3d, gfx }}>
      {children}
      {can3d && createPortal(
        <Canvas
          className="!pointer-events-none !fixed !inset-0 !z-[5]"
          eventSource={typeof document !== "undefined" ? document.body : undefined}
          dpr={gfx.low ? 1 : [1, 1.6]}
          frameloop={gfx.reduced ? "demand" : "always"}
          gl={{ antialias: !gfx.low, alpha: true }}
          onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); })}
        >
          <View.Port />
        </Canvas>,
        document.body,
      )}
    </AvatarCtx.Provider>
  );
}

const AvatarCtx = createContext<{ can3d: boolean; gfx: ReturnType<typeof useGfx> }>({ can3d: false, gfx: { ready: false, webgl: false, reduced: false, low: false, mobile: false } });

/** 3D-аватар агента в DOM-разметке. Без WebGL — честная 2D-эмблема в тех же цветах. */
export function AgentAvatar({ agentKey, state, className, big, standalone }: { agentKey: string; state: AgentState; className?: string; big?: boolean; standalone?: boolean }) {
  const { can3d } = useContext(AvatarCtx);
  const look = lookFor(agentKey);
  if (standalone) return <StandaloneAvatar agentKey={agentKey} state={state} className={className} />;
  if (!can3d) return <AvatarFallback agentKey={agentKey} state={state} className={className} />;
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[0, 0.35, big ? 3.3 : 3.6]} fov={38} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[2, 3, 2]} intensity={2.2} color="#dfe8ff" />
      <pointLight position={[-2, -1, 1.5]} intensity={8} color={look.accent} distance={6} />
      <Avatar agentKey={agentKey} state={state} />
    </View>
  );
}

/** Отдельный холст — для окон поверх страницы (общий холст находится под ними). */
function StandaloneAvatar({ agentKey, state, className }: { agentKey: string; state: AgentState; className?: string }) {
  const gfx = useGfx();
  const look = lookFor(agentKey);
  if (!gfx.ready) return <div className={className} />;
  if (!gfx.webgl) return <AvatarFallback agentKey={agentKey} state={state} className={className} />;
  return (
    <div className={className}>
      <Canvas dpr={gfx.low ? 1 : [1, 1.6]} frameloop={gfx.reduced ? "demand" : "always"} camera={{ position: [0, 0.35, 3.1], fov: 38 }} gl={{ antialias: !gfx.low, alpha: true }}>
        <ambientLight intensity={0.35} />
        <directionalLight position={[2, 3, 2]} intensity={2.2} color="#dfe8ff" />
        <pointLight position={[-2, -1, 1.5]} intensity={8} color={look.accent} distance={6} />
        <Avatar agentKey={agentKey} state={state} />
      </Canvas>
    </div>
  );
}

function AvatarFallback({ agentKey, state, className }: { agentKey: string; state: AgentState; className?: string }) {
  const look = lookFor(agentKey);
  const off = state === "offline";
  return (
    <div className={className} aria-hidden>
      <div className="grid h-full w-full place-items-center">
        <div className="relative aspect-square w-1/2 rotate-45 rounded-2xl" style={{ background: off ? "#2a2f45" : `linear-gradient(135deg, ${look.color}, ${look.accent})`, boxShadow: off ? "none" : `0 0 40px ${look.color}88` }} />
      </div>
    </div>
  );
}

/* ─────────── Сам аватар ─────────── */

const STATE_ANIM: Record<AgentState, { spin: number; glow: number; bob: number }> = {
  offline: { spin: 0.1, glow: 0.18, bob: 0.02 },
  ready: { spin: 0.35, glow: 0.7, bob: 0.06 },
  thinking: { spin: 1.6, glow: 1.0, bob: 0.05 },
  working: { spin: 1.1, glow: 1.5, bob: 0.08 },
  completed: { spin: 0.5, glow: 1.0, bob: 0.06 },
  error: { spin: 0.2, glow: 0.9, bob: 0.03 },
};

function Avatar({ agentKey, state }: { agentKey: string; state: AgentState }) {
  const look = lookFor(agentKey);
  const off = state === "offline";
  const err = state === "error";
  const color = err ? "#ff5c7a" : look.color;
  const accent = err ? "#ffb547" : look.accent;
  const anim = STATE_ANIM[state];
  const body = useRef<THREE.Group>(null);
  const orbit = useRef<THREE.Group>(null);
  const glow = useRef(anim.glow);
  const spin = useRef(anim.spin);
  const burst = useRef<THREE.Mesh>(null);
  const burstT = useRef(-1);
  const prev = useRef<AgentState | null>(null);
  const { material: energy, uniforms } = useEnergyMaterial(color, accent);

  const solid = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5, metalness: 0.55, roughness: 0.28, transparent: true, opacity: off ? 0.6 : 0.92, flatShading: true }), [color, off]);
  const wire = useMemo(() => new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: off ? 0.22 : 0.45, blending: THREE.AdditiveBlending, depthWrite: false }), [accent, off]);
  const line = useMemo(() => new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), [accent]);

  useEffect(() => {
    // короткая вспышка при переходе в «выполнено»
    if (state === "completed" && prev.current !== "completed") burstT.current = 0;
    prev.current = state;
  }, [state]);

  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    const k = Math.min(1, dt * 3);
    glow.current += (anim.glow - glow.current) * k;
    spin.current += (anim.spin - spin.current) * k;
    let g = glow.current;
    if (err) g *= 0.6 + 0.4 * (Math.sin(t * 9) > 0.2 ? 1 : 0.35); // тревожное мерцание
    if (state === "working") g *= 0.85 + 0.15 * Math.sin(t * 6);
    solid.emissiveIntensity = 0.15 + g * 0.9;
    uniforms.uTime.value += dt * (0.5 + spin.current);
    uniforms.uIntensity.value = g;
    uniforms.uGrey.value = off ? 0.55 : 0;
    if (body.current) {
      body.current.rotation.y += dt * spin.current;
      body.current.position.y = Math.sin(t * 1.3) * anim.bob + (err ? Math.sin(t * 40) * 0.01 : 0);
    }
    if (orbit.current) orbit.current.rotation.z += dt * spin.current * 1.7;
    if (burst.current) {
      if (burstT.current >= 0) {
        burstT.current += dt;
        const p = burstT.current / 1.3;
        burst.current.visible = p < 1;
        burst.current.scale.setScalar(0.4 + p * 2.4);
        (burst.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
        if (p >= 1) burstT.current = -1;
      } else burst.current.visible = false;
    }
  });

  return (
    <group position={[0, -0.05, 0]}>
      <Halo color={color} size={2.6} opacity={off ? 0.12 : 0.35 * Math.min(1.4, anim.glow)} />
      <group ref={body}>
        <Body shape={look.shape} solid={solid} wire={wire} line={line} energy={energy} orbitRef={orbit} />
      </group>
      {/* голографический постамент */}
      <group position={[0, -0.82, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={line}>
          <ringGeometry args={[0.52, 0.55, 64]} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.62, 0.635, 64, 1, 0, Math.PI * 1.4]} />
          <meshBasicMaterial color={color} transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.5, 0.18, 0.84, 32, 1, true]} />
          <meshBasicMaterial color={color} transparent opacity={off ? 0.03 : 0.07} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <mesh ref={burst} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.8, 0]} visible={false}>
        <ringGeometry args={[0.5, 0.56, 64]} />
        <meshBasicMaterial color="#2ee6a6" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

type BodyProps = { shape: Shape; solid: THREE.Material; wire: THREE.Material; line: THREE.Material; energy: THREE.Material; orbitRef: React.RefObject<THREE.Group | null> };

/** Уникальная форма каждого агента. */
function Body({ shape, solid, wire, line, energy, orbitRef }: BodyProps) {
  const heart = (r = 0.17) => <mesh material={energy}><sphereGeometry args={[r, 24, 24]} /></mesh>;
  const ring = (r: number, rot: [number, number, number] = [Math.PI / 2, 0, 0], w = 0.008) => (
    <mesh rotation={rot} material={line}><torusGeometry args={[r, w, 6, 96]} /></mesh>
  );
  switch (shape) {
    case "core":
      return (<>
        <mesh material={energy}><icosahedronGeometry args={[0.42, 3]} /></mesh>
        <mesh material={wire}><icosahedronGeometry args={[0.55, 1]} /></mesh>
        <group ref={orbitRef}>{ring(0.75, [1.2, 0.3, 0])}{ring(0.86, [0.3, 1.1, 0])}</group>
      </>);
    case "twin":
      return (<>
        {heart(0.14)}
        <group ref={orbitRef} rotation={[0.5, 0, 0]}>
          <mesh position={[0.36, 0, 0]} material={solid}><dodecahedronGeometry args={[0.24, 0]} /></mesh>
          <mesh position={[-0.36, 0, 0]} material={solid}><dodecahedronGeometry args={[0.24, 0]} /></mesh>
          <mesh position={[0.36, 0, 0]} material={wire}><dodecahedronGeometry args={[0.3, 0]} /></mesh>
          <mesh position={[-0.36, 0, 0]} material={wire}><dodecahedronGeometry args={[0.3, 0]} /></mesh>
          {ring(0.36, [Math.PI / 2, 0, 0], 0.005)}
        </group>
      </>);
    case "radar":
      return (<>
        <mesh scale={[1, 1.35, 1]} material={solid}><octahedronGeometry args={[0.4, 0]} /></mesh>
        <mesh scale={[1, 1.35, 1]} material={wire}><octahedronGeometry args={[0.5, 0]} /></mesh>
        {heart(0.12)}
        <group ref={orbitRef} rotation={[Math.PI / 2.3, 0, 0]}>
          <mesh material={line}><ringGeometry args={[0.55, 0.85, 48, 1, 0, 1.1]} /></mesh>
          {ring(0.85, [0, 0, 0])}
        </group>
      </>);
    case "layers":
      return (<>
        {[0.28, 0, -0.28].map((y, i) => (
          <mesh key={i} position={[0, y, 0]} rotation={[0, i * 0.6, 0]} material={i === 1 ? solid : wire}>
            <cylinderGeometry args={[0.52 - i * 0.08, 0.52 - i * 0.08, 0.07, 6]} />
          </mesh>
        ))}
        {heart(0.13)}
        <group ref={orbitRef}>{ring(0.7, [Math.PI / 2, 0, 0])}</group>
      </>);
    case "star":
      return (<>
        <mesh material={solid}><tetrahedronGeometry args={[0.5, 0]} /></mesh>
        <mesh rotation={[Math.PI, Math.PI / 2, 0]} material={wire}><tetrahedronGeometry args={[0.55, 0]} /></mesh>
        {heart(0.12)}
        <group ref={orbitRef}>{ring(0.72, [1.4, 0.4, 0])}</group>
      </>);
    case "knot":
      return (<>
        <mesh material={solid}><torusKnotGeometry args={[0.32, 0.085, 140, 14, 2, 3]} /></mesh>
        <mesh material={wire}><torusKnotGeometry args={[0.32, 0.12, 70, 8, 2, 3]} /></mesh>
        <group ref={orbitRef}>{ring(0.72, [1.1, 0, 0.4])}</group>
      </>);
    case "cube":
      return (<>
        <mesh material={wire}><boxGeometry args={[0.72, 0.72, 0.72, 2, 2, 2]} /></mesh>
        <mesh rotation={[0.6, 0.6, 0]} material={solid}><boxGeometry args={[0.38, 0.38, 0.38]} /></mesh>
        {heart(0.1)}
        <group ref={orbitRef}>{ring(0.78, [Math.PI / 2, 0, 0])}</group>
      </>);
    case "beacon":
      return (<>
        <mesh position={[0, 0.05, 0]} rotation={[Math.PI, 0, 0]} material={solid}><coneGeometry args={[0.36, 0.8, 5]} /></mesh>
        <mesh position={[0, 0.05, 0]} rotation={[Math.PI, 0, 0]} material={wire}><coneGeometry args={[0.44, 0.95, 5]} /></mesh>
        <mesh position={[0, 0.5, 0]} material={energy}><sphereGeometry args={[0.13, 20, 20]} /></mesh>
        <group ref={orbitRef} position={[0, 0.5, 0]}>{ring(0.3, [Math.PI / 2, 0, 0])}{ring(0.48, [Math.PI / 2, 0, 0], 0.005)}</group>
      </>);
    case "coins":
      return (<>
        {[-0.22, 0, 0.22].map((y, i) => (
          <mesh key={i} position={[i * 0.05 - 0.05, y, 0]} rotation={[0.25, 0, 0.1]} material={i === 1 ? wire : solid}>
            <cylinderGeometry args={[0.38, 0.38, 0.09, 28]} />
          </mesh>
        ))}
        <group ref={orbitRef}>{ring(0.68, [1.3, 0, 0])}</group>
      </>);
    case "gear":
      return (<>
        <group ref={orbitRef}>
          <mesh material={solid}><torusGeometry args={[0.38, 0.09, 10, 40]} /></mesh>
          {Array.from({ length: 8 }).map((_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return <mesh key={i} position={[Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0]} rotation={[0, 0, a]} material={solid}><boxGeometry args={[0.14, 0.11, 0.16]} /></mesh>;
          })}
          <mesh material={wire}><torusGeometry args={[0.58, 0.02, 6, 48]} /></mesh>
        </group>
        {heart(0.18)}
      </>);
    case "capsule":
      return (<>
        <mesh material={solid}><capsuleGeometry args={[0.24, 0.5, 6, 16]} /></mesh>
        <mesh material={wire}><capsuleGeometry args={[0.3, 0.55, 4, 10]} /></mesh>
        <group ref={orbitRef}>{ring(0.6, [1.3, 0.2, 0])}</group>
      </>);
    case "column":
      return (<>
        <mesh material={solid}><cylinderGeometry args={[0.28, 0.28, 0.95, 6]} /></mesh>
        <mesh material={wire}><cylinderGeometry args={[0.36, 0.36, 1.05, 6]} /></mesh>
        {heart(0.12)}
        <group ref={orbitRef}>{ring(0.58, [Math.PI / 2, 0, 0])}</group>
      </>);
    case "prism":
      return (<>
        <mesh material={solid}><coneGeometry args={[0.42, 0.95, 3]} /></mesh>
        <mesh material={wire}><coneGeometry args={[0.5, 1.05, 3]} /></mesh>
        <group ref={orbitRef}>{ring(0.62, [1.5, 0, 0.3])}</group>
      </>);
    case "orbit":
      return (<>
        {heart(0.24)}
        <mesh material={wire}><sphereGeometry args={[0.34, 12, 8]} /></mesh>
        <group ref={orbitRef}>
          {[[1.2, 0, 0], [0, 1.2, 0.5], [0.6, -0.9, 0]].map((r, i) => (
            <group key={i} rotation={r as [number, number, number]}>
              {ring(0.62, [Math.PI / 2, 0, 0], 0.005)}
              <mesh position={[0.62, 0, 0]} material={solid}><sphereGeometry args={[0.06, 12, 12]} /></mesh>
            </group>
          ))}
        </group>
      </>);
    case "shard":
      return (<>
        <mesh scale={[0.7, 1.5, 0.7]} material={solid}><octahedronGeometry args={[0.42, 0]} /></mesh>
        <mesh scale={[0.7, 1.5, 0.7]} rotation={[0, 0.4, 0]} material={wire}><octahedronGeometry args={[0.52, 0]} /></mesh>
        <group ref={orbitRef}>{ring(0.6, [1.2, 0, 0.6])}</group>
      </>);
    case "compass":
    default:
      return (<>
        <mesh scale={[1, 0.35, 1]} material={solid}><octahedronGeometry args={[0.55, 0]} /></mesh>
        <mesh material={wire}><icosahedronGeometry args={[0.4, 0]} /></mesh>
        {heart(0.12)}
        <group ref={orbitRef}>
          {ring(0.72, [Math.PI / 2, 0, 0])}
          <mesh position={[0, 0, 0]} rotation={[0, 0, 0]} material={line}><boxGeometry args={[1.3, 0.012, 0.012]} /></mesh>
        </group>
      </>);
  }
}

export { STATE_META };
