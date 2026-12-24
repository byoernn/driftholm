import { TUNING, type KniffId, type MissionId, type WaveDef, type WaveGroupDef, type WaveReward } from '../config/tuning';
import { DEG } from '../core/math';
import type { BaseSim, LanternData, MissionData, MissionPhase, SideWave } from './base';
import { parseRelicKey, type RelicKey } from './types';
import type { CombatSim } from './combat';
import type { EnemyType } from './enemies';
import { Carrier, type CarrierEvent } from './carrier';
import { Forge, type ForgeEvent } from './forge';
import { Cores, freshCores, type CoreData, type CoreEvent } from './cores';
import { coreSpots, CORE_NODE } from './ember';
import { freshSeals, isSealMission, ringCross, SEAL_IDS, sealOpen, sealsClosed, sealSpot, sealWave, type SealData, type SealId } from './seals';
import type { SealHook } from './soarer';
import { nodeDef, tripHeading } from './voyage';

/**
 * Mission „Erste Wacht“ (M3 4): Phasen calm → warning → attack → … → won bzw. lost, Wellen-Gruppen mit Zeitversatz,
 * Belohnungen, Checkpoint-Auslöser. Rein logisch; der gespeicherte Teil liegt in sim.mission, die Laufzeit der Welle hier.
 */
export type MissionEvent =
  | { kind: 'warning'; wave: number }
  | { kind: 'attack'; wave: number }
  | { kind: 'spawn'; wave: number; type: EnemyType; id: number; group: number }
  | { kind: 'waveEnd'; wave: number; rewards: readonly WaveReward[]; timeout: boolean; /** QA F7e: Kniffe dieser Welle, die wirklich eine Stufe gaben */ learned: readonly KniffId[] }
  | { kind: 'won'; /** Wiederholung (M9 11): gutgeschriebene Energie, sonst fehlt */ replayE?: number }
  | { kind: 'lost'; wave: number }
  /** M5 8: Hinterhalt (Nebenwelle) – Vorwarnung, Angriff, Ende (Sieg/Plünderung/Timeout) */
  | { kind: 'sideWarning'; dirs: readonly number[] }
  | { kind: 'sideAttack' }
  | { kind: 'sideEnd'; outcome: 'won' | 'plundered' | 'timeout'; rewards: readonly WaveReward[]; plunderE: number; plunderRelic: RelicKey | null }
  /** M5 9.2: Passage – Tor erreicht (Insel hält); skipped = entfallene Wellen (1-basiert) */
  | { kind: 'gate'; skipped: readonly number[]; /** Stufe und Räuber der Torwache (gateGrow) */ grown: number; size: number }
  /** Leitentscheidung „Verfolger holen auf“: die Torwache ist um eine Stufe gewachsen (vor dem Tor) */
  | { kind: 'gateGrow'; grown: number; size: number }
  /** M7 7.2: Funke in der Sturmlaterne (auto = Selbst-Funke am Wellenende, sonst Ladung eines Masts), Laterne voll */
  | { kind: 'spark'; sparks: number; auto: boolean; socket: number }
  | { kind: 'lanternFull' }
  /** Kap. 26.1 Nachtrag: Energiebilanz reicht absehbar nicht für die Schlusswelle (Hinweis, nennt keine Lösung) */
  | { kind: 'energyHint' }
  /** M7 8: Ereignis des Sturmträgers (Auftauchen, Phase 3, Teile, Luke, Teppich, Blitzruf, Absturz) */
  | { kind: 'carrier'; e: CarrierEvent }
  /** M9 10: Ereignis der Glutesse (Atem, Bälge, Aufstieg, Schlacke, Erkalten) */
  | { kind: 'forge'; e: ForgeEvent }
  /** M9 7.3: Ereignis der Glutkerne (geborgen, am Haken, geraubt, abgeworfen, verloren, nachgewachsen, alle beisammen) */
  | { kind: 'core'; e: CoreEvent }
  /** M9 9.2: Siegel geschlossen (closed = Zahl zu), Durchflug gesperrt (Wächter im Ring) bzw. falsch herum, alle zu */
  | { kind: 'seal'; seal: SealId; closed: number }
  | { kind: 'sealBlocked'; seal: SealId }
  | { kind: 'sealWrong'; seal: SealId }
  | { kind: 'sealsAll' };

interface PendingSpawn { t: number; type: EnemyType; x: number; y: number; z: number; lateral: number; yaw: number; group: number; guard?: number }
const corePos = { x: 0, y: 0, z: 0 };
const sealPos = { x: 0, y: 0, z: 0 };

/** Wellen von Mission 1 „Erste Wacht“ (M3 4.2) */
export const WAVES: readonly WaveDef[] = TUNING.waves.list;

export function isMissionId(v: unknown): v is MissionId {
  return typeof v === 'string' && (TUNING.missions.order as readonly string[]).includes(v);
}

/** M5 9: Passagen-Mission (Wellen nach Fahrzeit, Tor nach Strecke); M9 8.3: Aschestrom (Wellen an Streckenmarken) */
export const isPassageMission = (id: string) => id === 'm3' || id === 'm8';
/** M9 8.3: Passage mit Wellen an Streckenmarken (`at` in m), ohne Halt und ohne Torwelle */
export const isMarkPassage = (id: string) => id === 'm8';
/** Ziel-Wegpunkt einer Passage (Ankunft dort = Sieg) */
export const passageTarget = (id: string) => (id === 'm8' ? 'M' : 'E');
/** M5 9.3: Wellen der Passage – fünf Wellen nach Fahrzeit, als sechste die Torwelle */
export const PASSAGE_WAVES: readonly WaveDef[] = [...TUNING.missions.m3.list, TUNING.missions.m3.gate];

/**
 * Leitentscheidung „Verfolger holen auf“ (M5 13.6/25): Stufe der Torwache bei Fahrzeit `time` (s seit dem Ablegen) – ab
 * gateGrow.from je gateGrow.every s eine Stufe, höchstens gateGrow.max. Keine Allokation (HUD je Bild).
 */
export function gateGrowth(time: number): number {
  const G = TUNING.missions.m3.gateGrow;
  if (!(time >= G.from)) return 0;
  return Math.min(G.max, Math.floor((time - G.from) / G.every) + 1);
}
/** Räuber der Torwelle bei Stufe n (Grundbesetzung + Verfolger) */
export function gateSize(n: number): number {
  const G = TUNING.missions.m3.gateGrow;
  let k = 0;
  for (const g of TUNING.missions.m3.gate.groups) k += g.swarmers + g.bombers;
  return k + n * (G.swarmers + G.bombers);
}
/** Fahrzeit, ab der die nächste Stufe gilt (Infinity = keine mehr) */
export function gateNextGrowth(time: number): number {
  const G = TUNING.missions.m3.gateGrow;
  const n = gateGrowth(time);
  return n >= G.max ? Infinity : G.from + n * G.every;
}
/**
 * Torwelle bei Fahrzeit `time` am Tor: Grundbesetzung (m3.gate) + Verfolger-Gruppe mit n · (swarmers, bombers) aus gateGrow.dir
 * nach gateGrow.t s, Härte hpMul + n · hpPer. Nur beim Beginn der Torwelle gebaut.
 */
export function passageGateWave(time: number): WaveDef {
  const M = TUNING.missions.m3, G = M.gateGrow;
  const n = gateGrowth(time);
  if (n <= 0) return M.gate;
  return {
    groups: [...M.gate.groups, { t: G.t, dir: G.dir, swarmers: n * G.swarmers, bombers: n * G.bombers, dist: G.dist }],
    rewards: M.gate.rewards,
    hpMul: (M.gate.hpMul ?? 1) + n * G.hpPer,
  };
}

/** M7 7: Gewitterwacht – Mission mit Laterne (Funken, Selbst-Funke, Schlusswelle, Wiederholwelle) */
export const isLanternMission = (id: string) => id === 'm4';

let m4Cache: WaveDef[] = [];
let m4Key = '';
/**
 * M7 7.4: Wellenliste der Gewitterwacht – W1–W5, danach Wiederholwellen (W5 mit Härte repeat.hpMul + repeatHpStep je weiterer)
 * bis Welle lanternNeed (mit autoSpark ≥ 1 ist die Laterne spätestens dann voll), zuletzt die Schlusswelle (nur über den Index am
 * Listenende erreichbar; sonst liefert Mission.def sie über lantern.final). Gecacht (keine Allokation je Bild).
 */
export function lanternWaves(): readonly WaveDef[] {
  const M = TUNING.missions.m4;
  const key = `${M.lanternNeed}|${M.autoSpark}|${M.repeatHpStep}|${M.repeat.hpMul}|${M.list.length}`;
  if (key === m4Key) return m4Cache;
  const n = Math.max(M.list.length, Math.ceil(M.lanternNeed / Math.max(1e-9, M.autoSpark)));
  const out: WaveDef[] = [];
  for (let i = 0; i < n; i++) {
    if (i < M.list.length) out.push(M.list[i]);
    else out.push({ ...M.repeat, hpMul: (M.repeat.hpMul ?? 1) + (i - M.list.length) * M.repeatHpStep });
  }
  out.push(M.final);
  m4Cache = out; m4Key = key;
  return out;
}

let finalCache: WaveDef | null = null;
let finalKey = '';
/**
 * Lead-Entscheidung Kap. 26 (b): Schlusswelle der Gewitterwacht nach `waves` überstandenen Wellen – ab finalGrow.from je Welle
 * bomberPer Schwärmer werden zu Bombern (reihum über die Gruppen, Gesamtzahl bleibt 24), Härte + hpPer, Belohnung + energyPer E
 * (höchstens max Stufen). Gecacht je Stand (keine Allokation je Bild).
 */
