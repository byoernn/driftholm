import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { applySave, loadFrom, saveTo, serialize, type KeyValueStore } from '../../src/systems/save';
import { canPickup, edgeGap, neighborPlacement, pushOut, socketReach } from '../../src/systems/geometry';
import { MenuState, menuRadii, segmentAt, segmentCenter, shortestSegmentEdge, slotInfo, slotOfType, DEMOLISH_SLOT, GLUT_CONFIRM_TIME } from '../../src/systems/radialMenu';
import { InteractHold, usesHold } from '../../src/systems/interact';

const H = TUNING.physics.fixedStep;

class MemStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

describe('Spielstand (B33 Logik)', () => {
  it('Rundreise: Sockel, Inventar, gesammelt, Energie, Rückkehr-Timer', () => {
    const sim = new BaseSim();
    sim.collect('H1', 'generator', 'crystal');
    sim.build(2, 'windmill', 'crystal');
    for (let i = 0; i < 120; i++) sim.step(H);
    sim.build(3, 'generator', 'crystal', { instant: true });
    sim.damage(0, 1000);
    const store = new MemStore();
    saveTo(store, sim, 1);
    const back = new BaseSim();
    expect(loadFrom(store, back)).toBe('loaded');
    expect(back.sockets.map((s) => [s.state, s.type, s.variant])).toEqual(sim.sockets.map((s) => [s.state, s.type, s.variant]));
    expect(back.sockets[2].progress).toBeCloseTo(sim.sockets[2].progress, 9);
    expect(back.sockets[2].drawn).toBeCloseTo(sim.sockets[2].drawn, 9);
    expect(back.inventory).toEqual(sim.inventory);
    expect([...back.collected]).toEqual(['H1']);
    expect(back.stored).toBeCloseTo(sim.stored, 9);
    expect(back.crystalReturns).toEqual(sim.crystalReturns);
    expect(back.capacity).toBe(200);
  });
  it('Abriss im Gange wird beim Laden abgeschlossen (inkl. Umbau-Folgebau)', () => {
    const sim = new BaseSim();
    sim.build(0, 'windmill', 'crystal');
    const back = new BaseSim();
    expect(applySave(back, JSON.parse(JSON.stringify(serialize(sim, 0))))).toBe(true);
    expect(back.sockets[0]).toMatchObject({ state: 'building', type: 'windmill' });
    expect(back.count('turret:crystal')).toBe(1);
  });
  it('kaputtes JSON oder andere Version → frischer Start mit Warnung', () => {
    for (const text of ['{kaputt', JSON.stringify({ version: 99 }), JSON.stringify({ version: 1, sockets: 'x' })]) {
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
  it('Sockel-Reichweite ≤ 4,0 m Mitte–Mitte und ≤ 2,5 m Höhe (B17)', () => {
    expect(socketReach(3.95, 0, 0, 0, 0, 0)).toBeGreaterThanOrEqual(0);
    expect(socketReach(4.05, 0, 0, 0, 0, 0)).toBe(-1);
    expect(socketReach(1, 2.6, 0, 0, 0, 0)).toBe(-1);
    expect(socketReach(1, 2.4, 0, 0, 0, 0)).toBeGreaterThanOrEqual(0);
  });
  it('pushOut schiebt radial hinter den Rand (B31)', () => {
    const p = pushOut(10.2, 0, 10, 0, 1.8, 0.5)!;
    expect(Math.hypot(p.x - 10, p.z)).toBeCloseTo(2.3, 9);
    expect(p.x).toBeGreaterThan(10);
    expect(pushOut(13, 0, 10, 0, 1.8, 0.5)).toBeNull();
    const c = pushOut(10, 0, 10, 0, 1.8, 0.5)!;
    expect(Math.hypot(c.x - 10, c.z)).toBeCloseTo(2.3, 9);
  });
  it('Nachbarinsel: Kante-zu-Kante-Abstand = gap (B14 Logik)', () => {
    const home = (a: number) => 25 + 3 * Math.sin(3 * a), nb = (a: number) => 10 + Math.cos(a);
    const p = neighborPlacement(home, nb, TUNING.neighborIsland.angleDeg, TUNING.neighborIsland.edgeGap);
    expect(edgeGap(p.x, p.z, home, nb)).toBeCloseTo(TUNING.neighborIsland.edgeGap, 9);
    expect(Math.atan2(p.z, p.x) * 180 / Math.PI).toBeCloseTo(TUNING.neighborIsland.angleDeg, 6);
  });
  it('B13: Aufsammeln bei 1,2 m ja, 1,4 m nein; vertikal 2,0 m', () => {
    expect(canPickup(1.2, 0, 0, 0, 0, 0)).toBe(true);
    expect(canPickup(1.4, 0, 0, 0, 0, 0)).toBe(false);
    expect(canPickup(0, 2.0, 0, 0, 0, 0)).toBe(true);
    expect(canPickup(0, 2.1, 0, 0, 0, 0)).toBe(false);
  });
});

describe('Radialmenü (B19–B23, B25)', () => {
  it('Segmente: oben 0, im Uhrzeigersinn', () => {
    expect(segmentAt(0, -100)).toBe(0);
    expect(segmentAt(87, -50)).toBe(1);
    expect(segmentAt(87, 50)).toBe(2);
    expect(segmentAt(0, 100)).toBe(3);
    expect(segmentAt(-87, 50)).toBe(4);
    expect(segmentAt(-87, -50)).toBe(5);
    for (let s = 0; s < 6; s++) { const c = segmentCenter(s, { inner: 40, outer: 100 }); expect(segmentAt(c.x, c.y)).toBe(s); }
  });
  it('B19: Maus-Cursor mit Totzone 30 px', () => {
    const m = new MenuState();
    m.openAt(2, false);
    m.mouse(0, -100, 170); expect(m.hovered).toBe(0);
    m.openAt(2, false);
    m.mouse(87, -50, 170); expect(m.hovered).toBe(1);
    m.openAt(2, false);
    m.mouse(20, 0, 170); expect(m.hovered).toBe(-1);
    // Begrenzung auf Außenradius
    m.mouse(5000, 0, 170);
    expect(Math.hypot(m.cursorX, m.cursorY)).toBeCloseTo(170, 6);
  });
  it('B20: Stick ab 0,5; darunter bleibt die Markierung', () => {
    const m = new MenuState();
    m.openAt(2, false);
    const a = 60 * Math.PI / 180;
    m.stick(0.6 * Math.sin(a), -0.6 * Math.cos(a)); expect(m.hovered).toBe(1);
    m.stick(0.4, 0); expect(m.hovered).toBe(1);
    m.stick(0, 0); expect(m.hovered).toBe(1);
  });
  it('B21: kürzeste Segmentkante ≥ 64 px bei 640×360 (Touch); Desktop-Formel', () => {
    const r = menuRadii(640, 360, true);
    expect(shortestSegmentEdge(r)).toBeGreaterThanOrEqual(TUNING.build.menu.minTouchTargetPx);
    expect(r.outer * 2).toBeLessThanOrEqual(360);
    expect(menuRadii(1280, 720, false).outer).toBe(170);
    expect(menuRadii(300, 300, false).outer).toBe(110);
    expect(menuRadii(1280, 720, false).inner).toBeCloseTo(68, 6);
  });
  it('B22: ohne Relikt ausgegraut mit Grund; Bestätigen → deny', () => {
    const sim = new BaseSim();
    const m = new MenuState();
    m.openAt(2, false);
    m.pick(slotOfType('generator'));
    const info = slotInfo(m.hovered, sim.sockets[2], sim, m.preferred);
    expect(info.enabled).toBe(false);
    expect(info.reason).toMatch(/Kein Relikt/);
    expect(m.confirm(info).kind).toBe('deny');
    expect(m.denySlot).toBe(slotOfType('generator'));
    // Abriss am leeren Sockel ausgegraut
    expect(slotInfo(DEMOLISH_SLOT, sim.sockets[2], sim, 'crystal').enabled).toBe(false);
    // Turm am Turm: steht schon hier
    sim.addRelic('turret:crystal', 1);
    expect(slotInfo(slotOfType('turret'), sim.sockets[0], sim, 'crystal').reason).toMatch(/Steht schon hier/);
    // Energie graut nie aus
    sim.setEnergy(0);
    const w = slotInfo(slotOfType('windmill'), sim.sockets[2], sim, 'crystal');
    expect(w.enabled).toBe(true);
    expect(w.lowEnergy).toBe(true);
  });
  it('B23: Variante – Standard Kristall, Wechsel nur mit beiden', () => {
    const sim = new BaseSim();
    const m = new MenuState();
    m.openAt(2, false);
    m.pick(slotOfType('windmill'));
    expect(m.shownVariant(sim)).toBe('crystal');
    expect(m.toggleVariant(sim)).toBe(false);
    sim.addRelic('windmill:glut', 1);
    expect(m.toggleVariant(sim)).toBe(true);
    expect(m.shownVariant(sim)).toBe('glut');
    const act = m.confirm(slotInfo(m.hovered, sim.sockets[2], sim, m.preferred));
    expect(act).toEqual({ kind: 'build', type: 'windmill', variant: 'glut' });
    // nur Glut vorhanden → Glut ist Standard
    const sim2 = new BaseSim();
    sim2.addRelic('windmill:crystal', -1); sim2.addRelic('windmill:glut', 1);
    expect(slotInfo(slotOfType('windmill'), sim2.sockets[2], sim2, 'crystal').variant).toBe('glut');
  });
  it('B25: Glut-Abriss braucht zweite Bestätigung innerhalb 3 s', () => {
    const sim = new BaseSim();
    sim.addRelic('windmill:glut', 1);
    sim.build(2, 'windmill', 'glut', { instant: true });
    const m = new MenuState();
    m.openAt(2, false);
    m.pick(DEMOLISH_SLOT);
    const info = () => slotInfo(m.hovered, sim.sockets[2], sim, m.preferred);
    expect(m.confirm(info()).kind).toBe('armGlut');
    expect(m.confirm(info()).kind).toBe('demolish');
    expect(m.confirm(info()).kind).toBe('armGlut');
    for (let t = 0; t < GLUT_CONFIRM_TIME + 0.05; t += H) m.update(H);
    expect(m.confirmSlot).toBe(-1);
    expect(m.confirm(info()).kind).toBe('armGlut');
  });
  it('Baustelle: Segment 3 = Bau abbrechen, Bau-Segmente gesperrt', () => {
    const sim = new BaseSim();
    sim.build(2, 'windmill', 'crystal');
    expect(slotInfo(DEMOLISH_SLOT, sim.sockets[2], sim, 'crystal')).toMatchObject({ enabled: true, title: 'Bau abbrechen' });
    sim.addRelic('turret:crystal', 1);
    expect(slotInfo(slotOfType('turret'), sim.sockets[2], sim, 'crystal').enabled).toBe(false);
  });
  it('Öffnen-Animation 0,12 s', () => {
    const m = new MenuState();
    m.openAt(2, false);
    let n = 0; while (m.anim < 1 && n < 100) { m.update(H); n++; }
    expect(Math.abs(n * H - TUNING.build.menu.openTime)).toBeLessThanOrEqual(H);
  });
});

describe('E am Sockel (B16 Logik)', () => {
  it('Tippen → use beim Loslassen; Halten → Menü nach 0,35 s', () => {
    const sim = new BaseSim();
    expect(usesHold(sim.sockets[0])).toBe(true);
    expect(usesHold(sim.sockets[2])).toBe(false);
    const h = new InteractHold();
    h.press(0);
    for (let i = 0; i < 4; i++) expect(h.frame(true, false, H)).toBe('none');
    expect(h.frame(false, true, H)).toBe('use');
    h.press(0);
    let frames = 0, r = 'none';
    while (r === 'none' && frames < 100) { r = h.frame(true, false, H); frames++; }
    expect(r).toBe('openMenu');
    expect(Math.abs((frames - 1) * H - TUNING.build.menuHoldTime)).toBeLessThanOrEqual(H);
    // Drücken und Loslassen im selben Frame (Touch) → use
    h.press(0);
    expect(h.frame(false, true, H)).toBe('use');
  });
});
