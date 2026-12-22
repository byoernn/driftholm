import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { CargoState, cargoParts, traderOffer } from '../../src/systems/travelEvents';
import { Voyage, legDef } from '../../src/systems/voyage';

/**
 * M7 6 Sturmgut (docs/specs/M7-sturmguertel.md 6.2, A19, A26): Lage der Bündel, Verwehen, Böen-Versatz, Inhalt (erstes Sturmgut),
 * Fanghaken ≤ 2, kein Beidrehen, Speichern/Laden, Händler-Pool im Sturmgürtel.
 */
const C = TUNING.travel.cargo, H = TUNING.physics.fixedStep;
const calm = { ux: 0, uz: 0, env: 0 };

describe('M7 Sturmgut: Bündel (6.2, A19)', () => {
  it('3 Bündel 260 m voraus, je 60 m dahinter, seitlich 40–80 m abwechselnd, Höhe −5…+25 m', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const L = 700, at = 0.3;
      const p = cargoParts(seed, false, at, L);
      expect(p.length).toBe(3);
      expect(p[0].s).toBeCloseTo(at * L + C.spawnAhead, 6);
      expect(p[1].s - p[0].s).toBeCloseTo(C.spacing, 6);
      expect(p[2].s - p[1].s).toBeCloseTo(C.spacing, 6);
      for (const q of p) {
        expect(Math.abs(q.lat)).toBeGreaterThanOrEqual(C.lateral[0]);
        expect(Math.abs(q.lat)).toBeLessThanOrEqual(C.lateral[1]);
        expect(q.y).toBeGreaterThanOrEqual(C.height[0]);
        expect(q.y).toBeLessThanOrEqual(C.height[1]);
      }
      expect(Math.sign(p[0].lat)).toBe(-Math.sign(p[1].lat));
      expect(Math.sign(p[0].lat)).toBe(Math.sign(p[2].lat));
      expect(new Set(p.map((q) => q.key)).size).toBe(3);
      for (const q of p) expect(C.pool).toContain(q.key);
    }
  });
  it('erstes Sturmgut: Kristall-Blitzfänger + 2 verschiedene aus dem Pool', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const p = cargoParts(seed, true, 0.4, 700);
      expect(p[0].key).toBe('lightningRod:crystal');
      expect(new Set(p.map((q) => q.key)).size).toBe(3);
    }
  });
  it('spätes Ereignis: Bündel rücken nach vorn, damit sie vor dem Anlegen vorbeiziehen', () => {
    const p = cargoParts(3, false, 0.6, 700);
    expect(p[2].s).toBeLessThanOrEqual(700 - C.endMargin + 1e-6);
    expect(p[0].s).toBeGreaterThanOrEqual(0.6 * 700 + C.minAhead - 1e-6);
    expect(p[0].s).toBeLessThan(0.6 * 700 + C.spawnAhead);
  });
  it('ziehen mit −v vorbei und verwehen 260 m hinter der Insel; Böe versetzt weich bis 8 m', () => {
    const st = new CargoState();
    const taken: string[] = [], hooked: string[] = [], gone: string[] = [];
    st.setup(1, cargoParts(1, false, 0.3, 700), taken, hooked, gone);
    const hd = 30;
    st.step(H, 0.3 * 700, hd, 0, calm);
    const a = hd * Math.PI / 180;
    const q = st.pos[0], s0 = st.parts[0];
    // vorn = Kurs, links = Kurs + 90°
    expect(q.x).toBeCloseTo(Math.cos(a) * C.spawnAhead - Math.sin(a) * s0.lat, 3);
    expect(q.z).toBeCloseTo(Math.sin(a) * C.spawnAhead + Math.cos(a) * s0.lat, 3);
    // Böe: nach 1,5 s ≈ 63 %, nach 6 s ≈ 8 m
    const gust = { ux: 1, uz: 0, env: 1 };
    let d = 0.3 * 700;
    for (let i = 0; i < Math.round(1.5 / H); i++) st.step(H, d, hd, 0, gust);
    expect(st.shiftX).toBeGreaterThan(C.gustShift * 0.55);
    expect(st.shiftX).toBeLessThan(C.gustShift * 0.7);
    for (let i = 0; i < Math.round(6 / H); i++) st.step(H, d, hd, 0, gust);
    expect(st.shiftX).toBeGreaterThan(C.gustShift * 0.98);
    expect(st.shiftX).toBeLessThanOrEqual(C.gustShift);
    // vorbeifahren: Bündel 0 verweht bei rel < −260
    let lost = 0;
    while (d < st.parts[0].s + C.despawnBehind - 1) { d += 1; lost += st.step(H, d, hd, 0, calm); }
    expect(gone).toEqual([]);
    d += 2;
    lost += st.step(H, d, hd, 0, calm);
    expect(gone).toEqual(['c0']);
    expect(lost).toBe(1);
  });
  it('Fanghaken: höchstens 2, Abliefern, Gleiter zerstört ⇒ Bündel segeln zurück', () => {
    const st = new CargoState();
    const taken: string[] = [], hooked: string[] = [], gone: string[] = [];
    st.setup(2, cargoParts(2, false, 0.3, 700), taken, hooked, gone);
    st.step(H, 0.3 * 700, 0, 0, calm);
    for (let i = 0; i < 3; i++) { const q = st.pos[i]; st.snag(q.x + 1, q.y, q.z); }
    expect(hooked.length).toBe(TUNING.glider.snag.max);
    st.release();
    expect(hooked.length).toBe(0);
    expect(st.returning(0)).toBe(true);
    for (let i = 0; i < Math.round((TUNING.glider.snag.returnTime + 0.1) / H); i++) st.step(H, 0.3 * 700, 0, 0, calm);
    expect(st.returning(0)).toBe(false);
    const q = st.pos[1]; st.snag(q.x, q.y, q.z);
    expect(st.deliver()).toEqual(['c1']);
    expect(taken).toEqual(['c1']);
    expect(st.drifting()).toBe(2);
  });
});

