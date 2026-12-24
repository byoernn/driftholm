import type { CarrierData } from './carrier';
import type { ForgeData } from './forge';
import { TUNING, type DriveStage, type EnergyCircle, type KniffId } from '../config/tuning';
import { windAt } from './wind';
import { Belt } from './belt';
import { socketBlocked } from './geometry';
import { Progress, kniffCost, kniffTime, recordFindIn } from './progress';
import { Vault } from './vault';
import { Voyage, legDef, voyageRegion } from './voyage';
import { Storm, stormWind, type StormContext } from './storm';
import { Ember, emberWind, isVentMission, m6WindMean, newVentSlots, VENT_SLOTS, type EmberContext } from './ember';
import type { CoreData } from './cores';
import type { SealData } from './seals';
import { allowedOnSocket, atMaxCount, buildingStats, gliderShop, parseRelicKey, relicKey, rodMaxCharges, typeCount, ventFullOutput, type BuildingType, type GliderShop, type RelicKey, type Variant } from './types';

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
  /** M3.1 Nachbesserung: Bau/Reparatur bekam im letzten Schritt gar keine Energie (Anzeige „pausiert“; Teilversorgung = verlangsamt) */
  stalled: boolean;
  /** M3: Turm feuert unbemannt automatisch (je Sockel gespeichert, Standard an) */
  auto: boolean;
  /** M3: Schaden an einer Baustelle (HP = max(minSiteHp, Fortschritt × max HP) − siteDamage) */
  siteDamage: number;
  /** M3.1: Reparaturauftrag ist automatisch (Auto-Wartung) statt ausdrücklich */
  repairAuto: boolean;
  /** M3.1: automatischer Auftrag wartet auf Ruhe (im Kampf, Vorrang nicht „Wartung“) */
  held: boolean;
  /** M3.1 Kuppel: Versorgungsgrad 0..1 (geglättet), Hochfahren 0..1 */
  supply: number;
  spin: number;
  /** M7 5.3: Blitzfänger – gespeicherte Ladungen (0 … rodMaxCharges) */
  charges: number;
  /** M9 6.3: Steigschlot – Klappe offen (Spieler) und Stellung 0 (zu) … 1 (offen), läuft in toggleTime s nach */
  open: boolean;
  flap: number;
  /**
   * M9 8.2: festgekrallte Krampen (Laufzeit, nicht gespeichert; setzt der Kampf). > 0 ⇒ Gebäude blockiert: keine Erzeugung, kein
   * Feuer, keine Kuppel, keine Ladung
   */
  clamps: number;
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
  /**
   * M5 8.1: Nebenwelle (Hinterhalt) – solange gesetzt, laufen warning/attack ohne Missionsdaten (wavesDone, Statistik) zu ändern;
   * danach kehrt die Phase nach `prev` zurück. dirOffset (Grad) und reward (Relikt-Schlüssel) aus dem Ereignis-Seed.
   */
  side?: SideWave | null;
  /**
   * M5 9: Passage (Mission 3) – Fahrzeit seit dem Ablegen (s), Ende der letzten Welle in Fahrzeit (s, −1 = noch keine), entfallene
   * Wellen (1-basiert), gateT = Fahrzeit beim Erreichen des Tors (legt die Größe der Torwache fest, gateGrow; fehlt = noch nicht am
   * Tor). Strecke und Tor-Zustand stehen in der Fahrt (voyage.trip).
   */
  passage?: { time: number; lastEnd: number; skipped: number[]; gateT?: number } | null;
  /**
   * M7 7: Sturmlaterne (Mission 4) – Funken 0…lanternNeed, davon auto Selbst-Funken (Wellenende); finalDue = Laterne voll, die
   * Schlusswelle folgt nach der laufenden Welle bzw. Ruhe; final = die Schlusswelle läuft (Vorwarnung/Angriff/Niederlage).
   */
  lantern?: LanternData | null;
  /** M7 8.3: Sturmträger-Stand ab Phase 3 (Checkpoint „Stand beim Unterschreiten“); fehlt = frisch beim Angriff der Welle 2 */
  carrier?: CarrierData | null;
  /** M9 10: Glutesse (Phase, Teil-HP, Atemfenster, Steigung); fehlt = frisch beim Angriff der Welle 2 */
  forge?: ForgeData | null;
  /** M9 7.3: Glutkerne der Mission 7 (geborgen, Nachwachsen, Schlusswelle) */
  cores?: CoreData | null;
  /** M9 9.2: Siegel der Mission 9 (geschlossen, Wiederholungen, Schlusswelle) */
  seals?: SealData | null;
  /**
   * M9 11 (Korrekturrunde): Wiederholung nach dem Kapitelende – keine Relikte, Kniffe oder Energie aus Wellen, beim Sieg nur
   * campaign.chapter2.replayReward E. to = Ziel-Wegpunkt einer Passage (Mission 8), sonst null. Der Stand vor dem Start liegt in
   * missionStart (Abbrechen und Neubeginn setzen ihn zurück).
   */
  replay?: { to: string | null } | null;
}
export interface LanternData { sparks: number; auto: number; finalDue: boolean; final: boolean }

export interface SideWave { kind: 'ambush'; dirOffset: number; reward: string; prev: MissionPhase; /** Etappe 3: Härte nach Streckenfortschritt (fehlt = travel.ambush.hpMul) */ hpMul?: number; /** M9 7.2: Aschesegler-Gruppe (Hinterhalt K–L ab Sieg in Mission 7) */ soarers?: number }

/** Gleiter-Zustand im Speicherstand (M3 6/10) – die Flug-Logik liefert ein eigenes Arbeitspaket. */
export interface GliderData {
  state: 'docked' | 'rebuilding'; hp: number; rebuildLeft: number;
  /** M3.1: Nachbau/Reparatur wartet auf das Wellenende (automatischer Auftrag im Kampf) */
  held?: boolean;
}

/** M3.1: Die drei Energie-Kreise in fester Reihenfolge (Index = Kreis-Nummer). */
export const CIRCLES: readonly EnergyCircle[] = ['defense', 'shield', 'maintenance'];

/** M3.1: Zustand eines Energie-Kreises (Spezifikation M3-1 4, Debug-API 10). */
export interface CircleState {
  circle: EnergyCircle;
  /** Rang 1..3 nach Vorrang */
  rank: number;
  /** Schwelle in E (im Kampf floors[rank] × Kapazität, in Ruhe 0) */
  floor: number;
  /** geglätteter Bedarf und geglättete Zuteilung (E/s) */
  demand: number;
  got: number;
  /** Zuteilung / Bedarf (0..1) */
  supply: number;
  /** unter der Schwelle (mit Hysterese) */
  throttled: boolean;
  /** gedrosselt und mit Bedarf (Anzeige bernstein) */
  active: boolean;
  /** Vorwarnung Stufe 2 (Ticken, Toast): gemessene Prognose ≤ warnEta */
  warn: boolean;
  /** Prognose Stufe 2 bis zur Schwelle (s Sim) oder null: gemessene Bilanz, laufender Schussbedarf, Gegner kurz vor Ankunft */
  eta: number | null;
  /** Vorwarnung: Zeit (s Sim), seit der die Prognose über warnEtaClear liegt bzw. fehlt (Hysterese gegen Flackern) */
  clearT: number;
  /** Vorwarnung Stufe 1 (still, Kerbe pulsiert): vorausschauende Prognose ≤ warnEta (oder Stufe 2) */
  pre: boolean;
  /** Prognose Stufe 1 (s Sim) oder null: pessimistisch mit gehaltenem Schussbedarf und Anflug */
  etaPre: number | null;
  preClearT: number;
  /** Stufe 2 scharf (nach einer Drosselung in einer Welle erst wieder nach einem Vorrang-Wechsel bzw. in der nächsten Welle) */
  rearm: boolean;
  /**
   * Nachbesserung 2 (L4): Kreis hat Verbraucher (Schild: eingeschaltete Kuppel; Wartung: laufender/wartender Auftrag; Abwehr:
   * Turm). Kreise ohne Verbraucher zählen bei der Rangvergabe für Schwellen nicht – die übrigen rücken auf.
   */
  users: boolean;
  /**
   * Nachbesserung 2 (F1): angezeigte Countdown-Zahl (s Sim) während Stufe 2 oder null = Textform („wird knapp“). Nur aus der
   * gemessenen Prognose (Kampf-Mittel/Dauerverbrauch, etaMeasured), fällt höchstens 1 s je s und steigt nie.
   */
  shown: number | null;
  /** Countdown in dieser Stufe-2-Phase auf Textform festgelegt (Prognose stieg um mehr als warnShowJump) */
  shownLock: boolean;
  /** Stufe-2-Prognose nur aus gemessener Bilanz (Kampf-Mittel, Dauerverbrauch) – ohne Anflug-/Salven-Zweig */
  etaMeasured: number | null;
  /** zweckgebundenes Guthaben (E, Teil von stored) */
  credit: number;
  /** wartende automatische Aufträge */
  held: number;
  /** Laufwerte des Schritts: angefordert, bezahlt (E) */
  req: number;
  paid: number;
}

const newCircle = (circle: EnergyCircle): CircleState => ({
  circle, rank: 1, floor: 0, demand: 0, got: 0, supply: 1, throttled: false, active: false, warn: false, eta: null, clearT: 0, pre: false, etaPre: null, preClearT: 0, rearm: true, users: true, shown: null, shownLock: false, etaMeasured: null, credit: 0, held: 0, req: 0, paid: 0,
});

export function freshMission(): MissionData {
  return { id: TUNING.mission.id, wavesDone: 0, phase: 'calm', timer: TUNING.waves.calmFirst * TUNING.mission.difficulty.calmMul, stats: { kills: 0, escaped: 0, lost: 0, time: 0 } };
}

export type SimEvent =
  | { kind: 'buildStart'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'buildDone'; socket: number; type: BuildingType; variant: Variant }
  /** M9 6.3: Klappe des Steigschlots umgeschaltet */
  | { kind: 'ventFlap'; socket: number; open: boolean }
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
  | { kind: 'beltFull'; key: RelicKey; spawn: string | null; reason: 'stack' | 'slots'; /** QA F7c: Truhenhaus steht, aber die Truhe nimmt nichts mehr an */ vaultFull: boolean }
  | { kind: 'dropped'; key: RelicKey }
  /** Schildpylon bei leerem Speicher automatisch abgeschaltet (Spezifikation 3.3) */
  | { kind: 'pylonAutoOff'; socket: number }
  /** M3: Baustelle durch Treffer zerstört (Relikt zurück wie Bauabbruch, Energie verloren) */
  | { kind: 'siteDestroyed'; socket: number; type: BuildingType; variant: Variant }
  | { kind: 'heartRepairStart' }
  | { kind: 'heartRepairDone' }
  /** M3: Gleiter am Steg nachgebaut */
  | { kind: 'gliderRebuilt' }
  /** M3.1: Kreis-Vorwarnung, Drosselung, Erholung (Spezifikation M3-1 4.5) */
  | { kind: 'circleWarn'; circle: EnergyCircle; rank: number; eta: number }
  | { kind: 'circleThrottled'; circle: EnergyCircle; rank: number }
  | { kind: 'circleRecovered'; circle: EnergyCircle; rank: number }
  /** M3.1: Ruhe beginnt – Auto-Wartung startet (Anzahl Gebäude, Gleiter, geschätzte Kosten) */
  | { kind: 'maintenanceStart'; buildings: number; glider: boolean; cost: number }
  /** M3.1 Nachbesserung (Lead C): Ruhe beginnt nach einer Welle, in der ein Kreis gedrosselt war (Hinweis „mehr Erzeuger bauen“) */
  | { kind: 'energyShort' }
  /** M4: Kniff gelernt (Welle, Fund, Debug), Werkbank-Auftrag begonnen/fertig/abgebrochen */
  | { kind: 'kniffLearned'; id: KniffId; source: 'wave' | 'find' | 'debug' | 'migrate' | 'event' }
  | { kind: 'kniffDone'; id: KniffId; level: number }
  | { kind: 'jobStart'; id: KniffId; level: number }
  | { kind: 'jobCancel'; id: KniffId; refund: number }
  /** M4 4.2: Relikt fliegt als Funke zur Truhe (Gürtel voll) bzw. ist dort gelandet; Inhalt einer zerstörten Truhe verteilt */
  | { kind: 'toVault'; key: RelicKey; x: number; y: number; z: number; socket: number }
  | { kind: 'vaultLanded'; key: RelicKey; ok: boolean }
  | { kind: 'vaultSpilled'; socket: number; n: number }
  | { kind: 'stored'; key: RelicKey }
  | { kind: 'unstored'; key: RelicKey };

/**
 * M9 15.1: Kapitel 2 (Glutriff). unlocked = Blatt 3 frei (Sieg M5), titleSeen = Kapitel-Tafel gezeigt, pulseSeen = Randknoten I hat
 * einmal pulsiert, notice = Toast „Hinter dem Sturmauge glimmt ein Weg“ steht aus (Migration v6). done/epilogSeen/stats ab Stufe 5.
 */
