import { TUNING } from '../config/tuning';
import type { Input } from '../input/input';
import type { Action } from '../input/actions';
import { bindGroupsFor, defaultExtras, effective, isReservedCode, slotsOf, SLOTS, type Conflict, type Device } from '../input/bindings';
import { codeLabel } from '../input/glyphs';
import { FIELDS, artStyleOf, resolvePreset, type ArtStyle, type QualityLevel, type SettingsStore } from '../systems/settings';
import type { KeyLabels } from './keyLabels';
import { TEXT } from './texts';

/**
 * M6 9–10 (Stufe 1): Einstellungen-Tafel über dem Spiel. Reiter oben, Zeilen darunter (senkrecht scrollbar), Fußleiste fest.
 * Bedienung über Aktionen (Tastatur/Gamepad: menuUp/Down/Left/Right, tabPrev/Next, confirm, cancel, pause) und Touch/Maus
 * (Tippen auf −/+, Wert-Knöpfe, Ziehen über die Zeile). Jede Änderung wirkt sofort; gespeichert wird im SettingsStore.
 * DOM wird nur bei Reiterwechsel neu aufgebaut, Werte bei Änderungen – nichts pro Bild.
 */
export type TabId = 'sound' | 'controls' | 'camera' | 'graphics' | 'comfort' | 'info';
export const TABS: readonly TabId[] = ['sound', 'controls', 'camera', 'graphics', 'comfort', 'info'];

type RowKind = 'slider' | 'choice' | 'button' | 'text' | 'bind';
interface RowDef { id: string; kind: RowKind; path?: string; text?: string; cls?: string; dev?: Device; action?: Action }

const T = TEXT.settings;
const slider = (path: string): RowDef => ({ id: path, kind: 'slider', path });
const choice = (path: string): RowDef => ({ id: path, kind: 'choice', path });

export interface SettingsMenuHooks {
  /** Menü geschlossen (resume = Pause-Taste: Spiel gleich fortsetzen) */
  onClose(resume: boolean): void;
  /** Knopf-Zeilen: 'hintsReset' */
  onAction(id: string): void;
  /** Rückmeldung: Wert geändert (path) bzw. Navigation ('' = Holzklick) */
  onSound(path: string): void;
  /** Versionszeile im Info-Reiter */
  version: string;
  /** M6 10.2 (Stufe 2): welche Bereiche der Steuerung sichtbar sind */
  devices(): { keyboard: boolean; pad: boolean; touch: boolean; vibrate: boolean };
  labels: KeyLabels;
  input: Input;
  /** Diagnose (docs/specs/diagnose.md): läuft sie? angefragt per ?diag=1 (Hinweis in der Zeile)? Umschalten/Speichern über onAction('diag' | 'diagSave') */
  diagActive?(): boolean;
  diagAsk?(): boolean;
  /** M8 Runde 10: Stil der laufenden Sitzung und ob er per Adresse (?art=…) festgelegt ist */
  artStyle?: () => { running: ArtStyle; url: boolean };
}

/** Belegen: wartet auf eine Taste für Feld slot der Zeile row */
interface Capture { row: number; slot: number; t: number; skip: boolean; note: string; noteT: number }
/** offener Konflikt in der Zeile: Tauschen/Abbrechen (fixed: nur OK) */
interface ConflictState { row: number; slot: number; code: string; c: Conflict; all: Conflict[]; swap: boolean }

/** Zeilenname je Gerät (Gamepad-Bewegung = Gleiter: Schub/Kurve) */
const actionLabel = (dev: Device, a: Action): string => (dev === 'pad' ? T.padActions[a] : undefined) ?? T.actions[a] ?? a;

const head = (id: string, text: string): RowDef => ({ id: 'head.' + id, kind: 'text', text, cls: 'st-k-head' });

/** Bildschirm-Rechteck (CSS-px) */
export interface Rect { x: number; y: number; w: number; h: number }
const rectOf = (el: Element): Rect => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

function controlRows(d: ReturnType<SettingsMenuHooks['devices']>): RowDef[] {
  const out: RowDef[] = [];
  const binds = (dev: Device) => {
    for (const g of bindGroupsFor(dev)) {
      out.push(head(`${dev}.${g.ctx}`, `${T.heads[dev]} · ${T.ctx[g.ctx]}`));
      for (const a of g.actions) out.push({ id: `${dev}.${a}`, kind: 'bind', dev, action: a });
    }
  };
  if (d.keyboard) binds('kb');
  if (d.pad) {
    binds('pad');
    out.push(head('padOpts', T.heads.padOpts), choice('controls.swapSticks'), choice('controls.invertPad'), slider('controls.padDeadInner'),
      choice('controls.padCurve'), slider('controls.padVibrate'), choice('controls.padGlyphs'));
  }
  if (d.touch) {
    out.push(head('touch', T.heads.touch), slider('touch.scale'), slider('touch.opacity'), choice('touch.leftHanded'), slider('touch.stickZone'));
    if (d.vibrate) out.push(choice('touch.vibrate'));
    out.push({ id: 'touchPreview', kind: 'button', text: T.touchPreview });
  }
  out.push(head('glider', T.heads.glider), choice('controls.gliderInvert'), choice('controls.autoLevel'));
  return out;
}

