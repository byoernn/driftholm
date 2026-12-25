import { TUNING, type AutoLevel } from '../config/tuning';
import type { Action } from '../input/actions';
import { hardenBindings, rebind, type Device, type RebindResult } from '../input/bindings';
import type { KeyValueStore } from './save';

/**
 * M6 Stufe 1 – Einstellungen (docs/specs/M6-klang-einstellungen.md 10, 11.2): Format v1, Standardwerte, Härtung,
 * Migration der alten Gleiter-Invertierung, Speichern mit Verzögerung. DOM-frei (Unit-Tests ohne Browser).
 * Gespeichert unter `settings.key`, getrennt vom Spielstand – „Spiel neu“ lässt die Einstellungen unverändert.
 */

const D = TUNING.settings.defaults;
const S = TUNING.settings;
const G = TUNING.graphics;

export type QualityLevel = 'auto' | 'low' | 'mid' | 'high' | 'custom';
export type PresetLevel = 'low' | 'mid' | 'high';
export type ArtStyle = 'neu' | 'einfach';
export type ArtStyleSetting = 'auto' | ArtStyle;

export interface Settings {
  v: number;
  audio: { master: number; fx: number; music: number; ambience: number; bgAudio: boolean };
  controls: {
    /** Abweichungen von DEFAULT_KEYS (Tastatur/Maus: Haupt/Zweit, '' = leer) bzw. Gamepad-Code je Aktion (src/input/bindings.ts) */
    keys: Record<string, string[]>;
    pad: Record<string, string>;
    gliderInvert: boolean; autoLevel: AutoLevel;
    swapSticks: boolean; invertPad: boolean; padDeadInner: number; padCurve: 'linear' | 'standard' | 'fine'; padVibrate: number;
    padGlyphs: 'auto' | 'xbox' | 'ps' | 'neutral';
  };
  camera: { sensMouse: number; sensPad: number; sensTouch: number; turretAim: number; invertMouse: boolean; invertTouch: boolean; fovFoot: number };
  graphics: {
    quality: QualityLevel; scale: number; shadow: number; fx: number; fpsCap: number;
    /** M8 Runde 10: Grafikstil ('auto' = Standard aus TUNING.art.defaultStyle, ausdrücklich 'neu'/'einfach'); wirkt nach Neuladen */
    style: ArtStyleSetting;
    /** gesetzt, wenn der neue Stil auf diesem Gerät zu langsam startete (nur für 'auto' wirksam) */
    styleFallback: boolean;
  };
  comfort: { shake: number; reduceMotion: boolean; dimFlashes: boolean; hitStop: boolean; showFps: boolean };
  touch: { scale: number; opacity: number; leftHanded: boolean; stickZone: number; vibrate: 'off' | 'light' | 'strong' };
}

export type SettingsGroup = 'audio' | 'controls' | 'camera' | 'graphics' | 'comfort' | 'touch';
export const SETTINGS_GROUPS: readonly SettingsGroup[] = ['audio', 'controls', 'camera', 'graphics', 'comfort', 'touch'];

/** Gerätelage, aus der sich Standardwerte ableiten (Touch → Grafik Mittel + 60 FPS; prefers-reduced-motion → Wackeln 0) */
export interface SettingsEnv {
  touch: boolean; webgpu: boolean; reducedMotion: boolean;
  /** M8 Runde 10: Standard für „Grafikstil = Standard“, falls abweichend von TUNING.art.defaultStyle (Testmodus ?test: 'einfach') */
  artDefault?: ArtStyle;
}

export type Field =
  | { kind: 'int'; min: number; max: number; step: number }
  | { kind: 'sens' }
  | { kind: 'bool' }
  | { kind: 'enum'; values: readonly (string | number)[] };

const pct = (step = 5, min = 0, max = 100): Field => ({ kind: 'int', min, max, step });
const bool: Field = { kind: 'bool' };
const en = (...values: (string | number)[]): Field => ({ kind: 'enum', values });

