import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, type CombatWorld } from '../../src/systems/combat';
import { Mission, missionWaves } from '../../src/systems/mission';
import { applySave, migrateV3, serialize, snapshot } from '../../src/systems/save';
import { heartMenuRows, workbenchRows } from '../../src/systems/buildingMenu';
import { Progress } from '../../src/systems/progress';

const H = 1 / 60;
export const flatWorld = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const mkSim = () => { const s = new BaseSim(); s.groundAt = () => 0; return s; };
const json = (sim: BaseSim) => JSON.parse(JSON.stringify(serialize(sim, 1))) as Record<string, unknown>;
/** Einnahme herausrechnen: Energie ohne Einnahmen auf festen Wert halten */
const noIncome = (sim: BaseSim) => { sim.windOverride = 0; };

describe('M4 Kniffe (G1, G9, G12)', () => {
  it('G1: frischer Stand – nichts gelernt, 5 Plätze, Limit 3, Reserve 6 s / 0,2 s/s', () => {
    const sim = mkSim();
    expect(sim.progress.snapshot()).toMatchObject({ learned: { beltSlot: 0 }, done: { beltSlot: 0 }, job: null, found: [], ready: 0 });
    expect([sim.belt.slotCount, sim.belt.stackLimit, sim.reserveMax, sim.reserveRegen]).toEqual([5, 3, 6, 0.2]);
  });
  it('Review R3/R4: Wirkungstexte aus TUNING; ready/readyMask ohne Array, gleich readyIds', () => {
    const p = new Progress();
    const K = TUNING.progress.kniffe;
    const de = (n: number) => String(n).replace('.', ',');
    expect(p.effectText('windmill')).toBe(`Windräder × ${de(K.windmill.mul)}`);
    expect(p.effectText('generator')).toBe(`Generatoren +${de(K.generator.income)} E/s`);
    expect(p.effectText('regen')).toBe(`Aufladen +${de(K.regen.perLevel)} s/s`);
    p.complete('generator', 1);
    expect(p.resultText('generator')).toBe(`Generatoren +${de(K.generator.income)} E/s, +${K.generator.capacity} Speicher`);
    p.learn('beltSlot', 2); p.learn('regen');
    expect(p.ready).toBe(p.readyIds().length);
    p.start('regen');
    expect(p.readyIds()).toEqual(['beltSlot']);
    expect(p.ready).toBe(1);
    expect(p.readyMask()).toBe(1 << 0);
  });
  it('Nit: Werkbank-Auftrag startet nicht in Phase lost', () => {
    const sim = mkSim();
    sim.learnKniff('regen');
    sim.mission.phase = 'lost';
    expect(sim.startKniff('regen')).toBe(false);
    sim.mission.phase = 'calm';
    expect(sim.startKniff('regen')).toBe(true);
  });
  it('learned ≤ levels, done ≤ learned, reihenfolge-unabhängig', () => {
    const p = new Progress();
    expect(p.learn('beltSlot', 5)).toBe(3);
    expect(p.learn('regen', 2)).toBe(1);
    expect(p.start('beltSlot')).toBe(true);
    expect(p.job!.level).toBe(1);
    expect(p.start('regen')).toBe(false);
    expect(p.startRefusal('regen', false)).toBe('busy');
    expect(p.startRefusal('regen', true)).toBe('combat');
    p.finishJob();
    expect(p.done.beltSlot).toBe(1);
    expect(p.startRefusal('stack', false)).toBe('nothing');
  });
  it('G12: abgeleitete Werte nach completeKniff', () => {
    const sim = mkSim();
    sim.completeKniff('beltSlot', 3); sim.completeKniff('stack', 2); sim.completeKniff('reserve', 2); sim.completeKniff('regen');
    expect([sim.belt.slotCount, sim.belt.stackLimit, sim.reserveMax, sim.reserveRegen]).toEqual([8, 9, 10, 0.3]);
    sim.build(2, 'windmill', 'crystal', { free: true, instant: true });
    sim.build(3, 'generator', 'crystal', { free: true, instant: true });
    sim.windOverride = 1;
    const base = sim.productionRate();
    sim.completeKniff('windmill'); sim.completeKniff('generator');
    expect(sim.productionRate() - base).toBeCloseTo(buildingStats2('windmill') * 0.25 + 0.6, 6);
    const B = TUNING.build.buildings;
    expect(sim.capacity).toBe(TUNING.energy.baseCapacity + B.generator.capacity + 50);
    // Kristall-Windrad bei Wind 1: 1,5 × 1,25 = 1,875 E/s
    const s2 = mkSim(); s2.windOverride = 1;
    for (const s of s2.sockets) if (s.state !== 'empty') s2.demolish(s.id, { instant: true });
    const b0 = s2.productionRate();
    s2.build(2, 'windmill', 'crystal', { free: true, instant: true });
    s2.completeKniff('windmill');
    expect(s2.productionRate() - b0).toBeCloseTo(buildingStats2('windmill') * 1.25, 6);
  });
  it('G9: zwei gelernte Stufen – nach Stufe 1 bleibt Zeile 2/3 mit 35 E · 10 s', () => {
    const sim = mkSim();
    sim.learnKniff('beltSlot', 2);
    sim.completeKniff('beltSlot', 1);
    const rows = workbenchRows(sim.progress, false);
    expect(rows[0].label).toBe('Gürtelöse 2/3');
    expect(rows[0].sub).toContain('35 E · 10 s');
  });
});

