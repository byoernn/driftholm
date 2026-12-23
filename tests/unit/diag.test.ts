import { describe, expect, it } from 'vitest';
import { normalize } from 'truegames-core/diag';
import {
  APP_MAX_BYTES, APP_MAX_PER_SEC, APP_MAX_RECORDS, AppQueue, DIAG_KEY, DIAG_MAX_AGE, DIAG_MAX_STORE, DiagCore, appMessages, utf8Len, type KV,
} from '../../src/systems/diag';

/** Diagnosemodus (docs/specs/diagnose.md): Format, Schwärzung, Grenzen, Auto-Aus */

class Mem implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const mk = (t = { now: 1_800_000_000_000 }, storage: KV = new Mem()) => new DiagCore({ version: '1.0.0+abc1234', storage, now: () => t.now, lang: 'de' });
const attrs = (r: { attributes: { key: string; value: Record<string, unknown> }[] }) =>
  Object.fromEntries(r.attributes.map((a) => [a.key, Object.values(a.value)[0]]));

describe('Diagnose: Format (OTLP/HTTP JSON, Kap. 3)', () => {
  it('aus: log/metric tun nichts, kein Speicher', () => {
    const s = new Mem();
    const d = mk(undefined, s);
    expect(d.active).toBe(false);
    expect(d.log('ERROR', 'js.error', 'x')).toBe(false);
    expect(d.exportRequest()).toBeNull();
    expect(s.m.size).toBe(0);
  });

  it('ExportLogsServiceRequest mit Resource service.name, service.version, truegames.run; LogRecords nach 3.3', () => {
    const t = { now: 1_800_000_000_000 };
    const d = mk(t);
    const run = d.start('Mozilla/5.0 Test');
    expect(run).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/);
    d.metric('load.world', 1234, 'ms');
    d.log('WARN', 'console.warn', 'etwas');
    const req = d.exportRequest()!;
    expect(req.resourceLogs).toHaveLength(1);
    const res = attrs(req.resourceLogs[0].resource as never);
    expect(res['service.name']).toBe('driftholm');
    expect(res['service.version']).toBe('1.0.0+abc1234');
    expect(res['truegames.run']).toBe(run);
    expect(res['browser.language']).toBe('de');
    expect(res['truegames.core.version']).toBe('0.8.1');
    const sl = req.resourceLogs[0].scopeLogs[0];
    expect(sl.scope).toEqual({ name: 'truegames.diag', version: '1' });
    const [start, metric, warn] = sl.logRecords;
    expect(start.timeUnixNano).toBe(`${t.now}000000`);
    expect(typeof start.timeUnixNano).toBe('string');
    expect(attrs(start)['event.name']).toBe('diag.start');
    expect(attrs(start)['user_agent.original']).toBe('Mozilla/5.0 Test');
    expect(attrs(metric)).toMatchObject({ 'event.name': 'metric', 'truegames.metric.name': 'load.world', 'truegames.metric.value': '1234', 'truegames.metric.unit': 'ms' });
    expect([warn.severityNumber, warn.severityText]).toEqual([13, 'WARN']);
    // Der Collector des Kerns (normalize) nimmt die Datei unverändert an
    const n = normalize(JSON.parse(JSON.stringify(req)), { services: new Set(['driftholm']) });
    expect(n.ok).toBe(true);
    if (n.ok) { expect(n.run).toBe(run); expect(n.records).toHaveLength(3); expect(n.rejected).toBe(0); }
  });

  it('Severity-Nummern nach 3.3', () => {
    const d = mk();
    d.start();
    for (const l of ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'] as const) d.log(l, 'x', '');
    expect(d.records.slice(1).map((r) => r.severityNumber)).toEqual([5, 9, 13, 17, 21]);
  });
});

