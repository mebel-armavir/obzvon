import * as THREE from 'three'

/**
 * Свет складывается с фоном страницы: цвет добавляется, а прозрачность холста не меняется.
 * Так свечение ложится на CSS-фон без тёмных «подложек» вокруг частиц и линий.
 */
export function lightBlend<T extends THREE.Material>(m: T): T {
  m.transparent = true
  m.depthWrite = false
  m.blending = THREE.CustomBlending
  m.blendEquation = THREE.AddEquation
  m.blendSrc = THREE.OneFactor
  m.blendDst = THREE.OneFactor
  m.blendSrcAlpha = THREE.ZeroFactor
  m.blendDstAlpha = THREE.OneFactor
  return m
}

/** Общие uniform-ы неонового образа: одна копия на сцену, все материалы ссылаются на неё */
export function makeUniforms() {
  return {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color('#22d3ee') },
    uColorB: { value: new THREE.Color('#8b5cff') },
    uIntensity: { value: 1 },
    uAppear: { value: 0 }, // 0..1 — проявление снизу вверх
    uBreath: { value: 0 },
    uFaceMask: { value: 0 }, // 1 — лицо с фото поверх головы
    uFaceTop: { value: 0.15 }, // верх лица и полуширина в координатах головы
    uFaceHalfW: { value: 0.06 },
    uHeight: { value: 1.65 },
  }
}
export type AvatarUniforms = ReturnType<typeof makeUniforms>

const noise = /* glsl */ `
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
`

const common = /* glsl */ `
  uniform float uTime; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity;
  uniform float uAppear; uniform float uHeight; uniform float uFaceMask; uniform float uFaceTop; uniform float uFaceHalfW;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vObj;
  ${noise}
  vec3 neonGrad(float h){ return mix(uColorB, uColorA, clamp(h,0.0,1.0)); }
  // проявление: снизу вверх с яркой кромкой
  float appearEdge(float y, out float edge){
    float front = uAppear * (uHeight + 0.15) - 0.05;
    edge = smoothstep(0.06, 0.0, abs(y - front)) * step(uAppear, 0.999);
    return step(y, front);
  }
`

/** Голографическая «кожа» из света: френель, контурные линии, бегущий скан, мерцание */
export function hologramMaterial(u: AvatarUniforms, opts: { head?: boolean } = {}) {
  return lightBlend(new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    defines: opts.head ? { IS_HEAD: '' } : {},
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform float uBreath;
      varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vObj;
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        // дыхание: грудная клетка и плечи слегка расширяются
        #ifndef IS_HEAD
          float chest = exp(-pow((transformed.y - 1.2) / 0.16, 2.0));
          transformed += objectNormal * uBreath * 0.006 * chest;
          transformed.y += uBreath * 0.004 * smoothstep(1.0, 1.4, transformed.y);
        #endif
        vObj = transformed;
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * objectNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${common}
      void main(){
        float edge;
        if (appearEdge(vWorld.y, edge) < 0.5) discard;
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = normalize(vNormalW);
        float fres = pow(1.0 - abs(dot(N, V)), 2.4);
        float h = vWorld.y / uHeight;
        vec3 col = neonGrad(h * 1.1 - 0.05 + 0.12 * sin(uTime * 0.4 + vWorld.y * 3.0));

        // тонкие энергетические линии по высоте и бегущий вверх импульс
        float lines = smoothstep(0.92, 1.0, abs(sin(vWorld.y * 190.0))) * 0.5;
        float pulse = smoothstep(0.035, 0.0, abs(fract(vWorld.y * 0.45 - uTime * 0.12) - 0.5) - 0.0);
        float sparkle = smoothstep(0.86, 1.0, vnoise(vWorld * 90.0 + uTime * 0.6));
        float body = 0.07 + vnoise(vWorld * 14.0 + vec3(0.0, uTime * 0.3, 0.0)) * 0.05;

        float a = body + fres * 1.25 + lines * (0.25 + fres) + pulse * 0.35 + sparkle * 0.25;
        vec3 c = col * a + mix(col, vec3(1.0), 0.6) * fres * fres * 0.6;

        #ifndef IS_HEAD
          // верх шеи уходит внутрь головы — не даём ему просвечивать сквозь подбородок
          c *= 1.0 - smoothstep(1.395, 1.425, vObj.y) * smoothstep(0.075, 0.06, abs(vObj.x));
        #endif
        #ifdef IS_HEAD
          // под лицом с фото гасим переднюю часть головы, чтобы черты читались чётко
          float inFace = smoothstep(-0.01, 0.03, vObj.z)
            * smoothstep(uFaceHalfW + 0.006, uFaceHalfW - 0.03, abs(vObj.x))
            * smoothstep(uFaceTop + 0.004, uFaceTop - 0.03, vObj.y);
          c *= 1.0 - uFaceMask * inFace * 0.9;
          c *= mix(1.0, 0.55, uFaceMask); // затылок приглушён — главное лицо
        #endif
        c += mix(uColorA, vec3(1.0), 0.5) * edge * 2.0;
        gl_FragColor = vec4(c * uIntensity, 1.0);
      }
    `,
  }))
}

/**
 * Лицо с фотографии, превращённое в свет: яркость кадра задаёт плотность свечения,
 * контуры черт (оператор Собеля) — яркие неоновые линии.
 */
export function faceMaterial(u: AvatarUniforms, map: THREE.Texture) {
  return lightBlend(new THREE.ShaderMaterial({
    uniforms: { ...u, uMap: { value: map }, uTexel: { value: new THREE.Vector2(1 / 768, 1 / 768) } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aFade; attribute float aHair;
      varying vec2 vUv; varying float vFade; varying float vHair;
      varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vObj;
      void main(){
        vUv = uv; vFade = aFade; vHair = aHair; vObj = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${common}
      uniform sampler2D uMap; uniform vec2 uTexel;
      varying vec2 vUv; varying float vFade; varying float vHair;
      float lum(vec2 uv){ vec3 c = texture2D(uMap, uv).rgb; return dot(c, vec3(0.299, 0.587, 0.114)); }
      void main(){
        float edge;
        if (appearEdge(vWorld.y, edge) < 0.5) discard;
        float l = lum(vUv);
        float tl = lum(vUv + uTexel * vec2(-1., 1.)), t = lum(vUv + uTexel * vec2(0., 1.)), tr = lum(vUv + uTexel * vec2(1., 1.));
        float ml = lum(vUv + uTexel * vec2(-1., 0.)), mr = lum(vUv + uTexel * vec2(1., 0.));
        float bl = lum(vUv + uTexel * vec2(-1., -1.)), b = lum(vUv + uTexel * vec2(0., -1.)), br = lum(vUv + uTexel * vec2(1., -1.));
        float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
        float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
        float sob = clamp(length(vec2(gx, gy)) * 2.2, 0.0, 1.0);

        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 2.0);
        float scan = 0.85 + 0.15 * sin(vWorld.y * 900.0 + uTime * 2.0);
        // тени лица — фиолетовые, светлые зоны — голубые
        vec3 base = mix(uColorB, uColorA, smoothstep(0.15, 0.85, l));
        // кожа: тональный рисунок фото сохраняет черты; волосы: пряди светятся по контурам
        float tone = mix(0.16 + pow(l, 1.25) * 1.05, 0.12 + sob * 1.4, vHair);
        vec3 c = base * tone * scan
               + mix(uColorA, vec3(1.0), 0.55) * sob * mix(0.55, 0.35, vHair)
               + uColorA * fres * 0.55;
        c += mix(uColorA, vec3(1.0), 0.5) * edge * 2.0;
        gl_FragColor = vec4(c * uIntensity * vFade, 1.0);
      }
    `,
  }))
}

