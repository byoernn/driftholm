import { TUNING, type CarrierPart } from '../config/tuning';
import { angleDelta, clamp, DEG } from '../core/math';
import type { BaseSim } from './base';
import type { CombatSim } from './combat';
import type { Enemy } from './enemies';
import { newStrikeTarget, type StrikeTarget } from './storm';
import { mulberry32 } from './voyage';

/**
 * M7 8 – Sturmträger (docs/specs/M7-sturmguertel.md 8.2–8.4). DOM-frei, vom Spiel und vom Balance-Harness gemeinsam genutzt.
 * Der Rumpf selbst ist kein Ziel; seine vier Trefferteile (Segelwerk links/rechts, Luke, Kiel) liegen als Gegner vom Typ
 * 'carrier' im Pool des Kampfs (Treffer, Automatik, Hagel, Kettenblitz × carrierMul wirken unverändert). Dieses Modul bewegt
 * Rumpf und Teile, öffnet die Luke, fliegt Bombenteppiche, ruft Blitze und meldet Phasenwechsel. Zufall aus eigenem Strom
 * (Reise-Seed), keine Allokation je Schritt.
 */
export const CARRIER_PARTS: readonly CarrierPart[] = ['podL', 'podR', 'hatch', 'core'];

/** Gespeicherter Stand (Checkpoint 8.3: Phase und Teil-HP; Luke nach Zerstörung zu: hatchDown s) */
export interface CarrierData { phase: 2 | 3; hp: Record<CarrierPart, number>; hatchDown: number }

export type CarrierState = 'off' | 'approach' | 'orbit' | 'carpet' | 'crash' | 'gone';

export type CarrierEvent =
  | { kind: 'carrierAppear'; x: number; y: number; z: number }
  | { kind: 'carrierPhase'; phase: 3 }
  | { kind: 'podDown'; part: CarrierPart; x: number; y: number; z: number; energy: number }
  | { kind: 'hatchOpen' }
  | { kind: 'hatchClose'; destroyed: boolean }
  | { kind: 'carpetWarn'; pts: Float32Array; n: number }
  | { kind: 'carpetDrop'; i: number }
  | { kind: 'callGlow' }
  | { kind: 'call'; n: number }
  | { kind: 'carrierDown'; x: number; y: number; z: number }
  | { kind: 'carrierGone' };

/** Teil-HP-Höchstwerte bei Härte hpMul */
export function partMax(part: CarrierPart, hpMul: number = TUNING.missions.m5.hpMul): number {
  return TUNING.enemies.carrier.parts[part].hp * TUNING.mission.difficulty.enemyHp * hpMul;
}
export function freshCarrierData(hpMul: number = TUNING.missions.m5.hpMul): CarrierData {
  return { phase: 2, hp: { podL: partMax('podL', hpMul), podR: partMax('podR', hpMul), hatch: partMax('hatch', hpMul), core: partMax('core', hpMul) }, hatchDown: 0 };
}

/** Tempo bei n zerstörten Segelwerken (m/s) */
export const carrierSpeed = (podsDown: number) => TUNING.enemies.carrier.speed * Math.pow(1 - TUNING.enemies.carrier.podSlow, podsDown);
/** Abstand der Blitzrufe bei n stehenden Segelwerken (s; Infinity = kein Ruf) */
export const callInterval = (podsUp: number) => (podsUp <= 0 ? Infinity : TUNING.enemies.carrier.callEvery + TUNING.enemies.carrier.podStrikeDelay * (2 - podsUp));

