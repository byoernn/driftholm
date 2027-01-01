import { clearNoiseCache, fbm, hash2, mixn, sat, smooth, vnoise, worley } from './noise';
import { ART } from './config';

/**
 * M8: Generatoren der Materialtexturen (ohne Three, damit sie im Worker laufen). Stilziel „gemalte Handwerkstextur“: kräftige,
 * warme Grundfarben in ruhigen Großflächen, sichtbare Pinsel-/Maserungsstruktur, Schmutz in Fugen, helle Kanten an Erhebungen.
 * Jede Textur kachelt nahtlos. Ausgabe: Albedo sRGB, Normalen aus Höhe, ORM = R Verdeckung / G Rauheit / B Metall.
 */

/** Ausgabe eines Pixel-Generators (Farben sRGB 0..1) */
interface Px { r: number; g: number; b: number; h: number; rough: number; ao: number; metal: number; a: number }
type Gen = (u: number, v: number, p: Px) => void;

type RGB = readonly [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
function setMix(p: Px, a: RGB, b: RGB, t: number) { p.r = mixn(a[0], b[0], t); p.g = mixn(a[1], b[1], t); p.b = mixn(a[2], b[2], t); }
function mixTo(p: Px, c: RGB, t: number) { p.r = mixn(p.r, c[0], t); p.g = mixn(p.g, c[1], t); p.b = mixn(p.b, c[2], t); }
function mul(p: Px, k: number) { p.r *= k; p.g *= k; p.b *= k; }

// ---------- Paletten (eigene Werte, ART-DIRECTION Richtwerte erweitert um Schatten-/Lichttöne) ----------
const C = {
  grassDeep: hex('#4f7a34'), grassMid: hex('#82b04e'), grassLight: hex('#b8d068'), grassDry: hex('#b3a552'), soil: hex('#6e5134'),
  flowerA: hex('#f3ecd0'), flowerB: hex('#e8c24a'),
  rockA: hex('#a89c8e'), rockB: hex('#bdb2a2'), rockC: hex('#8a8076'), rockD: hex('#b4aca2'), rockE: hex('#9a8e80'), rockLight: hex('#e8e0d0'), crack: hex('#463a30'),
  soilDark: hex('#4a3524'), soilMid: hex('#7a5a3a'), pebble: hex('#a08a74'),
  woodDark: hex('#5e3d24'), woodMid: hex('#946640'), woodLight: hex('#c29062'),
  stoneA: hex('#b3a28e'), stoneB: hex('#9c8b78'), stoneC: hex('#c6b8a2'), stoneD: hex('#8d7f70'), mortar: hex('#5c5046'), mossDark: hex('#4b5a2c'),
  brass: hex('#c9a24a'), brassDark: hex('#8a6a2a'), brassLight: hex('#efd58a'), patina: hex('#5f9180'),
  iron: hex('#4c4844'), ironLight: hex('#77706a'), rust: hex('#8a4e2c'),
  canvas: hex('#ece0c4'), canvasDirt: hex('#bba680'), canvasSeam: hex('#a8936e'),
  rope: hex('#cdb88a'), ropeDark: hex('#7d6a48'),
  barkDark: hex('#3e2a1e'), bark: hex('#6a4c36'), barkLight: hex('#8f7158'), lichen: hex('#9aa56a'),
  leafDark: hex('#7c8c70'), leafMid: hex('#c4ccb6'), leafLight: hex('#f4f6e6'),
} as const;

// ---------- Generatoren ----------

/** Wiese: ruhige Großflächen (gemalt), weiche Büschel, kurze Pinselstriche; feine Halme fast nur in der Normalen. */
const grass: Gen = (u, v, p) => {
  const big = fbm(u, v, 2, 3, 11);
  const mid = fbm(u, v, 6, 2, 12);
  const c = worley(u, v, 12, 12, 5);
  const tuft = 1 - sat(c.f1 / 0.8);
  const warp = vnoise(u * 12, v * 12, 12, 3);
  const stroke = vnoise(u * 48 + warp * 2.5, v * 14 + warp, 48, 9, 14);
  const blade = vnoise(u * 220, v * 70, 220, 4, 70);
  setMix(p, C.grassDeep, C.grassMid, 0.55 + (mid - 0.5) * 0.9 + (tuft - 0.5) * 0.25);
  mixTo(p, C.grassLight, smooth(0.55, 0.9, stroke) * 0.35 + smooth(0.6, 0.8, big) * 0.2);
  mixTo(p, C.grassDry, smooth(0.58, 0.78, big) * 0.35);
  mul(p, 0.94 + c.id * 0.08 + (blade - 0.5) * 0.06);
  const gap = smooth(0.7, 0.95, c.f1) * smooth(0.62, 0.4, mid) * 0.6;
  mixTo(p, C.soil, gap);
  // Blüten: ein Zufallspunkt je Rasterzelle (billiger als Zellrauschen)
  const fx = Math.floor(u * 30), fy = Math.floor(v * 30), fid = hash2(fx, fy, 77);
  if (fid < 0.035) {
    const d = Math.hypot(u * 30 - fx - 0.5, v * 30 - fy - 0.5);
    if (d < 0.14) mixTo(p, fid < 0.018 ? C.flowerA : C.flowerB, smooth(0.14, 0.05, d) * 0.9);
  }
  p.h = tuft * 0.35 + stroke * 0.25 + blade * 0.4 - gap * 0.4;
  p.ao = 0.7 + 0.3 * smooth(0, 0.6, p.h);
  p.rough = 0.9;
};

/** Fels: breite, verworfene Schichtbänder mit hellen Abbruchkanten, senkrechte Verwitterungsschlieren, Körnung (v = senkrecht). */
const rock: Gen = (u, v, p) => {
  const warp = fbm(u, v, 3, 3, 4);
  const s = v * 3 + warp * 0.9 + vnoise(u * 4, v * 2, 4, 2, 2) * 0.35;
  const layer = Math.floor(s), band = s - layer;
  const pal = [C.rockA, C.rockB, C.rockD, C.rockE, C.rockC];
  const base = pal[Math.floor(hash2(((layer % 5) + 5) % 5, 0, 41) * pal.length)];
  const next = pal[Math.floor(hash2(((layer % 5) + 6) % 5, 0, 41) * pal.length)];
  setMix(p, base, next, smooth(0.55, 1, band) * 0.45);
  const mott = fbm(u, v, 8, 3, 8);
  mul(p, 0.86 + mott * 0.28);
  // Abbruchkante oben hell, darunter schmale Schattenfuge
  const ledge = smooth(0.0, 0.1, band) * (1 - smooth(0.88, 1, band));
  mixTo(p, C.rockLight, smooth(0.0, 0.06, band) * (1 - smooth(0.06, 0.22, band)) * 0.5);
  mixTo(p, C.crack, (1 - ledge) * 0.12);
  // senkrechte Schlieren (Regen, Kalk) und wenige Risse
  const streak = vnoise(u * 28, v * 2 + warp, 28, 6, 2);
  mixTo(p, C.rockLight, smooth(0.72, 0.95, streak) * 0.18);
  mixTo(p, C.crack, smooth(0.3, 0.08, streak) * 0.2);
  const cr = Math.abs(vnoise(u * 10, v * 3 + warp * 2, 10, 15, 3) - 0.5);
  const crack = smooth(0.025, 0.0, cr) * smooth(0.45, 0.65, vnoise(u * 3, v * 3, 3, 33));
  mixTo(p, C.crack, crack * 0.7);
  const grit = vnoise(u * 256, v * 256, 256, 3);
  p.h = ledge * 0.2 + (1 - band) * 0.15 + mott * 0.35 + grit * 0.1 + streak * 0.12 - crack * 0.35;
  p.ao = 0.5 + 0.5 * sat(ledge * 0.7 + 0.35 - crack * 0.6);
  p.rough = 0.86 + grit * 0.1;
};

/** Erde der Inselkante: Krümel, Kiesel, Wurzelfäden. */
const soil: Gen = (u, v, p) => {
  const m = fbm(u, v, 6, 4, 31);
  setMix(p, C.soilDark, C.soilMid, smooth(0.25, 0.8, m));
  const c = worley(u, v, 14, 14, 3);
  const peb = smooth(0.42, 0.2, c.f1) * (c.id < 0.45 ? 1 : 0);
  mixTo(p, C.pebble, peb * (0.6 + c.id));
  const root = smooth(0.035, 0.0, Math.abs(vnoise(u * 9, v * 30, 9, 8, 30) - 0.5)) * 0.8;
  mixTo(p, C.woodDark, root * 0.6);
  p.h = m * 0.4 + peb * 0.6 + root * 0.2;
  p.ao = 0.55 + 0.45 * smooth(0.1, 0.7, p.h);
  p.rough = 0.95 - peb * 0.2;
};

/** Holz: Maserung längs v, Jahresring-Streifen, Fasern, seltene Äste. */
const wood: Gen = (u, v, p) => {
  const w = fbm(u, v, 2, 3, 61) * 3.5;
  const knot = worley(u, v, 3, 2, 17);
  const kd = knot.id < 0.35 ? smooth(0.32, 0.0, knot.f1) : 0;
  const g = u * 8 + w + kd * 3;
  const ring = Math.abs(((g % 1) + 1) % 1 - 0.5) * 2;
  const fiber = vnoise(u * 200, v * 8, 200, 5, 8);
  setMix(p, C.woodMid, C.woodLight, smooth(0.2, 0.95, ring) * 0.5 + fiber * 0.2 + fbm(u, v, 3, 2, 70) * 0.2);
  mixTo(p, C.woodDark, smooth(0.15, 0.0, ring) * 0.25 + kd * 0.55);
  mul(p, 0.88 + fbm(u, v, 4, 2, 9) * 0.24);
  p.h = ring * 0.5 + fiber * 0.3 - kd * 0.3;
  p.ao = 0.7 + 0.3 * ring;
  p.rough = 0.78 + fiber * 0.15;
};

/** Mauerwerk: versetzte Quader mit gefasten Kanten, abgeplatzte Ecken, dunkle Fugen mit Moos unten. */
const stone: Gen = (u, v, p) => {
  const rows = 4, row = Math.floor(v * rows), rv = v * rows - row;
  const per = 3, off = (row % 2) * 0.5 + hash2(row, 0, 5) * 0.3;
  const x = u * per + off, col = Math.floor(x), cu = x - col;
  const bid = hash2(((col % per) + per) % per, row, 9);
  const jit = (hash2(((col % per) + per) % per, row, 12) - 0.5) * 0.25;
  const du = Math.min(cu - Math.max(0, jit), 1 - cu) / per, dv = Math.min(rv, 1 - rv) / rows;
  const d = Math.min(du * 1.0, dv * 1.0);
  const chip = fbm(u, v, 16, 3, 44);
  const edge = smooth(0.006, 0.03 + chip * 0.02, d);
  const pal = [C.stoneA, C.stoneB, C.stoneC, C.stoneD];
  const b = pal[Math.floor(bid * 4)];
  setMix(p, b, C.stoneC, fbm(u, v, 8, 4, 2) * 0.35);
  mul(p, 0.88 + bid * 0.2);
  mixTo(p, C.mortar, (1 - edge) * 0.85);
  mixTo(p, C.mossDark, (1 - edge) * smooth(0.5, 0.15, rv) * smooth(0.45, 0.65, fbm(u, v, 5, 2, 7)) * 0.8);
  p.h = edge * (0.75 + chip * 0.25);
  p.ao = 0.45 + 0.55 * edge;
  p.rough = 0.9;
};

/** Messing: gehämmerte Dellen, Kratzer, Grünspan in Senken. */
const brass: Gen = (u, v, p) => {
  const c = worley(u, v, 10, 10, 71);
  const dent = c.f1;
  const m = fbm(u, v, 5, 4, 3);
  setMix(p, C.brassDark, C.brass, smooth(0.2, 0.75, m));
  mixTo(p, C.brassLight, smooth(0.25, 0.6, dent) * 0.3);
  const scratch = smooth(0.02, 0, Math.abs(vnoise(u * 3, v * 60, 3, 5, 60) - 0.5)) * smooth(0.6, 0.8, vnoise(u * 8, v * 8, 8, 6));
  mixTo(p, C.brassLight, scratch * 0.6);
  const pat = smooth(0.58, 0.72, fbm(u, v, 4, 4, 19) + (0.4 - dent) * 0.3);
  mixTo(p, C.patina, pat * 0.85);
  p.h = 0.6 - dent * 0.4 + m * 0.1;
  p.metal = (1 - pat) * 0.45;
  p.rough = mixn(0.32 + m * 0.2, 0.8, pat);
  p.ao = 0.7 + 0.3 * smooth(0, 0.5, dent);
};

/** Eisen: dunkel, fleckiger Rost, Hammerschlag. */
const iron: Gen = (u, v, p) => {
  const m = fbm(u, v, 6, 4, 13);
  setMix(p, C.iron, C.ironLight, smooth(0.35, 0.8, m) * 0.6);
  const r = smooth(0.55, 0.75, fbm(u, v, 4, 4, 29));
  mixTo(p, C.rust, r * 0.8);
  const c = worley(u, v, 12, 12, 3);
  p.h = 0.5 - c.f1 * 0.3 + r * 0.1;
  p.metal = 0.4 - r * 0.3;
  p.rough = 0.5 + r * 0.4;
  p.ao = 0.85;
};

/** Segeltuch: Gewebe, Flecken, sonnengebleichte Bahnen. */
const canvas: Gen = (u, v, p) => {
  const t = 96;
  const wx = Math.sin(u * Math.PI * 2 * t), wy = Math.sin(v * Math.PI * 2 * t);
  const weave = 0.5 + 0.25 * (wx * (wy > 0 ? 1 : -1)) + 0.25 * wy * 0.5;
  const dirt = smooth(0.5, 0.8, fbm(u, v, 4, 5, 51));
  setMix(p, C.canvas, C.canvasDirt, dirt * 0.7);
  mul(p, 0.92 + weave * 0.1 + fbm(u, v, 2, 2, 5) * 0.08);
  const seam = smooth(0.012, 0, Math.abs(((u * 2) % 1) - 0.5) - 0.48);
  mixTo(p, C.canvasSeam, seam * 0.7);
  p.h = weave * 0.5 + seam * 0.3;
  p.rough = 0.95;
  p.ao = 0.85 + weave * 0.15;
};

/** Tau: schräge Litzen. */
const rope: Gen = (u, v, p) => {
  const s = ((u * 3 + v * 6) % 1 + 1) % 1;
  const strand = Math.sin(s * Math.PI);
  const fiber = vnoise(u * 64, v * 128, 64, 3, 128);
  setMix(p, C.ropeDark, C.rope, smooth(0.1, 0.8, strand) * (0.85 + fiber * 0.15));
  p.h = strand * 0.8 + fiber * 0.2;
  p.ao = 0.5 + 0.5 * strand;
  p.rough = 0.95;
};

/** Rinde: senkrechte Furchen (v = Stammrichtung), Flechten. */
const bark: Gen = (u, v, p) => {
  const c = worley(u, v, 7, 2, 23, 0.9);
  const ridge = smooth(0.0, 0.25, c.f2 - c.f1);
  const m = fbm(u, v, 6, 3, 8);
  setMix(p, C.barkDark, C.bark, ridge);
  mixTo(p, C.barkLight, smooth(0.6, 1, ridge * m * 1.4) * 0.5);
  mixTo(p, C.lichen, smooth(0.68, 0.8, fbm(u, v, 5, 3, 91)) * ridge * 0.7);
  p.h = ridge * 0.8 + m * 0.2;
  p.ao = 0.45 + 0.55 * ridge;
  p.rough = 0.95;
};

/**
 * Laub (fast neutral, Farbe kommt aus der Vertex-Tönung): einzelne Blätter (spitz-ovale Form, Mittelrippe) in zwei Lagen,
 * dazwischen Lücken (Alpha 0) – die Kronen werden dadurch durchbrochen statt geschlossen („Brokkoli“).
 */
const leafShape = (u: number, v: number, cells: number, seed: number) => {
  const c = worley(u, v, cells, cells, seed, 0.9);
  const ang = c.id * Math.PI * 2;
  const dx = u * cells - c.cx, dy = v * cells - c.cy;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const lx = (dx * ca + dy * sa) / 0.62, ly = (-dx * sa + dy * ca) / 0.3;
  // spitz-oval: Breite nimmt zu den Enden ab
  const w = 1 - lx * lx;
  const inside = w > 0 ? 1 - Math.abs(ly) / Math.max(1e-3, Math.sqrt(w)) : -1;
  return { inside, rib: Math.abs(ly), id: c.id, lx };
};
const leaves: Gen = (u, v, p) => {
  const a = leafShape(u, v, 5, 33), b = leafShape(u, v, 7, 34);
  const top = b.inside > 0 ? b : a;
  const cov = Math.max(a.inside, b.inside);
  const sun = fbm(u, v, 3, 3, 5);
  setMix(p, C.leafDark, C.leafMid, 0.35 + top.id * 0.45);
  mixTo(p, C.leafLight, smooth(0.2, 1, top.lx * 0.5 + 0.5) * (0.2 + sun * 0.4));
  // Mittelrippe heller, Rand dunkler
  mixTo(p, C.leafLight, smooth(0.12, 0.0, top.rib) * 0.35 * (cov > 0 ? 1 : 0));
  mul(p, 0.75 + 0.25 * smooth(0, 0.5, cov));
  if (top === b && a.inside > 0) mul(p, 1.05); else if (top === a && b.inside <= 0) mul(p, 0.92);
  p.a = smooth(-0.22, -0.06, cov);
  p.h = smooth(0, 0.6, cov) * 0.8 + (top === b ? 0.2 : 0) - smooth(0.1, 0, top.rib) * 0.15;
  p.ao = 0.6 + 0.4 * smooth(0, 0.5, cov);
  // Runde 24b: matt (Astra: weniger glänzend)
  p.rough = 0.95;
};

/**
 * Runde 15 – Basalt (Glutriff): feinkörnig dunkel, Blasenporen, ein Netz feiner Abkühlungsrisse (Zellkanten), schwache plattige
 * Lagen; in den Rissen dunkel (dort glimmt im Shader die Glut). Neutral grau – der Ton kommt aus den Vertex-Farben.
 */
const basalt: Gen = (u, v, p) => {
  const m = fbm(u, v, 5, 4, 91);
  const g = 0.5 + (m - 0.5) * 0.35;
  p.r = g; p.g = g; p.b = g * 1.03;
  const grain = vnoise(u * 180, v * 180, 180, 7, 180);
  mul(p, 0.9 + grain * 0.2);
  // plattige Absonderung: flache, unregelmäßige Lagen (v = senkrecht)
  const plate = vnoise(u * 3, v * 9 + fbm(u, v, 3, 2, 92) * 1.5, 3, 93, 9);
  mul(p, 0.94 + smooth(0.45, 0.7, plate) * 0.1);
  // Abkühlungsrisse: Kanten eines verzerrten Zellmusters, dazu feine Haarrisse
  // Runde 16: zwei Ebenen statt eines gleichmäßigen Netzes – wenige große Hauptrisse (stark verzerrt, mal kräftig, mal fast
  // verschwunden) und kleinere Zellen nur stellenweise; aus der Nähe wirkte das Einzelnetz wie Pflaster
  const wu = u + (fbm(u, v, 4, 2, 94) - 0.5) * 0.16, wv = v + (fbm(u, v, 4, 2, 95) - 0.5) * 0.16;
  const c = worley(wu, wv, 5, 5, 96);
  const big = smooth(0.06, 0.0, c.f2 - c.f1) * (0.35 + 0.65 * smooth(0.3, 0.7, vnoise(u * 5, v * 5, 5, 100)));
  const cid = c.id;
  const c2 = worley(wu * 1.0 + 0.13, wv, 12, 12, 108);
  const small = smooth(0.035, 0.0, c2.f2 - c2.f1) * smooth(0.45, 0.75, vnoise(u * 7, v * 7, 7, 109)) * 0.7;
  const edge = Math.max(big, small);
  const hair = smooth(0.02, 0.0, Math.abs(vnoise(u * 14, v * 14, 14, 97, 14) - 0.5)) * 0.6;
  const crack = Math.max(edge, hair * smooth(0.5, 0.7, vnoise(u * 4, v * 4, 4, 98)));
  mixTo(p, [0.1, 0.095, 0.1], crack * 0.5);
  // Blasenporen
  const ves = worley(u, v, 40, 40, 99);
  const pore = ves.id < 0.25 ? smooth(0.2, 0.06, ves.f1) * smooth(0.4, 0.65, fbm(u, v, 3, 2, 104)) : 0;
  mixTo(p, [0.2, 0.19, 0.19], pore * 0.6);
  p.h = 0.5 + (m - 0.5) * 0.3 + grain * 0.08 - crack * 0.45 - pore * 0.3 + (cid - 0.5) * 0.12;
  p.ao = 0.55 + 0.45 * sat(1 - crack * 0.8 - pore * 0.6);
  p.rough = 0.82 + grain * 0.1;
};

/** Runde 15 – Asche (Glutfels-Oberseite): feines graues Korn, Windrippeln, verstreute dunkle Schlackebrocken, kaum Kontrast. */
const ash: Gen = (u, v, p) => {
  const m = fbm(u, v, 4, 3, 101);
  const g = 0.55 + (m - 0.5) * 0.18;
  p.r = g * 1.02; p.g = g; p.b = g * 0.95;
  const grain = vnoise(u * 200, v * 200, 200, 8, 200);
  mul(p, 0.93 + grain * 0.14);
  const rip = Math.sin((u * 2 + v * 11 + fbm(u, v, 3, 2, 102) * 1.4) * Math.PI * 2) * 0.5 + 0.5;
  mul(p, 0.97 + rip * 0.06);
  // Schlacke: unregelmäßige dunkle Flecken (kein Punktraster), dazu feiner dunkler Grus
  const lump = smooth(0.6, 0.78, fbm(u + fbm(u, v, 4, 2, 105) * 0.15, v, 9, 3, 103)) * 0.6;
  const grit = smooth(0.78, 0.9, vnoise(u * 90, v * 90, 90, 106, 90)) * 0.35;
  mixTo(p, [0.26, 0.22, 0.21], Math.max(lump, grit));
  p.h = 0.45 + rip * 0.12 + grain * 0.1 + lump * 0.4;
  p.ao = 0.7 + 0.3 * sat(p.h);
  p.rough = 0.97;
};

/**
 * Runde 24b – Einzelstein: fugenloser, verwitterter graubrauner Werkstein für einzeln modellierte Quader (Sockel, Fundamente).
 * Prozedural nur als Rückfall (`?mat=proc`, Laden fehlgeschlagen); seit Runde 24c im Stil „neu“ die Kachel `stein-einzel`.
 */
const block: Gen = (u, v, p) => {
  const big = fbm(u, v, 2, 3, 61), mid = fbm(u, v, 7, 3, 62);
  setMix(p, C.stoneD, C.stoneA, 0.35 + (big - 0.5) * 0.8 + (mid - 0.5) * 0.5);
  // mineralische Flecken, wenige Flechten, Haarrisse
  mixTo(p, C.stoneC, smooth(0.62, 0.78, fbm(u, v, 11, 2, 63)) * 0.35);
  mixTo(p, C.lichen, smooth(0.74, 0.84, fbm(u, v, 5, 3, 64)) * 0.4);
  const crack = smooth(0.035, 0.0, Math.abs(fbm(u, v, 4, 3, 65) - 0.5)) * smooth(0.45, 0.6, fbm(u, v, 3, 2, 66));
  mixTo(p, C.mortar, crack * 0.55);
  p.h = 0.5 + (mid - 0.5) * 0.4 - crack * 0.3;
  p.ao = 1 - crack * 0.3;
  p.rough = 0.9;
};

/**
 * Runde 24b – Nahbereichs-Gras (seit Runde 24c die Kachel `gras-nah`; dieser Generator bleibt als Rückfall): Halmstriche –
 * gebündelt, unterschiedlich gerichtet (Hauptrichtung mit Streuung), oliv/stroh/dunkeloliv, dazwischen dunkle Lücken. Der
 * Geländeshader nutzt die Kachel nur relativ zu ihrem Mittelwert (ART.painted.near.mean) als Farbmodulation der Makro-Wiese.
 */
const NEAR_COLS: RGB[] = [hex('#5d6236'), hex('#737443'), hex('#948a55'), hex('#4a5030'), hex('#6a6c3c'), hex('#807a4c')];
let nearClump: Float32Array | null = null;
const grassNear: Gen = (u, v, p) => {
  const K = 18, cx = Math.floor(u * K), cy = Math.floor(v * K);
  if (!nearClump) { nearClump = new Float32Array(K * K); for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) nearClump[y * K + x] = fbm((x + 0.5) / K, (y + 0.5) / K, 3, 2, 71); }
  let best = 0, bt = 0, bc = 0;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const gx = cx + i, gy = cy + j, wx = ((gx % K) + K) % K, wy = ((gy % K) + K) % K;
    const clump = nearClump[wy * K + wx];
    const nb = clump > 0.45 ? 3 : 2;
    for (let b = 0; b < nb; b++) {
      const h1 = hash2(wx * 3 + b, wy, 72), h2 = hash2(wx, wy * 3 + b, 73), h3 = hash2(wx + b * 7, wy + 11, 74), h4 = hash2(wx + 5, wy + b * 5, 75);
      const ox = (gx + h1) / K, oy = (gy + h2) / K;
      const ang = 1.15 + (h3 - 0.5) * 1.9 + (clump - 0.5) * 1.2, len = (0.045 + h4 * 0.055) * (0.7 + clump * 0.6);
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const px = u - ox, py = v - oy;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len));
      const d = Math.hypot(px - dx * t * len, py - dy * t * len);
      const w = 0.009 * (1 - t * 0.8) + 0.001;
      const cov = smooth(w, w * 0.35, d);
      const z = cov * (0.55 + 0.45 * t) + h1 * 0.01;
      if (z > best) { best = z; bt = t; bc = Math.floor(hash2(wx + b, wy + b, 76) * NEAR_COLS.length); }
    }
  }
  const gap = fbm(u, v, 9, 2, 77);
  setMix(p, hex('#3f4226'), hex('#545532'), gap);
  if (best > 0) {
    const c = NEAR_COLS[bc];
    const tip = 0.82 + 0.3 * bt;
    mixTo(p, [c[0] * tip, c[1] * tip, c[2] * tip], Math.min(1, best * 1.6));
  }
  p.h = best;
  p.ao = 0.72 + 0.28 * Math.min(1, best * 1.6);
  p.rough = 0.95;
};

