/**
 * M9 Stufe 1 – Messplan (docs/specs/M9-glutriff.md 20): V2 Gleiter in der Riffsäule (Kreisen, Durchflug), V21 Steigfund-Bergung
 * (Gleiter-Bot fliegt in die Säule gegen waagrechten Anflug ohne Säule). Gleiche Logik wie das Spiel: GliderSim, Ember, UpdraftState.
 */
import { expect, it } from 'vitest';
import { TUNING, type DriveStage, type LegId, type NodeId } from '../../src/config/tuning';
import { BaseSim } from '../../src/systems/base';
import { Ember } from '../../src/systems/ember';
import { GliderSim, yawToward, type CastHit, type GliderWorld, type PadGeo } from '../../src/systems/glider';
import { UpdraftState, updraftPart, updraftTopTime } from '../../src/systems/travelEvents';
import { emberPlan, Voyage } from '../../src/systems/voyage';

const H = 1 / 60;
const GL = TUNING.glider, E = TUNING.ember;
const AIR: GliderWorld = { heartBase: 0, groundAt: () => null, onHome: () => false, cast: (_x, _y, _z, _dx, _dy, _dz, _r, _o: CastHit) => false };
const PAD: PadGeo = { fx: 27, fz: 0, deckY: 0.25, ux: 1, uz: 0, length: GL.padLength };
const f = (v: number, d = 1) => v.toFixed(d);

function flyer(x: number, y: number, z: number, yaw: number, speed: number) {
  const sim = new BaseSim();
  const g = new GliderSim(() => sim.glider, PAD, AIR);
  g.board(); g.state = 'flying';
  Object.assign(g.f, { x, y, z, yaw, pitch: 0, bank: 0, speed, targetSpeed: speed });
  Object.assign(g.input, { steerX: 0, steerY: 0, throttle: 0, boost: false, brake: false, fire: false });
  return g;
}
const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/** Steuerung: Gier auf yawGoal (Kurvenlage), Nicken auf pitchGoal (rad) */
function steer(g: GliderSim, yawGoal: number, pitchGoal: number, brake: boolean) {
  const e = wrap(g.f.yaw - yawGoal); // yaw nimmt bei positiver Lage ab ⇒ steerX = +e
  g.input.steerX = clamp1(e * 2.5);
  g.input.steerY = clamp1((g.f.pitch - pitchGoal) * (GL.invertPitch ? 3 : -3));
  g.input.brake = brake;
}

/** Ember am Wegpunkt I (Ruhe, Stufe 1) */
function emberAtI() {
  const em = new Ember(), v = new Voyage();
  v.node = 'I';
  em.step(H, v, { fighting: false });
  return em;
}

it('M9 V2: Gleiter in der Riffsäule – Kreisen mit Mindesttempo 5–9 m/s, Durchflug 24 m/s 10–16 m, nie über boundsMaxY', () => {
  const em = emberAtI();
  const c = em.columns.find((q) => q.on && q.kind === 'riff')!;
  // Kreisen: Bahn um die Säulenmitte (Kurvenradius bei 14 m/s und voller Lage ≈ 11,5 m), Mindesttempo
  const rates: number[] = [];
  for (const R0 of [6, 10, 14]) {
    const g = flyer(c.x + R0, 0, c.z, 0, GL.speedMin);
    let y0 = 0, maxY = -1e9;
    for (let i = 0; i < 40 * 60; i++) {
      const dx = g.f.x - c.x, dz = g.f.z - c.z, r = Math.hypot(dx, dz) || 1;
      // Tangente (gegen den Uhrzeiger) mit Korrektur auf Radius 10 m
      const k = (10 - r) / 10;
      const tx = -dz / r + k * dx / r, tz = dx / r + k * dz / r;
      steer(g, yawToward(tx, tz), 0, true);
      g.liftTarget = em.gliderLift(g.f.x, g.f.y, g.f.z);
      g.step(H);
      if (i === 10 * 60) y0 = g.f.y;
      maxY = Math.max(maxY, g.f.y);
      if (i === 20 * 60 - 1) rates.push((g.f.y - y0) / 10);
    }
    expect(maxY).toBeLessThanOrEqual(GL.boundsMaxY);
    console.log(`[M9 V2] Kreisen Start r ${R0} m: Steigen Ø ${f(rates[rates.length - 1], 2)} m/s (10–20 s) · Gipfel nach 40 s ${f(maxY)} m (Säulenoberkante ${c.top}, boundsMaxY ${GL.boundsMaxY})`);
  }
  for (const r of rates) { expect(r).toBeGreaterThanOrEqual(5); expect(r).toBeLessThanOrEqual(9); }
  // Durchflug geradeaus 24 m/s durch den Kern: Höhengewinn gegen den gleichen Flug ohne Säule
  const gains: number[] = [];
  for (const lat of [0, 6, 10]) {
    const a = flyer(c.x - 60, 20, c.z + lat, yawToward(1, 0), GL.speedCruise), b = flyer(c.x - 60, 20, c.z + lat, yawToward(1, 0), GL.speedCruise);
    for (let i = 0; i < 6 * 60; i++) {
      a.liftTarget = em.gliderLift(a.f.x, a.f.y, a.f.z);
      a.step(H); b.step(H);
    }
    gains.push(a.f.y - b.f.y);
  }
  console.log(`[M9 V2] Durchflug 24 m/s (seitlich 0/6/10 m): Höhengewinn ${gains.map((q) => f(q)).join(' / ')} m (Ziel 10–16 m durch den Kern) ${gains[0] >= 10 && gains[0] <= 16 ? '✓' : '✗'}`);
  expect(gains[0]).toBeGreaterThanOrEqual(10);
  expect(gains[0]).toBeLessThanOrEqual(16);
});