function buildingStats2(t: 'windmill') { return TUNING.build.buildings[t].output; }

describe('M4 Werkbank (G3–G8)', () => {
  it('G3 (M5 angepasst): Herzstein-Menü mit Werkbank und Himmelskarte statt „Sturmkante beginnen“', () => {
    const sim = mkSim();
    const ids = (r: ReturnType<typeof heartMenuRows>) => r.map((x) => x.id);
    expect(ids(heartMenuRows({ ...sim, heartRepairCost: () => 0, progress: sim.progress, phase: 'calm' }))).toEqual(['repair', 'workbench', 'map', 'close']);
    expect(ids(heartMenuRows({ ...sim, heartRepairCost: () => 0, progress: sim.progress, phase: 'won' }))).toEqual(['repair', 'workbench', 'map', 'close']);
    const combat = heartMenuRows({ ...sim, heartRepairCost: () => 0, progress: sim.progress, inCombat: true });
    expect(combat[1]).toMatchObject({ id: 'workbench', enabled: false, reason: 'Werkbank ruht im Kampf' });
  });
  it('G4: Gürtelöse 1 bei vollem Speicher – 8 s, −20 E, danach 6 Plätze', () => {
    const sim = mkSim();
    noIncome(sim);
    sim.learnKniff('beltSlot');
    sim.setEnergy(100);
    const e0 = sim.stored;
    let inc = 0;
    expect(sim.startKniff('beltSlot')).toBe(true);
    let steps = 0;
    while (sim.progress.job && steps < 2000) { sim.step(H); inc += sim.income * H; steps++; }
    expect(Math.abs(steps - 8 * 60)).toBeLessThanOrEqual(1);
    expect(e0 + inc - sim.stored).toBeCloseTo(20, 1);
    expect(sim.belt.slotCount).toBe(6);
    expect(sim.events.some((e) => e.kind === 'kniffDone' && e.id === 'beltSlot')).toBe(true);
  });
  it('G6: Auftrag ist Verbraucher im Kreis Wartung, läuft bei 0 E mit der Einnahme weiter', () => {
    const sim = mkSim();
    sim.learnKniff('generator');
    sim.setEnergy(0);
    sim.startKniff('generator');
    for (let i = 0; i < 600; i++) sim.step(H);
    expect(sim.circle('maintenance').users).toBe(true);
    expect(sim.progress.job!.progress).toBeGreaterThan(0);
    const s2 = mkSim();
    s2.learnKniff('beltSlot'); s2.setEnergy(100); s2.startKniff('beltSlot');
    for (let i = 0; i < 240; i++) s2.step(H);
    expect(s2.circle('maintenance').demand).toBeGreaterThan(2.5 * 0.95);
  });
  it('G7: im Kampf held (Sanduhr +1, 0 E), in Ruhe weiter', () => {
    const sim = mkSim();
    noIncome(sim);
    sim.learnKniff('stack');
    sim.setEnergy(100);
    sim.startKniff('stack');
    for (let i = 0; i < 120; i++) sim.step(H);
    const prog = sim.progress.job!.progress;
    sim.mission.phase = 'warning';
    sim.setPriority('maintenance');
    const e0 = sim.stored;
    for (let i = 0; i < 600; i++) sim.step(H);
    expect(sim.progress.job!.held).toBe(true);
    expect(sim.circle('maintenance').held).toBe(1);
    expect(sim.stored).toBeGreaterThanOrEqual(e0 - 1e-9 - TUNING.energy.baseIncome * 0);
    expect(sim.progress.job!.progress).toBeCloseTo(prog, 6);
    expect(workbenchRows(sim.progress, true)[0].label).toContain('ruht');
    sim.mission.phase = 'calm';
    for (let i = 0; i < 60; i++) sim.step(H);
    expect(sim.progress.job!.held).toBe(false);
    expect(sim.progress.job!.progress).toBeGreaterThan(prog);
  });
  it('G5/G8: zweiter Auftrag gesperrt; Abbrechen gibt 50 % der gezogenen Energie zurück', () => {
    const sim = mkSim();
    noIncome(sim);
    sim.learnKniff('beltSlot'); sim.learnKniff('reserve');
    sim.setEnergy(100);
    sim.startKniff('beltSlot');
    const rows = workbenchRows(sim.progress, false);
    const r = rows.find((x) => x.kniff === 'reserve')!;
    expect(r).toMatchObject({ enabled: false, reason: 'Werkbank belegt' });
    expect(sim.startKniff('reserve')).toBe(false);
    for (let i = 0; i < 240; i++) sim.step(H);
    const drawn = sim.progress.job!.drawn;
    expect(drawn).toBeCloseTo(10, 1);
    const e0 = sim.stored;
    expect(sim.cancelKniff()).toBe(true);
    expect(sim.stored - e0).toBeCloseTo(drawn * 0.5, 6);
    expect(sim.progress.learned.beltSlot).toBe(1);
    expect(sim.progress.job).toBeNull();
  });
});