export function lanternFinal(waves: number): WaveDef {
  const M = TUNING.missions.m4, G = M.finalGrow, F = M.final;
  const k = Math.max(0, Math.min(G.max, waves - G.from));
  const key = `${k}|${G.bomberPer}|${G.hpPer}|${G.energyPer}|${F.hpMul}|${F.groups.length}`;
  if (finalCache && key === finalKey) return finalCache;
  const groups = F.groups.map((g) => ({ ...g }));
  let left = k * G.bomberPer;
  for (let guard = 0; left > 0 && guard < 1000; guard++) {
    const g = groups[guard % groups.length];
    if (g.swarmers > 0) { g.swarmers--; g.bombers++; left--; }
    else if (groups.every((x) => x.swarmers === 0)) break;
  }
  const rewards = k > 0 && G.energyPer > 0 ? [...F.rewards, { kind: 'energy' as const, amount: G.energyPer * k }] : F.rewards;
  finalCache = { ...F, groups, hpMul: (F.hpMul ?? 1) + G.hpPer * k, rewards };
  finalKey = key;
  return finalCache;
}

export { isVentMission, m6WindMean } from './ember';

/** M9 7.3: Hohe Kerne – Mission mit Glutkernen (Wellen bis need Kerne geborgen, dann Schlusswelle) */
export const isCoreMission = (id: string) => id === 'm7';
export { isSealMission } from './seals';

let m7Cache: WaveDef[] = [];
/** Cache-Schlüssel ohne Zeichenkette (R6): Wellenzahl, Härte-Schritt, Liste, Schlusswelle, Härte der letzten Welle */
const m7Key = { maxWaves: -1, step: NaN, list: null as readonly WaveDef[] | null, len: -1, lastHp: NaN as number | undefined, final: null as WaveDef | null };
/**
 * M9 7.3: Wellenliste der Hohen Kerne – W1–W3, danach Wiederholungen von W3 (Härte + repeatHpStep je weiterer) bis maxWaves, zuletzt
 * die Schlusswelle (nur über den Index am Listenende; sonst liefert Mission.def sie über cores.final). Gecacht.
 */
export function coreWaves(): readonly WaveDef[] {
  const M = TUNING.missions.m7;
  const K = m7Key, lastHp = M.list[M.list.length - 1].hpMul;
  if (K.maxWaves === M.maxWaves && K.step === M.repeatHpStep && K.list === M.list && K.len === M.list.length && K.lastHp === lastHp && K.final === M.final) return m7Cache;
  const out: WaveDef[] = [];
  const last = M.list[M.list.length - 1];
  for (let i = 0; i < Math.max(M.list.length, M.maxWaves); i++) {
    if (i < M.list.length) out.push(M.list[i]);
    else out.push({ ...last, hpMul: (last.hpMul ?? 1) + (i - M.list.length + 1) * M.repeatHpStep });
  }
  out.push(M.final);
  m7Cache = out;
  K.maxWaves = M.maxWaves; K.step = M.repeatHpStep; K.list = M.list; K.len = M.list.length; K.lastHp = lastHp; K.final = M.final;
  return out;
}

/** M7 8: Mission mit Sturmträger (Welle 2 = Sturmträger + Begleitung) */
export const isCarrierMission = (id: string) => id === 'm5';
/** Index der Sturmträger-Welle (0-basiert) */
export const CARRIER_WAVE = 1;

/** M9 10: Mission mit Glutesse (Welle 2 = Esse + Begleitung je Zyklus) */
export const isForgeMission = (id: string) => id === 'm10';
/** Index der Esse-Welle (0-basiert) */
export const FORGE_WAVE = 1;

/** M4 8: Wellenliste einer Mission */
export function missionWaves(id: string): readonly WaveDef[] {
  return id === 'm2' ? TUNING.missions.m2.list : id === 'm3' ? PASSAGE_WAVES : id === 'm8' ? TUNING.missions.m8.list : id === 'm9' ? TUNING.missions.m9.list : id === 'm4' ? lanternWaves() : id === 'm5' ? TUNING.missions.m5.list : id === 'm6' ? TUNING.missions.m6.list : id === 'm7' ? coreWaves() : id === 'm10' ? TUNING.missions.m10.list : WAVES;
}

/** M7 7.2: frische Laterne (0 Funken) */
export const freshLantern = (): LanternData => ({ sparks: 0, auto: 0, finalDue: false, final: false });

/**
 * Kap. 26.1 Nachtrag (V6): Energie-Prognose für die Schlusswelle der Gewitterwacht – Kapazität des Speichers + Erzeugung ×
 * energyHint.horizon s (E). Kapazität statt Füllstand: Bis zur Schlusswelle kann der Speicher volllaufen, die Bilanz nicht.
 */
export function finalEnergyForecast(sim: Pick<BaseSim, 'capacity' | 'productionRate'>): number {
  return sim.capacity + sim.productionRate() * TUNING.missions.m4.energyHint.horizon;
}
/**
 * Prüfzeitraum des Energie-Hinweises: Gewitterwacht läuft, Laterne hat ≥ energyHint.from Funken (oder ist voll), und die
 * Schlusswelle hat noch nicht angegriffen.
 */
export function energyHintWindow(d: MissionData): boolean {
  const L = d.lantern;
  if (!L || !isLanternMission(d.id) || d.side || d.phase === 'won' || d.phase === 'lost') return false;
  if (L.final) return d.phase !== 'attack';
  return L.finalDue || L.sparks >= TUNING.missions.m4.energyHint.from;
}

/** Ruhezeit vor der ersten bzw. zwischen den Wellen einer Mission (s); Passage: bis zur ersten Vorwarnung (danach nach Fahrzeit) */
export function missionCalm(id: string, wavesDone: number): number {
  if (id === 'm3') { const M = TUNING.missions.m3; return Math.max(0, (M.list[0].at ?? 0) - M.warningTime); }
  // M9 8.3: bis zur ersten Streckenmarke (Schätzung mit voller Fahrt; danach rechnet stepPassageCalm)
  if (id === 'm8') return (TUNING.missions.m8.list[0].at ?? 0) / TUNING.travel.drive.full.speed;
  // M7 8.3: Sturmträger carrierDelay s nach dem Ende der Vorhut (Ruhe + Vorwarnung)
  if (id === 'm5') return wavesDone === 0 ? TUNING.missions.m5.calmFirst * TUNING.mission.difficulty.calmMul : Math.max(0, TUNING.missions.m5.carrierDelay - TUNING.waves.warningTime);
  // M9 10.5: Phase 2 phase2Delay s nach dem Ende der Vorhut (Ruhe + Vorwarnung)
  if (id === 'm10') return wavesDone === 0 ? TUNING.missions.m10.calmFirst * TUNING.mission.difficulty.calmMul : Math.max(0, TUNING.missions.m10.phase2Delay - TUNING.waves.warningTime);
  const c = id === 'm2' ? TUNING.missions.m2 : id === 'm4' ? TUNING.missions.m4 : id === 'm6' ? TUNING.missions.m6 : id === 'm7' ? TUNING.missions.m7 : id === 'm9' ? TUNING.missions.m9 : TUNING.waves;
  return (wavesDone === 0 ? c.calmFirst : c.calmBetween) * TUNING.mission.difficulty.calmMul;
}
/** Vorwarnung und Angriffs-Höchstdauer einer Mission (s) */
export const missionWarning = (id: string) => (id === 'm3' ? TUNING.missions.m3.warningTime : id === 'm8' ? TUNING.missions.m8.warningTime : TUNING.waves.warningTime);
export const missionTimeout = (id: string) => (id === 'm3' ? TUNING.missions.m3.attackTimeout : id === 'm8' ? TUNING.missions.m8.attackTimeout : TUNING.waves.attackTimeout);

/**
 * M5 9.2: Beginn der Vorwarnung der Passagen-Welle i (0-basiert) in Fahrzeit (s seit dem Ablegen): `at − warningTime`, frühestens
 * Wellenende der vorigen + minGap (lastEnd < 0 = noch keine Welle beendet).
 */
export function passageWarnAt(i: number, lastEnd: number): number {
  const M = TUNING.missions.m3;
  const w = M.list[i];
  const due = (w?.at ?? 0) - M.warningTime;
  return lastEnd >= 0 ? Math.max(due, lastEnd + M.minGap) : due;
}

/** M5 8.1: Wellendefinition des Hinterhalts (Richtungen + dirOffset, Belohnung +E und Relikt aus dem Ereignis-Seed) */
export function ambushWave(side: Pick<SideWave, 'dirOffset' | 'reward' | 'hpMul' | 'soarers'>): WaveDef {
  const A = TUNING.travel.ambush;
  const groups: WaveGroupDef[] = A.groups.map((g) => ({ ...g, dir: (((g.dir + side.dirOffset) % 360) + 360) % 360 }));
  // M9 7.2: Segler steigen von unten (nach soarerAt s, Richtung der Hauptgruppe)
  if (side.soarers) groups.push({ t: A.soarerAt, dir: groups[0].dir, swarmers: 0, bombers: 0, soarers: side.soarers });
  return {
    groups,
    rewards: [...A.rewards, { kind: 'relic', key: side.reward }],
    hpMul: side.hpMul ?? A.hpMul,
  };
}

export function missionName(id: string): string {
  return id === 'm2' ? TUNING.missions.m2.name : id === 'm3' ? TUNING.missions.m3.name : id === 'm4' ? TUNING.missions.m4.name : id === 'm5' ? TUNING.missions.m5.name : id === 'm6' ? TUNING.missions.m6.name : id === 'm7' ? TUNING.missions.m7.name : id === 'm8' ? TUNING.missions.m8.name : id === 'm9' ? TUNING.missions.m9.name : id === 'm10' ? TUNING.missions.m10.name : TUNING.missions.m1.name;
}