describe('Diagnose: Schwärzung (Kap. 4)', () => {
  it('URLs ohne Query/Fragment, Tokens weg, nur erlaubte Attribute, Längen begrenzt', () => {
    const d = mk();
    d.start();
    d.log('ERROR', 'js.error', 'fehlgeschlagen https://driftholm.example/assets/a.js?token=abc#x Bearer abc.def.ghi eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturePart1234', {
      'code.filepath': '/assets/index.js', 'code.lineno': 12, 'user.name': 'Anna', 'enduser.id': 'x', 'exception.stacktrace': 's'.repeat(10_000),
    });
    d.log('INFO', 'x', 'y'.repeat(5000));
    const [, err, long] = d.records;
    const body = err.body.stringValue;
    expect(body).not.toMatch(/token=|#x|eyJ/);
    expect(body).toContain('https://driftholm.example/assets/a.js');
    expect(body).toContain('Bearer [redacted]');
    const a = attrs(err);
    expect(Object.keys(a).sort()).toEqual(['code.filepath', 'code.lineno', 'event.name', 'exception.stacktrace']);
    expect(String(a['exception.stacktrace']).length).toBeLessThanOrEqual(4096);
    expect(long.body.stringValue.length).toBeLessThanOrEqual(2048);
  });
});

describe('Diagnose: Puffer und Auto-Aus (Kap. 5.2, 5.3)', () => {
  it('Lauf übersteht Neuladen (gleiches Format wie createDiag im Kern)', () => {
    const s = new Mem(); const t = { now: 1_800_000_000_000 };
    const a = mk(t, s);
    const run = a.start();
    a.log('INFO', 'game.mission', 'm1 warning w1');
    a.persist();
    const raw = JSON.parse(s.getItem(DIAG_KEY)!);
    expect(Object.keys(raw).sort()).toEqual(['app', 'records', 'run', 'sent', 'since']);
    const b = mk(t, s);
    expect(b.active).toBe(true);
    expect(b.run).toBe(run);
    expect(b.count).toBe(2);
  });

  it('nach 24 h aus: beim Laden und beim nächsten Eintrag; Speicher gelöscht', () => {
    const s = new Mem(); const t = { now: 1_800_000_000_000 };
    const a = mk(t, s);
    a.start(); a.persist();
    t.now += DIAG_MAX_AGE - 1000;
    expect(a.log('INFO', 'x', '')).toBe(true);
    expect(a.remaining()).toBe(1000);
    t.now += 1000;
    expect(a.expired()).toBe(true);
    expect(mk(t, s).active).toBe(false);
    expect(s.getItem(DIAG_KEY)).toBeNull();
    const c = mk({ now: 1 }, s); c.start(); c.persist();
    const tt = { now: 1 + DIAG_MAX_AGE };
    const d = mk(tt, s);
    expect(d.active).toBe(false);
    expect(s.getItem(DIAG_KEY)).toBeNull();
  });

  it('Beenden löscht die Einträge in diesem Browser', () => {
    const s = new Mem();
    const a = mk(undefined, s);
    a.start(); a.persist();
    expect(s.getItem(DIAG_KEY)).not.toBeNull();
    a.stop();
    expect(a.active).toBe(false);
    expect(s.getItem(DIAG_KEY)).toBeNull();
  });

  it('Ringpuffer ≤ 400 KB, älteste Einträge fallen zuerst weg', () => {
    const s = new Mem();
    const a = mk(undefined, s);
    a.start();
    for (let i = 0; i < 400; i++) a.log('INFO', 'x', `${i} ` + 'ä'.repeat(1000));
    a.persist();
    const raw = s.getItem(DIAG_KEY)!;
    expect(utf8Len(raw)).toBeLessThanOrEqual(DIAG_MAX_STORE);
    expect(a.count).toBeLessThan(401);
    expect(a.records[a.count - 1].body.stringValue.startsWith('399 ')).toBe(true);
  });
});

describe('Diagnose: App-Weg (Kap. 7, window.TrueGames)', () => {
  it('Nachrichten ≤ 64 KB und ≤ 200 Einträge, gültiges JSON { type: "diag", records }', () => {
    const d = mk();
    d.start();
    for (let i = 0; i < 450; i++) d.log('INFO', 'x', `${i}`);
    for (let i = 0; i < 60; i++) d.log('WARN', 'x', 'ü'.repeat(2000));
    const msgs = d.takeAppMessages();
    let total = 0;
    for (const m of msgs) {
      expect(utf8Len(m)).toBeLessThanOrEqual(APP_MAX_BYTES);
      const j = JSON.parse(m);
      expect(j.type).toBe('diag');
      expect(j.records.length).toBeLessThanOrEqual(APP_MAX_RECORDS);
      total += j.records.length;
    }
    expect(total).toBe(d.count);
    expect(msgs.length).toBeGreaterThan(3);
    // danach nur noch neue Einträge
    expect(d.takeAppMessages()).toEqual([]);
    d.log('INFO', 'y', '');
    expect(JSON.parse(d.takeAppMessages()[0]).records).toHaveLength(1);
    // „Datei speichern“ in App v1: alle
    expect(appMessages(d.records).length).toBe(d.takeAppMessages(true).length);
  });

  it('höchstens 10 Nachrichten je Sekunde', () => {
    const sent: number[] = [];
    let now = 0;
    const q = new AppQueue(() => sent.push(now));
    q.push(Array.from({ length: 25 }, (_, i) => String(i)));
    let wait = q.pump(now);
    expect(sent).toHaveLength(APP_MAX_PER_SEC);
    expect(wait).toBe(1000);
    now += 500; wait = q.pump(now);
    expect(sent).toHaveLength(10);
    expect(wait).toBe(500);
    now += 500; wait = q.pump(now);
    expect(sent).toHaveLength(20);
    now += 1000; wait = q.pump(now);
    expect(sent).toHaveLength(25);
    expect(wait).toBe(-1);
    for (let i = 0; i < sent.length; i++) expect(sent.filter((t) => t > sent[i] - 1000 && t <= sent[i]).length).toBeLessThanOrEqual(10);
  });
});
