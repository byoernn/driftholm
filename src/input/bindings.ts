import { TUNING } from '../config/tuning';
import { DEFAULT_KEYS, type Action } from './actions';

/**
 * M6 11.1 (Stufe 2): Tastenbelegung – Kontext-Tabelle, Konflikte, Belegen mit Tauschen, Härtung beim Laden. DOM-frei.
 *
 * Je Aktion gibt es auf der Tastatur zwei Felder (Haupt/Zweit) und am Gamepad ein Feld. Gespeichert werden nur Abweichungen vom
 * Standard (`DEFAULT_KEYS`). Standard-Codes über die Felder hinaus („Zugaben“, z. B. Mausrad für Sockel wählen, RB für „Nächster
 * Turm“) bleiben erhalten, solange keine Aktion desselben Kontexts sie in einem Feld trägt. Touch-Codes sind nicht belegbar.
 */
export type Device = 'kb' | 'pad';
export type BindContext = 'all' | 'foot' | 'turret' | 'glider' | 'view' | 'menu' | 'map';

/** Kontexte je Aktion (11.1). „all“ (überall im Spiel) teilt mit allen Spiel-Kontexten, nicht mit den Menüs. */
export const CONTEXTS: Readonly<Partial<Record<Action, readonly BindContext[]>>> = {
  pause: ['all'], timeSlow: ['all'], timeFast: ['all'], priorityNext: ['all'], driveNext: ['all'],
  moveForward: ['foot', 'glider'], moveBack: ['foot', 'glider'], moveLeft: ['foot', 'glider'], moveRight: ['foot', 'glider'],
  jump: ['foot'], sprint: ['foot'], buildView: ['foot'],
  // Gürtel wirkt nur zu Fuß bei geschlossener Bauansicht (main.ts) – daher „Zu Fuß“ statt „Überall“ (Abweichung von 11.1)
  beltSlot1: ['foot'], beltSlot2: ['foot'], beltSlot3: ['foot'], beltSlot4: ['foot'], beltSlot5: ['foot'], beltSlot6: ['foot'],
  beltSlot7: ['foot'], beltSlot8: ['foot'], beltPrev: ['foot'], beltNext: ['foot'],
  fire: ['foot', 'turret', 'glider'], aim: ['foot', 'turret', 'glider'],
  // Benutzen gilt auch im Gleiter (Abspringen)
  interact: ['foot', 'turret', 'glider'],
  nextTurret: ['turret'],
  glideBoost: ['glider'], glideHome: ['glider'],
  // M7 3.2: Kontext „Himmelskarte“ – wählen (A/D, Rad, Steuerkreuz ←/→), Ablegen, Schließen, Blatt wechseln (Q/Tab, LB/RB).
  // Auf der Karte gehört E dem Ablegen (confirm): tabNext verliert dort seine E-Taste (mapContextCodes, Vorrang nach MAP_ORDER)
  viewPrev: ['view', 'map'], viewNext: ['view', 'map'], viewRelicNext: ['view'], viewRelicPrev: ['view'], viewStoreToggle: ['view'], drop: ['view'],
  confirm: ['view', 'menu', 'map'], cancel: ['view', 'menu', 'map'],
  menuUp: ['menu'], menuDown: ['menu'], menuLeft: ['menu'], menuRight: ['menu'], tabPrev: ['menu', 'map'], tabNext: ['menu', 'map'],
};

/** Fest belegt (9.3: man sperrt sich nie aus) – nicht umbelegbar, aber Konfliktpartner */
export const FIXED: ReadonlySet<Action> = new Set<Action>(['pause', 'confirm', 'cancel', 'menuUp', 'menuDown', 'menuLeft', 'menuRight', 'tabPrev', 'tabNext']);

