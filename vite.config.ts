import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';

/** M6 10.6: Version/Commit im Info-Reiter (Cloudflare liefert den Commit als Umgebungsvariable, lokal git) */
function commit(): string {
  const env = process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA;
  if (env) return env.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'dev'; }
}

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
  define: { __BUILD__: JSON.stringify(`${process.env.npm_package_version ?? '1.0.0'} · ${commit()}`) },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // Worker-Tests (tests/unit/worker.test.ts): truegames-core/server importiert 'cloudflare:workers' – in Node ein Stub;
    // dafür den Kern durch Vite laufen lassen statt ihn Node direkt zu übergeben
    alias: { 'cloudflare:workers': new URL('./tests/unit/stubs/cloudflare-workers.ts', import.meta.url).pathname },
    server: { deps: { inline: ['truegames-core'] } },
  },
} as never);