/** Nächste Mission in der Folge oder null */
export function nextMission(id: string): MissionId | null {
  const o = TUNING.missions.order;
  const i = o.indexOf(id as MissionId);
  return i >= 0 && i + 1 < o.length ? o[i + 1] : null;
}

export class Mission {
  /** angehalten (Testmodus `?test`): Phasen-Timer laufen nicht */
  paused = false;
  /** Angriffszeit der laufenden Welle (s) */
  attackTime = 0;
  pending: PendingSpawn[] = [];
  events: MissionEvent[] = [];
  /** M7 8: Sturmträger (läuft im Angriff der Sturmträger-Welle) */
  readonly carrier: Carrier;
  /** M9 10: Glutesse (läuft im Angriff der Esse-Welle) */
  readonly forge: Forge;
  /** M9 7.3: Glutkerne (Laufzeit; der gespeicherte Teil liegt in sim.mission.cores) */
  readonly cores = new Cores();
  /** Nadel-Spitzen setzt das Spiel aus der echten Ankerinsel (sonst Schätzung aus Ankerplatz und Nadelhöhe) */
  coreSpotsFixed = false;
  /** Segler der laufenden Welle schon mit der Vorwarnung erschienen (7.3) */
  private earlySoarers = false;
  private coresRef: CoreData | null = null;

  constructor(private sim: BaseSim, private combat: CombatSim) {
    this.carrier = new Carrier(sim, combat);
    this.forge = new Forge(sim, combat);
    // M7 7.2: Ladungen bei Vorrang Wartung werden in Mission 4 zu Funken der Sturmlaterne
    combat.sparkSink = { accepts: () => this.lanternOpen, add: (socket) => this.addSpark(socket) };
  }

  /** M7 7: Laterne der laufenden Mission (nur Gewitterwacht) */
  get lantern(): LanternData | null { return isLanternMission(this.sim.mission.id) ? this.sim.mission.lantern ?? null : null; }
  /** Laterne nimmt Funken an: Gewitterwacht läuft (nicht gewonnen/verloren), Laterne nicht voll, keine Nebenwelle */
  get lanternOpen(): boolean {
    const L = this.lantern, d = this.sim.mission;
    return !!L && !d.side && d.phase !== 'won' && d.phase !== 'lost' && !L.final && L.sparks < TUNING.missions.m4.lanternNeed;
  }
  /**
   * M7 7.2: Funke in die Laterne (Ladung eines Masts bei Vorrang Wartung; socket −1 = Selbst-Funke). Laterne voll ⇒ finalDue: die
   * Schlusswelle folgt nach der laufenden Welle (finalDelay s Ruhe) bzw. nach der laufenden Ruhe. false = nicht angenommen.
   */
  addSpark(socket = -1, auto = false): boolean {
    if (!this.lanternOpen) return false;
    const L = this.lantern!, M = TUNING.missions.m4;
    L.sparks = Math.min(M.lanternNeed, L.sparks + (auto ? M.autoSpark : 1));
    if (auto) L.auto++;
    this.events.push({ kind: 'spark', sparks: L.sparks, auto, socket });
    if (L.sparks >= M.lanternNeed && !L.finalDue) { L.finalDue = true; this.events.push({ kind: 'lanternFull' }); }
    return true;
  }
  /** Debug setLantern(n): Funken setzen (0…lanternNeed); voll ⇒ finalDue */
  setLantern(n: number) {
    const L = this.lantern;
    if (!L || L.final) return;
    const M = TUNING.missions.m4;
    L.sparks = Math.max(0, Math.min(M.lanternNeed, Math.floor(n)));
    L.finalDue = L.sparks >= M.lanternNeed;
  }

  /**
   * Kap. 26.1 Nachtrag: Energie-Hinweis aktiv (Laufzeit, nicht gespeichert). Steigt die Prognose über need × (1 + hysteresis) oder
   * endet der Prüfzeitraum, erlischt er; das Ereignis 'energyHint' kommt bei jedem neuen Aufleuchten.
   */
  energyHint = false;
  private updateEnergyHint() {
    const H = TUNING.missions.m4.energyHint;
    if (!energyHintWindow(this.sim.mission)) { this.energyHint = false; return; }
    const f = finalEnergyForecast(this.sim);
    if (!this.energyHint && f < H.need) { this.energyHint = true; this.events.push({ kind: 'energyHint' }); }
    else if (this.energyHint && f > H.need * (1 + H.hysteresis)) this.energyHint = false;
  }

  get data() { return this.sim.mission; }
  /** M5 8: Nebenwelle (Hinterhalt) läuft */
  get side(): SideWave | null { return this.sim.mission.side ?? null; }
  /** Definition der laufenden Welle (Nebenwelle oder Welle wavesDone+1) */
  waveDef(): WaveDef | undefined {
    const sd = this.sim.mission.side;
    return sd ? ambushWave(sd) : this.def(this.sim.mission.wavesDone);
  }
  /** Definition der Welle i (0-basiert); Passage: die Torwelle wächst mit der Fahrzeit am Tor (gateGrow) */
  def(i: number): WaveDef | undefined {
    const d = this.sim.mission, w = this.waves;
    // M7 7.3: Schlusswelle der Gewitterwacht (nach dem Füllen der Laterne, unabhängig von der Wellenzahl)
    if (d.lantern?.final && isLanternMission(d.id)) return lanternFinal(d.wavesDone);
    // M9 7.3: Schlusswelle der Hohen Kerne
    if (d.cores?.final && isCoreMission(d.id)) return TUNING.missions.m7.final;
    // M9 9.2: Kalte Siegel – je Siegel leichter, Wiederholungen härter, Schlusswelle fest
    if (isSealMission(d.id)) return i < w.length || d.seals?.final ? sealWave(i, d.seals) : undefined;
    if (d.passage && isPassageMission(d.id) && i === w.length - 1) {
      const t = d.passage.gateT ?? d.passage.time;
      if (!this.gateWave || this.gateWaveT !== t) { this.gateWave = passageGateWave(t); this.gateWaveT = t; }
      return this.gateWave;
    }
    return w[i];
  }
  private gateWave: WaveDef | null = null;
  private gateWaveT = -1;
  /** Wellenliste der laufenden Mission */
  get waves(): readonly WaveDef[] { return missionWaves(this.sim.mission.id); }
  get id(): string { return this.sim.mission.id; }
  get name(): string { return missionName(this.sim.mission.id); }
  get phase(): MissionPhase { return this.sim.mission.phase; }
  /** laufende bzw. nächste Welle (1-basiert); 0 vor Welle 1 nur in calm vor dem ersten Angriff */
  get wave(): number {
    const d = this.sim.mission;
    if (d.side && (d.phase === 'warning' || d.phase === 'attack')) return TUNING.travel.ambush.wave;
    if (d.phase === 'warning' || d.phase === 'attack' || d.phase === 'lost') return d.wavesDone + 1;
    return d.wavesDone;
  }
  get wavesTotal() { return this.waves.length; }
  /** Gegner gelten als aktiv in warning/attack (Zeitsteuerung, autoSlow) */
  get enemiesActive() { const p = this.phase; return p === 'warning' || p === 'attack'; }
  /** verbleibende Räuber der laufenden Welle (existierend, nicht abgedreht, + noch nicht erschienene) */
  get enemiesLeft(): number {
    if (this.phase !== 'attack') return 0;
    return this.combat.count(this.wave, false) + this.pending.length;
  }

  /**
   * M3.1 Vorwarnung Stufe 2 (Spezifikation 6.4.2): verbleibende Trefferpunkte der laufenden Welle – alle (lebende Gegner, nicht
   * abgedreht, plus noch nicht erschienene; in der Vorwarnung die ganze kommende Welle) und davon schon erschienene – an die
   * Basis melden (je Schritt vor endStep).
   */
  reportThreat() {
    const ph = this.phase, E = TUNING.enemies, mul = TUNING.mission.difficulty.enemyHp, d0 = this.sim.mission;
    let all = 0, near = 0;
    if (ph === 'warning') {
      const w = this.waveDef();
      const hm = w?.hpMul ?? 1;
      for (const g of w?.groups ?? []) all += (g.swarmers * E.swarmer.hp + g.bombers * E.bomber.hp + (g.soarers ?? 0) * E.soarer.hp + (g.clusters ?? 0) * E.clamp.cluster * E.clamp.hp) * mul * hm;
    } else if (ph === 'attack') {
      for (const e of this.combat.enemies) if (e.alive && e.wave === this.wave && !e.countedOut) near += e.hp;
      all = near;
      const hm = this.waveDef()?.hpMul ?? 1;
      for (const p of this.pending) all += E[p.type].hp * mul * hm;
    }
    this.sim.reportThreat(all, near);
    const wd = this.waveDef();
    this.sim.waveHardness = d0.side?.hpMul ?? wd?.strikeMul ?? wd?.hpMul ?? 1;
  }

  /** Frische Mission (Welle 0, calm 150 s). */
  reset() {
    const d = this.sim.mission;
    d.wavesDone = 0; d.phase = 'calm'; d.timer = this.calmTime(0);
    d.stats = { kills: 0, escaped: 0, lost: 0, time: 0 };
    d.side = null;
    d.passage = isPassageMission(d.id) ? { time: 0, lastEnd: -1, skipped: [] } : null;
    d.lantern = isLanternMission(d.id) ? freshLantern() : null;
    d.carrier = null;
    d.forge = null;
    d.cores = isCoreMission(d.id) ? freshCores() : null;
    d.seals = isSealMission(d.id) ? freshSeals() : null;
    this.combat.seals = d.seals ? this.sealHook : null;
    this.energyHint = false;
    this.clearRun();
    this.coresRef = d.cores;
    this.syncCores();
    // V8: spätere Kerne schlummern, bis ihre Welle vorbei ist (wachsen dann in der Ruhe nach)
    if (d.cores) this.cores.dormant(d.cores);
  }