/** M8 Runde 10: Grafikstil-Zeile; weicht der gewählte vom laufenden Stil ab, folgen Hinweis und „Jetzt neu laden“ */
function styleRows(store: SettingsStore, hooks: SettingsMenuHooks): RowDef[] {
  const out: RowDef[] = [choice('graphics.style')];
  const a = hooks.artStyle?.();
  if (!a) return out;
  if (a.url) out.push({ id: 'styleUrl', kind: 'text', text: T.styleUrlNote(T.values.style[a.running]), cls: 'st-note' });
  if (artStyleOf(store.s.graphics, store.env.artDefault) !== a.running) {
    out.push({ id: 'styleNote', kind: 'text', text: T.styleReloadNote, cls: 'st-note' }, { id: 'styleReload', kind: 'button', text: T.styleReload });
  }
  return out;
}

function rowsFor(tab: TabId, d: ReturnType<SettingsMenuHooks['devices']>, diagOn: boolean): RowDef[] {
  switch (tab) {
    case 'sound': return [slider('audio.master'), slider('audio.fx'), slider('audio.music'), slider('audio.ambience'), choice('audio.bgAudio')];
    case 'controls': return controlRows(d);
    case 'camera': return [slider('camera.sensMouse'), slider('camera.sensPad'), slider('camera.sensTouch'), slider('camera.turretAim'),
      choice('camera.invertMouse'), choice('camera.invertTouch'), slider('camera.fovFoot')];
    case 'graphics': return [choice('graphics.quality'), slider('graphics.scale'), choice('graphics.shadow'), choice('graphics.fx'), choice('graphics.fpsCap')];
    case 'comfort': return [slider('comfort.shake'), choice('comfort.reduceMotion'), choice('comfort.dimFlashes'), choice('comfort.hitStop'),
      choice('comfort.showFps'), { id: 'hintsReset', kind: 'button', text: T.hintsReset }];
    case 'info': return [
      { id: 'content', kind: 'text', text: TEXT.content.long, cls: 'st-long' },
      { id: 'flash', kind: 'text', text: TEXT.content.flashNote, cls: 'st-long' },
      { id: 'diag', kind: 'choice' },
      ...(diagOn ? [{ id: 'diagSave', kind: 'button', text: TEXT.diag.save } as RowDef] : []),
      { id: 'diagPrivacy', kind: 'text', text: TEXT.diag.privacy, cls: 'st-long' },
      { id: 'saved', kind: 'text', text: T.savedApart, cls: 'st-note' },
      { id: 'version', kind: 'text', text: '', cls: 'st-note' },
      { id: 'resetAll', kind: 'button', text: T.resetAll },
    ];
  }
}

export class SettingsMenu {
  readonly root: HTMLDivElement;
  isOpen = false;
  tab: TabId = 'sound';
  /** Fokus: Index in focusables (Zeilen, dann Fußleiste) */
  focus = 0;
  /** offene Rückfrage: 'tab' (Reiter zurücksetzen) | 'all' (alles), sonst null; askYes = Fokus auf „Ja“ */
  ask: 'tab' | 'all' | null = null;
  askYes = false;
  private tabsEl: HTMLDivElement;
  private rowsEl: HTMLDivElement;
  private footEl: HTMLDivElement;
  private backBtn: HTMLButtonElement;
  private resetBtn: HTMLButtonElement;
  private askEl: HTMLDivElement;
  private yesBtn: HTMLButtonElement;
  private noBtn: HTMLButtonElement;
  private rows: RowDef[] = [];
  private rowEls: HTMLDivElement[] = [];
  private valueEls: (HTMLElement | null)[] = [];
  private focusables: HTMLElement[] = [];
  private focusRow: number[] = [];
  private repV = { dir: 0, t: 0 };
  private repH = { dir: 0, t: 0 };
  private drag: { id: number; row: number; x: number; steps: number } | null = null;
  /** Belegen (Stufe 2): Feld-Fokus in Belegungszeilen, laufendes Belegen, offener Konflikt */
  slot = 0;
  cap: Capture | null = null;
  conflict: ConflictState | null = null;
  private keyEls: HTMLButtonElement[][] = [];
  private msgEls: (HTMLElement | null)[] = [];
  private swapEls: (HTMLButtonElement | null)[] = [];
  private abortEls: (HTMLButtonElement | null)[] = [];
  private devSig = '';
  private pendingMouse = '';

