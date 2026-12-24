import { TUNING, type KniffId, type MissionId } from '../config/tuning';
import { BaseSim, freshChapter2, freshMission, type Chapter2Data, type CrystalReturn, type LanternData, type MissionData, type SideWave, type SocketSim } from './base';
import { CARRIER_WAVE, FORGE_WAVE, isForgeMission, freshLantern, isCarrierMission, isCoreMission, isLanternMission, isMissionId, isPassageMission, missionCalm, missionWarning, missionWaves } from './mission';
import { freshCores, type CoreData } from './cores';
import { freshSeals, isSealMission, SEAL_IDS, SEAL_NODE, sealsClosed, type SealData } from './seals';
import { CARRIER_PARTS, freshCarrierData, partMax, type CarrierData } from './carrier';
import { BELLOWS, FORGE_NODE, FORGE_PARTS, forgePartMax, forgeRiseMax, freshForgeData, type ForgeData } from './forge';
import { buildingStats, isBuildingType, isVariant, parseRelicKey, rodMaxCharges, type RelicKey } from './types';
import { emberPlan, migrateVoyage, stormPlan, type VoyageSave } from './voyage';

/** Spielstand (M2 Spezifikation 9, M3 10, M4 12, M5 11), Format-Version 5. */
export interface SaveSocket {
  id: number;
  state: SocketSim['state'];
  type?: string; variant?: string;
  progress?: number; drawn?: number; hp?: number; on?: boolean; free?: boolean; repairing?: boolean;
  /** Korrekturrunde 4c: festgekrallte Krampen (nur fertige Gebäude, ganzzahlig, zusammen höchstens enemies.clamp.maxAttached) */
  clamps?: number;
  /** M3: Schaden an einer Baustelle */
  siteDamage?: number;
  /** M3.1: Reparatur ist ein automatischer Auftrag */
  repairAuto?: boolean;
  /** M7 5.3: Ladungen eines Blitzfängers */
  charges?: number;
  /** M9 15.1: Klappe des Steigschlots (fehlt ⇒ offen) */
  open?: boolean;
}
export interface SaveData {
  version: number;
  savedAt: number;
  time: number;
  energy: number;
  belt: ({ key: string; n: number } | null)[];
  beltSelected: number;
  /** Fortschritt: Platzzahl und Stapellimit des Gürtels */
  beltSlots?: number;
  beltStack?: number;
  /** Fortschritt: Zeitreserve-Kapazität (s) und Aufladerate (s/s) */
  timeReserve?: { max: number; regenPerSec: number };
  dropped: { key: string; x: number; y: number; z: number; reward?: boolean }[];
  collected: string[];
  crystalReturns: CrystalReturn[];
  sockets: SaveSocket[];
  /** M3: Missionsstand (gespeichert nur in calm/won; im Checkpoint warning) */
  mission?: { id: string; wavesDone: number; phase: string; calmLeft: number; heartHp: number; heartRepairing?: boolean; stats: MissionData['stats']; side?: SideWave; passage?: NonNullable<MissionData['passage']>; lantern?: LanternData; carrier?: CarrierData; cores?: CoreData; seals?: SealData; forge?: ForgeData };
  /** M3: Turm-Automatik je Sockel */
  turretAuto?: Record<string, boolean>;
  /** M3: Gleiter (steht nach dem Laden am Steg oder wird nachgebaut) */
  glider?: { state: string; hp: number; rebuildLeft: number; held?: boolean };
  /** M3.1: Vorrang-Stellung (ungültig/fehlend → Abwehr) */
  priority?: string;
  /** M3: Wellen-Checkpoint – vollständiger Stand vom Beginn der Vorwarnung (ohne eigenen Checkpoint) */
  checkpoint?: SaveData | null;
  /** M4: Kniffe, Werkbank-Auftrag, Funde */
  progress?: { learned: Record<string, number>; done: Record<string, number>; job: { id: string; level: number; progress: number; drawn: number; held: boolean } | null; found: string[] };
  /** M4: Truhenhaus-Fächer (genau 8) */
  vault?: ({ key: string; n: number } | null)[];
  /** M4: laufende Mission, gewonnene Missionen, Missions-Startstand (ohne missionStart/checkpoint) */
  missionId?: string;
  missionsWon?: string[];
  missionStart?: SaveData | null;
  /** M5: Reise (Wegpunkt, Plan, Fahrt) */
  voyage?: VoyageSave;
  /** M7 9/13: Kampagnenstand (Epilog ab Stufe 4) */
  campaign?: CampaignSave;
}
/** M7 13.1 */
export interface CampaignSave {
  done: boolean; doneAt: number;
  /** Epilog-Tafel gesehen (fehlt in älteren v6-Ständen: bei done wird der Epilog nachgeholt) */
  epilogSeen: boolean;
  stats: { kills: number; relics: number };
  /** M9 15.1 (v7): Kapitel 2 */
  chapter2?: Chapter2Data;
}

/** Stand ohne Checkpoint (für den Checkpoint selbst). */
export function snapshot(sim: BaseSim, savedAt: number): SaveData {
  const m = sim.mission;
  const turretAuto: Record<string, boolean> = {};
  for (const s of sim.sockets) if (s.type === 'turret' || s.type === 'hailTower') turretAuto[String(s.id)] = s.auto;
  return {
    ...serializeBase(sim, savedAt),
    mission: { id: m.id, wavesDone: m.wavesDone, phase: m.phase, calmLeft: m.timer, heartHp: sim.heartHp, heartRepairing: sim.heartRepairing, stats: { ...m.stats }, ...(m.side ? { side: { ...m.side } } : {}), ...(m.passage ? { passage: { time: m.passage.time, lastEnd: m.passage.lastEnd, skipped: [...m.passage.skipped], ...(m.passage.gateT !== undefined ? { gateT: m.passage.gateT } : {}) } } : {}), ...(m.lantern ? { lantern: { ...m.lantern } } : {}), ...(m.carrier ? { carrier: { phase: m.carrier.phase, hp: { ...m.carrier.hp }, hatchDown: m.carrier.hatchDown } } : {}), ...(m.cores ? { cores: { got: [...m.cores.got], regrow: { ...m.cores.regrow }, finalDue: m.cores.finalDue, final: m.cores.final } } : {}), ...(m.seals ? { seals: { ...m.seals } } : {}), ...(m.forge ? { forge: { phase: m.forge.phase, hp: { ...m.forge.hp }, breaths: m.forge.breaths, rise: m.forge.rise, ...(m.forge.time !== undefined ? { time: m.forge.time } : {}) } } : {}), ...(m.replay ? { replay: { to: m.replay.to } } : {}) },
    turretAuto,
    glider: { state: sim.glider.state, hp: sim.glider.hp, rebuildLeft: sim.glider.rebuildLeft, held: !!sim.glider.held },
    priority: sim.priority,
    checkpoint: null,
    missionStart: null,
  };
}

/** Vollständiger Stand inklusive Checkpoint (falls gesetzt). */
export function serialize(sim: BaseSim, savedAt: number): SaveData {
  const d = snapshot(sim, savedAt);
  d.checkpoint = (sim.checkpoint as SaveData | null) ?? null;
  d.missionStart = (sim.missionStart as SaveData | null) ?? null;
  return d;
}

