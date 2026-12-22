/** M6 11 (Stufe 2): Kontext-Tabelle, Konflikte (E3), Tauschen, gesperrte Codes (E4), Auflösung beim Laden, wirksame Belegung */
import { describe, it, expect } from 'vitest';
import { DEFAULT_KEYS, type Action } from '../../src/input/actions';
import {
  BINDABLE, CONTEXTS, FIXED, allConflicts, buildKeyMap, effective, findConflict, hardenBindings, rebind, sharesContext, slotsOf, type Overrides,
} from '../../src/input/bindings';
import { padFamilyFromId, resolveFamily, padLabel, kbLabel, setKeyboardLocale } from '../../src/input/glyphs';

const fresh = (): Overrides => ({ keys: {}, pad: {} });

describe('Kontexte und Standardbelegung', () => {
  it('jede belegbare Aktion hat Kontexte; feste Aktionen sind nicht belegbar', () => {
    for (const a of BINDABLE) expect(CONTEXTS[a]?.length, a).toBeGreaterThan(0);
    for (const a of FIXED) expect(BINDABLE.includes(a)).toBe(false);
  });
  it('Standardbelegung ist konfliktfrei (Tastatur und Gamepad, belegbare Aktionen)', () => {
    expect(allConflicts(fresh(), 'kb')).toEqual([]);
    expect(allConflicts(fresh(), 'pad')).toEqual([]);
  });
  it('wirksame Tasten = M1–M5-Standard (buildKeyMap ohne Abweichungen)', () => {
    const m = buildKeyMap(fresh());
    for (const a of Object.keys(DEFAULT_KEYS) as Action[]) expect([...m[a]].sort(), a).toEqual([...DEFAULT_KEYS[a]].sort());
  });
  it('„Überall“ teilt mit allen Spielkontexten, aber nicht mit den Menüs', () => {
    expect(sharesContext('timeSlow', 'jump')).toBe(true);
    expect(sharesContext('timeSlow', 'glideBoost')).toBe(true);
    expect(sharesContext('timeSlow', 'menuUp')).toBe(false);
    expect(sharesContext('interact', 'viewStoreToggle')).toBe(false);
  });
});