export interface Chapter2Data {
  unlocked: boolean; done: boolean; doneAt: number; epilogSeen: boolean; titleSeen: boolean; pulseSeen: boolean; notice: boolean;
  /**
   * M9 11: Statistik Kapitel 2 – Abschüsse (davon Segler), gelöste Krampen; playTime = Spielzeit seit der Kapitel-Tafel (s, Simulation),
   * forgeTime = Kampfzeit gegen die Esse beim ersten Sieg (s, 0 = noch keiner)
   */
  stats: { kills: number; soarers: number; clampsFreed: number; playTime: number; forgeTime: number };
}
export interface CampaignData { done: boolean; doneAt: number; epilogSeen: boolean; stats: { kills: number; relics: number }; chapter2: Chapter2Data }
export const freshChapter2 = (): Chapter2Data => ({ unlocked: false, done: false, doneAt: 0, epilogSeen: false, titleSeen: false, pulseSeen: false, notice: false, stats: { kills: 0, soarers: 0, clampsFreed: 0, playTime: 0, forgeTime: 0 } });
export const freshCampaignData = (): CampaignData => ({ done: false, doneAt: 0, epilogSeen: false, stats: { kills: 0, relics: 0 }, chapter2: freshChapter2() });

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
  /** M4: Welle der Belohnung (Versatz mehrerer Relikte einer Welle; nicht gespeichert) */
  rewardWave?: number;
}

/** Fundort mit Weltposition (vom Aufrufer gesetzt, da abhängig von der Inselgeometrie). */
/** M5: hidden = Fundort liegt auf einer Ankerinsel, die gerade nicht am Ankerplatz ist (nicht aufsammelbar) */
export interface SpawnPoint { id: string; x: number; y: number; z: number; type: BuildingType; variant: Variant; hidden?: boolean }

export interface EnergySnapshot {
  stored: number; capacity: number; income: number; drain: number; net: number; netSmoothed: number; wind: number; starved: boolean;
}

export interface BuildOptions {
  instant?: boolean;
  free?: boolean;
  /** Position der Figur (horizontal) – blockiert Sockel in ihrer Nähe */
  player?: { x: number; z: number } | null;
  /** M4 4.2: Relikt aus der Truhe statt aus dem Gürtel */
  fromVault?: boolean;
}

export type BuildRefusal = 'none' | 'occupied' | 'unsuitable' | 'blocked' | 'noRelic' | 'invalid' | 'maxCount';

const EPS = 1e-9;
/** Arbeitsfeld der Einnahme-Teilung (keine Allokation je Schritt) */
const shareTmp = [0, 0, 0];

export class BaseSim {
  sockets: SocketSim[] = [];
  readonly belt = new Belt();
  dropped: DroppedRelic[] = [];
  collected = new Set<string>();
  crystalReturns: CrystalReturn[] = [];
  /** Fundorte mit Weltposition (für pickup) */
  spawns: SpawnPoint[] = [];
  /** M4 2.5: Kniff-Funde in der Welt (Weltposition der Rolle) – vom Spiel gesetzt, im Harness leer */
  findPoints: { id: string; x: number; y: number; z: number; kniff: KniffId; hidden?: boolean }[] = [];
  /** Bodenhöhe der Heimatinsel (für abgelegte Relikte); Standard 0 für Tests */
  groundAt: (x: number, z: number) => number = () => 0;
  stored = 0;
  /** Spielzeit der Simulation (s) – Grundlage für wind(t) */
  time = 0;
  windOverride: number | null = null;
  /** M4 2: Kniffe und Werkbank-Auftrag (gespeichert); Gürtel, Reserve und Erzeuger-Faktoren leiten sich daraus ab */
  readonly progress = new Progress();
  /** M4 4: Truhenhaus-Fächer (gespeichert; nur mit fertigem Truhenhaus nutzbar) */
  readonly vault = new Vault();
  /** M5: Reise – Wegpunkt, Fahrplan, Fahrt; der Antrieb ist ein Verbraucher im Kreis Wartung (endStep) */
  readonly voyage = new Voyage();
  /** M7 4: Sturm (Stufe, Böen) – abgeleitet, nicht gespeichert; Schritt in endStep */
  readonly storm = new Storm();
  /** M9 4: Glut (Glutstufe, Riffsäulen, Flaute) */
  readonly ember = new Ember();
  /** M9 5.1: Steigfund-Säule (vom Spiel/Harness je Schritt gesetzt) */
  readonly emberCtx: EmberContext = { fighting: false, final: false, extra: { on: false, x: 0, z: 0 }, vents: newVentSlots(), seed: 0, wave: 0 };
  /** Debug setStorm: wiederverwendeter Kontext (keine Allokation je Schritt) */
  private readonly stormCtx: StormContext = { region: 'cloud', fighting: false, legLevel: 0, gustMul: 1, place: '', wave: 0, seed: 0, cell: false, damageMul: 1, firstGround: 0, strikeOk: false };
  /** M4 8.3: gewonnene Missionen und Missions-Startstand (vollständiger Stand ohne missionStart/checkpoint) */
  missionsWon: string[] = [];
  missionStart: Record<string, unknown> | null = null;
  /** M7 9: Kampagnenstand (gespeichert; der Epilog folgt in Stufe 4) */
  campaign: CampaignData = freshCampaignData();
  /** Debug setReserve({ max, regenPerSec }): überschreibt die abgeleiteten Werte (nicht gespeichert) */
  reserveOverride: { max: number | null; regen: number | null } = { max: null, regen: null };
  /** Zeitreserve (M4 6): Kapazität (s) und Aufladerate (s/s) – abgeleitet aus den Kniffen */
  /** M9 7.3: Zeitreserve-Kapazität + coreReserveCap s je geborgenem Kern, nur solange Mission 7 läuft (nicht dauerhaft) */
  get reserveMax(): number {
    const m = this.mission, c = m.cores;
    const bonus = m.id === 'm7' && c && m.phase !== 'won' ? c.got.length * TUNING.missions.m7.coreReserveCap : 0;
    return (this.reserveOverride.max ?? this.progress.reserveMax) + bonus;
  }
  set reserveMax(v: number) { this.reserveOverride.max = v; }
  get reserveRegen(): number { return this.reserveOverride.regen ?? this.progress.reserveRegen; }
  set reserveRegen(v: number) { this.reserveOverride.regen = v; }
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
  /** M3.1: Vorrang-Stellung (gespeichert, bleibt über Wellen) */
  priority: EnergyCircle = TUNING.energy.priority.default;
  /** M3.1: Kreise (Index wie CIRCLES) */
  readonly circles: CircleState[] = CIRCLES.map(newCircle);
  /** M3.1 Laufzeit-Schalter: Auto-Wartung bzw. Ruhebetrieb der Kuppeln (Spiel: an; Testmodus und Unit-Tests: aus = M2-Verhalten) */
  autoMaintenance = false;
  calmRules = false;
  /** M3.1: ausdrücklicher Gleiter-Auftrag (Halten am Steg) – läuft im Kampf trotz Halten */
  gliderOrdered = false;
  /**
   * M3.1 Nachbesserung (Vorwarnung, Lead A): erwarteter Schussbedarf der Türme mit Ziel (E/s). Die Türme melden ihn je Schritt
   * über shotStarved (engaged); steigt sofort, fällt mit warnShotFall – Grundlage der vorausschauenden Prognose.
   */
  shotDemand = 0;
  /**
   * Vorwarnung Stufe 2 (Spezifikation 6.4.2): Kampf-Mittelwerte seit Beginn des Kampfs – Dauer (s), bezahlt je Kreis (E),
   * Erzeugung (E) – und Bedarf der Gegner im Anflug: Trefferpunkte der Welle (reportThreat), davon schon erschienen, im Kampf
   * abgebaute Trefferpunkte; daraus der Energiebedarf der erschienenen Gegner (nearNeed, E; Infinity = nicht gemeldet).
   */
  private fightT = 0;
  private fightPaid = [0, 0, 0];
  private fightInc = 0;
  /** Abnahme des Speichers im Kampf (E, Verbrauch − Erzeugung) */
  private fightDrop = 0;
  private threatAll = -1;
  private stepThreat = -1;
  private stepThreatNear = 0;
  private hpRemoved = 0;
  nearNeed = Infinity;
  private stepShotDemand = 0;
  /** Prognose vor dem Kontakt: voller Schussbedarf aller Türme mit Ziel oder anfliegendem Gegner (E/s), früheste Ankunft (s) */
  shotPotential = 0;
  shotArrive = Infinity;
  private stepShotPot = 0;
  private stepArrive = Infinity;
  /** in diesem Kampf war ein Kreis gedrosselt (Hinweis zu Beginn der Ruhe) */
  private combatThrottled = false;
  /** Gleiter-Zustand des letzten Schritts (erkennt Zerstörung am Steg-Auftrag vorbei) */
  private gliderSeen: GliderData['state'] = 'docked';

  private stepProduced = 0;
  private stepConsumed = 0;
  private wasCombat = false;
  /** M3.1 Nachtrag: Überladung der Kuppeln (0..1), folgt Vorrang Schild im Kampf mit Rampe (boostUp/boostDown) */
  boost = 0;
  /** M4 Nachbesserung B1: Last der Überladung (s Dauerbetrieb, gewichtet mit boost; 0..fatigueHold + fatigueFade) */
  boostStrain = 0;
  /** M7 5.3: Funkenkuppel – Restzeit (s); solange > 0 dämpfen alle Kuppeln mit shieldBurst.absorb, ohne Grundlast und Ermüdung */
  sparkDome = 0;
  /** M7 4.3: Härte der laufenden Welle (Mission setzt sie je Schritt, reportThreat) – Blitzschaden × Härte */
  waveHardness = 1;
  /** M7 5.3: Vorrang gerade gewechselt – Ladungen folgen erst nach switchDelay s (Restzeit) */
  rodHold = 0;
  /** M7 Kap. 26 (a): Ladungsbindung – Restzeit (s), in der der Vorrang nach einem Funken im Kampf auf Wartung festsitzt */
  chargeBind = 0;

  constructor() {
    // M7 3.4: Freischaltung der Sturm-Teilstücke folgt den gewonnenen Missionen (auch nach dem Laden: Referenz wird getauscht)
    this.voyage.won = () => this.missionsWon;
    this.reset();
  }

  /** Frischer Spielstand (Spezifikation 2.2/3.1). */
  reset() {
    this.sockets = TUNING.build.sockets.map((s) => ({
      id: s.id, x: s.x, z: s.z, state: 'empty' as SocketState, type: null, variant: null,
      progress: 0, drawn: 0, hp: 0, repairing: false, on: false, powered: false, free: false, waiting: false, stalled: false, auto: true, siteDamage: 0,
      repairAuto: false, held: false, supply: 1, spin: 1, charges: 0, open: false, flap: 0, clamps: 0,
    }));
    for (const s of TUNING.build.sockets) {
      if (s.prebuilt) this.finishBuild(this.sockets[s.id], s.prebuilt as BuildingType, 'crystal', false, false);
    }
    this.belt.reset();
    this.progress.reset();
    this.vault.reset();
    this.voyage.reset();
    this.campaign = freshCampaignData();
    this.storm.reset();
    this.ember.reset();
    this.missionsWon = [];
    this.missionStart = null;
    this.reserveOverride = { max: null, regen: null };
    this.applyProgress();
    this.dropped = [];
    this.collected.clear();
    this.crystalReturns = [];
    this.stored = TUNING.energy.startStored;
    this.time = 0;
    this.windOverride = null;
    this.income = this.drain = this.net = this.netSmoothed = 0;
    this.starved = false;
    this.turretStarved = false;
    this.events = [];
    this.heartHp = TUNING.heart.hp;
    this.heartRepairing = false;
    this.heartWaiting = false;
    this.mission = freshMission();
    this.glider = { state: 'docked', hp: TUNING.glider.hp, rebuildLeft: 0, held: false };
    this.checkpoint = null;
    this.priority = TUNING.energy.priority.default;
    this.gliderOrdered = false;
    this.gliderSeen = 'docked';
    this.wasCombat = false;
    this.combatThrottled = false;
    this.shotDemand = this.stepShotDemand = this.hpRemoved = this.fightT = this.fightInc = this.fightDrop = 0;
    this.threatAll = this.stepThreat = -1; this.nearNeed = Infinity; this.fightPaid.fill(0);
    this.boost = 0;
    this.boostStrain = 0;
    this.sparkDome = 0;
    this.rodHold = 0;
    this.chargeBind = 0;
    this.resetCircles();
  }

  // ---------- M3.1: Kreise, Vorrang, Schwellen ----------

  /** Kampf = Mission in warning/attack (Schwellen, Halten, Kuppeln scharf). */
  get inCombat(): boolean { const p = this.mission.phase; return p === 'warning' || p === 'attack'; }