  /** M9 7.3: Laufzeit der Kerne aus dem gespeicherten Stand (Beginn, Laden, Checkpoint) und Haken an den Kampf */
  syncCores() {
    const d = this.sim.mission;
    this.placeCores();
    if (d.cores && isCoreMission(d.id)) this.cores.load(d.cores);
    this.combat.cores = d.cores && isCoreMission(d.id) ? this.cores : null;
  }
  /** Schätzung der Nadel-Spitzen (Harness; im Spiel überschreibt setSpot sie je Schritt) */
  private placeCores() {
    this.cores.base = this.combat.world.heartBase;
    this.cores.groundAt = (x, z) => this.combat.world.groundAt(x, z);
    if (this.coreSpotsFixed) return;
    const dk = this.sim.ember.dockOf(CORE_NODE), A = nodeDef(CORE_NODE).anchor!;
    coreSpots(CORE_NODE).forEach((q, i) => this.cores.setSpot(i, dk.x + q.lx, this.combat.world.heartBase + A.yOffset + q.height + 1, dk.z + q.lz));
  }
  /** Glutkerne der laufenden Mission 7 (oder null) */
  get coreData() { const d = this.sim.mission; return d.cores && isCoreMission(d.id) ? d.cores : null; }
  /** Kern i bergen (Figur: sofort; Haken: bei der Landung). false = nicht bergbar */
  takeCore(i: number, how: 'figure' | 'hook'): boolean {
    const d = this.coreData;
    if (!d || this.phase === 'won' || this.phase === 'lost') return false;
    const ok = this.cores.take(i, how, d);
    this.flushCores();
    return ok;
  }
  /** Landung: Kerne am Haken abliefern */
  deliverCores(): number {
    const d = this.coreData;
    if (!d) return 0;
    const n = this.cores.deliver(d);
    this.flushCores();
    return n;
  }
  /** Kern-Ereignisse übernehmen; geborgen ⇒ +coreEnergy E; alle beisammen in der Ruhe ⇒ Schlusswelle nach finalDelay s */
  private flushCores() {
    const d = this.sim.mission, M = TUNING.missions.m7;
    for (const e of this.cores.events) {
      if (e.kind === 'coreGot') {
        this.sim.credit(M.coreEnergy);
        if (d.phase === 'calm') this.cores.calmTaken = true;
      }
      if (e.kind === 'coresFull' && d.phase === 'calm') d.timer = Math.min(d.timer, M.finalDelay);
      // V8: in der Ruhe nachgewachsen ⇒ geplante Segler steigen aus der Glut zu diesem Kern (Wettlauf in der Ruhe)
      if (e.kind === 'coreRegrown' && d.phase === 'calm' && !d.cores?.finalDue) this.spawnRipeSoarers(e.core);
      this.events.push({ kind: 'core', e });
    }
    this.cores.events.length = 0;
  }
  /** Debug setCores(n): n Kerne als geborgen setzen (in fester Reihenfolge), Rest auf die Nadeln */
  setCores(n: number) {
    const d = this.coreData;
    if (!d) return false;
    const M = TUNING.missions.m7, k = Math.max(0, Math.min(M.cores.length, Math.floor(n)));
    d.got = M.cores.slice(0, k).map((c) => c.id);
    d.regrow = {};
    if (!d.final) d.finalDue = k >= M.need;
    this.cores.load(d);
    return true;
  }

  calmTime(wavesDone: number): number { return missionCalm(this.sim.mission.id, wavesDone); }

  /** M4 8.3: Mission `id` mit Ruhe beginnen (Insel, Gürtel, Truhe, Kniffe, Energie bleiben). */
  begin(id: MissionId) {
    this.sim.mission.id = id;
    this.reset();
    this.paused = false;
  }

  private clearRun() { this.attackTime = 0; this.pending = []; this.carrier.reset(); this.forge.reset(); this.earlySoarers = false; }
  /** M9 11: Kampfzeit gegen die Glutesse (s, Phase 2 bis Erkalten) – Epilog-Statistik */
  forgeTime = 0;
  /** M7 9: Kampfzeit gegen den Sturmträger (s, Auftauchen bis Absturz) – Epilog-Statistik */
  carrierTime = 0;

  /** M9 10: Läuft gerade die Esse-Welle (Vorwarnung/Angriff/Niederlage)? */
  get forgeWave(): boolean {
    const d = this.sim.mission;
    return isForgeMission(d.id) && !d.side && d.wavesDone === FORGE_WAVE && (d.phase === 'warning' || d.phase === 'attack' || d.phase === 'lost');
  }

  /** Läuft gerade die Sturmträger-Welle (Vorwarnung/Angriff/Niederlage)? */
  get carrierWave(): boolean {
    const d = this.sim.mission;
    return isCarrierMission(d.id) && !d.side && d.wavesDone === CARRIER_WAVE && (d.phase === 'warning' || d.phase === 'attack' || d.phase === 'lost');
  }

  /**
   * M5 8.1: Hinterhalt als Nebenwelle beginnen (Vorwarnung warningTime s, dann Angriff). Missionsdaten (wavesDone, Statistik,
   * gewonnene Missionen) bleiben unberührt; nach dem Ende kehrt die Phase nach `prev` zurück. Läuft auch bei angehaltener Mission.
   */
  startSide(dirOffset: number, reward: string, hpMul?: number, soarers?: number) {
    const d = this.sim.mission;
    const prev: MissionPhase = d.side ? d.side.prev : d.phase === 'warning' || d.phase === 'attack' || d.phase === 'lost' ? 'won' : d.phase;
    d.side = { kind: 'ambush', dirOffset, reward, prev, ...(hpMul !== undefined ? { hpMul } : {}), ...(soarers ? { soarers } : {}) };
    d.phase = 'warning';
    d.timer = TUNING.travel.ambush.warningTime;
    this.clearRun();
    this.events.push({ kind: 'sideWarning', dirs: ambushWave(d.side).groups.map((g) => g.dir) });
  }

  private startSideAttack() {
    const d = this.sim.mission;
    d.phase = 'attack';
    d.timer = TUNING.travel.ambush.attackTimeout;
    this.clearRun();
    this.pending = this.buildSpawns(this.waveDef()!);
    this.sideHits0 = this.combat.heartHits;
    this.plunderBase = this.sim.stored;
    this.events.push({ kind: 'sideAttack' });
  }
  /** M5 QA F2: Speicher bei Beginn des Hinterhalt-Angriffs (Bezug der Plünder-Beute) */
  plunderBase = 0;
  /** Herzstein-Treffer zu Beginn des Hinterhalt-Angriffs (Review R2: Plünderung nur nach Treffer in dieser Nebenwelle) */
  private sideHits0 = Infinity;

  /** Herzstein ≤ plunderAt im Hinterhalt-Angriff nach Schaden in dieser Nebenwelle → Plünderung (8.2). true = ausgelöst. */
  checkPlunder(): boolean {
    const d = this.sim.mission;
    // Review R2: nur im Angriff und nur, wenn der Herzstein in dieser Nebenwelle Schaden genommen hat (stand er schon beim
    // Beidrehen ≤ Schwelle, plündert erst der nächste Treffer)
    if (!d.side || d.phase !== 'attack') return false;
    if (!(this.combat.heartHits > this.sideHits0)) return false;
    if (this.sim.heartHp > TUNING.travel.ambush.plunderAt * TUNING.heart.hp + 1e-6) return false;
    const A = TUNING.travel.ambush;
    // M5 QA F2: Beute = plunderShare des Speichers bei Angriffsbeginn; fehlt Energie, nehmen die Räuber ersatzweise ein Relikt
    const loot = this.sim.plunderLoot(A.plunderShare * this.plunderBase, A.plunderRestMin);
    // M5 QA F1: Bomben/Bolzen in der Luft verpuffen, Räuber drehen ab; der Herzstein bleibt bis zu ihrem Abflug ≥ plunderAt
    this.combat.fizzle(A.wave);
    this.combat.allLeave();
    this.combat.holdHeart(A.wave, A.plunderAt * TUNING.heart.hp);
    this.endSide('plundered', loot.energy, loot.relic);
    return true;
  }

  private endSide(outcome: 'won' | 'plundered' | 'timeout', plunderE = 0, plunderRelic: RelicKey | null = null) {
    const d = this.sim.mission;
    const sd = d.side!;
    const def = ambushWave(sd);
    const rewards = outcome === 'won' ? def.rewards : [];
    if (outcome === 'won') for (const r of rewards) applyReward(this.sim, r, TUNING.travel.ambush.wave);
    d.phase = sd.prev;
    d.timer = sd.prev === 'calm' ? this.calmTime(d.wavesDone) : 0;
    d.side = null;
    this.clearRun();
    this.events.push({ kind: 'sideEnd', outcome, rewards, plunderE, plunderRelic });
  }

  /** Vorwarnung der Welle n (1-basiert) beginnen. */
  startWarning(n: number) {
    const d = this.sim.mission;
    d.wavesDone = Math.max(0, Math.min(this.waves.length - 1, n - 1));
    d.side = null;
    // M7 7.3: Laterne voll ⇒ diese Welle ist die Schlusswelle
    if (d.lantern && isLanternMission(d.id) && d.lantern.finalDue) { d.lantern.finalDue = false; d.lantern.final = true; }
    // M9 7.3: alle Kerne beisammen ⇒ diese Welle ist die Schlusswelle
    if (d.cores && isCoreMission(d.id) && d.cores.finalDue) { d.cores.finalDue = false; d.cores.final = true; }
    // M9 9.2: alle Siegel zu ⇒ diese Welle ist die Schlusswelle
    if (d.seals && isSealMission(d.id) && d.seals.finalDue) { d.seals.finalDue = false; d.seals.final = true; }
    d.phase = 'warning';
    d.timer = missionWarning(d.id);
    this.clearRun();
    this.events.push({ kind: 'warning', wave: d.wavesDone + 1 });
    // M9 7.3: in der Ruhe geborgen ⇒ die Segler dieser Welle erscheinen schon mit der Vorwarnung an den Nadeln
    if (d.cores && isCoreMission(d.id) && this.cores.calmTaken && TUNING.missions.m7.earlySoarers) this.spawnEarlySoarers();
    this.cores.calmTaken = false;
  }

