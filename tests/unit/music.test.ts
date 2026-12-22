/**
 * M6 Stufe 3 – Musik-Sequenzer (docs/specs/M6-klang-einstellungen.md 6, 20): deterministisch je Seed, Übergang am Taktanfang
 * (K5), Stille-Fenster, Motiv, Sieg/Niederlage, ≤ 10 Stimmen (Z2), Zeitlupe ändert das Tempo nicht (K4).
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BELL, DRUM, FLUTE, PAD, PLUCK, STEP, Sequencer } from '../../src/audio/music';

const M = TUNING.music;
const BAR = 8 * STEP;
type Ev = [number, number, number, number, number];

/** lässt den Sequenzer von t0 bis t1 in Schritten dt laufen, sammelt alle Ereignisse */
function run(s: Sequencer, t0: number, t1: number, ev: Ev[] = [], dt = 0.05, each?: (t: number) => void): Ev[] {
  for (let t = t0; t < t1; t += dt) {
    each?.(t);
    s.advance(t, M.lookahead, (a, b, c, d, e) => { ev.push([a, b, c, d, e]); });
  }
  return ev;
}

/** gleichzeitig klingende Musikstimmen (Ausklang-Schätzung je Instrument), Teppich zählt 3 */
function maxVoices(ev: Ev[]): number {
  const len = [1.2, 1.4, 0.45, 0.14, 0.16, 1.2, 0.9, 0, 0.45];
  let max = 0, pad = 0;
  const notes = ev.filter((e) => e[1] !== PAD).map((e) => [e[0], e[0] + (e[4] > 0 ? Math.min(len[e[1]], e[4] * STEP + 0.35) : len[e[1]])]);
  for (const e of ev) {
    if (e[1] === PAD) pad = e[3] > 0 ? 3 : 0;
    let n = pad;
    for (const [a, b] of notes) if (a <= e[0] && b > e[0]) n++;
    max = Math.max(max, n);
  }
  return max;
}