  /**
   * Rang (1..3) eines Kreises nach Vorrang: Vorrang zuerst, die übrigen in fester Reihenfolge. Nachbesserung 2 (L4): Kreise ohne
   * Verbraucher (circle.users) zählen nicht – sie stehen hinten, die übrigen rücken auf (sonst hielte „Schild vor“ ohne Kuppel
   * die Abwehr an der 15-%-Schwelle fest). Zwischengespeichert in updateRanks (je Schritt und bei Vorrang-Wechsel).
   */
  rankOf(c: EnergyCircle): number { return this.ranks[CIRCLES.indexOf(c)]; }
  private readonly ranks = [1, 2, 3];
  /** Reihenfolge nach Vorrang ohne Rücksicht auf Verbraucher (Spezifikation 4.1), je Stellung vorberechnet */
  private static readonly nominal: Record<EnergyCircle, number[]> = Object.fromEntries(CIRCLES.map((p) =>
    [p, [p, ...TUNING.energy.priority.order.filter((o) => o !== p)].map((c) => CIRCLES.indexOf(c))])) as Record<EnergyCircle, number[]>;
  /** Hat der Kreis Verbraucher? (Schild: eingeschaltete Kuppel; Wartung: laufender oder wartender Auftrag; Abwehr: Turm) */
  private computeUsers() {
    let d = false, sh = false, m = false;
    for (const s of this.sockets) {
      if (s.state === 'ready' && (s.type === 'turret' || s.type === 'hailTower')) d = true;
      else if (s.state === 'ready' && s.type === 'pylon' && s.on) sh = true;
      if ((s.state === 'building' && !s.free) || (s.state === 'ready' && s.repairing)) m = true;
    }
    const g = this.glider;
    if (this.progress.job && !this.progress.job.held) m = true;
    // M5 4.2: Antrieb (Fahrt) im Kreis Wartung
    if (this.voyage.driveActive) m = true;
    if (this.heartRepairing || g.state === 'rebuilding' || (g.state === 'docked' && this.gliderAtPad && g.hp < this.gliderShop().maxHp)) m = true;
    const cs = this.circles, r = this.lastReq;
    // wer im letzten Schritt Energie angefordert hat, hat offensichtlich einen Verbraucher (auch ohne Gebäude, z. B. Tests)
    cs[0].users = d || r[0]; cs[1].users = sh || r[1]; cs[2].users = m || r[2];
  }
  private readonly lastReq = [false, false, false];
  circle(c: EnergyCircle): CircleState { return this.circles[CIRCLES.indexOf(c)]; }
  /** Schwelle eines Kreises in E: nur im Kampf (in Ruhe ziehen alle bis 0). */
  floorOf(c: EnergyCircle): number {
    return this.inCombat ? TUNING.energy.priority.floors[this.rankOf(c) - 1] * this.capacity : 0;
  }
  /** Speicher ohne zweckgebundene Guthaben. */
  get freeStored(): number {
    const cs = this.circles;
    return this.stored - Math.max(0, cs[0].credit) - Math.max(0, cs[1].credit) - Math.max(0, cs[2].credit);
  }
  /** Was ein Kreis jetzt ausgeben darf: Guthaben + Speicher oberhalb seiner Schwelle. */
  available(c: EnergyCircle, creditKeep = 0): number {
    const k = this.circles[CIRCLES.indexOf(c)];
    const cs = this.circles;
    const credits = Math.max(0, cs[0].credit) + Math.max(0, cs[1].credit) + Math.max(0, cs[2].credit);
    const pool = credits > 0 ? this.stored - credits - this.floorOf(c) : this.stored - this.floorOf(c);
    return Math.max(0, k.credit - creditKeep) + Math.max(0, pool);
  }
  /**
   * Energie für einen Kreis abbuchen: erst Guthaben (oberhalb creditKeep), dann Speicher oberhalb der Schwelle.
   * Gibt den bezahlten Betrag zurück (≤ amount). Zählt Bedarf und Zuteilung.
   */
  draw(c: EnergyCircle, amount: number, creditKeep = 0): number {
    if (amount <= 0) return 0;
    const k = this.circles[CIRCLES.indexOf(c)];
    k.req += amount;
    const take = Math.min(amount, this.available(c, creditKeep));
    if (take <= 0) return 0;
    const fromCredit = Math.min(Math.max(0, k.credit - creditKeep), take);
    k.credit -= fromCredit;
    this.stored -= take;
    if (this.stored < 0) this.stored = 0;
    this.stepConsumed += take;
    k.paid += take;
    return take;
  }
  /** Bedarf melden, ohne zu zahlen (Turm wartet auf Energie). */
  request(c: EnergyCircle, amount: number) { if (amount > 0) this.circles[CIRCLES.indexOf(c)].req += amount; }

  /** Vorrang setzen (wie Tippen); kostet nichts, wirkt sofort. */
  /**
   * Review R5: Hebel-Stufe setzen – wie der Vorrang eine Spielerentscheidung: der Checkpoint übernimmt sie („Welle wiederholen“,
   * Neuladen im Kampf).
   */
  setDrive(stage: DriveStage) {
    this.voyage.drive = stage;
    const v = this.checkpoint?.voyage as { drive?: unknown } | undefined;
    if (v && typeof v === 'object') v.drive = stage;
  }

  setPriority(c: EnergyCircle): boolean {
    if (!CIRCLES.includes(c)) return false;
    // M7 Kap. 26 (a): Ladungsbindung – nach einem Funken im Kampf bleibt Wartung chargeBind s vorn
    if (this.chargeBind > 0 && c !== this.priority) return false;
    // neue Schwellen: Vorwarnung Stufe 2 wieder scharf (die Lage ist neu, Spezifikation 6.4.2)
    if (c !== this.priority) { for (const k of this.circles) k.rearm = true; this.rodHold = TUNING.combat.rod.switchDelay; }
    this.priority = c;
    // Nachbesserung 2 (F3): Vorrang ist eine Spielerentscheidung, kein Weltzustand – der Checkpoint übernimmt die zuletzt gewählte
    // Stellung („Welle wiederholen“, Neuladen im Kampf)
    if (this.checkpoint) this.checkpoint.priority = c;
    this.updateRanks();
    return true;
  }
  /** Vorrang weiterschalten: Abwehr → Schild → Wartung → Abwehr. */
  cyclePriority(): EnergyCircle {
    const i = CIRCLES.indexOf(this.priority);
    this.setPriority(CIRCLES[(i + 1) % CIRCLES.length]);
    return this.priority;
  }
  private updateRanks() {
    this.computeUsers();
    const ord = BaseSim.nominal[this.priority];
    let r = 1;
    for (let pass = 0; pass < 2; pass++) for (const i of ord) if (this.circles[i].users === (pass === 0)) this.ranks[i] = r++;
    for (const k of this.circles) { k.rank = this.rankOf(k.circle); k.floor = this.floorOf(k.circle); }
  }
  private resetCircles() {
    for (const k of this.circles) {
      k.demand = 0; k.got = 0; k.supply = 1; k.throttled = false; k.active = false; k.warn = false; k.eta = null; k.clearT = 0; k.pre = false; k.etaPre = null; k.preClearT = 0; k.rearm = true; k.shown = null; k.shownLock = false; k.etaMeasured = null; k.credit = 0; k.held = 0; k.req = 0; k.paid = 0;
    }
    this.updateRanks();
  }

  /**
   * Einnahme dieses Schritts (bereits in stored) nach Gewicht auf die Kreise mit Bedarf teilen (Wasserstand); Anteile von
   * Kreisen unter ihrer Schwelle werden zweckgebunden (Guthaben, gedeckelt). Hat nur ein Kreis ohne Schwelle Bedarf, bleibt
   * alles frei – dann ist die Regel mit dem alten Verhalten identisch (Harness-Regression).
   */
  private shareIncome(added: number, freeBefore: number) {
    if (added <= 0) return;
    const PR = TUNING.energy.priority;
    const cs = this.circles;
    let n = 0, only = -1;
    for (let i = 0; i < 3; i++) if (cs[i].demand > PR.demandMin) { n++; only = i; }
    if (n === 0) return;
    // ein einziger Verbraucher ohne Schwelle zieht ohnehin alles aus dem Speicher – nichts zweckbinden (bitgleich zum alten Verhalten);
    // eine Schuld aus vorgestreckter Dämpfung tilgt er trotzdem zuerst (Nachbesserung: vorher blieb sie hier stehen)
    if (n === 1 && this.floorOf(cs[only].circle) <= 0) { this.repayDebt(cs[only], added); return; }
    const h = TUNING.physics.fixedStep;
    // Wasserstand: Anteil nach Gewicht, gedeckelt auf den Bedarf; Überschuss an die übrigen
    let rest = added;
    shareTmp[0] = shareTmp[1] = shareTmp[2] = 0;
    for (let iter = 0; iter < 3 && rest > 1e-12; iter++) {
      let wsum = 0;
      for (let i = 0; i < 3; i++) {
        const k = cs[i];
        if (k.demand > PR.demandMin && shareTmp[i] < k.demand * h - 1e-12) wsum += PR.weights[k.rank - 1];
      }
      if (wsum <= 0) break;
      let given = 0;
      for (let i = 0; i < 3; i++) {
        const k = cs[i];
        if (!(k.demand > PR.demandMin && shareTmp[i] < k.demand * h - 1e-12)) continue;
        const want = (rest * PR.weights[k.rank - 1]) / wsum;
        const g = Math.min(want, k.demand * h - shareTmp[i]);
        shareTmp[i] += g; given += g;
      }
      rest -= given;
    }
    for (let i = 0; i < 3; i++) {
      const k = cs[i];
      let g = shareTmp[i];
      if (g <= 0) continue;
      // Schuld aus vorgestreckter Dämpfung (payAbsorb) zuerst aus dem eigenen Anteil tilgen – diese Energie ist schon verbraucht
      g -= this.repayDebt(k, g);
      if (g <= 0) continue;
      // nur Kreise unter ihrer Schwelle leben vom Anteil; oberhalb bleibt er im Speicher (dort zieht der Kreis ihn)
      if (freeBefore > this.floorOf(k.circle) + 1e-9) continue;
      k.credit = Math.min(PR.creditCap, k.credit + g);
    }
  }

  /**
   * Schuld eines Kreises (negatives Guthaben aus payAbsorb) tilgen, höchstens `budget` E und nie mehr als der Speicher.
   * Die Energie wurde bereits verbraucht (Dämpfung) – sie verlässt jetzt den Speicher. Gibt den getilgten Betrag zurück.
   */
  private repayDebt(k: CircleState, budget: number): number {
    if (k.credit >= 0 || budget <= 0) return 0;
    const r = Math.min(budget, -k.credit, this.stored);
    if (r <= 0) return 0;
    k.credit += r; this.stored -= r; this.stepConsumed += r;
    return r;
  }
  /** Offene Schuld des Kreises Schild (E, ≥ 0). */
  get debt(): number { return Math.max(0, -this.circles[1].credit); }
  /** Speicher abzüglich offener Schuld – das, was ein Speicherstand sichern darf (Schuld wird nie erlassen). */
  get storedNet(): number { return Math.max(0, this.stored - this.debt); }

