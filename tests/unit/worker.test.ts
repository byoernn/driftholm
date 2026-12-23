import { describe, expect, it, vi } from 'vitest';
import worker, { DIAG_PATH, type Env } from '../../worker/index';

/** Worker-Einstieg (docs/specs/diagnose.md, Abschnitt Worker): Assets durchreichen, /api/v1/diag → handleDiag → Binding DIAG */

const ORIGIN = 'https://driftholm.example';
const body = JSON.stringify({ resourceLogs: [] });
const post = (path = DIAG_PATH, init: RequestInit = {}) =>
  new Request(ORIGIN + path, { method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' }, body, ...init });

function mkEnv(over: Partial<Env> = {}) {
  const assets = vi.fn(async (r: Request) => new Response(`asset ${new URL(r.url).pathname}`, { status: 200 }));
  const ingest = vi.fn(async () => ({ status: 200, body: { run: 'DG7K3MQ9XF', accepted: 3, rejected: 0 } }));
  const env: Env = { ASSETS: { fetch: assets }, DIAG: { ingest }, TG_SALT: 'x'.repeat(40), ...over };
  return { env, assets, ingest };
}

describe('Worker: Routing', () => {
  it('alles außer /api/* geht unverändert an die Static Assets', async () => {
    const { env, assets, ingest } = mkEnv();
    for (const p of ['/', '/index.html', '/assets/index-abc.js', '/irgendwas', '/apix', '/api']) {
      const req = new Request(ORIGIN + p);
      const res = await worker.fetch(req, env);
      expect(await res.text()).toBe(`asset ${p}`);
      expect(assets).toHaveBeenLastCalledWith(req);
    }
    expect(ingest).not.toHaveBeenCalled();
  });

  it('unbekannte /api/*-Pfade: 404 JSON, nicht die SPA-Seite', async () => {
    const { env, assets } = mkEnv();
    for (const p of ['/api/v1/games', '/api/v1/diag/x', '/api/v2/diag']) {
      const res = await worker.fetch(new Request(ORIGIN + p), env);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    expect(assets).not.toHaveBeenCalled();
  });

  it('POST /api/v1/diag → handleDiag → DIAG.ingest mit service driftholm und IP-Hash (nie die IP selbst)', async () => {
    const { env, ingest, assets } = mkEnv();
    const res = await worker.fetch(post(), env);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ run: 'DG7K3MQ9XF', accepted: 3, rejected: 0 });
    expect(ingest).toHaveBeenCalledTimes(1);
    const [payload, opts] = ingest.mock.calls[0] as unknown as [unknown, { service: string; ipKey: string }];
    expect(payload).toEqual({ resourceLogs: [] });
    expect(opts.service).toBe('driftholm');
    expect(opts.ipKey).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(opts)).not.toContain('203.0.113.7');
    expect(assets).not.toHaveBeenCalled();
  });

  it('IP-Hash hängt vom Secret TG_SALT ab', async () => {
    const a = mkEnv({ TG_SALT: 'a'.repeat(40) });
    const b = mkEnv({ TG_SALT: 'b'.repeat(40) });
    await worker.fetch(post(), a.env);
    await worker.fetch(post(), b.env);
    const key = (m: typeof a.ingest) => (m.mock.calls[0] as unknown as [unknown, { ipKey: string }])[1].ipKey;
    expect(key(a.ingest)).not.toBe(key(b.ingest));
  });

  it('Antwort des Collectors wird durchgereicht (429, 400 bad_service)', async () => {
    for (const [status, err] of [[429, 'rate_limited'], [400, 'bad_service']] as const) {
      const { env } = mkEnv({ DIAG: { ingest: async () => ({ status, body: { error: err } }) } });
      const res = await worker.fetch(post(), env);
      expect(res.status).toBe(status);
      expect(await res.json()).toEqual({ error: err });
    }
  });

  it('Prüfung des Kerns: falscher Typ 415, zu groß 413, kein JSON 400, GET 405 – ohne Aufruf des Bindings', async () => {
    const { env, ingest } = mkEnv();
    expect((await worker.fetch(post(DIAG_PATH, { headers: { 'content-type': 'text/plain' } }), env)).status).toBe(415);
    expect((await worker.fetch(post(DIAG_PATH, { body: 'x'.repeat(64 * 1024 + 1) }), env)).status).toBe(413);
    expect((await worker.fetch(post(DIAG_PATH, { body: '{kaputt' }), env)).status).toBe(400);
    expect((await worker.fetch(new Request(ORIGIN + DIAG_PATH), env)).status).toBe(405);
    expect(ingest).not.toHaveBeenCalled();
  });
});

describe('Worker: ohne Binding oder Secret kein Absturz', () => {
  it('ohne Binding DIAG: 404 diag_disabled', async () => {
    const { env } = mkEnv({ DIAG: undefined });
    const res = await worker.fetch(post(), env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'diag_disabled' });
  });

  it('ohne Secret TG_SALT (oder leer): 404 diag_disabled, Binding wird nicht aufgerufen (kein öffentliches Salz)', async () => {
    for (const salt of [undefined, '']) {
      const { env, ingest } = mkEnv({ TG_SALT: salt });
      const res = await worker.fetch(post(), env);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'diag_disabled' });
      expect(ingest).not.toHaveBeenCalled();
    }
  });

  it('Binding wirft (Dienst nicht erreichbar, RPC-Fehler): 503 diag_unavailable', async () => {
    const { env } = mkEnv({ DIAG: { ingest: async () => { throw new Error('Service truegames-diag not found'); } } });
    const res = await worker.fetch(post(), env);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'diag_unavailable' });
  });

  it('Assets laufen auch ohne Binding und Secret', async () => {
    const { env } = mkEnv({ DIAG: undefined, TG_SALT: undefined });
    expect(await (await worker.fetch(new Request(ORIGIN + '/'), env)).text()).toBe('asset /');
  });
});
