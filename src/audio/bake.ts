import { TUNING } from '../config/tuning';
import { rng } from '../core/math';

/**
 * M6 Stufe 3 (Spezifikation 4, 5.2): Klangrezepte und Klang-Bäckerei – DOM-frei.
 * Ein Rezept ist eine Funktion (Kit, Variante) → baut Knoten in `k.c` ab Zeit `k.t` nach `k.o`. Dieselbe Funktion spielt live
 * (Rückfall, bis gebacken; seltene Klänge immer) oder wird im OfflineAudioContext zu Varianten gebacken (n > 0).
 * Materialfamilien (eigen): Holz = Modal-Teiltöne 1 : 2,4 : 3,9 + Anschlag; Kristall = inharmonische Sinus 1 : 2,32 : 3,71 : 5,1
 * mit Schwebung; Glut = Poisson-Knistern + warmer Dreieckston; Messing = Bandpass-Klick + Federschwingen; Wind/Leinwand = gefiltertes
 * Rauschen; Feind = kalte Schwebung ohne warme Obertöne.
 */
export interface Kit {
  c: BaseAudioContext;
  /** Ziel */
  o: AudioNode;
  /** Startzeit */
  t: number;
  /** Rauschpuffer (2 s) */
  z: AudioBuffer;
  r: () => number;
  /** Tonhöhenfaktor (Zeitlupe live; gebacken immer 1) */
  p: number;
}
export type Bus = 'fx' | 'ui' | 'amb' | 'mus' | 'raw';
/** c Klasse · l Länge je Variante (s) · n gebackene Varianten (0 = nur live) · b Bus · e Echo-Anteil */
export interface Recipe { c: number; l: number; n: number; b: Bus; e?: number; f: (k: Kit, v: number) => void }

/** Ton mit Anschwellen und exponentiellem Ausklang */
export function tone(k: Kit, d: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, attack = 0.002, out: AudioNode = k.o) {
  const c = k.c, t = k.t + d, o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0 * k.p, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * k.p), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  return o;
}

/** gefiltertes Rauschen mit Filterfahrt f0 → f1 */
export function noise(k: Kit, d: number, dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, gain: number, attack = 0, out: AudioNode = k.o) {
  const c = k.c, t = k.t + d, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  n.buffer = k.z;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0 * k.p, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * k.p), t + dur);
  if (attack > 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); } else g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  // Review R6: Versatz nur so weit, dass der Puffer bis zum Ende reicht; längere Klänge laufen in Schleife (nichts abgeschnitten)
  const room = k.z.duration - dur - 0.03;
  if (room <= 0) n.loop = true;
  n.connect(f).connect(g).connect(out); n.start(t, k.r() * Math.max(0, room)); n.stop(t + dur + 0.02);
  return f;
}

/** Holz: kurzer Anschlag + drei Modal-Teiltöne 1 : 2,4 : 3,9 (Abklingen dec s) */
export function wood(k: Kit, d: number, f: number, dec: number, gain: number) {
  noise(k, d, 0.012, 'bandpass', f * 2.4, f * 2, 1.5, gain * 0.7);
  tone(k, d, 'sine', f, f * 0.985, dec, gain, 0.001);
  tone(k, d, 'sine', f * 2.4, f * 2.38, dec * 0.6, gain * 0.45, 0.001);
  tone(k, d, 'sine', f * 3.9, f * 3.86, dec * 0.4, gain * 0.22, 0.001);
}

/** Kristall: inharmonische Teiltöne 1 : 2,32 : 3,71 : 5,1, Grundton schwebt (±2 Hz) */
export function glass(k: Kit, d: number, f: number, dur: number, gain: number) {
  tone(k, d, 'sine', f, f, dur, gain, 0.003);
  tone(k, d, 'sine', f + 2, f + 2, dur * 0.9, gain * 0.6, 0.003);
  tone(k, d, 'sine', f * 2.32, f * 2.32, dur * 0.6, gain * 0.45, 0.002);
  tone(k, d, 'sine', f * 3.71, f * 3.71, dur * 0.4, gain * 0.28, 0.002);
  tone(k, d, 'sine', f * 5.1, f * 5.1, dur * 0.25, gain * 0.16, 0.002);
}

/** Glut: n Knister-Impulse (2–6 kHz) Poisson-artig verteilt über span s */
export function crackle(k: Kit, d: number, span: number, n: number, gain: number) {
  let at = d;
  for (let i = 0; i < n; i++) {
    at += -Math.log(1 - k.r() * 0.95) * span / n;
    const f = 2000 + k.r() * 4000;
    noise(k, at, 0.006 + k.r() * 0.008, 'highpass', f, f, 0.7, gain * (0.5 + k.r() * 0.5));
  }
}

/** Messing: Bandpass-Klick + Federschwingen */
export function brass(k: Kit, d: number, f: number, gain: number) {
  noise(k, d, 0.014, 'bandpass', f, f * 0.9, 6, gain);
  tone(k, d + 0.002, 'sine', f * 0.55, f * 0.53, 0.06, gain * 0.25, 0.001);
}

/** gezogener Sägezahn durch Bandpass (Knarzen von Holz und Tau): f0 → f1 linear über dur */
function saw(k: Kit, d: number, f0: number, f1: number, bp: number, q: number, gain: number, att: number, dur: number) {
  const c = k.c, t = k.t + d, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * k.p, t); o.frequency.linearRampToValueAtTime(f1 * k.p, t + dur * 0.9);
  f.type = 'bandpass'; f.frequency.value = bp * k.p; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + att); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(f).connect(g).connect(k.o); o.start(t); o.stop(t + dur + 0.01);
}

const V4 = [1, 0.94, 1.06, 0.97, 1.03];
const r = (c: number, l: number, n: number, b: Bus, f: Recipe['f'], e = 0): Recipe => ({ c, l, n, b, e, f });