/** Alle Felder außer Belegungen: Pfad → Wertebereich */
export const FIELDS: Readonly<Record<string, Field>> = {
  'audio.master': pct(), 'audio.fx': pct(), 'audio.music': pct(), 'audio.ambience': pct(), 'audio.bgAudio': bool,
  'controls.gliderInvert': bool, 'controls.autoLevel': en('normal', 'strong', 'off'),
  'controls.swapSticks': bool, 'controls.invertPad': bool, 'controls.padDeadInner': pct(5, 5, 30), 'controls.padCurve': en('linear', 'standard', 'fine'),
  'controls.padVibrate': pct(10), 'controls.padGlyphs': en('auto', 'xbox', 'ps', 'neutral'),
  'camera.sensMouse': { kind: 'sens' }, 'camera.sensPad': { kind: 'sens' }, 'camera.sensTouch': { kind: 'sens' },
  'camera.turretAim': pct(10, 50, 150), 'camera.invertMouse': bool, 'camera.invertTouch': bool,
  'camera.fovFoot': { kind: 'int', min: S.fovRange[0], max: S.fovRange[1], step: 1 },
  'graphics.quality': en('auto', 'low', 'mid', 'high', 'custom'),
  'graphics.scale': { kind: 'int', min: G.scaleRange[0], max: G.scaleRange[1], step: 10 },
  'graphics.shadow': en(0, G.presets.mid.shadow, G.presets.high.shadow), 'graphics.fx': en(G.presets.low.fx, G.presets.mid.fx, G.presets.high.fx),
  'graphics.fpsCap': en(0, 60, 30), 'graphics.style': en('auto', 'neu', 'einfach'), 'graphics.styleFallback': bool,
  'comfort.shake': pct(10), 'comfort.reduceMotion': bool, 'comfort.dimFlashes': bool, 'comfort.hitStop': bool, 'comfort.showFps': bool,
  'touch.scale': pct(10, 80, 130), 'touch.opacity': pct(5, 40, 100), 'touch.leftHanded': bool, 'touch.stickZone': pct(5, 35, 55),
  'touch.vibrate': en('off', 'light', 'strong'),
};

/** Startstufe für „Auto“ nach Gerät (10.4) */
export function autoPreset(env: SettingsEnv): PresetLevel {
  return env.touch ? G.autoStart.touch : env.webgpu ? G.autoStart.webgpu : G.autoStart.webgl;
}
/** Wirksame Stufe (custom → null) */
export function resolvePreset(q: QualityLevel, env: SettingsEnv): PresetLevel | null {
  return q === 'auto' ? autoPreset(env) : q === 'custom' ? null : q;
}

export function defaultSettings(env: SettingsEnv): Settings {
  const p = G.presets[autoPreset(env)];
  return {
    v: S.version,
    audio: { master: D.master, fx: D.fx, music: D.music, ambience: D.ambience, bgAudio: D.bgAudio },
    controls: {
      keys: {}, pad: {}, gliderInvert: TUNING.glider.invertPitch, autoLevel: TUNING.glider.autoLevel,
      swapSticks: D.swapSticks, invertPad: D.invertPad, padDeadInner: D.padDeadInner, padCurve: D.padCurve, padVibrate: D.padVibrate, padGlyphs: D.padGlyphs,
    },
    camera: { sensMouse: D.sensMouse, sensPad: D.sensPad, sensTouch: D.sensTouch, turretAim: D.turretAim, invertMouse: D.invertMouse, invertTouch: D.invertTouch, fovFoot: TUNING.camera.fovFoot },
    graphics: { quality: D.quality, scale: Math.round(p.scale * 100), shadow: p.shadow, fx: p.fx, fpsCap: env.touch ? G.fpsCapTouch : 0, style: 'auto', styleFallback: false },
    comfort: { shake: env.reducedMotion ? 0 : D.shake, reduceMotion: env.reducedMotion || D.reduceMotion, dimFlashes: D.dimFlashes, hitStop: D.hitStop, showFps: D.showFps },
    touch: { scale: D.touchScale, opacity: D.touchOpacity, leftHanded: D.leftHanded, stickZone: D.stickZone, vibrate: D.touchVibrate },
  };
}

