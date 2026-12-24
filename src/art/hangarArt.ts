import * as THREE from 'three/webgpu';
import { TUNING } from '../config/tuning';
import type { Variant } from '../systems/types';
import type { ModelGeo } from '../world/buildingModels';
import { Kit, chamferBox, lathe, rodBetween, type V3 } from './kit';
import { toAtlas } from './atlas';
import { ART_RUNTIME, ART_STATS, tris } from './config';
import { ACCENT, beam, fieldstone } from './buildingArt';

/**
 * M9 9.1 / 12.3 Schwingenhalle im neuen Stil (eigener Entwurf): umgedrehter Bootsrumpf aus gebogenen Kanthölzern auf Feldstein-
 * Schwellen, Segeltuch mit Flicken über Rücken und Flanken, offene Stirnseite (+x) mit Messing-Gleitschiene, Flaschenzug am Kiel,
 * Werkbank mit Ersatzflügel; Glimmlicht in der Variantenfarbe. Gleiche Schnittstelle wie das einfache Modell (vier Baustufen).
 */
const atl = (k: Kit) => toAtlas(k.finish({ ground: 0, aoScale: 1 }));
const st = (g: THREE.BufferGeometry | null) => ({ matte: g, metal: null });

/**
 * Runde 16: Tuchbahn als durchhängendes Segel statt starrer Bretter – zwischen den Säumen nach innen durchgebogen, leichte Falten
 * längs des Bogens, beidseitig (innen und außen je eine Fläche, 1 cm Abstand). x0..x1 Bahnbreite, r Radiusfaktor zum Spantenbogen.
 */