  /** Angriff der Welle n beginnen (Gruppen nach Zeitplan). */
  startAttack(n: number) {
    const d = this.sim.mission;
    d.wavesDone = Math.max(0, Math.min(this.waves.length - 1, n - 1));
    d.side = null;
    d.phase = 'attack';
    d.timer = missionTimeout(d.id);
    const early = this.earlySoarers;
    this.clearRun();
    const w = this.def(d.wavesDone)!;
    this.pending = this.buildSpawns(w);
    // M9 7.3: Segler, die schon mit der Vorwarnung erschienen sind, kommen nicht ein zweites Mal
    if (early) this.pending = this.pending.filter((p) => p.type !== 'soarer');
    if (this.carrierWave) {
      // M7 8.3: Sturmträger taucht auf (frisch bzw. mit dem Stand des Phase-3-Checkpoints)
      d.timer = 0;
      this.carrierTime = 0;
      this.carrier.begin(d.carrier ?? null, TUNING.missions.m5.hpMul, d.wavesDone + 1, w.hpMul ?? 1, this.sim.voyage.seed);
    }
    if (this.forgeWave) {
      // M9 10.5: Phase 2 – die Esse beginnt mit „Glühen“, Takt 0 (frisch bzw. mit dem Stand des Checkpoints)
      d.timer = 0;
      // QA N2: Kampfzeit läuft ab dem gespeicherten Stand weiter
      this.forgeTime = d.forge?.time ?? 0;
      this.forge.begin(d.forge ?? null, TUNING.missions.m10.hpMul, d.wavesDone + 1, TUNING.missions.m10.escort.hpMul, this.sim.voyage.seed);
      d.forge = this.forge.data();
      d.forge.time = this.forgeTime;
    }
    this.events.push({ kind: 'attack', wave: d.wavesDone + 1 });
    for (const e of this.carrier.events) this.events.push({ kind: 'carrier', e });
    this.carrier.events.length = 0;
    this.flushForge();
  }

  /** Debug startWave(n, opts): springt zur Vorwarnung (bzw. direkt zum Angriff) der Welle n. */
  startWave(n: number, opts: { skipWarning?: boolean; skipCalm?: boolean } = {}) {
    this.paused = false;
    if (opts.skipCalm === false) {
      const d = this.sim.mission;
      d.wavesDone = Math.max(0, Math.min(this.waves.length - 1, n - 1));
      d.phase = 'calm'; d.timer = this.calmTime(d.wavesDone);
      this.clearRun();
      return;
    }
    if (opts.skipWarning) this.startAttack(n); else this.startWarning(n);
  }

  /** Phase setzen (Debug setMissionPhase). */
  setPhase(phase: MissionPhase, timer?: number) {
    const d = this.sim.mission;
    d.side = null;
    if (phase === 'warning') { this.startWarning(d.wavesDone + 1); if (timer !== undefined) d.timer = timer; return; }
    if (phase === 'attack') { this.startAttack(d.wavesDone + 1); if (timer !== undefined) d.timer = timer; return; }
    d.phase = phase;
    this.clearRun();
    if (phase === 'calm') d.timer = timer ?? this.calmTime(d.wavesDone);
    else d.timer = timer ?? 0;
    if (phase === 'won') d.wavesDone = this.waves.length;
  }

  /** M9 8.3: Aschestrom – Richtungen der Wellen relativ zum Kurs (0° = von vorn); sonst 0 */
  dirOffset(): number {
    return isMarkPassage(this.sim.mission.id) && !this.sim.mission.side && this.sim.voyage.trip ? tripHeading(this.sim.voyage) : 0;
  }

  /** Spawn-Liste einer Welle: Gruppen in 220 m aus ihrer Richtung, Höhe 18–45 m, Formation quer zur Anflugrichtung. */
  buildSpawns(w: WaveDef): PendingSpawn[] {
    const W = TUNING.waves, S = TUNING.enemies.swarmer;
    const rng = this.combat.rng;
    const out: PendingSpawn[] = [];
    const off = this.dirOffset();
    w.groups.forEach((g, gi) => {
      const a = (g.dir + off) * DEG;
      const ux = Math.cos(a), uz = Math.sin(a);
      const px = -uz, pz = ux;
      const hc = rng.range(W.spawnMinHeight + W.spawnHeightJitter, W.spawnMaxHeight - W.spawnHeightJitter);
      const yaw = Math.atan2(-uz, -ux);
      const D = g.dist ?? W.spawnDistance;
      const half = (g.swarmers - 1) / 2;
      for (let i = 0; i < g.swarmers; i++) {
        const lat = (i - half) * S.formation;
        out.push({
          t: g.t, type: 'swarmer', x: ux * D + px * lat, y: hc + rng.range(-W.spawnHeightJitter, W.spawnHeightJitter),
          z: uz * D + pz * lat, lateral: lat, yaw, group: gi,
        });
      }
      // M9 7.3: Aschesegler erscheinen von unten – spawnBelow m unter der Inselkante, spawnR m vom Herzstein, gefächert um die Richtung
      const Q = TUNING.enemies.soarer;
      // M9 9.2: die ersten guards Segler der Gruppe sind Wächter – je ein offener Ring mit Platz (guardMax), aufsteigend unter dem Ring
      let gi0 = 0;
      for (let i = 0; i < (g.guards ?? 0) && i < (g.soarers ?? 0); i++) {
        const ring = this.guardRing();
        if (ring < 0) break;
        sealSpot(ring, sealPos);
        const ga = rng.range(0, Math.PI * 2), GQ = Q.guard;
        out.push({ t: g.t, type: 'soarer', x: sealPos.x + Math.cos(ga) * GQ.spawnR, y: this.combat.world.heartBase + sealPos.y - GQ.spawnBelow, z: sealPos.z + Math.sin(ga) * GQ.spawnR, lateral: 0, yaw: ga + Math.PI / 2, group: gi, guard: ring });
        gi0++;
      }
      for (let i = gi0; i < (g.soarers ?? 0); i++) {
        const sa = a + (i - ((g.soarers ?? 1) - 1) / 2) * Q.spawnFan;
        const r = rng.range(Q.spawnR[0], Q.spawnR[1]);
        out.push({ t: g.t, type: 'soarer', x: Math.cos(sa) * r, y: this.combat.world.heartBase - rng.range(Q.spawnBelow[0], Q.spawnBelow[1]), z: Math.sin(sa) * r, lateral: 0, yaw: sa + Math.PI / 2, group: gi });
      }
      // M9 8.2: Krampen-Trauben – je cluster Krampen nebeneinander (spacing m), mehrere Trauben einer Gruppe 4·spacing versetzt
      const K = TUNING.enemies.clamp;
      for (let c = 0; c < (g.clusters ?? 0); c++) {
        const cl = (c - ((g.clusters ?? 1) - 1) / 2) * K.spacing * 4;
        const cy = this.combat.heartTop + K.cruise + rng.range(-1, 1);
        for (let i = 0; i < K.cluster; i++) {
          const lat = cl + (i - (K.cluster - 1) / 2) * K.spacing;
          out.push({ t: g.t, type: 'clamp', x: ux * K.spawnDist + px * lat, y: cy + (i % 2) * 0.6, z: uz * K.spawnDist + pz * lat, lateral: lat - cl, yaw, group: gi });
        }
      }
      // Bomber neben der Schwärmer-Reihe (abwechselnd links/rechts)
      const edge = half * S.formation + S.formation * 2;
      for (let i = 0; i < g.bombers; i++) {
        const lat = g.swarmers > 0
          ? (i % 2 === 0 ? 1 : -1) * (edge + Math.floor(i / 2) * S.formation * 2)
          : (i - (g.bombers - 1) / 2) * S.formation * 2;
        out.push({ t: g.t, type: 'bomber', x: ux * D + px * lat, y: hc, z: uz * D + pz * lat, lateral: lat, yaw, group: gi });
      }
    });
    out.sort((p, q) => p.t - q.t);
    this.guardPlan.fill(0);
    return out;
  }

  /** M9 9.2: geplante Wächter je Ring (nur während buildSpawns) */
  private readonly guardPlan = [0, 0, 0];
  /** Ring für den nächsten Wächter: offen, mit Platz (lebende + geplante < guardMax), der mit den wenigsten; −1 = keiner */
  private guardRing(): number {
    const d = this.sim.mission.seals;
    if (!d || !isSealMission(this.sim.mission.id)) return -1;
    let best = -1, bn = Infinity;
    for (let i = 0; i < SEAL_IDS.length; i++) {
      if (!sealOpen(d, i)) continue;
      const n = this.combat.guardsAt(i) + this.guardPlan[i];
      if (n >= TUNING.missions.m9.guardMax || n >= bn) continue;
      bn = n; best = i;
    }
    if (best >= 0) this.guardPlan[best]++;
    return best;
  }

