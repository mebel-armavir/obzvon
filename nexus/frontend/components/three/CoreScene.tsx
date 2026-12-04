"use client";
import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useGfx, useInView } from "./gfx";
import { lookFor, STATE_META, type AgentState } from "./looks";
import { Halo, makePointsMaterial, useEnergyMaterial } from "./materials";

export type CoreState = "offline" | "stopped" | "ready" | "thinking" | "working" | "generating";

const PROFILE: Record<CoreState, { intensity: number; spin: number; pulses: number; grey: number; a: string; b: string }> = {
  offline: { intensity: 0.18, spin: 0.12, pulses: 0, grey: 0.85, a: "#2a2f45", b: "#6b7391" },
  stopped: { intensity: 0.3, spin: 0.04, pulses: 0, grey: 0.2, a: "#3a0d1c", b: "#ff5c7a" },
  ready: { intensity: 0.55, spin: 0.35, pulses: 0, grey: 0, a: "#3b1fb8", b: "#36dfff" },
  thinking: { intensity: 0.85, spin: 1.1, pulses: 3, grey: 0, a: "#5b2fd6", b: "#9fe9ff" },
  working: { intensity: 1.05, spin: 0.9, pulses: 6, grey: 0, a: "#3478ff", b: "#36dfff" },
  generating: { intensity: 1.4, spin: 1.8, pulses: 10, grey: 0, a: "#8957ff", b: "#7cf0ff" },
};

export type OrbitAgent = { key: string; name: string; state: AgentState | string };

type Props = {
  state: CoreState;
  agents?: OrbitAgent[];
  onCoreClick?: () => void;
  onAgentClick?: (key: string) => void;
  compact?: boolean;
  interactive?: boolean;
  className?: string;
};

const RINGS = [
  { r: 1.62, tilt: [1.2, 0.2, 0], speed: 0.6, color: "#36dfff", width: 0.008 },
  { r: 1.95, tilt: [0.35, 0.9, 0.2], speed: -0.42, color: "#8957ff", width: 0.006 },
  { r: 2.32, tilt: [1.75, -0.5, 0.4], speed: 0.28, color: "#3478ff", width: 0.005 },
];

