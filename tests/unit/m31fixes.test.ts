import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { TUNING } from '../../src/config/tuning';
import { BaseSim, type SimEvent } from '../../src/systems/base';
import { CombatSim } from '../../src/systems/combat';
import { snapshot } from '../../src/systems/save';
import { menuHeader } from '../../src/systems/buildingMenu';
import { relicKey } from '../../src/systems/types';
import { createTurretState, fireTurret } from '../../src/turret/turretLogic';
import { newAutoRuns, newAutoShot, stepAutoTurret, type AutoTurretCtx } from '../../src/turret/autoTurret';

/**
 * M3.1 Nachbesserung (Review-Findings 1, 5, 6, 7, 9; Lead-Entscheidungen A und C; Spezifikation M3-1-energie.md 6.4.2).
 * Reine Logik – dieselben Module wie Spiel und Harness.
 */
const H = TUNING.physics.fixedStep;
const PR = TUNING.energy.priority;
const GL = TUNING.glider;

function setup(phase: 'attack' | 'calm' = 'attack') {
  const sim = new BaseSim();
  sim.mission.phase = phase;
  const combat = new CombatSim(sim, { groundAt: (x, z) => (Math.hypot(x, z) <= 30 ? 0 : null), heartBase: 0, socketBase: () => 0 });
  return { sim, combat };
}
const steps = (sim: BaseSim, sec: number, each?: () => void) => {
  for (let i = 0; i < Math.round(sec / H); i++) { sim.beginStep(H); each?.(); sim.endStep(H); }
};
const drain = (sim: BaseSim) => { const e = sim.events; sim.events = []; return e; };

describe('Finding 1: ausdrücklicher Gleiter-Auftrag erlischt beim Abheben und bei Zerstörung', () => {
  it('Reparatur am Steg beauftragt, dann abgehoben und zerstört → Nachbau wartet im Kampf (kein ungefragter Nachbau)', () => {
    const { sim } = setup();
    sim.setEnergy(100);
    sim.glider.hp = GL.hp / 2;
    expect(sim.orderGlider()).toBe(true);
    steps(sim, 0.5);
    expect(sim.gliderOrdered).toBe(true);
    expect(sim.glider.hp).toBeGreaterThan(GL.hp / 2);
    // Abheben: Gleiter verlässt den Steg
    sim.gliderAtPad = false;
    steps(sim, H);
    expect(sim.gliderOrdered).toBe(false);
    // Zerstörung im Flug (GliderSim.destroy ändert den gespeicherten Stand an Ort und Stelle)
    Object.assign(sim.glider, { state: 'rebuilding', hp: 0, rebuildLeft: GL.rebuildTime });
    const e0 = sim.stored;
    steps(sim, 2);
    expect(sim.glider.held).toBe(true);
    expect(sim.glider.rebuildLeft).toBe(GL.rebuildTime);
    expect(sim.stored).toBeGreaterThanOrEqual(e0 - 2 * 1e-6);
  });
  it('Zerstörung am Steg während eines laufenden Reparatur-Auftrags → Auftrag erlischt, Nachbau wartet', () => {
    const { sim } = setup();
    sim.setEnergy(100);
    sim.glider.hp = GL.hp / 2;
    sim.orderGlider();
    steps(sim, 0.2);
    Object.assign(sim.glider, { state: 'rebuilding', hp: 0, rebuildLeft: GL.rebuildTime });
    sim.gliderAtPad = false;
    steps(sim, 1);
    expect(sim.gliderOrdered).toBe(false);
    expect(sim.glider.held).toBe(true);
  });
  it('ausdrücklicher Nachbau-Auftrag (Gleiter schon zerstört) bleibt bestehen und läuft im Kampf', () => {
    const { sim } = setup();
    sim.setEnergy(100);
    sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: GL.rebuildTime, held: false };
    sim.gliderAtPad = false;
    steps(sim, 0.5);
    expect(sim.glider.held).toBe(true);
    expect(sim.orderGlider()).toBe(true);
    steps(sim, 2);
    expect(sim.gliderOrdered).toBe(true);
    expect(sim.glider.held).toBe(false);
    expect(sim.glider.rebuildLeft).toBeLessThan(GL.rebuildTime - 1.9);
  });
});

