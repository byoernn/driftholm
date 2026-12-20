import { TUNING } from '../config/tuning';
import type { BaseSim, SocketSim } from './base';
import { BUILDING_NAMES, buildingStats, fmt, relicKey, VARIANT_NAMES, type BuildingType, type Variant } from './types';

/**
 * Radial-Baumenü (Spezifikation 5.3) – reine Logik ohne DOM: Segmentwahl aus Maus/Stick,
 * Varianten, Ausgrauen, Glut-Doppelbestätigung. Die Darstellung liegt in src/ui/radialMenu.ts.
 */

export type SlotKind = 'build' | 'demolish' | 'none';
export const SLOT_COUNT = TUNING.build.menu.slots.length;
const SLOT_DEG = 360 / SLOT_COUNT;
/** Glut-Abriss: zweite Bestätigung innerhalb dieser Zeit */
export const GLUT_CONFIRM_TIME = 3;
/** Ablehnungs-Wackeln */
export const DENY_SHAKE_TIME = 0.2;

export function slotKind(slot: number): SlotKind {
  const s = TUNING.build.menu.slots[slot];
  if (s === 'demolish') return 'demolish';
  return s ? 'build' : 'none';
}
export function slotType(slot: number): BuildingType | null {
  const s = TUNING.build.menu.slots[slot];
  return s && s !== 'demolish' ? (s as BuildingType) : null;
}
export function slotOfType(type: BuildingType): number {
  return (TUNING.build.menu.slots as readonly (string | null)[]).indexOf(type);
}
export const DEMOLISH_SLOT = (TUNING.build.menu.slots as readonly (string | null)[]).indexOf('demolish');

/** Segment aus Bildschirmrichtung (x rechts, y unten): 0 oben, im Uhrzeigersinn. */
export function segmentAt(dx: number, dy: number): number {
  let a = Math.atan2(dx, -dy) * (180 / Math.PI);
  if (a < 0) a += 360;
  return Math.floor((a + SLOT_DEG / 2) / SLOT_DEG) % SLOT_COUNT;
}

/** Mittelpunkt eines Segments relativ zur Menümitte (px, y nach unten). */
export function segmentCenter(slot: number, r: { inner: number; outer: number }): { x: number; y: number } {
  const a = slot * SLOT_DEG * (Math.PI / 180);
  const rr = (r.inner + r.outer) / 2;
  return { x: Math.sin(a) * rr, y: -Math.cos(a) * rr };
}

/**
 * Radien des Menüs. Grundformel: clamp(outerFrac · min(w, h), outerMin, outerMax), innen innerFrac.
 * Touch: so weit vergrößert, dass die kürzeste Segmentkante (Innensehne bzw. Ringbreite) ≥ minTouchTargetPx ist,
 * begrenzt durch outerMax und den Bildschirm.
 */
export function menuRadii(w: number, h: number, touch: boolean): { outer: number; inner: number } {
  const M = TUNING.build.menu;
  const m = Math.min(w, h);
  let outer = Math.min(M.outerMax, Math.max(M.outerMin, M.outerFrac * m));
  if (touch) {
    const chordFactor = 2 * Math.sin((SLOT_DEG / 2) * (Math.PI / 180)); // Innensehne = inner · Faktor
    const need = Math.max(M.minTouchTargetPx / (M.innerFrac * chordFactor), M.minTouchTargetPx / (1 - M.innerFrac)) + 1;
    outer = Math.min(Math.max(outer, need), M.outerMax, m / 2 - 4);
  }
  return { outer, inner: outer * M.innerFrac };
}

/** Kürzeste Kante eines Segments (Innensehne oder Ringbreite) in px. */
export function shortestSegmentEdge(r: { inner: number; outer: number }): number {
  const chord = 2 * r.inner * Math.sin((SLOT_DEG / 2) * (Math.PI / 180));
  return Math.min(chord, r.outer - r.inner);
}

/** Variante, die für einen Typ gilt: bevorzugte, wenn vorhanden, sonst die andere, sonst die bevorzugte. */
export function effectiveVariant(sim: Pick<BaseSim, 'count'>, type: BuildingType, preferred: Variant): Variant {
  const other: Variant = preferred === 'crystal' ? 'glut' : 'crystal';
  if (sim.count(relicKey(type, preferred)) > 0) return preferred;
  if (sim.count(relicKey(type, other)) > 0) return other;
  return preferred;
}