/** Menü-Gruppen in Anzeigereihenfolge (jede belegbare Aktion genau einmal, in ihrem ersten Kontext) */
export const BIND_GROUPS: readonly { ctx: BindContext; actions: readonly Action[] }[] = [
  { ctx: 'foot', actions: ['moveForward', 'moveBack', 'moveLeft', 'moveRight', 'jump', 'sprint', 'interact', 'buildView',
    'beltSlot1', 'beltSlot2', 'beltSlot3', 'beltSlot4', 'beltSlot5', 'beltSlot6', 'beltSlot7', 'beltSlot8', 'beltPrev', 'beltNext'] },
  { ctx: 'turret', actions: ['fire', 'aim', 'nextTurret'] },
  { ctx: 'glider', actions: ['glideBoost', 'glideHome'] },
  { ctx: 'view', actions: ['viewPrev', 'viewNext', 'viewRelicPrev', 'viewRelicNext', 'drop', 'viewStoreToggle'] },
  { ctx: 'all', actions: ['timeSlow', 'timeFast', 'priorityNext', 'driveNext'] },
];
/** Alle belegbaren Aktionen */
export const BINDABLE: readonly Action[] = BIND_GROUPS.flatMap((g) => g.actions);
const BINDABLE_SET = new Set<Action>(BINDABLE);
export const isBindable = (a: string): boolean => BINDABLE_SET.has(a as Action);

const RESERVED = new Set<string>(TUNING.settings.reservedCodes);
export const isReservedCode = (c: string) => RESERVED.has(c);
const KB_RE = /^[A-Za-z0-9]{1,24}$/;
/** Standard-Mapping: Knöpfe 0–16 */
const PAD_RE = /^Pad(1[0-6]|[0-9])$/;
/** Code für dieses Gerät grundsätzlich belegbar? ('' = leeres Feld zählt nicht) */
export function codeFits(dev: Device, c: string): boolean {
  if (!c || RESERVED.has(c)) return false;
  if (dev === 'pad') return PAD_RE.test(c);
  return KB_RE.test(c) && !c.startsWith('Pad') && !c.startsWith('Touch') && c !== 'ShiftTab';
}
const isPadCode = (c: string) => c.startsWith('Pad');
const isTouchCode = (c: string) => c.startsWith('Touch');
const devCodes = (dev: Device, a: Action) => DEFAULT_KEYS[a].filter((c) => !isTouchCode(c) && (dev === 'pad' ? isPadCode(c) : !isPadCode(c) && c !== 'ShiftTab'));
export const SLOTS: Readonly<Record<Device, number>> = { kb: 2, pad: 1 };

/** Standard-Felder (mit '' aufgefüllt) */
export function defaultSlots(dev: Device, a: Action): string[] {
  const d = devCodes(dev, a), n = SLOTS[dev];
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(d[i] ?? '');
  return out;
}
/** Standard-Codes über die Felder hinaus */
export function defaultExtras(dev: Device, a: Action): string[] { return devCodes(dev, a).slice(SLOTS[dev]); }

/** Abweichungen: keys = Tastatur-Felder (nachgestellte leere Felder weggelassen, [''] = beide leer), pad = Gamepad-Feld ('' = leer) */
export interface Overrides { keys: Record<string, string[]>; pad: Record<string, string> }

export function slotsOf(ov: Overrides, dev: Device, a: Action): string[] {
  if (dev === 'pad') { const p = ov.pad[a]; return p === undefined ? defaultSlots('pad', a) : [p]; }
  const k = ov.keys[a];
  if (!k) return defaultSlots('kb', a);
  const out = k.slice(0, 2);
  while (out.length < 2) out.push('');
  return out;
}

/**
 * Kontexte einer Aktion je Gerät. QA M6 F6/Review R17: Am Gamepad wirken die Bewegungsaktionen nur im Gleiter (zu Fuß ist der
 * Stick die Achse) – ihre Pad-Codes zählen deshalb nur zum Kontext „Gleiter“ (keine falschen Konflikte mit Zu-Fuß-Aktionen).
 */
const PAD_GLIDER_ONLY: ReadonlySet<Action> = new Set<Action>(['moveForward', 'moveBack', 'moveLeft', 'moveRight']);
const GLIDER_CTX: readonly BindContext[] = ['glider'];
export function contextsOf(dev: Device, a: Action): readonly BindContext[] | undefined {
  return dev === 'pad' && PAD_GLIDER_ONLY.has(a) ? GLIDER_CTX : CONTEXTS[a];
}

