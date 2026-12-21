import { TUNING } from '../config/tuning';
import type { BaseSim, SocketSim } from './base';
import { BUILDING_NAMES, buildingStats, fmt, VARIANT_NAMES, type BuildingType, type Variant } from './types';

/**
 * Gebäudemenü an bestehenden Gebäuden (Spezifikation 5.5) – reine Logik: Zeilen je Zustand, Ausgrauen,
 * Glut-Doppelbestätigung (Frist in Echtzeit), Navigation. Darstellung in src/ui/hud.ts.
 */
export type RowId = 'enter' | 'auto' | 'toggle' | 'repair' | 'demolish' | 'cancel' | 'close';

export interface MenuRow {
  id: RowId;
  label: string;
  /** Zusatz rechts (Kosten, Rückgabe) */
  sub: string;
  enabled: boolean;
  /** Grund beim Ausgrauen (steht in der Zeile) */
  reason: string;
  /** Bestätigung zerstört ein Glut-Relikt → zweimal bestätigen */
  glutLoss: boolean;
}

/** Erzeugung/Verbrauch eines Gebäudetyps als Text (Infofeld, Infokopf). */
export function rateText(type: BuildingType, variant: Variant, wind?: number): string {
  const st = buildingStats(type, variant);
  switch (type) {
    case 'windmill': return wind === undefined ? `+${fmt(st.output, 2)} E/s × Wind` : `+${fmt(st.output * wind, 2)} E/s (Wind ${fmt(wind, 2)})`;
    case 'generator': return `+${fmt(st.output)} E/s · +${st.capacity} Speicher`;
    case 'turret': return `${fmt(TUNING.build.buildings.turret.energyPerShot, 2)} E pro Schuss · ${Math.round(st.hp)} HP`;
    case 'pylon': return `−${fmt(st.drain)} E/s · Kuppel ${fmt(st.domeRadius)} m`;
  }
}

/** Zeilen für den Sockel (nur passende, feste Reihenfolge). inTurret: Spieler sitzt im Turm. */
export function menuRows(s: SocketSim, sim: Pick<BaseSim, 'demolishRefund' | 'repairCost'>, inTurret = false): MenuRow[] {
  const rows: MenuRow[] = [];
  const row = (id: RowId, label: string, sub = '', enabled = true, reason = '', glutLoss = false) => rows.push({ id, label, sub, enabled, reason, glutLoss });
  if (s.state === 'ready' && s.type) {
    const st = buildingStats(s.type, s.variant!);
    if (s.type === 'turret') {
      row('enter', 'Turm besetzen');
      // M3 5.1: Automatik je Turm (ausgeschaltet spart Energie)
      row('auto', s.auto ? 'Automatik an' : 'Automatik aus', s.auto ? `${fmt(TUNING.combat.autoTurret.energyPerShot, 2)} E/Schuss · ausschalten` : 'einschalten');
    }
    if (s.type === 'pylon') row('toggle', s.on ? 'Schild aus' : 'Schild an');
    const full = s.hp >= st.hp - 1e-6;
    // M3.1 3.1: wartender automatischer Auftrag (im Kampf) – „Reparieren“ startet ihn jetzt (ausdrücklich)
    if (s.repairing && s.held) row('repair', 'Reparieren', `jetzt statt nach der Welle · ≈ ${Math.round(sim.repairCost(s.id))} E`);
    else if (s.repairing) row('repair', 'Reparieren', '', false, `Wird repariert – ${Math.round((s.hp / st.hp) * 100)} %`);
    else if (full) row('repair', 'Reparieren', '', false, 'Unbeschädigt');
    else row('repair', 'Reparieren', `≈ ${Math.round(sim.repairCost(s.id))} E`);
    const refund = Math.round(sim.demolishRefund(s.type, s.variant!));
    const glut = s.variant === 'glut';
    row('demolish', 'Abreißen', `+${refund} E · ${glut ? 'Glut geht verloren' : 'Kristall zurück'}`, !inTurret, inTurret ? 'Erst aussteigen' : '', glut);
  } else if (s.state === 'building') {
    row('cancel', 'Bau abbrechen', `Relikt zurück · +${Math.round(s.drawn * TUNING.build.cancelRefund)} E`);
  }
  row('close', 'Schließen');
  return rows;
}

export interface MenuHeader {
  title: string; variant: string; socket: number;
  hp: number; maxHp: number;
  rate: string;
  /** Baustelle: Fortschritt 0..1 und pausiert */
  progress: number | null; paused: boolean;
  /** Pylon: „an · mit Strom“ usw. */
  pylon: string;
  /** Untertitel statt „Variante · Sockel n“ (Herzstein) */
  sub?: string;
}

/** Gebäudemenü am Herzstein (M3 2): nur Reparieren und Schließen, kein Abriss. */
export function heartMenuRows(sim: Pick<BaseSim, 'heartHp' | 'heartRepairing' | 'heartRepairCost'>): MenuRow[] {
  const H = TUNING.heart;
  const rows: MenuRow[] = [];
  const row = (id: RowId, label: string, sub = '', enabled = true, reason = '') => rows.push({ id, label, sub, enabled, reason, glutLoss: false });
  if (sim.heartRepairing) row('repair', 'Reparieren', '', false, `Wird repariert – ${Math.round((sim.heartHp / H.hp) * 100)} %`);
  else if (sim.heartHp >= H.hp - 1e-6) row('repair', 'Reparieren', '', false, 'Unbeschädigt');
  else row('repair', 'Reparieren', `≈ ${Math.round(sim.heartRepairCost())} E`);
  row('close', 'Schließen');
  return rows;
}

