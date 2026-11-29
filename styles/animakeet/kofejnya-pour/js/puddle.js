/* Реалистичная кофейная лужа: зеркальное отражение, рябь, цвет под напиток и лёгкий пар.
 *
 * Отражение — как в 3D-движках: вторая камера, отражённая относительно поверхности лужи, рисует сцену
 * в текстуру пониженного разрешения; поверхность берёт из неё цвет с учётом угла взгляда (френель)
 * и искажает картинку мелкой рябью. Пол, сама лужа, тени и пар в отражение не попадают (слой NO_MIRROR).
 */
import * as THREE from "three";

export const NO_MIRROR = 1;                 // слой объектов, которых не должно быть в отражении

export class Mirror {
  constructor(R, { scale = .5, maxWidth = 1100 } = {}) {
    this.R = R; this.scale = scale; this.maxWidth = maxWidth;
    const half = R.extensions.has("EXT_color_buffer_half_float") || R.capabilities.isWebGL2;
    this.rt = new THREE.WebGLRenderTarget(2, 2, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: R.capabilities.isWebGL2 ? 4 : 0, depthBuffer: true, stencilBuffer: false });
    this.rt.texture.generateMipmaps = false;
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(0);
    this.matrix = new THREE.Matrix4();
    this.y = .02; this.enabled = true;
    this._v = { n: new THREE.Vector3(0, 1, 0), p0: new THREE.Vector3(), cp: new THREE.Vector3(), view: new THREE.Vector3(), look: new THREE.Vector3(),
      target: new THREE.Vector3(), rot: new THREE.Matrix4(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4() };
    this.size = new THREE.Vector2();
  }
  resize() {
    this.R.getDrawingBufferSize(this.size);
    let w = this.size.x * this.scale, h = this.size.y * this.scale;
    if (w > this.maxWidth) { h *= this.maxWidth / w; w = this.maxWidth; }
    this.rt.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)));
  }
  // before()/after(): спрятать то, что слишком дорого или не нужно в отражении (например, стекло с преломлением)
  render(scene, camera, before, after) {
    if (!this.enabled) return;
    const v = this._v, cam = this.cam, R = this.R;
    v.p0.set(0, this.y, 0);
    v.cp.setFromMatrixPosition(camera.matrixWorld);
    v.view.subVectors(v.p0, v.cp);
    if (v.view.dot(v.n) > 0) return;                                 // камера под поверхностью
    v.view.reflect(v.n).negate().add(v.p0);
    v.rot.extractRotation(camera.matrixWorld);
    v.look.set(0, 0, -1).applyMatrix4(v.rot).add(v.cp);
    v.target.subVectors(v.p0, v.look).reflect(v.n).negate().add(v.p0);
    cam.position.copy(v.view); cam.up.set(0, 1, 0).applyMatrix4(v.rot).reflect(v.n);
    cam.lookAt(v.target); cam.far = camera.far; cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // косая ближняя плоскость: всё, что ниже поверхности лужи, отсекается без лишних шейдеров
    v.plane.setFromNormalAndCoplanarPoint(v.n, v.p0).applyMatrix4(cam.matrixWorldInverse);
    v.clip.set(v.plane.normal.x, v.plane.normal.y, v.plane.normal.z, v.plane.constant);
    const e = cam.projectionMatrix.elements;
    v.q.set((Math.sign(v.clip.x) + e[8]) / e[0], (Math.sign(v.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    v.clip.multiplyScalar(2 / v.clip.dot(v.q));
    e[2] = v.clip.x; e[6] = v.clip.y; e[10] = v.clip.z + 1 - .003; e[14] = v.clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const prevRT = R.getRenderTarget(), prevShadow = R.shadowMap.autoUpdate;
    R.shadowMap.autoUpdate = false;                                   // тени уже посчитаны основным кадром
    before && before();
    R.setRenderTarget(this.rt); R.clear(); R.render(scene, cam);
    after && after();
    R.setRenderTarget(prevRT); R.shadowMap.autoUpdate = prevShadow;
  }
}

// подмешивает отражение и цвета палитры в материал лужи (MeshPhysicalMaterial с вертекс-цветами)
export function puddleMaterial(mat, mirror) {
  const u = mat.userData.u = {
    tMirror: { value: mirror.rt.texture }, uMirrorMatrix: { value: mirror.matrix }, uTexel: { value: new THREE.Vector2(1, 1) },
    uReflect: { value: 1 }, uDeep: { value: new THREE.Color("#2b1106") }, uEdge: { value: new THREE.Color("#8a4516") },
    uCrema: { value: new THREE.Color("#a8622a") },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uMirrorMatrix; varying vec4 vMirrorUv;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvMirrorUv = uMirrorMatrix * (modelMatrix * vec4(transformed, 1.0));");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D tMirror; uniform vec2 uTexel; uniform float uReflect; uniform vec3 uDeep, uEdge, uCrema; varying vec4 vMirrorUv;`)
      // вертекс-цвет хранит не цвет, а «толщину у края» (r) и «пятно крема» (g): сам цвет — из палитры напитка
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = mix(uDeep, uEdge, vColor.r) + (uCrema - uDeep) * vColor.g;`)
      .replace("#include <opaque_fragment>", `
        {
          vec3 vd = normalize(vViewPosition);
          vec3 gn = normalize(vNormal);
          vec2 ripple = (normal.xy - gn.xy) * 0.09;                    // рябь искажает отражение
          vec2 muv = vMirrorUv.xy / vMirrorUv.w + ripple;
          vec3 refl = texture2D(tMirror, muv).rgb * .4
            + (texture2D(tMirror, muv + vec2(uTexel.x, 0.)).rgb + texture2D(tMirror, muv - vec2(uTexel.x, 0.)).rgb
            +  texture2D(tMirror, muv + vec2(0., uTexel.y)).rgb + texture2D(tMirror, muv - vec2(0., uTexel.y)).rgb) * .15;
          float ndv = clamp(dot(normal, vd), 0., 1.);
          float fres = .03 + .97 * pow(1. - ndv, 5.);                   // френель жидкости (n≈1.34)
          float thick = smoothstep(0.02, 0.6, 1.0 - vColor.r);          // у тонкого края отражение мягче
          float w = clamp((.2 + fres * 1.6) * uReflect * mix(.55, 1., thick), 0., .92);
          outgoingLight = mix(outgoingLight, refl * (1. - .25 * vColor.r), w);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "puddle-mirror";
  return u;
}

/* Лёгкий пар: несколько полупрозрачных «полотен» с анимированным шумом, всегда повёрнутых к камере. */
export class Steam {
  constructor(scene, { count = 4, octaves = 4 } = {}) {
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.uniforms = { uTime: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color("#ffe8d0") } };
    this.items = [];
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1); geo.translate(0, .5, 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, uSeed: { value: Math.random() * 50 } },
        transparent: true, depthWrite: false, fog: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime, uAmount, uSeed; uniform vec3 uColor; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
            return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          float fbm(vec2 p){ float s = 0., a = .5; for (int k = 0; k < ${octaves}; k++){ s += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
          void main(){
            vec2 uv = vUv;
            float t = uTime * .22 + uSeed;
            uv.x += (fbm(vec2(uv.y * 2.2 - t * .6, uSeed)) - .5) * .35 * uv.y;    // струйки изгибаются, поднимаясь
            float f = fbm(vec2(uv.x * 3.2, uv.y * 2.4 - t));
            f = smoothstep(.42, .9, f);
            float mask = smoothstep(0., .18, uv.y) * smoothstep(1., .35, uv.y)    // рождается у поверхности, тает вверху
                       * smoothstep(.5, .12, abs(uv.x - .5));
            float a = f * mask * uAmount * .3;
            if (a < .002) discard;
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(geo, mat); m.layers.set(NO_MIRROR); m.renderOrder = 5; m.frustumCulled = false;
      this.group.add(m);
      this.items.push({ m, a: i / count * Math.PI * 2 + Math.random() * .5, r: .25 + Math.random() * .45, w: .7 + Math.random() * .4, h: .9 + Math.random() * .5 });
    }
  }
  place(center, radius) {
    this.items.forEach(it => {
      it.m.position.set(center.x + Math.cos(it.a) * it.r * radius, center.y + .01, center.z + Math.sin(it.a) * it.r * radius * .8);
      it.m.scale.set(it.w * radius * .9, it.h * radius, 1);
    });
  }
  update(t, camera) {
    this.uniforms.uTime.value = t;
    this.group.visible = this.uniforms.uAmount.value > .01;
    if (!this.group.visible) return;
    const yaw = Math.atan2(camera.position.x - this.items[0].m.position.x, camera.position.z - this.items[0].m.position.z);
    this.items.forEach(it => { it.m.rotation.set(0, yaw, 0); });       // вертикально, лицом к камере
  }
}
