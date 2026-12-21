import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { DEG } from '../core/math';
import type { CombatSim } from '../systems/combat';
import { PartList } from './buildingModels';

/**
 * Darstellung des Kampfs (M3 3.1, 3.3, 8): Himmelsräuber, Feindbolzen, Bomben, Spielergeschosse, Partikel und
 * Vorwarn-Lichtstreifen – je Typ ein InstancedMesh (zusammen 9 Draw-Calls). Formsprache: kalt und kantig
 * (Schiefermetall, dunkle Segelhaut, türkise Leuchtnähte) gegen die warme Insel. Keine Allokationen pro Bild.
 */
const SLATE = '#3b4a5c', SLATE_L = '#5e6f86', SAIL = '#2a2f3d', VIOLET = '#4a3d63', GLOW = '#5ff0e0';

function swarmerGeo() {
  const p = new PartList();
  // schmaler Pfeilkörper, Nase in +X
  p.add(new THREE.OctahedronGeometry(1, 0), SLATE, [0, 0, 0], [0, 0, 0], [1.1, 0.24, 0.3]);
  p.add(new THREE.OctahedronGeometry(1, 0), SLATE_L, [0.35, 0.12, 0], [0, 0, 0], [0.5, 0.14, 0.18]);
  // zwei rautenförmige Segelflügel
  for (const s of [-1, 1]) {
    p.add(new THREE.OctahedronGeometry(1, 0), SAIL, [-0.25, 0, s * 0.85], [0, s * 0.35, 0], [0.55, 0.04, 0.7]);
    p.rod([-0.1, 0, s * 0.2], [-0.5, 0, s * 1.45], 0.035, SLATE_L, 4);
  }
  return p.merge();
}
/** Leuchtteile in Weiß – die Farbe kommt je Instanz (Türkis, Aufblitzen) */
const W = '#ffffff';
function swarmerGlowGeo() {
  const p = new PartList();
  p.add(new THREE.OctahedronGeometry(0.16, 0), W, [1.08, 0.02, 0]);
  p.add(new THREE.BoxGeometry(1.3, 0.05, 0.05), W, [-1.6, 0, 0]);
  return p.merge();
}
function bomberGeo() {
  const p = new PartList();
  // sechseckiger Rumpf (7 m) unter einem facettierten, dunkel-violetten Tragkörper
  p.add(new THREE.CylinderGeometry(1.0, 0.75, 7, 6), SLATE, [0, 0, 0], [0, 0, Math.PI / 2]);
  p.add(new THREE.ConeGeometry(0.75, 1.2, 6), SLATE_L, [-4.1, 0, 0], [0, 0, Math.PI / 2]);
  p.add(new THREE.DodecahedronGeometry(1, 0), VIOLET, [0.2, 1.35, 0], [0, 0.3, 0], [3.4, 0.75, 4.6]);
  for (const s of [-1, 1]) {
    p.add(new THREE.BoxGeometry(2.2, 0.12, 2.6), SAIL, [-1.2, 1.1, s * 4.6], [0, s * 0.25, s * 0.12]);
    p.rod([0.8, 0.4, s * 0.8], [-1.0, 1.0, s * 4.2], 0.08, SLATE_L, 5);
  }
  p.add(new THREE.BoxGeometry(1.4, 1.1, 0.1), SAIL, [-3.0, 1.0, 0]);
  return p.merge();
}
function bomberGlowGeo() {
  const p = new PartList();
  // Bombenschacht und Leuchtnähte
  p.add(new THREE.BoxGeometry(2.0, 0.12, 0.9), W, [0.3, -0.95, 0]);
  p.add(new THREE.BoxGeometry(6.2, 0.05, 0.05), W, [0, 0.55, 0.78]);
  p.add(new THREE.BoxGeometry(6.2, 0.05, 0.05), W, [0, 0.55, -0.78]);
  p.add(new THREE.OctahedronGeometry(0.3, 0), W, [3.55, 0.1, 0]);
  return p.merge();
}
function boltGeo() {
  const p = new PartList();
  p.add(new THREE.OctahedronGeometry(1, 0), GLOW, [0, 0, 0], [0, 0, 0], [0.45, 0.14, 0.14]);
  p.add(new THREE.BoxGeometry(1.4, 0.05, 0.05), '#2fa89c', [-0.9, 0, 0]);
  return p.merge();
}
function bombGeo() {
  const p = new PartList();
  p.add(new THREE.IcosahedronGeometry(0.55, 0), '#262b36');
  p.add(new THREE.TorusGeometry(0.5, 0.07, 4, 10), GLOW, [0, 0, 0], [Math.PI / 2, 0, 0]);
  p.add(new THREE.ConeGeometry(0.3, 0.5, 4), SLATE_L, [0, 0.65, 0]);
  return p.merge();
}