  constructor(private store: SettingsStore, private hooks: SettingsMenuHooks) {
    const root = document.createElement('div');
    root.id = 'settings';
    root.innerHTML = `<div class="st-panel" role="dialog" aria-label="${T.title}">
      <div class="st-head"><div class="st-title">${T.title}</div><div class="st-tabs" role="tablist"></div></div>
      <div class="st-rows"></div>
      <div class="st-foot"><button type="button" class="st-btn st-back">${T.back}</button>
        <div class="st-ask"><span>${T.ask}</span><button type="button" class="st-btn st-yes">${T.yes}</button><button type="button" class="st-btn st-no">${T.no}</button></div>
        <button type="button" class="st-btn st-reset">${T.resetTab}</button></div></div>`;
    document.body.appendChild(root);
    this.root = root;
    this.tabsEl = root.querySelector('.st-tabs')!;
    this.rowsEl = root.querySelector('.st-rows')!;
    this.footEl = root.querySelector('.st-foot')!;
    this.backBtn = root.querySelector('.st-back')!;
    this.resetBtn = root.querySelector('.st-reset')!;
    this.askEl = root.querySelector('.st-ask')!;
    this.yesBtn = root.querySelector('.st-yes')!;
    this.noBtn = root.querySelector('.st-no')!;
    for (const id of TABS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'st-tab'; b.dataset.tab = id; b.textContent = T.tabs[id];
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => { this.setTab(id); this.hooks.onSound(''); });
      this.tabsEl.appendChild(b);
    }
    this.backBtn.addEventListener('click', () => this.close(false));
    this.resetBtn.addEventListener('click', () => this.openAsk('tab'));
    this.yesBtn.addEventListener('click', () => this.answer(true));
    this.noBtn.addEventListener('click', () => this.answer(false));
    // Eingaben bleiben in der Tafel (nicht zum Startbildschirm/Spielfeld durchreichen)
    for (const ev of ['click', 'pointerdown', 'mousedown', 'contextmenu'] as const) root.addEventListener(ev, (e) => e.stopPropagation());
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // Belegen: Maustasten und Mausrad als Codes (die Tafel fängt sie ab, bevor das Spielfeld sie sieht)
    root.addEventListener('mousedown', (e) => { if (this.cap && this.rows[this.cap.row]?.dev === 'kb' && !this.cap.skip) this.pendingMouse = 'Mouse' + e.button; });
    root.addEventListener('wheel', (e) => {
      if (!this.cap || this.rows[this.cap.row]?.dev !== 'kb' || !e.deltaY) return;
      e.preventDefault();
      this.pendingMouse = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
    }, { passive: false });
    // Kein DOM-Fokus auf Knöpfen: Enter/Leertaste laufen nur über die Aktionen (sonst doppelt ausgelöst)
    root.addEventListener('mousedown', (e) => e.preventDefault());
    root.addEventListener('focusin', (e) => (e.target as HTMLElement).blur?.());
  }

  open(tab?: TabId) {
    this.isOpen = true;
    this.root.classList.add('open');
    this.ask = null;
    this.setTab(tab ?? this.tab);
  }

  close(resume: boolean) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.drag = null;
    this.cap = null; this.conflict = null;
    this.root.classList.remove('open');
    this.hooks.onClose(resume);
  }

  setTab(tab: TabId) {
    this.tab = tab;
    this.ask = null;
    this.cap = null; this.conflict = null; this.slot = 0;
    for (const b of this.tabsEl.children) {
      const on = (b as HTMLElement).dataset.tab === tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
      if (on) (b as HTMLElement).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    this.build();
    this.focus = 0;
    this.rowsEl.scrollTop = 0;
    this.applyFocus(false);
  }

  private devKey(d: ReturnType<SettingsMenuHooks['devices']>) { return `${+d.keyboard}${+d.pad}${+d.touch}${+d.vibrate}`; }

  private build() {
    const d = this.hooks.devices();
    this.devSig = this.devKey(d);
    this.rows = rowsFor(this.tab, d, !!this.hooks.diagActive?.());
    if (this.tab === 'graphics') this.rows.push(...styleRows(this.store, this.hooks));
    this.rowsEl.textContent = '';
    this.rowEls = []; this.valueEls = []; this.focusables = []; this.focusRow = [];
    this.keyEls = []; this.msgEls = []; this.swapEls = []; this.abortEls = [];
    this.rows.forEach((r, i) => {
      const el = document.createElement('div');
      el.className = `st-row st-k-${r.kind}` + (r.cls ? ' ' + r.cls : '');
      el.dataset.id = r.id;
      let val: HTMLElement | null = null;
      let keys: HTMLButtonElement[] = [], msg: HTMLElement | null = null, swap: HTMLButtonElement | null = null, abort: HTMLButtonElement | null = null;
      if (r.kind === 'bind') {
        const lab = document.createElement('div');
        lab.className = 'st-label';
        lab.textContent = actionLabel(r.dev!, r.action!);
        el.appendChild(lab);
        const ctl = document.createElement('div');
        ctl.className = 'st-ctl';
        for (let k = 0; k < SLOTS[r.dev!]; k++) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'st-btn st-key';
          b.dataset.slot = String(k);
          b.setAttribute('aria-label', `${actionLabel(r.dev!, r.action!)}: ${k === 0 ? T.slotMain : T.slotAlt}`);
          b.addEventListener('click', () => { if (this.cap || this.conflict) return; this.setFocusRow(i); this.slot = k; this.applyFocus(); this.startCapture(i, k); });
          keys.push(b); ctl.appendChild(b);
        }
        swap = document.createElement('button'); swap.type = 'button'; swap.className = 'st-btn st-swap'; swap.textContent = T.swap;
        abort = document.createElement('button'); abort.type = 'button'; abort.className = 'st-btn st-abort'; abort.textContent = T.abort;
        swap.addEventListener('click', () => this.resolveConflict(true));
        abort.addEventListener('click', () => this.resolveConflict(false));
        ctl.append(swap, abort);
        msg = document.createElement('div'); msg.className = 'st-msg';
        el.append(ctl, msg);
        this.focusables.push(el); this.focusRow.push(i);
      } else if (r.kind === 'text') {
        el.textContent = r.id === 'version' ? `${T.version}: ${this.hooks.version}` : r.text ?? '';
      } else if (r.kind === 'button') {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'st-btn st-action'; b.textContent = r.text ?? '';
        b.addEventListener('click', () => this.activate(i));
        el.appendChild(b);
        this.focusables.push(b); this.focusRow.push(i);
      } else {
        const lab = document.createElement('div');
        lab.className = 'st-label';
        lab.textContent = r.id === 'diag' ? TEXT.diag.row : T.rows[r.id] ?? r.id;
        const sub = r.id === 'diag' ? (this.hooks.diagAsk?.() ? TEXT.diag.askSub : TEXT.diag.sub) : T.sub[r.id];
        if (sub) { const s = document.createElement('small'); s.textContent = sub; lab.appendChild(s); }
        el.appendChild(lab);
        const ctl = document.createElement('div');
        ctl.className = 'st-ctl';
        if (r.kind === 'slider') {
          const minus = document.createElement('button'); minus.type = 'button'; minus.className = 'st-btn st-step st-minus'; minus.textContent = '−';
          const plus = document.createElement('button'); plus.type = 'button'; plus.className = 'st-btn st-step st-plus'; plus.textContent = '+';
          val = document.createElement('span'); val.className = 'st-val';
          minus.addEventListener('click', () => { this.setFocusRow(i); this.change(i, -1); });
          plus.addEventListener('click', () => { this.setFocusRow(i); this.change(i, 1); });
          ctl.append(minus, val, plus);
          this.attachDrag(el, i);
        } else {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'st-btn st-choice';
          b.addEventListener('click', () => { this.setFocusRow(i); this.change(i, 1); });
          val = b;
          ctl.appendChild(b);
        }
        el.appendChild(ctl);
        this.focusables.push(el); this.focusRow.push(i);
      }
      el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && r.kind !== 'text' && !this.ask && !this.cap && !this.conflict) this.setFocusRow(i); });
      this.rowEls.push(el); this.valueEls.push(val);
      this.keyEls.push(keys); this.msgEls.push(msg); this.swapEls.push(swap); this.abortEls.push(abort);
      this.rowsEl.appendChild(el);
    });
    this.focusables.push(this.backBtn); this.focusRow.push(-1);
    if (this.tab !== 'info') { this.focusables.push(this.resetBtn); this.focusRow.push(-2); }
    this.resetBtn.style.display = this.tab === 'info' ? 'none' : '';
    this.refresh();
  }

  /** Werte aller Zeilen neu schreiben (nach Änderungen) */
  refresh() {
    this.rows.forEach((r, i) => {
      const v = this.valueEls[i];
      if (v && r.path) v.textContent = this.format(r.path);
      else if (v && r.id === 'diag') v.textContent = this.hooks.diagActive?.() ? T.on : T.off;
      if (r.kind === 'bind') this.refreshBind(i);
    });
    this.footEl.classList.toggle('asking', this.ask !== null);
  }

  /** Belegungszeile: Feldtexte (Glyphen), leeres Hauptfeld rot, Hörmodus, Konflikt-/Hinweistext */
  private refreshBind(i: number) {
    const r = this.rows[i], dev = r.dev!, a = r.action!;
    const ov = this.store.s.controls;
    const slots = slotsOf(ov, dev, a);
    const fam = this.hooks.labels.family;
    const ex = effective(ov, dev, a).filter((c) => !slots.includes(c) && defaultExtras(dev, a).includes(c));
    this.keyEls[i].forEach((b, k) => {
      const listening = this.cap?.row === i && this.cap.slot === k;
      const c = slots[k] ?? '';
      let html = listening ? (dev === 'pad' ? T.listenPad : T.listen) : c ? codeLabel(c, fam, true) : '–';
      if (!listening && k === slots.length - 1 && ex.length) html += `<small>+${ex.map((x) => codeLabel(x, fam, true)).join('/')}</small>`;
      if (b.innerHTML !== html) b.innerHTML = html;
      b.classList.toggle('listen', listening);
      b.classList.toggle('empty', !listening && k === 0 && !c);
    });
    const el = this.rowEls[i], msg = this.msgEls[i]!;
    const cf = this.conflict?.row === i ? this.conflict : null;
    el.classList.toggle('conflict', !!cf);
    let text = '';
    if (cf) {
      const key = codeLabel(cf.code, fam, false);
      // QA M6 F1: alle Partner nennen („A ist schon „Links“ (Zu Fuß) und „Sockel zurück“ (Bauansicht)“)
      text = cf.c.fixed ? T.fixedConflict(key, actionLabel(dev, cf.c.action))
        : T.conflict(key, cf.all.map((x) => T.partner(actionLabel(dev, x.action), T.ctx[x.context] ?? x.context)));
      this.swapEls[i]!.style.display = cf.c.fixed ? 'none' : '';
      this.abortEls[i]!.textContent = cf.c.fixed ? T.ok : T.abort;
    } else if (this.cap?.row === i) text = this.cap.noteT > 0 ? this.cap.note : dev === 'pad' ? T.listenHintPad : T.listenHint;
    el.classList.toggle('note', !cf && this.cap?.row === i);
    if (msg.textContent !== text) msg.textContent = text;
  }

  /** Belegen beginnen (Feld wählen → „Taste drücken …“) */
  private startCapture(row: number, slot: number) {
    this.cap = { row, slot, t: TUNING.settings.rebindTimeout, skip: true, note: '', noteT: 0 };
    this.pendingMouse = '';
    this.refreshBind(row);
    this.applyFocus();
    this.hooks.onSound('');
  }
  private endCapture() {
    const c = this.cap;
    this.cap = null;
    if (c) this.refreshBind(c.row);
    this.applyFocus();
  }
  /** erfasster Code → belegen (Konflikt → Rückfrage in der Zeile) */
  private applyCode(code: string) {
    const c = this.cap!;
    const r = this.rows[c.row];
    const res = this.store.rebind(r.dev!, r.action!, c.slot, code, false);
    if (res.ok) { this.endCapture(); this.refresh(); this.hooks.onSound('bind'); return; }
    if (res.reason === 'reserved' || res.reason === 'invalid') { this.capNote(T.reserved(codeLabel(code, this.hooks.labels.family, false))); return; }
    this.conflict = { row: c.row, slot: c.slot, code, c: res.conflict!, all: res.conflicts ?? [res.conflict!], swap: !res.conflict!.fixed };
    this.cap = null;
    this.refreshBind(c.row);
    this.applyFocus();
    this.hooks.onSound('');
  }
  private capNote(text: string) {
    const c = this.cap!;
    c.note = text; c.noteT = TUNING.settings.rebindNoteTime;
    this.refreshBind(c.row);
  }
  /** Konflikt beantworten: Tauschen oder Abbrechen (bei festen Aktionen nur OK = Abbrechen) */
  private resolveConflict(swap: boolean) {
    const cf = this.conflict;
    if (!cf) return;
    this.conflict = null;
    const r = this.rows[cf.row];
    if (swap && !cf.c.fixed) this.store.rebind(r.dev!, r.action!, cf.slot, cf.code, true);
    this.refresh();
    this.applyFocus();
    this.hooks.onSound(swap ? 'bind' : '');
  }

  /** Belegen (je Bild): Escape/B bricht ab, gesperrte Codes werden gemeldet, 5 s ohne Eingabe → Abbruch */
  private updateCapture(dt: number, input: Input) {
    const c = this.cap!;
    const dev = this.rows[c.row].dev!;
    if (c.skip) { c.skip = false; this.pendingMouse = ''; return; }
    if (c.noteT > 0) { c.noteT -= dt; if (c.noteT <= 0) this.refreshBind(c.row); }
    c.t -= dt;
    if (c.t <= 0) { this.endCapture(); return; }
    let code = '';
    if (this.pendingMouse) { code = this.pendingMouse; this.pendingMouse = ''; }
    else for (const k of input.pressedCodes()) {
      if (k === 'Escape' || (dev === 'pad' && k === 'Pad1')) { this.endCapture(); this.hooks.onSound(''); return; }
      if (k.startsWith('Touch') || k === 'ShiftTab') continue;
      const isPad = k.startsWith('Pad');
      if (isPad !== (dev === 'pad')) continue;
      if (isReservedCode(k)) { this.capNote(T.reserved(codeLabel(k, this.hooks.labels.family, false))); continue; }
      code = k; break;
    }
    if (code) this.applyCode(code);
  }

  private format(path: string): string {
    const v = this.store.get(path);
    const f = FIELDS[path];
    if (path === 'controls.gliderInvert') return T.values.gliderInvert[String(v)];
    if (path === 'controls.autoLevel') return T.values.autoLevel[String(v)];
    if (path === 'graphics.quality') {
      const q = v as QualityLevel;
      return q === 'auto' ? `${T.values.quality.auto} (${T.values.quality[resolvePreset('auto', this.store.env)!]})` : T.values.quality[q];
    }
    if (path === 'graphics.shadow') return T.values.shadow[String(v)];
    if (path === 'graphics.fx') return T.values.fx[String(v)];
    if (path === 'graphics.fpsCap') return v === 0 ? T.off : String(v);
    if (path === 'graphics.style') {
      const eff = T.values.style[artStyleOf(this.store.s.graphics, this.store.env.artDefault)];
      return v === 'auto' ? `${eff} (${T.styleDefault})` : eff;
    }
    if (path === 'controls.padCurve') return T.values.padCurve[String(v)];
    if (path === 'controls.padGlyphs') return T.values.padGlyphs[String(v)];
    if (path === 'touch.vibrate') return T.values.touchVibrate[String(v)];
    if (path === 'camera.fovFoot') return `${v}°`;
    if (f.kind === 'bool') return v ? T.on : T.off;
    if (f.kind === 'sens') return `${(v as number).toFixed(2).replace('.', ',')} ×`;
    return `${v} %`;
  }

  private change(row: number, dir: number) {
    const r = this.rows[row];
    if (r?.id === 'diag') { this.hooks.onAction('diag'); this.hooks.onSound(''); return; }
    if (!r?.path) return;
    if (!this.store.step(r.path, dir)) return;
    this.hooks.onSound(r.path);
    // Grafikstil: Hinweis/Neuladen-Knopf ein- oder ausblenden (Fokus bleibt auf der Zeile)
    if (r.path === 'graphics.style') { const f = this.focus; this.build(); this.focus = Math.min(f, this.focusables.length - 1); this.applyFocus(false); }
  }

  private activate(row: number) {
    const r = this.rows[row];
    if (!r) return;
    this.setFocusRow(row);
    if (r.kind === 'button') {
      if (r.id === 'resetAll') this.openAsk('all');
      else { this.hooks.onAction(r.id); this.hooks.onSound(''); }
    } else if (r.kind === 'choice') this.change(row, 1);
  }

  private openAsk(kind: 'tab' | 'all') {
    this.ask = kind;
    this.askYes = false;
    this.footEl.classList.add('asking');
    this.applyFocus();
    this.hooks.onSound('');
  }

  private answer(yes: boolean) {
    const kind = this.ask;
    this.ask = null;
    this.footEl.classList.remove('asking');
    if (yes && kind) this.store.reset(kind === 'tab' ? this.tab : undefined);
    this.refresh();
    this.applyFocus();
    this.hooks.onSound('');
  }

  private setFocusRow(row: number) {
    const i = this.focusRow.indexOf(row);
    if (i >= 0 && i !== this.focus) { this.focus = i; this.applyFocus(); }
  }

  private applyFocus(scroll = true) {
    for (const el of this.root.querySelectorAll('.focus')) el.classList.remove('focus');
    let el: HTMLElement | undefined;
    if (this.ask) el = this.askYes ? this.yesBtn : this.noBtn;
    else el = this.focusables[Math.min(this.focus, this.focusables.length - 1)];
    if (!el) return;
    const row = this.focusRow[this.focus];
    const r = row >= 0 ? this.rows[row] : undefined;
    if (!this.ask && r?.kind === 'bind') {
      const cf = this.conflict?.row === row ? this.conflict : null;
      const target = cf ? (cf.swap ? this.swapEls[row]! : this.abortEls[row]!) : this.keyEls[row][Math.min(this.slot, this.keyEls[row].length - 1)];
      target.classList.add('focus');
      if (scroll) el.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    el.classList.add('focus');
    if (scroll && row >= 0 && !this.ask) el.scrollIntoView?.({ block: 'nearest' });
  }

  /** Ziehen über eine Regler-Zeile (Touch und Maus): dragPx je Schritt */
  private attachDrag(el: HTMLElement, row: number) {
    el.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      this.drag = { id: e.pointerId, row, x: e.clientX, steps: 0 };
      this.setFocusRow(row);
      try { el.setPointerCapture(e.pointerId); } catch { /* egal */ }
    });
    el.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const steps = Math.trunc((e.clientX - d.x) / TUNING.settings.dragPx);
      while (d.steps < steps) { d.steps++; this.change(row, 1); }
      while (d.steps > steps) { d.steps--; this.change(row, -1); }
    });
    const end = (e: PointerEvent) => { if (this.drag?.id === e.pointerId) this.drag = null; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // Der Browser deutet einen schnellen Wisch sonst als eigene Geste und verschluckt den nächsten Tipp, zum Beispiel auf einen Reiter.
    // Die erste Bewegung entscheidet: waagerecht gehört dem Regler, senkrecht scrollt der Browser die Liste.
    let start: Touch | null = null, own = false;
    el.addEventListener('touchstart', (e) => { start = e.touches.length === 1 ? e.touches[0] : null; own = false; }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (start) { const t = e.touches[0]; own = Math.abs(t.clientX - start.clientX) > Math.abs(t.clientY - start.clientY); start = null; }
      if (own && e.cancelable) e.preventDefault();
    }, { passive: false });
  }

  private repeat(r: { dir: number; t: number }, dir: number, dt: number): boolean {
    if (dir !== r.dir) { r.dir = dir; r.t = TUNING.settings.repeatDelay; return dir !== 0; }
    if (dir === 0) return false;
    r.t -= dt;
    if (r.t <= 0) { r.t += TUNING.settings.repeatRate; return true; }
    return false;
  }

  /** Tastatur/Gamepad (einmal je Bild, Echtzeit) */
  update(dt: number, input: Input) {
    if (!this.isOpen) return;
    if (this.cap) { this.updateCapture(dt, input); return; }
    if (this.conflict) {
      const th0 = TUNING.settings.stickThreshold;
      const h0 = (input.held('menuRight') || input.stick.x > th0 ? 1 : 0) - (input.held('menuLeft') || input.stick.x < -th0 ? 1 : 0);
      if (this.repeat(this.repH, h0, dt) && !this.conflict.c.fixed) { this.conflict.swap = !this.conflict.swap; this.applyFocus(); }
      if (input.pressed('cancel')) this.resolveConflict(false);
      else if (input.pressed('confirm')) this.resolveConflict(this.conflict.swap && !this.conflict.c.fixed);
      return;
    }
    // Geräte-Bereiche der Steuerung: neu aufbauen, wenn z. B. ein Gamepad dazukommt
    if (this.tab === 'controls' && this.devKey(this.hooks.devices()) !== this.devSig) {
      const f = this.focus;
      this.build();
      this.focus = Math.min(f, this.focusables.length - 1);
      this.applyFocus(false);
    }
    if (input.pressed('pause')) { this.close(true); return; }
    if (input.pressed('cancel')) {
      if (this.ask) this.answer(false);
      else this.close(false);
      return;
    }
    const tabPrev = input.pressed('tabPrev'), tabNext = !tabPrev && input.pressed('tabNext');
    if ((tabPrev || tabNext) && !this.ask) {
      const i = TABS.indexOf(this.tab);
      this.setTab(TABS[(i + (tabPrev ? -1 : 1) + TABS.length) % TABS.length]);
      this.hooks.onSound('');
      return;
    }
    const th = TUNING.settings.stickThreshold, st = input.stick;
    const v = (input.held('menuDown') || st.y > th ? 1 : 0) - (input.held('menuUp') || st.y < -th ? 1 : 0);
    const h = (input.held('menuRight') || st.x > th ? 1 : 0) - (input.held('menuLeft') || st.x < -th ? 1 : 0);
    const stepV = this.repeat(this.repV, v, dt), stepH = this.repeat(this.repH, h, dt);
    if (this.ask) {
      if (stepH) { this.askYes = !this.askYes; this.applyFocus(); }
      if (input.pressed('confirm')) this.answer(this.askYes);
      return;
    }
    const n = this.focusables.length;
    const row = this.focusRow[this.focus];
    if (stepV) {
      // Zeilen ↕, unterste Zeile → „Zurück“; aus der Fußleiste nach oben → letzte Zeile
      const footStart = this.focusRow.indexOf(-1);
      let f = this.focus;
      if (v > 0) f = row < 0 ? f : Math.min(footStart, f + 1);
      else f = row < 0 ? footStart - 1 : f - 1;
      f = Math.max(0, Math.min(n - 1, f));
      if (f !== this.focus) { this.focus = f; this.applyFocus(); this.hooks.onSound(''); }
    }
    const rk = row >= 0 ? this.rows[row].kind : null;
    if (stepH) {
      if (rk === 'bind') {
        const n2 = this.keyEls[row].length;
        const ns = Math.max(0, Math.min(n2 - 1, this.slot + h));
        if (ns !== this.slot) { this.slot = ns; this.applyFocus(); this.hooks.onSound(''); }
      } else if (row >= 0) this.change(row, h);
      else {
        // Fußleiste: Zurück ↔ Reiter zurücksetzen
        const other = this.focusRow.indexOf(row === -1 ? -2 : -1);
        if (other >= 0) { this.focus = other; this.applyFocus(); }
      }
    }
    if (input.pressed('confirm')) {
      if (row === -1) this.close(false);
      else if (row === -2) this.openAsk('tab');
      else if (rk === 'bind') this.startCapture(row, Math.min(this.slot, this.keyEls[row].length - 1));
      else this.activate(row);
    }
  }

  /** Debug/Tests (M6 17): Bildschirm-Rechtecke aller Steuerelemente */
  rects() {
    const vis = (r: Rect, c: Rect) => r.y >= c.y - 0.5 && r.y + r.h <= c.y + c.h + 0.5 && r.x >= c.x - 0.5 && r.x + r.w <= c.x + c.w + 0.5;
    const rowsClip = rectOf(this.rowsEl), tabsClip = rectOf(this.tabsEl);
    const tabs = [...this.tabsEl.children].map((b) => ({ id: (b as HTMLElement).dataset.tab!, active: b.classList.contains('on'), ...rectOf(b) }));
    const rows = this.rows.map((r, i) => {
      const el = this.rowEls[i];
      const ctl = [...el.querySelectorAll('button')].filter((b) => b.offsetParent !== null).map((b) => ({ kind: b.className.replace('st-btn ', '').replace(' focus', ''), ...rectOf(b) }));
      const row = rectOf(el);
      return { id: r.id, kind: r.kind, row, controls: ctl, visible: vis(row, rowsClip) };
    });
    const foot = [this.backBtn, this.resetBtn, this.yesBtn, this.noBtn].filter((b) => b.offsetParent !== null).map((b) => ({ kind: b.className.replace('st-btn ', ''), ...rectOf(b) }));
    return {
      open: this.isOpen, tab: this.tab, viewport: { w: innerWidth, h: innerHeight }, panel: rectOf(this.root.firstElementChild!),
      tabs, tabsClip, rows, rowsClip, foot, focus: this.focus, focusRow: this.focusRow[this.focus], ask: this.ask,
      slot: this.slot, capture: this.cap ? { row: this.cap.row, slot: this.cap.slot } : null,
      conflict: this.conflict ? { row: this.conflict.row, code: this.conflict.code, action: this.conflict.c.action, context: this.conflict.c.context, fixed: this.conflict.c.fixed, swap: this.conflict.swap, all: this.conflict.all.map((x) => x.action) } : null,
      scroll: { top: this.rowsEl.scrollTop, height: this.rowsEl.scrollHeight, client: this.rowsEl.clientHeight },
    };
  }

  /** Diagnose an/aus: Info-Reiter neu aufbauen (Zeile „Datei speichern“ kommt/geht), Fokus bleibt auf derselben Zeile */
  diagChanged() {
    if (!this.isOpen || this.tab !== 'info') return;
    const id = this.rows[this.focusRow[this.focus]]?.id;
    this.build();
    const i = this.rows.findIndex((r) => r.id === id);
    this.focus = i >= 0 ? Math.max(0, this.focusRow.indexOf(i)) : 0;
    this.applyFocus(false);
  }
  /** Zeile mit Kennung id fokussieren (z. B. 'diag' bei ?diag=1) */
  focusId(id: string) {
    const i = this.rows.findIndex((r) => r.id === id);
    if (i >= 0) this.focusRowAt(i);
  }

  /** Debug: Zeile in den sichtbaren Bereich holen und fokussieren */
  focusRowAt(row: number) { this.setFocusRow(row); this.rowEls[row]?.scrollIntoView({ block: 'nearest' }); }
}
