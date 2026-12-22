/**
 * QA M6 (docs/qa/M6.md F1): Belegen mit „Tauschen“ darf keine Doppelbelegung in einem gemeinsamen Kontext hinterlassen.
 * Erschöpfend: jede belegbare Aktion × Feld × jeder Standard-Code (Tastatur bzw. Gamepad), ausgehend von der Standardbelegung.
 * Bekannter Fehler: `it.fails` – nach der Behebung schlägt der Test als „unerwartet bestanden“ fehl → Markierung entfernen.
 */
import { describe, it, expect } from 'vitest';
import { DEFAULT_KEYS, type Action } from '../../src/input/actions';
import { BINDABLE, SLOTS, allConflicts, findConflict, rebind, type Device, type Overrides } from '../../src/input/bindings';

const fresh = (): Overrides => ({ keys: {}, pad: {} });
const codes = (dev: Device) => [...new Set(Object.values(DEFAULT_KEYS).flat())]
  .filter((c) => !c.startsWith('Touch') && c !== 'ShiftTab' && c !== 'Escape' && (dev === 'pad') === c.startsWith('Pad'));

/** alle (Aktion, Feld, Code), nach deren Tauschen noch ein Konflikt besteht */
function sweep(dev: Device) {
  const bad: string[] = [];
  for (const a of BINDABLE) for (let s = 0; s < SLOTS[dev]; s++) for (const c of codes(dev)) {
    const ov = fresh();
    const r = rebind(ov, dev, a as Action, s, c, true);
    if (!r.ok) continue;
    const cs = allConflicts(ov, dev);
    if (cs.length) bad.push(`${a}[${s}]=${c} → ${cs.map((x) => `${x.a}/${x.b}:${x.code}`).join(', ')}`);
  }
  return bad;
}

describe('QA M6 F1 – Tauschen löst nur den ersten Konflikt', () => {
  it('Beispiele aus dem Bericht (Ist-Verhalten dokumentiert)', () => {
    // „Vorrang weiter“ auf A: gemeldet wird nur „Sockel zurück“ (Bauansicht); „Links“ (zu Fuß) behält A
    expect(findConflict(fresh(), 'kb', 'priorityNext', 'KeyA')).toMatchObject({ action: 'viewPrev', context: 'view' });
    // Benutzen auf Shift: gemeldet wird nur „Sprinten“; „Boost“ (Gleiter) behält Shift
    expect(findConflict(fresh(), 'kb', 'interact', 'ShiftLeft')).toMatchObject({ action: 'sprint', context: 'foot' });
    // Zeitlupe auf E: gemeldet wird „Benutzen“; das feste „Bestätigen“ (Bauansicht) behält E
    expect(findConflict(fresh(), 'kb', 'timeSlow', 'KeyE')).toMatchObject({ action: 'interact' });
  });
  it.fails('Tastatur: nach „Tauschen“ ist die Belegung konfliktfrei (Ist: 86 Fälle)', () => {
    const bad = sweep('kb');
    console.log(`[QA] kb: ${bad.length} Fälle mit Restkonflikt, z. B.\n  ${bad.filter((x) => !/ShiftLeft/.test(x)).slice(0, 8).join('\n  ')}`);
    expect(bad).toEqual([]);
  });
  it.fails('Gamepad: nach „Tauschen“ ist die Belegung konfliktfrei (Ist: 45 Fälle)', () => {
    const bad = sweep('pad');
    console.log(`[QA] pad: ${bad.length} Fälle mit Restkonflikt, z. B.\n  ${bad.filter((x) => !/Pad10/.test(x)).slice(0, 8).join('\n  ')}`);
    expect(bad).toEqual([]);
  });
});