function serializeBase(sim: BaseSim, savedAt: number): SaveData {
  return {
    version: TUNING.save.version,
    savedAt,
    time: sim.time,
    energy: sim.storedNet,
    belt: sim.belt.slots.map((s) => (s ? { key: s.key, n: s.n } : null)),
    beltSelected: sim.belt.selected,
    dropped: sim.dropped.map((d) => (d.reward ? { key: d.key, x: d.x, y: d.y, z: d.z, reward: true } : { key: d.key, x: d.x, y: d.y, z: d.z })),
    collected: [...sim.collected],
    crystalReturns: sim.crystalReturns.map((r) => ({ ...r })),
    sockets: sim.sockets.map((s) => {
      if (s.state === 'empty') return { id: s.id, state: 'empty' as const };
      const o: SaveSocket = { id: s.id, state: s.state, type: s.type!, variant: s.variant! };
      if (s.state === 'building' || s.state === 'demolishing') o.progress = s.progress;
      if (s.state === 'building') o.drawn = s.drawn;
      if (s.state === 'building' && s.siteDamage > 0) o.siteDamage = s.siteDamage;
      if (s.state === 'ready' || s.state === 'demolishing') o.hp = s.hp;
      if (s.type === 'pylon') o.on = s.on;
      if (s.repairing) o.repairing = true;
      if (s.repairing && s.repairAuto) o.repairAuto = true;
      if (s.free) o.free = true;
      if (s.type === 'lightningRod' && s.state === 'ready' && s.charges > 0) o.charges = s.charges;
      if (s.type === 'vent' && s.state === 'ready') o.open = s.open;
      // Korrekturrunde 4c (Review 3): festgekrallte Krampen je Gebäude (Anzahl; Haltepunkte werden beim Laden neu verteilt)
      if (s.state === 'ready' && s.clamps > 0) o.clamps = s.clamps;
      return o;
    }),
    progress: (() => { const p = sim.progress.snapshot(); return { learned: p.learned, done: p.done, job: p.job, found: p.found }; })(),
    vault: sim.vault.snapshot(),
    missionId: sim.mission.id,
    missionsWon: [...sim.missionsWon],
    voyage: sim.voyage.snapshot(),
    campaign: { ...sim.campaign, stats: { ...sim.campaign.stats }, chapter2: { ...sim.campaign.chapter2, stats: { ...sim.campaign.chapter2.stats } } },
  };
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Migration Version 1 → 2 (Spezifikation 9): `inventory` in Schlüsselreihenfolge in die Gürtelplätze,
 * Stapel über dem Start-Stapellimit und überzählige Arten als abgelegte Relikte im Kreis um den Spawnpunkt.
 */
export function migrateV1(raw: Record<string, unknown>, groundAt: (x: number, z: number) => number): Record<string, unknown> | null {
  const inv = raw.inventory;
  if (!inv || typeof inv !== 'object') return null;
  const B = TUNING.belt;
  const belt: ({ key: string; n: number } | null)[] = new Array(B.slotsStart).fill(null);
  const extra: string[] = [];
  let slot = 0;
  for (const [k, v] of Object.entries(inv as Record<string, unknown>)) {
    if (!parseRelicKey(k) || !num(v)) return null;
    // unplausible Mengen kappen (QA F1): v1 kannte kein Stapellimit, deshalb erst bei save.maxDropped
    let n = Math.min(TUNING.save.maxDropped, Math.floor(v));
    if (n <= 0) continue;
    if (slot < B.slotsStart) {
      const take = Math.min(n, B.stackStart);
      belt[slot++] = { key: k, n: take };
      n -= take;
    }
    for (let i = 0; i < n && extra.length < TUNING.save.maxDropped; i++) extra.push(k);
  }
  const P = TUNING.player, R = TUNING.save.migrateDropRadius;
  const dropped = extra.map((key, i) => {
    const a = (i / Math.max(1, extra.length)) * Math.PI * 2;
    const x = P.spawnX + Math.cos(a) * R, z = P.spawnZ + Math.sin(a) * R;
    return { key, x, y: groundAt(x, z) + TUNING.relics.floatHeight, z };
  });
  const sockets = Array.isArray(raw.sockets) ? (raw.sockets as SaveSocket[]).map((s) => {
    if (!s || typeof s !== 'object') return s;
    // v1 kannte Umbau (`next`); entfällt in v2
    const { next: _next, ...rest } = s as SaveSocket & { next?: unknown };
    return rest;
  }) : raw.sockets;
  return { ...raw, version: 2, belt, beltSelected: 0, beltSlots: B.slotsStart, beltStack: B.stackStart, dropped, sockets, inventory: undefined };
}

/** Migration Version 2 → 3 (M3 10): Mission frisch (Welle 0, calm 150 s, Herz voll), alle Türme Automatik, Gleiter am Steg. */
export function migrateV2(raw: Record<string, unknown>): Record<string, unknown> {
  const { mission: _m, turretAuto: _t, glider: _g, checkpoint: _c, ...rest } = raw;
  return { ...rest, version: 3 };
}

/**
 * Migration Version 3 → 4 (M4 12): verdiente Kniffe nachtragen (Wellen von Mission 1 als gelernt; Welle 3 bzw. Reserve ≥ 8 s →
 * Uhrfeder gelernt und ausgebaut; Gürtel aus Debug-Ständen mit > 5 Plätzen bzw. Stapel > 3 → Gürtelöse/Fassung ausgebaut),
 * Sieg → Truhenhaus-Relikt am Herzstein, Mission m1, kein Missions-Startstand. Checkpoint wird mitmigriert.
 */
export function migrateV3(raw: Record<string, unknown>, groundAt: (x: number, z: number) => number = () => 0, nested = false): Record<string, unknown> {
  const learned: Record<KniffId, number> = { beltSlot: 0, stack: 0, reserve: 0, regen: 0, windmill: 0, generator: 0, sail: 0 };
  const done: Record<KniffId, number> = { ...learned };
  const m = (raw.mission && typeof raw.mission === 'object' ? raw.mission : {}) as Record<string, unknown>;
  const won = m.phase === 'won';
  const wavesDone = won ? TUNING.waves.list.length : num(m.wavesDone) ? Math.max(0, Math.min(TUNING.waves.list.length, Math.floor(m.wavesDone))) : 0;
  TUNING.waves.list.slice(0, wavesDone).forEach((w) => {
    for (const r of w.rewards) if (r.kind === 'kniff') learned[r.id] = Math.min(TUNING.progress.kniffe[r.id].levels, learned[r.id] + 1);
  });
  const tr = raw.timeReserve as { max?: unknown } | undefined;
  if (wavesDone >= 3 || (tr && typeof tr === 'object' && num(tr.max) && tr.max >= TUNING.time.reserve.max + TUNING.progress.kniffe.reserve.perLevel)) {
    learned.reserve = Math.max(learned.reserve, 1); done.reserve = Math.max(done.reserve, 1);
  }
  const B = TUNING.belt;
  if (num(raw.beltSlots) && raw.beltSlots > B.slotsStart) {
    const n = Math.min(B.slotsMax, Math.floor(raw.beltSlots)) - B.slotsStart;
    learned.beltSlot = Math.max(learned.beltSlot, n); done.beltSlot = n;
  }
  if (num(raw.beltStack) && raw.beltStack > B.stackStart) {
    let st = 0;
    for (let i = 0; i < B.stackSteps.length; i++) if (B.stackSteps[i] <= raw.beltStack) st = i;
    learned.stack = Math.max(learned.stack, st); done.stack = st;
  }
  let dropped = Array.isArray(raw.dropped) ? [...raw.dropped] : [];
  if (won && !nested) {
    const M = TUNING.mission;
    const a = (TUNING.waves.list.length * M.rewardAngleStepDeg + M.rewardAngleOffsetDeg + M.rewardAngleStepDeg * 0.5) * Math.PI / 180;
    const x = Math.cos(a) * M.rewardDistance, z = Math.sin(a) * M.rewardDistance;
    dropped = [...dropped, { key: 'vault:crystal', x, y: groundAt(x, z) + TUNING.relics.floatHeight, z, reward: true }];
  }
  const cp = raw.checkpoint && typeof raw.checkpoint === 'object' && (raw.checkpoint as Record<string, unknown>).version === 3
    ? migrateV3(raw.checkpoint as Record<string, unknown>, groundAt, true) : null;
  const { beltSlots: _bs, beltStack: _bk, timeReserve: _tr, ...rest } = raw;
  return {
    ...rest, version: 4, dropped, checkpoint: cp,
    progress: { learned, done, job: null, found: [] }, vault: new Array(TUNING.build.buildings.vault.slots).fill(null),
    missionId: 'm1', missionsWon: won ? ['m1'] : [], missionStart: null,
  };
}

/** Neuer Reise-Seed (32 Bit) für die Migration (11.4) */
export const freshVoyageSeed = () => Math.floor(Math.random() * 4294967296) >>> 0;

/**
 * Migration Version 4 → 5 (M5 11.4): Reise aus der Mission (m1 → A, m2 → D), neuer Seed und Plan, Fahrthebel gesperrt, keine
 * Fahrt. Checkpoint und Missions-Startstand werden rekursiv mit demselben Seed migriert. Mooszahn-Relikte bleiben an A (collected
 * unverändert).
 */
export function migrateV4(raw: Record<string, unknown>, seed: number = freshVoyageSeed()): Record<string, unknown> {
  const sub = (v: unknown) => (v && typeof v === 'object' && (v as Record<string, unknown>).version === 4 ? migrateV4(v as Record<string, unknown>, seed) : v);
  return { ...raw, version: 5, voyage: migrateVoyage(raw.missionId, seed), checkpoint: sub(raw.checkpoint) ?? null, missionStart: sub(raw.missionStart) ?? null };
}

/**
 * M7 13.3: Migration v5 → v6 – Sturm-Plan für E-F, F-G, E-G aus dem vorhandenen Seed (eigener Strom, Wolkenmeer unverändert),
 * cargoSeen 0, Kampagne offen; Checkpoint und Missions-Startstand rekursiv. Blatt 2 und die Sturm-Teilstücke schalten sich über
 * missionsWon (m3) frei – das braucht keine eigene Spalte.
 */
export function migrateV5(raw: Record<string, unknown>): Record<string, unknown> {
  const sub = (v: unknown) => (v && typeof v === 'object' && (v as Record<string, unknown>).version === 5 ? migrateV5(v as Record<string, unknown>) : v);
  const vy = raw.voyage && typeof raw.voyage === 'object' ? raw.voyage as Record<string, unknown> : null;
  const seed = vy && num(vy.seed) ? Math.floor(Math.abs(vy.seed)) >>> 0 : null;
  const voyage = vy ? { ...vy, cargoSeen: 0, ...(seed !== null ? { plan: { ...(vy.plan && typeof vy.plan === 'object' ? vy.plan as object : {}), ...stormPlan(seed) } } : {}) } : vy;
  return { ...raw, version: 6, voyage, campaign: freshCampaign(), checkpoint: sub(raw.checkpoint) ?? null, missionStart: sub(raw.missionStart) ?? null };
}
export const freshCampaign = (): CampaignSave & { chapter2: Chapter2Data } => ({ done: false, doneAt: 0, epilogSeen: false, stats: { kills: 0, relics: 0 }, chapter2: freshChapter2() });

/** M9 15.4: Relikt-Arten, die es in v6 nicht gab (in v6-Dateien verworfen) */
const V7_ONLY = (k: unknown) => typeof k === 'string' && (k.startsWith('vent:') || k.startsWith('hangar:'));

/**
 * M9 15.3: Migration v6 → v7 – Glut-Plan für die Glut-Teilstücke aus dem vorhandenen Seed (eigener Strom; Wolkenmeer- und Sturm-Plan
 * unverändert), updraftSeen 0, Kapitel 2 frei mit m5 (Toast einmal: notice), Checkpoint und Missions-Startstand rekursiv.
 * Härtung 15.4: in v6 unbekannte Arten (vent/hangar) aus Gürtel, Truhe, Ablage und Sockeln verworfen.
 */
export function migrateV6(raw: Record<string, unknown>, nested = false): Record<string, unknown> {
  const sub = (v: unknown) => (v && typeof v === 'object' && (v as Record<string, unknown>).version === 6 ? migrateV6(v as Record<string, unknown>, true) : v);
  const vy = raw.voyage && typeof raw.voyage === 'object' ? raw.voyage as Record<string, unknown> : null;
  const seed = vy && num(vy.seed) ? Math.floor(Math.abs(vy.seed)) >>> 0 : null;
  const voyage = vy ? { ...vy, updraftSeen: 0, ...(seed !== null ? { plan: { ...(vy.plan && typeof vy.plan === 'object' ? vy.plan as object : {}), ...emberPlan(seed) } } : {}) } : vy;
  const won = Array.isArray(raw.missionsWon) && raw.missionsWon.includes('m5');
  const camp = raw.campaign && typeof raw.campaign === 'object' ? raw.campaign as Record<string, unknown> : {};
  const chapter2: Chapter2Data = { ...freshChapter2(), unlocked: won, notice: won && !nested };
  const slots = (v: unknown) => Array.isArray(v) ? v.map((q) => (q && typeof q === 'object' && V7_ONLY((q as { key?: unknown }).key) ? null : q)) : v;
  const out: Record<string, unknown> = {
    ...raw, version: 7, voyage, campaign: { ...camp, chapter2 },
    belt: slots(raw.belt), vault: slots(raw.vault),
    dropped: Array.isArray(raw.dropped) ? raw.dropped.filter((q) => !(q && typeof q === 'object' && V7_ONLY((q as { key?: unknown }).key))) : raw.dropped,
    sockets: Array.isArray(raw.sockets) ? raw.sockets.map((q) => (q && typeof q === 'object' && ((q as { type?: unknown }).type === 'vent' || (q as { type?: unknown }).type === 'hangar') ? { id: (q as { id?: unknown }).id, state: 'empty' } : q)) : raw.sockets,
    checkpoint: sub(raw.checkpoint) ?? null, missionStart: sub(raw.missionStart) ?? null,
  };
  return out;
}
/**
 * Lead-Entscheidung M7: Wiederholung ab dem Phase-3-Checkpoint des Sturmträgers mit Herzstein ≥ checkpointHeartFloor (nur anheben).
 * Nach applySave(…, inCheckpoint) aufrufen; true = angehoben.
 */
export function applyCheckpointHeartFloor(sim: BaseSim): boolean {
  // M9 10.5: ebenso Mission 10 ab dem Phase-3-Checkpoint der Esse
  const m5 = isCarrierMission(sim.mission.id) && sim.mission.carrier?.phase === 3, m10 = isForgeMission(sim.mission.id) && sim.mission.forge?.phase === 3;
  if (!m5 && !m10) return false;
  const floor = (m10 ? TUNING.missions.m10.checkpointHeartFloor : TUNING.missions.m5.checkpointHeartFloor) * TUNING.heart.hp;
  if (sim.heartHp >= floor) return false;
  sim.heartHp = floor;
  return true;
}

/** M7 13.4: Kampagne geprüft – done nur mit m5 in missionsWon; Zahlen ≥ 0 und gedeckelt */
export function parseCampaign(raw: unknown, won: readonly string[]): CampaignSave & { chapter2: Chapter2Data } {
  const c = freshCampaign();
  if (!raw || typeof raw !== 'object') return c;
  const r = raw as Record<string, unknown>;
  const st = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>;
  const cap = (v: unknown) => (num(v) ? Math.max(0, Math.min(TUNING.save.maxStat, Math.floor(v))) : 0);
  c.done = r.done === true && won.includes('m5');
  c.doneAt = c.done && num(r.doneAt) ? Math.max(0, r.doneAt) : 0;
  c.epilogSeen = c.done && r.epilogSeen === true;
  c.stats = { kills: cap(st.kills), relics: cap(st.relics) };
  // M9 15.4: Kapitel 2 – unlocked nur mit m5, done nur mit m10 in missionsWon
  const r2 = (r.chapter2 && typeof r.chapter2 === 'object' ? r.chapter2 : {}) as Record<string, unknown>;
  const s2 = (r2.stats && typeof r2.stats === 'object' ? r2.stats : {}) as Record<string, unknown>;
  const ch = c.chapter2;
  ch.unlocked = won.includes('m5');
  ch.done = r2.done === true && won.includes('m10');
  ch.doneAt = ch.done && num(r2.doneAt) ? Math.max(0, r2.doneAt) : 0;
  ch.epilogSeen = ch.done && r2.epilogSeen === true;
  ch.titleSeen = ch.unlocked && r2.titleSeen === true;
  ch.pulseSeen = ch.unlocked && r2.pulseSeen === true;
  ch.notice = ch.unlocked && r2.notice === true;
  const sec = (v: unknown) => (num(v) ? Math.max(0, Math.min(TUNING.save.maxStat, v)) : 0);
  ch.stats = { kills: cap(s2.kills), soarers: cap(s2.soarers), clampsFreed: cap(s2.clampsFreed), playTime: sec(s2.playTime), forgeTime: ch.done ? sec(s2.forgeTime) : 0 };
  return c;
}

/** M5 9.5: Passagen-Zustand prüfen (Fahrzeit ≥ 0, entfallene Wellen nur gültige Nummern ohne Doppelte); fehlt er: frisch */
function parsePassage(raw: unknown, id = 'm3'): NonNullable<MissionData['passage']> {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // M9 8.3: Aschestrom – alle Wellen können entfallen (kein Torwellen-Rest)
  const n = missionWaves(id).length + (id === 'm8' ? 1 : 0);
  const time = num(p.time) ? Math.max(0, Math.min(TUNING.save.maxStat, p.time)) : 0;
  const lastEnd = num(p.lastEnd) && p.lastEnd >= 0 ? Math.min(time, p.lastEnd) : -1;
  const skipped = Array.isArray(p.skipped) ? [...new Set(p.skipped.filter((x): x is number => num(x) && Number.isInteger(x) && x >= 1 && x < n))] : [];
  // Fahrzeit am Tor (Größe der Torwache): nur 0 … time gültig
  const gateT = num(p.gateT) && p.gateT >= 0 ? Math.min(time, p.gateT) : undefined;
  return { time, lastEnd, skipped, ...(gateT !== undefined ? { gateT } : {}) };
}

/**
 * M7 13.4: Laterne (Mission 4) geprüft – Funken ganzzahlig in [0, lanternNeed], Selbst-Funken ≤ Funken; final (Schlusswelle läuft) nur
 * im Checkpoint einer Vorwarnung; finalDue nur bei voller Laterne.
 */
function parseLantern(raw: unknown, warning: boolean): LanternData {
  const L = freshLantern(), need = TUNING.missions.m4.lanternNeed;
  if (!raw || typeof raw !== 'object') return L;
  const r = raw as Record<string, unknown>;
  L.sparks = num(r.sparks) ? Math.max(0, Math.min(need, Math.floor(r.sparks))) : 0;
  L.auto = num(r.auto) ? Math.max(0, Math.min(L.sparks, Math.floor(r.auto))) : 0;
  L.final = warning && r.final === true && L.sparks >= need;
  L.finalDue = !L.final && L.sparks >= need;
  return L;
}

/**
 * M7 13.4: Sturmträger-Stand (Mission 5, nur vor bzw. in der Sturmträger-Welle) geprüft – Phase 2/3, Teil-HP in [0, max], Kiel > 0
 * (sonst wäre die Mission gewonnen); Phase 3 nur unter der Schwelle. Unlesbar ⇒ null (frischer Sturmträger).
 */
function parseCarrier(raw: unknown): CarrierData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const hp = (r.hp && typeof r.hp === 'object' ? r.hp : null) as Record<string, unknown> | null;
  if (!hp) return null;
  const d = freshCarrierData();
  for (const p of CARRIER_PARTS) {
    const v = hp[p], mx = partMax(p);
    if (!num(v)) return null;
    d.hp[p] = Math.max(0, Math.min(mx, v));
  }
  if (d.hp.core <= 0) return null;
  d.phase = r.phase === 3 && d.hp.core < TUNING.missions.m5.phase3At * partMax('core') ? 3 : 2;
  d.hatchDown = num(r.hatchDown) ? Math.max(0, Math.min(TUNING.enemies.carrier.hatchClosed, r.hatchDown)) : 0;
  return d;
}

