import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { CombatSim, type CombatWorld } from '../../src/systems/combat';
import { newEnemy } from '../../src/systems/enemies';
import { energyHintWindow, finalEnergyForecast, lanternFinal, lanternWaves, Mission, missionWaves, type MissionEvent } from '../../src/systems/mission';
import { applySave, serialize, snapshot } from '../../src/systems/save';
import { chainDamage, chainHitDamage } from '../../src/systems/storm';

/**
 * M7 Stufe 3 – Mission 4 „Gewitterwacht“ (docs/specs/M7-sturmguertel.md 7, 13.4): Laterne mit 6 Funken, Selbst-Funke je Welle,
 * Funken aus Blitzfänger-Ladungen bei Vorrang Wartung, Schlusswelle nach voller Laterne, Wiederholwellen, Sieg, Speicher/Checkpoint;
 * dazu Funkenflug (V3) und der vorbereitete Kettenblitz-Bonus gegen den Sturmträger.
 */
const H = TUNING.physics.fixedStep, M4 = TUNING.missions.m4;
const flatWorld = (): CombatWorld => ({ groundAt: (x, z) => (Math.hypot(x, z) <= 40 ? 0 : null), heartBase: 0, socketBase: () => 0 });
const setup = () => {
  const sim = new BaseSim();
  sim.setEnergy(sim.capacity);
  const combat = new CombatSim(sim, flatWorld());
  const mission = new Mission(sim, combat);
  sim.missionsWon.push('m1', 'm2', 'm3');
  sim.voyage.node = 'G'; sim.voyage.visited = ['A', 'D', 'E', 'G']; sim.voyage.driveUnlocked = true;
  sim.collected.add('E1');
  sim.mission.id = 'm4';
  mission.begin('m4');
  return { sim, combat, mission, ev: [] as MissionEvent[] };
};
type S = ReturnType<typeof setup>;
const step = (s: S, sec: number, o: { kill?: boolean; until?: () => boolean } = {}) => {
  for (let i = 0; i < sec / H; i++) {
    s.sim.beginStep(H); s.combat.step(H); s.mission.step(H); s.sim.endStep(H);
    s.ev.push(...s.mission.events); s.mission.events = [];
    for (const e of s.combat.events) if (e.kind === 'kill') s.mission.countKill(e.wave);
    s.combat.events = [];
    if (o.kill) s.combat.killAll();
    if (o.until?.()) return true;
  }
  return false;
};
/** bis zum Ende der laufenden Welle (Gegner sofort besiegt) */
const finishWave = (s: S) => {
  expect(step(s, 400, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
  expect(step(s, 400, { kill: true, until: () => s.sim.mission.phase !== 'attack' })).toBe(true);
};

describe('M7 Mission 4 – Laterne', () => {
  it('Beginn: Ruhe calmFirst, Laterne 0/6, Wellenliste W1–W5 + Wiederholungen + Schlusswelle', () => {
    const s = setup();
    expect(s.sim.mission.phase).toBe('calm');
    expect(s.sim.mission.timer).toBeCloseTo(M4.calmFirst);
    expect(s.sim.mission.lantern).toEqual({ sparks: 0, auto: 0, finalDue: false, final: false });
    const w = lanternWaves();
    expect(w).toBe(missionWaves('m4'));
    expect(w.length).toBe(Math.max(M4.list.length, Math.ceil(M4.lanternNeed / M4.autoSpark)) + 1);
    expect(w[w.length - 1]).toBe(M4.final);
    // Wiederholwellen: W5-Gruppen, Härte repeat + Schritt
    if (w.length > M4.list.length + 1) expect(w[M4.list.length].hpMul).toBeCloseTo(M4.repeat.hpMul!);
    // Schlusswelle: genau 24 Räuber
    expect(M4.final.groups.reduce((a, g) => a + g.swarmers + g.bombers, 0)).toBe(24);
  });

  it('Selbst-Funke je überstandener Welle; voll nach lanternNeed Wellen ⇒ finalDelay Ruhe, dann Schlusswelle (Stufe 3) und Sieg', () => {
    const s = setup();
    for (let i = 1; i <= M4.lanternNeed; i++) {
      finishWave(s);
      expect(s.sim.mission.lantern!.sparks).toBe(i);
      expect(s.sim.mission.lantern!.auto).toBe(i);
      expect(s.ev.filter((e) => e.kind === 'spark' && e.auto).length).toBe(i);
    }
    expect(s.ev.some((e) => e.kind === 'lanternFull')).toBe(true);
    expect(s.sim.mission.lantern!.finalDue).toBe(true);
    expect(s.sim.mission.phase).toBe('calm');
    expect(s.sim.mission.timer).toBeCloseTo(M4.finalDelay);
    // Schlusswelle: Vorwarnung macht aus finalDue final; Gewitter Stufe 3
    expect(step(s, 60, { until: () => s.sim.mission.phase === 'warning' })).toBe(true);
    expect(s.sim.mission.lantern!.final).toBe(true);
    expect(s.sim.mission.lantern!.finalDue).toBe(false);
    s.sim.beginStep(H); s.sim.endStep(H);
    expect(s.sim.storm.level).toBe(3);
    // Kein Selbst-Funke nach der Schlusswelle, sondern Sieg
    finishWave(s);
    expect(s.sim.mission.phase).toBe('won');
    expect(s.sim.missionsWon).toContain('m4');
  });

  it('Funke aus Ladung: Vorrang Wartung ⇒ Ladung des Masts geht in die Laterne (lanternSpark), Abwehr ⇒ nicht', () => {
    const s = setup();
    s.sim.build(4, 'lightningRod', 'crystal', { instant: true, free: true });
    s.sim.sockets[4].charges = 2;
    // Ruhe, Vorrang Abwehr: Laterne offen ⇒ Ladungen folgen dem Vorrang ⇒ bleiben im Mast (kein Ziel)
    s.sim.setPriority('defense');
    step(s, 1);
    expect(s.sim.mission.lantern!.sparks).toBe(0);
    s.sim.setPriority('maintenance');
    step(s, 1);
    expect(s.sim.mission.lantern!.sparks).toBe(2);
    expect(s.sim.sockets[4].charges).toBe(0);
    expect(s.ev.filter((e) => e.kind === 'spark' && !e.auto && e.socket === 4).length).toBe(2);
    expect(s.combat.strikeStats.sparks).toBe(2);
  });

  it('Volle Laterne nimmt keine Funken mehr; Ladungen gehen wieder in Energie', () => {
    const s = setup();
    s.mission.setLantern(M4.lanternNeed);
    expect(s.mission.lanternOpen).toBe(false);
    s.sim.build(4, 'lightningRod', 'crystal', { instant: true, free: true });
    s.sim.sockets[4].charges = 1;
    s.sim.setPriority('maintenance');
    step(s, 1);
    expect(s.sim.mission.lantern!.sparks).toBe(M4.lanternNeed);
    expect(s.combat.strikeStats.sparks).toBe(0);
    expect(s.sim.sockets[4].charges).toBe(0);
  });

  it('Voll in der Ruhe ⇒ Schlusswelle nach dieser Ruhe (keine W2)', () => {
    const s = setup();
    finishWave(s);
    s.mission.addSpark(4);
    s.mission.setLantern(M4.lanternNeed);
    expect(step(s, 200, { until: () => s.sim.mission.phase === 'warning' })).toBe(true);
    expect(s.sim.mission.lantern!.final).toBe(true);
  });

  it('Speicher: Laterne rund; Checkpoint in der Vorwarnung der Schlusswelle behält final; manipulierte Werte geklemmt', () => {
    const s = setup();
    finishWave(s);
    s.mission.addSpark(4); s.mission.addSpark(4);
    const raw = JSON.parse(JSON.stringify(serialize(s.sim, 0)));
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.lantern).toEqual({ sparks: 3, auto: 1, finalDue: false, final: false });
    // Härtung
    const bad = JSON.parse(JSON.stringify(raw));
    bad.mission.lantern = { sparks: 99.7, auto: 50, final: true, finalDue: 'x' };
    const g = new BaseSim();
    expect(applySave(g, bad)).toBe(true);
    expect(g.mission.lantern).toEqual({ sparks: M4.lanternNeed, auto: M4.lanternNeed, finalDue: true, final: false });
    const neg = JSON.parse(JSON.stringify(raw));
    neg.mission.lantern = 'kaputt';
    const n = new BaseSim();
    expect(applySave(n, neg)).toBe(true);
    expect(n.mission.lantern).toEqual({ sparks: 0, auto: 0, finalDue: false, final: false });
    // Checkpoint in der Vorwarnung der Schlusswelle
    s.mission.setLantern(M4.lanternNeed);
    expect(step(s, 200, { until: () => s.sim.mission.phase === 'warning' })).toBe(true);
    const cp = JSON.parse(JSON.stringify(snapshot(s.sim, 0)));
    const c = new BaseSim();
    expect(applySave(c, cp, true)).toBe(true);
    expect(c.mission.lantern!.final).toBe(true);
    expect(c.mission.phase).toBe('warning');
  });

  it('Kap. 26 (a) Ladungsbindung: Funke im Kampf hält Wartung chargeBind s fest; in der Ruhe bindet nichts', () => {
    const s = setup();
    s.sim.build(4, 'lightningRod', 'crystal', { instant: true, free: true });
    // Ruhe: Funke ohne Bindung
    s.sim.sockets[4].charges = 1;
    s.sim.setPriority('maintenance');
    step(s, 1);
    expect(s.sim.mission.lantern!.sparks).toBe(1);
    expect(s.sim.chargeBind).toBe(0);
    expect(s.sim.setPriority('defense')).toBe(true);
    // Kampf (Vorwarnung): Funke ⇒ Bindung, Umschalten abgewiesen
    expect(step(s, 200, { until: () => s.sim.mission.phase === 'warning' })).toBe(true);
    s.sim.setPriority('maintenance');
    s.sim.sockets[4].charges = 1;
    step(s, 1);
    expect(s.sim.mission.lantern!.sparks).toBe(2);
    expect(s.sim.chargeBind).toBeGreaterThan(M4.chargeBind - 1);
    expect(s.sim.setPriority('shield')).toBe(false);
    expect(s.sim.cyclePriority()).toBe('maintenance');
    expect(s.sim.priority).toBe('maintenance');
    // nach chargeBind s wieder frei
    step(s, M4.chargeBind);
    expect(s.sim.chargeBind).toBe(0);
    expect(s.sim.setPriority('defense')).toBe(true);
    // Ende des Kampfs löst eine laufende Bindung
    s.sim.chargeBind = 5;
    s.sim.mission.phase = 'calm';
    s.sim.beginStep(H); s.sim.endStep(H);
    expect(s.sim.chargeBind).toBe(0);
  });

  it('Kap. 26 (b): Schlusswelle wächst mit den überstandenen Wellen (Bomber statt Schwärmer, 24 Räuber, mehr Belohnung)', () => {
    const G = M4.finalGrow;
    const count = (w: ReturnType<typeof lanternFinal>, k: 'swarmers' | 'bombers') => w.groups.reduce((a, g) => a + g[k], 0);
    const base = lanternFinal(G.from);
    expect(count(base, 'bombers')).toBe(count(M4.final, 'bombers'));
    expect(lanternFinal(1)).toBe(lanternFinal(G.from));
    for (const w of [G.from + 1, G.from + 2, G.from + 4]) {
      const f = lanternFinal(w), k = Math.min(G.max, w - G.from);
      expect(count(f, 'bombers')).toBe(count(M4.final, 'bombers') + k * G.bomberPer);
      expect(count(f, 'swarmers') + count(f, 'bombers')).toBe(24);
      expect(f.hpMul).toBeCloseTo(M4.final.hpMul! + k * G.hpPer);
      expect(f.rewards.some((r) => r.kind === 'energy' && r.amount === k * G.energyPer)).toBe(G.energyPer > 0);
    }
    // gecacht: gleiche Stufe ⇒ dasselbe Objekt (keine Allokation je Bild)
    expect(lanternFinal(G.from + 2)).toBe(lanternFinal(G.from + 2));
    // Mission liefert die gewachsene Schlusswelle
    const s = setup();
    s.sim.mission.wavesDone = G.from + 2;
    s.sim.mission.lantern!.final = true;
    expect(count(s.mission.def(s.sim.mission.wavesDone)!, 'bombers')).toBe(count(M4.final, 'bombers') + 2 * G.bomberPer);
  });

  it('Kap. 26 (V8): ohne fertigen Blitzfänger treffen Blitze im Kampf Gebäude nur mit noRodStrikeMul', () => {
    const s = setup();
    expect(step(s, 200, { until: () => s.sim.mission.phase === 'attack' })).toBe(true);
    const mul = () => (s.sim.storm as unknown as { damageMul: number }).damageMul;
    expect(mul()).toBeCloseTo(s.sim.waveHardness * M4.noRodStrikeMul);
    s.sim.build(4, 'lightningRod', 'crystal', { instant: true, free: true });
    s.sim.beginStep(H); s.sim.endStep(H);
    expect(mul()).toBeCloseTo(s.sim.waveHardness);
  });

  it('13.4: Mission 4 ohne gewonnene Mission 3 ⇒ Rückfall auf „Mission 3 gewonnen“', () => {
    const s = setup();
    const raw = JSON.parse(JSON.stringify(serialize(s.sim, 0)));
    raw.missionsWon = ['m1', 'm2'];
    const f = new BaseSim();
    expect(applySave(f, raw)).toBe(true);
    expect(f.mission.id).toBe('m3');
    expect(f.mission.phase).toBe('won');
    expect(f.mission.lantern ?? null).toBeNull();
  });
});

describe('M7 Stufe 3 – Funkenflug und Kettenblitz-Vorbereitung', () => {
  it('Funkenflug: Bombe am Boden in einer Böe wirft Funken nach Lee, die Gebäude in Reichweite treffen (src ember)', () => {
    const sim = new BaseSim();
    sim.setEnergy(sim.capacity);
    const combat = new CombatSim(sim, flatWorld());
    sim.mission.phase = 'attack';
    const E = TUNING.storm.gust.embers;
    // Böe nach +x (ux, uz = Lee-Richtung), Hüllkurve voll
    const st = sim.storm as unknown as { env: number; ux: number; uz: number };
    st.env = 1; st.ux = 1; st.uz = 0;
    sim.build(4, 'turret', 'crystal', { instant: true, free: true });
    const tgt = sim.sockets[4];
    const throwAt = (x: number, z: number, serial: number) =>
      (combat as unknown as { throwEmbers(b: { x: number; y: number; z: number; serial: number; wave: number }): void }).throwEmbers({ x, y: 0, z, serial, wave: 1 });
    // Bombe so, dass der Fächer (dist × env) den Sockel 4 überdeckt
    const d = (E.dist[0] + E.dist[1]) / 2;
    throwAt(tgt.x - d, tgt.z, 7);
    const thrown = combat.events.filter((e) => e.kind === 'emberThrown');
    expect(thrown.length).toBe(E.count);
    for (const e of thrown) if (e.kind === 'emberThrown') expect(e.tx).toBeGreaterThan(e.x);
    combat.events = [];
    const hp0 = tgt.hp;
    for (let i = 0; i < (E.flight + 0.1) / H; i++) { sim.beginStep(H); combat.step(H); sim.endStep(H); }
    expect(combat.events.filter((e) => e.kind === 'emberLand').length).toBe(E.count);
    expect(tgt.hp).toBeLessThan(hp0);
    // ohne Böe keine Funken
    combat.events = [];
    st.env = 0;
    throwAt(0, 0, 8);
    expect(combat.events.filter((e) => e.kind === 'emberThrown').length).toBe(0);
  });

  it('Kettenblitz-Bonus: Teile des Sturmträgers nehmen × carrierMul, normale Räuber × 1', () => {
    const C = TUNING.combat.rod.chain;
    const e = newEnemy(0);
    expect(e.carrierPart).toBeNull();
    expect(chainHitDamage(0, e)).toBeCloseTo(chainDamage(0));
    e.carrierPart = 'podL';
    expect(chainHitDamage(0, e)).toBeCloseTo(chainDamage(0) * C.carrierMul);
    expect(chainHitDamage(2, e)).toBeCloseTo(chainDamage(2) * C.carrierMul);
  });
  it('Kap. 26.1: Energie-Hinweis vor der Schlusswelle – nur bei knapper Bilanz, ab energyHint.from Funken, einmal je Aufleuchten', () => {
    const EH = M4.energyHint;
    // M4-Insel-artig: genug Erzeugung ⇒ kein Hinweis
    const s = setup();
    for (const [id, type] of [[2, 'generator'], [3, 'generator'], [4, 'generator'], [5, 'generator'], [6, 'lightningRod']] as const) s.sim.build(id, type, 'crystal', { instant: true, free: true });
    s.mission.setLantern(EH.from);
    expect(energyHintWindow(s.sim.mission)).toBe(true);
    expect(finalEnergyForecast(s.sim)).toBeGreaterThanOrEqual(EH.need);
    step(s, 1);
    expect(s.mission.energyHint).toBe(false);
    expect(s.ev.some((e) => e.kind === 'energyHint')).toBe(false);
    // Generatoren abgerissen ⇒ Prognose unter need ⇒ Hinweis genau einmal
    for (const id of [2, 3, 4, 5]) s.sim.demolish(id, { instant: true });
    expect(finalEnergyForecast(s.sim)).toBeLessThan(EH.need);
    step(s, 2);
    expect(s.mission.energyHint).toBe(true);
    expect(s.ev.filter((e) => e.kind === 'energyHint').length).toBe(1);
    // zurückgebaut ⇒ erlischt (Hysterese) und kommt beim nächsten Abriss erneut
    for (const id of [2, 3, 4, 5]) s.sim.build(id, 'generator', 'crystal', { instant: true, free: true });
    step(s, 1);
    expect(s.mission.energyHint).toBe(false);
    for (const id of [2, 3, 4, 5]) s.sim.demolish(id, { instant: true });
    step(s, 1);
    expect(s.ev.filter((e) => e.kind === 'energyHint').length).toBe(2);
    // unter from Funken (und nicht voll) prüft die Mission nicht
    const t = setup();
    t.mission.setLantern(EH.from - 1);
    expect(energyHintWindow(t.sim.mission)).toBe(false);
    step(t, 1);
    expect(t.mission.energyHint).toBe(false);
    // Schlusswelle im Angriff: Hinweis aus (zu spät für eine Reaktion)
    t.mission.setLantern(M4.lanternNeed);
    t.sim.mission.lantern!.final = true; t.sim.mission.lantern!.finalDue = false;
    t.sim.mission.phase = 'attack';
    expect(energyHintWindow(t.sim.mission)).toBe(false);
  });
});