describe('Sequenzer', () => {
  it('ist deterministisch je Seed', () => {
    const a = run(new Sequencer(7), 0, 120), b = run(new Sequencer(7), 0, 120), c = run(new Sequencer(8), 0, 120);
    expect(a.length).toBeGreaterThan(100);
    expect(a).toEqual(b);
    expect(c).not.toEqual(a);
  });

  it('Takt läuft mit 96 BPM in Echtzeit – auch in Zeitlupe (K4)', () => {
    const s = new Sequencer(1);
    run(s, 0, 30);
    const bars = s.bar;
    expect(bars).toBeGreaterThanOrEqual(Math.floor((30 - 0.1) / BAR) - 1);
    expect(bars).toBeLessThanOrEqual(Math.ceil((30 + M.lookahead) / BAR));
    s.slow = true;
    run(s, 30, 60);
    expect(s.bar - bars).toBeGreaterThanOrEqual(Math.floor(30 / BAR) - 1);
    expect(s.bar - bars).toBeLessThanOrEqual(Math.ceil(30 / BAR) + 1);
  });

  it('Sturm beginnt am nächsten Taktanfang (≤ 2,5 s), endet nach Ausklang (≤ 12 s) (K5)', () => {
    for (const at of [3.1, 7.77, 11.0]) {
      const s = new Sequencer(3);
      const ev: Ev[] = [];
      let stormAt = -1;
      run(s, 0, at, ev);
      s.storm(true, at);
      run(s, at, at + 30, ev, 0.05, (t) => { if (stormAt < 0 && s.state === 'storm') stormAt = t; });
      expect(stormAt).toBeGreaterThan(0);
      expect(stormAt - at).toBeLessThanOrEqual(BAR + M.lookahead + 0.06);
      // erste Trommel liegt auf einem Taktanfang
      const firstDrum = ev.find((e) => e[1] === DRUM)!;
      expect(firstDrum).toBeDefined();
      const barIdx = (firstDrum[0] - ev[0][0]) / BAR;
      expect(Math.abs(barIdx - Math.round(barIdx))).toBeLessThan(1e-6);
      const off = at + 30;
      s.storm(false, off);
      let calmAt = -1;
      run(s, off, off + 20, ev, 0.05, (t) => { if (calmAt < 0 && s.state !== 'storm') calmAt = t; });
      expect(calmAt - off).toBeGreaterThan(0);
      expect(calmAt - off).toBeLessThanOrEqual(12);
      expect(['drift', 'silence']).toContain(s.state);
      // Trommeln blenden aus: letzte Trommelstärken sinken
      const drums = ev.filter((e) => e[1] === DRUM && e[0] > off);
      expect(drums.length).toBeGreaterThan(0);
      expect(drums[drums.length - 1][3]).toBeLessThan(drums[0][3]);
    }
  });

  it('Sturm erneut an während des Ausklangs ⇒ bleibt Sturm', () => {
    const s = new Sequencer(4);
    s.storm(true, 0);
    run(s, 0, 10);
    s.storm(false, 10);
    run(s, 10, 11);
    s.storm(true, 11);
    run(s, 11, 30);
    expect(s.state).toBe('storm');
  });

  it('Phrasen 45–90 s, Stille-Fenster 25–60 s, Teppich aus in der Stille', () => {
    const s = new Sequencer(11);
    const ev: Ev[] = [];
    const trans: [number, string][] = [];
    let last = s.state as string;
    run(s, 0, 900, ev, 0.1, (t) => { if (s.state !== last) { trans.push([t, s.state]); last = s.state; } });
    const sil = trans.filter((x) => x[1] === 'silence');
    expect(sil.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < trans.length - 1; i++) {
      const d = trans[i + 1][0] - trans[i][0];
      if (trans[i][1] === 'silence') { expect(d).toBeGreaterThanOrEqual(M.silence[0] - 0.3); expect(d).toBeLessThanOrEqual(M.silence[1] + BAR + 0.3); }
      if (trans[i][1] === 'drift') { expect(d).toBeGreaterThanOrEqual(M.phrase[0] - 0.3); expect(d).toBeLessThanOrEqual(M.phrase[1] + BAR + 0.3); }
    }
    // in der Stille keine Noten
    for (let i = 0; i < trans.length - 1; i++) {
      if (trans[i][1] !== 'silence') continue;
      const a = trans[i][0] + M.lookahead + 0.1, b = trans[i + 1][0] - 0.2;
      expect(ev.filter((e) => e[0] > a && e[0] < b && e[1] !== PAD).length).toBe(0);
    }
  });

  it('Heimkehr-Motiv: eigene Tonfolge als Zupf; Sieg mit Glocke', () => {
    const s = new Sequencer(5);
    run(s, 0, 2);
    s.motif();
    const ev = run(s, 2, 8);
    const pl = ev.filter((e) => e[1] === PLUCK && e[3] === 0.85).map((e) => e[2]);
    expect(pl.slice(0, M.motif.length)).toEqual(M.motif.map((d) => s.semis(d + 7)));
    s.victory();
    const ev2 = run(s, 8, 16);
    expect(ev2.filter((e) => e[1] === BELL).length).toBe(2);
    expect(['victory', 'drift']).toContain(s.state);
  });

  it('Niederlage: Stille bis reset(), danach wieder Musik', () => {
    const s = new Sequencer(6);
    s.storm(true, 0);
    run(s, 0, 10);
    s.defeat();
    const ev = run(s, 10, 30);
    expect(ev.filter((e) => e[0] > 10.5 && e[1] !== PAD).length).toBe(0);
    // Review R7: Sturm während der Niederlage (Seitenwelle, Hinterhalt) bleibt stumm
    s.storm(true, 30);
    const evd = run(s, 30, 36);
    expect(evd.filter((e) => e[1] !== PAD).length).toBe(0);
    expect(s.state).toBe('defeat');
    s.reset();
    const ev2 = run(s, 36, 46);
    expect(ev2.filter((e) => e[1] === PLUCK || e[1] === FLUTE).length).toBeGreaterThan(0);
  });

  it('Pause: verpasste Achtel werden übersprungen, Raster bleibt', () => {
    const s = new Sequencer(2);
    run(s, 0, 5);
    const ev = run(s, 20, 22);
    // kein Nachholen: keine Ereignisse vor 20 s
    expect(ev.every((e) => e[0] >= 20 - 1e-6)).toBe(true);
    const k = (ev[0][0] - 0.05) / STEP;
    expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6);
  });

  it('höchstens 10 Musikstimmen gleichzeitig (Z2), auch im Sturm mit Herzschlag', () => {
    for (const seed of [1, 2, 3]) {
      const s = new Sequencer(seed);
      s.heartLow = true;
      const ev = run(s, 0, 200, [], 0.05, (t) => { if (t > 60 && t < 60.06) s.storm(true, t); if (t > 150 && t < 150.06) s.storm(false, t); });
      expect(maxVoices(ev)).toBeLessThanOrEqual(M.maxVoices);
    }
  });
});