export type TexKey = 'grass' | 'rock' | 'soil' | 'wood' | 'stone' | 'brass' | 'iron' | 'canvas' | 'rope' | 'bark' | 'leaves' | 'basalt' | 'ash' | 'block' | 'grassNear';

const GENS: Record<TexKey, { gen: Gen; bump: number; big: boolean }> = {
  grass: { gen: grass, bump: 1.6, big: true },
  rock: { gen: rock, bump: 3, big: true },
  soil: { gen: soil, bump: 4, big: false },
  wood: { gen: wood, bump: 2.5, big: false },
  stone: { gen: stone, bump: 7, big: false },
  brass: { gen: brass, bump: 2, big: false },
  iron: { gen: iron, bump: 2, big: false },
  canvas: { gen: canvas, bump: 1.5, big: false },
  rope: { gen: rope, bump: 4, big: false },
  bark: { gen: bark, bump: 6, big: false },
  leaves: { gen: leaves, bump: 4, big: false },
  basalt: { gen: basalt, bump: 4, big: false },
  ash: { gen: ash, bump: 3, big: false },
  block: { gen: block, bump: 2, big: false },
  grassNear: { gen: grassNear, bump: 2, big: true },
};

/** Rohdaten einer gebackenen Textur (RGBA8): Albedo (sRGB), Normalen, ORM */
export interface RawTex { key: TexKey; size: number; alb: Uint8Array; nrm: Uint8Array; orm: Uint8Array }

