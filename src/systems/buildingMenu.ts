import { TUNING, type KniffId } from '../config/tuning';
import type { BaseSim, SocketSim } from './base';
import { kniffCost, kniffLevels, kniffName, kniffTime, type Progress } from './progress';
import { BUILDING_NAMES, buildingStats, fmt, rodMaxCharges, rodRadius, VARIANT_NAMES, type BuildingType, type Variant } from './types';

/**
 * Gebäudemenü an bestehenden Gebäuden (Spezifikation 5.5) – reine Logik: Zeilen je Zustand, Ausgrauen,
 * Glut-Doppelbestätigung (Frist in Echtzeit), Navigation. Darstellung in src/ui/hud.ts.
 */
export type RowId = 'enter' | 'auto' | 'toggle' | 'repair' | 'demolish' | 'cancel' | 'close'
  /** M4: Herzstein → Werkbank-Tafel; Werkbank-Zeilen (Kniff ausbauen, Auftrag abbrechen, blättern). M5: Herzstein → Himmelskarte */
  | 'workbench' | 'kniff' | 'jobCancel' | 'more' | 'map'
  /** M5 5.3/6.3: Weiterfahren (Herzstein, Händler) und Wrack-Rückfrage; 7.2 Tausch-Tafel */
  | 'continue' | 'confirmGo' | 'back' | 'sell' | 'buy' | 'part' | 'scroll' | 'give';

export interface MenuRow {
  id: RowId;
  label: string;
  /** Zusatz rechts (Kosten, Rückgabe) */
  sub: string;
  enabled: boolean;
  /** Grund beim Ausgrauen (steht in der Zeile) */
  reason: string;
  /** Bestätigung zerstört ein Glut-Relikt → zweimal bestätigen (M4: auch „Sturmkante beginnen“) */
  glutLoss: boolean;
  /** M4 Werkbank: Kniff der Zeile */
  kniff?: KniffId;
  /** M5 Tausch-Tafel: Relikt-Schlüssel der Zeile */
  key?: string;
}