describe('Finding 5: keine Auto-Wartung nach einer Niederlage', () => {
  it('Kampf → verloren: beschädigter Turm bekommt keinen Auftrag, kein „Wartung läuft“', () => {
    const { sim } = setup();
    sim.autoMaintenance = true;
    sim.build(2, 'turret', 'crystal', { instant: true, free: true });
    sim.sockets[2].free = false;
    steps(sim, H);
    sim.setEnergy(100);
    expect(sim.damage(2, 40)).toBe(true);
    // im Kampf entsteht ein wartender automatischer Auftrag
    steps(sim, H);
    expect(sim.sockets[2].held).toBe(true);
    const hp = sim.sockets[2].hp;
    drain(sim);
    sim.mission.phase = 'lost';
    steps(sim, 1);
    const evs = drain(sim);
    expect(evs.some((e) => e.kind === 'maintenanceStart' || e.kind === 'repairStart')).toBe(false);
    // der wartende Auftrag läuft nach der Niederlage nicht los
    expect(sim.sockets[2].hp).toBe(hp);
    expect(sim.stored).toBeGreaterThan(100 - 1e-6);
    // Gegenprobe: Welle gewonnen → Ruhe → Auto-Wartung startet
    const { sim: s2 } = setup();
    s2.autoMaintenance = true;
    s2.build(2, 'turret', 'crystal', { instant: true, free: true });
    s2.sockets[2].free = false;
    steps(s2, H);
    s2.damage(2, 40);
    s2.mission.phase = 'calm';
    steps(s2, H);
    expect(drain(s2).some((e) => e.kind === 'maintenanceStart')).toBe(true);
    expect(s2.sockets[2].repairing).toBe(true);
  });
});

describe('Finding 6: Dämpfungsschuld wird getilgt, nie erlassen (auch bei Überladung)', () => {
  it('Schild vor (Überladung) als einziger Verbraucher bei 0 E: Schuld wird aus der Einnahme getilgt', () => {
    const { sim, combat } = setup();
    sim.setPriority('shield');
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(0);
    steps(sim, 3);
    expect(sim.boost).toBe(1);
    combat.applyDamage({ kind: 'heart' }, 100);
    const sh = sim.circle('shield');
    const debt = -sh.credit;
    expect(debt).toBeGreaterThan(0.5);
    expect(debt).toBeLessThanOrEqual(PR.creditCap + 1e-9);
    // nur ein Verbraucher ohne Schwelle: früher blieb die Schuld hier stehen; jetzt wird sie aus der Einnahme getilgt
    let t = 0;
    while (sh.credit < -1e-9 && t < 30) { steps(sim, H); t += H; }
    expect(sh.credit).toBeGreaterThanOrEqual(-1e-9);
    // Einnahme 0,5 E/s, davon geht während der Tilgung alles in die Schuld
    expect(t).toBeGreaterThan(debt / TUNING.energy.baseIncome - 0.2);
    expect(t).toBeLessThan(debt / TUNING.energy.baseIncome + 0.5);
  });
  it('Schuld bei Wellenende wird aus dem Speicher beglichen; Speicherstand sichert Speicher − Schuld', () => {
    const mk = () => {
      const { sim, combat } = setup();
      sim.windOverride = 0;
      sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
      // Abwehr vor: Schild Rang 2, Schwelle 15 E – mit 10 E darf der Schild nichts ziehen und streckt die Dämpfung vor
      sim.setEnergy(10);
      steps(sim, 1);
      return { sim, combat };
    };
    const a = mk(), b = mk();
    a.combat.applyDamage({ kind: 'heart' }, 100);
    const debt = a.sim.debt;
    expect(debt).toBeGreaterThan(0.5);
    expect(snapshot(a.sim, 0).energy).toBeCloseTo(a.sim.stored - debt, 9);
    a.sim.mission.phase = 'calm'; b.sim.mission.phase = 'calm';
    steps(a.sim, H); steps(b.sim, H);
    expect(a.sim.debt).toBe(0);
    expect(b.sim.stored - a.sim.stored).toBeCloseTo(debt, 6);
  });
  it('Schuld wird getilgt, sobald der Kreis Schild wieder über seiner Schwelle ziehen darf', () => {
    const { sim, combat } = setup();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(10);
    steps(sim, 1);
    combat.applyDamage({ kind: 'heart' }, 100);
    const debt = sim.debt;
    expect(debt).toBeGreaterThan(0.5);
    sim.setEnergy(60);
    const e0 = sim.stored;
    steps(sim, H);
    expect(sim.debt).toBe(0);
    expect(e0 - sim.stored).toBeGreaterThan(debt - 1e-6);
  });
});

