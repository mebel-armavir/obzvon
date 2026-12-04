import{aY as n,aZ as l,a_ as o,a$ as f,u as i,v as u,m as t}from"./three-DOJ-EXqE.js";function r(e){return e.transparent=!0,e.depthWrite=!1,e.blending=n,e.blendEquation=l,e.blendSrc=o,e.blendDst=o,e.blendSrcAlpha=f,e.blendDstAlpha=o,e}function m(){return{uTime:{value:0},uColorA:{value:new t("#22d3ee")},uColorB:{value:new t("#8b5cff")},uIntensity:{value:1},uAppear:{value:0},uBreath:{value:0},uFaceMask:{value:0},uFaceTop:{value:.15},uFaceHalfW:{value:.06},uHeight:{value:1.65}}}const v=`
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
`,s=`
  uniform float uTime; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity;
  uniform float uAppear; uniform float uHeight; uniform float uFaceMask; uniform float uFaceTop; uniform float uFaceHalfW;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vObj;
  ${v}
  vec3 neonGrad(float h){ return mix(uColorB, uColorA, clamp(h,0.0,1.0)); }
  // проявление: снизу вверх с яркой кромкой
  float appearEdge(float y, out float edge){
    float front = uAppear * (uHeight + 0.15) - 0.05;
    edge = smoothstep(0.06, 0.0, abs(y - front)) * step(uAppear, 0.999);
    return step(y, front);
  }
`;function d(e,a={}){return r(new i({uniforms:e,transparent:!0,depthWrite:!1,side:u,defines:a.head?{IS_HEAD:""}:{},vertexShader:`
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
    `,fragmentShader:`
      ${s}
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
    `}))}function p(e,a){return r(new i({uniforms:{...e,uSize:{value:a},uPixel:{value:Math.min(window.devicePixelRatio,2)}},transparent:!0,depthWrite:!1,vertexShader:`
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
    `,fragmentShader:`
      uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity; uniform float uAppear; uniform float uHeight;
      varying float vAlpha; varying float vMix; varying float vY;
      void main(){
        if (vY > uAppear * (uHeight + 0.15)) discard;
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        vec3 c = mix(uColorA, uColorB, step(0.6, vMix));
        gl_FragColor = vec4(mix(c, vec3(1.0), a * 0.4) * a * vAlpha * uIntensity, 1.0);
      }
    `}))}function h(e){return r(new i({uniforms:e,transparent:!0,depthWrite:!1,vertexShader:`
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
    `,fragmentShader:`
      uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity; uniform float uAppear; uniform float uHeight;
      varying float vT; varying float vY;
      void main(){
        if (vY > uAppear * (uHeight + 0.15)) discard;
        vec3 c = mix(uColorB, uColorA, vT);
        float a = 0.22 + vT * 0.35;
        gl_FragColor = vec4(c * a * uIntensity, 1.0);
      }
    `}))}export{h as a,d as h,r as l,m,p};