/** Bäckt eine Textur: Generator je Pixel, Normalen aus der Höhe (Stärke `bump`). Ohne Three – läuft auch im Worker. */
export function bakeRaw(key: TexKey, size: number): RawTex {
  const { gen, bump } = GENS[key];
  const n = size * size;
  const alb = new Uint8Array(n * 4), orm = new Uint8Array(n * 4), nrm = new Uint8Array(n * 4);
  const hgt = new Float32Array(n);
  const p: Px = { r: 0, g: 0, b: 0, h: 0, rough: 0.8, ao: 1, metal: 0, a: 1 };
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      p.h = 0.5; p.rough = 0.85; p.ao = 1; p.metal = 0; p.a = 1;
      gen(u, v, p);
      const i = y * size + x, k = i * 4;
      alb[k] = sat(p.r) * 255; alb[k + 1] = sat(p.g) * 255; alb[k + 2] = sat(p.b) * 255; alb[k + 3] = sat(p.a) * 255;
      orm[k] = sat(p.ao) * 255; orm[k + 1] = sat(p.rough) * 255; orm[k + 2] = sat(p.metal) * 255; orm[k + 3] = 255;
      hgt[i] = p.h;
    }
  }
  normalsFromHeight(hgt, size, bump, nrm);
  clearNoiseCache();
  return { key, size, alb, nrm, orm };
}