  // ----- M9 9.2: Siegel -----
  /** Siegel der laufenden Mission 9 (oder null) */
  get sealData(): SealData | null { const d = this.sim.mission; return d.seals && isSealMission(d.id) ? d.seals : null; }
  /** Ringmitte i in Welt-Koordinaten; false = Siegel zu (SealHook für die Wächter) */
  readonly sealHook: SealHook = {
    ring: (i, o) => {
      const d = this.sealData;
      if (!d || !sealOpen(d, i) || this.sim.mission.phase === 'won') return false;
      sealSpot(i, o); o.y += this.combat.world.heartBase;
      return true;
    },
  };
  /** Wächter im Ring i? (waagrecht ≤ ringR + guardBlock, senkrecht ≤ guardBlock + Q.guard.bob) */
  guardInRing(i: number): boolean {
    const M = TUNING.missions.m9, R = M.ringR + M.guardBlock, base = this.combat.world.heartBase;
    sealSpot(i, sealPos);
    for (const e of this.combat.enemies) {
      if (!e.alive || e.type !== 'soarer' || e.guard !== i) continue;
      if ((e.x - sealPos.x) ** 2 + (e.z - sealPos.z) ** 2 <= R * R && Math.abs(e.y - base - sealPos.y) <= M.guardBlock + TUNING.enemies.soarer.guard.bob) return true;
    }
    return false;
  }
  /**
   * Gleiter-Strecke dieses Schritts (Welt) prüfen: von unten durch einen offenen Ring ⇒ Siegel zu (außer ein Wächter sitzt im Ring);
   * von oben ⇒ 'sealWrong'. Gibt das geschlossene Siegel zurück (−1 = keins).
   */
  gliderPass(px: number, py: number, pz: number, x: number, y: number, z: number, vy: number): number {
    const d = this.sealData;
    if (!d || this.phase === 'won' || this.phase === 'lost') return -1;
    const base = this.combat.world.heartBase;
    for (let i = 0; i < SEAL_IDS.length; i++) {
      if (!sealOpen(d, i)) continue;
      const r = ringCross(i, px, py - base, pz, x, y - base, z, vy);
      if (r === 'wrong') this.events.push({ kind: 'sealWrong', seal: SEAL_IDS[i] });
      else if (r === 'pass') {
        if (this.guardInRing(i)) { this.events.push({ kind: 'sealBlocked', seal: SEAL_IDS[i] }); continue; }
        this.closeSeal(i);
        return i;
      }
    }
    return -1;
  }
  /** Siegel i schließen (Durchflug, Debug closeSeal). Alle zu ⇒ Schlusswelle nach der laufenden Welle (in der Ruhe nach finalDelay s). */
  closeSeal(i: number): boolean {
    const d = this.sealData;
    if (!d || i < 0 || i >= SEAL_IDS.length || !sealOpen(d, i) || this.phase === 'won' || this.phase === 'lost') return false;
    d[SEAL_IDS[i]] = true;
    this.combat.releaseGuards(i, true);
    const n = sealsClosed(d);
    this.events.push({ kind: 'seal', seal: SEAL_IDS[i], closed: n });
    if (n >= SEAL_IDS.length && !d.final) {
      d.finalDue = true;
      this.events.push({ kind: 'sealsAll' });
      if (this.sim.mission.phase === 'calm') this.sim.mission.timer = Math.min(this.sim.mission.timer, TUNING.missions.m9.finalDelay);
    }
    return true;
  }

  /**
   * M9 7.3: Segler der nächsten Welle erscheinen schon mit der Vorwarnung an den Nadeln (in der Ruhe wurde ein Kern geborgen): je Segler
   * über der Ankerinsel der Nadeln, knapp über ihrer Oberkante, gleich in den Nadelsäulen.
   */
  private spawnEarlySoarers() {
    const d = this.sim.mission, w = this.def(d.wavesDone);
    if (!w) return;
    let n = 0;
    for (const g of w.groups) n += g.soarers ?? 0;
    if (n === 0) return;
    const rng = this.combat.rng, A = nodeDef(CORE_NODE).anchor!, base = this.combat.world.heartBase, Q = TUNING.enemies.soarer;
    const wave = d.wavesDone + 1;
    for (let i = 0; i < n; i++) {
      this.cores.pos(i % this.cores.list.length, corePos);
      const sx = this.cores.list[i % this.cores.list.length].sx, sz = this.cores.list[i % this.cores.list.length].sz;
      const a = rng.range(0, Math.PI * 2), r = rng.range(Q.needleR[0], Q.needleR[1]);
      const id = this.combat.spawn('soarer', sx + Math.cos(a) * r, base + A.yOffset + rng.range(Q.earlyAbove[0], Q.earlyAbove[1]), sz + Math.sin(a) * r, { wave, yaw: a + Math.PI / 2, hpMul: w.hpMul });
      if (id >= 0) this.events.push({ kind: 'spawn', wave, type: 'soarer', id, group: -1 });
    }
    this.earlySoarers = true;
  }

  /**
   * V8 (Lead-Entscheidung): ein in der Ruhe nachgewachsener Kern lockt ripeSoarers Segler, die an der Nadel aus dem Glutdunst kommen
   * (ripeSoarerDepth m unter der Plateau-Oberkante der Ankerinsel, um die Nadel verteilt) – Wettlauf: die Steigzeit ist der Vorsprung.
   */
  private spawnRipeSoarers(core: number) {
    const M = TUNING.missions.m7, d = this.sim.mission, Q = TUNING.enemies.soarer;
    if (M.ripeSoarers <= 0) return;
    const w = this.def(Math.min(this.waves.length - 1, d.wavesDone));
    const c = this.cores.list[core], rng = this.combat.rng, top = this.combat.world.heartBase + nodeDef(CORE_NODE).anchor!.yOffset;
    const wave = d.wavesDone + 1;
    for (let i = 0; i < M.ripeSoarers; i++) {
      const a = rng.range(0, Math.PI * 2), r = rng.range(Q.needleR[0], Q.needleR[1]);
      const id = this.combat.spawn('soarer', c.sx + Math.cos(a) * r, top - M.ripeSoarerDepth - rng.range(0, Q.ripeJitter), c.sz + Math.sin(a) * r, { wave, yaw: a + Math.PI / 2, hpMul: w?.hpMul });
      if (id >= 0) this.events.push({ kind: 'spawn', wave, type: 'soarer', id, group: -1 });
    }
  }

  /**
   * Herzstein auf 0 → Niederlage (auch bei angehaltener Mission) – nur in warning/attack; in calm/won kann er nicht
   * zerbrechen (Schaden dort auf minHpOutsideWave begrenzt). force (Debug): in jeder Phase.
   */
  checkLoss(force = false): boolean {
    const d = this.sim.mission;
    if (this.sim.heartHp > 0 || d.phase === 'lost') return false;
    if (!force && d.phase !== 'warning' && d.phase !== 'attack') return false;
    const wave = d.phase === 'warning' || d.phase === 'attack' ? d.wavesDone + 1 : Math.min(this.waves.length, d.wavesDone + 1);
    d.phase = 'lost';
    d.timer = 0;
    this.clearRun();
    this.events.push({ kind: 'lost', wave });
    return true;
  }

  /** Abschuss/Entkommen zählen (vom Aufrufer aus den Kampf-Ereignissen); ab der Niederlage eingefroren. */
  /** Abschuss/Entkommen zählen (Missions-Statistik). wave: Welle des Gegners – Räuber des Hinterhalts zählen nie (8.1). */
  countKill(wave = 0) { if (this.phase !== 'lost' && !this.sim.mission.side && wave !== TUNING.travel.ambush.wave) this.sim.mission.stats.kills++; }
  countEscaped(n = 1, wave = 0) { if (this.phase !== 'lost' && !this.sim.mission.side && wave !== TUNING.travel.ambush.wave) this.sim.mission.stats.escaped += n; }

  step(h: number) {
    // M9 7.3: Stand geladen (neues cores-Objekt) ⇒ Laufzeit der Kerne neu aufsetzen
    if ((this.sim.mission.cores ?? null) !== this.coresRef) { this.coresRef = this.sim.mission.cores ?? null; this.syncCores(); }
    const cd = this.coreData;
    this.combat.cores = cd ? this.cores : null;
    if (cd && this.sim.mission.phase !== 'lost') {
      this.placeCores();
      for (const e of this.combat.enemies) if (e.alive && e.type === 'soarer' && e.core >= 0 && this.cores.list[e.core].by === e.id) this.cores.follow(e.core, e.x, e.y, e.z);
      if (this.sim.mission.phase !== 'won') this.cores.step(h, cd);
      this.flushCores();
    }
    this.combat.seals = this.sealData ? this.sealHook : null;
    if (this.sim.mission.side) { this.stepSide(h); return; }
    if (this.checkLoss()) return;
    const d = this.sim.mission;
    if (d.phase !== 'lost' && d.phase !== 'won') d.stats.time += h;
    if (this.paused) return;
    if (d.lantern) this.updateEnergyHint();
    const pass = d.passage && isPassageMission(d.id) ? d.passage : null;
    // Fahrzeit läuft nur unterwegs (Stand „angelegt an D“ aus missionStart wartet auf das Ablegen)
    if (pass && d.phase !== 'won' && this.sim.voyage.trip) {
      pass.time += h;
      // Leitentscheidung „Verfolger holen auf“: vor dem Tor wächst die Torwache mit der Fahrzeit (Rückmeldung je Stufe)
      if (this.sim.voyage.trip.gate === 0 && !isMarkPassage(d.id)) {
        const n = gateGrowth(pass.time);
        if (n > gateGrowth(pass.time - h)) this.events.push({ kind: 'gateGrow', grown: n, size: gateSize(n) });
      }
    }
    switch (d.phase) {
      case 'calm':
        if (pass) { this.stepPassageCalm(pass); break; }
        d.timer -= h;
        if (d.timer <= 1e-9) this.startWarning(d.wavesDone + 1);
        break;
      case 'warning':
        d.timer -= h;
        if (d.timer <= 1e-9) this.startAttack(d.wavesDone + 1);
        break;
      case 'attack': {
        this.attackTime += h;
        if (this.carrierWave) { this.stepCarrierWave(h); break; }
        if (this.forgeWave) { this.stepForgeWave(h); break; }
        const tmo = missionTimeout(d.id);
        d.timer = Math.max(0, tmo - this.attackTime);
        const wave = d.wavesDone + 1;
        const hpMul = this.def(d.wavesDone)?.hpMul;
        // fällige Gruppen erscheinen; ist kein Platz (maxEnemies), warten sie
        while (this.pending.length > 0 && this.pending[0].t <= this.attackTime + 1e-9) {
          const p = this.pending[0];
          // M9 9.2: Wächter gehören zu keiner Welle (bleiben an ihrem Ring); ist ihr Siegel inzwischen zu, kommen sie als gewöhnliche Segler
          const g = p.guard !== undefined && p.guard >= 0 && d.seals && sealOpen(d.seals, p.guard) ? p.guard : -1;
          const id = this.combat.spawn(p.type, p.x, p.y, p.z, { wave: g >= 0 ? 0 : wave, lateral: p.lateral, yaw: p.yaw, hpMul, guard: g });
          if (id < 0) break;
          this.pending.shift();
          this.events.push({ kind: 'spawn', wave, type: p.type, id, group: p.group });
        }
        if (pass && isMarkPassage(d.id) && !this.sim.voyage.trip) {
          // M9 8.3: Ankunft an M – die laufende Welle endet (Übrige drehen ab, ausstehende Gruppen entfallen), dann Sieg
          this.countEscaped(this.combat.allLeave());
          this.pending = [];
          this.endWave(false);
        } else if (this.attackTime >= tmo - 1e-9) {
          // Timeout: Übrige drehen ab und gelten als entkommen; ausstehende Gruppen entfallen
          const n = this.combat.allLeave();
          this.countEscaped(n);
          this.pending = [];
          this.endWave(true);
        } else if (this.pending.length === 0 && this.combat.projectiles(wave) === 0 && (this.combat.count(wave, false) === 0 || (d.passage && isPassageMission(d.id) && this.allLeaving(wave)))) {
          // Ende erst, wenn auch Bomben und Bolzen der Welle eingeschlagen bzw. verfallen sind (sonst Niederlage in calm möglich)
          // M5 25: Passage – drehen alle Übrigen schon ab (Bomben abgeworfen), ist die Welle vorbei; sie zählen als entkommen
          if (this.combat.count(wave, false) > 0) this.countEscaped(this.combat.allLeave());
          this.endWave(false);
        }
        break;
      }
      default: break;
    }
  }

