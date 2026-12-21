/**
 * M4 QA-Nachbesserung (Spezifikation 11.3.4): F4 Überladung nur mit Kuppel, F6 Funde dauerhaft (Checkpoint, Startstand,
 * frischer Neubeginn), F7c Hinweis Gürtel + Truhe voll, F7e kein „Kniff gelernt“ bei voller Stufe.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { Mission } from '../../src/systems/mission';
import { applySave, serialize, snapshot } from '../../src/systems/save';
import { recordFindIn } from '../../src/systems/progress';
import { workbenchRows } from '../../src/systems/buildingMenu';

const H = TUNING.physics.fixedStep;
const mkSim = () => { const s = new BaseSim(); s.groundAt = () => 0; return s; };
const json = (sim: BaseSim) => JSON.parse(JSON.stringify(serialize(sim, 1))) as Record<string, unknown>;
const K2 = TUNING.progress.finds.find((f) => f.id === 'K2')!;

describe('QA F4: Überladung ermüdet nur, wenn eine Kuppel steht', () => {
  const run = (sim: BaseSim, s: number) => { for (let i = 0; i < Math.round(s / H); i++) sim.step(H); };
  const P = TUNING.build.buildings.pylon;
  it('Schild vor ohne Kuppel: keine Last, volle Kraft – mit Kuppel ermüdet sie wie bisher', () => {
    const sim = mkSim();
    sim.mission.phase = 'attack';
    new CombatSim(sim, { groundAt: () => 0, heartBase: 0, socketBase: () => 0 });
    sim.setEnergy(200);
    sim.setPriority('shield');
    expect(sim.hasActiveDome()).toBe(false);
    run(sim, P.fatigueHold + P.fatigueFade + 2);
    expect(sim.boostStrain).toBe(0);
    expect(sim.boostStamina).toBe(1);
    // ausgeschaltete Kuppel zählt nicht
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.sockets[3].on = false;
    expect(sim.hasActiveDome()).toBe(false);
    run(sim, 2);
    expect(sim.boostStrain).toBe(0);
    sim.sockets[3].on = true;
    expect(sim.hasActiveDome()).toBe(true);
    run(sim, P.fatigueHold + P.fatigueFade + 2);
    expect(sim.boostStamina).toBeLessThan(1);
  });
});

describe('QA F6: Fund im Kampf ist ein dauerhafter Erkundungsfund', () => {
  /** Kampf-Stand: Checkpoint beim Vorwarnungsbeginn mit 40 E, danach Angriff mit anderem Stand */
  const combatSim = () => {
    const sim = mkSim();
    sim.setEnergy(40);
    sim.mission.phase = 'warning';
    sim.checkpoint = snapshot(sim, 1) as unknown as Record<string, unknown>;
    sim.mission.phase = 'attack';
    sim.setEnergy(5);
    return sim;
  };
  it('Neuladen im Kampf: Fund und Stufe bleiben, Insel/Energie/Welle sind die des Checkpoints', () => {
    const sim = combatSim();
    expect(sim.collectFind('K2')).toBe(true);
    expect(sim.progress.learned.regen).toBe(1);
    const b = mkSim();
    expect(applySave(b, json(sim))).toBe(true);
    expect(b.progress.found).toEqual(['K2']);
    expect(b.progress.learned[K2.kniff]).toBe(1);
    expect(b.progress.done[K2.kniff]).toBe(0);
    expect(b.mission.phase).toBe('warning');
    expect(b.stored).toBeCloseTo(40, 6);
    expect(b.checkpoint).not.toBeNull();
  });
  it('„Welle wiederholen“ (Checkpoint direkt) entzieht den Kniff nicht; kein doppelter Eintrag', () => {
    const sim = combatSim();
    sim.collectFind('K2');
    const cp = sim.checkpoint!;
    expect(applySave(sim, cp, true)).toBe(true);
    expect(sim.progress.found).toEqual(['K2']);
    expect(sim.progress.learned.regen).toBe(1);
    expect(sim.collectFind('K2')).toBe(false);
    expect((cp.progress as { found: string[] }).found).toEqual(['K2']);
  });
  it('„Mission neu beginnen“: Startstand trägt den Fund; frischer Neubeginn (Mission 1) behält ihn über keepFinds', () => {
    const sim = combatSim();
    sim.missionStart = snapshot(sim, 1) as unknown as Record<string, unknown>;
    sim.collectFind('K1');
    const t = mkSim();
    expect(applySave(t, sim.missionStart, false, true)).toBe(true);
    expect(t.progress.found).toEqual(['K1']);
    expect(t.progress.learned.beltSlot).toBe(1);
    const kept = [...sim.progress.found];
    sim.reset();
    sim.keepFinds(kept);
    expect(sim.progress.found).toEqual(['K1']);
    expect(sim.progress.learned.beltSlot).toBe(1);
    expect(sim.progress.done.beltSlot).toBe(0);
  });
  it('recordFindIn: gedeckelt bei levels, ohne progress ohne Wirkung', () => {
    const raw: Record<string, unknown> = { progress: { learned: { regen: TUNING.progress.kniffe.regen.levels }, done: {}, job: null, found: [] } };
    recordFindIn(raw, 'K2', 'regen');
    expect((raw.progress as { learned: Record<string, number> }).learned.regen).toBe(TUNING.progress.kniffe.regen.levels);
    const none: Record<string, unknown> = { energy: 3 };
    recordFindIn(none, 'K2', 'regen');
    expect(none).toEqual({ energy: 3 });
    recordFindIn(null, 'K2', 'regen');
  });
});

