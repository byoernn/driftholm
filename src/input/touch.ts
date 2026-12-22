import { TUNING } from '../config/tuning';

/** Virtuelle Codes, die Touch-Knöpfe in das Aktionssystem einspeisen. */
export const TOUCH_CODES = {
  jump: 'TouchJump', fire: 'TouchFire', aim: 'TouchAim', interact: 'TouchInteract',
  nextTurret: 'TouchNext', pause: 'TouchPause', sprint: 'TouchSprint',
  /** Gürtelplatz 1–8: 'TouchBelt1' … 'TouchBelt8' */
  belt: 'TouchBelt',
  buildingMenu: 'TouchBuildingMenu', confirm: 'TouchConfirm', cancel: 'TouchCancel', drop: 'TouchDrop',
  timeSlow: 'TouchTimeSlow', timeNormal: 'TouchTimeNormal', timeFast: 'TouchTimeFast',
  boost: 'TouchBoost', brake: 'TouchBrake', home: 'TouchHome',
  /** M3.1: Kreis-Symbole der Energie-Weiche (Vorrang direkt wählen) */
  prioDefense: 'TouchPrioDefense', prioShield: 'TouchPrioShield', prioMaint: 'TouchPrioMaint',
  /** M4 4.3: Reiter „Truhe/Gürtel“ an der Leiste der Bauansicht */
  storeToggle: 'TouchStoreToggle',
  /** M5 9.4: Fahrthebel-Knopf neben der Weiche */
  drive: 'TouchDrive',
} as const;

export const isTouchDevice = () =>
  typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

export interface TouchContext {
  /** view = Bauansicht, menu = Gebäudemenü offen, glider = Flug (M3 6.5) */
  mode: 'foot' | 'turret' | 'view' | 'menu' | 'glider';
  /** Beschriftung des Kontextknopfs, leer = ausblenden */
  interactLabel: string;
  /** Knopf „⚙“ (Gebäudemenü) zeigen */
  gear: boolean;
  /** aktive Zeitstufe (Drei-Feld-Schalter) */
  timeStep: 'slow' | 'normal' | 'fast';
  /** „Bauen ✓“ bedienbar (Übergang fertig, Sockel gewählt) */
  canConfirm: boolean;
  /** Zeitreserve 0..1 (Füllstand im Zeitlupe-Feld), unter der Warnschwelle, Wechsel gerade verweigert */
  reserve?: number;
  reserveLow?: boolean;
  timeDenied?: boolean;
  paused: boolean;
  /** M4 4.3: Beschriftung von „Ablegen“ (mit Truhenhaus „Einlagern“/„Auslagern“) */
  dropLabel?: string;
}

/**
 * Touch-Steuerung: schwebender Stick links, Wischen rechts zum Blicken/Zielen,
 * Knöpfe für Springen/Jetpack, Feuer, Zoom, Turmwechsel, Kontextaktion und Pause.
 * Schreibt in die übergebenen Callbacks – die Spiellogik sieht nur Aktionen.
 */
export class TouchControls {
  readonly root: HTMLDivElement;
  /** Bewegungsvektor (-1..1), x = rechts, y = vorwärts */
  move = { x: 0, y: 0 };
  sprint = false;
  private lookDX = 0;
  private lookDY = 0;
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private stickBase: HTMLDivElement;
  private stickKnob: HTMLDivElement;
  private buttons: Record<string, HTMLButtonElement> = {};
  private aimToggled = false;
  private timeButtons: HTMLButtonElement[] = [];
  private mode: TouchContext['mode'] = 'foot';
  /** Tippen ins Bild in Bauansicht/Gebäudemenü (CSS-px), vom Spiel abgeholt */
  private taps: { x: number; y: number }[] = [];
  active = false;
  /** M6 10.2 (Stufe 2): Knopfgröße (Faktor), Deckkraft (0..1), Linkshänder (gespiegelt), Stick-Bereich (Anteil der Breite) */
  readonly opts: { scale: number; opacity: number; leftHanded: boolean; stickZone: number } = { scale: 1, opacity: 1, leftHanded: false, stickZone: TUNING.touch.stickZone };
  /** Vorschau „Layout ansehen“: gespeicherte Sichtbarkeit der Knöpfe */
  private previewSaved: string[] | null = null;