interface Particle { life: number; max: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; g: number; r: number; gr: number; b: number; spin: number }
export type BurstKind = 'fire' | 'cold' | 'wood' | 'spark' | 'warm' | 'smoke' | 'brass';

export class CombatView {
  readonly group = new THREE.Group();
  private swarmers: THREE.InstancedMesh;
  private swarmerGlow: THREE.InstancedMesh;
  private bombers: THREE.InstancedMesh;
  private bomberGlow: THREE.InstancedMesh;
  private bolts: THREE.InstancedMesh;
  private bombs: THREE.InstancedMesh;
  private shots: THREE.InstancedMesh;
  /** M4 5: Hagel-Geschosse (kleine Messingkugeln) */
  private hail: THREE.InstancedMesh;
  private parts: THREE.InstancedMesh;
  private streaks: THREE.InstancedMesh;
  /** Kuppel-Durchtritte (M3 5.3): warme Ringe, gepoolt, ein Draw-Call */
  private rings: THREE.InstancedMesh;
  private ringPool: { life: number; x: number; y: number; z: number; nx: number; ny: number; nz: number }[] = [];
  private zAxis = new THREE.Vector3(0, 0, 1);
  private cRing = new THREE.Color('#ffc870');
  private lastCount = new Map<THREE.InstancedMesh, number>();
  private particles: Particle[] = [];
  private maxParticles: number;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YZX');
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private cGlow = new THREE.Color(GLOW);
  private cDim = new THREE.Color('#2a8a82');
  private cWhite = new THREE.Color('#ffffff');
  private up = new THREE.Vector3(1, 0, 0);
  private dir = new THREE.Vector3();
  private time = 0;
  /** Vorwarnung: Richtungen der Gruppen (Grad) und Sichtbarkeit 0..1 */
  private streakDirs: number[] = [];
  private streakAlpha = 0;
  private streakMat: THREE.MeshBasicMaterial;
  private all: THREE.InstancedMesh[];
  /** aktive Partikel (Debug/Grenzen) */
  get particleCount() { let n = 0; for (const p of this.particles) if (p.life > 0) n++; return n; }

