import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { Belt } from '../../src/systems/belt';
import { applySave, loadFrom, migrateV1, saveTo, serialize, type KeyValueStore } from '../../src/systems/save';
import { canPickup, edgeGap, neighborPlacement, onHomeIsland, pushOut, socketBlockDistance, socketBlocked, socketReach } from '../../src/systems/geometry';
import { InteractHold, interactKind, usesHold } from '../../src/systems/interact';
import { BuildViewState, clockwiseOrder, cursorPick, fitView, fitViewHeight, fitViewPx, minPointGap, projectViewPx, initialSelection, projectView, socketMarks, stepSelection, stickPick, viewCameraPosition } from '../../src/systems/buildView';
import { BuildingMenuState, menuHeader, menuRows } from '../../src/systems/buildingMenu';
import { factorLabel, fixedSteps, TimeControl } from '../../src/systems/time';

const H = TUNING.physics.fixedStep;
const steps = (sim: BaseSim, seconds: number) => { const n = Math.round(seconds / H); for (let i = 0; i < n; i++) sim.step(H); return n; };

class MemStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

describe('Gürtel (B7–B9)', () => {
  it('B7: gleiche Art stapelt bis zum Stapellimit (Start 3), danach „Stapel voll“', () => {
    const b = new Belt();
    expect(b.stackLimit).toBe(TUNING.belt.stackStart);
    expect(b.slotCount).toBe(TUNING.belt.slotsStart);
    expect(b.add('windmill:crystal', 8)).toBe(2);
    expect(b.count('windmill:crystal')).toBe(3);
    expect(b.add('windmill:crystal', 1)).toBe(0);
    expect(b.canAdd('windmill:crystal')).toBe(false);
    expect(b.fullReason('windmill:crystal')).toBe('stack');
    expect(b.fullReason('turret:crystal')).toBeNull();
    expect(b.slots.filter(Boolean)).toHaveLength(1);
  });
  it('Gürtel-Fortschritt: Stapelstufen und Platzzahl als Laufzeitzustand, Überzähliges wird zurückgegeben', () => {
    const b = new Belt();
    b.add('windmill:crystal', 3);
    expect(b.setCapacity(TUNING.belt.slotsMax, TUNING.belt.stackSteps[2])).toEqual([]);
    expect(b.slotCount).toBe(8);
    expect(b.add('windmill:crystal', 10)).toBe(6);
    for (const k of ['generator:crystal', 'turret:crystal', 'pylon:crystal', 'windmill:glut', 'turret:glut', 'generator:glut', 'pylon:glut'] as const) expect(b.add(k)).toBe(1);
    expect(b.fullReason('windmill:crystal')).toBe('stack');
    // zurück auf 5 Plätze / Limit 3: 6 Windräder + 3 Arten aus Platz 6–8 fallen heraus
    const spill = b.setCapacity(5, 3);
    expect(spill.filter((k) => k === 'windmill:crystal')).toHaveLength(6);
    expect(spill).toHaveLength(9);
    expect(b.count('windmill:crystal')).toBe(3);
    // M4: Stapellimit nur noch in Stufen (3/5/9) – setBelt setzt die Kniffe; von Limit 5 zurück auf 3 fallen 2 heraus
    const sim = new BaseSim();
    sim.setBelt(5, 5);
    sim.belt.add('windmill:crystal', 4);
    expect(sim.setBelt(5, 3)).toBe(2);
    expect(sim.dropped.every((d) => sim.droppedPickable(d))).toBe(true);
  });
  it('B8: 5 Arten → 6. Art passt nicht', () => {
    const b = new Belt();
    for (const k of ['generator:crystal', 'turret:crystal', 'pylon:crystal', 'windmill:glut'] as const) expect(b.add(k)).toBe(1);
    expect(b.canAdd('turret:glut')).toBe(false);
    expect(b.add('turret:glut')).toBe(0);
    expect(b.canAdd('turret:crystal')).toBe(true);
  });
  it('B9: Plätze ortsfest, neue Art füllt die Lücke', () => {
    const b = new Belt();
    b.add('generator:crystal'); b.add('turret:crystal'); b.add('pylon:crystal');
    b.remove('generator:crystal');
    expect(b.slots[1]).toBeNull();
    expect(b.slots[2]?.key).toBe('turret:crystal');
    expect(b.slots[3]?.key).toBe('pylon:crystal');
    b.add('windmill:glut');
    expect(b.slots[1]?.key).toBe('windmill:glut');
    expect(b.nextOccupied(1, 1)).toBe(2);
    expect(b.nextOccupied(0, -1)).toBe(3);
    expect(b.totals()).toEqual({ 'windmill:crystal': 1, 'windmill:glut': 1, 'turret:crystal': 1, 'pylon:crystal': 1 });
  });
});

