import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import { PartList } from './buildingModels';

/**
 * M7 8.2 – Mesh-Aufbau des Sturmträgers (nur Geometrie, keine Logik; Bewegung und Zustände in carrierView.ts). Eigene Form:
 * langer, kantiger Rumpf aus kaltem Schieferblech mit Spanten (Feindseite: kalt und symmetrisch), zwei Rotorgondeln mit gespannten
 * türkisen Sturmsegeln (Segelwerke), Bauchluke, Kiel mit Kernglas. Keine Besatzung. Lokale Achsen: +X vorn, +Y oben, +Z rechts
 * (Seite +), Ursprung = Rumpf-Mitte. Teil-Lagen aus TUNING.enemies.carrier.parts.
 */
const SLATE = '#71839a', SLATE_D = '#55657a', SLATE_L = '#9aaec4', RIB = '#3e4a5a', SAIL = '#39404f', W = '#ffffff';
const P = () => TUNING.enemies.carrier.parts;

/** Rumpf mit Spanten, Leitwerk, Kiel-Gehäuse (ohne Kernglas) – ein Mesh */
export function carrierHullGeo(): THREE.BufferGeometry {
  const p = new PartList();
  const L = TUNING.enemies.carrier.length;
  // Achteckiger Hauptkörper, vorn und hinten verjüngt
  p.add(new THREE.CylinderGeometry(3.4, 3.4, L * 0.62, 8), SLATE, [-1, 0, 0], [0, 0, Math.PI / 2], [1, 1, 0.85]);
  p.add(new THREE.CylinderGeometry(3.4, 1.4, L * 0.22, 8), SLATE, [L * 0.31 + L * 0.11 - 1, 0, 0], [0, 0, -Math.PI / 2], [1, 1, 0.85]);
  p.add(new THREE.CylinderGeometry(3.4, 0.9, L * 0.2, 8), SLATE_D, [-L * 0.31 - L * 0.1 - 1, 0, 0], [0, 0, Math.PI / 2], [1, 1, 0.85]);
  // Spanten (Ringe) und Rückengrat
  for (let i = 0; i < 7; i++) p.add(new THREE.CylinderGeometry(3.55, 3.55, 0.35, 8), RIB, [-L * 0.28 + i * L * 0.09, 0, 0], [0, 0, Math.PI / 2], [1, 1, 0.88]);
  p.add(new THREE.BoxGeometry(L * 0.7, 0.5, 0.6), SLATE_L, [-1, 3.2, 0]);
  // Leitwerk: senkrechte Flosse und zwei waagerechte Flächen (dunkle Segelhaut)
  p.add(new THREE.BoxGeometry(4.5, 4.2, 0.25), SAIL, [-L * 0.47, 3.0, 0], [0, 0, -0.25]);
  for (const s of [-1, 1]) p.add(new THREE.BoxGeometry(3.6, 0.2, 4.5), SAIL, [-L * 0.46, 0.4, s * 3.0], [s * 0.15, 0, 0]);
  // Ausleger zu den Segelwerken
  for (const s of [-1, 1]) {
    const o = s < 0 ? P().podL : P().podR;
    p.rod([o.fwd + 1.5, 1.2, s * 2.6], [o.fwd + 0.6, o.up - 0.4, o.side - s * 1.6], 0.35, SLATE_L, 6);
    p.rod([o.fwd - 2.5, 0.8, s * 2.6], [o.fwd - 1.2, o.up - 0.6, o.side - s * 1.6], 0.3, SLATE_L, 6);
  }
  // Kiel-Gehäuse vorn: kantiger Ring um das Kernglas
  const c = P().core;
  p.add(new THREE.CylinderGeometry(3.0, 3.0, 1.0, 6), RIB, [c.fwd - 0.6, c.up, 0], [0, 0, Math.PI / 2]);
  // Lukenrahmen am Bauch
  const h = P().hatch;
  p.add(new THREE.BoxGeometry(4.2, 0.4, 3.6), RIB, [h.fwd, h.up + 0.6, 0]);
  return p.merge();
}

