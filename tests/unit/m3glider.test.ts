import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { DEG } from '../../src/core/math';
import { BaseSim } from '../../src/systems/base';
import { forwardOf, GliderSim, newFlight, newGun, stepFlight, stepGun, type CastHit, type GliderInput, type GliderWorld, type PadGeo } from '../../src/systems/glider';

/** Flugmodell, MG, Startlauf, Kollision, Flugraum, Autopilot, Abspringen, Nachbau (docs/specs/M3-kampf.md 6, C35–C45). */
const H = 1 / 60;
const G = TUNING.glider;
const none = (): GliderInput => ({ steerX: 0, steerY: 0, throttle: 0, boost: false, brake: false, fire: false });
const steps = (s: number) => Math.round(s / H);

/** Testwelt: flache Insel (Radius 30, Boden y = 0), optional eine senkrechte Wand x = wallX (Normale −X). */
const ISLAND = 30;
function world(opts: { wallX?: number } = {}): GliderWorld {
  return {
    heartBase: 0,
    groundAt: (x, z) => (Math.hypot(x, z) <= ISLAND ? 0 : null),
    onHome: (x, z) => Math.hypot(x, z) <= ISLAND,
    cast(x, y, z, dx, dy, dz, r, out: CastHit) {
      let best = Infinity;
      // Boden (nur über der Insel)
      if (dy < 0 && y - r >= -1e-9 && y + dy - r < 0 && Math.hypot(x + dx, z + dz) <= ISLAND) {
        const t = (y - r) / -dy;
        if (t < best) { best = t; out.nx = 0; out.ny = 1; out.nz = 0; }
      }
      if (opts.wallX !== undefined && dx > 0 && x + r <= opts.wallX + 1e-9 && x + dx + r > opts.wallX) {
        const t = (opts.wallX - (x + r)) / dx;
        if (t < best) { best = t; out.nx = -1; out.ny = 0; out.nz = 0; }
      }
      if (best === Infinity) return false;
      out.toi = Math.max(0, best);
      return true;
    },
  };
}
const PAD: PadGeo = { fx: 27, fz: 0, deckY: 0.25, ux: 1, uz: 0, length: G.padLength };
function glider(w = world()) {
  const sim = new BaseSim();
  const g = new GliderSim(() => sim.glider, PAD, w);
  return { sim, g };
}
function fly(g: GliderSim, o: { x: number; y: number; z: number; yaw?: number; pitch?: number; speed?: number }) {
  g.board();
  g.state = 'flying';
  Object.assign(g.f, { x: o.x, y: o.y, z: o.z, yaw: o.yaw ?? 0, pitch: o.pitch ?? 0, bank: 0, speed: o.speed ?? G.speedCruise, targetSpeed: G.speedCruise });
}

