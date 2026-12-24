import { TUNING, type DriveStage, type LegId, type NodeId, type SheetId, type TravelEventKind, type TravelLegDef, type TravelNodeDef } from '../config/tuning';

/**
 * M5 – Reise (docs/specs/M5-reisen.md 3–5, 11): Wegpunkte, Teilstücke, Fahrplan, Fahrt-Zustand und Antrieb. DOM-frei und vom
 * Spiel wie vom Balance-Harness gemeinsam genutzt. Der Antrieb ist ein Verbraucher im Kreis Wartung (BaseSim.endStep zieht die
 * Energie und meldet die Zuteilung über feed()); diese Klasse rechnet daraus Versorgung, Geschwindigkeit und Strecke.
 * Etappe 1: Fahrplan nur „Stille“ (calm) – Ereignisse folgen in Etappe 2.
 */

export const NODE_IDS: readonly NodeId[] = TUNING.travel.nodes.map((n) => n.id);
export const LEG_IDS: readonly LegId[] = TUNING.travel.legs.map((l) => l.id);
export const DRIVE_STAGES: readonly DriveStage[] = ['drift', 'cruise', 'full'];
// M7: 'cargo' hinten angehängt – die Lose der Wolkenmeer-Teilstücke (ohne cargo-Gewicht) bleiben bitgleich; M9: 'updraft' ebenso
export const EVENT_KINDS: readonly TravelEventKind[] = ['wreck', 'trader', 'ambush', 'calm', 'cargo', 'updraft'];
/** Ereignisse mit Beidrehen (5.3). M7: Sturmgut dreht nicht bei; bis Stufe 2 hat es auf der Fahrt noch keine Wirkung */
export const HEAVE_KINDS: readonly TravelEventKind[] = ['wreck', 'trader', 'ambush'];
const heaves = (k: TravelEventKind) => k === 'wreck' || k === 'trader' || k === 'ambush';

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

/** Ist das Teilstück befahrbar? Gesperrt („folgt“) sind E–F und Passagen, deren Mission nicht in missions.order steht. */
export function legOpen(l: TravelLegDef): boolean {
  if (l.locked || l.length <= 0) return false;
  if (l.mission && !(TUNING.missions.order as readonly string[]).includes(l.mission)) return false;
  return nodeDef(l.a).kind !== 'locked' && nodeDef(l.b).kind !== 'locked';
}

/** Teilstück mit Ereignis-Fahrplan (keine Passage, nicht gesperrt, mit Ereignis-Losen). */
export const legHasEvent = (l: TravelLegDef) => !l.locked && !l.mission && l.length > 0 && !!l.pool;

/** M7 3.1: Kartenblatt eines Wegpunkts bzw. Teilstücks (Standard Wolkenmeer) */
export const nodeSheet = (id: NodeId): SheetId => nodeDef(id).sheet ?? 'cloud';
export const legSheet = (l: TravelLegDef): SheetId => l.sheet ?? 'cloud';
/** M9: Blatt, zu dem eine Mission gehört (Wegpunkt oder Teilstück mit dieser Mission; m1 = Wolkenmeer) */
export function missionSheet(id: string): SheetId {
  const n = TUNING.travel.nodes.find((q) => q.mission === id);
  if (n) return nodeSheet(n.id);
  const l = TUNING.travel.legs.find((q) => q.mission === id);
  return l ? legSheet(l) : 'cloud';
}
export const sheetDef = (id: SheetId) => TUNING.travel.sheets.find((s) => s.id === id)!;
/** M7 3.4: Teilstück freigeschaltet? (unlock = Mission, nach deren Sieg es befahrbar wird) */
export const legUnlocked = (l: TravelLegDef, won: readonly string[]) => !l.unlock || won.includes(l.unlock);
/** M7 3.2: Blatt freigeschaltet? */
export const sheetUnlocked = (id: SheetId, won: readonly string[]) => { const u = sheetDef(id).unlock; return !u || won.includes(u); };
/**
 * M7 4.1: Region der Insel – Sturmgürtel, wenn sie an einem Wegpunkt des Sturmblatts liegt oder ein Sturm-Teilstück befährt.
 * Der Ankerplatz E (Stille Bucht) gehört zum Wolkenmeer (Stufe 0).
 */
export function voyageRegion(v: { node: NodeId; trip: { leg: LegId } | null }): SheetId {
  if (v.trip) return legSheet(legDef(v.trip.leg));
  return nodeSheet(v.node);
}

/** Richtung (Polarwinkel, Grad) in den Bereich ± approachMaxDeg um den Ankerplatz klemmen – Ankerinseln kreuzen nie die Heimatinsel. */
export function clampDir(deg: number): number {
  const K = TUNING.travel.dock;
  let d = deg - K.angleDeg;
  d = ((d + 540) % 360) - 180;
  return K.angleDeg + Math.max(-K.approachMaxDeg, Math.min(K.approachMaxDeg, d));
}

/** Kurs des laufenden Teilstücks (Grad; Gegenrichtung bei Fahrt b→a) */
export function tripHeading(v: { trip: { leg: LegId; dir: 1 | -1 } | null }): number {
  const tr = v.trip;
  if (!tr) return 0;
  const h = legDef(tr.leg).heading;
  return tr.dir === 1 ? h : h + 180;
}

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

/** Arten mit Inhalt (ohne Stille) – Regel 3 (5.2): jede kommt im Plan mindestens einmal vor */
export const CONTENT_KINDS: readonly TravelEventKind[] = ['wreck', 'trader', 'ambush'];

/** Teilstücke mit Ereignis je Blatt (Reihenfolge wie travel.legs – die Wolkenmeer-Liste ist die aus M5) */
const cloudLegs = () => TUNING.travel.legs.filter((l) => legHasEvent(l) && legSheet(l) === 'cloud');
const stormLegs = () => TUNING.travel.legs.filter((l) => legHasEvent(l) && legSheet(l) === 'storm');
const emberLegs = () => TUNING.travel.legs.filter((l) => legHasEvent(l) && legSheet(l) === 'ember');
const sheetLegs = (sheet: SheetId) => (sheet === 'cloud' ? cloudLegs() : sheet === 'storm' ? stormLegs() : emberLegs());

/** M9 3.3: Regeln des Glutblatts (je Weg I→L ≥ 1 Steigfund; ≤ 1 Hinterhalt je Teilstück; Steigfund und Händler je ≥ 1×). */
export function emberKindsValid(kinds: Partial<Record<LegId, TravelEventKind>>): boolean {
  const P = TUNING.travel.plan.ember;
  for (const path of P.paths) {
    let up = 0;
    for (const id of path) if (kinds[id] === 'updraft') up++;
    if (up < P.minUpdraftPerPath) return false;
  }
  // je Teilstück höchstens ein Ereignis – ein Hinterhalt je Teilstück ist damit die Obergrenze (maxAmbushPerLeg 1)
  for (const k of P.require) if (!Object.values(kinds).includes(k)) return false;
  return true;
}