export class Carrier {
  state: CarrierState = 'off';
  phase: 0 | 2 | 3 = 0;
  /** Rumpf-Mitte, Kurs (Polarwinkel), Tempo */
  x = 0; y = 0; z = 0; yaw = 0; v = 0;
  vx = 0; vy = 0; vz = 0;
  /** Gegner-IDs der Teile (−1 = nicht im Pool: zerstört bzw. Luke zu) */
  readonly ids: Record<CarrierPart, number> = { podL: -1, podR: -1, hatch: -1, core: -1 };
  /** Teil-HP (auch der geschlossenen Luke) und Höchstwerte */
  readonly hp: Record<CarrierPart, number> = { podL: 0, podR: 0, hatch: 0, core: 0 };
  readonly max: Record<CarrierPart, number> = { podL: 1, podR: 1, hatch: 1, core: 1 };
  readonly down: Record<CarrierPart, boolean> = { podL: false, podR: false, hatch: false, core: false };
  /** Luke: offen (s verbleibend), zu nach Zerstörung (s), nächste Öffnung (s), ausgesetzte Schwärmer, nächster Ausstieg (s) */
  hatchOpenT = 0; hatchDownT = 0; nextHatch = 0; hatchOut = 0; hatchGap = 0;
  /** Teppich: nächster (s), gewarnt, geworfene Bomben, nächste Bombe (s) */
  nextCarpet = 0; carpetWarned = false; carpetI = -1; carpetGap = 0; carpetT = 0; carpetLeg = 0; carpetEx = 0; carpetEz = 0;
  /** Blitzruf: nächster (s), Segel leuchten (s verbleibend), laufende Blitzmale (s bis Einschlag) */
  nextCall = 0; glowT = 0; callT = -1; callN = 0;
  /** Absturz (s) */
  crashT = 0;
  /** Bahnwinkel und Sollradius (Bahn schwingt zwischen radius[0] und radius[1]) */
  orbitA = 0;
  /** Zähler (Harness, Tests) */
  carpets = 0; calls = 0; hatches = 0; carpetGiveUps = 0;
  readonly partsOrder: CarrierPart[] = [];
  events: CarrierEvent[] = [];
  readonly carpetPts = new Float32Array(TUNING.enemies.carrier.carpetBombs * 3);
  private readonly callTargets: StrikeTarget[] = [newStrikeTarget(), newStrikeTarget(), newStrikeTarget(), newStrikeTarget()];
  private readonly callFrom: number[] = [-1, -1, -1, -1];
  private wave = 0;
  private swarmHp = 1;
  private rng: () => number = mulberry32(7);

  constructor(private sim: BaseSim, private combat: CombatSim) {}

  get active(): boolean { return this.state !== 'off' && this.state !== 'gone'; }
  get alive(): boolean { return this.active && this.state !== 'crash'; }
  get podsUp(): number { return (this.down.podL ? 0 : 1) + (this.down.podR ? 0 : 1); }
  get hatchIsOpen(): boolean { return this.ids.hatch >= 0; }
  /** Teil im Pool (Enemy) oder null */
  part(p: CarrierPart): Enemy | null { return this.ids[p] >= 0 ? this.combat.get(this.ids[p]) : null; }

  /** Stand für den Checkpoint */
  data(): CarrierData {
    return { phase: this.phase === 3 ? 3 : 2, hp: { podL: this.hp.podL, podR: this.hp.podR, hatch: this.hp.hatch, core: this.hp.core }, hatchDown: this.hatchDownT };
  }

  /** Alles entfernen (Neustart, Laden) */
  reset() {
    for (const p of CARRIER_PARTS) { this.removePart(p); this.down[p] = false; }
    this.state = 'off'; this.phase = 0; this.events.length = 0; this.partsOrder.length = 0;
    this.combat.reserve = 0;
    this.callT = -1; this.glowT = 0; this.carpetI = -1; this.crashT = 0;
    this.carpets = 0; this.calls = 0; this.hatches = 0; this.carpetGiveUps = 0;
  }

  /**
   * Auftauchen (8.3 Phase 2): appearDist m voraus in Richtung appearDir, Höhe nach Phase, Anflug zur Kreisbahn. d = gespeicherter
   * Stand (Checkpoint Phase 3) oder null (frisch, Härte hpMul). wave = Welle der Teile und Luken-Schwärmer (Wellenende), swarmHp =
   * Härte der Luken-Schwärmer.
   */
  begin(d: CarrierData | null, hpMul: number, wave: number, swarmHp: number, seed: number) {
    this.reset();
    const C = TUNING.enemies.carrier;
    this.wave = wave; this.swarmHp = swarmHp;
    this.rng = mulberry32((seed ^ 0x5e11ca77) >>> 0);
    for (const p of CARRIER_PARTS) { this.max[p] = partMax(p, hpMul); this.hp[p] = Math.min(this.max[p], d ? d.hp[p] : this.max[p]); }
    this.phase = d?.phase === 3 ? 3 : 2;
    for (const p of CARRIER_PARTS) this.down[p] = p !== 'hatch' && this.hp[p] <= 1e-9;
    this.hatchDownT = d ? Math.max(0, d.hatchDown) : 0;
    if (this.hp.hatch <= 1e-9) { this.hp.hatch = this.max.hatch; this.hatchDownT = Math.max(this.hatchDownT, C.hatchClosed); }
    const a = C.appearDir * DEG;
    this.x = Math.cos(a) * C.appearDist; this.z = Math.sin(a) * C.appearDist;
    this.y = this.altitude();
    this.yaw = Math.atan2(-this.z, -this.x);
    this.orbitA = a;
    this.state = 'approach';
    this.nextHatch = C.hatchEvery * C.firstHatch;
    this.nextCarpet = (this.phase === 3 ? C.carpetEveryP3 : C.carpetEvery) * C.firstCarpet;
    this.nextCall = callInterval(this.podsUp) * C.firstCall;
    for (const p of CARRIER_PARTS) if (p !== 'hatch' && !this.down[p]) this.spawnPart(p);
    this.updateReserve();
    this.placeParts();
    this.events.push({ kind: 'carrierAppear', x: this.x, y: this.y, z: this.z });
  }