/** Частицы на поверхности тела: медленно отрываются и уплывают вверх */
export function particleMaterial(u: AvatarUniforms, size: number) {
  return lightBlend(new THREE.ShaderMaterial({
    uniforms: { ...u, uSize: { value: size }, uPixel: { value: Math.min(window.devicePixelRatio, 2) } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uSize; uniform float uPixel;
      attribute vec3 aNormal; attribute float aSeed;
      varying float vAlpha; varying float vMix; varying float vY;
      void main(){
        float life = fract(aSeed * 7.13 + uTime * (0.05 + aSeed * 0.06));
        vec3 p = position + aNormal * life * 0.06 + vec3(0.0, life * 0.12, 0.0);
        p.x += sin(uTime * 0.7 + aSeed * 40.0) * 0.004 * life;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vY = (modelMatrix * vec4(p, 1.0)).y;
        vAlpha = smoothstep(0.0, 0.15, life) * (1.0 - life);
        vMix = aSeed;
        gl_PointSize = uSize * uPixel * (0.6 + aSeed) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity; uniform float uAppear; uniform float uHeight;
      varying float vAlpha; varying float vMix; varying float vY;
      void main(){
        if (vY > uAppear * (uHeight + 0.15)) discard;
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        vec3 c = mix(uColorA, uColorB, step(0.6, vMix));
        gl_FragColor = vec4(mix(c, vec3(1.0), a * 0.4) * a * vAlpha * uIntensity, 1.0);
      }
    `,
  }))
}

/** Волосы из светящихся нитей: от корня к кончику цвет переходит из фиолетового в голубой */
export function hairMaterial(u: AvatarUniforms) {
  return lightBlend(new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aT; attribute float aSeed;
      varying float vT; varying float vY;
      void main(){
        vec3 p = position;
        // лёгкое колыхание кончиков
        p.x += sin(uTime * 1.3 + aSeed * 30.0) * 0.0025 * aT * aT;
        p.z += cos(uTime * 1.1 + aSeed * 20.0) * 0.002 * aT * aT;
        vT = aT;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vY = wp.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity; uniform float uAppear; uniform float uHeight;
      varying float vT; varying float vY;
      void main(){
        if (vY > uAppear * (uHeight + 0.15)) discard;
        vec3 c = mix(uColorB, uColorA, vT);
        float a = 0.22 + vT * 0.35;
        gl_FragColor = vec4(c * a * uIntensity, 1.0);
      }
    `,
  }))
}
