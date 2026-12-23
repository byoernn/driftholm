/**
 * Worker-Einstieg von Driftholm (docs/specs/diagnose.md, Abschnitt „Worker“).
 * Bisher reines Static-Assets-Deployment; jetzt nur eine Route im Worker:
 *   POST /api/v1/diag  → handleDiag() aus truegames-core/server → Service Binding DIAG (truegames-diag, Entrypoint DiagService)
 * Alles andere geht unverändert an die Static Assets (env.ASSETS, SPA-Verhalten aus wrangler.jsonc). Wegen
 * "run_worker_first": ["/api/*"] ruft Cloudflare den Worker ohnehin nur für /api/* auf.
 *
 * Ohne Binding DIAG oder ohne Secret TG_SALT antwortet die Route 404 { error: 'diag_disabled' } (Standard Kap. 6.1); der Client
 * stellt den Versand dann ab und bietet nur Datei/App an. Ohne TG_SALT nähme der Kern ein festes, öffentliches Salz – der Hash
 * der IP-Adresse wäre bei IPv4 umkehrbar (truegames-core docs/architektur.md, Geheimnisse). Darum hier bewusst strenger: aus.
 * Fehler des Bindings (Dienst nicht erreichbar, RPC-Fehler) → 503 { error: 'diag_unavailable' }, nie ein Absturz.
 */
import { handleDiag, type DiagBinding } from 'truegames-core/server';

/** Static Assets (Binding ASSETS) */
export interface AssetsBinding { fetch(request: Request): Promise<Response> }

export interface Env {
  ASSETS: AssetsBinding;
  /** Service Binding auf truegames-diag (Entrypoint DiagService); fehlt, wenn nicht eingerichtet */
  DIAG?: DiagBinding;
  /** Secret (Cloudflare-Dashboard), Salz für den Hash der IP-Adresse; steht nie im Repo */
  TG_SALT?: string;
}

export const DIAG_SERVICE = 'driftholm';
export const DIAG_PATH = '/api/v1/diag';

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

export async function diagRoute(request: Request, env: Env): Promise<Response> {
  if (!env.DIAG || !env.TG_SALT) return json({ error: 'diag_disabled' }, 404);
  try {
    return await handleDiag(request, env, { service: DIAG_SERVICE, salt: env.TG_SALT });
  } catch {
    return json({ error: 'diag_unavailable' }, 503);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === DIAG_PATH) return diagRoute(request, env);
    if (pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