/** M7 3.4: Regeln des Sturmblatts (je Weg E→G ≥ 1 Sturmgut, ≤ 1 Hinterhalt; Sturmgut und Händler je ≥ 1×). */
export function stormKindsValid(kinds: Partial<Record<LegId, TravelEventKind>>): boolean {
  const P = TUNING.travel.plan.storm;
  for (const path of P.paths) {
    let cargo = 0, ambush = 0;
    for (const id of path) { const k = kinds[id]; if (k === 'cargo') cargo++; else if (k === 'ambush') ambush++; }
    if (cargo < P.minCargoPerPath || ambush > P.maxAmbushPerPath) return false;
  }
  for (const k of P.require) if (!Object.values(kinds).includes(k)) return false;
  return true;
}

/** Prüft die Arten eines Plans gegen die Regeln 5.2 (alle einfachen Wege A→D, jede Art ≥ 1×). */
export function planKindsValid(kinds: Partial<Record<LegId, TravelEventKind>>): boolean {
  const P = TUNING.travel.plan;
  for (const path of P.paths) {
    let wreck = 0, ambush = 0;
    for (const id of path) { const k = kinds[id]; if (k === 'wreck') wreck++; else if (k === 'ambush') ambush++; }
    if (wreck < P.minWreckPerPath || ambush > P.maxAmbushPerPath) return false;
  }
  for (const k of CONTENT_KINDS) if (!Object.values(kinds).includes(k)) return false;
  return true;
}

/** Ein gewichtetes Los aus dem Pool eines Teilstücks (Reihenfolge der Arten wie EVENT_KINDS). */
function drawKind(pool: Partial<Record<TravelEventKind, number>> | undefined, x: number): TravelEventKind {
  let sum = 0;
  for (const k of EVENT_KINDS) sum += Math.max(0, pool?.[k] ?? 0);
  if (sum <= 0) return 'calm';
  let acc = 0;
  const t = x * sum;
  for (const k of EVENT_KINDS) { acc += Math.max(0, pool?.[k] ?? 0); if (t < acc) return k; }
  return 'calm';
}

/** Herkunft des letzten berechneten Plans (Messung V14: Anteil Rückfall-Pläne) – nur Information, kein Zustand des Spiels */
export const planStats = { tries: 0, fallback: false, stormTries: 0, stormFallback: false, emberTries: 0, emberFallback: false };

/**
 * Fahrplan aus dem Seed (5.2): je Teilstück mit Ereignis Art (gewichtetes Los aus `legs[].pool`), eventAt ∈ [eventAtMin, eventAtMax]
 * und Ereignis-Seed. Verletzt ein Zug die Regeln, wird mit demselben Zufall neu gezogen (höchstens maxTries), danach Rückfall-Plan.
 * eventAt kommt aus einem eigenen Zufall (gleich für alle Züge).
 */
export function voyagePlan(seed: number): VoyagePlan {
  const plan = cloudPlan(seed);
  Object.assign(plan, stormPlan(seed));
  Object.assign(plan, emberPlan(seed));
  return plan;
}

/** Wolkenmeer-Teil (M5 5.2, unverändert – bitgleich zum v5-Plan desselben Seeds) */
export function cloudPlan(seed: number): VoyagePlan {
  const P = TUNING.travel.plan;
  const r = mulberry32(seed);
  const legs = cloudLegs();
  const plan: VoyagePlan = {};
  for (const l of legs) {
    const at = P.eventAtMin + (P.eventAtMax - P.eventAtMin) * r();
    plan[l.id] = { kind: 'calm', at, seed: (seed ^ hashStr(l.id)) >>> 0 };
  }
  const rk = mulberry32((seed ^ 0x5bd1e995) >>> 0);
  const kinds: Partial<Record<LegId, TravelEventKind>> = {};
  let ok = false, tries = 0;
  while (!ok && tries < P.maxTries) {
    tries++;
    for (const l of legs) kinds[l.id] = drawKind(l.pool, rk());
    ok = planKindsValid(kinds);
  }
  planStats.tries = tries;
  planStats.fallback = !ok;
  for (const l of legs) plan[l.id]!.kind = ok ? kinds[l.id]! : (P.fallback[l.id] ?? 'calm');
  return plan;
}

/**
 * M7 3.4: Sturmblatt-Teil aus einem eigenen Strom mulberry32(seed ^ hash('storm')) – eventAt zuerst, dann die Arten (neu ziehen
 * höchstens maxTries, danach Rückfall-Plan). Ereignis-Seeds wie im Wolkenmeer (seed ^ hash(Teilstück)).
 */
export function stormPlan(seed: number): VoyagePlan {
  const P = TUNING.travel.plan, S = P.storm;
  const r = mulberry32((seed ^ hashStr(S.stream)) >>> 0);
  const legs = stormLegs();
  const plan: VoyagePlan = {};
  for (const l of legs) {
    const at = P.eventAtMin + (P.eventAtMax - P.eventAtMin) * r();
    plan[l.id] = { kind: 'calm', at, seed: (seed ^ hashStr(l.id)) >>> 0 };
  }
  const kinds: Partial<Record<LegId, TravelEventKind>> = {};
  let ok = false, tries = 0;
  while (!ok && tries < P.maxTries) {
    tries++;
    for (const l of legs) kinds[l.id] = drawKind(l.pool, r());
    ok = stormKindsValid(kinds);
  }
  planStats.stormTries = tries;
  planStats.stormFallback = !ok;
  for (const l of legs) plan[l.id]!.kind = ok ? kinds[l.id]! : (S.fallback[l.id] ?? 'calm');
  return plan;
}

/**
 * M9 3.3: Glutblatt-Teil aus einem eigenen Strom mulberry32(seed ^ hash('ember')) – Wolkenmeer- und Sturm-Teil bleiben bitgleich.
 * Aufbau wie stormPlan (eventAt zuerst, dann die Arten; höchstens maxTries, danach Rückfall-Plan).
 */