describe('Finding 7: Bau bei Teilversorgung ist „verlangsamt“, nicht „pausiert“', () => {
  it('stalled nur ohne jede Zuteilung; Menü zeigt „pausiert“ nur dann', () => {
    const { sim } = setup('calm');
    sim.windOverride = 0;
    sim.setEnergy(0);
    sim.addRelic(relicKey('windmill', 'crystal'), 1);
    expect(sim.build(4, 'windmill', 'crystal')).toBe(true);
    steps(sim, 1);
    const s = sim.sockets[4];
    // Grundstrom 0,5 E/s < Baubedarf → teilversorgt: wartet, aber nicht pausiert
    expect(s.waiting).toBe(true);
    expect(s.stalled).toBe(false);
    expect(menuHeader(s, 0).paused).toBe(false);
    // ohne jede Einnahme bekommt der Bau nichts → pausiert
    const E = TUNING.energy as { baseIncome: number };
    const inc = E.baseIncome;
    E.baseIncome = 0;
    try {
      steps(sim, 0.5);
      expect(s.stalled).toBe(true);
      expect(menuHeader(s, 0).paused).toBe(true);
    } finally { E.baseIncome = inc; }
  });
});

describe('Lead A + Finding 9: Vorwarnung vor teuren Salven ≥ 8 s, ohne Flackern', () => {
  /** n Automatik-Türme im Ursprung (Schüsse gehen ins Leere), Bomber fliegt aus 140 m auf das Herz zu */
  function salvoRig(n: number, energy: number, prio: 'defense' | 'shield', threatHp = -1) {
    const { sim, combat } = setup();
    sim.windOverride = 0;
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setPriority(prio);
    sim.setEnergy(energy);
    for (let i = 0; i < 3; i++) combat.spawn('bomber', -10 + 10 * i, 20, -140, { target: 'heart' });
    const runs = newAutoRuns(n);
    const turrets = runs.map(() => {
      const state = createTurretState(0);
      const o = new THREE.Vector3(), d = new THREE.Vector3();
      return {
        state,
        getPivot: (out: THREE.Vector3) => out.set(0, 2, 0),
        step: (dt: number, want: boolean, opts?: { intervalMul?: number; heatMul?: number }) => (fireTurret(state, dt, want, opts) ? { origin: o.set(0, 2, 0), dir: d.set(0, 1, 0) } : null),
      };
    });
    const ctx: AutoTurretCtx = { combat, sim, los: () => true, rnd: () => 0.5, pivot: new THREE.Vector3() };
    const out = newAutoShot();
    return {
      sim,
      step() {
        sim.beginStep(H);
        for (let i = 0; i < n; i++) stepAutoTurret(runs[i], turrets[i] as never, 'crystal', true, H, ctx, out);
        combat.step(H);
        // wie Mission.reportThreat: verbleibende / schon erschienene Trefferpunkte (−1 = keine Meldung, Bedarf unbekannt)
        if (threatHp >= 0) sim.reportThreat(threatHp, threatHp);
        sim.endStep(H);
      },
    };
  }
  for (const [name, prio, circle] of [['Abwehr vor, Kreis Abwehr leer', 'defense', 'defense'], ['Schild vor, Kreis Abwehr an seiner Schwelle', 'shield', 'defense']] as const) {
    it(`${name}: Vorwarnung kommt ≥ 8 s vor der Drosselung (vor dem ersten Schuss)`, () => {
      const rig = salvoRig(4, 60, prio);
      let t = 0, warnT = -1, preT = -1, thrT = -1, firstShot = -1, warnOns = 0, was = false;
      while (t < 60 && thrT < 0) {
        rig.step(); t += H;
        const k = rig.sim.circle(circle);
        if (k.warn && !was) warnOns++;
        was = k.warn;
        if (warnT < 0 && k.warn) warnT = t;
        if (preT < 0 && k.pre) preT = t;
        if (firstShot < 0 && rig.sim.shotDemand > 0) firstShot = t;
        if (k.active) thrT = t;
      }
      expect(thrT).toBeGreaterThan(0);
      expect(warnT).toBeGreaterThan(0);
      expect(thrT - warnT).toBeGreaterThanOrEqual(8);
      // die Vorwarnung beruht auf der Anflug-Prognose: sie kommt vor dem ersten Schuss
      expect(warnT).toBeLessThan(firstShot);
      expect(warnOns).toBe(1);
      // Stufe 1 (still) kommt nie später als Stufe 2
      expect(preT).toBeGreaterThan(0);
      expect(preT).toBeLessThanOrEqual(warnT);
    });
  }
  it('Zweistufig (6.4.2): reicht die Reserve für die gemeldeten Gegner, pulsiert im Anflug nur Stufe 1 – kein Ticken, kein circleWarn', () => {
    // gemeldet 1 Bomber (480 TP): Bedarf mit Vorgabe 0,15 E/TP ≈ 72 E; volle Reserve ≥ Bedarf · warnNeedMargin → Stufe 2 bleibt still
    const rig = salvoRig(4, 1000, 'defense', TUNING.enemies.bomber.hp);
    let t = 0, pre = false, warn = false, firstShot = -1;
    const evs: SimEvent[] = [];
    // Anflug und die erste Sekunde der Salve
    while (t < 30 && (firstShot < 0 || t < firstShot + 1)) {
      rig.step(); t += H;
      if (firstShot < 0 && rig.sim.shotDemand > 0) firstShot = t;
      const k = rig.sim.circle('defense');
      if (k.pre) pre = true;
      if (k.warn) warn = true;
      evs.push(...drain(rig.sim));
    }
    expect(rig.sim.nearNeed * PR.warnNeedMargin).toBeLessThan(rig.sim.freeStored);
    expect(pre).toBe(true);
    expect(warn).toBe(false);
    expect(evs.some((e) => e.kind === 'circleWarn' && e.circle === 'defense')).toBe(false);
  });
  it('Zweistufig (6.4.2): brauchen die gemeldeten Gegner mehr als Reserve / warnNeedMargin → Stufe 2 vor dem ersten Schuss', () => {
    const rig = salvoRig(4, 60, 'defense', 3 * TUNING.enemies.bomber.hp);
    let t = 0, warnT = -1, firstShot = -1;
    while (t < 20 && (warnT < 0 || firstShot < 0)) {
      rig.step(); t += H;
      if (warnT < 0 && rig.sim.circle('defense').warn) warnT = t;
      if (firstShot < 0 && rig.sim.shotDemand > 0) firstShot = t;
    }
    expect(rig.sim.nearNeed * PR.warnNeedMargin).toBeGreaterThan(60);
    expect(warnT).toBeGreaterThan(0);
    expect(warnT).toBeLessThan(firstShot);
  });
  it('Nachbesserung 2 (F2): nach einer Drosselung tickt Stufe 2 dieses Kreises bis zum Wellenende nicht mehr; Vorrang-Wechsel macht scharf', () => {
    const { sim } = setup();
    sim.windOverride = 0;
    const cap = sim.capacity, floor = PR.floors[2] * cap;
    let maint = 6;
    const evs: SimEvent[] = [];
    const tick = () => { sim.beginStep(H); sim.draw('maintenance', maint * H); sim.endStep(H); evs.push(...drain(sim)); };
    sim.setEnergy(floor + 10);
    for (let i = 0; i < Math.round(8 / H) && !sim.circle('maintenance').throttled; i++) tick();
    expect(sim.circle('maintenance').active).toBe(true);
    const k = sim.circle('maintenance');
    // Speicher weit über Schwelle (früher: ab Schwelle + 5 % wieder scharf) und erneut fallend → kein Ticken, nur Stufe 1
    sim.setEnergy(floor + 0.4 * cap);
    maint = 8;
    evs.length = 0;
    for (let i = 0; i < Math.round(4 / H); i++) { tick(); expect(k.throttled).toBe(false); expect(k.warn).toBe(false); }
    expect(k.rearm).toBe(false);
    expect(k.pre).toBe(true);
    expect(evs.some((e) => e.kind === 'circleWarn')).toBe(false);
    // Vorrang-Wechsel (Spielerentscheidung): neue Lage, Stufe 2 wieder scharf
    sim.setPriority('maintenance');
    expect(k.rearm).toBe(true);
    // nächste Welle: wieder scharf
    k.rearm = false;
    sim.mission.phase = 'calm'; sim.step(H);
    sim.mission.phase = 'attack'; sim.step(H);
    expect(k.rearm).toBe(true);
  });
  it('Hysterese: Bedarf setzt kurz (1 s) aus → Vorwarnung bleibt (kein zweites circleWarn); erst nach warnClearHold aus', () => {
    const { sim } = setup();
    sim.windOverride = 0;
    // Kuppel an: Schild hat Verbraucher, Wartung bleibt Rang 3 (Nachbesserung 2, L4)
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.setEnergy(40);
    let on = true;
    const evs: SimEvent[] = [];
    const tick = () => { sim.beginStep(H); if (on) sim.draw('maintenance', 4 * H); sim.endStep(H); evs.push(...drain(sim)); };
    // Wartung Rang 3 (Schwelle 35 E): bei 40 E und −3,5 E/s sofort in der Vorwarnung
    for (let i = 0; i < 30; i++) tick();
    expect(sim.circle('maintenance').warn).toBe(true);
    sim.setEnergy(60);
    for (let k = 0; k < 3; k++) {
      on = false; for (let i = 0; i < Math.round(1 / H); i++) tick();
      expect(sim.circle('maintenance').warn).toBe(true);
      on = true; for (let i = 0; i < Math.round(1 / H); i++) tick();
    }
    expect(evs.filter((e) => e.kind === 'circleWarn').length).toBe(1);
    // Bedarf bleibt weg → nach warnClearHold erlischt die Vorwarnung
    on = false;
    for (let i = 0; i < Math.round((PR.warnClearHold + 0.6) / H); i++) tick();
    expect(sim.circle('maintenance').warn).toBe(false);
  });
});