// ---------- Pfade ----------
export function getPath(s: Settings, path: string): unknown {
  const [g, k] = path.split('.');
  return (s as unknown as Record<string, Record<string, unknown>>)[g]?.[k];
}
function setPath(s: Settings, path: string, v: unknown) {
  const [g, k] = path.split('.');
  (s as unknown as Record<string, Record<string, unknown>>)[g][k] = v;
}

/** Wert für ein Feld härten: gültig → geklemmt/gerastert, sonst undefined */
export function hardenValue(f: Field, v: unknown): unknown {
  switch (f.kind) {
    case 'bool': return typeof v === 'boolean' ? v : undefined;
    case 'enum': return f.values.includes(v as string | number) ? v : undefined;
    case 'sens': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
      const st = S.sensSteps;
      return Math.round(Math.min(st[st.length - 1], Math.max(st[0], v)) * 100) / 100;
    }
    case 'int': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
      const c = Math.min(f.max, Math.max(f.min, v));
      return Math.min(f.max, f.min + Math.round((c - f.min) / f.step) * f.step);
    }
  }
}

/** Nächster Wert in Richtung dir (±1); Ränder bleiben stehen (kein Umlauf bei Zahlen, Umlauf bei Auswahl/An-Aus). */
export function stepValue(f: Field, v: unknown, dir: number): unknown {
  switch (f.kind) {
    case 'bool': return !v;
    case 'enum': { const i = Math.max(0, f.values.indexOf(v as string | number)); const n = f.values.length; return f.values[(i + dir + n) % n]; }
    case 'int': return hardenValue(f, (v as number) + dir * f.step);
    case 'sens': {
      const st = S.sensSteps, x = v as number;
      if (dir > 0) { for (const s of st) if (s > x + 1e-9) return s; return st[st.length - 1]; }
      for (let i = st.length - 1; i >= 0; i--) if (st[i] < x - 1e-9) return st[i];
      return st[0];
    }
  }
}

export { isReservedCode } from '../input/bindings';

/** Rohdaten (beliebig) → gültige Einstellungen; unbekannte Felder fallen weg. */
export function hardenSettings(raw: unknown, env: SettingsEnv): Settings {
  const s = defaultSettings(env);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
  const r = raw as Record<string, unknown>;
  for (const [path, f] of Object.entries(FIELDS)) {
    const [g, k] = path.split('.');
    const grp = r[g];
    if (!grp || typeof grp !== 'object' || Array.isArray(grp)) continue;
    const v = hardenValue(f, (grp as Record<string, unknown>)[k]);
    if (v !== undefined) setPath(s, path, v);
  }
  const c = r.controls as Record<string, unknown> | undefined;
  if (c && typeof c === 'object') { const ov = hardenBindings(c.keys, c.pad); s.controls.keys = ov.keys; s.controls.pad = ov.pad; }
  // Stufe gegen Einzelwerte: eine benannte Stufe gibt Auflösung/Schatten/Effekte vor
  const pre = resolvePreset(s.graphics.quality, env);
  if (pre) applyPreset(s, pre);
  return s;
}

function applyPreset(s: Settings, pre: PresetLevel) {
  const p = G.presets[pre];
  s.graphics.scale = Math.round(p.scale * 100); s.graphics.shadow = p.shadow; s.graphics.fx = p.fx;
}

// ---------- M8 Runde 10: Grafikstil ----------
/** Standard-Stil für „Grafikstil = Standard“: TUNING.art.defaultStyle, im Testmodus (?test) immer „Einfach“ */
export function artDefaultStyle(testMode: boolean): ArtStyle {
  return testMode ? 'einfach' : TUNING.art.defaultStyle;
}
/**
 * Wirksamer Stil aus der Einstellung (ohne URL): ausdrücklich gewählt, sonst Standard – nach einem Rückfall „Einfach“.
 * `def` = Standard dieses Aufrufs (SettingsEnv.artDefault; ohne Angabe TUNING.art.defaultStyle).
 */
