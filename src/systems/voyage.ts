import { TUNING, type DriveStage, type LegId, type NodeId, type TravelEventKind, type TravelLegDef, type TravelNodeDef } from '../config/tuning';

/**
 * M5 – Reise (docs/specs/M5-reisen.md 3–5, 11): Wegpunkte, Teilstücke, Fahrplan, Fahrt-Zustand und Antrieb. DOM-frei und vom
 * Spiel wie vom Balance-Harness gemeinsam genutzt. Der Antrieb ist ein Verbraucher im Kreis Wartung (BaseSim.endStep zieht die
 * Energie und meldet die Zuteilung über feed()); diese Klasse rechnet daraus Versorgung, Geschwindigkeit und Strecke.
 * Etappe 1: Fahrplan nur „Stille“ (calm) – Ereignisse folgen in Etappe 2.
 */

export const NODE_IDS: readonly NodeId[] = TUNING.travel.nodes.map((n) => n.id);
export const LEG_IDS: readonly LegId[] = TUNING.travel.legs.map((l) => l.id);
export const DRIVE_STAGES: readonly DriveStage[] = ['drift', 'cruise', 'full'];
export const EVENT_KINDS: readonly TravelEventKind[] = ['wreck', 'trader', 'ambush', 'calm'];

export const isNodeId = (v: unknown): v is NodeId => typeof v === 'string' && (NODE_IDS as readonly string[]).includes(v);
export const isLegId = (v: unknown): v is LegId => typeof v === 'string' && (LEG_IDS as readonly string[]).includes(v);
export const isDriveStage = (v: unknown): v is DriveStage => typeof v === 'string' && (DRIVE_STAGES as readonly string[]).includes(v);

export function nodeDef(id: NodeId): TravelNodeDef { return TUNING.travel.nodes.find((n) => n.id === id)!; }
export function legDef(id: LegId): TravelLegDef { return TUNING.travel.legs.find((l) => l.id === id)!; }
export function nodeName(id: NodeId): string { return nodeDef(id).name; }

/** Teilstück zwischen zwei Wegpunkten (Richtung egal) oder null. */
export function legBetween(a: NodeId, b: NodeId): TravelLegDef | null {
  return TUNING.travel.legs.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)) ?? null;
}

/** Ist das Teilstück befahrbar? Gesperrt („folgt“) sind E–F und Passagen, deren Mission noch nicht umgesetzt ist (Etappe 1: D–E). */
export function legOpen(l: TravelLegDef): boolean {
  if (l.locked || l.length <= 0) return false;
  if (l.mission && !(TUNING.missions.order as readonly string[]).includes(l.mission)) return false;
  return nodeDef(l.a).kind !== 'locked' && nodeDef(l.b).kind !== 'locked';
}

/** Teilstück mit Ereignis-Fahrplan (keine Passage, nicht gesperrt). */
export const legHasEvent = (l: TravelLegDef) => !l.locked && !l.mission && l.length > 0;

/** Deterministischer 32-Bit-Zufall (mulberry32) – Fahrplan und Ereignis-Inhalte (5.2). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Kleiner Zeichenketten-Hash (FNV-1a, 32 Bit) für Ereignis-Seeds je Teilstück. */
export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export interface PlanEntry { kind: TravelEventKind; at: number; seed: number }
export type VoyagePlan = Partial<Record<LegId, PlanEntry>>;

/**
 * Fahrplan aus dem Seed (5.2): je Teilstück mit Ereignis Art, eventAt ∈ [eventAtMin, eventAtMax] und Ereignis-Seed.
 * Etappe 1: Art immer „calm“ (Stille) – die Lose und Regeln kommen mit den Ereignissen in Etappe 2.
 */
export function voyagePlan(seed: number): VoyagePlan {
  const P = TUNING.travel.plan;
  const r = mulberry32(seed);
  const plan: VoyagePlan = {};
  for (const l of TUNING.travel.legs) {
    if (!legHasEvent(l)) continue;
    const at = P.eventAtMin + (P.eventAtMax - P.eventAtMin) * r();
    plan[l.id] = { kind: 'calm', at, seed: (seed ^ hashStr(l.id)) >>> 0 };
  }
  return plan;
}