  /**
   * M5 9.2: Ruhe-Stück der Passage. Vorwarnung der nächsten Welle nach Fahrzeit (passageWarnAt); hält die Insel am Tor, entfallen
   * alle noch nicht begonnenen Wellen und die Torwelle beginnt. Nach der Torwelle: Sieg, sobald die Insel angelegt hat (Fahrt vorbei).
   */
  private stepPassageCalm(pass: NonNullable<MissionData['passage']>) {
    if (isMarkPassage(this.sim.mission.id)) { this.stepMarkCalm(pass); return; }
    const d = this.sim.mission;
    const total = this.waves.length, gateIdx = total - 1;
    const tr = this.sim.voyage.trip;
    if (d.wavesDone >= total) {
      d.timer = 0;
      if (!tr) this.win();
      return;
    }
    if (tr && tr.gate === 1) {
      const skipped: number[] = [];
      for (let i = d.wavesDone; i < gateIdx; i++) skipped.push(i + 1);
      if (skipped.length) pass.skipped.push(...skipped);
      // Leitentscheidung „Verfolger holen auf“: die Torwache steht mit der Fahrzeit am Tor fest (Checkpoint trägt sie)
      pass.gateT = pass.time;
      this.events.push({ kind: 'gate', skipped, grown: gateGrowth(pass.time), size: gateSize(gateGrowth(pass.time)) });
      this.startWarning(total);
      return;
    }
    if (d.wavesDone >= gateIdx) { d.timer = 0; return; }
    d.timer = passageWarnAt(d.wavesDone, pass.lastEnd) - pass.time;
    if (d.timer <= 1e-9) this.startWarning(d.wavesDone + 1);
  }

  /**
   * M9 8.3: Ruhe-Stück des Aschestroms – nächste Welle, sobald die Insel ihre Streckenmarke erreicht hat und minGap s seit dem Ende der
   * vorigen vergangen sind. Ab gateAt entfallen alle noch nicht begonnenen Wellen; Ankunft an M ⇒ Sieg.
   */
  private stepMarkCalm(pass: NonNullable<MissionData['passage']>) {
    const d = this.sim.mission, M = TUNING.missions.m8, total = this.waves.length;
    const tr = this.sim.voyage.trip;
    if (!tr) {
      if (this.sim.voyage.node === passageTarget(d.id)) this.win();
      d.timer = 0;
      return;
    }
    if (d.wavesDone >= total) { d.timer = 0; return; }
    if (tr.dist >= M.gateAt - 1e-9) {
      const skipped: number[] = [];
      for (let i = d.wavesDone; i < total; i++) skipped.push(i + 1);
      pass.skipped.push(...skipped);
      d.wavesDone = total;
      d.timer = 0;
      this.events.push({ kind: 'gate', skipped, grown: 0, size: 0 });
      return;
    }
    const at = M.list[d.wavesDone].at ?? 0;
    const gap = pass.lastEnd >= 0 ? pass.lastEnd + M.minGap - pass.time : 0;
    // Anzeige: Sekunden bis zur Marke (mit der momentanen Fahrt, mindestens Grundfahrt) bzw. bis zum Ende der Pause
    const v = Math.max(TUNING.travel.drive.drift.speed, tr.speed);
    d.timer = Math.max(gap, (at - tr.dist) / v, 0);
    if (tr.dist >= at - 1e-9 && gap <= 1e-9) this.startWarning(d.wavesDone + 1);
  }

  /**
   * M7 8.3: Angriff der Sturmträger-Welle – ohne Zeitgrenze. Begleitung erscheint nach Plan, der Sturmträger fliegt; Phase 3
   * speichert seinen Stand (Checkpoint). Nach dem Absturz drehen übrige Räuber ab; die Welle endet, wenn der Sturmträger in den
   * Wolken verschwunden ist und keine Bomben/Bolzen mehr fliegen.
   */
  private stepCarrierWave(h: number) {
    if (this.carrier.alive) this.carrierTime += h;
    const d = this.sim.mission, wave = d.wavesDone + 1, c = this.carrier;
    const hpMul = this.def(d.wavesDone)?.hpMul;
    while (this.pending.length > 0 && this.pending[0].t <= this.attackTime + 1e-9) {
      const p = this.pending[0];
      const id = this.combat.spawn(p.type, p.x, p.y, p.z, { wave, lateral: p.lateral, yaw: p.yaw, hpMul });
      if (id < 0) break;
      this.pending.shift();
      this.events.push({ kind: 'spawn', wave, type: p.type, id, group: p.group });
    }
    c.step(h);
    for (const e of c.events) {
      if (e.kind === 'carrierPhase') d.carrier = c.data();
      else if (e.kind === 'carrierDown') { this.pending = []; this.countEscaped(this.combat.allLeave()); }
      this.events.push({ kind: 'carrier', e });
    }
    c.events.length = 0;
    d.timer = 0;
    if (c.state === 'gone' && this.pending.length === 0 && this.combat.projectiles(wave) === 0 && (this.combat.count(wave, false) === 0 || this.allLeaving(wave))) {
      if (this.combat.count(wave, false) > 0) this.countEscaped(this.combat.allLeave());
      this.endWave(false);
    }
  }

  /**
   * M9 10.5: Angriff der Esse-Welle – ohne Zeitgrenze. Die Esse atmet, wirft Schlacke, setzt Segler aus und meldet je Zyklus ihre
   * Begleitung (Schwärmer, Bomber, Krampen-Traube), die hier in den Spawn-Plan geht. Nach dem Erkalten drehen übrige Räuber ab; die Welle
   * endet, wenn die Esse versunken ist und keine Bomben/Bolzen/Schlacke mehr fliegen.
   */
  private stepForgeWave(h: number) {
    const d = this.sim.mission, wave = d.wavesDone + 1, f = this.forge;
    if (f.alive) this.forgeTime += h;
    this.spawnDue(wave, TUNING.missions.m10.escort.hpMul);
    f.step(h);
    this.flushForge();
    d.timer = 0;
    if (f.state === 'gone' && this.pending.length === 0 && this.combat.projectiles(wave) === 0 && (this.combat.count(wave, false) === 0 || this.allLeaving(wave))) {
      if (this.combat.count(wave, false) > 0) this.countEscaped(this.combat.allLeave());
      this.endWave(false);
    }
  }
  /** fällige Spawns der laufenden Welle (Begleitung) */
  private spawnDue(wave: number, hpMul?: number) {
    while (this.pending.length > 0 && this.pending[0].t <= this.attackTime + 1e-9) {
      const p = this.pending[0];
      const id = this.combat.spawn(p.type, p.x, p.y, p.z, { wave, lateral: p.lateral, yaw: p.yaw, hpMul: p.type === 'clamp' && this.forge.phase === 3 ? TUNING.missions.m10.p3.clampHp : hpMul });
      if (id < 0) break;
      this.pending.shift();
      this.events.push({ kind: 'spawn', wave, type: p.type, id, group: p.group });
    }
  }
  /** Ereignisse der Esse übernehmen: Begleitung in den Spawn-Plan, Stand bei Balg/Phase/Atem/Ermüdung nach sim.mission.forge */
  private flushForge() {
    const f = this.forge, d = this.sim.mission;
    for (const e of f.events) {
      if (e.kind === 'escort') {
        const E = TUNING.missions.m10.escort;
        const w: WaveDef = { groups: [{ t: 0, dir: e.dir, swarmers: e.swarmers, bombers: e.bombers, clusters: e.clusters, dist: E.dist }], rewards: [] };
        const add = this.buildSpawns(w);
        for (const p of add) { p.t += this.attackTime; this.pending.push(p); }
        this.pending.sort((p, q) => p.t - q.t);
      } else if (e.kind === 'forgeDown') { this.pending = []; this.countEscaped(this.combat.allLeave()); }
      if (e.kind === 'bellowsDown' || e.kind === 'forgePhase' || e.kind === 'breathe' || e.kind === 'tire') { d.forge = f.data(); d.forge.time = this.forgeTime; }
      this.events.push({ kind: 'forge', e });
    }
    f.events.length = 0;
  }