export function emberPlan(seed: number): VoyagePlan {
  const P = TUNING.travel.plan, E = P.ember;
  const r = mulberry32((seed ^ hashStr(E.stream)) >>> 0);
  const legs = emberLegs();
  const plan: VoyagePlan = {};
  for (const l of legs) {
    const at = P.eventAtMin + (P.eventAtMax - P.eventAtMin) * r();
    plan[l.id] = { kind: 'calm', at, seed: (seed ^ hashStr(l.id)) >>> 0 };
  }
  const kinds: Partial<Record<LegId, TravelEventKind>> = {};
  let ok = false, tries = 0;
  while (!ok && tries < P.maxTries) {
    tries++;
    for (const l of legs) kinds[l.id] = drawKind(l.pool, r());
    ok = emberKindsValid(kinds);
  }
  planStats.emberTries = tries;
  planStats.emberFallback = !ok;
  for (const l of legs) plan[l.id]!.kind = ok ? kinds[l.id]! : (E.fallback[l.id] ?? 'calm');
  return plan;
}

/** Plan gültig? (Härtung 11.5: alle Teilstücke mit Ereignis, bekannte Art, eventAt im Bereich, Regeln 5.2, 3.4 bzw. M9 3.3) */
export function planValid(plan: unknown): plan is VoyagePlan {
  return planPartValid(plan, 'cloud') && planPartValid(plan, 'storm') && planPartValid(plan, 'ember');
}

/** M7 13.4: ein Blatt-Teil des Plans gültig (Wolkenmeer: Regeln 5.2, Sturmblatt: Regeln 3.4; Sturmgut nur auf dem Sturmblatt) */
export function planPartValid(plan: unknown, sheet: SheetId): boolean {
  if (!plan || typeof plan !== 'object') return false;
  const P = TUNING.travel.plan;
  const kinds: Partial<Record<LegId, TravelEventKind>> = {};
  for (const l of sheetLegs(sheet)) {
    const e = (plan as Record<string, unknown>)[l.id] as Record<string, unknown> | undefined;
    if (!e || typeof e !== 'object') return false;
    if (!(EVENT_KINDS as readonly unknown[]).includes(e.kind) || (e.kind === 'cargo' && sheet === 'cloud')) return false;
    // M9: Steigfund nur auf dem Glutblatt, Sturmgut nicht auf dem Glutblatt
    if ((e.kind === 'updraft' && sheet !== 'ember') || (e.kind === 'cargo' && sheet === 'ember')) return false;
    if (typeof e.at !== 'number' || !(e.at >= P.eventAtMin && e.at <= P.eventAtMax)) return false;
    if (typeof e.seed !== 'number' || !Number.isFinite(e.seed)) return false;
    kinds[l.id] = e.kind as TravelEventKind;
  }
  return sheet === 'cloud' ? planKindsValid(kinds) : sheet === 'storm' ? stormKindsValid(kinds) : emberKindsValid(kinds);
}

export type TripStatus = 'undocking' | 'sailing' | 'event' | 'docking';

/**
 * Ereignis eines Teilstücks (5.3). phase: pending (vor eventAt) → arrive (Beidrehen; Wrack/Händler legen in dockTime an) →
 * active (Spieler handelt; Hinterhalt läuft) → done (Weiterfahrt; Besucher treibt ab). t: Zeit in der Phase (s).
 * Wrack: taken/hooked (Teil-IDs), first = erstes Wrack des Spielstands (Kniff-Rolle). Händler: sold/bought/part.
 * Hinterhalt: outcome nach Ende, resume = Restzeit bis zur automatischen Weiterfahrt (s, < 0 = läuft nicht).
 */
export interface TripEvent {
  kind: TravelEventKind;
  at: number;
  phase: 'pending' | 'arrive' | 'active' | 'done';
  t: number;
  seed: number;
  first: boolean;
  taken: string[];
  hooked: string[];
  sold: number;
  bought: boolean;
  part: boolean;
  outcome: '' | 'won' | 'plundered' | 'timeout';
  resume: number;
  /** M7 6: Sturmgut – verwehte Bündel (taken/hooked wie beim Wrack) */
  gone: string[];
}

export function newTripEvent(kind: TravelEventKind, at: number, seed: number): TripEvent {
  return { kind, at, phase: 'pending', t: 0, seed: seed >>> 0, first: false, taken: [], hooked: [], sold: 0, bought: false, part: false, outcome: '', resume: -1, gone: [] };
}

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
  /** Anfahr-Rampe 0..1 (Ablegen, nach dem Laden aus dem Stand, nach dem Weiterfahren) */
  ramp: number;
  /** momentane Geschwindigkeit (m/s), Versorgung 0..1 (geglättet), Bedarf (E/s) */
  speed: number;
  supply: number;
  demand: number;
  /** Strecke seit dem Ablegen inkl. Ablegen (m) – Lage der zurückbleibenden Ankerinsel (abgeleitet, nicht gespeichert) */
  away: number;
  /** Geschwindigkeit zu Beginn des Anlegens bzw. Beidrehens */
  v0: number;
  /** Ereignis dieses Teilstücks (nur Erstbefahrung) oder null */
  event: TripEvent | null;
  /**
   * M5 9: Passage (Mission 3 läuft): Antriebs-Bedarf × passWindMul, Tor bei gateAt. gate: 0 = vor dem Tor, 1 = hält am Tor
   * (Torwelle), 2 = Tor passiert.
   */
  passage: boolean;
  gate: 0 | 1 | 2;
}

export type VoyageEvent =
  | { kind: 'undock'; leg: LegId; from: NodeId; to: NodeId }
  | { kind: 'sailing'; leg: LegId }
  | { kind: 'docking'; leg: LegId; to: NodeId }
  | { kind: 'arrived'; leg: LegId; node: NodeId; first: boolean }
  /** Beidrehen (Ereignisbeginn) – Wrack: first = erstes Wrack des Spielstands */
  | { kind: 'heave'; leg: LegId; event: TravelEventKind; first: boolean }
  /** M7 6: Sturmgut voraus (ohne Beidrehen); first = erstes Sturmgut des Spielstands */
  | { kind: 'cargo'; leg: LegId; first: boolean }
  /** M9 5.1: Steigfund voraus (ohne Beidrehen); first = erster Steigfund des Spielstands */
  | { kind: 'updraft'; leg: LegId; first: boolean }
  /** Besucher (Wrack/Floß) liegt an */
  | { kind: 'eventReady'; leg: LegId; event: TravelEventKind }
  /** Weiterfahrt nach dem Ereignis (auto = Hinterhalt nach resumeDelay) */
  | { kind: 'resume'; leg: LegId; event: TravelEventKind; auto: boolean }
  /** M5 9.2: Passage – Insel hält am Tor bzw. fährt nach der Torwelle weiter */
  | { kind: 'gate'; leg: LegId }
  | { kind: 'gatePassed'; leg: LegId };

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
/**
 * Passagen-Werte eines Teilstücks: m3 (Pass D–E) hält am Tor (stop), m8 (Aschestrom L–M, M9 8.3) fährt durch – ab gateAt entfallen
 * nur die noch nicht begonnenen Wellen. passWindMul: Faktor des Antriebs-Bedarfs.
 */
