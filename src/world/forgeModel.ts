import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { PartList } from './buildingModels';

/**
 * M9 10.2/12.4 – Mesh-Aufbau der Glutesse (Stil „Einfach“, Vertex-Farben; Logik in systems/forge.ts, Bewegung in forgeView.ts).
 * Eigene Form: stehende, umgedrehte Glocke (oben weit, unten schmal) aus kaltem Gussbasalt mit Gussrippen, oben offene Schale mit dem
 * Kaltherd (facettierter, kalt-türkiser Kristall) am Grund, drei schräge Schlote mit Zackenkragen am Rand, vier Faltenbälge außen
 * (Schuppenblech, türkise Membran), Krallengürtel am Rand. Keine Öffnungen mit Gestalten. Lokale Achsen: +Y oben, Ursprung = Mitte der
 * Oberkante; Teil-Lagen aus TUNING.enemies.forge (Balg deg 0 = +X, im Uhrzeigersinn wie die Welt).
 */
const BAS = '#4a4d58', BAS_D = '#34363f', BAS_L = '#6b6f7c', RIB = '#2a2c33', CLAW = '#5d6779', W = '#ffffff';
const F = () => TUNING.enemies.forge;

/** Profil der Glocke (Radius, y) – außen; die Schale innen ist um wall m enger und reicht bis bowlDepth hinab */
export function forgeProfile(): { outer: [number, number][]; inner: [number, number][] } {
  const C = F(), H = C.height, t = C.hullTop, b = C.hullBottom, wall = 2.2;
  const r = (y: number) => t + (b - t) * (-y / H);
  const outer: [number, number][] = [[0, -H - 2.5], [b * 0.7, -H - 1.2], [b, -H], [r(-H * 0.7), -H * 0.7], [r(-H * 0.35) + 0.8, -H * 0.35], [r(-H * 0.12), -H * 0.12], [t + 1.2, -1.2], [t + 1.4, 0]];
  const inner: [number, number][] = [[t - 0.4, 0], [t - wall, -1.5], [r(-H * 0.3) - wall, -H * 0.3], [r(-H * 0.62) - wall, -H * 0.62], [0, -H * 0.66]];
  return { outer, inner };
}

const lathe = (pts: [number, number][], segs: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

/** Körper: Glocke (außen + Schale), Gussrippen, Krallengürtel, Schlote – ein Mesh */
export function forgeBodyGeo(lo = false): THREE.BufferGeometry {
  const p = new PartList(), C = F(), segs = lo ? 12 : 18;
  const { outer, inner } = forgeProfile();
  p.add(lathe(outer, segs), BAS);
  // Schale innen bis zum geschlossenen Grund (Profil läuft von oben nach unten ⇒ Normalen zur Achse; Korrekturrunde: vorher umgedreht
  // und daher weggeschnitten – die Glocke wirkte wie ein Käfig)
  p.add(lathe(inner, segs), BAS_D);
  // Gussrippen: senkrechte Leisten außen
  const ribs = lo ? 8 : 12;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2 + Math.PI / ribs;
    const r0 = C.hullTop + 0.9, r1 = C.hullBottom + 0.6, y1 = -C.height + 1;
    p.rod([Math.cos(a) * r0, -1.5, Math.sin(a) * r0], [Math.cos(a) * r1, y1, Math.sin(a) * r1], 0.55, RIB, 4);
  }
  // Randwulst und Krallengürtel
  p.add(new THREE.TorusGeometry(C.hullTop + 1.2, 0.9, 5, segs * 2), BAS_L, [0, -0.4, 0], [Math.PI / 2, 0, 0]);
  const claws = lo ? 10 : 16;
  for (let i = 0; i < claws; i++) {
    const a = (i / claws) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), R = C.hullTop + 1.8;
    p.add(new THREE.ConeGeometry(0.6, 3.2, 4), CLAW, [c * (R + 0.6), -1.6, s * (R + 0.6)], [0, -a, -Math.PI * 0.62], [1, 1, 0.6]);
  }
  // Schlote: schräg nach außen, Zackenkragen oben
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * (2 * Math.PI / 3) + Math.PI, c = Math.cos(a), s = Math.sin(a), R = C.chimneyRing;
    const base: [number, number, number] = [c * (R - 2), -4, s * (R - 2)], top: [number, number, number] = [c * R, C.chimneyUp, s * R];
    p.rod(base, top, 2.0, BAS_D, 7);
    for (let z = 0; z < 6; z++) {
      const b = (z / 6) * Math.PI * 2;
      p.add(new THREE.ConeGeometry(0.45, 1.6, 3), CLAW, [top[0] + Math.cos(b) * 2.1, top[1] + 0.5, top[2] + Math.sin(b) * 2.1], [Math.cos(b) * 0.5, 0, -Math.sin(b) * 0.5]);
    }
  }
  return p.merge();
}

/** Leuchtteile (Grundfarbe weiß, Farbe über das Material): Fugen im Rand, Schlotmündungen, Glutadern längs der Rippen */
export function forgeGlowGeo(lo = false): THREE.BufferGeometry {
  const p = new PartList(), C = F();
  p.add(new THREE.TorusGeometry(C.hullTop - 0.5, 0.28, 3, lo ? 24 : 36), W, [0, -0.2, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * (2 * Math.PI / 3) + Math.PI, R = C.chimneyRing;
    p.add(new THREE.TorusGeometry(1.6, 0.35, 3, 10), W, [Math.cos(a) * R, C.chimneyUp + 0.1, Math.sin(a) * R], [Math.PI / 2, 0, 0]);
  }
  const n = lo ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    p.rod([Math.cos(a) * (C.hullTop + 0.4), -3, Math.sin(a) * (C.hullTop + 0.4)], [Math.cos(a) * (C.hullBottom + 2.6), -C.height * 0.8, Math.sin(a) * (C.hullBottom + 2.6)], 0.16, W, 3);
  }
  return p.merge();
}

/** Blasebalg (eine Instanz je Balg): Faltenbalg aus Schuppenblech, Achse +X nach außen, Ursprung = Balg-Mitte */
export function forgeBellowsGeo(): THREE.BufferGeometry {
  const p = new PartList();
  for (let i = 0; i < 4; i++) p.add(new THREE.CylinderGeometry(3.1 - i * 0.35, 3.3 - i * 0.35, 0.9, 8), i & 1 ? BAS_D : BAS_L, [-0.6 + i * 0.75, 0, 0], [0, 0, Math.PI / 2]);
  p.add(new THREE.CylinderGeometry(1.0, 2.6, 1.6, 8), RIB, [-1.6, 0, 0], [0, 0, Math.PI / 2]);
  return p.merge();
}

/** Balg-Membran (Leuchtfarbe je Instanz): flache Scheibe außen am Balg */
export function forgeMembraneGeo(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(2.2, 2.2, 0.3, 10);
  g.rotateZ(Math.PI / 2);
  g.translate(2.4, 0, 0);
  return g;
}

/** Kaltherd: facettierter Kristall (eigenes Material) */
export function forgeCoreGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(F().parts.core.r * 0.9, 0);
  g.scale(1, 1.25, 1);
  return g;
}
