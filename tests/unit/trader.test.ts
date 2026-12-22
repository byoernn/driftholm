import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { KNIFF_IDS } from '../../src/systems/progress';
import { angleGap, cheapestPart, sellPrice, traderOffer, traderRows, wreckParts, WreckState, type TraderCtx } from '../../src/systems/travelEvents';
import type { KniffId } from '../../src/config/tuning';

/** M5 Etappe 2: Händler (7.2) und Wrack-Teile (6.2) – reine Logik. */
const T = TUNING.travel.trader, W = TUNING.travel.wreck;
const zero = () => Object.fromEntries(KNIFF_IDS.map((k) => [k, 0])) as Record<KniffId, number>;
const ctx = (o: Partial<TraderCtx> = {}): TraderCtx => ({
  stored: 0, capacity: 300, relics: [{ key: 'windmill:crystal', n: 2 }, { key: 'turret:glut', n: 1 }], canStore: () => true,
  sold: 0, bought: false, part: false, buyKey: 'pylon:glut', learned: zero(), done: zero(), giving: null, page: 0, ...o,
});

describe('M5 Händler (7.2)', () => {
  it('R24: Zeilen – Verkauf je Art, Kauf, Kniff-Rolle (nichts gelernt), Leb wohl, Schließen; Preise aus tuning', () => {
    const r = traderRows(ctx({ stored: 100 }));
    expect(r.map((q) => q.kind)).toEqual(['sell', 'sell', 'buy', 'scroll', 'continue', 'close']);
    expect(r[0]).toMatchObject({ key: 'windmill:crystal', label: 'Kristall-Windrad (2)', sub: `verkaufen → +${T.sellCrystal} E`, enabled: true });
    expect(r[1].sub).toBe(`verkaufen → +${T.sellGlut} E`);
    expect(r[2]).toMatchObject({ key: 'pylon:glut', sub: `kaufen ← ${T.buyGlut} E`, enabled: true });
    expect(sellPrice('turret:glut')).toBe(T.sellGlut);
    expect(sellPrice('turret:crystal')).toBe(T.sellCrystal);
  });
  it('R25: Verkauf gesperrt bei sellMax und vollem Speicher; Kauf gesperrt ohne Energie/Platz bzw. nach dem Kauf', () => {
    expect(traderRows(ctx({ sold: T.sellMax }))[0]).toMatchObject({ enabled: false, reason: `Höchstens ${T.sellMax} je Besuch` });
    // QA F8: grau erst ohne Platz; mit wenig Platz wird bis zur Grenze ausgezahlt
    expect(traderRows(ctx({ stored: 300 }))[0]).toMatchObject({ enabled: false, reason: 'Speicher voll' });
    expect(traderRows(ctx({ stored: 290 }))[0]).toMatchObject({ enabled: true, sub: 'verkaufen → +10 E (Speicher fast voll)' });
    expect(traderRows(ctx({ stored: 10 })).find((q) => q.kind === 'buy')).toMatchObject({ enabled: false, reason: 'Zu wenig Energie' });
    expect(traderRows(ctx({ stored: 100, canStore: () => false })).find((q) => q.kind === 'buy')).toMatchObject({ enabled: false, reason: 'Kein Platz' });
    expect(traderRows(ctx({ stored: 100, bought: true })).find((q) => q.kind === 'buy')).toMatchObject({ enabled: false, reason: 'Schon gekauft' });
  });
  it('R26: Fertigteil = billigster offene, gelernte Kniff; Tausch nur einmal; Zweitschritt „geben“ mit Zurück', () => {
    const learned = zero(), done = zero();
    learned.regen = 1; learned.windmill = 2; done.windmill = 1;
    const p = cheapestPart(learned, done);
    expect(p).not.toBeNull();
    const rows = traderRows(ctx({ learned, done }));
    expect(rows.find((q) => q.kind === 'part')!.label).toMatch(/^Fertigteil: /);
    expect(rows.some((q) => q.kind === 'scroll')).toBe(false);
    expect(traderRows(ctx({ learned, done, part: true })).find((q) => q.kind === 'part')).toMatchObject({ enabled: false, reason: 'Schon getauscht' });
    const g = traderRows(ctx({ learned, done, giving: 'part' }));
    expect(g.map((q) => q.kind)).toEqual(['give', 'give', 'back']);
    expect(traderRows(ctx({ relics: [] })).find((q) => q.kind === 'scroll')).toMatchObject({ enabled: false, reason: 'Kein Relikt' });
    // Zugsegel schon gelernt, sonst nichts offen: keine Tausch-Zeile
    const l2 = zero(), d2 = zero(); l2.sail = 1; d2.sail = 1;
    expect(traderRows(ctx({ learned: l2, done: d2 })).some((q) => q.kind === 'scroll' || q.kind === 'part')).toBe(false);
  });
  it('Blättern: höchstens maxRows Zeilen, Weiterfahren/Schließen bleiben, „Weitere (n) …“', () => {
    const relics = ['windmill', 'generator', 'turret', 'pylon', 'vault'].flatMap((t) => [{ key: `${t}:crystal`, n: 1 }, { key: `${t}:glut`, n: 1 }]);
    const p0 = traderRows(ctx({ relics, stored: 50 }));
    expect(p0.length).toBeLessThanOrEqual(T.maxRows);
    expect(p0.slice(-2).map((q) => q.kind)).toEqual(['continue', 'close']);
    expect(p0.find((q) => q.kind === 'more')!.label).toMatch(/^Weitere \(\d+\) …$/);
    const p1 = traderRows(ctx({ relics, stored: 50, page: 1 }));
    expect(p1[0].key).not.toBe(p0[0].key);
  });
  it('V6: Kein Geld-Kreislauf – Kauf ≥ 1,6 × Verkauf (Glut), Gewinn je Besuch ≤ 105 E; Angebot nur aus buyPool', () => {
    expect(T.buyGlut / T.sellGlut).toBeGreaterThanOrEqual(T.noLoopFactor);
    expect(T.sellMax * Math.max(T.sellGlut, T.sellCrystal)).toBeLessThanOrEqual(105);
    for (let s = 1; s <= 200; s++) expect(T.buyPool).toContain(traderOffer(s));
  });
  it('Verkauf aus Gürtel/Truhe: takeRelic nimmt nie mehr als vorhanden (kein negativer Bestand)', () => {
    const sim = new BaseSim();
    sim.addRelic('turret:glut', 1);
    expect(sim.takeRelic('turret:glut')).toBe(true);
    expect(sim.takeRelic('turret:glut')).toBe(false);
    expect(sim.relicCount('turret:glut')).toBe(0);
  });
});