export function passageCfg(mission: string | undefined): { gateAt: number; passWindMul: number; stop: boolean } {
  if (mission === 'm8') { const M = TUNING.missions.m8; return { gateAt: M.gateAt, passWindMul: M.passWindMul, stop: false }; }
  const M = TUNING.missions.m3;
  return { gateAt: M.gateAt, passWindMul: M.passWindMul, stop: true };
}
/** M5 9.2: Faktor des Antriebs-Bedarfs einer Fahrt (Gegenwind im Pass); mission = Passage des Teilstücks */
export const passageMul = (passage: boolean, mission?: string) => (passage ? passageCfg(mission ?? 'm3').passWindMul : 1);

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
  /** M7 6: gesehene Sturmgut-Ereignisse (erstes enthält den Blitzfänger; Stufe 2) */
  cargoSeen = 0;
  /** M9 5.1: gesehene Steigfunde (erster enthält den Steigschlot, falls I1 fehlt) */
  updraftSeen = 0;
  drive: DriveStage = TUNING.travel.drive.default;
  driveUnlocked = false;
  trip: Trip | null = null;
  /** M7 3.4: gewonnene Missionen (Freischaltung von Teilstücken/Blättern) – BaseSim reicht seine Liste durch */
  won: () => readonly string[] = () => [];
  /** Antriebs-Bedarf × rateMul (Zugsegel; der Gegenwind der Passage kommt je Fahrt dazu) */
  rateMul = 1;
  /** Insel hält (Niederlage – BaseSim setzt es je Schritt) */
  halted = false;
  /** Ereignisse für Darstellung/Ton/Speichern; Aufrufer leert die Liste */
  events: VoyageEvent[] = [];
  /**
   * M9 5.3 / Korrekturrunde 4c (QA L4): fester Händler – Zähler des laufenden Besuchs (Wegpunkt, Verkäufe, Kauf, Kniff-Rolle). Gespeichert,
   * damit Neuladen die Grenze „höchstens sellMax je Besuch“ nicht zurücksetzt; neuer Wegpunkt ⇒ neuer Besuch.
   */
  station = { node: '' as NodeId | '', sold: 0, bought: false, part: false };
  /** Antrieb hält (Beidrehen bis zur Weiterfahrt, 5.3) */
  get held(): boolean { return !!this.trip && this.trip.status === 'event'; }

  /** Frischer Spielstand an A mit Seed (Plan daraus). */
  reset(seed: number = TUNING.travel.plan.testSeed) {
    this.setSeed(seed);
    this.node = 'A';
    this.visited = ['A'];
    this.legsDone = [];
    this.wrecksSeen = 0;
    this.cargoSeen = 0;
    this.updraftSeen = 0;
    this.station = { node: '', sold: 0, bought: false, part: false };
    this.drive = TUNING.travel.drive.default;
    this.driveUnlocked = false;
    this.trip = null;
    this.events = [];
  }

  /** Zustand einer geprüften Reise übernehmen (Laden). */
  copyFrom(o: Voyage) {
    this.seed = o.seed; this.plan = o.plan; this.node = o.node; this.visited = o.visited; this.legsDone = o.legsDone;
    this.wrecksSeen = o.wrecksSeen; this.cargoSeen = o.cargoSeen; this.updraftSeen = o.updraftSeen; this.drive = o.drive; this.driveUnlocked = o.driveUnlocked; this.trip = o.trip; this.station = { ...o.station };
    this.events = [];
  }

  setSeed(seed: number) {
    this.seed = seed >>> 0;
    this.plan = voyagePlan(this.seed);
  }

  /** Erreichbare Nachbarn über offene Teilstücke (unterwegs: keine). */
  reachable(): NodeId[] {
    if (this.trip) return [];
    const out: NodeId[] = [];
    const won = this.won();
    for (const l of TUNING.travel.legs) {
      if (!legOpen(l) || !legUnlocked(l, won)) continue;
      if (l.a === this.node) out.push(l.b);
      else if (l.b === this.node) out.push(l.a);
    }
    return out;
  }

  /** Teilstück schon befahren (in einer der beiden Richtungen)? */
  legDone(id: LegId): boolean { return this.legsDone.includes(id); }

  /** Ablegen Richtung `to`. false = kein offenes Teilstück vom aktuellen Wegpunkt (oder unterwegs). */
  depart(to: NodeId, forceEvent?: TravelEventKind, passage = false): boolean {
    if (this.trip) return false;
    const l = legBetween(this.node, to);
    if (!l || !legOpen(l) || !legUnlocked(l, this.won())) return false;
    const first = !this.legDone(l.id);
    const pe = this.plan[l.id];
    const at = pe?.at ?? TUNING.travel.plan.eventAtMin;
    const seed = pe?.seed ?? ((this.seed ^ hashStr(l.id)) >>> 0);
    const event = forceEvent ? newTripEvent(forceEvent, at, seed) : first && pe ? newTripEvent(pe.kind, pe.at, pe.seed) : null;
    this.trip = {
      leg: l.id, dir: l.a === this.node ? 1 : -1, from: this.node, to, length: l.length, dist: 0, drawn: 0, status: 'undocking', t: 0, ramp: 0,
      speed: 0, supply: 1, demand: 0, away: 0, v0: 0, event: passage ? null : event, passage: passage && !!l.mission, gate: 0,
    };
    this.events.push({ kind: 'undock', leg: l.id, from: this.node, to });
    return true;
  }

  /** Antrieb zieht (Fahrt, nicht beim Beidrehen)? */
  get driveActive(): boolean { return !!this.trip && this.trip.status === 'sailing' && !this.held && !this.halted && this.rate > 1e-9; }
  /** Bedarf der eingestellten Stufe (E/s) – in der Passage × passWindMul */
  get rate(): number { return stageRate(this.drive) * this.rateMul * (this.trip?.passage ? passageCfg(legDef(this.trip.leg).mission).passWindMul : 1); }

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

  /**
   * M5 QA F3: Restzeit (s) bis Strecke `m` mit der Zielgeschwindigkeit der gewählten Stufe (bei jetziger Versorgung), die
   * Anfahr-Rampe eingerechnet – auch aus dem Stand (am Tor, beigedreht, Ablegen). `dock`: + Anlegezeit (Ankunft). Nie Division
   * durch 0 (mindestens `drive.etaMinSpeed`).
   */
  etaTo(m: number, dock = false): number {
    const tr = this.trip;
    if (!tr) return 0;
    const D = TUNING.travel.drive, K = TUNING.travel.dock;
    const vT = Math.max(D.etaMinSpeed, driveSpeed(this.drive, this.rate > 1e-9 ? tr.supply : 1));
    let t = 0, ramp = tr.ramp;
    if (tr.status === 'undocking') { t += Math.max(0, K.undockTime - tr.t); ramp = 1; }
    else if (tr.status === 'event') ramp = 0;
    else if (tr.status === 'docking') return dock ? Math.max(0, K.dockTime - tr.t) : 0;
    const d = Math.max(0, m - tr.dist);
    const v0 = vT * ramp, tR = (1 - ramp) * D.accelTime, dR = (v0 + vT) * 0.5 * tR;
    if (d <= dR) {
      const a = vT / D.accelTime;
      t += (-v0 + Math.sqrt(v0 * v0 + 2 * a * d)) / a;
    } else t += tR + (d - dR) / vT;
    return t + (dock ? K.dockTime : 0);
  }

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

  /** Ein fester Schritt: Ablegen → Fahrt → (Beidrehen/Ereignis) → Anlegen (4.1, 5.3). */
  step(h: number) {
    const tr = this.trip;
    if (!tr) return;
    if (this.halted) { tr.speed = 0; return; }
    const D = TUNING.travel.drive, K = TUNING.travel.dock;
    const ev = tr.event;
    // M9 5.1: das Steigfund-Bündel steigt in Simulationszeit, egal ob die Insel fährt oder beigedreht ist
    if (ev && ev.kind === 'updraft' && ev.phase === 'active') ev.t += h;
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
      if (ev && ev.phase === 'done') ev.t += h;
      if (ev && ev.phase === 'pending' && ev.kind === 'cargo' && tr.dist >= ev.at * tr.length - 1e-9) this.cargoAhead();
      if (ev && ev.phase === 'pending' && ev.kind === 'updraft' && tr.dist >= ev.at * tr.length - 1e-9) this.updraftAhead();
      if (ev && ev.phase === 'pending' && heaves(ev.kind) && tr.dist >= ev.at * tr.length - 1e-9 && tr.dist < tr.length - 1e-6) this.heave();
      else if (tr.passage && tr.gate === 0 && !passageCfg(legDef(tr.leg).mission).stop && tr.dist >= passageCfg(legDef(tr.leg).mission).gateAt - 1e-9) {
        // M9 8.3: Aschestrom – am Tor ist die Insel durch (kein Halt); die Mission lässt die übrigen Wellen entfallen
        tr.gate = 2;
      } else if (tr.passage && tr.gate === 0 && passageCfg(legDef(tr.leg).mission).stop && tr.dist >= TUNING.missions.m3.gateAt - tr.speed * TUNING.missions.m3.gateBrake / 2 - 1e-9) {
        // M5 9.2: Tor – die Insel bremst linear in gateBrake s und hält genau bei gateAt, bis die Torwelle vorbei ist
        tr.gate = 1; tr.status = 'event'; tr.t = 0; tr.v0 = tr.speed;
        this.events.push({ kind: 'gate', leg: tr.leg });
      } else if (tr.dist >= tr.length - 1e-9) {
        tr.dist = tr.length; tr.status = 'docking'; tr.t = 0; tr.v0 = tr.speed;
        this.events.push({ kind: 'docking', leg: tr.leg, to: tr.to });
      }
    } else if (tr.status === 'event') {
      // Beidrehen: lineares Bremsen in heaveTime s; die Strecke läuft bis zum Stillstand weiter
      tr.t += h;
      const gate = tr.gate === 1, M3 = TUNING.missions.m3;
      tr.speed = tr.v0 * Math.max(0, 1 - tr.t / (gate ? M3.gateBrake : TUNING.travel.plan.heaveTime));
      tr.dist = Math.min(gate ? M3.gateAt : tr.length - 1e-3, tr.dist + tr.speed * h);
      if (gate && tr.t >= M3.gateBrake - 1e-9) tr.dist = M3.gateAt;
      tr.away += tr.speed * h;
      if (!ev) return;
      ev.t += h;
      if (ev.phase === 'arrive' && ev.t >= K.dockTime - 1e-9) {
        ev.phase = 'active'; ev.t = 0;
        this.events.push({ kind: 'eventReady', leg: tr.leg, event: ev.kind });
      }
      if (ev.resume >= 0) {
        ev.resume -= h;
        if (ev.resume <= 1e-9) this.continueTrip(true);
      }
    } else {
      tr.t += h;
      tr.speed = tr.v0 * Math.max(0, 1 - tr.t / D.decelTime);
      tr.away += tr.speed * h;
      if (ev && ev.phase === 'done') ev.t += h;
      if (tr.t >= K.dockTime - 1e-9) this.arrive();
    }
  }

  /** Beidrehen (5.3): Ereignis beginnt; Wrack/Händler legen an, der Hinterhalt beginnt sofort (Aufrufer startet die Nebenwelle). */
  private heave() {
    const tr = this.trip!, ev = tr.event!;
    tr.status = 'event'; tr.t = 0; tr.v0 = tr.speed;
    ev.phase = ev.kind === 'ambush' ? 'active' : 'arrive';
    ev.t = 0;
    if (ev.kind === 'wreck') { ev.first = this.wrecksSeen === 0; this.wrecksSeen++; }
    this.events.push({ kind: 'heave', leg: tr.leg, event: ev.kind, first: ev.first });
  }

  /** M7 6.2: Sturmgut voraus – kein Beidrehen, die Bündel ziehen während der Fahrt vorbei */
  private cargoAhead() {
    const tr = this.trip!, ev = tr.event!;
    ev.phase = 'active'; ev.t = 0;
    ev.first = this.cargoSeen === 0;
    this.cargoSeen++;
    this.events.push({ kind: 'cargo', leg: tr.leg, first: ev.first });
  }

  /** M9 5.1: Steigfund voraus – kein Beidrehen; die Säule liegt weltfest voraus, das Bündel steigt (ev.t = Steigzeit) */
  private updraftAhead() {
    const tr = this.trip!, ev = tr.event!;
    ev.phase = 'active'; ev.t = 0;
    ev.first = this.updraftSeen === 0;
    this.updraftSeen++;
    this.events.push({ kind: 'updraft', leg: tr.leg, first: ev.first });
  }

  /** Debug forceEvent(kind): Ereignis auf dem laufenden Teilstück jetzt (nicht beim Anlegen, nicht während eines Ereignisses). */
  forceEvent(kind: TravelEventKind): boolean {
    const tr = this.trip;
    if (tr && kind === 'updraft' && (tr.status === 'sailing' || tr.status === 'undocking')) {
      // M9 Debug spawnUpdraft: Steigfund jetzt (ohne Beidrehen)
      if (tr.status === 'undocking') { tr.status = 'sailing'; tr.t = 0; tr.ramp = 1; tr.speed = this.target(tr); }
      const pe = this.plan[tr.leg];
      tr.event = newTripEvent(kind, Math.max(0, Math.min(1, tr.dist / tr.length)), pe?.seed ?? ((this.seed ^ hashStr(tr.leg)) >>> 0));
      this.updraftAhead();
      return true;
    }
    if (tr && kind === 'cargo' && (tr.status === 'sailing' || tr.status === 'undocking')) {
      // M7 Debug spawnCargo: Sturmgut jetzt (ohne Beidrehen)
      if (tr.status === 'undocking') { tr.status = 'sailing'; tr.t = 0; tr.ramp = 1; tr.speed = this.target(tr); }
      const pe = this.plan[tr.leg];
      tr.event = newTripEvent(kind, Math.max(0, Math.min(1, tr.dist / tr.length)), pe?.seed ?? ((this.seed ^ hashStr(tr.leg)) >>> 0));
      this.cargoAhead();
      return true;
    }
    if (!tr || !heaves(kind) || tr.status === 'docking' || tr.status === 'event') return false;
    if (tr.status === 'undocking') { tr.status = 'sailing'; tr.t = 0; tr.ramp = 1; tr.speed = this.target(tr); }
    const pe = this.plan[tr.leg];
    tr.event = newTripEvent(kind, Math.max(0, Math.min(1, tr.dist / tr.length)), pe?.seed ?? ((this.seed ^ hashStr(tr.leg)) >>> 0));
    this.heave();
    return true;
  }

  /** Grund, warum (noch) nicht weitergefahren werden kann ('' = darf). Hinterhalt: geht von selbst weiter. */
  continueBlock(): string {
    const ev = this.trip?.event;
    if (!this.trip || this.trip.status !== 'event' || !ev) return 'Keine Fahrt';
    if (ev.kind === 'ambush') return ev.outcome ? '' : 'Hinterhalt läuft';
    if (ev.phase !== 'active') return 'Legt noch an';
    return '';
  }

  /** Weiterfahren (5.3): Fahrt läuft aus dem Stand weiter (Rampe), der Besucher treibt ab (phase done). */
  continueTrip(auto = false): boolean {
    const tr = this.trip, ev = tr?.event;
    if (!tr || !ev || tr.status !== 'event') return false;
    if (!auto && this.continueBlock()) return false;
    tr.status = 'sailing'; tr.t = 0; tr.ramp = 0;
    ev.phase = 'done'; ev.t = 0; ev.resume = -1;
    this.events.push({ kind: 'resume', leg: tr.leg, event: ev.kind, auto });
    return true;
  }

  /** M5 9.2: Torwelle vorbei – die Insel fährt aus dem Stand die letzten Meter (Rampe). */
  passGate(): boolean {
    const tr = this.trip;
    if (!tr || tr.gate !== 1) return false;
    tr.gate = 2; tr.status = 'sailing'; tr.t = 0; tr.ramp = 0;
    this.events.push({ kind: 'gatePassed', leg: tr.leg });
    return true;
  }

  /** Hinterhalt beendet (8.1/8.2): Weiterfahrt nach resumeDelay s. */
  ambushEnded(outcome: 'won' | 'plundered' | 'timeout') {
    const ev = this.trip?.event;
    if (!ev || ev.kind !== 'ambush' || this.trip!.status !== 'event') return;
    ev.outcome = outcome;
    ev.resume = TUNING.travel.ambush.resumeDelay;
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

  /**
   * Debug: Strecke vorrücken (nur in der Fahrt, nicht über das Ende hinaus – das Anlegen läuft normal; nicht über ein noch
   * ausstehendes Ereignis hinaus: springt bis knapp vor eventAt, 14 advanceTrip).
   */
  advance(m: number) {
    const tr = this.trip;
    if (!tr) return;
    if (tr.status === 'undocking') { tr.status = 'sailing'; tr.t = 0; tr.ramp = 1; }
    if (tr.status !== 'sailing') return;
    let end = tr.length - 1e-3;
    const ev = tr.event;
    if (ev && ev.phase === 'pending' && (heaves(ev.kind) || ev.kind === 'cargo' || ev.kind === 'updraft')) end = Math.min(end, ev.at * tr.length - 0.5);
    if (tr.passage && tr.gate === 0 && passageCfg(legDef(tr.leg).mission).stop) end = Math.min(end, TUNING.missions.m3.gateAt - 0.5);
    const d = Math.max(0, Math.min(m, end - tr.dist));
    tr.dist += d;
    tr.away += d;
  }

  /** Schätzung für das Teilstück zum Nachbarn `to` (null = nicht direkt erreichbar). */
  estimateTo(to: NodeId, stored: number, income: number, passage = false): Estimate | null {
    const l = legBetween(this.node, to);
    if (!l || l.length <= 0) return null;
    return estimateLeg(l.length, this.drive, stored, income, this.rateMul * passageMul(passage && !!l.mission, l.mission));
  }

  snapshot(): VoyageSave {
    const tr = this.trip;
    return {
      seed: this.seed, plan: JSON.parse(JSON.stringify(this.plan)) as VoyagePlan, node: this.node, visited: [...this.visited], legsDone: [...this.legsDone],
      wrecksSeen: this.wrecksSeen, cargoSeen: this.cargoSeen, updraftSeen: this.updraftSeen, drive: this.drive, driveUnlocked: this.driveUnlocked,
      trip: tr ? { leg: tr.leg, dir: tr.dir, dist: tr.dist, drawn: tr.drawn, status: tr.status, event: tr.event ? saveEvent(tr.event) : null, ...(tr.passage ? { passage: true, gate: tr.gate } : {}) } : null,
      ...(this.station.node ? { station: { ...this.station } } : {}),
    };
  }

  /**
   * Gespeicherten Stand übernehmen (Härtung 11.5): nur bekannte IDs, node ∈ visited, Plan regelgerecht (sonst neu aus dem Seed),
   * Strecke geklemmt, Teilstück muss am Knoten hängen. Laden mitten in der Fahrt (11.2): Ablegen → Fahrt am Anfang, Anlegen →
   * Ankunft im nächsten Schritt; die Insel beschleunigt aus dem Stand. dropTrip: Fahrt verwerfen (laufende Mission).
   */
  load(raw: unknown, dropTrip = false, passage = false, won: readonly string[] = []) {
    this.reset();
    if (!raw || typeof raw !== 'object') return;
    const v = raw as Record<string, unknown>;
    const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
    if (num(v.seed)) this.setSeed(Math.floor(Math.abs(v.seed)));
    // M7 13.3/13.4: jedes Blatt für sich – ein gültiger Teil bleibt, ein fehlender/ungültiger kommt neu aus dem Seed (v5-Stände
    // haben noch keinen Sturm-Teil; das Wolkenmeer bleibt dabei bitgleich)
    for (const sheet of ['cloud', 'storm', 'ember'] as const) {
      if (!planPartValid(v.plan, sheet)) continue;
      for (const l of TUNING.travel.legs) {
        const e = (v.plan as VoyagePlan)[l.id];
        if (legHasEvent(l) && legSheet(l) === sheet && e) this.plan[l.id] = { kind: e.kind, at: e.at, seed: e.seed >>> 0 };
      }
    }
    // M7 13.4: Wegpunkte eines gesperrten Blatts gelten nicht (Rückfall auf die Stille Bucht, falls besucht, sonst A)
    // M9 15.4: ein Glutriff-Wegpunkt gilt nur, wenn mindestens ein Teilstück zu ihm frei ist (sonst säße die Insel fest)
    const okNode = (n: NodeId) => nodeDef(n).kind !== 'locked' && sheetUnlocked(nodeSheet(n), won)
      && (nodeSheet(n) !== 'ember' || TUNING.travel.legs.some((l) => (l.a === n || l.b === n) && legUnlocked(l, won)));
    const visited = Array.isArray(v.visited) ? [...new Set(v.visited.filter(isNodeId))].filter(okNode) : [];
    // M9 15.4: Glutriff-Wegpunkt ohne freies Blatt → Sturmauge (H), falls frei und besucht, sonst wie bisher
    const node = isNodeId(v.node) && okNode(v.node) ? v.node
      : visited.includes('I') && isNodeId(v.node) && nodeSheet(v.node) === 'ember' ? 'I'
      : visited.includes('H') && isNodeId(v.node) && nodeSheet(v.node) === 'ember' ? 'H'
      : visited.includes('E') && isNodeId(v.node) && nodeSheet(v.node) !== 'cloud' ? 'E' : 'A';
    if (!visited.includes('A')) visited.unshift('A');
    if (!visited.includes(node)) visited.push(node);
    this.node = node;
    this.visited = visited.filter((n) => nodeDef(n).kind !== 'locked');
    this.legsDone = Array.isArray(v.legsDone) ? [...new Set(v.legsDone.filter(isLegId))] : [];
    this.wrecksSeen = num(v.wrecksSeen) ? Math.max(0, Math.min(LEG_IDS.length, Math.floor(v.wrecksSeen))) : 0;
    this.cargoSeen = num(v.cargoSeen) ? Math.max(0, Math.min(LEG_IDS.length, Math.floor(v.cargoSeen))) : 0;
    this.updraftSeen = num(v.updraftSeen) ? Math.max(0, Math.min(LEG_IDS.length, Math.floor(v.updraftSeen))) : 0;
    this.drive = isDriveStage(v.drive) ? v.drive : TUNING.travel.drive.default;
    this.driveUnlocked = v.driveUnlocked === true;
    // Fahrthebel erst ab Mission 3 (Etappe 3): vorher immer „Fahrt“
    if (!this.driveUnlocked) this.drive = TUNING.travel.drive.default;
    // Korrekturrunde 4c: Händler-Besuch nur am selben Wegpunkt, Verkäufe ganzzahlig ≤ sellMax
    const st = v.station as Record<string, unknown> | undefined;
    if (st && typeof st === 'object' && st.node === node && !(v.trip && typeof v.trip === 'object')) {
      this.station = { node, sold: num(st.sold) ? Math.max(0, Math.min(TUNING.travel.trader.station.sellMax, Math.floor(st.sold))) : 0, bought: st.bought === true, part: st.part === true };
    }
    const t = v.trip as Record<string, unknown> | null | undefined;
    if (dropTrip || !t || typeof t !== 'object' || !isLegId(t.leg)) return;
    const l = legDef(t.leg);
    if (!legOpen(l) || !legUnlocked(l, won) || (l.a !== node && l.b !== node)) return;
    // Passage-Teilstück ohne laufende Passage ist nur nach dem Sieg seiner Mission eine gewöhnliche Fahrt (Härtung, Etappe 3)
    if (l.mission && !passage && !won.includes(l.mission)) return;
    const to = l.a === node ? l.b : l.a;
    const dist = num(t.dist) ? Math.max(0, Math.min(l.length, t.dist)) : 0;
    const drawn = num(t.drawn) ? Math.max(0, t.drawn) : 0;
    const docking = t.status === 'docking';
    const inEvent = t.status === 'event' && !docking;
    // M5 9.5: Passage nur, solange Mission 3 läuft (Aufrufer); Tor-Zustand 0/1/2, am Tor hält die Insel
    const pass = passage && t.passage === true && !!l.mission;
    const pc = passageCfg(l.mission);
    let gate: 0 | 1 | 2 = pass && (t.gate === 1 || t.gate === 2) ? t.gate : 0;
    // M9 8.3: Passage ohne Halt kennt kein „hält am Tor“ – Tor-Zustand folgt der Strecke
    if (pass && !pc.stop) gate = num(t.dist) && t.dist >= pc.gateAt ? 2 : 0;
    const event = pass ? null : loadEvent(t.event, l.id, this.plan[l.id], this.seed, inEvent ? 'event' : docking ? 'docking' : 'sailing');
    const D = TUNING.travel.drive, K = TUNING.travel.dock;
    // Ereignis gespeichert als laufend: Wrack/Händler liegen an (aktiv), Hinterhalt beginnt neu (Aufrufer startet die Vorwarnung);
    // beendeter Hinterhalt bzw. Stille → Weiterfahrt aus dem Stand
    const status: TripStatus = docking ? 'docking' : (inEvent && event && event.phase === 'active') || gate === 1 ? 'event' : 'sailing';
    this.trip = {
      leg: l.id, dir: l.a === node ? 1 : -1, from: node, to, length: l.length, dist: docking ? l.length : dist, drawn,
      // Anlegen → Ankunft im nächsten Schritt; Ablegen → Fahrt am Anfang; Laden ist ein Halt (Rampe 0)
      status, t: docking ? Math.max(K.dockTime, D.decelTime) : status === 'event' ? TUNING.travel.plan.heaveTime : 0, ramp: 0,
      speed: 0, supply: 1, demand: 0, away: Infinity, v0: 0, event, passage: pass, gate,
    };
    if (pass && gate === 0 && this.trip.dist >= pc.gateAt) this.trip.dist = pc.gateAt - 0.5;
    if (pass && gate === 1) this.trip.dist = pc.gateAt;
    if (pass && gate === 2) this.trip.dist = Math.max(this.trip.dist, pc.gateAt);
  }
}

