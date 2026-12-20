import { TUNING } from '../config/tuning';
import type { BaseSim } from './base';
import { socketBlocked } from './geometry';
import { allowedOnSocket, parseRelicKey, type RelicKey } from './types';

/**
 * Draufsicht-Bauansicht (Spezifikation 5.3) – reine Logik: Sockel-Markierungen, Auswahlreihenfolge,
 * Cursor-Snap, Stick-Richtung, Touch-Treffer, Kamera-Einpassung, Zustand der Ansicht.
 * Bildschirmpunkte in CSS-Pixeln, x nach rechts, y nach unten.
 */

export type Mark = 'free' | 'occupied' | 'unsuitable' | 'blocked';
export interface P2 { x: number; y: number }

/** Markierung je Sockel für das Relikt `key` (null = leerer Platz → nichts wählbar). */
export function socketMarks(sim: Pick<BaseSim, 'sockets'>, key: RelicKey | null, player: { x: number; z: number } | null): Mark[] {
  const parsed = key ? parseRelicKey(key) : null;
  return sim.sockets.map((s) => {
    if (s.state !== 'empty') return 'occupied';
    if (!parsed || !allowedOnSocket(parsed.type, s.id)) return 'unsuitable';
    if (player && socketBlocked(player.x, player.z, s.x, s.z)) return 'blocked';
    return 'free';
  });
}

/** Grund-Text für einen nicht wählbaren Sockel (Infofeld). */
export function markReason(mark: Mark, occupiedName: string): string {
  switch (mark) {
    case 'occupied': return `Belegt: ${occupiedName}`;
    case 'unsuitable': return 'Nur auf Kraftlinien-Sockel';
    case 'blocked': return 'Figur steht im Weg';
    default: return '';
  }
}

/**
 * Wählbare Sockel im Uhrzeigersinn um `center`, wie auf dem Bildschirm gesehen (y nach unten),
 * beginnend oben (12 Uhr).
 */
export function clockwiseOrder(points: readonly P2[], center: P2, selectable: readonly boolean[]): number[] {
  const ids: number[] = [];
  for (let i = 0; i < points.length; i++) if (selectable[i]) ids.push(i);
  const ang = (i: number) => {
    // Bildschirm: atan2(dy, dx) wächst im Uhrzeigersinn; 12 Uhr = −90° → auf 0 verschieben
    let a = Math.atan2(points[i].y - center.y, points[i].x - center.x) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    return a;
  };
  return ids.sort((a, b) => ang(a) - ang(b));
}

/** Nächster/vorheriger wählbarer Sockel in der Reihenfolge (zyklisch). Aktuell nicht wählbar → erster bzw. letzter. */
export function stepSelection(current: number, order: readonly number[], dir: 1 | -1): number {
  if (order.length === 0) return -1;
  const i = order.indexOf(current);
  if (i < 0) return dir > 0 ? order[0] : order[order.length - 1];
  return order[(i + dir + order.length) % order.length];
}

/** Startauswahl: vorgewählt (wenn wählbar), sonst der wählbare Sockel nächst der Figur. */
export function initialSelection(sim: Pick<BaseSim, 'sockets'>, marks: readonly Mark[], player: { x: number; z: number }, preferred = -1): number {
  if (preferred >= 0 && marks[preferred] === 'free') return preferred;
  let best = -1, bestD = Infinity;
  for (const s of sim.sockets) {
    if (marks[s.id] !== 'free') continue;
    const d = Math.hypot(s.x - player.x, s.z - player.z);
    if (d < bestD) { bestD = d; best = s.id; }
  }
  return best;
}