describe('Relikte, Ablegen, Überlauf (B4, B8, B10, B11)', () => {
  it('B4/B8: pickupAt sammelt nur bei Platz; voll → collected bleibt false, Ereignis', () => {
    const sim = new BaseSim();
    sim.spawns = [{ id: 'H1', x: 10, y: 1, z: 0, type: 'generator', variant: 'crystal' }];
    expect(sim.pickupAt(11.4, 1, 0)).toBe(0);
    expect(sim.pickupAt(11.2, 1, 0)).toBe(1);
    expect(sim.collected.has('H1')).toBe(true);
    const full = new BaseSim();
    for (const k of ['generator:glut', 'turret:crystal', 'pylon:crystal', 'windmill:glut'] as const) full.addRelic(k);
    full.spawns = [{ id: 'N2', x: 0, y: 0, z: 0, type: 'turret', variant: 'glut' }];
    expect(full.pickupAt(0, 0, 0)).toBe(0);
    expect(full.collected.has('N2')).toBe(false);
    expect(full.events.some((e) => e.kind === 'beltFull')).toBe(true);
  });
  it('B10: abgelegtes Relikt erst nach Verlassen des Radius und ≥ 1,5 s aufsammelbar', () => {
    const sim = new BaseSim();
    expect(sim.drop(0, 1, 1, 0)).toBe(true);
    expect(sim.belt.empty).toBe(true);
    expect(sim.dropped).toHaveLength(1);
    steps(sim, 2);
    expect(sim.pickupAt(1, 1, 0)).toBe(0); // nie weg gewesen
    sim.pickupAt(5, 1, 0);
    expect(sim.pickupAt(1, 1, 0)).toBe(1);
    expect(sim.count('windmill:crystal')).toBe(1);
    // weggehen, aber zu früh zurück
    sim.drop(0, 1, 1, 0);
    sim.pickupAt(5, 1, 0);
    steps(sim, 1);
    expect(sim.pickupAt(1, 1, 0)).toBe(0);
    steps(sim, 0.6);
    expect(sim.pickupAt(1, 1, 0)).toBe(1);
    expect(sim.drop(3, 0, 0, 0)).toBe(false);
  });
  it('B11: Kristall-Abriss bei vollem Gürtel → abgelegt am Sockel', () => {
    const sim = new BaseSim();
    for (const k of ['generator:glut', 'turret:glut', 'pylon:crystal', 'windmill:glut'] as const) sim.addRelic(k);
    sim.demolish(0, { instant: true });
    expect(sim.count('turret:crystal')).toBe(0);
    expect(sim.dropped).toHaveLength(1);
    const d = sim.dropped[0];
    expect(d.key).toBe('turret:crystal');
    const s = sim.sockets[0];
    expect(Math.hypot(d.x - s.x, d.z - s.z)).toBeLessThan(4);
    expect(Math.hypot(d.x, d.z)).toBeLessThan(Math.hypot(s.x, s.z));
    expect(sim.events.some((e) => e.kind === 'relicOverflow' && e.socket === 0)).toBe(true);
  });
});

describe('Reparatur (B32)', () => {
  it('Windrad 30 → 150 HP in 4,0 s, Kosten 8,0 E', () => {
    const sim = new BaseSim();
    sim.build(2, 'windmill', 'crystal', { instant: true });
    sim.damage(2, 120);
    expect(sim.sockets[2].hp).toBe(30);
    expect(sim.repairCost(2)).toBeCloseTo(8, 6);
    sim.setEnergy(100);
    sim.windOverride = 0.5;
    expect(sim.repair(2)).toBe(true);
    expect(sim.repair(2)).toBe(false);
    let n = 0, spent = 0;
    while (sim.sockets[2].repairing && n < 1000) {
      const s0 = sim.stored; sim.step(H); n++;
      spent += s0 - sim.stored + sim.income * H; // Einnahmen herausrechnen (Speicher nicht voll)
    }
    expect(sim.sockets[2].hp).toBe(150);
    expect(Math.abs(n - 4 / H)).toBeLessThanOrEqual(1);
    expect(spent).toBeCloseTo(8, 1);
    expect(sim.repair(2)).toBe(false); // voll
  });
});