/** Teil-IDs eines Wracks (deck0…, drift0…) */
export function wreckPartIds(): string[] {
  const W = TUNING.travel.wreck;
  const out: string[] = [];
  for (let i = 0; i < W.deckCount; i++) out.push(`deck${i}`);
  for (let i = 0; i < W.driftCount; i++) out.push(`drift${i}`);
  return out;
}

/** Ereignis-Zustand für den Speicherstand (11.1) */
export interface TripEventSave {
  kind: TravelEventKind; phase: TripEvent['phase']; first?: boolean; taken?: string[]; hooked?: string[]; gone?: string[];
  sold?: number; bought?: boolean; part?: boolean; outcome?: TripEvent['outcome'];
  /** M9 5.1: Steigzeit des Bündels (s) */
  t?: number;
}
function saveEvent(e: TripEvent): TripEventSave {
  const o: TripEventSave = { kind: e.kind, phase: e.phase };
  if (e.kind === 'wreck') { o.first = e.first; o.taken = [...e.taken]; o.hooked = [...e.hooked]; }
  else if (e.kind === 'trader') { o.sold = e.sold; o.bought = e.bought; o.part = e.part; }
  else if (e.kind === 'ambush' && e.outcome) o.outcome = e.outcome;
  else if (e.kind === 'cargo') { o.first = e.first; o.taken = [...e.taken]; o.hooked = [...e.hooked]; o.gone = [...e.gone]; }
  else if (e.kind === 'updraft') { o.first = e.first; o.taken = [...e.taken]; o.hooked = [...e.hooked]; o.gone = [...e.gone]; o.t = e.t; }
  return o;
}

