# Driftholm

Ein Insel-Action-Webspiel: Deine schwebende Insel ist Zuhause, Festung und Schiff zugleich.
Gebaut mit Three.js (WebGPU mit WebGL2-Fallback), Rapier (WebAssembly) und TypeScript.

```bash
npm install
npm run dev
```

Dokumente: [Game Design](docs/GAME-DESIGN.md) · [Art Direction](docs/ART-DIRECTION.md) · [Stimmungsanalyse](docs/ESSENCE.md) · [M1-Spezifikation](docs/specs/M1-gefuehl-prototyp.md)

## Deployment
Cloudflare Workers Builds ist direkt mit diesem Repo verbunden (statische Assets plus kleiner Worker `worker/index.ts` nur für
`/api/v1/diag`, Konfiguration in `wrangler.jsonc`; Einrichtung des Secrets `TG_SALT`: `docs/specs/diagnose.md` Abschnitt 6a):
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Jeder Push auf `main` geht live. GitHub Actions prüft parallel Typen, Unit- und E2E-Tests.

## Lizenz

© 2026 byoernn. Der Code und die eigenen Inhalte stehen unter der [GNU General Public License 3.0](LICENSE). Bibliotheken wie Three.js und Rapier behalten ihre eigenen Lizenzen. Herkunft der Bilder: [docs/CREDITS.md](docs/CREDITS.md).
