import { TUNING, type AutoLevel } from '../config/tuning';
import { angleDelta, approach, clamp, DEG } from '../core/math';
import type { GliderData } from './base';
import type { GliderTarget } from './enemies';

/**
 * Gleiter (Spezifikation M3 6) – rein logisch: Arcade-Flugmodell, Startlauf, Bord-MG, Autopilot mit Landung am Steg,
 * Abspringen, Zerstörung, Flugraum. Kollision über einen übergebenen Kugel-Shape-Cast. Läuft im festen 60-Hz-Schritt
 * (Simulationszeit). Koordinaten wie Figur/Kamera: Gier 0 = Blick nach −Z, Kurve rechts = Gier nimmt ab.
 */

export type GliderState = 'docked' | 'launching' | 'flying' | 'autopilot' | 'returning' | 'destroyed' | 'rebuilding';
export type AutopilotPhase = 'approach' | 'final' | 'rollout' | 'turn';

export interface GliderInput { steerX: number; steerY: number; throttle: number; boost: boolean; brake: boolean; fire: boolean }

/** Flugzustand (Spezifikation 6.2) – auch für Unit-Tests direkt nutzbar. */
export interface FlightState {
  x: number; y: number; z: number;
  /** Geschwindigkeit entlang der Nase (m/s) und Zielgeschwindigkeit (Schub) */
  speed: number; targetSpeed: number;
  /** rad */
  yaw: number; pitch: number; bank: number;
  /** Boost-Vorrat (s), Zeit seit dem letzten Boost (s), boostet gerade */
  boost: number; boostIdle: number; boosting: boolean;
  /** Steuerung gedämpft nach Aufprall (s) */
  damp: number;
  /** Touch-Bremse war gehalten (beim Loslassen zurück auf Reise) */
  braking: boolean;
}

export function newFlight(): FlightState {
  const G = TUNING.glider;
  return { x: 0, y: 0, z: 0, speed: G.speedCruise, targetSpeed: G.speedCruise, yaw: 0, pitch: 0, bank: 0, boost: G.boostTime, boostIdle: 0, boosting: false, damp: 0, braking: false };
}

/** Nasenrichtung aus Gier/Nicken (normiert). */
export function forwardOf(yaw: number, pitch: number, out: { x: number; y: number; z: number }) {
  const c = Math.cos(pitch);
  out.x = -Math.sin(yaw) * c; out.y = Math.sin(pitch); out.z = -Math.cos(yaw) * c;
  return out;
}

/** Gier, die in Richtung (dx, dz) blickt. */
export const yawToward = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/**
 * Ein Schritt des Arcade-Flugmodells (ohne Bewegung): Schub, Boost, Geschwindigkeit mit Schwerkraft-Tausch und
 * Mindestgeschwindigkeit, Nicken, Kurvenlage, Gieren, Auto-Level. Keine Allokation.
 */