describe('Belegen (E3, E4)', () => {
  it('E3: interact auf KeyF ⇒ kein Konflikt (Bauansicht ist ein anderer Kontext)', () => {
    const ov = fresh();
    expect(findConflict(ov, 'kb', 'interact', 'KeyF')).toBeNull();
    expect(rebind(ov, 'kb', 'interact', 1, 'KeyF')).toEqual({ ok: true });
    expect(slotsOf(ov, 'kb', 'interact')).toEqual(['KeyE', 'KeyF']);
    expect(effective(ov, 'kb', 'viewStoreToggle')).toContain('KeyF');
  });
  it('E3: interact auf Space ⇒ Konflikt mit jump (Zu Fuß); ohne Tauschen keine Änderung; Tauschen ⇒ jump = KeyE', () => {
    const ov = fresh();
    const r = rebind(ov, 'kb', 'interact', 0, 'Space');
    expect(r).toMatchObject({ ok: false, reason: 'conflict', conflict: { action: 'jump', context: 'foot', fixed: false } });
    expect(ov).toEqual(fresh());
    expect(rebind(ov, 'kb', 'interact', 0, 'Space', true)).toMatchObject({ ok: true, swapped: 'jump' });
    expect(slotsOf(ov, 'kb', 'interact')[0]).toBe('Space');
    expect(slotsOf(ov, 'kb', 'jump')[0]).toBe('KeyE');
    expect(allConflicts(ov, 'kb')).toEqual([]);
  });
  it('E4: gesperrte Codes, falsches Gerät, feste Aktionen', () => {
    const ov = fresh();
    for (const c of ['Escape', 'F5', 'F11', 'MetaLeft']) expect(rebind(ov, 'kb', 'jump', 0, c)).toMatchObject({ ok: false, reason: 'reserved' });
    expect(rebind(ov, 'pad', 'jump', 0, 'Pad9')).toMatchObject({ ok: false, reason: 'reserved' });
    expect(rebind(ov, 'kb', 'jump', 0, 'Pad2')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(rebind(ov, 'pad', 'jump', 0, 'KeyQ')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(rebind(ov, 'kb', 'pause' as Action, 0, 'KeyO')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(rebind(ov, 'kb', 'sprint', 0, 'KeyP')).toMatchObject({ ok: false, reason: 'fixed', conflict: { action: 'pause' } });
    expect(rebind(ov, 'kb', 'sprint', 0, 'KeyP', true)).toMatchObject({ ok: false, reason: 'fixed' });
    expect(ov).toEqual(fresh());
  });
  it('Gamepad: jump auf X ⇒ Konflikt buildView ⇒ Tauschen ⇒ buildView = A; Standard zurück ⇒ nichts gespeichert', () => {
    const ov = fresh();
    expect(rebind(ov, 'pad', 'jump', 0, 'Pad2', true)).toMatchObject({ ok: true, swapped: 'buildView' });
    expect(ov.pad).toEqual({ jump: 'Pad2', buildView: 'Pad0' });
    expect(rebind(ov, 'pad', 'jump', 0, 'Pad0', true)).toMatchObject({ ok: true, swapped: 'buildView' });
    expect(ov.pad).toEqual({});
  });
  it('Zugaben: Rad ↑ gehört viewPrev, solange kein Partner es in einem Feld trägt', () => {
    const ov = fresh();
    expect(effective(ov, 'kb', 'viewPrev')).toContain('WheelUp');
    expect(rebind(ov, 'kb', 'viewRelicNext', 1, 'WheelUp', true)).toMatchObject({ ok: true });
    expect(effective(ov, 'kb', 'viewPrev')).not.toContain('WheelUp');
    expect(effective(ov, 'kb', 'viewRelicNext')).toContain('WheelUp');
    expect(allConflicts(ov, 'kb')).toEqual([]);
  });
  it('Bewegung ist belegbar; Gleiter-Rollen folgt moveLeft/moveRight (Pad4/Pad5 als Zugabe)', () => {
    const ov = fresh();
    expect(rebind(ov, 'kb', 'moveForward', 0, 'KeyI')).toEqual({ ok: true });
    const m = buildKeyMap(ov);
    expect(m.moveForward).toContain('KeyI');
    expect(m.moveForward).not.toContain('KeyW');
    expect(m.moveLeft).toContain('Pad4');
  });
});

describe('Auflösung beim Laden (11.2)', () => {
  it('doppelte Codes: spätere Belegung gewinnt, die andere fällt auf den Standard zurück', () => {
    const ov = hardenBindings({ jump: ['KeyE'] }, {});
    // jump = E kollidiert mit interact (Standard E) → interact fällt nicht auf E zurück (kollidiert) → Feld leer
    expect(slotsOf(ov, 'kb', 'jump')[0]).toBe('KeyE');
    expect(effective(ov, 'kb', 'interact')).not.toContain('KeyE');
    expect(allConflicts(ov, 'kb')).toEqual([]);
  });
  it('Müll wird verworfen: unbekannte Aktionen, feste Aktionen, gesperrte Codes, falsche Typen', () => {
    const ov = hardenBindings({ nope: ['KeyQ'], pause: ['KeyO'], jump: ['Escape', 7], sprint: 'KeyX', aim: ['Mouse2', 'Mouse2', 'Mouse1', 'KeyZ'] }, { fire: 'KeyQ', jump: 'Pad99', buildView: 'Pad9' });
    expect(ov.keys.nope as unknown).toBeUndefined();
    expect(ov.keys.pause as unknown).toBeUndefined();
    expect(ov.keys.jump).toBeUndefined();
    expect(ov.pad).toEqual({});
    for (const dev of ['kb', 'pad'] as const) expect(allConflicts(ov, dev)).toEqual([]);
  });
  it('nicht-Objekte ⇒ Standard', () => {
    for (const raw of [null, 3, 'x', [], [['jump', 'KeyQ']]]) expect(hardenBindings(raw, raw)).toEqual(fresh());
  });
});

describe('Glyphen (R4)', () => {
  it('Familie aus gamepad.id', () => {
    expect(padFamilyFromId('045e-02fd-Xbox Wireless Controller')).toBe('xbox');
    expect(padFamilyFromId('054c-0ce6-Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('ps');
    expect(padFamilyFromId('DualSense Wireless Controller')).toBe('ps');
    expect(padFamilyFromId('057e-2009-Pro Controller')).toBe('nintendo');
    expect(padFamilyFromId('Some Unknown Pad')).toBe('neutral');
    expect(resolveFamily('auto', null)).toBe('xbox');
    expect(resolveFamily('neutral', '045e-Xbox')).toBe('neutral');
  });
  it('Beschriftungen: Xbox-Buchstaben, sonst Positionen; Schultern je Familie; keine Herstellersymbole', () => {
    expect(padLabel('Pad0', 'xbox', false)).toBe('A');
    expect(padLabel('Pad4', 'ps', false)).toBe('L1');
    expect(padLabel('Pad5', 'nintendo', false)).toBe('R');
    expect(padLabel('Pad0', 'ps', true)).toContain('pg-s');
    for (const f of ['ps', 'nintendo', 'neutral'] as const) for (let i = 0; i < 4; i++) expect(padLabel(`Pad${i}`, f, false)).not.toMatch(/[✕○□△]/);
    expect(kbLabel('Space')).toBe('Leertaste');
    // QA M6 F7: ohne Layout-API QWERTZ nur bei deutscher Sprache
    setKeyboardLocale('en-US');
    expect(kbLabel('KeyZ')).toBe('Z');
    expect(kbLabel('Semicolon')).toBe(';');
    setKeyboardLocale('de-AT');
    expect(kbLabel('KeyZ')).toBe('Y');
    expect(kbLabel('Semicolon')).toBe('Ö');
    setKeyboardLocale('de');
    expect(kbLabel('KeyE')).toBe('E');
  });
});