export interface SlotInfo {
  slot: number;
  kind: SlotKind;
  type: BuildingType | null;
  variant: Variant | null;
  enabled: boolean;
  /** Begründung beim Ausgrauen */
  reason: string;
  title: string;
  crystal: number; glut: number;
  /** beide Varianten vorhanden → Chip wechselbar */
  canToggle: boolean;
  lines: string[];
  /** Speicher reicht nicht – Bau dauert länger (nur Hinweis, graut nicht aus) */
  lowEnergy: boolean;
  /** Bestätigung zerstört ein Glut-Relikt → Doppelbestätigung */
  glutLoss: boolean;
}

function outputLine(type: BuildingType, variant: Variant): string {
  const st = buildingStats(type, variant);
  switch (type) {
    case 'windmill': return `+${fmt(st.output)} E/s × Wind`;
    case 'generator': return `+${fmt(st.output)} E/s · +${st.capacity} Speicher`;
    case 'turret': return `${fmt(TUNING.build.buildings.turret.energyPerShot, 2)} E pro Schuss · ${Math.round(st.hp)} HP`;
    case 'pylon': return `−${fmt(st.drain)} E/s · Kuppel ${fmt(st.domeRadius)} m`;
  }
}

/** Was ein Segment an diesem Sockel bedeutet (Infofeld, Ausgrauen). */
export function slotInfo(slot: number, socket: SocketSim, sim: Pick<BaseSim, 'count' | 'stored' | 'demolishRefund'>, preferred: Variant): SlotInfo {
  const kind = slotKind(slot);
  const info: SlotInfo = {
    slot, kind, type: null, variant: null, enabled: false, reason: '', title: '', crystal: 0, glut: 0,
    canToggle: false, lines: [], lowEnergy: false, glutLoss: false,
  };
  if (kind === 'none') return info;
  const builtGlut = socket.state === 'ready' && socket.variant === 'glut';
  const builtLine = () => {
    const refund = sim.demolishRefund(socket.type!, socket.variant!);
    return socket.variant === 'glut' ? `+${Math.round(refund)} E, Glut geht verloren` : `+${Math.round(refund)} E, Kristall zurück`;
  };
  if (kind === 'demolish') {
    if (socket.state === 'building') {
      info.title = 'Bau abbrechen';
      info.enabled = true;
      info.lines.push(`+${Math.round(socket.drawn * TUNING.build.cancelRefund)} E, Relikt zurück`);
    } else if (socket.state === 'ready') {
      info.title = 'Abriss';
      info.enabled = true;
      info.glutLoss = builtGlut;
      info.lines.push(`${BUILDING_NAMES[socket.type!]} (${VARIANT_NAMES[socket.variant!]})`, builtLine(), `${fmt(TUNING.build.demolishTime)} s`);
    } else {
      info.title = 'Abriss';
      info.reason = socket.state === 'empty' ? 'Sockel ist leer' : 'Abriss läuft';
    }
    return info;
  }
  const type = slotType(slot)!;
  const variant = effectiveVariant(sim, type, preferred);
  const st = buildingStats(type, variant);
  info.type = type;
  info.variant = variant;
  info.title = BUILDING_NAMES[type];
  info.crystal = sim.count(relicKey(type, 'crystal'));
  info.glut = sim.count(relicKey(type, 'glut'));
  info.canToggle = info.crystal > 0 && info.glut > 0;
  info.lines.push(`${st.cost} E · ${fmt(st.buildTime, 0)} s`, outputLine(type, variant));
  if (socket.state === 'building') info.reason = 'Baustelle – erst Bau abbrechen';
  else if (socket.state === 'demolishing') info.reason = 'Abriss läuft';
  else if (sim.count(relicKey(type, variant)) <= 0) info.reason = 'Kein Relikt – finde eines';
  else if (socket.state === 'ready' && socket.type === type && socket.variant === variant) info.reason = 'Steht schon hier';
  else {
    info.enabled = true;
    if (socket.state === 'ready') {
      info.glutLoss = builtGlut;
      info.lines.push(`Umbau: ${BUILDING_NAMES[socket.type!]} wird abgerissen (${builtLine()})`);
    }
    info.lowEnergy = sim.stored < st.cost;
  }
  return info;
}

export type MenuAction =
  | { kind: 'none' }
  | { kind: 'deny'; reason: string }
  | { kind: 'armGlut' }
  | { kind: 'build'; type: BuildingType; variant: Variant }
  | { kind: 'demolish' };