function clothSheet(x0: number, x1: number, r: number, na: number, nx: number, top: number, w: number, seed: number): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  const P = (xf: number, af: number, off: number) => {
    const a = Math.PI - af * Math.PI;
    const sag = Math.sin(Math.PI * xf) * 0.07 * Math.sin(Math.PI * Math.min(1, af * 1.4 + 0.15)) + Math.sin(af * 23 + seed + xf * 2) * 0.012;
    const rr = r - sag / Math.max(top, w) + off;
    return [x0 + (x1 - x0) * xf, 0.3 + Math.sin(a) * top * rr, Math.cos(a) * w * rr];
  };
  for (let side = 0; side < 2; side++) {
    const base = pos.length / 3, off = side ? -0.008 : 0;
    for (let j = 0; j <= na; j++) {
      const af = j / na;
      for (let q = 0; q <= nx; q++) {
        const xf = q / nx, p = P(xf, af, off);
        pos.push(p[0], p[1], p[2]);
        // Normale aus Nachbarpunkten
        // Ableitungen als Mittelwertdifferenz (am Rand einseitig – sonst Nullnormale, schwarz)
        const a0 = Math.max(0, af - 0.01), a1 = Math.min(1, af + 0.01), x0f = Math.max(0, xf - 0.01), x1f = Math.min(1, xf + 0.01);
        const da0 = P(xf, a0, off), da1 = P(xf, a1, off), db0 = P(x0f, af, off), db1 = P(x1f, af, off), d0 = P(xf, af, off);
        const ax = da1[0] - da0[0], ay = da1[1] - da0[1], az = da1[2] - da0[2], bx = db1[0] - db0[0], by = db1[1] - db0[1], bz = db1[2] - db0[2];
        let nx_ = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        // außen: vom Bogenmittelpunkt weg; innen: zu ihm hin
        const out = ny * (d0[1] - 0.3) + nz * d0[2] >= 0 ? 1 : -1;
        const l = Math.hypot(nx_, ny, nz) || 1, sg = (side ? -1 : 1) * out;
        nx_ *= sg / l; ny *= sg / l; nz *= sg / l;
        nrm.push(nx_, ny, nz);
        uv.push(p[0] / 1.2, (j / na) * Math.PI * 1.6);
      }
    }
    for (let j = 0; j < na; j++) for (let q = 0; q < nx; q++) {
      const a = base + j * (nx + 1) + q, b = a + 1, c = a + nx + 1, d = c + 1;
      // Umlaufsinn passend zur Normalen (Vorderseite sichtbar)
      const pa = a * 3, pb = b * 3, pc = c * 3;
      const ex = [pos[pb] - pos[pa], pos[pb + 1] - pos[pa + 1], pos[pb + 2] - pos[pa + 2]], fx = [pos[pc] - pos[pa], pos[pc + 1] - pos[pa + 1], pos[pc + 2] - pos[pa + 2]];
      const gn = [ex[1] * fx[2] - ex[2] * fx[1], ex[2] * fx[0] - ex[0] * fx[2], ex[0] * fx[1] - ex[1] * fx[0]];
      const ok = gn[0] * nrm[pa] + gn[1] * nrm[pa + 1] + gn[2] * nrm[pa + 2] > 0;
      if (ok) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function hangarArt(v: Variant, base: ModelGeo): ModelGeo {
  const H = TUNING.build.buildings.hangar.collider.height;
  const len = 3.2, half = len / 2, w = 1.25, top = H - 0.7;
  const lo = ART_RUNTIME.touch;
  const arc = (x: number, i: number): V3 => { const a = Math.PI - (i / 6) * Math.PI; return [x, 0.3 + Math.sin(a) * top, Math.cos(a) * w]; };
  // Stufe 0: Feldstein-Schwellen, Bohlenboden
  const k0 = new Kit(401);
  for (const z of [-w, w]) for (let i = 0; i < 4; i++) fieldstone(k0, -half + 0.1 + i * (len / 3.2), 0.14, z, 0.8, 0.3, 0.42, 0.05 * i);
  for (let i = 0; i < 7; i++) k0.add(chamferBox(len / 7 - 0.04, 0.07, w * 2, 0.01), 'wood', { pos: [-half + (i + 0.5) * (len / 7), 0.32, 0], tint: i % 2 ? '#d8c4ac' : '#fff2e0' });
  // Stufe 1: fünf Spanten (je sechs Kanthölzer) und Kiel
  const k1 = new Kit(402);
  for (let r = 0; r < 5; r++) {
    const x = -half + (r / 4) * len;
    for (let i = 0; i < 6; i++) beam(k1, arc(x, i), arc(x, i + 1), 0.1, 0.09, 'wood', { tint: r % 2 ? '#b49c86' : '#d8c4ac' });
  }
  beam(k1, [-half - 0.25, 0.3 + top, 0], [half + 0.35, 0.3 + top, 0], 0.14, 0.14, 'wood', { tint: '#b49c86' });
  // Stufe 2: Segeltuch (Halbschale) über den hinteren drei Feldern, Flicken; Gleitschiene aus Messing vor dem Tor
  const k2 = new Kit(403);
  // Korrekturrunde 4c: Segeltuch in Bahnen über das Dach (θ 0..π), Fugen dazwischen, Bahnen leicht versetzt und getönt; Saumleisten
  {
    // Bahnen als geschlossene Tafeln je Bogenstück (von außen und innen sichtbar), auf den Spanten aufliegend
    const n = 4, L = len * 0.82, gap = -0.05, bl = L / n - gap, seg = lo ? 5 : 8;
    const arcR = (x: number, j: number, r: number): V3 => { const a = Math.PI - (j / seg) * Math.PI; return [x, 0.3 + Math.sin(a) * top * r, Math.cos(a) * w * r]; };
    for (let i = 0; i < n; i++) {
      const cx = -0.25 - L / 2 + (i + 0.5) * (L / n), r = i % 2 ? 1.085 : 1.075;
      k2.add(clothSheet(cx - bl / 2, cx + bl / 2, r, lo ? 10 : 16, lo ? 3 : 5, top, w, 401 + i), 'canvas', { tint: i % 2 ? '#86a2bd' : '#ffffff', vary: 0.05, uv: 'keep', occlude: false });
      // Runde 16: Bahnen überlappen 5 cm (vorher 8 cm Spalt – von außen dunkle Streifen in den Innenraum)
      for (const sd of [-1, 1]) k2.add(chamferBox(bl, 0.06, 0.06, 0.01), 'rope', { pos: [cx, 0.36, sd * w * r], tint: '#c9b08a' });
    }
  }
  // Runde 16: Bahnen abwechselnd gebleichtes Leinen und verwaschenes Blaugrau (vorher Beige auf Beige – im Abendlicht bräunlich wie
  // das Holz), Flicken rostrot und ocker als Farbtupfer
  k2.add(chamferBox(0.5, 0.42, 0.03, 0.005), 'canvas', { pos: [-0.6, 1.25, w * 0.86], rot: [0.5, 0, 0], tint: '#c8603e' });
  k2.add(chamferBox(0.38, 0.3, 0.03, 0.005), 'canvas', { pos: [0.45, 0.95, -w * 0.92], rot: [-0.35, 0, 0], tint: '#d0a050' });
  for (const z of [-0.35, 0.35]) k2.add(chamferBox(1.7, 0.05, 0.07, 0.01), 'brass', { pos: [half + 0.55, 0.38, z] });
  k2.add(chamferBox(0.08, 0.12, 0.9, 0.01), 'brass', { pos: [half + 1.38, 0.4, 0] });
  // Stufe 3: Flaschenzug, Tau, Werkbank mit Ersatzflügel, Glimmlicht
  const k3 = new Kit(404);
  k3.add(lathe([[0.04, -0.05], [0.15, -0.04], [0.15, 0.04], [0.04, 0.05]], 10), 'brass', { pos: [half - 0.1, top + 0.1, 0], rot: [Math.PI / 2, 0, 0], uv: 'cyl' });
  rodBetween(k3, [half - 0.1, top - 0.05, 0.12], [half - 0.1, 0.95, 0.12], 0.016, 'rope', { occlude: false }, 3);
  k3.add(chamferBox(0.9, 0.08, 0.45, 0.02), 'wood', { pos: [-0.7, 0.88, -0.55], tint: '#fff2e0' });
  for (const x of [-1.05, -0.35]) k3.add(chamferBox(0.08, 0.55, 0.4, 0.02), 'wood', { pos: [x, 0.58, -0.55], tint: '#b49c86' });
  k3.add(chamferBox(1.3, 0.03, 0.36, 0.005), 'canvas', { pos: [-0.6, 0.98, -0.5], rot: [0, 0.1, 0.12] });
  k3.add(new THREE.OctahedronGeometry(0.12, 0), 'glow', { pos: [half + 0.05, top + 0.1, 0.42], tint: ACCENT[v], vary: 0, occlude: false });
  const g: ModelGeo = { stages: [st(atl(k0)), st(atl(k1)), st(atl(k2)), st(atl(k3))], ghost: base.ghost, ghostEdges: base.ghostEdges };
  let n = 0;
  for (const s of g.stages) if (s.matte) n += tris(s.matte);
  ART_STATS.schwingenhalle = n;
  return g;
}
