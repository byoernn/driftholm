import { TUNING } from '../config/tuning';
import { TOUCH_CODES, TouchControls, isTouchDevice } from './touch';

/** Aktionen statt Tasten: Maus/Tastatur, Gamepad (Codes „PadN“, Standard-Mapping) und Touch gleichwertig. */
export type Action =
  | 'jump' | 'sprint' | 'fire' | 'aim' | 'interact' | 'nextTurret' | 'pause'
  | 'beltSlot1' | 'beltSlot2' | 'beltSlot3' | 'beltSlot4' | 'beltSlot5' | 'beltSlot6' | 'beltSlot7' | 'beltSlot8' | 'beltPrev' | 'beltNext' | 'buildView'
  | 'viewPrev' | 'viewNext' | 'viewRelicNext' | 'viewRelicPrev' | 'confirm' | 'cancel' | 'drop'
  | 'menuUp' | 'menuDown' | 'timeSlow' | 'timeFast' | 'timeSetSlow' | 'timeSetNormal' | 'timeSetFast' | 'buildingMenu'
  | 'glideBoost' | 'glideBrake' | 'glideHome'
  | 'priorityNext' | 'priorityDefense' | 'priorityShield' | 'priorityMaintenance'
  | 'viewStoreToggle'
  | 'driveNext'
  | 'menuLeft' | 'menuRight' | 'tabPrev' | 'tabNext';

/** Gürtelplätze 1–8 (Start 5 Plätze; 6–8 erst mit Gürtelerweiterungen ab M4) */
export const BELT_ACTIONS = ['beltSlot1', 'beltSlot2', 'beltSlot3', 'beltSlot4', 'beltSlot5', 'beltSlot6', 'beltSlot7', 'beltSlot8'] as const;

/** Mausrad: eine Raste = ein „gedrückter“ Code in diesem Frame. */
export const WHEEL_UP = 'WheelUp';
export const WHEEL_DOWN = 'WheelDown';

const T = TOUCH_CODES;
export const DEFAULT_KEYS: Record<Action, string[]> = {
  jump: ['Space', T.jump, 'Pad0'],
  sprint: ['ShiftLeft', 'ShiftRight', T.sprint, 'Pad10'],
  fire: ['Mouse0', T.fire, 'Pad7'],
  aim: ['Mouse2', T.aim, 'Pad6'],
  interact: ['KeyE', T.interact, 'Pad3'],
  nextTurret: ['KeyQ', 'Tab', T.nextTurret, 'Pad4', 'Pad5'],
  // Esc gibt im Browser den Pointer-Lock frei (→ Pause über pointerlockchange); P pausiert/setzt fort
  pause: ['KeyP', T.pause, 'Pad9'],
  beltSlot1: ['Digit1', 'Numpad1', T.belt + '1'],
  beltSlot2: ['Digit2', 'Numpad2', T.belt + '2'],
  beltSlot3: ['Digit3', 'Numpad3', T.belt + '3'],
  beltSlot4: ['Digit4', 'Numpad4', T.belt + '4'],
  beltSlot5: ['Digit5', 'Numpad5', T.belt + '5'],
  beltSlot6: ['Digit6', 'Numpad6', T.belt + '6'],
  beltSlot7: ['Digit7', 'Numpad7', T.belt + '7'],
  beltSlot8: ['Digit8', 'Numpad8', T.belt + '8'],
  beltPrev: ['Pad14'],
  beltNext: ['Pad15'],
  buildView: ['KeyB', 'Pad2'],
  viewPrev: ['KeyA', 'ArrowLeft', WHEEL_UP, 'Pad14'],
  viewNext: ['KeyD', 'ArrowRight', WHEEL_DOWN, 'Pad15'],
  viewRelicNext: ['KeyR', 'Pad5'],
  viewRelicPrev: ['Pad4'],
  confirm: ['Mouse0', 'KeyE', 'Enter', 'NumpadEnter', 'Space', 'Pad0', T.confirm],
  cancel: ['Mouse2', 'Backspace', 'Escape', 'Pad1', T.cancel],
  drop: ['KeyX', 'Pad3', T.drop],
  menuUp: ['KeyW', 'ArrowUp', WHEEL_UP, 'Pad12'],
  menuDown: ['KeyS', 'ArrowDown', WHEEL_DOWN, 'Pad13'],
  timeSlow: ['KeyT', 'Pad12'],
  timeFast: ['KeyG', 'Pad13'],
  timeSetSlow: [T.timeSlow],
  timeSetNormal: [T.timeNormal],
  timeSetFast: [T.timeFast],
  buildingMenu: [T.buildingMenu],
  // M3 Gleiter (Kontext 'glider' schließt Fuß-, Turm- und Bau-Aktionen aus)
  glideBoost: ['ShiftLeft', 'Pad10', T.boost],
  glideBrake: [T.brake],
  glideHome: ['KeyR', 'Pad1', T.home],
  // M3.1 Vorrang (Spezifikation M3-1 4.6): V / View weiterschalten; Kreis-Symbol antippen (Touch) bzw. anklicken (freie Maus)
  priorityNext: ['KeyV', 'Pad8'],
  priorityDefense: [T.prioDefense],
  priorityShield: [T.prioShield],
  priorityMaintenance: [T.prioMaint],
  // M4 4.3: Bauansicht – Leiste Gürtel ↔ Truhe (nur Kontext Bauansicht; zu Fuß bleibt X = Bauansicht öffnen)
  viewStoreToggle: ['KeyF', 'Pad2', T.storeToggle],
  // M5 9.4 Fahrthebel: C / R3 (Pad11) / Hebel-Knopf – Treiben → Fahrt → Volle Fahrt → Treiben, in allen Modi (nicht in Pause/Tafeln)
  driveNext: ['KeyC', 'Pad11', T.drive],
  // M6 9.3: Menü-Aktionen (fest, nicht umbelegbar): Wert ändern, Reiter wechseln (Umschalt+Tab = 'ShiftTab')
  menuLeft: ['KeyA', 'ArrowLeft', 'Pad14'],
  menuRight: ['KeyD', 'ArrowRight', 'Pad15'],
  tabPrev: ['KeyQ', 'ShiftTab', 'Pad4'],
  tabNext: ['KeyE', 'Tab', 'Pad5'],
};

