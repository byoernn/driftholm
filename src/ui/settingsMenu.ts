import { TUNING } from '../config/tuning';
import type { Input } from '../input/input';
import { FIELDS, resolvePreset, type QualityLevel, type SettingsStore } from '../systems/settings';
import { TEXT } from './texts';

/**
 * M6 9–10 (Stufe 1): Einstellungen-Tafel über dem Spiel. Reiter oben, Zeilen darunter (senkrecht scrollbar), Fußleiste fest.
 * Bedienung über Aktionen (Tastatur/Gamepad: menuUp/Down/Left/Right, tabPrev/Next, confirm, cancel, pause) und Touch/Maus
 * (Tippen auf −/+, Wert-Knöpfe, Ziehen über die Zeile). Jede Änderung wirkt sofort; gespeichert wird im SettingsStore.
 * DOM wird nur bei Reiterwechsel neu aufgebaut, Werte bei Änderungen – nichts pro Bild.
 */
export type TabId = 'sound' | 'controls' | 'camera' | 'graphics' | 'comfort' | 'info';
export const TABS: readonly TabId[] = ['sound', 'controls', 'camera', 'graphics', 'comfort', 'info'];

type RowKind = 'slider' | 'choice' | 'button' | 'text';
interface RowDef { id: string; kind: RowKind; path?: string; text?: string; cls?: string }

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
}

/** Bildschirm-Rechteck (CSS-px) */
export interface Rect { x: number; y: number; w: number; h: number }
const rectOf = (el: Element): Rect => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

function rowsFor(tab: TabId): RowDef[] {
  switch (tab) {
    case 'sound': return [slider('audio.master'), slider('audio.fx'), slider('audio.music'), slider('audio.ambience'), choice('audio.bgAudio')];
    case 'controls': return [choice('controls.gliderInvert'), choice('controls.autoLevel')];
    case 'camera': return [slider('camera.sensMouse'), slider('camera.sensPad'), slider('camera.sensTouch'), slider('camera.turretAim'),
      choice('camera.invertMouse'), choice('camera.invertTouch'), slider('camera.fovFoot')];
    // „Effektdichte“ (graphics.fx) ist im Format und in den Stufen enthalten, die Zeile erscheint mit dem Partikel-Budget (Stufe 4)
    case 'graphics': return [choice('graphics.quality'), slider('graphics.scale'), choice('graphics.shadow'), choice('graphics.fpsCap')];
    case 'comfort': return [slider('comfort.shake'), choice('comfort.reduceMotion'), choice('comfort.dimFlashes'), choice('comfort.hitStop'),
      choice('comfort.showFps'), { id: 'hintsReset', kind: 'button', text: T.hintsReset }];
    case 'info': return [
      { id: 'content', kind: 'text', text: TEXT.content.long, cls: 'st-long' },
      { id: 'flash', kind: 'text', text: TEXT.content.flashNote, cls: 'st-long' },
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
    this.root.classList.remove('open');
    this.hooks.onClose(resume);
  }

  setTab(tab: TabId) {
    this.tab = tab;
    this.ask = null;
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

  private build() {
    this.rows = rowsFor(this.tab);
    this.rowsEl.textContent = '';
    this.rowEls = []; this.valueEls = []; this.focusables = []; this.focusRow = [];
    this.rows.forEach((r, i) => {
      const el = document.createElement('div');
      el.className = `st-row st-k-${r.kind}` + (r.cls ? ' ' + r.cls : '');
      el.dataset.id = r.id;
      let val: HTMLElement | null = null;
      if (r.kind === 'text') {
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
        lab.textContent = T.rows[r.id] ?? r.id;
        const sub = T.sub[r.id];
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
      el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && r.kind !== 'text' && !this.ask) this.setFocusRow(i); });
      this.rowEls.push(el); this.valueEls.push(val);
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
    });
    this.footEl.classList.toggle('asking', this.ask !== null);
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
    if (path === 'camera.fovFoot') return `${v}°`;
    if (f.kind === 'bool') return v ? T.on : T.off;
    if (f.kind === 'sens') return `${(v as number).toFixed(2).replace('.', ',')} ×`;
    return `${v} %`;
  }

  private change(row: number, dir: number) {
    const r = this.rows[row];
    if (!r?.path) return;
    if (this.store.step(r.path, dir)) this.hooks.onSound(r.path);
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
    el.classList.add('focus');
    if (scroll && this.focusRow[this.focus] >= 0 && !this.ask) el.scrollIntoView?.({ block: 'nearest' });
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
    if (stepH) {
      if (row >= 0) this.change(row, h);
      else {
        // Fußleiste: Zurück ↔ Reiter zurücksetzen
        const other = this.focusRow.indexOf(row === -1 ? -2 : -1);
        if (other >= 0) { this.focus = other; this.applyFocus(); }
      }
    }
    if (input.pressed('confirm')) {
      if (row === -1) this.close(false);
      else if (row === -2) this.openAsk('tab');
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
      const ctl = [...el.querySelectorAll('button')].map((b) => ({ kind: b.className.replace('st-btn ', ''), ...rectOf(b) }));
      const row = rectOf(el);
      return { id: r.id, kind: r.kind, row, controls: ctl, visible: vis(row, rowsClip) };
    });
    const foot = [this.backBtn, this.resetBtn, this.yesBtn, this.noBtn].filter((b) => b.offsetParent !== null).map((b) => ({ kind: b.className.replace('st-btn ', ''), ...rectOf(b) }));
    return {
      open: this.isOpen, tab: this.tab, viewport: { w: innerWidth, h: innerHeight }, panel: rectOf(this.root.firstElementChild!),
      tabs, tabsClip, rows, rowsClip, foot, focus: this.focus, focusRow: this.focusRow[this.focus], ask: this.ask,
      scroll: { top: this.rowsEl.scrollTop, height: this.rowsEl.scrollHeight, client: this.rowsEl.clientHeight },
    };
  }

  /** Debug: Zeile in den sichtbaren Bereich holen und fokussieren */
  focusRowAt(row: number) { this.setFocusRow(row); this.rowEls[row]?.scrollIntoView({ block: 'nearest' }); }
}
