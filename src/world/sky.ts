import * as THREE from 'three/webgpu';
import { rng } from '../core/math';
import { createIsland } from './island';
import { artHooks } from '../art/hooks';
import { TUNING } from '../config/tuning';

/** Warmer Spätnachmittagshimmel: Farbverlauf, Sonnenscheibe, Wolkenbänke, ferne Inseln. */
export function createSky(scene: THREE.Scene, shadowMapSize = 2048) {
  const zenith = new THREE.Color('#3f7fc4');
  const mid = new THREE.Color('#8fc2e8');
  const horizon = new THREE.Color('#f6d6a8');
  const below = new THREE.Color('#e9b98c');
  const abyss = new THREE.Color('#6a7fa6');

  const geo = new THREE.SphereGeometry(1800, 48, 32);
  const colors: number[] = [];
  const p = geo.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 1800;
    if (y > 0.35) c.copy(mid).lerp(zenith, (y - 0.35) / 0.65);
    else if (y > 0) c.copy(horizon).lerp(mid, y / 0.35);
    else if (y > -0.25) c.copy(horizon).lerp(below, -y / 0.25);
    else c.copy(below).lerp(abyss, Math.min(1, (-y - 0.25) / 0.5));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  scene.add(sky);

  scene.fog = new THREE.Fog(horizon.clone().lerp(mid, 0.15), 180, 1300);

  // Licht
  const sunDir = new THREE.Vector3(-0.55, 0.42, -0.72).normalize();
  const sun = new THREE.DirectionalLight('#fff0d6', 2.6);
  sun.position.copy(sunDir).multiplyScalar(120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 300;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#bfe0ff', '#d9a878', 1.1));

  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: '#fff4d0', fog: false }));
  sunDisc.position.copy(sunDir).multiplyScalar(1500);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(170, 32), new THREE.MeshBasicMaterial({ color: '#ffe2a8', transparent: true, opacity: 0.25, fog: false, depthWrite: false }));
  halo.position.copy(sunDir).multiplyScalar(1510); halo.lookAt(0, 0, 0);
  scene.add(halo);

  // Wolken: Instanzen kleiner Puffs, zu Wolkenbänken gruppiert
  const r = rng(42);
  // M8 ?art=neu: weiche Wolken (gleiche Instanzen und Bewegung, nur Form und Material)
  const artClouds = artHooks.clouds?.();
  const puffGeo: THREE.BufferGeometry = artClouds?.geometry ?? new THREE.IcosahedronGeometry(1, 1);
  const puffMat: THREE.Material = artClouds?.material ?? new THREE.MeshStandardMaterial({ color: '#fff7ee', flatShading: true, roughness: 1, emissive: '#f3dcc4', emissiveIntensity: 0.35 });
  const N = 900;
  const clouds = new THREE.InstancedMesh(puffGeo, puffMat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  let k = 0;
  const banks = 60;
  // M5 4.3: je Puff Lage, Größe, Drehung und Mitte seiner Wolkenbank (Umlauf je Bank, damit Bänke zusammenbleiben)
  const pp = new Float32Array(N * 3), ps = new Float32Array(N), pr = new Float32Array(N), pc = new Float32Array(N * 2);
  for (let b = 0; b < banks && k < N; b++) {
    const a = r() * Math.PI * 2;
    const d = 90 + r() * 650;
    const layerBelow = r() < 0.6;
    const cy = layerBelow ? -60 - r() * 90 : -10 + r() * 80;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    const size = 8 + r() * 18;
    const puffs = 10 + Math.floor(r() * 12);
    for (let i = 0; i < puffs && k < N; i++, k++) {
      v.set(cx + (r() - 0.5) * size * 2.6, cy + (r() - 0.3) * size * 0.5, cz + (r() - 0.5) * size * 1.6);
      const sz = size * (0.35 + r() * 0.5);
      s.set(sz, sz * 0.62, sz);
      const ry = r() * 6;
      q.setFromEuler(new THREE.Euler(0, ry, 0));
      m.compose(v, q, s);
      pp[k * 3] = v.x; pp[k * 3 + 1] = v.y; pp[k * 3 + 2] = v.z; ps[k] = sz; pr[k] = ry; pc[k * 2] = cx; pc[k * 2 + 1] = cz;
      clouds.setMatrixAt(k, m);
    }
  }
  clouds.count = k;
  scene.add(clouds);

  // ferne Inseln
  const far: THREE.Group[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const d = 220 + r() * 380;
    const rad = 10 + r() * 22;
    const isl = createIsland(1000 + i * 17, rad, { depth: rad * (0.9 + r() * 0.8) });
    isl.group.position.set(Math.cos(a) * d, -30 + r() * 70, Math.sin(a) * d);
    isl.group.rotation.y = r() * 6;
    isl.group.traverse((o) => { o.castShadow = false; });
    isl.group.userData.radius = rad;
    isl.group.userData.bob = { phase: r() * 6, amp: 0.6 + r() * 1.2, baseY: isl.group.position.y };
    scene.add(isl.group);
    far.push(isl.group);
  }

  const farBase = far.map((g) => ({ x: g.position.x, z: g.position.z }));
  const V = TUNING.travel.visual;
  /** Lage im Umlaufkasten (Mitte Ursprung) und Ausblend-Faktor am Kastenrand */
  const wrap = (x: number) => { const W = V.cloudWrap; return ((x + W / 2) % W + W) % W - W / 2; };
  const fade = (x: number, z: number) => Math.max(0, Math.min(1, (V.cloudWrap / 2 - Math.max(Math.abs(x), Math.abs(z))) / V.wrapFade));
  let ox = 0, oz = 0, lastX = 0, lastZ = 0;
  const eu = new THREE.Euler();

  return {
    sun,
    /** Debug/Aufnahmen: Lage und Radius der fernen Inseln */
    farIslands: () => far.map((g) => ({ x: g.position.x, y: g.position.y, z: g.position.z, r: (g.userData.radius as number | undefined) ?? 0 })),
    /** M5 4.3: Verschiebung der vorbeiziehenden Welt (m, Weltachsen); 0,0 = Lage wie bisher */
    setTravelOffset(x: number, z: number) { ox = x; oz = z; },
    update(t: number) {
      const rot = t * 0.002;
      const moved = ox !== 0 || oz !== 0;
      // nur umschreiben, wenn sich die Verschiebung geändert hat (in Ruhe und an einem Wegpunkt: nichts zu tun)
      const changed = ox !== lastX || oz !== lastZ;
      lastX = ox; lastZ = oz;
      for (let i = 0; i < far.length; i++) {
        const g = far[i];
        const b = g.userData.bob;
        g.position.y = b.baseY + Math.sin(t * 0.25 + b.phase) * b.amp;
        if (changed) {
          const fx = moved ? wrap(farBase[i].x + ox) : farBase[i].x, fz = moved ? wrap(farBase[i].z + oz) : farBase[i].z;
          g.position.x = fx; g.position.z = fz;
          g.scale.setScalar(moved ? Math.max(1e-3, fade(fx, fz)) : 1);
        }
      }
      clouds.rotation.y = rot;
      // Wolken: nur umschreiben, solange eine Verschiebung besteht (in Ruhe unverändert wie bisher)
      if (changed) {
        // Verschiebung in den gedrehten Raum der Wolkenschicht
        const c = Math.cos(rot), sn = Math.sin(rot);
        const lx = moved ? c * ox - sn * oz : 0, lz = moved ? sn * ox + c * oz : 0;
        for (let i = 0; i < k; i++) {
          const ccx = pc[i * 2], ccz = pc[i * 2 + 1];
          const wx = moved ? wrap(ccx + lx) : ccx, wz = moved ? wrap(ccz + lz) : ccz;
          const f = moved ? fade(wx, wz) : 1;
          v.set(pp[i * 3] - ccx + wx, pp[i * 3 + 1], pp[i * 3 + 2] - ccz + wz);
          const sz = ps[i] * Math.max(1e-3, f);
          s.set(sz, sz * 0.62, sz);
          q.setFromEuler(eu.set(0, pr[i], 0));
          m.compose(v, q, s);
          clouds.setMatrixAt(i, m);
        }
        clouds.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