/** Plan gültig? (Härtung 11.5: alle Teilstücke mit Ereignis, bekannte Art, eventAt im Bereich) */
export function planValid(plan: unknown): plan is VoyagePlan {
  if (!plan || typeof plan !== 'object') return false;
  const P = TUNING.travel.plan;
  for (const l of TUNING.travel.legs) {
    if (!legHasEvent(l)) continue;
    const e = (plan as Record<string, unknown>)[l.id] as Record<string, unknown> | undefined;
    if (!e || typeof e !== 'object') return false;
    if (!(EVENT_KINDS as readonly unknown[]).includes(e.kind)) return false;
    if (typeof e.at !== 'number' || !(e.at >= P.eventAtMin && e.at <= P.eventAtMax)) return false;
    if (typeof e.seed !== 'number' || !Number.isFinite(e.seed)) return false;
  }
  return true;
}

export type TripStatus = 'undocking' | 'sailing' | 'docking';

export interface Trip {
  leg: LegId;
  /** 1 = von leg.a nach leg.b, −1 = zurück */
  dir: 1 | -1;
  from: NodeId;
  to: NodeId;
  length: number;
  /** gefahrene Strecke des Teilstücks (m; Ab-/Anlegen zählen nicht) */
  dist: number;
  /** vom Antrieb gezogene Energie (E) */
  drawn: number;
  status: TripStatus;
  /** Zeit im laufenden Abschnitt (s; Ablegen/Anlegen) */
  t: number;
  /** Anfahr-Rampe 0..1 (Ablegen, nach dem Laden aus dem Stand) */
  ramp: number;
  /** momentane Geschwindigkeit (m/s), Versorgung 0..1 (geglättet), Bedarf (E/s) */
  speed: number;
  supply: number;
  demand: number;
  /** Strecke seit dem Ablegen inkl. Ablegen (m) – Lage der zurückbleibenden Ankerinsel (abgeleitet, nicht gespeichert) */
  away: number;
  /** Geschwindigkeit zu Beginn des Anlegens */
  v0: number;
  /** Ereignis dieses Teilstücks (nur Erstbefahrung) oder null */
  event: { kind: TravelEventKind; at: number } | null;
}

export type VoyageEvent =
  | { kind: 'undock'; leg: LegId; from: NodeId; to: NodeId }
  | { kind: 'sailing'; leg: LegId }
  | { kind: 'docking'; leg: LegId; to: NodeId }
  | { kind: 'arrived'; leg: LegId; node: NodeId; first: boolean };

/** Schätzung fürs Infofeld (3.4): aus derselben Rechnung wie die Fahrt. */
export interface Estimate { length: number; time: number; cost: number; coverage: number; timeFull: number; drift: boolean }

export function stageSpeed(s: DriveStage): number { return TUNING.travel.drive[s].speed; }
export function stageRate(s: DriveStage): number { return TUNING.travel.drive[s].rate; }

/** Geschwindigkeit aus Stufe und Versorgung (4.2): drift.speed + (stufe.speed − drift.speed) · Versorgung. */
export function driveSpeed(s: DriveStage, supply: number): number {
  const d = TUNING.travel.drive.drift.speed;
  return d + (stageSpeed(s) - d) * Math.max(0, Math.min(1, supply));
}

/**
 * Fahrzeit und Kosten eines Teilstücks (3.4). Reicht Speicher + Einnahme nicht, fährt die Insel bis zum leeren Speicher voll
 * versorgt und danach mit der Versorgung, die die Einnahme trägt (mindestens Grundfahrt). Kein Sperren.
 */
export function estimateLeg(length: number, stage: DriveStage, stored: number, income: number, rateMul = 1): Estimate {
  const v = stageSpeed(stage), rate = stageRate(stage) * rateMul;
  const timeFull = length / v;
  if (rate <= 1e-9) return { length, time: timeFull, cost: 0, coverage: 1, timeFull, drift: false };
  const net = rate - Math.max(0, income);
  if (net <= 1e-9 || stored >= net * timeFull) return { length, time: timeFull, cost: rate * timeFull, coverage: 1, timeFull, drift: false };
  const t1 = Math.max(0, stored) / net;
  const d1 = v * t1;
  const v2 = driveSpeed(stage, Math.max(0, income) / rate);
  const t2 = (length - d1) / v2;
  return { length, time: t1 + t2, cost: rate * t1 + Math.min(rate, Math.max(0, income)) * t2, coverage: d1 / length, timeFull, drift: true };
}

/** Grund, warum nicht abgelegt werden kann ('' = darf). */
export function departBlock(o: { phase: string; onHome: boolean; trip: boolean }): string {
  if (o.trip) return 'Unterwegs';
  if (o.phase === 'calm' || o.phase === 'warning' || o.phase === 'attack' || o.phase === 'lost') return 'Erst die Mission abschließen';
  if (!o.onHome) return 'Erst auf die eigene Insel zurück';
  return '';
}

