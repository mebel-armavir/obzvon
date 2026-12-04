"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

/* Общие шейдеры NEXUS: энергетическая сфера, ореол и мягкие частицы.
   Свечение делается аддитивными слоями без пост-обработки — дёшево для телефонов. */

const noise = /* glsl */ `
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
`;

export type EnergyUniforms = {
  uTime: { value: number };
  uIntensity: { value: number };
  uColorA: { value: THREE.Color };
  uColorB: { value: THREE.Color };
  uGrey: { value: number };
};

/** Материал энергетического ядра: френель + текучие полосы шума. */
export function useEnergyMaterial(colorA: string, colorB: string) {
  return useMemo(() => {
    const uniforms: EnergyUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uGrey: { value: 0 },
    };
    const m = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vP; varying vec3 vW;
        uniform float uTime; uniform float uIntensity;
        ${noise}
        void main(){
          vec3 p = position;
          float d = fbm(normal*2.2 + vec3(uTime*0.35)) - 0.5;
          p += normal * d * 0.12 * (0.6 + uIntensity*0.6);
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(p,1.0);
          vP = -mv.xyz; vW = p;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN; varying vec3 vP; varying vec3 vW;
        uniform float uTime; uniform float uIntensity; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uGrey;
        ${noise}
        void main(){
          vec3 v = normalize(vP);
          float fres = pow(1.0 - abs(dot(normalize(vN), v)), 2.2);
          float bands = fbm(vW*2.6 + vec3(0.0, uTime*0.6, uTime*0.25));
          float veins = smoothstep(0.52, 0.56, bands) - smoothstep(0.56, 0.62, bands);
          vec3 col = mix(uColorA, uColorB, smoothstep(0.25, 0.85, bands));
          col += veins * vec3(0.7, 0.95, 1.0) * (0.6 + uIntensity);
          col = col * (0.35 + 0.55*uIntensity) + fres * mix(uColorB, vec3(1.0), 0.25) * (0.9 + uIntensity*0.8);
          float g = dot(col, vec3(0.299,0.587,0.114));
          col = mix(col, vec3(g)*0.6, uGrey);
          float a = clamp(0.55 + fres*0.7 + veins*0.4, 0.0, 1.0);
          gl_FragColor = vec4(col, a);
        }`,
    });
    return { material: m, uniforms };
  }, [colorA, colorB]);
}

/** Ореол-«свечение» вокруг объекта (плоскость, всегда повёрнутая к камере). */
export function Halo({ color, size = 4, opacity = 0.55, intensityRef }: { color: string; size?: number; opacity?: number; intensityRef?: React.RefObject<number> }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uOpacity;
          void main(){ float d = distance(vUv, vec2(0.5)); float a = pow(smoothstep(0.5, 0.0, d), 2.4); gl_FragColor = vec4(uColor, a*uOpacity); }`,
      }),
    [color, opacity],
  );
  useFrame(({ camera }) => {
    if (!ref.current) return;
    ref.current.quaternion.copy(camera.quaternion);
    const k = intensityRef?.current ?? 1;
    (mat.uniforms.uOpacity.value as number) = opacity * (0.55 + 0.45 * k);
  });
  return (
    <mesh ref={ref} material={mat} renderOrder={-1}>
      <planeGeometry args={[size, size]} />
    </mesh>
  );
}

/** Материал мягких круглых частиц с затуханием по размеру. */
export function makePointsMaterial(color: string, size: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uTime: { value: 0 }, uPixel: { value: 1 }, uBoost: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uSize; uniform float uTime; uniform float uPixel; uniform float uBoost;
      varying float vTw;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vTw = 0.55 + 0.45*sin(uTime*1.7 + aSeed*31.0);
        gl_PointSize = uSize * uPixel * (0.6 + aSeed) * (1.0 + 0.4*uBoost) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uBoost; varying float vTw;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(mix(uColor, vec3(1.0), a*0.35), a * vTw * (0.55 + 0.25*uBoost));
      }`,
  });
}