/** M6 10.3: Empfindlichkeit je Gerät (Faktoren auf die Grundwerte) und Y-Umkehr je Gerät */
export interface LookOptions { mouse: number; pad: number; touch: number; invertMouse: boolean; invertPad: boolean; invertTouch: boolean }

/** Gleiter-Achsen (Spezifikation M3 6.5): Kurve/Nicken −1..1 (oben = Nase hoch), Schub −1..1. */
export interface GlideAxes { steerX: number; steerY: number; throttle: number }

/**
 * Fordert Pointer-Lock an und meldet das Ergebnis. Behandelt alte (void) und neue (Promise) API
 * sowie pointerlockerror. Löst nie eine unbehandelte Rejection aus.
 */
export function requestPointerLockSafe(el: HTMLElement): Promise<boolean> {
  return new Promise((resolve) => {
    if (!el.requestPointerLock) { resolve(false); return; }
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      document.removeEventListener('pointerlockchange', onChange);
      document.removeEventListener('pointerlockerror', onError);
      resolve(ok);
    };
    const onChange = () => finish(document.pointerLockElement === el);
    const onError = () => finish(false);
    document.addEventListener('pointerlockchange', onChange);
    document.addEventListener('pointerlockerror', onError);
    try {
      const r = el.requestPointerLock() as unknown;
      if (r && typeof (r as Promise<void>).then === 'function') {
        (r as Promise<void>).then(() => finish(document.pointerLockElement === el), () => finish(false));
      }
    } catch {
      finish(false);
    }
  });
}

const DEADZONE = 0.18;
const dz = (v: number) => (Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE));

export class Input {
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private padPrev = new Set<number>();
  private padNow = new Set<number>();
  keys: Record<Action, string[]> = structuredClone(DEFAULT_KEYS);
  /** Rohe Maus-Deltas dieses Frames in px (auch ohne Pointer-Lock; Bauansicht-Cursor) */
  mouseRaw = { x: 0, y: 0 };
  private rawDX = 0;
  private rawDY = 0;
  /** Linker Stick roh (x rechts, y unten), für Bauansicht/Gebäudemenü; Debug kann überschreiben */
  stick = { x: 0, y: 0 };
  stickOverride: { x: number; y: number } | null = null;

