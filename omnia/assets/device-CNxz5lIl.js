import{c as b,a7 as ne,z as D,aO as ae,af as Q,aP as fe,aQ as ve,aR as de,aS as re,aT as me,r as ie,aH as J,aq as pe,d as he}from"./three-Bn1K0Ot9.js";const ge=new b(0,1.44,-.012);function se(r=1){let d=r>>>0;return()=>(d=d*1664525+1013904223>>>0)/4294967296}function be(r,d,e=7,m=!1){const C=se(e),j=[];let V=0;const B=new b,S=new b,I=new b;for(const x of r){const U=x.getAttribute("position"),p=x.getIndex(),A=p?p.count/3:U.count/3;for(let i=0;i<A;i++){const v=p?p.getX(i*3):i*3,s=p?p.getX(i*3+1):i*3+1,n=p?p.getX(i*3+2):i*3+2;B.fromBufferAttribute(U,v),S.fromBufferAttribute(U,s),I.fromBufferAttribute(U,n);const c=S.clone().sub(B).cross(I.clone().sub(B)).length()/2;V+=c,j.push({g:x,a:v,b:s,c:n,area:V})}}const H=new Float32Array(d*3),T=new Float32Array(d*3),P=new Float32Array(d),y=m?new Float32Array(d*2):null,k=new b,G=new b,Y=new b;for(let x=0;x<d;x++){const U=C()*V;let p=0,A=j.length-1;for(;p<A;){const f=p+A>>1;j[f].area<U?p=f+1:A=f}const i=j[p];let v=C(),s=C();v+s>1&&(v=1-v,s=1-s);const n=1-v-s,c=i.g.getAttribute("position"),w=i.g.getAttribute("normal");if(B.fromBufferAttribute(c,i.a),S.fromBufferAttribute(c,i.b),I.fromBufferAttribute(c,i.c),H[x*3]=B.x*n+S.x*v+I.x*s,H[x*3+1]=B.y*n+S.y*v+I.y*s,H[x*3+2]=B.z*n+S.z*v+I.z*s,w){k.fromBufferAttribute(w,i.a),G.fromBufferAttribute(w,i.b),Y.fromBufferAttribute(w,i.c);const f=k.multiplyScalar(n).add(G.multiplyScalar(v)).add(Y.multiplyScalar(s)).normalize();T.set([f.x,f.y,f.z],x*3)}if(y){const f=i.g.getAttribute("uv");y[x*2]=f.getX(i.a)*n+f.getX(i.b)*v+f.getX(i.c)*s,y[x*2+1]=f.getY(i.a)*n+f.getY(i.b)*v+f.getY(i.c)*s}P[x]=C()}const N=new ne;return N.setAttribute("position",new D(H,3)),N.setAttribute("aNormal",new D(T,3)),N.setAttribute("aSeed",new D(P,1)),y&&N.setAttribute("uv",new D(y,2)),N}function we(r,d){const e=se(42),m=8,C=new b(0,.115,.002),j=new b(.081,.104,.099),V=new b(0,1,0),B=(s,n)=>{for(let c=0;c<50;c++){const w=Math.acos(1-2*e()),f=e()*Math.PI*2;n.set(Math.sin(w)*Math.cos(f),Math.cos(w),Math.sin(w)*Math.sin(f)),s.set(C.x+n.x*j.x,C.y+n.y*j.y,C.z+n.z*j.z);const M=n.z>.25?.172-Math.abs(n.x)*.02:.07+Math.max(0,n.z)*.32;if(!(s.y<M)&&!(Math.abs(n.x)>.88&&s.y<.14))return!0}return!1},S=(s,n=1.015)=>{const c=s.clone().sub(C).divide(j);c.length()<n&&s.copy(C).add(c.setLength(n).multiply(j))},I=(s,n)=>{const c=Q.clamp(n.z,0,1),w=Math.max(Q.smoothstep(n.y,.05,.65),Q.smoothstep(n.z,.1,.3)),f=(.009+.042*w*(.8+.45*c))*r.length*(.85+e()*.3),M=new b;w<.35?M.set(0,-1,-.6).projectOnPlane(n).normalize().addScaledVector(n,.25):M.copy(n).multiplyScalar(.5).addScaledVector(V,(.28+.55*c)*r.lift).add(new b(.26,0,.2+c*.12)),M.normalize();const F=[s.clone().addScaledVector(n,-.001)],_=F[0].clone(),O=w>=.35?.05*r.lift:0;for(let X=0;X<m;X++)M.y+=O,M.x+=(e()-.5)*.25*r.messy,M.z+=(e()-.5)*.2*r.messy,M.normalize(),_.addScaledVector(M,f/m),S(_,w<.35?1.01:1.02),F.push(_.clone());return F},H=[],T=Math.round(220*Math.sqrt(r.density)),P=new b,y=new b;for(let s=0;s<T;s++)B(P,y)&&H.push({root:P.clone(),pts:I(P,y)});const k=[],G=[],Y=[],N=Math.round(d*r.density),x=new b,U=new b,p=new b,A=new b,i=new b;for(let s=0;s<N;s++){if(!B(x,U))continue;let n=H[0],c=1/0;for(const F of H){const _=F.root.distanceToSquared(x);_<c&&(c=_,n=F)}p.copy(x).sub(n.root);const w=.45+e()*.35,f=.8+e()*.35,M=e();for(let F=0;F<m;F++){const _=F/m,O=(F+1)/m;A.copy(n.pts[0]).lerp(n.pts[F],f).addScaledVector(p,1-w*_),i.copy(n.pts[0]).lerp(n.pts[F+1],f).addScaledVector(p,1-w*O),S(A),S(i),k.push(A.x,A.y,A.z,i.x,i.y,i.z),G.push(_,O),Y.push(M,M)}}const v=new ne;return v.setAttribute("position",new ae(k,3)),v.setAttribute("aT",new ae(G,1)),v.setAttribute("aSeed",new ae(Y,1)),v}const Z=1.414-ge.y;function Ae(r,d){const e=r.grid,m=r.points,C=t=>[m[t*3],m[t*3+1]],j=C(234),V=C(454),B=Math.hypot(V[0]-j[0],V[1]-j[1]),S=.132*d.scale/B,I=r.depthScale*d.depth*S,H=Float32Array.from(r.z),T=Uint8Array.from(r.cls);for(let t=0;t<2;t++){const o=Uint8Array.from(T);for(let a=0;a<e;a++)for(let l=0;l<e;l++){const u=a*e+l;if(!o[u])continue;let z=0;for(const[g,h]of[[1,0],[-1,0],[0,1],[0,-1]]){const W=l+g,E=a+h;W>=0&&E>=0&&W<e&&E<e&&o[E*e+W]&&z++}z<4&&(T[u]=0)}}{const t=new Int32Array(e*e).fill(-1);let o=-1,a=0,l=0;for(let u=0;u<e*e;u++){if(!T[u]||t[u]>=0)continue;const z=[u];t[u]=l;let g=0;for(;z.length;){const h=z.pop();g++;const W=h%e,E=h/e|0;for(const[ce,ue]of[[1,0],[-1,0],[0,1],[0,-1]]){const te=W+ce,oe=E+ue;if(te<0||oe<0||te>=e||oe>=e)continue;const $=oe*e+te;T[$]&&t[$]<0&&(t[$]=l,z.push($))}}g>a&&(a=g,o=l),l++}for(let u=0;u<e*e;u++)t[u]!==o&&(T[u]=0)}const P=(t,o)=>t>=0&&o>=0&&t<e&&o<e&&T[o*e+t]>0;for(let t=0;t<2;t++){const o=Float32Array.from(H);for(let a=0;a<e;a++)for(let l=0;l<e;l++){if(!P(l,a))continue;let u=0,z=0;for(let g=-1;g<=1;g++)for(let h=-1;h<=1;h++)P(l+h,a+g)&&(u+=o[(a+g)*e+l+h],z++);H[a*e+l]=u/z}}const y=new Float32Array(e*e).fill(1e9),k=[];for(let t=0;t<e;t++)for(let o=0;o<e;o++){const a=t*e+o;P(o,t)?(o===0||t===0||o===e-1||t===e-1)&&(y[a]=1,k.push(a)):(y[a]=0,k.push(a))}for(let t=0;t<k.length;t++){const o=k[t],a=o%e,l=o/e|0;for(const[u,z]of[[1,0],[-1,0],[0,1],[0,-1]]){const g=a+u,h=l+z;if(g<0||h<0||g>=e||h>=e)continue;const W=h*e+g;y[W]>y[o]+1&&(y[W]=y[o]+1,k.push(W))}}const G=(m[33*3]+m[263*3]+m[133*3]+m[362*3])/4,Y=(m[33*3+1]+m[263*3+1]+m[133*3+1]+m[362*3+1])/4,N=m[152*3+1],x=Z+(N-Y)*S+d.offsetY,U=t=>(t-G)*S,p=t=>-(t-Y)*S+x;let A=-1/0,i=0;for(let t=0;t<e;t++)for(let o=0;o<e;o++){if(!P(o,t))continue;const a=(o+.5)/e,l=(t+.5)/e;A=Math.max(A,p(l)),p(l)>Z+.02&&(i=Math.max(i,Math.abs(U(a))))}const v=[];for(let t=0;t<e;t++)for(let o=0;o<e;o++){const a=t*e+o;T[a]&&y[a]>=2&&y[a]<=8&&v.push(H[a]*I)}v.sort((t,o)=>t-o);const n=.01-(v.length?v[Math.floor(v.length*.35)]:0),c={cy:(A+Z)/2+.012,cz:.01,rx:Math.max(.06,i*.98),ry:Math.max(.09,(A-Z)/2-.002),rzBack:Math.max(.09,i*1.35)},w=(t,o)=>{const a=1-(t/c.rx)**2-((o-c.cy)/c.ry)**2;return c.cz+.025*Math.sqrt(Math.max(0,a))},f=new Float32Array(e*e*3),M=new Float32Array(e*e*2),F=new Float32Array(e*e),_=new Float32Array(e*e);for(let t=0;t<e;t++)for(let o=0;o<e;o++){const a=t*e+o,l=(o+.5)/e,u=(t+.5)/e,z=U(l),g=p(u);let h=H[a]*I+n;const W=w(z,g),E=Q.smoothstep(y[a],0,7);h=W+(h-W)*E,f.set([z,g,h],a*3),M[a*2]=l,M[a*2+1]=1-u,F[a]=Q.smoothstep(y[a],0,4),_[a]=T[a]===1?1:0}const O=.012,X=[],R=t=>f[t*3+2];for(let t=0;t<e-1;t++)for(let o=0;o<e-1;o++){const a=t*e+o,l=a+1,u=a+e,z=u+1,g=(h,W,E)=>T[h]&&T[W]&&T[E]&&Math.abs(R(h)-R(W))<O&&Math.abs(R(W)-R(E))<O&&Math.abs(R(h)-R(E))<O;g(a,u,l)&&X.push(a,u,l),g(l,u,z)&&X.push(l,u,z)}const q=new ne;q.setAttribute("position",new D(f,3)),q.setAttribute("uv",new D(M,2)),q.setAttribute("aFade",new D(F,1)),q.setAttribute("aHair",new D(_,1)),q.setIndex(X),q.computeVertexNormals();const ee=new fe(1,64,48,Math.PI,Math.PI);return ee.scale(c.rx,c.ry,c.rzBack),ee.translate(0,c.cy,c.cz),{shell:q,skull:ee,top:A,halfW:i,M:S}}function K(r){return r.transparent=!0,r.depthWrite=!1,r.blending=ve,r.blendEquation=de,r.blendSrc=re,r.blendDst=re,r.blendSrcAlpha=me,r.blendDstAlpha=re,r}function Me(){return{uTime:{value:0},uColorA:{value:new ie("#22d3ee")},uColorB:{value:new ie("#8b5cff")},uIntensity:{value:1},uAppear:{value:0},uBreath:{value:0},uFaceMask:{value:0},uFaceTop:{value:.15},uFaceHalfW:{value:.06},uHeight:{value:1.65}}}const ye=`
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
`,le=`
  uniform float uTime; uniform vec3 uColorA; uniform vec3 uColorB; uniform float uIntensity;
  uniform float uAppear; uniform float uHeight; uniform float uFaceMask; uniform float uFaceTop; uniform float uFaceHalfW;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec3 vObj;
  ${ye}
  vec3 neonGrad(float h){ return mix(uColorB, uColorA, clamp(h,0.0,1.0)); }
  // проявление: снизу вверх с яркой кромкой
  float appearEdge(float y, out float edge){
    float front = uAppear * (uHeight + 0.15) - 0.05;
    edge = smoothstep(0.06, 0.0, abs(y - front)) * step(uAppear, 0.999);
    return step(y, front);
  }
`;function ze(r,d={}){return K(new J({uniforms:r,transparent:!0,depthWrite:!1,side:pe,defines:d.head?{IS_HEAD:""}:{},vertexShader:`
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
      ${le}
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
    `}))}function Se(r,d){return K(new J({uniforms:{...r,uMap:{value:d},uTexel:{value:new he(1/768,1/768)}},transparent:!0,depthWrite:!1,vertexShader:`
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
    `,fragmentShader:`
      ${le}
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
    `}))}function Te(r,d){return K(new J({uniforms:{...r,uSize:{value:d},uPixel:{value:Math.min(window.devicePixelRatio,2)}},transparent:!0,depthWrite:!1,vertexShader:`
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
    `}))}function Fe(r){return K(new J({uniforms:r,transparent:!0,depthWrite:!1,vertexShader:`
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
    `}))}let L=null;function We(){if(L!==null)return L;try{const r=document.createElement("canvas");L=!!(r.getContext("webgl2")||r.getContext("webgl"))}catch{L=!1}return L}function Ce(){const r=navigator,d=r.hardwareConcurrency||4,e=r.deviceMemory||4,m=Math.min(window.innerWidth,window.innerHeight)<600;return d<=4||e<=2?"low":m||d<=6?"medium":"high"}function je(){var r;return((r=window.matchMedia)==null?void 0:r.call(window,"(prefers-reduced-motion: reduce)").matches)??!1}const He={low:{dpr:[1,1.25],particles:1800,hair:1600,dust:250,bloom:!1,reflect:!1},medium:{dpr:[1,1.6],particles:4500,hair:3200,dust:600,bloom:!0,reflect:!1},high:{dpr:[1,2],particles:9e3,hair:5e3,dust:1200,bloom:!0,reflect:!0}};export{ge as H,He as Q,ze as a,Ae as b,we as c,Fe as d,Ce as e,Se as f,je as g,We as h,K as l,Me as m,Te as p,se as r,be as s};
