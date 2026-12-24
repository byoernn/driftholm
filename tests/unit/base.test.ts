import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { windAt } from '../../src/systems/wind';
import { buildingStats } from '../../src/systems/types';
import { rng } from '../../src/core/math';

const H = TUNING.physics.fixedStep;
const steps = (sim: BaseSim, seconds: number) => { const n = Math.round(seconds / H); for (let i = 0; i < n; i++) sim.step(H); return n; };
/** Schritte bis Bedingung (max. Sekunden) */
const until = (sim: BaseSim, cond: () => boolean, maxS = 60) => { let n = 0; while (!cond() && n < maxS / H) { sim.step(H); n++; } return n; };

describe('BaseSim – Startzustand (B1, B3)', () => {
  it('8 Sockel, 0/1 fertige Kristall-Türme, Rest leer', () => {
    const sim = new BaseSim();
    expect(sim.sockets).toHaveLength(8);
    TUNING.build.sockets.forEach((s, i) => { expect(sim.sockets[i].x).toBe(s.x); expect(sim.sockets[i].z).toBe(s.z); });
    for (const i of [0, 1]) {
      expect(sim.sockets[i]).toMatchObject({ state: 'ready', type: 'turret', variant: 'crystal', hp: 300 });
    }
    for (let i = 2; i < 8; i++) expect(sim.sockets[i].state).toBe('empty');
  });
  it('Energie 60/100, Gürtel Platz 1 = 1 Kristall-Windrad, nichts gesammelt', () => {
    const sim = new BaseSim();
    expect(sim.stored).toBe(60);
    expect(sim.capacity).toBe(100);
    expect(sim.belt.snapshot()).toEqual({ slots: [{ key: 'windmill:crystal', n: 1 }, null, null, null, null], selected: 0, slotCount: 5, stackLimit: 3 });
    expect(sim.collected.size).toBe(0);
  });
  it('Sockelmitten paarweise ≥ 8 m (B2)', () => {
    const s = TUNING.build.sockets;
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      expect(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z)).toBeGreaterThanOrEqual(8);
    }
  });
});

describe('Wind (B5)', () => {
  it('bleibt in [0,4; 1,0] und ist deterministisch', () => {
    for (let t = 0; t < 3000; t += 0.37) {
      const w = windAt(t);
      expect(w).toBeGreaterThanOrEqual(TUNING.wind.min);
      expect(w).toBeLessThanOrEqual(TUNING.wind.max);
      expect(windAt(t)).toBe(w);
    }
  });
});