export function artStyleOf(g: Pick<Settings['graphics'], 'style' | 'styleFallback'>, def: ArtStyle = TUNING.art.defaultStyle): ArtStyle {
  return g.style !== 'auto' ? g.style : g.styleFallback ? 'einfach' : def;
}
/** URL-Vorrang für Tests: ?art=neu / ?art=alt; sonst null */
export function artStyleFromUrl(search: string): ArtStyle | null {
  const a = new URLSearchParams(search).get('art');
  return a === 'neu' ? 'neu' : a === 'alt' || a === 'einfach' ? 'einfach' : null;
}
/**
 * Stil schon vor dem Laden der Einstellungen bestimmen (das Stil-Paket wird parallel zum Renderer-Start geladen).
 * Vorrang: ?art=neu/alt → ausdrücklich gewählte Einstellung → Standard. Im Testmodus (?test) ist der Standard immer „Einfach“,
 * damit Tests ohne Parameter unabhängig von TUNING.art.defaultStyle den alten Stil bekommen.
 */
export function peekArtStyle(store: KeyValueStore | null, search: string, testMode = false): { style: ArtStyle; source: 'url' | 'setting' | 'default' } {
  const u = artStyleFromUrl(search);
  if (u) return { style: u, source: 'url' };
  let g: Settings['graphics'] = defaultSettings({ touch: false, webgpu: false, reducedMotion: false }).graphics;
  try {
    const text = store?.getItem(S.key);
    if (text) g = hardenSettings(JSON.parse(text), { touch: false, webgpu: false, reducedMotion: false }).graphics;
  } catch { /* unlesbar → Standard */ }
  if (g.style === 'auto') return { style: artStyleOf(g, artDefaultStyle(testMode)), source: 'default' };
  return { style: g.style, source: 'setting' };
}

/** Gruppen je Menü-Reiter (Reiter zurücksetzen) */
export const TAB_GROUPS: Readonly<Record<string, readonly SettingsGroup[]>> = {
  sound: ['audio'], controls: ['controls', 'touch'], camera: ['camera'], graphics: ['graphics'], comfort: ['comfort'],
};

export type LoadState = 'none' | 'loaded' | 'migrated' | 'invalid' | 'future';

/**
 * Einstellungs-Speicher: hält den gehärteten Stand, speichert saveDelay s nach der letzten Änderung (Echtzeit).
 * Wird nur geschrieben, wenn sich etwas ändert (oder bei der Migration) – ein leerer Speicher bleibt leer.
 */
export class SettingsStore {
  s: Settings;
  loadState: LoadState = 'none';
  /** gespeicherte Version war neuer: nicht zurückschreiben, bis der Spieler etwas ändert */
  private future = false;
  private pending = -1;
  /** wird nach jeder wirksamen Änderung mit dem Pfad aufgerufen ('*' = mehrere/alles) */
  onChange: (path: string) => void = () => {};

  constructor(private store: KeyValueStore | null, readonly env: SettingsEnv, private warn: (m: string) => void = () => {}) {
    this.s = defaultSettings(env);
  }

  load(): LoadState {
    const st = this.store;
    this.s = defaultSettings(this.env);
    if (!st) return (this.loadState = 'none');
    let text: string | null = null;
    try { text = st.getItem(S.key); } catch { return (this.loadState = 'none'); }
    if (text == null) {
      // Migration (11.2): alte Gleiter-Invertierung übernehmen, danach löschen
      let legacy: string | null = null;
      try { legacy = st.getItem(S.legacyInvertKey); } catch { /* ohne Speicher */ }
      if (legacy === '0' || legacy === '1') {
        this.s.controls.gliderInvert = legacy === '1';
        this.saveNow();
        try { st.removeItem(S.legacyInvertKey); } catch { /* egal */ }
        return (this.loadState = 'migrated');
      }
      return (this.loadState = 'none');
    }
    // Review R18: liegt der neue Stand vor, ist der alte Schlüssel bedeutungslos – aufräumen
    try { st.removeItem(S.legacyInvertKey); } catch { /* egal */ }
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { raw = undefined; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      this.warn('Driftholm: Einstellungen unlesbar – Standardwerte.');
      return (this.loadState = 'invalid');
    }
    const v = (raw as { v?: unknown }).v;
    this.s = hardenSettings(raw, this.env);
    if (typeof v === 'number' && v > S.version) { this.future = true; return (this.loadState = 'future'); }
    if (v !== S.version) this.warn('Driftholm: Einstellungen ohne gültige Version – gelesen, was bekannt ist.');
    return (this.loadState = 'loaded');
  }

