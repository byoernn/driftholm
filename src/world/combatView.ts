import * as THREE from 'three/webgpu';
import { float, normalView, positionViewDirection, pow, vec3 } from 'three/tsl';
import { TUNING } from '../config/tuning';
import { DEG } from '../core/math';
import type { CombatSim } from '../systems/combat';
import { PartList } from './buildingModels';
import { artHooks } from '../art/hooks';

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
/** M9 12.4 Aschesegler (Einfach-Fassung): breite Fächerschwinge (7 m) aus türkiser Segelhaut, kurzer Kielrumpf, Fächerschwanz */
const SKIN = '#3f8f92', SKIN_D = '#2b5f68';
function soarerGeo() {
  const p = new PartList();
  // Q7 Lesbarkeit: dickerer Rumpf und Rückenfinne (Seitenprofil statt Strich)
  p.add(new THREE.OctahedronGeometry(1, 0), SLATE, [0, 0, 0], [0, 0, 0], [1.6, 0.45, 0.42]);
  p.add(new THREE.OctahedronGeometry(1, 0), SKIN_D, [-0.5, 0.45, 0], [0, 0, 0], [0.9, 0.6, 0.05]);
  for (const s of [-1, 1]) {
    p.add(new THREE.OctahedronGeometry(1, 0), SKIN, [-0.4, 0.25, s * 1.8], [0, s * 0.3, s * 0.12], [1.1, 0.05, 1.8]);
    p.rod([0.3, 0.1, s * 0.2], [-0.75, 0.55, s * 3.5], 0.06, SLATE_L, 4);
    p.rod([-0.3, 0.05, s * 0.2], [-1.25, 0.32, s * 2.3], 0.05, SLATE_L, 4);
  }
  p.add(new THREE.OctahedronGeometry(1, 0), SKIN_D, [-1.9, 0.08, 0], [0, 0, 0], [0.7, 0.04, 0.6]);
  p.add(new THREE.OctahedronGeometry(1, 0), SLATE, [-0.1, -0.33, 0], [0, 0, 0], [0.55, 0.12, 0.12]);
  return p.merge();
}
function soarerGlowGeo() {
  const p = new PartList();
  p.add(new THREE.OctahedronGeometry(0.2, 0), W, [1.58, 0.02, 0]);
  for (const s of [-1, 1]) {
    p.rod([0.35, 0.14, s * 0.3], [-0.72, 0.6, s * 3.4], 0.075, W, 3);
    // Q7: Leuchtnaht an der Rumpfflanke (Instanzfarbe)
    p.rod([0.95, 0.08, s * 0.3], [-0.9, 0.1, s * 0.36], 0.06, W, 3);
  }
  p.rod([0.4, 0.45, 0], [-0.5, 1.07, 0], 0.05, W, 3);
  p.rod([-0.5, 1.07, 0], [-1.35, 0.5, 0], 0.045, W, 3);
  p.add(new THREE.OctahedronGeometry(0.12, 0), '#ffb35c', [-0.6, -0.42, 0]);
  return p.merge();
}
function boltGeo() {
  const p = new PartList();
  p.add(new THREE.OctahedronGeometry(1, 0), GLOW, [0, 0, 0], [0, 0, 0], [0.45, 0.14, 0.14]);
  p.add(new THREE.BoxGeometry(1.4, 0.05, 0.05), '#2fa89c', [-0.9, 0, 0]);
  return p.merge();
}
/** M8 Runde 11: unregelmäßiger Brocken (Ikosaeder mit fester Verformung je Ecke) für Trümmer und Rauch im neuen Stil */
function chunkGeo() {
  const g = new THREE.IcosahedronGeometry(0.3, 0);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const h = Math.sin(Math.round(P.getX(i) * 50) * 12.9898 + Math.round(P.getY(i) * 50) * 78.233 + Math.round(P.getZ(i) * 50) * 37.719) * 43758.5453;
    const f = 0.7 + 0.6 * (h - Math.floor(h));
    P.setXYZ(i, P.getX(i) * f, P.getY(i) * f * 0.8, P.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

/** M8 Runde 11: Glut-Brocken – zur Kamera gewandte Flächen heller (Kern), Ränder dunkler: Feuerball statt flacher Dreiecke */
function hotChunkMaterial() {
  const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  const ndv = normalView.dot(positionViewDirection).abs();
  m.colorNode = vec3(1, 1, 1).mul(pow(ndv, float(1.4)).mul(0.75).add(0.4));
  return m;
}

function bombGeo() {
  const p = new PartList();
  p.add(new THREE.IcosahedronGeometry(0.55, 0), '#262b36');
  p.add(new THREE.TorusGeometry(0.5, 0.07, 4, 10), GLOW, [0, 0, 0], [Math.PI / 2, 0, 0]);
  p.add(new THREE.ConeGeometry(0.3, 0.5, 4), SLATE_L, [0, 0.65, 0]);
  return p.merge();
}

/** pri: Verfall-Reihenfolge bei vollem Budget (0 Rauch, 1 Funken, 2 Feuer/Trümmer); grow: Rauch wächst statt zu schrumpfen */
interface Particle { life: number; max: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; g: number; r: number; gr: number; b: number; spin: number; pri: number; grow: boolean; hot: boolean; /** Runde 17 (?art=neu): −1 klassisch, 0–3 Bildtafel-Zelle (Rauch, Flamme, Funke, Staub), 4 Brocken, 5 Kristallsplitter */ cell: number }
export type BurstKind = 'fire' | 'cold' | 'wood' | 'spark' | 'warm' | 'smoke' | 'brass' | 'plume' | 'debris' | 'dust' | 'hitTurret' | 'hitGlider' | 'coldSpark';
/** Gepoolte Kurzzeit-Effekte (Ringe, Blitze, Sechseck-Raster, Scherben): Lage, Normale/Geschwindigkeit, Farbe */
interface Fx { life: number; time: number; size: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; r: number; g: number; b: number; spin: number }
const newFx = (): Fx => ({ life: 0, time: 1, size: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, r: 1, g: 1, b: 1, spin: 0 });
/** freien Platz im Pool holen, sonst den ältesten (kürzeste Restzeit) ersetzen */
function takeFx(pool: Fx[]): Fx {
  let r = pool[0];
  for (const q of pool) { if (q.life <= 0) return q; if (q.life < r.life) r = q; }
  return r;
}
const FX = TUNING.feedback.fx;

export class CombatView {
  readonly group = new THREE.Group();
  private swarmers: THREE.InstancedMesh;
  private swarmerGlow: THREE.InstancedMesh;
  private bombers: THREE.InstancedMesh;
  private bomberGlow: THREE.InstancedMesh;
  /** M9 7.2: Aschesegler (Körper + Leuchtteile) */
  private soarers: THREE.InstancedMesh;
  private soarerGlow: THREE.InstancedMesh;
  private bolts: THREE.InstancedMesh;
  private bombs: THREE.InstancedMesh;
  private shots: THREE.InstancedMesh;
  /** M4 5: Hagel-Geschosse (kleine Messingkugeln) */
  private hail: THREE.InstancedMesh;
  private parts: THREE.InstancedMesh;
  /** QA M6 F4: Feuerball-Partikel ohne Tonemapping (Orange bleibt Orange) */
  private hotParts: THREE.InstancedMesh;
  private streaks: THREE.InstancedMesh;
  /** Kuppel-Durchtritte (M3 5.3): warme Ringe, gepoolt, ein Draw-Call */
  private rings: THREE.InstancedMesh;
  private ringPool: Fx[] = [];
  /** M6 12.3: Explosions-Blitz, Sechseck-Raster der Kuppel, Kuppel-Scherben, Bomben-Bodenkreis (je ein Draw-Call) */
  private flashes: THREE.InstancedMesh;
  /** QA M6 F4: deckender Feuerkern (normal gemischt) – hebt sich auch vor hellem Himmel ab, wo additives Licht kaum Kontrast gibt */
  private flashCores: THREE.InstancedMesh;
  private flashCoreMat: THREE.MeshBasicMaterial;
  private cCore = new THREE.Color(FX.flash.coreColor);
  private cCoreEnd = new THREE.Color(FX.flash.coreColorEnd);
  private flashPool: Fx[] = [];
  private hexes: THREE.InstancedMesh;
  private hexPool: Fx[] = [];
  private shards: THREE.InstancedMesh;
  private shardPool: Fx[] = [];
  private warns: THREE.InstancedMesh;
  /** M9 4.4: heller Kreiderand um den Bombenkreis im Glutriff (Signalrot geht auf glutbeleuchtetem Boden sonst unter) */
  private chalk: THREE.InstancedMesh;
  private chalkOn = false;
  private cWarn = new THREE.Color(FX.bombWarn.color);
  private cWarnHi = new THREE.Color(FX.bombWarn.bright);
  private cHex = new THREE.Color(FX.shieldHex.color);
  private cShard = new THREE.Color(FX.shards.color);
  private cFlash = new THREE.Color(FX.flash.color);
  private cHit = new THREE.Color(FX.hitFlashColor);
  private cBuild = new THREE.Color(FX.buildDone.color);
  private cam = new THREE.Vector3();
  private camQ = new THREE.Quaternion();
  private warnAt = new THREE.Vector3();
  /** Effektdichte (Grafik): Faktor auf Partikelzahl je Ausbruch und Budget */
  fx = 1;
  /** „Blitze dämpfen“: Explosions-Blitz und Kuppel-Raster höchstens dieser Anteil */
  flashMax = 1;
  /** Debug: hellster gezeichneter Blitz seit dem letzten Lesen, Bodenkreise im letzten Bild, verdrängte Partikel */
  flashPeak = 0;
  warnCount = 0;
  culled = 0;
  private active = 0;
  private zAxis = new THREE.Vector3(0, 0, 1);
  private cRing = new THREE.Color('#ffc870');
  private lastCount = new Map<THREE.InstancedMesh, number>();
  private particles: Particle[] = [];
  /** Runde 17: Effekt-Bausatz des neuen Stils (null = klassisch), Instanz-Attribute der Bildtafeln und Brocken */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private fxa: any = null;
  private pfx: THREE.InstancedBufferAttribute | null = null;
  private ck: THREE.InstancedBufferAttribute | null = null;
  private camR = new THREE.Vector3();
  private camU = new THREE.Vector3();
  private maxParticles: number;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YZX');
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private cGlow = new THREE.Color(GLOW);
  private cDim = new THREE.Color('#2a8a82');
  /** Leuchtfarbe der Bomber (alt = cGlow) */
  private cGlowB = new THREE.Color(GLOW);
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
  get particleCount() { return this.active; }
  /** Budget = Obergrenze × Effektdichte */
  get budget() { return Math.max(1, Math.round(this.maxParticles * this.fx)); }
  /** Debug-Zustand der Effekt-Pools */
  fxState() {
    const live = (p: Fx[]) => { let n = 0; for (const q of p) if (q.life > 0) n++; return n; };
    const peak = this.flashPeak; this.flashPeak = 0;
    const byPri = [0, 0, 0];
    for (const p of this.particles) if (p.life > 0) byPri[p.pri]++;
    return { density: this.fx, budget: this.budget, particles: this.active, drawn: this.parts.count + this.hotParts.count, byPri, culled: this.culled, flashMax: this.flashMax, flashPeak: peak,
      flashes: live(this.flashPool), hexes: live(this.hexPool), shards: live(this.shardPool), rings: live(this.ringPool), warnings: this.warnCount,
      warnAt: this.warnCount > 0 ? { x: this.warnAt.x, y: this.warnAt.y, z: this.warnAt.z } : null,
      ringAt: this.ringPool.filter((r) => r.life > 0).map((r) => ({ x: r.x, y: r.y, z: r.z })) };
  }

  private enemyMat!: THREE.MeshStandardMaterial;
  private rimOn = -1;
  private readonly rimColor = new THREE.Color('#5fd8d2');
  private readonly rimOff = new THREE.Color(0, 0, 0);
  private artRim: ((c: THREE.Color, k: number) => void) | null = null;
  private artRimLevel: (() => number) | null = null;
  /** M9 8.2: weitere Gegner-Rümpfe mit demselben Material (Krampen, ClampView) – zählen für den Sturm-Glanz als Rumpf */
  readonly extraHulls: THREE.Object3D[] = [];
  /** Debug/Tests: wirksamer Sturm-Glanz der Gegner-Rümpfe (Summe RGB × Stärke) und das Material, das die Rümpfe zeichnet */
  stormRimInfo() {
    const e = this.enemyMat.emissive;
    return { level: this.artRimLevel ? this.artRimLevel() : (e.r + e.g + e.b) * this.enemyMat.emissiveIntensity, material: this.swarmers.material as THREE.Material, hulls: [this.swarmers, this.bombers, this.soarers, ...this.extraHulls] as THREE.Object3D[] };
  }
  /**
   * M7 4.4: Lesbarkeit im Sturm – Feind-Rümpfe bekommen ab Stufe 1 einen kalt-türkisen Glanz (storm.enemyRim), damit sie sich
   * gegen den Schiefer-Nebel abheben. Nur Materialparameter (keine Allokation, kein zusätzlicher Draw Call).
   */
  /** M9 4.4: Kreiderand am Bombenkreis (Glutriff) */
  setChalk(on: boolean) { this.chalkOn = on; }
  get chalkShown(): number { return this.chalk.count; }
  setStormRim(on: boolean) {
    const v = on ? 1 : 0;
    if (v === this.rimOn) return;
    this.rimOn = v;
    // ?art=neu zeichnet mit eigenem Gegner-Material (Emissive als Knoten) – dort wirkt der Glanz über dessen Uniform
    if (this.artRim) { this.artRim(this.rimColor, on ? TUNING.storm.enemyRim : 0); return; }
    this.enemyMat.emissive.copy(on ? this.rimColor : this.rimOff);
    this.enemyMat.emissiveIntensity = on ? TUNING.storm.enemyRim : 1;
  }

  constructor(scene: THREE.Scene, touch: boolean) {
    const C = TUNING.combat;
    this.maxParticles = touch ? C.maxParticlesTouch : C.maxParticles;
    const std = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.45 });
    this.enemyMat = std;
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
    // M8 ?art=neu: Gegner aus dem Bausatz (gleiche Instanzen, gleiche Leucht-/Trefferlogik, Akzentfarben je Typ)
    const art = artHooks.enemies?.();
    if (art) {
      this.artRim = art.setStormRim ?? null;
      this.artRimLevel = art.stormRimLevel ?? null;
      this.cGlow.set(art.accent.swarmer);
      this.cGlowB.set(art.accent.bomber);
      this.cDim.set(art.accent.bomberDim);
    } else this.cGlowB.copy(this.cGlow);
    this.swarmers = mk(art?.swarmer.body ?? swarmerGeo(), art?.material ?? std, C.maxEnemies);
    this.swarmerGlow = mk(art?.swarmer.glow ?? swarmerGlowGeo(), glow, C.maxEnemies);
    this.bombers = mk(art?.bomber.body ?? bomberGeo(), art?.material ?? std, C.maxEnemies);
    this.bomberGlow = mk(art?.bomber.glow ?? bomberGlowGeo(), glow, C.maxEnemies);
    if (art) this.swarmers.castShadow = true;
    this.soarers = mk(art?.soarer?.body ?? soarerGeo(), art?.soarer?.material ?? art?.material ?? std, C.maxEnemies);
    this.soarerGlow = mk(art?.soarer?.glow ?? soarerGlowGeo(), glow, C.maxEnemies);
    this.soarers.castShadow = true;
    this.bolts = mk(boltGeo(), glowFlat, C.maxEnemyShots);
    // M8 Runde 11 (?art=neu): Bombe beleuchtet aus dem Bausatz, Trümmer/Rauch als unregelmäßige, beleuchtete Brocken
    this.bombs = mk(art?.bomb ?? bombGeo(), art?.bomb ? art.bombMaterial ?? art.material : new THREE.MeshBasicMaterial({ vertexColors: true }), C.maxBombs);
    // Runde 17 (?art=neu): Effekte ohne flache Grundformen – Leuchtspur statt Quader/Ikosaeder, Partikel als weiche Bildtafeln
    //   (ein Atlas, eine Zeichnung), feste Brocken und Kristallsplitter in der zweiten Zeichnung (gleiche Anzahl Zeichnungen)
    const fxa = artHooks.fx?.();
    this.fxa = fxa ?? null;
    if (fxa) {
      this.bolts.geometry = fxa.tracerGeometry(1.8, 0.5, 0.22);
      this.bolts.material = fxa.tracerMaterial(art?.accent.swarmer ?? '#5ef0e0');
    }
    this.shots = mk(fxa ? fxa.tracerGeometry(2.8, 0.5, 0.16) : new THREE.BoxGeometry(2.4, 0.12, 0.12), fxa ? fxa.tracerMaterial('#ffd27a') : new THREE.MeshBasicMaterial({ color: '#ffe08a' }), C.maxPlayerShots);
    this.hail = mk(fxa ? fxa.tracerGeometry(1.6, 0.35, 0.3) : new THREE.IcosahedronGeometry(0.28, 0), fxa ? fxa.tracerMaterial('#ffb24a') : new THREE.MeshBasicMaterial({ color: '#ffc861' }), C.hail.maxShells);
    const partGeo = new THREE.TetrahedronGeometry(0.35, 0);
    if (fxa) {
      const sp = fxa.particleSprites(this.maxParticles), ch = fxa.chunkPieces(this.maxParticles);
      this.parts = mk(sp.geometry, sp.material, this.maxParticles);
      this.hotParts = mk(ch.geometry, ch.material, this.maxParticles);
      this.parts.geometry.setAttribute('pfx', sp.attr);
      this.hotParts.geometry.setAttribute('ck', ch.attr);
      this.pfx = sp.attr; this.ck = ch.attr;
      this.hotParts.castShadow = false;
    } else {
      this.parts = mk(art ? chunkGeo() : partGeo, art ? new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.9, metalness: 0 }) : new THREE.MeshBasicMaterial({ color: '#ffffff' }), this.maxParticles);
      this.hotParts = mk(art ? chunkGeo() : partGeo, art ? hotChunkMaterial() : new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), this.maxParticles);
    }
    // Farben je Instanz (Treffer-Aufblitzen, Bombenschacht, Partikel)
    for (const im of [this.swarmerGlow, this.bomberGlow, this.soarerGlow, this.parts, this.hotParts]) {
      for (let i = 0; i < im.instanceMatrix.count; i++) im.setColorAt(i, im === this.bomberGlow ? this.cGlowB : this.cGlow);
    }
    this.bombers.castShadow = true;
    for (let i = 0; i < this.maxParticles; i++) this.particles.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, g: 9, r: 1, gr: 1, b: 1, spin: 0, pri: 2, grow: false, hot: false, cell: -1 });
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
    for (let i = 0; i < C.domeRings; i++) { this.rings.setColorAt(i, this.cRing); this.ringPool.push(newFx()); }
    // M6 12.3: additive Effekte (Farbe je Instanz = Helligkeit), Bodenkreise normal gemischt (Signalrot muss auf Gras rot bleiben)
    const add = () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    // Blitz: zur Kamera gedrehte Scheibe mit weichem Rand (prozedurale 32²-Textur, Deckkraft (1 − r)^edge nach außen)
    const N = 32, tex = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      const dx = (i % N) / (N - 1) * 2 - 1, dy = Math.floor(i / N) / (N - 1) * 2 - 1, a = Math.max(0, 1 - Math.hypot(dx, dy));
      tex[i * 4] = tex[i * 4 + 1] = tex[i * 4 + 2] = 255; tex[i * 4 + 3] = Math.round(255 * Math.pow(a, FX.flash.edge));
    }
    const ft = new THREE.DataTexture(tex, N, N);
    ft.needsUpdate = true;
    // QA M6 F4: ohne Tonemapping – sonst entsättigt ACES das Orange auf hellem Himmel zu Creme
    const fm = add(); fm.fog = false; fm.map = ft; fm.toneMapped = false;
    this.flashes = mk(new THREE.PlaneGeometry(2, 2), fm, FX.flash.pool);
    // Kern-Textur: volle Scheibe mit weichem Rand (Deckkraft 1 bis 1 − coreSoft, dann linear auf 0) – kein blasser Verlauf
    const ct = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      const dx = (i % N) / (N - 1) * 2 - 1, dy = Math.floor(i / N) / (N - 1) * 2 - 1;
      ct[i * 4] = ct[i * 4 + 1] = ct[i * 4 + 2] = 255; ct[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (1 - Math.hypot(dx, dy)) / FX.flash.coreSoft)));
    }
    const ctx = new THREE.DataTexture(ct, N, N);
    ctx.needsUpdate = true;
    this.flashCoreMat = new THREE.MeshBasicMaterial({ color: '#ffffff', map: ctx, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, opacity: FX.flash.coreOpacity });
    this.flashCores = mk(new THREE.PlaneGeometry(2, 2), this.flashCoreMat, FX.flash.pool);
    this.flashCores.renderOrder = 1;
    for (let i = 0; i < FX.flash.pool; i++) this.flashCores.setColorAt(i, this.cCore);
    const hex = new PartList();
    for (let k = -1; k < 6; k++) {
      const a = (k + 0.5) * Math.PI / 3, d = k < 0 ? 0 : 0.866;
      hex.add(new THREE.RingGeometry(0.4, 0.5, 6), '#ffffff', [Math.cos(a) * d, Math.sin(a) * d, 0]);
    }
    this.hexes = mk(hex.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), FX.shieldHex.pool);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.5, -0.4, 0, 0.05, 0.5, 0], 3));
    // Runde 17 (?art=neu): Kuppelscherben als glänzende, dünne Glassplitter statt flacher Dreiecke
    this.shards = this.fxa ? mk(this.fxa.shardGeometry(), this.fxa.crystalMaterial('#ffd9a0', 0.9), FX.shards.pool) : mk(tri, add(), FX.shards.pool);
    const wg = new THREE.RingGeometry(0.8, 1, 32);
    wg.rotateX(-Math.PI / 2);
    // ohne Nebel: das Signalrot bleibt auch in der Ferne rot
    this.warns = mk(wg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: FX.bombWarn.opacity, depthWrite: false, side: THREE.DoubleSide, fog: false }), C.maxBombs * 2);
    this.warns.renderOrder = 2;
    const cg = new THREE.RingGeometry(0.955, 1, 40);
    cg.rotateX(-Math.PI / 2);
    this.chalk = mk(cg, new THREE.MeshBasicMaterial({ color: '#f4ecd8', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, fog: false }), C.maxBombs);
    this.chalk.renderOrder = 2;
    this.chalk.name = 'combat:chalk';
    for (const [im, pool, n] of [[this.flashes, this.flashPool, FX.flash.pool], [this.hexes, this.hexPool, FX.shieldHex.pool], [this.shards, this.shardPool, FX.shards.pool]] as const) {
      for (let i = 0; i < n; i++) { im.setColorAt(i, this.cWhite); pool.push(newFx()); }
    }
    for (let i = 0; i < C.maxBombs * 2; i++) this.warns.setColorAt(i, this.cWarn);
    this.all = [this.swarmers, this.swarmerGlow, this.bombers, this.bomberGlow, this.soarers, this.soarerGlow, this.bolts, this.bombs, this.shots, this.hail, this.parts, this.hotParts, this.streaks, this.rings,
      this.flashes, this.flashCores, this.hexes, this.shards, this.warns, this.chalk];
    scene.add(this.group);
  }

  /** Körpermaterial der Gegner (M9: Krampen im neuen Stil teilen es) */
  get bodyMaterial(): THREE.Material { return this.soarers.material as THREE.Material; }

  /** Vorwarnung: Lichtstreifen in diesen Richtungen (Grad, Polarwinkel), leer = aus. */
  setWarning(dirs: readonly number[]) {
    this.streakDirs.length = 0;
    for (const d of dirs) if (!this.streakDirs.includes(d)) this.streakDirs.push(d);
  }

  /** Kuppel-Durchtritt: Ring an (x, y, z), Ebene senkrecht zur Normalen (nx, ny, nz); voller Pool → ältester wird ersetzt. */
  domeRing(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    this.ring(x, y, z, nx, ny, nz, TUNING.combat.domeRingTime, TUNING.combat.domeRingSize, this.cRing);
  }

  /** warmer Ring (Kuppel-Auftreffstelle, Bau fertig): time s, Durchmesser-Faktor size, Farbe */
  ring(x: number, y: number, z: number, nx: number, ny: number, nz: number, time: number, size: number, col: THREE.Color) {
    const r = takeFx(this.ringPool);
    const l = Math.hypot(nx, ny, nz) || 1;
    r.life = r.time = time; r.size = size; r.x = x; r.y = y; r.z = z; r.nx = nx / l; r.ny = ny / l; r.nz = nz / l;
    r.r = col.r; r.g = col.g; r.b = col.b;
  }

  /** Bau fertig: Messing-Ring am Boden des Sockels */
  buildRing(x: number, y: number, z: number) {
    this.ring(x, y, z, 0, 1, 0, FX.buildDone.ringTime, FX.buildDone.ringSize, this.cBuild);
  }

  /** Explosion Schicht 1: kurzer Lichtblitz (Kugel, Durchmesser size m) */
  flash(x: number, y: number, z: number, size: number) {
    const f = takeFx(this.flashPool);
    f.life = f.time = FX.flash.time; f.size = size; f.x = x; f.y = y; f.z = z;
  }

  /** Schild: Sechseck-Raster flackert an der Auftreffstelle (Normale nx, ny, nz) */
  shieldHit(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    const h = takeFx(this.hexPool);
    const l = Math.hypot(nx, ny, nz) || 1;
    h.life = h.time = FX.shieldHex.time; h.size = FX.shieldHex.size; h.x = x; h.y = y; h.z = z; h.nx = nx / l; h.ny = ny / l; h.nz = nz / l;
    h.spin = Math.random() * Math.PI;
  }

  /** „Kuppel fällt“: Kuppel (Mitte cx, cy, cz; Radien R, Ry) zerfällt in Scherben, die nach außen fallen und verblassen */
  domeShatter(cx: number, cy: number, cz: number, R: number, Ry: number) {
    const S = FX.shards;
    for (let i = 0; i < S.n; i++) {
      const f = takeFx(this.shardPool);
      const a = (i / S.n) * Math.PI * 2 + Math.random() * 0.4, el = 0.15 + Math.random() * 1.2;
      const ux = Math.cos(a) * Math.cos(el), uy = Math.sin(el), uz = Math.sin(a) * Math.cos(el);
      f.x = cx + ux * R; f.y = cy + uy * Ry; f.z = cz + uz * R;
      const v = S.speed * (0.6 + Math.random() * 0.6);
      f.nx = ux * v; f.ny = uy * v * 0.5; f.nz = uz * v;
      f.life = f.time = S.time * (0.8 + Math.random() * 0.4); f.size = S.size * (0.7 + Math.random() * 0.6); f.spin = Math.random() * 6;
    }
  }

  /** freien Partikel-Platz holen; bei vollem Budget einen niedriger eingestuften (kürzeste Restzeit) verdrängen, sonst null */
  private slot(pri: number): Particle | null {
    if (this.active < this.budget) {
      for (const p of this.particles) if (p.life <= 0) { this.active++; return p; }
    }
    let v: Particle | null = null;
    for (const p of this.particles) {
      if (p.life <= 0 || p.pri >= pri) continue;
      if (!v || p.pri < v.pri || (p.pri === v.pri && p.life < v.life)) v = p;
    }
    if (v) this.culled++;
    return v;
  }

  /** Partikel-Ausbruch: Anzahl × Effektdichte; bei vollem Budget verfallen zuerst Rauch, dann Funken. */
  burst(kind: BurstKind, x: number, y: number, z: number, count: number, speed = 8) {
    const n = Math.max(1, Math.round(count * this.fx));
    const pri = kind === 'smoke' || kind === 'plume' || kind === 'dust' ? 0 : kind === 'spark' || kind === 'warm' || kind === 'brass' || kind === 'hitTurret' || kind === 'hitGlider' || kind === 'coldSpark' ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const p = this.slot(pri);
      if (!p) break;
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, v = speed * (0.4 + Math.random() * 0.8);
      const k = Math.sqrt(1 - u * u);
      p.x = x; p.y = y; p.z = z;
      p.vx = Math.cos(a) * k * v; p.vy = u * v * 0.8 + speed * 0.25; p.vz = Math.sin(a) * k * v;
      p.max = p.life = TUNING.combat.particleLife * (0.6 + Math.random() * 0.6);
      p.spin = Math.random() * 6;
      p.g = 9; p.pri = pri; p.grow = false; p.hot = kind === 'fire';
      switch (kind) {
        case 'fire': { const t = Math.random(), F = FX.fire; p.r = F.color[0] + F.colorVar[0] * t; p.gr = F.color[1] + F.colorVar[1] * t; p.b = F.color[2] + F.colorVar[2] * t; p.size = FX.fire.size[0] + Math.random() * FX.fire.size[1]; break; }
        case 'cold': p.r = 0.37; p.gr = 0.94; p.b = 0.88; p.size = 0.5 + Math.random() * 0.6; break;
        case 'wood': p.r = 0.48; p.gr = 0.33; p.b = 0.2; p.size = 0.7; p.g = 14; break;
        case 'spark': p.r = 1; p.gr = 0.95; p.b = 0.75; p.size = 0.3; p.max = p.life = 0.25 + Math.random() * 0.2; break;
        case 'hitTurret': case 'hitGlider': case 'coldSpark': {
          const c = kind === 'hitTurret' ? FX.sparkTurret : kind === 'hitGlider' ? FX.sparkGlider : FX.sparkCold;
          p.r = c[0]; p.gr = c[1]; p.b = c[2]; p.size = 0.3; p.max = p.life = 0.25 + Math.random() * 0.2; break;
        }
        case 'warm': p.r = 1; p.gr = 0.86; p.b = 0.55; p.size = 0.35; p.g = 0; p.max = p.life = 0.3; break;
        // M4 5.4: warmer Funkenregen (Messing/Glut) – freundlich, nicht die kalte Gegnerfarbe
        case 'brass': { const t = Math.random(); p.r = 1; p.gr = 0.62 + 0.3 * t; p.b = 0.22 + 0.2 * t; p.size = 0.35 + Math.random() * 0.3; p.g = 6; p.max = p.life = 0.45 + Math.random() * 0.35; break; }
        case 'smoke': p.r = 0.3; p.gr = 0.28; p.b = 0.27; p.size = 0.8 + Math.random() * 0.5; p.g = -1.5; p.max = p.life = 0.8 + Math.random() * 0.4; break;
        // M6 12.3: langsamer grauer Rauch (steigt, wächst), kalt-schiefe Trümmer, Erdstaub beim Baubeginn
        case 'plume': {
          const S = FX.smoke, t = Math.random() * 0.08;
          p.r = S.color[0] + t; p.gr = S.color[1] + t; p.b = S.color[2] + t; p.size = S.size * (0.7 + Math.random() * 0.6);
          p.vy = S.rise * (0.7 + Math.random() * 0.6); p.g = 0; p.grow = true; p.max = p.life = S.life * (0.8 + Math.random() * 0.4); break;
        }
        case 'debris': { const c = Math.random() < 0.5 ? FX.debris.colorA : FX.debris.colorB; p.r = c[0]; p.gr = c[1]; p.b = c[2]; p.size = 0.5 + Math.random() * 0.4; p.g = 14; break; }
        case 'dust': { const t = Math.random(), D = FX.buildDust; p.r = D.color[0] + D.colorVar[0] * t; p.gr = D.color[1] + D.colorVar[1] * t; p.b = D.color[2] + D.colorVar[2] * t; p.size = FX.buildDust.size * (0.8 + Math.random() * 0.4); p.x += Math.cos(a) * FX.buildDust.spread; p.z += Math.sin(a) * FX.buildDust.spread; p.vy = Math.abs(p.vy) * 0.4; p.g = 2; p.grow = true; p.max = p.life = 0.7 + Math.random() * 0.3; break; }
      }
      if (this.fxa) {
        p.cell = kind === 'smoke' || kind === 'plume' ? 0 : kind === 'fire' ? 1 : kind === 'dust' ? 3 : kind === 'wood' || kind === 'debris' ? 4 : kind === 'cold' ? 5 : 2;
        p.hot = p.cell >= 4;
        if (kind === 'smoke') p.grow = true;
      }
    }
  }

  /**
   * Runde 17: Partikel als zur Kamera gedrehte Bildtafel. Rauch/Staub wachsen und blenden weich ein und aus (gedreht je Ballen),
   * Flammen werden vom Gelb ins Rot kühler, Funken liegen als Strich in Flugrichtung (Bildschirmebene), Länge nach Tempo.
   */
  private artSprite(p: Particle, j: number, k: number) {
    const A = this.fxa.cfg;
    let sx: number, sy: number, roll: number, a: number, add: number, br = 1;
    if (p.cell === 2) {
      const vr = p.vx * this.camR.x + p.vy * this.camR.y + p.vz * this.camR.z, vu = p.vx * this.camU.x + p.vy * this.camU.y + p.vz * this.camU.z;
      roll = Math.atan2(vu, vr);
      sx = p.size * (A.sparkLen[0] + A.sparkLen[1] * Math.hypot(vr, vu)); sy = p.size * A.sparkWidth;
      a = Math.min(1, k * 2.5); add = 1; br = A.sparkGain;
    } else if (p.cell === 1) {
      roll = p.spin + (1 - k) * 1.2;
      sx = sy = p.size * A.fireScale * (0.55 + 0.45 * Math.sqrt(k));
      a = Math.pow(k, 0.6); add = A.fireAdd; br = A.fireGain;
    } else {
      const g = p.grow ? FX.smoke.grow[0] + FX.smoke.grow[1] * (1 - k) : 0.7 + 0.8 * (1 - k);
      roll = p.spin + (1 - k) * (p.spin > 3 ? 0.6 : -0.6);
      sx = sy = p.size * g * A.smokeScale;
      a = A.smokeAlpha * Math.min(1, (1 - k) * 8) * Math.min(1, k * 2.2); add = 0;
    }
    this.q2.setFromAxisAngle(this.zAxis, roll);
    this.q.copy(this.camQ).multiply(this.q2);
    this.m.compose(this.p.set(p.x, p.y, p.z), this.q, this.s.set(sx, sy, 1));
    this.parts.setMatrixAt(j, this.m);
    // Flamme kühlt ab: Grün/Blau nehmen mit der Restzeit ab
    if (p.cell === 1) this.c.setRGB(p.r * br, p.gr * br * (0.35 + 0.65 * k), p.b * br * k);
    else this.c.setRGB(p.r * br, p.gr * br, p.b * br);
    this.parts.setColorAt(j, this.c);
    this.pfx!.setXYZ(j, p.cell, a, add);
  }

  /** Runde 17: fester Brocken (Holz/Trümmer, matt) oder Kristallsplitter (glänzend) – bleibt voll groß, schrumpft erst am Ende */
  private artChunk(p: Particle, j: number, k: number) {
    const sc = Math.max(0.05, p.size * Math.min(1, k * 3) * (p.cell === 5 ? this.fxa.cfg.crystalScale : 1));
    this.place(this.hotParts, j, p.x, p.y, p.z, p.spin * (1 - k) * 4, p.spin * (1 - k) * 3, p.spin, sc);
    this.hotParts.setColorAt(j, this.c.setRGB(p.r, p.gr, p.b));
    this.ck!.setX(j, p.cell === 5 ? 1 : 0);
  }

  private place(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, scale = 1) {
    this.e.set(roll, -yaw, pitch, 'YZX');
    this.q.setFromEuler(this.e);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(scale, scale, scale));
    im.setMatrixAt(i, this.m);
  }

  /** wie place, mit Querskala (z) – Segler legen im Sturz die Schwinge an */
  private placeS(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, sz: number) {
    this.e.set(roll, -yaw, pitch, 'YZX');
    this.q.setFromEuler(this.e);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(1, 1, sz));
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

  /** Abgleich mit der Kampf-Simulation; simDt für Partikel, realDt für Leuchten; cam = Kamera (Nah-Ausblenden). */
  sync(c: CombatSim, simDt: number, realDt: number, cam: THREE.Object3D) {
    this.time += realDt;
    this.cam.copy(cam.position);
    this.camQ.copy(cam.quaternion);
    // M6 12.3: nur die ersten FX.hitFlash s eines Treffers leuchten türkis-weiß
    const hitOn = TUNING.enemies.hitFlash - FX.hitFlash;
    let ns = 0, nb = 0, ng = 0;
    for (const e of c.enemies) {
      // M7 8: Teile des Sturmträgers zeichnet carrierView
      // M9 8.2: Krampen zeichnet clampView
      if (!e.alive || e.type === 'carrier' || e.type === 'clamp' || e.type === 'forge') continue;
      if (e.type === 'soarer') {
        // M9 7.2: Kreisen = Schräglage zur Kreismitte; Sturz = Schwinge angelegt (Pfeilform, quer × 0,3); Taumeln = Rollen
        const dive = e.state === 'dive';
        const bank = e.tumble > 0 ? e.age * 9 : e.state === 'circle' ? -(0.45 + 0.08 * Math.sin(e.age * 1.1 + e.id)) * e.orbitDir : Math.sin(e.age * 1.3 + e.id) * 0.12;
        this.placeS(this.soarers, ng, e.x, e.y, e.z, e.yaw, e.facingPitch, bank, dive ? 0.3 : 1);
        this.placeS(this.soarerGlow, ng, e.x, e.y, e.z, e.yaw, e.facingPitch, bank, dive ? 0.3 : 1);
        this.soarerGlow.setColorAt(ng, e.flash > hitOn ? this.cHit : this.cGlow);
        ng++;
      } else if (e.type === 'swarmer') {
        const bank = Math.sin(e.age * 3 + e.id) * 0.25;
        this.place(this.swarmers, ns, e.x, e.y, e.z, e.facingYaw, e.facingPitch, bank);
        this.place(this.swarmerGlow, ns, e.x, e.y, e.z, e.facingYaw, e.facingPitch, bank);
        this.swarmerGlow.setColorAt(ns, e.flash > hitOn ? this.cHit : this.cGlow);
        ns++;
      } else {
        // langsames Pendeln
        const sway = Math.sin(e.age * 0.9 + e.id) * 4 * DEG;
        this.place(this.bombers, nb, e.x, e.y, e.z, e.yaw, sway * 0.5, sway);
        this.place(this.bomberGlow, nb, e.x, e.y, e.z, e.yaw, sway * 0.5, sway);
        this.bomberGlow.setColorAt(nb, e.flash > hitOn ? this.cHit : e.bayGlow > 0 ? this.cGlowB : this.cDim);
        nb++;
      }
    }
    this.swarmers.count = this.swarmerGlow.count = ns;
    this.bombers.count = this.bomberGlow.count = nb;
    this.soarers.count = this.soarerGlow.count = ng;
    let n = 0;
    for (const b of c.bolts) if (b.alive) this.placeDir(this.bolts, n++, b.x, b.y, b.z, b.vx, b.vy, b.vz);
    this.bolts.count = n;
    n = 0;
    for (const b of c.bombs) {
      if (!b.alive) continue;
      // Runde 18 (?art=neu): Schlackenbrocken als glühender Brocken (Brocken-Zeichnung, unten) mit Glut- und Rauchspur
      if (this.fxa && b.slag) {
        if (Math.random() < simDt * this.fxa.cfg.slagFire) this.burst('fire', b.x, b.y, b.z, 1, 1.2);
        if (Math.random() < simDt * this.fxa.cfg.slagSmoke) this.burst('smoke', b.x, b.y, b.z, 1, 0.8);
        continue;
      }
      this.place(this.bombs, n++, b.x, b.y, b.z, b.age * 2, 0, b.age * 3);
    }
    this.bombs.count = n;
    n = 0;
    for (const s of c.shots) if (s.alive) this.placeDir(this.shots, n++, s.x, s.y, s.z, s.vx, s.vy, s.vz);
    this.shots.count = n;
    n = 0;
    for (const h of c.hailShells) if (h.alive) { if (this.fxa) this.placeDir(this.hail, n++, h.x, h.y, h.z, h.vx, h.vy, h.vz); else this.place(this.hail, n++, h.x, h.y, h.z, 0, 0, 0); }
    this.hail.count = n;
    // Partikel (näher als nearCull an der Kamera: nicht zeichnen – verdecken sonst Fadenkreuz und Figur)
    n = 0;
    let nh = 0;
    const near2 = FX.nearCull * FX.nearCull;
    if (this.fxa) { this.camR.set(1, 0, 0).applyQuaternion(this.camQ); this.camU.set(0, 1, 0).applyQuaternion(this.camQ); }
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= simDt;
      if (p.life <= 0) { this.active--; continue; }
      p.vy -= p.g * simDt;
      if (p.grow) { const d = Math.exp(-FX.smoke.drag * simDt); p.vx *= d; p.vz *= d; }
      p.x += p.vx * simDt; p.y += p.vy * simDt; p.z += p.vz * simDt;
      if (this.cam.distanceToSquared(this.p.set(p.x, p.y, p.z)) < near2) continue;
      const k = p.life / p.max;
      const sc = p.grow ? p.size * (FX.smoke.grow[0] + FX.smoke.grow[1] * (1 - k)) * Math.min(1, k * 4) : p.size * k;
      if (this.fxa) { if (p.hot) this.artChunk(p, nh++, k); else this.artSprite(p, n++, k); continue; }
      const im = p.hot ? this.hotParts : this.parts, j = p.hot ? nh++ : n++;
      this.place(im, j, p.x, p.y, p.z, p.spin * k * 4, p.spin * k * 3, 0, Math.max(0.05, sc));
      im.setColorAt(j, this.c.setRGB(p.r, p.gr, p.b));
    }
    if (this.fxa) for (const b of c.bombs) {
      if (!b.alive || !b.slag || nh >= this.maxParticles) continue;
      this.place(this.hotParts, nh, b.x, b.y, b.z, b.age * 1.3, b.age * 0.9, b.age * 0.6, this.fxa.cfg.slagScale);
      this.hotParts.setColorAt(nh, this.c.setRGB(0.16, 0.13, 0.12));
      this.ck!.setX(nh++, 2);
    }
    this.parts.count = n;
    this.hotParts.count = nh;
    if (this.pfx && n > 0) this.pfx.needsUpdate = true;
    if (this.ck && nh > 0) this.ck.needsUpdate = true;
    this.syncFx(c, simDt, realDt);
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
    // Kuppel-/Bau-Ringe: wachsen und verblassen (additiv → Farbe gegen Schwarz)
    n = 0;
    for (const r of this.ringPool) {
      if (r.life <= 0) continue;
      r.life -= realDt;
      if (r.life <= 0) continue;
      const k = r.life / r.time;
      this.dir.set(r.nx, r.ny, r.nz);
      this.q.setFromUnitVectors(this.zAxis, this.dir);
      const sc = r.size * (1.4 - 0.4 * k);
      this.m.compose(this.p.set(r.x, r.y, r.z), this.q, this.s.set(sc, sc, sc));
      this.rings.setMatrixAt(n, this.m);
      this.rings.setColorAt(n, this.c.setRGB(r.r * k, r.g * k, r.b * k));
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

  /** M6 12.3: Blitze, Sechseck-Raster, Scherben, Bomben-Bodenkreise */
  private syncFx(c: CombatSim, simDt: number, realDt: number) {
    let n = 0;
    // Blitz: Simulationszeit (Zeitlupe dehnt ihn, Treffer-Stopp hält ihn), hell → aus; nie um die Kamera herum (kein Vollbild-Blitz)
    for (const f of this.flashPool) {
      if (f.life <= 0) continue;
      f.life -= simDt;
      if (f.life <= 0) continue;
      const k = f.life / f.time, rad = f.size * (FX.flash.radius[0] - FX.flash.radius[1] * k);
      if (this.cam.distanceTo(this.p.set(f.x, f.y, f.z)) < rad + FX.nearCull) continue;
      // Helligkeit (Deckkraft der Aufhellung) ≤ 1, mit „Blitze dämpfen“ ≤ flashMax (R7)
      const lv = Math.min(1, k * FX.flash.gain) * this.flashMax;
      this.flashPeak = Math.max(this.flashPeak, lv);
      this.m.compose(this.p, this.camQ, this.s.set(rad, rad, rad));
      this.flashes.setMatrixAt(n, this.m);
      this.flashes.setColorAt(n, this.c.copy(this.cFlash).multiplyScalar(lv));
      // Feuerkern: schrumpft mit k, Farbe Gelb-Orange → Rot-Orange; Deckkraft fest (× „Blitze dämpfen“ über das Material)
      const cr = f.size * FX.flash.core * Math.sqrt(k);
      this.m.compose(this.p, this.camQ, this.s.set(cr, cr, cr));
      this.flashCores.setMatrixAt(n, this.m);
      this.flashCores.setColorAt(n++, this.c.copy(this.cCoreEnd).lerp(this.cCore, k));
    }
    this.flashes.count = n;
    this.flashCores.count = n;
    this.flashCoreMat.opacity = FX.flash.coreOpacity * this.flashMax;
    // Sechseck-Raster flackert lokal an der Auftreffstelle
    n = 0;
    for (const h of this.hexPool) {
      if (h.life <= 0) continue;
      h.life -= realDt;
      if (h.life <= 0) continue;
      const k = h.life / h.time, fl = 0.55 + 0.45 * Math.sin((h.time - h.life) * FX.shieldHex.hz * Math.PI * 2);
      this.dir.set(h.nx, h.ny, h.nz);
      this.q.setFromUnitVectors(this.zAxis, this.dir);
      this.e.set(0, 0, h.spin);
      this.m.compose(this.p.set(h.x, h.y, h.z), this.q.multiply(this.q2.setFromEuler(this.e)), this.s.set(h.size, h.size, h.size));
      this.hexes.setMatrixAt(n, this.m);
      this.hexes.setColorAt(n++, this.c.copy(this.cHex).multiplyScalar(k * fl * this.flashMax));
    }
    this.hexes.count = n;
    // Kuppel-Scherben: fallen nach außen, drehen, verblassen
    n = 0;
    for (const f of this.shardPool) {
      if (f.life <= 0) continue;
      f.life -= realDt;
      if (f.life <= 0) continue;
      f.ny -= TUNING.enemies.bomb.gravity * FX.shards.gravityMul * realDt;
      f.x += f.nx * realDt; f.y += f.ny * realDt; f.z += f.nz * realDt;
      const k = f.life / f.time;
      this.place(this.shards, n, f.x, f.y, f.z, f.spin * (1 - k) * 3 + f.spin, f.spin * 2, (1 - k) * 4, f.size * (this.fxa ? 1.6 * Math.min(1, k * 4) : 0.6 + 0.4 * k));
      this.shards.setColorAt(n++, this.c.copy(this.cShard).multiplyScalar(k * 0.8));
    }
    this.shards.count = n;
    // Bomben-Bodenkreis: Einschlagpunkt aus Fallparabel und Gelände, ab lead s vorher, pulsierend; innerer Kreis zieht sich zusammen
    n = 0;
    const W = FX.bombWarn, G0 = TUNING.enemies.bomb.gravity, R = TUNING.enemies.bomb.falloffRadius;
    const em = c.sim.ember;
    let nc = 0;
    for (const b of c.bombs) {
      if (!b.alive) continue;
      // M9 4.2: über warmer Luft fällt die Bombe langsamer – der Kreis erscheint später und bleibt länger
      const G = em.level > 0 ? G0 * em.bombGravMul(b.x, b.y - c.world.heartBase, b.z) : G0;
      let gx = b.x, gz = b.z, t = -1;
      for (let it = 0; it < 2; it++) {
        const gr = this.impactY(c, gx, gz);
        if (gr === null) { t = -1; break; }
        const h = b.y - gr - TUNING.enemies.bomb.radius;
        t = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * G * h))) / G;
        gx = b.x + b.vx * t; gz = b.z + b.vz * t;
      }
      if (t < 0 || t > W.lead) continue;
      const gy = this.impactY(c, gx, gz);
      if (gy === null) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * W.pulseHz * Math.PI * 2);
      this.c.copy(this.cWarn).lerp(this.cWarnHi, pulse);
      if (n === 0) this.warnAt.set(gx, gy, gz);
      this.m.compose(this.p.set(gx, gy + W.lift, gz), this.q.identity(), this.s.set(R, 1, R));
      this.warns.setMatrixAt(n, this.m);
      this.warns.setColorAt(n++, this.c);
      if (this.chalkOn) { this.m.compose(this.p, this.q, this.s.set(R * 1.08, 1, R * 1.08)); this.chalk.setMatrixAt(nc++, this.m); }
      const ri = R * Math.max(0.15, t / W.lead);
      this.m.compose(this.p, this.q, this.s.set(ri, 1, ri));
      this.warns.setMatrixAt(n, this.m);
      this.warns.setColorAt(n++, this.cWarnHi);
    }
    this.warns.count = n;
    this.chalk.count = nc;
    if (nc) this.chalk.instanceMatrix.needsUpdate = true;
    this.warnCount = n / 2;
  }

  /** Einschlaghöhe einer fallenden Bombe: Herzstein-Oberkante über dem Herzstein, sonst Gelände (null = ins Leere) */
  private impactY(c: CombatSim, x: number, z: number): number | null {
    if (Math.hypot(x, z) <= TUNING.heart.radius + TUNING.enemies.bomb.radius) return c.heartTop;
    return c.world.groundAt(x, z);
  }

  /** Alles ausblenden (Niederlage). */
  clearParticles() {
    for (const p of this.particles) p.life = 0;
    this.active = 0;
    for (const pool of [this.ringPool, this.flashPool, this.hexPool, this.shardPool]) for (const r of pool) r.life = 0;
  }
}