export const R: Record<string, Recipe> = {
  // ---------- häufige Effekte (gebacken, Varianten) ----------
  /** bemannter Schuss: Anschlag + Körper + Messingmechanik; Nachhall über das Echo */
  shot: r(1, 0.22, 5, 'fx', (k, v) => {
    const q = V4[v % 5];
    noise(k, 0, 0.02, 'highpass', 2600 * q, 2400 * q, 0.7, 0.5);
    noise(k, 0, 0.17, 'lowpass', 3200 * q, 400, 0.9, 0.6);
    noise(k, 0, 0.12, 'bandpass', 900 * q, 600 * q, 1, 0.45);
    tone(k, 0, 'sine', 150 * q, 46, 0.17, 0.3);
    tone(k, 0.003, 'triangle', 430 * q, 190 * q, 0.07, 0.25);
    brass(k, 0.006, 3300 * q, 0.12);
  }, 0.12),
  /** Automatik-Schuss: eigene, leichtere Stimme */
  autoShot: r(3, 0.18, 4, 'fx', (k, v) => {
    const q = V4[v] * 1.12;
    noise(k, 0, 0.014, 'highpass', 3200 * q, 3000 * q, 0.7, 0.25);
    noise(k, 0, 0.11, 'lowpass', 3000 * q, 500, 0.8, 0.3);
    noise(k, 0, 0.08, 'bandpass', 1100 * q, 800 * q, 1, 0.3);
    tone(k, 0, 'sine', 200 * q, 80, 0.1, 0.15);
    tone(k, 0, 'triangle', 480 * q, 220 * q, 0.05, 0.12);
  }),
  gmg: r(1, 0.08, 4, 'fx', (k, v) => {
    noise(k, 0, 0.07, 'bandpass', 1100 + v * 160, 500, 2.5, 0.32);
    tone(k, 0, 'square', 180 + v * 14, 90, 0.05, 0.08);
  }),
  stepG: r(3, 0.12, 4, 'fx', (k, v) => {
    noise(k, 0, 0.09, 'bandpass', 900 + 150 * v, 700, 0.9, 0.35, 0.008);
    noise(k, 0.025, 0.06, 'highpass', 2500, 2000, 0.7, 0.06);
    tone(k, 0, 'sine', 95, 60, 0.05, 0.14);
  }),
  stepW: r(3, 0.1, 4, 'fx', (k, v) => {
    wood(k, 0, 300 * V4[v] * 1.1, 0.05, 0.28);
    tone(k, 0, 'sine', 90, 60, 0.04, 0.16);
  }),
  stepR: r(3, 0.1, 4, 'fx', (k, v) => {
    noise(k, 0, 0.04, 'bandpass', 2300 * V4[v], 1800, 1.4, 0.28);
    noise(k, 0, 0.06, 'lowpass', 700, 300, 0.7, 0.22);
    brass(k, 0.004, 4200 * V4[v], 0.05);
  }),
  land: r(1, 0.24, 2, 'fx', (k, v) => {
    tone(k, 0, 'sine', 110 - 10 * v, 42, 0.22, 0.45);
    wood(k, 0, 190 + 20 * v, 0.1, 0.25);
    noise(k, 0, 0.18, 'lowpass', 900, 150, 0.8, 0.45);
    noise(k, 0.01, 0.1, 'bandpass', 1500, 900, 0.9, 0.15);
  }),
  jump: r(3, 0.14, 2, 'fx', (k, v) => {
    noise(k, 0, 0.12, 'bandpass', 500 + 120 * v, 1500, 1.2, 0.22, 0.02);
    tone(k, 0, 'sine', 120, 90, 0.05, 0.12);
  }),
  hammer: r(3, 0.1, 4, 'fx', (k, v) => {
    wood(k, 0, 520 * V4[v], 0.05, 0.32);
    noise(k, 0, 0.05, 'bandpass', 1100 * V4[v], 850, 3, 0.35);
    tone(k, 0, 'sine', 175 * V4[v], 150, 0.07, 0.15);
  }),
  /** Bau fertig: kleine Glocke 1 : 2,76 : 5,4 */
  bell: r(1, 0.9, 4, 'fx', (k, v) => {
    const f = TUNING.audio.bellHz * [1, 1.004, 0.996, 1.008][v], d = 0.86;
    tone(k, 0, 'sine', f, f, d, 0.18, 0.004);
    tone(k, 0, 'sine', f + 1.5, f + 1.5, d * 0.8, 0.06, 0.004);
    tone(k, 0, 'sine', f * 2.76, f * 2.76, d * (0.55 + 0.05 * v), 0.06, 0.003);
    tone(k, 0, 'sine', f * 5.4, f * 5.4, d * 0.3, 0.03, 0.002);
  }, 0.2),
  creak: r(3, 0.4, 4, 'amb', (k, v) => {
    const p = V4[v] * (0.95 + 0.04 * v);
    saw(k, 0, 95 * p, (70 + 6 * v) * p, (560 + 40 * v) * p, 6, 0.25, 0.08, 0.39);
  }),
  /** Explosion (Glut): Druck + Grollen + Knistern im Ausklang */
  boom: r(2, 0.58, 4, 'fx', (k, v) => {
    const q = V4[v];
    noise(k, 0, 0.55, 'lowpass', 650 * q, 110, 0.8, 0.7);
    noise(k, 0, 0.3, 'bandpass', 750 * q, 300, 0.8, 0.45);
    tone(k, 0, 'sine', 92 * q, 38, 0.4, 0.35);
    noise(k, 0, 0.03, 'bandpass', 1800 * q, 900, 0.8, 0.35);
    crackle(k, 0.06, 0.4, 6 + v, 0.22);
  }, 0.22),
  /** Feind-Bolzen: kalte Schwebung, kein warmer Körper */
  bolt: r(2, 0.15, 3, 'fx', (k, v) => {
    const f = 1900 + 120 * v;
    tone(k, 0, 'sine', f, f * 0.82, 0.12, 0.08);
    tone(k, 0, 'sine', f * 1.13, f * 0.95, 0.12, 0.07);
    noise(k, 0, 0.12, 'bandpass', 2000, 1600, 3, 0.25);
  }),
  shield: r(2, 0.24, 4, 'fx', (k, v) => {
    const q = V4[v];
    tone(k, 0, 'sine', 300 * q, 140 * q, 0.15, 0.22);
    noise(k, 0, 0.08, 'lowpass', 1200 * q, 400, 0.7, 0.14);
    tone(k, 0.01, 'sine', 1240 * q, 1240 * q, 0.22, 0.03, 0.004);
  }),
  hit: r(1, 0.34, 3, 'fx', (k, v) => {
    const q = V4[v];
    tone(k, 0, 'triangle', 520 * q, 880 * q, 0.3, 0.22);
    noise(k, 0, 0.34, 'lowpass', 900 * q, 400, 0.7, 0.4);
  }),
  kill: r(1, 0.32, 2, 'fx', (k, v) => {
    tone(k, 0, 'triangle', 880, 880, 0.12, 0.18);
    tone(k, 0.09, 'triangle', v ? 1175 : 1320, v ? 1175 : 1320, 0.22, 0.16);
  }),
  click: r(1, 0.07, 3, 'ui', (k, v) => {
    noise(k, 0, 0.04, 'bandpass', 1800 * V4[v], 1200, 4, 0.35);
    tone(k, 0, 'triangle', 420 * V4[v], 380, 0.05, 0.12);
  }),
  /** ferner Vogelruf (eigene Form: zwei bis drei steigende Sinus-Chirps mit Flattern) */
  chirp: r(3, 0.38, 2, 'amb', (k, v) => {
    for (let i = 0; i < 2 + v; i++) tone(k, i * 0.12, 'sine', 2300 + 300 * v - 150 * i, 3400 - 200 * i, 0.08, 0.07, 0.01);
  }),
  /** Segel schlägt */
  flap: r(3, 0.32, 2, 'amb', (k, v) => {
    for (let i = 0; i < 3; i++) noise(k, i * (0.09 + 0.02 * v), 0.08, 'bandpass', 420 - 60 * i, 250, 1, 0.3 - 0.06 * i, 0.005);
  }),
  /** Turm ohne Energie: trockenes Klicken */
  starved: r(1, 0.06, 2, 'fx', (k, v) => {
    noise(k, 0, 0.012, 'bandpass', 3800 - 400 * v, 3600, 4, 0.3);
    tone(k, 0, 'sine', 900, 600, 0.03, 0.08);
  }),

  // ---------- Musikinstrumente (gebacken) ----------
  /** Zupf (Hackbrett-artig): zwei leicht verstimmte Saiten, gestreckte Teiltöne, Anschlag; v 0 = A3, 1 = A4 */
  pluck: r(3, 1.2, 2, 'mus', (k, v) => {
    const f0 = v ? 440 : 220;
    noise(k, 0, 0.012, 'bandpass', f0 * 3, f0 * 2.5, 1.2, 0.15);
    for (let h = 1; h <= 6; h++) {
      const f = f0 * h * (1 + 0.0008 * h * h), a = 0.3 / Math.pow(h, 1.25), dec = 1.25 / Math.pow(h, 0.7);
      tone(k, 0, 'sine', f, f, dec, a, 0.002);
      if (h < 3) tone(k, 0, 'sine', f * 1.0012, f * 1.0012, dec * 0.9, a * 0.5, 0.002);
    }
  }),
  /** Holzflöten-artig: Sinus + leise Obertöne + Atem, Vibrato setzt verzögert ein */
  flute: r(3, 1.4, 1, 'mus', (k) => {
    const c = k.c, t = k.t, f = 440, env = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(0.5, t + 0.09); env.gain.setValueAtTime(0.42, t + 1);
    env.gain.linearRampToValueAtTime(0.0001, t + 1.37);
    env.connect(k.o);
    lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.006, t + 0.5);
    lfo.connect(lg); lfo.start(t); lfo.stop(t + 1.4);
    for (const [h, a] of [[1, 1], [2, 0.12], [3, 0.04]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * h; lg.connect(o.frequency); g.gain.value = a;
      o.connect(g).connect(env); o.start(t); o.stop(t + 1.4);
    }
    noise(k, 0, 1.36, 'bandpass', f * 2, f * 2, 2, 0.06, 0.05, env);
  }),
  /** Rahmentrommel: Fell-Sweep + 2. Teilton (trägt auf dem Handy) + Rahmen-Schlag */
  drum: r(3, 0.45, 3, 'mus', (k, v) => {
    const f = [120, 108, 132][v];
    tone(k, 0, 'sine', f, f * 0.46, 0.42, 0.6, 0.004);
    tone(k, 0, 'sine', f * 2.1, f * 1.4, 0.18, 0.35, 0.003);
    noise(k, 0, 0.12, 'lowpass', 1100, 250, 0.7, 0.4);
    noise(k, 0, 0.035, 'bandpass', 1400 + 300 * v, 1000, 1.5, v === 2 ? 0.45 : 0.3);
  }),
  block: r(3, 0.14, 2, 'mus', (k, v) => wood(k, 0, v ? 1040 : 880, 0.09, 0.4)),
  /** Kettenrasseln als Shaker */
  shaker: r(3, 0.16, 2, 'mus', (k, v) => {
    noise(k, 0, 0.12, 'bandpass', 4800 + 500 * v, 4200, 0.8, 0.3, 0.012);
    for (let i = 0; i < 3; i++) noise(k, 0.01 + i * 0.025, 0.02, 'bandpass', 4200 + 500 * i, 4000, 8, 0.12);
  }),
  /** Windspiel (Kristall), A6 */
  chime: r(3, 1.2, 1, 'mus', (k) => glass(k, 0, 1760, 1.15, 0.14)),

  // ---------- M7 Gewitter (gebacken, Budget audio.bake.bakeBudgetM7) ----------
  /** Blitzeinschlag: scharfer Riss (Hochpass-Knall) + Körper + Glut-Knistern im Ausklang */
  strike: r(1, 0.6, 2, 'fx', (k, v) => {
    const q = v ? 0.93 : 1.05;
    noise(k, 0, 0.03, 'highpass', 5200 * q, 3800 * q, 0.7, 0.75);
    noise(k, 0.004, 0.22, 'bandpass', 2400 * q, 700, 0.9, 0.45);
    noise(k, 0.01, 0.5, 'lowpass', 900 * q, 90, 0.8, 0.55);
    tone(k, 0, 'sine', 120 * q, 40, 0.45, 0.4);
    crackle(k, 0.05, 0.45, 10 + v * 3, 0.2);
  }, 0.18),
  /** Blitzfänger fängt: Glasanschlag (Kristall) + kurzes Knistern + tiefes Brummen */
  rodCatch: r(1, 0.5, 2, 'fx', (k, v) => {
    glass(k, 0, v ? 932 : 880, 0.45, 0.12);
    crackle(k, 0, 0.25, 7, 0.22);
    tone(k, 0, 'triangle', 73, 70, 0.45, 0.2, 0.02);
    noise(k, 0, 0.025, 'highpass', 4200, 3000, 0.7, 0.4);
  }),
  /** Kettenblitz: helles Zischen mit Glas-Teiltönen (Tonhöhe je Sprung über die Abspielrate) */
  chain: r(1, 0.4, 1, 'fx', (k) => {
    noise(k, 0, 0.32, 'bandpass', 5200, 2600, 1.2, 0.4, 0.01);
    noise(k, 0, 0.02, 'highpass', 6000, 5000, 0.7, 0.35);
    glass(k, 0.01, 1568, 0.36, 0.07);
    crackle(k, 0.02, 0.3, 6, 0.15);
  }),
  /** Funkenkuppel: aufsteigender Glasschimmer über weichem Rauschen */
  sparkDome: r(1, 0.4, 1, 'fx', (k) => {
    for (let i = 0; i < 3; i++) tone(k, i * 0.06, 'sine', 1046 * (1 + 0.26 * i), 1046 * (1 + 0.26 * i) * 1.02, 0.3, 0.06, 0.01);
    noise(k, 0, 0.38, 'bandpass', 2400, 4800, 1.4, 0.16, 0.08);
  }),

  // ---------- seltene Klänge (live) ----------
  /** Zupf-Probe (Regler Musik) */
  probe: r(1, 0.5, 0, 'mus', (k) => { tone(k, 0, 'triangle', 293.7, 293.7, 0.45, 0.25, 0.003); tone(k, 0, 'sine', 587.3, 587.3, 0.25, 0.08, 0.003); }),
  gust: r(3, 0.6, 0, 'amb', (k) => { noise(k, 0, 0.6, 'bandpass', 380, 760, 0.8, 0.5); }),
  tick: r(1, 0.02, 0, 'ui', (k) => { tone(k, 0, 'sine', 2000, 2000, 0.012, 0.08, 0.001); }),
  paper: r(1, 0.32, 0, 'ui', (k) => { noise(k, 0, 0.3, 'bandpass', 2600, 5200, 1.2, 0.18); tone(k, 0, 'sine', 330, 660, 0.3, 0.05, 0.05); }),
  lever: r(1, 0.13, 0, 'ui', (k) => { noise(k, 0, 0.05, 'bandpass', 2600, 1800, 3, 0.35); tone(k, 0.035, 'triangle', 420, 300, 0.08, 0.22); }),
  warnTick: r(1, 0.04, 0, 'ui', (k) => { tone(k, 0, 'sine', 1150, 900, 0.035, 0.07, 0.001); noise(k, 0, 0.02, 'bandpass', 1800, 1500, 4, 0.06); }),
  /** Kreis gedrosselt/erholt: v = Kreis·2 + (gedrosselt ? 1 : 0) */
  throttle: r(1, 0.4, 0, 'ui', (k, v) => {
    const base = TUNING.audio.throttleHz[v >> 1] ?? 440, down = (v & 1) === 1;
    const a = down ? base : base * 0.75, b = down ? base * 0.75 : base;
    for (let i = 0; i < 2; i++) { const f = i ? b : a; tone(k, i * 0.16, 'triangle', f, f, 0.22, 0.13, 0.004); tone(k, i * 0.16, 'sine', f * 2.01, f * 2.01, 0.14, 0.04, 0.004); }
  }),
  thunk: r(1, 0.2, 0, 'ui', (k) => { tone(k, 0, 'sine', 150, 70, 0.18, 0.5); noise(k, 0, 0.07, 'lowpass', 1400, 300, 0.7, 0.3); }),
  /** Verweigert: weiches Holz-Doppelklopfen */
  deny: r(0, 0.2, 0, 'ui', (k) => { for (const d of [0, 0.11]) { wood(k, d, 240, 0.07, 0.3); noise(k, d, 0.04, 'lowpass', 700, 300, 0.7, 0.15); } }),
  plop: r(1, 0.13, 0, 'ui', (k) => { tone(k, 0, 'sine', 520, 180, 0.12, 0.25); }),
  /** Zeit: v 0 = Zeitlupe (Ausatmen), 1 = Normal (Tick), 2 = Schnell (Aufziehen) */
  time: r(1, 0.5, 0, 'ui', (k, v) => {
    if (v === 0) noise(k, 0, 0.5, 'lowpass', 3200, 260, 1.5, 0.25);
    else if (v === 2) for (let i = 0; i < 5; i++) tone(k, i * 0.055, 'square', 1800 + i * 160, 1800 + i * 160, 0.015, 0.05, 0.001);
    else tone(k, 0, 'sine', 2000, 2000, 0.012, 0.08, 0.001);
  }),
  /** Abriss/Zerstörung: Holzknacken + fallende Bretter */
  demolish: r(2, 1, 0, 'fx', (k) => {
    noise(k, 0, 0.25, 'highpass', 4000, 300, 0.9, 0.5);
    const n = 3 + Math.floor(k.r() * 3);
    for (let i = 0; i < n; i++) {
      const d = 0.18 + i * (0.12 + k.r() * 0.1);
      wood(k, d, (240 - i * 25) * (0.9 + k.r() * 0.2), 0.09, 0.3);
    }
  }),
  file: r(3, 0.2, 0, 'fx', (k) => { noise(k, 0, 0.18, 'bandpass', 3500, 2500, 4, 0.18); }),
  /** Relikt: v 0 = Kristall (Glasharmonie), 1 = Glut (Knistern + warmer Ton) */
  relic: r(1, 0.9, 0, 'fx', (k, v) => {
    if (!v) { glass(k, 0, 2093, 0.9, 0.1); glass(k, 0.12, 3136, 0.6, 0.05); }
    else { crackle(k, 0, 0.5, 9, 0.3); tone(k, 0, 'triangle', 196, 180, 0.8, 0.18, 0.05); }
  }),
  /** Kniff gefunden: Papier + kleine Glocke */
  kniff: r(1, 1, 0, 'ui', (k) => { noise(k, 0, 0.3, 'bandpass', 2600, 5200, 1.2, 0.18); tone(k, 0.1, 'sine', 1320, 1320, 0.9, 0.1, 0.003); tone(k, 0.1, 'sine', 3643, 3643, 0.5, 0.03, 0.003); }),
  scrollChime: r(3, 0.6, 0, 'fx', (k) => { tone(k, 0, 'triangle', 1568, 1560, 0.35, 0.12, 0.002); tone(k, 0.16, 'triangle', 2093, 2085, 0.4, 0.1, 0.002); }),
  hailFire: r(2, 0.4, 0, 'fx', (k) => { noise(k, 0, 0.3, 'lowpass', 300, 120, 0.8, 0.6); tone(k, 0, 'sine', 70, 45, 0.35, 0.55); tone(k, 0, 'triangle', 240, 120, 0.06, 0.2); }),
  hailBurst: r(2, 0.55, 0, 'fx', (k) => {
    const n = 7 + Math.floor(k.r() * 5);
    for (let i = 0; i < n; i++) noise(k, k.r() * 0.45, 0.03, 'bandpass', 1400 + k.r() * 900, 900, 3, 0.25);
    noise(k, 0, 0.18, 'lowpass', 500, 200, 0.7, 0.35);
  }),
  intercept: r(2, 0.55, 0, 'fx', (k) => { for (const m of [1, 2.32, 3.71]) tone(k, 0, 'sine', 1180 * m, 1150 * m, 0.5, 0.06, 0.002); noise(k, 0, 0.12, 'highpass', 3000, 2000, 0.8, 0.3); }),
  /** Bombe: fallender Pfeifton über die Fallzeit (v = Fallzeit in 1/10 s) */
  whistle: r(2, 3, 0, 'fx', (k, v) => { tone(k, 0, 'sine', 1200, 400, Math.max(0.2, v / 10), 0.07, 0.05); }),
  /** großer Abschuss (Bomber): Metallklang über der Explosion */
  boomRing: r(2, 1.25, 0, 'fx', (k) => { for (const m of [1, 2.71, 4.13]) tone(k, 0.02, 'sine', 330 * m, 300 * m, 1.2, 0.05, 0.003); }, 0.2),
  /** Herzstein-Treffer: tiefer Gong + Knacken + Kristall darüber (trägt auf dem Handy) */
  heartHit: r(0, 1.6, 0, 'fx', (k) => {
    // live gespielt (Zufallsversatz im Rauschen): ohne Absenkung lag die Spitze in ~3 % der Fälle über 0 dBFS (bis 1,03) – −1,1 dB
    const h = 0.88;
    tone(k, 0, 'sine', 70, 66, 1.5, 0.45 * h, 0.004); tone(k, 0, 'sine', 168, 161, 0.8, 0.12 * h, 0.004);
    noise(k, 0, 0.06, 'highpass', 3000, 1500, 0.8, 0.4 * h); glass(k, 0, 466, 0.8, 0.14 * h);
    tone(k, 0, 'triangle', 233, 226, 0.6, 0.12 * h, 0.004);
  }),
  heartLow: r(0, 0.45, 0, 'fx', (k) => { tone(k, 0, 'sine', 60, 45, 0.16, 0.22); tone(k, 0.22, 'sine', 55, 42, 0.18, 0.16); tone(k, 0, 'sine', 240, 180, 0.1, 0.04); }),
  islandCreak: r(2, 0.9, 0, 'fx', (k) => {
    saw(k, 0, 52, 38, 300, 4, 0.12, 0.15, 0.88);
  }),
  /** Taue knarzen (zwei gezogene Sägezahn-Töne) */
  rope: r(3, 0.85, 0, 'fx', (k) => {
    saw(k, 0, 140, 110, 700, 6, 0.07, 0.08, 0.45);
    saw(k, 0.35, 120, 95, 700, 6, 0.07, 0.08, 0.45);
  }),
  snag: r(1, 0.15, 0, 'fx', (k) => { noise(k, 0, 0.05, 'bandpass', 2400, 1600, 5, 0.4); tone(k, 0.02, 'triangle', 330, 520, 0.12, 0.12, 0.003); }),
  trade: r(1, 0.25, 0, 'ui', (k) => { tone(k, 0, 'sine', 1480, 1480, 0.16, 0.07, 0.002); tone(k, 0.07, 'sine', 1980, 1980, 0.16, 0.07, 0.002); }),
  gliderBump: r(1, 0.36, 0, 'fx', (k) => { noise(k, 0, 0.35, 'lowpass', 900, 150, 0.9, 0.8); tone(k, 0, 'triangle', 110, 55, 0.3, 0.5); }),
  gliderBoost: r(1, 0.56, 0, 'fx', (k) => { noise(k, 0, 0.55, 'bandpass', 500, 1800, 1.2, 0.35); }),
  /** Gleiter startet vom Steg: Leinwand fängt Wind + Holz löst sich */
  launch: r(1, 0.8, 0, 'fx', (k) => { wood(k, 0, 260, 0.08, 0.3); noise(k, 0.05, 0.7, 'bandpass', 300, 1200, 1, 0.3, 0.2); }),
  /** Gleiter landet: Kufen auf Holz */
  gliderLand: r(1, 0.4, 0, 'fx', (k) => { wood(k, 0, 200, 0.1, 0.45); noise(k, 0.02, 0.3, 'bandpass', 900, 400, 1, 0.2); }),
  // ---- Figur ----
  /** Jetpack zündet: Blasebalg-Stoß + Funkenschlag */
  jetOn: r(1, 0.3, 0, 'fx', (k) => { noise(k, 0, 0.25, 'lowpass', 400, 1200, 1, 0.35, 0.03); brass(k, 0, 3000, 0.08); }),
  jetOff: r(3, 0.25, 0, 'fx', (k) => { noise(k, 0, 0.22, 'lowpass', 900, 200, 1, 0.2); }),
  /** wenig Treibstoff: kurzer Messing-Doppelton */
  jetLow: r(1, 0.2, 0, 'fx', (k) => { tone(k, 0, 'triangle', 988, 988, 0.06, 0.06); tone(k, 0.08, 'triangle', 831, 831, 0.08, 0.06); }),
  /** leer: Stottern (drei kurze Rausch-Stöße, absinkend) */
  jetEmpty: r(1, 0.4, 0, 'fx', (k) => { for (let i = 0; i < 3; i++) noise(k, i * 0.1, 0.06, 'lowpass', 800 - 150 * i, 300, 1, 0.3 - 0.07 * i); }),
  /** Absturz: Fallwind steigt */
  fall: r(0, 1.6, 0, 'fx', (k) => { noise(k, 0, 1.5, 'bandpass', 300, 2400, 0.9, 0.3, 1.2); }),
  /** Wiedereinstieg am Herzstein: weicher Kristallton */
  reentry: r(0, 1.3, 0, 'fx', (k) => { glass(k, 0, 587.3, 1.2, 0.09); glass(k, 0.12, 880, 1, 0.06); }),
  // ---- Energie ----
  /** Speicher leer / Flaute: absinkender Messington (v 1 = Flaute, tiefer und weicher) */
  empty: r(0, 0.9, 0, 'ui', (k, v) => { const f = v ? 392 : 523; tone(k, 0, 'triangle', f, f * 0.7, 0.8, 0.12, 0.01); tone(k, 0, 'sine', f * 2.01, f * 1.4, 0.5, 0.04, 0.01); }),
  /** Kuppel fällt: absinkende Glasflächen */
  domeFall: r(0, 1.2, 0, 'fx', (k) => { for (let i = 0; i < 3; i++) { const f = 1320 / (1 + 0.25 * i); tone(k, i * 0.14, 'sine', f, f * 0.6, 0.6, 0.06, 0.004); tone(k, i * 0.14, 'sine', f * 2.32, f * 1.4, 0.4, 0.025, 0.004); } }),
  // ---- Turm ----
  /** Überhitzung: Zischen */
  overheat: r(1, 0.75, 0, 'fx', (k) => { noise(k, 0, 0.7, 'highpass', 3500, 1800, 0.8, 0.22, 0.03); }),
  /** wieder bereit: Messing-„Klink“ */
  ready: r(1, 0.2, 0, 'fx', (k) => { brass(k, 0, 2900, 0.4); tone(k, 0.01, 'sine', 1760, 1760, 0.15, 0.08, 0.002); }),
  /** Einsteigen/Aussteigen/Turmwechsel: Hebel-Schnapp + kurzes Kurbeln */
  mount: r(1, 0.35, 0, 'fx', (k) => { brass(k, 0, 2400, 0.45); for (let i = 0; i < 4; i++) noise(k, 0.08 + i * 0.05, 0.02, 'bandpass', 2200 + 200 * i, 2000, 5, 0.2); }),
  // ---- Reise, Abschluss ----
  /** Plünderung: aufsteigendes Knistern (Funkenstrom) */
  plunder: r(0, 2.1, 0, 'fx', (k) => { crackle(k, 0, 2, 24, 0.22); noise(k, 0, 2, 'bandpass', 600, 2600, 1.5, 0.12, 0.5); }),
  /** M7: Donner – Riss (nah) und rollendes Grollen; v = Ferne 0 (nah) … 3 (fern, dumpfer). Live (selten). */
  thunder: r(2, 2.6, 0, 'fx', (k, v) => {
    const far = Math.max(0, Math.min(3, v)) / 3;
    if (far < 0.5) noise(k, 0, 0.12, 'bandpass', 1800, 600, 0.8, 0.4 * (1 - far));
    noise(k, 0.02, 2.4, 'lowpass', 420 - 220 * far, 60, 0.7, 0.55, 0.12);
    for (let i = 0; i < 4; i++) noise(k, 0.25 + i * (0.35 + k.r() * 0.25), 0.7, 'lowpass', 260 - 80 * far, 70, 0.8, 0.32 - 0.05 * i, 0.08);
    tone(k, 0, 'sine', 48, 32, 1.8, 0.3, 0.1);
  }, 0.25),
  /** M7: Blitzmal – steigendes Knistern über 2 s (live) */
  strikeWarn: r(1, 2, 0, 'fx', (k) => {
    for (let i = 0; i < 4; i++) crackle(k, i * 0.45, 0.45, 3 + i * 3, 0.08 + 0.05 * i);
    noise(k, 0, 1.95, 'highpass', 1800, 5200, 1, 0.12, 1.6);
  }),
  // ---------- M7 Stufe 4: Sturmträger, Glas-Lead (alle live, kein Back-Budget) ----------
  /** Glas-Lead (Glasharmonika-artig): Sinus-Teiltöne 1 : 2 : 3,01 mit langsamem Anschwellen, A4 wie die Flöte */
  glassLead: r(3, 1.6, 0, 'mus', (k) => {
    const sw = TUNING.music.glassSwell;
    tone(k, 0, 'sine', 440, 440, 1.55, 0.42, sw);
    tone(k, 0, 'sine', 441.2, 441.2, 1.4, 0.2, sw * 1.4);
    tone(k, 0, 'sine', 880, 880, 1.0, 0.12, sw);
    tone(k, 0, 'sine', 440 * 3.01, 440 * 3.01, 0.7, 0.05, sw);
  }),
  /**
   * M9 13.1 Rohrblatt-Lead (Glutriff): Pulswelle (Tastgrad duty) durch einen Tiefpass, der beim Anblasen kurz aufgeht (lp → lpPeak),
   * leiser Atem, Vibrato setzt verzögert ein; eine Oktave unter der Flöte (A3, Tonhöhe über die Abspielrate wie Flöte/Glas)
   */
  reedLead: r(3, 1.5, 0, 'mus', (k) => {
    const R = TUNING.music.reed, c = k.c, t = k.t, f = 440 * Math.pow(2, R.octave);
    const n = 24, re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    for (let h = 1; h <= n; h++) re[h] = (2 / (h * Math.PI)) * Math.sin(h * Math.PI * R.duty);
    const o = c.createOscillator(); o.setPeriodicWave(c.createPeriodicWave(re, im)); o.frequency.value = f;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = R.vibHz; lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + R.vibDelay);
    lg.gain.linearRampToValueAtTime(f * (Math.pow(2, R.vibCent / 1200) - 1), t + R.vibDelay + 0.25);
    lfo.connect(lg).connect(o.frequency);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.6;
    lp.frequency.setValueAtTime(R.lp, t); lp.frequency.linearRampToValueAtTime(R.lpPeak, t + R.attack + 0.05); lp.frequency.linearRampToValueAtTime(R.lp, t + 0.8);
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(0.5, t + R.attack); env.gain.setValueAtTime(0.4, t + 1.0);
    env.gain.linearRampToValueAtTime(0.0001, t + 1.0 + R.decay);
    o.connect(lp).connect(env).connect(k.o);
    o.start(t); o.stop(t + 1.48); lfo.start(t); lfo.stop(t + 1.48);
    noise(k, 0, 1.36, 'bandpass', R.breathHz, R.breathHz, 1.5, Math.pow(10, R.breathDb / 20), 0.06, env);
  }),
  /** Sturmträger-Dröhnen: tiefer Puls mit Ringmodulation (Familie Feind, kalte Schwebung) */
  carrierHum: r(2, 1.3, 0, 'fx', (k) => {
    const c = k.c, t = k.t, o = c.createOscillator(), m = c.createOscillator(), rg = c.createGain(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = 46 * k.p; m.frequency.value = 7.3; rg.gain.value = 0;
    m.connect(rg.gain); o.connect(rg).connect(g).connect(k.o);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.25);
    o.start(t); m.start(t); o.stop(t + 1.3); m.stop(t + 1.3);
    tone(k, 0, 'sine', 92.6, 92, 1.1, 0.12, 0.2);
  }),
  /** Ankunfts-Ruf: eigenes zweitöniges Signal (Sägezahn durch Formantfilter, fallend) – nicht das Räuber-Horn */
  carrierCall: r(0, 1.9, 0, 'fx', (k) => {
    saw(k, 0, 233, 220, 700, 5, 0.32, 0.12, 0.8);
    saw(k, 0, 233, 220, 1150, 7, 0.16, 0.12, 0.8);
    saw(k, 0.85, 175, 147, 650, 5, 0.34, 0.1, 1.0);
    saw(k, 0.85, 175, 147, 1050, 7, 0.17, 0.1, 1.0);
  }, 0.3),
  // ---------- M9 Stufe 2: Steigschlot, Steigstoß (live, kein Back-Budget) ----------
  /** Klappe des Steigschlots: Messing-Klack + Kettenrasseln; v 1 = auf (Klack zuletzt, heller), v 0 = zu (dumpfer Schlag) */
  ventFlap: r(1, 0.9, 0, 'fx', (k, v) => {
    for (let i = 0; i < 7; i++) noise(k, i * 0.06 + k.r() * 0.02, 0.022, 'bandpass', 3400 + 500 * k.r(), 2800, 6, 0.14);
    brass(k, 0.45, v ? 1700 : 1100, 0.5);
    tone(k, 0.45, 'sine', v ? 220 : 150, v ? 180 : 90, 0.3, 0.25, 0.004);
  }),
  /** Steigstoß-Vorwarnung: Fauchen schwillt 2 s an, Bandpass wandert 200 → 900 Hz */
  pulseWarn: r(2, 2.1, 0, 'amb', (k) => {
    noise(k, 0, 2.05, 'bandpass', 200, 900, 1.1, 0.42, 1.8);
    crackle(k, 0.8, 1.2, 10, 0.06);
  }),
  /** Steigstoß: tiefes Wummern + Funkenknistern */
  pulseBlow: r(2, 2.2, 0, 'amb', (k) => {
    tone(k, 0, 'sine', 52, 38, 1.6, 0.5, 0.08);
    noise(k, 0, 1.8, 'lowpass', 320, 120, 0.8, 0.45, 0.1);
    crackle(k, 0.05, 1.8, 26, 0.14);
  }),
  // ---------- M9 Stufe 3: Aschesegler, Glutpfeil, Glutkern (live) ----------
  /** Segler kippt in den Sturz: hohes Pfeifen, fällt 1,1 s (Segelhaut im Fahrtwind) + Luftrauschen */
  soarerDive: r(2, 1.3, 0, 'fx', (k) => {
    tone(k, 0, 'sine', 1900, 980, 1.1, 0.16, 0.05);
    tone(k, 0.02, 'triangle', 2850, 1500, 1.0, 0.05, 0.05);
    noise(k, 0, 1.2, 'bandpass', 2400, 900, 2.2, 0.22, 0.3);
  }),
  /** Segler gleitet/kreist: kurzes Segelflattern (leise, Klasse 3) */
  soarerSail: r(2, 0.7, 0, 'amb', (k) => {
    for (let i = 0; i < 5; i++) noise(k, i * 0.11 + k.r() * 0.03, 0.07, 'bandpass', 700 + 300 * k.r(), 450, 1.6, 0.16 * (1 - i / 6));
  }),
  /** Glutpfeil schlägt ein: trockener Knack + Zischen (heiß) */
  dartImpact: r(2, 0.8, 0, 'fx', (k) => {
    noise(k, 0, 0.05, 'highpass', 2600, 2600, 0.7, 0.55);
    tone(k, 0, 'sine', 210, 80, 0.18, 0.35, 0.003);
    noise(k, 0.03, 0.7, 'bandpass', 5200, 3000, 1.2, 0.2, 0.05);
    crackle(k, 0.05, 0.6, 18, 0.1);
  }),
  /** Glutkern geborgen (v 1) bzw. geraubt (v 0): Glasglocke steigend bzw. fallend */
  coreChime: r(1, 1.6, 0, 'fx', (k, v) => {
    const b = v ? [784, 988, 1319] : [988, 784, 587];
    b.forEach((f, i) => { tone(k, i * 0.11, 'sine', f, f, 1.2, 0.18, 0.004); tone(k, i * 0.11, 'sine', f * 2.76, f * 2.76, 0.5, 0.04, 0.003); });
  }),

  // ---------- M9 Stufe 4a: Krampe (live, kein Back-Budget) ----------
  /** Krampe krallt sich fest: drei Schieferzangen schlagen zu (Stein-Klack) + kaltes Glas-Sirren des Kerns; v = Variante (Tonhöhe) */
  clampLand: r(2, 0.8, 0, 'fx', (k, v) => {
    for (let i = 0; i < 3; i++) noise(k, i * 0.045 + k.r() * 0.01, 0.03, 'bandpass', 1300 + 260 * i + 120 * v, 900, 3, 0.4);
    tone(k, 0.02, 'sine', 140, 95, 0.25, 0.3, 0.002);
    tone(k, 0.06, 'sine', 1560 + 180 * v, 1500 + 160 * v, 0.6, 0.06, 0.01);
    tone(k, 0.06, 'sine', 2310 + 240 * v, 2260 + 220 * v, 0.45, 0.03, 0.01);
  }),
  /** Krampe löst sich: Zangen springen auf (Ratsche), fallender Ton (in die Wolken) */
  clampFree: r(2, 0.8, 0, 'fx', (k, v) => {
    for (let i = 0; i < 4; i++) noise(k, i * 0.035 + k.r() * 0.008, 0.02, 'bandpass', 2600 - 220 * i + 200 * v, 2000, 5, 0.22);
    tone(k, 0.12, 'triangle', 880 + 90 * v, 260, 0.6, 0.12, 0.01);
  }),
  /** blockiertes Gebäude: stotterndes Brummen (kurz, wiederholt) */
  clampStutter: r(3, 0.6, 0, 'amb', (k) => {
    for (let i = 0; i < 3; i++) tone(k, i * 0.16, 'sawtooth', 62, 55, 0.1, 0.07, 0.005);
  }),
  hatchOpen: r(2, 0.9, 0, 'fx', (k) => {
    brass(k, 0, 1900, 0.5); brass(k, 0.05, 1400, 0.35);
    for (let i = 0; i < 9; i++) noise(k, 0.12 + i * 0.07 + k.r() * 0.02, 0.025, 'bandpass', 3800 + 400 * k.r(), 3000, 6, 0.18);
  }),
  /** Segelwerk fällt (v 0) / Absturz (v 1): schwere Feind-Explosion + Segelflattern */
  podDown: r(2, 2.2, 0, 'fx', (k, v) => {
    noise(k, 0, 0.9 + v * 0.8, 'lowpass', 1600, 90, 0.7, 0.8);
    tone(k, 0, 'sine', 62, 30, 1.2 + v * 0.6, 0.6, 0.01);
    for (let i = 0; i < 4; i++) for (const m of [1, 1.41]) tone(k, 0.04 + i * 0.05, 'sine', 480 * m, 300 * m, 0.5, 0.04, 0.003);
    for (let i = 0; i < 10; i++) noise(k, 0.35 + i * 0.11, 0.06, 'bandpass', 900 + 200 * k.r(), 500, 2, 0.12 * (1 - i / 10));
  }, 0.2),
  // ---------- M9 Stufe 5: Glutesse (live; Ruf gebacken) ----------
  /** Ruf der Esse beim ersten Atmen: dreitöniges Signal, tiefer als der Sturmträger, Formant „o“ (≈ 450/800 Hz) */
  forgeCall: r(0, 2.3, 0, 'fx', (k) => {
    for (const [d, f0, f1] of [[0, 147, 140], [0.6, 131, 124], [1.2, 98, 92]] as const) {
      saw(k, d, f0, f1, 450, 5, 0.3, 0.1, 0.75);
      saw(k, d, f0, f1, 800, 7, 0.14, 0.1, 0.75);
    }
  }, 0.3),
  /** Atemzug: gefiltertes Rauschen schwillt an (Ansaugen), dann ab – auf 5 Takte gestreckt (12,5 s) */
  forgeBreath: r(2, 12.6, 0, 'amb', (k) => {
    noise(k, 0, 6, 'bandpass', 180, 620, 0.9, 0.5, 5.5);
    noise(k, 6, 6.5, 'bandpass', 620, 160, 0.9, 0.45, 0.4);
    tone(k, 0, 'sine', 46, 52, 12.2, 0.25, 4);
  }),
  /** Schlackenbogen: Zischen + fallender Ton */
  slagThrow: r(2, 1.6, 0, 'fx', (k) => {
    noise(k, 0, 1.2, 'bandpass', 3800, 1500, 1.4, 0.3, 0.05);
    tone(k, 0.05, 'triangle', 760, 240, 1.4, 0.12, 0.02);
    crackle(k, 0, 1.0, 14, 0.08);
  }),
  /** Schlackenmal: kaltes Glas-Ticken in Achteln (3 s) */
  slagTick: r(3, 3.1, 0, 'fx', (k) => {
    for (let i = 0; i < 10; i++) tone(k, i * 0.3125, 'sine', 2637, 2600, 0.12, 0.07 + 0.012 * i, 0.002);
  }),
  /** Esse erkaltet: Herd-Glas klingt aus (fallender Glas-Ton), Dampf */
  forgeCool: r(1, 4.2, 0, 'fx', (k) => {
    for (const m of [1, 2.76, 5.4]) tone(k, 0, 'sine', 1175 * m, 587 * m, 3.6, 0.2 / m, 0.004);
    noise(k, 0.2, 3.8, 'highpass', 2400, 900, 0.7, 0.32, 0.6);
  }),
  /** Baubeginn: Holz setzt auf */
  buildStart: r(1, 0.3, 0, 'fx', (k) => { wood(k, 0, 180, 0.14, 0.4); wood(k, 0.07, 230, 0.08, 0.2); }),
};