describe('M5 Wrack (6.2)', () => {
  it('R17/R18: Deck-Kisten verschieden, Treibgut im erlaubten Raum, ≥ driftMinGap voneinander, nicht am Gleitersteg; deterministisch', () => {
    for (let s = 1; s <= 300; s++) {
      const p = wreckParts(s, false);
      expect(p).toEqual(wreckParts(s, false));
      const deck = p.filter((q) => q.kind === 'deck'), drift = p.filter((q) => q.kind === 'drift');
      expect(deck.length).toBe(W.deckCount);
      expect(drift.length).toBe(W.driftCount);
      expect(new Set(deck.map((q) => q.key)).size).toBe(W.deckCount);
      for (const d of drift) {
        expect(d.r).toBeGreaterThanOrEqual(W.driftDist[0] - 1e-9);
        expect(d.r).toBeLessThanOrEqual(W.driftDist[1] + 1e-9);
        expect(d.y).toBeGreaterThanOrEqual(W.driftHeight[0]);
        expect(d.y).toBeLessThanOrEqual(W.driftHeight[1]);
        expect(angleGap((d.a * 180) / Math.PI, TUNING.travel.dock.angleDeg)).toBeLessThanOrEqual(W.driftSectorDeg + 1e-6);
        expect(angleGap((d.a * 180) / Math.PI, TUNING.glider.padAngleDeg)).toBeGreaterThan(W.padClearDeg);
      }
      expect(Math.hypot(drift[0].x - drift[1].x, drift[0].z - drift[1].z)).toBeGreaterThanOrEqual(W.driftMinGap);
    }
  });
  it('R20: erstes Wrack – Treibgut 0 ist die Kniff-Rolle „Zugsegel“', () => {
    expect(wreckParts(7, true).find((q) => q.id === 'drift0')!.key).toBe(`kniff:${W.firstWreckKniff}`);
    expect(wreckParts(7, false).some((q) => q.key.startsWith('kniff:'))).toBe(false);
  });
  it('R19: Fanghaken – höchstens snag.max, nur im Radius, Ablieferung leert den Haken, Zerstörung schickt zurück', () => {
    const w = new WreckState();
    const taken: string[] = [], hooked: string[] = [];
    w.setup(3, false, taken, hooked);
    w.place(100, -3, 0, () => 0, 0, 0.8);
    const d = w.parts.filter((q) => q.kind === 'drift');
    const i0 = w.index(d[0].id), i1 = w.index(d[1].id);
    const p0 = w.pos[i0];
    expect(w.snag(p0.x + 50, p0.y, p0.z)).toBeNull();
    expect(w.snag(p0.x + 1, p0.y, p0.z)).toBe(d[0].id);
    const p1 = w.pos[i1];
    expect(w.snag(p1.x, p1.y, p1.z)).toBe(d[1].id);
    expect(hooked.length).toBe(Math.min(2, TUNING.glider.snag.max));
    w.release();
    expect(hooked.length).toBe(0);
    expect(w.returning(i0)).toBe(true);
    for (let k = 0; k < 60 * (TUNING.glider.snag.returnTime + 1); k++) w.step(1 / 60);
    expect(w.returning(i0)).toBe(false);
    w.snag(w.pos[i0].x, w.pos[i0].y, w.pos[i0].z);
    expect(w.deliver()).toEqual([d[0].id]);
    expect(taken).toEqual([d[0].id]);
    expect(w.outside()).toBe(W.deckCount + W.driftCount - 1);
    // Review R3: Teile am Haken zählen als noch nicht geborgen (Rückfrage beim Weiterfahren)
    w.snag(w.pos[i1].x, w.pos[i1].y, w.pos[i1].z);
    expect(hooked.length).toBe(1);
    expect(w.outside()).toBe(W.deckCount + W.driftCount - 1);
  });
});
