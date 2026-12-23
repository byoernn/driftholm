import { fbm, makeNoise2D, rng } from '../core/math';
import { TUNING } from '../config/tuning';

/**
 * M8 Runde 2 – Inselform als Bruchstück einer Landschaft (nur `?art=neu`). Reine Rechnung ohne Three, damit sie im Unit-Test läuft.
 *
 * - Umriss: Bruchkanten (gerade Abbrüche zwischen Eckpunkten), Buchten, gezackte Feinkante. Immer innerhalb des alten Umrisses,
 *   nie enger als die Schutzzonen (Bauplätze, Herzstein, Steg, Fundorte) es erlauben.
 * - Oberseite: Hügel, Mulden, weiche Terrassen, Felsrippen, ein Randprofil, das an Abbruchkanten hoch steht; dazu Großformen
 *   (Felsrücken/Kuppen mit einer steilen Seite). Eine Steigungsbegrenzung auf den Netzkanten hält alles laufbar.
 * - Schutzzonen behalten exakt die bisherige Höhe (Bauplätze eben, Herzstein/Steg unverändert); dazwischen weicher Übergang.
 * - `heightAt` liest das Dreiecksnetz der Oberseite (dieselben Punkte wie der Collider) – Optik, Collider und Platzierung stimmen.
 */

export interface Protect { x: number; z: number; rIn: number; rOut: number   /** Bauplatz (Runde 4): innen exakt eben auf der Höhe der Mitte, Übergang über 2,5 m – kein schräger Platz, keine Mulde */
  flat?: boolean;
}
export interface TerrainSpec {
  protect: Protect[];
  /** Winkelfenster ohne Buchten und ohne Randanhebung (rad) */
  quietAng: { a: number; half: number }[];
  /** Richtungen zu Nachbarinseln: dort ein gerader Abbruch (rad) */
  facing: number[];
  /** Reliefstärke 0..1 */
  relief: number;
}

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixn = (a: number, b: number, t: number) => a + (b - a) * t;
const wrapA = (a: number) => ((a % TAU) + TAU) % TAU;
const angDist = (a: number, b: number) => Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI);

/** Schutzzonen und Abbruchrichtungen je Insel aus den Spielwerten (nur gelesen). */
export function terrainSpec(seed: number, radius: number): TerrainSpec {
  const relief = seed >= 1000 ? 1 : Math.min(1, Math.max(0.45, radius / 24));
  const spec: TerrainSpec = { protect: [], quietAng: [], facing: [], relief };
  if (seed >= 1000) return spec; // Ferninseln: nur Kulisse
  const dock = TUNING.travel.dock.angleDeg * DEG;
  const polar = (r: number, deg: number, rIn: number, rOut: number) => spec.protect.push({ x: Math.cos(deg * DEG) * r, z: Math.sin(deg * DEG) * r, rIn, rOut });
  if (seed === 3) {
    const B = TUNING.build;
    for (const s of B.sockets) spec.protect.push({ x: s.x, z: s.z, rIn: B.socketRadius + 0.9, rOut: B.socketRadius + 6.5, flat: true });
    spec.protect.push({ x: 0, z: 0, rIn: TUNING.heart.radius + 1.8, rOut: TUNING.heart.radius + 7 });
    const P = TUNING.player;
    spec.protect.push({ x: P.spawnX, z: P.spawnZ, rIn: 1.5, rOut: 5 });
    const pad = TUNING.glider.padAngleDeg;
    for (let k = 0; k <= 14; k += 2) polar(radius * 1.1 - k, pad, 2.6, 8);
    spec.quietAng.push({ a: pad * DEG, half: 16 * DEG });
    for (const r of TUNING.relics.spawns) if (r.island === 'home') polar(r.r, r.angleDeg, 1.5, 5);
    for (const f of TUNING.progress.finds) {
      if (f.island !== 'home') continue;
      if (f.ledge) spec.quietAng.push({ a: f.ledge.deg * DEG, half: (f.ledge.notchHalfDeg + 16) * DEG });
      else polar(f.r, f.deg, 1.5, 5);
    }
    spec.facing.push(dock);
    return spec;
  }
  // Ankerinseln (Mooszahn = A, B–E), Wrack: Fundorte, Mitte, Abbruch zur Heimatinsel
  const mid = { x: 0, z: 0, rIn: 2, rOut: 6 };
  spec.protect.push(mid);
  const id = seed === TUNING.neighborIsland.seed ? 'A' : TUNING.travel.nodes.find((n) => n.anchor?.seed === seed)?.id;
  if (id) {
    const isl = id === 'A' ? 'neighbor' : id;
    // Fundorte im Übergang der Mitte (z. B. E1): breiterer Übergang, sonst entsteht zwischen den beiden flachen Kreisen ein Steilstück
    for (const r of TUNING.relics.spawns) if (r.island === isl) polar(r.r, r.angleDeg, 1.5, r.r < mid.rOut ? 8 : 5);
    for (const f of TUNING.progress.finds) if (f.island === isl && !f.ledge) polar(f.r, f.deg, 1.5, 5);
    const WF = TUNING.travel.visual.waterfall;
    if (WF.node === id) spec.quietAng.push({ a: wrapA(dock + Math.PI + WF.offsetDeg * DEG), half: 14 * DEG });
  }
  spec.facing.push(wrapA(dock + Math.PI));
  return spec;
}