/**
 * Ereignis aus dem Speicherstand (11.1, 11.5): unbekannte Art → Stille; `taken` nur bekannte Teil-IDs; am Haken hängende Teile
 * liegen nach dem Laden wieder an ihrem Platz (nicht geborgen) – nach dem Weiterfahren (`done`) bleiben sie in `hooked` und werden
 * beim Laden abgeliefert (Review R3); `sold` ≤ sellMax. status = gespeicherter Fahrt-Abschnitt.
 */
function loadEvent(raw: unknown, leg: LegId, pe: PlanEntry | undefined, seed: number, status: 'event' | 'sailing' | 'docking'): TripEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const kind: TravelEventKind = (EVENT_KINDS as readonly unknown[]).includes(r.kind) ? r.kind as TravelEventKind : 'calm';
  const e = newTripEvent(kind, pe?.at ?? TUNING.travel.plan.eventAtMin, pe?.seed ?? ((seed ^ hashStr(leg)) >>> 0));
  const ids = wreckPartIds();
  if (kind === 'wreck') {
    e.first = r.first === true;
    e.taken = Array.isArray(r.taken) ? [...new Set(r.taken.filter((x): x is string => typeof x === 'string' && ids.includes(x)))] : [];
  } else if (kind === 'trader') {
    e.sold = typeof r.sold === 'number' && Number.isFinite(r.sold) ? Math.max(0, Math.min(TUNING.travel.trader.sellMax, Math.floor(r.sold))) : 0;
    e.bought = r.bought === true;
    e.part = r.part === true;
  }
  if (kind === 'cargo') {
    // M7 A26: Sturmgut – Bündel-IDs c0…; laufend (active) bleibt laufend (kein zweites „voraus“), am Haken Hängendes liefert der
    // Aufrufer beim Laden ab (der Gleiter steht nach dem Laden am Steg)
    const cid = Array.from({ length: TUNING.travel.cargo.count }, (_, i) => `c${i}`);
    const list = (x: unknown) => Array.isArray(x) ? [...new Set(x.filter((y): y is string => typeof y === 'string' && cid.includes(y)))] : [];
    e.first = r.first === true;
    e.taken = list(r.taken);
    e.gone = list(r.gone).filter((x) => !e.taken.includes(x));
    e.hooked = list(r.hooked).filter((x) => !e.taken.includes(x) && !e.gone.includes(x)).slice(0, TUNING.glider.snag.max);
    e.phase = r.phase === 'active' || r.phase === 'done' || status === 'docking' ? 'active' : 'pending';
    return e;
  }
  if (kind === 'updraft') {
    // M9 5.1: ein Bündel 'u0'; Steigzeit geklemmt (oben angekommen ⇒ weg)
    const U = TUNING.travel.updraft, ok = (x: unknown) => x === 'u0';
    const list = (x: unknown) => Array.isArray(x) ? [...new Set(x.filter(ok))] as string[] : [];
    e.first = r.first === true;
    e.taken = list(r.taken);
    e.gone = list(r.gone).filter((x) => !e.taken.includes(x));
    e.hooked = list(r.hooked).filter((x) => !e.taken.includes(x) && !e.gone.includes(x));
    e.phase = r.phase === 'active' || r.phase === 'done' || status === 'docking' ? 'active' : 'pending';
    const tMax = (U.top - U.start) / U.rise;
    e.t = typeof r.t === 'number' && Number.isFinite(r.t) ? Math.max(0, Math.min(tMax, r.t)) : 0;
    return e;
  }
  const done = r.phase === 'done' || status === 'docking';
  if (status === 'event' && kind !== 'calm' && !(kind === 'ambush' && (r.outcome === 'won' || r.outcome === 'plundered' || r.outcome === 'timeout'))) e.phase = 'active';
  else if (done || status === 'event') e.phase = 'done';
  else e.phase = 'pending';
  // Review R3: nach dem Weiterfahren gespeichert, Treibgut noch am Haken → bleibt als „abzuliefern“ stehen (der Aufrufer liefert
  // es beim Laden ab); bei laufendem Wrack liegt es wieder an seinem Platz
  if (kind === 'wreck' && e.phase === 'done' && Array.isArray(r.hooked)) {
    e.hooked = [...new Set(r.hooked.filter((x): x is string => typeof x === 'string' && ids.includes(x) && !e.taken.includes(x)))].slice(0, TUNING.glider.snag.max);
  }
  return e;
}

/** Gespeicherter Reise-Stand (11.1) */
export interface VoyageSave {
  seed: number;
  plan: VoyagePlan;
  node: NodeId;
  visited: NodeId[];
  legsDone: LegId[];
  wrecksSeen: number;
  /** M7 (v6) */
  cargoSeen?: number;
  /** M9 (v7) */
  updraftSeen?: number;
  drive: DriveStage;
  driveUnlocked: boolean;
  /** Korrekturrunde 4c: Besuch am festen Händler */
  station?: { node: NodeId | ''; sold: number; bought: boolean; part: boolean };
  trip: { leg: LegId; dir: 1 | -1; dist: number; drawn: number; status: TripStatus; event: TripEventSave | null; passage?: boolean; gate?: 0 | 1 | 2 } | null;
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
