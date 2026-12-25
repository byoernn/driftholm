/**
 * M6 Stufe 1 – Einstellungen (docs/specs/M6-klang-einstellungen.md 11.2, 21.1): Standardwerte, Migration der alten
 * Gleiter-Invertierung, Härtung (E6, 20 manipulierte Stände), Belegung nur als Abweichung, Größe ≤ 4 KB, Stufenlogik.
 */
import { BINDABLE } from '../../src/input/bindings';
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import { FIELDS, SettingsStore, artDefaultStyle, artStyleFromUrl, artStyleOf, defaultSettings, hardenSettings, peekArtStyle, stepValue, type SettingsEnv } from '../../src/systems/settings';
import { ShakeLimiter } from '../../src/systems/feedback';
import { AutoScaler } from '../../src/systems/graphics';

const S = TUNING.settings;
const desk: SettingsEnv = { touch: false, webgpu: true, reducedMotion: false };
const deskGl: SettingsEnv = { touch: false, webgpu: false, reducedMotion: false };
const phone: SettingsEnv = { touch: true, webgpu: false, reducedMotion: false };
const calm: SettingsEnv = { touch: false, webgpu: true, reducedMotion: true };

class Mem {
  m = new Map<string, string>();
  writes = 0;
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.writes++; this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

describe('M6 Einstellungen – Standardwerte (10, E9, E10, E12)', () => {
  it('Werte aus tuning.ts, Gleiter standardmäßig „Flugzeug“ (invertiert)', () => {
    const s = defaultSettings(desk);
    expect(s.v).toBe(1);
    expect(s.audio).toEqual({ master: 80, fx: 100, music: 70, ambience: 90, bgAudio: false });
    expect(s.controls.gliderInvert).toBe(true);
    expect(s.controls.gliderInvert).toBe(TUNING.glider.invertPitch);
    expect(s.camera.fovFoot).toBe(TUNING.camera.fovFoot);
    expect(s.comfort).toEqual({ shake: 100, reduceMotion: false, dimFlashes: false, hitStop: true, showFps: false });
  });
  it('Grafik Auto: Desktop WebGPU = Hoch, Desktop WebGL2 = Mittel, Touch = Mittel mit 60 FPS', () => {
    expect(defaultSettings(desk).graphics).toEqual({ quality: 'auto', scale: 100, shadow: 2048, fx: 1, fpsCap: 0, style: 'auto', styleFallback: false });
    expect(defaultSettings(deskGl).graphics).toEqual({ quality: 'auto', scale: 80, shadow: 1024, fx: 0.75, fpsCap: 0, style: 'auto', styleFallback: false });
    expect(defaultSettings(phone).graphics).toEqual({ quality: 'auto', scale: 80, shadow: 1024, fx: 0.75, fpsCap: 60, style: 'auto', styleFallback: false });
  });
  it('prefers-reduced-motion: Wackeln 0, Bewegung reduzieren an', () => {
    const c = defaultSettings(calm).comfort;
    expect(c.shake).toBe(0);
    expect(c.reduceMotion).toBe(true);
  });
  it('leerer Speicher bleibt leer (nichts geschrieben, bis der Spieler etwas ändert)', () => {
    const m = new Mem();
    const st = new SettingsStore(m, desk);
    expect(st.load()).toBe('none');
    st.update(5);
    expect(m.writes).toBe(0);
    expect(st.s.controls.gliderInvert).toBe(true);
  });
});

describe('M6 Einstellungen – Migration (11.2, E5)', () => {
  it('alter Schlüssel „0“ → Direkt, danach gelöscht und neu gespeichert', () => {
    const m = new Mem();
    m.setItem(S.legacyInvertKey, '0');
    const st = new SettingsStore(m, desk);
    expect(st.load()).toBe('migrated');
    expect(st.s.controls.gliderInvert).toBe(false);
    expect(m.getItem(S.legacyInvertKey)).toBeNull();
    expect(JSON.parse(m.getItem(S.key)!).controls.gliderInvert).toBe(false);
    // zweiter Start liest den neuen Stand
    const st2 = new SettingsStore(m, desk);
    expect(st2.load()).toBe('loaded');
    expect(st2.s.controls.gliderInvert).toBe(false);
  });
  it('alter Schlüssel „1“ → Flugzeug; neuer Stand hat Vorrang vor einem alten Schlüssel', () => {
    const m = new Mem();
    m.setItem(S.legacyInvertKey, '1');
    const st = new SettingsStore(m, desk);
    st.load();
    expect(st.s.controls.gliderInvert).toBe(true);
    m.setItem(S.legacyInvertKey, '0');
    const st2 = new SettingsStore(m, desk);
    expect(st2.load()).toBe('loaded');
    expect(st2.s.controls.gliderInvert).toBe(true);
    // Review R18: der überholte alte Schlüssel wird dabei aufgeräumt
    expect(m.getItem(S.legacyInvertKey)).toBeNull();
  });
  it('getrennt vom Spielstand: eigener Schlüssel', () => {
    expect(S.key).not.toBe(TUNING.save.key);
  });
});

describe('M6 Einstellungen – Speichern', () => {
  it('Änderung wird nach saveDelay s geschrieben, nicht vorher', () => {
    const m = new Mem();
    const st = new SettingsStore(m, desk);
    st.load();
    expect(st.set('audio.music', 0)).toBe(true);
    st.update(S.saveDelay * 0.5);
    expect(m.writes).toBe(0);
    st.set('audio.fx', 40);
    st.update(S.saveDelay * 0.6);
    expect(m.writes).toBe(0);
    st.update(S.saveDelay * 0.5);
    expect(m.writes).toBe(1);
    const back = new SettingsStore(m, desk); back.load();
    expect(back.s.audio.music).toBe(0);
    expect(back.s.audio.fx).toBe(40);
  });
  it('flush schreibt sofort; gleicher Wert ist keine Änderung', () => {
    const m = new Mem();
    const st = new SettingsStore(m, desk); st.load();
    expect(st.set('audio.master', 80)).toBe(false);
    st.set('audio.master', 55);
    expect(st.s.audio.master).toBe(55);
    st.flush();
    expect(m.writes).toBe(1);
  });
  it('Belegungen nur als Abweichung von DEFAULT_KEYS; Größe ≤ 4 KB auch bei vielen Belegungen', () => {
    const keys: Record<string, string[]> = { jump: ['Space'], interact: ['KeyF', 'KeyH'] };
    const s = hardenSettings({ v: 1, controls: { keys } }, desk);
    expect(s.controls.keys).toEqual({ interact: ['KeyF', 'KeyH'] });
    const many: Record<string, string[]> = {};
    for (const a of ['jump', 'sprint', 'fire', 'aim', 'interact', 'nextTurret', 'buildView', 'drop', 'timeSlow', 'timeFast', 'driveNext', 'priorityNext', 'glideHome']) {
      many[a] = ['KeyZ' + a.length, 'Digit' + (a.length % 10)];
    }
    const st = new SettingsStore(new Mem(), desk);
    st.s = hardenSettings({ v: 1, controls: { keys: many } }, desk);
    expect(st.serialize().length).toBeLessThanOrEqual(S.maxBytes);
  });
  it('Review R10: schlimmster Fall (alle belegbaren Aktionen, 24-Zeichen-Codes, Gamepad) ⇒ ≤ 4 KB; Überlänge ⇒ verworfen und gemeldet', () => {
    const keys: Record<string, string[]> = {}, pad: Record<string, string> = {};
    BINDABLE.forEach((a, i) => { keys[a] = ['X'.repeat(21) + String(100 + 2 * i), 'Y'.repeat(21) + String(101 + 2 * i)]; pad[a] = 'Pad' + (i % 9); });
    const st = new SettingsStore(new Mem(), desk);
    st.s = hardenSettings({ v: 1, controls: { keys, pad } }, desk);
    expect(Object.keys(st.s.controls.keys).length).toBe(BINDABLE.length);
    const seen: string[] = [];
    st.onChange = (p) => seen.push(p);
    // gehärtete Höchstbelegung passt (≈ 3,2 KB) – nichts wird verworfen
    expect(st.serialize().length).toBeLessThanOrEqual(S.maxBytes);
    expect(seen).toEqual([]);
    // ungehärtet zu groß ⇒ Belegungen verworfen und gemeldet
    st.s.controls.keys.jump = ['A'.repeat(S.maxBytes)];
    expect(st.serialize().length).toBeLessThanOrEqual(S.maxBytes);
    expect(seen).toEqual(['controls.bindings']);
    expect(st.s.controls.keys).toEqual({});
  });
  it('Reiter zurücksetzen betrifft nur seine Gruppen; alles zurücksetzen alle', () => {
    const st = new SettingsStore(new Mem(), desk); st.load();
    st.set('audio.music', 10); st.set('comfort.shake', 30);
    st.reset('sound');
    expect(st.s.audio.music).toBe(70);
    expect(st.s.comfort.shake).toBe(30);
    st.reset();
    expect(st.s.comfort.shake).toBe(100);
  });
  it('Grafik: Stufe setzt Einzelwerte; ein geänderter Einzelwert setzt „Eigene“', () => {
    const st = new SettingsStore(new Mem(), desk); st.load();
    st.set('graphics.quality', 'low');
    expect(st.s.graphics).toMatchObject({ quality: 'low', scale: 60, shadow: 0, fx: 0.5 });
    st.set('graphics.scale', 90);
    expect(st.s.graphics.quality).toBe('custom');
    st.set('graphics.quality', 'auto');
    expect(st.s.graphics).toMatchObject({ quality: 'auto', scale: 100, shadow: 2048, fx: 1 });
  });
  it('Schritte: Zahlen bleiben am Rand stehen, Auswahl läuft um, Empfindlichkeit auf dem Raster', () => {
    expect(stepValue(FIELDS['audio.master'], 100, 1)).toBe(100);
    expect(stepValue(FIELDS['audio.master'], 0, -1)).toBe(0);
    expect(stepValue(FIELDS['audio.master'], 80, 1)).toBe(85);
    expect(stepValue(FIELDS['graphics.fpsCap'], 30, 1)).toBe(0);
    expect(stepValue(FIELDS['comfort.showFps'], false, -1)).toBe(true);
    expect(S.sensSteps.length).toBe(13);
    expect(S.sensSteps).toContain(1);
    expect(S.sensSteps).toContain(2);
    expect(stepValue(FIELDS['camera.sensMouse'], 1, 1)).toBe(1.2);
    expect(stepValue(FIELDS['camera.sensMouse'], 1, -1)).toBe(0.85);
    expect(stepValue(FIELDS['camera.sensMouse'], 3, 1)).toBe(3);
    expect(stepValue(FIELDS['camera.sensMouse'], 1.13, 1)).toBe(1.2);
    // annähernd logarithmisch: Verhältnis benachbarter Stufen 1,15 … 1,45
    for (let i = 1; i < S.sensSteps.length; i++) {
      const r = S.sensSteps[i] / S.sensSteps[i - 1];
      expect(r).toBeGreaterThanOrEqual(1.15); expect(r).toBeLessThanOrEqual(1.45);
    }
  });
});

describe('M6 Einstellungen – Härtung (E6)', () => {
  const cases: [string, unknown][] = [
    ['null', null],
    ['Zahl', 42],
    ['Text', 'hallo'],
    ['Liste', [1, 2, 3]],
    ['leer', {}],
    ['falsche Typen', { v: 1, audio: { master: 'laut', fx: true, music: null, ambience: [] }, comfort: { shake: '50', reduceMotion: 1 } }],
    ['riesige Zahlen', { v: 1, audio: { master: 1e9, fx: -5, music: Infinity, ambience: NaN }, camera: { sensMouse: 1e6, fovFoot: 9999 } }],
    ['Zwischenwerte', { v: 1, audio: { master: 83 }, camera: { turretAim: 57, sensPad: 0.01 } }],
    ['unbekannte Felder', { v: 1, foo: { bar: 1 }, audio: { master: 50, laut: 3 }, __proto__x: 1 }],
    ['Gruppe als Liste', { v: 1, audio: [80, 90], graphics: 'hoch' }],
    ['ungültige Auswahl', { v: 1, graphics: { quality: 'ultra', shadow: 4096, fx: 2, fpsCap: 144 }, controls: { autoLevel: 'max' } }],
    ['unbekannte Aktionen', { v: 1, controls: { keys: { teleport: ['KeyT'], jump: ['KeyJ'] }, pad: { fly: 'Pad3' } } }],
    ['doppelte Codes', { v: 1, controls: { keys: { jump: ['KeyK'], interact: ['KeyK', 'KeyL'] } } }],
    ['gesperrte Codes', { v: 1, controls: { keys: { jump: ['Escape', 'F5', 'MetaLeft'], sprint: ['Pad9'] }, pad: { jump: 'Pad16', fire: 'Pad9' } } }],
    ['Codes falscher Art', { v: 1, controls: { keys: { jump: [1, null, { a: 1 }, 'Key<script>', 'TouchJump'] }, pad: { jump: 'KeyA' } } }],
    ['zu viele Felder je Aktion', { v: 1, controls: { keys: { jump: ['KeyJ', 'KeyK', 'KeyL', 'KeyM'] } } }],
    ['Gamepad doppelt', { v: 1, controls: { pad: { jump: 'Pad3', interact: 'Pad3' } } }],
    ['v: 99', { v: 99, audio: { music: 20 }, neu: { x: 1 } }],
    ['ohne Version', { audio: { music: 30 } }],
    ['Stufe gegen Einzelwerte', { v: 1, graphics: { quality: 'low', scale: 100, shadow: 2048, fx: 1 } }],
  ];
  it('20 manipulierte Stände: kein Absturz, Werte geklemmt, Konflikte aufgelöst', () => {
    expect(cases.length).toBe(20);
    for (const [name, raw] of cases) {
      const s = hardenSettings(raw, desk);
      // alle Felder gültig
      for (const [path, f] of Object.entries(FIELDS)) {
        const [g, k] = path.split('.');
        const v = (s as unknown as Record<string, Record<string, unknown>>)[g][k];
        if (f.kind === 'bool') expect(typeof v, `${name}: ${path}`).toBe('boolean');
        else if (f.kind === 'enum') expect(f.values, `${name}: ${path}`).toContain(v);
        else {
          expect(typeof v).toBe('number');
          expect(Number.isFinite(v as number), `${name}: ${path}`).toBe(true);
          const lo = f.kind === 'sens' ? S.sensSteps[0] : f.min, hi = f.kind === 'sens' ? S.sensSteps[12] : f.max;
          expect(v as number).toBeGreaterThanOrEqual(lo); expect(v as number).toBeLessThanOrEqual(hi);
        }
      }
      expect(Object.keys(s)).toEqual(['v', 'audio', 'controls', 'camera', 'graphics', 'comfort', 'touch']);
      // jeder Code höchstens einmal belegt, nie gesperrt
      const codes = Object.values(s.controls.keys).flat();
      expect(new Set(codes).size, name).toBe(codes.length);
      const pads = Object.values(s.controls.pad);
      expect(new Set(pads).size, name).toBe(pads.length);
      for (const c of [...codes, ...pads]) expect(['Escape', 'F5', 'MetaLeft', 'Pad9', 'Pad16']).not.toContain(c);
    }
    const by = Object.fromEntries(cases.map(([n, r]) => [n, hardenSettings(r, desk)]));
    expect(by['riesige Zahlen'].audio).toMatchObject({ master: 100, fx: 0, music: 70, ambience: 90 });
    expect(by['riesige Zahlen'].camera).toMatchObject({ sensMouse: 3, fovFoot: 80 });
    expect(by['Zwischenwerte'].audio.master).toBe(85);
    expect(by['Zwischenwerte'].camera).toMatchObject({ turretAim: 60, sensPad: 0.25 });
    expect(by['unbekannte Aktionen'].controls.keys).toEqual({ jump: ['KeyJ'] });
    expect(by['unbekannte Aktionen'].controls.pad).toEqual({});
    expect(by['doppelte Codes'].controls.keys).toEqual({ interact: ['KeyK', 'KeyL'] });
    expect(by['gesperrte Codes'].controls.keys).toEqual({});
    expect(by['zu viele Felder je Aktion'].controls.keys.jump).toEqual(['KeyJ', 'KeyK']);
    // Stufe 2: die spätere Belegung gewinnt (interact = Pad3 = Standard → nicht gespeichert), jump fällt auf seinen Standard
    expect(by['Gamepad doppelt'].controls.pad).toEqual({});
    expect(by['v: 99'].audio.music).toBe(20);
    expect(by['Stufe gegen Einzelwerte'].graphics).toMatchObject({ quality: 'low', scale: 60, shadow: 0, fx: 0.5 });
  });
  it('unlesbarer Stand → Standardwerte, Warnung, kein Absturz; v > 1 wird gelesen, aber nicht zurückgeschrieben', () => {
    const m = new Mem();
    m.setItem(S.key, '{kaputt');
    const warn: string[] = [];
    const st = new SettingsStore(m, desk, (w) => warn.push(w));
    expect(st.load()).toBe('invalid');
    expect(warn.length).toBe(1);
    expect(st.s).toEqual(defaultSettings(desk));
    const m2 = new Mem();
    m2.setItem(S.key, JSON.stringify({ v: 99, audio: { music: 20 } }));
    m2.writes = 0;
    const st2 = new SettingsStore(m2, desk);
    expect(st2.load()).toBe('future');
    expect(st2.s.audio.music).toBe(20);
    st2.flush(); st2.update(10);
    expect(m2.writes).toBe(0);
    // erst eine Änderung des Spielers schreibt (als v1)
    st2.set('audio.music', 25); st2.flush();
    expect(m2.writes).toBe(1);
    expect(JSON.parse(m2.getItem(S.key)!).v).toBe(1);
  });
  it('ohne Speicher (privater Modus): Standardwerte, Änderungen wirken im Speicher', () => {
    const st = new SettingsStore(null, desk);
    expect(st.load()).toBe('none');
    expect(st.set('audio.music', 0)).toBe(true);
    expect(st.saveNow()).toBe(false);
  });
});

describe('M6 Kamerawackeln (12.1, R1)', () => {
  const F = TUNING.feedback.shake;
  it('10 nahe Explosionen in 0,5 s → Summe ≤ maxSum, Überschuss verfällt', () => {
    const l = new ShakeLimiter();
    let got = 0;
    for (let i = 0; i < 10; i++) got += l.add(0.35, i * 0.05);
    expect(got).toBeCloseTo(F.maxSum, 9);
    expect(l.sum(0.45)).toBeLessThanOrEqual(F.maxSum + 1e-9);
    // nach dem Fenster wieder voll
    expect(l.add(0.35, 2)).toBeCloseTo(0.35, 9);
  });
  it('Dauerfeuer wie heute (9 Schüsse/s × shakePerShot) bleibt erlaubt, nach sustainAfter s halbiert', () => {
    const l = new ShakeLimiter();
    const a = TUNING.camera.shakePerShot;
    expect(l.add(a, 0, true)).toBeCloseTo(a, 9);
    let late = 0;
    for (let i = 1; i <= 12; i++) late = l.add(a, i / 9, true);
    expect(late).toBeCloseTo(a * F.sustainMul, 9);
    // Pause > sustainGap → wieder voll
    expect(l.add(a, 3, true)).toBeCloseTo(a, 9);
  });
  it('Faktor aus den Einstellungen (0 % = nichts), Zeitlupe × slowMul', () => {
    const l = new ShakeLimiter();
    l.scale = 0;
    expect(l.add(0.5, 0)).toBe(0);
    expect(l.sum(0)).toBe(0);
    l.scale = 0.5;
    expect(l.add(0.2, 1)).toBeCloseTo(0.1, 9);
    expect(l.add(0.2, 2, false, true)).toBeCloseTo(0.1 * F.slowMul, 9);
  });
});

describe('M6 Auto-Auflösung (10.4, E10)', () => {
  const A = TUNING.graphics.adapt;
  it('senkt bei Last nach lowFor s um step, nie unter minScale', () => {
    const a = new AutoScaler(); a.reset(0.8);
    let t = 0, changed = -1;
    for (let i = 0; i < 6 * 60; i++) { t += 1 / 60; if (a.update(1 / 60, 30, 0.8, 0, false) && changed < 0) changed = t; }
    expect(changed).toBeGreaterThan(A.lowFor - 0.05);
    expect(changed).toBeLessThanOrEqual(5);
    expect(a.scale).toBeCloseTo(0.7, 9);
    for (let i = 0; i < 60 * 60; i++) a.update(1 / 60, 10, 0.8, 0, false);
    expect(a.scale).toBeCloseTo(A.minScale, 9);
  });
  it('hebt nach highFor s ruhiger Bildrate an, aber nicht im Kampf und nicht über die Stufe', () => {
    const a = new AutoScaler(); a.reset(0.8);
    a.scale = 0.6;
    for (let i = 0; i < 30 * 60; i++) a.update(1 / 60, 60, 0.8, 0, true);
    expect(a.scale).toBe(0.6);
    for (let i = 0; i < 11 * 60; i++) a.update(1 / 60, 60, 0.8, 0, false);
    expect(a.scale).toBeCloseTo(0.7, 9);
    for (let i = 0; i < 60 * 60; i++) a.update(1 / 60, 60, 0.8, 0, false);
    expect(a.scale).toBeCloseTo(0.8, 9);
  });
  it('bei Begrenzung 30 gilt lowFps30 (28 FPS ist kein Engpass)', () => {
    const a = new AutoScaler(); a.reset(1);
    for (let i = 0; i < 10 * 60; i++) a.update(1 / 60, 28, 1, 30, false);
    expect(a.scale).toBe(1);
  });
});

describe('M8 Runde 10 – Grafikstil', () => {
  const other = TUNING.art.defaultStyle === 'neu' ? 'einfach' : 'neu';
  it('Standard „auto“ folgt TUNING.art.defaultStyle, Rückfall → Einfach, ausdrückliche Wahl gewinnt', () => {
    expect(artStyleOf({ style: 'auto', styleFallback: false })).toBe(TUNING.art.defaultStyle);
    expect(artStyleOf({ style: 'auto', styleFallback: true })).toBe('einfach');
    expect(artStyleOf({ style: 'neu', styleFallback: true })).toBe('neu');
    expect(artStyleOf({ style: 'einfach', styleFallback: false })).toBe('einfach');
  });
  it('Standard „Neu“ (PO 25.12.2026); Testmodus-Standard „Einfach“ gilt gleich für Start, Anzeige und Schritt', () => {
    expect(TUNING.art.defaultStyle).toBe('neu');
    expect(artDefaultStyle(false)).toBe('neu');
    expect(artDefaultStyle(true)).toBe('einfach');
    expect(artStyleOf({ style: 'auto', styleFallback: false }, 'einfach')).toBe('einfach');
    expect(artStyleOf({ style: 'neu', styleFallback: false }, 'einfach')).toBe('neu');
    const m = new Mem();
    expect(peekArtStyle(m, '')).toEqual({ style: 'neu', source: 'default' });
    expect(peekArtStyle(m, '?test', true).style).toBe(artStyleOf(defaultSettings(desk).graphics, artDefaultStyle(true)));
    // Testmodus: erster Schritt wählt „Neu“ (weg vom laufenden „Einfach“)
    const st = new SettingsStore(m, { ...desk, artDefault: artDefaultStyle(true) });
    st.load();
    expect(st.step('graphics.style', 1)).toBe(true);
    expect(st.s.graphics.style).toBe('neu');
  });
  it('Schritt wechselt zwischen Neu und Einfach (wirksamer Stil), speichert und härtet', () => {
    const m = new Mem();
    const st = new SettingsStore(m, desk);
    st.load();
    expect(st.step('graphics.style', 1)).toBe(true);
    expect(st.s.graphics.style).toBe(other);
    expect(st.step('graphics.style', -1)).toBe(true);
    expect(st.s.graphics.style).toBe(TUNING.art.defaultStyle);
    st.saveNow();
    expect(JSON.parse(m.getItem(S.key)!).graphics.style).toBe(TUNING.art.defaultStyle);
    expect(hardenSettings({ graphics: { style: 'bunt', styleFallback: 'ja' } }, desk).graphics).toMatchObject({ style: 'auto', styleFallback: false });
  });
  it('Zurücksetzen behält den gemessenen Rückfall, setzt die Wahl zurück', () => {
    const st = new SettingsStore(new Mem(), desk);
    st.load();
    st.set('graphics.style', 'neu'); st.set('graphics.styleFallback', true);
    st.reset('graphics');
    expect(st.s.graphics).toMatchObject({ style: 'auto', styleFallback: true });
  });
  it('Vorrang: ?art=neu/alt → Einstellung → Standard; Testmodus ohne Parameter immer Einfach', () => {
    expect(artStyleFromUrl('?test&art=neu')).toBe('neu');
    expect(artStyleFromUrl('?art=alt')).toBe('einfach');
    expect(artStyleFromUrl('?test')).toBeNull();
    const m = new Mem();
    expect(peekArtStyle(m, '?test', true)).toEqual({ style: 'einfach', source: 'default' });
    expect(peekArtStyle(m, '')).toEqual({ style: TUNING.art.defaultStyle, source: 'default' });
    const st = new SettingsStore(m, desk); st.load(); st.set('graphics.style', 'neu'); st.saveNow();
    expect(peekArtStyle(m, '?test', true)).toEqual({ style: 'neu', source: 'setting' });
    expect(peekArtStyle(m, '?art=alt')).toEqual({ style: 'einfach', source: 'url' });
    m.setItem(S.key, '{kaputt');
    expect(peekArtStyle(m, '').style).toBe(TUNING.art.defaultStyle);
  });
});
