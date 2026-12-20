import { TUNING } from '../config/tuning';
import type { SocketSim } from './base';

/**
 * E/Y am Sockel (Spezifikation 5.2): Turm und Pylon unterscheiden Tippen (Benutzen beim Loslassen)
 * und Halten ≥ menuHoldTime (Menü öffnet noch während des Haltens). Alle anderen Sockel öffnen sofort.
 */
export function usesHold(s: SocketSim): boolean {
  return s.state === 'ready' && (s.type === 'turret' || s.type === 'pylon');
}

export type HoldResult = 'none' | 'use' | 'openMenu';

export class InteractHold {
  socket = -1;
  t = 0;
  private fresh = false;

  get active() { return this.socket >= 0; }

  /** Taste neu gedrückt an einem Halte-Sockel. */
  press(socket: number) { this.socket = socket; this.t = 0; this.fresh = true; }

  cancel() { this.socket = -1; this.t = 0; this.fresh = false; }

  /**
   * Einmal pro Frame nach press(). Loslassen vor Ablauf → 'use'; Halten bis menuHoldTime → 'openMenu'.
   * Der Drück-Frame zählt nicht als Haltezeit (Menü öffnet 0,35 s nach dem Drücken).
   */
  frame(held: boolean, released: boolean, dt: number): HoldResult {
    if (this.socket < 0) return 'none';
    if (released || !held) {
      const r: HoldResult = this.t < TUNING.build.menuHoldTime - 1e-6 ? 'use' : 'none';
      this.cancel();
      return r;
    }
    if (this.fresh) { this.fresh = false; return 'none'; }
    this.t += dt;
    if (this.t >= TUNING.build.menuHoldTime - 1e-6) { this.socket = -1; return 'openMenu'; }
    return 'none';
  }
}
