/**
 * M6 Stufe 3 – Mischung (docs/specs/M6-klang-einstellungen.md 5.3, 7, 20): Prioritäten mit Stimmenpool (K3), Varianten-Auswahl
 * (Z11), Ducking-Zielwerte (K6, Pause), Zeitlupen-Ziele (K4), Bäckerei mit Fake-Kontext (Z3).
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { rng } from '../../src/core/math';
import { DROP, MERGE, VoicePool, duckTargets, pickVariant, type DuckIn, type DuckOut } from '../../src/audio/mix';
import { Baker, R, bakeSeconds, noise, type Kit } from '../../src/audio/bake';
import { Sfx } from '../../src/audio/audio';

const V = TUNING.audio.voices;

describe('Stimmenpool (K3)', () => {
  it('40 Explosionen in 0,5 s: ≤ 4 gleichzeitig, Horn bleibt, ≤ 24 Stimmen', () => {
    const p = new VoicePool();
    const horn = p.alloc(0, 0, 'horn', 1, 4);
    expect(horn).toBeGreaterThanOrEqual(0);
    // Dauerfeuer + Ambiente füllen den Pool
    for (let i = 0; i < 30; i++) p.alloc(0.001 * i, i % 2 ? 1 : 3, i % 2 ? 'shot' + (i % 7) : 'creak' + i, 0.5, 2);
    let maxBoom = 0;
    for (let i = 0; i < 40; i++) {
      const t = 0.05 + (0.5 * i) / 40;
      p.alloc(t, 2, 'boom', 0.3 + (i % 5) * 0.1, 0.6);
      let booms = 0;
      for (const s of p.slots) if (s.end > t && !s.culled && s.kind === 'boom') booms++;
      maxBoom = Math.max(maxBoom, booms);
      expect(p.count(t)).toBeLessThanOrEqual(V.max);
      expect(p.slots[horn].culled).toBe(false);
      expect(p.slots[horn].end).toBeGreaterThan(t);
    }
    expect(maxBoom).toBeLessThanOrEqual(V.perKind.boom);
    expect(maxBoom).toBeGreaterThan(0);
  });

  it('gleicher Klang im Fenster wird zusammengefasst (+2 dB, höchstens +4 dB)', () => {
    const p = new VoicePool();
    const a = p.alloc(1, 1, 'shot', 1, 0.3);
    expect(p.alloc(1.01, 1, 'shot', 1, 0.3)).toBe(MERGE);
    expect(p.merged).toBe(a);
    p.slots[a].boost += V.mergeDbStep;
    expect(p.alloc(1.02, 1, 'shot', 1, 0.3)).toBe(MERGE);
    p.slots[a].boost += V.mergeDbStep;
    // Grenze erreicht ⇒ eigene Stimme
    expect(p.alloc(1.025, 1, 'shot', 1, 0.3)).toBeGreaterThanOrEqual(0);
    // außerhalb des Fensters ⇒ eigene Stimme
    expect(p.alloc(1.2, 1, 'shot', 1, 0.3)).toBeGreaterThanOrEqual(0);
  });

  it('angehaltener Kontext (Zeit steht): Zusammenfassen nach der Spieluhr, nicht nach der Kontextzeit', () => {
    const p = new VoicePool();
    const a = p.alloc(0, 1, 'warnTick', 1, 0.04, 10);
    expect(p.alloc(0, 1, 'warnTick', 1, 0.04, 10.5)).not.toBe(MERGE);
    expect(p.alloc(0, 1, 'warnTick', 1, 0.04, 10.51)).toBe(MERGE);
    expect(a).toBeGreaterThanOrEqual(0);
  });

  it('volle Klasse verdrängt deren leiseste Stimme; Klasse 0 wird nie verdrängt', () => {
    const p = new VoicePool();
    for (let i = 0; i < V.perClass[1]; i++) p.alloc(0, 1, 'k' + i, 0.2 + i * 0.1, 5);
    const n = p.alloc(1, 1, 'neu', 1, 1);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(p.victim).toBeGreaterThanOrEqual(0);
    expect(p.slots[p.victim].kind).toBe('k0');
    expect(p.count(1, 1)).toBe(V.perClass[1]);
    // nur Klasse 0 im vollen Pool ⇒ eine neue Klasse-3-Stimme wird verworfen
    const q = new VoicePool();
    for (let i = 0; i < V.max; i++) q.alloc(0, 0, 's' + i, 1, 5);
    expect(q.alloc(1, 3, 'wind', 1, 1)).toBe(DROP);
    expect(q.count(1, 0)).toBe(V.max);
  });

  it('voller Pool: niedriger eingestuft als alles Laufende ⇒ verworfen, höher ⇒ verdrängt Fernes', () => {
    const p = new VoicePool();
    for (let i = 0; i < V.max; i++) p.alloc(0, i % 3, 'x' + i, 0.5, 5);
    expect(p.alloc(1, 3, 'fern', 1, 1)).toBe(DROP);
    const q = new VoicePool();
    for (let i = 0; i < V.max; i++) q.alloc(0, i < 8 ? 3 : i < 18 ? 2 : 0, 'y' + i, 0.5, 5);
    expect(q.alloc(1, 1, 'eigen', 1, 1)).toBeGreaterThanOrEqual(0);
    expect(q.slots[q.victim].cls).toBe(3);
  });

  it('abgelaufene Plätze werden wiederverwendet (feste Größe, keine Allokation)', () => {
    const p = new VoicePool();
    const n = p.slots.length;
    for (let i = 0; i < 500; i++) p.alloc(i * 0.1, 1 + (i % 3), 'k' + (i % 9), 0.5, 0.25);
    expect(p.slots.length).toBe(n);
    expect(p.count(1000)).toBe(0);
  });
});

describe('Varianten (Z11)', () => {
  it('20 Auslösungen: ≥ 4 verschiedene Varianten, nie zweimal dieselbe', () => {
    for (const id of ['shot', 'stepG', 'stepW', 'stepR', 'hammer', 'boom']) {
      const n = R[id].n;
      expect(n).toBeGreaterThanOrEqual(4);
      for (let seed = 1; seed <= 20; seed++) {
        const r = rng(seed);
        let last = -1;
        const seen = new Set<number>();
        for (let i = 0; i < 20; i++) {
          const v = pickVariant(n, last, r());
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(n);
          expect(v).not.toBe(last);
          seen.add(v);
          last = v;
        }
        expect(seen.size).toBeGreaterThanOrEqual(4);
      }
    }
  });
  it('Randfälle', () => {
    expect(pickVariant(1, 0, 0.9)).toBe(0);
    expect(pickVariant(2, 0, 0.99)).toBe(1);
    expect(pickVariant(2, 1, 0)).toBe(0);
    expect(pickVariant(4, -1, 0.9999)).toBe(3);
  });
});

describe('Ducking-Ziele (7.2–7.4, K4, K6)', () => {
  const D = TUNING.audio.duck;
  const off: DuckIn = { attack: false, horn: false, impact: false, panel: false, pause: false, slow: false };
  const o = {} as DuckOut;
  it('Ruhe ⇒ 0 dB', () => {
    const r = duckTargets(off, o);
    expect([r.music, r.amb, r.fx]).toEqual([0, 0, 0]);
  });
  it('Horn ⇒ Musik ≤ −7 dB schnell; stärkste Quelle gilt', () => {
    const r = duckTargets({ ...off, horn: true, attack: true }, o);
    expect(r.music).toBe(D.horn.musicDb);
    expect(r.music).toBeLessThanOrEqual(-7);
    expect(r.musicIn).toBeLessThanOrEqual(0.2);
    expect(r.musicOut).toBeLessThanOrEqual(1.5);
    expect(r.amb).toBe(Math.min(D.horn.ambDb, D.attack.ambDb));
  });
  it('Angriff, Treffer, Pause, Zeitlupe, Menü', () => {
    expect(duckTargets({ ...off, attack: true }, o).music).toBe(D.attack.musicDb);
    expect(duckTargets({ ...off, impact: true }, o).music).toBe(D.impact.musicDb);
    const p = duckTargets({ ...off, pause: true }, o);
    expect(p.music).toBe(TUNING.audio.pauseDb);
    expect(p.amb).toBe(-6);
    expect(duckTargets({ ...off, slow: true }, o).music).toBe(TUNING.audio.slowMusic.db);
    expect(duckTargets({ ...off, panel: true }, o).fx).toBe(D.panel.fxDb);
  });
  it('Zeitlupe (K4, Verhalten über Sfx ohne Kontext): Filter gesetzt und wieder offen, Ducking „slow“, Musikraster unverändert', () => {
    // Review R13: statt Konstanten-Vergleich das Verhalten prüfen
    const a = new Sfx(), b = new Sfx();
    const open0 = a.busState().filters;
    a.setTimeStep('slow');
    const f = a.busState().filters;
    expect(f.fx).toBe(TUNING.time.slowLowpassHz);
    expect(f.music).toBe(TUNING.audio.slowMusic.lowpass);
    expect(f.fx).toBeLessThan(open0.fx);
    expect(f.music).toBeLessThan(open0.music);
    // Takte laufen in der Zeitlupe gleich schnell wie ohne (Raster nach Echtzeit)
    for (let i = 0; i < 300; i++) { a.update(1 / 60); b.update(1 / 60); }
    expect(a.busState().music.bar).toBeGreaterThan(0);
    expect(a.busState().music.bar).toBe(b.busState().music.bar);
    a.setTimeStep('normal');
    expect(a.busState().filters).toEqual(open0);
  });
});

describe('Stimmenpool: kein Verdrängen ohne freien Platz (Review R8)', () => {
  it('Art-Grenze erreicht, aber kein freier Platz ⇒ neue Stimme verworfen, keine laufende Stimme verdrängt', () => {
    const n = V.perKind.boom;
    const p = new VoicePool(n + 1);
    expect(p.alloc(0, 0, 'horn', 1, 10)).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < n; i++) expect(p.alloc(0.1 * (i + 1), 2, 'boom', 0.5 + 0.1 * i, 10)).toBeGreaterThanOrEqual(0);
    const before = p.count(1);
    expect(p.alloc(1, 2, 'boom', 1, 1)).toBe(DROP);
    expect(p.victim).toBe(-1);
    expect(p.count(1)).toBe(before);
  });
});

describe('Rauschen (Review R6)', () => {
  /** Kit mit 2-s-Rauschpuffer; merkt sich Startversatz und Schleife der Pufferquelle */
  function kit(r: number) {
    const got = { offset: -1, loop: false };
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
    const node = (): any => ({ connect: (x: any) => x, stop() {}, frequency: param(), gain: param(), Q: param(), type: '', buffer: null, loop: false,
      start(this: any, _t: number, off: number) { got.offset = off; got.loop = this.loop; } });
    const c = { createBufferSource: node, createBiquadFilter: node, createGain: node } as unknown as BaseAudioContext;
    const k: Kit = { c, o: node(), t: 0, z: { duration: 2 } as AudioBuffer, r: () => r, p: 1 };
    return { k, got };
  }
  it('langer Rauschklang (1,5 s) wird nie vor seinem Ende abgeschnitten; länger als der Puffer ⇒ Schleife', () => {
    for (const r of [0, 0.5, 0.999]) {
      const { k, got } = kit(r);
      noise(k, 0, 1.5, 'lowpass', 400, 900, 1, 0.5);
      expect(got.offset + 1.5).toBeLessThanOrEqual(2);
      expect(got.loop).toBe(false);
    }
    const { k, got } = kit(0.9);
    noise(k, 0, 2.5, 'lowpass', 400, 900, 1, 0.5);
    expect(got.loop).toBe(true);
    expect(got.offset).toBe(0);
  });
});