// ---------- Runde 24: gemalte Materialkacheln (Auftrag 014) ----------

/**
 * Werkstoffe mit gemalter Eigenfarbe (Stil „neu“). Die Albedo kommt aus `src/art/material/` (Build-Vorstufe
 * `scripts/materialkacheln.py`), Normalen und ORM leitet `derivePainted` aus Masken der Albedo ab (Fugen, Risse, Fasern,
 * Patina) – nicht blind aus der Helligkeit. Runde 24c: dazu Einzelstein, Nahbereichs-Gras und Laub (zweite Lieferung).
 * Eisen, Tau, Rinde, Erde, Basalt und Asche bleiben prozedural.
 */
export const PAINTED_KEYS = ['grass', 'rock', 'wood', 'stone', 'brass', 'canvas', 'block', 'grassNear', 'leaves'] as const satisfies readonly TexKey[];
/** Fassung der Kacheln (ki-bruecke 177cc0a) und der Ableitung; gehört zum Cache-Fingerabdruck */
export const PAINTED_VERSION = 'k014-dbdee10-e1';
export const isPainted = (k: TexKey) => (PAINTED_KEYS as readonly TexKey[]).includes(k);

/** kachelnde Kastenunschärfe (zweimal ≈ Gauß), getrennt in x (rx) und y (ry) */
function blur(src: Float32Array, n: number, rx: number, ry: number): Float32Array {
  let a = src;
  for (let pass = 0; pass < 2; pass++) {
    if (rx > 0) {
      const o = new Float32Array(n * n), w = 2 * rx + 1;
      for (let y = 0; y < n; y++) {
        const row = y * n;
        let acc = 0;
        for (let i = -rx; i <= rx; i++) acc += a[row + ((i % n) + n) % n];
        for (let x = 0; x < n; x++) {
          o[row + x] = acc / w;
          acc += a[row + (x + rx + 1) % n] - a[row + ((x - rx) % n + n) % n];
        }
      }
      a = o;
    }
    if (ry > 0) {
      const o = new Float32Array(n * n), w = 2 * ry + 1;
      for (let x = 0; x < n; x++) {
        let acc = 0;
        for (let i = -ry; i <= ry; i++) acc += a[(((i % n) + n) % n) * n + x];
        for (let y = 0; y < n; y++) {
          o[y * n + x] = acc / w;
          acc += a[((y + ry + 1) % n) * n + x] - a[(((y - ry) % n + n) % n) * n + x];
        }
      }
      a = o;
    }
  }
  return a;
}