function Ring({ r, tilt, speed, color, width, spinRef, pulses, intensityRef }: (typeof RINGS)[number] & { spinRef: React.RefObject<number>; pulses: number; intensityRef: React.RefObject<number> }) {
  const g = useRef<THREE.Group>(null);
  const pulseRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ticks = useMemo(() => {
    const n = 90;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos.set([Math.cos(a) * (r + 0.07), Math.sin(a) * (r + 0.07), 0], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return geo;
  }, [r]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), [color]);
  useFrame((_, dt) => {
    if (!g.current) return;
    g.current.rotation.z += dt * speed * (spinRef.current ?? 0.4);
    mat.opacity = 0.35 + 0.45 * Math.min(1, intensityRef.current ?? 0.5);
    const t = performance.now() / 1000;
    pulseRefs.current.forEach((m, i) => {
      if (!m) return;
      const a = t * (1.4 + i * 0.13) * Math.sign(speed || 1) + (i / Math.max(1, pulses)) * Math.PI * 2;
      m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    });
  });
  return (
    <group rotation={tilt as [number, number, number]}>
      <group ref={g}>
        <mesh material={mat}>
          <torusGeometry args={[r, width, 6, 220]} />
        </mesh>
        <points geometry={ticks}>
          <pointsMaterial color={color} size={0.018} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
        {Array.from({ length: pulses }).map((_, i) => (
          <mesh key={i} ref={(m) => { pulseRefs.current[i] = m; }}>
            <sphereGeometry args={[0.035, 10, 10]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.95} blending={THREE.AdditiveBlending} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Particles({ count, boostRef }: { count: number; boostRef: React.RefObject<number> }) {
  const ref = useRef<THREE.Points>(null);
  const { gl } = useThree();
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 2.7 + Math.pow(Math.random(), 1.6) * 4.2;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.62, r * Math.sin(ph) * Math.sin(th)], i * 3);
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return { geo: g, mat: makePointsMaterial("#9fd8ff", 26) };
  }, [count]);
  useFrame((st, dt) => {
    if (!ref.current) return;
    ref.current.rotation.y += dt * 0.03 * (1 + (boostRef.current ?? 0.5));
    mat.uniforms.uTime.value = st.clock.elapsedTime;
    mat.uniforms.uPixel.value = gl.getPixelRatio();
    mat.uniforms.uBoost.value = boostRef.current ?? 0.5;
  });
  return <points ref={ref} geometry={geo} material={mat} />;
}

function Lattice({ intensityRef }: { intensityRef: React.RefObject<number> }) {
  const ref = useRef<THREE.Group>(null);
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.28, 1)), []);
  const verts = useMemo(() => new THREE.IcosahedronGeometry(1.28, 1), []);
  const lineMat = useMemo(() => new THREE.LineBasicMaterial({ color: "#7fb2ff", transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.rotation.y -= dt * 0.12;
    ref.current.rotation.x += dt * 0.05;
    lineMat.opacity = 0.14 + 0.28 * Math.min(1.2, intensityRef.current ?? 0.5);
  });
  return (
    <group ref={ref}>
      <lineSegments geometry={edges} material={lineMat} />
      <points geometry={verts}>
        <pointsMaterial color="#cfe8ff" size={0.045} transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}

/** Узел-агент на орбите + энергетический луч к ядру (ярче, когда агент работает). */
function AgentNode({ agent, index, total, onClick }: { agent: OrbitAgent; index: number; total: number; onClick?: (k: string) => void }) {
  const look = lookFor(agent.key);
  const meta = STATE_META[(agent.state as AgentState)] || STATE_META.ready;
  const active = agent.state === "working" || agent.state === "thinking";
  const offline = agent.state === "offline";
  const node = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const base = (index / total) * Math.PI * 2;
  const R = 3.35;
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0)]);
    const m = new THREE.LineDashedMaterial({ color: look.color, dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: active ? 0.85 : offline ? 0.06 : 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
    return new THREE.Line(g, m);
  }, [look.color, active, offline]);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const a = base + t * 0.06;
    const y = Math.sin(t * 0.7 + index) * 0.28;
    const p = new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R);
    node.current?.position.copy(p);
    if (node.current) node.current.rotation.y = t * (active ? 2.2 : 0.6);
    const pos = line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(1, p.x, p.y, p.z);
    pos.needsUpdate = true;
    // бегущие штрихи — «поток энергии» к ядру: сдвигаем дистанции линии во времени
    line.computeLineDistances();
    const ld = line.geometry.attributes.lineDistance as THREE.BufferAttribute;
    const shift = -t * (active ? 0.9 : 0.15);
    for (let i = 0; i < ld.count; i++) ld.setX(i, ld.getX(i) + shift);
    ld.needsUpdate = true;
  });
  return (
    <>
      <primitive object={line} />
      <group
        ref={node}
        onClick={(e) => { e.stopPropagation(); onClick?.(agent.key); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        <mesh scale={hover ? 1.35 : 1}>
          <octahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial color={offline ? "#3a4058" : look.color} emissive={offline ? "#111" : look.color} emissiveIntensity={active ? 2.2 : 0.9} roughness={0.25} metalness={0.4} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.32, 12, 12]} />
          <meshBasicMaterial visible={false} />
        </mesh>
        {!offline && <Halo color={look.color} size={active ? 1.1 : 0.7} opacity={active ? 0.8 : 0.45} />}
        {hover && (
          <Html center distanceFactor={9} position={[0, 0.42, 0]} zIndexRange={[20, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-lg bg-[#070911]/90 px-2.5 py-1.5 text-xs text-white shadow-lg ring-1 ring-white/15">
              <div className="font-medium">{agent.name}</div>
              <div style={{ color: meta.color }}>{meta.label}</div>
            </div>
          </Html>
        )}
      </group>
    </>
  );
}

function CoreObject({ state, agents, onCoreClick, onAgentClick, compact, particleCount, pointer }: Props & { particleCount: number; pointer: boolean }) {
  const p = PROFILE[state];
  const { material, uniforms } = useEnergyMaterial(p.a, p.b);
  const intensity = useRef(p.intensity);
  const spin = useRef(p.spin);
  const root = useRef<THREE.Group>(null);
  const coreMesh = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  const targetA = useMemo(() => new THREE.Color(p.a), [p.a]);
  const targetB = useMemo(() => new THREE.Color(p.b), [p.b]);

  useFrame((st, dt) => {
    const k = Math.min(1, dt * 2.5);
    const ti = p.intensity + (hover ? 0.25 : 0) + (state === "generating" ? Math.sin(st.clock.elapsedTime * 7) * 0.15 : 0);
    intensity.current += (ti - intensity.current) * k;
    spin.current += (p.spin - spin.current) * k;
    uniforms.uTime.value += dt * (0.4 + spin.current * 0.9);
    uniforms.uIntensity.value = intensity.current;
    uniforms.uGrey.value += (p.grey - uniforms.uGrey.value) * k;
    uniforms.uColorA.value.lerp(targetA, k);
    uniforms.uColorB.value.lerp(targetB, k);
    if (coreMesh.current) {
      coreMesh.current.rotation.y += dt * 0.18 * (0.3 + spin.current);
      const s = 1 + Math.sin(st.clock.elapsedTime * (1.2 + intensity.current * 2)) * 0.018 * (0.5 + intensity.current);
      coreMesh.current.scale.setScalar(s);
    }
    if (root.current && pointer) {
      root.current.rotation.x += (st.pointer.y * 0.18 - root.current.rotation.x) * 0.04;
      root.current.rotation.y += (st.pointer.x * 0.25 - root.current.rotation.y) * 0.04;
    }
  });

  return (
    <group ref={root}>
      <ambientLight intensity={0.25} />
      <pointLight position={[0, 0, 0]} intensity={18 * intensity.current} color={p.b} distance={8} />
      <pointLight position={[4, 4, 5]} intensity={30} color="#8957ff" distance={18} />
      <Halo color={p.b} size={compact ? 5.2 : 6.4} opacity={state === "offline" ? 0.18 : 0.42} intensityRef={intensity} />
      <Halo color={p.a} size={compact ? 3.4 : 4} opacity={0.5} intensityRef={intensity} />
      <mesh
        ref={coreMesh}
        material={material}
        onClick={(e) => { e.stopPropagation(); onCoreClick?.(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); if (onCoreClick) document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        <icosahedronGeometry args={[0.92, compact ? 24 : 48]} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.42, 24, 24]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.35 * Math.min(1, p.intensity + 0.2)} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <Lattice intensityRef={intensity} />
      {RINGS.slice(0, compact ? 2 : 3).map((r, i) => (
        <Ring key={i} {...r} spinRef={spin} intensityRef={intensity} pulses={i === 0 ? Math.ceil(p.pulses / 2) : Math.floor(p.pulses / (i + 1))} />
      ))}
      {particleCount > 0 && <Particles count={particleCount} boostRef={intensity} />}
      {!compact && agents?.map((a, i) => <AgentNode key={a.key} agent={a} index={i} total={agents.length} onClick={onAgentClick} />)}
    </group>
  );
}

/** Запасной вариант без WebGL: честная статичная эмблема ядра (CSS), без имитации 3D. */
export function CoreFallback({ state, className }: { state: CoreState; className?: string }) {
  const p = PROFILE[state];
  return (
    <div className={className} aria-hidden>
      <div className="relative mx-auto aspect-square h-full max-h-full">
        <div className="absolute inset-[22%] rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #fff8, ${p.b} 30%, ${p.a} 70%, transparent 72%)`, boxShadow: `0 0 80px ${p.b}88` }} />
        <div className="absolute inset-[12%] rounded-full border" style={{ borderColor: `${p.b}66` }} />
        <div className="absolute inset-[4%] rounded-full border border-dashed" style={{ borderColor: "#8957ff55" }} />
      </div>
    </div>
  );
}

/** Интерактивная 3D-сцена ядра NEXUS. */
export default function CoreScene({ state, agents, onCoreClick, onAgentClick, compact, interactive = true, className }: Props) {
  const gfx = useGfx();
  const wrap = useRef<HTMLDivElement>(null);
  const visible = useInView(wrap);
  const [lost, setLost] = useState(false);

  useEffect(() => () => { document.body.style.cursor = ""; }, []);

  if (!gfx.ready) return <div ref={wrap} className={className} />;
  if (!gfx.webgl || lost) return <div ref={wrap} className={className}><CoreFallback state={state} className="h-full w-full" /></div>;

  const particles = compact ? (gfx.low ? 120 : 260) : gfx.low ? 380 : gfx.mobile ? 600 : 1100;
  const controls = interactive && !compact && !gfx.mobile;
  return (
    <div ref={wrap} className={className} style={{ touchAction: "pan-y" }}>
      <Canvas
        dpr={gfx.low ? 1 : [1, 1.75]}
        frameloop={gfx.reduced ? "demand" : visible ? "always" : "never"}
        camera={{ position: [0, 0.4, compact ? 5.6 : 7.4], fov: 42 }}
        gl={{ antialias: !gfx.low, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); });
        }}
      >
        <CoreObject state={state} agents={agents} onCoreClick={onCoreClick} onAgentClick={onAgentClick} compact={compact} particleCount={particles} pointer={!gfx.mobile && !controls} />
        {controls && <OrbitControls enableZoom={false} enablePan={false} enableDamping dampingFactor={0.08} rotateSpeed={0.5} minPolarAngle={Math.PI * 0.28} maxPolarAngle={Math.PI * 0.72} autoRotate={!gfx.reduced} autoRotateSpeed={state === "offline" ? 0.15 : 0.45} />}
      </Canvas>
    </div>
  );
}