export interface Terrain {
  /** neuer Randradius (≤ alter Rand) */
  edge: (a: number) => number;
  /** Höhe der Randkante in Richtung a */
  rimY: (a: number) => number;
  /** Höhe auf dem Dreiecksnetz (wie der Collider) */
  heightAt: (x: number, z: number) => number;
  /** freiliegender Fels der Großformen 0..1 (für Material und Felsblöcke) */
  rockAt: (x: number, z: number) => number;
  /** Großformen (Felsrücken): Mitte, Richtung, halbe Länge, Höhe, Breite der steilen Seite */
  forms: { x: number; z: number; ux: number; uz: number; len: number; h: number; ws: number; wg: number }[];
  rings: number;
  segs: number;
  /** Höhen des Netzes: Mitte, dann Ring 1..rings je segs Punkte */
  center: number;
  H: Float32Array;
  /** Randradius-Tabelle (TAB Winkel) */
  E: Float32Array;
}

const TAB = 720;
/** Runde 15: vorab berechnete (gecachte) Terrain-Daten – Randtabelle, Netzhöhen, Mitte, Großformen (je 8 Werte) */
export interface TerrainPre { E: Float32Array; H: Float32Array; center: number; forms: Float32Array }
/** Großformen flach (für den Cache) */
export const flatForms = (t: Terrain) => new Float32Array(t.forms.flatMap((f) => [f.x, f.z, f.ux, f.uz, f.len, f.h, f.ws, f.wg]));

/**
 * Baut Umriss und Relief. `oldEdge`/`oldHeight` sind die bisherigen Funktionen der Insel: In Schutzzonen bleibt die alte Höhe,
 * der neue Rand liegt nie außerhalb des alten.
 */
