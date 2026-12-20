# Driftholm

Ein Insel-Action-Webspiel: Deine schwebende Insel ist Zuhause, Festung und Schiff zugleich.
Gebaut mit Three.js (WebGPU mit WebGL2-Fallback), Rapier (WebAssembly) und TypeScript.

```bash
npm install
npm run dev
```

Dokumente: [Game Design](docs/GAME-DESIGN.md) · [Art Direction](docs/ART-DIRECTION.md) · [Stimmungsanalyse](docs/ESSENCE.md) · [M1-Spezifikation](docs/specs/M1-gefuehl-prototyp.md)

## Deployment
GitHub Actions baut und testet jeden Push. Deployment nach Cloudflare Pages braucht zwei Repository-Secrets:
`CLOUDFLARE_API_TOKEN` (Berechtigung „Cloudflare Pages: Edit“) und `CLOUDFLARE_ACCOUNT_ID`.
Pull Requests bekommen eine eigene Preview-URL, `main` geht live.
