import { describe, expect, it } from 'vitest';
import { normalize } from 'truegames-core/diag';
import {
  APP_MAX_BYTES, APP_MAX_PER_SEC, APP_MAX_RECORDS, AppQueue, DIAG_KEY, DIAG_MAX_AGE, DIAG_MAX_STORE, DiagCore, DiagSender, SEND_MAX_BYTES,
  SEND_MAX_RECORDS, SEND_PER_HOUR, appMessages, utf8Len, type KV,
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
    expect(res['truegames.core.version']).toBe('0.14.2');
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

  it('Fenster nach Echtzeit der Übergabe: langsame Übergabe unter Last lässt die nächste Reihe nicht zu früh zu', () => {
    const sent: number[] = [];
    let clock = 0;
    // unter Last stockt die erste Übergabe 600 ms (z. B. Speicherbereinigung), danach je 5 ms; der Test vermerkt den Zeitpunkt
    // beim Eintritt wie window.TrueGames im E2E-Test D5 (mit dem Vermerk vor der Reihe kämen hier 19 Nachrichten in eine Sekunde)
    const q = new AppQueue(() => { sent.push(clock); clock += sent.length === 1 ? 600 : 5; }, APP_MAX_PER_SEC, 1000, () => clock);
    q.push(Array.from({ length: 40 }, (_, i) => String(i)));
    // zusätzlich direkte pump()-Aufrufe zwischendurch (neue Einträge, „Datei speichern“) – nicht nur über den Wecker
    for (let k = 0; k < 400 && q.pending; k++) { q.pump(clock); clock += 50; }
    expect(sent).toHaveLength(40);
    for (let i = 0; i < sent.length; i++) expect(sent.filter((t) => t > sent[i] - 1000 && t <= sent[i]).length).toBeLessThanOrEqual(10);
  });
});

