import { TUNING } from '../config/tuning';
import { TOUCH_CODES, TouchControls, isTouchDevice } from './touch';
import { DEFAULT_KEYS, WHEEL_DOWN, WHEEL_UP, type Action } from './actions';
import { buildKeyMap, type Overrides } from './bindings';
import { radialDeadzone, shapeLook, type Vec2 } from './padMath';

export { BELT_ACTIONS, DEFAULT_KEYS, WHEEL_DOWN, WHEEL_UP, type Action } from './actions';

/** M6 10.3: Empfindlichkeit je Gerät (Faktoren auf die Grundwerte) und Y-Umkehr je Gerät */
export interface LookOptions { mouse: number; pad: number; touch: number; invertMouse: boolean; invertPad: boolean; invertTouch: boolean }
/** M6 13 (Stufe 2): Gamepad-Feinschliff aus den Einstellungen */
export interface PadOptions {
  /** innere Totzone 0..1 (radial) */
  deadInner: number;
  /** Exponent der Blickkurve (1 = linear) */
  curveExp: number;
  swapSticks: boolean;
  /** Turm: Feinzone für den Blick-Stick */
  turret: boolean;
}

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

const TRIGGERS = new Set<number>(TUNING.pad.triggerButtons);

export class Input {
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private padPrev = new Set<number>();
  private padNow = new Set<number>();
  /** Codes je Aktion (Tastatur wirksam + Touch + Gamepad wirksam); M6 Stufe 2: aus den Belegungen (applyBindings) */
  keys: Record<Action, string[]> = structuredClone(DEFAULT_KEYS);
  /** Bewegung zu Fuß: nur Tastatur-Codes der Aktionen move* (der Stick ist Achse) */
  private moveKb: Record<'f' | 'b' | 'l' | 'r', string[]> = { f: [], b: [], l: [], r: [] };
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
  /** M6 13: Totzone, Kurve, Sticks tauschen (aus den Einstellungen; Turm setzt main je Bild) */
  readonly padOpts: PadOptions = { deadInner: 0.15, curveExp: TUNING.pad.curves.standard, swapSticks: false, turret: false };
  /** M6 10.2: Tastatur bzw. Gamepad je benutzt (Menü zeigt die Bereiche erst dann) */
  keyboardSeen = false;
  padSeen = false;
  /** gamepad.id des zuletzt gesehenen Pads (Glyphen-Familie), null = nie eins gesehen; padIdOverride = Debug padProfile */
  padId: string | null = null;
  padIdOverride: string | null = null;
  /** Gamepad ohne Standard-Belegung gesehen (einmal je id gemeldet) */
  onNonStandardPad: ((id: string) => void) | null = null;
  private reportedPads = new Set<string>();
  /** gerade angeschlossenes Gamepad (für Rumble) */
  activePad: Gamepad | null = null;
  /** Belegungen haben sich geändert (Beschriftungen neu) */
  bindingVersion = 0;
  /** Review R4 / QA-Risiko: in diesem Bild kam eine Gamepad-Eingabe (Knopf oder Stick über der Totzone) */
  padActive = false;
  private readonly lv: Vec2 = { x: 0, y: 0 };
  private readonly mv: Vec2 = { x: 0, y: 0 };