describe('Energie (B4–B6, B8, B11)', () => {
  it('B4: Grundstrom 0,5 E/s → 10 s ab 0 = 5,0 E', () => {
    const sim = new BaseSim();
    sim.setEnergy(0);
    steps(sim, 10);
    expect(sim.stored).toBeCloseTo(5, 2);
  });
  it('B5: Windrad +1,5 E/s bei Wind 1, +0,6 bei 0,4', () => {
    const sim = new BaseSim();
    sim.build(2, 'windmill', 'crystal', { instant: true });
    sim.windOverride = 1;
    sim.step(H);
    expect(sim.income - TUNING.energy.baseIncome).toBeCloseTo(1.5, 6);
    sim.windOverride = 0.4;
    sim.step(H);
    expect(sim.income - TUNING.energy.baseIncome).toBeCloseTo(0.6, 6);
  });
  it('B6: Generator +1,2 E/s, Kapazität +100; Abriss senkt Kapazität und kappt den Speicher', () => {
    const sim = new BaseSim();
    sim.build(3, 'generator', 'crystal', { instant: true, free: true });
    expect(sim.capacity).toBe(200);
    sim.step(H);
    expect(sim.income - TUNING.energy.baseIncome).toBeCloseTo(1.2, 6);
    sim.setEnergy(180);
    sim.demolish(3, { instant: true });
    expect(sim.capacity).toBe(100);
    expect(sim.stored).toBe(100);
  });
  it('Speicher wird bei Kapazität gekappt', () => {
    const sim = new BaseSim();
    sim.setEnergy(99.9);
    steps(sim, 5);
    expect(sim.stored).toBe(100);
    expect(sim.netSmoothed).toBeLessThan(0.1);
  });
  it('B11 (M3.1): Pylon verbraucht 1,0 E/s, schaltbar; bei leerem Speicher bleibt er an (Teilversorgung statt Abschalten, E7)', () => {
    const sim = new BaseSim();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    const p = sim.sockets[3];
    expect(p.on && p.powered).toBe(true);
    sim.setEnergy(50);
    steps(sim, 2);
    expect(sim.stored).toBeCloseTo(50 + 2 * (TUNING.energy.baseIncome - 1), 3);
    sim.togglePylon(3);
    expect(p.on).toBe(false);
    const s0 = sim.stored; steps(sim, 2);
    expect(sim.stored).toBeCloseTo(s0 + 2 * TUNING.energy.baseIncome, 3);
    sim.togglePylon(3);
    sim.setEnergy(0);
    sim.events = [];
    steps(sim, 4);
    // bleibt an, kein Abschalt-Ereignis; Versorgung = Einnahme / Bedarf (einziger Verbraucher: alles fürs Schild)
    expect(p.on).toBe(true);
    expect(sim.events.some((e) => (e.kind as string) === 'pylonAutoOff')).toBe(false);
    expect(p.supply).toBeCloseTo(TUNING.energy.baseIncome / TUNING.build.buildings.pylon.drain, 1);
    expect(sim.starved).toBe(true);
    sim.setEnergy(90); steps(sim, 2);
    expect(p.supply).toBeGreaterThan(0.95);
  });
  it('vom Spieler ausgeschalteter Pylon geht nicht automatisch an', () => {
    const sim = new BaseSim();
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    sim.togglePylon(3);
    sim.setEnergy(90);
    steps(sim, 1);
    expect(sim.sockets[3].powered).toBe(false);
  });
});