  /** Höhe über Grund der Herzstein-Oberkante je Phase */
  altitude(): number { return this.combat.heartTop + (this.phase === 3 ? TUNING.enemies.carrier.altitudeP3 : TUNING.enemies.carrier.altitude); }

  private spawnPart(p: CarrierPart) {
    const id = this.combat.spawn('carrier', this.x, this.y, this.z, { wave: this.wave, target: 'heart' });
    if (id < 0) return;
    const e = this.combat.get(id)!;
    e.carrierPart = p;
    e.maxHp = this.max[p]; e.hp = this.hp[p];
    e.state = 'circle';
    this.ids[p] = id;
  }

  /** Teil still aus dem Pool nehmen (Luke schließt, Absturz) */
  private removePart(p: CarrierPart) {
    const e = this.part(p);
    if (e) { this.hp[p] = Math.max(0, e.hp); e.alive = false; }
    this.ids[p] = -1;
  }

  /** M7 8.2: ein Pool-Platz je Teil, solange der Sturmträger fliegt */
  private updateReserve() {
    let n = 0;
    for (const p of CARRIER_PARTS) if (this.ids[p] >= 0) n++;
    this.combat.reserve = this.alive ? Math.max(0, TUNING.enemies.carrier.poolSlots - n) : 0;
  }

  private placeParts() {
    const C = TUNING.enemies.carrier;
    const hx = Math.cos(this.yaw), hz = Math.sin(this.yaw);
    for (const p of CARRIER_PARTS) {
      const e = this.part(p);
      if (!e) continue;
      const o = C.parts[p];
      e.x = this.x + hx * o.fwd - hz * o.side; e.z = this.z + hz * o.fwd + hx * o.side; e.y = this.y + o.up;
      e.vx = this.vx; e.vy = this.vy; e.vz = this.vz;
      e.yaw = this.yaw; e.facingYaw = this.yaw;
      e.dmgMul = p === 'core' && this.podsUp > 0 ? C.hullMul : 1;
    }
  }

  /** Lage eines Teils (auch wenn es nicht im Pool ist) nach out */
  partPos(p: CarrierPart, out: { x: number; y: number; z: number }) {
    const o = TUNING.enemies.carrier.parts[p], hx = Math.cos(this.yaw), hz = Math.sin(this.yaw);
    out.x = this.x + hx * o.fwd - hz * o.side; out.z = this.z + hz * o.fwd + hx * o.side; out.y = this.y + o.up;
    return out;
  }

  /** Abschüsse aus dem Kampf übernehmen (Teil fiel); vor step() aufrufen */
  private syncParts() {
    const C = TUNING.enemies.carrier;
    for (const p of CARRIER_PARTS) {
      if (this.ids[p] < 0) continue;
      const e = this.combat.get(this.ids[p]);
      if (e) { this.hp[p] = Math.max(0, e.hp); continue; }
      // im Kampf gefallen
      this.ids[p] = -1; this.hp[p] = 0;
      this.partsOrder.push(p);
      if (p === 'podL' || p === 'podR') {
        this.down[p] = true;
        const got = this.sim.credit(C.podRewardE);
        const o = this.partPos(p, tmpP);
        this.events.push({ kind: 'podDown', part: p, x: o.x, y: o.y, z: o.z, energy: got });
        // Blitzruf: Abstand wächst sofort (nicht erst beim nächsten Ruf) – außer der Ruf ist schon angekündigt (Segel leuchten):
        // dann folgt er wie angekündigt, der längere Abstand gilt ab dem nächsten Ruf (callInterval nach podsUp)
        if (this.podsUp <= 0) { this.nextCall = Infinity; this.glowT = 0; } else if (this.glowT <= 0) this.nextCall += C.podStrikeDelay;
      } else if (p === 'hatch') {
        this.hatchOpenT = 0; this.hatchDownT = C.hatchClosed; this.hp.hatch = this.max.hatch;
        this.events.push({ kind: 'hatchClose', destroyed: true });
      } else if (p === 'core') {
        this.down.core = true;
        this.crash();
        return;
      }
    }
  }