describe('Spielstand v2 (B54, B55)', () => {
  it('Rundreise: Sockel, Gürtel inkl. Reihenfolge, abgelegt, gesammelt, Energie, Reparatur', () => {
    const sim = new BaseSim();
    sim.collect('H1', 'generator', 'crystal');
    sim.addRelic('pylon:crystal');
    sim.belt.remove('generator:crystal');
    sim.addRelic('turret:glut');
    sim.belt.selected = 2;
    sim.build(2, 'windmill', 'crystal');
    for (let i = 0; i < 120; i++) sim.step(H);
    sim.build(3, 'pylon', 'crystal', { instant: true });
    sim.damage(3, 50);
    sim.repair(3);
    sim.addRelic('pylon:crystal');
    sim.drop(1, 1, 2, 3);
    sim.damage(0, 1000);
    const store = new MemStore();
    saveTo(store, sim, 1);
    const back = new BaseSim();
    expect(loadFrom(store, back)).toBe('loaded');
    expect(back.sockets.map((s) => [s.state, s.type, s.variant, s.repairing])).toEqual(sim.sockets.map((s) => [s.state, s.type, s.variant, s.repairing]));
    expect(back.sockets[2].progress).toBeCloseTo(sim.sockets[2].progress, 9);
    expect(back.belt.snapshot()).toEqual(sim.belt.snapshot());
    expect(back.dropped.map((d) => [d.key, d.x, d.y, d.z])).toEqual([['turret:glut', 1, 2, 3]]);
    expect([...back.collected]).toEqual(['H1']);
    expect(back.stored).toBeCloseTo(sim.stored, 9);
    expect(back.crystalReturns).toEqual(sim.crystalReturns);
  });
  it('Abriss im Gange wird beim Laden abgeschlossen', () => {
    const sim = new BaseSim();
    sim.demolish(0);
    const back = new BaseSim();
    expect(applySave(back, JSON.parse(JSON.stringify(serialize(sim, 0))))).toBe(true);
    expect(back.sockets[0].state).toBe('empty');
    expect(back.count('turret:crystal')).toBe(1);
  });
  it('B55: Migration v1 mit 6 Arten → 5 im Gürtel, 1 abgelegt nahe Spawn', () => {
    const v1 = {
      version: 1, savedAt: 0, time: 10, energy: 50, collected: ['H1'], crystalReturns: [],
      inventory: { 'windmill:crystal': 2, 'generator:crystal': 1, 'turret:crystal': 12, 'pylon:crystal': 1, 'windmill:glut': 1, 'turret:glut': 1 },
      sockets: [{ id: 0, state: 'ready', type: 'turret', variant: 'crystal', hp: 300, next: null }, { id: 2, state: 'empty' }],
    };
    const store = new MemStore();
    store.setItem(TUNING.save.key, JSON.stringify(v1));
    const sim = new BaseSim();
    expect(loadFrom(store, sim)).toBe('migrated');
    expect(sim.belt.slots.map((s) => s && [s.key, s.n])).toEqual([
      ['windmill:crystal', 2], ['generator:crystal', 1], ['turret:crystal', 3], ['pylon:crystal', 1], ['windmill:glut', 1],
    ]);
    // Stapel über dem Start-Limit 3 (9 Türme) und die 6. Art liegen abgelegt nahe dem Spawn
    expect(sim.dropped.map((d) => d.key).sort()).toEqual([...new Array(9).fill('turret:crystal'), 'turret:glut'].sort());
    for (const d of sim.dropped) expect(Math.hypot(d.x - TUNING.player.spawnX, d.z - TUNING.player.spawnZ)).toBeCloseTo(TUNING.save.migrateDropRadius, 6);
    saveTo(store, sim, 2);
    expect(JSON.parse(store.getItem(TUNING.save.key)!).version).toBe(TUNING.save.version);
    expect(migrateV1({ version: 1, inventory: { kaputt: 1 } }, () => 0)).toBeNull();
  });
  it('kaputtes JSON oder andere Version → frischer Start mit Warnung', () => {
    for (const text of ['{kaputt', JSON.stringify({ version: 99 }), JSON.stringify({ version: 2, sockets: 'x' })]) {
      const store = new MemStore();
      store.setItem(TUNING.save.key, text);
      const sim = new BaseSim();
      sim.setEnergy(3);
      const warnings: string[] = [];
      expect(loadFrom(store, sim, (m) => warnings.push(m))).toBe('invalid');
      expect(sim.stored).toBe(TUNING.energy.startStored);
      expect(warnings).toHaveLength(1);
    }
  });
  it('kein Stand → none', () => {
    expect(loadFrom(new MemStore(), new BaseSim())).toBe('none');
  });
});