/** Versand an /api/v1/diag (Kap. 5.3): Sendungen, Grenzen, Wiederholen, Abbruch */
describe('Diagnose: Versand (DiagSender)', () => {
  const OPTS = { retryBase: 10_000, retryMax: 300_000, limitWait: 600_000 };
  type Call = { body: string; keepalive: boolean };
  function setup(statuses: (number | 'throw')[] = [], t = { now: 1_800_000_000_000 }, storage: KV = new Mem()) {
    const core = mk(t, storage);
    const calls: Call[] = [];
    const queue = [...statuses];
    const sender = new DiagSender(core, async (body, keepalive) => {
      calls.push({ body, keepalive });
      const s = queue.length ? queue.shift()! : 200;
      if (s === 'throw') throw new TypeError('Failed to fetch');
      return s;
    }, OPTS, () => t.now);
    return { core, calls, sender, t, storage };
  }
  const recs = (c: Call) => JSON.parse(c.body).resourceLogs[0].scopeLogs[0].logRecords as { body: { stringValue: string } }[];

  it('aus: keine Sendung, kein Aufruf', async () => {
    const { sender, calls, core } = setup();
    expect(core.nextBatch()).toBeNull();
    expect(await sender.flush()).toBe(0);
    expect(sender.leave()).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it('Sendung = ExportLogsServiceRequest, den der Collector-Prüfer des Kerns annimmt; danach nur neue Einträge', async () => {
    const { sender, calls, core } = setup();
    core.start('UA');
    core.log('WARN', 'console.warn', 'eins');
    expect(await sender.flush()).toBe(2);
    expect(calls).toHaveLength(1);
    expect(calls[0].keepalive).toBe(false);
    const req = JSON.parse(calls[0].body);
    const n = normalize(req, { services: new Set(['driftholm']), service: 'driftholm' });
    expect(n.ok).toBe(true);
    if (n.ok) { expect(n.run).toBe(core.run); expect(n.records.map((r) => r.event)).toEqual(['diag.start', 'console.warn']); }
    expect(core.unsent).toBe(0);
    // nichts Neues → keine Sendung
    expect(await sender.flush()).toBe(0);
    expect(calls).toHaveLength(1);
    core.log('INFO', 'game.mission', 'm1 waveEnd w1');
    expect(await sender.flush()).toBe(1);
    expect(recs(calls[1]).map((r) => r.body.stringValue)).toEqual(['m1 waveEnd w1']);
    // Puffer bleibt für die Datei vollständig
    expect(core.exportRequest()!.resourceLogs[0].scopeLogs[0].logRecords).toHaveLength(3);
  });

  it('Grenzen: je Sendung ≤ 200 Einträge und ≤ 64 KB (ganze Anfrage, UTF-8); alle Einträge kommen genau einmal an', async () => {
    const { sender, calls, core } = setup();
    core.start();
    for (let i = 0; i < 450; i++) core.log('INFO', 'metric', `k${i}`);
    for (let i = 0; i < 60; i++) core.log('WARN', 'console.warn', `g${i} ` + 'äö '.repeat(600));
    expect(await sender.flush()).toBe(511);
    let seen: string[] = [];
    for (const c of calls) {
      expect(utf8Len(c.body)).toBeLessThanOrEqual(SEND_MAX_BYTES);
      expect(c.body.length).toBeLessThanOrEqual(64 * 1024);
      const r = recs(c);
      expect(r.length).toBeGreaterThan(0);
      expect(r.length).toBeLessThanOrEqual(SEND_MAX_RECORDS);
      seen = seen.concat(r.map((x) => x.body.stringValue));
    }
    expect(calls.length).toBeGreaterThanOrEqual(4);
    expect(seen).toHaveLength(511);
    expect(new Set(seen).size).toBe(511);
  });

  it('Netzfehler und 5xx: Einträge bleiben ungesendet, Wartezeit verdoppelt sich (10 s, 20 s, …), danach weiter', async () => {
    const { sender, calls, core, t } = setup(['throw', 503, 500]);
    core.start();
    expect(await sender.flush()).toBe(0);
    expect(sender.lastStatus).toBe(0);
    expect(core.unsent).toBe(1);
    t.now += 9_000;
    expect(await sender.flush()).toBe(0);
    expect(calls).toHaveLength(1); // wartet noch
    t.now += 1_000;
    expect(await sender.flush()).toBe(0); // 503
    t.now += 19_000;
    expect(await sender.flush()).toBe(0);
    expect(calls).toHaveLength(2);
    t.now += 1_000;
    expect(await sender.flush()).toBe(0); // 500
    t.now += 40_000;
    expect(await sender.flush()).toBe(1); // 200
    expect(sender.state).toBe('on');
    expect(core.unsent).toBe(0);
  });

  it('Wartezeit nach Fehlern höchstens retryMax', async () => {
    const { sender, calls, core, t } = setup(Array(12).fill(503));
    core.start();
    for (let i = 0; i < 12; i++) { await sender.flush(); t.now += OPTS.retryMax; }
    expect(calls).toHaveLength(12);
  });

  it('429: nach limitWait erneut', async () => {
    const { sender, calls, core, t } = setup([429]);
    core.start();
    await sender.flush();
    t.now += OPTS.limitWait - 1;
    await sender.flush();
    expect(calls).toHaveLength(1);
    t.now += 1;
    expect(await sender.flush()).toBe(1);
  });

  it('404 diag_disabled, 400 bad_service, 413, 415: Versand für diese Seite aus; neuer Lauf versucht es wieder', async () => {
    for (const status of [404, 400, 413, 415]) {
      const { sender, calls, core, t } = setup([status]);
      core.start();
      await sender.flush();
      expect(sender.state).toBe('off');
      core.log('ERROR', 'js.error', 'x');
      t.now += 3600_000;
      expect(await sender.flush()).toBe(0);
      expect(sender.leave()).toBe(0);
      expect(calls).toHaveLength(1);
      expect(core.unsent).toBe(2); // bleibt für Datei/App
      core.stop(); core.start(); sender.reset();
      expect(await sender.flush()).toBe(1);
    }
  });

  it(`höchstens ${SEND_PER_HOUR} Sendungen je Stunde (Collector: 60 je Stunde und IP)`, async () => {
    const { sender, calls, core, t } = setup();
    core.start();
    for (let i = 0; i < 80; i++) { core.log('INFO', 'metric', `m${i}`); await sender.flush(); t.now += 10_000; }
    expect(calls).toHaveLength(SEND_PER_HOUR);
    t.now += 3600_000;
    await sender.flush();
    expect(calls).toHaveLength(SEND_PER_HOUR + 1);
    expect(core.unsent).toBe(0);
  });

  it('Verlassen der Seite: eine Sendung mit keepalive, gilt sofort als gesendet; nicht während einer laufenden Sendung', async () => {
    const { sender, calls, core } = setup();
    core.start();
    expect(sender.leave()).toBe(1);
    expect(calls).toEqual([expect.objectContaining({ keepalive: true })]);
    expect(core.unsent).toBe(0);
    core.log('INFO', 'x', 'a');
    const p = sender.flush();
    core.log('INFO', 'x', 'b');
    expect(sender.leave()).toBe(0);
    await p;
    // flush sendet a und danach b (ohne keepalive); leave hat nichts gesendet
    expect(calls.map((c) => c.keepalive)).toEqual([true, false, false]);
    expect(core.unsent).toBe(0);
  });

  it('Beenden während einer Sendung: kein Fehler, neuer Lauf beginnt bei 0', async () => {
    const { sender, core } = setup();
    core.start();
    const p = sender.flush();
    core.stop();
    expect(await p).toBe(0);
    core.start();
    expect(core.unsent).toBe(1);
  });

  it('Stand übersteht Neuladen: gesendete Einträge werden nicht erneut gesendet', async () => {
    const t = { now: 1_800_000_000_000 };
    const storage = new Mem();
    const a = setup([], t, storage);
    a.core.start();
    await a.sender.flush();
    a.core.persist();
    const b = setup([], t, storage);
    b.core.log('INFO', 'diag.resume', '');
    expect(await b.sender.flush()).toBe(1);
    expect(recs(b.calls[0]).length).toBe(1);
  });

  it('Ringpuffer verwirft während einer Sendung vorn Einträge: kein neuer Eintrag geht verloren', async () => {
    const storage = new Mem();
    const t = { now: 1_800_000_000_000 };
    const core = mk(t, storage);
    let release: (v: number) => void = () => {};
    const bodies: string[] = [];
    // erste Sendung hält an, bis release() kommt; alle weiteren gehen sofort durch
    const sender = new DiagSender(core, (body) => {
      bodies.push(body);
      return bodies.length === 1 ? new Promise<number>((r) => { release = r; }) : Promise.resolve(200);
    }, OPTS, () => t.now);
    core.start();
    for (let i = 0; i < 300; i++) core.log('WARN', 'w', `a${i} ` + 'xy '.repeat(400));
    const p = sender.flush();
    // während die erste Sendung unterwegs ist: viele neue Einträge, Ringpuffer verwirft vorn
    for (let i = 0; i < 100; i++) core.log('WARN', 'w', `b${i} ` + 'xy '.repeat(400));
    core.persist();
    expect(core.dropped).toBeGreaterThan(0);
    const firstCount = recs({ body: bodies[0], keepalive: false }).length;
    release(200);
    await new Promise((r) => setTimeout(r, 0));
    // zweite Sendung beginnt beim ersten Eintrag nach der ersten Sendung, der noch im Puffer ist (Index 0 = diag.start, 1… = a0…)
    const next = Math.max(firstCount, core.dropped);
    const second = recs({ body: bodies[1], keepalive: false });
    expect(second[0].body.stringValue.split(' ')[0]).toBe(next <= 300 ? `a${next - 1}` : `b${next - 301}`);
    expect(core.records[0].body.stringValue.split(' ')[0]).toBe(second[0].body.stringValue.split(' ')[0]);
    await p;
    expect(core.unsent).toBe(0);
  });
});
