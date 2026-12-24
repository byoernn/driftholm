import { describe, expect, it } from 'vitest';
import { TUNING, type ForgePart } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, enemyHitRadius, type CombatWorld } from '../../src/systems/combat';
import { BELLOWS, forgeBar, forgeCycle, forgeDir, forgeGlowTime, forgePartMax, forgeRiseMax, hullRadius } from '../../src/systems/forge';
import { FORGE_WAVE, Mission, missionCalm, missionWaves, nextMission, type MissionEvent } from '../../src/systems/mission';
import { applyCheckpointHeartFloor, applySave, serialize, snapshot } from '../../src/systems/save';

/**
 * M9 Stufe 5 – Mission 10 „Die kalte Esse“, Glutesse (docs/specs/M9-glutriff.md 10.2–10.5, 15.1, 15.4): Rhythmus auf dem Takt,
 * Bälge nur im Atem offen, Pool-Plätze, Schlacke (Bomben-Pool, nie Herzstein, nie an der Figur), Ermüdung, Aufstieg, Herd, Erkalten,
 * Checkpoint mit Teil-HP, Härtung, Begleitung je Zyklus.
 */
const H = TUNING.physics.fixedStep, F = TUNING.enemies.forge, M10 = TUNING.missions.m10;
const flatWorld = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 40 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const setup = () => {
  const sim = new BaseSim();
  sim.setEnergy(sim.capacity);
  const combat = new CombatSim(sim, flatWorld());
  const mission = new Mission(sim, combat);
  sim.missionsWon.push('m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9');
  sim.campaign.chapter2.unlocked = true;
  sim.voyage.node = 'N'; sim.voyage.visited = ['A', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N']; sim.voyage.driveUnlocked = true;
  sim.collected.add('E1');
  mission.begin('m10');
  return { sim, combat, mission, ev: [] as MissionEvent[] };
};
type S = ReturnType<typeof setup>;
const step = (s: S, sec: number, o: { killEscort?: boolean; until?: () => boolean } = {}) => {
  for (let i = 0; i < sec / H; i++) {
    s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
    s.sim.heartHp = TUNING.heart.hp;
    s.ev.push(...s.mission.events); s.mission.events = [];
    s.combat.events = [];
    if (o.killEscort) for (const e of s.combat.enemies) if (e.alive && !e.forgePart) s.combat.killEnemy(e.id);
    if (o.until?.()) return true;
  }
  return false;
};
/** bis zum Angriff der Esse-Welle (Vorhut sofort besiegt) */
const toForge = (s: S) => {
  expect(step(s, 400, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
  expect(step(s, 200, { killEscort: true, until: () => s.sim.mission.phase !== 'attack' })).toBe(true);
  expect(step(s, 100, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
  expect(s.mission.forgeWave).toBe(true);
};
const forgeEv = (s: S, k: string) => s.ev.filter((e) => e.kind === 'forge' && e.e.kind === k);
const partOf = (s: S, p: ForgePart) => s.combat.enemies.find((e) => e.alive && e.forgePart === p) ?? null;

describe('M9 Mission 10 – Glutesse', () => {
  it('Ablauf: Ruhe calmFirst, Vorhut, phase2Delay s später die Esse; Mission 10 folgt auf Mission 9', () => {
    const s = setup();
    expect(nextMission('m9')).toBe('m10');
    expect(s.sim.mission.timer).toBeCloseTo(M10.calmFirst * TUNING.mission.difficulty.calmMul);
    expect(missionWaves('m10').length).toBe(2);
    expect(missionCalm('m10', FORGE_WAVE) + TUNING.waves.warningTime).toBeCloseTo(M10.phase2Delay);
    toForge(s);
    expect(s.mission.forge.phase).toBe(2);
    expect(s.mission.forge.state).toBe('deep');
    expect(s.mission.forge.top).toBeCloseTo(F.top);
  });

  it('Takt: 40 s Zyklus = 16 Takte, Glühen 11 Takte; Atem beginnt auf einem Taktanfang (V23, ± 1 Bild)', () => {
    expect(forgeBar()).toBeCloseTo(2.5);
    expect(forgeCycle()).toBeCloseTo(40);
    expect(forgeGlowTime()).toBeCloseTo(27.5);
    const s = setup();
    toForge(s);
    step(s, 125, { killEscort: true });
    const b = s.mission.forge.breathStarts;
    expect(b.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < b.length; i++) expect(Math.abs(b[i] - b[i - 1] - 40)).toBeLessThanOrEqual(H + 1e-9);
    expect(Math.abs(b[0] - 27.5)).toBeLessThanOrEqual(H + 1e-9);
    expect(forgeEv(s, 'breathWarn').length).toBe(b.length);
  });

  it('Bälge nur im Atemfenster im Pool; 6 Pool-Plätze (A24); Teil-Trefferkugeln', () => {
    const s = setup();
    toForge(s);
    const F2 = s.mission.forge;
    expect(BELLOWS.every((p) => partOf(s, p) === null)).toBe(true);
    expect(s.combat.reserve).toBe(F.poolSlots);
    expect(step(s, 40, { killEscort: true, until: () => F2.breath === 'breathe' })).toBe(true);
    for (const p of BELLOWS) {
      const e = partOf(s, p)!;
      expect(e).not.toBeNull();
      expect(e.hp).toBeCloseTo(forgePartMax(p));
      expect(enemyHitRadius(e)).toBeCloseTo(F.parts[p].r);
    }
    expect(s.combat.reserve).toBe(F.poolSlots - 4);
    expect(partOf(s, 'core')).toBeNull();
    // Schaden bleibt über das Schließen hinweg erhalten
    s.combat.damageEnemy(partOf(s, 'bN')!.id, 100, 'debug');
    expect(step(s, 20, { killEscort: true, until: () => F2.breath === 'glow' })).toBe(true);
    expect(BELLOWS.every((p) => partOf(s, p) === null)).toBe(true);
    expect(F2.hp.bN).toBeCloseTo(forgePartMax('bN') - 100);
  });

  it('Balg zerstört: Glühen −3 s, +30 E, Schlackenbogen −1; alle vier ⇒ Aufstieg, Herd offen, Phase-3-Stand gespeichert', () => {
    const s = setup();
    toForge(s);
    const F2 = s.mission.forge;
    const glow0 = F2.glowLen();
    F2.damagePart('bN', 1e6);
    expect(F2.down.bN).toBe(true);
    expect(F2.glowLen()).toBeCloseTo(glow0 - F.bellowsGlowCut);
    expect(forgeEv(s, 'bellowsDown').length + F2.events.filter((e) => e.kind === 'bellowsDown').length).toBeGreaterThanOrEqual(1);
    for (const p of ['bE', 'bS', 'bW'] as const) F2.damagePart(p, 1e6);
    step(s, 0.1);
    expect(F2.phase).toBe(3);
    expect(s.sim.mission.forge?.phase).toBe(3);
    expect(forgeEv(s, 'forgePhase').length).toBe(1);
    expect(step(s, F.riseTime + 1, { killEscort: true, until: () => F2.state === 'open' })).toBe(true);
    expect(Math.hypot(F2.x, F2.z)).toBeCloseTo(F.riseDist, 3);
    expect(F2.top).toBeCloseTo(F.riseTop, 3);
    expect(partOf(s, 'core')).not.toBeNull();
    // Herd zerstört ⇒ Erkalten, Sinken, Sieg (Mission gewonnen, Stand gelöscht)
    s.combat.damageEnemy(partOf(s, 'core')!.id, 1e6, 'debug');
    expect(step(s, F.coolTime + F.crashTime + 10, { killEscort: true, until: () => s.sim.mission.phase === 'won' })).toBe(true);
    expect(forgeEv(s, 'forgeDown').length).toBe(1);
    expect(s.sim.mission.forge ?? null).toBeNull();
    expect(s.combat.reserve).toBe(0);
  });

  it('Schlacke: im Bomben-Pool (Flag slag), nie auf den Herzstein, nie ≤ figureClear m an der Figur, Mal warn s vor dem Einschlag', () => {
    const s = setup();
    s.combat.player = { x: 10, y: 0, z: 0 };
    toForge(s);
    step(s, 60, { killEscort: true });
    const warns = forgeEv(s, 'slagWarn').map((e) => (e as { e: { x: number; z: number } }).e);
    expect(warns.length).toBeGreaterThan(3);
    for (const w of warns) {
      expect(Math.hypot(w.x, w.z)).toBeGreaterThan(TUNING.heart.radius);
      expect(Math.hypot(w.x - 10, w.z)).toBeGreaterThan(F.slag.figureClear);
    }
    expect(s.combat.slagStats.thrown).toBe(warns.length);
  });

  it('Begleitung je Zyklus (Schwärmer, Bomber ab Zyklus bomberFrom, Traube jeden 2. Zyklus) und Segler aus den Schloten', () => {
    const s = setup();
    toForge(s);
    step(s, forgeCycle() * 3 + 1);
    const esc = forgeEv(s, 'escort').map((e) => (e as { e: { cycle: number; swarmers: number; bombers: number; clusters: number } }).e);
    expect(esc.slice(0, 3).map((e) => [e.cycle, e.swarmers, e.bombers, e.clusters])).toEqual([
      [1, M10.escort.swarmers, 0, 0], [2, M10.escort.swarmers, 0, 1], [3, M10.escort.swarmers, M10.escort.bombers, 0],
    ]);
    expect(s.mission.forge.soarersOut).toBeGreaterThanOrEqual(3 * F.soarersPerGlow);
  });

  it('Ermüdung ab dem tireFrom. Atemfenster, höchstens bis tireMax; Hülle als Glocke (oben weit, innen offen)', () => {
    const s = setup();
    toForge(s);
    step(s, forgeCycle() * (F.tireFrom + 2) + 1, { killEscort: true });
    expect(s.mission.forge.rise).toBeGreaterThan(0);
    expect(s.mission.forge.rise).toBeLessThanOrEqual(forgeRiseMax());
    expect(hullRadius(0)).toBeCloseTo(F.hullTop);
    expect(hullRadius(-F.height)).toBeCloseTo(F.hullBottom);
    const F2 = s.mission.forge;
    // Wand trifft, Schale innen frei
    expect(F2.inHull(F2.x + F.hullTop - 1, F2.top - 1, F2.z)).toBe(true);
    expect(F2.inHull(F2.x, F2.top - 3, F2.z)).toBe(false);
    expect(F2.inHull(F2.x, F2.top - F.height + 1, F2.z)).toBe(true);
  });

  it('Richtung aus dem Seed: nie ± dockClearDeg um Ankerplatz und Steg', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const a = forgeDir(seed);
      for (const b of [TUNING.travel.dock.angleDeg, TUNING.glider.padAngleDeg]) expect(Math.abs((((a - b) % 360) + 540) % 360 - 180)).toBeGreaterThanOrEqual(F.dockClearDeg - 1e-9);
    }
  });

  it('Checkpoint Phase 3: Teil-HP gespeichert, Wiederholung beginnt oben mit offenem Herd, Herz ≥ 40 %', () => {
    const s = setup();
    toForge(s);
    for (const p of BELLOWS) s.mission.forge.damagePart(p, 1e6);
    step(s, 0.1);
    const cp = snapshot(s.sim, 0) as unknown as Record<string, unknown> & { mission: { phase: string } };
    cp.mission.phase = 'warning';
    const raw = JSON.parse(JSON.stringify(serialize(s.sim, 0))) as Record<string, unknown>;
    expect((raw.mission as { forge?: { phase: number } }).forge?.phase).toBe(3);
    const t = setup();
    t.sim.heartHp = 50;
    expect(applySave(t.sim, cp, true)).toBe(true);
    t.sim.heartHp = 50;
    expect(applyCheckpointHeartFloor(t.sim)).toBe(true);
    expect(t.sim.heartHp).toBeCloseTo(M10.checkpointHeartFloor * TUNING.heart.hp);
    t.mission.startWarning(FORGE_WAVE + 1);
    step(t, TUNING.waves.warningTime + 0.1);
    expect(t.mission.forge.phase).toBe(3);
    expect(t.mission.forge.state).toBe('open');
    expect(t.mission.forge.down.bN).toBe(true);
  });

  it('Härtung (15.4): HP geklemmt, Phase 3 nur ohne Bälge, Herd 0 ⇒ verworfen, breaths/rise geklemmt; m10 nur an N', () => {
    const s = setup();
    toForge(s);
    const base = JSON.parse(JSON.stringify(serialize(s.sim, 0))) as Record<string, unknown> & { mission: Record<string, unknown>; voyage: Record<string, unknown> };
    const load = (f: (d: typeof base) => void) => { const d = JSON.parse(JSON.stringify(base)) as typeof base; f(d); const t = setup(); applySave(t.sim, d); return t.sim; };
    let r = load((d) => { d.mission.forge = { phase: 3, hp: { bN: 9999, bE: 100, bS: 0, bW: 0, core: 500 }, breaths: 500, rise: 400 }; });
    expect(r.mission.forge?.phase).toBe(2);
    expect(r.mission.forge?.hp.bN).toBeCloseTo(forgePartMax('bN'));
    expect(r.mission.forge?.breaths).toBe(99);
    expect(r.mission.forge?.rise).toBeCloseTo(forgeRiseMax());
    r = load((d) => { d.mission.forge = { phase: 2, hp: { bN: 1, bE: 1, bS: 1, bW: 1, core: 0 }, breaths: 1, rise: 0 }; });
    expect(r.mission.forge ?? null).toBeNull();
    r = load((d) => { d.mission.forge = { phase: 2, hp: { bN: 'x' }, breaths: 1, rise: 0 }; });
    expect(r.mission.forge ?? null).toBeNull();
    r = load((d) => { d.voyage.node = 'M'; });
    expect(r.mission.id).toBe('m9');
    expect(r.mission.phase).toBe('won');
    r = load((d) => { (d as Record<string, unknown>).campaign = { chapter2: { done: true, doneAt: 5, stats: { forgeTime: 300 } } }; });
    expect(r.campaign.chapter2.done).toBe(false);
  });
});