describe('Geometrie', () => {
  it('Sockel-Reichweite ≤ 4,0 m Mitte–Mitte und ≤ 2,5 m Höhe (B27)', () => {
    expect(socketReach(3.95, 0, 0, 0, 0, 0)).toBeGreaterThanOrEqual(0);
    expect(socketReach(4.05, 0, 0, 0, 0, 0)).toBe(-1);
    expect(socketReach(1, 2.6, 0, 0, 0, 0)).toBe(-1);
    expect(socketReach(1, 2.4, 0, 0, 0, 0)).toBeGreaterThanOrEqual(0);
  });
  it('pushOut schiebt radial hinter den Rand', () => {
    const p = pushOut(10.2, 0, 10, 0, 1.8, 0.5)!;
    expect(Math.hypot(p.x - 10, p.z)).toBeCloseTo(2.3, 9);
    expect(pushOut(13, 0, 10, 0, 1.8, 0.5)).toBeNull();
  });
  it('Nachbarinsel: Kante-zu-Kante-Abstand = gap (B5 Logik)', () => {
    const home = (a: number) => 25 + 3 * Math.sin(3 * a), nb = (a: number) => 10 + Math.cos(a);
    const p = neighborPlacement(home, nb, TUNING.neighborIsland.angleDeg, TUNING.neighborIsland.edgeGap);
    expect(edgeGap(p.x, p.z, home, nb)).toBeCloseTo(TUNING.neighborIsland.edgeGap, 9);
  });
  it('Aufsammeln bei 1,2 m ja, 1,4 m nein; vertikal 2,0 m', () => {
    expect(canPickup(1.2, 0, 0, 0, 0, 0)).toBe(true);
    expect(canPickup(1.4, 0, 0, 0, 0, 0)).toBe(false);
    expect(canPickup(0, 2.1, 0, 0, 0, 0)).toBe(false);
  });
  it('B16: blockiert unter Sperrabstand (M10: 2,08 m); Heimatinsel + 1 m Rand', () => {
    expect(socketBlocked(1.5, 0, 0, 0)).toBe(true);
    expect(socketBlocked(socketBlockDistance() - 0.01, 0, 0, 0)).toBe(true);
    expect(socketBlocked(socketBlockDistance() + 0.01, 0, 0, 0)).toBe(false);
    expect(socketBlocked(2.5, 0, 0, 0)).toBe(false);
    const edge = () => 20;
    expect(onHomeIsland(20.9, 0, edge)).toBe(true);
    expect(onHomeIsland(21.1, 0, edge)).toBe(false);
  });
});