/** Steigfund auf H–I: Bergung mit Bot. mode 'column' = fliegt in die Säule und steigt mit; 'level' = waagrechter Anflug ohne Säule */
function recover(seed: number, stage: DriveStage, mode: 'column' | 'level'): { ok: boolean; t: number } {
  const leg: LegId = 'H-I', L = TUNING.travel.legs.find((q) => q.id === leg)!;
  const ev = emberPlan(seed)[leg]!;
  const startDist = ev.at * L.length;
  const part = updraftPart(ev.seed, true, startDist, true);
  const u = new UpdraftState();
  u.setup(ev.seed, part, [], [], []);
  const em = new Ember();
  const ctx = { fighting: false, extra: { on: true, x: 0, z: 0 } };
  const speed = TUNING.travel.drive[stage].speed;
  let dist = startDist;
  const trip = { leg, dir: 1 as const, from: 'H' as NodeId, to: 'I' as NodeId, dist, away: dist };
  const v = { node: 'H' as NodeId, trip, remaining: () => L.length - trip.dist };
  // Reaktion: Toast lesen, zum Steg, Start (launchTime) – dann fliegt der Gleiter vom Stegende ab
  const react = 4 + GL.launchTime;
  let g: GliderSim | null = null;
  const top = updraftTopTime();
  const startY = PAD.deckY + 1;
  for (let t = 0; t < top; t += H) {
    dist = Math.min(L.length, dist + speed * H);
    trip.dist = dist; trip.away = dist;
    u.step(H, dist, L.heading, t, 0);
    ctx.extra.x = u.col.x; ctx.extra.z = u.col.z;
    em.step(H, v, ctx);
    if (!g && t >= react) g = flyer(PAD.fx + PAD.length, startY, 0, yawToward(1, 0), GL.speedCruise);
    if (!g) continue;
    const q = u.pos, dx = q.x - g.f.x, dz = q.z - g.f.z, hd = Math.hypot(dx, dz);
    if (mode === 'level') {
      steer(g, yawToward(dx, dz), 0, false);
      g.liftTarget = 0;
    } else {
      const cx = g.f.x - u.col.x, cz = g.f.z - u.col.z, r = Math.hypot(cx, cz) || 1;
      const below = q.y - g.f.y;
      if (below > 6 && r < 20) {
        // in der Säule kreisen und steigen
        const k = (10 - r) / 10;
        steer(g, yawToward(-cz / r + k * cx / r, cx / r + k * cz / r), 0, true);
      } else {
        // auf das Bündel zu (Nicken auf die Höhe, Auftrieb mitgedacht)
        const pg = Math.atan2(q.y - g.f.y - g.liftV * 0.6, Math.max(hd, 4));
        steer(g, yawToward(dx, dz), Math.max(-0.7, Math.min(0.7, pg)), hd < 30);
      }
      g.liftTarget = em.gliderLift(g.f.x, g.f.y, g.f.z);
    }
    g.step(H);
    // Flugraum: außerhalb boundsRadius dreht der Warnwind zurück – dort gilt die Bergung als verpasst
    if (Math.hypot(g.f.x, g.f.z) > GL.boundsRadius) return { ok: false, t };
    if (u.snag(g.f.x, g.f.y, g.f.z, 0)) return { ok: true, t };
    if (mode === 'level' && hd < 1 && Math.abs(q.y - g.f.y) > GL.snag.radius) return { ok: false, t }; // einziger Überflug verpasst
  }
  return { ok: false, t: top };
}

it('M9 V21: Steigfund – Gleiter-Bot in der Säule gegen waagrechten Anflug ohne Säule (Seeds 1–10)', () => {
  const res: Record<string, number> = {};
  for (const stage of ['drift', 'cruise', 'full'] as DriveStage[]) {
    for (const mode of ['column', 'level'] as const) {
      const rs = Array.from({ length: 10 }, (_, i) => recover(i + 1, stage, mode));
      const n = rs.filter((q) => q.ok).length;
      res[`${stage}:${mode}`] = n;
      const ts = rs.filter((q) => q.ok).map((q) => q.t);
      console.log(`[M9 V21] ${TUNING.travel.drive.names[stage]} · ${mode === 'column' ? 'Bot in der Säule' : 'waagrecht ohne Säule'}: geborgen ${n}/10${ts.length ? ` · Zeit Ø ${f(ts.reduce((a, b) => a + b, 0) / ts.length)} s` : ''}`);
    }
  }
  const ok = res['drift:column'] === 10 && res['cruise:column'] === 10 && res['full:column'] >= 6 && Math.max(res['drift:level'], res['cruise:level'], res['full:level']) <= 3;
  console.log(`[M9 V21] Ziel: Treiben/Fahrt 10/10, Volle Fahrt ≥ 6/10, waagrecht ≤ 3/10 ${ok ? '✓' : '✗'}`);
  expect(res['drift:column']).toBe(10);
  expect(res['cruise:column']).toBe(10);
  expect(res['full:column']).toBeGreaterThanOrEqual(6);
  expect(Math.max(res['drift:level'], res['cruise:level'], res['full:level'])).toBeLessThanOrEqual(3);
});