/** Zustand des offenen Menüs. */
export class MenuState {
  open = false;
  socket = -1;
  hovered = -1;
  preferred: Variant = 'crystal';
  openedByHold = false;
  /** virtueller Mauszeiger (px relativ zur Mitte) */
  cursorX = 0;
  cursorY = 0;
  /** Glut-Doppelbestätigung: Segment und Restzeit */
  confirmSlot = -1;
  confirmTimer = 0;
  /** Ablehnung: Segment wackelt */
  denySlot = -1;
  denyTimer = 0;
  denyReason = '';
  /** Aufklapp-Animation 0..1 */
  anim = 0;

  openAt(socket: number, byHold: boolean) {
    this.open = true; this.socket = socket; this.hovered = -1; this.openedByHold = byHold;
    this.cursorX = this.cursorY = 0; this.confirmSlot = -1; this.confirmTimer = 0;
    this.denySlot = -1; this.denyTimer = 0; this.denyReason = ''; this.preferred = 'crystal';
  }

  close() { this.open = false; this.openedByHold = false; this.confirmSlot = -1; this.hovered = -1; }

  private setHovered(slot: number) {
    const s = slotKind(slot) === 'none' ? -1 : slot;
    if (s !== this.hovered) { this.hovered = s; if (this.confirmSlot !== s) this.confirmSlot = -1; this.denyReason = ''; }
  }

  /** Rohe Maus-Deltas (px). Begrenzung auf den Außenradius, Auswahl ab mouseDeadzonePx. */
  mouse(dx: number, dy: number, outer: number) {
    if (dx === 0 && dy === 0) return;
    this.cursorX += dx; this.cursorY += dy;
    const len = Math.hypot(this.cursorX, this.cursorY);
    if (len > outer) { this.cursorX *= outer / len; this.cursorY *= outer / len; }
    if (Math.min(len, outer) >= TUNING.build.menu.mouseDeadzonePx) this.setHovered(segmentAt(this.cursorX, this.cursorY));
    else this.setHovered(-1);
  }

  /** Gamepad-Stick (x rechts, y unten wie Gamepad-API). Unterhalb der Totzone bleibt die Markierung. */
  stick(x: number, y: number) {
    if (Math.hypot(x, y) >= TUNING.build.menu.stickDeadzone) this.setHovered(segmentAt(x, y));
  }

  /** Touch: Segment direkt wählen. */
  pick(slot: number) { this.setHovered(slot); }

  update(dt: number) {
    const ot = TUNING.build.menu.openTime;
    this.anim = Math.max(0, Math.min(1, this.anim + (this.open ? dt : -dt) / ot));
    if (this.confirmTimer > 0) { this.confirmTimer -= dt; if (this.confirmTimer <= 0) { this.confirmTimer = 0; this.confirmSlot = -1; } }
    if (this.denyTimer > 0) { this.denyTimer -= dt; if (this.denyTimer <= 0) { this.denyTimer = 0; this.denySlot = -1; } }
  }

  /** Variante wechseln (nur wenn beim markierten Typ beide vorhanden). */
  toggleVariant(sim: Pick<BaseSim, 'count'>): boolean {
    const type = slotType(this.hovered);
    if (!type) return false;
    if (sim.count(relicKey(type, 'crystal')) <= 0 || sim.count(relicKey(type, 'glut')) <= 0) return false;
    this.preferred = effectiveVariant(sim, type, this.preferred) === 'crystal' ? 'glut' : 'crystal';
    this.confirmSlot = -1;
    return true;
  }

  /** Angezeigte Variante (für state().buildMenu.variant). */
  shownVariant(sim: Pick<BaseSim, 'count'>): Variant {
    const type = slotType(this.hovered);
    return type ? effectiveVariant(sim, type, this.preferred) : this.preferred;
  }

  /** Bestätigen des markierten Segments → Aktion für die Simulation. */
  confirm(info: SlotInfo | null): MenuAction {
    if (!info || this.hovered < 0) return { kind: 'none' };
    if (!info.enabled) {
      this.denySlot = this.hovered; this.denyTimer = DENY_SHAKE_TIME; this.denyReason = info.reason;
      return { kind: 'deny', reason: info.reason };
    }
    if (info.glutLoss && this.confirmSlot !== this.hovered) {
      this.confirmSlot = this.hovered; this.confirmTimer = GLUT_CONFIRM_TIME;
      return { kind: 'armGlut' };
    }
    this.confirmSlot = -1;
    if (info.kind === 'demolish') return { kind: 'demolish' };
    return { kind: 'build', type: info.type!, variant: info.variant! };
  }
}