export function buildTerrain(seed: number, radius: number, oldEdge: (a: number) => number, oldHeight: (x: number, z: number) => number,
  res: { rings: number; segs: number }, spec = terrainSpec(seed, radius), pre?: TerrainPre): Terrain {
  const r = rng(seed * 7 + 13);
  const nE = makeNoise2D(seed + 31), nA = makeNoise2D(seed + 47), nB = makeNoise2D(seed + 59), nR = makeNoise2D(seed + 71);
  const ring = (n: (x: number, y: number) => number, a: number, k: number, o: number) => n(Math.cos(a) * k + o, Math.sin(a) * k + o);
  const quiet = (a: number, grow = 1) => spec.quietAng.some((q) => angDist(a, q.a) < q.half * grow) || spec.facing.some((f) => angDist(a, f) < 0.5 * grow);

  // Runde 15: mit `pre` (Cache) entfallen Umriss-, Großform- und Netzrechnung; die Zufallsfolge wird dann nicht gebraucht
  const outline = () => {
    // ---------- Umriss ----------
    const N = 7 + Math.floor(r() * 4);
    let angs: number[] = [];
    for (let k = 0; k < N; k++) angs.push(wrapA(((k + (r() - 0.5) * 0.6) / N) * TAU));
    const fw = 0.4;
    for (const f of spec.facing) {
      angs = angs.filter((a) => angDist(a, f) > fw * 1.4);
      angs.push(wrapA(f - fw), wrapA(f + fw));
    }
    angs.sort((a, b) => a - b);
    const verts = angs.map((a) => { const rad = oldEdge(a) * (0.955 + 0.045 * r()); return [Math.cos(a) * rad, Math.sin(a) * rad]; });
    const nBays = radius > 15 ? 2 : 1;
    const bays: { a: number; depth: number; w: number }[] = [];
    for (let i = 0, tries = 0; i < nBays && tries < 40; tries++) {
      const a = r() * TAU, depth = 0.08 + r() * 0.07, w = 0.14 + r() * 0.12;
      if (quiet(a, 1.4) || bays.some((b) => angDist(a, b.a) < 1.2)) continue;
      bays.push({ a, depth, w }); i++;
    }
    /** Mindestradius: Schutzzonen bleiben mit 1 m Abstand innerhalb */
    const need = (a: number) => {
      let n = 0;
      for (const p of spec.protect) {
        const d = Math.hypot(p.x, p.z);
        if (d < 1e-3) { n = Math.max(n, p.rOut + 1); continue; }
        const da = angDist(a, Math.atan2(p.z, p.x));
        const lat = d * Math.sin(da);
        if (da > Math.PI / 2 || lat > p.rOut) continue;
        n = Math.max(n, d * Math.cos(da) + Math.sqrt(p.rOut * p.rOut - lat * lat) + 1);
      }
      return n;
    };
    const E0 = new Float32Array(TAB);
    for (let t = 0; t < TAB; t++) {
      const a = (t / TAB) * TAU, ux = Math.cos(a), uz = Math.sin(a);
      let k = angs.length - 1;
      for (let i = 0; i < angs.length; i++) if (angs[i] <= a) k = i;
      const P1 = verts[k], P2 = verts[(k + 1) % verts.length];
      const dx = P2[0] - P1[0], dz = P2[1] - P1[1];
      const den = ux * dz - uz * dx;
      const old = oldEdge(a);
      const chord = Math.abs(den) > 1e-6 ? (P1[0] * dz - P1[1] * dx) / den : old;
      let v = mixn(Math.min(old, Math.max(chord, old * 0.8)), old, 0.22);
      v *= 1 + (ring(nE, a, 7, 3) - 0.5) * 0.045 + (ring(nE, a, 19, 9) - 0.5) * 0.02;
      for (const b of bays) v *= 1 - b.depth * smooth(1, 0, angDist(a, b.a) / b.w);
      v = Math.min(v, old);
      v = Math.max(v, Math.min(need(a), old));
      E0[t] = v;
    }
    return E0;
  };
  const E = pre ? pre.E : outline();
  const edge = (a: number) => {
    const f = (wrapA(a) / TAU) * TAB, i = Math.floor(f) % TAB, t = f - Math.floor(f);
    return mixn(E[i], E[(i + 1) % TAB], t);
  };

  // ---------- Randprofil: an Abbrüchen steht die Kante hoch ----------
  const liftAmp = Math.min(2.4, radius * 0.075);
  const rimY = (a: number) => {
    let lift = liftAmp * smooth(0.42, 0.72, ring(nR, a, 2.4, 5));
    for (const q of spec.quietAng) lift *= smooth(q.half, q.half * 1.8, angDist(a, q.a));
    return 0.1 + lift;
  };

  // ---------- Relief ----------
  const A = 2.0 * spec.relief;
  const step = 0.55 + 0.2 * spec.relief;
  const mask = (x: number, z: number) => {
    let m = 1;
    for (const p of spec.protect) m *= smooth(p.rIn, p.rOut, Math.hypot(x - p.x, z - p.z));
    return m;
  };
  const sc = 30 / Math.max(8, radius) * 0.5 + 0.5; // kleine Inseln: etwas feineres Relief
  const relief = (x: number, z: number) => {
    const base = (fbm(nA, x * 0.045 * sc + 11, z * 0.045 * sc - 4, 3) - 0.47) * 2.4 * A;
    const f = base / step, fi = Math.floor(f);
    const terr = (fi + smooth(0.16, 0.84, f - fi)) * step;
    const rn = 1 - Math.abs(fbm(nB, x * 0.07 * sc, z * 0.07 * sc, 2) * 2 - 1);
    return 0.45 + mixn(base, terr, 0.5) + Math.pow(rn, 5) * 0.75 * spec.relief;
  };
  // ---------- Großformen: Felsrücken und Kuppen mit einer steilen Seite (aus der Ferne lesbar) ----------
  const forms: { x: number; z: number; ux: number; uz: number; len: number; h: number; ws: number; wg: number }[] = [];
  if (pre) for (let i = 0; i + 7 < pre.forms.length; i += 8) {
    const F = pre.forms;
    forms.push({ x: F[i], z: F[i + 1], ux: F[i + 2], uz: F[i + 3], len: F[i + 4], h: F[i + 5], ws: F[i + 6], wg: F[i + 7] });
  }
  const nForms = pre ? 0 : seed >= 1000 ? 2 : radius > 20 ? 4 : radius > 10 ? 2 : 1;
  for (let tries = 0; forms.length < nForms && tries < 80; tries++) {
    const a = r() * TAU, d = 0.3 + r() * 0.42;
    const x = Math.cos(a) * d * oldEdge(a), z = Math.sin(a) * d * oldEdge(a);
    if (mask(x, z) < (tries < 50 ? 0.9 : 0.5) || forms.some((f) => Math.hypot(f.x - x, f.z - z) < radius * 0.4)) continue;
    const th = r() * Math.PI, h = (2.6 + r() * 2.2) * Math.max(0.55, spec.relief);
    forms.push({ x, z, ux: Math.cos(th), uz: Math.sin(th), len: radius * (0.1 + r() * 0.18), h, ws: h * 2.1, wg: h * 3.8 });
  }
  let rockOut = 0;
  const formH = (x: number, z: number) => {
    let out = 0;
    rockOut = 0;
    for (const f of forms) {
      const dx = x - f.x, dz = z - f.z;
      const t = dx * f.ux + dz * f.uz, s = -dx * f.uz + dz * f.ux;
      const along = smooth(f.len + f.wg * 0.6, f.len * 0.3, Math.abs(t));
      const across = s >= 0 ? smooth(f.ws, 0, s) : smooth(-f.wg, 0, s);
      const crest = Math.min(1, across * 1.3) * (0.85 + 0.3 * nR(x * 0.3, z * 0.3));
      out = Math.max(out, f.h * along * crest);
      // freiliegender Fels: steile Seite und Grat, mit ausgefranstem Rand
      const rk = (s >= 0 ? smooth(f.ws * 1.05, f.ws * 0.5, s) : smooth(-f.wg * 0.3, -f.wg * 0.05, s) * 0.8) * smooth(f.len + f.wg * 0.3, f.len * 0.5, Math.abs(t));
      rockOut = Math.max(rockOut, smooth(0.3, 0.6, rk + (nR(x * 0.5 + 9, z * 0.5) - 0.5) * 0.5));
    }
    return out;
  };
  const rockAt = (x: number, z: number) => { formH(x, z); return rockOut * mask(x, z); };
  const flats = spec.protect.filter((p) => p.flat).map((p) => ({ x: p.x, z: p.z, rIn: p.rIn, h: oldHeight(p.x, p.z) }));
  const baseH = (x: number, z: number) => {
    let h = oldHeight(x, z);
    for (const f of flats) {
      const w = smooth(f.rIn + 2.5, f.rIn, Math.hypot(x - f.x, z - f.z));
      if (w > 0) h = mixn(h, f.h, w);
    }
    return h;
  };
  const hA = (x: number, z: number) => {
    const a = Math.atan2(z, x), d = Math.hypot(x, z) / edge(a);
    const hn = mixn(relief(x, z) + formH(x, z), rimY(a), smooth(0.7, 1, d));
    const m = mask(x, z);
    return m >= 1 ? hn : mixn(baseH(x, z), hn, m);
  };

  const R = res.rings, S = res.segs;
  const H = pre ? pre.H : new Float32Array(R * S);
  const center = pre ? pre.center : hA(0, 0);
  if (!pre) {
    // ---------- Netz ----------
    for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
      const a = (j / S) * TAU, e = edge(a), rr = (i / R) * e;
      H[(i - 1) * S + j] = i === R ? rimY(a) : hA(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    // Steigungsbegrenzung auf den Netzkanten (laufbar bleibt laufbar): Schutzzonen und Rand stehen fest, der Rest gibt nach
    const fixed = new Uint8Array(R * S);
    const PX = new Float32Array(R * S), PZ = new Float32Array(R * S);
    for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
      const a = (j / S) * TAU, rr = (i / R) * edge(a), k = (i - 1) * S + j;
      PX[k] = Math.cos(a) * rr; PZ[k] = Math.sin(a) * rr;
      fixed[k] = i === R || mask(PX[k], PZ[k]) <= 0 ? 1 : 0;
    }
    const maxT = Math.tan(27 * DEG);
    // Kantenlängen (× maxT) vorab: je Punkt zur Nachbarspalte, zum nächsten Ring, diagonal
    const capJ = new Float32Array(R * S), capI = new Float32Array(R * S), capD = new Float32Array(R * S);
    for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
      const k = (i - 1) * S + j, kj = (i - 1) * S + ((j + 1) % S);
      capJ[k] = maxT * Math.hypot(PX[k] - PX[kj], PZ[k] - PZ[kj]);
      if (i < R) { capI[k] = maxT * Math.hypot(PX[k] - PX[k + S], PZ[k] - PZ[k + S]); capD[k] = maxT * Math.hypot(PX[kj] - PX[k + S], PZ[kj] - PZ[k + S]); }
    }
    let moved = 0;
    const lim = (k1: number, k2: number, cap: number) => {
      const dh = H[k1] - H[k2], ad = dh < 0 ? -dh : dh;
      if (ad <= cap) return;
      const ex = ad - cap;
      if (fixed[k1] && fixed[k2]) return;
      if (ex > 2e-3) moved++;
      // der höhere Punkt gibt nach (nur absenken, sonst wandern Hügel in die Schutzzonen); ist er fest, hebt sich der tiefere
      const hi = dh > 0 ? k1 : k2, lo = dh > 0 ? k2 : k1;
      if (!fixed[hi]) H[hi] -= ex; else H[lo] += ex;
    };
    // zweiter Durchgang je Dreieck (schiefe Dreiecke am Rand): Gefälle der Ebene begrenzen, feste Punkte bleiben.
    // Basis-Gradienten je Dreieck vorab (2 Dreiecke je Zelle: a,b,c und b,d,c)
    const maxG = Math.tan(34 * DEG), maxG2 = maxG * maxG;
    const TG = new Float32Array(R * S * 2 * 4);
    const prep = (t: number, k0: number, k1: number, k2: number) => {
      const ax = PX[k1] - PX[k0], az = PZ[k1] - PZ[k0], bx = PX[k2] - PX[k0], bz = PZ[k2] - PZ[k0];
      const det = ax * bz - az * bx;
      if (Math.abs(det) < 1e-6) return;
      TG[t] = bz / det; TG[t + 1] = -bx / det; TG[t + 2] = -az / det; TG[t + 3] = ax / det;
    };
    for (let i = 1; i < R; i++) for (let j = 0; j < S; j++) {
      const a = (i - 1) * S + j, b2 = (i - 1) * S + ((j + 1) % S), c = a + S, d = b2 + S;
      prep(a * 8, a, b2, c); prep(a * 8 + 4, b2, d, c);
    }
    const tri = (t: number, k0: number, k1: number, k2: number) => {
      const g1x = TG[t], g1z = TG[t + 1], g2x = TG[t + 2], g2z = TG[t + 3];
      for (let q = 0; q < 3; q++) {
        const k = q === 0 ? k0 : q === 1 ? k1 : k2;
        if (fixed[k]) continue;
        const dh1 = H[k1] - H[k0], dh2 = H[k2] - H[k0];
        const gx = dh1 * g1x + dh2 * g2x, gz = dh1 * g1z + dh2 * g2z;
        const gg = gx * gx + gz * gz;
        if (gg <= maxG2) return;
        // H[k] um t verschieben: g(t) = g + t·basis; kleinstes |t| mit |g(t)| = maxG (sonst bis zum Minimum)
        const dx = q === 0 ? -g1x - g2x : q === 1 ? g1x : g2x, dz = q === 0 ? -g1z - g2z : q === 1 ? g1z : g2z;
        const dd = dx * dx + dz * dz, gd = gx * dx + gz * dz;
        const disc = gd * gd - dd * (gg - maxG2);
        let tt = -gd / dd;
        if (disc > 0) { const sq = Math.sqrt(disc), r1 = (-gd - sq) / dd, r2 = (-gd + sq) / dd; tt = Math.abs(r1) < Math.abs(r2) ? r1 : r2; }
        H[k] += tt > 0.08 ? 0.08 : tt < -0.08 ? -0.08 : tt;
        if (tt > 2e-3 || tt < -2e-3) moved++;
      }
    };
    for (let it = 0; it < 70; it++) {
      moved = 0;
      for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
        const k = (i - 1) * S + j, kj = (i - 1) * S + ((j + 1) % S);
        lim(k, kj, capJ[k]);
        if (i < R) { lim(k, k + S, capI[k]); lim(kj, k + S, capD[k]); }
      }
      if (it < 30) { if (!moved) it = 29; continue; }
      for (let i = 1; i < R; i++) for (let j = 0; j < S; j++) {
        const a = (i - 1) * S + j, b2 = (i - 1) * S + ((j + 1) % S), c = a + S, d = b2 + S;
        tri(a * 8, a, b2, c); tri(a * 8 + 4, b2, d, c);
      }
      if (!moved) break;
    }
  }
  const v = (i: number, j: number) => (i === 0 ? center : H[(i - 1) * S + (j % S)]);
  /** Höhe im Dreieck des Netzes (gleiche Teilung wie die Indizes a,b,c / b,d,c) */
  const heightAt = (x: number, z: number) => {
    const a = wrapA(Math.atan2(z, x));
    const fi = Math.min(R, (Math.hypot(x, z) / edge(a)) * R), fj = (a / TAU) * S;
    const j0 = Math.floor(fj) % S, j1 = (j0 + 1) % S, tj = fj - Math.floor(fj);
    if (fi >= R) return mixn(v(R, j0), v(R, j1), tj);
    const i0 = Math.floor(fi), ti = fi - i0;
    if (i0 === 0) return center + (v(1, j0) - center) * ti * (1 - tj) + (v(1, j1) - center) * ti * tj;
    const a00 = v(i0, j0), b = v(i0, j1), c = v(i0 + 1, j0), d = v(i0 + 1, j1);
    return ti + tj <= 1 ? a00 + (b - a00) * tj + (c - a00) * ti : d + (c - d) * (1 - tj) + (b - d) * (1 - ti);
  };
  return { edge, rimY, heightAt, rockAt, forms, rings: R, segs: S, center, H, E };
}

