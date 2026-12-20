import { TUNING } from '../config/tuning';
import { windAt } from './wind';
import { buildingStats, relicKey, type BuildingType, type RelicKey, type Variant } from './types';

/**
 * Aufbau-Simulation (M2): Sockel, Bauzustände, Energie, Inventar, Relikt-Rückkehr.
 * Rein logisch, ohne Three.js/DOM – läuft im festen Physikschritt und ist unit-testbar.
 * Ablauf je Schritt nach Spezifikation 3.3: beginStep (Erzeugung, Pylone) → payShot (Türme) → endStep (Bau, Abriss, Timer).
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
  /** Pylon vom Spieler eingeschaltet */
  on: boolean;
  /** Pylon hat Strom (Kuppel sichtbar) */
  powered: boolean;
  /** ohne Relikt/Energie gebaut (Debug) */
  free: boolean;
  /** Umbau: nach dem Abriss automatisch zu bauen (Relikt bereits gebunden) */
  next: { type: BuildingType; variant: Variant; free: boolean } | null;
  /** Bau bekam im letzten Schritt weniger Energie als gewünscht (pausiert/verlangsamt) */
  waiting: boolean;
}

export type SimEvent =
  | { kind: 'buildStart'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'buildDone'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'demolishStart'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'demolishDone'; socket: number; type: BuildingType; variant: Variant; refund: number; relicBack: boolean }
  | { kind: 'cancel'; socket: number; type: BuildingType; variant: Variant; refund: number }
  | { kind: 'destroyed'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'relicReturned'; key: RelicKey }
  | { kind: 'collected'; id: string; key: RelicKey };

export interface CrystalReturn { key: RelicKey; remaining: number }

export interface EnergySnapshot {
  stored: number; capacity: number; income: number; drain: number; net: number; netSmoothed: number; wind: number; starved: boolean;
}

export interface BuildOptions { instant?: boolean; free?: boolean }

const EPS = 1e-9;

export class BaseSim {
  sockets: SocketSim[] = [];
  inventory: Partial<Record<RelicKey, number>> = {};
  collected = new Set<string>();
  crystalReturns: CrystalReturn[] = [];
  stored = 0;
  /** Spielzeit der Simulation (s) – Grundlage für wind(t) */
  time = 0;
  windOverride: number | null = null;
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

  private stepProduced = 0;
  private stepConsumed = 0;

  constructor() { this.reset(); }

  /** Frischer Spielstand (Spezifikation 2.2/3.1). */
  reset() {
    this.sockets = TUNING.build.sockets.map((s) => ({
      id: s.id, x: s.x, z: s.z, state: 'empty' as SocketState, type: null, variant: null,
      progress: 0, drawn: 0, hp: 0, on: false, powered: false, free: false, next: null, waiting: false,
    }));
    for (const s of TUNING.build.sockets) {
      if (s.prebuilt) this.finishBuild(this.sockets[s.id], s.prebuilt as BuildingType, 'crystal', false, false);
    }
    this.inventory = { ...TUNING.relics.startInventory } as Partial<Record<RelicKey, number>>;
    this.collected.clear();
    this.crystalReturns = [];
    this.stored = TUNING.energy.startStored;
    this.time = 0;
    this.windOverride = null;
    this.income = this.drain = this.net = this.netSmoothed = 0;
    this.starved = false;
    this.turretStarved = false;
    this.events = [];
  }

  get wind(): number { return this.windOverride ?? windAt(this.time); }

  get capacity(): number {
    let c: number = TUNING.energy.baseCapacity;
    for (const s of this.sockets) {
      if ((s.state === 'ready' || s.state === 'demolishing') && s.type === 'generator') c += buildingStats('generator', s.variant!).capacity;
    }
    return c;
  }

  count(key: RelicKey): number { return this.inventory[key] ?? 0; }