/** Gesamtlänge aller gebackenen Varianten (s) */
export function bakeSeconds(): number {
  let s = 0;
  for (const id in R) s += R[id].l * R[id].n;
  return s;
}

export interface Baked { buf: AudioBuffer; len: number; n: number }

/** Rauschpuffer 2 s (Seed) */
export function makeNoise(c: BaseAudioContext, seed: number): AudioBuffer {
  const len = Math.round(c.sampleRate * 2), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0), r = rng(seed);
  for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
  return b;
}

/**
 * Klang-Bäckerei: je Häppchen ein Rezept mit allen Varianten in einen OfflineAudioContext (Variante i ab i·l s, Ende jeder
 * Variante mit 10 ms Ausblendung), Rendern läuft außerhalb des Hauptthreads. Misst Hauptthread-Zeit je Häppchen.
 */
export class Baker {
  bank = new Map<string, Baked>();
  done = false;
  /** gebackene Länge (s), Hauptthread-Zeit gesamt/größtes Häppchen (ms), Wanduhr bis fertig (s) */
  seconds = 0; ms = 0; maxMs = 0; wall = 0;
  private q: string[] = [];
  private t0 = 0;
  private z: AudioBuffer | null = null;
  constructor(
    private make: (frames: number, rate: number) => OfflineAudioContext,
    private sched: (f: () => void) => void,
    private now: () => number = () => performance.now(),
  ) {}

