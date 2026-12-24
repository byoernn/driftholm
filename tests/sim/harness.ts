/**
 * Kopfloses Balance-Harness (M3): gleiche Logik-Module wie das Spiel (BaseSim, CombatSim, Mission, Turm-Logik, Insel-Gelände,
 * Rapier-Sichtlinie), Automatik-Turm-Schritt aus demselben Modul wie main.ts (src/turret/autoTurret.ts). Kein Rendering.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import { TUNING } from '../../src/config/tuning';
import { DEG, Rng } from '../../src/core/math';
import { BaseSim, CIRCLES } from '../../src/systems/base';
import type { EnergyCircle, KniffId, LegId, MissionId } from '../../src/config/tuning';
import { KNIFF_IDS, kniffCost } from '../../src/systems/progress';
import { TimeControl } from '../../src/systems/time';
import { newHailRuns, newHailShot, stepHail } from '../../src/turret/hailTower';
import { CombatSim, leadPoint } from '../../src/systems/combat';
import { Mission } from '../../src/systems/mission';
import { soarerPhase } from '../../src/systems/soarer';
import type { EnemyType } from '../../src/systems/enemies';
import type { CarrierPart, ForgePart } from '../../src/config/tuning';
import { ambushSetup } from '../../src/systems/travelEvents';
import { neighborPlacement } from '../../src/systems/geometry';
import { buildingStats, type BuildingType, type Variant } from '../../src/systems/types';
import { createIsland } from '../../src/world/island';
import { Turret } from '../../src/turret/turret';
import { aimError, anglesFromDir, autoTarget, autoTrack, rotateTurret } from '../../src/turret/turretLogic';
import { newAutoRuns, newAutoShot, stepAutoTurret, stepMannedTurret, type AutoTurretCtx } from '../../src/turret/autoTurret';

/** Tuning-Überschreibungen für Messreihen: "enemies.swarmer.weaveDeg=0;combat.autoTurret.spreadDeg=2" (Zahlen; Listen als 1,2,3). */
/** M5 13.6: Rhythmus-Regel des Harness – nur aus sichtbaren Angaben (Phase in der Wellenzeile, Füllstand der Energieleiste) */
export const RHYTHM = { fullMin: 0.6, calmLow: 'cruise', waveDrive: 'cruise', lowMin: 0.3 } as const satisfies NonNullable<Scenario['rhythm']>;

export function applyOverrides(ov: string | undefined) {
  for (const kv of (ov ?? '').split(';').filter(Boolean)) {
    const [path, v] = kv.split('=');
    const keys = path.split('.');
    let o: Record<string, unknown> = TUNING as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>;
    o[keys[keys.length - 1]] = v.includes(',') ? v.split(',').map(Number) : Number(v);
  }
}

let rapierReady: Promise<void> | null = null;
export const initRapier = () => (rapierReady ??= RAPIER.init());

export interface Scenario {
  wave: number;
  seed: number;
  /** zusätzliche Bauten (sofort, gratis) */
  builds?: { socket: number; type: BuildingType; variant: Variant }[];
  /** Energie vor dem Start */
  energy?: number;
  /** Energie dauerhaft auffüllen */
  infiniteEnergy?: boolean;
  /** bemannter Turm (Sockel-ID) mit Bot-Zielen */
  manned?: number;
  /** Bot-Zielfehler (Grad, langsam wandernd) */
  mannedNoiseDeg?: number;
  maxTime?: number;
  /** Sockel vor dem Start leeren (Abriss) */
  remove?: number[];
  /** Automatik dieser Türme aus (Menü-Schalter) */
  autoOff?: number[];
  trace?: string[];
  /** Messsonde nach jedem Schritt (Diagnose: Zeit seit Angriffsbeginn, Simulationszeit) */
  probe?: (sim: BaseSim, atk: number, simT: number) => void;
  /** M3.1: Vorrang-Stellung zu Beginn */
  priority?: EnergyCircle;
  /** M3.1: Vorrang zu festen Zeitpunkten (s seit Angriffsbeginn der jeweiligen Welle) */
  priorityScript?: { t: number; priority: EnergyCircle }[];
  /**
   * M3.1: Vorrang-Regel des Bots: 'bomber60' = Schild vor, solange ein Bomber ≤ 60 m vom Herz ist, sonst Abwehr vor;
   * 'shieldOnWarn' = ab der ersten Schild-Vorwarnung (Stufe 1, wie vor der Zweistufigkeit) Schild vor.
   */
  priorityRule?: 'bomber60' | 'shieldOnWarn' | 'active';
  /** M3.1: Gleiter zu diesem Zeitpunkt (s seit Angriffsbeginn) zerstört */
  gliderDestroyedAt?: number;
  /** M3.1: Herz-Reparatur zu diesem Zeitpunkt (s seit Angriffsbeginn) ausdrücklich beauftragen */
  repairHeartAt?: number;
  /** M3.1: Kampagne – Wellen 1…wave nacheinander, je mit Ruhephase (calmTime s, echte Missionsabfolge inkl. Vorwarnung) */
  campaign?: boolean;
  calmTime?: number;
  /** Kampagne: Herz in jeder Ruhe reparieren */
  repairHeartInCalm?: boolean;
  /** Herz-HP vor dem Start */
  heartHp?: number;
  /** nach Wellenende so viele s weiterlaufen (Ruhe) */
  tail?: number;
  // ----- M4 11.1 -----
  /** Mission (Wellenliste); Standard m1 */
  mission?: MissionId;
  /** Kampagne mit den echten Ruhezeiten der Mission (statt calmTime) */
  realCalm?: boolean;
  /** fertige Kniff-Stufen von Beginn an */
  kniffe?: Partial<Record<KniffId, number>>;
  /** Bot baut in jeder Ruhe nach der Herz-Reparatur den billigsten lernbaren Kniff aus; never = diese Kniffe nie */
  kniffPolicy?: 'none' | 'afterHeart';
  kniffNever?: KniffId[];
  /** Zeitreserve in Echtzeit mitrechnen (Zeitlupe-Schritt = Sim-Schritt / slow), Bot-Regel slowGreedy */
  reserveModel?: boolean;
  slowGreedy?: boolean;
  /** M4 Nachmessung: Bot baut in der Ruhe zerstörte Gebäude mit dem zurückgekehrten Kristall-Relikt aus dem Gürtel wieder auf */
  rebuildInCalm?: boolean;
  // ----- M5 Etappe 2 (13.2 V4/V5) -----
  /** Hinterhalt statt Welle: Nebenwelle wie im Spiel (Vorwarnung, Angriff, Plünderung), Lage/Belohnung aus ambushSetup(seed) */
  ambush?: boolean;
  /** Hinterhalt: Kurs des Teilstücks (Grad, Standard A–C 340) und befahrene Teilstücke (Standard 0) */
  ambushHeading?: number;
  ambushLegs?: number;
  /** Ruhebetrieb der Kuppeln (main.ts außerhalb des Testmodus; Standard: nur Kampagne) */
  calmRules?: boolean;
  /** Energie zusätzlich zum Startspeicher (V7b: Händler-Gewinn), nach den Bauten */
  energyAdd?: number;
  // ----- M5 Etappe 3 (13.2 V8–V13) -----
  /**
   * Mission 3 „Schleierpass“: Passage D→E wie im Spiel (Mission.begin('m3'), voyage.depart mit Passage), Wellen nach Fahrzeit, Tor,
   * Ankunft = Sieg. Bot-Regel des Fahrthebels (13.1/13.6): fixed:<Stufe>; rhythm = RHYTHM (in Ruhe Volle Fahrt ab 60 % Speicher, sonst
   * Fahrt; Vorwarnung/Welle Fahrt, unter 30 % Treiben); dash = Volle Fahrt + Vorrang Wartung durchgehend.
   */
  passage?: boolean;
  driveRule?: 'fixed:drift' | 'fixed:cruise' | 'fixed:full' | 'rhythm' | 'dash';
  /** Passage: Herz-Reparatur in jedem Ruhe-Stück (Standard an; V12 passiv: aus) */
  repairHeart?: boolean;
  /** V13: ab Beginn der Torwelle Speicher 0 und alle Erzeuger zerstört */
  starveAtGate?: boolean;
  /** V13 (13.6): Herzstein fällt nie unter 1 HP – prüft nur, dass Torwelle und Restweg ohne Energie enden (keine Sackgasse) */
  holdHeart?: boolean;
  /** Passage: Abbruch nach so vielen s Simulationszeit (Sicherheitsnetz) */
  passageMaxTime?: number;
  /** Rhythmus-Regel (Messreihe 13.6, Standard RHYTHM): Volle Fahrt in Ruhe ab Speicher ≥ fullMin, sonst calmLow; in Wellen waveDrive, unter lowMin Treiben */
  rhythm?: { fullMin: number; calmLow: 'cruise' | 'drift'; waveDrive: 'cruise' | 'drift'; lowMin: number };
  // ----- M7 15.1 (Stufe 1) -----
  /** Sturmstufe erzwingen (wie Debug setStorm; Böen-Zeitplan aus storm.ts) – fehlt: Region aus der Reise (Wolkenmeer = 0, bitgleich) */
  storm?: 1 | 2 | 3;
  /**
   * V2/V3-Messung „in Böen“: Dauerböe der Stärke gustAlways – Böe an Böe (je gust.duration s, volle Hüllkurve), Richtung je Böe
   * fromDeg ± spreadDeg aus dem Seed. Wirkung über dieselben storm.ts-Zugriffe wie im Spiel (combat, Bomber-gustLead).
   */
  gustAlways?: 1 | 2 | 3;
  /** Bemannter Bot hält die Böe vor (Zielpunkt um −½·a·t² in Schubrichtung) */
  aimGust?: boolean;
  // ----- M7 15.1 (Stufe 3) -----
  /**
   * Mission 4 „Gewitterwacht“ wie im Spiel: Insel liegt am Laternenfels (G, Sturmgürtel), Mission 3 gewonnen, Blitzfänger-Relikt
   * gefunden; Mission.begin('m4') mit Ruhe calmFirst, Wellen bis zur Schlusswelle (oder Niederlage). Ladungs-Regel des Bots (15.1):
   * lanternFirst = Vorrang Wartung, sobald eine Ladung im Mast ist (danach zurück auf active); defense = nie Wartung (Regel active);
   * rhythm = Wartung nur bei Speicher > rhythmStored, Herz > rhythmHeart und keiner Bombe in der Luft, im Kampf zusätzlich kein
   * Bomber ≤ RHYTHM_CHARGE.bomberRange m (Kap. 26 Nachtrag: „Welle beherrscht“), sonst active. Die Ladungsbindung (chargeBind)
   * gilt für den Bot wie für Spieler: abgewiesenes Umschalten zählt nicht als Wechsel.
   */
  lantern?: 'lanternFirst' | 'defense' | 'rhythm';
  /** Abbruch nach so vielen s Simulationszeit (Standard 1500) */
  lanternMaxTime?: number;
  /**
   * Kap. 26.1 Nachtrag (V6, Abriss-Szenario): Reaktion auf den Energie-Hinweis – in der ersten Ruhe mit aktivem Hinweis reißt der Bot
   * das Gebäude auf `socket` ab und baut dort `type`/`variant` (Relikt aus dem Gürtel, Energie bezahlt), z. B. den abgerissenen
   * Kristall-Generator wieder auf. Fehlt: keine Reaktion.
   */
  hintSwap?: { socket: number; type: BuildingType; variant: Variant };
  // ----- M7 15.1 (Stufe 4) -----
  /**
   * Mission 5 „Auge des Sturms“ wie im Spiel nach der Ankunft an H (Mission 4 gewonnen): Ruhe, Vorhut, Sturmträger. Ziel-Regel des
   * bemannten Bots (15.1): podsFirst = Segelwerke, dann Kiel; hatchFirst = offene Luke, sonst Segelwerke, dann Kiel; coreFirst = Kiel;
   * passive = kein bemannter Turm (nur Automatik). Ein Bomber ≤ autoTurret.bomberPriorityRange vom Herz geht immer vor; Teile
   * außerhalb der Reichweite ⇒ Zielwahl wie die Automatik.
   */
  carrierRule?: 'podsFirst' | 'hatchFirst' | 'coreFirst' | 'passive';
  /** Abbruch nach so vielen s Simulationszeit (Standard 1500) */
  carrierMaxTime?: number;
  // ----- M9 17.1 (Stufe 2) -----
  /**
   * Mission 6 „Schlotfeuer“ wie im Spiel nach der Ankunft an J (Missionen 1–5 gewonnen): Ruhe 90 s, W1–W4 mit Flaute je Welle,
   * Glutstufe 1/2/3, Riffsäulen mit Steigstößen, Schlote der Insel mit Säule und Glocke.
   */
  m6?: boolean;
  /** Abbruch nach so vielen s Simulationszeit (Standard 1500) */
  m6MaxTime?: number;
  /** alle Steigschlote mit geschlossener Klappe (V4-Vergleich ohne Glocke bei gleicher Insel) */
  ventClosed?: boolean;
  // ----- M9 17.1 (Stufe 3) -----
  /**
   * Mission 7 „Hohe Kerne“ wie im Spiel nach der Ankunft an L (Missionen 1–6 gewonnen). Bergungs-Bot (17.1): figure = Figur mit
   * Jetpack + Säule (ein Kern je Gang, CORE_BOT.figure s, Kern nach touchAt des Gangs geborgen; ein Gang je Ruhe, im Kampf nur bei
   * beherrschter Welle); glider = Fanghaken (bis zu 2 Kerne je Flug, CORE_BOT.glider s, ein Flug je Ruhe, abgeliefert bei der
   * Landung); mixed = figure und dazu abgeworfene Kerne (Schirm) sofort holen. Unterwegs ist der Turm unbemannt.
   */
  m7?: 'figure' | 'glider' | 'mixed';
  /** Abbruch nach so vielen s Simulationszeit (Standard 1500) */
  m7MaxTime?: number;
  /** Klappen-Regel (17.1): open (Standard), closed, smart = zu, solange ≥ 2 Segler in der eigenen Säule kreisen */
  ventRule?: 'open' | 'closed' | 'smart';
  // ----- M9 17.1 (Stufe 4a) -----
  /**
   * Mission 8 „Aschestrom“ wie im Spiel: Passage L→M (Missionen 1–7 gewonnen), Fahrthebel nach driveRule. Lösen-Bot (17.1): free =
   * die Figur steigt nach CLAMP_BOT.react s aus, läuft zum Gebäude und löst jede festgekrallte Krampe (Laufweg + Halten), dann zurück
   * in den Turm (unterwegs unbemannt); ignore = nie lösen.
   */
  m8?: 'free' | 'ignore';
  /** M8 V13: Vorrang durchgehend festhalten (shield = überladene Kuppel, defense = Abwehr); fehlt: Vorrang-Regel priorityRule */
  m8Prio?: 'shield' | 'defense';
  // ----- M9 17.1 (Stufe 4b) -----
  /**
   * Mission 9 „Kalte Siegel“ wie im Spiel am Siegelriff (Missionen 1–8 gewonnen). Siegel-Bot (17.1): bot = der Gleiter fliegt die
   * Siegel in fester Reihenfolge Ost → Süd → Nord (SEAL_BOT), wartet am Nordsiegel auf den Steigstoß, schießt Wächter im Ring zuerst
   * ab (je Wächter guardKill s, Verlustrisiko lossGuard statt lossBase); unterwegs ist der Turm unbemannt; Nachbau sofort beauftragt.
   * none = nie fliegen (Wiederholwellen bis maxTime).
   */
  m9?: 'bot' | 'none';
  /** Abbruch nach so vielen s Simulationszeit (Standard 1800) */
  m9MaxTime?: number;
  // ----- M9 17.1 (Stufe 5) -----
  /**
   * Mission 10 „Die kalte Esse“ am Essengrund (Missionen 1–9 gewonnen). Esse-Bot (17.1): gliderPhase2 = der Gleiter startet mit der
   * Vorwarnung des Atems (Sturz FORGE_BOT.dive s), schießt im Atemfenster auf einen offenen Balg (N → O → S → W, MG-Treffer-Anteil
   * hitShare), kehrt mit dem Glühen über die Schlotsäule zurück (ret s); Verlustrisiko je Fenster loss (Sog, Schlacke, Begleiter). In
   * Phase 3 Einsätze gegen den Kaltherd (p3Sortie s, Verlust p3Loss). Unterwegs ist der Turm unbemannt; Nachbau sofort beauftragt.
   * turretsOnly = der Gleiter startet nie.
   */
  m10?: 'gliderPhase2' | 'turretsOnly';
  /** Abbruch nach so vielen s Simulationszeit (Standard 2400) */
  m10MaxTime?: number;
  /** ohne Hagelturm-Wache gegen Schlacke (V22-Vergleich: Hageltürme ignorieren Schlackenbrocken) */
  slagNoHail?: boolean;
}
/**
 * M10: Die Bot-Annahmen unten (Flug- und Gangdauern) wurden bei Gehen 5,2 m/s, Jetpack in der Säule 6 + 4 m/s und Gleiter-Reise
 * 24 m/s geschätzt. Die Anteile skalieren mit dem Tempo aus TUNING, der Rest (Zielen, Fanghaken, Landen, Halten) bleibt:
 * Figur-Gang (Kern bergen) ≈ 30 % Laufen + 70 % Steigen in der Säule, Rettung eines abgeworfenen Kerns ≈ 60 % Laufen,
 * Gleiterflug ≈ 80 % Strecke. Wächter und Wartezeiten bleiben. Mit dem alten Tempo ergeben sich genau die M9-Werte.
 */