/** Maus: nächster wählbarer Sockel innerhalb snapPx um den Cursor, sonst −1 (Auswahl bleibt). */
export function cursorPick(cursor: P2, points: readonly P2[], selectable: readonly boolean[], snapPx: number = TUNING.build.view.cursorSnapPx): number {
  let best = -1, bestD = snapPx;
  for (let i = 0; i < points.length; i++) {
    if (!selectable[i]) continue;
    const d = Math.hypot(points[i].x - cursor.x, points[i].y - cursor.y);
    if (d <= bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Nächster Sockel (beliebiger Zustand) innerhalb radiusPx – für „berühren“ und Touch-Tippen. */
export function nearestPoint(p: P2, points: readonly P2[], radiusPx: number): number {
  let best = -1, bestD = radiusPx;
  for (let i = 0; i < points.length; i++) {
    const d = Math.hypot(points[i].x - p.x, points[i].y - p.y);
    if (d <= bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * Gamepad-Stick (x rechts, y unten): wählbarer Sockel, dessen Bildschirmrichtung von der aktuellen Auswahl aus
 * am besten zur Stickrichtung passt (kleinster Winkel ≤ maxDeg). Unter der Totzone oder ohne Treffer → −1.
 */
export function stickPick(current: number, sx: number, sy: number, points: readonly P2[], selectable: readonly boolean[], maxDeg = 60): number {
  if (Math.hypot(sx, sy) < TUNING.build.view.stickDeadzone || current < 0) return -1;
  const sa = Math.atan2(sy, sx);
  let best = -1, bestA = (maxDeg * Math.PI) / 180 + 1e-9;
  const c = points[current];
  for (let i = 0; i < points.length; i++) {
    if (i === current || !selectable[i]) continue;
    const a = Math.atan2(points[i].y - c.y, points[i].x - c.x);
    let d = Math.abs(a - sa) % (Math.PI * 2);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d < bestA - 1e-9 || (Math.abs(d - bestA) < 1e-9 && best >= 0 && Math.hypot(points[i].x - c.x, points[i].y - c.y) < Math.hypot(points[best].x - c.x, points[best].y - c.y))) {
      bestA = d; best = i;
    }
  }
  return best;
}

export interface V3 { x: number; y: number; z: number }

/**
 * Pose der Bauansicht: Kamera `height` m über `focus`, Neigung pitchDeg nach unten, Gierwinkel `yaw`
 * (Konvention der Fußkamera: Blick nach (−sin yaw, ·, −cos yaw)).
 */
export function viewCameraPosition(focus: V3, yaw: number, height: number, pitchDeg: number = TUNING.build.view.pitchDeg): V3 {
  const p = (pitchDeg * Math.PI) / 180;
  const back = height / Math.tan(p);
  return { x: focus.x + Math.sin(yaw) * back, y: focus.y + height, z: focus.z + Math.cos(yaw) * back };
}

/** Bildschirmkoordinaten (NDC −1..1) eines Weltpunkts in der Bauansicht-Pose; null hinter der Kamera. */
export function projectView(pt: V3, cam: V3, yaw: number, pitchDeg: number, vfovDeg: number, aspect: number): { x: number; y: number } | null {
  const p = (pitchDeg * Math.PI) / 180;
  const fx = -Math.sin(yaw) * Math.cos(p), fy = -Math.sin(p), fz = -Math.cos(yaw) * Math.cos(p);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  // up = right × forward
  const ux = 0 * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - 0 * fx;
  const vx = pt.x - cam.x, vy = pt.y - cam.y, vz = pt.z - cam.z;
  const z = vx * fx + vy * fy + vz * fz;
  if (z <= 0.01) return null;
  const t = Math.tan(((vfovDeg / 2) * Math.PI) / 180);
  return { x: (vx * rx + vz * rz) / (z * t * aspect), y: (vx * ux + vy * uy + vz * uz) / (z * t) };
}

/** Freier Bildbereich (NDC, y nach oben) für die Sockel: oben/unten liegen HUD-Elemente (Infofeld, Gürtel). */
export interface ViewSafe { top: number; bottom: number; side: number }

/**
 * Einpassen der Bauansicht (Spezifikation 5.3): Grundhöhe, Kamera-Ziel horizontal entlang der Blickrichtung
 * verschoben (`shift` m zur Kamera hin = Insel rückt im Bild nach oben), bis alle Punkte (Sockel inkl. Rand) im
 * freien Bereich liegen; reicht das nicht, wird die Höhe angehoben (Hochformat, Figur weit vom Zentrum).
 */
export function fitView(focus: V3, yaw: number, aspect: number, points: readonly V3[], safe: ViewSafe): { height: number; shift: number; focus: V3 } {
  const V = TUNING.build.view;
  const pad = V.fitSocketPad;
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const f = { x: 0, y: focus.y, z: 0 };
  const ok = (height: number, shift: number) => {
    f.x = focus.x + sx * shift; f.z = focus.z + sz * shift;
    const cam = viewCameraPosition(f, yaw, height);
    for (const pt of points) {
      for (const [dx, dz] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
        const q = projectView({ x: pt.x + dx, y: pt.y, z: pt.z + dz }, cam, yaw, V.pitchDeg, V.fov, aspect);
        if (!q || Math.abs(q.x) > safe.side || q.y > safe.top || q.y < safe.bottom) return false;
      }
    }
    return true;
  };
  for (let h: number = V.height; h <= V.fitMaxHeight; h += V.fitStep) {
    for (let k = 0; k <= 2 * V.fitMaxShift / V.fitShiftStep; k++) {
      // 0, +d, −d, +2d, …
      const shift = (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * V.fitShiftStep;
      if (ok(h, shift)) return { height: h, shift, focus: { x: f.x, y: f.y, z: f.z } };
    }
  }
  return { height: V.fitMaxHeight, shift: 0, focus: { ...focus } };
}

/** Höhe bei symmetrischem Rand (fitMargin) ohne Verschiebung – Grundfall von fitView. */
export function fitViewHeight(focus: V3, yaw: number, aspect: number, points: readonly V3[]): number {
  const V = TUNING.build.view;
  let h: number = V.height;
  const m = V.fitMargin;
  const pad = V.fitSocketPad;
  const ok = (height: number) => {
    const cam = viewCameraPosition(focus, yaw, height);
    for (const pt of points) {
      for (const [dx, dz] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
        const q = projectView({ x: pt.x + dx, y: pt.y, z: pt.z + dz }, cam, yaw, V.pitchDeg, V.fov, aspect);
        if (!q || Math.abs(q.x) > m || Math.abs(q.y) > m) return false;
      }
    }
    return true;
  };
  while (h < V.fitMaxHeight && !ok(h)) h += V.fitStep;
  return h;
}

/** Zustand der offenen Bauansicht (Echtzeit-Timer). */
export class BuildViewState {
  open = false;
  /** Übergang 0..1 (Echtzeit); beim Schließen läuft `closing` bis 1 */
  transition = 0;
  closing = false;
  relicSlot = 0;
  /** gewählter Sockel oder −1 */
  socket = -1;
  /** vom Cursor/Tippen berührter, nicht wählbarer Sockel (nur Infofeld) */
  touched = -1;
  /** virtueller Maus-Cursor (px) und ob er sichtbar ist */
  cursor: P2 = { x: 0, y: 0 };
  cursorVisible = false;
  /** Wiederholsperre des Sticks (Echtzeit) */
  stickTimer = 0;
  /** Tempo wurde beim Öffnen automatisch auf Zeitlupe gesetzt; Spieler hat in der Ansicht selbst umgeschaltet */
  autoSlowed = false;
  userChangedTime = false;
  /** Ablehnungs-Wackeln (Echtzeit) */
  denyTimer = 0;

  openWith(slot: number, socket: number, cursor: P2) {
    this.open = true; this.closing = false; this.transition = 0;
    this.relicSlot = slot; this.socket = socket; this.touched = -1;
    this.cursor = { x: cursor.x, y: cursor.y }; this.cursorVisible = false;
    this.stickTimer = 0; this.autoSlowed = false; this.userChangedTime = false; this.denyTimer = 0;
  }

  close() {
    if (!this.open) return;
    this.open = false; this.closing = true; this.transition = 0;
  }

  /** Übergang fortschreiben (Echtzeit). */
  update(realDt: number) {
    const T = TUNING.build.view.transitionTime;
    if (this.open || this.closing) {
      this.transition = Math.min(1, this.transition + realDt / T);
      if (this.closing && this.transition >= 1) this.closing = false;
    }
    if (this.stickTimer > 0) this.stickTimer = Math.max(0, this.stickTimer - realDt);
    if (this.denyTimer > 0) this.denyTimer = Math.max(0, this.denyTimer - realDt);
  }

  /** Bestätigen erst nach Ende des Übergangs. */
  get canConfirm(): boolean { return this.open && this.transition >= 1 - 1e-9; }

  /**
   * Stick-Auswahl mit Wiederholsperre: liefert den neuen Sockel oder −1. Sinkt der Stick unter die Totzone,
   * ist die Sperre sofort frei.
   */
  stick(sx: number, sy: number, points: readonly P2[], selectable: readonly boolean[]): number {
    if (Math.hypot(sx, sy) < TUNING.build.view.stickDeadzone) { this.stickTimer = 0; return -1; }
    if (this.stickTimer > 0) return -1;
    const pick = stickPick(this.socket, sx, sy, points, selectable);
    if (pick >= 0) this.stickTimer = TUNING.build.view.stickRepeat;
    return pick;
  }

  /** Rohe Maus-Deltas (px) bewegen den Cursor (begrenzt auf den Bildschirm). Liefert true, wenn bewegt. */
  moveCursor(dx: number, dy: number, w: number, h: number): boolean {
    if (dx === 0 && dy === 0) return false;
    this.cursor.x = Math.min(w, Math.max(0, this.cursor.x + dx));
    this.cursor.y = Math.min(h, Math.max(0, this.cursor.y + dy));
    this.cursorVisible = true;
    return true;
  }
}