  constructor(private canvas: HTMLElement) {
    this.touch = new TouchControls((code, isDown) => this.simulate(code, isDown));
    this.applyBindings(null);
    if (isTouchDevice()) this.setTouch(true);
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') { if (!this.usingTouch) this.setTouch(true); }
      else if (e.pointerType === 'mouse' && this.usingTouch) this.setTouch(false);
    }, { capture: true });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (this.usingTouch) this.setTouch(false);
      this.keyboardSeen = true;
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

  /** M6 Stufe 2: Belegungen (Abweichungen) anwenden; null = Standard */
  applyBindings(ov: Overrides | null) {
    this.keys = buildKeyMap(ov ?? { keys: {}, pad: {} });
    const kb = (a: Action) => this.keys[a].filter((c) => !c.startsWith('Pad') && !c.startsWith('Touch'));
    this.moveKb.f = kb('moveForward'); this.moveKb.b = kb('moveBack'); this.moveKb.l = kb('moveLeft'); this.moveKb.r = kb('moveRight');
    this.bindingVersion++;
  }

  private setTouch(on: boolean) {
    this.usingTouch = on;
    this.touch.setActive(on);
    if (on) this.usingGamepad = false;
  }

  private anyDown(codes: readonly string[]): number {
    for (let i = 0; i < codes.length; i++) if (this.down.has(codes[i])) return 1;
    return 0;
  }

  /** Einmal pro gerendertem Frame aufrufen, bevor die Spiellogik liest. */
  poll(dt: number, mouseSens: number, touchSens: number = TUNING.touch.lookSensitivity) {
    const prev = this.padPrev;
    this.padPrev = this.padNow;
    this.padNow = prev;
    this.padNow.clear();
    let mx = 0, my = 0, lx = 0, ly = 0, rsx = 0, rsy = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const po = this.padOpts;
    this.activePad = null;
    // Review R2: ohne (getrenntes) Pad keine alten Stick-Werte weiterverwenden
    this.lv.x = this.lv.y = 0; this.mv.x = this.mv.y = 0;
    this.padActive = false;
    for (const p of pads) {
      if (!p) continue;
      this.activePad = p;
      this.padSeen = true;
      if (this.padId !== p.id) this.padId = p.id;
      if (p.mapping !== 'standard' && !this.reportedPads.has(p.id)) { this.reportedPads.add(p.id); this.onNonStandardPad?.(p.id); }
      const bs = p.buttons;
      // M6 13: Trigger (fire/aim) ab value ≥ trigger, sonst pressed
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        // Review R11: Hysterese – gedrückt ab trigger, losgelassen erst unter triggerRelease (keine Mehrfach-Kanten um 0,3)
        if (TRIGGERS.has(i) ? b.value >= (this.padPrev.has(i) ? TUNING.pad.triggerRelease : TUNING.pad.trigger) : b.pressed) this.padNow.add(i);
      }
      // Bewegungs-Stick links (Achsen 0/1), Blick-Stick rechts (2/3); „Sticks tauschen“ vertauscht die Paare
      const a0 = p.axes[0] ?? 0, a1 = p.axes[1] ?? 0, a2 = p.axes[2] ?? 0, a3 = p.axes[3] ?? 0;
      rsx = po.swapSticks ? a2 : a0; rsy = po.swapSticks ? a3 : a1;
      const lookX = po.swapSticks ? a0 : a2, lookY = po.swapSticks ? a1 : a3;
      radialDeadzone(rsx, rsy, po.deadInner, TUNING.pad.deadOuter, this.mv);
      mx = this.mv.x; my = -this.mv.y;
      radialDeadzone(lookX, lookY, po.deadInner, TUNING.pad.deadOuter, this.lv);
      ly = this.lv.y;
      shapeLook(this.lv, po.curveExp, po.turret);
      lx = this.lv.x;
      if (mx || my || lx || ly || this.padNow.size) { this.usingGamepad = true; this.padActive = true; }
      break;
    }
    // Gamepad-Tasten als Codes „PadN“ in dieselben Mengen wie Tastatur/Touch
    for (const i of this.padNow) if (!this.padPrev.has(i)) { this.pressedThisFrame.add('Pad' + i); this.down.add('Pad' + i); }
    for (const i of this.padPrev) if (!this.padNow.has(i)) this.down.delete('Pad' + i);
    this.stick.x = this.stickOverride ? this.stickOverride.x : rsx;
    this.stick.y = this.stickOverride ? this.stickOverride.y : rsy;
    this.mouseRaw.x = this.rawDX; this.mouseRaw.y = this.rawDY;
    this.rawDX = 0; this.rawDY = 0;
    // M6 11.1: Bewegung über die Aktionen move* (zu Fuß nur Tastatur-Codes; Standard W/↑, S/↓, A/←, D/→)
    const M = this.moveKb;
    const kx = this.anyDown(M.r) - this.anyDown(M.l);
    const ky = this.anyDown(M.f) - this.anyDown(M.b);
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
    // Rollen und Schub über alle Codes der Aktionen (Standard: A/D und LB/RB bzw. W/S)
    const k = this.keys;
    const roll = this.anyDown(k.moveRight) - this.anyDown(k.moveLeft);
    const thr = this.anyDown(k.moveForward) - this.anyDown(k.moveBack);
    const gx = ms.x + mx + t.move.x * ts + roll;
    const gy = ms.y + my + t.move.y * ts;
    this.glide.steerX = Math.max(-1, Math.min(1, gx));
    this.glide.steerY = Math.max(-1, Math.min(1, gy));
    this.glide.throttle = Math.max(-1, Math.min(1, thr - ly));

    const inv = TUNING.camera.invertY ? -1 : 1;
    const lo = this.lookOpts;
    const ms2 = mouseSens * lo.mouse, ts2 = touchSens * lo.touch;
    const ps = TUNING.camera.gamepadSensitivity * dt * lo.pad;
    const tl = t.takeLook();
    // Blick: Kurve (lx/lookY nach shapeLook), Schub nutzt den rechten Stick linear
    const lyLook = this.lv.y;
    this.look.x = this.mouseDX * ms2 + lx * ps + tl.x * ts2;
    this.look.y = (this.mouseDY * ms2 * (lo.invertMouse ? -1 : 1) + lyLook * ps * (lo.invertPad ? -1 : 1) + tl.y * ts2 * (lo.invertTouch ? -1 : 1)) * inv;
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

  /** M6 Stufe 2 (Belegen): alle in diesem Frame neu gedrückten Codes */
  pressedCodes(): ReadonlySet<string> { return this.pressedThisFrame; }

  /** Kam die Aktion in diesem Frame von einer Gamepad-Taste? */
  pressedByPad(a: Action): boolean { return this.padPressed(a); }

  /** Debug: gerade gehaltene Gamepad-Knöpfe (Index) */
  padButtons(): number[] { return [...this.padNow]; }

  /** Am Ende des Frames aufrufen. */
  endFrame() { this.pressedThisFrame.clear(); }

  /** Für automatisierte Tests: Taste programmatisch drücken/loslassen. */
  simulate(code: string, isDown: boolean) {
    if (isDown) {
      if (code.startsWith('Pad')) this.padSeen = true;
      if (!this.down.has(code)) this.pressedThisFrame.add(code);
      this.down.add(code);
    } else this.down.delete(code);
  }
  simulateLook(dx: number, dy: number) { this.mouseDX += dx; this.mouseDY += dy; this.rawDX += dx; this.rawDY += dy; }
}
