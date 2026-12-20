import { TUNING } from '../config/tuning';

/** Virtuelle Codes, die Touch-Knöpfe in das Aktionssystem einspeisen. */
export const TOUCH_CODES = {
  jump: 'TouchJump', fire: 'TouchFire', aim: 'TouchAim', interact: 'TouchInteract',
  nextTurret: 'TouchNext', pause: 'TouchPause', sprint: 'TouchSprint',
} as const;

export const isTouchDevice = () =>
  typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

export interface TouchContext {
  mode: 'foot' | 'turret';
  /** Beschriftung des Kontextknopfs, leer = ausblenden */
  interactLabel: string;
  paused: boolean;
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
  active = false;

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

    root.addEventListener('pointerdown', (e) => this.onDown(e));
    root.addEventListener('pointermove', (e) => this.onMove(e));
    root.addEventListener('pointerup', (e) => this.onUp(e));
    root.addEventListener('pointercancel', (e) => this.onUp(e));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(root);
  }

  setActive(on: boolean) {
    this.active = on;
    this.root.classList.toggle('active', on);
    document.body.classList.toggle('touch-mode', on);
  }

  private onDown(e: PointerEvent) {
    if (!this.active) return;
    e.preventDefault();
    const leftZone = e.clientX < innerWidth * TUNING.touch.stickZone;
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

  /** Blick-Delta in Pixeln seit dem letzten Aufruf. */
  takeLook(): { x: number; y: number } {
    const r = { x: this.lookDX, y: this.lookDY };
    this.lookDX = this.lookDY = 0;
    return r;
  }

  /** Knöpfe passend zum Spielzustand ein-/ausblenden. */
  update(ctx: TouchContext) {
    const foot = ctx.mode === 'foot';
    show(this.buttons.jump, foot);
    show(this.buttons.fire, !foot);
    show(this.buttons.aim, !foot);
    show(this.buttons.next, !foot);
    const lbl = ctx.interactLabel;
    show(this.buttons.interact, lbl !== '');
    if (this.buttons.interact.dataset.label !== lbl) {
      this.buttons.interact.dataset.label = lbl;
      this.buttons.interact.textContent = lbl;
    }
    if (foot && this.aimToggled) {
      this.aimToggled = false;
      this.buttons.aim.classList.remove('on');
      this.setCode(TOUCH_CODES.aim, false);
    }
    this.root.classList.toggle('paused', ctx.paused);
  }
}

function div(cls: string) { const d = document.createElement('div'); d.className = cls; return d; }
function show(el: HTMLElement, on: boolean) { el.style.display = on ? '' : 'none'; }