describe('Gleiter-Flugmodell (6.2)', () => {
  it('C36: Auto-Level normal: nach 1,8 s |bank| < 3°, |pitch| < 2°; off: Nicken bleibt ± 1°', () => {
    const s = newFlight();
    s.bank = 50 * DEG; s.pitch = 30 * DEG;
    for (let i = 0; i < steps(1.8); i++) stepFlight(s, none(), H, 'normal', false);
    expect(Math.abs(s.bank)).toBeLessThan(3 * DEG);
    expect(Math.abs(s.pitch)).toBeLessThan(2 * DEG);
    const o = newFlight();
    o.bank = 50 * DEG; o.pitch = 30 * DEG;
    for (let i = 0; i < steps(1.8); i++) stepFlight(o, none(), H, 'off', false);
    expect(Math.abs(o.pitch - 30 * DEG)).toBeLessThan(1 * DEG);
    expect(Math.abs(o.bank)).toBeLessThan(50 * DEG); // geht langsam zurück
    const st = newFlight();
    st.bank = 50 * DEG; st.pitch = 30 * DEG;
    for (let i = 0; i < steps(0.75); i++) stepFlight(st, none(), H, 'strong', false);
    expect(Math.abs(st.pitch)).toBeLessThan(2 * DEG);
  });

  it('C37: 20 s Vollsteigen bei Schub −1 → nie unter 14 m/s, Nicken ≤ 70°', () => {
    const s = newFlight();
    let minV = Infinity, maxP = 0;
    for (let i = 0; i < steps(20); i++) {
      stepFlight(s, { ...none(), steerY: 1, throttle: -1 }, H, G.autoLevel, false);
      minV = Math.min(minV, s.speed); maxP = Math.max(maxP, s.pitch);
    }
    expect(minV).toBeGreaterThanOrEqual(G.speedMin);
    expect(maxP).toBeLessThanOrEqual(G.pitchMaxDeg * DEG + 1e-9);
    expect(s.speed).toBeCloseTo(G.speedMin, 6);
  });

  it('C38: Schub +1 waagerecht → 34; Boost → 46, leer nach 3 s, voll nach 1 s + 9 s', () => {
    const s = newFlight();
    for (let i = 0; i < steps(5); i++) stepFlight(s, { ...none(), throttle: 1 }, H, G.autoLevel, false);
    expect(s.speed).toBeCloseTo(G.speedMax, 1);
    let t = 0, maxV = 0;
    while (s.boost > 0 && t < 10) { stepFlight(s, { ...none(), boost: true }, H, G.autoLevel, false); t += H; maxV = Math.max(maxV, s.speed); }
    expect(t).toBeGreaterThan(2.9); expect(t).toBeLessThan(3.1);
    expect(maxV).toBeGreaterThan(G.speedBoost - 0.5); expect(maxV).toBeLessThanOrEqual(G.speedBoost + 1e-9);
    // nach dem Boost: zurück auf 34 ohne Sprung (höchstens speedFollow·h je Schritt)
    let prev = s.speed, maxDrop = 0;
    for (let i = 0; i < steps(5); i++) { stepFlight(s, none(), H, G.autoLevel, false); maxDrop = Math.max(maxDrop, prev - s.speed); prev = s.speed; }
    expect(maxDrop).toBeLessThanOrEqual(G.speedFollow * H + 1e-9);
    expect(s.speed).toBeCloseTo(G.speedMax, 1);
    // voll nach 1 s Pause + 9 s Aufladen (3 s gesamt, ab Boost-Ende gemessen)
    const e = newFlight(); e.boost = 0;
    let tf = 0;
    while (e.boost < G.boostTime - 1e-9 && tf < 20) { stepFlight(e, none(), H, G.autoLevel, false); tf += H; }
    expect(tf).toBeGreaterThan(9.9); expect(tf).toBeLessThan(10.1);
  });

  it('C39: steerX = 1 → Lage 50 ± 2°, Gierrate yawRateDeg (M10: 60) ± 3°/s (Kurve rechts = Gier nimmt ab); Nickrate 75 ± 3°/s', () => {
    const s = newFlight();
    for (let i = 0; i < steps(1.5); i++) stepFlight(s, { ...none(), steerX: 1 }, H, G.autoLevel, false);
    expect(s.bank / DEG).toBeCloseTo(50, 0);
    const y0 = s.yaw;
    stepFlight(s, { ...none(), steerX: 1 }, H, G.autoLevel, false);
    const rate = -(s.yaw - y0) / H / DEG;
    expect(rate).toBeGreaterThan(G.yawRateDeg - 3); expect(rate).toBeLessThan(G.yawRateDeg + 3);
    const p = newFlight();
    stepFlight(p, { ...none(), steerY: 1 }, H, G.autoLevel, false);
    expect(p.pitch / H / DEG).toBeCloseTo(75, 1);
    // umgekehrtes Nicken
    const q = newFlight();
    stepFlight(q, { ...none(), steerY: 1 }, H, 'normal', true);
    expect(q.pitch).toBeLessThan(0);
  });

  it('E21: Standard ist invertiert (Flugzeug-Logik) – steerY = 1 → Nickrate −75 ± 3°/s; Kurve unverändert', () => {
    expect(TUNING.glider.invertPitch).toBe(true);
    const p = newFlight();
    stepFlight(p, { ...none(), steerY: 1 }, H);
    expect(p.pitch / H / DEG).toBeCloseTo(-75, 1);
    const s = newFlight();
    for (let i = 0; i < steps(1.5); i++) stepFlight(s, { ...none(), steerX: 1 }, H);
    expect(s.bank / DEG).toBeCloseTo(50, 0);
    const y0 = s.yaw;
    stepFlight(s, { ...none(), steerX: 1 }, H);
    expect(-(s.yaw - y0) / H / DEG).toBeGreaterThan(G.yawRateDeg - 3);
  });

  it('Schwerkraft-Tausch: Sturzflug beschleunigt bis höchstens 34 m/s ohne Boost', () => {
    const s = newFlight();
    s.pitch = -60 * DEG;
    let t = 0;
    while (s.speed < G.speedMax - 1e-9 && t < 10) { stepFlight(s, none(), H, 'off', false); t += H; }
    expect(t).toBeLessThan(4);
    for (let i = 0; i < steps(3); i++) stepFlight(s, none(), H, 'off', false);
    expect(s.speed).toBeCloseTo(G.speedMax, 6);
    // steiles Steigen bremst
    const c = newFlight(); c.pitch = 70 * DEG;
    for (let i = 0; i < steps(3); i++) stepFlight(c, none(), H, 'off', false);
    expect(c.speed).toBeLessThan(G.speedCruise);
  });

  it('Bremse (Touch): Zielgeschwindigkeit 14, beim Loslassen zurück auf Reise', () => {
    const s = newFlight();
    for (let i = 0; i < steps(4); i++) stepFlight(s, { ...none(), brake: true }, H, G.autoLevel, false);
    expect(s.targetSpeed).toBe(G.speedMin);
    expect(s.speed).toBeCloseTo(G.speedMin, 3);
    stepFlight(s, none(), H, G.autoLevel, false);
    expect(s.targetSpeed).toBe(G.speedCruise);
  });

  it('Vorwärts: Gier 0 → −Z, Nicken hoch → +Y', () => {
    const o = forwardOf(0, 0, { x: 0, y: 0, z: 0 });
    expect(o.z).toBeCloseTo(-1); expect(o.x).toBeCloseTo(0);
    expect(forwardOf(0, 30 * DEG, { x: 0, y: 0, z: 0 }).y).toBeCloseTo(0.5);
  });
});

