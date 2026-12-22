/**
 * M6 13 (Stufe 2): Tasten-Beschriftungen und Gamepad-Glyphen. DOM-frei.
 *
 * Glyphen sind eigene, schlichte Zeichen: Buchstaben A/B/X/Y bzw. Schulter-Namen als Text, Gesichtstasten der übrigen Familien als
 * **Positions**-Glyphe (vier Punkte als Raute, die gemeinte Position gefüllt; HTML `<i class="pg pg-s">`, als Text „Süd“ usw.).
 * Keine Hersteller-Formsymbole, keine Logos (Entscheidung des Leads zu offener Frage 8).
 */
export type PadFamily = 'xbox' | 'ps' | 'nintendo' | 'neutral';
export type GlyphChoice = 'auto' | 'xbox' | 'ps' | 'neutral';

/** Familie aus gamepad.id (13): Hersteller-Kennung oder Name; unbekannt → Neutral */
export function padFamilyFromId(id: string): PadFamily {
  const s = id.toLowerCase();
  if (/045e|xinput|xbox/.test(s)) return 'xbox';
  if (/054c|dualsense|dualshock|wireless controller|playstation/.test(s)) return 'ps';
  if (/057e|pro controller|joy-con|nintendo/.test(s)) return 'nintendo';
  return 'neutral';
}
/**
 * Wirksame Familie: Auswahl im Menü, sonst aus der erkannten id. Ohne jede id (kein echtes Gerät gesehen) gilt der Buchstaben-Stil –
 * so bleiben die Hinweise wie in M1–M5.
 */
export function resolveFamily(choice: GlyphChoice, padId: string | null): PadFamily {
  if (choice !== 'auto') return choice;
  return padId === null ? 'xbox' : padFamilyFromId(padId);
}

const FACE_POS = ['s', 'e', 'w', 'n'] as const;
const FACE_TEXT: Record<(typeof FACE_POS)[number], string> = { s: 'Süd', e: 'Ost', w: 'West', n: 'Nord' };
const DPAD = ['↑', '↓', '←', '→'];
const SHOULDER: Record<PadFamily, readonly string[]> = {
  xbox: ['LB', 'RB', 'LT', 'RT'],
  ps: ['L1', 'R1', 'L2', 'R2'],
  nintendo: ['L', 'R', 'ZL', 'ZR'],
  neutral: ['LB', 'RB', 'LT', 'RT'],
};
const MID: Record<PadFamily, readonly string[]> = {
  xbox: ['View', 'Menu'], ps: ['Select', 'Start'], nintendo: ['−', '+'], neutral: ['Select', 'Start'],
};
const STICK: Record<PadFamily, readonly string[]> = { xbox: ['L3', 'R3'], ps: ['L3', 'R3'], nintendo: ['LS', 'RS'], neutral: ['L3', 'R3'] };

/** Gamepad-Code → Beschriftung; html = Positions-Glyphe als Element, sonst Text */
export function padLabel(code: string, fam: PadFamily, html: boolean): string {
  const i = Number(code.slice(3));
  if (i <= 3) {
    if (fam === 'xbox') return ['A', 'B', 'X', 'Y'][i];
    const p = FACE_POS[i];
    return html ? `<i class="pg pg-${p}" aria-label="${FACE_TEXT[p]}"></i>` : FACE_TEXT[p];
  }
  if (i <= 7) return SHOULDER[fam][i - 4];
  if (i <= 9) return MID[fam][i - 8];
  if (i <= 11) return STICK[fam][i - 10];
  if (i <= 15) return DPAD[i - 12];
  if (i === 16) return 'Home';
  return `#${i}`;
}

const KB_NAMES: Record<string, string> = {
  Space: 'Leertaste', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Strg', ControlRight: 'Strg R', AltLeft: 'Alt', AltRight: 'AltGr',
  Enter: 'Enter', NumpadEnter: 'Num Enter', Tab: 'Tab', Backspace: 'Rücktaste', CapsLock: 'Feststell', Escape: 'Esc',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', Mouse4: 'M5', WheelUp: 'Rad ↑', WheelDown: 'Rad ↓',
  Minus: 'ß', Equal: '´', BracketLeft: 'Ü', BracketRight: '+', Semicolon: 'Ö', Quote: 'Ä', Backquote: '^', Backslash: '#',
  Comma: ',', Period: '.', Slash: '-', IntlBackslash: '<', Insert: 'Einfg', Delete: 'Entf', Home: 'Pos1', End: 'Ende', PageUp: 'Bild ↑', PageDown: 'Bild ↓',
};
const KB_FIXED = new Set(['Space', 'Enter', 'Tab', 'Backspace', 'Escape']);
/** US-Lage der Satzzeichen (ohne Layout-API und ohne deutsche Sprache) */
const KB_US: Record<string, string> = {
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', Slash: '/', IntlBackslash: '\\',
};
let layout: { get(code: string): string | undefined } | null = null;
/** QA M6 F7: ohne Layout-API wird QWERTZ nur bei deutscher Browsersprache angenommen, sonst die US-Lage (Code = Beschriftung) */
let qwertz = true;
/** Tastatur-Lage des Geräts (navigator.keyboard.getLayoutMap, wo vorhanden) – sonst nach der Sprache (setKeyboardLocale) */
export function setKeyboardLayout(m: { get(code: string): string | undefined } | null) { layout = m; }
/** Browsersprache (navigator.language): „de…“ ⇒ deutsches Tastenfeld, sonst US-Lage */
export function setKeyboardLocale(lang: string | null | undefined) { qwertz = /^de(-|$)/i.test(lang ?? ''); }

/** Tastatur-/Maus-Code → kurze Beschriftung */
export function kbLabel(code: string): string {
  if (!code) return '–';
  const lm = layout?.get(code);
  if (lm && lm.trim() && lm.length <= 2 && !KB_FIXED.has(code)) return lm.toUpperCase();
  if (!qwertz && KB_US[code]) return KB_US[code];
  const n = KB_NAMES[code];
  if (n) return n;
  if (/^Key[A-Z]$/.test(code)) {
    // Code nach US-Lage: Z/Y auf deutschem Tastenfeld vertauscht
    const ch = code[3];
    return !qwertz ? ch : ch === 'Z' ? 'Y' : ch === 'Y' ? 'Z' : ch;
  }
  if (/^Digit\d$/.test(code)) return code[5];
  if (/^Numpad\d$/.test(code)) return 'Num ' + code[6];
  if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
  return code;
}
/** beliebiger Code → Beschriftung */
export function codeLabel(code: string, fam: PadFamily, html = false): string {
  return code.startsWith('Pad') ? padLabel(code, fam, html) : kbLabel(code);
}
