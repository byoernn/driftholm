import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { forgeProfile } from '../world/forgeModel';
import { Kit, chamferBox, lathe, rodBetween } from './kit';
import { atlasMaterial } from './atlas';
import { FOE, GlowParts, chuteArt, finishFoe, spike } from './enemyArt';

/**
 * M9 12.4 – Glutesse im neuen Stil (eigener Entwurf): Glocke aus gegossenem Basalt (Atlas „Fels“/„Eisen“, Kantenabnutzung), Gussrippen
 * als gefaste Leisten, Randwulst mit Krallengürtel aus Schiefer, drei schräge Schlote mit Zackenkragen, Faltenbälge aus geschupptem
 * Blech. Gleiche Drehpunkte wie der einfache Stil (forgeModel.ts). Desktop ≤ 14 k Dreiecke, Touch (lo) ≤ 9 k; Leuchtteile als eigene
 * Geometrie (Signalfarbe nie texturiert). Keine Öffnungen mit Gestalten.
 */
const FG = { cast: '#4e4c56', castDark: '#34323a', rivet: '#7a7680', slag: '#2c2a30', basalt: '#5a5660', basaltDark: '#3c3a42', rib: '#4a4650', claw: '#5d6779', blech: '#6a6470', blechDark: '#433f48' };
const F = () => TUNING.enemies.forge;
let mat: THREE.Material | null = null, chuteMat: THREE.Material | null = null;
const cache: Record<string, THREE.BufferGeometry> = {};

/** Drechselkörper mit eigenen, großen UV-Kacheln (Gussform) */
function castLathe(profile: [number, number][], segs: number, tu: number, tv: number): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segs);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tu, uv.getY(i) * tv);
  return g;
}

function body(lo: boolean): THREE.BufferGeometry {
  const C = F(), k = new Kit(911), segs = lo ? 14 : 22;
  const { outer, inner } = forgeProfile();
  // Gussform: grobe Eisen-Textur in großen Kacheln (u × castU um den Umfang, v × castV längs des Profils) statt feiner Fels-Kacheln
  k.add(castLathe(outer, segs, 12, 4), 'iron', { tint: FG.cast, uv: 'keep', vary: 0.05, wear: 0.25 });
  // Schale innen bis zum geschlossenen Grund (Profil oben → unten ⇒ Normalen zur Achse)
  k.add(castLathe(inner, segs, 10, 3), 'iron', { tint: FG.castDark, uv: 'keep', occlude: false, wear: 0.15 });
  // Nietreihen unter dem Rand und auf halber Höhe, Schlackekruste am Fuß
  for (const [y, n] of [[-3.2, lo ? 16 : 28], [-C.height * 0.45, lo ? 12 : 22]] as const) {
    const R = C.hullTop + (C.hullBottom - C.hullTop) * (-y / C.height) + 0.35;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      k.add(new THREE.SphereGeometry(0.42, 5, 3), 'iron', { pos: [Math.cos(a) * R, y, Math.sin(a) * R], scale: [1, 1, 0.7], tint: FG.rivet, occlude: false });
    }
  }
  for (let i = 0; i < (lo ? 7 : 12); i++) {
    const a = i * 2.39, y = -C.height + 2 + (i % 4) * 2.2, R = C.hullBottom + (C.hullTop - C.hullBottom) * ((y + C.height) / C.height) + 0.2;
    k.add(new THREE.DodecahedronGeometry(1.3 + (i % 3) * 0.4, 0), 'stoneRough', { pos: [Math.cos(a) * R, y, Math.sin(a) * R], scale: [1.4, 0.7, 1.1], rot: [0.4 * i, a, 0], tint: FG.slag, occlude: false });
  }
  const ribs = lo ? 8 : 12;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2 + Math.PI / ribs;
    const r0 = C.hullTop + 0.9, r1 = C.hullBottom + 0.6;
    rodBetween(k, [Math.cos(a) * r0, -1.5, Math.sin(a) * r0], [Math.cos(a) * r1, -C.height + 1, Math.sin(a) * r1], 0.6, 'iron', { tint: FG.rib }, lo ? 4 : 5);
  }
  k.add(new THREE.TorusGeometry(C.hullTop + 1.2, 1.0, lo ? 5 : 6, segs * 2), 'iron', { pos: [0, -0.4, 0], rot: [Math.PI / 2, 0, 0], tint: FG.rib, uv: 'box' });
  const claws = lo ? 10 : 16;
  for (let i = 0; i < claws; i++) {
    const a = (i / claws) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), R = C.hullTop + 2.2;
    spike(k, [c * (R - 0.8), -0.6, s * (R - 0.8)], [c * (R + 1.4), -3.6, s * (R + 1.4)], 0.45, { sides: 4, tint: FG.claw });
  }
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * (2 * Math.PI / 3) + Math.PI, c = Math.cos(a), s = Math.sin(a), R = C.chimneyRing;
    rodBetween(k, [c * (R - 2), -4, s * (R - 2)], [c * R, C.chimneyUp, s * R], 2.1, 'rock', { tint: FG.basaltDark }, lo ? 7 : 9);
    for (let z = 0; z < (lo ? 5 : 7); z++) {
      const b = (z / (lo ? 5 : 7)) * Math.PI * 2;
      spike(k, [c * R + Math.cos(b) * 1.9, C.chimneyUp - 0.2, s * R + Math.sin(b) * 1.9], [c * R + Math.cos(b) * 2.6, C.chimneyUp + 1.5, s * R + Math.sin(b) * 2.6], 0.4, { sides: 3, tint: FG.claw });
    }
  }
  // Schlacke-Brocken am Grund der Schale (dunkel, schließen die Kristall-Fassung ein)
  for (let i = 0; i < (lo ? 5 : 9); i++) {
    const a = i * 2.4, r = 4 + (i % 3) * 1.6;
    k.add(chamferBox(2.2, 1.2, 1.8, 0.2), 'stoneRough', { pos: [Math.cos(a) * r, -C.height * 0.64, Math.sin(a) * r], rot: [0.3 * i, a, 0.2], tint: FG.basaltDark });
  }
  return finishFoe(k, lo ? 'feind:esse-touch' : 'feind:esse');
}

