/* «Студия» вокруг напитка: градиентный фон со свечением за моделью, туман, пол, свет и отражения.
 * Палитры берутся из palettes.js. setPalette() плавно (кинематографично) перетекает всё окружение
 * в цвета нового напитка: фон, туман, пол, контровой свет, отражения и затемнение под текстом.
 */
import * as THREE from "three";

const gsap = window.gsap;
const KEYS = ["bg", "glow", "floor", "rim", "env", "shade", "pool", "poolEdge", "crema"];

export class Stage {
  constructor(R, scene, { floorMat, rims = [], hemi, palette }) {
    this.R = R; this.scene = scene; this.floorMat = floorMat; this.rims = rims; this.hemi = hemi;
    this.pmrem = new THREE.PMREMGenerator(R);
    this.envCache = new Map();           // палитра → карта отражений (не больше 4 в памяти GPU)
    this.cur = {}; this.from = {}; this.to = {};
    KEYS.forEach(k => { this.cur[k] = new THREE.Color(palette[k]); this.from[k] = new THREE.Color(); this.to[k] = new THREE.Color(); });
    this.mix = { t: 1 }; this.tween = null; this.palette = palette;
    this.steam = { cur: palette.steam ?? 1, from: 0, to: 0 };
    this.puddle = null; this.steamU = null;          // подключаются позже: uniforms лужи и пара

    // фон: полноэкранный градиент, рисуется первым, без глубины (дёшево: один треугольник на пиксель экрана)
    this.uniforms = {
      uBg: { value: this.cur.bg.clone() }, uGlow: { value: this.cur.glow.clone() },
      uCenter: { value: new THREE.Vector2(.5, .55) }, uAspect: { value: 1 }, uRadius: { value: .62 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
      fragmentShader: `
        uniform vec3 uBg, uGlow; uniform vec2 uCenter; uniform float uAspect, uRadius; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 p = vUv - uCenter; p.x *= uAspect;
          float d = length(p * vec2(1.0, 1.25));
          float g = exp(-d * d / (uRadius * uRadius));                 // мягкое свечение за напитком
          float h = smoothstep(.0, .55, 1.0 - abs(vUv.y - uCenter.y + .08) * 1.6) * .22; // лёгкая «линия горизонта»
          vec3 col = mix(uBg, uGlow, clamp(g + h * g, 0.0, 1.0));
          vec2 q = vUv - .5; col *= 1.0 - dot(q, q) * .55;              // виньетка
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (hash(gl_FragCoord.xy) - .5) / 255.0;   // дизеринг: без полос в градиенте
        }`,
    });
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.backdrop.frustumCulled = false; this.backdrop.renderOrder = -1e9;
    scene.add(this.backdrop);
    scene.background = null;
    scene.fog = new THREE.Fog(new THREE.Color(), 7, 17);
    scene.environment = this.envFor(palette);
    this.apply();
  }

  // карта отражений: тёмная комната со световыми панелями в цветах палитры (как студия в Blender)
  envFor(p) {
    const key = p.env + p.rim + p.bg;
    if (this.envCache.has(key)) { const e = this.envCache.get(key); this.envCache.delete(key); this.envCache.set(key, e); return e.texture; }
    const s = new THREE.Scene(), disposables = [];
    const room = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.bg).multiplyScalar(1.2), side: THREE.BackSide }));
    s.add(room); disposables.push(room);
    const panel = (w, h, pos, col, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m); disposables.push(m);
    };
    panel(2.4, 4, [-4, 3.5, 3], p.env, 6);       // ключевой
    panel(1.4, 3.4, [3.5, 2.5, -3.5], p.rim, 7);  // контровой
    panel(1.2, 2.6, [-3.4, 1.8, -3], p.rim, 3);
    panel(4, 1.2, [0, 5, 0], p.env, 1.6);         // верхний софтбокс
    const rt = this.pmrem.fromScene(s, .02);
    disposables.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
    this.envCache.set(key, rt);
    while (this.envCache.size > 4) {             // старые карты освобождаем из памяти GPU целиком (буфер + текстура)
      const [k0, r0] = this.envCache.entries().next().value;
      if (r0.texture === this.scene.environment) { this.envCache.delete(k0); this.envCache.set(k0, r0); break; }
      r0.dispose(); this.envCache.delete(k0);
    }
    return rt.texture;
  }

  // плавный переход в новую палитру; delay/duration подогнаны под вылет новой модели в карусели
  setPalette(p, { duration = 1.6, delay = .1, envAt = .45 } = {}) {
    if (p === this.palette && !this.tween) return;
    this.palette = p;
    KEYS.forEach(k => { this.from[k].copy(this.cur[k]); this.to[k].set(p[k]); });
    this.steam.from = this.steam.cur; this.steam.to = p.steam ?? 1;
    if (this.tween) this.tween.kill();
    this.mix.t = 0;
    let envSet = false;
    this.tween = gsap.to(this.mix, { t: 1, duration, delay, ease: "power2.inOut",
      onUpdate: () => {
        this.apply();
        if (!envSet && this.mix.t >= envAt) { envSet = true; this.scene.environment = this.envFor(p); }   // отражения меняем, пока модель в движении
      },
      onComplete: () => { this.tween = null; if (!envSet) this.scene.environment = this.envFor(p); } });
  }
  // заранее готовим отражения для соседних напитков, чтобы смена была без подвисания
  prewarm(p) { if (p) this.envFor(p); }

  apply() {
    const t = this.mix.t, c = this.cur;
    if (this.tween) { KEYS.forEach(k => c[k].lerpColors(this.from[k], this.to[k], t)); this.steam.cur = this.steam.from + (this.steam.to - this.steam.from) * t; }
    if (this.puddle) { this.puddle.uDeep.value.copy(c.pool); this.puddle.uEdge.value.copy(c.poolEdge); this.puddle.uCrema.value.copy(c.crema); }
    if (this.steamU) { this.steamU.uAmount.value = this.steam.cur; this.steamU.uColor.value.copy(c.env).lerp(this.white || (this.white = new THREE.Color(1, 1, 1)), .55); }
    this.uniforms.uBg.value.copy(c.bg); this.uniforms.uGlow.value.copy(c.glow);
    this.scene.fog.color.copy(c.bg).lerp(c.glow, .18);                 // пол уходит в тот же тон, что и фон за ним
    if (this.floorMat) this.floorMat.color.copy(c.floor);
    this.rims.forEach(l => l.color.copy(c.rim));
    if (this.hemi) this.hemi.color.copy(c.env);
    // CSS: фон страницы и затемнение под текстом (читаемость названия и цены)
    const root = document.documentElement.style;
    root.setProperty("--bg", "#" + c.bg.getHexString());
    const s = c.shade.clone().convertLinearToSRGB();
    root.setProperty("--shade", `${Math.round(s.r * 255)},${Math.round(s.g * 255)},${Math.round(s.b * 255)}`);
    const g = c.glow.clone().convertLinearToSRGB();
    root.setProperty("--glow", `${Math.round(g.r * 255)},${Math.round(g.g * 255)},${Math.round(g.b * 255)}`);
  }

  // центр свечения следует за напитком на экране
  update(camera, focus, aspect) {
    this.uniforms.uAspect.value = aspect;
    const v = this._v || (this._v = new THREE.Vector3());
    v.copy(focus).project(camera);
    const u = this.uniforms.uCenter.value;
    u.x += ((v.x * .5 + .5) - u.x) * .12; u.y += ((v.y * .5 + .5) - u.y) * .12;
  }
}
