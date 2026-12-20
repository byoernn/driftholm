import { TUNING } from '../config/tuning';
import { windAt } from './wind';
import { Belt } from './belt';
import { socketBlocked } from './geometry';
import { allowedOnSocket, buildingStats, relicKey, type BuildingType, type RelicKey, type Variant } from './types';

/**
 * Aufbau-Simulation (M2): Sockel, Bauzustände, Energie, Gürtel, abgelegte Relikte, Reparatur, Relikt-Rückkehr.
 * Rein logisch, ohne Three.js/DOM – läuft im festen Physikschritt (Simulationszeit) und ist unit-testbar.
 * Ablauf je Schritt nach Spezifikation 3.3: beginStep (Erzeugung, Pylone) → payShot (Türme) → endStep (Bau/Reparatur, Abriss, Timer).
 */

export type SocketState = 'empty' | 'building' | 'ready' | 'demolishing';

export interface SocketSim {
  id: number; x: number; z: number;
  state: SocketState;
  type: BuildingType | null;
  variant: Variant | null;
  /** building: Baufortschritt 0..1; demolishing: Abrissfortschritt 0..1 */
  progress: number;
  /** bereits in den Bau geflossene Energie */
  drawn: number;
  hp: number;
  /** Reparatur läuft */
  repairing: boolean;
  /** Pylon vom Spieler eingeschaltet */
  on: boolean;
  /** Pylon hat Strom (Kuppel sichtbar) */
  powered: boolean;
  /** ohne Relikt/Energie gebaut (Debug) */
  free: boolean;
  /** Bau/Reparatur bekam im letzten Schritt weniger Energie als gewünscht (pausiert/verlangsamt) */
  waiting: boolean;
  /** M3: Turm feuert unbemannt automatisch (je Sockel gespeichert, Standard an) */
  auto: boolean;
  /** M3: Schaden an einer Baustelle (HP = max(minSiteHp, Fortschritt × max HP) − siteDamage) */
  siteDamage: number;
}

/** Missionsphasen (M3 4.1). */
export type MissionPhase = 'calm' | 'warning' | 'attack' | 'won' | 'lost';

/** Gespeicherter Missionsstand (M3 10); Laufzeit der Welle (Gegner, Gruppen) wird nie gespeichert. */
export interface MissionData {
  id: string;
  /** abgeschlossene Wellen 0..5 */
  wavesDone: number;
  phase: MissionPhase;
  /** Restzeit der Phase (s, Simulationszeit) */
  timer: number;
  stats: { kills: number; escaped: number; lost: number; time: number };
}

/** Gleiter-Zustand im Speicherstand (M3 6/10) – die Flug-Logik liefert ein eigenes Arbeitspaket. */
export interface GliderData { state: 'docked' | 'rebuilding'; hp: number; rebuildLeft: number }

export function freshMission(): MissionData {
  return { id: TUNING.mission.id, wavesDone: 0, phase: 'calm', timer: TUNING.waves.calmFirst * TUNING.mission.difficulty.calmMul, stats: { kills: 0, escaped: 0, lost: 0, time: 0 } };
}

export type SimEvent =
  | { kind: 'buildStart'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'buildDone'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'demolishStart'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'demolishDone'; socket: number; type: BuildingType; variant: Variant; refund: number; relicBack: boolean }
  | { kind: 'cancel'; socket: number; type: BuildingType; variant: Variant; refund: number }
  | { kind: 'destroyed'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'repairStart'; socket: number }
  | { kind: 'repairDone'; socket: number }
  | { kind: 'relicReturned'; key: RelicKey; socket: number }
  | { kind: 'relicOverflow'; key: RelicKey; socket: number }
  | { kind: 'collected'; id: string; key: RelicKey }
  | { kind: 'pickedUp'; key: RelicKey }
  | { kind: 'beltFull'; key: RelicKey; spawn: string | null; reason: 'stack' | 'slots' }
  | { kind: 'dropped'; key: RelicKey }
  /** Schildpylon bei leerem Speicher automatisch abgeschaltet (Spezifikation 3.3) */
  | { kind: 'pylonAutoOff'; socket: number }
  /** M3: Baustelle durch Treffer zerstört (Relikt zurück wie Bauabbruch, Energie verloren) */
  | { kind: 'siteDestroyed'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'heartRepairStart' }
  | { kind: 'heartRepairDone' }
  /** M3: Gleiter am Steg nachgebaut */
  | { kind: 'gliderRebuilt' };