  private crash() {
    this.state = 'crash';
    this.crashT = TUNING.enemies.carrier.crashTime;
    for (const p of CARRIER_PARTS) this.removePart(p);
    this.callT = -1; this.glowT = 0; this.carpetI = -1;
    this.combat.reserve = 0;
    this.events.push({ kind: 'carrierDown', x: this.x, y: this.y, z: this.z });
  }

  /** Debug carrierPhase(3): Kiel auf die Schwelle; Phase 3 beginnt im nächsten Schritt */
  forcePhase3() {
    if (!this.alive || this.phase === 3) return;
    const e = this.part('core');
    const at = TUNING.missions.m5.phase3At * this.max.core * 0.999;
    if (e) e.hp = Math.min(e.hp, at);
    this.hp.core = Math.min(this.hp.core, at);
  }
  /** Debug openHatch(): Luke jetzt öffnen */
  forceHatch() { if (this.alive && !this.hatchIsOpen) { this.hatchDownT = 0; this.nextHatch = 0; } }

  step(h: number) {
    if (!this.active) return;
    const C = TUNING.enemies.carrier;
    if (this.state === 'crash') {
      this.crashT -= h;
      // Absturz: sinkt beschleunigt in die Wolken, Kurs bleibt
      this.vy -= TUNING.enemies.carrier.crashFall * h;
      this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
      if (this.crashT <= 0) { this.state = 'gone'; this.events.push({ kind: 'carrierGone' }); }
      return;
    }
    this.syncParts();
    if ((this.state as CarrierState) === 'crash') return;
    // Phase 3 „Sturmruf“ (8.3): Kiel unter phase3At
    if (this.phase === 2 && this.hp.core < TUNING.missions.m5.phase3At * this.max.core) {
      this.phase = 3;
      this.nextCarpet = Math.min(this.nextCarpet, C.carpetEveryP3);
      this.events.push({ kind: 'carrierPhase', phase: 3 });
    }
    this.fly(h);
    this.stepHatch(h);
    this.stepCarpet(h);
    this.stepCall(h);
    this.updateReserve();
    this.placeParts();
  }

  /** Flugbahn: Anflug, Kreis um den Herzstein (Radius schwingt), Teppich-Überflug; Kurvenrate turnDeg, Höhe mit sinkRate */
  private fly(h: number) {
    const C = TUNING.enemies.carrier;
    const R0 = (C.radius[0] + C.radius[1]) / 2, Ra = (C.radius[1] - C.radius[0]) / 2;
    const r = Math.hypot(this.x, this.z);
    let want = this.yaw, speed = carrierSpeed(2 - this.podsUp);
    if (this.state === 'approach') {
      speed = Math.max(speed, C.approachSpeed * Math.min(1, (r - C.radius[1]) / C.approachBrake + C.approachMinFrac));
      // Anflug auf einen Punkt der Bahn (Tangente, links herum)
      const a = Math.atan2(this.z, this.x) + C.approachLead;
      want = Math.atan2(Math.sin(a) * R0 - this.z, Math.cos(a) * R0 - this.x);
      if (r <= C.radius[1] + C.approachReach) this.state = 'orbit';
    } else if (this.state === 'orbit') {
      const a = Math.atan2(this.z, this.x);
      this.orbitA = a;
      const target = R0 + Ra * Math.sin(2 * a);
      // Tangente (gegen den Uhrzeigersinn) + Radialkorrektur
      want = a + Math.PI / 2 + Math.atan(C.orbitGain * (r - target));
    } else if (this.state === 'carpet') {
      // erst hinaus zum Einflugpunkt (genug Platz zum Wenden), dann geradewegs über den Herzstein
      if (this.carpetI < 0 && this.carpetLeg === 0) {
        want = Math.atan2(this.carpetEz - this.z, this.carpetEx - this.x);
        if (Math.hypot(this.carpetEx - this.x, this.carpetEz - this.z) < TUNING.enemies.carrier.carpetEntryReach) this.carpetLeg = 1;
      } else if (this.carpetI < 0) want = Math.atan2(-this.z, -this.x);
      // nach dem Überflug geradeaus, bis die Bahn wieder erreicht ist
      if (this.carpetI >= TUNING.enemies.carrier.carpetBombs && r >= R0) this.state = 'orbit';
    }
    const turn = C.turnDeg * DEG * h * (this.state === 'approach' ? C.approachTurnMul : 1);
    this.yaw += clamp(angleDelta(this.yaw, want), -turn, turn);
    this.v = speed;
    this.vx = Math.cos(this.yaw) * speed; this.vz = Math.sin(this.yaw) * speed;
    const ty = this.altitude();
    this.vy = clamp(ty - this.y, -C.sinkRate, C.sinkRate);
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
  }

