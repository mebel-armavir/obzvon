import{j as i,a as d}from"./react-fiUGclp7.js";import{u as ee,b as R,d as me,C as de,E as ve,B as pe,V as he,O as ge,e as xe}from"./r3f-Y4au487n.js";import{aM as ye,aN as be,aO as Z,aP as Me,aH as Y,aq as we,r as O,d as Ae,c as S,a7 as X,z as U,af as D,aQ as Q,aR as Se,as as je,aS as Te,aF as Ce,x as Fe}from"./three-CAI7LpF8.js";import{c as ze,u as Be,S as _e}from"./index-0Fr9q0Ei.js";const re={name:"person-arms-spread",size:24,node:[["path",{d:"M12 8v6",key:"1ib9pf"}],["path",{d:"m16 21-.59-1.27A32.6 32.6 0 0 0 12 14a32.6 32.6 0 0 0-3.41 5.73L8 21",key:"kqdntc"}],["path",{d:"M5 6s3.5 2 7 2 7-2 7-2",key:"bp6qwo"}],["circle",{cx:"12",cy:"4",r:"1",fill:"currentColor",key:"rt54ux"}]],aliases:["person-standing"]};re.node;const Pe=ze(re);let G=null;function We(){if(G!==null)return G;try{const e=document.createElement("canvas");G=!!(e.getContext("webgl2")||e.getContext("webgl"))}catch{G=!1}return G}function Ie(){const e=navigator,o=e.hardwareConcurrency||4,a=e.deviceMemory||4,t=Math.min(window.innerWidth,window.innerHeight)<600;return o<=4||a<=2?"low":t||o<=6?"medium":"high"}function Ee(){var e;return((e=window.matchMedia)==null?void 0:e.call(window,"(prefers-reduced-motion: reduce)").matches)??!1}const ke={low:{dpr:[1,1.25],particles:1800,hair:1600,dust:250,bloom:!1,reflect:!1},medium:{dpr:[1,1.6],particles:4500,hair:3200,dust:600,bloom:!0,reflect:!1},high:{dpr:[1,2],particles:9e3,hair:5e3,dust:1200,bloom:!0,reflect:!0}};function V(e){return e.transparent=!0,e.depthWrite=!1,e.blending=ye,e.blendEquation=be,e.blendSrc=Z,e.blendDst=Z,e.blendSrcAlpha=Me,e.blendDstAlpha=Z,e}function Ne(){return{uTime:{value:0},uColorA:{value:new O("#22d3ee")},uColorB:{value:new O("#8b5cff")},uIntensity:{value:1},uAppear:{value:0},uBreath:{value:0},uFaceMask:{value:0},uFaceTop:{value:.15},uFaceHalfW:{value:.06},uHeight:{value:1.65}}}const He=`
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
`,se=`
  uniform float uTime; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity;
  uniform float uAppear; uniform float uHeight; uniform float uFaceMask; uniform float uFaceTop; uniform float uFaceHalfW;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vObj;
  ${He}
  vec3 neonGrad(float h){ return mix(uColorB, uColorA, clamp(h,0.0,1.0)); }
  // проявление: снизу вверх с яркой кромкой
  float appearEdge(float y, out float edge){
    float front = uAppear * (uHeight + 0.15) - 0.05;
    edge = smoothstep(0.06, 0.0, abs(y - front)) * step(uAppear, 0.999);
    return step(y, front);
  }
`;function J(e,o={}){return V(new Y({uniforms:e,transparent:!0,depthWrite:!1,side:we,defines:o.head?{IS_HEAD:""}:{},vertexShader:`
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
      ${se}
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
        #endif
        c += mix(uColorA, vec3(1.0), 0.5) * edge * 2.0;
        gl_FragColor = vec4(c * uIntensity, 1.0);
      }
    `}))}function Ue(e,o){return V(new Y({uniforms:{...e,uMap:{value:o},uTexel:{value:new Ae(1/768,1/768)}},transparent:!0,depthWrite:!1,vertexShader:`
      attribute float aFade;
      varying vec2 vUv; varying float vFade;
      varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vObj;
      void main(){
        vUv = uv; vFade = aFade; vObj = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,fragmentShader:`
      ${se}
      uniform sampler2D uMap; uniform vec2 uTexel;
      varying vec2 vUv; varying float vFade;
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
        vec3 c = base * (0.18 + pow(l, 1.4) * 0.95) * scan
               + mix(uColorA, vec3(1.0), 0.55) * sob * 0.9
               + uColorA * fres * 0.6;
        c += mix(uColorA, vec3(1.0), 0.5) * edge * 2.0;
        gl_FragColor = vec4(c * uIntensity * vFade, 1.0);
      }
    `}))}function Ve(e,o){return V(new Y({uniforms:{...e,uSize:{value:o},uPixel:{value:Math.min(window.devicePixelRatio,2)}},transparent:!0,depthWrite:!1,vertexShader:`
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
    `}))}function Re(e){return V(new Y({uniforms:e,transparent:!0,depthWrite:!1,vertexShader:`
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
    `}))}const L=new S(0,1.44,-.012);function te(e=1){let o=e>>>0;return()=>(o=o*1664525+1013904223>>>0)/4294967296}function ae(e,o,a){const t=(e[0]-o[0])/a[0],n=(e[1]-o[1])/a[1],r=(e[2]-o[2])/a[2],s=Math.hypot(t,n,r),l=Math.hypot(t/a[0],n/a[1],r/a[2]);return l===0?-Math.min(...a):s*(s-1)/l}function Oe(e,o,a,t,n){const r=[e[0]-o[0],e[1]-o[1],e[2]-o[2]],s=[a[0]-o[0],a[1]-o[1],a[2]-o[2]],l=Math.max(0,Math.min(1,(r[0]*s[0]+r[1]*s[1]+r[2]*s[2])/(s[0]**2+s[1]**2+s[2]**2)));return Math.hypot(r[0]-s[0]*l,r[1]-s[1]*l,r[2]-s[2]*l)-(t+(n-t)*l)}const ne=(e,o,a)=>{const t=Math.max(a-Math.abs(e-o),0)/a;return Math.min(e,o)-t*t*a*.25};function De(e){const o=[e[0]+L.x,e[1]+L.y,e[2]+L.z];let a=ae(o,[0,1.555,-.01],[.077,.1,.095]);return a=ne(a,ae(o,[0,1.5,.022],[.066,.075,.075]),.04),a=ne(a,Oe(o,[0,1.485,.02],[0,1.432,.05],.058,.026),.04),a}function Ye(e,o){let a=.2;for(let t=0;t<64;t++){const n=De([e,o,a]);if(n<3e-4)return a;if(a-=Math.max(n,8e-4),a<-.05)return null}return null}function Ge(e,o){const a=e.points,t=a.length/3,n=c=>[a[c*3],a[c*3+1],a[c*3+2]],r=[33,263,133,362].map(n),s=r.reduce((c,w)=>c+w[0],0)/4,l=r.reduce((c,w)=>c+w[1],0)/4,m=n(234),g=n(454),v=Math.hypot(g[0]-m[0],g[1]-m[1]),y=.132*o.scale/v,h=n(152),I=1.414-L.y,E=D.clamp(I+(h[1]-l)*y,.085,.112),_=(m[2]+g[2])/2;let A=1/0,P=-1/0,x=1/0,F=-1/0;for(let c=0;c<Math.min(t,468);c++){const[w,H]=n(c);A=Math.min(A,w),P=Math.max(P,w),x=Math.min(x,H),F=Math.max(F,H)}const j=(A+P)/2,k=(x+F)/2,p=(P-A)/2,T=(F-x)/2,u=new Float32Array(t*3),f=new Float32Array(t*2),M=new Float32Array(t);for(let c=0;c<t;c++){const[w,H,$]=n(c);u[c*3]=(w-s)*y,u[c*3+1]=-(H-l)*y+E+o.offsetY,u[c*3+2]=-($-_)*y*o.depth,f[c*2]=w,f[c*2+1]=1-H;const fe=Math.hypot((w-j)/p,(H-k)/T);M[c]=D.smoothstep(1.02-fe,0,.3)}const C=new Float32Array(t).fill(NaN);let b=0,z=0;for(let c=0;c<t;c++){const w=Ye(u[c*3],u[c*3+1]);w!==null&&(C[c]=w,M[c]<.35&&(b+=w-u[c*3+2],z++))}b=z?b/z:.03;for(let c=0;c<t;c++){const w=u[c*3+2]+b,H=C[c],$=D.smoothstep(M[c],.05,.6);u[c*3+2]=Number.isNaN(H)?w:H+.0012+(w-H-.0012)*$}let B=-1/0,N=0;for(let c=0;c<t;c++)M[c]>.5&&(B=Math.max(B,u[c*3+1]),N=Math.max(N,Math.abs(u[c*3])));const W=new X;W.setAttribute("position",new U(u,3)),W.setAttribute("uv",new U(f,2)),W.setAttribute("aFade",new U(M,1)),W.setIndex(e.triangles),W.computeVertexNormals();const q=W.getAttribute("normal");let oe=0;for(let c=0;c<t;c++)oe+=q.getZ(c);if(oe<0){const c=W.getIndex().array;for(let w=0;w<c.length;w+=3){const H=c[w+1];c[w+1]=c[w+2],c[w+2]=H}W.computeVertexNormals()}return W.userData={top:B,halfW:N},W}function Le(e,o,a=7,t=!1){const n=te(a),r=[];let s=0;const l=new S,m=new S,g=new S;for(const x of e){const F=x.getAttribute("position"),j=x.getIndex(),k=j?j.count/3:F.count/3;for(let p=0;p<k;p++){const T=j?j.getX(p*3):p*3,u=j?j.getX(p*3+1):p*3+1,f=j?j.getX(p*3+2):p*3+2;l.fromBufferAttribute(F,T),m.fromBufferAttribute(F,u),g.fromBufferAttribute(F,f);const M=m.clone().sub(l).cross(g.clone().sub(l)).length()/2;s+=M,r.push({g:x,a:T,b:u,c:f,area:s})}}const v=new Float32Array(o*3),y=new Float32Array(o*3),h=new Float32Array(o),I=t?new Float32Array(o*2):null,E=new S,_=new S,A=new S;for(let x=0;x<o;x++){const F=n()*s;let j=0,k=r.length-1;for(;j<k;){const b=j+k>>1;r[b].area<F?j=b+1:k=b}const p=r[j];let T=n(),u=n();T+u>1&&(T=1-T,u=1-u);const f=1-T-u,M=p.g.getAttribute("position"),C=p.g.getAttribute("normal");if(l.fromBufferAttribute(M,p.a),m.fromBufferAttribute(M,p.b),g.fromBufferAttribute(M,p.c),v[x*3]=l.x*f+m.x*T+g.x*u,v[x*3+1]=l.y*f+m.y*T+g.y*u,v[x*3+2]=l.z*f+m.z*T+g.z*u,C){E.fromBufferAttribute(C,p.a),_.fromBufferAttribute(C,p.b),A.fromBufferAttribute(C,p.c);const b=E.multiplyScalar(f).add(_.multiplyScalar(T)).add(A.multiplyScalar(u)).normalize();y.set([b.x,b.y,b.z],x*3)}if(I){const b=p.g.getAttribute("uv");I[x*2]=b.getX(p.a)*f+b.getX(p.b)*T+b.getX(p.c)*u,I[x*2+1]=b.getY(p.a)*f+b.getY(p.b)*T+b.getY(p.c)*u}h[x]=n()}const P=new X;return P.setAttribute("position",new U(v,3)),P.setAttribute("aNormal",new U(y,3)),P.setAttribute("aSeed",new U(h,1)),I&&P.setAttribute("uv",new U(I,2)),P}function qe(e,o){const a=te(42),t=8,n=new S(0,.115,.002),r=new S(.081,.104,.099),s=new S(0,1,0),l=(u,f)=>{for(let M=0;M<50;M++){const C=Math.acos(1-2*a()),b=a()*Math.PI*2;f.set(Math.sin(C)*Math.cos(b),Math.cos(C),Math.sin(C)*Math.sin(b)),u.set(n.x+f.x*r.x,n.y+f.y*r.y,n.z+f.z*r.z);const z=f.z>.25?.172-Math.abs(f.x)*.02:.07+Math.max(0,f.z)*.32;if(!(u.y<z)&&!(Math.abs(f.x)>.88&&u.y<.14))return!0}return!1},m=(u,f=1.015)=>{const M=u.clone().sub(n).divide(r);M.length()<f&&u.copy(n).add(M.setLength(f).multiply(r))},g=(u,f)=>{const M=D.clamp(f.z,0,1),C=Math.max(D.smoothstep(f.y,.05,.65),D.smoothstep(f.z,.1,.3)),b=(.009+.042*C*(.8+.45*M))*e.length*(.85+a()*.3),z=new S;C<.35?z.set(0,-1,-.6).projectOnPlane(f).normalize().addScaledVector(f,.25):z.copy(f).multiplyScalar(.5).addScaledVector(s,(.28+.55*M)*e.lift).add(new S(.26,0,.2+M*.12)),z.normalize();const B=[u.clone().addScaledVector(f,-.001)],N=B[0].clone(),W=C>=.35?.05*e.lift:0;for(let q=0;q<t;q++)z.y+=W,z.x+=(a()-.5)*.25*e.messy,z.z+=(a()-.5)*.2*e.messy,z.normalize(),N.addScaledVector(z,b/t),m(N,C<.35?1.01:1.02),B.push(N.clone());return B},v=[],y=Math.round(220*Math.sqrt(e.density)),h=new S,I=new S;for(let u=0;u<y;u++)l(h,I)&&v.push({root:h.clone(),pts:g(h,I)});const E=[],_=[],A=[],P=Math.round(o*e.density),x=new S,F=new S,j=new S,k=new S,p=new S;for(let u=0;u<P;u++){if(!l(x,F))continue;let f=v[0],M=1/0;for(const B of v){const N=B.root.distanceToSquared(x);N<M&&(M=N,f=B)}j.copy(x).sub(f.root);const C=.45+a()*.35,b=.8+a()*.35,z=a();for(let B=0;B<t;B++){const N=B/t,W=(B+1)/t;k.copy(f.pts[0]).lerp(f.pts[B],b).addScaledVector(j,1-C*N),p.copy(f.pts[0]).lerp(f.pts[B+1],b).addScaledVector(j,1-C*W),m(k),m(p),E.push(k.x,k.y,k.z,p.x,p.y,p.z),_.push(N,W),A.push(z,z)}}const T=new X;return T.setAttribute("position",new Q(E,3)),T.setAttribute("aT",new Q(_,1)),T.setAttribute("aSeed",new Q(A,1)),T}const ie="/obzvon/omnia/models/omnia-body.glb",Xe=1.65;function le(e,o,a){const t=d.useMemo(Ne,[]),n=d.useRef(0);return d.useEffect(()=>{t.uAppear.value=0},[a,t]),d.useEffect(()=>{t.uColorA.value.set(e.colorA),t.uColorB.value.set(e.colorB)},[e.colorA,e.colorB,t]),R((r,s)=>{const l=e.animSpeed*(o?.35:1);n.current+=Math.min(s,.05)*l,t.uTime.value=n.current,t.uBreath.value=Math.sin(n.current*Math.PI*2/4.6),t.uAppear.value=o?1:Math.min(1,t.uAppear.value+s/2.4),t.uIntensity.value=e.intensity*(1+.06*Math.sin(n.current*1.3))}),{u:t,t:n}}function ce(e,o,a,t){R(({pointer:n},r)=>{const s=e.current;if(!s)return;const l=a.current,m=Math.sin(l*.23)*.12+Math.sin(l*.61)*.03,g=Math.sin(l*.31)*.03,v=(o.mouseFollow?n.x*.45:0)+m,y=(o.mouseFollow?-n.y*.2:0)+g,h=1-Math.exp(-r*3);s.rotation.y+=(((t==null?void 0:t.y)??0)+v-s.rotation.y)*h,s.rotation.x+=(((t==null?void 0:t.x)??0)+y-s.rotation.x)*h,s.rotation.z=((t==null?void 0:t.z)??0)+Math.sin(l*.4)*.015})}function ue({geoms:e,count:o,u:a}){const t=d.useMemo(()=>o>0?Le(e,o,11):null,[e,o]),n=d.useMemo(()=>Ve(a,7),[a]);return d.useEffect(()=>()=>t==null?void 0:t.dispose(),[t]),t?i.jsx("points",{geometry:t,material:n,frustumCulled:!1}):null}function $e({face:e,faceUrl:o,s:a,u:t}){const n=me(Fe,o);n.colorSpace=Ce;const r=d.useMemo(()=>Ge(e,{depth:a.faceDepth,scale:a.faceScale,offsetY:a.faceOffsetY}),[e,a.faceDepth,a.faceScale,a.faceOffsetY]),s=d.useMemo(()=>Ue(t,n),[t,n]);return d.useEffect(()=>(t.uFaceTop.value=r.userData.top,t.uFaceHalfW.value=r.userData.halfW,()=>r.dispose()),[r,t]),i.jsx("mesh",{geometry:r,material:s,renderOrder:2})}function Ze({s:e,u:o,count:a}){const t=d.useMemo(()=>qe(e.hair,a),[e.hair,a]),n=d.useMemo(()=>Re(o),[o]);return d.useEffect(()=>()=>t.dispose(),[t]),i.jsx("lineSegments",{geometry:t,material:n,frustumCulled:!1})}function Qe(e){var y;const{nodes:o}=ee(ie),a=`${((y=e.face)==null?void 0:y.createdAt)??0}`,{u:t,t:n}=le(e.settings,e.reduceMotion,a),r=d.useMemo(()=>J(t),[t]),s=d.useMemo(()=>J(t,{head:!0}),[t]),l=d.useRef(null),m=d.useRef(null),g=!!(e.face&&e.faceUrl&&e.settings.showFace);t.uFaceMask.value=g?1:0,ce(l,e.settings,n),R(()=>{if(!m.current)return;const h=n.current;m.current.rotation.z=Math.sin(h*.35)*.006,m.current.position.y=Math.sin(h*Math.PI*2/4.6)*.0015});const v=d.useMemo(()=>[o.Body.geometry],[o]);return i.jsxs("group",{ref:m,children:[i.jsx("mesh",{geometry:o.Body.geometry,material:r}),i.jsxs("group",{ref:l,position:L,children:[i.jsx("mesh",{geometry:(g?o.HeadPlain??o.Head:o.Head).geometry,material:s}),g&&i.jsx($e,{face:e.face,faceUrl:e.faceUrl,s:e.settings,u:t}),e.settings.hair.show&&i.jsx(Ze,{s:e.settings,u:t,count:e.hairCount})]}),i.jsx(ue,{geoms:v,count:e.particleCount,u:t})]})}function Je(e){const o=ee(e.url),{u:a,t}=le(e.settings,e.reduceMotion,e.url),n=d.useMemo(()=>J(a,{head:!1}),[a]),r=d.useRef(null),s=d.useRef(null),l=d.useRef(new Se),{scene:m,geoms:g}=d.useMemo(()=>{const v=o.scene.clone(!0),y=[];v.traverse(_=>{const A=_;A.isMesh&&(A.material=n,A.frustumCulled=!1,A.geometry.getAttribute("normal")||A.geometry.computeVertexNormals(),A.isSkinnedMesh||(A.updateWorldMatrix(!0,!1),y.push(A.geometry.clone().applyMatrix4(A.matrixWorld)))),_.isBone&&/head/i.test(_.name)&&!s.current&&(s.current=_)});const h=new je().setFromObject(v),I=h.getSize(new S),E=Xe/(I.y||1);return v.scale.setScalar(E),v.position.set(-((h.min.x+h.max.x)/2)*E,-h.min.y*E,-((h.min.z+h.max.z)/2)*E),{scene:v,geoms:y}},[o,n]);return d.useEffect(()=>(s.current&&l.current.copy(s.current.rotation),o.animations.length&&(r.current=new Te(m),r.current.clipAction(o.animations[0]).play()),()=>{var v;(v=r.current)==null||v.stopAllAction(),r.current=null}),[o,m]),R((v,y)=>{var h;return(h=r.current)==null?void 0:h.update(y*e.settings.animSpeed)}),ce(s,{...e.settings,mouseFollow:e.settings.mouseFollow&&!o.animations.length},t,l.current),i.jsxs("group",{children:[i.jsx("primitive",{object:m}),g.length>0&&i.jsx(ue,{geoms:g,count:e.particleCount,u:a})]})}function Ke(e){return e.settings.source==="glb"&&e.glbUrl?i.jsx(Je,{...e,url:e.glbUrl}):i.jsx(Qe,{...e})}ee.preload(ie);function et({colorA:e,colorB:o,speed:a}){const t=d.useRef(null),n=d.useMemo(()=>[{r:.62,y:1.05,tilt:[1.35,0,.18],c:e,w:.0016,s:.18},{r:.74,y:.95,tilt:[1.72,.1,-.22],c:o,w:.0014,s:-.12},{r:.5,y:1.25,tilt:[1.5,0,.05],c:e,w:.0011,s:.26},{r:.86,y:.6,tilt:[1.62,0,.1],c:o,w:.0012,s:-.08}],[e,o]);return R((r,s)=>{var l;(l=t.current)==null||l.children.forEach((m,g)=>m.rotation.z+=s*n[g].s*a)}),i.jsx("group",{ref:t,children:n.map((r,s)=>i.jsxs("group",{position:[0,r.y,0],rotation:r.tilt,children:[i.jsxs("mesh",{children:[i.jsx("torusGeometry",{args:[r.r,r.w,6,220]}),i.jsx("meshBasicMaterial",{ref:l=>{l&&V(l)},color:new O(r.c).multiplyScalar(.75),toneMapped:!1})]}),s<2&&i.jsxs("mesh",{position:[r.r,0,0],children:[i.jsx("sphereGeometry",{args:[.012,16,16]}),i.jsx("meshBasicMaterial",{ref:l=>{l&&V(l)},color:"#ffffff",toneMapped:!1})]})]},s))})}function tt({colorA:e,colorB:o}){const a=d.useMemo(()=>V(new Y({uniforms:{uTime:{value:0},uA:{value:new O(e)},uB:{value:new O(o)}},vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",fragmentShader:`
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
          }`})),[e,o]);return R((t,n)=>a.uniforms.uTime.value+=n),i.jsx("group",{children:i.jsx("mesh",{"rotation-x":-Math.PI/2,"position-y":.002,material:a,children:i.jsx("planeGeometry",{args:[2.4,2.4]})})})}function ot({count:e,colorA:o,colorB:a}){const{geo:t,mat:n}=d.useMemo(()=>{const r=te(3),s=new Float32Array(e*3),l=new Float32Array(e);for(let v=0;v<e;v++){const y=.35+Math.pow(r(),.7)*1.6,h=r()*Math.PI*2;s.set([Math.cos(h)*y,r()*2.4,Math.sin(h)*y-.2],v*3),l[v]=r()}const m=new X;m.setAttribute("position",new U(s,3)),m.setAttribute("aSeed",new U(l,1));const g=V(new Y({uniforms:{uTime:{value:0},uA:{value:new O(o)},uB:{value:new O(a)},uPx:{value:Math.min(devicePixelRatio,2)}},vertexShader:`
        uniform float uTime; uniform float uPx; attribute float aSeed; varying float vS; varying float vA;
        void main(){
          vec3 p = position; p.y = mod(p.y + uTime * (0.02 + aSeed * 0.04), 2.4);
          p.x += sin(uTime * 0.3 + aSeed * 20.0) * 0.03;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vS = aSeed; vA = smoothstep(0.0, 0.3, p.y) * smoothstep(2.4, 1.6, p.y);
          gl_PointSize = (2.0 + aSeed * 5.0) * uPx * (3.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,fragmentShader:`
        uniform vec3 uA; uniform vec3 uB; varying float vS; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA * 0.55;
          gl_FragColor = vec4(mix(uA, uB, step(0.5, vS)) * a, 1.0); }`}));return{geo:m,mat:g}},[e,o,a]);return R((r,s)=>n.uniforms.uTime.value+=s),i.jsx("points",{geometry:t,material:n,frustumCulled:!1})}function at({className:e}){return i.jsx("div",{className:e+" grid place-items-center",children:i.jsxs("div",{className:"text-center",children:[i.jsxs("svg",{viewBox:"0 0 120 300",className:"mx-auto h-[60vh] max-h-[520px] drop-shadow-[0_0_18px_rgba(139,92,255,.7)]",children:[i.jsx("defs",{children:i.jsxs("linearGradient",{id:"fb",x1:"0",y1:"0",x2:"0",y2:"1",children:[i.jsx("stop",{offset:"0",stopColor:"#22d3ee"}),i.jsx("stop",{offset:"1",stopColor:"#8b5cff"})]})}),i.jsxs("g",{fill:"none",stroke:"url(#fb)",strokeWidth:"1.4",children:[i.jsx("ellipse",{cx:"60",cy:"28",rx:"15",ry:"19"}),i.jsx("path",{d:"M53 46v8M67 46v8M53 54c-12 2-24 5-28 10-4 6-6 30-8 60-1 12 0 30 2 38M67 54c12 2 24 5 28 10 4 6 6 30 8 60 1 12 0 30-2 38M38 70c2 30 4 52 6 70 1 10-2 20-2 30l4 120h12l4-110M82 70c-2 30-4 52-6 70-1 10 2 20 2 30l-4 120H62l-4-110"})]})]}),i.jsx("p",{className:"mt-4 text-sm text-mute",children:"3D недоступно на этом устройстве — показан упрощённый образ"})]})})}function nt(e){const[o,a]=d.useState(!0),[t,n]=d.useState(!document.hidden);return d.useEffect(()=>{const r=e.current;if(!r)return;const s=new IntersectionObserver(([m])=>a(m.isIntersecting),{threshold:.01});s.observe(r);const l=()=>n(!document.hidden);return document.addEventListener("visibilitychange",l),()=>{s.disconnect(),document.removeEventListener("visibilitychange",l)}},[e]),o&&t}const K={full:{pos:[0,1,4.3],target:[0,.93,0]},face:{pos:[0,1.57,.85],target:[0,1.53,0]}};function rt({view:e,controls:o}){const{camera:a}=xe(),t=d.useRef(!0);return d.useEffect(()=>{t.current=!0},[e]),R((n,r)=>{const s=o.current;if(!t.current||!s)return;const l=K[e],m=1-Math.exp(-r*3.2),g=new S(...l.pos),v=new S(...l.target);a.position.lerp(g,m),s.target.lerp(v,m),s.update(),a.position.distanceTo(g)<.005&&(t.current=!1)}),null}function ut({compact:e,className:o,togglePos:a="right-4 top-4"}){const{avatar:t,app:n,face:r,faceUrl:s,glbUrl:l}=Be(),m=d.useRef(null),g=nt(m),v=n.quality==="auto"?Ie():n.quality,y=ke[v],h=n.reduceMotion||Ee(),[I,E]=d.useState(!1),[_,A]=d.useState("full"),P=d.useRef(null);return!We()||I?i.jsx(at,{className:o}):i.jsxs("div",{ref:m,className:o,style:{touchAction:"pan-y"},children:[i.jsx("div",{className:`absolute ${a} z-10 flex gap-1 rounded-xl border border-white/10 bg-[#0b0c14]/70 p-1 backdrop-blur-md`,children:[["full","Во весь рост",Pe],["face","Лицо",_e]].map(([x,F,j])=>i.jsxs("button",{onClick:()=>A(x),title:F,className:`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-all ${_===x?"bg-violet/25 text-white":"text-mute hover:text-silver"}`,children:[i.jsx(j,{size:14}),i.jsx("span",{className:"hidden sm:inline",children:F})]},x))}),i.jsxs(de,{frameloop:g?"always":"never",dpr:y.dpr,gl:{antialias:v!=="low",alpha:!0,powerPreference:"high-performance"},camera:{position:K.full.pos,fov:30,near:.05,far:50},onCreated:({gl:x})=>{x.setClearColor(0,0),x.domElement.addEventListener("webglcontextlost",F=>{F.preventDefault(),E(!0)})},children:[i.jsxs(d.Suspense,{fallback:null,children:[i.jsx(Ke,{settings:t,face:r,faceUrl:s,glbUrl:l,particleCount:Math.round(y.particles*t.particles),hairCount:y.hair,reduceMotion:h}),i.jsx(et,{colorA:t.colorA,colorB:t.colorB,speed:h?.2:t.animSpeed}),i.jsx(tt,{colorA:t.colorA,colorB:t.colorB}),i.jsx(ot,{count:Math.round(y.dust*t.particles),colorA:t.colorA,colorB:t.colorB}),y.bloom&&i.jsxs(ve,{multisampling:0,children:[i.jsx(pe,{mipmapBlur:!0,intensity:v==="high"?1.25:.95,luminanceThreshold:.08,luminanceSmoothing:.3,radius:.72}),i.jsx(he,{darkness:.55,offset:.25})]})]}),i.jsx(rt,{view:_,controls:P}),i.jsx(ge,{ref:P,target:K.full.target,enablePan:!1,enableZoom:!e,minDistance:.5,maxDistance:6,minPolarAngle:Math.PI*.3,maxPolarAngle:Math.PI*.56,enableDamping:!0,dampingFactor:.06,autoRotate:t.autoRotate&&!h,autoRotateSpeed:t.rotateSpeed*2,rotateSpeed:.6})]})]})}export{ut as default};