  get<T = unknown>(path: string): T { return getPath(this.s, path) as T; }

  /** Wert setzen (wie im Menü): härten, Stufenlogik, speichern nach saveDelay. Rückgabe: hat sich etwas geändert? */
  set(path: string, value: unknown): boolean {
    const f = FIELDS[path];
    if (!f) return false;
    const v = hardenValue(f, value);
    if (v === undefined || getPath(this.s, path) === v) return false;
    setPath(this.s, path, v);
    if (path === 'graphics.quality') {
      const pre = resolvePreset(v as QualityLevel, this.env);
      if (pre) applyPreset(this.s, pre);
    } else if (path === 'graphics.scale' || path === 'graphics.shadow' || path === 'graphics.fx') {
      this.s.graphics.quality = 'custom';
    }
    this.touched();
    this.onChange(path);
    return true;
  }

  /** M6 Stufe 2: Feld belegen (Konfliktprüfung, Tauschen) – wirkt sofort, speichert nach saveDelay */
  rebind(dev: Device, action: Action, slot: number, code: string, swap = false): RebindResult {
    const r = rebind(this.s.controls, dev, action, slot, code, swap);
    if (r.ok) { this.touched(); this.onChange('controls.bindings'); }
    return r;
  }

  step(path: string, dir: number): boolean {
    // Grafikstil: die Zeile zeigt nur „Neu“/„Einfach“ – jeder Schritt wählt ausdrücklich den anderen wirksamen Stil
    if (path === 'graphics.style') return this.set(path, artStyleOf(this.s.graphics, this.env.artDefault) === 'neu' ? 'einfach' : 'neu');
    const f = FIELDS[path];
    return !!f && this.set(path, stepValue(f, getPath(this.s, path), dir));
  }

  /** Reiter (sound/controls/camera/graphics/comfort) oder alles zurücksetzen */
  reset(tab?: string) {
    const d = defaultSettings(this.env);
    const groups = tab ? TAB_GROUPS[tab] ?? [] : SETTINGS_GROUPS;
    const t = this.s as unknown as Record<string, unknown>, src = d as unknown as Record<string, unknown>;
    const fallback = this.s.graphics.styleFallback;
    for (const g of groups) t[g] = src[g];
    // Rückfall ist eine Gerätemessung, keine Wahl – Zurücksetzen behält ihn
    this.s.graphics.styleFallback = fallback;
    this.touched();
    this.onChange('*');
  }

  private touched() { this.future = false; this.pending = S.saveDelay; }

  /** Echtzeit-Schritt: speichert saveDelay s nach der letzten Änderung */
  update(realDt: number) {
    if (this.pending < 0) return;
    this.pending -= realDt;
    if (this.pending <= 0) this.saveNow();
  }
  /** Ausstehende Änderung sofort schreiben (Seite wird verlassen/versteckt) */
  flush() { if (this.pending >= 0) this.saveNow(); }
  get dirty() { return this.pending >= 0; }

  serialize(): string {
    let text = JSON.stringify(this.s);
    if (text.length > S.maxBytes) {
      this.warn('Driftholm: Einstellungen zu groß – Belegungen verworfen.');
      this.s.controls.keys = {}; this.s.controls.pad = {};
      text = JSON.stringify(this.s);
      // Review R10: Eingabe und Menü übernehmen den verworfenen Stand sofort (nicht erst nach dem Neuladen)
      this.onChange('controls.bindings');
    }
    return text;
  }

  saveNow(): boolean {
    this.pending = -1;
    if (!this.store || this.future) return false;
    try { this.store.setItem(S.key, this.serialize()); return true; } catch { return false; }
  }
}