/** Netzauflösung der Oberseite je Inselgröße (Ferninseln grob) */
export function terrainRes(seed: number, radius: number) {
  if (seed >= 1000) return { rings: 12, segs: 56 };
  return { rings: Math.round(Math.min(34, Math.max(12, radius * 1.15))), segs: Math.round(Math.min(144, Math.max(56, radius * 4.8)) / 4) * 4 };
}

/** Collider-Netz der Oberseite (Mitte + Ringe, gleiche Indizes wie die Darstellung) */
export function terrainCollider(t: Terrain): { vertices: Float32Array; indices: Uint32Array } {
  const R = t.rings, S = t.segs;
  const vtx = new Float32Array((1 + R * S) * 3);
  vtx[1] = t.center;
  for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) {
    const a = (j / S) * TAU, rr = (i / R) * t.edge(a), k = (1 + (i - 1) * S + j) * 3;
    vtx[k] = Math.cos(a) * rr; vtx[k + 1] = t.H[(i - 1) * S + j]; vtx[k + 2] = Math.sin(a) * rr;
  }
  const idx: number[] = [];
  const ringS = (i: number) => 1 + (i - 1) * S;
  for (let j = 0; j < S; j++) idx.push(0, ringS(1) + ((j + 1) % S), ringS(1) + j);
  for (let i = 1; i < R; i++) for (let j = 0; j < S; j++) {
    const a = ringS(i) + j, b = ringS(i) + ((j + 1) % S), c = ringS(i + 1) + j, d = ringS(i + 1) + ((j + 1) % S);
    idx.push(a, b, c, b, d, c);
  }
  return { vertices: vtx, indices: new Uint32Array(idx) };
}