/**
 * M9 15.1/15.4: Glutesse (Mission 10) geprüft – Teil-HP in [0, max] (fehlende/unlesbare Zahl ⇒ ganzer Stand verworfen), Phase ∈ {2, 3}
 * (3 nur mit allen Bälgen 0, sonst 2), Herd 0 ⇒ verworfen (sonst wäre die Mission gewonnen), breaths ∈ [0, 99], rise ∈ [0, riseMax].
 * Unlesbar ⇒ null (frische Esse).
 */
function parseForge(raw: unknown): ForgeData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const hp = (r.hp && typeof r.hp === 'object' ? r.hp : null) as Record<string, unknown> | null;
  if (!hp) return null;
  const d = freshForgeData();
  for (const p of FORGE_PARTS) {
    const v = hp[p];
    if (!num(v)) return null;
    d.hp[p] = Math.max(0, Math.min(forgePartMax(p), v));
  }
  if (d.hp.core <= 0) return null;
  d.phase = r.phase === 3 && BELLOWS.every((p) => d.hp[p] <= 0) ? 3 : 2;
  d.breaths = num(r.breaths) ? Math.max(0, Math.min(99, Math.floor(r.breaths))) : 0;
  d.rise = num(r.rise) ? Math.max(0, Math.min(forgeRiseMax(), r.rise)) : 0;
  // QA N2: Kampfzeit (s) – gedeckelt wie andere Zeiten
  if (num(r.time)) d.time = Math.max(0, Math.min(TUNING.save.maxStat, r.time));
  return d;
}