export class Voyage {
  seed: number = TUNING.travel.plan.testSeed;
  plan: VoyagePlan = voyagePlan(this.seed);
  node: NodeId = 'A';
  visited: NodeId[] = ['A'];
  legsDone: LegId[] = [];
  wrecksSeen = 0;
  drive: DriveStage = TUNING.travel.drive.default;
  driveUnlocked = false;
  trip: Trip | null = null;
  /** Antriebs-Bedarf × rateMul (Zugsegel, Gegenwind – ab Etappe 2/3) */
  rateMul = 1;
  /** Ereignisse für Darstellung/Ton/Speichern; Aufrufer leert die Liste */
  events: VoyageEvent[] = [];
  /** Antrieb hält (Beidrehen, Etappe 2) */
  held = false;

  /** Frischer Spielstand an A mit Seed (Plan daraus). */
  reset(seed: number = TUNING.travel.plan.testSeed) {
    this.setSeed(seed);
    this.node = 'A';
    this.visited = ['A'];
    this.legsDone = [];
    this.wrecksSeen = 0;
    this.drive = TUNING.travel.drive.default;
    this.driveUnlocked = false;
    this.trip = null;
    this.held = false;
    this.events = [];
  }

  /** Zustand einer geprüften Reise übernehmen (Laden). */
  copyFrom(o: Voyage) {
    this.seed = o.seed; this.plan = o.plan; this.node = o.node; this.visited = o.visited; this.legsDone = o.legsDone;
    this.wrecksSeen = o.wrecksSeen; this.drive = o.drive; this.driveUnlocked = o.driveUnlocked; this.trip = o.trip;
    this.held = false; this.events = [];
  }

  setSeed(seed: number) {
    this.seed = seed >>> 0;
    this.plan = voyagePlan(this.seed);
  }

  /** Erreichbare Nachbarn über offene Teilstücke (unterwegs: keine). */
  reachable(): NodeId[] {
    if (this.trip) return [];
    const out: NodeId[] = [];
    for (const l of TUNING.travel.legs) {
      if (!legOpen(l)) continue;
      if (l.a === this.node) out.push(l.b);
      else if (l.b === this.node) out.push(l.a);
    }
    return out;
  }

  /** Teilstück schon befahren (in einer der beiden Richtungen)? */
  legDone(id: LegId): boolean { return this.legsDone.includes(id); }

  /** Ablegen Richtung `to`. false = kein offenes Teilstück vom aktuellen Wegpunkt (oder unterwegs). */
  depart(to: NodeId, forceEvent?: TravelEventKind): boolean {
    if (this.trip) return false;
    const l = legBetween(this.node, to);
    if (!l || !legOpen(l)) return false;
    const first = !this.legDone(l.id);
    const pe = this.plan[l.id];
    const event = forceEvent ? { kind: forceEvent, at: pe?.at ?? TUNING.travel.plan.eventAtMin } : first && pe ? { kind: pe.kind, at: pe.at } : null;
    this.trip = {
      leg: l.id, dir: l.a === this.node ? 1 : -1, from: this.node, to, length: l.length, dist: 0, drawn: 0, status: 'undocking', t: 0, ramp: 0,
      speed: 0, supply: 1, demand: 0, away: 0, v0: 0, event,
    };
    this.events.push({ kind: 'undock', leg: l.id, from: this.node, to });
    return true;
  }

  /** Antrieb zieht (Fahrt, nicht beim Beidrehen)? */
  get driveActive(): boolean { return !!this.trip && this.trip.status === 'sailing' && !this.held && this.rate > 1e-9; }
  /** Bedarf der eingestellten Stufe (E/s) */
  get rate(): number { return stageRate(this.drive) * this.rateMul; }

  /** Wunsch dieses Schritts (E) – BaseSim.endStep zieht ihn im Kreis Wartung. */
  driveWant(h: number): number { return this.driveActive ? this.rate * h : 0; }

  /** Zuteilung des Schritts melden (paid von want): Versorgung geglättet wie die Kreise (demandSmoothing). */
  feed(paid: number, want: number, h: number) {
    const tr = this.trip;
    if (!tr) return;
    tr.demand = want / h;
    if (want <= 1e-12) return;
    tr.drawn += paid;
    const k = 1 - Math.exp(-h / TUNING.energy.priority.demandSmoothing);
    tr.supply += (paid / want - tr.supply) * k;
    if (tr.supply > 1 - 1e-9) tr.supply = 1;
  }