  /** Bewegungsachsen (-1..1): x = rechts, y = vorwärts */
  move = { x: 0, y: 0 };
  /** M3: Gleiter-Achsen (Maus-Stick, linker Stick, Touch-Stick; W/S bzw. rechter Stick y; A/D bzw. LB/RB auf steerX) */
  glide: GlideAxes = { steerX: 0, steerY: 0, throttle: 0 };
  /** virtueller Maus-Stick des Gleiters (−1..1, zentriert sich selbst); y oben = +1 */
  mouseStick = { x: 0, y: 0 };
  /** Blick-Delta dieses Frames in Radiant (bereits mit Empfindlichkeit) */
  look = { x: 0, y: 0 };
  private mouseDX = 0;
  private mouseDY = 0;
  usingGamepad = false;
  /** Letzte Eingabe kam per Touch (steuert Hinweise und Touch-Overlay) */
  usingTouch = false;
  readonly touch: TouchControls;
  pointerLocked = false;
  /** Klick ins Spielfeld fordert Pointer-Lock an (aus, solange pausiert) */
  lockOnClick = true;
  /** M6: Blick-Faktoren je Gerät aus den Einstellungen (Standard 1/aus = Verhalten wie M1–M5) */
  readonly lookOpts: LookOptions = { mouse: 1, pad: 1, touch: 1, invertMouse: false, invertPad: false, invertTouch: false };