/**
 * M9 15.1: Glutkerne (Mission 7) geprüft – got ⊆ Kern-IDs, ohne Doppel, höchstens need; regrow nur für nicht geborgene Kerne, in
 * [0, regrow] oder dormant (später reifender Kern); finalDue bei need Kernen; final (Schlusswelle läuft) nur im Checkpoint einer Vorwarnung mit need Kernen.
 */
function parseCores(raw: unknown, warning: boolean): CoreData {
  const d = freshCores(), M = TUNING.missions.m7, ids = M.cores.map((c) => c.id);
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.got)) for (const g of r.got) if (typeof g === 'string' && ids.includes(g) && !d.got.includes(g) && d.got.length < M.need) d.got.push(g);
  const rg = (r.regrow && typeof r.regrow === 'object' ? r.regrow : {}) as Record<string, unknown>;
  // V8: ein später reifender Kern (ripe > 0) darf „schlummern“ (Wert über regrow ⇒ dormant); sonst auf [0, regrow] begrenzt
  for (const [i, id] of ids.entries()) {
    const v = rg[id];
    if (!num(v) || d.got.includes(id)) continue;
    d.regrow[id] = v > M.regrow && M.cores[i].ripe > 0 ? M.dormant : Math.max(0, Math.min(M.regrow, v));
  }
  const full = d.got.length >= M.need;
  d.final = warning && r.final === true && full;
  d.finalDue = !d.final && full;
  return d;
}