export interface CrystalReturn { key: RelicKey; remaining: number; socket: number }

/** Abgelegtes Relikt (Spezifikation 5.2). */
export interface DroppedRelic {
  key: RelicKey; x: number; y: number; z: number;
  /** Simulationszeit seit dem Ablegen */
  age: number;
  /** Figur hat den Aufsammelradius seit dem Ablegen verlassen */
  left: boolean;
  /** Wellen-Belohnung (wird bei vollem Boden nie zugunsten eines normalen Relikts verdrängt) */
  reward?: boolean;
}

/** Fundort mit Weltposition (vom Aufrufer gesetzt, da abhängig von der Inselgeometrie). */
export interface SpawnPoint { id: string; x: number; y: number; z: number; type: BuildingType; variant: Variant }

export interface EnergySnapshot {
  stored: number; capacity: number; income: number; drain: number; net: number; netSmoothed: number; wind: number; starved: boolean;
}

export interface BuildOptions {
  instant?: boolean;
  free?: boolean;
  /** Position der Figur (horizontal) – blockiert Sockel in ihrer Nähe */
  player?: { x: number; z: number } | null;
}

export type BuildRefusal = 'none' | 'occupied' | 'unsuitable' | 'blocked' | 'noRelic' | 'invalid';

const EPS = 1e-9;

export class BaseSim {
  sockets: SocketSim[] = [];
  readonly belt = new Belt();
  dropped: DroppedRelic[] = [];
  collected = new Set<string>();
  crystalReturns: CrystalReturn[] = [];
  /** Fundorte mit Weltposition (für pickup) */
  spawns: SpawnPoint[] = [];
  /** Bodenhöhe der Heimatinsel (für abgelegte Relikte); Standard 0 für Tests */
  groundAt: (x: number, z: number) => number = () => 0;
  stored = 0;
  /** Spielzeit der Simulation (s) – Grundlage für wind(t) */
  time = 0;
  windOverride: number | null = null;
  /** Zeitreserve-Fortschritt (Spezifikation 6.6): Kapazität (s) und Aufladerate (s/s) – Laufzeitwerte im Speicherstand */
  reserveMax: number = TUNING.time.reserve.max;
  reserveRegen: number = TUNING.time.reserve.regenPerSec;
  /** momentane Raten des letzten Schritts (E/s) */
  income = 0;
  drain = 0;
  net = 0;
  netSmoothed = 0;
  starved = false;
  /** vom Aufrufer je Schritt gesetzt: besetzter Turm feuert im Notbetrieb */
  turretStarved = false;
  /** Ereignisse für Darstellung/Ton/Speichern; Aufrufer leert die Liste */
  events: SimEvent[] = [];
  /** M3: Herzstein (Mitte 0/0) – HP und laufende Reparatur */
  heartHp: number = TUNING.heart.hp;
  heartRepairing = false;
  heartWaiting = false;
  /** M3: Missionsstand (Logik in mission.ts) */
  mission: MissionData = freshMission();
  /** M3: Gleiter-Zustand (gespeichert; Flug läuft in systems/glider.ts) */
  glider: GliderData = { state: 'docked', hp: TUNING.glider.hp, rebuildLeft: 0 };
  /** Laufzeit (vom Spiel je Schritt gesetzt): Gleiter liegt am Steg (Selbstreparatur, Nachbesserung M3) */
  gliderAtPad = true;
  /** Gleiter-Reparatur am Steg wartet auf Energie */
  gliderWaiting = false;
  /** M3: Wellen-Checkpoint (vollständiger v3-Stand ohne eigenen Checkpoint) oder null */
  checkpoint: Record<string, unknown> | null = null;

  private stepProduced = 0;
  private stepConsumed = 0;

  constructor() { this.reset(); }

