import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { Variant } from '../systems/types';
import { cloneParts, COLORS, finishGhost, PartList, stage, variantColor, type ModelGeo } from './buildingModels';

/**
 * M9 9.1 / 12.3 Schwingenhalle (einfacher Stil): lange, niedrige Halle aus gebogenen Holzspanten wie ein umgedrehter Bootsrumpf, mit
 * Segeltuch bespannt und geflickt; offene Stirnseite (+x) mit Gleitschiene aus Messing, Flaschenzug mit Tau, Werkbank mit Ersatzflügel.
 * Flach genug, um Turm-Schussfelder nicht zu verdecken (≤ collider.height). Eigene Form, keine Vorlage.
 */
export function hangarModel(v: Variant): ModelGeo {
  const C = COLORS, acc = variantColor(v);
  const H = TUNING.build.buildings.hangar.collider.height;
  const len = 3.2, half = len / 2, w = 1.25, top = H - 0.7;
  const rib = (x: number, list: PartList, col: string) => {
    // Spant als Halbbogen aus 6 Stäben (umgedrehter Rumpf)
    let px = 0, py = 0.25;
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI - (i / 6) * Math.PI;
      const nz = Math.cos(a) * w, ny = 0.25 + Math.sin(a) * top;
      if (i > 0) list.rod([x, py, px], [x, ny, nz], 0.06, col, 5);
      px = nz; py = ny;
    }
  };
  // Stufe 0: Steinfundament (zwei Schwellen), Bodenbohlen
  const s0m = new PartList(), s0x = new PartList();
  for (const z of [-w, w]) s0m.add(new THREE.BoxGeometry(len + 0.3, 0.25, 0.4), C.stoneDark, [0, 0.12, z]);
  for (let i = 0; i < 6; i++) s0m.add(new THREE.BoxGeometry(len / 6 - 0.04, 0.06, w * 2), i % 2 ? C.wood : C.woodLight, [-half + (i + 0.5) * (len / 6), 0.27, 0]);
  // Stufe 1: Spanten und Kiel (First)
  const s1m = new PartList(), s1x = new PartList();
  for (let i = 0; i < 5; i++) rib(-half + (i / 4) * len, s1m, i % 2 ? C.woodDark : C.wood);
  s1m.add(new THREE.BoxGeometry(len + 0.5, 0.12, 0.14), C.woodDark, [0.1, top + 0.27, 0]);
  // Stufe 2: Segeltuch über die hintere Hälfte und die Flanken, Flicken in Rostrot; Messing-Gleitschiene an der Stirn
  const s2m = new PartList(), s2x = new PartList();
  // Korrekturrunde 4c: Segeltuch in Bahnen (Fugen dazwischen, abwechselnd leicht versetzt) – Halbschale über das Dach (θ 0..π)
  {
    // Bahnen als geschlossene Tafeln je Bogenstück (von außen und innen sichtbar), auf den Spanten aufliegend
    const n = 4, L = len * 0.85, gap = 0.1, bl = L / n - gap;
    for (let i = 0; i < n; i++) {
      const cx = -0.2 - L / 2 + (i + 0.5) * (L / n), r = i % 2 ? 1.08 : 1.05;
      for (let j = 0; j < 6; j++) {
        const a0 = Math.PI - (j / 6) * Math.PI, a1 = Math.PI - ((j + 1) / 6) * Math.PI;
        const y0 = 0.25 + Math.sin(a0) * top * r, z0 = Math.cos(a0) * w * r, y1 = 0.25 + Math.sin(a1) * top * r, z1 = Math.cos(a1) * w * r;
        const dy = y1 - y0, dz = z1 - z0;
        s2m.add(new THREE.BoxGeometry(bl, Math.hypot(dy, dz) + 0.02, 0.03), i % 2 ? C.patch : C.canvas, [cx, (y0 + y1) / 2, (z0 + z1) / 2], [Math.atan2(dz, dy), 0, 0]);
      }
    }
  }
  s2m.add(new THREE.BoxGeometry(0.5, 0.4, 0.03), C.patch, [-0.6, 1.2, w * 0.86], [0.5, 0, 0]);
  s2m.add(new THREE.BoxGeometry(0.4, 0.3, 0.03), C.patch, [0.5, 0.9, -w * 0.92], [-0.35, 0, 0]);
  for (const z of [-0.35, 0.35]) s2x.add(new THREE.BoxGeometry(1.6, 0.05, 0.07), C.brass, [half + 0.5, 0.34, z]);
  s2x.add(new THREE.BoxGeometry(0.08, 0.1, 0.9), C.brassDark, [half + 1.28, 0.36, 0]);
  // Stufe 3: Flaschenzug (Rolle am Kiel, Tau), Werkbank mit Ersatzflügel, Glimmlicht in Variantenfarbe über dem Tor
  const s3m = new PartList(), s3x = new PartList();
  s3x.add(new THREE.TorusGeometry(0.14, 0.04, 5, 10), C.brass, [half - 0.1, top + 0.05, 0], [0, Math.PI / 2, 0]);
  s3m.rod([half - 0.1, top - 0.1, 0.1], [half - 0.1, 0.9, 0.1], 0.015, C.rope, 3);
  s3m.add(new THREE.BoxGeometry(0.9, 0.08, 0.45), C.woodLight, [-0.7, 0.85, -0.55]);
  for (const x of [-1.05, -0.35]) s3m.add(new THREE.BoxGeometry(0.07, 0.55, 0.4), C.woodDark, [x, 0.55, -0.55]);
  s3m.add(new THREE.BoxGeometry(1.3, 0.03, 0.35), C.canvas, [-0.6, 0.95, -0.5], [0, 0.1, 0.12]);
  s3x.add(new THREE.OctahedronGeometry(0.12, 0), acc, [half + 0.05, top + 0.05, 0.4]);
  const st = [stage(s0m, s0x), stage(s1m, s1x), stage(s2m, s2x), stage(s3m, s3x)];
  const g = new PartList();
  for (const x of st) { cloneParts(x.matte, g); cloneParts(x.metal, g); }
  return { stages: st, ...finishGhost([g]) };
}
