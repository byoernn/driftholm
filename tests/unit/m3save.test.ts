import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { applySave, loadFrom, migrateV2, saveTo, serialize, snapshot, type KeyValueStore } from '../../src/systems/save';
import { heartMenuHeader, heartMenuRows, menuRows } from '../../src/systems/buildingMenu';
import { crackStage, heartPercent, mss } from '../../src/systems/heart';
import { autoTarget, spreadDir, anglesFromDir, setAimAngles, aimError, createTurretState, dirFromAngles } from '../../src/turret/turretLogic';
import { Rng, DEG } from '../../src/core/math';

const flat = () => 0;
const mkSim = () => { const s = new BaseSim(); s.groundAt = flat; return s; };
const memStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
};
const json = (sim: BaseSim) => JSON.parse(JSON.stringify(serialize(sim, 1))) as Record<string, unknown>;

describe('M3 Speicherstand v3 (C55–C57)', () => {
  it('C55: calm speichern/laden – Welle, Countdown, Herz-HP, Automatik, Gleiter', () => {
    const a = mkSim();
    a.mission.wavesDone = 2; a.mission.phase = 'calm'; a.mission.timer = 61.5;
    a.heartHp = 512; a.heartRepairing = true;
    a.setTurretAuto(1, false);
    a.glider = { state: 'rebuilding', hp: 0, rebuildLeft: 12 };
    a.mission.stats = { kills: 7, escaped: 1, lost: 2, time: 300 };
    const st = memStore();
    expect(saveTo(st, a, 1)).toBe(true);
    const b = mkSim();
    expect(loadFrom(st, b)).toBe('loaded');
    expect(b.mission.wavesDone).toBe(2);
    expect(b.mission.timer).toBeCloseTo(61.5, 6);
    expect(b.heartHp).toBe(512);
    expect(b.heartRepairing).toBe(true);
    expect(b.sockets[1].auto).toBe(false);
    expect(b.sockets[0].auto).toBe(true);
    expect(b.glider.state).toBe('rebuilding');
    expect(b.glider.rebuildLeft).toBe(12);
    expect(b.mission.stats).toEqual({ kills: 7, escaped: 1, lost: 2, time: 300 });
    expect(b.checkpoint).toBeNull();
  });

  it('C57: Migration v2 → v3: Welle 0, calm 150 s, Herz 800, Bauten erhalten', () => {
    const a = mkSim();
    a.build(3, 'windmill', 'crystal', { instant: true, free: true });
    const raw = json(a);
    raw.version = 2;
    delete raw.mission; delete raw.turretAuto; delete raw.glider; delete raw.checkpoint;
    const st = memStore();
    st.setItem(TUNING.save.key, JSON.stringify(raw));
    const b = mkSim();
    expect(loadFrom(st, b)).toBe('migrated');
    expect(b.mission.wavesDone).toBe(0);
    expect(b.mission.phase).toBe('calm');
    expect(b.mission.timer).toBe(TUNING.waves.calmFirst);
    expect(b.heartHp).toBe(TUNING.heart.hp);
    expect(b.sockets[3].state).toBe('ready');
    expect(b.sockets[3].type).toBe('windmill');
    expect(migrateV2({ version: 2, mission: { wavesDone: 3 } })).toEqual({ version: 3 });
  });

  it('C57: manipulierte Stände werden begrenzt oder verworfen, ohne Fehler', () => {
    const base = json(mkSim());
    const load = (patch: Record<string, unknown>) => { const b = mkSim(); const ok = applySave(b, { ...base, ...patch }); return { ok, b }; };
    // wavesDone 99 → begrenzt auf 5 (won)
    let r = load({ mission: { wavesDone: 99, phase: 'calm', calmLeft: 10, heartHp: 800 } });
    expect(r.ok).toBe(true);
    expect(r.b.mission.wavesDone).toBe(TUNING.waves.list.length);
    expect(r.b.mission.phase).toBe('won');
    // heartHp −5 → voll und Ruhe
    r = load({ mission: { wavesDone: 2, phase: 'calm', calmLeft: 10, heartHp: -5 } });
    expect(r.b.heartHp).toBe(TUNING.heart.hp);
    expect(r.b.mission.phase).toBe('calm');
    // phase 'attack' ohne Checkpoint → calm
    r = load({ mission: { wavesDone: 1, phase: 'attack', calmLeft: 5, heartHp: 600 } });
    expect(r.b.mission.phase).toBe('calm');
    expect(r.b.mission.wavesDone).toBe(1);
    // calmLeft riesig → begrenzt
    r = load({ mission: { wavesDone: 1, phase: 'calm', calmLeft: 1e9, heartHp: 600 } });
    expect(r.b.mission.timer).toBeLessThanOrEqual(TUNING.waves.calmFirst);
    // Unsinn-Typen
    r = load({ mission: 'kaputt' });
    expect(r.ok).toBe(false);
    r = load({ turretAuto: { 0: 'ja', 1: false }, glider: { state: 'flying', hp: 1e9 } });
    expect(r.ok).toBe(true);
    expect(r.b.sockets[0].auto).toBe(true);
    expect(r.b.sockets[1].auto).toBe(false);
    expect(r.b.glider.state).toBe('docked');
    expect(r.b.glider.hp).toBe(TUNING.glider.hp);
    // verschachtelter Checkpoint: innerer wird ignoriert, äußerer (gültig) geladen
    const cpSim = mkSim();
    cpSim.mission.wavesDone = 2; cpSim.mission.phase = 'warning'; cpSim.mission.timer = 15;
    const cp = JSON.parse(JSON.stringify(snapshot(cpSim, 1)));
    cp.checkpoint = { ...cp, mission: { ...cp.mission, wavesDone: 4 } };
    r = load({ checkpoint: cp });
    expect(r.ok).toBe(true);
    expect(r.b.mission.phase).toBe('warning');
    expect(r.b.mission.wavesDone).toBe(2);
    expect((r.b.checkpoint as Record<string, unknown>).checkpoint).toBeNull();
    // ungültiger Checkpoint (Phase calm) → verworfen, Stand selbst geladen
    r = load({ checkpoint: { ...cp, mission: { ...cp.mission, phase: 'calm' } } });
    expect(r.ok).toBe(true);
    expect(r.b.mission.phase).toBe('calm');
    expect(r.b.checkpoint).toBeNull();
  });

  it('C56: Stand mit Checkpoint lädt den Checkpoint (Sockel, Energie, Gürtel)', () => {
    const a = mkSim();
    a.mission.wavesDone = 2; a.mission.phase = 'warning'; a.mission.timer = 15;
    a.setEnergy(42);
    a.checkpoint = snapshot(a, 1) as unknown as Record<string, unknown>;
    // danach verändert (Angriff läuft)
    a.mission.phase = 'attack';
    a.build(5, 'windmill', 'crystal', { instant: true, free: true });
    a.setEnergy(90);
    const st = memStore();
    saveTo(st, a, 2);
    const b = mkSim();
    expect(loadFrom(st, b)).toBe('loaded');
    expect(b.mission.phase).toBe('warning');
    expect(b.mission.wavesDone).toBe(2);
    expect(b.sockets[5].state).toBe('empty');
    expect(b.stored).toBeCloseTo(42, 6);
    expect(b.checkpoint).not.toBeNull();
  });
});