  /** Zielgeschwindigkeit bei voller Rampe */
  private target(tr: Trip): number { return this.held ? 0 : driveSpeed(this.drive, this.rate > 1e-9 ? tr.supply : 1); }

  /** Strecke, die das Anlegen noch zurücklegt (m) – Lage der ankommenden Ankerinsel. */
  remaining(): number {
    const tr = this.trip;
    if (!tr) return 0;
    const D = TUNING.travel.drive;
    if (tr.status === 'docking') {
      const t = Math.min(tr.t, D.decelTime);
      return Math.max(0, tr.v0 * D.decelTime / 2 - tr.v0 * (t - t * t / (2 * D.decelTime)));
    }
    return Math.max(0, tr.length - tr.dist) + tr.speed * D.decelTime / 2;
  }

  /** Ein fester Schritt: Ablegen → Fahrt → Anlegen (4.1). */
  step(h: number) {
    const tr = this.trip;
    if (!tr) return;
    const D = TUNING.travel.drive, K = TUNING.travel.dock;
    if (tr.status === 'undocking') {
      tr.t += h;
      tr.ramp = Math.min(1, tr.t / D.accelTime);
      tr.speed = this.target(tr) * tr.ramp;
      tr.away += tr.speed * h;
      if (tr.t >= K.undockTime - 1e-9) { tr.status = 'sailing'; tr.t = 0; this.events.push({ kind: 'sailing', leg: tr.leg }); }
    } else if (tr.status === 'sailing') {
      tr.ramp = Math.min(1, tr.ramp + h / D.accelTime);
      tr.speed = this.target(tr) * tr.ramp;
      tr.dist += tr.speed * h;
      tr.away += tr.speed * h;
      if (tr.dist >= tr.length - 1e-9) {
        tr.dist = tr.length; tr.status = 'docking'; tr.t = 0; tr.v0 = tr.speed;
        this.events.push({ kind: 'docking', leg: tr.leg, to: tr.to });
      }
    } else {
      tr.t += h;
      tr.speed = tr.v0 * Math.max(0, 1 - tr.t / D.decelTime);
      tr.away += tr.speed * h;
      if (tr.t >= K.dockTime - 1e-9) this.arrive();
    }
  }

  /** Ankunft am Ziel (auch Debug „instant“): Wegpunkt, besucht, befahren. */
  arrive() {
    const tr = this.trip;
    if (!tr) return;
    const first = !this.visited.includes(tr.to);
    this.node = tr.to;
    if (first) this.visited.push(tr.to);
    if (!this.legsDone.includes(tr.leg)) this.legsDone.push(tr.leg);
    this.trip = null;
    this.events.push({ kind: 'arrived', leg: tr.leg, node: tr.to, first });
  }

  /** Debug: Strecke vorrücken (nur in der Fahrt, nicht über das Ende hinaus – das Anlegen läuft normal). */
  advance(m: number) {
    const tr = this.trip;
    if (!tr) return;
    if (tr.status === 'undocking') { tr.status = 'sailing'; tr.t = 0; tr.ramp = 1; }
    if (tr.status !== 'sailing') return;
    const d = Math.max(0, Math.min(m, tr.length - tr.dist - 1e-3));
    tr.dist += d;
    tr.away += d;
  }

  /** Schätzung für das Teilstück zum Nachbarn `to` (null = nicht direkt erreichbar). */
  estimateTo(to: NodeId, stored: number, income: number): Estimate | null {
    const l = legBetween(this.node, to);
    if (!l || l.length <= 0) return null;
    return estimateLeg(l.length, this.drive, stored, income, this.rateMul);
  }

  snapshot(): VoyageSave {
    const tr = this.trip;
    return {
      seed: this.seed, plan: JSON.parse(JSON.stringify(this.plan)) as VoyagePlan, node: this.node, visited: [...this.visited], legsDone: [...this.legsDone],
      wrecksSeen: this.wrecksSeen, drive: this.drive, driveUnlocked: this.driveUnlocked,
      trip: tr ? { leg: tr.leg, dir: tr.dir, dist: tr.dist, drawn: tr.drawn, status: tr.status, event: tr.event ? { kind: tr.event.kind } : null } : null,
    };
  }