/** Leuchtnähte längs des Rumpfs (türkis, ein Mesh mit Grundfarbe) – Lesbarkeit vor hellem und dunklem Himmel */
export function carrierSeamGeo(): THREE.BufferGeometry {
  const p = new PartList();
  const L = TUNING.enemies.carrier.length;
  for (const s of [-1, 1]) {
    p.add(new THREE.BoxGeometry(L * 0.66, 0.16, 0.16), W, [-1, 0.9, s * 2.95]);
    p.add(new THREE.BoxGeometry(L * 0.5, 0.12, 0.12), W, [-1, -1.6, s * 2.5]);
  }
  p.add(new THREE.BoxGeometry(L * 0.66, 0.16, 0.16), W, [-1, 3.5, 0]);
  return p.merge();
}

/** Segelwerk-Gondel (ohne Segel): Rotorgehäuse mit Speichen, um den Ursprung (Gondel-Mitte) */
export function carrierPodGeo(): THREE.BufferGeometry {
  const p = new PartList();
  p.add(new THREE.CylinderGeometry(1.4, 1.1, 4.4, 8), SLATE, [0, 0, 0], [0, 0, Math.PI / 2]);
  p.add(new THREE.ConeGeometry(1.1, 1.4, 8), SLATE_L, [2.9, 0, 0], [0, 0, -Math.PI / 2]);
  p.add(new THREE.TorusGeometry(1.9, 0.16, 4, 12), RIB, [-1.7, 0, 0], [0, Math.PI / 2, 0]);
  // Mast für die Segel
  p.rod([0, 0.8, 0], [0, 5.2, 0], 0.16, SLATE_L, 5);
  p.rod([-3, 2.5, 0], [3, 2.5, 0], 0.12, SLATE_L, 4);
  return p.merge();
}

/** Sturmsegel eines Segelwerks (Leuchtfarbe je Instanz) – zwei gespannte Trapeze und eine Naht */
export function carrierSailGeo(): THREE.BufferGeometry {
  const p = new PartList();
  p.add(new THREE.BoxGeometry(5.6, 2.6, 0.1), W, [0.2, 3.7, 0], [0, 0, -0.08]);
  p.add(new THREE.BoxGeometry(4.0, 1.6, 0.1), W, [-0.3, 1.7, 0.05], [0, 0, 0.05]);
  p.add(new THREE.OctahedronGeometry(0.45, 0), W, [0, 5.3, 0]);
  return p.merge();
}

/** Luke: zwei Klappen (öffnen nach unten, Drehpunkt an der Seite); hier eine Klappe mit Drehachse am Ursprung, zeigt nach +Z */
export function carrierHatchGeo(): THREE.BufferGeometry {
  const p = new PartList();
  p.add(new THREE.BoxGeometry(3.6, 0.22, 1.6), SLATE_D, [0, 0, 0.8]);
  p.add(new THREE.BoxGeometry(3.4, 0.08, 0.12), '#5ff0e0', [0, -0.14, 1.45]);
  return p.merge();
}

/** Kernglas im Kiel (eigenes Material, leuchtet stärker bei Schaden) */
export function carrierCoreGeo(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(2.2, 0);
  g.scale(0.7, 1, 1);
  return g;
}

/** Fracht-/Beuteschirm: bunter Schirm über einer Kiste (Märchenton, keine Personen) */
export function cargoChuteGeo(): THREE.BufferGeometry {
  const p = new PartList();
  const cols = ['#e8b04a', '#d8644f', '#7fb4d8', '#9bcf6a'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    p.add(new THREE.ConeGeometry(0.95, 0.9, 3, 1, true), cols[i % cols.length], [Math.cos(a) * 0.55, 3.0, Math.sin(a) * 0.55], [0, -a, 0], [1, 0.5, 0.7]);
  }
  p.add(new THREE.CylinderGeometry(1.5, 1.5, 0.15, 8), '#f1e2c4', [0, 3.2, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    p.rod([Math.cos(a) * 0.45, 0.5, Math.sin(a) * 0.45], [Math.cos(a) * 1.4, 3.0, Math.sin(a) * 1.4], 0.03, '#d9cfb8', 3);
  }
  p.add(new THREE.BoxGeometry(1.0, 0.8, 1.0), '#8a5f36', [0, 0.1, 0]);
  p.add(new THREE.BoxGeometry(1.04, 0.14, 1.04), '#c9a24a', [0, 0.25, 0]);
  return p.merge();
}