describe('M3 Herzstein', () => {
  it('C2: Rissstufen und Prozentanzeige', () => {
    expect(crackStage(1)).toBe(0);
    expect(crackStage(500 / 800)).toBe(1);
    expect(crackStage(250 / 800)).toBe(2);
    expect(crackStage(100 / 800)).toBe(3);
    expect(heartPercent(500)).toBe('63 %');
    expect(heartPercent(250)).toBe('31 %');
    expect(heartPercent(100)).toBe('13 %');
    expect(mss(72)).toBe('1:12');
    expect(mss(150)).toBe('2:30');
    expect(mss(8.2)).toBe('0:09');
  });

  it('C3: Reparatur 400 → 800 in 16 s für 20 E (mit Bauten gleichrangig)', () => {
    const sim = mkSim();
    sim.heartHp = 400;
    sim.setEnergy(100);
    expect(sim.heartRepairCost()).toBeCloseTo(20, 6);
    expect(sim.repairHeart()).toBe(true);
    const h = TUNING.physics.fixedStep;
    let t = 0;
    const e0 = sim.stored;
    let income = 0;
    while (sim.heartHp < TUNING.heart.hp && t < 30) {
      const before = sim.stored;
      sim.beginStep(h);
      income += sim.stored - before;
      sim.endStep(h);
      t += h;
    }
    expect(Math.abs(t - 16)).toBeLessThanOrEqual(h + 1e-9);
    expect(e0 + income - sim.stored).toBeCloseTo(20, 1);
    expect(sim.heartRepairing).toBe(false);
  });

  it('Herzstein-Menü: Zeilen und Kopf', () => {
    const sim = mkSim();
    expect(heartMenuRows(sim).map((r) => [r.id, r.enabled])).toEqual([['repair', false], ['close', true]]);
    sim.heartHp = 512;
    const rows = heartMenuRows(sim);
    expect(rows[0].enabled).toBe(true);
    expect(rows[0].sub).toBe('≈ 14 E');
    const head = heartMenuHeader(512, 3, 5);
    expect(head.title).toBe('Herzstein');
    expect(head.sub).toBe('HP 512 / 800 · Welle 3/5');
  });

  it('C27: Turm-Menü mit Automatik-Zeile', () => {
    const sim = mkSim();
    expect(menuRows(sim.sockets[0], sim, false).map((r) => r.id)).toEqual(['enter', 'auto', 'repair', 'demolish', 'close']);
    expect(sim.setTurretAuto(0, false)).toBe(true);
    expect(menuRows(sim.sockets[0], sim, false)[1].label).toBe('Automatik aus');
    expect(sim.setTurretAuto(2, false)).toBe(false); // leerer Sockel
  });
});