describe('Bord-MG (6.3)', () => {
  it('C41: Schussabstand 0,09 s im Mittel, überhitzt nach 40 Schuss, erholt sich unter 0,35', () => {
    const g = newGun();
    const times: number[] = [];
    let t = 0;
    while (!g.overheated && t < 10) { if (stepGun(g, H, true)) times.push(t); t += H; }
    expect(times.length).toBeGreaterThanOrEqual(39); expect(times.length).toBeLessThanOrEqual(41);
    const avg = (times[times.length - 1] - times[0]) / (times.length - 1);
    expect(avg).toBeGreaterThan(0.08); expect(avg).toBeLessThan(0.1);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeLessThanOrEqual(0.1 + 1e-9);
    // überhitzt: kein Feuer bis heat ≤ 0,35 (0,3 s Pause + 0,65/0,8 s)
    let k = 0;
    while (g.overheated && k < 600) { expect(stepGun(g, H, true)).toBe(false); k++; }
    expect(k * H).toBeGreaterThan(0.3 + 0.6); expect(k * H).toBeLessThan(0.3 + 0.9);
  });
});

describe('GliderSim: Startlauf, Kollision, Flugraum (6.1, 6.2)', () => {
  it('C35: Startlauf 1,5 s nach dem Kamerawechsel, danach 24 m/s und flying; Eingaben im Startlauf wirkungslos', () => {
    const { g } = glider();
    expect(g.state).toBe('docked');
    expect(g.board()).toBe(true);
    expect(g.board()).toBe(false);
    Object.assign(g.input, { steerX: 1, steerY: -1, throttle: 1, boost: true, fire: true });
    let n = 0;
    const events: string[] = [];
    while (g.state === 'launching' && n < 600) { g.step(H); n++; for (const e of g.events) events.push(e.kind); g.events.length = 0; }
    expect(Math.abs(n * H - (G.boardCamTime + G.launchTime))).toBeLessThanOrEqual(H + 1e-9);
    expect(g.state).toBe('flying');
    expect(g.f.speed).toBeCloseTo(G.speedCruise, 6);
    expect(g.f.pitch / DEG).toBeCloseTo(G.launchPitchDeg, 6);
    expect(g.f.bank).toBe(0);
    expect(g.gun.shots).toBe(0);
    expect(g.f.boost).toBe(G.boostTime);
    expect(events).toContain('launched');
    // hat abgehoben und liegt über dem Stegende hinaus
    expect(g.f.x).toBeGreaterThan(PAD.fx + PAD.length);
    expect(g.f.y).toBeGreaterThan(PAD.deckY + G.rideHeight);
  });

  it('C40: frontal mit 24 m/s gegen Fels → kein Durchdringen, −15 HP, weiter flying, Nase hoch', () => {
    const { g, sim } = glider(world({ wallX: 100 }));
    fly(g, { x: 60, y: 20, z: 0, yaw: -90 * DEG }); // Blick nach +X
    let minGap = Infinity, collisions = 0;
    for (let i = 0; i < steps(3); i++) {
      g.step(H);
      minGap = Math.min(minGap, 100 - g.f.x);
      collisions += g.events.filter((e) => e.kind === 'collision').length; g.events.length = 0;
    }
    expect(minGap).toBeGreaterThanOrEqual(1.0);
    expect(collisions).toBe(1);
    expect(sim.glider.hp).toBe(G.hp - G.collisionDamage);
    expect(g.state).toBe('flying');
    expect(g.f.x).toBeLessThan(99);
  });

  it('Bodenkontakt im Sturzflug: Glider bleibt über dem Boden, wird gespiegelt', () => {
    const { g } = glider();
    fly(g, { x: 0, y: 10, z: 0, pitch: -60 * DEG });
    let minY = Infinity;
    for (let i = 0; i < steps(2); i++) { g.step(H); minY = Math.min(minY, g.f.y); }
    expect(minY).toBeGreaterThanOrEqual(G.collisionRadius - 0.05);
    expect(g.f.pitch).toBeGreaterThan(0);
  });

  it('C45: bei 330 m ohne Eingabe innerhalb von 6 s zurück im Flugraum; Höhe bleibt in den harten Grenzen', () => {
    const { g } = glider();
    fly(g, { x: 330, y: 30, z: 0, yaw: -90 * DEG }); // fliegt nach außen
    let back = -1;
    for (let i = 0; i < steps(8); i++) { g.step(H); if (back < 0 && g.inBounds && i > 0) back = i * H; }
    expect(back).toBeGreaterThan(0); expect(back).toBeLessThan(6);
    const { g: up } = glider();
    fly(up, { x: 0, y: 130, z: 0, pitch: 60 * DEG });
    let maxY = -Infinity, minY = Infinity;
    for (let i = 0; i < steps(10); i++) { up.input.steerY = 1; up.step(H); maxY = Math.max(maxY, up.f.y); }
    expect(maxY).toBeLessThanOrEqual(G.boundsMaxY + 5);
    const { g: dn } = glider();
    fly(dn, { x: 200, y: -50, z: 0, pitch: -60 * DEG });
    for (let i = 0; i < steps(10); i++) { dn.input.steerY = -1; dn.step(H); minY = Math.min(minY, dn.f.y); }
    expect(minY).toBeGreaterThanOrEqual(G.boundsMinY - 5);
  });
});

