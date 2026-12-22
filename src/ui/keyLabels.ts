import type { Action } from '../input/actions';
import { DEFAULT_KEYS } from '../input/actions';
import { codeLabel, kbLabel, resolveFamily, type GlyphChoice, type PadFamily } from '../input/glyphs';

/** Was KeyLabels von der Eingabe braucht (Input erfüllt das) */
export interface LabelSource {
  keys: Record<Action, string[]>;
  bindingVersion: number;
  padId: string | null;
  padIdOverride: string | null;
}

interface Entry { kb: string; kb2: string; padHtml: string; padText: string }

/**
 * M6 11.1 (Stufe 2): Beschriftungen aus der aktuellen Belegung und Glyphen-Familie für Hinweise, Toasts und HUD.
 * Zwischengespeichert je Aktion; neu berechnet nur, wenn sich Belegung oder Familie ändern (keine Allokation je Bild beim Lesen).
 */
export class KeyLabels {
  private cache = {} as Record<Action, Entry>;
  private srcVersion = -1;
  private gen = 0;
  private fam: PadFamily = 'xbox';
  private famChoice = '';
  private famId: string | null = null;
  private moveText = '';

  constructor(private src: LabelSource, private choice: () => GlyphChoice) {}

  /** wechselt, wenn sich Beschriftungen ändern */
  get version(): number { this.sync(); return this.gen; }
  /** wirksame Glyphen-Familie */
  get family(): PadFamily { this.sync(); return this.fam; }

  private sync() {
    const id = this.src.padIdOverride ?? this.src.padId;
    const c = this.choice();
    if (this.srcVersion === this.src.bindingVersion && c === this.famChoice && id === this.famId) return;
    this.srcVersion = this.src.bindingVersion; this.gen++; this.famChoice = c; this.famId = id;
    this.fam = resolveFamily(c, id);
    for (const a of Object.keys(DEFAULT_KEYS) as Action[]) {
      const codes = this.src.keys[a] ?? [];
      const kb = codes.filter((x) => !x.startsWith('Pad') && !x.startsWith('Touch') && x !== 'ShiftTab');
      const pad = codes.filter((x) => x.startsWith('Pad'));
      this.cache[a] = {
        kb: kb.length ? kbLabel(kb[0]) : '–',
        kb2: kb.length > 1 ? kbLabel(kb[1]) : '',
        padHtml: pad.length ? pad.map((x) => codeLabel(x, this.fam, true)).join('/') : '–',
        padText: pad.length ? pad.map((x) => codeLabel(x, this.fam, false)).join('/') : '–',
      };
    }
    const f = this.cache.moveForward.kb, l = this.cache.moveLeft.kb, b = this.cache.moveBack.kb, r = this.cache.moveRight.kb;
    this.moveText = f.length === 1 && l.length === 1 && b.length === 1 && r.length === 1 ? f + l + b + r : `${f}/${l}/${b}/${r}`;
  }

  /** Haupt-Taste (Tastatur/Maus) */
  kb(a: Action): string { this.sync(); return this.cache[a].kb; }
  /** Zweit-Taste ('' = keine) */
  kb2(a: Action): string { this.sync(); return this.cache[a].kb2; }
  /** Gamepad-Tasten (mehrere mit „/“), html = Positions-Glyphen als Element */
  pad(a: Action, html = true): string { this.sync(); return html ? this.cache[a].padHtml : this.cache[a].padText; }
  /** je nach Gerät */
  any(a: Action, gamepad: boolean, html = true): string { return gamepad ? this.pad(a, html) : this.kb(a); }
  /** Paar „A/D“ bzw. „LB/RB“ */
  pair(a: Action, b: Action, gamepad: boolean, html = true): string { return `${this.any(a, gamepad, html)}/${this.any(b, gamepad, html)}`; }
  /** „WASD“ (alle vier einstellig → ohne Trenner, sonst mit „/“) */
  move(): string { this.sync(); return this.moveText; }
}