describe('Bauansicht (B15–B19)', () => {
  it('B15: Markierungen Pylon und Windrad (frischer Stand)', () => {
    const sim = new BaseSim();
    const far = { x: 0, z: 0 };
    expect(socketMarks(sim, 'pylon:crystal', far)).toEqual(['occupied', 'occupied', 'unsuitable', 'free', 'unsuitable', 'unsuitable', 'free', 'unsuitable']);
    expect(socketMarks(sim, 'windmill:crystal', far)).toEqual(['occupied', 'occupied', 'free', 'free', 'free', 'free', 'free', 'free']);
    const s2 = sim.sockets[2];
    expect(socketMarks(sim, 'windmill:crystal', { x: s2.x + 1.5, z: s2.z })[2]).toBe('blocked');
    expect(socketMarks(sim, null, far)[2]).toBe('unsuitable');
  });
  it('B17: Uhrzeigersinn (Bildschirm), überspringt nicht wählbare, zyklisch', () => {
    // Bildschirm: oben (0,-1), rechts (1,0), unten (0,1), links (-1,0)
    const pts = [{ x: 0, y: -10 }, { x: 10, y: 0 }, { x: 0, y: 10 }, { x: -10, y: 0 }];
    const order = clockwiseOrder(pts, { x: 0, y: 0 }, [true, true, false, true]);
    expect(order).toEqual([0, 1, 3]);
    expect(stepSelection(0, order, 1)).toBe(1);
    expect(stepSelection(1, order, 1)).toBe(3);
    expect(stepSelection(3, order, 1)).toBe(0);
    expect(stepSelection(0, order, -1)).toBe(3);
    expect(stepSelection(2, order, 1)).toBe(0);
    expect(stepSelection(-1, [], 1)).toBe(-1);
  });
  it('Startauswahl: vorgewählt oder nächster zur Figur', () => {
    const sim = new BaseSim();
    const marks = socketMarks(sim, 'windmill:crystal', { x: 0, z: 0 });
    expect(initialSelection(sim, marks, { x: 0, z: 0 }, 4)).toBe(4);
    expect(initialSelection(sim, marks, { x: 12, z: 3 })).toBe(2);
    expect(initialSelection(sim, marks, { x: 12, z: 3 }, 0)).toBe(2);
  });
  it('B18: Cursor-Snap 90 px', () => {
    const pts = [{ x: 100, y: 100 }, { x: 400, y: 100 }];
    expect(cursorPick({ x: 160, y: 100 }, pts, [true, true])).toBe(0);
    expect(cursorPick({ x: 220, y: 100 }, pts, [true, true])).toBe(-1);
    expect(cursorPick({ x: 160, y: 100 }, pts, [false, true])).toBe(-1);
  });
  it('B19: Stick ≥ 0,55 wählt passenden Nachbarn (≤ 60°), Sperre 0,25 s', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }, { x: -100, y: -100 }];
    const sel = [true, true, true, true];
    expect(stickPick(0, 0.7, 0, pts, sel)).toBe(1);
    expect(stickPick(0, 0, 0.7, pts, sel)).toBe(2);
    expect(stickPick(0, 0.4, 0, pts, sel)).toBe(-1);
    expect(stickPick(0, 0.7 * Math.cos(1.2), 0.7 * Math.sin(1.2), [{ x: 0, y: 0 }, { x: 100, y: 0 }], [true, true])).toBe(-1);
    const v = new BuildViewState();
    v.openWith(0, 0, { x: 0, y: 0 });
    expect(v.stick(0.7, 0, pts, sel)).toBe(1);
    v.socket = 1;
    expect(v.stick(-0.7, 0, pts, sel)).toBe(-1); // gesperrt
    for (let t = 0; t < 0.25 - 1e-6; t += H) v.update(H);
    expect(v.stick(-0.7, 0, pts, sel)).toBe(-1);
    v.update(H);
    expect(v.stick(-0.7, 0, pts, sel)).toBe(0);
    v.socket = 0;
    expect(v.stick(0.1, 0, pts, sel)).toBe(-1); // unter Totzone → Sperre frei
    expect(v.stick(0.7, 0, pts, sel)).toBe(1);
  });
  it('B12/B13: Übergang 0,6 s Echtzeit; Pose 36 m, 68°; alle Sockel im Bild', () => {
    const v = new BuildViewState();
    v.openWith(0, 2, { x: 0, y: 0 });
    let n = 0; while (!v.canConfirm && n < 200) { v.update(H); n++; }
    expect(Math.abs(n * H - TUNING.build.view.transitionTime)).toBeLessThanOrEqual(H);
    const focus = { x: 0, y: 0, z: 1.5 };
    const pts = TUNING.build.sockets.map((s) => ({ x: s.x, y: 0, z: s.z }));
    for (const aspect of [16 / 9, 4 / 3]) expect(fitViewHeight(focus, 0.3, aspect, pts)).toBe(36);
    const portrait = fitViewHeight(focus, 0.3, 9 / 16, pts);
    expect(portrait).toBeGreaterThan(36);
    const cam = viewCameraPosition(focus, 0.3, portrait);
    for (const p of pts) { const q = projectView(p, cam, 0.3, TUNING.build.view.pitchDeg, TUNING.build.view.fov, 9 / 16)!; expect(Math.abs(q.x)).toBeLessThanOrEqual(1); }
    const c36 = viewCameraPosition(focus, 0, 36);
    expect(c36.y - focus.y).toBe(36);
    expect(Math.atan2(36, Math.hypot(c36.x - focus.x, c36.z - focus.z)) * 180 / Math.PI).toBeCloseTo(68, 6);
  });
  it('fitView: alle Sockel im freien Bereich (Infofeld/Gürtel frei), Höhe ≥ 36, Neigung bleibt', () => {
    const V = TUNING.build.view;
    const pts = TUNING.build.sockets.map((s) => ({ x: s.x, y: 0.5, z: s.z }));
    for (const yaw of [0, 0.7, 2, 4]) for (const [aspect, safe] of [[16 / 9, V.safeDesktop], [4 / 3, V.safeDesktop], [9 / 16, V.safeDesktop]] as const) {
      const f = fitView({ x: 3, y: 0.5, z: -2 }, yaw, aspect, pts, safe);
      expect(f.height).toBeGreaterThanOrEqual(V.height);
      expect(f.focus.y).toBe(0.5);
      const cam = viewCameraPosition(f.focus, yaw, f.height);
      for (const p of pts) {
        const q = projectView(p, cam, yaw, V.pitchDeg, V.fov, aspect)!;
        expect(q.y).toBeLessThanOrEqual(safe.top);
        expect(q.y).toBeGreaterThanOrEqual(safe.bottom);
        expect(Math.abs(q.x)).toBeLessThanOrEqual(safe.side);
      }
    }
  });
  it('B13 Touch: fitViewPx – Marker berühren keine Bedienfläche, Höhe ≤ 50 m bei 640×360 und 844×390', () => {
    const V = TUNING.build.view;
    const pts = TUNING.build.sockets.map((s) => ({ x: s.x, y: 0.5, z: s.z }));
    // Bedienflächen wie im Touch-Layout der Bauansicht (gemessen, CSS-px): oben Pause/Zeit/Energie/Infofeld/✕, unten Ablegen/Gürtel/Bauen ✓
    const layout = (W: number, H: number) => [
      { x: 14, y: 12, w: 44, h: 44 }, { x: 66, y: 12, w: 136, h: 48 }, { x: W / 2 - 104, y: 8, w: 208, h: 22 },
      { x: 210, y: 34, w: W - 286, h: 38 }, { x: W - 70, y: 58, w: 52, h: 52 },
      { x: 22, y: H - 92, w: 70, h: 70 }, { x: W / 2 - 140, y: H - 58, w: 280, h: 54 }, { x: W - 106, y: H - 106, w: 84, h: 84 },
    ];
    for (const [W, H] of [[640, 360], [844, 390]] as const) {
      const rects = layout(W, H);
      for (const yaw of [0, 0.7, 2, 4]) {
        const f = fitViewPx({ x: 0, y: 0.5, z: 1.5 }, yaw, W, H, pts, rects);
        expect(f.height).toBeLessThanOrEqual(50);
        const cam = viewCameraPosition(f.focus, yaw, f.height);
        const px = pts.map((p) => projectViewPx(p, cam, yaw, W, H)!);
        for (const q of px) {
          expect(q.x).toBeGreaterThanOrEqual(V.touchMarkerPx);
          expect(q.y).toBeLessThanOrEqual(H - V.touchMarkerPx);
          for (const r of rects) {
            const dx = Math.max(r.x - q.x, 0, q.x - r.x - r.w), dy = Math.max(r.y - q.y, 0, q.y - r.y - r.h);
            expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(V.touchMarkerPx);
          }
        }
        expect(minPointGap(px)).toBeGreaterThanOrEqual(V.touchHitPx);
      }
    }
  });
  it('Cursor bleibt im Bild', () => {
    const v = new BuildViewState();
    v.openWith(0, 2, { x: 10, y: 10 });
    expect(v.moveCursor(0, 0, 100, 100)).toBe(false);
    v.moveCursor(-50, 500, 100, 100);
    expect(v.cursor).toEqual({ x: 0, y: 100 });
    expect(v.cursorVisible).toBe(true);
  });
});