export function stepFlight(s: FlightState, inp: GliderInput, h: number, autoLevel: AutoLevel = TUNING.glider.autoLevel, invertPitch: boolean = TUNING.glider.invertPitch, regenMul = 1) {
  const G = TUNING.glider;
  let sx = clamp(inp.steerX, -1, 1), sy = clamp(inp.steerY, -1, 1), th = clamp(inp.throttle, -1, 1);
  if (s.damp > 0) {
    const k = G.collisionDampFactor;
    sx *= k; sy *= k; th *= k;
    s.damp = Math.max(0, s.damp - h);
  }
  // Schub: Zielgeschwindigkeit wandert mit dem Schub und bleibt stehen; Bremse (Touch) = Mindestgeschwindigkeit
  if (inp.brake) { s.targetSpeed = G.speedMin; s.braking = true; }
  else {
    if (s.braking) { s.targetSpeed = G.speedCruise; s.braking = false; }
    s.targetSpeed = clamp(s.targetSpeed + th * G.throttleAccel * h, G.speedMin, G.speedMax);
  }
  // Boost: Vorrat, Aufladen nach boostRegenDelay ohne Boost
  const boosting = inp.boost && s.boost > 1e-9;
  if (boosting) { s.boost -= h; if (s.boost < 1e-9) s.boost = 0; s.boostIdle = 0; }
  else {
    s.boostIdle += h;
    // M9 4.2: in einer Riffsäule lädt der Boost × boostRegenMul (regenMul 1 außerhalb – bitgleich)
    if (s.boostIdle >= G.boostRegenDelay - 1e-9) s.boost = Math.min(G.boostTime, s.boost + (regenMul === 1 ? G.boostRegen : G.boostRegen * regenMul) * h);
  }
  s.boosting = boosting;
  // Geschwindigkeit: folgt dem Ziel, Steigen bremst, Sturzflug beschleunigt; nie unter speedMin
  const before = s.speed;
  const goal = boosting ? G.speedBoost : s.targetSpeed;
  // beschleunigen mit speedFollow (Boost: boostFollow), Übergeschwindigkeit baut sich mit speedDrag ab
  let v = approach(s.speed, goal, (boosting ? G.boostFollow : s.speed > goal ? G.speedDrag : G.speedFollow) * h);
  v += -G.gravityExchange * Math.sin(s.pitch) * h;
  // nach dem Boost klingt Übergeschwindigkeit ab statt zu springen
  const upper = boosting ? G.speedBoost : Math.max(G.speedMax, before - G.speedDrag * h);
  s.speed = clamp(v, G.speedMin, upper);
  // Nicken
  const dz = G.steerDeadzone;
  const tau = autoLevel === 'strong' ? G.autoLevelTau.strong : G.autoLevelTau.normal;
  if (Math.abs(sy) > dz) s.pitch += sy * (invertPitch ? -1 : 1) * G.pitchRateDeg * DEG * h;
  else if (autoLevel !== 'off') s.pitch *= Math.exp(-h / tau);
  s.pitch = clamp(s.pitch, -G.pitchMaxDeg * DEG, G.pitchMaxDeg * DEG);
  // Kurvenlage und Gieren
  if (Math.abs(sx) > dz) s.bank += (sx * G.bankMaxDeg * DEG - s.bank) * (1 - Math.exp(-h / G.bankTau));
  else s.bank *= Math.exp(-h / (autoLevel === 'off' ? G.autoLevelOffBankTau : tau));
  s.yaw -= G.yawRateDeg * DEG * (Math.sin(s.bank) / Math.sin(G.bankMaxDeg * DEG)) * h;
  if (s.yaw > Math.PI) s.yaw -= Math.PI * 2; else if (s.yaw < -Math.PI) s.yaw += Math.PI * 2;
}

/** Bord-MG (Spezifikation 6.3) */
export interface GunState { timer: number; heat: number; overheated: boolean; idle: number; barrel: number; shots: number }
export const newGun = (): GunState => ({ timer: 0, heat: 0, overheated: false, idle: 0, barrel: 0, shots: 0 });

/** Ein Schritt des MG; true = in diesem Schritt geschossen (Lauf in g.barrel). */
export function stepGun(g: GunState, h: number, fire: boolean): boolean {
  const W = TUNING.glider.gun;
  g.timer -= h;
  if (fire && !g.overheated && g.timer <= 1e-9) {
    g.timer += W.interval; // Rest übernehmen: im Mittel genau interval trotz 60-Hz-Raster
    g.heat += W.heatPerShot;
    if (g.heat >= 1 - 1e-6) { g.heat = 1; g.overheated = true; }
    g.idle = 0;
    g.barrel ^= 1;
    g.shots++;
    return true;
  }
  if (g.timer < 0) g.timer = 0;
  if (!fire || g.overheated) {
    g.idle += h;
    if (g.idle >= W.coolDelay - 1e-9) g.heat = Math.max(0, g.heat - W.coolPerSec * h);
    if (g.overheated && g.heat <= W.overheatRecover) g.overheated = false;
  }
  return false;
}

/** Lage des Startstegs: Fußpunkt (x/z), Plankenhöhe, Richtung nach außen, Länge. */
export interface PadGeo { fx: number; fz: number; deckY: number; ux: number; uz: number; length: number }

