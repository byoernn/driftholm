import { DIAG_LIMITS, isRun, makeRecord, makeRequest, newRun, type ExportLogsServiceRequest, type LogRecord } from 'truegames-core/diag';

/**
 * Diagnosemodus, DOM-frei (docs/specs/diagnose.md; Standard: truegames-core docs/diagnose.md, Kern v0.8.1).
 * Format, Schwärzung und erlaubte Attribute kommen unverändert aus truegames-core/diag (makeRecord/makeRequest/redact).
 * Hier nur: Lauf-Zustand, Ringpuffer in localStorage, Auto-Aus nach 24 h, Teilen für die App und Takt (≤ 10 Nachrichten/s).
 * Kein Versand an einen Server (Entscheidung des Product Owners).
 */

import { CORE_VERSION } from 'truegames-core/shared';
import { DIAG_KEY } from './diagKey';

/** Schlüssel in localStorage (Kap. 5.3; gleiches Format wie createDiag im Kern: { run, since, records, sent, app }) */
export { DIAG_KEY };
/** Feste Grenzen des Standards (Kap. 5.2, 5.3, 7) */
export const DIAG_MAX_STORE = 400 * 1024;
export const DIAG_MAX_AGE = 24 * 3600 * 1000;
export const APP_MAX_BYTES = DIAG_LIMITS.bytes;
export const APP_MAX_RECORDS = DIAG_LIMITS.records;
export const APP_MAX_PER_SEC = 10;
export const DIAG_SERVICE = 'driftholm';

export type DiagLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';
export type DiagAttrs = Record<string, string | number | boolean | undefined | null>;

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

interface RunState { run: string; since: number; records: LogRecord[]; sent: number; app: number }

/** Bytes eines Strings in UTF-8 (ohne TextEncoder-Allokation) */
export function utf8Len(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; } else n += 3;
  }
  return n;
}

const WRAP = utf8Len(JSON.stringify({ type: 'diag', records: [] }));

/**
 * Teilt Einträge in Nachrichten an die App: je Nachricht höchstens 200 Einträge und 64 KB (UTF-8, samt Hülle).
 * Ein Eintrag ist nach der Schwärzung immer kleiner als 64 KB (Text 2 KB, Stack 4 KB, sonst 256 Zeichen je Attribut).
 */
export function appMessages(records: readonly LogRecord[]): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let size = WRAP;
  const flush = () => { if (cur.length) out.push(`{"type":"diag","records":[${cur.join(',')}]}`); cur = []; size = WRAP; };
  for (const r of records) {
    const j = JSON.stringify(r);
    const len = utf8Len(j);
    if (cur.length && (cur.length >= APP_MAX_RECORDS || size + 1 + len > APP_MAX_BYTES)) flush();
    size += len + (cur.length ? 1 : 0);
    cur.push(j);
  }
  flush();
  return out;
}

/** Gleitendes Fenster: höchstens max Nachrichten je windowMs. Warteschlange, die der Aufrufer per pump() leert. */
export class AppQueue {
  private queue: string[] = [];
  private sentAt: number[] = [];
  constructor(private post: (msg: string) => void, private max = APP_MAX_PER_SEC, private windowMs = 1000) {}
  get pending() { return this.queue.length; }
  push(msgs: readonly string[]) { for (const m of msgs) this.queue.push(m); }
  clear() { this.queue.length = 0; }
  /** sendet, soweit das Fenster erlaubt; Rückgabe: ms bis zum nächsten möglichen Versand oder -1 (leer) */
  pump(now: number): number {
    while (this.sentAt.length && now - this.sentAt[0] >= this.windowMs) this.sentAt.shift();
    while (this.queue.length && this.sentAt.length < this.max) {
      const m = this.queue.shift()!;
      this.sentAt.push(now);
      try { this.post(m); } catch { /* App weg: verwerfen */ }
    }
    if (!this.queue.length) return -1;
    return Math.max(1, this.windowMs - (now - this.sentAt[0]));
  }
}

export interface DiagCoreOpts {
  version: string;
  storage: KV | null;
  now?: () => number;
  lang?: string;
  service?: string;
}

/** Lauf-Zustand und Puffer. Ohne laufende Diagnose tun log()/metric() nichts. */
export class DiagCore {
  readonly service: string;
  private st: RunState | null = null;
  private now: () => number;
  /** ungespeicherte Änderungen */
  dirty = false;

