import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS, type Action } from '../../src/input/actions';
import { BINDABLE, SLOTS, buildKeyMap, contextDoubles, contextTable, mapSheetStep, rebind, type BindContext, type Device, type Overrides } from '../../src/input/bindings';

/**
 * M7 3.2/12: Kontext „Karte“ – 0 Doppelbelegungen je Kontext (Standard und nach jedem Tauschen), E bleibt auf der Karte „Ablegen“,
 * Q/Tab/LB/RB blättern.
 */
const CTX: readonly BindContext[] = ['all', 'foot', 'turret', 'glider', 'view', 'menu', 'map'];
const fresh = (): Overrides => ({ keys: {}, pad: {} });

describe('M7 Kontexttabelle', () => {
  it('0 Doppelbelegungen je Kontext (Tastatur und Gamepad, Standardbelegung)', () => {
    for (const dev of ['kb', 'pad'] as Device[]) for (const c of CTX) expect(contextDoubles(fresh(), dev, c), `${dev}/${c}`).toEqual([]);
  });

  it('Karte: confirm/cancel/viewPrev/viewNext/tabPrev/tabNext; E gehört „Ablegen“, tabNext behält Tab und RB', () => {
    const t = contextTable(fresh(), 'kb', 'map');
    expect(t.get('confirm')).toContain('KeyE');
    expect(t.get('tabNext')).not.toContain('KeyE');
    expect(t.get('tabNext')).toContain('Tab');
    expect(t.get('tabPrev')).toContain('KeyQ');
    expect(t.has('viewPrev') && t.has('viewNext') && t.has('cancel')).toBe(true);
    expect(contextTable(fresh(), 'pad', 'map').get('tabNext')).toContain('Pad5');
  });

  it('mapSheetStep: Q/Umschalt+Tab/LB zurück, Tab/RB weiter, E nie', () => {
    const k = buildKeyMap(fresh());
    const on = (code: string) => (c: string) => c === code;
    expect(mapSheetStep(k, on('KeyQ'))).toBe(-1);
    expect(mapSheetStep(k, on('ShiftTab'))).toBe(-1);
    expect(mapSheetStep(k, on('Pad4'))).toBe(-1);
    expect(mapSheetStep(k, on('Tab'))).toBe(1);
    expect(mapSheetStep(k, on('Pad5'))).toBe(1);
    expect(mapSheetStep(k, on('KeyE'))).toBe(0);
    expect(mapSheetStep(k, on('KeyA'))).toBe(0);
  });

  it('0 Doppelbelegungen je Kontext nach jedem Tauschen (alle belegbaren Aktionen × Felder × Codes)', () => {
    const bad: string[] = [];
    for (const dev of ['kb', 'pad'] as Device[]) {
      const codes = [...new Set([...Object.values(DEFAULT_KEYS).flat(), 'KeyI', 'KeyZ', 'Pad16'])]
        .filter((c) => !c.startsWith('Touch') && c !== 'ShiftTab' && c !== 'Escape' && (dev === 'pad') === c.startsWith('Pad'));
      for (const a of BINDABLE) for (let s = 0; s < SLOTS[dev]; s++) for (const c of codes) {
        const ov = fresh();
        if (!rebind(ov, dev, a as Action, s, c, true).ok) continue;
        for (const x of CTX) { const d = contextDoubles(ov, dev, x); if (d.length) bad.push(`${dev} ${a}[${s}]=${c} ${x}: ${JSON.stringify(d)}`); }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);
});