describe('Bau (B7, B8, B26)', () => {
  it('B7: Windrad 6,0 s, Abzug 20 E, nach 3 s 50 %', () => {
    const sim = new BaseSim();
    sim.windOverride = 0.5;
    expect(sim.build(2, 'windmill', 'crystal')).toBe(true);
    expect(sim.count('windmill:crystal')).toBe(0);
    let drawnTotal = 0;
    const n3 = Math.round(3 / H);
    for (let i = 0; i < n3; i++) sim.step(H);
    expect(sim.sockets[2].progress).toBeCloseTo(0.5, 2);
    const n = until(sim, () => sim.sockets[2].state === 'ready', 10) + n3;
    expect(Math.abs(n - 6 / H)).toBeLessThanOrEqual(1);
    drawnTotal = 60 + n * H * TUNING.energy.baseIncome - sim.stored;
    // Windrad erzeugt erst nach Fertigstellung; Rest = Grundstrom
    expect(drawnTotal).toBeCloseTo(20, 1);
  });
  it('B8 (M3.1, E8): leerer Speicher → Fortschritt 2,5 %/s; mit Pylon teilen Schild und Bau die Einnahme (2:1), Bau läuft weiter', () => {
    const sim = new BaseSim();
    sim.setEnergy(0);
    sim.build(2, 'windmill', 'crystal');
    steps(sim, 4);
    expect(sim.sockets[2].progress / 4).toBeCloseTo(0.025, 3);
    expect(sim.starved).toBe(true);
    sim.build(3, 'pylon', 'crystal', { instant: true, free: true });
    expect(sim.sockets[3].on).toBe(true);
    steps(sim, 2);
    const p0 = sim.sockets[2].progress;
    steps(sim, 6);
    expect(sim.sockets[3].on).toBe(true);
    // Wartung Rang 3 (Gewicht 1 von 3): 0,5/3 E/s = 0,83 %/s eines 20-E-Windrads
    const rate = (sim.sockets[2].progress - p0) / 6;
    expect(rate).toBeGreaterThan(0.0083 * 0.85);
    expect(rate).toBeLessThan(0.0083 * 1.15);
    expect(sim.starved).toBe(true);
  });
  it('mehrere Baustellen teilen knappe Energie anteilig', () => {
    const sim = new BaseSim();
    sim.setEnergy(0);
    sim.addRelic('windmill:crystal', 1);
    sim.build(2, 'windmill', 'crystal');
    sim.build(3, 'windmill', 'crystal');
    steps(sim, 4);
    expect(sim.sockets[2].progress).toBeCloseTo(sim.sockets[3].progress, 9);
    expect(sim.sockets[2].progress + sim.sockets[3].progress).toBeCloseTo(4 * 0.5 / 20, 3);
  });
  it('ohne Relikt kein Bau; belegter Sockel nie (kein Umbau mehr)', () => {
    const sim = new BaseSim();
    expect(sim.build(2, 'generator', 'crystal')).toBe(false);
    expect(sim.buildRefusal(2, 'generator', 'crystal')).toBe('noRelic');
    expect(sim.build(0, 'turret', 'crystal', { free: true })).toBe(false);
    expect(sim.build(0, 'windmill', 'crystal')).toBe(false);
    expect(sim.buildRefusal(0, 'windmill', 'crystal')).toBe('occupied');
    expect(sim.count('windmill:crystal')).toBe(1);
  });
  it('B41: Pylon nur auf Kraftlinien-Sockeln 3/6', () => {
    const sim = new BaseSim();
    sim.addRelic('pylon:crystal', 2);
    expect(sim.buildRefusal(2, 'pylon', 'crystal')).toBe('unsuitable');
    expect(sim.build(2, 'pylon', 'crystal')).toBe(false);
    expect(sim.build(3, 'pylon', 'crystal')).toBe(true);
    expect(sim.build(6, 'pylon', 'crystal', { instant: true })).toBe(true);
  });
  it('B16: Figur < Sperrabstand (M10: 1,6 + 0,28 + 0,2 = 2,08 m) an der Sockelmitte blockiert den Bau', () => {
    const sim = new BaseSim();
    const s = sim.sockets[2];
    const block = TUNING.build.socketRadius + TUNING.player.radius + TUNING.build.view.playerBlockMargin;
    expect(sim.buildRefusal(2, 'windmill', 'crystal', { player: { x: s.x + 1.5, z: s.z } })).toBe('blocked');
    expect(sim.buildRefusal(2, 'windmill', 'crystal', { player: { x: s.x + block - 0.01, z: s.z } })).toBe('blocked');
    expect(sim.build(2, 'windmill', 'crystal', { player: { x: s.x + 2.5, z: s.z } })).toBe(true);
  });
  it('B26: Bauabbruch bei 50 % → Relikt zurück, +5 E (Windrad)', () => {
    for (const variant of ['crystal', 'glut'] as const) {
      const sim = new BaseSim();
      sim.windOverride = 0.5;
      sim.addRelic(`windmill:${variant}`, variant === 'glut' ? 1 : 0);
      sim.build(2, 'windmill', variant);
      steps(sim, 3);
      expect(sim.sockets[2].drawn).toBeCloseTo(10, 1);
      const before = sim.stored;
      sim.demolish(2);
      expect(sim.sockets[2].state).toBe('empty');
      expect(sim.stored - before).toBeCloseTo(5, 1);
      expect(sim.count(`windmill:${variant}`)).toBe(1);
    }
  });
});

describe('Abriss, Zerstörung (B29, B30, B33)', () => {
  it('B24: Abriss Kristall-Windrad 2,0 s, +10 E, Relikt zurück', () => {
    const sim = new BaseSim();
    sim.build(2, 'windmill', 'crystal', { instant: true });
    sim.windOverride = 0.5;
    sim.setEnergy(50);
    expect(sim.demolish(2)).toBe(true);
    expect(sim.sockets[2].state).toBe('demolishing');
    let gained = 0, n = 0;
    while (sim.sockets[2].state === 'demolishing' && n < 600) { const s0 = sim.stored; sim.step(H); gained += sim.stored - s0; n++; }
    expect(Math.abs(n - 2 / H)).toBeLessThanOrEqual(1);
    expect(gained - n * H * TUNING.energy.baseIncome).toBeCloseTo(10, 3);
    expect(sim.count('windmill:crystal')).toBe(1);
  });
  it('B25: Glut-Abriss → Relikt verloren', () => {
    const sim = new BaseSim();
    sim.addRelic('windmill:glut', 1);
    sim.build(2, 'windmill', 'glut', { instant: true });
    sim.demolish(2, { instant: true });
    expect(sim.count('windmill:glut')).toBe(0);
  });
  it('B27: Zerstörung – Kristall nach 20 s zurück, Glut nicht', () => {
    const sim = new BaseSim();
    sim.addRelic('windmill:glut', 1);
    sim.build(2, 'windmill', 'crystal', { instant: true });
    sim.build(3, 'windmill', 'glut', { instant: true });
    sim.damage(2, 1000);
    sim.damage(3, 1000);
    expect(sim.sockets[2].state).toBe('empty');
    expect(sim.sockets[3].state).toBe('empty');
    const n = until(sim, () => sim.count('windmill:crystal') > 0, 30);
    expect(Math.abs(n - TUNING.build.crystalReturnTime / H)).toBeLessThanOrEqual(1);
    expect(sim.count('windmill:glut')).toBe(0);
  });
});