function ctxPair(ca: readonly BindContext[] | undefined, cb: readonly BindContext[] | undefined): BindContext | null {
  if (!ca || !cb) return null;
  for (const x of ca) for (const y of cb) {
    if (x === y) return x;
    if (x === 'all' && y !== 'menu') return y;
    if (y === 'all' && x !== 'menu') return x;
  }
  return null;
}
/** Teilen a und b einen Kontext (je Gerät; ohne Gerät: Tastatur-Kontexte) */
export function sharesContext(a: Action, b: Action, dev: Device = 'kb'): boolean { return ctxPair(contextsOf(dev, a), contextsOf(dev, b)) !== null; }
/** gemeinsamer Kontext (für den Konflikttext) */
export function sharedContext(a: Action, b: Action, dev: Device = 'kb'): BindContext | null { return ctxPair(contextsOf(dev, a), contextsOf(dev, b)); }

const ALL_ACTIONS = Object.keys(DEFAULT_KEYS) as Action[];
const PARTNERS: Record<Device, Map<Action, Action[]>> = { kb: new Map(), pad: new Map() };
for (const dev of ['kb', 'pad'] as const) {
  for (const a of ALL_ACTIONS) PARTNERS[dev].set(a, ALL_ACTIONS.filter((b) => b !== a && sharesContext(a, b, dev)));
}
export const partnersOf = (a: Action, dev: Device = 'kb'): readonly Action[] => PARTNERS[dev].get(a) ?? [];

/** Menü-Gruppen je Gerät: am Gamepad stehen die Bewegungsfelder unter „Gleiter“ (dort wirken sie: Schub/Rollen) */
const PAD_GROUPS: readonly { ctx: BindContext; actions: readonly Action[] }[] = BIND_GROUPS.map((g) => ({
  ctx: g.ctx,
  actions: g.ctx === 'foot' ? g.actions.filter((a) => !PAD_GLIDER_ONLY.has(a))
    : g.ctx === 'glider' ? [...BIND_GROUPS[0].actions.filter((a) => PAD_GLIDER_ONLY.has(a)), ...g.actions] : g.actions,
}));
export const bindGroupsFor = (dev: Device) => (dev === 'pad' ? PAD_GROUPS : BIND_GROUPS);

/** Wirksame Codes einer Aktion: belegte Felder + Standard-Zugaben, die kein Kontext-Partner in einem Feld trägt */
export function effective(ov: Overrides, dev: Device, a: Action): string[] {
  const out = slotsOf(ov, dev, a).filter((c) => c !== '');
  const ex = defaultExtras(dev, a);
  if (!ex.length) return out;
  for (const c of ex) {
    if (out.includes(c)) continue;
    let taken = false;
    for (const b of partnersOf(a, dev)) if (slotsOf(ov, dev, b).includes(c)) { taken = true; break; }
    if (!taken) out.push(c);
  }
  return out;
}

export interface Conflict { action: Action; context: BindContext; fixed: boolean }
/** Alle Aktionen, die code schon in einem Kontext tragen, den a teilt (feste zuerst) */
export function findConflicts(ov: Overrides, dev: Device, a: Action, code: string): Conflict[] {
  const out: Conflict[] = [];
  for (const b of partnersOf(a, dev)) {
    if (effective(ov, dev, b).includes(code)) out.push({ action: b, context: sharedContext(a, b, dev)!, fixed: FIXED.has(b) || !isBindable(b) });
  }
  out.sort((x, y) => Number(y.fixed) - Number(x.fixed));
  return out;
}
/** Erster Konfliktpartner (feste zuerst) – null, wenn frei */
export function findConflict(ov: Overrides, dev: Device, a: Action, code: string): Conflict | null {
  return findConflicts(ov, dev, a, code)[0] ?? null;
}

function store(ov: Overrides, dev: Device, a: Action, slots: string[]) {
  const def = defaultSlots(dev, a);
  const same = slots.length === def.length && slots.every((c, i) => c === def[i]);
  if (dev === 'pad') { if (same) delete ov.pad[a]; else ov.pad[a] = slots[0]; return; }
  if (same) { delete ov.keys[a]; return; }
  const t = slots.slice();
  while (t.length > 1 && t[t.length - 1] === '') t.pop();
  ov.keys[a] = t;
}