  constructor(scene: THREE.Scene, touch: boolean) {
    const C = TUNING.combat;
    this.maxParticles = touch ? C.maxParticlesTouch : C.maxParticles;
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.45 });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const glowFlat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.count = 0;
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
      return im;
    };
    this.swarmers = mk(swarmerGeo(), std, C.maxEnemies);
    this.swarmerGlow = mk(swarmerGlowGeo(), glow, C.maxEnemies);
    this.bombers = mk(bomberGeo(), std, C.maxEnemies);
    this.bomberGlow = mk(bomberGlowGeo(), glow, C.maxEnemies);
    this.bolts = mk(boltGeo(), glowFlat, C.maxEnemyShots);
    this.bombs = mk(bombGeo(), new THREE.MeshBasicMaterial({ vertexColors: true }), C.maxBombs);
    this.shots = mk(new THREE.BoxGeometry(2.4, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: '#ffe08a' }), C.maxPlayerShots);
    this.hail = mk(new THREE.IcosahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: '#ffc861' }), C.hail.maxShells);
    this.parts = mk(new THREE.TetrahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), this.maxParticles);
    // Farben je Instanz (Treffer-Aufblitzen, Bombenschacht, Partikel)
    for (const im of [this.swarmerGlow, this.bomberGlow, this.parts]) {
      for (let i = 0; i < im.instanceMatrix.count; i++) im.setColorAt(i, this.cGlow);
    }
    this.bombers.castShadow = true;
    for (let i = 0; i < this.maxParticles; i++) this.particles.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, g: 9, r: 1, gr: 1, b: 1, spin: 0 });
    // Lichtstreifen am Horizont (Vorwarnung): senkrechte, nach oben verblassende Bänder
    const sg = new THREE.PlaneGeometry(6, 70, 1, 4);
    sg.translate(0, 35, 0);
    const col = new Float32Array(sg.attributes.position.count * 3);
    for (let i = 0; i < sg.attributes.position.count; i++) {
      const t = 1 - sg.attributes.position.getY(i) / 70;
      col[i * 3] = 0.37 * t; col[i * 3 + 1] = 0.94 * t; col[i * 3 + 2] = 0.88 * t;
    }
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.streakMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.streaks = mk(sg, this.streakMat, 12);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.rings = mk(new THREE.RingGeometry(0.38, 0.5, 20), ringMat, C.domeRings);
    for (let i = 0; i < C.domeRings; i++) { this.rings.setColorAt(i, this.cRing); this.ringPool.push({ life: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 }); }
    this.all = [this.swarmers, this.swarmerGlow, this.bombers, this.bomberGlow, this.bolts, this.bombs, this.shots, this.hail, this.parts, this.streaks, this.rings];
    scene.add(this.group);
  }

  /** Vorwarnung: Lichtstreifen in diesen Richtungen (Grad, Polarwinkel), leer = aus. */
  setWarning(dirs: readonly number[]) {
    this.streakDirs.length = 0;
    for (const d of dirs) if (!this.streakDirs.includes(d)) this.streakDirs.push(d);
  }

  /** Kuppel-Durchtritt: Ring an (x, y, z), Ebene senkrecht zur Normalen (nx, ny, nz); voller Pool → ältester wird ersetzt. */
  domeRing(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    let r = this.ringPool[0];
    for (const q of this.ringPool) { if (q.life <= 0) { r = q; break; } if (q.life < r.life) r = q; }
    const l = Math.hypot(nx, ny, nz) || 1;
    r.life = TUNING.combat.domeRingTime; r.x = x; r.y = y; r.z = z; r.nx = nx / l; r.ny = ny / l; r.nz = nz / l;
  }

  /** Partikel-Ausbruch; bei voller Grenze werden neue Effekte kleiner (weniger Teile). */
  burst(kind: BurstKind, x: number, y: number, z: number, count: number, speed = 8) {
    let free = 0;
    for (const p of this.particles) if (p.life <= 0) free++;
    const n = Math.min(count, free, Math.max(2, Math.floor(free / 3)));
    let made = 0;
    for (const p of this.particles) {
      if (made >= n) break;
      if (p.life > 0) continue;
      made++;
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, v = speed * (0.4 + Math.random() * 0.8);
      const k = Math.sqrt(1 - u * u);
      p.x = x; p.y = y; p.z = z;
      p.vx = Math.cos(a) * k * v; p.vy = u * v * 0.8 + speed * 0.25; p.vz = Math.sin(a) * k * v;
      p.max = p.life = TUNING.combat.particleLife * (0.6 + Math.random() * 0.6);
      p.spin = Math.random() * 6;
      p.g = 9;
      switch (kind) {
        case 'fire': { const t = Math.random(); p.r = 1; p.gr = 0.55 + 0.4 * t; p.b = 0.15 + 0.2 * t; p.size = 0.9 + Math.random() * 0.9; break; }
        case 'cold': p.r = 0.37; p.gr = 0.94; p.b = 0.88; p.size = 0.5 + Math.random() * 0.6; break;
        case 'wood': p.r = 0.48; p.gr = 0.33; p.b = 0.2; p.size = 0.7; p.g = 14; break;
        case 'spark': p.r = 1; p.gr = 0.95; p.b = 0.75; p.size = 0.3; p.max = p.life = 0.25 + Math.random() * 0.2; break;
        case 'warm': p.r = 1; p.gr = 0.86; p.b = 0.55; p.size = 0.35; p.g = 0; p.max = p.life = 0.3; break;
        // M4 5.4: warmer Funkenregen (Messing/Glut) – freundlich, nicht die kalte Gegnerfarbe
        case 'brass': { const t = Math.random(); p.r = 1; p.gr = 0.62 + 0.3 * t; p.b = 0.22 + 0.2 * t; p.size = 0.35 + Math.random() * 0.3; p.g = 6; p.max = p.life = 0.45 + Math.random() * 0.35; break; }
        case 'smoke': p.r = 0.3; p.gr = 0.28; p.b = 0.27; p.size = 0.8 + Math.random() * 0.5; p.g = -1.5; p.max = p.life = 0.8 + Math.random() * 0.4; break;
      }
    }
  }

  private place(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, scale = 1) {
    this.e.set(roll, -yaw, pitch, 'YZX');
    this.q.setFromEuler(this.e);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(scale, scale, scale));
    im.setMatrixAt(i, this.m);
  }

  /** Richtung (vx, vy, vz) → Ausrichtung der +X-Achse */
  private placeDir(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, sx = 1) {
    this.dir.set(vx, vy, vz);
    const l = this.dir.length();
    if (l > 1e-6) this.dir.multiplyScalar(1 / l); else this.dir.set(1, 0, 0);
    this.q.setFromUnitVectors(this.up, this.dir);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(sx, 1, 1));
    im.setMatrixAt(i, this.m);
  }

  /** Abgleich mit der Kampf-Simulation; simDt für Partikel, realDt für Leuchten. */
  sync(c: CombatSim, simDt: number, realDt: number) {
    this.time += realDt;
    let ns = 0, nb = 0;
    for (const e of c.enemies) {
      if (!e.alive) continue;
      if (e.type === 'swarmer') {
        const bank = Math.sin(e.age * 3 + e.id) * 0.25;
        this.place(this.swarmers, ns, e.x, e.y, e.z, e.facingYaw, e.facingPitch, bank);
        this.place(this.swarmerGlow, ns, e.x, e.y, e.z, e.facingYaw, e.facingPitch, bank);
        this.swarmerGlow.setColorAt(ns, e.flash > 0 ? this.cWhite : this.cGlow);
        ns++;
      } else {
        // langsames Pendeln
        const sway = Math.sin(e.age * 0.9 + e.id) * 4 * DEG;
        this.place(this.bombers, nb, e.x, e.y, e.z, e.yaw, sway * 0.5, sway);
        this.place(this.bomberGlow, nb, e.x, e.y, e.z, e.yaw, sway * 0.5, sway);
        this.bomberGlow.setColorAt(nb, e.flash > 0 ? this.cWhite : e.bayGlow > 0 ? this.cGlow : this.cDim);
        nb++;
      }
    }
    this.swarmers.count = this.swarmerGlow.count = ns;
    this.bombers.count = this.bomberGlow.count = nb;
    let n = 0;
    for (const b of c.bolts) if (b.alive) this.placeDir(this.bolts, n++, b.x, b.y, b.z, b.vx, b.vy, b.vz);
    this.bolts.count = n;
    n = 0;
    for (const b of c.bombs) if (b.alive) this.place(this.bombs, n++, b.x, b.y, b.z, b.age * 2, 0, b.age * 3);
    this.bombs.count = n;
    n = 0;
    for (const s of c.shots) if (s.alive) this.placeDir(this.shots, n++, s.x, s.y, s.z, s.vx, s.vy, s.vz);
    this.shots.count = n;
    n = 0;
    for (const h of c.hailShells) if (h.alive) this.place(this.hail, n++, h.x, h.y, h.z, 0, 0, 0);
    this.hail.count = n;
    // Partikel
    n = 0;
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= simDt;
      if (p.life <= 0) continue;
      p.vy -= p.g * simDt;
      p.x += p.vx * simDt; p.y += p.vy * simDt; p.z += p.vz * simDt;
      const k = p.life / p.max;
      this.place(this.parts, n, p.x, p.y, p.z, p.spin * k * 4, p.spin * k * 3, 0, Math.max(0.05, p.size * k));
      this.parts.setColorAt(n, this.c.setRGB(p.r, p.gr, p.b));
      n++;
    }
    this.parts.count = n;
    // Vorwarn-Streifen
    const want = this.streakDirs.length > 0 ? 1 : 0;
    this.streakAlpha += (want - this.streakAlpha) * Math.min(1, realDt * 2);
    this.streakMat.opacity = this.streakAlpha * (0.55 + 0.25 * Math.sin(this.time * 4));
    n = 0;
    const D = TUNING.combat.warnStreakDistance;
    for (const d of this.streakDirs) {
      for (let k = -1; k <= 1 && n < 12; k++) {
        const a = (d + k * 4) * DEG;
        this.place(this.streaks, n++, Math.cos(a) * D, -10, Math.sin(a) * D, a + Math.PI / 2, 0, 0, 1 + 0.3 * (1 - Math.abs(k)));
      }
    }
    this.streaks.count = this.streakAlpha > 0.01 ? n : 0;
    // Kuppel-Ringe: wachsen und verblassen (additiv → Farbe gegen Schwarz)
    n = 0;
    const RT = TUNING.combat.domeRingTime, RS = TUNING.combat.domeRingSize;
    for (const r of this.ringPool) {
      if (r.life <= 0) continue;
      r.life -= realDt;
      if (r.life <= 0) continue;
      const k = r.life / RT;
      this.dir.set(r.nx, r.ny, r.nz);
      this.q.setFromUnitVectors(this.zAxis, this.dir);
      const sc = RS * (1.4 - 0.4 * k);
      this.m.compose(this.p.set(r.x, r.y, r.z), this.q, this.s.set(sc, sc, sc));
      this.rings.setMatrixAt(n, this.m);
      this.rings.setColorAt(n, this.c.copy(this.cRing).multiplyScalar(k));
      n++;
    }
    this.rings.count = n;
    // Hochladen nur, wenn sich etwas ändern kann; leere Pools nicht zeichnen
    for (const im of this.all) {
      const last = this.lastCount.get(im) ?? -1;
      im.visible = im.count > 0;
      if (im.count > 0 || last !== 0) {
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
      this.lastCount.set(im, im.count);
    }
  }

  /** Alles ausblenden (Niederlage). */
  clearParticles() { for (const p of this.particles) p.life = 0; for (const r of this.ringPool) r.life = 0; }
}
