import { TUNING } from '../config/tuning';
import { angleDelta, clamp } from '../core/math';
import type { Enemy, TargetGeo } from './enemies';

/**
 * M9 8.2 – Krampe (docs/specs/M9-glutriff.md): kleine Klammer aus Schieferzangen, die sich auf ein Gebäude setzt und es stilllegt. Rein
 * logisch, ohne Three.js, deterministisch (keine Zufallszüge je Schritt), keine Allokation je Schritt.
 *
 * Ablauf: Anflug in Trauben zu 3 (seitlicher Versatz quer zur Anflugrichtung, der sich vor dem Ziel schließt; leichtes Pendeln) in
 * Reiseflughöhe → ab descendAt m waagrecht Sinken aufs Dach → ≤ latchRange m am Haltepunkt: Festkrallen (die Kampf-Simulation übernimmt
 * sie als „Krallung“ und nimmt sie aus dem Gegner-Pool). Liegt das Ziel unter einer überladenen Kuppel, gleitet sie ab und sucht ein Ziel
 * außerhalb; ist keins frei bzw. sind schon maxAttached Krampen festgekrallt, kreist sie über dem Ziel und prüft alle recheck s neu.
 * Ziel nie Herzstein, nie Gleiter.
 */
export interface ClampCtx {
  /** Herzstein-Oberkante (Welt-y) – Reiseflughöhe darüber */
  heartTop: number;
  /** Ziel nach targetOrder (ohne Gebäude unter überladener Kuppel); −1 = keins */
  pickTarget(e: Enemy): number;
  targetGeo(socket: number, out: TargetGeo): boolean;
  /** Ziel liegt unter einer überladenen Kuppel (Abgleiten) */
  repels(socket: number): boolean;
  /** noch ein Platz zum Festkrallen frei (höchstens maxAttached) */
  canLatch(): boolean;
  /** festkrallen: Kampf übernimmt die Krampe (e.alive = false, ohne Abschuss) */
  latch(e: Enemy, socket: number): void;
  /** abgeglitten (Rückmeldung an der Kuppel) */
  repelled(e: Enemy, socket: number): void;
  escaped(e: Enemy): void;
}

const tg: TargetGeo = { x: 0, y: 0, z: 0, r: 0, h: 0 };
const C = () => TUNING.enemies.clamp;

/** Zustand für Debug/Darstellung: fly (Anflug/Sinken), hover (kreist über dem Ziel), leave */
export function clampPhase(e: Pick<Enemy, 'state'>): 'fly' | 'hover' | 'leave' {
  return e.state === 'leave' ? 'leave' : e.state === 'circle' ? 'hover' : 'fly';
}

/** Haltepunkt auf dem Dach eines Ziels (Collider-Oberkante, Mitte) */
export function roofPoint(g: TargetGeo, out: { x: number; y: number; z: number }) {
  out.x = g.x; out.y = g.y + g.h; out.z = g.z;
  return out;
}

/** Geschwindigkeit in Richtung (tx, ty, tz) mit höchstens `speed`, senkrecht höchstens `vMax`; Bremsen vor dem Punkt */
function steer(e: Enemy, tx: number, ty: number, tz: number, speed: number, vMax: number, h: number) {
  const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z;
  const d = Math.hypot(dx, dz);
  const v = Math.min(speed, d * 1.5);
  const want = Math.atan2(dz, dx);
  const turn = C().turnDeg * (Math.PI / 180) * h;
  if (d > 0.3) e.yaw += clamp(angleDelta(e.yaw, want), -turn * (d < 6 ? 4 : 1), turn * (d < 6 ? 4 : 1));
  e.vx = Math.cos(e.yaw) * v; e.vz = Math.sin(e.yaw) * v;
  e.vy = clamp(dy * 1.5, -vMax, vMax);
  e.x += e.vx * h; e.y += e.vy * h; e.z += e.vz * h;
  e.facingYaw = e.yaw; e.facingPitch = Math.atan2(e.vy, Math.max(1, v));
}

