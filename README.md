# Driftholm

Ein Insel-Action-Webspiel: Deine schwebende Insel ist Zuhause, Festung und Schiff zugleich.
Gebaut mit Three.js (WebGPU mit WebGL2-Fallback), Rapier (WebAssembly) und TypeScript.

```bash
npm install
npm run dev
```

Dokumente: [Game Design](docs/GAME-DESIGN.md) · [Art Direction](docs/ART-DIRECTION.md) · [Stimmungsanalyse](docs/ESSENCE.md) · [M1-Spezifikation](docs/specs/M1-gefuehl-prototyp.md)

## Deployment
Cloudflare Pages ist direkt mit diesem Repo verbunden (Build: `npm run build`, Ausgabe: `dist`, `NODE_VERSION=22`).
Jeder Push auf `main` geht live unter https://driftholm.pages.dev, andere Branches bekommen eine eigene Vorschau-URL.
GitHub Actions prüft parallel Typen, Unit- und E2E-Tests.