function bellows(): THREE.BufferGeometry {
  const k = new Kit(912);
  for (let i = 0; i < 4; i++) k.add(new THREE.CylinderGeometry(3.1 - i * 0.35, 3.3 - i * 0.35, 0.9, 10), 'iron', { pos: [-0.6 + i * 0.75, 0, 0], rot: [0, 0, Math.PI / 2], tint: i & 1 ? FG.blechDark : FG.blech, uv: 'cyl' });
  k.add(new THREE.CylinderGeometry(1.0, 2.6, 1.6, 10), 'iron', { pos: [-1.6, 0, 0], rot: [0, 0, Math.PI / 2], tint: FG.rib, uv: 'cyl' });
  for (let i = 0; i < 6; i++) {
    const b = (i / 6) * Math.PI * 2;
    k.add(chamferBox(2.6, 0.12, 0.9, 0.03), 'iron', { pos: [0.4, Math.cos(b) * 3.2, Math.sin(b) * 3.2], rot: [b, 0, 0], tint: FG.blechDark });
  }
  return finishFoe(k, 'feind:esse-balg');
}

function glow(lo: boolean): THREE.BufferGeometry {
  const C = F(), g = new GlowParts();
  g.ring([0, -0.2, 0], C.hullTop - 0.5, 0.3, FOE.white, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * (2 * Math.PI / 3) + Math.PI, R = C.chimneyRing;
    g.ring([Math.cos(a) * R, C.chimneyUp + 0.1, Math.sin(a) * R], 1.6, 0.35, FOE.white, [Math.PI / 2, 0, 0]);
  }
  const n = lo ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.seam([Math.cos(a) * (C.hullTop + 0.5), -3, Math.sin(a) * (C.hullTop + 0.5)], [Math.cos(a) * (C.hullBottom + 2.6), -C.height * 0.8, Math.sin(a) * (C.hullBottom + 2.6)], 0.16);
  }
  return g.finish(lo ? 'feind:esse-glut-touch' : 'feind:esse-glut');
}

function core(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(F().parts.core.r * 0.9, 0);
  g.scale(1, 1.25, 1);
  return g;
}

function membrane(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(2.2, 2.2, 0.3, 12);
  g.rotateZ(Math.PI / 2);
  g.translate(2.4, 0, 0);
  return g;
}

export function forgeArt(lo: boolean) {
  const key = lo ? 'lo' : 'hi';
  cache[key + 'b'] ??= body(lo);
  cache[key + 'g'] ??= glow(lo);
  cache.bel ??= bellows();
  cache.core ??= core();
  cache.mem ??= membrane();
  cache.chute ??= chuteArt();
  return {
    body: cache[key + 'b'], glow: cache[key + 'g'], bellows: cache.bel, membrane: cache.mem, core: cache.core,
    material: (mat ??= atlasMaterial({ rim: '#ff9a5c', rimPow: 3, rimK: 0.6, lift: 1.6, metal: 0.15 })),
    chute: cache.chute, chuteMaterial: (chuteMat ??= atlasMaterial({ side: THREE.DoubleSide, lift: 0.45 })),
  };
}