  start() {
    if (this.q.length || this.done || this.t0) return;
    for (const id in R) if (R[id].n > 0) this.q.push(id);
    this.t0 = this.now();
    this.sched(() => this.slice());
  }

  private slice() {
    const B = TUNING.audio.bake, a = this.now();
    // ein Häppchen: Rezepte, bis sliceMs verbraucht sind (mindestens eins); Rendern parallel
    let pending = 0;
    const finish = () => { if (--pending === 0) { if (this.q.length) this.sched(() => this.slice()); else { this.done = true; this.wall = (this.now() - this.t0) / 1000; } } };
    do {
      const id = this.q.shift()!, rc = R[id];
      if (this.seconds + rc.l * rc.n > B.maxSeconds + 1e-9) continue;
      const c = this.make(Math.ceil(rc.l * rc.n * B.rate), B.rate);
      const k: Kit = { c, o: c.destination, t: 0, z: this.z ??= makeNoise(c, B.seed), r: rng(B.seed + id.length * 31 + id.charCodeAt(0)), p: 1 };
      for (let v = 0; v < rc.n; v++) {
        const g = c.createGain(), end = (v + 1) * rc.l;
        g.gain.setValueAtTime(1, end - 0.012); g.gain.linearRampToValueAtTime(0, end - 0.002);
        g.connect(c.destination);
        k.o = g; k.t = v * rc.l;
        rc.f(k, v);
      }
      this.seconds += rc.l * rc.n;
      pending++;
      void c.startRendering().then((buf) => { this.bank.set(id, { buf, len: rc.l, n: rc.n }); finish(); }, finish);
    } while (this.q.length && this.now() - a < B.sliceMs * 0.5);
    const ms = this.now() - a;
    this.ms += ms; this.maxMs = Math.max(this.maxMs, ms);
    if (pending === 0) { pending = 1; finish(); }
  }
}