  /** Frischer Spielstand (Spezifikation 2.2/3.1). */
  reset() {
    this.sockets = TUNING.build.sockets.map((s) => ({
      id: s.id, x: s.x, z: s.z, state: 'empty' as SocketState, type: null, variant: null,
      progress: 0, drawn: 0, hp: 0, repairing: false, on: false, powered: false, free: false, waiting: false, auto: true, siteDamage: 0,
    }));
    for (const s of TUNING.build.sockets) {
      if (s.prebuilt) this.finishBuild(this.sockets[s.id], s.prebuilt as BuildingType, 'crystal', false, false);
    }
    this.belt.reset();
    this.dropped = [];
    this.collected.clear();
    this.crystalReturns = [];
    this.stored = TUNING.energy.startStored;
    this.time = 0;
    this.windOverride = null;
    this.reserveMax = TUNING.time.reserve.max;
    this.reserveRegen = TUNING.time.reserve.regenPerSec;
    this.income = this.drain = this.net = this.netSmoothed = 0;
    this.starved = false;
    this.turretStarved = false;
    this.events = [];
    this.heartHp = TUNING.heart.hp;
    this.heartRepairing = false;
    this.heartWaiting = false;
    this.mission = freshMission();
    this.glider = { state: 'docked', hp: TUNING.glider.hp, rebuildLeft: 0 };
    this.checkpoint = null;
  }

  get wind(): number { return this.windOverride ?? windAt(this.time); }

  get capacity(): number {
    let c: number = TUNING.energy.baseCapacity;
    for (const s of this.sockets) {
      if ((s.state === 'ready' || s.state === 'demolishing') && s.type === 'generator') c += buildingStats('generator', s.variant!).capacity;
    }
    return c;
  }

  count(key: RelicKey): number { return this.belt.count(key); }

  /** Gürtel ändern (Debug giveRelic): n > 0 nimmt auf (soweit Platz), n < 0 entfernt. Gibt die tatsächliche Änderung zurück. */
  addRelic(key: RelicKey, n = 1): number {
    if (n >= 0) return this.belt.add(key, n);
    return -this.belt.remove(key, -n);
  }

  /**
   * Relikt kehrt zurück (Abriss, Abbruch, Kristall-Rückkehr). Passt es nicht in den Gürtel, wird es
   * schwebend am Sockelrand (zur Inselmitte hin) abgelegt – nie verloren (Spezifikation 2.2).
   */
  giveBack(key: RelicKey, socket: number) {
    if (this.belt.add(key, 1) === 1) return;
    const s = this.sockets[socket];
    const len = Math.hypot(s.x, s.z) || 1;
    const off = TUNING.build.socketRadius + TUNING.relics.pickupRadius + 0.3;
    const x = s.x - (s.x / len) * off, z = s.z - (s.z / len) * off;
    // Abgelegte Relikte vom Sockel sind sofort wieder aufsammelbar, sobald man herangeht
    this.dropped.push({ key, x, y: this.groundAt(x, z) + TUNING.relics.floatHeight, z, age: TUNING.belt.dropPickupDelay, left: true });
    this.events.push({ kind: 'relicOverflow', key, socket });
  }

  /** Relikte im Kreis (Radius r) um (cx, cz) ablegen – sofort wieder aufsammelbar (Gürtel verkleinert, Laden). */
  dropAround(keys: readonly RelicKey[], cx: number, cz: number, r: number) {
    keys.forEach((key, i) => {
      const a = (i / Math.max(1, keys.length)) * Math.PI * 2;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      this.dropped.push({ key, x, y: this.groundAt(x, z) + TUNING.relics.floatHeight, z, age: TUNING.belt.dropPickupDelay, left: true });
    });
  }

  /** Gürtel-Fortschritt setzen (Debug setBelt; ab M4 Erweiterungen). Überzähliges wird bei (cx, cz) abgelegt. */
  setBelt(slots: number, stackLimit: number, cx: number = TUNING.player.spawnX, cz: number = TUNING.player.spawnZ): number {
    const spill = this.belt.setCapacity(slots, stackLimit);
    this.dropAround(spill, cx, cz, TUNING.save.migrateDropRadius);
    return spill.length;
  }

  /** Momentane Erzeugung in E/s (ohne Kappung). */
  productionRate(): number {
    let inc: number = TUNING.energy.baseIncome;
    const w = this.wind;
    for (const s of this.sockets) {
      if (s.state !== 'ready') continue;
      if (s.type === 'windmill') inc += buildingStats('windmill', s.variant!).output * w;
      else if (s.type === 'generator') inc += buildingStats('generator', s.variant!).output;
    }
    return inc;
  }

