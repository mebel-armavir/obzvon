// Новые 3D-модели напитков: свет запечён в Blender (blender/bake_lit.py), стекло и лёд живые.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Студия как в Blender: окно (ключевой свет), заполняющий, контровой и тёплый фон — для отражений в стекле и сливках
export function studioEnv(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(.694, .624, .539).multiplyScalar(.35), side: THREE.BackSide })));
  const panel = (w, h, pos, rgb, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, .05, 0); s.add(m);
  };
  panel(.5, .8, [-.55, .45, .35], [1, .95, .88], 60);   // окно
  panel(.6, .96, [.6, .2, .4], [1, 1, 1], 10);          // заполняющий
  panel(.3, .48, [.15, .35, -.5], [1, .97, .92], 70);   // контровой
  return new THREE.PMREMGenerator(renderer).fromScene(s, .01).texture;
}

// Фон-сфера вместо scene.background: тогда фон напрямую и фон сквозь стекло проходят одинаковую цветокоррекцию
// (иначе пустая часть стакана выглядит серой)
export function backdrop(scene, k = 1.0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xebe7e2).multiplyScalar(k), side: THREE.BackSide }));
  scene.add(m); scene.background = null; return m;
}

export function setupRenderer(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // цветокоррекция (AgX) уже запечена в текстуры, как в рендерах
}

// Загружает модель <id>_lit.glb и тень <id>_shadow.png, возвращает группу
export function loadLit(base, id, renderer) {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(`${base}/${id}_lit.glb`, g => {
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        const ud = o.userData;
        if (ud.baked) {
          const tex = o.material.map; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
          const inside = /liquid/.test(o.name);
          o.material = new THREE.MeshPhysicalMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex,
            emissiveIntensity: 1 / ud.bake_gain, roughness: /cream/.test(o.name) ? .42 : .3,
            specularIntensity: inside ? 0 : .35, envMapIntensity: .6 });
        } else if (o.material.transmission > 0) {
          const ice = /ice/.test(o.name);
          o.material = new THREE.MeshPhysicalMaterial({ color: ice ? 0xf4f9ff : 0xffffff, metalness: 0,
            roughness: ice ? .06 : .015, transmission: 1, thickness: ice ? .012 : .004, ior: ice ? 1.31 : 1.5,
            specularIntensity: 1, envMapIntensity: .4, attenuationColor: new THREE.Color(.96, .98, .97), attenuationDistance: .25 });
        }
      });
      const grp = new THREE.Group(); grp.add(g.scene);
      const sh = new THREE.TextureLoader().load(`${base}/${id}_shadow.png`, t => { t.colorSpace = THREE.SRGBColorSpace; });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(.36, .36),
        new THREE.MeshBasicMaterial({ map: sh, transparent: true, opacity: .45, depthWrite: false, toneMapped: false }));
      plane.rotation.x = -Math.PI / 2; plane.position.y = .0004; grp.add(plane);
      resolve(grp);
    }, undefined, reject);
  });
}