const BOT_REF = { walk: 5.2, climb: 10, cruise: 24 };
const walkK = BOT_REF.walk / TUNING.player.walkSpeed, climbK = BOT_REF.climb / (TUNING.jetpack.maxRiseSpeed + TUNING.ember.thermal.figure.lift);
const glideK = BOT_REF.cruise / TUNING.glider.speedCruise;
const mixK = (k: number, share: number) => 1 - share + share * k;
export const BOT_K = { figure: 0.3 * walkK + 0.7 * climbK, rescue: mixK(walkK, 0.6), glide: mixK(glideK, 0.8) };
/**
 * M9 Stufe 4b: Annahmen des Siegel-Bots (keine Spielwerte; Spec 9.2 „Ost ≈ 30 s, Süd ≈ 45 s (unten, Rückweg in der Säule), Nord ≈
 * 40–60 s (Stoß abwarten)“): Flugdauer je Siegel (s, ± jitter), Stoß-Wartezeit am Nordsiegel (gleichverteilt), Anteil bis zum Durchflug,
 * Wächter abschießen guardKill s je Wächter, Verlust des Gleiters je Flug (lossBase; mit Wächtern lossGuard), Flug im Kampf nur bei
 * höchstens calmEnemies lebenden Gegnern ohne Bomber ≤ bomberRange m; das letzte Siegel (es ruft die Schlusswelle) erst ab Herz ≥ lastSealHeart.
 */
export const SEAL_BOT = { time: [30, 45, 40].map((t) => t * BOT_K.glide) as readonly number[], pulseWait: [0, 20] as readonly number[], jitter: 4, touchAt: 0.6, guardKill: 6, lossBase: 0.1, lossGuard: 0.3, calmEnemies: 4, bomberRange: 80, lastSealHeart: 0.6 };
/**
 * M9 Stufe 4a: Annahmen des Lösen-Bots (keine Spielwerte; Spec 8.3 „Lösen kostet einschließlich Laufweg ≈ 4–7 s je Krampe“):
 * Reaktion react s, Aussteigen/Einsteigen exit s, Laufweg mit walk m/s zwischen Turm und Sockeln (M10: bis auf freeRange m heran),
 * je Krampe freeHold s (Halten, M10: aus TUNING) plus
 * jitter (± s, Zielen, Kletterweg).
 */
/**
 * M9 17.1 (Stufe 5): Esse-Bot – Sturz zur Esse dive s (≈ 70 m waagrecht, 85 m tiefer, Reise-Anteil skaliert mit dem Tempo),
 * Rückweg über die Schlotsäule ret s (nach stay Fenstern unten), Verlustrisiko je Fenster loss; Phase 3: Einsatz p3Sortie s gegen den
 * Kaltherd, Verlust p3Loss je Einsatz.
 * Korrekturrunde B1: trefferbasiert – der Bot feuert echte MG-Schüsse (combat.fireShot, Takt gun.interval, Anteil onTarget der Zeit
 * auf dem Ziel, Streuung errDeg) aus seiner Anflug-Lage: Balg schräg von außen (bellowOut m waagrecht, bellowUp m höher), Herd von
 * oben (coreBack m zur Insel hin, coreUp m darüber). Die Hülle lenkt ab (castHull wie im Spiel) – gemessen wird die Trefferbarkeit.
 */
export const FORGE_BOT = { dive: 6 * BOT_K.glide, ret: 12 * BOT_K.glide, stay: 3, aim: 2.5, loss: 0.08, p3Sortie: 30, p3Loss: 0.1, onTarget: 0.55, p3OnTarget: 0.45, errDeg: 1.2, bellowOut: 22, bellowUp: 10, coreBack: 14, coreUp: 24 };
export const CLAMP_BOT = { react: 1.5, exit: 1, walk: TUNING.player.walkSpeed, jitter: 1.5 };
/**
 * M9 Stufe 3: Annahmen des Bergungs-Bots (keine Spielwerte; Spec 7.3 „Figur mit Jetpack + Säule ≈ 25–40 s je Kern inklusive
 * Rückweg; Gleiter ≈ 20 s für 2 Kerne“): Dauer je Gang (s, ± jitter), Anteil des Gangs bis zur Berührung; Kampf: Gang nur bei
 * höchstens calmEnemies lebenden Gegnern und keinem Bomber ≤ bomberRange m; Rettung eines abgeworfenen Kerns rescue s.
 */
export const CORE_BOT = { figure: 34 * BOT_K.figure, glider: 20 * BOT_K.glide, jitter: 4, touchAt: 0.55, calmEnemies: 4, bomberRange: 80, rescue: 18 * BOT_K.rescue };
/** M7 15.1: Schwellen der Ladungs-Regel rhythm (Anteile; keine Spielwerte) */
export const RHYTHM_CHARGE = { stored: 0.5, heart: 0.6, bomberRange: 120 };

export interface CircleStats {
  /** Zeit gedrosselt mit Bedarf (s, nur Angriff) */
  throttled: number;
  /**
   * erste Vorwarnung / erste Drosselung (s seit Angriffsbeginn; -1 = nie); Vorwarnzeit = kleinster Abstand Vorwarnung → Drosselung
   * je Welle (nur Drosselungen ohne Vorrang-Wechsel in den letzten switchWindow s – ein Wechsel setzt die Schwelle sofort neu; -1 = nie)
   */
  firstWarn: number; firstThrottle: number; lead: number;
  /**
   * Vorwarnzeit je Welle (erste Drosselung ohne Vorrang-Wechsel in den switchWindow s davor): Dauer der Vorwarnung, die unmittelbar vor der
   * Drosselung lief (auch aus der Vorwarnungs-Phase der Mission heraus); 0 = Drosselung ohne Vorwarnung
   */
  leads: number[];
  /**
   * erste Drosselungen je Welle bis switchWindow s nach einem Vorrang-Wechsel (nicht in leads: der Wechsel setzt die Schwelle
   * sofort neu) und davon mit Vorwarnung Stufe 2 spätestens ab dem Wechsel
   */
  switchThr: number; switchWarned: number;
  /** Zeit mit Vorwarnung Stufe 2 (s, Kampf) und Zahl der Vorwarnungs-Einsätze (Flackern) */
  warnTime: number; warnOns: number;
  /** Stufe 1 (still): Vorwarnzeiten wie leads, Zeit und Einsätze */
  preLeads: number[]; preTime: number; preOns: number;
  /**
   * Fehlalarm (Spezifikation 6.4.2): Vorwarnungs-Einsätze, auf die bis falseAlarmWindow s nach ihrem Ende keine Drosselung desselben
   * Kreises folgt – Summe ihrer Dauer (s) und Zahl, je Stufe; Ep = alle Einsätze
   */
  falseWarn: number; falseWarnN: number; warnEp: number;
  falsePre: number; falsePreN: number; preEp: number;
  /** wie falseWarn, aber für Kreis Abwehr zählt auch ein Notbetrieb-Schuss der Automatik als Folge (Abwehr kann nicht zahlen) */
  falseWarnNb: number; falseWarnNbN: number;
  /** mittlere und kleinste Versorgung (got/Bedarf) in Schritten mit Bedarf */
  supplyAvg: number; supplyMin: number;
}

export interface Result {
  phase: string; heartDmg: number; time: number; kills: number; escaped: number;
  /** autoFree = Automatik-Schüsse im Notbetrieb (kostenlos) */
  shots: { auto: number; manned: number; autoFree: number };
  /** Schüsse je Zieltyp zum Schusszeitpunkt */
  shotsAt: { auto: Record<EnemyType, number>; manned: Record<EnemyType, number> };
  hits: { auto: Record<EnemyType, number>; manned: Record<EnemyType, number> };
  bySt: { approach: { shots: number; hits: number }; circle: { shots: number; hits: number } };
  turretsLost: number; buildingDmg: number; energyEnd: number; minEnergy: number;
  /** Herzschaden nach Quelle (Bomben / Bolzen, Rohschaden > Bolzenschaden = Bombe) und von Kuppeln abgefangen */
  heartBy: { bomb: number; bolt: number; absorbed: number };
  /** M3.1 */
  circles: Record<EnergyCircle, CircleStats>;
  /** mittlere Kuppel-Versorgung (Schild-supply) im Angriff */
  shieldSupplyAvg: number;
  /** Kampagne: Ergebnis je Welle */
  waves: { wave: number; phase: string; heartDmg: number; energyEnd: number }[];
  heartEnd: number;
  /** Welle, in der verloren (0 = nicht verloren) */
  lostWave: number;
  /** Gleiter: am Wellenende wartend; Nachbau läuft in der Ruhe danach (Sekunden bis Start, -1 = nie im tail) */
  gliderHeldAtEnd: boolean; gliderRebuildStart: number;
  /** Vorrang-Wechsel; Angriffszeit (s) mit Vorrang Schild */
  switches: number; shieldTime: number;
  /** Zahl der Kämpfe (Wellen ab Vorwarnung bzw. Angriff) – Bezug der Fehlalarm-Zeit je Welle */
  combats: number;
  // ----- M4 11.1 -----
  hail: { bursts: number; swarmerHits: number; bomberHits: number; bombsDowned: number; energy: number; byKind: Record<string, number>; watchTime: number; idleTime: number; busyTime: number };
  bombsDropped: number;
  /** je Welle: Drosselzeit je Kreis (s), Anteil Zeitlupe, Gebäudeschaden, Bomben/Abfänge */
  waveStats: { wave: number; throttle: Record<EnergyCircle, number>; slowShare: number; buildingDmg: number; heartDmg: number; bombs: number; downed: number; energyEnd: number; used: number; time: number; minEnergy: number; income: number }[];
  /** fertig ausgebaute Kniffe je Ruhe (Index = Ruhe vor Welle i+1) */
  kniffeDone: number[];
  /** Kniff-Stufen: in welcher Ruhe gelernt (Ruhe-Index nach dem Lernen) bzw. fertig (-1 = nie) */
  kniffLog: { id: KniffId; level: number; learnCalm: number; doneCalm: number }[];
  heartRepairDeferred: number;
  /** Kniff-Kosten und Einnahme in Ruhephasen (E) */
  calmIncome: number; kniffSpent: number;
  /** gezogene Energie gesamt (alle Kreise, E) */
  energyUsed: number;
  /** Wiederaufbauten des Bots (rebuildInCalm) */
  rebuilt: number;
  /** M5 Hinterhalt: Ausgang, Dauer des Angriffs (s), geplünderte Energie */
  ambush: { outcome: string; time: number; plunderE: number; plunderRelic: string | null } | null;
  /**
   * M5 Passage (13.1): Ankunft (Fahrzeit s, −1 = nicht angekommen), Tor erreicht (Fahrzeit s), Wellen gekämpft/entfallen (ohne Tor),
   * Beute-Energie (Abschüsse + Energie-Belohnungen, E), Relikt-/Kniff-Belohnungen, mittlere Antriebs-Versorgung je Abschnitt
   * (Ruhe / Kampf), Speicher am Tor, Herz am Ende (HP)
   */
  /** M7: Böen und Bombentreffer an Gebäuden nach Lage (Lee = Seite in Schubrichtung der Hauptrichtung fromDeg + 180°) */
  storm: { gusts: number; leeHits: number; luvHits: number; heartBombHits: number; emberHits: number; strikeHits: number };
  /** M7 Stufe 3: Laterne (Funken aus Ladungen / Selbst-Funken, Wellen bis zur Schlusswelle, Dauer s) und Blitzfänger-Statistik */
  lantern: {
    sparks: number; auto: number; rodSparks: number; wavesBeforeFinal: number; time: number; won: boolean; finalReached: boolean;
    /** Kap. 26.1: Energie-Hinweis gezeigt (Missionszeit des ersten Aufleuchtens, −1 = nie) und Reaktion (hintSwap) begonnen */
    hintAt: number; swapped: boolean;
  } | null;
  rod: { strikes: number; caught: number; chains: number; chainKills: number; domes: number; energy: number; buildingDmg: number; destroyed: number } | null;
  /** M7 Stufe 4: Mission 5 – Sieg, Dauer Phase 1 (Ruhe-Ende bis Ende Vorhut), Phase 2+3 (Auftauchen bis Absturz, s), Phase 3 (s), Reihenfolge der zerstörten Teile, Teppiche/Rufe/Luken, Zeitlupe-Anteil je Phase */
  carrier: { won: boolean; p1: number; p23: number; p3: number; partsOrder: string[]; carpets: number; carpetGiveUps: number; calls: number; hatches: number; slowP1: number; slowP23: number; coreLeft: number } | null;
  /**
   * M9: Glut – Steigstöße, Bomben, die ein Stoß zurückwarf, gemessene Fallzeit aller Bomben (Abwurf bis Einschlag/Abfang, Ø s) und
   * Fallzeit der Bomben, die in einer Glocke abgeworfen wurden (Bombenkreis-Vorhersage beim Abwurf, Ø s; heartBombs = ihre Zahl)
   */
  ember: { pulses: number; bombKicks: number; bombFallTime: number; heartFallTime: number; heartBombs: number } | null;
  /** M9: Steigschlote – erzeugte Energie (E), Klappen-Umschaltungen */
  vent: { energy: number; toggles: number } | null;
  /** M9 Mission 6: Sieg, Dauer (s Missionszeit ab Ankunft), größter Zeitlupe-Anteil je Welle */
  m6: { won: boolean; time: number; slowMax: number } | null;
  /**
   * M9 Mission 7: Sieg, Dauer (s), Kerne geborgen/geraubt/abgeschossen-zurück/verloren, Gänge, Segler (erschienen, Abschüsse je
   * Phase, Glutpfeile, Treffer), Automatik-Schüsse und -Treffer je Segler-Phase (V10), Klappen-Umschaltungen
   */
  m7: {
    /** Segler-Sekunden im Kreisen in einer Schlotsäule bzw. in irgendeiner Säule */
    ventCircle: number; circleT: number;
    won: boolean; time: number; slowMax: number; got: number; stolen: number; dropped: number; lost: number; trips: number;
    soarers: number; darts: number; dartHits: number; tumbles: number; dives: number;
    shots: Record<'glide' | 'circle' | 'dive' | 'tumble' | 'carry' | 'leave' | 'pull', number>;
    hits: Record<'glide' | 'circle' | 'dive' | 'tumble' | 'carry' | 'leave' | 'pull', number>;
    kills: Record<'glide' | 'circle' | 'dive' | 'tumble' | 'carry' | 'leave' | 'pull', number>;
  } | null;
  /** M9 Mission 8: Sieg, Fahrzeit (s), Wellen begonnen/entfallen, Krampen-Statistik, Blockade-Zeit (Gebäude-Sekunden), Gänge der Figur */
  m8: {
    won: boolean; time: number; waves: number; skipped: number; heartMin: number;
    spawned: number; landed: number; freed: number; repelled: number; kills: number; blockSec: number; lostSec: number; destroyed: number; damage: number; trips: number; away: number;
    /** Landungen im Bereich einer Kuppel (Ziel von einem Pylon gedeckt) */ landedDome: number;
    byTarget: Record<string, number>;
    /** Abschüsse: Abstand vom Herz (m) und Quelle */ killR: number[]; killBy: Record<string, number>;
    /** Fahrzeit bei Vorwarnung/Ende je Welle */ waveTimes: { wave: number; warn: number; end: number }[];
  } | null;
  /** M9 Mission 9: Sieg, Dauer (s), Siegel-Zeiten (s seit Missionsbeginn), Gleiter-Verluste, Flüge, Herz (Ende, Minimum), Wellen, Wächter */
  /** M9 Mission 10: Sieg, Dauer, Atemfenster (bis Phase 3), Reihenfolge der Bälge, Phasen-Zeiten (s seit Missionsbeginn: P1-Angriff, P2, P3, Sieg), Schlacke, Steigung */
  forge?: {
    won: boolean; time: number; breaths: number; bellowsOrder: string[]; phaseTimes: { p1: number; p2: number; p3: number; win: number }; slagThrown: number; slagHits: number; slagShot: number;
    slagDamage: number; rise: number; heartEnd: number; heartMin: number; gliderLosses: number; sorties: number; breathStarts: number[]; shots: number; deflects: number; slowShare: { p2: number; p3: number };
  } | null;
  m9?: { won: boolean; time: number; sealTimes: number[]; gliderLosses: number; flights: number; heartEnd: number; heartMin: number; waves: number; repeats: number; guards: number; guardKills: number; blocked: number; rebuildSec: number } | null;
  passage: { arriveTime: number; gateTime: number; wavesFaced: number; wavesSkipped: number; lootE: number; rewardsTaken: number; supplyCalm: number; supplyCombat: number; storedAtGate: number; heartEnd: number; heartGate: number; heartMin: number; won: boolean; /** Stufe und Räuber der Torwache (gateGrow) */ gateGrown: number; gateSize: number; /** QA-Nachbesserung: Fahrzeit bei Vorwarnung/Ende je Welle (Torwelle zuletzt) */ waveTimes: { wave: number; warn: number; end: number }[] } | null;
}