export function heartMenuHeader(hp: number, wave: number, wavesTotal: number): MenuHeader {
  const H = TUNING.heart;
  return {
    title: 'Herzstein', variant: '', socket: -1, hp: Math.round(hp), maxHp: H.hp,
    rate: `Reparatur ${H.repairHpPerSec} HP/s · ${fmt(H.repairCostPerHp, 2)} E je HP`,
    progress: null, paused: false, pylon: '', sub: `HP ${Math.round(hp)} / ${H.hp} · Welle ${wave}/${wavesTotal}`,
  };
}

export function menuHeader(s: SocketSim, wind: number): MenuHeader {
  const type = s.type!, variant = s.variant!;
  const st = buildingStats(type, variant);
  return {
    title: BUILDING_NAMES[type], variant: VARIANT_NAMES[variant], socket: s.id,
    hp: Math.round(s.hp), maxHp: Math.round(st.hp),
    rate: rateText(type, variant, type === 'windmill' ? wind : undefined),
    progress: s.state === 'building' ? s.progress : null,
    paused: s.state === 'building' && s.waiting,
    pylon: type === 'pylon' && s.state === 'ready' ? `${s.on ? 'an' : 'aus'} · ${!s.on ? 'ohne Strom' : s.spin <= 0 ? 'Ruhebetrieb' : `Versorgung ${Math.round(s.supply * 100)} %`}` : '',
  };
}

export type MenuAction = { kind: 'none' } | { kind: 'deny'; reason: string } | { kind: 'arm' } | { kind: 'exec'; id: RowId };

/** Zustand des offenen Gebäudemenüs (Zeiten in Echtzeit). */
export class BuildingMenuState {
  open = false;
  socket = -1;
  hovered = 0;
  openedByHold = false;
  /** Glut-Abriss: erste Bestätigung gegeben, Restfrist (s, Echtzeit) */
  glutArmed = false;
  glutTimer = 0;
  /** ausgegraute Zeile wackelt */
  shakeRow: RowId | null = null;
  shakeTimer = 0;
  /** Öffnen/Schließen-Animation 0..1 */
  anim = 0;
  /** Stick-Wiederholsperre */
  stickTimer = 0;

  openAt(socket: number, byHold: boolean) {
    this.open = true; this.socket = socket; this.hovered = 0; this.openedByHold = byHold;
    this.glutArmed = false; this.glutTimer = 0; this.shakeRow = null; this.shakeTimer = 0; this.stickTimer = 0;
  }

  close() { this.open = false; this.glutArmed = false; this.glutTimer = 0; }

  /** Markierung bewegen (zyklisch). Zeilenwechsel setzt eine Glut-Bestätigung zurück. */
  move(dir: 1 | -1, rowCount: number) {
    if (rowCount <= 0) return;
    this.hovered = (this.hovered + dir + rowCount) % rowCount;
    this.glutArmed = false;
  }

  /** Stick (y nach unten) mit Schwelle/Wiederholsperre wie Bauansicht. Gibt ±1 oder 0 zurück. */
  stick(sy: number): -1 | 0 | 1 {
    const V = TUNING.build.view;
    if (Math.abs(sy) < V.stickDeadzone) { this.stickTimer = 0; return 0; }
    if (this.stickTimer > 0) return 0;
    this.stickTimer = V.stickRepeat;
    return sy > 0 ? 1 : -1;
  }

  update(realDt: number) {
    this.anim = Math.max(0, Math.min(1, this.anim + (this.open ? realDt : -realDt) / TUNING.build.buildingMenu.openTime));
    if (this.glutArmed) { this.glutTimer -= realDt; if (this.glutTimer <= 0) { this.glutArmed = false; this.glutTimer = 0; } }
    if (this.shakeTimer > 0) { this.shakeTimer -= realDt; if (this.shakeTimer <= 0) { this.shakeTimer = 0; this.shakeRow = null; } }
    if (this.stickTimer > 0) this.stickTimer = Math.max(0, this.stickTimer - realDt);
  }

  /** Markierte (oder angegebene) Zeile bestätigen. */
  confirm(rows: readonly MenuRow[], index = this.hovered): MenuAction {
    const r = rows[index];
    if (!r) return { kind: 'none' };
    if (index !== this.hovered) { this.hovered = index; this.glutArmed = false; }
    if (!r.enabled) {
      this.shakeRow = r.id; this.shakeTimer = TUNING.build.buildingMenu.denyShakeTime;
      return { kind: 'deny', reason: r.reason };
    }
    if (r.glutLoss && !this.glutArmed) {
      this.glutArmed = true; this.glutTimer = TUNING.build.glutConfirmTime;
      return { kind: 'arm' };
    }
    this.glutArmed = false;
    return { kind: 'exec', id: r.id };
  }
}