describe('Gebäudemenü (B25, B28, B30)', () => {
  it('B25: Zeilen je Gebäude', () => {
    const sim = new BaseSim();
    sim.build(2, 'windmill', 'crystal', { instant: true });
    expect(menuRows(sim.sockets[2], sim).map((r) => r.id)).toEqual(['repair', 'demolish', 'close']);
    expect(menuRows(sim.sockets[0], sim).map((r) => r.id)).toEqual(['enter', 'auto', 'repair', 'demolish', 'close']);
    sim.addRelic('pylon:crystal');
    sim.build(3, 'pylon', 'crystal', { instant: true });
    expect(menuRows(sim.sockets[3], sim).map((r) => r.id)).toEqual(['toggle', 'repair', 'demolish', 'close']);
    sim.addRelic('generator:crystal');
    sim.build(4, 'generator', 'crystal');
    expect(menuRows(sim.sockets[4], sim).map((r) => r.id)).toEqual(['cancel', 'close']);
    expect(menuHeader(sim.sockets[4], 0.7).progress).toBe(0);
    expect(menuRows(sim.sockets[2], sim)[1].sub).toBe('+10 E · Kristall zurück');
  });
  it('B28: Reparieren bei vollen HP ausgegraut → deny, wackelt', () => {
    const sim = new BaseSim();
    const m = new BuildingMenuState();
    m.openAt(0, false);
    const rows = menuRows(sim.sockets[0], sim);
    const i = rows.findIndex((r) => r.id === 'repair');
    expect(rows[i]).toMatchObject({ enabled: false, reason: 'Unbeschädigt' });
    expect(m.confirm(rows, i)).toEqual({ kind: 'deny', reason: 'Unbeschädigt' });
    expect(m.shakeRow).toBe('repair');
    sim.damage(0, 100);
    sim.repair(0);
    expect(menuRows(sim.sockets[0], sim).find((r) => r.id === 'repair')!.reason).toMatch(/Wird repariert – 67 %/);
  });
  it('B30: Glut-Abriss: zwei Bestätigungen innerhalb 3 s Echtzeit', () => {
    const sim = new BaseSim();
    sim.addRelic('windmill:glut');
    sim.build(2, 'windmill', 'glut', { instant: true });
    const rows = menuRows(sim.sockets[2], sim);
    const i = rows.findIndex((r) => r.id === 'demolish');
    expect(rows[i].sub).toMatch(/Glut geht verloren/);
    const m = new BuildingMenuState();
    m.openAt(2, false);
    expect(m.confirm(rows, i).kind).toBe('arm');
    expect(m.confirm(rows, i)).toEqual({ kind: 'exec', id: 'demolish' });
    expect(m.confirm(rows, i).kind).toBe('arm');
    for (let t = 0; t < TUNING.build.glutConfirmTime + 0.05; t += H) m.update(H);
    expect(m.glutArmed).toBe(false);
    expect(m.confirm(rows, i).kind).toBe('arm');
    m.move(1, rows.length);
    expect(m.glutArmed).toBe(false);
  });
  it('Navigation zyklisch, Stick mit Sperre, Öffnen-Animation 0,12 s', () => {
    const m = new BuildingMenuState();
    m.openAt(2, true);
    m.move(-1, 3); expect(m.hovered).toBe(2);
    m.move(1, 3); expect(m.hovered).toBe(0);
    expect(m.stick(0.7)).toBe(1);
    expect(m.stick(0.7)).toBe(0);
    expect(m.stick(0.1)).toBe(0);
    expect(m.stick(-0.7)).toBe(-1);
    m.anim = 0;
    let n = 0; while (m.anim < 1 && n < 100) { m.update(H); n++; }
    expect(Math.abs(n * H - TUNING.build.buildingMenu.openTime)).toBeLessThanOrEqual(H);
  });
});