describe('QA F7: Hinweise', () => {
  it('F7c: beltFull meldet vaultFull, wenn ein Truhenhaus steht (Truhe voll)', () => {
    const sim = mkSim();
    sim.spawns = [{ id: 'H1', x: 0, y: 0, z: 0, type: 'turret', variant: 'glut' }];
    const kinds = ['windmill', 'generator', 'pylon', 'turret', 'hailTower'] as const;
    for (const k of kinds) sim.addRelic(`${k}:crystal`, 1);
    sim.collect('H1', 'turret', 'glut');
    expect(sim.events.find((e) => e.kind === 'beltFull')).toMatchObject({ vaultFull: false });
    sim.events.length = 0;
    sim.build(4, 'vault', 'crystal', { free: true, instant: true });
    for (let i = 0; i < TUNING.build.buildings.vault.slots; i++) sim.vault.slots[i] = { key: 'windmill:glut', n: 99 };
    sim.collect('H1', 'turret', 'glut');
    expect(sim.events.find((e) => e.kind === 'beltFull')).toMatchObject({ vaultFull: true });
  });
  it('F7e: Wellen-Kniff bei schon voller Stufe steht nicht in waveEnd.learned', () => {
    const sim = mkSim();
    const combat = new CombatSim(sim, { groundAt: () => 0, heartBase: 0, socketBase: () => 0 });
    const mission = new Mission(sim, combat);
    const w1 = mission.waves[0].rewards.find((r) => r.kind === 'kniff');
    expect(w1).toBeDefined();
    const id = (w1 as { id: 'beltSlot' }).id;
    sim.learnKniff(id, TUNING.progress.kniffe[id].levels);
    (mission as unknown as { endWave(t: boolean): void }).endWave(false);
    const e = mission.events.find((x) => x.kind === 'waveEnd') as { learned: readonly string[] };
    expect(e.learned).toEqual([]);
    // frisch: der Kniff steht drin
    const s2 = mkSim();
    const m2 = new Mission(s2, new CombatSim(s2, { groundAt: () => 0, heartBase: 0, socketBase: () => 0 }));
    (m2 as unknown as { endWave(t: boolean): void }).endWave(false);
    expect((m2.events.find((x) => x.kind === 'waveEnd') as { learned: readonly string[] }).learned).toEqual([id]);
  });
  it('F7b: läuft Fassung 1, zeigt die Zeile Fassung 2/2 Wirkung, Kosten und Dauer der Stufe 2', () => {
    const sim = mkSim();
    sim.learnKniff('stack', 2);
    expect(sim.startKniff('stack')).toBe(true);
    const row = workbenchRows(sim.progress, false).find((r) => r.id === 'kniff' && r.kniff === 'stack')!;
    const K = TUNING.progress.kniffe.stack;
    expect(row.label).toBe(`${K.name} 2/2`);
    expect(row.sub).toBe(`Stapel bis ${TUNING.belt.stackSteps[2]} · ${K.cost[1]} E · ${K.time[1]} s`);
    expect(row.enabled).toBe(false);
  });
});