export type RebindResult =
  | { ok: true; swapped?: Action; swappedAll?: Action[] }
  | { ok: false; reason: 'reserved' | 'invalid' | 'fixed' | 'conflict'; conflict?: Conflict; conflicts?: Conflict[] };

function restore(ov: Overrides, snap: Overrides) {
  for (const k of Object.keys(ov.keys)) delete ov.keys[k];
  for (const k of Object.keys(ov.pad)) delete ov.pad[k];
  for (const [k, v] of Object.entries(snap.keys)) ov.keys[k] = v.slice();
  Object.assign(ov.pad, snap.pad);
}

/**
 * Feld `slot` der Aktion a auf code setzen. Konflikt (gleicher Code in Aktionen mit gemeinsamem Kontext – in **allen** Kontexten
 * von a, QA M6 F1): ohne swap → { ok: false, reason: 'conflict', conflicts } und nichts ändert sich; mit swap → **jeder** Partner
 * gibt den Code ab und bekommt an dieser Stelle den bisherigen Code dieses Felds (leer, wenn es keinen gab oder wenn der alte Code
 * dort selbst kollidieren würde). Trägt ein fester Partner den Code, wird abgelehnt ('fixed') – feste Aktionen sind nie verletzbar.
 * Danach gilt die Invariante „keine Doppelbelegung je Kontext“ (allConflicts leer); sonst wird nichts geändert.
 * code '' leert das Feld.
 */
export function rebind(ov: Overrides, dev: Device, a: Action, slot: number, code: string, swap = false): RebindResult {
  if (!isBindable(a) || slot < 0 || slot >= SLOTS[dev]) return { ok: false, reason: 'invalid' };
  if (code !== '' && RESERVED.has(code)) return { ok: false, reason: 'reserved' };
  if (code !== '' && !codeFits(dev, code)) return { ok: false, reason: 'invalid' };
  const mine = slotsOf(ov, dev, a);
  const old = mine[slot];
  if (old === code) return { ok: true };
  const cs = code === '' ? [] : findConflicts(ov, dev, a, code);
  const fixed = cs.find((c) => c.fixed);
  if (fixed) return { ok: false, reason: 'fixed', conflict: fixed, conflicts: cs };
  if (cs.length && !swap) return { ok: false, reason: 'conflict', conflict: cs[0], conflicts: cs };
  const snap: Overrides = { keys: Object.fromEntries(Object.entries(ov.keys).map(([k, v]) => [k, v.slice()])), pad: { ...ov.pad } };
  // Steht der Code schon im anderen eigenen Feld, tauschen die beiden Felder
  const other = mine.indexOf(code);
  mine[slot] = code;
  if (code !== '' && other >= 0 && other !== slot) mine[other] = old;
  store(ov, dev, a, mine);
  const swapped: Action[] = [];
  for (const c of cs) {
    const b = c.action;
    swapped.push(b);
    const theirs = slotsOf(ov, dev, b);
    const i = theirs.indexOf(code);
    // Code war eine Zugabe von b: sie fällt durch das belegte Feld von selbst weg
    if (i < 0) continue;
    theirs[i] = '';
    store(ov, dev, b, theirs);
    // alten Code nur geben, wenn er bei b nirgends kollidiert (sonst bleibt das Feld leer)
    if (old !== '' && !theirs.includes(old) && !findConflicts(ov, dev, b, old).length) {
      theirs[i] = old;
      store(ov, dev, b, theirs);
    }
  }
  // Invariante: keine Doppelbelegung je Kontext. Reste (sollte nicht vorkommen) verliert der Partner, nie a oder eine feste Aktion.
  for (let guard = 0; guard < 16; guard++) {
    const rest = allConflicts(ov, dev);
    if (!rest.length) break;
    const { a: x, b: y, code: k } = rest[0];
    const loser = x === a || !isBindable(x) ? y : x;
    const t = slotsOf(ov, dev, loser);
    const j = t.indexOf(k);
    if (!isBindable(loser) || j < 0) break;
    t[j] = '';
    store(ov, dev, loser, t);
  }
  if (allConflicts(ov, dev).length) {
    restore(ov, snap);
    return { ok: false, reason: 'conflict', conflict: cs[0], conflicts: cs };
  }
  return swapped.length ? { ok: true, swapped: swapped[0], swappedAll: swapped } : { ok: true };
}