/** Fehlalarm: Folge-Fenster nach dem Ende einer Vorwarnung (s Sim) */
export const falseAlarmWindow = 20;
/** Vorwarnzeit: Drosselungen bis zu so vielen s nach einem Vorrang-Wechsel zählen gesondert (Folge des Wechsels) */
export const switchWindow = 5;
/**
 * M4 Nachbesserung B1 – Regel 'active' (situativ, mit Ermüdung der Überladung): Schild vor, solange eine Bombe fällt oder ein
 * Bomber ≤ range m (horizontal) vom Herz ist; ist die Überladung ermüdet (Kraft < 1), Abwehr vor, bis die Last auf
 * recoverShare × fatigueHold gesunken ist. Veränderbar für Messreihen.
 */
export const ACTIVE_RULE = { range: 25, recoverShare: 0.5, swarmRange: 0 };
/** Bot-Regeln (keine Spielwerte, darum nicht in tuning.ts): Bomber „nah“ (Regeln bomber60/active) bzw. Gegner nah für slowGreedy (m) */
export const BOMBER_NEAR_RANGE = 60;
export const SLOW_GREEDY_RANGE = 75;

const newCs = (): CircleStats => ({ throttled: 0, firstWarn: -1, firstThrottle: -1, lead: -1, leads: [], switchThr: 0, switchWarned: 0, warnTime: 0, warnOns: 0, preLeads: [], preTime: 0, preOns: 0, falseWarn: 0, falseWarnN: 0, warnEp: 0, falsePre: 0, falsePreN: 0, preEp: 0, falseWarnNb: 0, falseWarnNbN: 0, supplyAvg: 1, supplyMin: 1 });

let island: ReturnType<typeof createIsland> | null = null;
let nb: ReturnType<typeof createIsland> | null = null;