describe('M4 Wellen-Belohnungen (G2, G36, G38, G39)', () => {
  const mk = () => { const sim = mkSim(); const combat = new CombatSim(sim, flatWorld()); const m = new Mission(sim, combat); return { sim, combat, m }; };
  const finish = (m: Mission, combat: CombatSim, n: number) => { m.startWave(n, { skipWarning: true }); for (let i = 0; i < 6000 && m.phase === 'attack'; i++) { m.step(H); combat.killAll(); } };
  it('M1: W1 Kniff Gürtelöse, W3 Uhrfeder (Reserve bleibt 6), W4 Fassung, W5 Pylon + Truhenhaus + Sieg', () => {
    const { sim, combat, m } = mk();
    finish(m, combat, 1);
    expect(sim.progress.learned.beltSlot).toBe(1);
    finish(m, combat, 3);
    expect(sim.progress.learned.reserve).toBe(1);
    expect(sim.reserveMax).toBe(6);
    finish(m, combat, 4);
    expect(sim.progress.learned.stack).toBe(1);
    finish(m, combat, 5);
    expect(m.phase).toBe('won');
    const keys = sim.dropped.filter((d) => d.reward).map((d) => d.key);
    expect(keys).toContain('pylon:glut');
    expect(keys).toContain('vault:crystal');
    for (const d of sim.dropped) expect(Math.hypot(d.x, d.z)).toBeLessThanOrEqual(3);
    expect(sim.missionsWon).toEqual(['m1']);
  });
  it('M2: Gruppen laut 8.2 (Nachmessung 11.3), jede Gruppe passt in maxEnemies, Belohnungen, Sieg', () => {
    const { sim, combat, m } = mk();
    m.begin('m2');
    expect(m.data.timer).toBe(150);
    expect(m.wavesTotal).toBe(6);
    const W = missionWaves('m2');
    for (let n = 1; n <= 6; n++) {
      const sp = m.buildSpawns(W[n - 1]);
      for (const g of W[n - 1].groups) expect(g.swarmers + g.bombers).toBeLessThanOrEqual(TUNING.combat.maxEnemies);
      const s = W[n - 1].groups.reduce((a, g) => a + g.swarmers, 0), b = W[n - 1].groups.reduce((a, g) => a + g.bombers, 0);
      expect(sp.filter((p) => p.type === 'swarmer').length).toBe(s);
      expect(sp.filter((p) => p.type === 'bomber').length).toBe(b);
    }
    // Nachmessung 11.3: W4–W6 gestaffelt (spätere Gruppen warten, bis Platz im Gegner-Pool ist), Sturm-Härte hpMul 1,3 (Nachbesserung B1)
    expect(W.map((w) => w.groups.reduce((a, g) => a + g.swarmers + g.bombers, 0))).toEqual([16, 17, 20, 36, 37, 38]);
    expect(W.map((w) => w.hpMul ?? 1)).toEqual([1, 1, 1, 1.3, 1.3, 1.3]);
    for (let n = 1; n <= 6; n++) finish(m, combat, n);
    expect(m.phase).toBe('won');
    const l = sim.progress.learned;
    expect([l.windmill, l.beltSlot, l.reserve, l.generator, l.stack]).toEqual([1, 1, 1, 1, 1]);
    const keys = sim.dropped.filter((d) => d.reward).map((d) => d.key);
    expect(keys).toEqual(expect.arrayContaining(['hailTower:crystal', 'hailTower:glut']));
    expect(sim.missionsWon).toContain('m2');
  });
});