  /** Momentaner Dauerverbrauch (eingeschaltete, versorgte Pylone) in E/s. */
  pylonDrainRate(): number {
    let d = 0;
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) d += TUNING.build.buildings.pylon.drain;
    return d;
  }

  /** Schritt 1 + 2: Erzeugung, Schildpylone. */
  beginStep(h: number) {
    this.stepConsumed = 0;
    const cap = this.capacity;
    const inc = this.productionRate();
    this.income = inc;
    const before = this.stored;
    this.stored = Math.min(this.stored + h * inc, cap);
    this.stepProduced = Math.max(0, this.stored - before);

    // Pylone (Entscheidung Producer, QA F2): eingeschaltete Pylone ziehen; reicht der Speicher nicht, schalten sie sich
    // automatisch ab (on = false) und ziehen nichts mehr – keine Sackgasse. Wiedereinschalten nur von Hand.
    let n = 0;
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) n++;
    if (n > 0) {
      const need = n * TUNING.build.buildings.pylon.drain * h;
      if (this.stored >= need) {
        this.stored -= need; this.stepConsumed += need;
        for (const s of this.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) s.powered = true;
      } else {
        this.stepConsumed += this.stored;
        this.stored = 0;
        for (const s of this.sockets) {
          if (s.state !== 'ready' || s.type !== 'pylon' || !s.on) continue;
          s.on = false; s.powered = false;
          this.events.push({ kind: 'pylonAutoOff', socket: s.id });
        }
      }
    }
  }

  /** Schritt 3: ein Turmschuss. true = bezahlt; false = Notbetrieb (keine Energie). */
  payShot(): boolean {
    const c = TUNING.build.buildings.turret.energyPerShot;
    if (this.stored >= c) { this.stored -= c; this.stepConsumed += c; return true; }
    return false;
  }

  /** Reicht der Speicher für einen bezahlten Schuss? */
  canPayShot(): boolean { return this.stored >= TUNING.build.buildings.turret.energyPerShot; }

  /** Energie je HP bei der Reparatur. */
  private repairCostPerHp(s: SocketSim): number {
    const st = buildingStats(s.type!, s.variant!);
    return (TUNING.build.repair.costFraction * st.cost) / st.hp;
  }

  /** Gesamtkosten einer Reparatur von jetzt bis voll (für Menütexte). */
  repairCost(id: number): number {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready') return 0;
    return this.repairCostPerHp(s) * (buildingStats(s.type!, s.variant!).hp - s.hp);
  }

  /** Schritt 4 + 5: Bau und Reparatur (anteilig), Abriss, Relikt-Rückkehr, Zeit, Bilanz. */
  endStep(h: number) {
    const hpRate = TUNING.build.repair.hpPerSec;
    // Wunsch je Baustelle/Reparatur, bei Mangel anteilig (gleichrangig)
    let want = 0;
    for (const s of this.sockets) {
      if (s.state === 'building' && !s.free) {
        const st = buildingStats(s.type!, s.variant!);
        want += Math.min((st.cost / st.buildTime) * h, Math.max(0, st.cost - s.drawn));
      } else if (s.state === 'ready' && s.repairing) {
        const st = buildingStats(s.type!, s.variant!);
        want += Math.min(hpRate * h, st.hp - s.hp) * this.repairCostPerHp(s);
      }
    }
    // Herzstein-Reparatur gleichrangig mit Bauten (M3 2)
    const H = TUNING.heart;
    const heartWant = this.heartRepairing ? Math.min(H.repairHpPerSec * h, H.hp - this.heartHp) * H.repairCostPerHp : 0;
    want += heartWant;
    // Gleiter-Nachbau am Steg gleichrangig (M3 6.4): rebuildCost über rebuildTime
    const GL = TUNING.glider, gRate = GL.rebuildCost / GL.rebuildTime;
    const gliderWant = this.glider.state === 'rebuilding' ? Math.min(gRate * h, this.glider.rebuildLeft * gRate) : 0;
    want += gliderWant;
    // Beschädigter Gleiter am Steg repariert sich selbst (Nachbesserung M3): dockRepairHpPerSec, dockRepairCostPerHp, gleichrangig
    const gRepair = this.glider.state === 'docked' && this.gliderAtPad && this.glider.hp < GL.hp
      ? Math.min(GL.dockRepairHpPerSec * h, GL.hp - this.glider.hp) * GL.dockRepairCostPerHp : 0;
    want += gRepair;
    const ratio = want > 0 ? Math.min(1, this.stored / want) : 0;
    if (this.heartRepairing) {
      const got = heartWant * ratio;
      this.stored -= got;
      this.stepConsumed += got;
      this.heartWaiting = got < heartWant - EPS;
      this.heartHp = Math.min(H.hp, this.heartHp + got / H.repairCostPerHp);
      if (H.hp - this.heartHp <= 1e-7) {
        this.heartHp = H.hp; this.heartRepairing = false; this.heartWaiting = false;
        this.events.push({ kind: 'heartRepairDone' });
      }
    }
    this.gliderWaiting = false;
    if (gRepair > 0) {
      const got = gRepair * ratio;
      this.stored -= got;
      this.stepConsumed += got;
      this.gliderWaiting = got < gRepair - EPS;
      this.glider.hp = Math.min(GL.hp, this.glider.hp + got / GL.dockRepairCostPerHp);
      if (GL.hp - this.glider.hp <= 1e-7) this.glider.hp = GL.hp;
    }
    if (this.glider.state === 'rebuilding') {
      const got = gliderWant * ratio;
      this.stored -= got;
      this.stepConsumed += got;
      this.glider.rebuildLeft = Math.max(0, this.glider.rebuildLeft - got / gRate);
      if (this.glider.rebuildLeft <= 1e-7) {
        this.glider = { state: 'docked', hp: GL.hp, rebuildLeft: 0 };
        this.events.push({ kind: 'gliderRebuilt' });
      }
    }
    for (const s of this.sockets) {
      if (s.state === 'building') {
        const st = buildingStats(s.type!, s.variant!);
        if (s.free) {
          s.progress = Math.min(1, s.progress + h / st.buildTime);
          s.waiting = false;
          if (s.progress >= 1 - EPS) this.finishBuild(s, s.type!, s.variant!, true, true);
          continue;
        }
        const w = Math.min((st.cost / st.buildTime) * h, Math.max(0, st.cost - s.drawn));
        const got = w * ratio;
        s.drawn += got;
        this.stored -= got;
        this.stepConsumed += got;
        s.waiting = got < w - EPS;
        s.progress = Math.min(1, s.drawn / st.cost);
        if (st.cost - s.drawn <= 1e-7) this.finishBuild(s, s.type!, s.variant!, false, true);
      } else if (s.state === 'ready' && s.repairing) {
        const st = buildingStats(s.type!, s.variant!);
        const cph = this.repairCostPerHp(s);
        const w = Math.min(hpRate * h, st.hp - s.hp) * cph;
        const got = w * ratio;
        this.stored -= got;
        this.stepConsumed += got;
        s.waiting = got < w - EPS;
        s.hp = Math.min(st.hp, s.hp + got / cph);
        if (st.hp - s.hp <= 1e-7) {
          s.hp = st.hp; s.repairing = false; s.waiting = false;
          this.events.push({ kind: 'repairDone', socket: s.id });
        }
      }
    }
    if (this.stored < 0) this.stored = 0;

    // Abriss
    for (const s of this.sockets) {
      if (s.state !== 'demolishing') continue;
      s.progress = Math.min(1, s.progress + h / TUNING.build.demolishTime);
      if (s.progress >= 1 - EPS) this.finishDemolish(s);
    }

    // Kristall-Relikte kehren nach Zerstörung zurück
    for (let i = this.crystalReturns.length - 1; i >= 0; i--) {
      const r = this.crystalReturns[i];
      r.remaining -= h;
      if (r.remaining <= EPS) {
        this.crystalReturns.splice(i, 1);
        this.giveBack(r.key, r.socket);
        this.events.push({ kind: 'relicReturned', key: r.key, socket: r.socket });
      }
    }

    for (const d of this.dropped) d.age += h;

    this.time += h;
    this.drain = this.stepConsumed / h;
    this.net = (this.stepProduced - this.stepConsumed) / h;
    this.netSmoothed += (this.net - this.netSmoothed) * (1 - Math.exp(-h / TUNING.energy.balanceSmoothing));
    let waiting = false, pylonOff = false;
    for (const s of this.sockets) {
      if ((s.state === 'building' || (s.state === 'ready' && s.repairing)) && s.waiting) waiting = true;
      if (this.heartRepairing && this.heartWaiting) waiting = true;
      if (this.gliderWaiting) waiting = true;
      if (s.state === 'ready' && s.type === 'pylon' && s.on && !s.powered) pylonOff = true;
    }
    this.starved = this.stored < TUNING.energy.emptyEpsilon && (waiting || pylonOff || this.turretStarved);
  }

  /** Kompletter Schritt ohne Turmschüsse (Tests, Laden). */
  step(h: number) { this.beginStep(h); this.endStep(h); }

  setEnergy(n: number) { this.stored = Math.max(0, Math.min(this.capacity, n)); }

  /** Grund, warum auf dem Sockel nicht gebaut werden kann ('none' = erlaubt). */
  buildRefusal(id: number, type: BuildingType, variant: Variant, opts: BuildOptions = {}): BuildRefusal {
    const s = this.sockets[id];
    if (!s) return 'invalid';
    if (s.state !== 'empty') return 'occupied';
    if (!allowedOnSocket(type, id)) return 'unsuitable';
    if (opts.player && socketBlocked(opts.player.x, opts.player.z, s.x, s.z)) return 'blocked';
    if (!opts.free && this.count(relicKey(type, variant)) <= 0) return 'noRelic';
    return 'none';
  }

  canBuild(id: number, type: BuildingType, variant: Variant, opts: BuildOptions = {}): boolean {
    return this.buildRefusal(id, type, variant, opts) === 'none';
  }

  /** Bau auf einem leeren Sockel starten; bindet ein Relikt aus dem Gürtel (außer `free`). */
  build(id: number, type: BuildingType, variant: Variant, opts: BuildOptions = {}): boolean {
    const free = !!opts.free;
    if (!this.canBuild(id, type, variant, opts)) return false;
    const s = this.sockets[id];
    if (!free) this.belt.remove(relicKey(type, variant), 1);
    this.startBuild(s, type, variant, free);
    if (opts.instant) this.finishBuild(s, type, variant, free, true);
    return true;
  }

  /** Abriss eines fertigen Gebäudes bzw. Abbruch einer Baustelle. */
  demolish(id: number, opts: { instant?: boolean } = {}): boolean {
    const s = this.sockets[id];
    if (!s) return false;
    if (s.state === 'building') return this.cancelBuild(s);
    if (s.state !== 'ready') return false;
    this.startDemolish(s);
    if (opts.instant) this.finishDemolish(s);
    return true;
  }

  /** Reparatur starten (nur fertiges, beschädigtes Gebäude ohne laufende Reparatur). */
  repair(id: number): boolean {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready' || s.repairing) return false;
    if (s.hp >= buildingStats(s.type!, s.variant!).hp - 1e-9) return false;
    s.repairing = true;
    this.events.push({ kind: 'repairStart', socket: id });
    return true;
  }

  /** Rückgabe beim Abriss (für Menü-Infotext). */
  demolishRefund(type: BuildingType, variant: Variant): number {
    return buildingStats(type, variant).cost * TUNING.build.demolishRefund;
  }

  togglePylon(id: number): boolean {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready' || s.type !== 'pylon') return false;
    s.on = !s.on;
    // Einschalten: Kuppel an, sofern Energie da ist; sonst schaltet er sich im nächsten Schritt wieder ab
    if (s.on) s.powered = this.stored > TUNING.energy.emptyEpsilon;
    else s.powered = false;
    return true;
  }

  /** Schaden (M2 nur über Debug). HP 0 → Zerstörung, Relikt nach Tabelle 2.2. */
  damage(id: number, hp: number): boolean {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready') return false;
    s.hp = Math.max(0, s.hp - hp);
    if (s.hp > 0) return true;
    const type = s.type!, variant = s.variant!;
    if (variant === 'crystal') this.crystalReturns.push({ key: relicKey(type, variant), remaining: TUNING.build.crystalReturnTime, socket: s.id });
    this.clear(s);
    this.events.push({ kind: 'destroyed', socket: s.id, type, variant });
    return true;
  }

  /**
   * M3: Treffer an einem Sockel – fertiges Gebäude wie damage(), Baustelle nach M3 3.4 (HP = Fortschritt × max HP,
   * mindestens combat.minSiteHp; zerstört → Relikt zurück wie Bauabbruch, gezogene Energie verloren). true = Ziel existierte.
   */
  hitSocket(id: number, hp: number): boolean {
    const s = this.sockets[id];
    if (!s) return false;
    if (s.state === 'ready') return this.damage(id, hp);
    if (s.state !== 'building') return false;
    s.siteDamage += hp;
    if (this.siteHp(s) > 0) return true;
    const type = s.type!, variant = s.variant!, free = s.free;
    this.clear(s);
    this.events.push({ kind: 'siteDestroyed', socket: s.id, type, variant });
    if (!free) this.giveBack(relicKey(type, variant), s.id);
    return true;
  }

  /** Aktuelle HP einer Baustelle (M3 3.4). */
  siteHp(s: SocketSim): number {
    const max = buildingStats(s.type!, s.variant!).hp;
    return Math.max(TUNING.combat.minSiteHp, s.progress * max) - s.siteDamage;
  }

  /** Herzstein: Reparatur starten (nur beschädigt, nicht schon laufend). */
  repairHeart(): boolean {
    if (this.heartRepairing || this.heartHp >= TUNING.heart.hp - 1e-9 || this.heartHp <= 0) return false;
    this.heartRepairing = true;
    this.events.push({ kind: 'heartRepairStart' });
    return true;
  }

  /** Kosten einer Herzstein-Reparatur bis voll (E). */
  heartRepairCost(): number { return (TUNING.heart.hp - this.heartHp) * TUNING.heart.repairCostPerHp; }

  /** Schaden am Herzstein (ohne Kuppel – die rechnet combat.ts). Gibt den tatsächlichen Schaden zurück. */
  damageHeart(hp: number): number {
    const d = Math.min(this.heartHp, Math.max(0, hp));
    this.heartHp -= d;
    if (this.heartHp <= 0) { this.heartHp = 0; this.heartRepairing = false; this.heartWaiting = false; }
    return d;
  }

  /** Beute/Belohnung gutschreiben (gedeckelt durch die Kapazität). Gibt die tatsächliche Gutschrift zurück. */
  credit(e: number): number {
    const before = this.stored;
    this.stored = Math.min(this.capacity, this.stored + Math.max(0, e));
    return this.stored - before;
  }

  /** Energie direkt abbuchen (Kuppel-Absorption). false, wenn der Speicher nicht reicht (dann nichts abgebucht). */
  spend(e: number): boolean {
    if (this.stored + 1e-9 < e) return false;
    this.stored = Math.max(0, this.stored - e);
    this.stepConsumed += e;
    return true;
  }

  /** Pylon wegen leeren Speichers abschalten (M2 3.3 Schritt 2, M3 5.3). */
  pylonOff(id: number) {
    const s = this.sockets[id];
    if (!s || s.type !== 'pylon' || !s.on) return;
    s.on = false; s.powered = false;
    this.events.push({ kind: 'pylonAutoOff', socket: id });
  }

  /** Turm-Automatik schalten (M3 5.1). */
  setTurretAuto(id: number, on: boolean): boolean {
    const s = this.sockets[id];
    if (!s || s.type !== 'turret' || (s.state !== 'ready' && s.state !== 'building')) return false;
    s.auto = on;
    return true;
  }

  /** Fundort-Relikt aufsammeln (einmalig). 'full' = kein Platz im Gürtel, Relikt bleibt liegen. */
  collect(id: string, type: BuildingType, variant: Variant): 'ok' | 'full' | 'already' {
    if (this.collected.has(id)) return 'already';
    const key = relicKey(type, variant);
    if (!this.belt.canAdd(key)) { this.events.push({ kind: 'beltFull', key, spawn: id, reason: this.belt.fullReason(key) ?? 'slots' }); return 'full'; }
    this.collected.add(id);
    this.belt.add(key, 1);
    this.events.push({ kind: 'collected', id, key });
    return 'ok';
  }

  /** Aufsammeln für Fundorte und abgelegte Relikte an der Spielerposition (Spielermitte). Gibt die Zahl der Aufnahmen zurück. */
  pickupAt(px: number, py: number, pz: number): number {
    const R = TUNING.relics;
    const near = (x: number, y: number, z: number) => Math.hypot(px - x, pz - z) <= R.pickupRadius && Math.abs(py - y) <= R.pickupHeight;
    let n = 0;
    for (const sp of this.spawns) {
      if (this.collected.has(sp.id) || !near(sp.x, sp.y, sp.z)) continue;
      if (this.collect(sp.id, sp.type, sp.variant) === 'ok') n++;
    }
    for (let i = this.dropped.length - 1; i >= 0; i--) {
      const d = this.dropped[i];
      const inside = near(d.x, d.y, d.z);
      if (!inside) { d.left = true; continue; }
      if (!this.droppedPickable(d)) continue;
      if (!this.belt.canAdd(d.key)) { this.events.push({ kind: 'beltFull', key: d.key, spawn: null, reason: this.belt.fullReason(d.key) ?? 'slots' }); continue; }
      this.belt.add(d.key, 1);
      this.dropped.splice(i, 1);
      this.events.push({ kind: 'pickedUp', key: d.key });
      n++;
    }
    return n;
  }

  droppedPickable(d: DroppedRelic): boolean {
    return d.left && d.age >= TUNING.belt.dropPickupDelay - 1e-9;
  }

  /** Relikt des Gürtelplatzes an (x, y, z) ablegen (Prüfung „steht auf der Heimatinsel“ macht der Aufrufer). */
  drop(slot: number, x: number, y: number, z: number): boolean {
    const s = this.belt.slots[slot];
    if (!s) return false;
    const key = s.key;
    this.belt.removeAt(slot, 1);
    this.dropped.push({ key, x, y, z, age: 0, left: false });
    this.events.push({ kind: 'dropped', key });
    return true;
  }

  energySnapshot(): EnergySnapshot {
    return {
      stored: this.stored, capacity: this.capacity, income: this.income, drain: this.drain,
      net: this.net, netSmoothed: this.netSmoothed, wind: this.wind, starved: this.starved,
    };
  }

  // ---------- intern ----------

  private startBuild(s: SocketSim, type: BuildingType, variant: Variant, free: boolean) {
    s.state = 'building'; s.type = type; s.variant = variant;
    s.progress = 0; s.drawn = 0; s.hp = 0; s.repairing = false; s.on = false; s.powered = false; s.free = free; s.waiting = false;
    s.siteDamage = 0; s.auto = true;
    this.events.push({ kind: 'buildStart', socket: s.id, type, variant });
  }

  private finishBuild(s: SocketSim, type: BuildingType, variant: Variant, free: boolean, emit: boolean) {
    const st = buildingStats(type, variant);
    s.state = 'ready'; s.type = type; s.variant = variant;
    s.progress = 1; s.drawn = free ? 0 : st.cost; s.repairing = false; s.free = free; s.waiting = false;
    // Baustellen-Schaden nimmt das fertige Gebäude mit (anteilig), mindestens 1 HP
    s.hp = Math.max(1, st.hp - s.siteDamage); s.siteDamage = 0;
    s.on = type === 'pylon'; s.powered = type === 'pylon';
    if (emit) this.events.push({ kind: 'buildDone', socket: s.id, type, variant });
  }

  private startDemolish(s: SocketSim) {
    s.state = 'demolishing'; s.progress = 0; s.waiting = false; s.repairing = false;
    this.events.push({ kind: 'demolishStart', socket: s.id, type: s.type!, variant: s.variant! });
  }

  private finishDemolish(s: SocketSim) {
    const type = s.type!, variant = s.variant!;
    const refund = this.demolishRefund(type, variant);
    this.clear(s);
    // Kapazität ist jetzt ggf. kleiner; Überschuss verfällt
    this.stored = Math.min(this.stored + refund, this.capacity);
    const relicBack = variant === 'crystal';
    this.events.push({ kind: 'demolishDone', socket: s.id, type, variant, refund, relicBack });
    if (relicBack) this.giveBack(relicKey(type, variant), s.id);
  }

  private cancelBuild(s: SocketSim): boolean {
    const type = s.type!, variant = s.variant!;
    const refund = s.drawn * TUNING.build.cancelRefund;
    const free = s.free;
    this.clear(s);
    this.stored = Math.min(this.stored + refund, this.capacity);
    this.events.push({ kind: 'cancel', socket: s.id, type, variant, refund });
    if (!free) this.giveBack(relicKey(type, variant), s.id);
    return true;
  }

  private clear(s: SocketSim) {
    s.state = 'empty'; s.type = null; s.variant = null; s.progress = 0; s.drawn = 0; s.hp = 0;
    s.repairing = false; s.on = false; s.powered = false; s.free = false; s.waiting = false; s.auto = true; s.siteDamage = 0;
  }

  /** Abriss im Gange sofort abschließen (beim Laden). */
  completeDemolitions() {
    for (const s of this.sockets) if (s.state === 'demolishing') this.finishDemolish(s);
  }
}