  constructor(private setCode: (code: string, down: boolean) => void) {
    const root = document.createElement('div');
    root.id = 'touch';
    this.root = root;
    this.stickBase = div('stick-base');
    this.stickKnob = div('stick-knob');
    this.stickBase.appendChild(this.stickKnob);
    root.appendChild(this.stickBase);

    const mk = (key: string, label: string, code: string, opts: { toggle?: boolean } = {}) => {
      const b = document.createElement('button');
      b.className = 'tbtn tbtn-' + key;
      b.dataset.key = key;
      b.innerHTML = label;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        b.setPointerCapture?.(e.pointerId);
        if (opts.toggle) {
          this.aimToggled = !this.aimToggled;
          b.classList.toggle('on', this.aimToggled);
          this.setCode(code, this.aimToggled);
          return;
        }
        b.classList.add('on');
        this.setCode(code, true);
      });
      const up = (e: PointerEvent) => {
        e.preventDefault(); e.stopPropagation();
        if (opts.toggle) return;
        b.classList.remove('on');
        this.setCode(code, false);
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      root.appendChild(b);
      this.buttons[key] = b;
    };
    mk('pause', '❚❚', TOUCH_CODES.pause);
    mk('jump', '<span>⤒</span><small>Sprung</small>', TOUCH_CODES.jump);
    mk('fire', '<span>✸</span><small>Feuer</small>', TOUCH_CODES.fire);
    mk('aim', '<span>◎</span><small>Zoom</small>', TOUCH_CODES.aim, { toggle: true });
    mk('next', '<span>⇆</span><small>Turm</small>', TOUCH_CODES.nextTurret);
    mk('interact', '', TOUCH_CODES.interact);
    mk('gear', '⚙', TOUCH_CODES.buildingMenu);
    mk('confirm', '<span>✓</span><small>Bauen</small>', TOUCH_CODES.confirm);
    mk('drop', '<small>Ablegen</small>', TOUCH_CODES.drop);
    mk('cancel', '✕', TOUCH_CODES.cancel);
    // Gleiter (M3 6.5): Boost auf dem Platz von „Zoom“, Bremse auf dem Platz von „Turm“, ⌂ auf dem Platz von „⚙“
    mk('boost', '<span>»</span><small>Boost</small>', TOUCH_CODES.boost);
    mk('brake', '<span>‖</span><small>Bremse</small>', TOUCH_CODES.brake);
    mk('home', '⌂', TOUCH_CODES.home);
    // Drei-Feld-Zeitschalter oben links neben Pause
    const ts = document.createElement('div');
    ts.className = 'time-switch';
    for (const [code, label, step] of [[TOUCH_CODES.timeSlow, '0,3×', 'slow'], [TOUCH_CODES.timeNormal, '1×', 'normal'], [TOUCH_CODES.timeFast, '3×', 'fast']] as const) {
      const b = document.createElement('button');
      b.className = 'tseg';
      b.dataset.step = step;
      b.textContent = label;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.setCode(code, true); });
      const up = (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); this.setCode(code, false); };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      ts.appendChild(b);
      this.timeButtons.push(b);
    }
    root.appendChild(ts);

    root.addEventListener('pointerdown', (e) => this.onDown(e));
    root.addEventListener('pointermove', (e) => this.onMove(e));
    root.addEventListener('pointerup', (e) => this.onUp(e));
    root.addEventListener('pointercancel', (e) => this.onUp(e));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(root);
  }

  /** Einstellungen anwenden: CSS-Variablen am Wurzelelement, Spiegelung als Klasse (auch am body für HUD-Elemente) */
  configure(scale: number, opacity: number, leftHanded: boolean, stickZone: number) {
    const o = this.opts;
    o.scale = scale; o.opacity = opacity; o.leftHanded = leftHanded; o.stickZone = stickZone;
    this.root.style.setProperty('--tz', String(scale));
    this.root.style.setProperty('--top', String(opacity));
    document.body.classList.toggle('left-handed', leftHanded);
    this.layout();
  }

  /**
   * Enge Bildschirme: rechte Spalte (Kontextknopf + Zahnrad/⌂) und Daumenfeld (Sprung + Turm/Bremse darüber) passen bei
   * vergrößerten Knöpfen nicht übereinander → Turm/Bremse wandern neben Zoom/Boost (Klasse tight).
   */
  layout() {
    const L = TUNING.touch.tight, z = this.opts.scale;
    this.root.classList.toggle('tight', z > 1 && innerHeight < L.base + L.perScale * z + L.margin);
  }

  /** M6 10.2: Vorschau des Layouts (halbtransparent über der Szene); off stellt die Sichtbarkeit wieder her */
  preview(on: boolean) {
    const keys = Object.keys(this.buttons);
    if (on && !this.previewSaved) {
      this.previewSaved = keys.map((k) => this.buttons[k].style.display);
      for (const k of keys) show(this.buttons[k], k === 'pause' || k === 'jump' || k === 'interact' || k === 'gear');
      if (!this.buttons.interact.textContent) this.buttons.interact.textContent = this.previewLabel;
      const zx = this.opts.leftHanded ? innerWidth * (1 - this.opts.stickZone / 2) : innerWidth * this.opts.stickZone / 2;
      this.stickBase.style.transform = `translate(${zx}px, ${innerHeight * 0.7}px)`;
      this.stickBase.classList.add('visible');
      this.stickKnob.style.transform = 'translate(0px, 0px)';
      this.root.classList.add('preview');
    } else if (!on && this.previewSaved) {
      keys.forEach((k, i) => { this.buttons[k].style.display = this.previewSaved![i]; });
      if (this.buttons.interact.dataset.label === undefined || this.buttons.interact.dataset.label === '') this.buttons.interact.textContent = '';
      this.previewSaved = null;
      this.stickBase.classList.remove('visible');
      this.root.classList.remove('preview');
    }
  }
  previewLabel = 'Benutzen';
  get previewing() { return this.previewSaved !== null; }

  /** Debug/Tests: Bildschirm-Rechtecke der sichtbaren Knöpfe */
  rects(): { key: string; x: number; y: number; w: number; h: number }[] {
    const out: { key: string; x: number; y: number; w: number; h: number }[] = [];
    for (const k of Object.keys(this.buttons)) {
      const b = this.buttons[k];
      if (b.style.display === 'none' || !b.offsetParent) continue;
      const r = b.getBoundingClientRect();
      out.push({ key: k, x: r.left, y: r.top, w: r.width, h: r.height });
    }
    const ts = this.timeButtons[0].parentElement!.getBoundingClientRect();
    out.push({ key: 'time', x: ts.left, y: ts.top, w: ts.width, h: ts.height });
    return out;
  }

  setActive(on: boolean) {
    this.active = on;
    this.root.classList.toggle('active', on);
    document.body.classList.toggle('touch-mode', on);
  }

  private onDown(e: PointerEvent) {
    if (!this.active) return;
    e.preventDefault();
    // Bauansicht/Gebäudemenü: kein Stick/Blick – Tippen wählt Sockel bzw. schließt das Menü
    if (this.mode === 'view' || this.mode === 'menu') { this.taps.push({ x: e.clientX, y: e.clientY }); return; }
    // M6: Stick-Bereich aus den Einstellungen; Linkshänder → Stick rechts
    const z = this.opts.stickZone;
    const leftZone = this.opts.leftHanded ? e.clientX > innerWidth * (1 - z) : e.clientX < innerWidth * z;
    if (leftZone && this.stickId === null) {
      this.stickId = e.pointerId;
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stickBase.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      this.stickBase.classList.add('visible');
      this.stickKnob.style.transform = 'translate(0px, 0px)';
    } else if (!leftZone && this.lookId === null) {
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
    } else return;
    this.root.setPointerCapture?.(e.pointerId);
  }

  private onMove(e: PointerEvent) {
    if (e.pointerId === this.stickId) {
      const R = TUNING.touch.stickRadius;
      let dx = e.clientX - this.stickOrigin.x, dy = e.clientY - this.stickOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx *= R / len; dy *= R / len; }
      this.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      const m = Math.min(1, len / R);
      const dz = TUNING.touch.stickDeadzone;
      const scaled = m < dz ? 0 : (m - dz) / (1 - dz);
      const nx = len > 0 ? dx / Math.min(len, R) : 0, ny = len > 0 ? dy / Math.min(len, R) : 0;
      this.move.x = nx * scaled;
      this.move.y = -ny * scaled;
      this.sprint = m >= TUNING.touch.sprintThreshold;
      this.stickBase.classList.toggle('sprint', this.sprint);
    } else if (e.pointerId === this.lookId) {
      this.lookDX += e.clientX - this.lookLast.x;
      this.lookDY += e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  private onUp(e: PointerEvent) {
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.move.x = this.move.y = 0;
      this.sprint = false;
      this.stickBase.classList.remove('visible', 'sprint');
    } else if (e.pointerId === this.lookId) {
      this.lookId = null;
    }
  }

  /** Tippen ins Bild (Bauansicht/Menü) seit dem letzten Aufruf. */
  takeTaps(): readonly { x: number; y: number }[] {
    if (this.taps.length === 0) return EMPTY;
    const t = this.taps;
    this.taps = [];
    return t;
  }

  /** Simuliertes Tippen (Debug viewTap). */
  pushTap(x: number, y: number) { this.taps.push({ x, y }); }

  /** Blick-Delta in Pixeln seit dem letzten Aufruf. */
  takeLook(): { x: number; y: number } {
    const r = { x: this.lookDX, y: this.lookDY };
    this.lookDX = this.lookDY = 0;
    return r;
  }

  /** Knöpfe passend zum Spielzustand ein-/ausblenden. */
  update(ctx: TouchContext) {
    if (this.previewSaved) return;
    const foot = ctx.mode === 'foot', turret = ctx.mode === 'turret', view = ctx.mode === 'view', glider = ctx.mode === 'glider';
    if (ctx.mode !== this.mode) {
      // Moduswechsel: laufende Stick-/Blickgesten beenden
      this.stickId = this.lookId = null;
      this.move.x = this.move.y = 0; this.sprint = false;
      this.stickBase.classList.remove('visible', 'sprint');
      this.mode = ctx.mode;
      this.root.dataset.mode = ctx.mode;
    }
    show(this.buttons.jump, foot);
    show(this.buttons.fire, turret || glider);
    show(this.buttons.boost, glider);
    show(this.buttons.brake, glider);
    show(this.buttons.home, glider);
    show(this.buttons.aim, turret);
    show(this.buttons.next, turret);
    show(this.buttons.gear, ctx.gear && foot);
    show(this.buttons.confirm, view);
    show(this.buttons.drop, view);
    const dl = ctx.dropLabel ?? 'Ablegen';
    if (this.buttons.drop.dataset.label !== dl) { this.buttons.drop.dataset.label = dl; this.buttons.drop.innerHTML = `<small>${dl}</small>`; }
    show(this.buttons.cancel, view || ctx.mode === 'menu');
    this.buttons.confirm.classList.toggle('disabled', !ctx.canConfirm);
    for (const b of this.timeButtons) b.classList.toggle('on', b.dataset.step === ctx.timeStep);
    const slowBtn = this.timeButtons[0];
    const r = (ctx.reserve ?? 1).toFixed(3);
    if (slowBtn.style.getPropertyValue('--res') !== r) slowBtn.style.setProperty('--res', r);
    slowBtn.classList.toggle('low', !!ctx.reserveLow);
    if (ctx.timeDenied) {
      const ts = slowBtn.parentElement!;
      ts.classList.remove('deny'); void ts.offsetWidth; ts.classList.add('deny');
    }
    const lbl = foot || turret || glider ? ctx.interactLabel : '';
    show(this.buttons.interact, lbl !== '');
    if (this.buttons.interact.dataset.label !== lbl) {
      this.buttons.interact.dataset.label = lbl;
      this.buttons.interact.textContent = lbl;
    }
    if (!turret && this.aimToggled) {
      this.aimToggled = false;
      this.buttons.aim.classList.remove('on');
      this.setCode(TOUCH_CODES.aim, false);
    }
    this.root.classList.toggle('paused', ctx.paused);
  }
}

const EMPTY: readonly { x: number; y: number }[] = [];
function div(cls: string) { const d = document.createElement('div'); d.className = cls; return d; }
function show(el: HTMLElement, on: boolean) { el.style.display = on ? '' : 'none'; }