describe('M7 Sturmgut auf der Fahrt (6.2, A19, A26)', () => {
  const trip = () => {
    const v = new Voyage();
    v.won = () => ['m1', 'm2', 'm3'];
    v.node = 'E'; v.visited = ['A', 'D', 'E'];
    expect(v.depart('F', 'cargo')).toBe(true);
    return v;
  };
  it('kein Beidrehen: Ereignis „cargo“ bei eventAt, Fahrt läuft weiter; cargoSeen zählt, erstes markiert', () => {
    const v = trip();
    const tr = v.trip!;
    for (let i = 0; i < 60 * 300 && tr.event!.phase === 'pending'; i++) v.step(H);
    expect(tr.event!.phase).toBe('active');
    expect(tr.status).toBe('sailing');
    expect(v.cargoSeen).toBe(1);
    expect(tr.event!.first).toBe(true);
    expect(v.events.some((e) => e.kind === 'cargo' && e.first)).toBe(true);
    expect(v.events.some((e) => e.kind === 'heave')).toBe(false);
  });
  it('speichern/laden: taken/hooked/gone bleiben, laufend bleibt laufend (kein zweites „voraus“)', () => {
    const v = trip();
    for (let i = 0; i < 60 * 300 && v.trip!.event!.phase === 'pending'; i++) v.step(H);
    const ev = v.trip!.event!;
    ev.taken.push('c0'); ev.hooked.push('c2'); ev.gone.push('c1');
    const snap = JSON.parse(JSON.stringify(v.snapshot()));
    expect(snap.trip.event).toMatchObject({ kind: 'cargo', taken: ['c0'], hooked: ['c2'], gone: ['c1'] });
    const w = new Voyage();
    w.load(snap, false, false, ['m1', 'm2', 'm3']);
    const e2 = w.trip!.event!;
    expect(e2.kind).toBe('cargo');
    expect(e2.phase).toBe('active');
    expect([e2.taken, e2.hooked, e2.gone]).toEqual([['c0'], ['c2'], ['c1']]);
    expect(w.cargoSeen).toBe(1);
    w.step(H);
    expect(w.cargoSeen).toBe(1);
    // manipuliert: unbekannte IDs fallen weg, Haken ≤ 2
    snap.trip.event = { kind: 'cargo', phase: 'active', taken: ['x', 'c0'], hooked: ['c0', 'c1', 'c2'], gone: 7 };
    const z = new Voyage();
    z.load(snap, false, false, ['m1', 'm2', 'm3']);
    expect(z.trip!.event!.taken).toEqual(['c0']);
    expect(z.trip!.event!.hooked).toEqual(['c1', 'c2']);
    expect(z.trip!.event!.gone).toEqual([]);
  });
  it('Händler im Sturmgürtel: Angebot aus buyPoolStorm (mit Glut-Blitzfänger), Wolkenmeer unverändert', () => {
    const seen = new Set<string>();
    for (let s = 1; s <= 300; s++) { const k = traderOffer(s, true); expect(TUNING.travel.trader.buyPoolStorm).toContain(k); seen.add(k); }
    expect(seen.has('lightningRod:glut')).toBe(true);
    for (let s = 1; s <= 100; s++) expect(TUNING.travel.trader.buyPool).toContain(traderOffer(s));
    expect(legDef('E-F').storm?.firstGround).toBe(2);
  });
});