/**
 * M9 15.1/15.4: Siegel (Mission 9) geprüft – nur bekannte Schlüssel (boolesch), Wiederholungen ganzzahlig in [0, 99]; finalDue bei drei
 * geschlossenen Siegeln; final (Schlusswelle läuft) nur im Checkpoint einer Vorwarnung mit drei Siegeln.
 */
function parseSeals(raw: unknown, warning: boolean): SealData {
  const d = freshSeals();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  for (const id of SEAL_IDS) d[id] = r[id] === true;
  d.repeats = num(r.repeats) ? Math.max(0, Math.min(99, Math.floor(r.repeats))) : 0;
  const all = sealsClosed(d) >= SEAL_IDS.length;
  d.final = warning && r.final === true && all;
  d.finalDue = !d.final && all;
  return d;
}

/** Missionsdaten prüfen (Härtung M3 10). allowWarning: nur im Checkpoint ist die Phase `warning` erlaubt. */
function parseMission(raw: unknown, allowWarning: boolean, id: string = TUNING.mission.id, won: readonly unknown[] = []): { mission: MissionData; heartHp: number; heartRepairing: boolean } | null {
  const fresh = freshMission();
  fresh.id = id;
  fresh.timer = missionCalm(id, 0);
  const H = TUNING.heart, W = TUNING.waves;
  if (raw === undefined || raw === null) return allowWarning ? null : { mission: fresh, heartHp: H.hp, heartRepairing: false };
  if (typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  const total = missionWaves(id).length;
  let waves = num(m.wavesDone) ? Math.max(0, Math.min(total, Math.floor(m.wavesDone))) : 0;
  // M5 8.3: Checkpoint eines Hinterhalts (Nebenwelle) – Missionsdaten bleiben, wie sie vor der Nebenwelle waren
  const sd = m.side as Record<string, unknown> | undefined;
  if (allowWarning && m.phase === 'warning' && sd && typeof sd === 'object' && sd.kind === 'ambush') {
    const A = TUNING.travel.ambush;
    const dirOffset = num(sd.dirOffset) && A.dirOffsets.includes(sd.dirOffset) ? sd.dirOffset : A.dirOffsets[0];
    const reward = typeof sd.reward === 'string' && A.rewardPool.includes(sd.reward) ? sd.reward : A.rewardPool[0];
    const prev = sd.prev === 'calm' ? 'calm' : 'won';
    const hpMax = A.hpMul + A.hpPerLeg * A.hpLegs;
    const hpMul = num(sd.hpMul) ? Math.max(A.hpMul, Math.min(hpMax, sd.hpMul)) : undefined;
    // M9: Segler im Hinterhalt nur als ganze Zahl bis soarersKL
    const soarers = num(sd.soarers) ? Math.max(0, Math.min(A.soarersKL, Math.floor(sd.soarers))) : 0;
    if (prev === 'won') waves = total;
    let hp = num(m.heartHp) ? Math.min(H.hp, m.heartHp) : H.hp;
    if (hp < 1) hp = H.hp;
    const st0 = (m.stats && typeof m.stats === 'object' ? m.stats : {}) as Record<string, unknown>;
    const c0 = (v: unknown) => (num(v) ? Math.max(0, Math.min(TUNING.save.maxStat, Math.floor(v))) : 0);
    return {
      mission: {
        id, wavesDone: waves, phase: 'warning', timer: A.warningTime, side: { kind: 'ambush', dirOffset, reward, prev, ...(hpMul !== undefined ? { hpMul } : {}), ...(soarers ? { soarers } : {}) },
        stats: { kills: c0(st0.kills), escaped: c0(st0.escaped), lost: c0(st0.lost), time: num(st0.time) ? Math.max(0, st0.time) : 0 },
      },
      heartHp: hp, heartRepairing: false,
    };
  }
  let phase = m.phase === 'won' ? 'won' : m.phase === 'warning' && allowWarning ? 'warning' : 'calm';
  if (allowWarning && phase !== 'warning') return null;
  if (phase === 'won') waves = total;
  // M5 9.2: Passage nach der Torwelle (letzte Meter bis E) bleibt Ruhe – der Sieg kommt mit der Ankunft
  const pass = isPassageMission(id) ? parsePassage(m.passage, id) : null;
  if (waves >= total && !(pass && phase === 'calm')) phase = 'won';
  // Korrekturrunde 4c (QA L2): Mission 9 gilt nur mit m9 in missionsWon als gewonnen – sonst Ruhe vor der letzten Welle (Siegel bleiben)
  if (isSealMission(id) && phase === 'won' && !won.includes(id)) { phase = 'calm'; waves = Math.min(waves, total - 1); }
  if (phase === 'warning' && waves >= total) return null;
  const calmMax = missionCalm(id, 0);
  let timer = num(m.calmLeft) ? Math.max(0, Math.min(calmMax, m.calmLeft)) : missionCalm(id, waves);
  let heartHp = num(m.heartHp) ? Math.min(H.hp, m.heartHp) : H.hp;
  // zerbrochener Herzstein im Stand → voll und Ruhe (M3 10)
  if (heartHp < 1) { heartHp = H.hp; if (phase !== 'won') phase = 'calm'; }
  if (phase === 'warning') timer = missionWarning(id);
  if (phase === 'won') timer = 0;
  const st = (m.stats && typeof m.stats === 'object' ? m.stats : {}) as Record<string, unknown>;
  const cnt = (v: unknown) => (num(v) ? Math.max(0, Math.min(TUNING.save.maxStat, Math.floor(v))) : 0);
  const mission: MissionData = {
    id, wavesDone: waves, phase: phase as MissionData['phase'], timer,
    stats: { kills: cnt(st.kills), escaped: cnt(st.escaped), lost: cnt(st.lost), time: num(st.time) ? Math.max(0, st.time) : 0 },
    ...(pass && phase !== 'won' ? { passage: pass } : {}),
    ...(isLanternMission(id) ? { lantern: parseLantern(m.lantern, phase === 'warning') } : {}),
    ...(isCoreMission(id) && phase !== 'won' ? { cores: parseCores(m.cores, phase === 'warning') } : {}),
    ...(isSealMission(id) && phase !== 'won' ? { seals: parseSeals(m.seals, phase === 'warning') } : {}),
  };
  if (isCarrierMission(id) && waves === CARRIER_WAVE && phase !== 'won') { const c = parseCarrier(m.carrier); if (c) mission.carrier = c; }
  // Review 8: Esse-Stand nur im Checkpoint (Vorwarnung der Esse-Welle) – in der Ruhe beginnt die Welle frisch
  if (isForgeMission(id) && waves === FORGE_WAVE && phase === 'warning') { const f = parseForge(m.forge); if (f) mission.forge = f; }
  // M9 11 (Korrekturrunde): Wiederholung nur für eine schon gewonnene Mission ab Mission 6, laufend (nicht gewonnen)
  const rp = m.replay as { to?: unknown } | null | undefined;
  const order = TUNING.missions.order as readonly string[];
  if (rp && typeof rp === 'object' && phase !== 'won' && won.includes(id) && order.indexOf(id) >= order.indexOf('m6')) {
    const to = typeof rp.to === 'string' && TUNING.travel.nodes.some((n) => n.id === rp.to) && isPassageMission(id) ? rp.to : null;
    mission.replay = { to };
  }
  return { mission, heartHp, heartRepairing: !!m.heartRepairing && heartHp < H.hp };
}

/**
 * Prüft und übernimmt einen Spielstand (Version 3; Version 2 wird migriert). Gibt false zurück (Sim bleibt unverändert),
 * wenn der Stand unlesbar ist oder eine andere Version hat. Ist ein gültiger Checkpoint gesetzt, wird er geladen
 * (Vorwarnung der Welle beginnt neu, M3 10); ein unplausibler Checkpoint wird verworfen.
 */
export function applySave(sim: BaseSim, raw: unknown, inCheckpoint = false, inStart = false): boolean {
  let d = raw as Partial<SaveData> | null;
  if (d && typeof d === 'object' && d.version === 2 && !inCheckpoint) d = migrateV2(d as Record<string, unknown>) as Partial<SaveData>;
  if (d && typeof d === 'object' && d.version === 3) d = migrateV3(d as Record<string, unknown>, sim.groundAt, inCheckpoint) as Partial<SaveData>;
  if (d && typeof d === 'object' && d.version === 4) d = migrateV4(d as Record<string, unknown>) as Partial<SaveData>;
  if (d && typeof d === 'object' && d.version === 5) d = migrateV5(d as Record<string, unknown>) as Partial<SaveData>;
  if (d && typeof d === 'object' && d.version === 6) d = migrateV6(d as Record<string, unknown>, inCheckpoint) as Partial<SaveData>;
  if (!d || typeof d !== 'object' || d.version !== TUNING.save.version) return false;
  // M4 12: Missions-Startstand – ohne Verschachtelung, rekursiv geprüft, sonst verworfen
  let missionStart: Record<string, unknown> | null = null;
  if (!inCheckpoint && !inStart && d.missionStart && typeof d.missionStart === 'object') {
    const ms0 = d.missionStart as Partial<SaveData>;
    const nested = (ms0.missionStart && typeof ms0.missionStart === 'object') || (ms0.checkpoint && typeof ms0.checkpoint === 'object');
    const tmp = new BaseSim();
    tmp.groundAt = sim.groundAt;
    if (!nested && applySave(tmp, ms0, false, true)) missionStart = snapshot(tmp, num(ms0.savedAt) ? ms0.savedAt : 0) as unknown as Record<string, unknown>;
  }
  if (!inCheckpoint && !inStart && d.checkpoint && typeof d.checkpoint === 'object') {
    const cp = new BaseSim();
    cp.groundAt = sim.groundAt;
    if (applySave(cp, { ...d.checkpoint, checkpoint: null, missionStart: null }, true)) {
      copyInto(sim, cp);
      sim.checkpoint = snapshot(cp, num(d.checkpoint.savedAt) ? d.checkpoint.savedAt : 0) as unknown as Record<string, unknown>;
      sim.missionStart = missionStart;
      // QA N1 (Spec 10.5): Herzboden 40 % auch beim Laden eines Phase-3-Checkpoints, nicht erst bei „Welle wiederholen“
      applyCheckpointHeartFloor(sim);
      return true;
    }
  }
  const missionId = isMissionId(d.missionId) ? d.missionId : TUNING.mission.id;
  const ms = parseMission(d.mission, inCheckpoint, missionId, Array.isArray(d.missionsWon) ? d.missionsWon : []);
  if (!ms) return false;
  if (!num(d.time) || !num(d.energy) || !Array.isArray(d.belt) || !Array.isArray(d.collected) || !Array.isArray(d.sockets)) return false;
  const fresh = new BaseSim();
  fresh.groundAt = sim.groundAt;
  // Sockel
  // M9 15.4: höchstens maxCount Steigschlote – Überzählige werden zu Relikten (Truhe bzw. abgelegt)
  const excess: RelicKey[] = [];
  let vents = 0, hangars = 0, clampTotal = 0;
  for (const so of d.sockets) {
    if (!so || !num(so.id)) return false;
    const s = fresh.sockets[so.id];
    if (!s) return false;
    if (so.type === 'vent' && so.state !== 'empty' && isVariant(so.variant) && ++vents > TUNING.build.buildings.vent.maxCount) {
      excess.push(`vent:${so.variant}`);
      continue;
    }
    // M9 15.4: höchstens eine Schwingenhalle
    if (so.type === 'hangar' && so.state !== 'empty' && isVariant(so.variant) && ++hangars > TUNING.build.buildings.hangar.maxCount) {
      excess.push(`hangar:${so.variant}`);
      continue;
    }
    if (so.state === 'empty') { Object.assign(s, { state: 'empty', type: null, variant: null, progress: 0, drawn: 0, hp: 0, repairing: false, on: false, powered: false, free: false }); continue; }
    // Korrekturrunde 4c (QA L3): Schlot/Halle mit unbekannter Variante ⇒ Kristall (Standard) statt den ganzen Stand zu verwerfen
    if ((so.type === 'vent' || so.type === 'hangar') && !isVariant(so.variant)) so.variant = 'crystal';
    if (!['building', 'ready', 'demolishing'].includes(so.state) || !isBuildingType(so.type) || !isVariant(so.variant)) return false;
    const st = buildingStats(so.type, so.variant);
    s.state = so.state; s.type = so.type; s.variant = so.variant;
    s.free = !!so.free;
    s.progress = num(so.progress) ? Math.min(1, Math.max(0, so.progress)) : so.state === 'ready' ? 1 : 0;
    s.drawn = so.state === 'building' ? (num(so.drawn) ? Math.min(st.cost, Math.max(0, so.drawn)) : s.progress * st.cost) : so.state === 'ready' ? st.cost : 0;
    s.hp = num(so.hp) ? Math.min(st.hp, Math.max(0, so.hp)) : so.state === 'building' ? 0 : st.hp;
    s.repairing = so.state === 'ready' && !!so.repairing && s.hp < st.hp;
    s.repairAuto = s.repairing && so.repairAuto === true;
    // M7 A26: Ladungen nur am fertigen Blitzfänger, geklemmt auf 0 … Höchstzahl der Variante
    s.charges = so.type === 'lightningRod' && so.state === 'ready' && num(so.charges) ? Math.max(0, Math.min(rodMaxCharges(s.variant!), Math.floor(so.charges))) : 0;
    s.on = so.type === 'pylon' && so.state !== 'building' ? so.on !== false : false;
    // M9 15.4: Klappe boolesch, sonst offen; die Stellung steht beim Laden fest (keine Aufbauzeit)
    s.open = so.type === 'vent' && so.state === 'ready' ? (so as { open?: unknown }).open !== false : false;
    s.flap = s.open ? 1 : 0;
    s.powered = s.on;
    // Korrekturrunde 4c (Review 3): Krampen nur auf fertigen Gebäuden, ganzzahlig; zusammen höchstens maxAttached (CombatSim verteilt neu)
    const cl = so.state === 'ready' && num(so.clamps) ? Math.max(0, Math.floor(so.clamps)) : 0;
    s.clamps = Math.min(cl, Math.max(0, TUNING.enemies.clamp.maxAttached - clampTotal));
    clampTotal += s.clamps;
    s.waiting = false;
    // Baustellen-Schaden (M3 3.4): auf [0, max HP] geklemmt
    s.siteDamage = so.state === 'building' && num(so.siteDamage) ? Math.max(0, Math.min(st.hp, so.siteDamage)) : 0;
  }
  // M4: Kniffe zuerst – Gürtel-Plätze und Stapellimit sind daraus abgeleitet
  fresh.progress.load(d.progress);
  const p = fresh.progress;
  const spill = fresh.belt.load(d.belt, d.beltSelected, p.beltSlots, p.stackLimit);
  fresh.vault.stackLimit = p.stackLimit;
  const vaultSpill = fresh.vault.load(d.vault);
  // Abgelegte Relikte: höchstens save.maxDropped insgesamt (QA F1); Überlauf aus dem Gürtel nur bis dahin
  const maxDropped = TUNING.save.maxDropped;
  fresh.dropped = [];
  if (Array.isArray(d.dropped)) {
    for (const r of d.dropped) {
      if (fresh.dropped.length >= maxDropped) break;
      if (r && typeof r === 'object' && parseRelicKey(r.key) && num(r.x) && num(r.y) && num(r.z)) {
        fresh.dropped.push({ key: r.key as RelicKey, x: r.x, y: r.y, z: r.z, age: TUNING.belt.dropPickupDelay, left: true, ...(r.reward === true ? { reward: true } : {}) });
      }
    }
  }
  // Truhe ohne Truhenhaus (fremder Stand): Inhalt liegt nahe dem Spawn; was nicht in den Gürtel passt, geht in die Truhe
  // (mit fertigem Truhenhaus) bzw. liegt nahe dem Spawn – nie verloren, Grenze maxDropped
  const lost: RelicKey[] = [...vaultSpill];
  for (const k of excess) if (!(fresh.vaultSocket() >= 0 && fresh.vault.canAccept(k) && fresh.vault.add(k, 1) === 1)) lost.push(k);
  if (!fresh.hasVaultSite()) lost.push(...fresh.vault.takeAll());
  const vaultReady = fresh.vaultSocket() >= 0;
  for (const k of spill) if (!(vaultReady && fresh.vault.canAccept(k) && fresh.vault.add(k, 1) === 1)) lost.push(k);
  fresh.dropAround(lost.slice(0, Math.max(0, maxDropped - fresh.dropped.length)), TUNING.player.spawnX, TUNING.player.spawnZ, TUNING.save.migrateDropRadius);
  // M4: gewonnene Missionen nur bekannte IDs
  fresh.missionsWon = Array.isArray(d.missionsWon) ? [...new Set(d.missionsWon.filter((x) => isMissionId(x)))] : [];
  const ids = new Set<string>(TUNING.relics.spawns.map((r) => r.id));
  fresh.collected = new Set(d.collected.filter((c): c is string => typeof c === 'string' && ids.has(c)));
  // Rückkehr zerstörter Kristall-Gebäude: Restzeit in [0, crystalReturnTime], ungültiger Sockel → verworfen (Review R2)
  fresh.crystalReturns = [];
  if (Array.isArray(d.crystalReturns)) {
    for (const r of d.crystalReturns) {
      if (fresh.crystalReturns.length >= maxDropped) break;
      if (!r || typeof r !== 'object' || !parseRelicKey(r.key) || !num(r.remaining)) continue;
      if (!num(r.socket) || !Number.isInteger(r.socket) || !fresh.sockets[r.socket]) continue;
      fresh.crystalReturns.push({ key: r.key, remaining: Math.max(0, Math.min(TUNING.build.crystalReturnTime, r.remaining)), socket: r.socket });
    }
  }
  fresh.time = Math.max(0, d.time);
  fresh.stored = Math.max(0, Math.min(fresh.capacity, d.energy));
  // Abriss im Gange wird beim Laden sofort abgeschlossen
  fresh.completeDemolitions();
  fresh.events = [];
  // M3: Turm-Automatik, Mission, Herzstein, Gleiter
  const ta = d.turretAuto && typeof d.turretAuto === 'object' ? d.turretAuto : {};
  for (const s of fresh.sockets) {
    const v = (ta as Record<string, unknown>)[String(s.id)];
    s.auto = (s.type === 'turret' || s.type === 'hailTower') && typeof v === 'boolean' ? v : true;
  }
  fresh.mission = ms.mission;
  // M7 13.4 / M9 15.4 (R2): Mission mN nur nach dem Sieg im Vorgänger laut missions.order – sonst Rückfall auf den
  // Vorgänger „gewonnen“ (Ruhe, kein Kampf – wie bisher m4 → m3 und m6 → m5); im Checkpoint ist der Stand ungültig
  const order = TUNING.missions.order;
  // Korrekturrunde 4c (Review 5): gewonnene Missionen nur als lückenlose Folge laut missions.order (nach einer Lücke verworfen)
  let prefix = 0;
  while (prefix < order.length && fresh.missionsWon.includes(order[prefix])) prefix++;
  fresh.missionsWon = fresh.missionsWon.filter((m) => { const i = order.indexOf(m as MissionId); return i < 0 || i < prefix; });
  const k = order.indexOf(fresh.mission.id as MissionId);
  // QA L4: Mission 9 nur am Siegelriff (Wegpunkt M) – sonst wie eine Mission ohne Vorgänger-Sieg
  const node = (d.voyage as { node?: unknown } | undefined)?.node;
  // M9 15.4: Mission 10 nur am Essengrund (Wegpunkt N)
  const wrongNode = fresh.mission.phase !== 'won' && ((isSealMission(fresh.mission.id) && node !== SEAL_NODE) || (isForgeMission(fresh.mission.id) && node !== FORGE_NODE));
  if ((k > prefix || wrongNode) && k > 0) {
    if (inCheckpoint) return false;
    const id = order[Math.min(k - 1, prefix)];
    if (id) {
      const fm = freshMission();
      fm.id = id; fm.phase = 'won'; fm.wavesDone = missionWaves(id).length; fm.timer = 0;
      fresh.mission = fm;
    } else {
      const fm = freshMission();
      fm.id = order[0]; fm.timer = missionCalm(order[0], 0);
      fresh.mission = fm;
    }
  }
  fresh.heartHp = ms.heartHp;
  fresh.heartRepairing = ms.heartRepairing;
  const gl = d.glider as { state?: unknown; hp?: unknown; rebuildLeft?: unknown; held?: unknown } | undefined;
  if (gl && typeof gl === 'object') {
    const G = TUNING.glider;
    const rebuilding = gl.state === 'rebuilding' || gl.state === 'destroyed';
    // M9 9.1: Glut-Halle hebt die Höchst-HP (Sockel sind schon geladen)
    const maxHp = fresh.gliderShop().maxHp;
    fresh.glider = {
      state: rebuilding ? 'rebuilding' : 'docked',
      hp: num(gl.hp) ? Math.max(1, Math.min(maxHp, gl.hp)) : maxHp,
      rebuildLeft: rebuilding && num(gl.rebuildLeft) ? Math.max(0, Math.min(G.rebuildTime, gl.rebuildLeft)) : 0,
      // M3.1 7: Laden in Ruhe hebt das Warten auf (Auto-Wartung läuft); im Checkpoint (Vorwarnung) bleibt es
      held: gl.held === true && (fresh.mission.phase === 'warning' || fresh.mission.phase === 'attack'),
    };
  }
  // M3.1: Vorrang (ungültig/fehlend → Standard)
  fresh.priority = d.priority === 'defense' || d.priority === 'shield' || d.priority === 'maintenance' ? d.priority : TUNING.energy.priority.default;
  // M5 11.5: Reise geprüft; eine Fahrt während einer laufenden Mission (Ruhe/Vorwarnung/Angriff) wird verworfen – abgelegt wird
  // nur nach einem Sieg (Passage mit Fahrt im Kampf ab Etappe 3)
  // M5 9.5: in der Passage (Mission 3 läuft) bleibt die Fahrt erhalten – mit Strecke, Hebel und Tor-Zustand
  const passage = !!fresh.mission.passage && fresh.mission.phase !== 'won';
  fresh.voyage.load(d.voyage, fresh.mission.phase !== 'won' && !fresh.mission.side && !passage, passage, fresh.missionsWon);
  fresh.campaign = parseCampaign(d.campaign, fresh.missionsWon);
  fresh.checkpoint = null;
  // Review R1: ein Checkpoint trägt keinen Missions-Startstand – beim Laden eines Checkpoints bleibt der vorhandene erhalten
  fresh.missionStart = inCheckpoint ? sim.missionStart : missionStart;
  copyInto(sim, fresh);
  return true;
}

/** Zustand einer geprüften Sim übernehmen (Referenzen tauschen). */
function copyInto(sim: BaseSim, fresh: BaseSim) {
  sim.sockets = fresh.sockets;
  sim.belt.slots = fresh.belt.slots;
  sim.belt.selected = fresh.belt.selected;
  sim.belt.stackLimit = fresh.belt.stackLimit;
  sim.progress.learned = fresh.progress.learned;
  sim.progress.done = fresh.progress.done;
  sim.progress.job = fresh.progress.job;
  sim.progress.found = fresh.progress.found;
  sim.vault.slots = fresh.vault.slots;
  sim.vault.stackLimit = fresh.vault.stackLimit;
  sim.vault.flights = [];
  sim.missionsWon = fresh.missionsWon;
  sim.missionStart = fresh.missionStart;
  sim.campaign = fresh.campaign;
  sim.voyage.copyFrom(fresh.voyage);
  sim.reserveOverride = { max: null, regen: null };
  sim.dropped = fresh.dropped;
  sim.collected = fresh.collected;
  sim.crystalReturns = fresh.crystalReturns;
  sim.time = fresh.time;
  sim.stored = fresh.stored;
  sim.windOverride = null;
  sim.events = [];
  sim.heartHp = fresh.heartHp;
  sim.heartRepairing = fresh.heartRepairing;
  sim.heartWaiting = false;
  sim.mission = fresh.mission;
  sim.glider = fresh.glider;
  sim.checkpoint = fresh.checkpoint;
  // Ladungsbindung (Kap. 26 a) gilt nur im laufenden Kampf, nicht über einen geladenen Stand hinweg
  sim.chargeBind = 0;
  sim.setPriority(fresh.priority);
  sim.gliderOrdered = false;
  for (const k of sim.circles) k.credit = 0;
}

/** Minimal-Schnittstelle von localStorage (für Tests ersetzbar). */
export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export type LoadResult = 'loaded' | 'migrated' | 'none' | 'invalid';

/**
 * Lädt aus dem Speicher. 'migrated' = Version 1–4 übernommen (Aufrufer speichert als Version 5).
 * Unlesbar/andere Version → frischer Start, Warnung.
 */
export function loadFrom(store: KeyValueStore, sim: BaseSim, warn: (msg: string) => void = () => {}): LoadResult {
  let text: string | null = null;
  try { text = store.getItem(TUNING.save.key); } catch { return 'none'; }
  if (text == null) return 'none';
  try {
    const raw = JSON.parse(text) as Record<string, unknown> | null;
    if (raw && typeof raw === 'object' && raw.version === 1) {
      const m = migrateV1(raw, sim.groundAt);
      if (m && applySave(sim, m)) return 'migrated';
    } else if (raw && typeof raw === 'object' && (raw.version === 2 || raw.version === 3 || raw.version === 4 || raw.version === 5 || raw.version === 6)) {
      if (applySave(sim, raw)) return 'migrated';
    } else if (applySave(sim, raw)) return 'loaded';
  } catch { /* unten */ }
  sim.reset();
  warn('Driftholm: Spielstand unlesbar oder andere Version – frischer Start.');
  return 'invalid';
}

export function saveTo(store: KeyValueStore, sim: BaseSim, now: number): boolean {
  try { store.setItem(TUNING.save.key, JSON.stringify(serialize(sim, now))); return true; } catch { return false; }
}