describe('M3 Automatik-Zielwahl (C23, C25)', () => {
  const los = () => true;
  it('Reichweite 75 m und Neigungsbereich', () => {
    const list = [{ alive: true, id: 1, type: 'swarmer' as const, x: 74, y: 0, z: 0 }];
    expect(autoTarget(0, 0, 0, list, 0, 0, los)).toBe(1);
    list[0].x = 76;
    expect(autoTarget(0, 0, 0, list, 0, 0, los)).toBe(-1);
    // zu steil (> 55°) oder zu tief (< −25°)
    expect(autoTarget(0, 0, 0, [{ alive: true, id: 2, type: 'swarmer', x: 10, y: 20, z: 0 }], 0, 0, los)).toBe(-1);
    expect(autoTarget(0, 0, 0, [{ alive: true, id: 3, type: 'swarmer', x: 10, y: -6, z: 0 }], 0, 0, los)).toBe(-1);
  });

  it('C25: Vorrang Bomber ≤ 45 m vom Herz, sonst der nächste; Sichtlinie', () => {
    const sw = { alive: true, id: 1, type: 'swarmer' as const, x: 30, y: 5, z: 0 };
    const bo = { alive: true, id: 2, type: 'bomber' as const, x: -20, y: 20, z: 34 };
    // Turm bei (0,0,0)-Drehpunkt, Herz bei (−20, 0): Bomber 34 m vom Herz
    expect(autoTarget(0, 0, 0, [sw, bo], -20, 0, los)).toBe(2);
    // Herz weit weg → nächster (Schwärmer 30 m vs. Bomber ≈ 44 m)
    expect(autoTarget(0, 0, 0, [sw, bo], 200, 0, los)).toBe(1);
    // verdeckte Sicht → kein Ziel (ein Strahl je Wahl)
    let calls = 0;
    expect(autoTarget(0, 0, 0, [sw, bo], 200, 0, () => { calls++; return false; })).toBe(-1);
    expect(calls).toBe(1);
  });

  it('Streuung bleibt im Kegel, Zielwinkel und Fehler', () => {
    const rng = new Rng(3);
    const max = TUNING.combat.autoTurret.spreadDeg;
    for (let i = 0; i < 500; i++) {
      const d = { x: 0.3, y: 0.2, z: -0.93 };
      const l = Math.hypot(d.x, d.y, d.z); d.x /= l; d.y /= l; d.z /= l;
      const o = { ...d };
      spreadDir(d, max, () => rng.next());
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9);
      const ang = Math.acos(Math.min(1, d.x * o.x + d.y * o.y + d.z * o.z)) / DEG;
      expect(ang).toBeLessThanOrEqual(max + 1e-6);
    }
    const s = createTurretState(0);
    const [x, y, z] = dirFromAngles(1.2, 0.3);
    const a = anglesFromDir(x, y, z);
    expect(a.yaw).toBeCloseTo(1.2, 9);
    expect(a.pitch).toBeCloseTo(0.3, 9);
    setAimAngles(s, a.yaw + Math.PI * 4, a.pitch);
    expect(s.aimYaw).toBeCloseTo(1.2, 9); // kürzester Weg
    expect(aimError(s, x, y, z)).toBeGreaterThan(0);
  });
});