describe('M4 Truhenhaus (G22–G26)', () => {
  const withVault = () => {
    const sim = mkSim();
    sim.build(2, 'vault', 'crystal', { free: true, instant: true });
    return sim;
  };
  it('G22: höchstens ein Truhenhaus, Grund maxCount; Energiebilanz ± 0', () => {
    const sim = withVault();
    sim.belt.add('vault:crystal', 1);
    for (const s of sim.sockets) if (s.state === 'empty') expect(sim.buildRefusal(s.id, 'vault', 'crystal')).toBe('maxCount');
    expect(sim.build(3, 'vault', 'crystal')).toBe(false);
    sim.windOverride = 0;
    const e0 = sim.stored;
    for (let i = 0; i < 120; i++) sim.step(H);
    expect(sim.stored - e0).toBeCloseTo(TUNING.energy.baseIncome * 2, 6);
  });
  it('G23: Gürtel voll → Aufsammeln fliegt in 2 s zur Truhe; Truhe voll → bleibt liegen', () => {
    const sim = withVault();
    for (const k of ['generator:crystal', 'turret:crystal', 'pylon:crystal', 'windmill:glut'] as const) sim.belt.add(k, 1);
    sim.dropped.push({ key: 'turret:glut', x: 0, y: 0, z: 0, age: 9, left: true });
    expect(sim.pickupAt(0, 0, 0)).toBe(1);
    expect(sim.dropped.length).toBe(0);
    expect(sim.events.some((e) => e.kind === 'toVault')).toBe(true);
    let steps = 0;
    while (sim.vault.count('turret:glut') === 0 && steps < 300) { sim.step(H); steps++; }
    expect(Math.abs(steps - 120)).toBeLessThanOrEqual(1);
    // Truhe voll (8 Arten): Relikt bleibt liegen, beltFull
    const kinds = ['windmill:crystal', 'generator:crystal', 'turret:crystal', 'pylon:crystal', 'generator:glut', 'pylon:glut', 'hailTower:crystal'] as const;
    for (const k of kinds) sim.vault.add(k, 1);
    sim.dropped.push({ key: 'hailTower:glut', x: 0, y: 0, z: 0, age: 9, left: true });
    expect(sim.pickupAt(0, 0, 0)).toBe(0);
    expect(sim.dropped.length).toBe(1);
  });
  it('G24: Kristall-Rückkehr und Abriss-Rückgabe bei vollem Gürtel → Truhe', () => {
    const sim = withVault();
    for (const k of ['generator:crystal', 'generator:glut', 'pylon:crystal', 'windmill:glut'] as const) sim.belt.add(k, 1);
    sim.demolish(0, { instant: true });
    for (let i = 0; i < 130; i++) sim.step(H);
    expect(sim.vault.count('turret:crystal')).toBe(1);
  });
  it('G25: Bau aus der Truhe zieht aus dem Fach; Ein-/Auslagern; Auslagern bei vollem Gürtel verweigert', () => {
    const sim = withVault();
    sim.vault.add('generator:crystal', 2);
    expect(sim.build(3, 'generator', 'crystal', { fromVault: true })).toBe(true);
    expect(sim.vault.count('generator:crystal')).toBe(1);
    expect(sim.storeRelic(0)).toBe('ok');
    expect(sim.vault.count('windmill:crystal')).toBe(1);
    expect(sim.belt.count('windmill:crystal')).toBe(0);
    expect(sim.unstoreRelic(sim.vault.slotOf('windmill:crystal'))).toBe('ok');
    for (const k of ['generator:glut', 'turret:crystal', 'pylon:crystal', 'windmill:glut'] as const) sim.belt.add(k, 1);
    expect(sim.unstoreRelic(sim.vault.slotOf('generator:crystal'))).toBe('full');
  });
  it('G26: Zerstörung mit 12 Relikten → 12 abgelegt ≤ 2,7 m, Kristall-Relikt nach 20 s zurück', () => {
    const sim = mkSim();
    sim.completeKniff('stack', 1);
    sim.build(2, 'vault', 'crystal', { free: false, instant: true }) || sim.build(2, 'vault', 'crystal', { free: true, instant: true });
    const s = sim.sockets[2];
    s.free = false;
    sim.vault.add('turret:glut', 5); sim.vault.add('pylon:glut', 5); sim.vault.add('generator:glut', 2);
    sim.damage(2, 1e6);
    expect(sim.dropped.length).toBe(12);
    for (const d of sim.dropped) expect(Math.hypot(d.x - s.x, d.z - s.z)).toBeLessThanOrEqual(2.7);
    for (let i = 0; i < 20 * 60 + 1; i++) sim.step(H);
    expect(sim.belt.count('vault:crystal')).toBe(1);
  });
});

