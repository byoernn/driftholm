/**
 * QA M6 (docs/qa/M6.md F1): Belegen mit „Tauschen“ darf keine Doppelbelegung in einem gemeinsamen Kontext hinterlassen.
 * Erschöpfend: jede belegbare Aktion × Feld × jeder Standard-Code (Tastatur bzw. Gamepad), ausgehend von der Standardbelegung.
 * Behoben (Nachbesserung, Spezifikation 26): Tauschen löst alle Partner in allen Kontexten; feste Aktionen bleiben unverändert.
 */
import { describe, it, expect } from 'vitest';
import { DEFAULT_KEYS, type Action } from '../../src/input/actions';
import { BINDABLE, FIXED, SLOTS, allConflicts, effective, findConflict, findConflicts, rebind, type Device, type Overrides } from '../../src/input/bindings';

const fresh = (): Overrides => ({ keys: {}, pad: {} });
const codes = (dev: Device) => [...new Set([...Object.values(DEFAULT_KEYS).flat(), 'KeyI', 'KeyZ', 'Mouse1', 'Pad16'])]
  .filter((c) => !c.startsWith('Touch') && c !== 'ShiftTab' && c !== 'Escape' && (dev === 'pad') === c.startsWith('Pad'));
const fixedCodes = (ov: Overrides, dev: Device) => [...FIXED].map((a) => effective(ov, dev, a).join(',')).join('|');

/** alle (Aktion, Feld, Code), nach deren Tauschen noch ein Konflikt besteht */
function sweep(dev: Device) {
  const bad: string[] = [];
  for (const a of BINDABLE) for (let s = 0; s < SLOTS[dev]; s++) for (const c of codes(dev)) {
    const ov = fresh();
    const fixed0 = fixedCodes(ov, dev);
    const r = rebind(ov, dev, a as Action, s, c, true);
    if (fixedCodes(ov, dev) !== fixed0) bad.push(`${a}[${s}]=${c} → feste Aktion verändert`);
    if (!r.ok) continue;
    const cs = allConflicts(ov, dev);
    if (cs.length) bad.push(`${a}[${s}]=${c} → ${cs.map((x) => `${x.a}/${x.b}:${x.code}`).join(', ')}`);
    // die Aktion trägt den Code danach wirklich
    if (!effective(ov, dev, a as Action).includes(c)) bad.push(`${a}[${s}]=${c} → nicht belegt`);
  }
  return bad;
}

describe('QA M6 F1 – Tauschen löst alle Konflikte (behoben)', () => {
  it('Beispiele aus dem Bericht: alle Partner werden gemeldet, feste zuerst', () => {
    // „Vorrang weiter“ auf A: „Sockel zurück“ (Bauansicht) **und** „Links“ (Zu Fuß)
    expect(findConflicts(fresh(), 'kb', 'priorityNext', 'KeyA').map((c) => c.action).sort()).toEqual(['moveLeft', 'viewPrev']);
    // Benutzen auf Shift: „Sprinten“ (Zu Fuß) **und** „Boost“ (Gleiter)
    expect(findConflicts(fresh(), 'kb', 'interact', 'ShiftLeft').map((c) => c.action).sort()).toEqual(['glideBoost', 'sprint']);
    // Zeitlupe auf E: das feste „Bestätigen“ (Bauansicht) wird zuerst gemeldet ⇒ nicht belegbar
    expect(findConflict(fresh(), 'kb', 'timeSlow', 'KeyE')).toMatchObject({ action: 'confirm', fixed: true });
    expect(rebind(fresh(), 'kb', 'timeSlow', 0, 'KeyE', true)).toMatchObject({ ok: false, reason: 'fixed' });
  });
  it('Tauschen mit zwei Partnern: beide geben den Code ab, beide bekommen den alten Code', () => {
    const ov = fresh();
    expect(rebind(ov, 'kb', 'priorityNext', 0, 'KeyA', true)).toMatchObject({ ok: true, swappedAll: expect.arrayContaining(['viewPrev', 'moveLeft']) });
    expect(effective(ov, 'kb', 'moveLeft')).not.toContain('KeyA');
    expect(effective(ov, 'kb', 'viewPrev')).not.toContain('KeyA');
    expect(effective(ov, 'kb', 'moveLeft')).toContain('KeyV');
    expect(allConflicts(ov, 'kb')).toEqual([]);
  });
  it('Gamepad: Bewegungsfelder zählen nur zum Gleiter (Review R17) – Springen auf LB ohne falschen Konflikt mit „Links“', () => {
    expect(findConflicts(fresh(), 'pad', 'jump', 'Pad4').map((c) => c.action)).not.toContain('moveLeft');
    // im Gleiter bleibt LB/RB ein echter Konflikt mit dem Rollen
    expect(findConflicts(fresh(), 'pad', 'glideBoost', 'Pad4').map((c) => c.action)).toContain('moveLeft');
  });
  it('Tastatur: nach „Tauschen“ ist die Belegung konfliktfrei, feste Aktionen unverändert (alle Aktionen × Felder × Tasten)', () => {
    const bad = sweep('kb');
    expect(bad).toEqual([]);
  });
  it('Gamepad: nach „Tauschen“ ist die Belegung konfliktfrei, feste Aktionen unverändert (alle Aktionen × Felder × Knöpfe)', () => {
    const bad = sweep('pad');
    expect(bad).toEqual([]);
  });
});