  addRelic(key: RelicKey, n = 1) {
    const v = Math.max(0, this.count(key) + n);
    if (v > 0) this.inventory[key] = v; else delete this.inventory[key];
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

  /** Schritt 1 + 2: Erzeugung, Schildpylone. */
  beginStep(h: number) {
    this.stepConsumed = 0;
    const cap = this.capacity;
    const inc = this.productionRate();
    this.income = inc;
    const before = this.stored;
    this.stored = Math.min(this.stored + h * inc, cap);
    this.stepProduced = Math.max(0, this.stored - before);

    // Pylone: Hysterese – wieder an ab pylonRestartAt; eingeschaltete Pylone ziehen immer
    let n = 0;
    for (const s of this.sockets) {
      if (s.state !== 'ready' || s.type !== 'pylon' || !s.on) continue;
      n++;
      if (!s.powered && this.stored >= TUNING.energy.pylonRestartAt) s.powered = true;
    }
    if (n > 0) {
      const need = n * TUNING.build.buildings.pylon.drain * h;
      if (this.stored >= need) { this.stored -= need; this.stepConsumed += need; }
      else {
        this.stepConsumed += this.stored;
        this.stored = 0;
        for (const s of this.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) s.powered = false;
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

  /** Schritt 4 + 5: Bau (anteilig), Abriss, Relikt-Rückkehr, Zeit, Bilanz. */
  endStep(h: number) {
    // Bau: Wunsch je Baustelle, bei Mangel anteilig
    let want = 0;
    for (const s of this.sockets) {
      if (s.state !== 'building' || s.free) continue;
      const st = buildingStats(s.type!, s.variant!);
      want += Math.min((st.cost / st.buildTime) * h, Math.max(0, st.cost - s.drawn));
    }
    const ratio = want > 0 ? Math.min(1, this.stored / want) : 0;
    for (const s of this.sockets) {
      if (s.state !== 'building') continue;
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
        this.addRelic(r.key, 1);
        this.crystalReturns.splice(i, 1);
        this.events.push({ kind: 'relicReturned', key: r.key });
      }
    }

    this.time += h;
    this.drain = this.stepConsumed / h;
    this.net = (this.stepProduced - this.stepConsumed) / h;
    this.netSmoothed += (this.net - this.netSmoothed) * (1 - Math.exp(-h / TUNING.energy.balanceSmoothing));
    let waiting = false, pylonOff = false;
    for (const s of this.sockets) {
      if (s.state === 'building' && s.waiting) waiting = true;
      if (s.state === 'ready' && s.type === 'pylon' && s.on && !s.powered) pylonOff = true;
    }
    this.starved = this.stored < TUNING.energy.emptyEpsilon && (waiting || pylonOff || this.turretStarved);
  }

  /** Kompletter Schritt ohne Turmschüsse (Tests, Laden). */
  step(h: number) { this.beginStep(h); this.endStep(h); }

  setEnergy(n: number) { this.stored = Math.max(0, Math.min(this.capacity, n)); }

  /** Kann auf dem Sockel dieses Gebäude gebaut werden (inkl. Umbau)? */
  canBuild(id: number, type: BuildingType, variant: Variant, free = false): boolean {
    const s = this.sockets[id];
    if (!s) return false;
    if (s.state === 'building' || s.state === 'demolishing') return false;
    if (s.state === 'ready' && s.type === type && s.variant === variant) return false;
    if (!free && this.count(relicKey(type, variant)) <= 0) return false;
    return true;
  }

  /** Bau starten (leerer Sockel) bzw. Umbau (bebauter Sockel: erst Abriss, dann Bau). */
  build(id: number, type: BuildingType, variant: Variant, opts: BuildOptions = {}): boolean {
    const free = !!opts.free;
    if (!this.canBuild(id, type, variant, free)) return false;
    const s = this.sockets[id];
    if (!free) this.addRelic(relicKey(type, variant), -1);
    if (s.state === 'ready') {
      s.next = { type, variant, free };
      this.startDemolish(s);
      if (opts.instant) { this.finishDemolish(s); this.finishBuild(s, type, variant, free, true); }
      return true;
    }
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
    s.next = null;
    this.startDemolish(s);
    if (opts.instant) this.finishDemolish(s);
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
    // Einschalten: Kuppel an, sofern Energie da ist; sonst greift die Hysterese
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
    if (variant === 'crystal') this.crystalReturns.push({ key: relicKey(type, variant), remaining: TUNING.build.crystalReturnTime });
    this.clear(s);
    this.events.push({ kind: 'destroyed', socket: s.id, type, variant });
    return true;
  }

  /** Relikt aufsammeln (einmalig je Fundort). */
  collect(id: string, type: BuildingType, variant: Variant): boolean {
    if (this.collected.has(id)) return false;
    this.collected.add(id);
    const key = relicKey(type, variant);
    this.addRelic(key, 1);
    this.events.push({ kind: 'collected', id, key });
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
    s.progress = 0; s.drawn = 0; s.hp = 0; s.on = false; s.powered = false; s.free = free; s.next = null; s.waiting = false;
    this.events.push({ kind: 'buildStart', socket: s.id, type, variant });
  }

  private finishBuild(s: SocketSim, type: BuildingType, variant: Variant, free: boolean, emit: boolean) {
    const st = buildingStats(type, variant);
    s.state = 'ready'; s.type = type; s.variant = variant;
    s.progress = 1; s.drawn = free ? 0 : st.cost; s.hp = st.hp; s.free = free; s.next = null; s.waiting = false;
    s.on = type === 'pylon'; s.powered = type === 'pylon';
    if (emit) this.events.push({ kind: 'buildDone', socket: s.id, type, variant });
  }

  private startDemolish(s: SocketSim) {
    s.state = 'demolishing'; s.progress = 0; s.waiting = false;
    this.events.push({ kind: 'demolishStart', socket: s.id, type: s.type!, variant: s.variant! });
  }

  private finishDemolish(s: SocketSim) {
    const type = s.type!, variant = s.variant!;
    const refund = this.demolishRefund(type, variant);
    const next = s.next;
    this.clear(s);
    // Kapazität ist jetzt ggf. kleiner; Überschuss verfällt
    this.stored = Math.min(this.stored + refund, this.capacity);
    const relicBack = variant === 'crystal';
    if (relicBack) this.addRelic(relicKey(type, variant), 1);
    this.events.push({ kind: 'demolishDone', socket: s.id, type, variant, refund, relicBack });
    if (next) this.startBuild(s, next.type, next.variant, next.free);
  }

  private cancelBuild(s: SocketSim): boolean {
    const type = s.type!, variant = s.variant!;
    const refund = s.drawn * TUNING.build.cancelRefund;
    if (!s.free) this.addRelic(relicKey(type, variant), 1);
    this.clear(s);
    this.stored = Math.min(this.stored + refund, this.capacity);
    this.events.push({ kind: 'cancel', socket: s.id, type, variant, refund });
    return true;
  }

  private clear(s: SocketSim) {
    s.state = 'empty'; s.type = null; s.variant = null; s.progress = 0; s.drawn = 0; s.hp = 0;
    s.on = false; s.powered = false; s.free = false; s.next = null; s.waiting = false;
  }

  /** Abriss im Gange sofort abschließen (beim Laden). */
  completeDemolitions() {
    for (const s of this.sockets) if (s.state === 'demolishing') this.finishDemolish(s);
  }
}