/**
 * Normalen und ORM zu einer gemalten Albedo (RGBA8, sRGB, kachelnd). Je Werkstoff eine Höhe aus Masken:
 * Stein – Fugen (lokal dunkle Linien) als Rinnen, Quader leicht gefast; Fels – Risse und Lagenkanten; Holz – Fasern quer zur
 * Maserung, längs gestreckt, Risse als Rillen; Messing – schwache Dellen, Patina matt und nicht metallisch; Tuch – Gewebe aus
 * der Bindung (die Fäden sind bei 256 px nicht mehr in der Albedo), Gras – schwache Halmstruktur. Lieber schwach als falsch.
 */
export function derivePainted(key: TexKey, n: number, rgba: Uint8Array): RawTex {
  const N = n * n, f = n / 256;
  const L = new Float32Array(N), G = new Float32Array(N);
  for (let i = 0, k = 0; i < N; i++, k += 4) {
    const r = rgba[k] / 255, g = rgba[k + 1] / 255, b = rgba[k + 2] / 255;
    L[i] = r * 0.3 + g * 0.55 + b * 0.15;
    G[i] = g - Math.max(r, b); // grünlich (Moos, Flechte, Patina) > 0
  }
  const R = (x: number) => Math.max(1, Math.round(x * f));
  const hgt = new Float32Array(N), ao = new Float32Array(N), rough = new Float32Array(N), metal = new Float32Array(N);
  let bump = 2;
  const alpha = new Float32Array(N).fill(1);
  const rgba2 = key === 'leaves' || key === 'block' ? new Uint8Array(rgba.length) : rgba; // Runde 24d/e: Laub, Einzelstein umgefärbt
  if (key === 'block') {
    // Runde 24c: Einzelstein (Kachel `stein-einzel`, fugenlos): Facetten der Pinselflächen schwach, Haarrisse und Ausbrüche
    // (lokal dunkle, schmale Stellen) als feine Rillen; Flechten rauer. Keine Fugen, keine Blockränder.
    const loc = blur(L, n, R(4), R(4));
    const C0 = new Float32Array(N);
    for (let i = 0; i < N; i++) C0[i] = smooth(-0.04, -0.12, L[i] - loc[i]);
    const C = blur(C0, n, R(1), R(1)), face = blur(L, n, R(2), R(2)), faceLo = blur(L, n, R(8), R(8));
    for (let i = 0; i < N; i++) {
      hgt[i] = 0.5 + (face[i] - faceLo[i]) * 1.1 - C[i] * 0.35;
      ao[i] = 1 - C[i] * 0.3; rough[i] = 0.88 + smooth(0.0, 0.05, G[i]) * 0.08;
    }
    bump = 2.5;
    // Runde 24e: Albedo-Kontrast um den Kachelmittelwert leicht erhöht (mineralische Flächen im Tageslicht lesbarer, nicht flach)
    const mu = [0, 0, 0];
    for (let i = 0, k = 0; i < N; i++, k += 4) for (let c = 0; c < 3; c++) mu[c] += rgba[k + c] / N;
    for (let i = 0, k = 0; i < N; i++, k += 4) {
      for (let c = 0; c < 3; c++) rgba2[k + c] = Math.round(Math.min(255, Math.max(0, mu[c] + (rgba[k + c] - mu[c]) * ART.painted.blockContrast)));
    }
  } else if (key === 'leaves') {
    // Runde 24c: Laub (Kachel `laub`): dunkle Lücken zwischen den Blattbüscheln werden durchsichtig (Alpha-Test im Material),
    // sonst wirken die Kronen geschlossen; Büschel leicht gewölbt, matt
    // Runde 24d: Nur die tiefsten Lücken werden durchsichtig (vorher ~11 %, nah wie Löcher); Farbe auf die Salbei-Oliv-Rampe
    const LG = ART.painted.leafGrade;
    const loc = blur(L, n, R(6), R(6)), lo = blur(L, n, R(14), R(14));
    const gap = new Float32Array(N), dk = new Float32Array(N);
    for (let i = 0; i < N; i++) { gap[i] = smooth(LG.hole[0], LG.hole[1], L[i] - loc[i]); dk[i] = smooth(-0.02, -0.07, L[i] - loc[i]); }
    const gapS = blur(gap, n, R(1), R(1));
    const srt = Float32Array.from(L).sort(), pc = (q: number) => srt[Math.floor(q * (N - 1))];
    const p10 = pc(0.1), p50 = pc(0.5), p90 = pc(0.9);
    const ramp = LG.ramp.map((h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16)));
    for (let i = 0, k = 0; i < N; i++, k += 4) {
      const lc = p50 + (L[i] - p50) * LG.contrast;
      const t = lc < p50 ? 0.5 * sat((lc - (p50 - (p50 - p10) * LG.contrast)) / ((p50 - p10) * LG.contrast)) : 0.5 + 0.5 * sat((lc - p50) / ((p90 - p50) * LG.contrast));
      const a = t < 0.5 ? ramp[0] : ramp[1], b = t < 0.5 ? ramp[1] : ramp[2], u = t < 0.5 ? t * 2 : t * 2 - 1;
      const g = 1 - dk[i] * (1 - LG.gapDark);
      for (let c = 0; c < 3; c++) rgba2[k + c] = Math.round(sat(((a[c] + (b[c] - a[c]) * u) * (1 - LG.keep) + rgba[k + c] * LG.keep) * g / 255) * 255);
    }
    for (let i = 0; i < N; i++) {
      const d = L[i] - loc[i];
      alpha[i] = gapS[i];
      hgt[i] = 0.5 + (loc[i] - lo[i]) * 1.2 + d * 0.6;
      ao[i] = 0.75 + 0.25 * smooth(-0.06, 0.02, d); rough[i] = 0.95;
    }
    bump = 1;
  } else if (key === 'grassNear') {
    // Runde 24c: Nahbereichs-Gras (Kachel `gras-nah`): Halmgruppen aus dem Hochpass, Lücken (Erde) tiefer; matt
    const loc = blur(L, n, R(2), R(2)), lo = blur(L, n, R(8), R(8));
    for (let i = 0; i < N; i++) {
      hgt[i] = (L[i] - loc[i]) * 1.4 + (loc[i] - lo[i]) * 0.6 + 0.5;
      ao[i] = 0.8 + 0.2 * smooth(-0.05, 0.05, L[i] - lo[i]); rough[i] = 0.95;
    }
    bump = 1.5;
  } else if (key === 'stone') {
    const loc = blur(L, n, R(6), R(6));
    const J0 = new Float32Array(N);
    for (let i = 0; i < N; i++) J0[i] = smooth(-0.03, -0.11, L[i] - loc[i]);
    const J = blur(J0, n, R(1), R(1)), face = blur(L, n, R(2), R(2)), faceLo = blur(L, n, R(8), R(8));
    for (let i = 0; i < N; i++) {
      hgt[i] = (1 - J[i]) * 0.8 + (face[i] - faceLo[i]) * 0.6;
      ao[i] = 1 - J[i] * 0.5; rough[i] = 0.88 + J[i] * 0.08;
    }
    bump = 3;
  } else if (key === 'rock') {
    const loc = blur(L, n, R(5), R(5));
    const C0 = new Float32Array(N);
    for (let i = 0; i < N; i++) C0[i] = smooth(-0.04, -0.13, L[i] - loc[i]);
    const C = blur(C0, n, R(1), R(1)), face = blur(L, n, R(2), R(2)), faceLo = blur(L, n, R(10), R(10));
    for (let i = 0; i < N; i++) {
      hgt[i] = (1 - C[i]) * 0.6 + (face[i] - faceLo[i]) * 0.8;
      ao[i] = 1 - C[i] * 0.45; rough[i] = 0.86 + smooth(0.0, 0.05, G[i]) * 0.08;
    }
    bump = 2.5;
  } else if (key === 'wood') {
    // Maserung senkrecht im Bild (= v, längs am Bauteil): quer (x) Hochpass, längs (y) gestreckt
    const across = blur(L, n, R(4), 0), loc = blur(L, n, R(5), R(5));
    const hp = new Float32Array(N), C0 = new Float32Array(N);
    for (let i = 0; i < N; i++) { hp[i] = L[i] - across[i]; C0[i] = smooth(-0.05, -0.14, L[i] - loc[i]); }
    const fib = blur(hp, n, 0, R(5)), C = blur(C0, n, 0, R(2));
    for (let i = 0; i < N; i++) {
      hgt[i] = 0.5 + fib[i] * 2.0 - C[i] * 0.5;
      ao[i] = 1 - C[i] * 0.45; rough[i] = 0.8 + (0.5 - L[i]) * 0.15;
    }
    bump = 2.5;
  } else if (key === 'brass') {
    const loc = blur(L, n, R(4), R(4)), P = blur(G, n, R(1), R(1));
    for (let i = 0; i < N; i++) {
      const pat = smooth(-0.02, 0.04, P[i]), ox = smooth(0.38, 0.2, L[i]);
      hgt[i] = 0.5 + (L[i] - loc[i]) * 0.8 - pat * 0.15;
      metal[i] = (1 - pat) * (0.5 - ox * 0.25);
      rough[i] = mixn(0.38 + ox * 0.3, 0.85, pat);
      ao[i] = 0.9 + 0.1 * (1 - ox);
    }
    bump = 1.5;
  } else if (key === 'canvas') {
    const t = 96;
    const stain = blur(L, n, R(6), R(6));
    for (let y = 0; y < n; y++) {
      const wy = Math.sin(((y + 0.5) / n) * Math.PI * 2 * t);
      for (let x = 0; x < n; x++) {
        const i = y * n + x, wx = Math.sin(((x + 0.5) / n) * Math.PI * 2 * t);
        const weave = 0.5 + 0.25 * (wx * (wy > 0 ? 1 : -1)) + 0.125 * wy;
        hgt[i] = weave * 0.5 + (L[i] - stain[i]) * 0.5;
        ao[i] = 0.86 + weave * 0.14; rough[i] = 0.95;
      }
    }
    bump = 1.5;
  } else {
    // Gras: schwache Halmstruktur aus dem Hochpass, Erde etwas rauer
    const loc = blur(L, n, R(3), R(3)), lo = blur(L, n, R(10), R(10));
    for (let i = 0; i < N; i++) {
      hgt[i] = (L[i] - loc[i]) * 1.2 + (loc[i] - lo[i]) * 0.5 + 0.5;
      ao[i] = 0.78 + 0.22 * smooth(-0.05, 0.05, L[i] - lo[i]); rough[i] = 0.9 + smooth(0.0, -0.04, G[i]) * 0.06;
    }
    bump = 1.2;
  }
  const alb = new Uint8Array(N * 4), orm = new Uint8Array(N * 4), nrm = new Uint8Array(N * 4);
  for (let i = 0, k = 0; i < N; i++, k += 4) {
    alb[k] = rgba2[k]; alb[k + 1] = rgba2[k + 1]; alb[k + 2] = rgba2[k + 2]; alb[k + 3] = Math.round(sat(alpha[i]) * 255);
    orm[k] = sat(ao[i]) * 255; orm[k + 1] = sat(rough[i]) * 255; orm[k + 2] = sat(metal[i]) * 255; orm[k + 3] = 255;
  }
  normalsFromHeight(hgt, n, bump, nrm);
  return { key, size: n, alb, nrm, orm };
}