describe('Lead C: Hinweis „Energie war knapp“ zu Beginn der Ruhe nach einer Welle mit Drosselung', () => {
  function throttleWave(sim: BaseSim) {
    sim.mission.phase = 'attack';
    sim.setEnergy(0);
    steps(sim, 1, () => sim.draw('maintenance', 3 * H));
  }
  it('einmal je Ruhephase, nur nach Drosselung, nicht nach einer Niederlage', () => {
    const { sim } = setup('calm');
    steps(sim, H);
    throttleWave(sim);
    expect(drain(sim).some((e) => e.kind === 'circleThrottled')).toBe(true);
    sim.mission.phase = 'calm';
    steps(sim, 2);
    expect(drain(sim).filter((e) => e.kind === 'energyShort').length).toBe(1);
    // nächste Welle ohne Drosselung → kein Hinweis
    sim.mission.phase = 'attack';
    sim.setEnergy(100);
    steps(sim, 1);
    sim.mission.phase = 'calm';
    steps(sim, 1);
    expect(drain(sim).some((e) => e.kind === 'energyShort')).toBe(false);
    // Welle mit Drosselung, dann verloren → kein Hinweis
    throttleWave(sim);
    sim.mission.phase = 'lost';
    steps(sim, 1);
    expect(drain(sim).some((e) => e.kind === 'energyShort')).toBe(false);
  });
});