describe('M4 Speicherstand v4 (G41–G43)', () => {
  it('G41: Kniffe, Auftrag, Truhe, Funde, Mission speichern/laden', () => {
    const a = mkSim();
    a.learnKniff('beltSlot', 2); a.completeKniff('beltSlot', 1); a.learnKniff('stack');
    a.startKniff('stack');
    a.progress.job!.drawn = 14.7; a.progress.job!.progress = 14.7 / 30;
    a.progress.found.push('K1');
    a.build(4, 'vault', 'crystal', { free: true, instant: true });
    a.vault.add('turret:glut', 2);
    a.mission.id = 'm2';
    a.missionsWon = ['m1'];
    const b = mkSim();
    expect(applySave(b, json(a))).toBe(true);
    expect(b.progress.snapshot()).toMatchObject({ learned: { beltSlot: 2, stack: 1 }, done: { beltSlot: 1 }, found: ['K1'] });
    expect(b.progress.job!.drawn).toBeCloseTo(14.7, 6);
    expect(b.progress.job!.progress).toBeCloseTo(0.49, 2);
    expect(b.vault.count('turret:glut')).toBe(2);
    expect(b.mission.id).toBe('m2');
    expect(b.missionsWon).toEqual(['m1']);
    expect(b.belt.slotCount).toBe(6);
    const v = json(a);
    expect(v.version).toBe(TUNING.save.version); // M5: Version 5
    expect(v.beltSlots).toBeUndefined();
  });
  it('missionStart wird gespeichert und geprüft; Verschachtelung verworfen', () => {
    const a = mkSim();
    a.learnKniff('regen');
    a.missionStart = JSON.parse(JSON.stringify(serialize(a, 1)));
    const b = mkSim();
    expect(applySave(b, json(a))).toBe(true);
    expect(b.missionStart).not.toBeNull();
    const nested = json(a);
    (nested.missionStart as Record<string, unknown>).missionStart = json(a);
    const c = mkSim();
    expect(applySave(c, nested)).toBe(true);
    expect(c.missionStart).toBeNull();
  });
  it('Review R1: Checkpoint laden behält den Missions-Startstand; Speicher im Kampf trägt ihn mit', () => {
    const a = mkSim();
    a.mission.id = 'm2';
    a.missionsWon = ['m1'];
    a.build(4, 'windmill', 'crystal', { free: true, instant: true });
    a.missionStart = JSON.parse(JSON.stringify(snapshot(a, 1)));
    // Vorwarnung: Checkpoint (ohne eigenen Startstand), danach Fortschritt in der Welle
    a.mission.phase = 'warning';
    const cp = JSON.parse(JSON.stringify(snapshot(a, 2))) as Record<string, unknown>;
    expect(cp.missionStart).toBeNull();
    a.checkpoint = cp;
    a.build(5, 'generator', 'crystal', { free: true, instant: true });
    // „Welle wiederholen“: Checkpoint laden → Startstand bleibt (vorher null → Neubeginn fiel auf Mission 1 zurück)
    expect(applySave(a, cp, true)).toBe(true);
    expect(a.missionStart).not.toBeNull();
    expect((a.missionStart as { missionId?: string }).missionId).toBe('m2');
    expect(a.sockets[5].state).toBe('empty');
    // Neuladen im Kampf: der Speicher ist der Checkpoint (main.ts saveCheckpoint) – mit Startstand
    const stored = JSON.parse(JSON.stringify({ ...cp, checkpoint: cp, missionStart: a.missionStart }));
    const b = mkSim();
    expect(applySave(b, stored)).toBe(true);
    expect(b.mission.phase).toBe('warning');
    expect(b.mission.id).toBe('m2');
    expect(b.missionStart).not.toBeNull();
    // Neubeginn aus dem Startstand: Mission 2, Windrad steht, Kampf-Fortschritt verworfen
    const c = mkSim();
    expect(applySave(c, b.missionStart, false, true)).toBe(true);
    expect(c.mission.id).toBe('m2');
    expect(c.mission.phase).toBe('calm');
    expect(c.sockets[4].type).toBe('windmill');
    expect(c.sockets[5].state).toBe('empty');
  });
  it('Review R2: Relikt im Flug zur Truhe wird als eingelagert gespeichert (Fund gesammelt, Relikt nicht verloren)', () => {
    const a = mkSim();
    a.build(2, 'vault', 'crystal', { free: true, instant: true });
    for (const k of ['generator:crystal', 'turret:crystal', 'pylon:crystal', 'windmill:glut'] as const) a.belt.add(k, 1);
    expect(a.belt.canAdd('hailTower:glut')).toBe(false);
    const sp = TUNING.relics.spawns.find((q) => q.id === 'N2')! as { id: string; building: 'turret'; variant: 'glut' };
    a.spawns = [{ id: sp.id, x: 40, y: 2, z: 0, type: sp.building, variant: sp.variant }];
    expect(a.belt.canAdd(`${sp.building}:${sp.variant}`)).toBe(false);
    expect(a.collect(sp.id, sp.building, sp.variant)).toBe('ok');
    expect(a.collected.has(sp.id)).toBe(true);
    expect(a.vault.flights.length).toBe(1);
    // im selben Schritt gespeichert (main.ts speichert nach dem Ereignis)
    const b = mkSim();
    expect(applySave(b, json(a))).toBe(true);
    const key = `${sp.building}:${sp.variant}` as const;
    expect(b.collected.has(sp.id)).toBe(true);
    expect(b.vault.count(key)).toBe(1);
    expect(b.vault.flights.length).toBe(0);
    // auch auf einen bestehenden Stapel derselben Art und mit mehreren Funken
    a.vault.add('pylon:glut', 1);
    a.vault.launch('pylon:glut', 0, 0, 0);
    a.vault.launch('generator:glut', 0, 0, 0);
    const c = mkSim();
    expect(applySave(c, json(a))).toBe(true);
    expect(c.vault.count('pylon:glut')).toBe(2);
    expect(c.vault.count('generator:glut')).toBe(1);
    expect(c.vault.count(key)).toBe(1);
    expect(c.dropped.length).toBe(0);
    // Fächer im Speicher bleiben bei 8, solange Platz reserviert war
    expect((json(a).vault as unknown[]).length).toBe(TUNING.build.buildings.vault.slots);
  });
  it('G42: Migration v3 – Welle 3 → Uhrfeder gelernt+ausgebaut, W1 gelernt; won → Truhenhaus-Relikt', () => {
    const a = mkSim();
    const v3 = json(a);
    v3.version = 3;
    delete v3.progress; delete v3.vault; delete v3.missionId; delete v3.missionsWon; delete v3.missionStart;
    (v3.mission as Record<string, unknown>).wavesDone = 3;
    v3.timeReserve = { max: 8, regenPerSec: 0.2 };
    const b = mkSim();
    expect(applySave(b, v3)).toBe(true);
    expect(b.progress.learned.reserve).toBe(1);
    expect(b.progress.done.reserve).toBe(1);
    expect(b.progress.learned.beltSlot).toBe(1);
    expect(b.progress.done.beltSlot).toBe(0);
    expect(b.reserveMax).toBe(8);
    const w = { ...v3, mission: { ...(v3.mission as object), phase: 'won', wavesDone: 5 } };
    const c = mkSim();
    expect(applySave(c, w)).toBe(true);
    expect(c.dropped.some((d) => d.key === 'vault:crystal')).toBe(true);
    expect(c.progress.learned.stack).toBe(1);
    expect(c.mission.phase).toBe('won');
    // Debug-Gürtel mit 8 Plätzen / Limit 9
    const big = migrateV3({ ...v3, beltSlots: 8, beltStack: 9 });
    expect((big.progress as { done: Record<string, number> }).done).toMatchObject({ beltSlot: 3, stack: 2 });
  });
  it('G43: Härtung – done > learned, learned > levels, unbekannte IDs, Truhe mit 20 Fächern, Stapel 50, missionId x', () => {
    const a = mkSim();
    a.build(4, 'vault', 'crystal', { free: true, instant: true });
    const raw = json(a);
    raw.progress = { learned: { beltSlot: 9, foo: 3, stack: 1 }, done: { beltSlot: 9, stack: 2 }, job: { id: 'foo', level: 1, progress: 2, drawn: 1e9, held: false }, found: ['K1', 'K9', 3] };
    raw.vault = new Array(20).fill(null).map((_, i) => (i === 0 ? { key: 'turret:glut', n: 50 } : i === 15 ? { key: 'pylon:glut', n: 2 } : null));
    raw.missionId = 'x';
    const b = mkSim();
    expect(applySave(b, raw)).toBe(true);
    expect(b.progress.learned.beltSlot).toBe(3);
    expect(b.progress.done.stack).toBe(1);
    expect(b.progress.job).toBeNull();
    expect(b.progress.found).toEqual(['K1']);
    expect(b.vault.slots.length).toBe(8);
    expect(b.vault.count('turret:glut')).toBe(5);
    // 50 → auf 9 gekappt (größte Stufe), davon 5 in der Truhe, 4 abgelegt; Fach 16 → abgelegt
    expect(b.dropped.filter((d) => d.key === 'turret:glut').length).toBe(4);
    expect(b.dropped.filter((d) => d.key === 'pylon:glut').length).toBe(2);
    expect(b.mission.id).toBe('m1');
  });
});