/** Alle Konflikte (Paare) – Prüfung der Standardbelegung (Unit) und nach dem Laden */
export function allConflicts(ov: Overrides, dev: Device, includeFixedPairs = false): { a: Action; b: Action; code: string }[] {
  const out: { a: Action; b: Action; code: string }[] = [];
  for (let i = 0; i < ALL_ACTIONS.length; i++) {
    const a = ALL_ACTIONS[i];
    const ea = effective(ov, dev, a);
    for (const b of partnersOf(a, dev)) {
      if (ALL_ACTIONS.indexOf(b) <= i) continue;
      if (!includeFixedPairs && !isBindable(a) && !isBindable(b)) continue;
      const eb = effective(ov, dev, b);
      for (const c of ea) if (eb.includes(c)) out.push({ a, b, code: c });
    }
  }
  return out;
}

/**
 * Härtung beim Laden (11.2): nur belegbare Aktionen, nur gültige, nicht gesperrte Codes; Tastatur höchstens zwei Felder ('' = leer),
 * Gamepad ein Feld; gleich dem Standard → nicht gespeichert. Konflikte (kontextgenau): die spätere Belegung gewinnt, die andere fällt
 * auf ihren Standard zurück; kollidiert auch der Standard, bleibt dort das Feld leer. Codes fester Aktionen werden verworfen.
 */
export function hardenBindings(rawKeys: unknown, rawPad: unknown): Overrides {
  const ov: Overrides = { keys: {}, pad: {} };
  const prio = new Map<string, number>();
  let n = 0;
  const obj = (r: unknown) => (r && typeof r === 'object' && !Array.isArray(r) ? (r as Record<string, unknown>) : null);
  const add = (dev: Device, a: Action, slots: string[]) => {
    // Codes fester Kontext-Partner fallen weg
    for (let i = 0; i < slots.length; i++) {
      const c = slots[i];
      if (c && partnersOf(a, dev).some((b) => !isBindable(b) && effective(ov, dev, b).includes(c))) slots[i] = '';
    }
    store(ov, dev, a, slots);
    prio.set(dev + a, ++n);
    for (const c of slots) {
      if (!c) continue;
      for (const b of partnersOf(a, dev)) {
        if (!isBindable(b) || !slotsOf(ov, dev, b).includes(c)) continue;
        // spätere Belegung gewinnt: b fällt auf den Standard, kollidiert der auch → Feld leer
        if (dev === 'pad') delete ov.pad[b]; else delete ov.keys[b];
        prio.delete(dev + b);
        const t = slotsOf(ov, dev, b);
        const j = t.indexOf(c);
        if (j >= 0) { t[j] = ''; store(ov, dev, b, t); }
      }
    }
  };
  const k = obj(rawKeys);
  if (k) for (const [a, codes] of Object.entries(k)) {
    if (!isBindable(a) || !Array.isArray(codes)) continue;
    const act = a as Action;
    const list: string[] = [];
    for (const c of codes) {
      if (typeof c !== 'string') continue;
      if (c !== '' && (!codeFits('kb', c) || list.includes(c))) continue;
      list.push(c);
      if (list.length >= 2) break;
    }
    if (!list.length) continue;
    while (list.length < 2) list.push('');
    add('kb', act, list);
  }
  const p = obj(rawPad);
  if (p) for (const [a, c] of Object.entries(p)) {
    if (!isBindable(a) || typeof c !== 'string' || (c !== '' && !codeFits('pad', c))) continue;
    add('pad', a as Action, [c]);
  }
  // Sicherheitsnetz: verbliebene Konflikte – die niedriger eingestufte (frühere/Standard-)Belegung verliert das Feld
  for (const dev of ['kb', 'pad'] as const) {
    for (let guard = 0; guard < 64; guard++) {
      const cs = allConflicts(ov, dev);
      if (!cs.length) break;
      const { a, b, code } = cs[0];
      const pa = isBindable(a) ? prio.get(dev + a) ?? 0 : Infinity, pb = isBindable(b) ? prio.get(dev + b) ?? 0 : Infinity;
      const loser = pa < pb ? a : b;
      const t = slotsOf(ov, dev, loser);
      const j = t.indexOf(code);
      if (j < 0) break;
      t[j] = '';
      store(ov, dev, loser, t);
    }
  }
  return ov;
}