  private stepHatch(h: number) {
    const C = TUNING.enemies.carrier;
    if (this.state === 'approach') return;
    if (this.hatchIsOpen) {
      this.hatchOpenT -= h;
      this.hatchGap -= h;
      if (this.hatchOut < C.hatchSwarmers && this.hatchGap <= 0) {
        const o = this.partPos('hatch', tmpP);
        const id = this.combat.spawn('swarmer', o.x, o.y - 2, o.z, { wave: this.wave, hpMul: this.swarmHp, yaw: this.yaw });
        if (id >= 0) this.hatchOut++;
        this.hatchGap = C.hatchSpawnGap;
      }
      if (this.hatchOpenT <= 0) {
        this.removePart('hatch');
        this.nextHatch = C.hatchEvery - C.hatchOpen;
        this.events.push({ kind: 'hatchClose', destroyed: false });
      }
      return;
    }
    if (this.hatchDownT > 0) {
      this.hatchDownT -= h;
      if (this.hatchDownT <= 0) { this.hatchDownT = 0; this.nextHatch = 0; }
      return;
    }
    this.nextHatch -= h;
    if (this.nextHatch <= 0) this.openHatch();
  }

  private openHatch() {
    const C = TUNING.enemies.carrier;
    this.spawnPart('hatch');
    if (this.ids.hatch < 0) { this.nextHatch = C.hatchRetry; return; }
    this.hatchOpenT = C.hatchOpen; this.hatchOut = 0; this.hatchGap = C.hatchFirstGap;
    this.hatches++;
    this.events.push({ kind: 'hatchOpen' });
  }