  /**
   * Gespeicherten Stand übernehmen (Härtung 11.5): nur bekannte IDs, node ∈ visited, Plan regelgerecht (sonst neu aus dem Seed),
   * Strecke geklemmt, Teilstück muss am Knoten hängen. Laden mitten in der Fahrt (11.2): Ablegen → Fahrt am Anfang, Anlegen →
   * Ankunft im nächsten Schritt; die Insel beschleunigt aus dem Stand. dropTrip: Fahrt verwerfen (laufende Mission).
   */
  load(raw: unknown, dropTrip = false) {
    this.reset();
    if (!raw || typeof raw !== 'object') return;
    const v = raw as Record<string, unknown>;
    const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
    if (num(v.seed)) this.setSeed(Math.floor(Math.abs(v.seed)));
    if (planValid(v.plan)) {
      const p: VoyagePlan = {};
      for (const l of TUNING.travel.legs) {
        const e = (v.plan as VoyagePlan)[l.id];
        if (legHasEvent(l) && e) p[l.id] = { kind: e.kind, at: e.at, seed: e.seed >>> 0 };
      }
      this.plan = p;
    }
    const visited = Array.isArray(v.visited) ? [...new Set(v.visited.filter(isNodeId))] : [];
    const node = isNodeId(v.node) && nodeDef(v.node).kind !== 'locked' ? v.node : 'A';
    if (!visited.includes('A')) visited.unshift('A');
    if (!visited.includes(node)) visited.push(node);
    this.node = node;
    this.visited = visited.filter((n) => nodeDef(n).kind !== 'locked');
    this.legsDone = Array.isArray(v.legsDone) ? [...new Set(v.legsDone.filter(isLegId))] : [];
    this.wrecksSeen = num(v.wrecksSeen) ? Math.max(0, Math.min(LEG_IDS.length, Math.floor(v.wrecksSeen))) : 0;
    this.drive = isDriveStage(v.drive) ? v.drive : TUNING.travel.drive.default;
    this.driveUnlocked = v.driveUnlocked === true;
    // Fahrthebel erst ab Mission 3 (Etappe 3): vorher immer „Fahrt“
    if (!this.driveUnlocked) this.drive = TUNING.travel.drive.default;
    const t = v.trip as Record<string, unknown> | null | undefined;
    if (dropTrip || !t || typeof t !== 'object' || !isLegId(t.leg)) return;
    const l = legDef(t.leg);
    if (!legOpen(l) || (l.a !== node && l.b !== node)) return;
    const to = l.a === node ? l.b : l.a;
    const dist = num(t.dist) ? Math.max(0, Math.min(l.length, t.dist)) : 0;
    const drawn = num(t.drawn) ? Math.max(0, t.drawn) : 0;
    const ek = t.event && typeof t.event === 'object' ? (t.event as Record<string, unknown>).kind : null;
    const pe = this.plan[l.id];
    const event = ek == null ? null : { kind: (EVENT_KINDS as readonly unknown[]).includes(ek) ? ek as TravelEventKind : 'calm', at: pe?.at ?? TUNING.travel.plan.eventAtMin };
    const docking = t.status === 'docking';
    const D = TUNING.travel.drive, K = TUNING.travel.dock;
    this.trip = {
      leg: l.id, dir: l.a === node ? 1 : -1, from: node, to, length: l.length, dist: docking ? l.length : dist, drawn,
      // Anlegen → Ankunft im nächsten Schritt; Ablegen → Fahrt am Anfang; Laden ist ein Halt (Rampe 0)
      status: docking ? 'docking' : 'sailing', t: docking ? Math.max(K.dockTime, D.decelTime) : 0, ramp: 0,
      speed: 0, supply: 1, demand: 0, away: Infinity, v0: 0, event,
    };
  }
}

/** Gespeicherter Reise-Stand (11.1) */
export interface VoyageSave {
  seed: number;
  plan: VoyagePlan;
  node: NodeId;
  visited: NodeId[];
  legsDone: LegId[];
  wrecksSeen: number;
  drive: DriveStage;
  driveUnlocked: boolean;
  trip: { leg: LegId; dir: 1 | -1; dist: number; drawn: number; status: TripStatus; event: { kind: TravelEventKind } | null } | null;
}

/**
 * Migration v4 → v5 (11.4): Wegpunkt aus der Mission. m1 → A; m2 (läuft oder gewonnen) → D mit besucht A, D; keine Teilstücke
 * befahren (alle Ereignisse bleiben). Neuer Seed (Aufrufer), Plan daraus.
 */
export function migrateVoyage(missionId: unknown, seed: number): VoyageSave {
  const atD = missionId === 'm2';
  return {
    seed: seed >>> 0, plan: voyagePlan(seed >>> 0), node: atD ? 'D' : 'A', visited: atD ? ['A', 'D'] : ['A'], legsDone: [], wrecksSeen: 0,
    drive: TUNING.travel.drive.default, driveUnlocked: false, trip: null,
  };
}