/** Vollständige Codeliste je Aktion für `Input.keys`: Tastatur wirksam + Touch-Standard + Gamepad wirksam */
export function buildKeyMap(ov: Overrides): Record<Action, string[]> {
  const out = {} as Record<Action, string[]>;
  for (const a of ALL_ACTIONS) {
    if (!isBindable(a)) { out[a] = DEFAULT_KEYS[a].slice(); continue; }
    out[a] = [...effective(ov, 'kb', a), ...DEFAULT_KEYS[a].filter(isTouchCode), ...effective(ov, 'pad', a)];
  }
  return out;
}

/**
 * M7 3.2/12: wirksame Codes je Aktion in einem Kontext („Kontexttabelle“). Belegbare Aktionen behalten ihre Codes (Konflikte
 * verhindert das Belegen); feste Aktionen verlieren Codes, die eine vor ihnen stehende Aktion desselben Kontexts trägt – Reihenfolge:
 * belegbare Aktionen, dann FIXED_ORDER. So bleibt auf der Karte E bei „Ablegen“ (confirm) und „Blatt weiter“ (tabNext) hat nur Tab/RB.
 * Aktionen aus „Überall“ zählen in jedem Spielkontext mit (nicht im Menü).
 */
const FIXED_ORDER: readonly Action[] = ['pause', 'confirm', 'cancel', 'menuUp', 'menuDown', 'menuLeft', 'menuRight', 'tabPrev', 'tabNext'];
export function contextTable(ov: Overrides, dev: Device, ctx: BindContext): Map<Action, string[]> {
  const inCtx = (a: Action) => { const c = contextsOf(dev, a); return !!c && (c.includes(ctx) || (ctx !== 'menu' && ctx !== 'all' && c.includes('all'))); };
  const out = new Map<Action, string[]>();
  const taken = new Set<string>();
  const order = [...ALL_ACTIONS.filter((a) => isBindable(a)), ...FIXED_ORDER];
  for (const a of order) {
    if (!inCtx(a)) continue;
    const codes = effective(ov, dev, a).filter((c) => isBindable(a) || !taken.has(c));
    for (const c of codes) taken.add(c);
    out.set(a, codes);
  }
  return out;
}
/** Doppelt belegte Codes in einem Kontext (nach contextTable) – Erwartung: keine */
export function contextDoubles(ov: Overrides, dev: Device, ctx: BindContext): { code: string; actions: Action[] }[] {
  const by = new Map<string, Action[]>();
  for (const [a, codes] of contextTable(ov, dev, ctx)) for (const c of codes) by.set(c, [...(by.get(c) ?? []), a]);
  return [...by].filter(([, as]) => as.length > 1).map(([code, actions]) => ({ code, actions }));
}

/**
 * M7 3.2: Blatt der Himmelskarte wechseln – −1 / +1 / 0. keys = wirksame Codes je Aktion (Input.keys); tabPrev/tabNext ohne Codes, die
 * auf der Karte confirm, cancel, viewPrev oder viewNext gehören (E bleibt „Ablegen“, Pad4/Pad5 = LB/RB).
 */
export function mapSheetStep(keys: Readonly<Record<Action, readonly string[]>>, pressed: (code: string) => boolean): -1 | 0 | 1 {
  const owned = (c: string) => keys.confirm.includes(c) || keys.cancel.includes(c) || keys.viewPrev.includes(c) || keys.viewNext.includes(c);
  if (keys.tabPrev.some((c) => !owned(c) && pressed(c))) return -1;
  if (keys.tabNext.some((c) => !owned(c) && pressed(c))) return 1;
  return 0;
}