export async function runScenario(sc: Scenario): Promise<Result> {
  await initRapier();
  island ??= createIsland(3, 30, { plateau: 1.6, depth: 34 });
  const NI = TUNING.neighborIsland;
  nb ??= createIsland(NI.seed, NI.radius, { plateau: NI.plateau, depth: NI.depth });
  const place = neighborPlacement(island.edge, nb.edge, NI.angleDeg, NI.edgeGap);
  const nbPos = { x: place.x, y: NI.yOffset, z: place.z };
  const nbHeightAt = (x: number, z: number) => nb!.heightAt(x - nbPos.x, z - nbPos.z) + nbPos.y;
  const world = new RAPIER.World({ x: 0, y: TUNING.physics.gravity, z: 0 });
  const islandCollider = world.createCollider(RAPIER.ColliderDesc.trimesh(island.colliderVertices, island.colliderIndices));
  const heartBase = island.heightAt(0, 0);
  const sim = new BaseSim();
  sim.groundAt = island.heightAt;
  // M3.1: wie im Spiel (main.ts setzt beides außerhalb des Testmodus)
  sim.autoMaintenance = true;
  // Ruhebetrieb der Kuppeln nur in der Kampagne (Einzelwellen starten ohne Vorwarnung, Kuppeln wie hochgefahren)
  sim.calmRules = sc.calmRules ?? !!sc.campaign;
  if (sc.priority) sim.setPriority(sc.priority);
  // M7: Sturm erzwingen bzw. Dauerböe (Messung); ohne beides bleibt alles wie vorher (Wolkenmeer, Stufe 0)
  if (sc.storm || sc.gustAlways) sim.storm.forced = sc.storm ?? sc.gustAlways!;
  const gustRng = new Rng(sc.seed + 4049);
  let gustLeft = 0;
  const holdGust = () => {
    const st = sim.storm, G = TUNING.storm.gust;
    gustLeft -= TUNING.physics.fixedStep;
    if (gustLeft <= 0) {
      gustLeft = G.duration;
      st.dir = TUNING.storm.fromDeg + gustRng.range(-G.spreadDeg, G.spreadDeg);
      const a = (st.dir + 180) * DEG;
      st.ux = Math.cos(a); st.uz = Math.sin(a);
      res.storm.gusts++;
    }
    st.phase = 'blow'; st.t = G.duration / 2; st.env = 1; st.gustLevel = sc.gustAlways!; st.mul = 1;
  };
  const leeX = Math.cos((TUNING.storm.fromDeg + 180) * DEG), leeZ = Math.sin((TUNING.storm.fromDeg + 180) * DEG);
  const insideEdge = (x: number, z: number, edge: (a: number) => number) => Math.hypot(x, z) <= edge(Math.atan2(z, x));
  const bottoms = TUNING.build.sockets.map((s) => new THREE.Vector3(s.x, island!.heightAt(s.x, s.z) - 0.15, s.z));
  const combat = new CombatSim(sim, {
    groundAt: (x, z) => insideEdge(x, z, island!.edge) ? island!.heightAt(x, z) : insideEdge(x - nbPos.x, z - nbPos.z, nb!.edge) ? nbHeightAt(x, z) : null,
    heartBase,
    socketBase: (id) => bottoms[id].y,
  });
  if (sc.mission) sim.mission.id = sc.mission;
  const mission = new Mission(sim, combat);
  mission.paused = true;
  // M9 Korrekturrunde B1: Schüsse prallen an der Hülle der Glutesse ab (wie main.ts extraHit)
  const hullN = { nx: 0, ny: 1, nz: 0 };
  combat.extraHit = (ax, ay, az, bx, by, bz) => {
    const F = mission.forge;
    if (F.alive && F.castHull(ax, ay, az, bx, by, bz, 0, hullN) >= 0) { F.deflects++; return true; }
    return false;
  };
  for (const id of sc.remove ?? []) sim.demolish(id, { instant: true });
  for (const b of sc.builds ?? []) sim.build(b.socket, b.type, b.variant, { instant: true, free: true });
  if (sc.energy !== undefined) sim.setEnergy(sc.energy);
  if (sc.energyAdd) sim.setEnergy(sim.stored + sc.energyAdd);
  if (sc.heartHp !== undefined) sim.heartHp = sc.heartHp;
  for (const id of sc.autoOff ?? []) sim.setTurretAuto(id, false);

  const turrets = new Map<number, Turret>();
  const getTurret = (id: number) => {
    let t = turrets.get(id);
    if (!t) { t = new Turret(bottoms[id], Math.atan2(-bottoms[id].x, -bottoms[id].z), sim.sockets[id].variant === 'glut'); t.group.updateMatrixWorld(true); turrets.set(id, t); }
    return t;
  };
  const C = TUNING.combat;
  const runs = newAutoRuns(sim.sockets.length);
  const spreadRng = new Rng(sc.seed + 101);
  const spreadRnd = () => spreadRng.next();
  combat.rng.seed(sc.seed);
  const botRng = new Rng(sc.seed + 977);
  let botErrYaw = 0, botErrPitch = 0, botErrTimer = 0;
  const pivot = new THREE.Vector3();
  const losRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  const losN = { nx: 0, ny: 1, nz: 0 };
  const losFrom = (x: number, y: number, z: number) => {
    const o = pivot;
    const dx = x - o.x, dy = y - o.y, dz = z - o.z, d = Math.hypot(dx, dy, dz);
    if (d < 1e-3) return true;
    losRay.origin.x = o.x; losRay.origin.y = o.y; losRay.origin.z = o.z;
    losRay.dir.x = dx / d; losRay.dir.y = dy / d; losRay.dir.z = dz / d;
    if (islandCollider.castRay(losRay, d, true) >= 0) return false;
    // M9 Korrekturrunde B1: die Hülle der Glutesse verdeckt wie im Spiel
    return !(mission.forge.active && mission.forge.castHull(o.x, o.y, o.z, x, y, z, 0, losN) >= 0);
  };
  const lead = { x: 0, y: 0, z: 0, t: 0 };
  const shotDir = { x: 0, y: 0, z: 0 };
  const res: Result = {
    phase: '', heartDmg: 0, time: 0, kills: 0, escaped: 0, shots: { auto: 0, manned: 0, autoFree: 0 }, shotsAt: { auto: { swarmer: 0, bomber: 0, carrier: 0, soarer: 0, clamp: 0, forge: 0 }, manned: { swarmer: 0, bomber: 0, carrier: 0, soarer: 0, clamp: 0, forge: 0 } },
    hits: { auto: { swarmer: 0, bomber: 0, carrier: 0, soarer: 0, clamp: 0, forge: 0 }, manned: { swarmer: 0, bomber: 0, carrier: 0, soarer: 0, clamp: 0, forge: 0 } }, bySt: { approach: { shots: 0, hits: 0 }, circle: { shots: 0, hits: 0 } }, turretsLost: 0, buildingDmg: 0, energyEnd: 0, minEnergy: Infinity,
    circles: { defense: newCs(), shield: newCs(), maintenance: newCs() }, shieldSupplyAvg: 1, waves: [], heartEnd: 0, lostWave: 0,
    gliderHeldAtEnd: false, gliderRebuildStart: -1, switches: 0, shieldTime: 0, combats: 0, heartBy: { bomb: 0, bolt: 0, absorbed: 0 },
    hail: { bursts: 0, swarmerHits: 0, bomberHits: 0, bombsDowned: 0, energy: 0, byKind: {}, watchTime: 0, idleTime: 0, busyTime: 0 }, bombsDropped: 0, waveStats: [], kniffeDone: [], kniffLog: [],
    heartRepairDeferred: 0, calmIncome: 0, kniffSpent: 0, energyUsed: 0, rebuilt: 0, ambush: null, passage: null,
    storm: { gusts: 0, leeHits: 0, luvHits: 0, heartBombHits: 0, emberHits: 0, strikeHits: 0 }, lantern: null, rod: null, carrier: null,
    ember: null, vent: null, m6: null, m7: null, m8: null,
  };
  // M9: Fallzeit je Bombe (Abwurf bis Ende) und Schlot-Energie
  const bombBorn = new Map<number, number>();
  let fallSum = 0, fallN = 0, heartFall = 0, heartFallN = 0, ventE = 0;
  // Energieverbrauch messen: jede Abbuchung läuft über draw (Kreise der Weiche)
  {
    const draw = sim.draw.bind(sim);
    sim.draw = (c, amount, keep) => { const got = draw(c, amount, keep); res.energyUsed += got; return got; };
  }
  // M4: Kniffe von Beginn an
  if (sc.kniffe) {
    for (const id of KNIFF_IDS) {
      const n = sc.kniffe[id] ?? 0;
      if (n > 0) { sim.progress.learn(id, n); sim.progress.complete(id, n); }
    }
    sim.applyProgress();
  }
  const hailRuns = newHailRuns(sim.sockets.length);
  const hailShot = newHailShot();
  const tc = sc.reserveModel ? new TimeControl() : null;
  if (tc) tc.configureReserve(sim.reserveMax, sim.reserveRegen, true);
  let slowT = 0;
  const supSum = { defense: 0, shield: 0, maintenance: 0 }, supN = { defense: 0, shield: 0, maintenance: 0 };
  let shieldSum = 0, shieldN = 0;

  const autoCtx: AutoTurretCtx = { combat, sim, los: losFrom, rnd: spreadRnd, pivot };
  const autoShot = newAutoShot();

  /** M7 Stufe 4: Ziel-Regel des bemannten Bots gegen den Sturmträger (Teil in Automatik-Reichweite, freie Sicht) */
  const carrierPick = (): number => {
    const r = sc.carrierRule;
    if (!r || r === 'passive' || !mission.carrier.alive) return -1;
    const ok = (p: CarrierPart) => { const e = mission.carrier.part(p); return e && Math.hypot(e.x - pivot.x, e.y - pivot.y, e.z - pivot.z) <= C.autoTurret.range && losFrom(e.x, e.y, e.z) ? e.id : -1; };
    const near = (a: CarrierPart, b: CarrierPart) => {
      const x = ok(a), y = ok(b);
      if (x < 0 || y < 0) return x < 0 ? y : x;
      const ex = combat.get(x)!, ey = combat.get(y)!;
      return Math.hypot(ex.x - pivot.x, ex.z - pivot.z) <= Math.hypot(ey.x - pivot.x, ey.z - pivot.z) ? x : y;
    };
    let best = -1;
    if (r === 'hatchFirst') best = ok('hatch');
    if (best < 0 && r !== 'coreFirst') best = near('podL', 'podR');
    if (best < 0) best = ok('core');
    return best;
  };
  /** M9 M7: Bergungs-Bot unterwegs ⇒ bemannter Turm unbemannt (Automatik) */
  let botAway = false;
  type SPh = ReturnType<typeof soarerPhase>;
  const sph = (): Record<SPh, number> => ({ glide: 0, circle: 0, dive: 0, tumble: 0, carry: 0, leave: 0, pull: 0 });
  const soarerShots = sph(), soarerHits = sph(), soarerKills = sph();
  const stepTurret = (id: number, h: number) => {
    const t = getTurret(id);
    const run = runs[id];
    const s = sim.sockets[id];
    if (sc.manned !== id || botAway) {
      // Automatik: derselbe Schritt wie im Spiel (respektiert den Automatik-Schalter)
      const r = stepAutoTurret(run, t, s.variant!, s.auto && s.clamps === 0, h, autoCtx, autoShot);
      if (r.fired) {
        res.shots.auto++;
        if (r.starved) res.shots.autoFree++;
        const e = r.target;
        if (e) {
          res.shotsAt.auto[e.type]++;
          if (e.type === 'soarer') soarerShots[soarerPhase(e)]++;
          if (e.type === 'swarmer') res.bySt[e.state === 'approach' ? 'approach' : 'circle'].shots++;
        }
      }
      return;
    }
    // Bot-Spieler im bemannten Turm: Zielwahl wie die Automatik, Zielfehler wandert langsam (menschliches Nachführen)
    const A = C.autoTurret, T = TUNING.turret;
    let want = false;
    let e = run.target >= 0 ? combat.get(run.target) : null;
    if (!e) run.target = -1;
    run.timer -= h;
    if (run.timer <= 0) {
      run.timer += A.retarget;
      t.getPivot(pivot);
      run.target = autoTarget(pivot.x, pivot.y, pivot.z, combat.enemies, 0, 0, losFrom);
      const cp = carrierPick();
      if (cp >= 0 && !(run.target >= 0 && combat.get(run.target)?.type === 'bomber' && Math.hypot(combat.get(run.target)!.x, combat.get(run.target)!.z) <= A.bomberPriorityRange)) run.target = cp;
      e = run.target >= 0 ? combat.get(run.target) : null;
    }
    botErrTimer -= h;
    if (botErrTimer <= 0) { botErrTimer = 0.4; const n = (sc.mannedNoiseDeg ?? 1.0) * DEG; botErrYaw = botRng.range(-n, n); botErrPitch = botRng.range(-n, n) * 0.6; }
    if (e) {
      const o = t.getPivot(pivot);
      leadPoint(o.x, o.y, o.z, e.x, e.y, e.z, e.vx, e.vy, e.vz, T.projectileSpeed, lead);
      // M7 V2: der bemannte Bot sieht den Wimpel und hält die Böe vor (die Automatik nicht)
      if (sc.aimGust && sim.storm.env > 0) { const k = 0.5 * sim.storm.turretShotAccel * lead.t * lead.t; lead.x -= sim.storm.ux * k; lead.z -= sim.storm.uz * k; }
      const dx = lead.x - o.x, dy = lead.y - o.y + 0.5 * T.projectileGravity * lead.t * lead.t, dz = lead.z - o.z;
      const ang = anglesFromDir(dx, dy, dz);
      // Bot: führt wie ein Mensch mit (Vorsteuerung), aber mit wanderndem Zielfehler
      autoTrack(t.state, h, e.id, ang.yaw + botErrYaw, ang.pitch + botErrPitch);
      want = aimError(t.state, dx, dy, dz) < 3 * DEG;
    }
    else autoTrack(t.state, h, -1);
    rotateTurret(t.state, h, true);
    // derselbe Schritt wie main.ts: will feuern, darf nicht zahlen → Notbetrieb, Bedarf melden (Einnahme-Teilung)
    const { shot } = stepMannedTurret(t, s.variant!, h, want && s.clamps === 0, sim);
    if (shot) {
      if (e) res.shotsAt.manned[e.type]++;
      shotDir.x = shot.dir.x; shotDir.y = shot.dir.y; shotDir.z = shot.dir.z;
      combat.aimAssist(shot.origin.x, shot.origin.y, shot.origin.z, shotDir, T.aimAssistDeg);
      combat.fireShot(shot.origin.x, shot.origin.y, shot.origin.z, shotDir.x, shotDir.y, shotDir.z, { source: 'manned' });
      res.shots.manned++;
    }
  };

  // wie der E2E-Ablauf: 1 s vorlaufen, dann Welle ohne Vorwarnung
  const h = TUNING.physics.fixedStep;
  let simT = 0;
  /** Zeit seit Angriffsbeginn der laufenden Welle */
  let atk = -1;
  let scriptI = 0, shieldWarned = false, activeRest = false;
  let lastSwitch = -Infinity;
  const setPrio = (c: EnergyCircle) => { if (sim.priority !== c && sim.setPriority(c)) { res.switches++; lastSwitch = simT; } };
  /** je Welle: Beginn der laufenden Vorwarnung (simT, -1 = keine), Drosselung schon gezählt; Kampf im letzten Schritt */
  const wWarn = { defense: -1, shield: -1, maintenance: -1 }, wThr = { defense: false, shield: false, maintenance: false };
  const wPre = { defense: -1, shield: -1, maintenance: -1 };
  /** Fehlalarm: Einsätze je Kreis und Stufe [Beginn, Ende] (simT) und Drosselungs-Beginne */
  const eps = Object.fromEntries(CIRCLES.map((c) => [c, { warn: [] as [number, number][], pre: [] as [number, number][], thr: [] as number[], wOn: -1, pOn: -1, act: false }])) as Record<EnergyCircle, { warn: [number, number][]; pre: [number, number][]; thr: number[]; wOn: number; pOn: number; act: boolean }>;
  /** Notbetrieb-Schüsse der Automatik (simT) und Zählerstand im letzten Schritt */
  const nbShots: number[] = [];
  let nbLast = 0;
  let wasCombat = false;
  /** M4: Werkbank-Bot – nach der Herz-Reparatur den billigsten lernbaren Kniff */
  const kniffBot = () => {
    if (sc.kniffPolicy !== 'afterHeart' || mission.phase !== 'calm' || sim.progress.job || sim.heartRepairing) return;
    let best: KniffId | null = null, bestC = Infinity;
    for (const id of sim.progress.readyIds()) {
      if (sc.kniffNever?.includes(id)) continue;
      const c = kniffCost(id, sim.progress.done[id] + 1);
      if (c < bestC) { bestC = c; best = id; }
    }
    if (best && sim.startKniff(best)) res.kniffSpent += bestC;
  };
  /** M4: Zeitlupe-Bot (slowGreedy) und Reserve in Echtzeit */
  const reserveBot = () => {
    if (!tc) return;
    if (sc.slowGreedy) {
      let near = false;
      if (sim.inCombat) for (const e of combat.enemies) if (e.alive && Math.hypot(e.x, e.z) <= SLOW_GREEDY_RANGE) { near = true; break; }
      if (near && tc.step !== 'slow' && tc.reserve >= TUNING.time.reserve.minToActivate) tc.set('slow');
      else if (!near && tc.step === 'slow') tc.set('normal');
    }
    tc.updateReserve(h / (tc.step === 'slow' ? TUNING.time.slow : TUNING.time.normal), true);
    if (tc.step === 'slow' && mission.phase === 'attack') slowT += h;
  };
  /** Bauplan für den Wiederaufbau: Sockel → Typ (Start-Türme und builds) */
  const plan = new Map<number, BuildingType>();
  for (const s of sim.sockets) if (s.state === 'ready' && s.type) plan.set(s.id, s.type);
  const rebuildBot = () => {
    // M10: im langen Esse-Kampf baut der Bot auch zwischen zwei Einsätzen wieder auf (Gleiter am Steg, wie ein Spieler im Glühen)
    if (!sc.rebuildInCalm || (mission.phase !== 'calm' && !(sc.m10 && mission.forge.alive && !botAway))) return;
    for (const [id, type] of plan) {
      if (sim.sockets[id].state !== 'empty') continue;
      if (sim.canBuild(id, type, 'crystal') && sim.build(id, type, 'crystal')) res.rebuilt++;
    }
  };
  /** M5 Passage: Fahrthebel- und Reparatur-Bot (13.1) */
  const passageBot = () => {
    if (!sc.passage && !sc.m8) return;
    const v = sim.voyage, ph = mission.phase;
    if (sc.repairHeart !== false && ph === 'calm' && !sim.heartRepairing && sim.heartHp < TUNING.heart.hp - 1e-6) sim.repairHeart();
    const rule = sc.driveRule ?? 'fixed:cruise';
    if (rule.startsWith('fixed:')) v.drive = rule.slice(6) as 'drift' | 'cruise' | 'full';
    else if (rule === 'dash') { v.drive = 'full'; if (sim.priority !== 'maintenance') setPrio('maintenance'); }
    else {
      // Rhythmus (13.6, nur HUD-Angaben: Wellenzeile und Energieleiste): in Ruhe Volle Fahrt ab 60 % Speicher, sonst Fahrt;
      // ab Vorwarnung bis Wellenende Fahrt, unter 30 % Speicher Treiben
      const R = sc.rhythm ?? RHYTHM;
      const share = sim.stored / Math.max(1, sim.capacity);
      const wave = ph === 'warning' || ph === 'attack';
      v.drive = wave ? (share >= R.lowMin ? R.waveDrive : 'drift') : share >= R.fullMin ? 'full' : R.calmLow;
    }
  };
  /** M7 Stufe 3: Ladungs-Bot (lanternFirst / rhythm) – überschreibt die Vorrang-Regel, solange er eine Ladung abgeben will */
  const chargeWants = (): boolean => {
    if (!sc.lantern || sc.lantern === 'defense' || sim.rodCharges <= 0 || !mission.lanternOpen) return false;
    if (sc.lantern === 'lanternFirst') return true;
    let bomb = false;
    for (const b of combat.bombs) if (b.alive) { bomb = true; break; }
    // Kap. 26 Nachtrag: „wenn die Welle gerade beherrscht ist“ – im Kampf zusätzlich kein Bomber ≤ bomberRange m vom Herz
    if (!bomb && sim.inCombat) for (const e of combat.enemies) if (e.alive && e.type === 'bomber' && Math.hypot(e.x, e.z) <= RHYTHM_CHARGE.bomberRange) { bomb = true; break; }
    return !bomb && sim.stored > RHYTHM_CHARGE.stored * sim.capacity && sim.heartHp > RHYTHM_CHARGE.heart * TUNING.heart.hp;
  };
  /** Kap. 26.1: Reaktion auf den Energie-Hinweis (hintSwap) – 0 wartet, 1 Abriss läuft, 2 Bau begonnen */
  let swapSt = 0, hintAt = -1;
  const hintBot = () => {
    if (!sc.lantern) return;
    if (hintAt < 0 && mission.energyHint) hintAt = sim.mission.stats.time;
    const W = sc.hintSwap;
    if (!W) return;
    const so = sim.sockets[W.socket];
    if (swapSt === 0 && mission.energyHint && mission.phase === 'calm' && so.state === 'ready') { if (sim.demolish(W.socket)) swapSt = 1; }
    else if (swapSt === 1 && so.state === 'empty') {
      const key = `${W.type}:${W.variant}` as const;
      if (sim.belt.count(key) <= 0) sim.belt.add(key, 1);
      if (sim.build(W.socket, W.type, W.variant)) swapSt = 2;
    }
  };
  const bot = () => {
    hintBot();
    kniffBot();
    rebuildBot();
    reserveBot();
    passageBot();
    if (sc.lantern && mission.phase !== 'attack') {
      // Ruhe: Ladung abgeben (Wartung) bzw. zurück auf Abwehr
      if (chargeWants()) setPrio('maintenance'); else if (sim.priority === 'maintenance') setPrio('defense');
      if (sc.repairHeartInCalm && mission.phase === 'calm' && !sim.heartRepairing && sim.heartHp < TUNING.heart.hp - 1e-6) sim.repairHeart();
    }
    if (mission.phase !== 'attack') return;
    if (chargeWants()) { setPrio('maintenance'); return; }
    const sp = sc.priorityScript;
    while (sp && scriptI < sp.length && sp[scriptI].t <= atk + 1e-9) setPrio(sp[scriptI++].priority);
    if (sc.priorityRule === 'active') {
      const P = TUNING.build.buildings.pylon;
      if (sim.boostStamina < 1) activeRest = true;
      else if (activeRest && sim.boostStrain <= ACTIVE_RULE.recoverShare * P.fatigueHold) activeRest = false;
      let threat = false;
      for (const b of combat.bombs) if (b.alive) { threat = true; break; }
      if (!threat) for (const e of combat.enemies) if (e.alive && Math.hypot(e.x, e.z) <= (e.type === 'bomber' ? ACTIVE_RULE.range : ACTIVE_RULE.swarmRange)) { threat = true; break; }
      setPrio(threat && !activeRest ? 'shield' : 'defense');
    } else if (sc.priorityRule === 'bomber60') {
      let near = false;
      for (const e of combat.enemies) if (e.alive && e.type === 'bomber' && Math.hypot(e.x, e.z) <= BOMBER_NEAR_RANGE) { near = true; break; }
      setPrio(near ? 'shield' : 'defense');
    } else if (sc.priorityRule === 'shieldOnWarn' && !shieldWarned && sim.circle('shield').pre) { shieldWarned = true; setPrio('shield'); }
    if (sc.gliderDestroyedAt !== undefined && Math.abs(atk - sc.gliderDestroyedAt) < h / 2) {
      sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: TUNING.glider.rebuildTime, held: false };
    }
    if (sc.repairHeartAt !== undefined && Math.abs(atk - sc.repairHeartAt) < h / 2) sim.repairHeart();
  };
  /** M8: Abschüsse von Krampen – Abstand vom Herz (m) und Quelle */
  const clampKillR: number[] = [], clampKillBy: Record<string, number> = {};
  let gateGrown = -1, gateSize = -1, destroyedN = 0;
  const waveTimes: { wave: number; warn: number; end: number }[] = [];
  let lootE = 0, rewardsTaken = 0, gateTime = -1, storedAtGate = -1, wavesFaced = 0, heartGate = -1, heartMin = Infinity;
  const supC = { calm: 0, calmN: 0, combat: 0, combatN: 0 };
  const step = () => {
    simT += h;
    if (atk >= 0) atk += h;
    bot();
    sim.beginStep(h);
    for (const s of sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'turret') { turrets.delete(s.id); continue; }
      stepTurret(s.id, h);
    }
    // M4 5: Hageltürme – derselbe Schritt wie im Spiel
    for (const s of sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'hailTower') continue;
      const hr = hailRuns[s.id];
      if (mission.phase === 'attack') { if (hr.watch) res.hail.watchTime += h; else if (hr.kind === null) res.hail.idleTime += h; else res.hail.busyTime += h; }
      if (stepHail(hr, s, h, combat, sim, hailShot).fired) {
        res.hail.bursts++;
        res.hail.byKind[hr.kind ?? 'none'] = (res.hail.byKind[hr.kind ?? 'none'] ?? 0) + 1;
        if (!hailRuns[s.id].starved) res.hail.energy += TUNING.combat.hail.energyPerBurst;
      }
    }
    if (mission.phase === 'calm') res.calmIncome += sim.productionRate() * h;
    if (sc.m6 || sc.m7) for (const s of sim.sockets) if (s.state === 'ready' && s.type === 'vent') ventE += sim.ventOutput(s) * h;
    if (sc.gustAlways) holdGust();
    // M9 8.2: Krampen zielen auf den bemannten Turm (wie main.ts: nur solange der Bot im Turm sitzt)
    combat.manned = sc.manned !== undefined && !botAway ? sc.manned : -1;
    combat.step(h);
    if (sc.holdHeart && sim.heartHp < 1) sim.heartHp = 1;
    mission.step(h);
    mission.reportThreat();
    sim.endStep(h);
    if (sc.passage) heartMin = Math.min(heartMin, sim.heartHp);
    if (sc.passage && sim.voyage.trip && sim.voyage.driveActive) {
      if (sim.inCombat) { supC.combat += sim.voyage.trip.supply; supC.combatN++; } else { supC.calm += sim.voyage.trip.supply; supC.calmN++; }
    }
    sc.probe?.(sim, atk, simT);
    if (sc.trace) for (const ev of sim.events) if (ev.kind === 'circleWarn' || ev.kind === 'circleThrottled') sc.trace.push(`${atk.toFixed(1)} W${sim.mission.wavesDone + 1} E${sim.stored.toFixed(0)} net${sim.netSmoothed.toFixed(1)} ${sim.priority[0]} ${ev.kind} ${ev.circle}`);
    for (const ev of sim.events) {
      if (ev.kind === 'destroyed') destroyedN++;
      const calmIdx = sim.mission.wavesDone;
      if (ev.kind === 'kniffLearned') {
        const have = res.kniffLog.reduce((m, q) => (q.id === ev.id ? Math.max(m, q.level) : m), sc.kniffe?.[ev.id] ?? 0);
        for (let l = have + 1; l <= sim.progress.learned[ev.id]; l++) res.kniffLog.push({ id: ev.id, level: l, learnCalm: calmIdx, doneCalm: -1 });
      } else if (ev.kind === 'kniffDone') {
        while (res.kniffeDone.length <= calmIdx) res.kniffeDone.push(0);
        res.kniffeDone[calmIdx]++;
        const e = res.kniffLog.find((q) => q.id === ev.id && q.level === ev.level);
        if (e) e.doneCalm = calmIdx;
        if (tc && (ev.id === 'reserve' || ev.id === 'regen')) tc.configureReserve(sim.reserveMax, sim.reserveRegen);
      }
    }
    sim.events.length = 0;
    for (const ev of combat.events) {
      if (sc.trace && (ev.kind === 'bombDropped' || (ev.kind === 'kill' && ev.type === 'bomber') || (ev.kind === 'damage' && ev.target.kind !== 'socket') )) sc.trace.push(`${atk.toFixed(1)} E${sim.stored.toFixed(0)} ${sim.priority[0]} ${ev.kind} ${'x' in ev ? `${ev.x.toFixed(0)},${ev.z.toFixed(0)}` : ''} ${ev.kind === 'damage' ? ev.amount.toFixed(0) : ''}`);
      if (ev.kind === 'kill' && ev.type === 'clamp') { clampKillR.push(Math.hypot(ev.x, ev.z)); clampKillBy[ev.source] = (clampKillBy[ev.source] ?? 0) + 1; }
      if (ev.kind === 'kill') { lootE += ev.loot; mission.countKill(ev.wave); if (tc && ev.source !== 'script') tc.reserve = Math.min(tc.reserveMax, tc.reserve + TUNING.time.reserve.killBonus[ev.type]); }
      else if (ev.kind === 'enemyHit' && ev.source === 'hail') res.hail[ev.type === 'swarmer' ? 'swarmerHits' : 'bomberHits']++;
      else if (ev.kind === 'bombDropped') {
        res.bombsDropped++;
        if (sc.m6) {
          if (sim.ember.bells.some((q) => q.on && Math.hypot(ev.x - q.x, ev.z - q.z) < q.r)) { heartFall += ev.fallTime; heartFallN++; }
        }
      }
      else if (ev.kind === 'bombIntercepted') res.hail.bombsDowned++;
      else if (ev.kind === 'escaped') mission.countEscaped(1, ev.wave);
      else if (ev.kind === 'enemyHit' && (ev.source === 'auto' || ev.source === 'manned')) {
        res.hits[ev.source][ev.type]++;
        const en = combat.enemies.find((q) => q.id === ev.id);
        if (ev.source === 'auto' && ev.type === 'soarer' && en) { soarerHits[soarerPhase(en)]++; if (ev.kill) soarerKills[soarerPhase(en)]++; }
        if (ev.source === 'auto' && ev.type === 'swarmer' && en) res.bySt[en.state === 'approach' ? 'approach' : 'circle'].hits++;
      }
      else if (ev.kind === 'damage' && ev.target.kind === 'socket') {
        res.buildingDmg += ev.amount;
        // Stufe 3: nur Bomben- und Funkenflug-Treffer (vorher zählten Blitze mit – Schaden 60 > Bolzen, V3 × 0,31 war ein Messfehler)
        if (ev.src === 'bomb' || ev.src === 'ember') { if (ev.x * leeX + ev.z * leeZ > 0) res.storm.leeHits++; else res.storm.luvHits++; if (ev.src === 'ember') res.storm.emberHits++; }
        if (ev.src === 'strike') res.storm.strikeHits++;
      }
      else if (ev.kind === 'damage' && ev.target.kind === 'heart') {
        const bomb = ev.amount + ev.absorbed > TUNING.enemies.swarmer.boltDamage + 0.5;
        if (bomb) res.storm.heartBombHits++;
        res.heartBy[bomb ? 'bomb' : 'bolt'] += ev.amount;
        res.heartBy.absorbed += ev.absorbed;
      }
    }
    combat.events = [];
    if (sc.m6) {
      for (const q of combat.bombs) if (q.alive && !bombBorn.has(q.serial)) bombBorn.set(q.serial, simT - q.age);
      for (const [serial, t0] of bombBorn) {
        if (combat.bombs.some((q) => q.alive && q.serial === serial)) continue;
        fallSum += simT - t0; fallN++; bombBorn.delete(serial);
      }
    }
    for (const ev of mission.events) {
      if (ev.kind === 'attack' || ev.kind === 'sideAttack') { atk = 0; scriptI = 0; shieldWarned = false; }
      if (ev.kind === 'sideEnd') res.ambush = { outcome: ev.outcome, time: atk, plunderE: ev.plunderE, plunderRelic: ev.plunderRelic };
      if (ev.kind === 'warning' && sc.passage && ev.wave < mission.wavesTotal) wavesFaced++;
      if (ev.kind === 'warning' && (sc.passage || sc.m8)) waveTimes.push({ wave: ev.wave, warn: sim.mission.passage?.time ?? -1, end: -1 });
      if (ev.kind === 'waveEnd' && (sc.passage || sc.m8)) { const w = waveTimes.find((q) => q.wave === ev.wave && q.end < 0); if (w) w.end = sim.mission.passage?.time ?? -1; }
      if (ev.kind === 'waveEnd' && sc.passage) {
        for (const r of ev.rewards) { if (r.kind === 'energy') lootE += r.amount; else rewardsTaken++; }
        if (ev.wave === mission.wavesTotal) heartGate = sim.heartHp;
      }
      if (ev.kind === 'gate' && sc.passage) {
        gateTime = sim.mission.passage?.time ?? -1; storedAtGate = sim.stored; gateGrown = ev.grown; gateSize = ev.size;
        if (sc.starveAtGate) {
          for (const s of sim.sockets) if (s.state === 'ready' && (s.type === 'generator' || s.type === 'windmill')) sim.demolish(s.id, { instant: true });
          sim.setEnergy(0);
        }
      }
    }
    mission.events = [];
    // Vorwarnzeit: Welle beginnt mit dem Kampf (Vorwarnungs-Phase oder direkt Angriff)
    if (sim.inCombat && !wasCombat) { res.combats++; for (const c of CIRCLES) { wWarn[c] = wPre[c] = -1; wThr[c] = false; } }
    if (res.shots.autoFree > nbLast) { nbShots.push(simT); nbLast = res.shots.autoFree; }
    for (const c of CIRCLES) {
      // Fehlalarm: Einsätze beider Stufen und Drosselungs-Beginne über den ganzen Lauf
      const k = sim.circle(c), e = eps[c];
      if (k.active && !e.act) e.thr.push(simT);
      e.act = k.active;
      if (k.warn && e.wOn < 0) e.wOn = simT; else if (!k.warn && e.wOn >= 0) { e.warn.push([e.wOn, simT]); e.wOn = -1; }
      if (k.pre && e.pOn < 0) e.pOn = simT; else if (!k.pre && e.pOn >= 0) { e.pre.push([e.pOn, simT]); e.pOn = -1; }
    }
    wasCombat = sim.inCombat;
    if (sim.inCombat) {
      for (const c of CIRCLES) {
        const k = sim.circle(c), st = res.circles[c];
        if (k.active && !wThr[c]) {
          wThr[c] = true;
          const l = wWarn[c] >= 0 ? simT - wWarn[c] : 0;
          if (simT - lastSwitch > switchWindow) {
            st.leads.push(l); st.lead = st.lead < 0 ? l : Math.min(st.lead, l);
            st.preLeads.push(wPre[c] >= 0 ? simT - wPre[c] : 0);
          } else {
            // Drosselung als Folge eines Vorrang-Wechsels (auch im selben Schritt): Vorwarnung (Stufe 2) spätestens ab dem Wechsel?
            st.switchThr++;
            if (wWarn[c] >= 0 && l >= simT - lastSwitch - 2 * h) st.switchWarned++;
          }
        }
        // laufende Vorwarnung merken (warn erlischt im Schritt der Drosselung – deshalb erst nach der Auswertung)
        if (k.warn) { st.warnTime += h; if (wWarn[c] < 0) { wWarn[c] = simT; st.warnOns++; } } else if (!k.active) wWarn[c] = -1;
        if (k.pre) { st.preTime += h; if (wPre[c] < 0) { wPre[c] = simT; st.preOns++; } } else if (!k.active) wPre[c] = -1;
      }
    }
    if (sc.infiniteEnergy) sim.setEnergy(sim.capacity);
    res.minEnergy = Math.min(res.minEnergy, sim.stored);
    if (mission.phase === 'attack' && atk >= 0) {
      for (const c of CIRCLES) {
        const k = sim.circle(c), st = res.circles[c];
        if (k.warn && st.firstWarn < 0) st.firstWarn = atk;
        if (k.active) { st.throttled += h; if (st.firstThrottle < 0) st.firstThrottle = atk; }
        if (k.demand > TUNING.energy.priority.demandMin) { supSum[c] += k.supply; supN[c]++; st.supplyMin = Math.min(st.supplyMin, k.supply); }
      }
      for (const s of sim.sockets) if (s.state === 'ready' && s.type === 'pylon' && s.on) { shieldSum += s.supply * s.spin; shieldN++; }
      res.gliderHeldAtEnd = !!sim.glider.held;
      if (sim.priority === 'shield') res.shieldTime += h;
    }
  };
  for (let i = 0; i < 60; i++) step();
  const towers0 = sim.sockets.filter((s) => s.state === 'ready' && s.type === 'turret').length;
  const hp0 = sim.heartHp;
  const maxT = sc.maxTime ?? 200;
  let t = 0;
  const runAttack = () => {
    const hpW = sim.heartHp;
    const thr0 = { defense: res.circles.defense.throttled, shield: res.circles.shield.throttled, maintenance: res.circles.maintenance.throttled };
    const bd0 = res.buildingDmg, bombs0 = res.bombsDropped, down0 = res.hail.bombsDowned, slow0 = slowT, used0 = res.energyUsed;
    let minE = sim.stored, incSum = 0;
    const waveNo = sim.mission.wavesDone + 1;
    t = 0;
    while (mission.phase === 'attack' && t < maxT) { step(); t += h; minE = Math.min(minE, sim.stored); incSum += sim.productionRate() * h; }
    res.waves.push({ wave: sim.mission.wavesDone + (mission.phase === 'attack' || mission.phase === 'lost' ? 1 : 0), phase: mission.phase, heartDmg: Math.round(hpW - sim.heartHp), energyEnd: Math.round(sim.stored) });
    res.waveStats.push({
      wave: waveNo,
      throttle: { defense: res.circles.defense.throttled - thr0.defense, shield: res.circles.shield.throttled - thr0.shield, maintenance: res.circles.maintenance.throttled - thr0.maintenance },
      slowShare: t > 0 ? (slowT - slow0) / t : 0, buildingDmg: res.buildingDmg - bd0, heartDmg: hpW - sim.heartHp,
      bombs: res.bombsDropped - bombs0, downed: res.hail.bombsDowned - down0, energyEnd: sim.stored,
      used: res.energyUsed - used0, time: t, minEnergy: minE, income: t > 0 ? incSum / t : 0,
    });
  };
  if (sc.m8) {
    // M9 8.3: Aschestrom L→M – wie im Spiel nach dem Sieg in Mission 7 am Basaltwald (L)
    sim.missionsWon = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7'];
    sim.campaign.chapter2.unlocked = true;
    sim.voyage.node = 'L';
    sim.voyage.visited = ['A', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L'];
    sim.voyage.driveUnlocked = true;
    sim.collected.add('E1');
    sim.mission.id = 'm8';
    mission.begin('m8');
    sim.voyage.depart('M', undefined, true);
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    if (tc) tc.configureReserve(sim.reserveMax, sim.reserveRegen, true);
    const CB = CLAMP_BOT, home = sim.sockets[sc.manned ?? 0];
    // Lösen-Bot: 0 bereit, react = Reaktion läuft, go = unterwegs (Plan: Sockel, Ankunftszeit)
    let react = -1, trips = 0, away = 0, walkT = 0, curX = home.x, curZ = home.z, target = -1, back = false;
    const clampBot = () => {
      if (sc.m8 !== 'free' || mission.phase === 'won' || mission.phase === 'lost') return;
      const any = () => { let b = -1, bd = Infinity; for (const s of sim.sockets) if (s.clamps > 0) { const d = Math.hypot(s.x - curX, s.z - curZ); if (d < bd) { bd = d; b = s.id; } } return b; };
      if (!botAway) {
        if (any() < 0) { react = -1; return; }
        if (react < 0) react = CB.react;
        react -= h;
        if (react > 0) return;
        botAway = true; trips++; curX = home.x; curZ = home.z; target = -1; back = false; walkT = CB.exit;
      }
      away += h;
      walkT -= h;
      if (walkT > 0) return;
      if (target >= 0) {
        // angekommen und gehalten: eine Krampe lösen
        if (sim.sockets[target].clamps > 0) { combat.freeClamp(target); chapter2Freed++; }
        target = -1;
      }
      if (back) { botAway = false; react = -1; return; }
      const nx = any();
      if (nx < 0) {
        back = true; walkT = Math.hypot(home.x - curX, home.z - curZ) / CB.walk + CB.exit; curX = home.x; curZ = home.z;
        return;
      }
      const so = sim.sockets[nx];
      walkT = Math.max(0, Math.hypot(so.x - curX, so.z - curZ) - TUNING.enemies.clamp.freeRange) / CB.walk + TUNING.enemies.clamp.freeHold + botRng.range(0, CB.jitter);
      curX = so.x; curZ = so.z; target = nx;
    };
    let chapter2Freed = 0, heartMin8 = sim.heartHp, blockSec = 0, landedDome = 0, lostSec = 0, clampDestroyed = 0;
    const clampHad = sim.sockets.map(() => false), clampLost = sim.sockets.map(() => false);
    const byTarget: Record<string, number> = {};
    const L0 = combat.clampStats.latched;
    const maxP = (sc.passageMaxTime ?? 1500) / h;
    let mt = 0, waves = 0;
    for (let guard = 0; guard < maxP; guard++) {
      if (sc.m8Prio && sim.inCombat) setPrio(sc.m8Prio);
      clampBot();
      const lat0 = combat.clampStats.latched;
      const w0 = sim.mission.phase;
      step();
      if (w0 !== 'warning' && sim.mission.phase === 'warning') waves++;
      if (combat.clampStats.latched > lat0) {
        // neue Landungen: Ziel und Kuppelbereich zählen
        for (let i = 0; i < combat.latches.length; i++) {
          const l = combat.latches[i];
          if (!l.alive || l.age > h * 1.5) continue;
          const so = sim.sockets[l.socket];
          byTarget[so.type ?? '-'] = (byTarget[so.type ?? '-'] ?? 0) + 1;
          if (sim.sockets.some((q) => q.type === 'pylon' && q.state === 'ready' && Math.hypot(q.x - so.x, q.z - so.z) <= TUNING.build.buildings.pylon.radius)) landedDome++;
        }
      }
      for (const s of sim.sockets) {
        if (s.clamps > 0) blockSec += h;
        // Korrekturrunde 4c: von Krampen zerstörte Gebäude zählen bis zum Wiederaufbau als Ausfall
        if (clampHad[s.id] && s.state !== 'ready' && !clampLost[s.id]) { clampLost[s.id] = true; clampDestroyed++; }
        else if (s.state === 'ready') clampLost[s.id] = false;
        if (clampLost[s.id]) lostSec += h;
        clampHad[s.id] = s.clamps > 0;
      }
      heartMin8 = Math.min(heartMin8, sim.heartHp);
      if (tc && Math.abs(tc.reserveMax - sim.reserveMax) > 1e-9) tc.configureReserve(sim.reserveMax, sim.reserveRegen);
      if (mission.phase === 'won' || mission.phase === 'lost') break;
      mt += h;
    }
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    const cs = combat.clampStats;
    res.m8 = {
      won: mission.phase === 'won', time: mt, waves, skipped: sim.mission.passage?.skipped.length ?? 0, heartMin: heartMin8,
      spawned: cs.spawned, landed: cs.latched - L0, freed: chapter2Freed, repelled: cs.repelled, kills: cs.kills, blockSec, lostSec, destroyed: clampDestroyed, damage: cs.damage, trips, away,
      landedDome, byTarget, killR: clampKillR, killBy: clampKillBy, waveTimes,
    };
    t = mt;
  } else if (sc.m9) {
    // M9 9.2: Kalte Siegel am Siegelriff – wie im Spiel nach dem Sieg in Mission 8
    sim.missionsWon = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'];
    sim.campaign.chapter2.unlocked = true;
    sim.voyage.node = 'M';
    sim.voyage.visited = ['A', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L', 'M'];
    sim.voyage.driveUnlocked = true;
    sim.collected.add('E1');
    sim.mission.id = 'm9';
    mission.begin('m9');
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    if (tc) tc.configureReserve(sim.reserveMax, sim.reserveRegen, true);
    const SB = SEAL_BOT;
    let lastCycle = -1, trip = 0, tripT = 0, touch = 0, seal = -1, flights = 0, losses = 0, guardKills = 0, rebuildSec = 0, heartMin9 = sim.heartHp, waves9 = 0;
    const sealTimes: number[] = [];
    const sealsLeft = (d: { east: boolean; south: boolean; north: boolean }) => (d.east ? 0 : 1) + (d.south ? 0 : 1) + (d.north ? 0 : 1);
    const fightCalm = () => {
      let n = 0;
      for (const e of combat.enemies) {
        if (!e.alive || e.guard >= 0) continue;
        n++;
        if (e.type === 'bomber' && Math.hypot(e.x, e.z) <= SB.bomberRange) return false;
      }
      return n <= SB.calmEnemies;
    };
    const sealBot = () => {
      const S9 = mission.sealData;
      // Herz-Reparatur in der Ruhe (wie der Passagen-Bot)
      if (sc.repairHeartInCalm && mission.phase === 'calm' && !sim.heartRepairing && sim.heartHp < TUNING.heart.hp - 1e-6) sim.repairHeart();
      if (sc.m9 !== 'bot' || !S9 || mission.phase === 'won' || mission.phase === 'lost') return;
      if (sim.glider.state === 'rebuilding') { rebuildSec += h; if (!sim.glider.held) { /* läuft */ } else sim.orderGlider(); }
      if (trip > 0) {
        tripT += h;
        if (seal >= 0 && tripT >= touch) {
          // am Ring: Wächter abschießen (Zeit schon in der Flugdauer), dann Durchflug – oder der Gleiter geht verloren
          let had = 0;
          for (const e of combat.enemies) if (e.alive && e.type === 'soarer' && e.guard === seal) { had++; if (combat.damageEnemy(e.id, 1e6, 'glider')) guardKills++; }
          if (botRng.next() < (had > 0 ? SB.lossGuard : SB.lossBase)) {
            losses++; lastCycle = -1;
            sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: sim.gliderShop().rebuildTime, held: false };
            trip = 0; botAway = false; seal = -1;
            return;
          }
          if (mission.closeSeal(seal)) sealTimes.push(sim.mission.stats.time);
          seal = -1;
        }
        if (tripT >= trip) { trip = 0; botAway = false; }
        return;
      }
      if (sim.glider.state !== 'docked') return;
      const next = [0, 1, 2].find((i) => !S9[(['east', 'south', 'north'] as const)[i]]);
      if (next === undefined) return;
      if (sealsLeft(S9) === 1 && sim.heartHp < SB.lastSealHeart * TUNING.heart.hp) return;
      let guards = 0;
      for (const e of combat.enemies) if (e.alive && e.type === 'soarer' && e.guard === next) guards++;
      const dur = SB.time[next] + botRng.range(-SB.jitter, SB.jitter) + (next === 2 ? botRng.range(SB.pulseWait[0], SB.pulseWait[1]) : 0) + guards * SB.guardKill;
      // ein Flug je Wellen-Zyklus (Ruhe + Angriff derselben Welle), wie der Bergungs-Bot in M7: zuerst in der Ruhe, sonst im Angriff
      // bei beherrschter Lage; ein abgebrochener Flug (Gleiter verloren) darf im selben Zyklus wiederholt werden
      if (lastCycle === sim.mission.wavesDone + (S9.final ? 100 : 0)) return;
      const calm = mission.phase === 'calm';
      if (calm ? sim.mission.timer < dur * SB.touchAt : !(mission.phase === 'attack' && fightCalm())) return;
      trip = dur; tripT = 0; touch = dur * SB.touchAt; seal = next; flights++; botAway = true; lastCycle = sim.mission.wavesDone + (S9.final ? 100 : 0);
    };
    // Krampen lösen wie der M8-Bot (free), solange der Gleiter nicht fliegt
    const CB = CLAMP_BOT, home = sim.sockets[sc.manned ?? 0];
    let react = -1, walkT = 0, curX = home.x, curZ = home.z, target = -1, back = false, freeing = false;
    const clampBot = () => {
      if (trip > 0 || mission.phase === 'won' || mission.phase === 'lost') return;
      const any = () => { let b = -1, bd = Infinity; for (const so of sim.sockets) if (so.clamps > 0) { const d = Math.hypot(so.x - curX, so.z - curZ); if (d < bd) { bd = d; b = so.id; } } return b; };
      if (!freeing) {
        if (any() < 0) { react = -1; return; }
        if (react < 0) react = CB.react;
        react -= h;
        if (react > 0) return;
        freeing = true; botAway = true; curX = home.x; curZ = home.z; target = -1; back = false; walkT = CB.exit;
      }
      walkT -= h;
      if (walkT > 0) return;
      if (target >= 0) { if (sim.sockets[target].clamps > 0) combat.freeClamp(target); target = -1; }
      if (back) { freeing = false; botAway = false; react = -1; return; }
      const nx = any();
      if (nx < 0) { back = true; walkT = Math.hypot(home.x - curX, home.z - curZ) / CB.walk + CB.exit; curX = home.x; curZ = home.z; return; }
      const so = sim.sockets[nx];
      walkT = Math.max(0, Math.hypot(so.x - curX, so.z - curZ) - TUNING.enemies.clamp.freeRange) / CB.walk + TUNING.enemies.clamp.freeHold + botRng.range(0, CB.jitter);
      curX = so.x; curZ = so.z; target = nx;
    };
    const maxM = (sc.m9MaxTime ?? 1800) / h;
    for (let guard = 0; guard < maxM; guard++) {
      if (!freeing) sealBot();
      clampBot();
      const w0 = sim.mission.phase;
      step();
      if (w0 !== 'warning' && sim.mission.phase === 'warning') waves9++;
      heartMin9 = Math.min(heartMin9, sim.heartHp);
      if (tc && Math.abs(tc.reserveMax - sim.reserveMax) > 1e-9) tc.configureReserve(sim.reserveMax, sim.reserveRegen);
      if (mission.phase === 'won' || mission.phase === 'lost') break;
    }
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    res.m9 = {
      won: mission.phase === 'won', time: sim.mission.stats.time, sealTimes, gliderLosses: losses, flights, heartEnd: sim.heartHp, heartMin: heartMin9,
      waves: waves9, repeats: sim.mission.seals?.repeats ?? 0, guards: combat.soarerStats.guards, guardKills, blocked: 0, rebuildSec,
    };
    t = sim.mission.stats.time;
  } else if (sc.m10) {
    // M9 10.5: Die kalte Esse am Essengrund – wie im Spiel nach dem Sieg in Mission 9
    sim.missionsWon = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'];
    sim.campaign.chapter2.unlocked = true;
    sim.voyage.node = 'N';
    sim.voyage.visited = ['A', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'];
    sim.voyage.driveUnlocked = true;
    sim.collected.add('E1');
    sim.mission.id = 'm10';
    mission.begin('m10');
    combat.hailIgnoresSlag = !!sc.slagNoHail;
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    if (tc) tc.configureReserve(sim.reserveMax, sim.reserveRegen, true);
    const FB = FORGE_BOT, F = mission.forge, G = TUNING.glider.gun;
    const fp = { x: 0, y: 0, z: 0 };
    let gunT = 0, shotsAtForge = 0;
    // V23: Atem-Beginne vor dem Zurücksetzen der Esse (Sieg) sichern
    const breathLog: number[] = [];
    /** echter MG-Schuss aus der Anflug-Lage des Bots auf Teil p (Takt gun.interval; Anteil share der Zeit auf dem Ziel) */
    const shootAt = (p: ForgePart, share: number) => {
      gunT -= h;
      if (gunT > 0) return;
      gunT += G.interval;
      if (botRng.next() >= share) return;
      F.partPos(p, fp);
      let ox: number, oy: number, oz: number;
      if (p === 'core') {
        const d = Math.hypot(fp.x, fp.z) || 1;
        ox = fp.x - fp.x / d * FB.coreBack; oy = fp.y + FB.coreUp; oz = fp.z - fp.z / d * FB.coreBack;
      } else {
        const dx = fp.x - F.x, dz = fp.z - F.z, d = Math.hypot(dx, dz) || 1;
        ox = fp.x + dx / d * FB.bellowOut; oy = fp.y + FB.bellowUp; oz = fp.z + dz / d * FB.bellowOut;
      }
      // Richtung zum Ziel, um bis zu errDeg gestreut (Kegel um die Sichtlinie)
      const L = Math.hypot(fp.x - ox, fp.y - oy, fp.z - oz) || 1;
      const ddx = (fp.x - ox) / L, ddy = (fp.y - oy) / L, ddz = (fp.z - oz) / L;
      let ux = -ddz, uz = ddx;
      const ul = Math.hypot(ux, uz);
      if (ul < 1e-6) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }
      // v = u × d
      const vx = -uz * ddy, vy = uz * ddx - ux * ddz, vz = ux * ddy;
      const e = Math.tan(FB.errDeg * DEG * Math.sqrt(botRng.next())), a = botRng.next() * Math.PI * 2, ca = Math.cos(a) * e, sa = Math.sin(a) * e;
      const dx = ddx + ux * ca + vx * sa, dy = ddy + vy * sa, dz = ddz + uz * ca + vz * sa;
      const n = Math.hypot(dx, dy, dz);
      combat.fireShot(ox, oy, oz, dx / n, dy / n, dz / n, { source: 'glider', damage: G.damage, speed: G.speed, life: G.life, gravity: 0 });
      shotsAtForge++;
    };
    let trip = 0, tripT = 0, losses = 0, sorties = 0, heartMin10 = sim.heartHp, windowSeen = -1, firing = false, inWindow = false, stayed = 0;
    const ph = { p1: -1, p2: -1, p3: -1, win: -1 };
    let slowP2 = 0, slowP3 = 0, tP2 = 0, tP3 = 0;
    const lose = () => {
      losses++; firing = false; inWindow = false; stayed = 0; trip = 0; botAway = false;
      sim.glider = { state: 'rebuilding', hp: 0, rebuildLeft: sim.gliderShop().rebuildTime, held: false };
    };
    const forgeBot = () => {
      if (sc.repairHeartInCalm && mission.phase === 'calm' && !sim.heartRepairing && sim.heartHp < TUNING.heart.hp - 1e-6) sim.repairHeart();
      if (sim.glider.state === 'rebuilding' && sim.glider.held) sim.orderGlider();
      if (sc.m10 !== 'gliderPhase2' || mission.phase !== 'attack' || !F.alive) { if (trip > 0 && !F.alive) { trip = 0; botAway = false; firing = false; } return; }
      if (trip > 0) {
        tripT += h;
        if (F.phase === 2) {
          // im Atemfenster: auf den ersten offenen Balg schießen (nach dem Zielen)
          if (firing && F.breath === 'breathe') inWindow = true;
          if (firing && tripT >= FB.dive && F.breath === 'breathe' && F.ct - F.glowLen() >= FB.aim) {
            for (const p of ['bN', 'bE', 'bS', 'bW'] as const) { if (F.part(p)) { shootAt(p, FB.onTarget); break; } }
          }
          // Fenster vorbei: Verlustwurf; zurück über die Säule nach stay Fenstern (dazwischen bleibt er unten, Schlacke und Sog meidend)
          if (firing && inWindow && F.breath === 'glow') {
            inWindow = false; stayed++;
            if (botRng.next() < FB.loss) { lose(); return; }
            if (stayed >= FB.stay) { firing = false; stayed = 0; trip = tripT + FB.ret; }
          }
        } else if (F.state === 'open') {
          if (F.part('core') && tripT >= FB.dive) shootAt('core', FB.p3OnTarget);
        }
        if (tripT >= trip) {
          if (F.phase === 3 && botRng.next() < FB.p3Loss) { lose(); return; }
          trip = 0; botAway = false; firing = false;
        }
        return;
      }
      if (sim.glider.state !== 'docked') return;
      // Phase 2: Start mit der Vorwarnung des Atems (ein Einsatz je Fenster); Phase 3: Einsätze gegen den Herd, sobald er offen ist
      if (F.phase === 2 && F.breath !== 'breathe' && F.ct >= F.glowLen() - FB.dive - 1 && windowSeen !== F.cycle) {
        windowSeen = F.cycle; trip = Infinity; tripT = 0; firing = true; botAway = true; sorties++;
      } else if (F.phase === 3 && F.state === 'open') {
        trip = FB.dive + FB.p3Sortie; tripT = 0; botAway = true; sorties++;
      }
    };
    // Krampen lösen wie der M8-Bot (free), solange der Gleiter nicht fliegt
    const CB = CLAMP_BOT, home = sim.sockets[sc.manned ?? 0];
    let react = -1, walkT = 0, curX = home.x, curZ = home.z, target = -1, back = false, freeing = false;
    const clampBot10 = () => {
      if (trip > 0 || mission.phase === 'won' || mission.phase === 'lost') return;
      const any = () => { let b = -1, bd = Infinity; for (const so of sim.sockets) if (so.clamps > 0) { const d = Math.hypot(so.x - curX, so.z - curZ); if (d < bd) { bd = d; b = so.id; } } return b; };
      if (!freeing) {
        if (any() < 0) { react = -1; return; }
        if (react < 0) react = CB.react;
        react -= h;
        if (react > 0) return;
        freeing = true; botAway = true; curX = home.x; curZ = home.z; target = -1; back = false; walkT = CB.exit;
      }
      walkT -= h;
      if (walkT > 0) return;
      if (target >= 0) { if (sim.sockets[target].clamps > 0) combat.freeClamp(target); target = -1; }
      if (back) { freeing = false; botAway = false; react = -1; return; }
      const nx = any();
      if (nx < 0) { back = true; walkT = Math.hypot(home.x - curX, home.z - curZ) / CB.walk + CB.exit; curX = home.x; curZ = home.z; return; }
      const so = sim.sockets[nx];
      walkT = Math.max(0, Math.hypot(so.x - curX, so.z - curZ) - TUNING.enemies.clamp.freeRange) / CB.walk + TUNING.enemies.clamp.freeHold + botRng.range(0, CB.jitter);
      curX = so.x; curZ = so.z; target = nx;
    };
    const maxM = (sc.m10MaxTime ?? 2400) / h;
    for (let guard = 0; guard < maxM; guard++) {
      if (!freeing) forgeBot();
      clampBot10();
      const w0 = sim.mission.phase;
      step();
      const t10 = sim.mission.stats.time;
      if (F.breathStarts.length > breathLog.length) for (let i = breathLog.length; i < F.breathStarts.length; i++) breathLog.push(F.breathStarts[i]);
      if (w0 === 'warning' && sim.mission.phase === 'attack') { if (ph.p1 < 0) ph.p1 = t10; else if (ph.p2 < 0) ph.p2 = t10; }
      if (F.phase === 3 && ph.p3 < 0) ph.p3 = t10;
      if (F.alive && F.phase === 2) { tP2 += h; if (tc && tc.step === 'slow') slowP2 += h; }
      if (F.alive && F.phase === 3) { tP3 += h; if (tc && tc.step === 'slow') slowP3 += h; }
      heartMin10 = Math.min(heartMin10, sim.heartHp);
      if (tc && Math.abs(tc.reserveMax - sim.reserveMax) > 1e-9) tc.configureReserve(sim.reserveMax, sim.reserveRegen);
      if (mission.phase === 'won' || mission.phase === 'lost') break;
    }
    if (mission.phase === 'won') ph.win = sim.mission.stats.time;
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    const ss = combat.slagStats;
    res.forge = {
      won: mission.phase === 'won', time: sim.mission.stats.time, breaths: F.breaths, bellowsOrder: [...F.bellowsOrder], phaseTimes: ph,
      slagThrown: ss.thrown, slagHits: ss.landed, slagShot: ss.shot, slagDamage: ss.damage, rise: F.rise, heartEnd: sim.heartHp, heartMin: heartMin10,
      gliderLosses: losses, sorties, breathStarts: breathLog, shots: shotsAtForge, deflects: F.deflects,
 slowShare: { p2: tP2 > 0 ? slowP2 / tP2 : 0, p3: tP3 > 0 ? slowP3 / tP3 : 0 },
    };
    t = sim.mission.stats.time;
  } else if (sc.passage) {
    // M5 9: Passage D→E wie im Spiel – Mission 3 beginnt mit dem Ablegen an der Sturmkante
    sim.missionsWon = ['m1', 'm2'];
    sim.voyage.node = 'D';
    sim.voyage.visited = ['A', 'D'];
    sim.voyage.driveUnlocked = true;
    sim.mission.id = 'm3';
    mission.begin('m3');
    sim.voyage.depart('E', undefined, true);
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    const maxP = (sc.passageMaxTime ?? 1500) / h;
    let mt = 0;
    for (let guard = 0; guard < maxP; guard++) {
      const ph0 = mission.phase;
      step();
      if (ph0 === 'attack' && mission.phase !== 'attack') res.waves.push({ wave: sim.mission.wavesDone, phase: mission.phase, heartDmg: 0, energyEnd: Math.round(sim.stored) });
      if (mission.phase === 'won' || mission.phase === 'lost') break;
      mt += h;
    }
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    const P = sim.mission.passage;
    res.passage = {
      arriveTime: mission.phase === 'won' ? mt : -1, gateTime, wavesFaced, wavesSkipped: P ? P.skipped.length : 5 - wavesFaced, waveTimes, lootE, rewardsTaken,
      supplyCalm: supC.calmN ? supC.calm / supC.calmN : 1, supplyCombat: supC.combatN ? supC.combat / supC.combatN : 1, storedAtGate,
      heartEnd: sim.heartHp, heartGate, heartMin, won: mission.phase === 'won', gateGrown, gateSize,
    };
    t = mt;
  } else if (sc.lantern) {
    // M7 7: Gewitterwacht am Laternenfels – wie im Spiel nach der Ankunft an G (Mission 3 gewonnen, E1 gefunden)
    sim.missionsWon = ['m1', 'm2', 'm3'];
    sim.voyage.node = 'G';
    sim.voyage.visited = ['A', 'D', 'E', 'G'];
    sim.voyage.driveUnlocked = true;
    sim.collected.add('E1');
    sim.mission.id = 'm4';
    mission.begin('m4');
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    const maxL = (sc.lanternMaxTime ?? 1500) / h;
    let mt = 0, before = -1;
    const st0 = { ...combat.strikeStats };
    for (let guard = 0; guard < maxL; guard++) {
      const ph0 = mission.phase;
      const fin0 = !!sim.mission.lantern?.final;
      if (ph0 === 'attack') runAttack();
      else step();
      if (!fin0 && sim.mission.lantern?.final && before < 0) before = sim.mission.wavesDone;
      if (mission.phase === 'won' || mission.phase === 'lost') break;
      mt += h;
    }
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    const L = sim.mission.lantern;
    const cs = combat.strikeStats;
    res.lantern = { sparks: L?.sparks ?? 0, auto: L?.auto ?? 0, rodSparks: cs.sparks - st0.sparks, wavesBeforeFinal: before, time: sim.mission.stats.time, won: mission.phase === 'won', finalReached: before >= 0, hintAt, swapped: swapSt > 0 };
    res.rod = { strikes: cs.ground + cs.building + cs.rod, caught: cs.caught, chains: cs.chains, chainKills: cs.chainKills, domes: cs.domes, energy: cs.energy, buildingDmg: cs.damage, destroyed: destroyedN };
    t = sim.mission.stats.time;
  } else if (sc.carrierRule) {
    // M7 8: Auge des Sturms – wie im Spiel nach der Ankunft an H (Mission 4 gewonnen)
    sim.missionsWon = ['m1', 'm2', 'm3', 'm4'];
    sim.voyage.node = 'H';
    sim.voyage.visited = ['A', 'D', 'E', 'G', 'H'];
    sim.voyage.driveUnlocked = true;
    sim.collected.add('E1');
    sim.mission.id = 'm5';
    mission.begin('m5');
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    const maxC = (sc.carrierMaxTime ?? 1500) / h;
    let p1a = -1, p1b = -1, p2a = -1, p2b = -1, p3a = -1, slow1 = 0, slow23 = 0, at1 = 0, at23 = 0;
    const cStat = { carpets: 0, giveUps: 0, calls: 0, hatches: 0, order: [] as string[], core: 1 };
    for (let guard = 0; guard < maxC; guard++) {
      const s0 = slowT;
      step();
      const T = sim.mission.stats.time, d = sim.mission;
      if (d.phase === 'attack' && d.wavesDone === 0) { if (p1a < 0) p1a = T; at1 += h; slow1 += slowT - s0; }
      if (d.wavesDone >= 1 && p1b < 0) p1b = T;
      if (mission.carrierWave && d.phase === 'attack') { if (p2a < 0) p2a = T; at23 += h; slow23 += slowT - s0; }
      if (mission.carrier.phase === 3 && p3a < 0) p3a = T;
      if (mission.carrier.state === 'crash' && p2b < 0) p2b = T;
      if (mission.carrier.active) { cStat.carpets = mission.carrier.carpets; cStat.giveUps = mission.carrier.carpetGiveUps; cStat.calls = mission.carrier.calls; cStat.hatches = mission.carrier.hatches; cStat.order = [...mission.carrier.partsOrder]; cStat.core = mission.carrier.hp.core / Math.max(1, mission.carrier.max.core); }
      if (mission.phase === 'won' || mission.phase === 'lost') break;
    }
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    const end = p2b >= 0 ? p2b : sim.mission.stats.time;
    res.carrier = {
      won: mission.phase === 'won', p1: p1a >= 0 && p1b >= 0 ? p1b - p1a : -1, p23: p2a >= 0 ? end - p2a : -1, p3: p3a >= 0 ? end - p3a : -1,
      partsOrder: cStat.order, carpets: cStat.carpets, carpetGiveUps: cStat.giveUps, calls: cStat.calls, hatches: cStat.hatches, slowP1: at1 > 0 ? slow1 / at1 : 0, slowP23: at23 > 0 ? slow23 / at23 : 0,
      coreLeft: cStat.core,
    };
    t = sim.mission.stats.time;
  } else if (sc.m6) {
    // M9 6.4: Schlotfeuer am Kesselgrund – wie im Spiel nach der Ankunft an J (Missionen 1–5 gewonnen, Kapitel 2 frei)
    sim.missionsWon = ['m1', 'm2', 'm3', 'm4', 'm5'];
    sim.campaign.chapter2.unlocked = true;
    sim.voyage.node = 'J';
    sim.voyage.visited = ['A', 'D', 'E', 'G', 'H', 'I', 'J'];
    sim.voyage.driveUnlocked = true;
    sim.collected.add('E1');
    if (sc.ventClosed) for (const s of sim.sockets) if (s.type === 'vent') { sim.toggleVent(s.id, false); s.flap = 0; }
    sim.mission.id = 'm6';
    mission.begin('m6');
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    const maxM = (sc.m6MaxTime ?? 1500) / h;
    for (let guard = 0; guard < maxM; guard++) {
      if (mission.phase === 'attack') runAttack();
      else step();
      if (mission.phase === 'won' || mission.phase === 'lost') break;
    }
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    res.m6 = { won: mission.phase === 'won', time: sim.mission.stats.time, slowMax: Math.max(0, ...res.waveStats.map((w) => w.slowShare)) };
    res.ember = { pulses: sim.ember.pulses, bombKicks: combat.bombKicks, bombFallTime: fallN ? fallSum / fallN : 0, heartFallTime: heartFallN ? heartFall / heartFallN : 0, heartBombs: heartFallN };
    res.vent = { energy: ventE, toggles: sim.ventToggles };
    t = sim.mission.stats.time;
  } else if (sc.m7) {
    // M9 7.3: Hohe Kerne am Basaltwald – wie im Spiel nach der Ankunft an L (Missionen 1–6 gewonnen)
    sim.missionsWon = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
    sim.campaign.chapter2.unlocked = true;
    sim.voyage.node = 'L';
    sim.voyage.visited = ['A', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L'];
    sim.voyage.driveUnlocked = true;
    sim.collected.add('E1');
    const rule = sc.ventRule ?? 'open';
    if (rule === 'closed') for (const s of sim.sockets) if (s.type === 'vent') { sim.toggleVent(s.id, false); s.flap = 0; }
    sim.mission.id = 'm7';
    mission.begin('m7');
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    if (tc) tc.configureReserve(sim.reserveMax, sim.reserveRegen, true);
    const C7 = mission.cores, B = CORE_BOT, mode = sc.m7;
    let trip = 0, tripT = 0, touch = 0, tripCores: number[] = [], tripKind: 'figure' | 'glider' = 'figure', trips = 0;
    let smartQuiet = 0, lastCalmTrip = -1;
    const st = C7.stats;
    const open = () => C7.list.map((_, i) => i).filter((i) => C7.open(i));
    const fallen = () => C7.list.map((_, i) => i).filter((i) => C7.list[i].st === 'falling' || C7.list[i].st === 'ground');
    const ventCol = () => {
      let n = 0;
      for (const e of combat.enemies) {
        if (!e.alive || e.type !== 'soarer' || e.state !== 'circle' || e.col < 0) continue;
        if (sim.ember.columns[e.col].kind === 'vent') n++;
      }
      return n;
    };
    const fightCalm = () => {
      let n = 0;
      for (const e of combat.enemies) {
        if (!e.alive) continue;
        n++;
        if (e.type === 'bomber' && Math.hypot(e.x, e.z) <= B.bomberRange) return false;
      }
      return n <= B.calmEnemies;
    };
    const startTrip = (kind: 'figure' | 'glider', cores: number[], dur: number) => {
      trip = dur; tripT = 0; touch = dur * B.touchAt; tripCores = cores; tripKind = kind; trips++; botAway = true;
    };
    const coreBot = () => {
      const d = sim.mission;
      if (mission.phase === 'won' || mission.phase === 'lost' || !d.cores) return;
      if (trip > 0) {
        tripT += h;
        if (tripKind === 'figure' && tripT >= touch && tripCores.length) { const k = tripCores.shift()!; mission.takeCore(k, 'figure'); }
        if (tripKind === 'glider' && tripT >= touch) while (tripCores.length) mission.takeCore(tripCores.shift()!, 'hook');
        if (tripT >= trip) { trip = 0; botAway = false; if (tripKind === 'glider') mission.deliverCores(); }
        return;
      }
      if (d.cores.got.length >= TUNING.missions.m7.need) return;
      const fl = fallen();
      // abgeworfener Kern (Schirm): die Figur holt ihn (mixed, figure)
      if (fl.length && mode === 'mixed' && (mission.phase !== 'attack' || fightCalm())) { startTrip('figure', [fl[0]], B.rescue); return; }
      const av = open();
      if (!av.length) return;
      const calm = mission.phase === 'calm';
      const jit = botRng.range(-B.jitter, B.jitter);
      if (calm) {
        // eine Bergung je Ruhe (Figur: 1 Kern; Gleiter: bis zu 2 Kerne), nur wenn der Gang in die Ruhe passt
        if (lastCalmTrip === d.wavesDone) return;
        const useGlider = mode === 'glider';
        const dur = (useGlider ? B.glider : B.figure) + jit;
        if (sim.mission.timer < dur) return;
        lastCalmTrip = d.wavesDone;
        startTrip(useGlider ? 'glider' : 'figure', useGlider ? av.slice(0, 2) : [av[0]], dur);
      } else if (mission.phase === 'attack' && mode !== 'glider' && fightCalm()) startTrip('figure', [av[0]], B.figure + jit);
    };
    const ventBot = () => {
      if (rule !== 'smart') return;
      const n = ventCol();
      for (const s of sim.sockets) {
        if (s.state !== 'ready' || s.type !== 'vent') continue;
        if (n >= 2 && s.open) { sim.toggleVent(s.id, false); smartQuiet = 0; }
        else if (n === 0 && !s.open) { smartQuiet += h; if (smartQuiet >= 5) sim.toggleVent(s.id, true); }
      }
    };
    const maxM = (sc.m7MaxTime ?? 1500) / h;
    let ventCircle = 0, circleT = 0;
    const one = () => {
      coreBot(); ventBot();
      step();
      for (const e of combat.enemies) if (e.alive && e.type === 'soarer' && e.state === 'circle' && e.col >= 0) { circleT += h; if (sim.ember.columns[e.col].kind === 'vent') ventCircle += h; }
      if (tc && Math.abs(tc.reserveMax - sim.reserveMax) > 1e-9) tc.configureReserve(sim.reserveMax, sim.reserveRegen);
    };
    for (let guard = 0; guard < maxM; guard++) {
      if (mission.phase === 'attack') {
        const hpW = sim.heartHp, slow0 = slowT; let tA = 0;
        const waveNo = sim.mission.wavesDone + 1;
        while (mission.phase === 'attack' && tA < 400) { one(); tA += h; }
        res.waveStats.push({ wave: waveNo, throttle: { defense: 0, shield: 0, maintenance: 0 }, slowShare: tA > 0 ? (slowT - slow0) / tA : 0, buildingDmg: 0, heartDmg: hpW - sim.heartHp, bombs: 0, downed: 0, energyEnd: sim.stored, used: 0, time: tA, minEnergy: 0, income: 0 });
      } else one();
      if (mission.phase === 'won' || mission.phase === 'lost') break;
    }
    const soarers = combat.soarerSpawned;
    if (mission.phase === 'lost') res.lostWave = sim.mission.wavesDone + 1;
    res.m7 = {
      ventCircle, circleT,
      won: mission.phase === 'won', time: sim.mission.stats.time, slowMax: Math.max(0, ...res.waveStats.map((w) => w.slowShare)),
      got: sim.mission.cores?.got.length ?? 0, stolen: st.stolen, dropped: st.dropped, lost: st.lost, trips,
      soarers, darts: combat.soarerStats.darts, dartHits: combat.soarerStats.dartHits, tumbles: combat.soarerStats.tumbles, dives: combat.soarerStats.dives,
      shots: soarerShots, hits: soarerHits, kills: soarerKills,
    };
    res.ember = { pulses: sim.ember.pulses, bombKicks: combat.bombKicks, bombFallTime: fallN ? fallSum / fallN : 0, heartFallTime: heartFallN ? heartFall / heartFallN : 0, heartBombs: heartFallN };
    res.vent = { energy: ventE, toggles: sim.ventToggles };
    t = sim.mission.stats.time;
  } else if (sc.ambush) {
    // M5 8: Mission gewonnen (Fahrt), Nebenwelle wie beim Beidrehen; Vorwarnung läuft mit (Kuppeln fahren hoch)
    sim.mission.phase = 'won';
    sim.mission.wavesDone = mission.wavesTotal;
    // Etappe 3: Anflug von der schwächsten Seite (Kurs A–C, erstes Teilstück mit Hinterhalt), Härte nach Streckenfortschritt
    const a = ambushSetup(sc.seed, { sockets: sim.sockets, headingDeg: sc.ambushHeading ?? 340, legsDone: sc.ambushLegs ?? 0 });
    mission.startSide(a.dirOffset, a.reward, a.hpMul);
    if (sc.energy !== undefined) sim.setEnergy(sc.energy);
    let guard = 0;
    while (sim.mission.side && guard++ < (TUNING.travel.ambush.warningTime + TUNING.travel.ambush.attackTimeout + 30) / h) step();
    t = Math.max(0, atk);
  } else if (sc.campaign) {
    // echte Abfolge: Ruhe (calmTime) → Vorwarnung → Angriff → Ruhe …; Herz-HP wird übernommen
    const calm = sc.calmTime ?? 90;
    mission.startWave(1, { skipCalm: false });
    sim.mission.timer = sc.realCalm ? mission.calmTime(0) : calm;
    for (;;) {
      if (sc.repairHeartInCalm) sim.repairHeart();
      while (mission.phase === 'calm' || mission.phase === 'warning') step();
      if (mission.phase !== 'attack') break;
      runAttack();
      const ph = mission.phase as string;
      if (ph === 'lost') { res.lostWave = sim.mission.wavesDone + 1; break; }
      if (ph !== 'calm' || sim.mission.wavesDone >= sc.wave) break;
      if (!sc.realCalm) sim.mission.timer = calm;
    }
  } else {
    mission.startWave(sc.wave, { skipWarning: true });
    runAttack();
    if (mission.phase === 'lost') res.lostWave = sc.wave;
  }
  res.energyEnd = Math.round(sim.stored);
  if (sc.ambush) res.lostWave = 0;
  if (sc.tail && mission.phase === 'calm') {
    const full = TUNING.glider.rebuildTime;
    for (let i = 0, n = Math.round(sc.tail / h); i < n; i++) {
      step();
      if (res.gliderRebuildStart < 0 && sim.glider.state === 'rebuilding' && sim.glider.rebuildLeft < full - 1e-9) res.gliderRebuildStart = i * h;
    }
  }
  res.phase = mission.phase;
  // Fehlalarm: Einsätze ohne Drosselung desselben Kreises bis falseAlarmWindow s nach ihrem Ende (laufende enden jetzt)
  for (const c of CIRCLES) {
    const e = eps[c], st = res.circles[c];
    if (e.wOn >= 0) e.warn.push([e.wOn, simT]);
    if (e.pOn >= 0) e.pre.push([e.pOn, simT]);
    const unfollowed = (ep: [number, number][], thr = e.thr) => ep.filter(([a, b]) => !thr.some((t) => t >= a && t <= b + falseAlarmWindow));
    const fw = unfollowed(e.warn), fp = unfollowed(e.pre);
    const fn = c === 'defense' ? unfollowed(e.warn, [...e.thr, ...nbShots]) : fw;
    st.falseWarnNbN = fn.length; st.falseWarnNb = fn.reduce((x, [a, b]) => x + b - a, 0);
    st.warnEp = e.warn.length; st.falseWarnN = fw.length; st.falseWarn = fw.reduce((x, [a, b]) => x + b - a, 0);
    st.preEp = e.pre.length; st.falsePreN = fp.length; st.falsePre = fp.reduce((x, [a, b]) => x + b - a, 0);
  }
  res.heartDmg = Math.round(hp0 - sim.heartHp);
  res.heartEnd = Math.round(sim.heartHp);
  res.time = Math.round(t);
  res.kills = sim.mission.stats.kills;
  res.escaped = sim.mission.stats.escaped;
  res.turretsLost = towers0 - sim.sockets.filter((s) => s.state === 'ready' && s.type === 'turret').length;
  res.buildingDmg = Math.round(res.buildingDmg);
  res.minEnergy = Math.round(res.minEnergy);
  for (const c of CIRCLES) {
    const st = res.circles[c];
    st.supplyAvg = supN[c] ? supSum[c] / supN[c] : 1;
  }
  res.shieldSupplyAvg = shieldN ? shieldSum / shieldN : 1;
  world.free();
  return res;
}

// ---------- M5 13.1: Fahrt eines Teilstücks (Reise-Modul DOM-frei, gleiche Logik wie das Spiel) ----------
export interface TripScenario {
  leg: LegId;
  seed: number;
  /** Speicher zu Beginn als Anteil der Kapazität (0..1) */
  storedShare: number;
  /** alle Erzeuger vor dem Start abreißen (nur Grundstrom) */
  noProducers?: boolean;
  /** Fahrtrichtung: Start am Ende b statt a */
  reverse?: boolean;
}
export interface TripResult {
  /** Fahrzeit ohne Ab-/Anlegen (s) und gesamt (s) */
  time: number; total: number;
  /** nominale Fahrzeit (Länge / Stufen-Geschwindigkeit) */
  nominal: number;
  drawn: number; income: number; minStored: number; avgSupply: number; minSpeed: number; arrived: boolean;
}
/** M1-Ende-Insel (13.1) */
export const M1_END_ISLAND: { socket: number; type: BuildingType; variant: Variant }[] = [
  { socket: 0, type: 'turret', variant: 'crystal' }, { socket: 1, type: 'turret', variant: 'crystal' }, { socket: 2, type: 'turret', variant: 'crystal' },
  { socket: 3, type: 'pylon', variant: 'glut' }, { socket: 4, type: 'generator', variant: 'crystal' }, { socket: 5, type: 'generator', variant: 'glut' },
  { socket: 6, type: 'windmill', variant: 'crystal' }, { socket: 7, type: 'windmill', variant: 'glut' },
];
export function runTrip(sc: TripScenario): TripResult {
  const sim = new BaseSim();
  sim.autoMaintenance = true;
  for (let i = 0; i < sim.sockets.length; i++) sim.demolish(i, { instant: true });
  if (!sc.noProducers) for (const b of M1_END_ISLAND) sim.build(b.socket, b.type, b.variant, { instant: true, free: true });
  else for (const b of M1_END_ISLAND) if (b.type === 'turret' || b.type === 'pylon') sim.build(b.socket, b.type, b.variant, { instant: true, free: true });
  for (const [id, n] of [['beltSlot', 1], ['reserve', 1], ['stack', 1]] as const) { sim.progress.learn(id, n); sim.progress.complete(id, n); }
  sim.applyProgress();
  sim.mission.phase = 'won';
  const h = TUNING.physics.fixedStep;
  // Seed: anderer Zeitpunkt im Windverlauf
  for (let t = 0; t < sc.seed * 7.3; t += h) { sim.beginStep(h); sim.endStep(h); }
  sim.setEnergy(sim.capacity * sc.storedShare);
  const L = TUNING.travel.legs.find((l) => l.id === sc.leg)!;
  const v = sim.voyage;
  v.node = sc.reverse ? L.b : L.a;
  v.depart(sc.reverse ? L.a : L.b, 'calm');
  const res: TripResult = { time: 0, total: 0, nominal: L.length / TUNING.travel.drive[v.drive].speed, drawn: 0, income: 0, minStored: Infinity, avgSupply: 0, minSpeed: Infinity, arrived: false };
  let supN = 0;
  for (let i = 0; i < 60 * 60 * 20 && v.trip; i++) {
    const sailing = v.trip.status === 'sailing';
    sim.beginStep(h);
    sim.endStep(h);
    res.total += h;
    if (sailing) {
      res.time += h;
      res.income += sim.income * h;
      res.minStored = Math.min(res.minStored, sim.stored);
      if (v.trip) { res.avgSupply += v.trip.supply; supN++; if (v.trip.ramp >= 1) res.minSpeed = Math.min(res.minSpeed, v.trip.speed); }
    }
    if (v.trip) res.drawn = v.trip.drawn;
  }
  res.arrived = !v.trip;
  res.avgSupply /= Math.max(1, supN);
  return res;
}