export interface CastHit { toi: number; nx: number; ny: number; nz: number }
/** Welt des Gleiters – vom Spiel gesetzt (Tests: Attrappen). */
export interface GliderWorld {
  /** Kugel (Radius r) von (x,y,z) um (dx,dy,dz) verschieben; Treffer → out (toi 0..1, Normale der Oberfläche) */
  cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: CastHit): boolean;
  /** Geländehöhe (null = kein Boden) */
  groundAt(x: number, z: number): number | null;
  /** über der Heimatinsel? */
  onHome(x: number, z: number): boolean;
  /** Bodenhöhe am Herzstein (Bezug des Flugraums) */
  heartBase: number;
}

export type GliderEvent =
  | { kind: 'launched' }
  | { kind: 'collision'; amount: number; x: number; y: number; z: number }
  | { kind: 'landed'; pilot: boolean }
  | { kind: 'docked' }
  | { kind: 'destroyed'; pilot: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number }
  | { kind: 'autopilotCancelled' };

const fwd = { x: 0, y: 0, z: 0 };
const hit: CastHit = { toi: 1, nx: 0, ny: 1, nz: 0 };

export class GliderSim implements GliderTarget {
  state: GliderState = 'docked';
  phase: AutopilotPhase = 'approach';
  readonly f: FlightState = newFlight();
  readonly gun: GunState = newGun();
  /** Eingabe dieses Schritts (vom Spiel gesetzt) */
  readonly input: GliderInput = { steerX: 0, steerY: 0, throttle: 0, boost: false, brake: false, fire: false };
  autoLevel: AutoLevel = TUNING.glider.autoLevel;
  invertPitch: boolean = TUNING.glider.invertPitch;
  /** Figur sitzt im Gleiter */
  pilot = false;
  /** Zeit im Startlauf (negativ = Kamerawechsel läuft noch) */
  launchT = 0;
  /** Ausrollen/Wenden: Zeit, Start-Position entlang des Stegs */
  private apT = 0;
  private apS0 = 0;
  private hitCooldown = 0;
  inBounds = true;
  /** Geschwindigkeit (m/s) der letzten Bewegung */
  vx = 0; vy = 0; vz = 0;
  /**
   * M7 4.2: Böe – Beschleunigung quer (m/s², vom Spiel/Harness je Schritt aus dem Sturm gesetzt) und der daraus aufgebaute
   * Versatz (m/s), der nach der Böe mit storm.gust.gliderDriftTau abklingt. Rollimpuls beim Böen-Beginn: gustRoll() .
   */
  gustAx = 0; gustAz = 0;
  /** M9 14.3: Untergrenze des Flugraums (m relativ zum Herzstein-Fuß) – null = glider.boundsMinY; am Essengrund und am Südsiegel tiefer */
  minY: number | null = null;
  driftX = 0; driftZ = 0;
  /**
   * M9 4.2: Thermik – Ziel-Steigrate (m/s, vom Spiel/Harness je Schritt aus der Glut gesetzt) und der daraus aufgebaute zusätzliche
   * senkrechte Anteil (m/s), der sich mit τ thermal.glider.tau nähert. Kein Schwerkraft-Tausch: die Höhe ist geschenkt.
   */
  liftTarget = 0;
  liftV = 0;
  events: GliderEvent[] = [];
  /** Schuss: Mündung + Richtung (normiert) – vom Spiel gesetzt (Zielhilfe, Kampf-Simulation) */
  onShot: ((ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => void) | null = null;

  constructor(private data: () => GliderData, public pad: PadGeo, public world: GliderWorld) {
    this.sync();
  }

  /** Review 7: aus einem Hindernis heraus versetzen (Lage, Tempo bleibt) */
  displace(x: number, y: number, z: number) { this.f.x = x; this.f.y = y; this.f.z = z; }
  get x() { return this.f.x; }
  get y() { return this.f.y; }
  get z() { return this.f.z; }
  get hp() { return this.data().hp; }
  /** fliegt (Ziel für Gegner-Aggro) */
  get airborne() { return this.state === 'flying' || this.state === 'autopilot' || this.state === 'returning'; }
  /** existiert als trefferbares Objekt */
  get present() { return this.state !== 'destroyed' && this.state !== 'rebuilding'; }
  /** Figur steuert (Startlauf, Flug, Autopilot) */
  get piloted() { return this.pilot && (this.state === 'launching' || this.state === 'flying' || this.state === 'autopilot'); }
  get yawOut() { return yawToward(this.pad.ux, this.pad.uz); }
  get yawIn() { return yawToward(-this.pad.ux, -this.pad.uz); }

  /** Liegeplatz am Steg (Position entlang der Achse s, Gleitermitte). */
  private placeOnPad(s: number) {
    const p = this.pad;
    this.f.x = p.fx + p.ux * s; this.f.z = p.fz + p.uz * s; this.f.y = p.deckY + TUNING.glider.rideHeight;
  }

  /** Laufzeit-Zustand aus dem gespeicherten Stand (docked/rebuilding) herstellen – nach Laden, Neustart, Checkpoint. */
  sync() {
    const d = this.data();
    this.state = d.state === 'rebuilding' ? 'rebuilding' : 'docked';
    this.pilot = false;
    this.resetFlight();
    this.placeOnPad(TUNING.glider.dockOffset);
  }

  private resetFlight() {
    const G = TUNING.glider;
    Object.assign(this.f, newFlight());
    Object.assign(this.gun, newGun());
    this.driftX = 0; this.driftZ = 0;
    this.liftV = 0;
    this.f.yaw = this.yawOut;
    this.f.speed = 0; this.f.targetSpeed = G.speedCruise;
    this.vx = this.vy = this.vz = 0;
    this.hitCooldown = 0;
    this.inBounds = true;
    this.launchT = 0;
    // Autopilot-Phase zurück (QA F1: sonst übernimmt bail() die alte Wende-Phase und dockt sofort in der Luft an)
    this.phase = 'approach';
    this.apT = 0; this.apS0 = 0;
  }

  /** Besteigen am Steg; true = Startlauf beginnt. */
  board(): boolean {
    const d = this.data();
    if (this.state !== 'docked' || d.state !== 'docked' || d.hp <= 0) return false;
    this.resetFlight();
    this.placeOnPad(TUNING.glider.dockOffset);
    this.state = 'launching';
    this.pilot = true;
    this.launchT = -TUNING.glider.boardCamTime;
    return true;
  }

  /** Autopilot heim (R / B / ⌂). */
  home(): boolean {
    if (this.state !== 'flying' || !this.pilot) return false;
    this.state = 'autopilot';
    this.phase = 'approach';
    return true;
  }

  /** Abspringen erlaubt: über der Heimatinsel und höchstens bailMaxHeight über Grund. */
  canBail(): boolean {
    if (!this.pilot || (this.state !== 'flying' && this.state !== 'autopilot')) return false;
    if (!this.world.onHome(this.f.x, this.f.z)) return false;
    const g = this.world.groundAt(this.f.x, this.f.z);
    return g !== null && this.f.y - g <= TUNING.glider.bailMaxHeight + 1e-6;
  }

  /** Abspringen: der leere Gleiter fliegt allein heim. */
  bail(): boolean {
    if (!this.canBail()) return false;
    this.pilot = false;
    this.state = 'returning';
    if (this.phase === 'rollout' || this.phase === 'turn') return true;
    this.phase = 'approach';
    return true;
  }

  /** Figur aussteigen lassen (nach der Landung oder bei Niederlage): Gleiter bleibt, wo er ist. */
  dismount() { this.pilot = false; }

  /** Schaden (Bolzen, Bomben, Aufprall). Gibt den angewandten Schaden zurück. */
  damage(n: number): number {
    if (!this.present || n <= 0) return 0;
    const d = this.data();
    const a = Math.min(d.hp, n);
    d.hp -= a;
    if (d.hp <= 1e-9) this.destroy();
    return a;
  }

  /** Zerstörung (HP 0): Nachbau am Steg beginnt (Spezifikation 6.4). */
  destroy() {
    const d = this.data();
    const G = TUNING.glider;
    this.events.push({ kind: 'destroyed', pilot: this.pilot, x: this.f.x, y: this.f.y, z: this.f.z, vx: this.vx, vy: this.vy, vz: this.vz });
    this.pilot = false;
    this.state = 'rebuilding';
    d.hp = 0;
    d.state = 'rebuilding';
    d.rebuildLeft = G.rebuildTime;
    this.resetFlight();
    this.placeOnPad(G.dockOffset);
  }

  /** Ein fester Schritt. */
  step(h: number) {
    const G = TUNING.glider, d = this.data();
    this.hitCooldown = Math.max(0, this.hitCooldown - h);
    // Nachbau fertig (base.ts zählt rebuildLeft herunter)
    if (this.state === 'rebuilding' || this.state === 'destroyed') {
      if (d.state === 'docked') { this.state = 'docked'; this.resetFlight(); this.placeOnPad(G.dockOffset); this.events.push({ kind: 'docked' }); }
      return;
    }
    const fireOk = this.pilot && (this.state === 'flying' || this.state === 'autopilot');
    switch (this.state) {
      case 'docked': this.vx = this.vy = this.vz = 0; return;
      case 'launching': this.stepLaunch(h); break;
      case 'flying': {
        const inp = this.input;
        stepFlight(this.f, inp, h, this.autoLevel, this.invertPitch, this.liftTarget > 0 ? TUNING.ember.thermal.glider.boostRegenMul : 1);
        this.bounds(h);
        this.move(h, true);
        break;
      }
      case 'autopilot': case 'returning': {
        const A = G.autopilot, inp = this.input;
        if (this.state === 'autopilot' && this.phase !== 'rollout' && this.phase !== 'turn' && (Math.abs(inp.steerX) > A.cancelInput || Math.abs(inp.steerY) > A.cancelInput)) {
          this.state = 'flying';
          this.events.push({ kind: 'autopilotCancelled' });
          stepFlight(this.f, inp, h, this.autoLevel, this.invertPitch);
          this.bounds(h);
          this.move(h, true);
          break;
        }
        this.stepAutopilot(h);
        break;
      }
    }
    // MG (nur mit Pilot in der Luft; Zustand vom Schrittbeginn – kein Schuss im letzten Startlauf-Schritt)
    const canFire = fireOk;
    if (stepGun(this.gun, h, canFire && this.input.fire) && this.onShot) this.emitShot();
  }

  /** Mündung des aktuellen Laufs und Richtung zum Konvergenzpunkt. */
  private emitShot() {
    const W = TUNING.glider.gun, f = this.f;
    forwardOf(f.yaw, f.pitch, fwd);
    // rechts = Vorwärts × oben (horizontal genähert, mit Kurvenlage)
    const rx = -fwd.z, rz = fwd.x, rl = Math.hypot(rx, rz) || 1;
    const side = (this.gun.barrel ? 1 : -1) * W.barrelSide;
    const ox = f.x + fwd.x * W.barrelForward + (rx / rl) * side * Math.cos(f.bank);
    const oz = f.z + fwd.z * W.barrelForward + (rz / rl) * side * Math.cos(f.bank);
    const oy = f.y + fwd.y * W.barrelForward - W.barrelDown - side * Math.sin(f.bank);
    const cx = f.x + fwd.x * W.convergence, cy = f.y + fwd.y * W.convergence, cz = f.z + fwd.z * W.convergence;
    const dx = cx - ox, dy = cy - oy, dz = cz - oz, l = Math.hypot(dx, dy, dz) || 1;
    this.onShot!(ox, oy, oz, dx / l, dy / l, dz / l);
  }

  /** Startlauf: Kamerawechsel abwarten, auf der Schiene auf Reisegeschwindigkeit beschleunigen, mit +10° abheben. */
  private stepLaunch(h: number) {
    const G = TUNING.glider, f = this.f, p = this.pad;
    this.launchT += h;
    if (this.launchT <= 0) { this.vx = this.vy = this.vz = 0; return; }
    const t = Math.min(this.launchT, G.launchTime);
    const a = G.speedCruise / G.launchTime;
    f.speed = a * t;
    f.yaw = this.yawOut; f.bank = 0;
    const along = (f.x - p.fx) * p.ux + (f.z - p.fz) * p.uz;
    if (along > p.length) f.pitch = approach(f.pitch, G.launchPitchDeg * DEG, G.launchPitchRateDeg * DEG * h);
    this.move(h, false);
    if (along <= p.length) f.y = p.deckY + G.rideHeight;
    if (this.launchT >= G.launchTime - 1e-9) {
      f.speed = G.speedCruise; f.targetSpeed = G.speedCruise; f.pitch = G.launchPitchDeg * DEG;
      this.state = 'flying';
      this.events.push({ kind: 'launched' });
    }
  }

  /** Warnwind am Rand des Flugraums (Spezifikation 6.2). */
  private bounds(h: number) {
    const G = TUNING.glider, f = this.f;
    const r = Math.hypot(f.x, f.z);
    const top = this.world.heartBase + G.boundsMaxY, bottom = this.world.heartBase + (this.minY ?? G.boundsMinY);
    const turn = G.boundsTurnDeg * DEG * h;
    let out = false;
    if (r > G.boundsRadius) {
      out = true;
      const want = yawToward(-f.x, -f.z);
      const e = angleDelta(f.yaw, want);
      f.yaw += clamp(e, -turn, turn);
      f.bank = approach(f.bank, -Math.sign(e) * G.bankMaxDeg * DEG * G.boundsBankFactor, turn);
    }
    if (f.y > top) { out = true; f.pitch = approach(f.pitch, -G.boundsPitchDeg * DEG, turn); }
    else if (f.y < bottom) { out = true; f.pitch = approach(f.pitch, G.boundsPitchDeg * DEG, turn); }
    this.inBounds = !out;
  }

  /** Bewegen entlang der Nase mit Kugel-Shape-Cast; Aufprall spiegelt, hebt die Nase, kostet HP (Spezifikation 6.2). */
  /** Böen-Versatz: in der Böe beschleunigt er quer, danach klingt er ab (außerhalb des Sturms bleibt er 0) */
  private stepDrift(h: number) {
    if (this.gustAx !== 0 || this.gustAz !== 0) { this.driftX += this.gustAx * h; this.driftZ += this.gustAz * h; }
    else if (this.driftX !== 0 || this.driftZ !== 0) {
      const k = Math.exp(-h / TUNING.storm.gust.gliderDriftTau);
      this.driftX *= k; this.driftZ *= k;
      if (Math.abs(this.driftX) + Math.abs(this.driftZ) < 1e-4) { this.driftX = 0; this.driftZ = 0; }
    }
  }

  /** M9 4.2: Thermik – zusätzliches Steigen nähert sich liftTarget (τ = playerTau, M10), gedeckelt auf maxClimb; außerhalb klingt es ab */
  private stepLift(h: number) {
    const T = TUNING.ember.thermal.glider;
    if (this.liftTarget === 0 && this.liftV === 0) return;
    this.liftV += (Math.min(T.maxClimb, this.liftTarget) - this.liftV) * (1 - Math.exp(-h / T.playerTau));
    if (this.liftTarget === 0 && Math.abs(this.liftV) < 1e-4) this.liftV = 0;
  }

  /** M7 4.2: Böe des Sturms übernehmen (je Schritt vor step): Querbeschleunigung, Rollimpuls beim Beginn der Böe */
  followStorm(st: { gliderAccel: number; ux: number; uz: number; blewNow: boolean }) {
    const a = st.gliderAccel;
    this.gustAx = a > 0 ? st.ux * a : 0; this.gustAz = a > 0 ? st.uz * a : 0;
    if (st.blewNow) this.gustRoll(st.ux, st.uz);
  }

  /** M7 4.2: Rollimpuls beim Böen-Beginn (Grad), zur Seite, aus der die Böe schiebt; das Auto-Level fängt ihn ab */
  gustRoll(ux: number, uz: number) {
    if (this.state !== 'flying' && this.state !== 'autopilot' && this.state !== 'returning') return;
    forwardOf(this.f.yaw, 0, fwd);
    // rechts = (−fwd.z, fwd.x); Böe nach rechts ⇒ Kurvenlage nach rechts (positiv)
    const side = -fwd.z * ux + fwd.x * uz;
    this.f.bank += Math.sign(side) * TUNING.storm.gust.gliderRollDeg * DEG;
  }

  private move(h: number, collide: boolean) {
    const G = TUNING.glider, f = this.f;
    forwardOf(f.yaw, f.pitch, fwd);
    // M7 4.2: Böen-Versatz (nur im freien Flug; Startlauf/Steg ohne)
    if (collide) this.stepDrift(h);
    if (collide) this.stepLift(h);
    const dx = fwd.x * f.speed * h + (collide ? this.driftX * h : 0), dy = fwd.y * f.speed * h + (collide && this.liftV !== 0 ? this.liftV * h : 0), dz = fwd.z * f.speed * h + (collide ? this.driftZ * h : 0);
    const x0 = f.x, y0 = f.y, z0 = f.z;
    if (collide && (dx !== 0 || dy !== 0 || dz !== 0) && this.world.cast(f.x, f.y, f.z, dx, dy, dz, G.collisionRadius, hit)) {
      const len = Math.hypot(dx, dy, dz);
      const back = Math.min(hit.toi, Math.max(0, hit.toi - G.collisionBackoff / len));
      f.x += dx * back; f.y += dy * back; f.z += dz * back;
      // Normale gegen die Bewegung ausrichten (Rückseiten von Dreiecksnetzen)
      if (fwd.x * hit.nx + fwd.y * hit.ny + fwd.z * hit.nz > 0) { hit.nx = -hit.nx; hit.ny = -hit.ny; hit.nz = -hit.nz; }
      // Geschwindigkeitsanteil ins Hindernis spiegeln, Nase hoch
      const dn = fwd.x * hit.nx + fwd.y * hit.ny + fwd.z * hit.nz;
      let rx = fwd.x, ry = fwd.y, rz = fwd.z;
      if (dn < 0) { rx -= 2 * dn * hit.nx; ry -= 2 * dn * hit.ny; rz -= 2 * dn * hit.nz; }
      if (hit.toi <= 1e-6) { const k = G.collisionPushOut; f.x += hit.nx * k; f.y += hit.ny * k; f.z += hit.nz * k; }
      const hl = Math.hypot(rx, rz);
      if (hl > 1e-4) f.yaw = yawToward(rx, rz);
      f.pitch = clamp(Math.atan2(ry, hl) + G.collisionNoseUpDeg * DEG, -G.pitchMaxDeg * DEG, G.pitchMaxDeg * DEG);
      f.damp = G.collisionDampTime;
      if (this.hitCooldown <= 0) {
        this.hitCooldown = G.collisionCooldown;
        this.events.push({ kind: 'collision', amount: G.collisionDamage, x: f.x, y: f.y, z: f.z });
        this.damage(G.collisionDamage);
      }
    } else { f.x += dx; f.y += dy; f.z += dz; }
    // harte Höhengrenze des Flugraums
    const top = this.world.heartBase + G.boundsMaxY + G.boundsHardMargin, bottom = this.world.heartBase + (this.minY ?? G.boundsMinY) - G.boundsHardMargin;
    if (f.y > top) f.y = top; else if (f.y < bottom) f.y = bottom;
    if (h > 0) { this.vx = (f.x - x0) / h; this.vy = (f.y - y0) / h; this.vz = (f.z - z0) / h; }
  }

  /** Abstand entlang der Stegachse (vom Fußpunkt) und seitlich. */
  private axis(out: { s: number; lat: number }) {
    const p = this.pad, f = this.f;
    const rx = f.x - p.fx, rz = f.z - p.fz;
    out.s = rx * p.ux + rz * p.uz;
    out.lat = -rx * p.uz + rz * p.ux;
    return out;
  }

  /** Höhe der Gleitbahn im Endanflug bei Achsabstand s. */
  private glideY(s: number) {
    const A = TUNING.glider.autopilot, p = this.pad;
    return p.deckY + TUNING.glider.rideHeight + clamp((s - p.length) / A.gateDistance, 0, 1) * A.gateHeight;
  }

  /** Autopilot (mit oder ohne Pilot): Tor anfliegen → Endanflug auf der Stegachse → Ausrollen → Wenden → am Steg. */
  private stepAutopilot(h: number) {
    const G = TUNING.glider, A = G.autopilot, p = this.pad, f = this.f;
    const ax = this.axis(axTmp);
    if (this.phase === 'approach' || this.phase === 'final') {
      let tx = 0, ty = 0, tz = 0;
      if (this.phase === 'approach') {
        const gs = p.length + A.gateDistance;
        tx = p.fx + p.ux * gs; tz = p.fz + p.uz * gs; ty = p.deckY + G.rideHeight + A.gateHeight;
        if (Math.hypot(tx - f.x, ty - f.y, tz - f.z) < A.gateRadius) this.phase = 'final';
      }
      if (this.phase === 'final') {
        const sp = Math.max(p.length, ax.s - A.lookahead);
        tx = p.fx + p.ux * sp; tz = p.fz + p.uz * sp; ty = this.glideY(sp);
        // weit weggeflogen → neu anfliegen
        if (ax.s > p.length + A.gateDistance + A.reapproachGateRadii * A.gateRadius) this.phase = 'approach';
      }
      this.steerTo(tx, ty, tz);
      f.targetSpeed = G.speedCruise;
      stepFlight(f, apInput, h, 'normal', false);
      if (this.phase === 'final') {
        // Abbremsen auf Aufsetzgeschwindigkeit (darf hier unter speedMin, das Ausrollen braucht es)
        const vTd = 2 * (p.length - G.dockOffset) / A.rolloutTime;
        const prof = Math.sqrt(vTd * vTd + 2 * A.finalDecel * Math.max(0, ax.s - p.length));
        if (f.speed > prof) f.speed = Math.max(vTd, prof);
      }
      const nearPad = this.phase === 'final' && ax.s < p.length + A.noCollideNear;
      this.move(h, !nearPad);
      this.inBounds = true;
      const a2 = this.axis(axTmp);
      if (this.phase === 'final' && a2.s <= p.length) {
        if (Math.abs(a2.lat) <= A.snapLateral && Math.abs(f.y - (p.deckY + G.rideHeight)) <= A.snapVertical) {
          // aufsetzen
          this.phase = 'rollout'; this.apT = 0; this.apS0 = Math.max(G.dockOffset, a2.s);
          f.yaw = this.yawIn; f.pitch = 0; f.bank = 0;
          this.placeOnPad(this.apS0);
        } else this.phase = 'approach'; // durchstarten
      }
      return;
    }
    if (this.phase === 'rollout') {
      this.apT += h;
      const T = A.rolloutTime, u = Math.min(1, this.apT / T);
      const D = this.apS0 - G.dockOffset;
      const s = this.apS0 - D * (1 - (1 - u) * (1 - u));
      const x0 = f.x, z0 = f.z;
      this.placeOnPad(s);
      f.speed = (2 * D / T) * (1 - u);
      this.vx = (f.x - x0) / h; this.vy = 0; this.vz = (f.z - z0) / h;
      if (u >= 1) {
        this.phase = 'turn'; this.apT = 0; f.speed = 0;
        this.events.push({ kind: 'landed', pilot: this.pilot });
      }
      return;
    }
    // Wenden am Liegeplatz (Nase wieder nach außen, startbereit)
    this.apT += h;
    const u = Math.min(1, this.apT / A.turnTime);
    const e = u * u * (3 - 2 * u);
    f.yaw = this.yawIn + angleDelta(this.yawIn, this.yawOut) * e;
    this.vx = this.vy = this.vz = 0;
    if (u >= 1) {
      this.state = 'docked'; this.pilot = false; f.yaw = this.yawOut;
      this.data().state = 'docked';
      this.events.push({ kind: 'docked' });
    }
  }

  /** Lenkeingabe des Autopiloten auf einen Punkt (über das normale Flugmodell). */
  private steerTo(tx: number, ty: number, tz: number) {
    const A = TUNING.glider.autopilot, f = this.f;
    const dx = tx - f.x, dy = ty - f.y, dz = tz - f.z;
    const e = angleDelta(f.yaw, yawToward(dx, dz));
    apInput.steerX = clamp(-e * A.steerGain, -1, 1);
    apInput.steerY = clamp((Math.atan2(dy, Math.hypot(dx, dz)) - f.pitch) * A.steerGain, -1, 1);
  }
}

const axTmp = { s: 0, lat: 0 };
const apInput: GliderInput = { steerX: 0, steerY: 0, throttle: 0, boost: false, brake: false, fire: false };
