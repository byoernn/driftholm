import type { KeyLabels } from './keyLabels';
import { BELT_ACTIONS as BELT_ACTION_NAMES } from '../input/actions';
import { TUNING, type DriveStage, type EnergyCircle } from '../config/tuning';
import type { BeltSlot } from '../systems/belt';
import type { Mark } from '../systems/buildView';
import type { MenuHeader, MenuRow } from '../systems/buildingMenu';
import { factorLabel } from '../systems/time';
import { BUILDING_NAMES, fmt, parseRelicKey, VARIANT_NAMES, type BuildingType } from '../systems/types';

/** Eigene, schlichte Prägesymbole der Gebäudetypen (Gürtel, Markierungen). */
export const ICONS: Record<BuildingType, string> = {
  windmill: '<svg viewBox="0 0 24 24"><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 12V3M12 12l8.6-2.8M12 12l5.3 7.3M12 12l-5.3 7.3M12 12L3.4 9.2"/></g><circle cx="12" cy="12" r="2.4" fill="currentColor"/></svg>',
  generator: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/><g stroke="currentColor" stroke-width="1.8"><path d="M12 4v16M5 8l14 8M5 16l14-8"/></g><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
  turret: '<svg viewBox="0 0 24 24"><rect x="5" y="13" width="14" height="7" rx="2" fill="currentColor"/><rect x="8.5" y="3" width="2.6" height="11" rx="1" fill="currentColor"/><rect x="12.9" y="3" width="2.6" height="11" rx="1" fill="currentColor"/></svg>',
  pylon: '<svg viewBox="0 0 24 24"><path d="M3 20a9 9 0 0 1 18 0" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 5l3 5-3 5-3-5z" fill="currentColor"/></svg>',
  vault: '<svg viewBox="0 0 24 24"><path d="M4 10l8-6 8 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><rect x="5" y="11" width="14" height="9" rx="1.5" fill="currentColor"/><rect x="10.5" y="13.5" width="3" height="3.4" rx=".8" fill="#2a1d14"/></svg>',
  hailTower: '<svg viewBox="0 0 24 24"><rect x="6" y="14" width="12" height="7" rx="2" fill="currentColor"/><g fill="currentColor"><rect x="7" y="4" width="2.2" height="10" rx="1"/><rect x="10.9" y="2.5" width="2.2" height="11.5" rx="1"/><rect x="14.8" y="4" width="2.2" height="10" rx="1"/></g></svg>',
  // M7 5.4: Blitzfänger – Dreibein-Mast mit Kugel und Zickzack
  lightningRod: '<svg viewBox="0 0 24 24"><g stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"><path d="M12 9v12M12 13l-5 8M12 13l5 8"/><path d="M8 6l2-3M16 6l-2-3"/></g><circle cx="12" cy="6.5" r="2.6" fill="currentColor"/><path d="M19.5 8.5l-2 3h2.4l-2 3.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/></svg>',
  // M9: Steigschlot – verjüngter Schlot mit Klappe, darüber Aufwind-Bögen
  vent: '<svg viewBox="0 0 24 24"><path d="M6 21l2.5-11h7L18 21z" fill="currentColor"/><path d="M8 9l8-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 5c0-2 3-2 3 0M14 4c0-2 3-2 3 0" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  // M9 9.1: Schwingenhalle – umgedrehter Rumpf mit Spanten, darunter Gleitschiene
  hangar: '<svg viewBox="0 0 24 24"><path d="M3 17a9 8 0 0 1 18 0z" fill="currentColor"/><g stroke="#2a1d14" stroke-width="1.4"><path d="M8 17V10.5M12 17V9M16 17v-6.5"/></g><path d="M2 20h20" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};
export const LOCK_ICON = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
/** M4: kleiner Messing-Hammer (eigenes Symbol) */
const HAMMER = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="12" height="6" rx="1.5" fill="currentColor"/><rect x="10" y="9" width="3" height="12" rx="1.2" fill="currentColor" transform="rotate(-20 11.5 15)"/></svg>';
const FIGURE = '<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="3.2" fill="currentColor"/><path d="M7 22l1.5-9h7L17 22zM6 13h12" stroke="currentColor" stroke-width="2.4" fill="currentColor"/></svg>';
const HOURGLASS = '<svg viewBox="0 0 16 22"><path d="M2 1h12M2 21h12M3 1c0 6 5 7 5 10S3 15 3 21M13 1c0 6-5 7-5 10s5 4 5 10" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const NO_POWER = '<svg viewBox="0 0 24 24"><path d="M13 2L5 13h6l-2 9 8-11h-6z" fill="currentColor"/><path d="M3 3l18 18" stroke="#c8452f" stroke-width="2.6"/></svg>';

/** M3.1: Symbole der Energie-Kreise (eigene Prägesymbole: Geschützrohr, Kuppelbogen, Schraubenschlüssel). */
export const CIRCLE_ICONS: Record<EnergyCircle, string> = {
  defense: '<svg viewBox="0 0 24 24"><rect x="3" y="14" width="11" height="7" rx="2" fill="currentColor"/><path d="M9 15L20 6" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M3 19a9 9 0 0 1 18 0" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M7 19a5 5 0 0 1 10 0" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".6"/><path d="M2 20h20" stroke="currentColor" stroke-width="2"/></svg>',
  maintenance: '<svg viewBox="0 0 24 24"><path d="M14.5 3.5a5 5 0 0 0-5.2 6.6L3.6 15.8a2 2 0 0 0 2.8 2.8l5.7-5.7a5 5 0 0 0 6.6-5.2l-3 3-2.6-.6-.6-2.6z" fill="currentColor"/></svg>',
};
export const CIRCLE_NAMES: Record<EnergyCircle, string> = { defense: 'Abwehr', shield: 'Schild', maintenance: 'Wartung' };

/** M3.1: Energie-Weiche (Spezifikation M3-1 4.7) – vom Spiel je Bild befüllt (Objekte wiederverwendet). */
export interface PrioCircleHud {
  circle: EnergyCircle; rank: number;
  /** full = voll versorgt · throttled = gedrosselt · idle = kein Bedarf */
  state: 'full' | 'throttled' | 'idle';
  /** Vorwarnung Stufe 2 (Ticken) bzw. Stufe 1 (still, nur Kerbe) */
  warn: boolean; pre: boolean; held: number;
  /** Versorgung 0..100 (%) und angezeigte Prognose (s, geglättet, nur Stufe 2 mit gemessener Prognose) oder −1 */
  pct: number; eta: number;
}
export interface PrioHud {
  visible: boolean; priority: EnergyCircle; expanded: boolean; touch: boolean;
  /** Touch in Turm/Gleiter: gedimmt */
  dim: boolean;
  /** Kampf (Kerben scharf) */
  combat: boolean;
  circles: PrioCircleHud[];
  /** Kerben: Schwelle als Anteil der Kapazität je Kreis (Rang 1 = keine Kerbe) */
  notch: Record<EnergyCircle, number>;
  /** stärkster Verbraucher bei Drosselung (Symbol vor der Bilanz) oder null */
  flow: EnergyCircle | null;
  /** M7 5.3: Summe der Blitzfänger-Ladungen (−1 = kein Blitzfänger steht) und Zeitlupe-Zeile („Ladung → Kettenblitz“, '' = keine) */
  sparks: number;
  sparkLine: string;
}

/** M5 9.4: Fahrthebel – vom Spiel je Bild befüllt (Objekt wiederverwendet). */
export interface DriveHud {
  /** freigeschaltet und die Insel fährt bzw. ist fahrbereit */
  visible: boolean; stage: DriveStage;
  /** Antrieb gedrosselt (Versorgung < 1 bei Bedarf) – Zustandspunkt bernstein */
  throttled: boolean;
  touch: boolean;
  /** Touch in Turm/Gleiter: gedimmt wie die Weiche */
  dim: boolean;
  /** Fahrt läuft: Segel-Zeichen an der Wartung (Antrieb gehört zur Wartung) */
  sailing: boolean;
  /** Zeitlupe (Weiche aufgeklappt): „Antrieb: 54 % · 6,2 m/s · Tor in 1:52“ ('' = keine) */
  line: string;
}
/** eigenes Hebel-Symbol: Messingbogen mit drei Kerben, Griff zeigt auf die Stufe (links Treiben, Mitte Fahrt, rechts Volle Fahrt) */
const LEVER_SVG = '<svg viewBox="0 0 28 28"><path d="M5 20a9 9 0 0 1 18 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
  + '<g stroke="currentColor" stroke-width="1.6"><path d="M4.6 14.8l2 .9M14 9.4v2.2M23.4 14.8l-2 .9"/></g>'
  + '<g class="lv-arm"><path d="M14 21L14 9" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="14" cy="8" r="2.6" fill="currentColor"/></g>'
  + '<rect x="9" y="20.5" width="10" height="3.5" rx="1.2" fill="currentColor"/></svg>';
/** kleines Segel-Zeichen (Wartung trägt den Antrieb) */
const SAIL_SVG = '<svg viewBox="0 0 12 12"><path d="M5 1v10M5 1.5c3 1.5 4.5 4 4.5 7H5z" fill="currentColor" stroke="currentColor" stroke-width=".8"/></svg>';
const LEVER_DEG: Record<DriveStage, number> = { drift: -55, cruise: 0, full: 55 };

/** Gleiter-HUD (M3 8.1): Geschwindigkeit, Boost, MG-Hitze, HP; Fadenkreuz in Konvergenzentfernung, Lenkpunkt der Maus. */
export interface GliderHud {
  speed: number; speedMax: number; boosting: boolean; boost: number; heat: number; overheated: boolean; hp: number;
  /** Fadenkreuz (px) oder null; warm = Gegner im Zielhilfe-Kegel */
  reticle: { x: number; y: number } | null; warm: boolean;
  /** Lenkpunkt (px vom Bildmittelpunkt) oder null */
  steer: { x: number; y: number } | null;
}

export interface HudState {
  mode: 'foot' | 'turret' | 'glider';
  fuel: number; heat: number; overheated: boolean; turretStarved: boolean;
  /** M3.1: Grund des Notbetriebs (Kreis mit Vorrang) oder null */
  starveReason: EnergyCircle | null;
  score: number; barrel?: { x: number; y: number } | null; gamepad: boolean; touch: boolean;
  /** Beschriftung des Zählers oben rechts: „Treffer“ (Übungsballons) bzw. „Räuber besiegt:“ (Mission läuft) */
  scoreLabel: string;
  /** Angriff läuft */
  attack: boolean;
  /** Vorwarnung oder Angriff (Touch: Gürtel kompakt und gedämpft, M4 Nachbesserung L1) */
  combat: boolean;
  energy: { stored: number; capacity: number; netSmoothed: number; starved: boolean; wind: number };
  time: { step: 'slow' | 'normal' | 'fast'; display: number; sinceChange: number; reserve: number; reserveMax: number; denied: boolean };
  /**
   * M4: Leiste zeigt immer belt.slotsMax Felder; Plätze ab slots.length sind gesperrt (Schloss). store 'vault' = Bauansicht zeigt die
   * Truhen-Fächer; vaultTab = Reiter „Truhe/Gürtel“ (Bauansicht mit Truhenhaus).
   */
  belt: { slots: readonly (BeltSlot | null)[]; selected: number; stackLimit: number; store?: 'belt' | 'vault'; vaultTab?: boolean };
  viewOpen: boolean; menuOpen: boolean;
  /** M5 R50: Tausch-Tafel offen – Gürtel ausblenden */
  tradeOpen?: boolean;
  /**
   * M7 4.2: Böe – Phase und Schubrichtung im Bild (Grad, 0 = nach rechts, 90 = nach oben/vorn); Stufe > 0 = im Sturm. Der Wimpel
   * schwenkt in die Böenrichtung, bekommt einen Messingpfeil, der Rand pulsiert in der Vorwarnung zweimal.
   */
  gust?: { level: number; phase: 'idle' | 'warn' | 'blow'; screenDeg: number };
}

/** M4 3.4: Touch-Gürtel ein- oder zweireihig (reine Rechnung, Werte aus tuning.ts). */
export function beltTouchLayout(vw: number, prioRight: number): { rows: 1 | 2; cols: number; x: number; w: number; h: number } {
  const B = TUNING.belt, L = B.touchLayout;
  const s = B.slotPxTouch, n = B.slotsMax;
  const w1 = n * s + (n - 1) * L.gapPx + 2 * L.padPx;
  const left = prioRight + L.sideMarginPx, right = vw - L.rightPx - L.ctxReservePx - L.sideMarginPx;
  const x1 = (vw - w1) / 2;
  if (x1 >= left && x1 + w1 <= right) return { rows: 1, cols: n, x: x1, w: w1, h: s + 4 };
  const c = L.cols2Row;
  const w2 = c * s + (c - 1) * L.gapPx + 2 * L.padPx;
  return { rows: 2, cols: c, x: (vw - w2) / 2, w: w2, h: 2 * s + L.gapPx + 4 };
}

/** Eintrag über einem Sockel/Gebäude in Bildschirmkoordinaten (vom Spiel projiziert). */
export interface WorldLabel {
  visible: boolean; x: number; y: number;
  /** Bauansicht: Nummer + Zustandssymbol */
  mark: Mark | null; selected: boolean; touched: boolean; occupiedType: BuildingType | null;
  /** Baufortschritt 0..1 (Ring) oder −1; pausiert */
  progress: number; paused: boolean;
  /** HP-Leiste (−1 = aus), Reparatur läuft */
  hp: number; repairing: boolean;
  /** Pylon ohne Strom */
  noPower: boolean;
  /** M3: Turm mit ausgeschalteter Automatik (Zahnrad) */
  autoOff: boolean;
}

/** Richtungsmarker am Bildrand für Gegner außerhalb des Sichtfelds (Spezifikation 9). */
export interface EdgeMarker { visible: boolean; x: number; y: number; angle: number; kind: 'swarm' | 'bomber' | 'group' | 'hatch' | 'carrier' | 'soarer' | 'core' | 'seal' | 'seal up' | 'seal down' }
/** Lebensleiste über einem Bomber in Bildschirmkoordinaten. */
export interface EnemyBar { visible: boolean; x: number; y: number; ratio: number }

export function newWorldLabel(): WorldLabel {
  return { visible: false, x: 0, y: 0, mark: null, selected: false, touched: false, occupiedType: null, progress: -1, paused: false, hp: -1, repairing: false, noPower: false, autoOff: false };
}

const $ = (id: string) => document.getElementById(id)!;

/** DOM-HUD: Fadenkreuz, Kontext-Tasten, Treibstoff, Hitze, Punkte (M1) + Energie, Wind, Zeit, Gürtel, Bauansicht, Gebäudemenü (M2). */
export class Hud {
  /** M6 Stufe 2: Tasten-Beschriftungen aus der Belegung (gesetzt von main) */
  labels: KeyLabels | null = null;
  private slotKeySig = -1;
  readonly root = $('hud');
  private hint = $('hint');
  private fuel = $('fuel');
  private fuelFill = $('fuel-fill');
  private heat = $('heat');
  private heatFill = $('heat-fill');
  private heatText = this.heat.querySelector('span')!;
  private crosshair = $('crosshair');
  private barrelMark = $('barrel-mark');
  private score = $('score');
  private scoreLabel = $('score-label');
  private beltTouchTimer = 0;
  private hitmark = $('hitmark');
  private backend = $('backend');
  private energyFill = $('energy-fill');
  private energyText = $('energy-text');
  private energyNet = $('energy-net');
  private energyBox = $('energy');
  private pennant = $('wind-pennant');
  private gustPhase: 'idle' | 'warn' | 'blow' = 'idle';
  private gustTouch = $('gust-touch');
  private gustDeg = NaN;
  private timeBox = $('time-display');
  private timeLabel = $('time-label');
  private timeReserve = $('time-reserve');
  private denyTimer = 0;
  private timeHint = $('time-hint');
  private beltEl = $('belt');
  private beltHint = $('belt-hint');
  private viewInfo = $('view-info');
  private viewCursor = $('view-cursor');
  private menu = $('bmenu');
  private menuHead = this.menu.querySelector('.bm-head') as HTMLElement;
  private menuRowsEl = this.menu.querySelector('.bm-rows') as HTMLElement;
  private toastEl = $('toast');
  private holdRing = $('hold-ring');
  private labelsEl = $('labels');
  private slotEls: HTMLElement[] = [];
  /** M4: Reiter „Truhe/Gürtel“ (Bauansicht) und Layout-Signatur des Touch-Gürtels */
  readonly storeTab = document.createElement('div');
  private layoutSig = '';
  /** Ergebnis der Layout-Rechnung 3.4 (Debug state().belt.layout) */
  beltLayout = { rows: 1, cols: 8 };
  /** M4 Nachbesserung L1: Lasche „+4“ am zweireihigen Touch-Gürtel, Restzeit aufgeklappt (s, Echtzeit), Zustand für Debug */
  readonly beltTab = document.createElement('div');
  private beltExpand = 0;
  private foldSig = -1;
  beltView = { shownRows: 1, folded: false, expanded: false, compact: false, tab: false };
  private labelEls: { root: HTMLElement; mark: HTMLElement; ring: SVGCircleElement; ringBox: HTMLElement; hp: HTMLElement; hpFill: HTMLElement; icon: HTMLElement; last: string; shown: boolean; lx: number; ly: number; lprog: number; lhp: number }[] = [];
  private lastHint = '';
  private hitTimer = 0;
  private toastTimer = 0;
  private beltSig = '';
  private beltIdle = 0;
  private pulseSlot = -1;
  private pulseTimer = 0;
  private menuSig = '';
  private infoSig = '';
  private lastTimeStep = '';
  private timeHintTimer: number = TUNING.ui.timeHintTime;
  private heartMedal = $('heart-medal');
  private heartText = $('heart-text');
  private waveLine = $('wave-line');
  /** M7 8.3: Bedrohungs-Leiste des Sturmträgers (Segelwerk L | Kiel | Segelwerk R, Luken-Symbol) */
  private threatEl = $('threat');
  private threatFill = Array.from(this.threatEl.querySelectorAll('.tp b')) as HTMLElement[];
  private threatParts = Array.from(this.threatEl.querySelectorAll('.tp')) as HTMLElement[];
  private threatSig = -1;
  private threatBreath = this.threatEl.querySelector('.br b') as HTMLElement;
  private threatBreathPct = -1;
  private threatPlace = 0;
  /** gleiche Bedingung wie das Hochformat-Layout in style.css (Energie rechtsbündig) */
  private readonly portraitMq = matchMedia('(orientation: portrait) and (max-width: 520px)');
  private markersEl = $('markers');
  private ehpEl = $('ehp');
  private panel = $('panel');
  private panelTitle = this.panel.querySelector('.pn-title') as HTMLElement;
  private panelStats = this.panel.querySelector('.pn-stats') as HTMLElement;
  private panelKeys = this.panel.querySelector('.pn-keys') as HTMLElement;
  private panelBtns = Array.from(this.panel.querySelectorAll('.pn-btn')) as HTMLElement[];
  private markerEls: { el: HTMLElement; shown: boolean; kind: string; sig: string }[] = [];
  private barEls: { el: HTMLElement; fill: HTMLElement; shown: boolean; sig: string }[] = [];
  private heartSig = '';
  private waveSig = '';
  private panelSig = '';
  private killMark = false;
  private ghSpeed = $('gh-speed');
  private ghArc = this.ghSpeed.querySelector('.gh-arc') as SVGPathElement;
  private ghV = this.ghSpeed.querySelector('.gh-v') as SVGTextElement;
  private ghBoost = $('gh-boost');
  private ghHeat = $('gh-heat');
  private ghHp = $('gh-hp');
  private ghBoostFill = this.ghBoost.querySelector('i') as HTMLElement;
  private ghHeatFill = this.ghHeat.querySelector('i') as HTMLElement;
  private ghHpFill = this.ghHp.querySelector('i') as HTMLElement;
  private reticle = $('glider-reticle');
  private steerDot = $('glider-steer');
  private ghSig = '';
  private prioEl = $('prio');
  private prioList = document.createElement('div');
  private prioEta = document.createElement('div');
  private notchesEl = $('energy-notches');
  private flowEl = $('energy-flow');
  private heartWrench = $('heart-wrench');
  private heartHammer = $('heart-hammer');
  private hammerOn = false;
  /** je Kreis-Symbol die zuletzt geschriebenen Werte (Zahlen-Schlüssel – Texte nur bei Änderung bauen) */
  private prioBtns: { el: HTMLElement; dot: HTMLElement; cnt: HTMLElement; label: HTMLElement; circle: EnergyCircle; key: number; held: number; textKey: number; rank: number }[] = [];
  private notchEls: { el: HTMLElement; circle: EnergyCircle; f: number; key: number }[] = [];
  private prioKey = -1;
  private prioTouch: boolean | null = null;
  private prioFlow: EnergyCircle | null | undefined = undefined;
  private prioTouchTimer = 0;
  private wrenchOn = false;
  /** Touch/Maus tippt auf ein Kreis-Symbol der Weiche (Code der Aktion) */
  onPrioPress: ((circle: EnergyCircle, down: boolean) => void) | null = null;
  /** Touch tippt auf das Herz-Medaillon */
  onHeartTap: (() => void) | null = null;
  /** M5 9.4: Touch/Maus tippt auf den Fahrthebel */
  onDrivePress: ((down: boolean) => void) | null = null;
  readonly driveEl = document.createElement('button');
  private driveArm: SVGGElement | null = null;
  private driveCap: HTMLElement | null = null;
  private driveKey = -1;
  private driveStage: DriveStage | null = null;
  private driveTouch: boolean | null = null;
  private driveLine = document.createElement('div');
  /** M7 5.3: Funken-Zähler „⚡n“ am aktiven Kreis, Zeitlupe-Zeile der Ladung */
  private sparkEl = document.createElement('b');
  private sparkLine = document.createElement('div');
  private sparkN = -2;
  private sparkAt: EnergyCircle | null = null;
  /** M7 Debug: Text des Funken-Zählers ('' = verborgen) */
  get sparkText(): string { return this.sparkN >= 0 ? this.sparkEl.textContent ?? '' : ''; }
  private sailMark = document.createElement('i');
  /** Touch/Maus wählt einen Knopf der Sieg-/Niederlage-Tafel */
  onPanelButton: ((index: number) => void) | null = null;
  /** Touch/Maus tippt auf eine Menüzeile */
  onMenuRow: ((index: number) => void) | null = null;

  constructor() {
    document.documentElement.style.setProperty('--slot-touch', `${TUNING.belt.slotPxTouch}px`);
    // M4 3.4: Maße des Touch-Gürtels und Höchstbreite des Kontextknopfs aus tuning.ts
    const TL = TUNING.belt.touchLayout;
    document.documentElement.style.setProperty('--belt-gap', `${TL.gapPx}px`);
    document.documentElement.style.setProperty('--belt-pad', `${TL.padPx}px`);
    document.documentElement.style.setProperty('--ctx-max', `${TL.ctxReservePx}px`);
    document.documentElement.style.setProperty('--locked-opacity', String(TUNING.belt.lockedOpacity));
    document.documentElement.style.setProperty('--store-tab', `${TL.storeTabPx}px`);
    document.documentElement.style.setProperty('--belt-top-portrait', `${TL.topPxPortrait}px`);
    this.storeTab.className = 'store-tab';
    this.storeTab.innerHTML = '<span></span>';
    this.beltEl.appendChild(this.storeTab);
    // M3.1 Weiche (Touch): Tippziel und Deckkraft in Turm/Gleiter aus tuning.ts
    document.documentElement.style.setProperty('--prio-touch', `${TUNING.energy.priority.touchTargetPx}px`);
    document.documentElement.style.setProperty('--prio-dim', String(TUNING.energy.priority.touchDimOpacity));
    // Berührung macht den (im Angriff halbtransparenten) Gürtel kurz voll sichtbar – Capture, weil die Plätze selbst stoppen
    this.beltEl.addEventListener('pointerdown', () => {
      this.beltTouchTimer = TUNING.belt.touchFullTime;
      if (this.beltExpand > 0) this.beltExpand = TUNING.belt.fold.expandTime;
    }, { capture: true });
    // L1: Lasche klappt die andere Reihe auf bzw. wieder zu (reine Anzeige, keine Spielaktion)
    document.documentElement.style.setProperty('--belt-tab', `${TUNING.belt.fold.tabPx}px`);
    document.documentElement.style.setProperty('--slot-combat-inset', `${(TUNING.belt.slotPxTouch - TUNING.belt.combatSlotPx) / 2}px`);
    this.beltTab.className = 'belt-tab';
    this.beltTab.innerHTML = '<span></span>';
    this.beltTab.style.display = 'none';
    this.beltTab.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.toggleBeltFold();
    });
    this.beltEl.appendChild(this.beltTab);
    for (let i = 0; i < TUNING.belt.slotsMax; i++) {
      const el = document.createElement('div');
      el.className = 'slot empty';
      el.dataset.slot = String(i);
      el.innerHTML = `<span class="key">${i + 1}</span><span class="icon"></span><span class="n"></span>`;
      this.beltEl.appendChild(el);
      this.slotEls.push(el);
    }
    for (let i = 0; i < TUNING.build.sockets.length; i++) {
      const root = document.createElement('div');
      root.className = 'wlabel';
      root.innerHTML = `<div class="mark"><b>${i + 1}</b><i></i></div>
        <div class="ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" class="bg"/><circle cx="18" cy="18" r="15" class="fg" pathLength="100"/></svg><span class="glass">${HOURGLASS}</span></div>
        <div class="hp"><div></div></div><div class="nopower">${NO_POWER}</div><div class="gear" title="Automatik aus">⚙</div>`;
      this.labelsEl.appendChild(root);
      this.labelEls.push({
        root, mark: root.querySelector('.mark')!, icon: root.querySelector('.mark i')!,
        ringBox: root.querySelector('.ring')!, ring: root.querySelector('.fg')!,
        hp: root.querySelector('.hp')!, hpFill: root.querySelector('.hp div')!, last: '', shown: true, lx: NaN, ly: NaN, lprog: -1, lhp: -1,
      });
    }
    // Das Panel fängt Tipps selbst ab (Review R3): Tippen auf den Infokopf schließt nicht, nur Tippen außerhalb.
    this.menu.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const row = (e.target as HTMLElement).closest('.bm-row') as HTMLElement | null;
      if (row) this.onMenuRow?.(Number(row.dataset.i));
    });
    for (let i = 0; i < TUNING.combat.markers; i++) {
      const el = document.createElement('div');
      el.className = 'mk';
      el.innerHTML = '<i></i><b></b>';
      this.markersEl.appendChild(el);
      this.markerEls.push({ el, shown: false, kind: '', sig: '' });
    }
    for (let i = 0; i < TUNING.combat.maxEnemies; i++) {
      const el = document.createElement('div');
      el.className = 'eb';
      el.innerHTML = '<div></div>';
      this.ehpEl.appendChild(el);
      this.barEls.push({ el, fill: el.firstElementChild as HTMLElement, shown: false, sig: '' });
    }
    this.panel.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const b = (e.target as HTMLElement).closest('.pn-btn') as HTMLElement | null;
      if (b) this.onPanelButton?.(Number(b.dataset.i));
    });
    // M3.1: Energie-Weiche (drei Kreis-Symbole, aufklappbare Liste) und Kerben
    this.prioList.className = 'plist';
    for (const c of TUNING.energy.priority.order) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pc';
      el.dataset.c = c;
      el.innerHTML = `<span class="pi">${CIRCLE_ICONS[c]}</span><i class="dot"></i><b class="cnt"></b>`;
      const label = document.createElement('div');
      label.className = 'pl';
      label.dataset.c = c;
      this.prioList.appendChild(label);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        // Zeiger festhalten: zieht die Maus/der Finger vom Symbol weg, kommt das Loslassen trotzdem hier an (sonst hinge die Aktion)
        try { el.setPointerCapture(e.pointerId); } catch { /* synthetische Ereignisse */ }
        this.prioTouchTimer = TUNING.energy.priority.touchFullTime;
        this.onPrioPress?.(c, true);
      });
      const up = (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); this.onPrioPress?.(c, false); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', () => this.onPrioPress?.(c, false));
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      this.prioEl.appendChild(el);
      this.prioBtns.push({ el, dot: el.querySelector('.dot')!, cnt: el.querySelector('.cnt')!, label, circle: c, key: -1, held: -1, textKey: -1, rank: -1 });
      const n = document.createElement('i');
      n.className = 'notch';
      n.dataset.c = c;
      n.innerHTML = CIRCLE_ICONS[c];
      n.style.transition = `left ${TUNING.energy.priority.notchMoveTime}s ease-in-out`;
      this.notchesEl.appendChild(n);
      this.notchEls.push({ el: n, circle: c, f: -1, key: -1 });
    }
    this.prioEl.appendChild(this.prioList);
    // M5 9.4: Zeitlupe-Zeile des Antriebs (unter den Kreisen) und Segel-Zeichen an der Wartung
    this.driveLine.className = 'pdrive'; // nicht .pl: die drei Kreis-Zeilen bleiben unter sich (Rang-Sortierung)
    this.driveLine.style.order = '9';
    this.prioList.appendChild(this.driveLine);
    this.sparkEl.className = 'spark gone';
    this.sparkLine.className = 'pspark'; // eigene Klasse: .pdrive bleibt eindeutig (Fahrthebel-Zeile)
    this.sparkLine.style.order = '8';
    this.prioList.appendChild(this.sparkLine);
    this.sailMark.className = 'sail';
    this.sailMark.innerHTML = SAIL_SVG;
    this.prioBtns[2]?.el.appendChild(this.sailMark);
    // M5 9.4: Fahrthebel (Desktop an der Energieleiste rechts neben der Weiche, Touch links neben der Weiche unter dem Pause-Knopf)
    const DV = TUNING.travel.drive;
    document.documentElement.style.setProperty('--drive-touch', `${DV.touchPx}px`);
    document.documentElement.style.setProperty('--drive-desk', `${DV.deskPx}px`);
    document.documentElement.style.setProperty('--drive-left', `${DV.touchLeftPx}px`);
    document.documentElement.style.setProperty('--drive-top', `${DV.touchTopPx}px`);
    this.driveEl.type = 'button';
    this.driveEl.id = 'drive';
    this.driveEl.className = 'gone';
    this.driveEl.title = 'Fahrthebel';
    this.driveEl.innerHTML = `${LEVER_SVG}<i class="dot"></i><b class="cap"></b>`;
    this.driveCap = this.driveEl.querySelector('.cap');
    this.driveArm = this.driveEl.querySelector('.lv-arm');
    this.driveEl.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { this.driveEl.setPointerCapture(e.pointerId); } catch { /* synthetische Ereignisse */ }
      this.onDrivePress?.(true);
    });
    const dup = (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); this.onDrivePress?.(false); };
    this.driveEl.addEventListener('pointerup', dup);
    this.driveEl.addEventListener('pointercancel', dup);
    this.driveEl.addEventListener('lostpointercapture', () => this.onDrivePress?.(false));
    this.driveEl.addEventListener('contextmenu', (e) => e.preventDefault());
    this.prioEta.className = 'peta';
    this.prioEl.appendChild(this.prioEta);
    this.prioEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.heartWrench.innerHTML = CIRCLE_ICONS.maintenance;
    this.heartHammer.innerHTML = HAMMER;
    this.heartMedal.addEventListener('pointerdown', (e) => {
      if (!document.body.classList.contains('touch-mode')) return;
      e.preventDefault(); e.stopPropagation();
      this.onHeartTap?.();
    });
  }

  /** M3.1: Energie-Weiche, Kerben, Fluss-Symbol (schreibt nur bei Änderung). */
  setPriority(p: PrioHud, dt: number) {
    // Touch: Weiche unter den Zeitschalter (oben links), sonst rechts an der Energieleiste
    if (p.touch !== this.prioTouch) {
      this.prioTouch = p.touch;
      if (p.touch) this.root.appendChild(this.prioEl);
      else this.energyBox.insertBefore(this.prioEl, this.timeBox);
    }
    this.prioTouchTimer = Math.max(0, this.prioTouchTimer - dt);
    const dim = p.dim && this.prioTouchTimer <= 0;
    // Zustände als Zahlen-Schlüssel vergleichen; Klassen und Texte nur bei Änderung bauen (keine Strings je Bild)
    const pk = (p.visible ? 1 : 0) | (p.expanded ? 2 : 0) | (dim ? 4 : 0) | (p.combat ? 8 : 0);
    if (pk !== this.prioKey) {
      this.prioKey = pk;
      this.prioEl.className = `${p.visible ? '' : 'gone'} ${p.expanded ? 'expanded' : ''} ${dim ? 'dim' : ''} ${p.combat ? 'combat' : 'calm'}`;
    }
    for (let i = 0; i < this.prioBtns.length; i++) {
      const b = this.prioBtns[i];
      const c = p.circles[i];
      const st = c.state === 'idle' ? 0 : c.state === 'throttled' ? 1 : 2;
      const first = c.circle === p.priority;
      const key = c.rank | (st << 2) | (c.warn ? 16 : 0) | (c.held > 0 ? 32 : 0) | (first ? 64 : 0);
      if (key !== b.key) {
        b.key = key;
        b.el.className = `pc r${c.rank} ${c.state}${c.warn ? ' warn' : ''}${c.held > 0 ? ' held' : ''}${first ? ' first' : ''}`;
      }
      if (c.held !== b.held) { b.held = c.held; b.cnt.textContent = c.held > 0 ? String(c.held) : ''; }
      // Liste (Zeitlupe) nach Rang sortiert: Vorrang oben
      if (c.rank !== b.rank) { b.rank = c.rank; b.label.style.order = String(c.rank); }
      if (p.expanded) {
        // einheitlich aufgerundet wie der Rang-1-Text (F7)
        const etaS = c.state === 'full' && c.eta >= 0 ? Math.max(0, Math.ceil(c.eta - 1e-9)) : -1;
        const short = c.state === 'full' && etaS < 0 && (c.warn || c.pre);
        const tk = key + 128 * (etaS + 1) + 128 * 100000 * (c.pct + 1) + 128 * 100000 * 1000 * c.held + (short ? 0.5 : 0) + (c.pre ? 0.25 : 0);
        if (tk !== b.textKey) {
          b.textKey = tk;
          const name = CIRCLE_NAMES[c.circle];
          let text: string;
          if (c.state === 'idle') text = `${name}: kein Bedarf`;
          else if (c.state === 'throttled') text = `${name}: ${c.pct} %`;
          else if (etaS >= 0) text = `${name} drosselt in ${Math.floor(etaS / 60)}:${String(etaS % 60).padStart(2, '0')}`;
          // Stufe 1 (Kerbe gelb) bzw. Stufe 2 ohne verlässliche Zahl: der Grund fürs Gelb, ohne Zahl (F7)
          else if (short) text = `${name}: wird knapp`;
          else text = `${name}: ${c.pct} %`;
          if (c.held > 0) text += ` · ${c.held} wartet`;
          b.label.textContent = text;
          b.label.className = `pl ${c.state}${c.warn ? ' warn' : ''}`;
        }
      }
    }
    for (let i = 0; i < this.notchEls.length; i++) {
      const n = this.notchEls[i];
      const f = p.notch[n.circle];
      const vis = f > 0;
      if (f !== n.f) { n.f = f; if (vis) n.el.style.left = `${(f * 100).toFixed(2)}%`; }
      const c = p.circles[i];
      const pre = c.pre && !c.warn;
      const nk = (vis ? 1 : 0) | (c.warn ? 2 : 0) | (c.state === 'throttled' ? 4 : 0) | (pre ? 8 : 0);
      if (nk !== n.key) { n.key = nk; n.el.className = `notch${vis ? '' : ' gone'}${c.warn ? ' warn' : ''}${pre ? ' pre' : ''}${c.state === 'throttled' ? ' throttled' : ''}`; }
    }
    // M7 5.3: Funken-Zähler sitzt am aktiven Kreis (zieht beim Vorrang-Wechsel mit)
    if (p.sparks !== this.sparkN) {
      this.sparkN = p.sparks;
      this.sparkEl.className = p.sparks >= 0 ? `spark${p.sparks > 0 ? ' on' : ''}` : 'spark gone';
      this.sparkEl.textContent = p.sparks >= 0 ? `⚡${p.sparks}` : '';
    }
    if (p.priority !== this.sparkAt) {
      this.sparkAt = p.priority;
      const b = this.prioBtns.find((x) => x.circle === p.priority);
      if (b) b.el.appendChild(this.sparkEl);
    }
    const sl = p.expanded ? p.sparkLine : '';
    if (this.sparkLine.textContent !== sl) this.sparkLine.textContent = sl;
    if (p.flow !== this.prioFlow) {
      this.prioFlow = p.flow;
      this.flowEl.innerHTML = p.flow ? CIRCLE_ICONS[p.flow] : '';
    }
  }
  /** M5 9.4: Fahrthebel, Segel-Zeichen, Zeitlupe-Zeile (schreibt nur bei Änderung). */
  setDrive(d: DriveHud) {
    if (d.touch !== this.driveTouch) {
      this.driveTouch = d.touch;
      if (d.touch) this.root.appendChild(this.driveEl);
      else this.energyBox.insertBefore(this.driveEl, this.timeBox);
    }
    const key = (d.visible ? 1 : 0) | (d.throttled ? 2 : 0) | (d.dim ? 4 : 0) | (d.sailing ? 8 : 0);
    if (key !== this.driveKey) {
      this.driveKey = key;
      this.driveEl.className = `${d.visible ? '' : 'gone'}${d.throttled ? ' throttled' : ''}${d.dim ? ' dim' : ''}`;
      this.prioEl.dataset.sailing = d.sailing ? '1' : '';
    }
    if (d.stage !== this.driveStage) {
      this.driveStage = d.stage;
      this.driveEl.dataset.stage = d.stage;
      this.driveEl.title = `Fahrthebel: ${TUNING.travel.drive.names[d.stage]}`;
      this.driveArm?.setAttribute('transform', `rotate(${LEVER_DEG[d.stage]} 14 21)`);
      if (this.driveCap) this.driveCap.textContent = TUNING.travel.drive.names[d.stage];
    }
    if (this.driveLine.textContent !== d.line) this.driveLine.textContent = d.line;
  }
  get driveVisible() { return !this.driveEl.classList.contains('gone'); }

  /** Bildschirm-x der Kerben (Debug-API) */
  notchPositions(): { circle: EnergyCircle; x: number }[] {
    return this.notchEls.filter((n) => !n.el.classList.contains('gone')).map((n) => {
      const r = n.el.getBoundingClientRect();
      return { circle: n.circle, x: r.left + r.width / 2 };
    });
  }
  /** Rechteck des Energiebalkens (Debug-API, Kerben-Prüfung) */
  energyBarRect() { const r = $('energy-bar').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }
  /** Rang-1-Vorwarnung „Speicher leer in 0:08“ unter der Weiche ('' = aus). */
  setPrioEta(text: string) { if (this.prioEta.textContent !== text) this.prioEta.textContent = text; }
  get prioEtaText() { return this.prioEta.textContent ?? ''; }
  get prioExpanded() { return this.prioEl.classList.contains('expanded'); }
  get prioVisible() { return !this.prioEl.classList.contains('gone'); }

  /** M3.1 3.2: Schraubenschlüssel am Herz-Medaillon (Herzstein beschädigt in Ruhe). */
  setHeartWrench(on: boolean) {
    if (on === this.wrenchOn) return;
    this.wrenchOn = on;
    this.heartWrench.classList.toggle('on', on);
  }

  /** M4 2.4: Messing-Hammer am Herz-Medaillon (lernbarer Kniff, kein Auftrag, Ruhe). */
  setHeartHammer(on: boolean) {
    if (on === this.hammerOn) return;
    this.hammerOn = on;
    this.heartHammer.classList.toggle('on', on);
  }

  /** Herz-Medaillon: Anteil 0..1, Prozenttext, Farbe, Treffer-Blitz, Warnzustand. */
  setHeart(ratio: number, text: string, color: string, flash: boolean, low: boolean) {
    const sig = `${Math.round(ratio * 200)}|${text}|${color}|${flash}|${low}`;
    if (sig === this.heartSig) return;
    this.heartSig = sig;
    this.heartMedal.style.setProperty('--hp', (Math.max(0, Math.min(1, ratio)) * 100).toFixed(1));
    this.heartMedal.style.setProperty('--hc', color);
    this.heartMedal.classList.toggle('flash', flash);
    this.heartMedal.classList.toggle('low', low);
    this.heartText.textContent = text;
  }
  get heartTextValue() { return this.heartText.textContent ?? ''; }

  /**
   * M7 8.3: Bedrohungs-Leiste setzen (null = aus). Anteile 0…1 für Segelwerk L, Kiel, Segelwerk R; shell = Kiel unter der Sturmhülle
   * (gedämpft), hatch = Luke offen (pulsiert), phase3 = Sturmruf (rötlicher Rand).
   */
  setThreat(t: { podL: number; core: number; podR: number; shell: boolean; hatch: boolean; phase3: boolean } | null) {
    // Touch: der Gürtel liegt oben unter der Wellenzeile – die Leiste rückt darunter (Lage alle 20 Aufrufe geprüft: ein-/aufgeklappt, kompakt)
    if (t && (this.threatPlace-- <= 0 || !this.threatEl.classList.contains('on'))) { this.threatPlace = 20; this.placeThreat(); }
    // Signatur als Zahl (keine Zeichenkette je Bild): Prozente der drei Teile + drei Schalter
    const sig = t ? ((Math.ceil(t.podL * 100) * 101 + Math.ceil(t.core * 100)) * 101 + Math.ceil(t.podR * 100)) * 8 + (t.shell ? 4 : 0) + (t.hatch ? 2 : 0) + (t.phase3 ? 1 : 0) : -1;
    if (sig === this.threatSig) return;
    this.threatSig = sig;
    this.threatEl.classList.toggle('on', !!t);
    this.threatEl.classList.remove('forge', 'breathe', 'warn');
    // QA M7 (15): Desktop-Warnzeile rückt unter die Leiste
    this.energyBox.classList.toggle('threat-on', !!t);
    if (!t) { this.markThreatBottom(); return; }
    for (let i = 0; i < 3; i++) {
      const v = i === 0 ? t.podL : i === 1 ? t.core : t.podR;
      this.threatFill[i].style.width = `${Math.max(0, Math.min(1, v)) * 100}%`;
      this.threatParts[i].classList.toggle('down', v <= 0);
    }
    this.threatParts[1].classList.toggle('shell', t.shell);
    this.threatEl.classList.toggle('hatch', t.hatch);
    this.threatEl.classList.toggle('p3', t.phase3);
  }
  /**
   * M9 10.3: Bedrohungs-Leiste der Glutesse (null = aus): Anteile 0…1 der Bälge N/O/S/W und des Kaltherds; open = Atemfenster (Bälge
   * offen), warn = Vorwarnung, fill = Atem-Bogen 0…1, phase3 = Aufstieg (Herd offen). Gleiche Leiste wie der Sturmträger, eigene Klasse.
   */
  setForgeThreat(t: { bN: number; bE: number; bS: number; bW: number; core: number; open: boolean; warn: boolean; fill: number; phase3: boolean } | null) {
    if (!t) { this.setThreat(null); return; }
    if (this.threatPlace-- <= 0 || !this.threatEl.classList.contains('on')) { this.threatPlace = 20; this.placeThreat(); }
    const pct = Math.round(Math.max(0, Math.min(1, t.fill)) * 100);
    if (pct !== this.threatBreathPct) { this.threatBreathPct = pct; this.threatBreath.style.width = `${pct}%`; }
    const q = (v: number) => Math.ceil(Math.max(0, Math.min(1, v)) * 20);
    const sig = -2 - ((((q(t.bN) * 21 + q(t.bE)) * 21 + q(t.bS)) * 21 + q(t.bW)) * 21 + q(t.core)) * 8 - (t.open ? 4 : 0) - (t.warn ? 2 : 0) - (t.phase3 ? 1 : 0);
    if (sig === this.threatSig) return;
    this.threatSig = sig;
    const el = this.threatEl;
    const first = !el.classList.contains('forge');
    el.classList.add('on', 'forge');
    el.classList.remove('hatch');
    if (first) this.markThreatBottom();
    el.classList.toggle('breathe', t.open);
    el.classList.toggle('warn', t.warn);
    el.classList.toggle('p3', t.phase3);
    this.energyBox.classList.toggle('threat-on', true);
    // Felder: 0 = N, 1 = Herd, 2 = O, 3 = S, 4 = W (Reihenfolge im Bild per CSS order: N O Herd S W)
    for (let i = 0; i < 5; i++) {
      const v = i === 0 ? t.bN : i === 1 ? t.core : i === 2 ? t.bE : i === 3 ? t.bS : t.bW;
      this.threatFill[i].style.width = `${Math.max(0, Math.min(1, v)) * 100}%`;
      this.threatParts[i].classList.toggle('down', v <= 0);
      if (i !== 1) this.threatParts[i].classList.toggle('shut', !t.open && v > 0);
    }
    this.threatParts[1].classList.toggle('shell', !t.phase3);
  }
  private placeThreat() {
    const el = this.threatEl;
    if (!document.body.classList.contains('touch-mode')) { el.style.top = ''; el.style.marginTop = ''; el.style.width = ''; el.style.left = ''; el.style.right = ''; el.style.transform = ''; this.markThreatBottom(); return; }
    const par = el.offsetParent as HTMLElement | null, belt = document.getElementById('belt');
    if (!par) return;
    const p = par.getBoundingClientRect(), w = this.waveLine.getBoundingClientRect();
    let y = Math.max(p.bottom, w.bottom) + 3;
    const b = belt && getComputedStyle(belt).display !== 'none' ? belt.getBoundingClientRect() : null;
    if (b && b.height > 0 && b.top < y + 16 && b.bottom > y - 2) y = b.bottom + 6;
    // Herz-Medaillon (Touch: rechts neben der Energieleiste) nicht berühren
    const hm = document.getElementById('heart-medal')?.getBoundingClientRect();
    if (hm && hm.bottom > y - 2 && hm.top < y + 16) y = Math.max(y, hm.bottom + 4);
    // seitlich: zwischen Zeitschalter/Pause links und Rand rechts (Hochformat: schmaler als 240 px, wenn nötig)
    const W = TUNING.feedback.carrier.bar.wTouch, c = p.left + p.width / 2;
    let lo = 4, hi = innerWidth - 4;
    for (const q of ['.time-switch', '.tbtn-pause', '#heart-medal']) {
      const e = document.querySelector(q) as HTMLElement | null;
      if (!e || getComputedStyle(e).display === 'none') continue;
      const r = e.getBoundingClientRect();
      if (r.width <= 0 || r.top >= y + 12 || r.bottom <= y - 2) continue;
      if (r.left + r.width / 2 < c) lo = Math.max(lo, r.right + 4); else hi = Math.min(hi, r.left - 4);
    }
    const bw = Math.max(120, Math.min(W, hi - lo)), bx = Math.max(lo, Math.min(hi - bw, c - bw / 2));
    el.style.marginTop = '0';
    el.style.top = `${Math.round(y - p.top)}px`;
    el.style.width = `${Math.round(bw)}px`;
    // Hochformat: Energie hängt rechts – an der rechten Kante ausrichten, sonst wandert die Leiste mit der Breite der Energiezeile
    // (Abfluss-Symbol, Bilanz) bis zur nächsten Lageprüfung in den Zeitschalter
    if (this.portraitMq.matches && !document.body.classList.contains('left-handed')) { el.style.left = 'auto'; el.style.right = `${Math.round(p.right - (bx + bw))}px`; }
    else { el.style.right = ''; el.style.left = `${Math.round(bx - p.left)}px`; }
    el.style.transform = 'none';
    this.markThreatBottom();
  }
  /**
   * Korrekturrunde (QA M2): Unterkante der Leiste samt Atem-Bogen bzw. Luken-Zeichen als --threat-bottom (px, Bildschirm) – Toast und
   * Kontextknopf (Hochformat) rücken darunter; 0 = keine Leiste.
   */
  private markThreatBottom() {
    const el = this.threatEl;
    let b = 0;
    if (el.classList.contains('on') && document.body.classList.contains('touch-mode')) {
      b = el.getBoundingClientRect().bottom;
      const sub = el.querySelector(el.classList.contains('forge') ? '.br' : '.th') as HTMLElement | null;
      if (sub && getComputedStyle(sub).display !== 'none') b = Math.max(b, sub.getBoundingClientRect().bottom);
    }
    const v = `${Math.ceil(b)}px`;
    if (this.threatBottom !== v) { this.threatBottom = v; document.documentElement.style.setProperty('--threat-bottom', v); }
  }
  private threatBottom = '';
  get threatOn() { return this.threatEl.classList.contains('on'); }

  /** Wellen-Zeile unter der Energieleiste; cls '' | 'warn' | 'won'. */
  setWave(text: string, cls: '' | 'warn' | 'won') {
    const sig = text + '|' + cls;
    if (sig === this.waveSig) return;
    this.waveSig = sig;
    this.waveLine.textContent = text;
    this.waveLine.className = cls;
    // Korrekturrunde: neue Wellenzeile kann umbrechen – Leiste (und --threat-bottom) im selben Bild neu legen
    this.threatPlace = 0;
  }
  get waveText() { return this.waveLine.textContent ?? ''; }

  /** Richtungsmarker setzen; gibt die Anzahl sichtbarer Marker zurück. */
  setMarkers(list: readonly EdgeMarker[]) {
    let n = 0;
    for (let i = 0; i < this.markerEls.length; i++) {
      const m = list[i], el = this.markerEls[i];
      const vis = !!m && m.visible;
      if (vis !== el.shown) { el.shown = vis; el.el.style.display = vis ? 'block' : 'none'; }
      if (!vis) continue;
      n++;
      if (m.kind !== el.kind) { el.kind = m.kind; el.el.className = 'mk ' + m.kind; el.sig = ''; }
      const sig = `${Math.round(m.x)},${Math.round(m.y)},${Math.round(m.angle * 50)}`;
      if (sig !== el.sig) { el.sig = sig; el.el.style.transform = m.kind.startsWith('seal') ? `translate(${Math.round(m.x)}px, ${Math.round(m.y)}px)` : `translate(${Math.round(m.x)}px, ${Math.round(m.y)}px) rotate(${m.angle.toFixed(2)}rad)`; }
    }
    return n;
  }

  /** Bomber-Lebensleisten. */
  setEnemyBars(list: readonly EnemyBar[]) {
    for (let i = 0; i < this.barEls.length; i++) {
      const b = list[i], el = this.barEls[i];
      const vis = !!b && b.visible;
      if (vis !== el.shown) { el.shown = vis; el.el.style.display = vis ? 'block' : 'none'; }
      if (!vis) continue;
      const sig = `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.ratio * 100)}`;
      if (sig === el.sig) continue;
      el.sig = sig;
      el.el.style.transform = `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px)`;
      el.fill.style.transform = `scaleX(${Math.max(0, b.ratio).toFixed(2)})`;
    }
  }

  /** Sieg-/Niederlage-Tafel; null schließt sie. */
  setPanel(p: { title: string; stats: string; buttons: readonly string[]; selected: number; armed: boolean; keys: string; cls?: string } | null) {
    const sig = p ? JSON.stringify(p) : '';
    if (sig === this.panelSig) return;
    this.panelSig = sig;
    this.panel.classList.toggle('open', !!p);
    this.root.classList.toggle('overlay', !!p);
    if (!p) return;
    this.panel.classList.toggle('epilog', p.cls === 'epilog');
    this.panelTitle.textContent = p.title;
    this.panelStats.innerHTML = p.stats;
    this.panelKeys.innerHTML = p.keys;
    // M4 8.3: 2 oder 3 Knöpfe; der letzte („Mission neu beginnen“) braucht die Bestätigung
    const last = p.buttons.length - 1;
    this.panel.classList.toggle('three', p.buttons.length > 2);
    // nicht gebrauchte Knöpfe aus dem DOM nehmen (nicht nur verstecken – Tests/Fokus sehen nur echte Knöpfe)
    const box = this.panelBtns[0].parentElement!;
    this.panelBtns.forEach((b, i) => {
      if (i <= last && !b.isConnected) box.appendChild(b);
      else if (i > last && b.isConnected) b.remove();
      b.textContent = p.buttons[i] ?? '';
      b.classList.toggle('sel', i === p.selected && !(p.armed && i === last));
      b.classList.toggle('armed', p.armed && i === last);
    });
  }
  get panelOpen() { return this.panel.classList.contains('open'); }
  get panelTitleText() { return this.panel.classList.contains('open') ? this.panelTitle.textContent ?? '' : ''; }

  /** Gürtelplatz-Element (Touch-Tippen wird vom Spiel verdrahtet). */
  slotElement(i: number) { return this.slotEls[i]; }

  /** M4 (Debug state().belt.rects): Feld-Rechtecke in CSS-px */
  beltRects(lockedFrom: number) {
    return this.slotEls.map((el, i) => {
      const b = el.getBoundingClientRect();
      return { slot: i, x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, w: Math.round(b.width * 10) / 10, h: Math.round(b.height * 10) / 10, locked: i >= lockedFrom };
    });
  }

  /** L2: Backend-Kennung (Desktop immer, Touch nur mit ?debug – Klasse show-backend am body) */
  setBackend(name: string, debug = false) { this.backend.textContent = name; document.body.classList.toggle('show-backend', debug); }

  /** L1: Lasche des eingeklappten Touch-Gürtels – andere Reihe für fold.expandTime s auf- bzw. wieder zuklappen. */
  toggleBeltFold() {
    this.beltExpand = this.beltExpand > 0 ? 0 : TUNING.belt.fold.expandTime;
    this.beltTouchTimer = TUNING.belt.touchFullTime;
  }

  get hintText() { return this.hint.textContent ?? ''; }
  get timeHintHtml() { return this.timeHint.innerHTML; }
  setHint(html: string) {
    if (html !== this.lastHint) { this.hint.innerHTML = html; this.lastHint = html; }
  }

  /** Halte-Ring (0..1) am Kontext-Hinweis; < 0 = aus. */
  setHold(t: number) {
    this.holdRing.style.opacity = t >= 0 ? '1' : '0';
    if (t >= 0) this.holdRing.style.setProperty('--hold', String(Math.min(1, t)));
  }

  /**
   * M5 L1: Bei offener Himmelskarte werden Toasts zurückgehalten (sie lägen sonst über dem oberen Kartenrand) und nach dem
   * Schließen nachgeholt; Dringendes zeigt die Karte selbst als Hinweisband (SkyMap.setAlert).
   */
  private held: { text: string; time: number }[] = [];
  private holding = false;
  get holdToasts() { return this.holding; }
  set holdToasts(on: boolean) {
    this.holding = on;
    if (on && this.toastTimer > 0) { this.held.push({ text: this.toastEl.textContent ?? '', time: Math.max(1.5, this.toastTimer) }); this.hideToast(); }
  }
  /** zurückgehaltene Toasts übernehmen (älteste zuerst) */
  takeHeld(): { text: string; time: number }[] { const h = this.held; this.held = []; return h; }
  get heldToasts(): readonly string[] { return this.held.map((h) => h.text); }

  /** M9 2.2: Kapitel-Tafel zeigen/verbergen (Zeit und Überspringen steuert main) */
  private chapterEl = document.getElementById('chapter');
  chapter(title: string | null, line = '') {
    const el = this.chapterEl;
    if (!el) return;
    if (title === null) { el.classList.remove('open', 'shown'); return; }
    (el.querySelector('.ch-title') as HTMLElement).textContent = title;
    (el.querySelector('.ch-line') as HTMLElement).textContent = line;
    el.classList.add('open');
    requestAnimationFrame(() => el.classList.add('shown'));
  }
  get chapterOpen(): boolean { return !!this.chapterEl?.classList.contains('open'); }
  onChapterClick(fn: () => void) { this.chapterEl?.addEventListener('pointerdown', fn); }

  toast(text: string, time: number = TUNING.ui.toastTime) {
    if (this.holding) {
      this.held.push({ text, time });
      if (this.held.length > TUNING.travel.map.heldToasts) this.held.shift();
      return;
    }
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = time;
    // Korrekturrunde: Leisten-Unterkante frisch messen (die Leiste hängt am Energie-Kasten, der mit der Wellenzeile wandern kann)
    this.markThreatBottom();
  }
  /** Sichtbaren Toast sofort ausblenden (z. B. Gleiter-Hinweis beim Aussteigen). */
  hideToast() { this.toastTimer = 0; this.toastEl.classList.remove('show'); }
  get toastVisible() { return this.toastTimer > 0; }
  get toastText() { return this.toastTimer > 0 ? this.toastEl.textContent ?? '' : ''; }

  pulseBeltSlot(i: number) { this.pulseSlot = i; this.pulseTimer = 0.6; }

  update(dt: number, s: HudState) {
    this.root.dataset.mode = s.mode;
    this.root.classList.toggle('view', s.viewOpen);
    document.body.classList.toggle('build-view', s.viewOpen);
    this.fuel.style.opacity = s.mode === 'foot' && s.fuel < 0.999 ? '1' : '0';
    this.fuelFill.style.transform = `scaleY(${s.fuel})`;
    this.heat.style.opacity = s.mode === 'turret' ? '1' : '0';
    this.heatFill.style.transform = `scaleX(${s.heat})`;
    this.heat.classList.toggle('over', s.overheated);
    this.heat.classList.toggle('starved', s.turretStarved);
    const ht = s.turretStarved ? (s.starveReason ? `Notbetrieb – ${CIRCLE_NAMES[s.starveReason]} hat Vorrang` : 'Notbetrieb') : 'Hitze';
    if (this.heatText.textContent !== ht) this.heatText.textContent = ht;
    this.crosshair.style.opacity = s.mode === 'turret' ? '1' : '0';
    if (s.barrel && s.mode === 'turret') {
      this.barrelMark.style.opacity = '1';
      this.barrelMark.style.transform = `translate(${s.barrel.x}px, ${s.barrel.y}px)`;
    } else this.barrelMark.style.opacity = '0';
    const sc = String(s.score);
    if (this.score.textContent !== sc) this.score.textContent = sc;
    if (this.scoreLabel.textContent !== s.scoreLabel) this.scoreLabel.textContent = s.scoreLabel;
    this.hitTimer = Math.max(0, this.hitTimer - dt);
    this.hitmark.style.opacity = this.hitTimer > 0 ? String(Math.min(1, this.hitTimer / TUNING.combat.hitMarkTime)) : '0';
    if (this.hitTimer <= 0 && this.killMark) { this.killMark = false; this.hitmark.classList.remove('kill'); }

    // Energie
    const e = s.energy;
    this.energyFill.style.transform = `scaleX(${e.capacity > 0 ? e.stored / e.capacity : 0})`;
    const et = `${Math.round(e.stored)} / ${Math.round(e.capacity)}`;
    if (this.energyText.textContent !== et) this.energyText.textContent = et;
    const net = Math.abs(e.netSmoothed) < 0.05 ? 0 : e.netSmoothed;
    const nt = `${net >= 0 ? '+' : '−'}${fmt(Math.abs(net))}/s`;
    if (this.energyNet.textContent !== nt) this.energyNet.textContent = nt;
    this.energyNet.classList.toggle('neg', net < 0);
    this.energyBox.classList.toggle('starved', e.starved);
    // Wimpel: flattert schneller und steht steiler bei mehr Wind
    this.pennant.style.setProperty('--flutter', `${(0.9 / (0.4 + e.wind)).toFixed(2)}s`);
    this.pennant.style.setProperty('--droop', `${Math.round((1 - e.wind) * 55)}deg`);
    // M7: Böen-Pfeil am Wimpel (nur Klassen/Eigenschaft umschreiben, wenn sich etwas ändert)
    const g = s.gust, gp = g && g.level > 0 ? g.phase : 'idle';
    if (gp !== this.gustPhase) {
      this.gustPhase = gp;
      this.pennant.classList.toggle('gust-warn', gp === 'warn');
      this.pennant.classList.toggle('gust-blow', gp === 'blow');
      document.body.classList.toggle('storm-gust', gp !== 'idle');
      document.body.classList.toggle('gust-warn', gp === 'warn');
    }
    if (g && gp !== 'idle') {
      const d = Math.round(-g.screenDeg);
      if (d !== this.gustDeg) { this.gustDeg = d; this.pennant.style.setProperty('--gust-rot', `${d}deg`); this.gustTouch.style.setProperty('--gust-rot', `${d}deg`); }
    }

    // Zeit
    const t = s.time;
    if (t.step !== this.lastTimeStep) {
      if (this.lastTimeStep !== '') this.timeHintTimer = TUNING.ui.timeHintTime;
      this.lastTimeStep = t.step;
    }
    const tl = factorLabel(t.display);
    if (this.timeLabel.textContent !== tl) this.timeLabel.textContent = tl;
    this.timeBox.classList.toggle('slow', t.step === 'slow');
    this.timeBox.classList.toggle('fast', t.step === 'fast');
    this.timeBox.style.opacity = t.step === 'normal' && t.sinceChange > TUNING.ui.timeDimAfter ? String(TUNING.ui.timeDimOpacity) : '1';
    // Zeitreserve (6.6)
    const res = t.reserveMax > 0 ? t.reserve / t.reserveMax : 0;
    this.timeReserve.style.setProperty('--res', res.toFixed(3));
    this.timeBox.classList.toggle('low', t.reserve < TUNING.time.reserve.lowWarn);
    if (t.denied) this.denyTimer = 0.25;
    this.denyTimer = Math.max(0, this.denyTimer - dt);
    this.timeBox.classList.toggle('deny', this.denyTimer > 0);
    if (t.step === 'slow' || t.reserve < t.reserveMax - 1e-3 || this.denyTimer > 0) this.timeBox.style.opacity = '1';
    this.timeHintTimer = Math.max(0, this.timeHintTimer - dt);
    const K = this.labels;
    // Gürtel-Tasten (1–8) aus der Belegung – nur bei Änderung neu schreiben
    if (K && this.slotKeySig !== K.version) {
      this.slotKeySig = K.version;
      this.slotEls.forEach((el, i) => { const k = el.querySelector('.key'); if (k) k.textContent = K.kb(BELT_ACTION_NAMES[i]); });
    }
    const th = s.touch ? '' : K ? `<kbd>${K.any('timeSlow', s.gamepad)}</kbd> Zeitlupe · <kbd>${K.any('timeFast', s.gamepad)}</kbd> Schnell`
      : s.gamepad ? '<kbd>↑</kbd> Zeitlupe · <kbd>↓</kbd> Schnell' : '<kbd>T</kbd> Zeitlupe · <kbd>G</kbd> Schnell';
    if (this.timeHint.innerHTML !== th) this.timeHint.innerHTML = th;
    this.timeHint.style.opacity = this.timeHintTimer > 0 ? '1' : '0';
    document.body.classList.toggle('slowmo', t.step === 'slow');

    // Gürtel
    const store = s.belt.store ?? 'belt';
    const sig = s.belt.slots.map((x) => (x ? `${x.key}:${x.n}` : '-')).join('|') + '#' + s.belt.selected + '/' + s.belt.stackLimit + store + (s.belt.vaultTab ? 'T' : '');
    if (sig !== this.beltSig) {
      this.beltSig = sig;
      this.beltIdle = 0;
      this.foldSig = -1; // className wird unten neu gesetzt – Einklappen (L1) danach neu anwenden
      const locked = store === 'belt' && TUNING.belt.showLocked;
      this.slotEls.forEach((el, i) => {
        const slot = i < s.belt.slots.length ? s.belt.slots[i] : null;
        const lock = i >= s.belt.slots.length;
        const k = slot ? parseRelicKey(slot.key) : null;
        el.className = 'slot' + (lock ? ' locked' + (locked ? '' : ' hidden-slot') : k ? ' ' + k.variant : ' empty') + (!lock && i === s.belt.selected ? ' sel' : '') + (store === 'vault' ? ' vault' : '');
        (el.querySelector('.icon') as HTMLElement).innerHTML = lock ? LOCK_ICON : k ? ICONS[k.type] : '';
        const nEl = el.querySelector('.n') as HTMLElement;
        nEl.innerHTML = slot ? `${slot.n}<small>/${s.belt.stackLimit}</small>` : '';
        nEl.classList.toggle('full', !!slot && slot.n >= s.belt.stackLimit);
        el.title = lock ? `Platz ${i + 1} gesperrt` : k ? `${VARIANT_NAMES[k.variant]}-Relikt: ${BUILDING_NAMES[k.type]}` : 'leer';
      });
      this.storeTab.classList.toggle('on', !!s.belt.vaultTab);
      const tabText = store === 'vault' ? 'Gürtel' : 'Truhe';
      const span = this.storeTab.firstElementChild as HTMLElement;
      if (span.textContent !== tabText) span.textContent = tabText;
      this.beltEl.classList.toggle('vault', store === 'vault');
    } else this.beltIdle += dt;
    // M4 3.4: Touch-Layout nur bei Größenänderung/Drehung/Moduswechsel neu rechnen (nie durch Freischalten)
    const lsig = `${innerWidth}x${innerHeight}|${s.touch}|${s.viewOpen}`;
    if (lsig !== this.layoutSig) {
      this.layoutSig = lsig;
      let two = false;
      if (s.touch) {
        // feste Rechnung statt DOM-Messung: beim Umschalten auf Touch steht die Weiche noch im Desktop-Layout,
        // und die Entscheidung soll je Gerät fest sein (rechte Kante der zugeklappten Weiche, M4 3.4)
        const prioRight = TUNING.belt.touchLayout.prioRightPx;
        const L = beltTouchLayout(innerWidth, prioRight);
        this.beltLayout = { rows: L.rows, cols: L.cols };
        two = L.rows === 2 && !s.viewOpen;
        const TLp = TUNING.belt.touchLayout;
        const portrait = innerHeight > innerWidth && innerWidth <= TLp.portraitMaxWidth;
        const bottom = (portrait ? TLp.topPxPortrait : TLp.topPx) + (two ? L.h : TUNING.belt.slotPxTouch + 4);
        document.documentElement.style.setProperty('--toast-top', `${Math.max(TUNING.belt.touchLayout.toastMinTopPx, bottom + TUNING.belt.touchLayout.toastGapPx)}px`);
        if (s.viewOpen) this.beltLayout = { rows: 1, cols: TUNING.belt.slotsMax };
      } else this.beltLayout = { rows: 1, cols: TUNING.belt.slotsMax };
      this.beltEl.classList.toggle('belt-2row', two);
    }
    this.pulseTimer = Math.max(0, this.pulseTimer - dt);
    this.slotEls.forEach((el, i) => el.classList.toggle('pulse', this.pulseTimer > 0 && i === this.pulseSlot));
    // M4 3.4: Touch – Gürtel ausgeblendet, solange Gebäudemenü oder Werkbank-Tafel offen sind
    const beltVisible = (s.mode === 'foot' || s.viewOpen) && !(s.touch && s.menuOpen) && !s.tradeOpen;
    this.beltTouchTimer = Math.max(0, this.beltTouchTimer - dt);
    // M4 Nachbesserung L1: zweireihig → eingeklappt (Reihe des gewählten Platzes) mit Lasche; im Kampf kompakt und gedämpft
    const cols = TUNING.belt.touchLayout.cols2Row;
    const foldable = s.touch && this.beltLayout.rows === 2 && !s.viewOpen && beltVisible;
    this.beltExpand = foldable ? Math.max(0, this.beltExpand - dt) : 0;
    const expanded = foldable && this.beltExpand > 0;
    const folded = foldable && !expanded;
    const shownRow = Math.max(0, Math.floor(s.belt.selected / cols));
    const compact = s.touch && s.combat && !s.viewOpen;
    const fsig = (folded ? 1 : 0) + (expanded ? 2 : 0) + (foldable ? 4 : 0) + (compact ? 8 : 0) + shownRow * 16;
    if (fsig !== this.foldSig) {
      this.foldSig = fsig;
      for (let i = 0; i < this.slotEls.length; i++) this.slotEls[i].classList.toggle('folded', folded && Math.floor(i / cols) !== shownRow);
      this.beltTab.style.display = foldable ? '' : 'none';
      this.beltTab.classList.toggle('open', expanded);
      (this.beltTab.firstElementChild as HTMLElement).textContent = expanded ? '▴' : `+${cols}`;
      this.beltEl.classList.toggle('compact', compact);
      this.beltEl.classList.toggle('folded', folded);
      const bv = this.beltView;
      bv.shownRows = folded ? 1 : this.beltLayout.rows; bv.folded = folded; bv.expanded = expanded; bv.compact = compact; bv.tab = foldable;
    }
    let bo = '1';
    if (!beltVisible) bo = '0';
    else if (s.touch) { if (compact && this.beltTouchTimer <= 0 && !expanded) bo = String(TUNING.belt.combatOpacityTouch); }
    else if (!s.viewOpen && this.beltIdle >= TUNING.belt.dimAfter) bo = String(TUNING.belt.dimOpacity);
    if (this.beltEl.style.opacity !== bo) this.beltEl.style.opacity = bo;
    this.beltEl.classList.toggle('hidden', !beltVisible);
    // Touch: im Turm und im Gleiter ganz aus (Nachbesserung M3)
    this.beltEl.classList.toggle('gone', s.touch && !beltVisible);
    this.storeTab.style.display = s.viewOpen && s.belt.vaultTab ? '' : 'none';
    const bh = s.gamepad && beltVisible && !s.viewOpen
      ? (K ? `<kbd>${K.pad('beltPrev')}</kbd><kbd>${K.pad('beltNext')}</kbd> · <kbd>${K.pad('buildView')}</kbd> Bauen` : '<kbd>←</kbd><kbd>→</kbd> · <kbd>X</kbd> Bauen') : '';
    if (this.beltHint.innerHTML !== bh) this.beltHint.innerHTML = bh;

    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toastEl.classList.remove('show'); }
    this.menu.classList.toggle('open', s.menuOpen);
    this.root.classList.toggle('menu', s.menuOpen);
    if (!s.viewOpen) { this.viewInfo.classList.remove('open'); this.viewCursor.style.opacity = '0'; }
  }

  /** Infofeld der Bauansicht (HTML wird nur bei Änderung gesetzt). */
  setViewInfo(html: string, shake: boolean, amber: boolean) {
    this.viewInfo.classList.add('open');
    if (html !== this.infoSig) { this.viewInfo.innerHTML = html; this.infoSig = html; }
    this.viewInfo.classList.toggle('shake', shake);
    this.viewInfo.classList.toggle('amber', amber);
  }

  setViewCursor(x: number, y: number, visible: boolean) {
    this.viewCursor.style.opacity = visible ? '1' : '0';
    if (visible) this.viewCursor.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** Gebäudemenü rendern (nur bei Änderung). */
  setMenu(head: MenuHeader, rows: readonly MenuRow[], hovered: number, glutArmed: boolean, shakeRow: string | null, anim: number, touch: boolean) {
    // M4: Werkbank-Tafel (socket −2) ohne HP-Leiste; Fortschritt eines Auftrags als Zeile
    const bench = head.socket === -2;
    const hp = bench ? '' : head.progress === null ? `<div class="bm-hp"><div style="transform:scaleX(${head.maxHp ? head.hp / head.maxHp : 0})"></div><span>HP ${head.hp} / ${head.maxHp}</span></div>` : '';
    const prog = bench ? '' : head.progress !== null ? `<div class="bm-line">Bau ${Math.round(head.progress * 100)} %${head.paused ? ' · <em>pausiert</em>' : ''}</div>` : '';
    const html = `<div class="bm-title">${head.title} <small>${head.sub ?? `${head.variant} · Sockel ${head.socket + 1}`}</small></div>${hp}${prog}${head.rate ? `<div class="bm-line">${head.rate}</div>` : ''}${head.pylon ? `<div class="bm-line">Schild ${head.pylon}</div>` : ''}`;
    const rowsHtml = rows.map((r, i) => {
      const armed = glutArmed && r.glutLoss && i === hovered;
      const cls = ['bm-row', i === hovered ? 'hov' : '', r.enabled ? '' : 'off', armed ? 'armed' : '', shakeRow === r.id ? 'shake' : ''].join(' ');
      const sub = armed ? 'Glut geht verloren – nochmal bestätigen' : r.enabled ? r.sub : r.id === 'kniff' && r.sub ? `${r.reason} · ${r.sub}` : r.reason;
      return `<div class="${cls}" data-i="${i}" data-id="${r.id}"><span>${r.label}</span><small>${sub}</small></div>`;
    }).join('');
    const sig = html + rowsHtml + touch;
    if (sig !== this.menuSig) {
      this.menuSig = sig;
      this.menuHead.innerHTML = html;
      this.menuRowsEl.innerHTML = rowsHtml;
      this.menu.classList.toggle('touch', touch);
    }
    this.menu.style.setProperty('--anim', anim.toFixed(3));
  }

  /** Beschriftungen über Sockeln/Gebäuden. */
  setWorldLabels(labels: readonly WorldLabel[]) {
    labels.forEach((l, i) => {
      const el = this.labelEls[i];
      if (!el) return;
      // nur bei Änderung ins DOM schreiben (Review R7)
      if (el.shown !== l.visible) { el.shown = l.visible; el.root.style.display = l.visible ? '' : 'none'; }
      if (!l.visible) return;
      const x = Math.round(l.x * 2) / 2, y = Math.round(l.y * 2) / 2;
      if (x !== el.lx || y !== el.ly) { el.lx = x; el.ly = y; el.root.style.transform = `translate(${x}px, ${y}px)`; }
      const sig = `${l.mark}|${l.selected}|${l.touched}|${l.occupiedType}|${l.progress >= 0}|${l.paused}|${l.hp >= 0}|${l.repairing}|${l.noPower}|${l.autoOff}`;
      if (sig !== el.last) {
        el.last = sig;
        el.mark.style.display = l.mark ? '' : 'none';
        el.mark.className = 'mark ' + (l.mark ?? '') + (l.selected ? ' sel' : '') + (l.touched ? ' touched' : '');
        el.icon.innerHTML = l.mark === 'occupied' && l.occupiedType ? ICONS[l.occupiedType] : l.mark === 'unsuitable' ? LOCK_ICON : l.mark === 'blocked' ? FIGURE : '';
        el.ringBox.style.display = l.progress >= 0 ? '' : 'none';
        el.ringBox.classList.toggle('paused', l.paused);
        el.hp.style.display = l.hp >= 0 ? '' : 'none';
        el.hp.classList.toggle('repairing', l.repairing);
        (el.root.querySelector('.nopower') as HTMLElement).style.display = l.noPower ? '' : 'none';
        (el.root.querySelector('.gear') as HTMLElement).style.display = l.autoOff ? 'block' : 'none';
      }
      if (l.progress >= 0) { const v = Math.round(l.progress * 1000); if (v !== el.lprog) { el.lprog = v; el.ring.style.strokeDasharray = `${(v / 10).toFixed(1)} 100`; } }
      if (l.hp >= 0) { const v = Math.round(l.hp * 1000); if (v !== el.lhp) { el.lhp = v; el.hpFill.style.transform = `scaleX(${(v / 1000).toFixed(3)})`; } }
    });
  }

  /** Gleiter-HUD; null = ausblenden (Fadenkreuz/Lenkpunkt). Schreibt nur bei Änderung. */
  setGlider(g: GliderHud | null) {
    if (!g) {
      if (this.ghSig !== '') { this.ghSig = ''; this.reticle.style.opacity = '0'; this.steerDot.style.opacity = '0'; }
      return;
    }
    const v = Math.round(g.speed);
    const sig = `${v}|${g.boosting}|${Math.round(g.boost * 100)}|${Math.round(g.heat * 100)}|${g.overheated}|${Math.round(g.hp * 100)}|${Math.round(g.speed / g.speedMax * 100)}`;
    if (sig !== this.ghSig) {
      this.ghSig = sig;
      this.ghV.textContent = String(v);
      this.ghArc.style.strokeDasharray = `${Math.min(100, Math.max(0, g.speed / g.speedMax * 100)).toFixed(1)} 100`;
      this.ghSpeed.classList.toggle('boost', g.boosting);
      this.ghBoostFill.style.transform = `scaleX(${g.boost.toFixed(3)})`;
      this.ghBoost.classList.toggle('on', g.boosting);
      this.ghHeatFill.style.transform = `scaleX(${g.heat.toFixed(3)})`;
      this.ghHeat.classList.toggle('over', g.overheated);
      this.ghHpFill.style.transform = `scaleX(${Math.max(0, g.hp).toFixed(3)})`;
      this.ghHp.classList.toggle('low', g.hp < TUNING.glider.smokeBelow);
    }
    if (g.reticle) {
      this.reticle.style.opacity = '1';
      this.reticle.style.transform = `translate(${g.reticle.x.toFixed(1)}px, ${g.reticle.y.toFixed(1)}px)`;
      this.reticle.classList.toggle('warm', g.warm);
    } else this.reticle.style.opacity = '0';
    if (g.steer) {
      this.steerDot.style.opacity = '0.9';
      this.steerDot.style.transform = `translate(${g.steer.x.toFixed(1)}px, ${g.steer.y.toFixed(1)}px)`;
    } else this.steerDot.style.opacity = '0';
  }

  showHit(kill = false) {
    if (kill) { this.killMark = true; this.hitmark.classList.add('kill'); this.hitTimer = TUNING.combat.killMarkTime; }
    else if (!this.killMark) this.hitTimer = TUNING.combat.hitMarkTime;
  }
}