describe('Zeitsteuerung (B43–B45, B51)', () => {
  it('B44: T/G-Logik', () => {
    const t = new TimeControl();
    t.toggleSlow(); expect(t.step).toBe('slow');
    t.toggleSlow(); expect(t.step).toBe('normal');
    t.toggleFast(); expect(t.step).toBe('fast');
    t.toggleFast(); expect(t.step).toBe('normal');
    t.toggleFast(); t.toggleSlow(); expect(t.step).toBe('slow');
    // M3: Schnell im Kampf gesperrt
    t.set('normal');
    expect(t.toggleFast(true)).toBe(false);
    expect(t.step).toBe('normal');
    t.set('fast');
    expect(t.enemiesStarted()).toBe(true);
    expect(t.step).toBe('normal');
  });
  it('B45: Rampe ≥ 95 % nach 0,36 s, kein Sprung > 50 % je Frame', () => {
    for (const target of ['slow', 'fast'] as const) {
      const t = new TimeControl();
      t.set(target);
      const diff = t.target - 1;
      let prev = t.current;
      for (let i = 0; i < Math.round(0.36 / H); i++) {
        t.update(H);
        expect(Math.abs(t.current - prev)).toBeLessThanOrEqual(Math.abs(diff) * 0.5);
        prev = t.current;
      }
      expect((t.current - 1) / diff).toBeGreaterThanOrEqual(0.95);
    }
    const t = new TimeControl();
    t.set('slow', { instant: true });
    expect(t.current).toBe(TUNING.time.slow);
  });
  it('B51: höchstens 12 Schritte je Bild, Überschuss verworfen', () => {
    const r = fixedSteps(0.1 * 3, H);
    expect(r.steps).toBe(12);
    expect(r.discarded).toBeCloseTo(0.1, 6);
    expect(r.acc).toBeLessThan(H);
    const t = new TimeControl();
    t.set('fast', { instant: true });
    for (let i = 0; i < 40; i++) t.report(0.1, 12 * H, true);
    expect(factorLabel(t.displayFactor)).toBe('2×');
    expect(factorLabel(0.3)).toBe('0,3×');
    expect(factorLabel(2.4)).toBe('2,4×');
    expect(fixedSteps(H, H).steps).toBe(1);
  });
});