  constructor(private canvas: HTMLElement) {
    this.touch = new TouchControls((code, isDown) => this.simulate(code, isDown));
    if (isTouchDevice()) this.setTouch(true);
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') { if (!this.usingTouch) this.setTouch(true); }
      else if (e.pointerType === 'mouse' && this.usingTouch) this.setTouch(false);
    }, { capture: true });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (this.usingTouch) this.setTouch(false);
      if (e.code === 'Tab' && e.shiftKey && !e.repeat) this.pressedThisFrame.add('ShiftTab');
      if (!this.down.has(e.code)) this.pressedThisFrame.add(e.code);
      this.down.add(e.code);
      this.usingGamepad = false;
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('mousedown', (e) => {
      this.usingGamepad = false;
      // Ein Klick, der nur den Mausblick holt, soll nicht zugleich schießen
      if (!this.pointerLocked && this.lockOnClick) { void requestPointerLockSafe(canvas); return; }
      const c = 'Mouse' + e.button;
      if (!this.down.has(c)) this.pressedThisFrame.add(c);
      this.down.add(c);
    });
    window.addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });
    window.addEventListener('mousemove', (e) => {
      if (e.movementX || e.movementY) this.usingGamepad = false;
      this.rawDX += e.movementX;
      this.rawDY += e.movementY;
      if (!this.pointerLocked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.deltaY) this.pressedThisFrame.add(e.deltaY < 0 ? WHEEL_UP : WHEEL_DOWN);
    }, { passive: false });
  }

  private setTouch(on: boolean) {
    this.usingTouch = on;
    this.touch.setActive(on);
    if (on) this.usingGamepad = false;
  }

  /** Einmal pro gerendertem Frame aufrufen, bevor die Spiellogik liest. */
  poll(dt: number, mouseSens: number, touchSens: number = TUNING.touch.lookSensitivity) {
    const prev = this.padPrev;
    this.padPrev = this.padNow;
    this.padNow = prev;
    this.padNow.clear();
    let mx = 0, my = 0, lx = 0, ly = 0, rsx = 0, rsy = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      p.buttons.forEach((b, i) => { if (b.pressed) this.padNow.add(i); });
      rsx = p.axes[0] ?? 0; rsy = p.axes[1] ?? 0;
      mx = dz(rsx); my = -dz(rsy);
      lx = dz(p.axes[2] ?? 0); ly = dz(p.axes[3] ?? 0);
      if (mx || my || lx || ly || this.padNow.size) this.usingGamepad = true;
      break;
    }
    // Gamepad-Tasten als Codes „PadN“ in dieselben Mengen wie Tastatur/Touch
    for (const i of this.padNow) if (!this.padPrev.has(i)) { this.pressedThisFrame.add('Pad' + i); this.down.add('Pad' + i); }
    for (const i of this.padPrev) if (!this.padNow.has(i)) this.down.delete('Pad' + i);
    this.stick.x = this.stickOverride ? this.stickOverride.x : rsx;
    this.stick.y = this.stickOverride ? this.stickOverride.y : rsy;
    this.mouseRaw.x = this.rawDX; this.mouseRaw.y = this.rawDY;
    this.rawDX = 0; this.rawDY = 0;
    const k = (c: string) => (this.down.has(c) ? 1 : 0);
    const kx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    const ky = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    const t = this.touch;
    let x = kx || mx || t.move.x, y = ky || my || t.move.y;
    this.simulate(TOUCH_CODES.sprint, t.sprint);
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    this.move.x = x; this.move.y = y;

    // Gleiter: Maus als virtueller Stick (mouseStickPx = volle Auslenkung, zentriert mit mouseStickTau)
    const G = TUNING.glider;
    const ms = this.mouseStick;
    ms.x += this.mouseDX / G.mouseStickPx; ms.y -= this.mouseDY / G.mouseStickPx;
    const ml = Math.hypot(ms.x, ms.y);
    if (ml > 1) { ms.x /= ml; ms.y /= ml; }
    const decay = Math.exp(-dt / G.mouseStickTau);
    ms.x *= decay; ms.y *= decay;
    const ts = TUNING.touch.gliderSensitivity;
    const roll = kx + k('Pad5') - k('Pad4');
    const gx = ms.x + mx + t.move.x * ts + roll;
    const gy = ms.y + my + t.move.y * ts;
    this.glide.steerX = Math.max(-1, Math.min(1, gx));
    this.glide.steerY = Math.max(-1, Math.min(1, gy));
    this.glide.throttle = Math.max(-1, Math.min(1, ky - ly));

    const inv = TUNING.camera.invertY ? -1 : 1;
    const lo = this.lookOpts;
    const ms2 = mouseSens * lo.mouse, ts2 = touchSens * lo.touch;
    const ps = TUNING.camera.gamepadSensitivity * dt * lo.pad;
    const tl = t.takeLook();
    this.look.x = this.mouseDX * ms2 + lx * ps + tl.x * ts2;
    this.look.y = (this.mouseDY * ms2 * (lo.invertMouse ? -1 : 1) + ly * ps * (lo.invertPad ? -1 : 1) + tl.y * ts2 * (lo.invertTouch ? -1 : 1)) * inv;
    this.mouseDX = 0; this.mouseDY = 0;
  }

  /** Gamepad-Taste einer Aktion in diesem Frame neu gedrückt (z. B. Start/A auf dem Startbildschirm). */
  padPressed(a: Action): boolean {
    return this.keys[a].some((c) => c.startsWith('Pad') && this.pressedThisFrame.has(c));
  }

  held(a: Action): boolean {
    return this.keys[a].some((c) => this.down.has(c));
  }

  pressed(a: Action): boolean {
    return this.keys[a].some((c) => this.pressedThisFrame.has(c));
  }

  /** Bestimmter Code in diesem Frame gedrückt (z. B. nur Tastatur T, nicht Steuerkreuz). */
  pressedCode(code: string): boolean { return this.pressedThisFrame.has(code); }

  /** Kam die Aktion in diesem Frame von einer Gamepad-Taste? */
  pressedByPad(a: Action): boolean { return this.padPressed(a); }

  /** Am Ende des Frames aufrufen. */
  endFrame() { this.pressedThisFrame.clear(); }

  /** Für automatisierte Tests: Taste programmatisch drücken/loslassen. */
  simulate(code: string, isDown: boolean) {
    if (isDown) { if (!this.down.has(code)) this.pressedThisFrame.add(code); this.down.add(code); }
    else this.down.delete(code);
  }
  simulateLook(dx: number, dy: number) { this.mouseDX += dx; this.mouseDY += dy; this.rawDX += dx; this.rawDY += dy; }
}
