import { DIAG_LIMITS, isRun, makeRecord, makeRequest, newRun, type ExportLogsServiceRequest, type LogRecord } from 'truegames-core/diag';

/**
 * Diagnosemodus, DOM-frei (docs/specs/diagnose.md; Standard: truegames-core docs/diagnose.md, Kern v0.14.2).
 * Format, Schwärzung und erlaubte Attribute kommen unverändert aus truegames-core/diag (makeRecord/makeRequest/redact).
 * Hier nur: Lauf-Zustand, Ringpuffer in localStorage, Auto-Aus nach 24 h, Teilen für die App und Takt (≤ 10 Nachrichten/s),
 * Versand an /api/v1/diag (Teilen in Sendungen, Wiederholen, Abbruch; DiagSender).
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
/** Versand (Kap. 5.3, 6.1): eigene Origin; je Sendung ≤ 64 KB (UTF-8, ganze Anfrage) und ≤ 200 Einträge */
export const SEND_PATH = '/api/v1/diag';
export const SEND_MAX_BYTES = DIAG_LIMITS.bytes;
export const SEND_MAX_RECORDS = DIAG_LIMITS.records;
/** Höchstens so viele Sendungen je Stunde und Seite: Der Collector nimmt 60 Anfragen je Stunde und IP-Hash an (Kap. 6.2) */
export const SEND_PER_HOUR = 50;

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

/**
 * Gleitendes Fenster: höchstens max Nachrichten je windowMs (Echtzeit). Warteschlange, die der Aufrufer per pump() leert.
 * clock (Echtzeit-Uhr, z. B. performance.now): jede Nachricht wird mit dem Zeitpunkt NACH ihrer Übergabe vermerkt – unter Last
 * dauert die Übergabe einer Reihe spürbar, und ein Vermerk mit dem Zeitpunkt vor der Reihe ließe die nächste Reihe zu früh zu.
 */