describe('Bäckerei (Z3)', () => {
  /** Fake-OfflineAudioContext: zählt Knoten, rendert sofort */
  function fakeCtx(frames: number, rate: number) {
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
    const node = (): any => ({ connect: (x: any) => x, start() {}, stop() {}, frequency: param(), gain: param(), Q: param(), detune: param(), type: '', buffer: null });
    return {
      sampleRate: rate,
      destination: node(),
      createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node,
      createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      startRendering: () => Promise.resolve({ frames } as unknown as AudioBuffer),
    } as unknown as OfflineAudioContext;
  }
  it('backt alle Rezepte mit Varianten, ≤ 24 s, in Häppchen', async () => {
    expect(bakeSeconds()).toBeLessThanOrEqual(TUNING.audio.bake.maxSeconds);
    let t = 0, slices = 0;
    const q: (() => void)[] = [];
    const b = new Baker(fakeCtx, (f) => { q.push(f); }, () => (t += 1));
    b.start();
    while (!b.done) {
      const f = q.shift();
      if (!f) { await Promise.resolve(); await Promise.resolve(); continue; }
      slices++;
      f();
    }
    const want = Object.keys(R).filter((id) => R[id].n > 0);
    expect(b.bank.size).toBe(want.length);
    for (const id of want) expect(b.bank.get(id)!.n).toBe(R[id].n);
    expect(b.seconds).toBeCloseTo(bakeSeconds(), 6);
    expect(slices).toBeGreaterThan(1);
  });
});
