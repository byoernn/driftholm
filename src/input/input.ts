import { TUNING } from '../config/tuning';

/** Aktionen statt Tasten: Maus/Tastatur und Gamepad werden gleichwertig abgebildet. */
export type Action =
  | 'jump' | 'sprint' | 'fire' | 'aim' | 'interact' | 'nextTurret' | 'pause';

export const DEFAULT_KEYS: Record<Action, string[]> = {
  jump: ['Space'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  fire: ['Mouse0'],
  aim: ['Mouse2'],
  interact: ['KeyE'],
  nextTurret: ['KeyQ', 'Tab'],
  // Esc gibt im Browser den Pointer-Lock frei (→ Pause über pointerlockchange); P pausiert/setzt fort
  pause: ['KeyP'],
};

// Standard-Gamepad-Mapping (W3C)
const PAD: Record<Action, number[]> = {
  jump: [0], sprint: [10], fire: [7], aim: [6], interact: [3], nextTurret: [4, 5], pause: [9],
};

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

  /** Bewegungsachsen (-1..1): x = rechts, y = vorwärts */
  move = { x: 0, y: 0 };
  /** Blick-Delta dieses Frames in Radiant (bereits mit Empfindlichkeit) */
  look = { x: 0, y: 0 };
  private mouseDX = 0;
  private mouseDY = 0;
  usingGamepad = false;
  pointerLocked = false;
  /** Klick ins Spielfeld fordert Pointer-Lock an (aus, solange pausiert) */
  lockOnClick = true;

  constructor(private canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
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
      if (!this.pointerLocked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
  }

  /** Einmal pro gerendertem Frame aufrufen, bevor die Spiellogik liest. */
  poll(dt: number, mouseSens: number) {
    this.padPrev = this.padNow;
    this.padNow = new Set();
    let mx = 0, my = 0, lx = 0, ly = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      p.buttons.forEach((b, i) => { if (b.pressed) this.padNow.add(i); });
      mx = dz(p.axes[0] ?? 0); my = -dz(p.axes[1] ?? 0);
      lx = dz(p.axes[2] ?? 0); ly = dz(p.axes[3] ?? 0);
      if (mx || my || lx || ly || this.padNow.size) this.usingGamepad = true;
      break;
    }
    const k = (c: string) => (this.down.has(c) ? 1 : 0);
    const kx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    const ky = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    let x = kx || mx, y = ky || my;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    this.move.x = x; this.move.y = y;

    const inv = TUNING.camera.invertY ? -1 : 1;
    const ps = TUNING.camera.gamepadSensitivity * dt;
    this.look.x = this.mouseDX * mouseSens + lx * ps;
    this.look.y = (this.mouseDY * mouseSens + ly * ps) * inv;
    this.mouseDX = 0; this.mouseDY = 0;
  }

  /** Gamepad-Taste einer Aktion in diesem Frame neu gedrückt (z. B. Start/A auf dem Startbildschirm). */
  padPressed(a: Action): boolean {
    return PAD[a].some((b) => this.padNow.has(b) && !this.padPrev.has(b));
  }

  held(a: Action): boolean {
    return this.keys[a].some((c) => this.down.has(c)) || PAD[a].some((b) => this.padNow.has(b));
  }

  pressed(a: Action): boolean {
    return this.keys[a].some((c) => this.pressedThisFrame.has(c)) ||
      PAD[a].some((b) => this.padNow.has(b) && !this.padPrev.has(b));
  }

  /** Am Ende des Frames aufrufen. */
  endFrame() { this.pressedThisFrame.clear(); }

  /** Für automatisierte Tests: Taste programmatisch drücken/loslassen. */
  simulate(code: string, isDown: boolean) {
    if (isDown) { if (!this.down.has(code)) this.pressedThisFrame.add(code); this.down.add(code); }
    else this.down.delete(code);
  }
  simulateLook(dx: number, dy: number) { this.mouseDX += dx; this.mouseDY += dy; }
}
