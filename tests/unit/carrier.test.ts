import { describe, expect, it } from 'vitest';
import { TUNING, type CarrierPart } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { callInterval, carrierSpeed, partMax } from '../../src/systems/carrier';
import { CombatSim, enemyHitRadius, type CombatWorld } from '../../src/systems/combat';
import { Mission, missionWaves, type MissionEvent } from '../../src/systems/mission';
import { applyCheckpointHeartFloor, applySave, serialize, snapshot } from '../../src/systems/save';
import { chainHitDamage } from '../../src/systems/storm';

/**
 * M7 Stufe 4 – Mission 5 „Auge des Sturms“, Sturmträger (docs/specs/M7-sturmguertel.md 8.2–8.4, 13.4): Teile im Pool (4 Plätze),
 * Sturmhülle, Luke nur offen, Tempo/Blitzruf je Segelwerk, Teppich, Phase 3 bei 35 %, Checkpoint mit Teil-HP, Sieg.
 */
const H = TUNING.physics.fixedStep, C = TUNING.enemies.carrier, M5 = TUNING.missions.m5;
const flatWorld = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 40 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const setup = () => {
  const sim = new BaseSim();
  sim.setEnergy(sim.capacity);
  const combat = new CombatSim(sim, flatWorld());
  const mission = new Mission(sim, combat);
  sim.missionsWon.push('m1', 'm2', 'm3', 'm4');
  sim.voyage.node = 'H'; sim.voyage.visited = ['A', 'D', 'E', 'G', 'H']; sim.voyage.driveUnlocked = true;
  sim.collected.add('E1');
  mission.begin('m5');
  return { sim, combat, mission, ev: [] as MissionEvent[] };
};
type S = ReturnType<typeof setup>;
const step = (s: S, sec: number, o: { killNonCarrier?: boolean; until?: () => boolean } = {}) => {
  for (let i = 0; i < sec / H; i++) {
    s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
    s.sim.heartHp = TUNING.heart.hp;
    s.ev.push(...s.mission.events); s.mission.events = [];
    s.combat.events = [];
    if (o.killNonCarrier) for (const e of s.combat.enemies) if (e.alive && !e.carrierPart) s.combat.killEnemy(e.id);
    if (o.until?.()) return true;
  }
  return false;
};
/** bis zum Angriff der Sturmträger-Welle (Vorhut sofort besiegt) */
const toCarrier = (s: S) => {
  expect(step(s, 400, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
  expect(step(s, 200, { killNonCarrier: true, until: () => s.sim.mission.phase !== 'attack' })).toBe(true);
  expect(step(s, 100, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
  expect(s.mission.carrierWave).toBe(true);
  expect(step(s, 60, { until: () => s.mission.carrier.state === 'orbit' })).toBe(true);
};
const parts = (s: S) => s.combat.enemies.filter((e) => e.alive && e.carrierPart);
const partOf = (s: S, p: CarrierPart) => s.combat.enemies.find((e) => e.alive && e.carrierPart === p) ?? null;
const carrierEv = (s: S, k: string) => s.ev.filter((e) => e.kind === 'carrier' && e.e.kind === k).length;

describe('M7 Mission 5 – Sturmträger', () => {
  it('Ablauf: Ruhe calmFirst, Vorhut (2 Gruppen, Härte 1,4), carrierDelay s später der Sturmträger', () => {
    const s = setup();
    expect(s.sim.mission.timer).toBeCloseTo(M5.calmFirst);
    const w = missionWaves('m5');
    expect(w[0].groups.map((g) => [g.t, g.dir, g.swarmers, g.bombers])).toEqual([[0, 0, 10, 2], [15, 180, 8, 2]]);
    expect(w[0].hpMul).toBeCloseTo(1.4);
    expect(step(s, 400, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
    expect(step(s, 200, { killNonCarrier: true, until: () => s.sim.mission.phase !== 'attack' })).toBe(true);
    // Ruhe + Vorwarnung = carrierDelay
    const t0 = s.sim.mission.stats.time;
    expect(step(s, 100, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
    expect(s.sim.mission.stats.time - t0).toBeCloseTo(M5.carrierDelay, 0);
    expect(carrierEv(s, 'carrierAppear')).toBe(1);
    // 300 m voraus, Höhe altitude über der Herzstein-Oberkante
    const c = s.mission.carrier;
    expect(Math.hypot(c.x, c.z)).toBeGreaterThan(C.appearDist - 5);
    expect(c.y - s.combat.heartTop).toBeCloseTo(C.altitude, 0);
  });

  it('Pool: Segelwerke + Kiel im Pool, Luke zu; zusammen 4 Plätze – höchstens 20 weitere Gegner (A23)', () => {
    const s = setup(); toCarrier(s);
    expect(parts(s).map((e) => e.carrierPart).sort()).toEqual(['core', 'podL', 'podR']);
    expect(s.combat.reserve).toBe(1);
    let n = 0;
    for (let i = 0; i < 40; i++) if (s.combat.spawn('swarmer', 100, 30, 100) >= 0) n++;
    expect(n + parts(s).length + s.combat.reserve).toBeLessThanOrEqual(TUNING.combat.maxEnemies);
    expect(s.combat.enemies.filter((e) => e.alive && !e.carrierPart).length).toBeLessThanOrEqual(TUNING.combat.maxEnemies - C.poolSlots);
    // Trefferkugeln je Teil
    for (const e of parts(s)) expect(enemyHitRadius(e)).toBe(C.parts[e.carrierPart!].r);
    // Kettenblitz × carrierMul auf Teile
    expect(chainHitDamage(0, partOf(s, 'core')!)).toBeCloseTo(TUNING.combat.rod.chain.damage * TUNING.combat.rod.chain.carrierMul);
  });

  it('Sturmhülle: Kiel × hullMul, solange ein Segelwerk steht; Segelwerk fällt ⇒ +40 E, Tempo × 0,65, Blitzruf +10 s', () => {
    const s = setup(); toCarrier(s);
    const core = partOf(s, 'core')!;
    const hp0 = core.hp;
    s.combat.damageEnemy(core.id, 100);
    expect(hp0 - core.hp).toBeCloseTo(100 * C.hullMul);
    expect(carrierSpeed(0)).toBeCloseTo(C.speed);
    expect(carrierSpeed(1)).toBeCloseTo(C.speed * (1 - C.podSlow));
    expect(callInterval(2)).toBe(C.callEvery);
    expect(callInterval(1)).toBe(C.callEvery + C.podStrikeDelay);
    expect(callInterval(0)).toBe(Infinity);
    s.sim.setEnergy(0);
    const L = partOf(s, 'podL')!;
    s.combat.damageEnemy(L.id, L.hp + 1);
    step(s, 0.1);
    expect(carrierEv(s, 'podDown')).toBe(1);
    expect(s.sim.stored).toBeGreaterThanOrEqual(C.podRewardE - 1);
    expect(s.mission.carrier.podsUp).toBe(1);
    expect(s.mission.carrier.v).toBeLessThanOrEqual(C.speed * (1 - C.podSlow) + 1e-6);
    // ein Segelwerk steht noch: Hülle bleibt
    const h1 = core.hp; s.combat.damageEnemy(core.id, 100); expect(h1 - core.hp).toBeCloseTo(100 * C.hullMul);
    const R = partOf(s, 'podR')!;
    s.combat.damageEnemy(R.id, R.hp + 1);
    step(s, 0.1);
    const h2 = core.hp; s.combat.damageEnemy(core.id, 100); expect(h2 - core.hp).toBeCloseTo(100);
    // nach dem Wegfall: Pool-Plätze bleiben reserviert (4 − lebende Teile)
    expect(parts(s).length + s.combat.reserve).toBe(C.poolSlots);
  });

  it('Luke: nur offen im Pool (verwundbar), öffnet alle hatchEvery s für hatchOpen s, setzt 4 Schwärmer aus; zerstört ⇒ hatchClosed s zu', () => {
    const s = setup(); toCarrier(s);
    expect(partOf(s, 'hatch')).toBeNull();
    expect(step(s, 120, { until: () => !!partOf(s, 'hatch') })).toBe(true);
    const swarm0 = s.combat.enemies.filter((e) => e.alive && e.type === 'swarmer').length;
    let open = 0;
    step(s, C.hatchOpen + 0.5, { until: () => { if (partOf(s, 'hatch')) open += H; return false; } });
    expect(open).toBeGreaterThan(C.hatchOpen - 0.2);
    expect(open).toBeLessThan(C.hatchOpen + 0.2);
    expect(s.combat.enemies.filter((e) => e.alive && e.type === 'swarmer').length - swarm0).toBe(C.hatchSwarmers);
    // nächste Öffnung, dann zerstören
    expect(step(s, 60, { until: () => !!partOf(s, 'hatch') })).toBe(true);
    const hatch = partOf(s, 'hatch')!;
    expect(hatch.hp).toBeCloseTo(partMax('hatch'));
    s.combat.damageEnemy(hatch.id, hatch.hp + 1);
    step(s, 0.1);
    expect(s.mission.carrier.hatchDownT).toBeGreaterThan(C.hatchClosed - 1);
    expect(step(s, C.hatchClosed - 1, { until: () => !!partOf(s, 'hatch') })).toBe(false);
  });

  it('Blitzruf: Segel leuchten callGlow s vorher, dann 3 Blitzmale auf verschiedene Gebäude (Warnzeit callWarn)', () => {
    const s = setup();
    // Gebäude als Ziele
    for (const id of [2, 3, 4, 5, 6, 7]) s.sim.build(id, 'generator', 'crystal', { instant: true, free: true });
    toCarrier(s);
    const warns: { socket: number; from: number; warn?: number }[] = [];
    let glowAt = -1, callAt = -1, t = 0;
    for (let i = 0; i < 80 / H && callAt < 0; i++) {
      s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
      s.sim.heartHp = TUNING.heart.hp;
      t += H;
      for (const e of s.mission.events) if (e.kind === 'carrier') { if (e.e.kind === 'callGlow' && glowAt < 0) glowAt = t; if (e.e.kind === 'call') callAt = t; }
      for (const e of s.combat.events) if (e.kind === 'strikeWarn' && e.warn !== undefined) warns.push(e);
      s.mission.events = []; s.combat.events = [];
    }
    expect(callAt).toBeGreaterThan(0);
    expect(callAt - glowAt).toBeCloseTo(C.callGlow, 1);
    expect(warns.length).toBe(C.callStrikes);
    expect(new Set(warns.map((w) => w.from)).size).toBe(C.callStrikes);
    expect(warns.every((w) => w.warn === C.callWarn)).toBe(true);
  });

  it('Review 10: Segelwerk fällt nach der Ankündigung (Segel leuchten) – der angekündigte Ruf folgt, danach der längere Abstand', () => {
    const s = setup();
    for (const id of [2, 3, 4, 5, 6, 7]) s.sim.build(id, 'generator', 'crystal', { instant: true, free: true });
    toCarrier(s);
    let glowAt = -1, t = 0, killed = false, callAt = -1, nextAfter = 0;
    for (let i = 0; i < 80 / H && callAt < 0; i++) {
      s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
      s.sim.heartHp = TUNING.heart.hp;
      t += H;
      for (const e of s.mission.events) if (e.kind === 'carrier') {
        if (e.e.kind === 'callGlow' && glowAt < 0) glowAt = t;
        if (e.e.kind === 'call') { callAt = t; nextAfter = s.mission.carrier.nextCall; }
      }
      s.mission.events = []; s.combat.events = [];
      // mitten in der Ankündigung fällt das linke Segelwerk
      if (glowAt >= 0 && !killed && t >= glowAt + C.callGlow / 2) { s.combat.killEnemy(partOf(s, 'podL')!.id); killed = true; }
    }
    expect(killed).toBe(true);
    expect(callAt - glowAt).toBeCloseTo(C.callGlow, 1);
    // ab dem nächsten Ruf gilt der Abstand für ein stehendes Segelwerk
    expect(nextAfter).toBeCloseTo(callInterval(1), 5);
  });

  it('Review 14: Teil-HP folgen der Schwierigkeit (enemyHp) wie alle Gegner', () => {
    const D = TUNING.mission.difficulty as { enemyHp: number };
    const old = D.enemyHp;
    try {
      D.enemyHp = 1.5;
      expect(partMax('core', 2)).toBeCloseTo(TUNING.enemies.carrier.parts.core.hp * 1.5 * 2);
    } finally { D.enemyHp = old; }
    expect(partMax('core', 2)).toBeCloseTo(TUNING.enemies.carrier.parts.core.hp * 2);
  });

  it('Bombenteppich: 8 Bomben im Abstand 0,3 s über dem Herzstein, Bodenkreise 1,5 s vorher', () => {
    const s = setup(); toCarrier(s);
    let warnAt = -1, firstDrop = -1, t = 0, drops = 0;
    const pts: number[] = [];
    for (let i = 0; i < 160 / H && drops < C.carpetBombs; i++) {
      s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
      s.sim.heartHp = TUNING.heart.hp;
      t += H;
      for (const e of s.mission.events) if (e.kind === 'carrier') {
        if (e.e.kind === 'carpetWarn' && warnAt < 0) { warnAt = t; pts.push(...e.e.pts); }
        if (e.e.kind === 'carpetDrop') { drops++; if (firstDrop < 0) firstDrop = t; }
      }
      s.mission.events = []; s.combat.events = [];
    }
    expect(drops).toBe(C.carpetBombs);
    expect(firstDrop - warnAt).toBeGreaterThan(C.carpetWarn - 0.3);
    // vorhergesagte Linie läuft über den Herzstein (nächster Punkt ≤ 6 m)
    let best = Infinity;
    for (let k = 0; k < C.carpetBombs; k++) best = Math.min(best, Math.hypot(pts[k * 3], pts[k * 3 + 2]));
    expect(best).toBeLessThan(6);
  });

  it('Review 4: abgebrochener Teppich (carpetGiveUp) – der nächste Anflug kommt erst nach dem vollen Abstand', () => {
    const s = setup(); toCarrier(s);
    const c = s.mission.carrier;
    // Teppich beginnt, Einflugpunkt unerreichbar weit draußen: nach carpetGiveUp s Abbruch
    c.nextCarpet = 0;
    expect(step(s, 2, { killNonCarrier: true, until: () => c.state === 'carpet' })).toBe(true);
    c.carpetEx = 5000; c.carpetEz = 5000;
    const n0 = c.carpets;
    expect(step(s, C.carpetGiveUp + 2, { killNonCarrier: true, until: () => c.carpetI >= C.carpetBombs })).toBe(true);
    expect(c.carpets).toBe(n0);
    expect(c.nextCarpet).toBeGreaterThanOrEqual(C.carpetEvery - 0.1);
    // zurück auf die Bahn; kein neuer Anflug vor Ablauf des Abstands
    expect(step(s, 120, { killNonCarrier: true, until: () => c.state === 'orbit' })).toBe(true);
    let t = 0;
    step(s, C.carpetEvery + 5, { killNonCarrier: true, until: () => { t += H; return c.state === 'carpet'; } });
    expect(t).toBeGreaterThan(C.carpetEvery * 0.5);
  });

  it('Review 5: Teppich bei Sturmstufe 3 mit Böe – jede Bombe schlägt in ihrem Bodenkreis ein (Böen-Versatz vorgehalten)', () => {
    const R = TUNING.enemies.bomb.falloffRadius * 0.7; // kleinster gezeichneter Kreis (pulsiert 0,7–1 × falloffRadius)
    let worstAll = 0;
    // lag: Böe s nach der Teppich-Warnung erzwingen; null = schon beim Ausrichten auf den Herzstein (weht beim Wurf)
    for (const lag of [null, 0, 0.6, 1.2, 2.0, 3.0]) {
      const s = setup(); toCarrier(s);
      s.sim.storm.forced = 3;
      let warnT = -1, t = 0, forced = false;
      const pts: number[] = [], hits: { x: number; z: number }[] = [];
      let gustSeen = 0;
      for (let i = 0; i < 200 / H && hits.length < C.carpetBombs; i++) {
        // Böe so legen, dass sie während Wurf und Fall weht (Vorwarnung 2,5 s; lag relativ zur Teppich-Warnung)
        if (!forced && (lag === null ? s.mission.carrier.carpetLeg === 1 && s.mission.carrier.state === 'carpet' : warnT >= 0 && t >= warnT + lag)) { s.sim.storm.force(250, 3); forced = true; }
        s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
        s.sim.heartHp = TUNING.heart.hp;
        t += H;
        if (s.sim.storm.env > 0) gustSeen++;
        for (const e of s.mission.events) if (e.kind === 'carrier' && e.e.kind === 'carpetWarn' && warnT < 0) {
          warnT = t; pts.push(...e.e.pts);
        }
        for (const e of s.combat.events) if (e.kind === 'bombExploded' && !e.air && warnT >= 0) hits.push({ x: e.x, z: e.z });
        s.mission.events = []; s.combat.events = [];
        for (const e of s.combat.enemies) if (e.alive && !e.carrierPart) s.combat.killEnemy(e.id);
      }
      expect(hits.length).toBe(C.carpetBombs);
      expect(gustSeen).toBeGreaterThan(0);
      for (let k = 0; k < C.carpetBombs; k++) {
        const d = Math.hypot(hits[k].x - pts[k * 3], hits[k].z - pts[k * 3 + 2]);
        worstAll = Math.max(worstAll, d);
        expect(d, `Böe ${lag} s, Bombe ${k}`).toBeLessThan(R);
      }
    }
    expect(worstAll).toBeLessThan(1.5);
  });

  it('Phase 3 bei Kiel < 35 %: sinkt auf altitudeP3, Sturmstufe 3; Checkpoint trägt Teil-HP; Kiel 0 ⇒ Absturz, Sieg, Belohnung', () => {
    const s = setup(); toCarrier(s);
    const L = partOf(s, 'podL')!, R = partOf(s, 'podR')!;
    s.combat.damageEnemy(L.id, L.hp + 1); s.combat.damageEnemy(R.id, R.hp + 1);
    step(s, 0.1);
    const core = partOf(s, 'core')!;
    s.combat.damageEnemy(core.id, core.maxHp * 0.7);
    step(s, 0.1);
    expect(carrierEv(s, 'carrierPhase')).toBe(1);
    expect(s.sim.mission.carrier?.phase).toBe(3);
    step(s, 12);
    expect(s.mission.carrier.y - s.combat.heartTop).toBeCloseTo(C.altitudeP3, 0);
    expect(s.sim.storm.level).toBe(3);
    // Checkpoint (wie main.ts): Stand jetzt, Phase 'warning'
    const cp = snapshot(s.sim, 1) as unknown as Record<string, Record<string, unknown>>;
    cp.mission.phase = 'warning';
    const s2 = setup();
    expect(applySave(s2.sim, cp, true)).toBe(true);
    expect(s2.sim.mission.carrier?.phase).toBe(3);
    expect(s2.sim.mission.carrier?.hp.podL).toBe(0);
    expect(s2.sim.mission.carrier?.hp.core).toBeCloseTo(core.hp, 0);
    // weiter im Original: Kiel zerstören
    s.combat.damageEnemy(core.id, core.hp + 1);
    expect(step(s, 60, { killNonCarrier: true, until: () => s.sim.mission.phase === 'won' })).toBe(true);
    expect(carrierEv(s, 'carrierDown')).toBe(1);
    expect(s.sim.missionsWon).toContain('m5');
    expect(s.sim.dropped.some((d) => d.key === 'lightningRod:glut' && d.reward)).toBe(true);
    expect(s.sim.mission.carrier ?? null).toBeNull();
    expect(s.combat.reserve).toBe(0);
  });

  it('Lead-Entscheidung 11: Phase-3-Checkpoint hebt den Herzstein beim Laden auf ≥ checkpointHeartFloor (nie senken)', () => {
    const s = setup(); toCarrier(s);
    const L = partOf(s, 'podL')!, R = partOf(s, 'podR')!;
    s.combat.damageEnemy(L.id, L.hp + 1); s.combat.damageEnemy(R.id, R.hp + 1);
    step(s, 0.1);
    const core = partOf(s, 'core')!;
    s.combat.damageEnemy(core.id, core.maxHp * 0.7);
    step(s, 0.1);
    expect(s.sim.mission.carrier?.phase).toBe(3);
    const HP = TUNING.heart.hp, floor = M5.checkpointHeartFloor * HP;
    for (const [at, want] of [[0.1 * HP, floor], [0.39 * HP, floor], [0.8 * HP, 0.8 * HP]] as const) {
      s.sim.heartHp = at;
      const cp = snapshot(s.sim, 1) as unknown as Record<string, Record<string, unknown>>;
      cp.mission.phase = 'warning';
      const s2 = setup();
      expect(applySave(s2.sim, cp, true)).toBe(true);
      expect(applyCheckpointHeartFloor(s2.sim)).toBe(at < floor);
      expect(s2.sim.heartHp).toBeCloseTo(want, 5);
    }
    // Phase 2 (kein Phase-3-Checkpoint): unverändert
    const s3 = setup();
    s3.sim.heartHp = 0.1 * HP;
    expect(applyCheckpointHeartFloor(s3.sim)).toBe(false);
    expect(s3.sim.heartHp).toBeCloseTo(0.1 * HP, 5);
  });

  it('Speicher: manipulierte Sturmträger-Stände (13.4) werden begrenzt bzw. verworfen', () => {
    const base = () => { const s = setup(); s.sim.mission.wavesDone = 1; s.sim.mission.phase = 'calm'; return JSON.parse(JSON.stringify(serialize(s.sim, 1))); };
    const cases: [unknown, (c: unknown) => void][] = [
      [{ phase: 3, hp: { podL: 1e9, podR: -5, hatch: 10, core: 100 } }, (c) => expect(c).toMatchObject({ phase: 3, hp: { podL: partMax('podL'), podR: 0, hatch: 10, core: 100 } })],
      [{ phase: 3, hp: { podL: 1, podR: 1, hatch: 1, core: partMax('core') } }, (c) => expect(c).toMatchObject({ phase: 2 })],
      [{ phase: 2, hp: { podL: 1, podR: 1, hatch: 1, core: 0 } }, (c) => expect(c).toBeUndefined()],
      [{ phase: 2, hp: 'x' }, (c) => expect(c).toBeUndefined()],
      ['quatsch', (c) => expect(c).toBeUndefined()],
    ];
    for (const [raw, check] of cases) {
      const d = base();
      d.mission.carrier = raw;
      const s = setup();
      expect(applySave(s.sim, d)).toBe(true);
      check(s.sim.mission.carrier ?? undefined);
    }
  });
});