  /** Alle lebenden, noch nicht gezählten Räuber der Welle fliegen ab (state 'leave') */
  private allLeaving(wave: number): boolean {
    for (const e of this.combat.enemies) if (e.alive && e.wave === wave && !e.countedOut && e.state !== 'leave') return false;
    return true;
  }

  private win() {
    const d = this.sim.mission;
    const replay = !!d.replay && d.phase !== 'won';
    if (isMarkPassage(d.id) && d.phase !== 'won' && !replay) {
      // M9 8: Siegesbelohnung, dazu ein Steigschlot, falls keiner im Besitz ist (gebaut, Gürtel, Truhe); Krampen fallen ab
      const M = TUNING.missions.m8;
      for (const r of M.victoryRewards) applyReward(this.sim, r, d.wavesDone);
      if (!this.sim.ownsType('vent')) applyReward(this.sim, { kind: 'relic', key: M.ventRelic }, d.wavesDone);
    }
    // Krampen fallen mit dem Sieg ab (M8 Ankunft; Korrekturrunde 4c: auch M9/M10)
    if (d.phase !== 'won') this.combat.releaseClamps('end');
    // M9 9.2: Die Glut weicht – Wächter drehen ab
    if (isSealMission(d.id)) this.combat.releaseGuards(-1, true);
    d.phase = 'won'; d.timer = 0; d.carrier = null; d.forge = null; d.replay = null;
    if (!this.sim.missionsWon.includes(d.id)) this.sim.missionsWon.push(d.id);
    // M9 11 (Korrekturrunde): Wiederholung – kleine feste Energie-Belohnung statt der Missionsbelohnungen
    if (replay) this.events.push({ kind: 'won', replayE: this.sim.credit(TUNING.campaign.chapter2.replayReward) });
    else this.events.push({ kind: 'won' });
  }

  /** Nebenwelle (8.1/8.2): eigene Zeiten, keine Niederlage (Plünderung), keine Statistik. */
  private stepSide(h: number) {
    const d = this.sim.mission;
    if (this.checkPlunder()) return;
    if (d.phase === 'warning') {
      d.timer -= h;
      if (d.timer <= 1e-9) this.startSideAttack();
      return;
    }
    if (d.phase !== 'attack') return;
    const A = TUNING.travel.ambush, wave = A.wave;
    this.attackTime += h;
    d.timer = Math.max(0, A.attackTimeout - this.attackTime);
    while (this.pending.length > 0 && this.pending[0].t <= this.attackTime + 1e-9) {
      const p = this.pending[0];
      // Review R1: Härte nach Streckenfortschritt (side.hpMul) – wie Bedrohungsanzeige und Checkpoint
      const id = this.combat.spawn(p.type, p.x, p.y, p.z, { wave, lateral: p.lateral, yaw: p.yaw, hpMul: d.side?.hpMul ?? A.hpMul });
      if (id < 0) break;
      this.pending.shift();
      this.events.push({ kind: 'spawn', wave, type: p.type, id, group: p.group });
    }
    if (this.attackTime >= A.attackTimeout - 1e-9) {
      this.combat.allLeave();
      this.pending = [];
      this.endSide('timeout');
    } else if (this.pending.length === 0 && this.combat.count(wave, false) === 0 && this.combat.projectiles(wave) === 0) {
      this.endSide('won');
    }
  }

  private endWave(timeout: boolean) {
    const d = this.sim.mission;
    const wave = d.wavesDone + 1;
    let rewards = this.def(d.wavesDone)!.rewards;
    // M9 9.2: Schwingenhalle als Belohnung nur, wenn keine im Besitz ist – sonst ein Glut-Schlot
    if (isSealMission(d.id)) { const M = TUNING.missions.m9; if (rewards.some((r) => r.kind === 'relic' && r.key === M.hangarRelic) && this.sim.ownsType('hangar')) rewards = rewards.map((r) => (r.kind === 'relic' && r.key === M.hangarRelic ? { kind: 'relic' as const, key: M.hangarFallback } : r)); }
    // M9 11 (Korrekturrunde): Wiederholung – keine Wellenbelohnungen erneut
    if (d.replay) rewards = [];
    const learned: KniffId[] = [];
    for (const r of rewards) if (applyReward(this.sim, r, wave) > 0 && r.kind === 'kniff') learned.push(r.id);
    d.wavesDone = wave;
    this.clearRun();
    this.events.push({ kind: 'waveEnd', wave, rewards, timeout, learned });
    const L = isLanternMission(d.id) ? d.lantern : null;
    if (L) {
      // M7 7.3: Schlusswelle überstanden ⇒ Sieg; sonst Selbst-Funke, Ruhe (Laterne voll ⇒ finalDelay s, dann Schlusswelle)
      if (L.final) { this.win(); return; }
      this.addSpark(-1, true);
      d.phase = 'calm';
      d.timer = L.finalDue ? TUNING.missions.m4.finalDelay : this.calmTime(d.wavesDone);
      return;
    }
    const SD = isSealMission(d.id) ? d.seals : null;
    if (SD) {
      // M9 9.2: Schlusswelle überstanden ⇒ Sieg; sonst Ruhe. Nach der letzten Welle der Liste kehrt sie wieder (Härte + repeatHpStep)
      if (SD.final) { this.win(); return; }
      const M = TUNING.missions.m9;
      if (d.wavesDone >= M.list.length) { d.wavesDone = M.list.length - 1; if (!SD.finalDue) SD.repeats++; }
      d.phase = 'calm';
      d.timer = SD.finalDue ? M.finalDelay : this.calmTime(d.wavesDone);
      return;
    }
    const C = isCoreMission(d.id) ? d.cores : null;
    if (C) {
      // M9 7.3: Schlusswelle überstanden ⇒ Sieg; sonst Ruhe (alle Kerne beisammen ⇒ finalDelay s, dann Schlusswelle)
      if (C.final) { this.win(); return; }
      // ohne drei Kerne nach maxWaves: die letzte Wiederholung kehrt wieder (Index bleibt vor der Schlusswelle der Liste)
      d.wavesDone = Math.min(d.wavesDone, TUNING.missions.m7.maxWaves - 1);
      d.phase = 'calm';
      d.timer = C.finalDue ? TUNING.missions.m7.finalDelay : this.calmTime(d.wavesDone);
      // V8: Kerne dieser Welle wachsen in der Ruhe nach (ripeDelay s)
      if (!C.finalDue) this.cores.ripen(wave);
      return;
    }
    const pass = d.passage && isPassageMission(d.id) ? d.passage : null;
    if (pass) {
      // M5 9.2: Passage – Ruhe-Stück bis zur nächsten Welle (nach Fahrzeit); nach der Torwelle fährt die Insel die letzten Meter
      pass.lastEnd = pass.time;
      d.phase = 'calm'; d.timer = 0;
      // M9 8.3: Aschestrom – Ankunft während der Welle ⇒ Sieg; sonst Ruhe bis zur nächsten Marke (stepMarkCalm)
      if (isMarkPassage(d.id)) { if (!this.sim.voyage.trip && this.sim.voyage.node === passageTarget(d.id)) this.win(); }
      else if (d.wavesDone >= this.waves.length) this.sim.voyage.passGate();
      else d.timer = passageWarnAt(d.wavesDone, pass.lastEnd) - pass.time;
    } else if (d.wavesDone >= this.waves.length) {
      this.win();
    } else {
      d.phase = 'calm'; d.timer = this.calmTime(d.wavesDone);
    }
  }
}

/**
 * Belohnung einer Welle (M3 4.2, M4 8.1): Energie (gedeckelt), Relikt als abgelegtes Relikt neben dem Herzstein (je Welle eigener
 * Winkel, mehrere Relikte einer Welle versetzt, sofort aufsammelbar), Kniff (sofort gelernt). `reserve` (M3) gibt es nur noch für
 * alte Daten: lernt den Kniff Uhrfeder.
 */
export function applyReward(sim: BaseSim, r: WaveReward, wave: number): number {
  if (r.kind === 'energy') sim.credit(r.amount);
  else if (r.kind === 'reserve') return sim.learnKniff('reserve', 1, 'wave');
  else if (r.kind === 'kniff') return sim.learnKniff(r.id, 1, 'wave');
  else if (parseRelicKey(r.key)) {
    const M = TUNING.mission;
    // zweites Relikt derselben Welle (W5: Pylon + Truhenhaus) um einen halben Winkelschritt versetzt
    let k = 0;
    for (const d of sim.dropped) if (d.reward && d.rewardWave === wave) k++;
    const base = wave === TUNING.travel.ambush.wave ? TUNING.travel.ambush.rewardAngleDeg : wave * M.rewardAngleStepDeg + M.rewardAngleOffsetDeg;
    const a = (base + k * M.rewardAngleStepDeg * 0.5) * DEG;
    const R = M.rewardDistance;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    // Boden voll (save.maxDropped): das älteste normale abgelegte Relikt weicht, die Belohnung geht nie verloren
    sim.pushDropped({ key: r.key as RelicKey, x, y: sim.groundAt(x, z) + TUNING.relics.floatHeight, z, age: TUNING.belt.dropPickupDelay, left: true, reward: true, rewardWave: wave });
  }
  return 0;
}