export class AppQueue {
  private queue: string[] = [];
  private sentAt: number[] = [];
  constructor(private post: (msg: string) => void, private max = APP_MAX_PER_SEC, private windowMs = 1000, private clock?: () => number) {}
  get pending() { return this.queue.length; }
  push(msgs: readonly string[]) { for (const m of msgs) this.queue.push(m); }
  clear() { this.queue.length = 0; }
  /** sendet, soweit das Fenster erlaubt; Rückgabe: ms bis zum nächsten möglichen Versand oder -1 (leer) */
  pump(now: number): number {
    const at = () => (this.clock ? Math.max(now, this.clock()) : now);
    while (this.sentAt.length && now - this.sentAt[0] >= this.windowMs) this.sentAt.shift();
    while (this.queue.length && this.sentAt.length < this.max) {
      const m = this.queue.shift()!;
      try { this.post(m); } catch { /* App weg: verwerfen */ }
      this.sentAt.push(at());
    }
    if (!this.queue.length) return -1;
    return Math.max(1, Math.ceil(this.windowMs - (at() - this.sentAt[0])));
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
  /** Zahl der vom Ringpuffer verworfenen Einträge seit dem Laden (für Sendungen, die währenddessen unterwegs sind) */
  dropped = 0;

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
      this.dropped += drop;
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
  /** noch nicht an den Server gesendete Einträge */
  get unsent() { return this.st ? this.st.records.length - this.st.sent : 0; }

  /**
   * Nächste Sendung ab dem ersten ungesendeten Eintrag: ExportLogsServiceRequest mit höchstens 200 Einträgen und höchstens
   * 64 KB (UTF-8, ganze Anfrage samt Resource). null = nichts zu senden.
   */
  nextBatch(): { body: string; count: number } | null {
    const st = this.st;
    if (!st || st.sent >= st.records.length) return null;
    const res = this.resource();
    let size = utf8Len(JSON.stringify(makeRequest(res, [])));
    const take: LogRecord[] = [];
    for (let i = st.sent; i < st.records.length && take.length < SEND_MAX_RECORDS; i++) {
      const len = utf8Len(JSON.stringify(st.records[i])) + (take.length ? 1 : 0);
      if (size + len > SEND_MAX_BYTES) break;
      size += len;
      take.push(st.records[i]);
    }
    if (!take.length) { st.sent++; this.dirty = true; return this.nextBatch(); } // kann nach der Schwärzung nicht vorkommen
    return { body: JSON.stringify(makeRequest(res, take)), count: take.length };
  }
  /** Index des ersten ungesendeten Eintrags */
  get sent() { return this.st?.sent ?? 0; }
  /** Einträge bis (ohne) Index n gelten als gesendet */
  setSent(n: number) {
    if (!this.st) return;
    this.st.sent = Math.max(this.st.sent, Math.min(this.st.records.length, n));
    this.dirty = true;
  }
  /** count weitere Einträge gelten als gesendet */
  ackSent(count: number) { this.setSent(this.sent + count); }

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

/** Sendet eine Anfrage an SEND_PATH; Rückgabe: HTTP-Status. Wirft bei Netzfehlern. */
export type DiagPost = (body: string, keepalive: boolean) => Promise<number>;

export interface DiagSenderOpts {
  /** erste Wartezeit nach Netz- oder Serverfehler (ms), verdoppelt sich bis retryMax */
  retryBase: number;
  retryMax: number;
  /** Wartezeit nach 429 (Begrenzung des Collectors) (ms) */
  limitWait: number;
  perHour?: number;
}

/**
 * Versand an den eigenen Worker (Kap. 5.3): Sendungen nacheinander, nur neue Einträge; der Puffer bleibt für die Datei erhalten.
 * - 2xx: Einträge gelten als gesendet.
 * - 0 (Netzfehler), 5xx: später erneut (Wartezeit verdoppelt sich), Einträge bleiben ungesendet.
 * - 429: nach limitWait erneut.
 * - andere 4xx (404 diag_disabled, 400 bad_service/invalid, 405, 413, 415): Versand für diese Seite aus (state 'off');
 *   Datei und App gehen weiter.
 * - höchstens perHour Sendungen je Stunde (gleitendes Fenster).
 */
export class DiagSender {
  state: 'on' | 'off' = 'on';
  /** letzter HTTP-Status (0 = Netzfehler, -1 = noch keiner) */
  lastStatus = -1;
  private busy = false;
  private until = 0;
  private fails = 0;
  private sentAt: number[] = [];

  constructor(private core: DiagCore, private post: DiagPost, private o: DiagSenderOpts, private now: () => number = () => Date.now()) {}

  get sending() { return this.busy; }
  /** neuer Lauf: Versand wieder an */
  reset() { this.state = 'on'; this.until = 0; this.fails = 0; this.lastStatus = -1; }

  private ready(now: number): boolean {
    if (this.state !== 'on' || !this.core.active || now < this.until) return false;
    const hour = 3600_000;
    while (this.sentAt.length && now - this.sentAt[0] >= hour) this.sentAt.shift();
    return this.sentAt.length < (this.o.perHour ?? SEND_PER_HOUR);
  }

  /** Alle ungesendeten Einträge senden, soweit erlaubt. Rückgabe: Zahl der angenommenen Einträge. */
  async flush(): Promise<number> {
    if (this.busy) return 0;
    this.busy = true;
    let n = 0;
    try {
      while (this.ready(this.now())) {
        const b = this.core.nextBatch();
        if (!b) break;
        const run = this.core.run;
        const start = this.core.sent, dropped = this.core.dropped;
        this.sentAt.push(this.now());
        let status: number;
        try { status = await this.post(b.body, false); } catch { status = 0; }
        if (this.core.run !== run) break; // während der Sendung beendet oder neu gestartet
        if (!this.result(status)) break;
        // Hat der Ringpuffer währenddessen Einträge vorn verworfen, haben sich die Indizes um diese verschoben
        this.core.setSent(start + b.count - (this.core.dropped - dropped));
        n += b.count;
      }
    } finally { this.busy = false; }
    return n;
  }

  /**
   * Beim Verlassen der Seite (pagehide): eine Sendung mit keepalive, ohne auf die Antwort zu warten. Die Einträge gelten sofort
   * als gesendet (sonst kämen sie beim nächsten Aufruf doppelt). Läuft gerade eine Sendung, bleibt es bei ihr.
   */
  leave(): number {
    if (this.busy || !this.ready(this.now())) return 0;
    const b = this.core.nextBatch();
    if (!b) return 0;
    this.sentAt.push(this.now());
    try { void this.post(b.body, true).catch(() => { /* Seite ist weg */ }); } catch { return 0; }
    this.core.ackSent(b.count);
    return b.count;
  }

  /** true = angenommen */
  private result(status: number): boolean {
    this.lastStatus = status;
    if (status >= 200 && status < 300) { this.fails = 0; this.until = 0; return true; }
    const now = this.now();
    if (status === 429) this.until = now + this.o.limitWait;
    else if (status === 0 || status >= 500) {
      this.fails++;
      this.until = now + Math.min(this.o.retryMax, this.o.retryBase * 2 ** (this.fails - 1));
    } else this.state = 'off';
    return false;
  }
}
