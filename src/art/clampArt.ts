import * as THREE from 'three/webgpu';
import { Kit, chamferBox, type V3 } from './kit';
import { TUNING } from '../config/tuning';
import { FOE, GlowParts, blade, finishFoe, spike } from './enemyArt';

/**
 * M9 12.4 Krampe (neuer Stil) – kleine kantige Klammer: drei gebogene Schieferzangen um eine türkise Kernkugel, drei kurze Beine
 * (Krallen nach unten), oben eine Nietkappe. Achsen: Nase +X, oben +Y, Mitte im Kern. ≤ 300 Dreiecke, 2 Draw-Calls (Körper +
 * Leuchtteile, instanziert). Keine Kanzel, keine Piloten.
 */
// Runde 16: Zangen und Beine aus Schiefer (Fels-Zelle, kühl getönt) statt rostigem Eisen – im Abendlicht vorher braun und glatt
const CLA = { pincer: '#646f86', pincerDark: '#3f475a', cap: '#4b5363', edge: '#9aa3b2', plate: '#7a6a5c', rivet: '#c9a46a' };

/**
 * Runde 16 (Materialtiefe): Vertex-Farben nachbearbeiten – Asche auf nach oben zeigenden Flächen (warmes Hellgrau, fleckig),
 * Krallenspitzen dunkler (angelaufen), Zangenansatz mit Rostschimmer. Keine zusätzlichen Dreiecke.
 */
function weather(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), C = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!C) return g;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ny = N.getY(i);
    let r = C.getX(i), gg = C.getY(i), b = C.getZ(i);
    const spot = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 7.3) * Math.sin(z * 8.7 - y * 5.9);
    const ash = Math.max(0, ny - 0.25) / 0.75 * (0.35 + 0.65 * spot) * 0.75;
    r += (0.74 - r) * ash; gg += (0.7 - gg) * ash; b += (0.66 - b) * ash;
    const tip = Math.max(0, Math.min(1, (-y - 0.35) / 0.5));
    r *= 1 - tip * 0.45; gg *= 1 - tip * 0.45; b *= 1 - tip * 0.35;
    const rust = Math.max(0, 1 - Math.abs(Math.hypot(x, z) - 0.6) / 0.2) * Math.max(0, 1 - Math.abs(y - 0.3) / 0.25) * (1 - spot) * 0.6;
    r += (0.55 - r) * rust; gg += (0.3 - gg) * rust; b += (0.2 - b) * rust;
    C.setXYZ(i, r, gg, b);
  }
  C.needsUpdate = true;
  return g;
}

export function clampBody(): THREE.BufferGeometry {
  const k = new Kit(331);
  // Nietkappe (flache, sechseckige Haube über dem Kern)
  k.add(chamferBox(0.7, 0.22, 0.7, 0.06), 'iron', { pos: [0, 0.48, 0], rot: [0, Math.PI / 4, 0], tint: CLA.cap, uv: 'box' });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    // Zange: von der Kappe nach außen, dann nach unten und wieder nach innen gebogen (Sichel)
    blade(k, [[c * 0.25, 0.45, s * 0.25], [c * 0.75, 0.25, s * 0.75], [c * 0.8, -0.25, s * 0.8], [c * 0.42, -0.62, s * 0.42]], [0.2, 0.17, 0.12, 0.03], { flat: 0.5, tint: CLA.pincer, mat: 'rock' });
    // Runde 16 (Materialtiefe): abgewetzte helle Außenkante, rostige Schuppenplatte am Zangenrücken, Messingniet am Ansatz
    blade(k, [[c * 0.32, 0.47, s * 0.32], [c * 0.83, 0.25, s * 0.83], [c * 0.88, -0.25, s * 0.88], [c * 0.47, -0.64, s * 0.47]], [0.06, 0.06, 0.045, 0.012], { flat: 0.5, tint: CLA.edge });
    k.add(new THREE.BoxGeometry(0.16, 0.05, 0.22), 'iron', { pos: [c * 0.62, 0.36, s * 0.62], rot: [0, -a, -0.55], tint: CLA.plate, uv: 'box', wear: 1 });
    k.add(new THREE.OctahedronGeometry(0.045, 0), 'brass', { pos: [c * 0.3, 0.52, s * 0.3], tint: CLA.rivet });
    // Bein mit Kralle (zwischen den Zangen)
    const b = a + Math.PI / 3, cb = Math.cos(b), sb = Math.sin(b);
    spike(k, [cb * 0.25, -0.1, sb * 0.25], [cb * 0.62, -0.78, sb * 0.62], 0.07, { sides: 3, tint: CLA.pincerDark, mat: 'rock' });
  }
  return weather(finishFoe(k, 'feind:krampe'));
}

/** Korrekturrunde 4c: vier Gelenkbeine der festgekrallten Krampe (Hüfte am Kern, Knie hoch, Kralle bei y = −lift); ≤ 120 Dreiecke */
export function clampLegs(): THREE.BufferGeometry {
  const L = TUNING.render.ember.clampLegs, k = new Kit(332);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    const knee: V3 = [c * L.knee * 1.3, 0.3, s * L.knee * 1.3], foot: V3 = [c * L.reach, -L.lift, s * L.reach];
    spike(k, [c * 0.3, -0.05, s * 0.3], knee, 0.09, { sides: 4, tint: CLA.pincer, mat: 'rock' });
    spike(k, knee, foot, 0.08, { sides: 4, tint: CLA.pincerDark, mat: 'rock' });
    k.add(new THREE.OctahedronGeometry(0.075, 0), 'iron', { pos: knee, tint: CLA.edge });
    spike(k, foot, [c * (L.reach + 0.14), -L.lift - 0.1, s * (L.reach + 0.14)], 0.05, { sides: 3, tint: CLA.cap });
  }
  return weather(finishFoe(k, 'feind:krampe-beine'));
}

export function clampGlow(): THREE.BufferGeometry {
  const g = new GlowParts();
  // Kernkugel (Instanzfarbe: türkis, Aufblitzen, festgekrallt flackernd)
  g.eye([0, 0, 0], 0.26, FOE.white, [1, 1, 1]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    g.seam([c * 0.7, 0.22, s * 0.7], [c * 0.74, -0.2, s * 0.74], 0.035);
  }
  return g.finish('feind:krampe-glimmen');
}

export function clampArt() {
  return { body: clampBody(), glow: clampGlow(), legs: clampLegs() };
}