describe('Glut-Werte (B29)', () => {
  it('Glut-Windrad 2,25 × Wind, Glut-Turm HP 450, Hitze × 0,7', () => {
    const sim = new BaseSim();
    sim.addRelic('windmill:glut', 1);
    sim.build(2, 'windmill', 'glut', { instant: true });
    sim.windOverride = 1;
    sim.step(H);
    expect(sim.income - TUNING.energy.baseIncome).toBeCloseTo(2.25, 6);
    expect(buildingStats('turret', 'glut').hp).toBe(450);
    const shots = Math.ceil(1 / (TUNING.turret.heatPerShot * buildingStats('turret', 'glut').heatMul));
    expect(Math.abs(shots - 53)).toBeLessThanOrEqual(2);
    expect(buildingStats('pylon', 'glut').domeRadius).toBeCloseTo(19.5, 6);
    expect(buildingStats('generator', 'glut').output).toBeCloseTo(1.8, 6);
  });
});

describe('Turmschüsse (B9, B10)', () => {
  it('Schuss kostet 0,25 E; unter 0,25 Notbetrieb ohne Abzug', () => {
    const sim = new BaseSim();
    sim.setEnergy(10);
    for (let i = 0; i < 38; i++) expect(sim.payShot()).toBe(true);
    expect(sim.stored).toBeCloseTo(10 - 9.5, 9);
    sim.setEnergy(0.2);
    expect(sim.payShot()).toBe(false);
    expect(sim.stored).toBe(0.2);
  });
});

describe('B12: 0 ≤ stored ≤ capacity (10 min Zufallsskript)', () => {
  it('hält die Grenzen ein', () => {
    const sim = new BaseSim();
    const r = rng(1234);
    const types = ['windmill', 'generator', 'turret', 'pylon'] as const;
    for (const t of types) for (const v of ['crystal', 'glut'] as const) sim.addRelic(`${t}:${v}`, 3);
    const n = Math.round(600 / H);
    for (let i = 0; i < n; i++) {
      const x = r();
      if (x < 0.004) sim.build(Math.floor(r() * 8), types[Math.floor(r() * 4)], r() < 0.5 ? 'crystal' : 'glut');
      else if (x < 0.006) sim.demolish(Math.floor(r() * 8), { instant: r() < 0.3 });
      else if (x < 0.007) sim.damage(Math.floor(r() * 8), r() * 400);
      else if (x < 0.008) sim.togglePylon(Math.floor(r() * 8));
      else if (x < 0.009) sim.setEnergy(r() * 300);
      else if (x < 0.010) sim.repair(Math.floor(r() * 8));
      sim.beginStep(H);
      if (r() < 0.3) sim.payShot();
      sim.endStep(H);
      expect(sim.stored).toBeGreaterThanOrEqual(0);
      expect(sim.stored).toBeLessThanOrEqual(sim.capacity + 1e-9);
    }
  });
});

describe('Relikte (B13 Logik)', () => {
  it('collect einmalig, Inventar +1, Ereignis', () => {
    const sim = new BaseSim();
    expect(sim.collect('H1', 'generator', 'crystal')).toBe('ok');
    expect(sim.collect('H1', 'generator', 'crystal')).toBe('already');
    expect(sim.count('generator:crystal')).toBe(1);
    expect(sim.events.some((e) => e.kind === 'collected')).toBe(true);
  });
});