describe('GliderSim: Autopilot, Abspringen, Zerstörung, Nachbau (6.4)', () => {
  it('C42: Autopilot aus 150 m landet am Steg, dann wenden und docked – Zeitgrenze für jeden Startpunkt', () => {
    const tipX = PAD.fx + PAD.length, gateX = tipX + G.autopilot.gateDistance;
    const turnR = G.speedCruise / (G.yawRateDeg * DEG);
    const starts: { x: number; z: number; yaw: number; front: boolean }[] = [
      { x: 177, z: 0, yaw: 90 * DEG, front: true }, { x: 0, z: 150, yaw: 0, front: false }, { x: -150, z: 20, yaw: 90 * DEG, front: false },
    ];
    // Ring 150 m um das Stegende, Nase zum Steg
    for (let a = 0; a < 360; a += 45) {
      const x = tipX + Math.cos(a * DEG) * 150, z = Math.sin(a * DEG) * 150;
      starts.push({ x, z, yaw: Math.atan2(-(tipX - x), -(0 - z)), front: a <= 90 || a >= 270 });
    }
    for (const start of starts) {
      const { g } = glider();
      fly(g, { x: start.x, y: 25, z: start.z, yaw: start.yaw });
      expect(g.home()).toBe(true);
      let landed = -1, docked = -1;
      for (let i = 0; i < steps(40); i++) {
        g.step(H);
        for (const e of g.events) { if (e.kind === 'landed' && landed < 0) landed = (i + 1) * H; if (e.kind === 'docked') docked = (i + 1) * H; }
        g.events.length = 0;
        if (docked > 0) break;
      }
      const msg = `Start ${JSON.stringify(start)}`;
      expect(landed, msg).toBeGreaterThan(0);
      // Spezifikation C42: vor dem Steg (Anflug ohne Umweg) ≤ 150/24 + 6 s
      if (start.front) expect(landed, msg).toBeLessThanOrEqual(150 / G.speedCruise + 6);
      // jeder Startpunkt: Weg über das Tor (Wendebogen + Strecke zum Tor + Endanflug) / 24 m/s + 7 s (Nachbesserung M3)
      const want = Math.atan2(-(gateX - start.x), -(0 - start.z));
      const turn = Math.abs((((want - start.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      const path = turnR * turn + Math.hypot(gateX - start.x, start.z) + G.autopilot.gateDistance;
      expect(landed, msg).toBeLessThanOrEqual(path / G.speedCruise + 7);
      expect(docked).toBeGreaterThan(landed);
      expect(g.state).toBe('docked');
      expect(g.f.x).toBeCloseTo(PAD.fx + G.dockOffset, 3);
      expect(g.f.yaw).toBeCloseTo(g.yawOut, 3);
    }
  });

  it('C42: Lenkeingabe 0,6 bricht den Autopiloten ab, 0,4 nicht', () => {
    const { g } = glider();
    fly(g, { x: 150, y: 25, z: 0 });
    g.home();
    g.input.steerX = 0.4; g.step(H);
    expect(g.state).toBe('autopilot');
    g.input.steerX = 0.6; g.step(H);
    expect(g.state).toBe('flying');
  });

  it('C43: Abspringen ≤ 20 m über Grund über der Insel erlaubt, bei 30 m nicht; leerer Gleiter kehrt heim', () => {
    const { g } = glider();
    fly(g, { x: 0, y: 30, z: 0 });
    expect(g.canBail()).toBe(false);
    g.f.y = 18;
    expect(g.canBail()).toBe(true);
    fly(g, { x: 60, y: 10, z: 0 });
    expect(g.canBail()).toBe(false); // nicht über der Insel
    fly(g, { x: 0, y: 18, z: 0 });
    expect(g.bail()).toBe(true);
    expect(g.state).toBe('returning');
    expect(g.pilot).toBe(false);
    g.input.steerX = 1; // ohne Pilot wirkungslos
    let docked = false;
    for (let i = 0; i < steps(40) && !docked; i++) { g.step(H); docked = g.events.some((e) => e.kind === 'docked'); g.events.length = 0; }
    expect(docked).toBe(true);
    expect(g.state).toBe('docked');
  });

  it('F1: nach einer früheren Landung abspringen → leerer Gleiter fliegt heim (nicht in der Luft „docked“)', () => {
    const { g } = glider();
    for (let round = 0; round < 2; round++) {
      fly(g, { x: 0, y: 12, z: 0 });
      expect(g.phase).toBe('approach');
      expect(g.bail()).toBe(true);
      let docked = false;
      for (let i = 0; i < 3; i++) { g.step(H); docked ||= g.events.some((e) => e.kind === 'docked'); g.events.length = 0; }
      expect(docked, `Runde ${round + 1}`).toBe(false);
      expect(g.state).toBe('returning');
      for (let i = 0; i < steps(40) && !docked; i++) { g.step(H); docked = g.events.some((e) => e.kind === 'docked'); g.events.length = 0; }
      expect(docked).toBe(true);
      expect(g.f.x).toBeCloseTo(PAD.fx + G.dockOffset, 3);
      expect(g.f.y).toBeCloseTo(PAD.deckY + G.rideHeight, 3);
    }
  });

  it('C44: HP 0 → zerstört (Ereignis mit Pilot), Nachbau 20 s und −30 E, danach docked mit vollen HP', () => {
    const { g, sim } = glider();
    fly(g, { x: 0, y: 40, z: 0 });
    g.damage(G.hp - 6);
    expect(g.state).toBe('flying');
    g.damage(6);
    expect(g.state).toBe('rebuilding');
    expect(g.events.find((e) => e.kind === 'destroyed')).toMatchObject({ pilot: true });
    expect(sim.glider).toMatchObject({ state: 'rebuilding', hp: 0, rebuildLeft: G.rebuildTime });
    expect(g.present).toBe(false);
    sim.setEnergy(100);
    sim.windOverride = 0;
    // Einnahmen herausrechnen: Grundstrom zählt mit
    const e0 = sim.stored;
    let n = 0;
    while (sim.glider.state === 'rebuilding' && n < 3000) { sim.step(H); g.step(H); n++; }
    expect(Math.abs(n * H - G.rebuildTime)).toBeLessThanOrEqual(H + 1e-9);
    const income = sim.productionRate() * n * H;
    expect(e0 + income - sim.stored).toBeCloseTo(G.rebuildCost, 1);
    expect(g.state).toBe('docked');
    expect(sim.glider.hp).toBe(G.hp);
    expect(g.board()).toBe(true);
  });

  it('Nachbau bei Energiemangel dauert länger (anteilig wie Bau)', () => {
    const { g, sim } = glider();
    g.destroy();
    sim.setEnergy(0);
    for (let i = 0; i < steps(G.rebuildTime); i++) sim.step(H);
    expect(sim.glider.state).toBe('rebuilding');
    expect(sim.glider.rebuildLeft).toBeGreaterThan(0);
  });
});