  /**
   * M3.1 Nachtrag: Bei Vorrang Schild im Kampf sind die Kuppeln **überladen** – stärkere Dämpfung (boostAbsorb statt absorb),
   * dafür höhere Grundlast (drain · boostDrainMul). Der Grad `boost` folgt der Stellung mit Rampe (boostUp hoch, boostDown ab),
   * damit Bomben, die beim Zurückschalten noch fallen, gedämpft werden und Hin-und-her-Tippen nichts bringt.
   */
  get shieldBoost(): boolean { return this.inCombat && this.priority === 'shield'; }
  /** QA F4: Steht mindestens eine fertige, eingeschaltete Kuppel (Schildpylon)? Nur dann wirkt die Überladung. */
  hasActiveDome(): boolean {
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) return true;
    return false;
  }
  /** Grundlast einer eingeschalteten Kuppel im Kampf (E/s), inkl. Überladung. */
  pylonDrain(): number {
    // M7 5.3: Funkenkuppel trägt sich selbst (keine Grundlast)
    if (this.sparkDome > 0) return 0;
    const P = TUNING.build.buildings.pylon;
    return P.drain * (1 + (P.boostDrainMul - 1) * this.boost);
  }
  /** M4 Nachbesserung B1: verbleibende Kraft der Überladung (1 = frisch, fatigueFloor = ermüdet). */
  get boostStamina(): number {
    const P = TUNING.build.buildings.pylon;
    const over = this.boostStrain - P.fatigueHold;
    if (over <= 0) return 1;
    return Math.max(P.fatigueFloor, 1 - (1 - P.fatigueFloor) * Math.min(1, over / P.fatigueFade));
  }
  /** Wirksamer Überladungsgrad (Rampe × Kraft) – bestimmt Dämpfung und Leuchten; die Grundlast folgt `boost`. */
  get boostEff(): number { return this.boost * this.boostStamina; }
  /** Kuppel eines Pylons: wirksame Dämpfung (0..absorb bzw. boostAbsorb) nach Versorgung und Hochfahren. */
  absorbEff(s: SocketSim): number {
    if (s.state !== 'ready' || s.type !== 'pylon' || !s.on) return 0;
    if (this.sparkDome > 0) return TUNING.combat.rod.shieldBurst.absorb * s.spin;
    const P = TUNING.build.buildings.pylon;
    return (P.absorb + (P.boostAbsorb - P.absorb) * this.boostEff) * s.supply * s.spin;
  }

  /**
   * Schaden-Dämpfung bezahlen (Kreis Schild). Reicht es im Kampf nicht, streckt der Kreis Schild den Rest vor (Schuld bis creditCap),
   * die er aus seinen nächsten Einnahme-Anteilen tilgt – die Kuppel dämpft nach ihrer Versorgung, ist danach kurz schwächer.
   * Gibt den bezahlten (bzw. vorgestreckten) Betrag zurück.
   */
  payAbsorb(cost: number): number {
    let paid = this.draw('shield', cost);
    const rest = cost - paid;
    if (rest > 1e-12 && this.inCombat) {
      const k = this.circles[1];
      const debt = Math.min(rest, Math.max(0, TUNING.energy.priority.creditCap + Math.min(0, k.credit)));
      if (debt > 0) { k.credit = Math.min(0, k.credit) - debt; k.paid += debt; paid += debt; }
    }
    return paid;
  }

  /** M7 4.1: im Sturmgürtel weht es stärker (storm.windMean); sonst unverändert */
  get wind(): number {
    if (this.windOverride !== null) return this.windOverride;
    // M9 4.5: Flaute im Glutriff
    if (this.ember.region === 'ember') return emberWind(this.time, this.emberCtx.windMean);
    return this.storm.region === 'storm' ? stormWind(this.time) : windAt(this.time);
  }

  get capacity(): number {
    let c: number = TUNING.energy.baseCapacity;
    for (const s of this.sockets) {
      if ((s.state === 'ready' || s.state === 'demolishing') && s.type === 'generator') c += buildingStats('generator', s.variant!).capacity + this.progress.generatorCapacity;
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
    // M4 4.2: Reihenfolge Gürtel → Truhe → abgelegt am Sockel
    if (this.toVault(key, s.x, this.groundAt(s.x, s.z) + TUNING.relics.floatHeight, s.z)) return;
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

  /**
   * Gürtel-Fortschritt setzen (Debug setBelt). M4: Platzzahl/Stapellimit sind abgeleitet – setzt die Kniffe `beltSlot`/`stack`
   * (gelernt = ausgebaut) passend (Plätze 5…8, Stapellimit auf die nächste Stufe ≤ Wunsch). Überzähliges wird bei (cx, cz) abgelegt.
   */
  setBelt(slots: number, stackLimit: number, cx: number = TUNING.player.spawnX, cz: number = TUNING.player.spawnZ): number {
    const B = TUNING.belt, p = this.progress;
    const n = Math.max(B.slotsStart, Math.min(B.slotsMax, Math.floor(slots) || B.slotsStart));
    let st = 0;
    for (let i = 0; i < B.stackSteps.length; i++) if (B.stackSteps[i] <= stackLimit) st = i;
    p.done.beltSlot = p.learned.beltSlot = n - B.slotsStart;
    p.done.stack = p.learned.stack = st;
    if (p.job && (p.job.id === 'beltSlot' || p.job.id === 'stack')) p.job = null;
    return this.applyProgress(cx, cz);
  }

  /**
   * M4: abgeleitete Werte (Gürtel-Plätze, Stapellimit, Truhen-Limit) aus den Kniffen übernehmen. Was nicht mehr passt, geht in die
   * Truhe bzw. wird bei (cx, cz) abgelegt (nie gelöscht). Gibt die Zahl der verschobenen Relikte zurück.
   */
  applyProgress(cx: number = TUNING.player.spawnX, cz: number = TUNING.player.spawnZ): number {
    const p = this.progress;
    let spill: RelicKey[] = [];
    if (this.belt.slotCount !== p.beltSlots || this.belt.stackLimit !== p.stackLimit) spill = this.belt.setCapacity(p.beltSlots, p.stackLimit);
    if (this.vault.stackLimit !== p.stackLimit) spill = spill.concat(this.vault.setStackLimit(p.stackLimit));
    const rest = spill.filter((k) => !this.storeDirect(k));
    this.dropAround(rest, cx, cz, TUNING.save.migrateDropRadius);
    return spill.length;
  }

  // ---------- M4: Kniffe und Werkbank ----------

  /** Kniff lernen (Welle, Fund, Debug). Gibt die gelernten Stufen zurück. */
  learnKniff(id: KniffId, n = 1, source: 'wave' | 'find' | 'debug' | 'migrate' | 'event' = 'debug'): number {
    const got = this.progress.learn(id, n);
    if (got > 0) this.events.push({ kind: 'kniffLearned', id, source });
    return got;
  }

  /** Debug: Kniff sofort ausbauen (ohne Energie). */
  completeKniff(id: KniffId, n = 1): number {
    const before = this.progress.done[id];
    const got = this.progress.complete(id, n);
    this.applyProgress();
    for (let l = before + 1; l <= before + got; l++) this.events.push({ kind: 'kniffDone', id, level: l });
    return got;
  }

  /** Werkbank-Auftrag beginnen (Energie sperrt nie; im Kampf nicht). */
  startKniff(id: KniffId): boolean {
    // verloren (Niederlage-Sequenz/Tafel) ruht die Werkbank wie im Kampf
    if (!this.progress.start(id, this.inCombat || this.mission.phase === 'lost')) return false;
    this.events.push({ kind: 'jobStart', id, level: this.progress.job!.level });
    return true;
  }

  /** Werkbank-Auftrag abbrechen: cancelRefund der gezogenen Energie zurück. */
  cancelKniff(): boolean {
    const j = this.progress.job;
    if (!j) return false;
    const refund = this.progress.cancel();
    this.stored = Math.min(this.stored + refund, this.capacity);
    this.events.push({ kind: 'jobCancel', id: j.id, refund });
    return true;
  }

  /**
   * M5 7.2 Fertigteil: nächste Stufe des Kniffs sofort fertig (ohne Energie und Zeit). Läuft gerade ein Auftrag desselben Kniffs,
   * wird er beendet und `drawn` voll erstattet. Gibt die Erstattung zurück (−1 = keine ausbaubare Stufe).
   */
  finishKniffNow(id: KniffId): number {
    if (this.progress.open(id) <= 0) return -1;
    const j = this.progress.job;
    let refund = 0;
    if (j && j.id === id) { refund = j.drawn; this.progress.job = null; this.stored = Math.min(this.capacity, this.stored + refund); }
    this.completeKniff(id, 1);
    return refund;
  }

  /**
   * M5 6.2 Bergegut: Relikt in den Gürtel, sonst als Funke in die Truhe; 'full' = beides voll (Aufrufer lässt es liegen bzw. legt
   * es ab). (x, y, z): Startpunkt des Funkens.
   */
  giveSalvage(key: RelicKey, x: number, y: number, z: number): 'belt' | 'vault' | 'full' {
    if (this.belt.canAdd(key)) { this.belt.add(key, 1); this.events.push({ kind: 'pickedUp', key }); return 'belt'; }
    if (this.toVault(key, x, y, z)) return 'vault';
    this.events.push({ kind: 'beltFull', key, spawn: null, reason: this.belt.fullReason(key) ?? 'slots', vaultFull: this.vaultSocket() >= 0 });
    return 'full';
  }

  /** M5 7.2: Relikt abgeben (Händler) – erst aus dem Gürtel, dann aus der Truhe. */
  takeRelic(key: RelicKey): boolean {
    if (this.belt.count(key) > 0) return this.belt.remove(key, 1) === 1;
    if (this.vault.count(key) > 0) return this.vault.remove(key, 1) === 1;
    return false;
  }

  /** Bestand einer Relikt-Art in Gürtel + Truhe */
  relicCount(key: RelicKey): number { return this.belt.count(key) + this.vault.count(key); }
  /** M9 8: Gebäude-Art im Besitz – gebaut (auch Baustelle), im Gürtel, in der Truhe oder abgelegt */
  ownsType(type: BuildingType): boolean {
    for (const s of this.sockets) if (s.type === type && s.state !== 'empty') return true;
    if (this.relicCount(relicKey(type, 'crystal')) > 0 || this.relicCount(relicKey(type, 'glut')) > 0) return true;
    for (const d of this.dropped) { const k = parseRelicKey(d.key); if (k && k.type === type) return true; }
    return false;
  }

  /** Passt ein Relikt in Gürtel oder Truhe? */
  canStore(key: RelicKey): boolean { return this.belt.canAdd(key) || (this.vaultSocket() >= 0 && this.vault.canAccept(key)); }

  /**
   * M5 QA F2: Plünderung mit festem Ziel `want` (E): nimmt bis zu `want` aus dem Speicher (Guthaben anteilig); fehlen mehr als
   * `restMin` E, wird ersatzweise ein Relikt genommen – zuerst aus der Truhe, sonst aus dem Gürtel, jeweils die häufigste Art
   * (Gleichstand: die billigere, also Kristall vor Glut). Gibt Energie und Relikt zurück (null = keins).
   */
  plunderLoot(want: number, restMin: number): { energy: number; relic: RelicKey | null } {
    const take = Math.max(0, Math.min(want, this.stored));
    const k = this.stored > 1e-9 ? (this.stored - take) / this.stored : 0;
    this.stored -= take;
    for (const c of this.circles) c.credit *= k;
    let relic: RelicKey | null = null;
    if (want - take > restMin) {
      relic = commonestRelic(this.vault.slots) ?? commonestRelic(this.belt.slots);
      if (relic && !(this.vault.count(relic) > 0 ? this.vault.remove(relic, 1) === 1 : this.belt.remove(relic, 1) === 1)) relic = null;
    }
    return { energy: take, relic };
  }

  /** M4 2.5: Fund-Kniff aufsammeln (einmalig je Fund). */
  collectFind(id: string): boolean {
    const f = TUNING.progress.finds.find((q) => q.id === id);
    if (!f || this.progress.found.includes(id)) return false;
    this.progress.found.push(id);
    if (this.learnKniff(f.kniff, 1, 'find') === 0) this.events.push({ kind: 'kniffLearned', id: f.kniff, source: 'find' });
    // QA F6: dauerhafter Erkundungsfund – auch im Kampf-Checkpoint und im Missions-Startstand nachtragen (nur Fund + Stufe),
    // damit Neuladen, „Welle wiederholen“ und „Mission neu beginnen“ ihn nicht entziehen
    recordFindIn(this.checkpoint, id, f.kniff);
    recordFindIn(this.missionStart, id, f.kniff);
    return true;
  }

  /**
   * QA F6: Funde nach einem frischen Neubeginn (Mission 1) erhalten: je Fund-ID, die noch fehlt, `found` + eine gelernte Stufe
   * (still, ohne Toast). Ausgebaut wird neu an der Werkbank.
   */
  keepFinds(ids: readonly string[]) {
    for (const id of ids) {
      const f = TUNING.progress.finds.find((q) => q.id === id);
      if (!f || this.progress.found.includes(id)) continue;
      this.progress.found.push(id);
      this.progress.learn(f.kniff, 1);
    }
  }

  // ---------- M4: Truhenhaus ----------

  /** Sockel des fertigen Truhenhauses oder −1. */
  vaultSocket(): number {
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'vault') return s.id;
    return -1;
  }

  /** Truhenhaus vorhanden (auch Baustelle/Abriss)? */
  hasVaultSite(): boolean { return this.sockets.some((s) => s.state !== 'empty' && s.type === 'vault'); }

  /** Überlauf: Relikt fliegt von (x, y, z) als Funke zur fertigen Truhe, wenn sie es aufnehmen kann. */
  toVault(key: RelicKey, x: number, y: number, z: number): boolean {
    const v = this.vaultSocket();
    if (v < 0 || !this.vault.canAccept(key)) return false;
    this.vault.launch(key, x, y, z);
    this.events.push({ kind: 'toVault', key, x, y, z, socket: v });
    return true;
  }

  /** Sofort einlagern (Laden, Stapellimit) – ohne Funke; nur mit fertigem Truhenhaus. */
  private storeDirect(key: RelicKey): boolean {
    return this.vaultSocket() >= 0 && this.vault.canAccept(key) && this.vault.add(key, 1) === 1;
  }

  /** Einlagern (Bauansicht): 1 Relikt vom Gürtelplatz in die Truhe. 'full' = Truhe voll (Aufrufer legt ab), 'none' = nichts. */
  storeRelic(slot: number): 'ok' | 'full' | 'none' {
    const b = this.belt.slots[slot];
    if (!b || this.vaultSocket() < 0) return 'none';
    if (!this.vault.canAccept(b.key)) return 'full';
    const key = b.key;
    this.belt.removeAt(slot, 1);
    this.vault.add(key, 1);
    this.events.push({ kind: 'stored', key });
    return 'ok';
  }

  /** Auslagern (Bauansicht): 1 Relikt aus dem Fach in den Gürtel. 'full' = Gürtel voll (verweigert). */
  unstoreRelic(slot: number): 'ok' | 'full' | 'none' {
    const v = this.vault.slots[slot];
    if (!v) return 'none';
    if (!this.belt.canAdd(v.key)) return 'full';
    const key = v.key;
    this.vault.removeAt(slot, 1);
    this.belt.add(key, 1);
    this.events.push({ kind: 'unstored', key });
    return 'ok';
  }

  /** Inhalt der Truhe verteilen (Zerstörung/Abriss): Halbkreis r = spillRadius zur Inselmitte hin um den Sockel. */
  private spillVault(s: SocketSim) {
    const keys = this.vault.takeAll();
    for (const f of this.vault.flights) keys.push(f.key);
    this.vault.flights = [];
    if (keys.length === 0) return;
    const R = TUNING.vault.spillRadius;
    const base = Math.atan2(-s.z, -s.x);
    keys.forEach((key, i) => {
      const a = base + (keys.length === 1 ? 0 : (i / (keys.length - 1) - 0.5) * Math.PI);
      const x = s.x + Math.cos(a) * R, z = s.z + Math.sin(a) * R;
      this.pushDropped({ key, x, y: this.groundAt(x, z) + TUNING.relics.floatHeight, z, age: TUNING.belt.dropPickupDelay, left: true });
    });
    this.events.push({ kind: 'vaultSpilled', socket: s.id, n: keys.length });
  }

  /** Abgelegtes Relikt hinzufügen (Grenze save.maxDropped: ältestes normales weicht). */
  pushDropped(d: DroppedRelic) {
    if (this.dropped.length >= TUNING.save.maxDropped) {
      let i = this.dropped.findIndex((o) => !o.reward);
      if (i < 0) i = 0;
      this.dropped.splice(i, 1);
    }
    this.dropped.push(d);
  }

  /**
   * M7 4.1: Sturm-Schritt – Region aus der Reise, Kampf = Vorwarnung/Angriff (Mission oder Hinterhalt), Stufe/Böen-Faktor des
   * befahrenen Teilstücks; Zufallsstrom je Ort und Welle aus dem Reise-Seed.
   */
  stepStorm(h: number) {
    const c = this.stormCtx, v = this.voyage, m = this.mission;
    c.region = voyageRegion(v);
    c.fighting = m.phase === 'warning' || m.phase === 'attack';
    const l = v.trip ? legDef(v.trip.leg) : null;
    c.legLevel = l?.storm?.level ?? 0;
    // M7 4.1/7.3: Schlusswelle der Gewitterwacht = Sturmruf (Stufe 3)
    if (c.fighting && m.lantern?.final && !m.side) c.legLevel = 3;
    // M7 8.3: Phase 3 von Mission 5 „Sturmruf“ (Stufe 3)
    if (c.fighting && m.id === 'm5' && m.carrier?.phase === 3 && !m.side) c.legLevel = 3;
    // M7 9: nach dem Kampagnenende herrscht im Gürtel nur Böenzeit (Stufe 1) – außer beim erneuten Spielen von Mission 5
    c.calmOnly = this.campaign.done && !(m.id === 'm5' && c.fighting && !m.side);
    c.gustMul = l?.storm?.gustMul ?? 1;
    c.place = l ? l.id : v.node;
    c.wave = c.fighting ? (m.side ? TUNING.travel.ambush.wave : m.wavesDone + 1) : 0;
    c.seed = v.seed;
    // M7 Stufe 2: Gewitterzelle, solange die Insel durch den Abschnitt [cell0, cell1] · Länge fährt; Schaden × cellDamageMul,
    // im Kampf × Härte der Welle. Blitze erst, wenn das Blitzfänger-Relikt gefunden (E1 oder erstes Sturmgut) – 4.3
    const cell = l?.storm?.cell, tr = v.trip;
    c.cell = !!cell && !!tr && !c.fighting && tr.dist >= cell[0] * tr.length && tr.dist <= cell[1] * tr.length;
    c.damageMul = c.cell ? (l?.storm?.cellDamageMul ?? 1) : this.waveHardness;
    // M7 Kap. 26 (V8): Mission 4 ohne fertigen Blitzfänger – Blitzschaden im Kampf × noRodStrikeMul (kein Sackgassen-Lauf)
    if (c.fighting && m.lantern && !m.side && !this.hasRod()) c.damageMul *= TUNING.missions.m4.noRodStrikeMul;
    c.firstGround = c.cell ? (l?.storm?.firstGround ?? 0) : 0;
    c.strikeOk = this.collected.has('E1') || v.cargoSeen > 0 || this.storm.forced !== null;
    this.storm.step(h, c);
  }

  /**
   * M9 6.2: Erzeugung eines fertigen Steigschlots (E/s): im Glutriff output × (closedMul … 1 nach Klappen-Stellung), außerhalb
   * outsideOutput (Glut × ventOutputMul, keine Säule).
   */
  ventOutput(s: SocketSim): number {
    const V = TUNING.build.buildings.vent, glut = s.variant === 'glut' ? TUNING.build.glut.ventOutputMul : 1;
    if (this.ember.region !== 'ember') return V.outsideOutput * glut;
    return ventFullOutput(s.variant!) * (V.closedMul + (1 - V.closedMul) * s.flap);
  }

  /** M9 4.1: Glut-Schritt – Region aus der Reise, Kampf = Vorwarnung/Angriff (Mission oder Hinterhalt) */
  stepEmber(h: number) {
    const c = this.emberCtx, m = this.mission;
    c.fighting = m.phase === 'warning' || m.phase === 'attack';
    // M9 6.4: Schlotfeuer – Flaute je Welle, Schlusswelle Glutstufe 3 (nicht im Hinterhalt); M7/M9 (QA M5): Schlusswelle ebenso Stufe 3
    const m6 = isVentMission(m.id) && !m.side && m.phase !== 'won';
    c.final = (m6 && c.fighting && m.wavesDone >= TUNING.missions.m6.finalWave) || (m.id === 'm7' && !m.side && c.fighting && !!m.cores?.final) || (m.id === 'm9' && !m.side && c.fighting && !!m.seals?.final)
      // M9 10.5: Esse Phase 3 „Aufstieg“ – Glutstufe 3
      || (m.id === 'm10' && !m.side && c.fighting && m.forge?.phase === 3);
    // M9 10.4: am Essengrund reicht die Schlotsäule bis zur Esse hinab
    c.ventBottom = this.voyage.node === 'N' && !this.voyage.trip ? TUNING.ember.boundsMinY : undefined;
    c.windMean = m6 ? m6WindMean(m.wavesDone) : undefined;
    c.seed = this.voyage.seed;
    c.wave = m.side ? TUNING.travel.ambush.wave : m.wavesDone;
    // M9 6.2/6.3: Schlote der Heimatinsel – Klappe läuft nach, Säule und Glocke nur im Glutriff (Stufe ≥ 1)
    const V = TUNING.build.buildings.vent, G = TUNING.build.glut;
    let k = 0;
    for (const s of this.sockets) {
      if (s.state !== 'ready' || s.type !== 'vent') continue;
      s.flap = s.open ? Math.min(1, s.flap + h / V.toggleTime) : Math.max(0, s.flap - h / V.toggleTime);
      if (k >= VENT_SLOTS) continue;
      const vs = c.vents![k++], mul = s.variant === 'glut' ? G.pylonRadiusMul : 1;
      // Korrekturrunde 4c (QA L1): eine festgekrallte Krampe legt auch Säule und Glocke still
      vs.on = s.clamps === 0; vs.x = s.x; vs.z = s.z; vs.core = V.column.core * mul; vs.outer = V.column.outer * mul; vs.bell = V.bell * mul; vs.str = s.flap;
    }
    for (; k < VENT_SLOTS; k++) c.vents![k].on = false;
    this.ember.step(h, this.voyage, c);
    this.ember.stepPulse(h, c);
  }

  // ---------- M7 5: Blitzfänger ----------

  /** Fertige Blitzfänger (Sockel-IDs) – Schleife ohne Allokation über die Sockel ist dem Aufrufer überlassen */
  get rodCharges(): number {
    let n = 0;
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'lightningRod') n += s.charges;
    return n;
  }
  /** Steht mindestens ein (fertiger) Blitzfänger? */
  hasRod(): boolean {
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'lightningRod') return true;
    return false;
  }
  /**
   * Blitz gefangen (5.3): +1 Ladung, voll ⇒ overflowE E in den Speicher. Gibt 'charge' oder 'overflow' zurück ('none' = kein Mast).
   */
  catchStrike(id: number): 'charge' | 'overflow' | 'none' {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready' || s.type !== 'lightningRod') return 'none';
    if (s.charges < rodMaxCharges(s.variant!)) { s.charges++; return 'charge'; }
    this.credit(TUNING.combat.rod.overflowE);
    return 'overflow';
  }

  /** Momentane Erzeugung in E/s (ohne Kappung). */
  productionRate(): number {
    let inc: number = TUNING.energy.baseIncome;
    const w = this.wind;
    for (const s of this.sockets) {
      // M9 8.2: festgekrallte Krampe legt die Erzeugung still
      if (s.state !== 'ready' || s.clamps > 0) continue;
      if (s.type === 'windmill') inc += buildingStats('windmill', s.variant!).output * w * this.progress.windmillMul * this.storm.millMul;
      else if (s.type === 'generator') inc += buildingStats('generator', s.variant!).output + this.progress.generatorIncome;
      else if (s.type === 'vent') inc += this.ventOutput(s);
    }
    return inc;
  }

  /** Momentaner Dauerverbrauch (eingeschaltete, versorgte Pylone) in E/s. */
  pylonDrainRate(): number {
    let d = 0;
    const per = this.pylonDrain();
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) d += per;
    return d;
  }

  /** Ist ein Auftrag „automatisch, wartet auf Ruhe“? (M3.1 3.1) */
  isHeldAuto(): boolean {
    return this.inCombat && TUNING.maintenance.holdAutoInCombat && this.priority !== 'maintenance';
  }

  /** Schritt 1 + 2: Erzeugung (Einnahme-Teilung), Schildpylone (Teilversorgung, Ruhebetrieb, Hochfahren). */
  beginStep(h: number) {
    this.stepConsumed = 0;
    this.stepShotDemand = 0;
    this.stepShotPot = 0;
    this.stepArrive = Infinity;
    const combat = this.inCombat;
    if (combat !== this.wasCombat) this.phaseChanged(combat);
    this.updateRanks();
    for (const k of this.circles) { k.req = 0; k.paid = 0; }
    const cap = this.capacity;
    const inc = this.productionRate();
    this.income = inc;
    const before = this.stored;
    const freeBefore = this.freeStored;
    this.stored = Math.min(this.stored + h * inc, cap);
    this.stepProduced = Math.max(0, this.stored - before);
    this.shareIncome(this.stepProduced, freeBefore);

    // Pylone (M3.1 4.3): Grundlast über den Kreis Schild; reicht es nicht, sinkt der Versorgungsgrad (kein Abschalten mehr).
    // Ruhebetrieb (calmRules): in Ruhe zieht die Kuppel calmDrain und ist matt; ab der Vorwarnung fährt sie in spinUp s hoch.
    const P = TUNING.build.buildings.pylon, PR = TUNING.energy.priority;
    let want = 0;
    const rest = this.calmRules && !combat;
    this.boost = this.shieldBoost ? Math.min(1, this.boost + h / P.boostUp) : Math.max(0, this.boost - h / P.boostDown);
    // B1: Dauerbetrieb ermüdet die Überladung, ohne Überladung erholt sie sich. QA F4: Last nur, wenn eine Kuppel steht und
    // eingeschaltet ist – ohne Kuppel wirkt keine Überladung, also auch keine Ermüdung (und kein Hinweis).
    // M7 5.3: während der Funkenkuppel bleibt die Ermüdung, wie sie ist (keine Last, keine Erholung)
    if (this.sparkDome > 0) this.sparkDome = Math.max(0, this.sparkDome - h);
    else if (this.shieldBoost && this.hasActiveDome()) this.boostStrain = Math.min(P.fatigueHold + P.fatigueFade, this.boostStrain + h * this.boost);
    else if (this.boostStrain > 0) this.boostStrain = Math.max(0, this.boostStrain - h * P.fatigueRecover);
    const drain = this.pylonDrain();
    for (const s of this.sockets) {
      if (s.state !== 'ready' || s.type !== 'pylon' || !s.on) continue;
      if (!this.calmRules) s.spin = 1;
      else if (rest) s.spin = 0;
      else s.spin = Math.min(1, s.spin + h / P.spinUp);
      want += (rest ? P.calmDrain : drain * s.spin) * h;
    }
    let ratio = 1;
    if (want > 0) {
      const paid = this.draw('shield', want);
      ratio = paid / want;
      if (P.autoOffWhenEmpty && paid < want - 1e-12) {
        for (const s of this.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) this.pylonOff(s.id);
      }
    }
    // Schuld aus vorgestreckter Dämpfung tilgen, sobald der Kreis Schild wieder ziehen darf (nach der Grundlast der Kuppeln)
    this.repayDebt(this.circles[1], this.available('shield'));
    // Versorgungsgrad glätten: steigt mit supplySmoothing, fällt mit supplyFall (Kuppel klingt nach, kein Schlag beim Umschalten)
    const kUp = 1 - Math.exp(-h / PR.supplySmoothing), kDown = 1 - Math.exp(-h / PR.supplyFall);
    for (const s of this.sockets) {
      if (s.state !== 'ready' || s.type !== 'pylon') continue;
      if (!s.on) { s.powered = false; continue; }
      s.supply += (ratio - s.supply) * (ratio > s.supply ? kUp : kDown);
      if (ratio >= 1 && s.supply > 1 - 1e-6) s.supply = 1;
      // M9 8.2: Kuppel eines festgekrallten Pylons bleibt aus (Grundlast läuft weiter)
      s.powered = s.spin > 0 && s.supply > 1e-3 && s.clamps === 0;
    }
  }

  /**
   * Wechsel Ruhe ↔ Kampf: Schuld wird aus dem Speicher beglichen (nie erlassen), Guthaben lösen sich auf, ausdrücklicher
   * Gleiter-Auftrag erlischt, Kuppeln fahren neu hoch. Beginnt eine Ruhe nach einer Welle mit Drosselung → energyShort.
   * Nach einer Niederlage startet keine Auto-Wartung.
   */
  private phaseChanged(combat: boolean) {
    this.wasCombat = combat;
    for (const k of this.circles) {
      this.repayDebt(k, Infinity);
      k.credit = 0; k.warn = false; k.eta = null; k.clearT = 0; k.pre = false; k.etaPre = null; k.preClearT = 0; k.rearm = true;
      if (k.throttled) { k.throttled = false; if (k.active) this.events.push({ kind: 'circleRecovered', circle: k.circle, rank: k.rank }); }
      k.active = false;
    }
    this.shotDemand = 0;
    if (!combat) {
      this.gliderOrdered = false;
      const calm = this.mission.phase === 'calm';
      if (this.combatThrottled && calm) this.events.push({ kind: 'energyShort' });
      if (this.autoMaintenance && this.mission.phase !== 'lost') this.startAutoMaintenance(true);
    } else if (this.calmRules) for (const s of this.sockets) if (s.type === 'pylon') s.spin = 0;
    this.combatThrottled = false;
  }

  /** Schritt 3: ein Turmschuss (Kreis Abwehr). true = bezahlt; false = Notbetrieb/keine Freigabe. */
  payShot(cost: number = TUNING.build.buildings.turret.energyPerShot): boolean {
    if (!this.canPayShot(cost)) { this.request('defense', cost); return false; }
    this.draw('defense', cost);
    return true;
  }

  /** Darf der Kreis Abwehr einen Schuss bezahlen? */
  canPayShot(cost: number = TUNING.build.buildings.turret.energyPerShot): boolean { return this.available('defense') >= cost; }

  /** Turm will feuern, darf aber nicht zahlen: Bedarf je Schritt (Schussabstand interval). */
  requestShot(h: number, interval: number, cost: number = TUNING.build.buildings.turret.energyPerShot) { this.request('defense', cost * h / interval); }

  /**
   * M3.1 4.3: Schussfreigabe eines Turms (bemannt und Automatik, gemeinsam für Spiel und Harness). Darf der Kreis Abwehr den
   * Schuss zahlen → voller Takt, Schuss wird mit payShot bezahlt. Sonst **Notbetrieb**: kostenlos mit verlängertem Abstand;
   * will der Turm feuern, meldet er seinen vollen Bedarf (Einnahme-Teilung). Gemischt ergibt das eine Feuerrate von etwa
   * Notbetrieb + (1 − Notbetrieb) · Versorgung – nie stumm. Gibt true zurück, wenn der Turm im Notbetrieb ist.
   * engaged: Turm hat ein Ziel (Automatik) bzw. der Spieler feuert (bemannt) – zählt zum erwarteten Schussbedarf der Vorwarnung.
   */
  shotStarved(h: number, interval: number, want: boolean, cost: number = TUNING.build.buildings.turret.energyPerShot, engaged: boolean = want): boolean {
    // erwarteter Schussbedarf (Vorwarnung): Turm hat ein Ziel und wird mit vollem Takt feuern wollen
    if (engaged) { this.stepShotDemand += cost / interval; this.expectShots(cost / interval, 0); }
    const starved = !this.canPayShot(cost);
    if (starved && want) this.requestShot(h, interval, cost);
    return starved;
  }

  /**
   * Vorwarnung Stufe 2: Trefferpunkte der laufenden Welle (alle verbleibenden / davon schon erschienen, Mission.reportThreat),
   * einmal je Schritt vor endStep. Ohne Meldung (Tests ohne Mission) gilt der Bedarf als unbekannt (Anflug zählt immer).
   */
  reportThreat(all: number, near: number) { this.stepThreat = all; this.stepThreatNear = near; }

  /** Vorwarnung: ein Turm wird ab `arrive` s mit `rate` E/s feuern wollen (Ziel vorhanden: arrive 0). */
  expectShots(rate: number, arrive: number) {
    this.stepShotPot += rate;
    if (arrive < this.stepArrive) this.stepArrive = arrive;
  }

  /** Grund des Notbetriebs: Kreis mit Vorrang, wenn nicht Abwehr (für „Notbetrieb – Schild hat Vorrang“). */
  starveReason(): EnergyCircle | null { return this.priority !== 'defense' && this.inCombat ? this.priority : null; }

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

  /**
   * M3.1 3.2: Auto-Wartung – jedes beschädigte fertige Gebäude bekommt einen automatischen Reparaturauftrag (Herzstein nie).
   * announce: beim Eintritt in die Ruhe Ereignis mit Umfang und geschätzten Kosten.
   */
  startAutoMaintenance(announce = false) {
    let n = 0, cost = 0;
    for (const s of this.sockets) {
      if (s.state !== 'ready' || s.free) continue;
      const max = buildingStats(s.type!, s.variant!).hp;
      if (s.hp >= max - 1e-9) continue;
      if (!s.repairing) {
        s.repairing = true; s.repairAuto = true;
        this.events.push({ kind: 'repairStart', socket: s.id });
      }
      if (announce) { n++; cost += this.repairCost(s.id); }
    }
    if (!announce) return;
    const GL = this.gliderShop();
    const g = this.glider;
    const glider = g.state === 'rebuilding' || (g.state === 'docked' && g.hp < GL.maxHp - 1e-6);
    if (g.state === 'rebuilding') cost += Math.min(g.rebuildLeft, GL.rebuildTime) * GL.rebuildCost / GL.rebuildTime;
    else if (glider) cost += (GL.maxHp - g.hp) * GL.patchCostPerHp;
    if (n > 0 || glider) this.events.push({ kind: 'maintenanceStart', buildings: n, glider, cost });
  }

  /** Schritt 4 + 5: Bau und Reparatur (Kreis Wartung, automatische Aufträge im Kampf wartend), Abriss, Relikt-Rückkehr, Zeit, Bilanz, Kreise. */
  endStep(h: number) {
    this.stepStorm(h);
    this.stepEmber(h);
    if (this.rodHold > 0) this.rodHold = Math.max(0, this.rodHold - h);
    if (this.chargeBind > 0) this.chargeBind = this.inCombat ? Math.max(0, this.chargeBind - h) : 0;
    // M5 5.4: Zugsegel senkt den Antriebs-Bedarf (exakt 1 ohne Ausbau)
    this.voyage.rateMul = this.progress.sailMul;
    // M5 9.2: nach einer Niederlage hält die Insel (Stand für „Welle wiederholen“ kommt aus dem Checkpoint)
    this.voyage.halted = this.mission.phase === 'lost';
    const hpRate = TUNING.build.repair.hpPerSec;
    // nach einer Niederlage läuft keine Auto-Wartung (auch keine im Kampf angelegten automatischen Aufträge)
    const lost = this.mission.phase === 'lost';
    const heldAuto = this.isHeldAuto() || lost;
    if (this.autoMaintenance && !lost) this.startAutoMaintenance(false);
    const maint = this.circles[2];
    maint.held = 0;
    // Wunsch je Baustelle/Reparatur; wartende automatische Aufträge fragen nichts an
    let want = 0;
    for (const s of this.sockets) {
      s.held = false;
      if (s.state === 'building' && !s.free) {
        const st = buildingStats(s.type!, s.variant!);
        want += Math.min((st.cost / st.buildTime) * h, Math.max(0, st.cost - s.drawn));
      } else if (s.state === 'ready' && s.repairing) {
        if (s.repairAuto && heldAuto) { s.held = true; s.waiting = false; s.stalled = false; maint.held++; continue; }
        const st = buildingStats(s.type!, s.variant!);
        want += Math.min(hpRate * h, st.hp - s.hp) * this.repairCostPerHp(s);
      }
    }
    // Herzstein-Reparatur (immer ausdrücklich, M3 2)
    const H = TUNING.heart;
    const heartWant = this.heartRepairing ? Math.min(H.repairHpPerSec * h, H.hp - this.heartHp) * H.repairCostPerHp : 0;
    want += heartWant;
    // Gleiter (M3.1 5): Nachbau / Reparatur am Steg – im Kampf wartend, außer ausdrücklich oder „Wartung vor“
    // M9 9.1: Schwingenhalle – Nachbau/Flicken nach gliderShop; ein laufender Nachbau dauert höchstens noch rebuildTime s, die Höchst-HP
    // folgen der Halle (Glut +glutGliderHp; ohne Halle zurück auf glider.hp)
    const GL = this.gliderShop(), gRate = GL.rebuildCost / GL.rebuildTime;
    const g = this.glider;
    if (g.state === 'rebuilding' && g.rebuildLeft > GL.rebuildTime) g.rebuildLeft = GL.rebuildTime;
    if (g.hp > GL.maxHp) g.hp = GL.maxHp;
    // ausdrücklicher Auftrag gilt nur für den Gleiter am Steg: Abheben oder Zerstörung beenden ihn (sonst startete ein späterer
    // Nachbau im Kampf ungefragt)
    if (this.gliderOrdered && ((g.state === 'docked' && !this.gliderAtPad) || (g.state === 'rebuilding' && this.gliderSeen === 'docked'))) this.gliderOrdered = false;
    this.gliderSeen = g.state;
    const gNeeds = g.state === 'rebuilding' || (g.state === 'docked' && this.gliderAtPad && g.hp < GL.maxHp);
    g.held = gNeeds && heldAuto && !this.gliderOrdered;
    if (g.held) maint.held++;
    const gliderWant = g.state === 'rebuilding' && !g.held ? Math.min(gRate * h, g.rebuildLeft * gRate) : 0;
    want += gliderWant;
    const gRepair = g.state === 'docked' && this.gliderAtPad && g.hp < GL.maxHp && !g.held
      ? Math.min(GL.patchRate * h, GL.maxHp - g.hp) * GL.patchCostPerHp : 0;
    want += gRepair;
    // M4 2.4: Werkbank-Auftrag wie ein Bau (Wunsch cost/time), ruht im Kampf (held, zählt zur Sanduhr)
    const job = this.progress.job;
    let jobWant = 0, jobCost = 0;
    if (job) {
      job.held = TUNING.progress.holdInCombat && (this.inCombat || lost);
      if (job.held) maint.held++;
      else {
        jobCost = kniffCost(job.id, job.level);
        jobWant = Math.min((jobCost / kniffTime(job.id, job.level)) * h, Math.max(0, jobCost - job.drawn));
        want += jobWant;
      }
    }
    // M5 4.2: Antrieb als ausdrücklicher Verbraucher (auch im Kampf, mit dem Rang des Kreises); teilt die Einnahme mit Bau/Reparatur
    const driveWant = this.voyage.driveWant(h);
    want += driveWant;
    const paid = want > 0 ? this.draw('maintenance', want) : 0;
    const ratio = want > 0 ? paid / want : 0;
    if (this.voyage.trip) { this.voyage.feed(driveWant * ratio, driveWant, h); this.voyage.step(h); }
    // M9: Säulen-Lagen nach dem Fahrtschritt fortschreiben (gleicher Stand wie die Ankerinseln in diesem Schritt)
    if (this.ember.count > 0 && this.voyage.trip) this.ember.step(h, this.voyage, this.emberCtx);
    if (this.heartRepairing) {
      const got = heartWant * ratio;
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
      this.gliderWaiting = got < gRepair - EPS;
      g.hp = Math.min(GL.maxHp, g.hp + got / GL.patchCostPerHp);
      if (GL.maxHp - g.hp <= 1e-7) { g.hp = GL.maxHp; this.gliderOrdered = false; }
    }
    if (g.state === 'rebuilding' && gliderWant > 0) {
      const got = gliderWant * ratio;
      g.rebuildLeft = Math.max(0, g.rebuildLeft - got / gRate);
      if (g.rebuildLeft <= 1e-7) {
        this.glider = { state: 'docked', hp: GL.maxHp, rebuildLeft: 0, held: false };
        this.gliderOrdered = false;
        this.events.push({ kind: 'gliderRebuilt' });
      }
    }
    if (job && jobWant > 0) {
      job.drawn += jobWant * ratio;
      job.progress = Math.min(1, job.drawn / jobCost);
      if (jobCost - job.drawn <= 1e-7) {
        const j = this.progress.finishJob()!;
        this.applyProgress();
        this.events.push({ kind: 'kniffDone', id: j.id, level: j.level });
      }
    }
    for (const s of this.sockets) {
      if (s.state === 'building') {
        const st = buildingStats(s.type!, s.variant!);
        if (s.free) {
          s.progress = Math.min(1, s.progress + h / st.buildTime);
          s.waiting = false; s.stalled = false;
          if (s.progress >= 1 - EPS) this.finishBuild(s, s.type!, s.variant!, true, true);
          continue;
        }
        const w = Math.min((st.cost / st.buildTime) * h, Math.max(0, st.cost - s.drawn));
        const got = w * ratio;
        s.drawn += got;
        s.waiting = got < w - EPS;
        s.stalled = got <= EPS;
        s.progress = Math.min(1, s.drawn / st.cost);
        if (st.cost - s.drawn <= 1e-7) this.finishBuild(s, s.type!, s.variant!, false, true);
      } else if (s.state === 'ready' && s.repairing && !s.held) {
        const st = buildingStats(s.type!, s.variant!);
        const cph = this.repairCostPerHp(s);
        const w = Math.min(hpRate * h, st.hp - s.hp) * cph;
        const got = w * ratio;
        s.waiting = got < w - EPS;
        s.stalled = got <= EPS;
        s.hp = Math.min(st.hp, s.hp + got / cph);
        if (st.hp - s.hp <= 1e-7) {
          s.hp = st.hp; s.repairing = false; s.repairAuto = false; s.waiting = false; s.stalled = false;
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

    // M4 4.2: Überlauf-Funken landen in der Truhe (Truhe weg/voll: abgelegt am Truhen-Sockel bzw. an der Startstelle)
    if (this.vault.flights.length > 0) this.vault.stepFlights(h, (key, ok) => {
      if (!ok) {
        const v = this.vaultSocket();
        const k = TUNING.vault.spillLandShare;
        const sx = v >= 0 ? this.sockets[v].x * k : TUNING.player.spawnX, sz = v >= 0 ? this.sockets[v].z * k : TUNING.player.spawnZ;
        this.pushDropped({ key, x: sx, y: this.groundAt(sx, sz) + TUNING.relics.floatHeight, z: sz, age: TUNING.belt.dropPickupDelay, left: true });
      }
      this.events.push({ kind: 'vaultLanded', key, ok });
    });

    this.time += h;
    this.drain = this.stepConsumed / h;
    this.net = (this.stepProduced - this.stepConsumed) / h;
    this.netSmoothed += (this.net - this.netSmoothed) * (1 - Math.exp(-h / TUNING.energy.balanceSmoothing));
    let waiting = false, pylonOff = false;
    for (const s of this.sockets) {
      if ((s.state === 'building' || (s.state === 'ready' && s.repairing && !s.held)) && s.waiting) waiting = true;
      if (this.heartRepairing && this.heartWaiting) waiting = true;
      if (this.gliderWaiting) waiting = true;
      if (s.state === 'ready' && s.type === 'pylon' && s.on && s.spin > 0 && s.supply < 0.999) pylonOff = true;
    }
    this.starved = this.freeStored < TUNING.energy.emptyEpsilon && (waiting || pylonOff || this.turretStarved);
    this.updateCircles(h);
  }

  /**
   * M3.1 4.5: Bedarf/Zuteilung glätten, Drosselung (Hysterese) und Vorwarnung (Prognose) je Kreis, Ereignisse.
   * Nachbesserung (Lead A, Spezifikation 6.4.2) – Vorwarnung in zwei Stufen:
   * - Stufe 1 (pre, still – Kerbe pulsiert): pessimistischste von drei Abnahmen – gemessen (netSmoothed), mit gehaltenem
   *   Schussbedarf der Türme mit Ziel (shotDemand, fällt mit warnShotFall) und ab der Ankunft anfliegender Gegner
   *   (shotPotential/shotArrive), jeweils mit Bedarf Schild und Wartung, abzüglich Erzeugung.
   * - Stufe 2 (warn – Ticken, „Speicher leer in“, circleWarn): Kampf-Mittel (fightEta, stückweise über die Schwellen) und
   *   Dauerverbrauch (Kuppeln, Wartung); Anflug bzw. laufende Salve nur, wenn ein Gegner in ≤ warnArriveMax s eintrifft und die
   *   erschienenen Gegner mehr als Reserve / warnNeedMargin brauchen (nearNeed). Nach einer Drosselung erst wieder ab Schwelle +
   *   warnRearm (bzw. nach einem Vorrang-Wechsel).
   * Beide Stufen erlöschen erst, wenn ihre Prognose warnClearHold s lang über warnEtaClear liegt (bzw. keine Abnahme mehr
   * erwartet wird) – kein Flackern (Finding 9).
   */
  private updateCircles(h: number) {
    const PR = TUNING.energy.priority;
    const k = 1 - Math.exp(-h / PR.demandSmoothing);
    const free = this.freeStored;
    const cap = this.capacity;
    const combat = this.inCombat;
    // erwarteter Schussbedarf: steigt sofort, fällt geglättet (Ziele wechseln, Zielwahl im Takt)
    const sd = this.stepShotDemand;
    this.shotDemand = !combat ? 0 : sd >= this.shotDemand ? sd : this.shotDemand + (sd - this.shotDemand) * (1 - Math.exp(-h / PR.warnShotFall));
    // Stufe 2: Kampf-Mittelwerte; Energiebedarf der erschienenen Gegner = ihre Trefferpunkte · (Abnahme des Speichers je
    // abgebautem Trefferpunkt im Kampf, mit Vorgabe warnNeedPerHp für die ersten warnNeedPriorHp)
    const th = this.stepThreat;
    this.stepThreat = -1;
    if (!combat) { this.fightT = this.fightInc = this.fightDrop = this.hpRemoved = 0; this.fightPaid.fill(0); }
    else { this.fightT += h; this.fightInc += (this.net + this.drain) * h; this.fightDrop -= this.net * h; for (let i = 0; i < 3; i++) this.fightPaid[i] += this.circles[i].paid; }
    if (!combat || th < 0) { this.threatAll = -1; this.nearNeed = Infinity; }
    else {
      if (this.threatAll >= 0) this.hpRemoved += Math.max(0, this.threatAll - th);
      this.threatAll = th;
      const H0 = PR.warnNeedPriorHp;
      this.nearNeed = this.stepThreatNear * Math.max(0, this.fightDrop + PR.warnNeedPerHp * H0) / (this.hpRemoved + H0);
    }
    for (let i = 0; i < 3; i++) this.lastReq[i] = this.circles[i].req > 0;
    for (const c of this.circles) {
      c.demand += (c.req / h - c.demand) * k;
      c.got += (c.paid / h - c.got) * k;
      // ohne Verbraucher (L4) kein Bedarf: kein Nachklingen der Glättung (sonst „gedrosselt“ einer gerade ausgeschalteten Kuppel)
      if (c.demand < 1e-9 || (!c.users && c.req <= 0)) c.demand = 0;
      if (c.got < 1e-9) c.got = 0;
      // Guthaben ohne Verbraucher löst sich auf (sonst bliebe Energie zweckgebunden liegen); Schuld bleibt bis zur Tilgung
      if (c.demand <= PR.demandMin && c.credit > 0) c.credit = 0;
    }
    const cs = this.circles;
    this.shotPotential = combat ? this.stepShotPot : 0;
    this.shotArrive = combat ? this.stepArrive : Infinity;
    // drei Abnahmen (E/s): gemessen (geglättet), erwartet mit gehaltenem Schussbedarf, erwartet ab Ankunft der Gegner
    const other = cs[1].demand + cs[2].demand - this.income;
    const minDrain = -PR.warnNet;
    const dNet = -this.netSmoothed;
    const dHeld = Math.max(this.shotDemand, cs[0].demand) + other;
    const dPre = this.shotPotential + other;
    const arrive = this.shotArrive;
    for (const c of this.circles) {
      c.supply = c.demand > PR.demandMin ? Math.min(1, c.got / c.demand) : 1;
      const floor = this.floorOf(c.circle);
      c.floor = floor;
      // Kreis Abwehr: Bedarf auch, sobald Türme ein Ziel haben oder Gegner anfliegen (bevor der erste Schuss den Bedarf hebt)
      const hasDemand = c.demand > PR.demandMin || (c === cs[0] && Math.max(this.shotDemand, this.shotPotential) > PR.demandMin);
      // Drosselung: Speicher an der Schwelle (Rang 1: leer); Erholung erst über Schwelle + Hysterese
      const low = floor > 0 ? free <= floor + 1e-6 : free < TUNING.energy.emptyEpsilon;
      if (!combat) { c.throttled = false; }
      else if (!c.throttled && low) c.throttled = true;
      else if (c.throttled && free > floor + PR.warnHysteresis * cap) {
        c.throttled = false;
        if (c.active) this.events.push({ kind: 'circleRecovered', circle: c.circle, rank: c.rank });
      }
      const active = c.throttled && hasDemand;
      if (active && !c.active) { this.events.push({ kind: 'circleThrottled', circle: c.circle, rank: c.rank }); this.combatThrottled = true; }
      if (!c.throttled) c.active = false; else if (active) c.active = true;
      // Prognose und Vorwarnung in zwei Stufen (je mit Hysterese)
      let eta: number | null = null, etaPre: number | null = null, measured: number | null = null;
      if (combat && hasDemand && !c.throttled) {
        const m = Math.max(0, free - floor);
        // Stufe 1: pessimistischste der drei Abnahmen
        if (dNet > minDrain) etaPre = m / dNet;
        if (dHeld > minDrain) etaPre = Math.min(etaPre ?? Infinity, m / dHeld);
        if (dPre > minDrain && arrive < Infinity) etaPre = Math.min(etaPre ?? Infinity, arrive + m / dPre);
        // Stufe 2: Kampf-Mittel (stückweise über die Schwellen); Anflug bzw. laufende Salve nur, wenn ein Gegner in
        // ≤ warnArriveMax s eintrifft (oder schon beschossen wird) und die erschienenen Gegner mehr als Reserve / warnNeedMargin brauchen
        eta = this.fightEta(c, free, minDrain);
        // Dauerverbrauch (Kuppeln, Wartung) ist nicht stoßweise: gilt sofort, soweit die Kreise bis zur Schwelle von c ziehen
        let steady = -this.income;
        for (let i = 1; i < 3; i++) if (cs[i].floor <= floor + 1e-9) steady += cs[i].demand;
        if (steady > minDrain) eta = Math.min(eta ?? Infinity, m / steady);
        // gemessene Prognose (Grundlage der angezeigten Zahl, F1) – ohne den Anflug-/Salven-Zweig
        measured = eta;
        // (Schüsse ziehen nur bis zur Schwelle der Abwehr – liegt sie über der von c, zählt die Salve für c nicht)
        // (laufende Vorwarnung: Ankunftsgrenze um die Hysterese warnEtaClear − warnEta weiter, kein Flackern an der Grenze)
        const soon = arrive <= PR.warnArriveMax + (c.warn ? PR.warnEtaClear - PR.warnEta : 0);
        if (soon && dPre > minDrain && cs[0].floor <= floor + 1e-9 && this.nearNeed * PR.warnNeedMargin > m) eta = Math.min(eta ?? Infinity, arrive + m / dPre);
      }
      c.eta = eta;
      c.etaPre = etaPre;
      c.etaMeasured = measured;
      if (!combat || c.throttled) {
        c.warn = c.pre = false; c.clearT = c.preClearT = 0; c.shown = null; c.shownLock = false;
        // Nachbesserung 2 (F2): nach einer Drosselung (mit Bedarf) tickt Stufe 2 dieses Kreises bis zum Wellenende nicht mehr –
        // der gedrosselte Zustand ist sichtbar (bernstein); nur ein Vorrang-Wechsel macht wieder scharf (setPriority)
        if (!combat) c.rearm = true; else if (c.active) c.rearm = false;
        continue;
      }
      if (!c.warn) {
        if (c.rearm && eta !== null && eta <= PR.warnEta) { c.warn = true; c.clearT = 0; this.events.push({ kind: 'circleWarn', circle: c.circle, rank: c.rank, eta }); }
      } else if (eta === null || eta > PR.warnEtaClear) {
        c.clearT += h;
        if (c.clearT >= PR.warnClearHold) { c.warn = false; c.clearT = 0; }
      } else c.clearT = 0;
      if (!c.pre) {
        if (c.warn || (etaPre !== null && etaPre <= PR.warnEta)) { c.pre = true; c.preClearT = 0; }
      } else if (!c.warn && (etaPre === null || etaPre > PR.warnEtaClear)) {
        c.preClearT += h;
        if (c.preClearT >= PR.warnClearHold) { c.pre = false; c.preClearT = 0; }
      } else c.preClearT = 0;
      this.updateShown(c, h);
    }
  }

  /**
   * Nachbesserung 2 (F1): angezeigte Countdown-Zahl. Nur, solange Stufe 2 läuft und die gemessene Prognose (etaMeasured,
   * Kampf-Mittel/Dauerverbrauch) sie trägt; stammt Stufe 2 aus dem Anflug-/Salven-Zweig (gemessen > warnEta oder die
   * Stufe-2-Prognose liegt mehr als warnShowJump darunter) → Textform. Geglättet: fällt höchstens 1 s je s, steigt nie. Weicht die
   * Prognose um mehr als warnShowJump von der Zahl ab (gemessen höher, z. B. Beute; oder Stufe-2-Prognose tiefer, z. B. Salve),
   * bleibt es bis zum Ende dieser Stufe-2-Phase bei der Textform – kein Countdown, der zurückspringt oder zu spät abläuft.
   */
  private updateShown(c: CircleState, h: number) {
    if (!c.warn) { c.shown = null; c.shownLock = false; return; }
    if (c.shownLock) return;
    const m = c.etaMeasured, eta = c.eta;
    const J = TUNING.energy.priority.warnShowJump;
    if (c.shown === null) {
      if (m !== null && m <= TUNING.energy.priority.warnEta && (eta === null || eta >= m - J)) c.shown = Math.max(0, m);
      return;
    }
    if (m === null || m > c.shown + J || (eta !== null && eta < c.shown - J)) { c.shown = null; c.shownLock = true; return; }
    c.shown = Math.max(0, Math.min(c.shown, Math.max(m, c.shown - h)));
  }

  /**
   * Stufe 2: Zeit (s), bis der freie Speicher die Schwelle von c erreicht – mit den Kampf-Mittelwerten (bezahlt je Kreis,
   * Erzeugung) und stückweise: unter der Schwelle eines nachrangigen Kreises zieht dieser nur noch seinen Einnahme-Anteil.
   * null = erreicht sie nie.
   */
  private fightEta(c: CircleState, free: number, minDrain: number): number | null {
    const T = Math.max(this.fightT, TUNING.energy.priority.warnAvgMinT);
    const inc = this.fightInc / T;
    const W = TUNING.energy.priority.weights, Wsum = W[0] + W[1] + W[2];
    let L = free, t = 0;
    const target = c.floor;
    for (let guard = 0; guard < 4 && L > target + 1e-9; guard++) {
      let d = -inc, next = target;
      for (let i = 0; i < 3; i++) {
        const k = this.circles[i];
        const avg = this.fightPaid[i] / T;
        if (k.floor < L - 1e-9) { d += avg; if (k.floor > next) next = k.floor; }
        // unter seiner Schwelle lebt ein Kreis nur noch von seinem Einnahme-Anteil (gedrosselt: aktuelle Zuteilung)
        else d += Math.min(avg, k.throttled ? k.got : inc * W[k.rank - 1] / Wsum);
      }
      if (d <= minDrain) return null;
      t += (L - next) / d;
      L = next;
    }
    return t;
  }

  /** Kompletter Schritt ohne Turmschüsse (Tests, Laden). */
  step(h: number) { this.beginStep(h); this.endStep(h); }

  setEnergy(n: number) {
    this.stored = Math.max(0, Math.min(this.capacity, n));
    // zweckgebundene Guthaben können nie mehr sein als der Speicher
    for (const k of this.circles) k.credit = Math.min(k.credit, this.stored / 3);
  }

  /** Grund, warum auf dem Sockel nicht gebaut werden kann ('none' = erlaubt). */
  buildRefusal(id: number, type: BuildingType, variant: Variant, opts: BuildOptions = {}): BuildRefusal {
    const s = this.sockets[id];
    if (!s) return 'invalid';
    if (s.state !== 'empty') return 'occupied';
    if (!allowedOnSocket(type, id)) return 'unsuitable';
    if (atMaxCount(this.sockets, type)) return 'maxCount';
    if (opts.player && socketBlocked(opts.player.x, opts.player.z, s.x, s.z)) return 'blocked';
    if (!opts.free && (opts.fromVault ? this.vault.count(relicKey(type, variant)) : this.count(relicKey(type, variant))) <= 0) return 'noRelic';
    return 'none';
  }

  /** Gebäude dieses Typs auf der Insel (alle Zustände außer leer). */
  typeCount(type: BuildingType): number { return typeCount(this.sockets, type); }

  canBuild(id: number, type: BuildingType, variant: Variant, opts: BuildOptions = {}): boolean {
    return this.buildRefusal(id, type, variant, opts) === 'none';
  }

  /** Bau auf einem leeren Sockel starten; bindet ein Relikt aus dem Gürtel (außer `free`). */
  build(id: number, type: BuildingType, variant: Variant, opts: BuildOptions = {}): boolean {
    const free = !!opts.free;
    if (!this.canBuild(id, type, variant, opts)) return false;
    const s = this.sockets[id];
    if (!free) (opts.fromVault ? this.vault : this.belt).remove(relicKey(type, variant), 1);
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

  /**
   * Reparatur starten (nur fertiges, beschädigtes Gebäude). Ausdrücklich (Menü) läuft auch im Kampf; ein wartender
   * automatischer Auftrag wird dabei zum ausdrücklichen (M3.1 3.1). opts.auto: als automatischer Auftrag (Debug).
   */
  repair(id: number, opts: { auto?: boolean } = {}): boolean {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready') return false;
    if (s.repairing) {
      if (!s.repairAuto || opts.auto) return false;
      s.repairAuto = false; s.held = false;
      return true;
    }
    if (s.hp >= buildingStats(s.type!, s.variant!).hp - 1e-9) return false;
    s.repairing = true;
    s.repairAuto = !!opts.auto;
    this.events.push({ kind: 'repairStart', socket: id });
    return true;
  }

  private readonly shopBuf: GliderShop = { rebuildCost: 0, rebuildTime: 0, patchRate: 0, patchCostPerHp: 0, maxHp: 0 };
  /**
   * M9 9.1: Gleiter-Werte nach der Schwingenhalle – eine fertige Halle ohne Krampe gibt Nachbau, Flicken und (Glut) Höchst-HP vor;
   * sonst die Werte aus `glider`. Ohne Allokation (je Schritt).
   */
  gliderShop(): GliderShop {
    let v: Variant | null = null, held: Variant | null = null;
    for (const s of this.sockets) if (s.state === 'ready' && s.type === 'hangar') { if (s.clamps > 0) held = s.variant; else v = s.variant; break; }
    const out = gliderShop(v, this.shopBuf);
    // Korrekturrunde 4c (Review 1): eine Krampe auf der Halle gibt Nachbau und Flicken die Grundwerte, kürzt aber nicht die Gleiter-HP
    if (held === 'glut') out.maxHp = TUNING.glider.hp + TUNING.build.buildings.hangar.glutGliderHp;
    return out;
  }

  /** M3.1 5: ausdrücklicher Gleiter-Auftrag (Halten am Steg): Nachbau bzw. Reparatur laufen sofort. false = nichts zu tun. */
  orderGlider(): boolean {
    const g = this.glider;
    const need = g.state === 'rebuilding' || (g.state === 'docked' && g.hp < this.gliderShop().maxHp - 1e-6);
    if (!need || this.gliderOrdered) return false;
    this.gliderOrdered = true;
    g.held = false;
    return true;
  }

  /** Rückgabe beim Abriss (für Menü-Infotext). */
  demolishRefund(type: BuildingType, variant: Variant): number {
    return buildingStats(type, variant).cost * TUNING.build.demolishRefund;
  }

  /** M9 6.3: Klappe des Steigschlots umschalten (E tippen) – die Stellung läuft in toggleTime s nach. false = kein fertiger Schlot. */
  toggleVent(id: number, open?: boolean): boolean {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready' || s.type !== 'vent') return false;
    const want = open ?? !s.open;
    if (want === s.open) return true;
    s.open = want;
    this.ventToggles++;
    this.events.push({ kind: 'ventFlap', socket: id, open: want });
    return true;
  }
  /** Zähler: Klappen-Umschaltungen (Harness `vent.toggles`) */
  ventToggles = 0;

  togglePylon(id: number): boolean {
    const s = this.sockets[id];
    if (!s || s.state !== 'ready' || s.type !== 'pylon') return false;
    s.on = !s.on;
    // Einschalten: Versorgung baut sich geglättet auf (M3.1 4.3); im Kampf fährt die Kuppel hoch
    if (s.on) { s.powered = this.stored > TUNING.energy.emptyEpsilon; s.supply = s.powered ? 1 : 0; s.spin = this.calmRules ? 0 : 1; }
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
    if (type === 'vault') this.spillVault(s);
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

  /** Beute/Belohnung gutschreiben (gedeckelt durch die Kapazität); zählt als Einnahme (Teilung M3.1 4.2). Gibt die Gutschrift zurück. */
  credit(e: number): number {
    const before = this.stored;
    const freeBefore = this.freeStored;
    this.stored = Math.min(this.capacity, this.stored + Math.max(0, e));
    const got = this.stored - before;
    this.shareIncome(got, freeBefore);
    return got;
  }

  /** Pylon abschalten (nur noch mit pylon.autoOffWhenEmpty = true, M2-Verhalten). */
  pylonOff(id: number) {
    const s = this.sockets[id];
    if (!s || s.type !== 'pylon' || !s.on) return;
    s.on = false; s.powered = false;
    this.events.push({ kind: 'pylonAutoOff', socket: id });
  }

  /** Turm-Automatik schalten (M3 5.1). */
  setTurretAuto(id: number, on: boolean): boolean {
    const s = this.sockets[id];
    if (!s || (s.type !== 'turret' && s.type !== 'hailTower') || (s.state !== 'ready' && s.state !== 'building')) return false;
    s.auto = on;
    return true;
  }

  /** Fundort-Relikt aufsammeln (einmalig). 'full' = kein Platz im Gürtel, Relikt bleibt liegen. */
  collect(id: string, type: BuildingType, variant: Variant): 'ok' | 'full' | 'already' {
    if (this.collected.has(id)) return 'already';
    const key = relicKey(type, variant);
    if (!this.belt.canAdd(key)) {
      const sp = this.spawns.find((p) => p.id === id);
      if (sp && this.toVault(key, sp.x, sp.y, sp.z)) { this.collected.add(id); this.events.push({ kind: 'collected', id, key }); return 'ok'; }
      this.events.push({ kind: 'beltFull', key, spawn: id, reason: this.belt.fullReason(key) ?? 'slots', vaultFull: this.vaultSocket() >= 0 });
      return 'full';
    }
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
    // M4 2.5: Kniff-Rollen – immer aufsammelbar (kein Gürtel nötig)
    for (const f of this.findPoints) if (!f.hidden && !this.progress.found.includes(f.id) && near(f.x, f.y, f.z)) { this.collectFind(f.id); n++; }
    for (const sp of this.spawns) {
      if (sp.hidden || this.collected.has(sp.id) || !near(sp.x, sp.y, sp.z)) continue;
      if (this.collect(sp.id, sp.type, sp.variant) === 'ok') n++;
    }
    for (let i = this.dropped.length - 1; i >= 0; i--) {
      const d = this.dropped[i];
      const inside = near(d.x, d.y, d.z);
      if (!inside) { d.left = true; continue; }
      if (!this.droppedPickable(d)) continue;
      if (!this.belt.canAdd(d.key)) {
        if (this.toVault(d.key, d.x, d.y, d.z)) { this.dropped.splice(i, 1); n++; continue; }
        this.events.push({ kind: 'beltFull', key: d.key, spawn: null, reason: this.belt.fullReason(d.key) ?? 'slots', vaultFull: this.vaultSocket() >= 0 });
        continue;
      }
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
    s.progress = 0; s.drawn = 0; s.hp = 0; s.repairing = false; s.on = false; s.powered = false; s.free = free; s.waiting = false; s.stalled = false;
    s.siteDamage = 0; s.auto = true; s.repairAuto = false; s.held = false; s.supply = 1; s.spin = 1;
    this.events.push({ kind: 'buildStart', socket: s.id, type, variant });
  }

  private finishBuild(s: SocketSim, type: BuildingType, variant: Variant, free: boolean, emit: boolean) {
    const st = buildingStats(type, variant);
    s.state = 'ready'; s.type = type; s.variant = variant;
    s.progress = 1; s.drawn = free ? 0 : st.cost; s.repairing = false; s.free = free; s.waiting = false; s.stalled = false;
    // Baustellen-Schaden nimmt das fertige Gebäude mit (anteilig), mindestens 1 HP
    s.hp = Math.max(1, st.hp - s.siteDamage); s.siteDamage = 0;
    s.on = type === 'pylon'; s.powered = type === 'pylon'; s.repairAuto = false; s.held = false;
    s.supply = 1; s.spin = this.calmRules && !this.inCombat ? 0 : 1; s.charges = 0;
    // M9 6.3: neuer Steigschlot steht offen; die Säule baut sich in toggleTime s auf
    s.open = type === 'vent'; s.flap = 0;
    if (emit) this.events.push({ kind: 'buildDone', socket: s.id, type, variant });
  }

  private startDemolish(s: SocketSim) {
    s.state = 'demolishing'; s.progress = 0; s.waiting = false; s.stalled = false; s.repairing = false; s.repairAuto = false; s.held = false;
    this.events.push({ kind: 'demolishStart', socket: s.id, type: s.type!, variant: s.variant! });
  }

  private finishDemolish(s: SocketSim) {
    const type = s.type!, variant = s.variant!;
    const refund = this.demolishRefund(type, variant);
    if (type === 'vault') this.spillVault(s);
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
    s.repairing = false; s.on = false; s.powered = false; s.free = false; s.waiting = false; s.stalled = false; s.auto = true; s.siteDamage = 0;
    s.repairAuto = false; s.held = false; s.supply = 1; s.spin = 1; s.charges = 0; s.open = false; s.flap = 0; s.clamps = 0;
  }

  /** Abriss im Gange sofort abschließen (beim Laden). */
  completeDemolitions() {
    for (const s of this.sockets) if (s.state === 'demolishing') this.finishDemolish(s);
  }
}

/** M5 QA F2: häufigste Relikt-Art eines Fachs (Gleichstand: Kristall vor Glut, dann vordere Stelle); null = leer */
export function commonestRelic(slots: readonly ({ key: RelicKey; n: number } | null)[]): RelicKey | null {
  let best: { key: RelicKey; n: number } | null = null;
  for (const s of slots) {
    if (!s || s.n <= 0) continue;
    if (!best || s.n > best.n || (s.n === best.n && best.key.endsWith(':glut') && s.key.endsWith(':crystal'))) best = s;
  }
  return best ? best.key : null;
}
