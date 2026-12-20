# Driftholm

Ein Insel-Action-Webspiel: Deine schwebende Insel ist Zuhause, Festung und Schiff zugleich.
Gebaut mit Three.js (WebGPU mit WebGL2-Fallback), Rapier (WebAssembly) und TypeScript.

```bash
npm install
npm run dev
```

Dokumente: [Game Design](docs/GAME-DESIGN.md) · [Art Direction](docs/ART-DIRECTION.md) · [Stimmungsanalyse](docs/ESSENCE.md) · [M1-Spezifikation](docs/specs/M1-gefuehl-prototyp.md)

## Deployment
Cloudflare Workers Builds ist direkt mit diesem Repo verbunden (statische Assets, Konfiguration in `wrangler.jsonc`):
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Jeder Push auf `main` geht live. GitHub Actions prüft parallel Typen, Unit- und E2E-Tests.
