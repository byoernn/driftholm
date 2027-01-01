import * as THREE from 'three/webgpu';
import { rng } from '../core/math';
import { createIsland } from './island';
import { artHooks } from '../art/hooks';
import { TUNING } from '../config/tuning';
import { gradeSat, setFigureEmber } from '../art/mood';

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

  const fog = new THREE.Fog(horizon.clone().lerp(mid, 0.15), 180, 1300);
  scene.fog = fog;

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
  const hemi = new THREE.HemisphereLight('#bfe0ff', '#d9a878', 1.1);
  scene.add(hemi);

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
  const artClouds = artHooks.clouds?.(sunDir);
  const puffGeo: THREE.BufferGeometry = artClouds?.geometry ?? new THREE.IcosahedronGeometry(1, 1);
  const puffMat: THREE.Material = artClouds?.material ?? new THREE.MeshStandardMaterial({ color: '#fff7ee', flatShading: true, roughness: 1, emissive: '#f3dcc4', emissiveIntensity: 0.35 });
  const N = 900;
  const clouds = new THREE.InstancedMesh(puffGeo, puffMat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  let k = 0;
  const banks = 60;
  // M5 4.3: je Puff Lage, Größe, Drehung und Mitte seiner Wolkenbank (Umlauf je Bank, damit Bänke zusammenbleiben)
  const pp = new Float32Array(N * 3), ps = new Float32Array(N), pr = new Float32Array(N), pc = new Float32Array(N * 2);
  // M9 12.6 Spar-Hebel: ein Teil der unteren Bänke (≈ 1 − cloudsBelowMul) liegt hinten im Puffer und fällt im Glutriff weg (count)
  const bankOf = new Int16Array(N), drop = new Uint8Array(N);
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
      bankOf[k] = b; drop[k] = layerBelow && (b * 7) % 10 < Math.round((1 - TUNING.ember.view.cloudsBelowMul) * 10) ? 1 : 0;
      clouds.setMatrixAt(k, m);
    }
  }
  // umsortieren: wegfallende Puffs ans Ende (stabil; Lage und Größe unverändert)
  let keepN = 0;
  {
    const order: number[] = [];
    for (let i = 0; i < k; i++) if (!drop[i]) order.push(i);
    keepN = order.length;
    for (let i = 0; i < k; i++) if (drop[i]) order.push(i);
    const cpp = pp.slice(), cps = ps.slice(), cpr = pr.slice(), cpc = pc.slice(), mm = new THREE.Matrix4();
    const mats = order.map((src) => { clouds.getMatrixAt(src, mm); return mm.clone(); });
    order.forEach((src, i) => {
      pp[i * 3] = cpp[src * 3]; pp[i * 3 + 1] = cpp[src * 3 + 1]; pp[i * 3 + 2] = cpp[src * 3 + 2];
      ps[i] = cps[src]; pr[i] = cpr[src]; pc[i * 2] = cpc[src * 2]; pc[i * 2 + 1] = cpc[src * 2 + 1];
      clouds.setMatrixAt(i, mats[i]);
    });
  }
  clouds.count = k;
  const cloudsAll = k;
  scene.add(clouds);

  // ferne Inseln
  // M8 Runde 11 (Startzeit): Lage sofort (gleiche Zufallsfolge), Bau der Inseln erst nach dem ersten Bild (buildFar) –
  // im neuen Stil kostet er auf dem Handy ~1 s; die Halter stehen schon in der Szene, die Inseln erscheinen weit draußen
  const far: THREE.Group[] = [];
  const farSpec: { seed: number; rad: number; depth: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const d = 220 + r() * 380;
    const rad = 10 + r() * 22;
    const holder = new THREE.Group();
    farSpec.push({ seed: 1000 + i * 17, rad, depth: rad * (0.9 + r() * 0.8) });
    holder.position.set(Math.cos(a) * d, -30 + r() * 70, Math.sin(a) * d);
    holder.rotation.y = r() * 6;
    holder.userData.radius = rad;
    holder.userData.bob = { phase: r() * 6, amp: 0.6 + r() * 1.2, baseY: holder.position.y };
    scene.add(holder);
    far.push(holder);
  }
  const FAR_RISE = TUNING.render.farRise;
  // Runde 14: einzeln nachbauen (je Bild eine Insel), dann kurz aus der Tiefe aufsteigen lassen statt aufzuploppen
  let farNext = 0, skyT = 0;
  const buildOne = (rise: boolean) => {
    const i = farNext++, f = farSpec[i];
    const isl = createIsland(f.seed, f.rad, { depth: f.depth });
    isl.group.traverse((o) => { o.castShadow = false; });
    far[i].add(isl.group);
    if (rise) { far[i].userData.riseT0 = skyT; isl.group.position.y = -FAR_RISE.drop; isl.group.scale.setScalar(FAR_RISE.scale0); }
  };
  /** alle fernen Inseln sofort (Debug/Aufnahmen) */
  const buildFar = () => { while (farNext < farSpec.length) buildOne(false); };
  /** nächste ferne Insel bauen (nach dem ersten Bild, eine je Bild); false = alle gebaut */
  const buildFarNext = () => { if (farNext >= farSpec.length) return false; buildOne(true); return true; };

  const farBase = far.map((g) => ({ x: g.position.x, z: g.position.z }));
  const V = TUNING.travel.visual;
  /** Lage im Umlaufkasten (Mitte Ursprung) und Ausblend-Faktor am Kastenrand */
  const wrap = (x: number) => { const W = V.cloudWrap; return ((x + W / 2) % W + W) % W - W / 2; };
  const fade = (x: number, z: number) => Math.max(0, Math.min(1, (V.cloudWrap / 2 - Math.max(Math.abs(x), Math.abs(z))) / V.wrapFade));
  let ox = 0, oz = 0, lastX = 0, lastZ = 0;
  const eu = new THREE.Euler();
  // Befund Stufe 1: Lichtungen um Säulen (Weltlage x, z, Rand r; höchstens 16) – Puffs darin verschwinden, am Rand laufen sie auf
  const CL = 16, clX = new Float32Array(CL), clZ = new Float32Array(CL), clR = new Float32Array(CL);
  let clN = 0, clDirty = false, clT0 = -Infinity;
  const clearF = (wx: number, wz: number, rot: number) => {
    if (clN === 0) return 1;
    // Puff-Lage (Wolkenschicht dreht um y) in Weltlage
    const c = Math.cos(rot), sn = Math.sin(rot), x = c * wx + sn * wz, z = -sn * wx + c * wz;
    const [a, b] = TUNING.ember.view.cloudClear;
    let f = 1;
    for (let i = 0; i < clN; i++) {
      const d = Math.hypot(x - clX[i], z - clZ[i]) / clR[i];
      if (d < b) f = Math.min(f, Math.max(0, (d - a) / (b - a)));
    }
    return f;
  };
  // warme Tönung der Wolken im Glutriff (einfacher Stil: Materialfarbe; neuer Stil: setTint der Grafik)
  const puffStd = puffMat instanceof THREE.MeshStandardMaterial ? puffMat : null;
  const puffCol0 = puffStd ? puffStd.color.clone() : null, puffEm0 = puffStd ? puffStd.emissive.clone() : null;
  const tintC = new THREE.Color(TUNING.ember.view.cloudTint), tintArt = new THREE.Color(TUNING.ember.view.cloudTintArt);
  let tintW = -1;

  // M7 4.4: Sicht je Sturmstufe – Überblendung über storm.blendTime (Nebel, Farbe, Sonne, Himmelskuppel abgedunkelt)
  const skyMat = sky.material as THREE.MeshBasicMaterial;
  // M9 4.4: Glutriff-Sicht – em (Gewicht 0..1), Himmel-Tönung (Faktor auf die Kuppel), Unterlicht (Halbkugel-Boden in Glutfarbe)
  type Look = { near: number; far: number; r: number; g: number; b: number; sun: number; cool: number; em: number; sr: number; sg: number; sb: number; under: number };
  const fog0 = fog.color.clone(), sunColor0 = sun.color.clone();
  let sun0 = sun.intensity;
  const coolTint = new THREE.Color('#bcd2ff'), skyStorm = new THREE.Color('#77839a');
  let hemi0 = hemi.intensity;
  const hemiSky0 = hemi.color.clone(), hemiGround0 = hemi.groundColor.clone(), hemiGroundStorm = new THREE.Color('#7f8a8e');
  const zenith0 = zenith.clone();
  const underC = new THREE.Color(TUNING.ember.underColor), warmC = new THREE.Color(TUNING.ember.sunWarm), skyE = new THREE.Color();
  /** Stilproben (?mood): Nebel-Strecke in Ruhe und Glutriff-Abdunklung (Nebel, Sonne, Himmel); Standard unverändert */
  // Grundstimmung (art/mood.ts): Wolken-Tönung (Farbe, Anteil) und Glutriff-Farben je Stufe (Nebel, Himmel oben); leer = TUNING
  let moodK = 0;
  const moodC = new THREE.Color('#ffffff'), cloudMix = new THREE.Color();
  let emFogC: string[] | null = null, emSkyC: string[] | null = null, sat0 = 1, satEm = 1;
  const emCloudC = new THREE.Color();
  /** Runde 23: Kuppel im Glutriff (Grundfarben, Glutriff-Farben; null = Kuppel nur getönt) und Sonnenfarbe im Glutriff */
  let domeBase: Float32Array | null = null, domeEm: Float32Array | null = null, emSun: THREE.Color | null = null;
  const lookOf = (lv: number, out: Look): Look => {
    out.em = 0; out.sr = 1; out.sg = 1; out.sb = 1; out.under = 0;
    if (lv <= 0) { out.near = 180; out.far = 1300; out.r = fog0.r; out.g = fog0.g; out.b = fog0.b; out.sun = 1; out.cool = 0; return out; }
    if (lv > 10) {
      // Glutriff (10 + Glutstufe): Aschrosé-Nebel, wärmere schwächere Sonne, Dämmerviolett oben, Licht von unten
      const E = TUNING.ember.fog[Math.min(3, lv - 10) as 1 | 2 | 3];
      const st = Math.min(3, lv - 10) - 1;
      tmpC.set(emFogC ? emFogC[st] : E.color); skyE.set(emSkyC ? emSkyC[st] : E.sky);
      out.near = E.near; out.far = E.far; out.r = tmpC.r; out.g = tmpC.g; out.b = tmpC.b; out.sun = E.sun; out.cool = 0;
      out.em = 1; out.sr = skyE.r / zenith0.r; out.sg = skyE.g / zenith0.g; out.sb = skyE.b / zenith0.b; out.under = E.under;
      return out;
    }
    const F = TUNING.storm.fog[Math.min(3, lv) as 1 | 2 | 3];
    tmpC.set(F.color);
    out.near = F.near; out.far = F.far; out.r = tmpC.r; out.g = tmpC.g; out.b = tmpC.b; out.sun = F.sun; out.cool = F.cool;
    return out;
  };
  const tmpC = new THREE.Color();
  const from: Look = { near: 180, far: 1300, r: 0, g: 0, b: 0, sun: 1, cool: 0, em: 0, sr: 1, sg: 1, sb: 1, under: 0 }, to: Look = { ...from }, cur: Look = { ...from };
  /** M9: Stufe-3-Puls des Unterlichts (vom Spiel je Bild gesetzt, 0 = aus) */
  let underPulse = 0;
  lookOf(0, from); lookOf(0, to); lookOf(0, cur);
  let target = 0, blend = 1;
  /** M7 4.5: Aufhellung (Einschlag, Wetterleuchten) – Anteil zusätzliche Helligkeit, vom Spiel je Bild gesetzt */
  let flash = 0;
  /** M7 Stufe 3: kurzes Abdunkeln vor einem Einschlag (Lesbarkeit; keine Aufhellung, zählt nicht für V17) */
  let gloom = 0;
  const white = new THREE.Color('#e8f0ff');

  return {
    sun,
    /** Stilproben (?mood): Teile des Himmels zum Umfärben (Kuppel mit Vertex-Farben, Sonnenscheibe, Hof, Himmelslicht, Nebel) */
    parts: { dome: sky, sunDisc, halo, hemi, fog },
    /** Stilproben (?mood): Nebel-Strecke in Ruhe und Glutriff-Faktoren setzen (danach rebase) */
    setMoodBase(o: { emberDome: Float32Array | null; emberSun: string | null; clouds: [string, number, number] | null; emberFog: string[]; emberSky: string[]; emberClouds: string; sat: number; emberSat: number }) {
      emFogC = o.emberFog; emSkyC = o.emberSky; emCloudC.set(o.emberClouds); sat0 = o.sat; satEm = o.emberSat;
      // Himmel oben der neuen Kuppel (Glutriff-Tönung rechnet als Faktor auf die Kuppel)
      const cc = (sky.geometry as THREE.BufferGeometry).attributes.color as THREE.BufferAttribute;
      let top = 0;
      for (let i = 1; i < cc.count; i++) if ((sky.geometry as THREE.BufferGeometry).attributes.position.getY(i) > (sky.geometry as THREE.BufferGeometry).attributes.position.getY(top)) top = i;
      zenith0.setRGB(cc.getX(top), cc.getY(top), cc.getZ(top));
      if (o.emberDome) {
        domeBase = (cc.array as Float32Array).slice(); domeEm = o.emberDome;
        zenith0.setRGB(domeEm[top * 3], domeEm[top * 3 + 1], domeEm[top * 3 + 2]);
      }
      emSun = o.emberSun ? new THREE.Color(o.emberSun) : null;
      // Runde 23: ohne eigene Wolken (Stimmung `tag`) bleiben die Wolken ungetönt; nur der Glutriff tönt sie (weiß → emberClouds)
      if (!o.clouds) { moodC.set('#ffffff'); moodK = 1; return; }
      moodC.set(o.clouds[0]); moodK = o.clouds[1];
      artClouds?.setTint?.(moodC, moodK);
      artClouds?.setBanks?.(o.clouds[2]);
      // einfacher Stil: Materialfarbe der Puffs (Grundwert für die Glutriff-Tönung)
      if (puffStd) { puffCol0!.lerp(tmpC.copy(puffCol0!).multiply(moodC), moodK); puffEm0!.lerp(tmpC.copy(puffEm0!).multiply(moodC), moodK).multiplyScalar(0.6); puffStd.color.copy(puffCol0!); puffStd.emissive.copy(puffEm0!); }
    },
    /** M7: aktuelle Sicht (Debug state().storm.fog) */
    fogState: cur,
    /** M7 4.4: Sturmstufe setzen (Wechsel überblendet in storm.blendTime s Simulationszeit); dt = Simulationszeit dieses Bilds */
    setStorm(level: number, dt: number, ember = 0) {
      // M9: Glutriff als eigene Sicht (10 + Stufe); Sturm hat Vorrang (beide nie zugleich)
      if (level === 0 && ember > 0) level = 10 + ember;
      if (level !== target) {
        target = level;
        Object.assign(from, cur);
        lookOf(level, to);
        blend = 0;
      }
      if (blend >= 1 && level === 0 && cur.near === 180 && cur.em === 0 && flash <= 0 && gloom <= 0) return;
      blend = Math.min(1, blend + dt / TUNING.storm.blendTime);
      const k = blend;
      cur.near = from.near + (to.near - from.near) * k; cur.far = from.far + (to.far - from.far) * k;
      cur.r = from.r + (to.r - from.r) * k; cur.g = from.g + (to.g - from.g) * k; cur.b = from.b + (to.b - from.b) * k;
      cur.sun = from.sun + (to.sun - from.sun) * k; cur.cool = from.cool + (to.cool - from.cool) * k;
      cur.em = from.em + (to.em - from.em) * k; cur.under = from.under + (to.under - from.under) * k;
      cur.sr = from.sr + (to.sr - from.sr) * k; cur.sg = from.sg + (to.sg - from.sg) * k; cur.sb = from.sb + (to.sb - from.sb) * k;
      fog.near = cur.near; fog.far = cur.far; fog.color.setRGB(cur.r, cur.g, cur.b);
      sun.intensity = sun0 * cur.sun;
      sun.color.copy(sunColor0).lerp(coolTint, cur.cool);
      // Himmelskuppel: Stufe 0 weiß (unverändert), im Sturm Richtung Schiefer
      const d = Math.min(1, (1 - cur.sun) / 0.3);
      skyMat.color.setRGB(1, 1, 1).lerp(skyStorm, d);
      // Himmelslicht: etwas schwächer und kühler (Wiese/Felsen wirken nicht mehr sonnig)
      hemi.intensity = hemi0 * (0.55 + 0.45 * cur.sun);
      hemi.color.copy(hemiSky0).lerp(coolTint, cur.cool);
      hemi.groundColor.copy(hemiGround0).lerp(hemiGroundStorm, d * 0.7);
      if (Math.abs(cur.em - tintW) > 1e-3) {
        tintW = cur.em;
        if (puffStd) {
          const w = cur.em * TUNING.ember.view.cloudTintMix;
          puffStd.color.copy(puffCol0!).lerp(tintC, w); puffStd.emissive.copy(puffEm0!).lerp(tintC, w);
        }
        // neuer Stil (M8 Runde 13): Tönung über die Wolken-Schnittstelle (multiplikativ, eigener Anteil)
        // Grundstimmung → Glutriff überblenden (Farbe und Anteil)
        const ke = cur.em * TUNING.ember.view.cloudTintArtMix;
        if (moodK === 0) artClouds?.setTint?.(tintArt, ke);
        else { artClouds?.setTint?.(cloudMix.copy(moodC).lerp(emCloudC, cur.em), moodK); gradeSat.value = sat0 + (satEm - sat0) * cur.em; }
        setFigureEmber(cur.em);
        if (domeEm && domeBase) {
          const ca = (sky.geometry as THREE.BufferGeometry).attributes.color as THREE.BufferAttribute, a = ca.array as Float32Array, w = cur.em;
          for (let i = 0; i < a.length; i++) a[i] = domeBase[i] + (domeEm[i] - domeBase[i]) * w;
          ca.needsUpdate = true;
        }
        artClouds?.setNearFade?.(TUNING.ember.view.cloudNearFade[0], TUNING.ember.view.cloudNearFade[1], cur.em);
      }
      if (cur.em > 0) {
        // Glutriff: Kuppel getönt (oben Dämmerviolett), Sonne wärmer, Halbkugel-Boden glüht (Licht von unten)
        skyMat.color.setRGB(cur.sr, cur.sg, cur.sb);
        sun.color.copy(sunColor0);
        if (emSun) sun.color.lerp(emSun, cur.em);
        sun.color.lerp(warmC, cur.em * 0.6);
        hemi.color.lerp(skyE.set('#8a8ab8'), cur.em * 0.35);
        const u = cur.under + underPulse;
        hemi.groundColor.copy(hemiGround0).lerp(underC, Math.min(1, cur.em));
        hemi.intensity = hemi0 * ((0.55 + 0.45 * cur.sun) * (1 - cur.em) + cur.em * (0.6 + u * 1.4));
      }
      if (gloom > 0) {
        // Himmel und Licht ziehen sich kurz zusammen – der folgende Strahl hebt sich klar ab
        hemi.intensity *= 1 - gloom;
        sun.intensity *= 1 - gloom * 0.8;
        skyMat.color.multiplyScalar(1 - gloom);
        fog.color.multiplyScalar(1 - gloom * 0.7);
      }
      if (flash > 0) {
        // Wolken leuchten von innen: Himmelslicht und Kuppel heller, Nebel etwas lichter (kein Vollbild-Weiß)
        hemi.intensity *= 1 + flash * 2.2;
        sun.intensity *= 1 + flash;
        skyMat.color.lerp(white, Math.min(1, flash * 1.6));
        fog.color.lerp(white, Math.min(1, flash * 0.8));
      }
    },
    /**
     * Grundwerte (Sonne, Himmelslicht, Nebelfarbe) neu erfassen – nach tuneArtScene (?art=neu), sonst stellte der erste
     * Sturm/Blitz die Lichtwerte des alten Stils dauerhaft wieder her. Nur in Ruhe (Stufe 0, ohne Aufhellung) aufrufen.
     */
    rebase() {
      sun0 = sun.intensity; sunColor0.copy(sun.color);
      hemi0 = hemi.intensity; hemiSky0.copy(hemi.color); hemiGround0.copy(hemi.groundColor);
      fog0.copy(fog.color);
      lookOf(0, from); lookOf(0, to); lookOf(0, cur);
    },
    /** M7 4.5: Aufhellung 0..1 (bereits durch „Blitze dämpfen“ und den Begrenzer gegangen) */
    setFlash(f: number) { flash = Math.max(0, f); },
    /** M7 Stufe 3: Abdunkeln 0..1 vor einem Einschlag (vom Spiel je Bild gesetzt) */
    setGloom(g: number) { gloom = Math.max(0, Math.min(0.6, g)); },
    /** M9 4.4: Puls des Unterlichts (Stufe 3, ± Anteil; 0 = aus) */
    setUnderPulse(u: number) { underPulse = u; },
    /** M9 12.6: untere Wolkenbänke im Glutriff ausdünnen (Spar-Hebel) */
    setCloudsThin(on: boolean) { clouds.count = on ? keepN : cloudsAll; },
    /**
     * Befund Stufe 1: Lichtungen um Säulen (Weltlage, Rand) – n = 0 ⇒ keine. Nur bei Änderung neu schreiben (und alle 2 s, weil die
     * Wolkenschicht langsam dreht); keine Allokation.
     */
    setClearings(xs: ArrayLike<number>, zs: ArrayLike<number>, rs: ArrayLike<number>, n: number) {
      n = Math.min(CL, n);
      let same = n === clN;
      for (let i = 0; i < n && same; i++) same = Math.abs(clX[i] - xs[i]) < 0.5 && Math.abs(clZ[i] - zs[i]) < 0.5 && Math.abs(clR[i] - rs[i]) < 0.5;
      if (same) return;
      for (let i = 0; i < n; i++) { clX[i] = xs[i]; clZ[i] = zs[i]; clR[i] = rs[i]; }
      clN = n; clDirty = true;
    },
    get cloudCount() { return clouds.count; },
    /** M8 Runde 13: Wolken tönen (Himmel/Region, z. B. M9 Glutriff warm): Farbe, Anteil 0 … 1; nur im neuen Stil wirksam */
    setCloudTint(color: THREE.ColorRepresentation, k: number) { artClouds?.setTint?.(color, k); },
    get gloom() { return gloom; },
    get flash() { return flash; },
    /** Debug/Aufnahmen: Lage und Größe des Puffs i (Ruhelage, ohne Umlauf) */
    puffAt: (i: number) => (i < k ? { x: pp[i * 3], y: pp[i * 3 + 1], z: pp[i * 3 + 2], s: ps[i], rot: clouds.rotation.y } : null),
    /** ferne Inseln bauen (einmal; main ruft es nach dem ersten Bild) */
    buildFar,
    buildFarNext,
    /** Debug/Aufnahmen: Lage und Radius der fernen Inseln */
    farIslands: () => far.map((g) => ({ x: g.position.x, y: g.position.y, z: g.position.z, r: (g.userData.radius as number | undefined) ?? 0 })),
    /** M5 4.3: Verschiebung der vorbeiziehenden Welt (m, Weltachsen); 0,0 = Lage wie bisher */
    setTravelOffset(x: number, z: number) { ox = x; oz = z; },
    update(t: number) {
      skyT = t;
      const rot = t * 0.002;
      const moved = ox !== 0 || oz !== 0;
      // nur umschreiben, wenn sich die Verschiebung geändert hat (in Ruhe und an einem Wegpunkt: nichts zu tun)
      // R5: Lichtungen gegen die Zeit t nachführen (Wolkenschicht dreht), nicht je Bild gezählt – unabhängig von der Bildrate
      const changed = ox !== lastX || oz !== lastZ || clDirty || (clN > 0 && (t - clT0 > TUNING.ember.view.clearRefresh || t < clT0));
      if (changed) { clDirty = false; clT0 = t; }
      lastX = ox; lastZ = oz;
      for (let i = 0; i < far.length; i++) {
        const g = far[i];
        const b = g.userData.bob;
        g.position.y = b.baseY + Math.sin(t * 0.25 + b.phase) * b.amp;
        const r0 = g.userData.riseT0 as number | undefined;
        if (r0 !== undefined) {
          const q = Math.min(1, Math.max(0, (t - r0) / FAR_RISE.time)), e = 1 - (1 - q) * (1 - q) * (1 - q);
          const c = g.children[0];
          c.position.y = -FAR_RISE.drop * (1 - e);
          c.scale.setScalar(FAR_RISE.scale0 + (1 - FAR_RISE.scale0) * e);
          if (q >= 1) g.userData.riseT0 = undefined;
        }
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
          v.set(pp[i * 3] - ccx + wx, pp[i * 3 + 1], pp[i * 3 + 2] - ccz + wz);
          const f = (moved ? fade(wx, wz) : 1) * clearF(v.x, v.z, rot);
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