describe('Zeitreserve (6.6)', () => {
  const R = TUNING.time.reserve;
  it('6 s Zeitlupe → automatisch Normal (± 1 Frame)', () => {
    const t = new TimeControl();
    expect(t.reserve).toBe(R.max);
    expect(t.set('slow')).toBe(true);
    let frames = 0;
    while (t.step === 'slow' && frames < 1000) { t.updateReserve(H); frames++; }
    expect(Math.abs(frames - Math.round(R.max / H))).toBeLessThanOrEqual(1);
    expect(t.emptied).toBe(true);
    expect(t.step).toBe('normal');
    expect(t.reserve).toBe(0);
  });
  it('Aktivieren mit 0,5 s Reserve verweigert, ab 1 s erlaubt', () => {
    const t = new TimeControl();
    t.reserve = 0.5;
    expect(t.set('slow')).toBe(false);
    expect(t.toggleSlow()).toBe(false);
    expect(t.denied).toBe(true);
    expect(t.step).toBe('normal');
    t.reserve = R.minToActivate;
    expect(t.toggleSlow()).toBe(true);
    expect(t.step).toBe('slow');
  });
  it('nach 1,5 s Verzögerung lädt 0,2 s/s; drain = false (Figur tot) verbraucht nichts', () => {
    const t = new TimeControl();
    t.set('slow');
    for (let i = 0; i < 120; i++) t.updateReserve(H);
    expect(t.reserve).toBeCloseTo(R.max - 2, 6);
    for (let i = 0; i < 60; i++) t.updateReserve(H, false);
    expect(t.reserve).toBeCloseTo(R.max - 2, 6);
    t.set('normal');
    for (let i = 0; i < Math.round(R.regenDelay / H); i++) t.updateReserve(H);
    expect(t.reserve).toBeCloseTo(R.max - 2, 6);
    for (let i = 0; i < 300; i++) t.updateReserve(H);
    expect(t.reserve).toBeCloseTo(R.max - 2 + R.regenPerSec * 5, 4);
    for (let i = 0; i < 60 * 60; i++) t.updateReserve(H);
    expect(t.reserve).toBe(R.max);
  });
  it('bei 3× kein Aufladen; Kapazität/Aufladerate als Laufzeitwerte, im Speicherstand', () => {
    const t = new TimeControl();
    t.reserve = 2;
    t.set('fast');
    for (let i = 0; i < 600; i++) t.updateReserve(H);
    expect(t.reserve).toBe(2);
    t.configureReserve(10, 0.5, true);
    expect(t.reserve).toBe(10);
    // M4 12: Kapazität/Aufladen/Gürtel sind aus den (gespeicherten) Kniffen abgeleitet
    const sim = new BaseSim();
    sim.completeKniff('reserve', 2); sim.completeKniff('regen', 1);
    sim.completeKniff('beltSlot', 2); sim.completeKniff('stack', 1);
    const sim2 = new BaseSim();
    expect(applySave(sim2, JSON.parse(JSON.stringify(serialize(sim, 1))))).toBe(true);
    expect([sim2.reserveMax, sim2.reserveRegen, sim2.belt.slotCount, sim2.belt.stackLimit]).toEqual([10, 0.3, 7, 5]);
  });
});

describe('E am Sockel (B23, B24 Logik)', () => {
  it('Tippen → use beim Loslassen; Halten → Menü nach 0,35 s', () => {
    const sim = new BaseSim();
    expect(usesHold(sim.sockets[0])).toBe(true);
    expect(interactKind(sim.sockets[0])).toBe('hold');
    expect(interactKind(sim.sockets[2])).toBe('buildView');
    sim.build(2, 'windmill', 'crystal');
    expect(interactKind(sim.sockets[2])).toBe('menu');
    sim.demolish(0);
    expect(interactKind(sim.sockets[0])).toBe('demolishing');
    const h = new InteractHold();
    h.press(0);
    for (let i = 0; i < 4; i++) expect(h.frame(true, false, H)).toBe('none');
    expect(h.frame(false, true, H)).toBe('use');
    h.press(0);
    let frames = 0, r = 'none';
    while (r === 'none' && frames < 100) { r = h.frame(true, false, H); frames++; }
    expect(r).toBe('openMenu');
    expect(Math.abs((frames - 1) * H - TUNING.build.menuHoldTime)).toBeLessThanOrEqual(H);
    h.press(0);
    expect(h.frame(false, true, H)).toBe('use');
  });
});