/** Ein Simulationsschritt einer Krampe (Anflug, Sinken, Festkrallen, Kreisen, Abflug). */
export function stepClamp(e: Enemy, h: number, ctx: ClampCtx) {
  const Q = C();
  e.st += h;
  e.weavePhase += Q.swayHz * Math.PI * 2 * h;
  if (e.state === 'leave') {
    // weg vom Herzstein, steigen; bei escapeRange entkommen
    const out = Math.atan2(e.z, e.x), r = Math.hypot(e.x, e.z) + 40;
    steer(e, Math.cos(out) * r, ctx.heartTop + Q.cruise + 10, Math.sin(out) * r, Q.speed, Q.descendRate, h);
    if (Math.hypot(e.x, e.z) >= TUNING.enemies.bomber.escapeRange) ctx.escaped(e);
    return;
  }
  // Ziel weg (zerstört) bzw. noch keins → neu wählen; keins ⇒ kreisen über dem Herzstein (nie Herzstein als Ziel)
  if (typeof e.target !== 'number' || e.target < 0 || !ctx.targetGeo(e.target, tg)) {
    e.target = ctx.pickTarget(e);
    if (e.target < 0) { tg.x = 0; tg.z = 0; tg.y = ctx.heartTop; tg.h = 0; tg.r = 0; e.state = 'circle'; }
    else ctx.targetGeo(e.target, tg);
  }
  const roofY = tg.y + tg.h;
  const rx = e.x - tg.x, rz = e.z - tg.z, rh = Math.hypot(rx, rz);
  if (e.state === 'circle') {
    // über dem Ziel kreisen (Drehsinn je Krampe), alle recheck s: Platz frei und keine überladene Kuppel ⇒ wieder anfliegen
    const a = Math.atan2(rz, rx) + e.orbitDir * (Q.speed * 0.6 / Q.hoverR) * h;
    steer(e, tg.x + Math.cos(a) * Q.hoverR, roofY + Q.hoverUp, tg.z + Math.sin(a) * Q.hoverR, Q.speed * 0.6, Q.descendRate, h);
    if (e.st >= Q.recheck) {
      e.st = 0;
      const t = typeof e.target === 'number' ? e.target : -1;
      if (t >= 0 && ctx.repels(t)) e.target = ctx.pickTarget(e);
      if (typeof e.target === 'number' && e.target >= 0 && !ctx.repels(e.target) && ctx.canLatch()) e.state = 'approach';
    }
    return;
  }
  // Anflug: Traube schließt sich vor dem Ziel (Versatz × rh / gatherDist), Pendeln quer zur Anflugrichtung
  const ux = rh > 1e-6 ? rx / rh : 1, uz = rh > 1e-6 ? rz / rh : 0;
  const k = clamp(rh / Q.gatherDist, 0, 1);
  const lat = e.lateral * k + Math.sin(e.weavePhase) * Q.sway * k;
  const px = tg.x - uz * lat, pz = tg.z + ux * lat;
  const wantY = rh > Q.descendAt ? Math.max(ctx.heartTop + Q.cruise, roofY + 2) : roofY + (Q.cruise * (rh / Q.descendAt));
  steer(e, px, wantY, pz, Q.speed, rh > Q.descendAt ? Q.descendRate * 0.5 : Q.descendRate, h);
  // Abgleiten an der überladenen Kuppel (schon im Anflug, ab repelRange)
  const t = e.target as number;
  if (rh <= Q.repelRange && ctx.repels(t)) {
    ctx.repelled(e, t);
    e.target = ctx.pickTarget(e);
    if (e.target < 0) { e.target = t; e.state = 'circle'; e.st = 0; }
    return;
  }
  const d = Math.hypot(e.x - tg.x, e.y - roofY, e.z - tg.z);
  if (d <= Q.latchRange) {
    if (!ctx.canLatch()) { e.state = 'circle'; e.st = 0; return; }
    ctx.latch(e, t);
  }
}