  /**
   * Bombenteppich (8.2): Kurs auf den Herzstein; sobald der Aufschlagpunkt der Bombe k (Wurf jetzt + k · Abstand) den Herzstein
   * erreicht, fällt die Reihe – zentriert auf den Herzstein. Bodenkreise carpetWarn s vorher (Vorhersage geradeaus).
   */
  private stepCarpet(h: number) {
    const C = TUNING.enemies.carrier;
    // Abstand Beginn zu Beginn (der Überflug zählt mit)
    if (this.state === 'orbit' || this.state === 'carpet') this.nextCarpet -= h;
    if (this.state === 'orbit') {
      if (this.nextCarpet <= 0) {
        this.nextCarpet = this.phase === 3 ? C.carpetEveryP3 : C.carpetEvery;
        this.state = 'carpet'; this.carpetI = -1; this.carpetWarned = false; this.carpetT = 0; this.carpetLeg = 0;
        const a = this.orbitA + C.carpetEntryDeg * DEG;
        this.carpetEx = Math.cos(a) * C.carpetEntryR; this.carpetEz = Math.sin(a) * C.carpetEntryR;
      }
      return;
    }
    if (this.state !== 'carpet') return;
    const B = TUNING.enemies.bomb, n = C.carpetBombs;
    const yb = this.y - B.dropOffset;
    const T = Math.sqrt(Math.max(0, 2 * (yb - this.combat.world.heartBase) / B.gravity));
    const hx = Math.cos(this.yaw), hz = Math.sin(this.yaw);
    // gleicher Bodenabstand der Bomben auch nach zerstörten Segelwerken (langsamer ⇒ längerer Takt, nicht dichtere Reihe)
    const gap = C.carpetSpacing * C.speed / Math.max(1e-6, this.v);
    if (this.carpetI < 0) {
      this.carpetT += h;
      // zu lange ohne gerade Linie: zurück auf die Bahn, nächster Versuch nach dem Abstand
      // Review M7 (4): carpetGiveUp > Abstand – ohne Anheben begänne gleich nach der Rückkehr auf die Bahn der nächste Anflug.
      // Frist in Flugstrecke: langsamer Träger (Segelwerke zerstört) bekommt entsprechend länger (sonst bricht jeder zweite ab)
      if (this.carpetT > C.carpetGiveUp * C.speed / Math.max(1e-6, this.v)) {
        this.carpetI = n; this.carpetGiveUps++;
        this.nextCarpet = Math.max(this.nextCarpet, this.phase === 3 ? C.carpetEveryP3 : C.carpetEvery);
        return;
      }
      // Abstand längs des Kurses bis über den Herzstein, abzüglich Wurfweite; Reihe mittig. Erst scharf, wenn der Kurs auf den
      // Herzstein zeigt (seitlich ≤ carpetLateral) – sonst kreist er weiter darauf zu
      const along = -(this.x * hx + this.z * hz) - this.v * T;
      const lead = ((n - 1) / 2) * gap * this.v;
      const lat = Math.abs(this.x * hz - this.z * hx);
      if (this.carpetLeg === 0 || lat >= C.carpetLateral || along + this.v * T < 0) { this.carpetWarned = false; return; }
      if (!this.carpetWarned && along - lead <= C.carpetWarn * this.v && along - lead > (C.carpetWarn - C.carpetWarnWindow) * this.v) {
        this.carpetWarned = true;
        const t0 = Math.max(0, (along - lead) / Math.max(1e-6, this.v));
        for (let k = 0; k < n; k++) {
          const d = this.v * (t0 + T + k * gap);
          this.carpetPts[k * 3] = this.x + hx * d; this.carpetPts[k * 3 + 1] = this.combat.world.heartBase; this.carpetPts[k * 3 + 2] = this.z + hz * d;
        }
        this.events.push({ kind: 'carpetWarn', pts: this.carpetPts, n });
      }
      if (along - lead <= 0) {
        // zu nah, um die Reihe mittig zu legen (Kurs erst spät ausgerichtet): weiter darüber hinweg und erneut anfliegen
        if (this.carpetWarned) { this.carpetI = 0; this.carpetGap = 0; this.carpets++; }
      }
      return;
    }
    if (this.carpetI < n) {
      this.carpetGap -= h;
      if (this.carpetGap <= 0) {
        // Review M7 (5): Wurf auf den angekündigten Bodenkreis – Kurs-Abweichung seit der Warnung und Böen-Versatz vorgehalten
        const k3 = this.carpetI * 3, st = this.sim.storm, tf = Math.max(1e-3, T);
        const drift = st.bombDrift(tf, TUNING.physics.fixedStep);
        const bvx = (this.carpetPts[k3] - this.x - st.ux * drift) / tf, bvz = (this.carpetPts[k3 + 2] - this.z - st.uz * drift) / tf;
        this.combat.dropBombAt(this.x, yb, this.z, bvx, bvz, this.wave, C.carpetBombMul);
        this.events.push({ kind: 'carpetDrop', i: this.carpetI });
        this.carpetI++;
        this.carpetGap += gap;
      }
    }
  }

  /** Blitzruf (8.2): Segel leuchten callGlow s vorher, dann callStrikes Blitzmale auf verschiedene Gebäude, Einschlag nach callWarn s */
  private stepCall(h: number) {
    const C = TUNING.enemies.carrier;
    if (this.callT >= 0) {
      this.callT -= h;
      if (this.callT <= 0) {
        this.callT = -1;
        const mul = this.sim.waveHardness;
        for (let i = 0; i < this.callN; i++) this.combat.strikeImpact(this.callTargets[i], mul);
        this.callN = 0;
      }
    }
    if (this.state === 'approach' || this.podsUp <= 0) { this.glowT = 0; return; }
    if (this.glowT > 0) this.glowT = Math.max(0, this.glowT - h);
    this.nextCall -= h;
    if (this.nextCall <= C.callGlow && this.glowT <= 0 && this.nextCall > 0) { this.glowT = this.nextCall; this.events.push({ kind: 'callGlow' }); }
    if (this.nextCall > 0 || this.callT >= 0) return;
    this.nextCall = callInterval(this.podsUp);
    let n = 0;
    for (let i = 0; i < C.callStrikes; i++) {
      if (!this.combat.pickCallStrike(this.callTargets[n], this.rng, this.callFrom, n, C.callWarn)) break;
      this.callFrom[n] = this.callTargets[n].from;
      n++;
    }
    for (let i = n; i < this.callFrom.length; i++) this.callFrom[i] = -1;
    if (n === 0) return;
    this.callN = n; this.callT = C.callWarn; this.calls++;
    this.events.push({ kind: 'call', n });
  }
}

const tmpP = { x: 0, y: 0, z: 0 };