/** Normalen aus der Höhe (Zentraldifferenzen, kachelnd); Stärke unabhängig von der Auflösung */
function normalsFromHeight(hgt: Float32Array, size: number, bump: number, nrm: Uint8Array) {
  const s = bump * size / 256;
  for (let y = 0; y < size; y++) {
    const yu = ((y + 1) % size) * size, yd = ((y - 1 + size) % size) * size, yr = y * size;
    for (let x = 0; x < size; x++) {
      const xl = (x - 1 + size) % size, xr = (x + 1) % size;
      const dx = (hgt[yr + xr] - hgt[yr + xl]) * s, dy = (hgt[yu + x] - hgt[yd + x]) * s;
      const l = Math.hypot(dx, dy, 1);
      const k = (yr + x) * 4;
      nrm[k] = (-dx / l * 0.5 + 0.5) * 255; nrm[k + 1] = (-dy / l * 0.5 + 0.5) * 255; nrm[k + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[k + 3] = 255;
    }
  }
}

/** Kantenlänge einer Textur */
export const texSize = (key: TexKey) => (GENS[key].big ? ART.texBig : ART.texSmall);
export const TEX_KEYS = Object.keys(GENS) as TexKey[];

/** Fingerabdruck der Generatoren (Quelltext + Größen): ändert sich ein Generator, verfällt der Textur-Cache von selbst */
export function texVersion(): string {
  let src = bakeRaw.toString() + normalsFromHeight.toString() + derivePainted.toString() + PAINTED_VERSION + ART.texBig + ':' + ART.texSmall;
  for (const k of TEX_KEYS) src += k + GENS[k].bump + GENS[k].gen.toString();
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + src.length.toString(36);
}

/** Runde 14: Textur bilinear (kachelnd) auf `size` hochrechnen – Vorschau beim allerersten Start */
export function upscaleRaw(r: RawTex, size: number): RawTex {
  if (r.size === size) return r;
  const up = (src: Uint8Array) => {
    const out = new Uint8Array(size * size * 4), s = r.size, f = s / size;
    for (let y = 0; y < size; y++) {
      const fy = (y + 0.5) * f - 0.5, y0 = Math.floor(fy), ty = fy - y0;
      const ya = ((y0 % s) + s) % s, yb = (ya + 1) % s;
      for (let x = 0; x < size; x++) {
        const fx = (x + 0.5) * f - 0.5, x0 = Math.floor(fx), tx = fx - x0;
        const xa = ((x0 % s) + s) % s, xb = (xa + 1) % s;
        const a = (ya * s + xa) * 4, b = (ya * s + xb) * 4, c = (yb * s + xa) * 4, d = (yb * s + xb) * 4, o = (y * size + x) * 4;
        for (let k = 0; k < 4; k++) out[o + k] = (src[a + k] * (1 - tx) + src[b + k] * tx) * (1 - ty) + (src[c + k] * (1 - tx) + src[d + k] * tx) * ty;
      }
    }
    return out;
  };
  return { key: r.key, size, alb: up(r.alb), nrm: up(r.nrm), orm: up(r.orm) };
}