  constructor(private o: DiagCoreOpts) {
    this.service = o.service ?? DIAG_SERVICE;
    this.now = o.now ?? (() => Date.now());
    this.st = this.load();
    if (this.st && this.expired()) { this.st = null; this.persist(); }
  }

  get active() { return this.st !== null; }
  get run() { return this.st?.run ?? null; }
  get since() { return this.st?.since ?? 0; }
  get count() { return this.st?.records.length ?? 0; }
  get records(): readonly LogRecord[] { return this.st?.records ?? []; }
  /** verbleibende Zeit bis zum Auto-Aus (ms) */
  remaining() { return this.st ? Math.max(0, this.st.since + DIAG_MAX_AGE - this.now()) : 0; }
  expired() { return !!this.st && this.now() - this.st.since >= DIAG_MAX_AGE; }

  private load(): RunState | null {
    try {
      const v = JSON.parse(this.o.storage?.getItem(DIAG_KEY) || 'null') as Partial<RunState> | null;
      if (v && isRun(v.run) && typeof v.since === 'number' && Array.isArray(v.records)) {
        const n = v.records.length;
        const clamp = (x: unknown) => Math.max(0, Math.min(n, typeof x === 'number' && Number.isFinite(x) ? Math.floor(x) : 0));
        return { run: v.run, since: v.since, records: v.records as LogRecord[], sent: clamp(v.sent), app: clamp(v.app) };
      }
    } catch { /* kaputt: neu */ }
    return null;
  }

  /** Speichern; Ringpuffer ≤ 400 KB, älteste Einträge fallen zuerst weg */
  persist() {
    this.dirty = false;
    const s = this.o.storage;
    if (!this.st) { try { s?.removeItem(DIAG_KEY); } catch { /* egal */ } return; }
    const st = this.st;
    let text = JSON.stringify(st);
    while (utf8Len(text) > DIAG_MAX_STORE && st.records.length > 1) {
      const drop = Math.max(1, Math.floor(st.records.length / 10));
      st.records.splice(0, drop);
      st.sent = Math.max(0, st.sent - drop); st.app = Math.max(0, st.app - drop);
      text = JSON.stringify(st);
    }
    try { s?.setItem(DIAG_KEY, text); } catch { /* voll: Puffer bleibt im Speicher */ }
  }

  start(userAgent?: string): string {
    if (this.st) return this.st.run;
    this.st = { run: newRun(), since: this.now(), records: [], sent: 0, app: 0 };
    this.log('INFO', 'diag.start', `${this.service} ${this.o.version}`, { 'user_agent.original': userAgent?.slice(0, 256) });
    this.persist();
    return this.st.run;
  }

  /** Ausschalten: Puffer in diesem Browser löschen */
  stop() {
    this.st = null;
    this.persist();
  }

  /** Eintrag anhängen (schon geschwärzt). false = nicht aktiv bzw. gerade abgelaufen (dann ausgeschaltet). */
  log(level: DiagLevel, event: string, body?: string, attrs?: DiagAttrs): boolean {
    if (!this.st) return false;
    if (this.expired()) { this.stop(); return false; }
    this.st.records.push(makeRecord(level, event, body ?? '', attrs ?? {}, this.now()));
    this.dirty = true;
    return true;
  }

  metric(name: string, value: number, unit: string) {
    return this.log('INFO', 'metric', '', { 'truegames.metric.name': name, 'truegames.metric.value': value, 'truegames.metric.unit': unit });
  }

  resource(): Record<string, string> {
    const r: Record<string, string> = {
      'service.name': this.service, 'service.version': this.o.version, 'truegames.run': this.st?.run ?? '', 'truegames.core.version': CORE_VERSION,
    };
    if (this.o.lang) r['browser.language'] = this.o.lang.slice(0, 8);
    return r;
  }

  /** ExportLogsServiceRequest mit allen Einträgen des Laufs (Kap. 7) */
  exportRequest(): ExportLogsServiceRequest | null {
    return this.st ? makeRequest(this.resource(), this.st.records.slice()) : null;
  }
  fileName() { return `truegames-diag-${this.service}-${this.st?.run ?? 'aus'}.json`; }

  /** Nachrichten an die App: neue Einträge seit dem letzten Mal (all = alle des Laufs, für „Datei speichern“ in App v1) */
  takeAppMessages(all = false): string[] {
    const st = this.st;
    if (!st) return [];
    const from = all ? 0 : st.app;
    if (from >= st.records.length) return [];
    st.app = st.records.length;
    this.dirty = true;
    return appMessages(st.records.slice(from));
  }
}
