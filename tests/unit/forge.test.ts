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

  it('Balg zerstört: Glühen ab dem nächsten Zyklus 1 Takt kürzer (eingefroren), +30 E, Schlackenbogen −1; alle vier ⇒ Aufstieg, Herd offen, Phase-3-Stand gespeichert', () => {
    const s = setup();
    toForge(s);
    const F2 = s.mission.forge;
    const glow0 = F2.glowLen();
    F2.damagePart('bN', 1e6);
    expect(F2.down.bN).toBe(true);
    // laufender Zyklus eingefroren, der nächste beginnt einen Takt früher mit dem Atmen
    expect(F2.glowLen()).toBeCloseTo(glow0);
    expect(step(s, 45, { killEscort: true, until: () => F2.cycle === 1 })).toBe(true);
    expect(F2.glowLen()).toBeCloseTo(glow0 - F.bellowsGlowCutBars * forgeBar());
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
      [1, M10.escort.swarmers, 1 >= M10.escort.bomberFrom ? M10.escort.bombers : 0, 0], [2, M10.escort.swarmers, 2 >= M10.escort.bomberFrom ? M10.escort.bombers : 0, 1], [3, M10.escort.swarmers, M10.escort.bombers, 0],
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
    /** Esse-Stand gilt nur im Checkpoint (Vorwarnung, Review 8) */
    const loadCp = (f: (d: typeof base) => void) => load((d) => { d.mission.phase = 'warning'; f(d); (d as Record<string, unknown>).checkpoint = JSON.parse(JSON.stringify(d)); });
    // Review 8: in der Ruhe gespeicherter Esse-Stand wird nicht übernommen
    expect(load((d) => { d.mission.phase = 'calm'; d.mission.forge = { phase: 2, hp: { bN: 1, bE: 1, bS: 1, bW: 1, core: 9 }, breaths: 1, rise: 0 }; }).mission.forge ?? null).toBeNull();
    let r = loadCp((d) => { d.mission.forge = { phase: 3, hp: { bN: 9999, bE: 100, bS: 0, bW: 0, core: 500 }, breaths: 500, rise: 400 }; });
    expect(r.mission.forge?.phase).toBe(2);
    expect(r.mission.forge?.hp.bN).toBeCloseTo(forgePartMax('bN'));
    expect(r.mission.forge?.breaths).toBe(99);
    expect(r.mission.forge?.rise).toBeCloseTo(forgeRiseMax());
    r = loadCp((d) => { d.mission.forge = { phase: 2, hp: { bN: 1, bE: 1, bS: 1, bW: 1, core: 0 }, breaths: 1, rise: 0 }; });
    expect(r.mission.forge ?? null).toBeNull();
    r = loadCp((d) => { d.mission.forge = { phase: 2, hp: { bN: 'x' }, breaths: 1, rise: 0 }; });
    expect(r.mission.forge ?? null).toBeNull();
    r = load((d) => { d.voyage.node = 'M'; });
    expect(r.mission.id).toBe('m9');
    expect(r.mission.phase).toBe('won');
    r = load((d) => { (d as Record<string, unknown>).campaign = { chapter2: { done: true, doneAt: 5, stats: { forgeTime: 300 } } }; });
    expect(r.campaign.chapter2.done).toBe(false);
    // QA N4: done ohne m10 ⇒ hart zurück (auch Epilog, Esse-Zeit)
    expect(r.campaign.chapter2.epilogSeen).toBe(false);
    expect(r.campaign.chapter2.stats.forgeTime).toBe(0);
    // QA N2: Kampfzeit gegen die Esse im Stand, gedeckelt
    r = loadCp((d) => { d.mission.forge = { phase: 2, hp: { bN: 1, bE: 1, bS: 1, bW: 1, core: 9 }, breaths: 1, rise: 0, time: 123.5 }; });
    expect(r.mission.forge?.time).toBeCloseTo(123.5);
    r = loadCp((d) => { d.mission.forge = { phase: 2, hp: { bN: 1, bE: 1, bS: 1, bW: 1, core: 9 }, breaths: 1, rise: 0, time: 1e12 }; });
    expect(r.mission.forge?.time).toBe(TUNING.save.maxStat);
  });

  it('QA N1/N2: Laden eines Phase-3-Checkpoints hebt das Herz auf 40 %; die Esse-Zeit läuft vom gespeicherten Stand weiter', () => {
    const s = setup();
    toForge(s);
    step(s, 30, { killEscort: true });
    for (const p of BELLOWS) s.mission.forge.damagePart(p, 1e6);
    step(s, 0.1);
    expect(s.sim.mission.forge?.time ?? 0).toBeGreaterThan(29);
    const cp = JSON.parse(JSON.stringify(snapshot(s.sim, 0))) as Record<string, unknown> & { mission: { phase: string; heartHp: number } };
    cp.mission.phase = 'warning';
    cp.mission.heartHp = 20;
    const raw = { ...cp, mission: { ...cp.mission, phase: 'calm' }, checkpoint: cp };
    const t = setup();
    expect(applySave(t.sim, raw)).toBe(true);
    expect(t.sim.mission.phase).toBe('warning');
    expect(t.sim.heartHp).toBeCloseTo(M10.checkpointHeartFloor * TUNING.heart.hp);
    t.mission.startWarning(FORGE_WAVE + 1);
    step(t, TUNING.waves.warningTime + 0.1);
    expect(t.mission.forgeTime).toBeGreaterThan(29);
  });

  it('Wiederholung m10: keine Relikte, Kniffe oder Wellen-Energie (sim.dropped unverändert), Sieg nur +replayReward E; Flag gespeichert und gehärtet', () => {
    const s = setup();
    s.sim.missionsWon.push('m10');
    s.sim.campaign.chapter2.done = true;
    s.mission.begin('m10');
    s.sim.mission.replay = { to: null };
    const dropped0 = JSON.stringify(s.sim.dropped), kn0 = JSON.stringify(s.sim.progress.snapshot());
    // gespeichert und gehärtet
    const raw = JSON.parse(JSON.stringify(serialize(s.sim, 0))) as Record<string, unknown> & { mission: Record<string, unknown> };
    expect(raw.mission.replay).toEqual({ to: null });
    let t = setup(); t.sim.missionsWon.push('m10');
    applySave(t.sim, { ...raw, missionsWon: [...t.sim.missionsWon] });
    expect(t.sim.mission.replay).toEqual({ to: null });
    t = setup();
    applySave(t.sim, { ...raw, mission: { ...raw.mission, replay: { to: 'Q' } }, missionsWon: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10'] });
    expect(t.sim.mission.replay).toEqual({ to: null });
    // ohne Sieg in m10 keine Wiederholung
    t = setup();
    applySave(t.sim, { ...raw, missionsWon: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'] });
    expect(t.sim.mission.id).toBe('m10');
    expect(t.sim.mission.replay ?? null).toBeNull();
    // Vorhut-Welle: keine Belohnung
    expect(step(s, 400, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
    s.sim.setEnergy(0);
    expect(step(s, 200, { killEscort: true, until: () => s.sim.mission.phase !== 'attack' })).toBe(true);
    const wEnd = s.ev.find((e) => e.kind === 'waveEnd');
    expect(wEnd && wEnd.kind === 'waveEnd' ? wEnd.rewards.length : -1).toBe(0);
    expect(JSON.stringify(s.sim.dropped)).toBe(dropped0);
    // Esse besiegen ⇒ Sieg mit fester Energie, Flag gelöscht, keine Relikt-Belohnung
    expect(step(s, 100, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
    for (const p of BELLOWS) s.mission.forge.damagePart(p, 1e6);
    expect(step(s, F.riseTime + 2, { killEscort: true, until: () => s.mission.forge.state === 'open' })).toBe(true);
    s.combat.damageEnemy(partOf(s, 'core')!.id, 1e6, 'debug');
    s.sim.setEnergy(0);
    expect(step(s, F.coolTime + F.crashTime + 10, { killEscort: true, until: () => s.sim.mission.phase === 'won' })).toBe(true);
    const won = s.ev.find((e) => e.kind === 'won');
    expect(won && won.kind === 'won' ? won.replayE : -1).toBeCloseTo(TUNING.campaign.chapter2.replayReward);
    expect(s.sim.mission.replay ?? null).toBeNull();
    expect(JSON.stringify(s.sim.dropped)).toBe(dropped0);
    expect(JSON.stringify(s.sim.progress.snapshot())).toBe(kn0);
  });

  it('Takt: ein Balg, der im Atmen fällt, verkürzt das laufende Fenster nicht; jeder Atem beginnt auf einem Taktanfang (V23)', () => {
    const s = setup();
    toForge(s);
    const F2 = s.mission.forge;
    expect(step(s, 40, { killEscort: true, until: () => F2.breath === 'breathe' })).toBe(true);
    const len0 = F2.cycleLen();
    F2.damagePart('bE', 1e6);
    step(s, 0.1, { killEscort: true });
    expect(F2.down.bE).toBe(true);
    expect(F2.cycleLen()).toBeCloseTo(len0);
    step(s, 200, { killEscort: true });
    const b = F2.breathStarts;
    expect(b.length).toBeGreaterThanOrEqual(4);
    const bar = forgeBar();
    for (const t of b) { const k = t / bar; expect(Math.abs(k - Math.round(k)) * bar).toBeLessThanOrEqual(H + 1e-9); }
  });

  it('Review 4: Stand ohne Bälge (Phase 2 gespeichert) ⇒ Phase 3 mit offenem Herd', () => {
    const s = setup();
    toForge(s);
    const F2 = s.mission.forge;
    const d = F2.data();
    d.phase = 2; d.hp.bN = d.hp.bE = d.hp.bS = d.hp.bW = 0;
    F2.begin(d, 1, 2, 1, 7);
    expect(F2.phase).toBe(3);
    expect(F2.state).toBe('open');
    expect(F2.isOpen('core')).toBe(true);
  });

  /** Schüsse wie im Spiel: Gegner-Kugeln zuerst, dann prallen sie an der Hülle ab (main.ts extraHit) */
  const wireHull = (s: S) => {
    const n = { nx: 0, ny: 1, nz: 0 };
    s.combat.extraHit = (ax, ay, az, bx, by, bz) => s.mission.forge.alive && s.mission.forge.castHull(ax, ay, az, bx, by, bz, 0, n) >= 0;
  };
  /** n Gleiter-Schüsse aus (ox, oy, oz) auf Teil p (je Schritt einer), Schaden am Teil */
  const volley = (s: S, p: ForgePart, ox: number, oy: number, oz: number, n = 20, source: 'glider' | 'auto' = 'glider') => {
    const F2 = s.mission.forge, e = partOf(s, p)!, hp0 = e.hp, q = { x: 0, y: 0, z: 0 };
    const G = TUNING.glider.gun;
    for (let i = 0; i < n; i++) {
      F2.partPos(p, q);
      const dx = q.x - ox, dy = q.y - oy, dz = q.z - oz, L = Math.hypot(dx, dy, dz);
      s.combat.fireShot(ox, oy, oz, dx / L, dy / L, dz / L, source === 'glider' ? { source, damage: G.damage, speed: G.speed, life: G.life, gravity: 0 } : { source });
      s.sim.beginStep(H); s.combat.step(H); s.sim.endStep(H); s.combat.events = [];
    }
    for (let i = 0; i < 90; i++) { s.sim.beginStep(H); s.combat.step(H); s.sim.endStep(H); s.combat.events = []; }
    return hp0 - (partOf(s, p)?.hp ?? 0);
  };

  it('B1: Bälge im Atemfenster mit echten Schüssen trefferbar – schräg von außen, seitlich, von unten; geschlossen prallt alles ab', () => {
    const s = setup();
    toForge(s);
    wireHull(s);
    s.combat.aiEnabled = false;
    const F2 = s.mission.forge, q = { x: 0, y: 0, z: 0 };
    expect(step(s, 40, { killEscort: true, until: () => F2.breath === 'breathe' })).toBe(true);
    for (const p of BELLOWS) {
      F2.partPos(p, q);
      const dx = q.x - F2.x, dz = q.z - F2.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
      for (const [name, o] of [['schräg', [22, 10]], ['seitlich', [35, 0]], ['von unten', [12, -25]]] as const) {
        const dmg = volley(s, p, q.x + ux * o[0] - uz * 4, q.y + o[1], q.z + uz * o[0] + ux * 4, 10);
        expect(dmg, `${p} ${name}`).toBeCloseTo(10 * TUNING.glider.gun.damage, 3);
      }
    }
    // Schüsse auf die geschlossene Glocke (Glühen) prallen ab
    expect(step(s, 20, { killEscort: true, until: () => F2.breath === 'glow' })).toBe(true);
    const n = { nx: 0, ny: 1, nz: 0 };
    F2.partPos('bN', q);
    expect(partOf(s, 'bN')).toBeNull();
    // waagrecht auf die Flanke: Treffer auf der Wand, Normale nach außen
    expect(F2.castHull(F2.x + 40, F2.top - 15, F2.z, F2.x, F2.top - 15, F2.z, 0, n)).toBeGreaterThanOrEqual(0);
    expect(n.nx).toBeGreaterThan(0.9);
    // von oben in die Schale: Grund getroffen, Normale nach oben
    expect(F2.castHull(F2.x + 2, F2.top + 10, F2.z, F2.x + 2, F2.top - 30, F2.z, 0, n)).toBeGreaterThanOrEqual(0);
    expect(n.ny).toBe(1);
  });

  it('B1: Kaltherd in Phase 3 von Gleiter (oben, schräg, seitlich) und von einem Inselturm trefferbar; Sichtlinie frei', () => {
    const s = setup();
    toForge(s);
    wireHull(s);
    s.combat.aiEnabled = false;
    const F2 = s.mission.forge;
    F2.forcePhase3();
    expect(step(s, F.riseTime + 1, { killEscort: true, until: () => F2.state === 'open' })).toBe(true);
    const q = { x: 0, y: 0, z: 0 }, n = { nx: 0, ny: 1, nz: 0 };
    F2.partPos('core', q);
    // Herd in der Mündung: Mitte über dem Rand
    expect(q.y).toBeGreaterThan(F2.top);
    const ix = -F2.x / Math.hypot(F2.x, F2.z), iz = -F2.z / Math.hypot(F2.x, F2.z);
    const trials: [string, number, number, number][] = [
      ['von oben', q.x + 0.5, q.y + 15, q.z],
      ['schräg', q.x + ix * 12, q.y + 12, q.z + iz * 12],
      ['seitlich 40 m', q.x - iz * 40, q.y, q.z + ix * 40],
    ];
    for (const [name, ox, oy, oz] of trials) {
      expect(volley(s, 'core', ox, oy, oz, 10), name).toBeCloseTo(10 * TUNING.glider.gun.damage, 3);
    }
    // Inselturm: jeder Sockel auf der Seite zur Esse (Turmhöhe ≈ socketHeight + 2 m über dem Fuß) sieht den Herd und trifft
    let seen = 0;
    for (const so of TUNING.build.sockets) {
      if (so.x * -ix + so.z * -iz < 0) continue;
      const py = TUNING.build.socketHeight + 2;
      const free = F2.castHull(so.x, py, so.z, q.x, q.y, q.z, 0, n) < 0;
      if (!free) continue;
      seen++;
      expect(volley(s, 'core', so.x, py, so.z, 5, 'auto'), `Sockel ${so.x},${so.z}`).toBeCloseTo(5 * TUNING.turret.damage, 3);
    }
    expect(seen).toBeGreaterThanOrEqual(2);
  });
});