/** Erzeugung/Verbrauch eines Gebäudetyps als Text (Infofeld, Infokopf). */
export function rateText(type: BuildingType, variant: Variant, wind?: number): string {
  const st = buildingStats(type, variant);
  switch (type) {
    case 'windmill': return wind === undefined ? `+${fmt(st.output, 2)} E/s × Wind` : `+${fmt(st.output * wind, 2)} E/s (Wind ${fmt(wind, 2)})`;
    case 'generator': return `+${fmt(st.output)} E/s · +${st.capacity} Speicher`;
    case 'turret': return `${fmt(TUNING.build.buildings.turret.energyPerShot, 2)} E pro Schuss · ${Math.round(st.hp)} HP`;
    case 'pylon': return `−${fmt(st.drain)} E/s · Kuppel ${fmt(st.domeRadius)} m`;
    case 'vault': return `${TUNING.build.buildings.vault.slots} Fächer · ${Math.round(st.hp)} HP`;
    case 'hailTower': {
      const H = TUNING.combat.hail;
      return `${H.energyPerBurst} E je Salve · ${H.rangeMin}–${H.rangeMax} m · ${Math.round(st.hp)} HP`;
    }
    case 'lightningRod': return `Fängt Blitze ${fmt(rodRadius(variant), 0)} m · ${rodMaxCharges(variant)} Ladung${rodMaxCharges(variant) > 1 ? 'en' : ''} · ${Math.round(st.hp)} HP`;
    // M9 6.2: Erzeuger im Glutriff (offen), außerhalb Restwärme; Säule und warme Glocke
    case 'vent': return `+${fmt(st.output)} E/s im Glutriff · außerhalb +${fmt(TUNING.build.buildings.vent.outsideOutput * (variant === 'glut' ? TUNING.build.glut.ventOutputMul : 1))} · Aufwind`;
    // M9 9.1: Schwingenhalle – nur Flugzeit
    case 'hangar': {
      const H = TUNING.build.buildings.hangar, g = variant === 'glut';
      return `Gleiter-Nachbau ${g ? H.glutRebuildCost : H.rebuildCost} E / ${g ? H.glutRebuildTime : H.rebuildTime} s · Flicken ${g ? H.glutPatchRate : H.patchRate} HP/s${g ? ` · +${H.glutGliderHp} Gleiter-HP` : ''}`;
    }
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
    // M4 5: Hagelturm nur Automatik (nicht bemannbar)
    if (s.type === 'hailTower') row('auto', s.auto ? 'Automatik an' : 'Automatik aus', s.auto ? `${TUNING.combat.hail.energyPerBurst} E/Salve · ausschalten` : 'einschalten');
    if (s.type === 'pylon') row('toggle', s.on ? 'Schild aus' : 'Schild an');
    if (s.type === 'vent') row('toggle', s.open ? 'Klappe zu' : 'Klappe auf', s.open ? 'halbe Erzeugung, keine Säule' : 'Säule und warme Glocke');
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

/** Daten des Herzstein-Menüs (M3 2, M4 2.4/8.3) */
export interface HeartMenuInput {
  heartHp: number; heartRepairing: boolean; heartRepairCost: () => number;
  progress?: Progress; inCombat?: boolean;
  /** Missionsphase */
  phase?: string;
  /**
   * M5 3.1: Zeile `map` – „Himmelskarte“ (angelegt) bzw. „Fahrt: Lichtbank · 62 %“ (unterwegs, Karte nur ansehen); Zusatz rechts
   * (z. B. „Ablegen nach dem Sieg“)
   */
  mapLabel?: string; mapSub?: string;
  /** M5 5.3: Zeile „Weiterfahren“ (nur während eines Wrack-/Händler-Ereignisses); reason ≠ '' → grau */
  cont?: { reason: string; sub: string } | null;
  /** M5 6.3: Rückfrage statt der Zeilen – Zeile „Trotzdem weiterfahren“, darunter dieser Text („Noch n Bergegüter draußen“) */
  confirm?: string | null;
}

/** Gebäudemenü am Herzstein (M5 3.1): Reparieren, Werkbank, Himmelskarte, Schließen – kein Abriss. */
export function heartMenuRows(sim: HeartMenuInput): MenuRow[] {
  const H = TUNING.heart;
  const rows: MenuRow[] = [];
  const row = (id: RowId, label: string, sub = '', enabled = true, reason = '', glutLoss = false) => rows.push({ id, label, sub, enabled, reason, glutLoss });
  if (sim.confirm) {
    row('confirmGo', 'Trotzdem weiterfahren', sim.confirm);
    row('back', 'Zurück');
    return rows;
  }
  if (sim.heartRepairing) row('repair', 'Reparieren', '', false, `Wird repariert – ${Math.round((sim.heartHp / H.hp) * 100)} %`);
  else if (sim.heartHp >= H.hp - 1e-6) row('repair', 'Reparieren', '', false, 'Unbeschädigt');
  else row('repair', 'Reparieren', `≈ ${Math.round(sim.heartRepairCost())} E`);
  if (sim.progress) {
    const p = sim.progress;
    const ready = p.ready;
    const sub = p.job ? `${kniffName(p.job.id)} – ${Math.round(p.job.progress * 100)} %` : ready > 0 ? `${ready} bereit` : `ausgebaut ${p.doneTotal}/${p.levelsTotal}`;
    if (sim.inCombat && TUNING.progress.holdInCombat) row('workbench', 'Werkbank', '', false, 'Werkbank ruht im Kampf');
    else row('workbench', 'Werkbank', sub);
  }
  if (sim.cont) row('continue', 'Weiterfahren', sim.cont.sub, !sim.cont.reason, sim.cont.reason);
  // M5 3.1: die Himmelskarte ersetzt „Sturmkante beginnen“ – immer ansehbar (auch im Kampf und unterwegs)
  row('map', sim.mapLabel ?? 'Himmelskarte', sim.mapSub ?? '');
  row('close', 'Schließen');
  return rows;
}

/** M4 2.4: Zeilen der Werkbank-Tafel (laufender Auftrag oben, je Kniff mit learned > done eine Zeile, blättern ab maxRows). */
export function workbenchRows(p: Progress, combat: boolean, page = 0): MenuRow[] {
  const rows: MenuRow[] = [];
  const W = TUNING.progress.workbench;
  const j = p.job;
  if (j) {
    const held = j.held ? ' · ruht' : '';
    rows.push({ id: 'jobCancel', label: `${kniffName(j.id)} ${j.level}/${kniffLevels(j.id)} – ${Math.round(j.progress * 100)} %${held}`, sub: `Abbrechen · +${Math.round(j.drawn * TUNING.progress.cancelRefund)} E`, enabled: true, reason: '', glutLoss: false, kniff: j.id });
  }
  const ids = p.readyIds();
  const per = W.maxRows;
  const pages = Math.max(1, Math.ceil(ids.length / per));
  const pg = ((page % pages) + pages) % pages;
  const shown = ids.length > per ? ids.slice(pg * per, pg * per + per) : ids;
  for (const id of shown) {
    const level = p.done[id] + 1 + (j && j.id === id ? 1 : 0);
    const reason = combat && TUNING.progress.holdInCombat ? 'Werkbank ruht im Kampf' : j ? 'Werkbank belegt' : '';
    rows.push({
      id: 'kniff', label: `${kniffName(id)} ${level}/${kniffLevels(id)}`, sub: `${p.effectText(id, level)} · ${kniffCost(id, level)} E · ${kniffTime(id, level)} s`,
      enabled: reason === '', reason, glutLoss: false, kniff: id,
    });
  }
  if (ids.length > per) rows.push({ id: 'more', label: `Weitere (${ids.length - shown.length}) …`, sub: '', enabled: true, reason: '', glutLoss: false });
  rows.push({ id: 'close', label: 'Schließen', sub: '', enabled: true, reason: '', glutLoss: false });
  return rows;
}

/** Infokopf der Werkbank-Tafel */
export function workbenchHeader(p: Progress): MenuHeader {
  const empty = p.readyIds().length === 0 && !p.job;
  return {
    title: 'Werkbank', variant: '', socket: -2, hp: 0, maxHp: 0,
    rate: empty ? 'Nichts zu bauen – Kniffe gibt es für überstandene Wellen und in versteckten Winkeln' : '',
    progress: p.job ? p.job.progress : null, paused: false, pylon: '', sub: `ausgebaut ${p.doneTotal}/${p.levelsTotal} Stufen`,
  };
}

export function heartMenuHeader(hp: number, wave: number, wavesTotal: number, storm = false): MenuHeader {
  const H = TUNING.heart;
  return {
    title: 'Herzstein', variant: '', socket: -1, hp: Math.round(hp), maxHp: H.hp,
    // M7 4.3: im Sturmgürtel – der Herzstein ist nie Blitzziel
    rate: `Reparatur ${H.repairHpPerSec} HP/s · ${fmt(H.repairCostPerHp, 2)} E je HP${storm ? ' · leitet Blitze in den Fels' : ''}`,
    progress: null, paused: false, pylon: '', sub: `HP ${Math.round(hp)} / ${H.hp} · Welle ${wave}/${wavesTotal}`,
  };
}

export function menuHeader(s: SocketSim, wind: number, vault?: { used: number; slots: number; stack: number }): MenuHeader {
  const type = s.type!, variant = s.variant!;
  const st = buildingStats(type, variant);
  return {
    // M4 4.2: „Truhenhaus · 5/8 Fächer · Stapel bis 5“
    ...(type === 'vault' && vault ? { sub: `${VARIANT_NAMES[variant]} · Sockel ${s.id + 1} · ${vault.used}/${vault.slots} Fächer · Stapel bis ${vault.stack}` } : {}),
    title: BUILDING_NAMES[type], variant: VARIANT_NAMES[variant], socket: s.id,
    hp: Math.round(s.hp), maxHp: Math.round(st.hp),
    rate: rateText(type, variant, type === 'windmill' ? wind : undefined),
    progress: s.state === 'building' ? s.progress : null,
    paused: s.state === 'building' && s.stalled,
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
