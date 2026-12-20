# Driftholm – Hinweise für Claude

Eigenes Insel-Action-Webspiel (Three.js WebGPURenderer + Rapier WASM, TypeScript, Vite). Statisch gehostet auf Cloudflare Pages.

## Team
Rollen liegen in `.claude/agents/`. Ablauf pro Feature: game-designer (Spezifikation) → gameplay-/systems-engineer (Umsetzung) → qa-engineer + reviewer (parallel) → Preview-Deploy → Playtest durch den Product Owner → Merge.

## Regeln
- **IP:** Driftholm ist ein eigenes Spiel. Nichts aus bestehenden Spielen übernehmen (Namen, Figuren, Orte, Levels, Modelle, Texturen, Musik, Sounds, Look). Siehe `docs/ESSENCE.md` 6.5.
- Spielwerte nur in `src/config/tuning.ts`.
- Eingaben nur über Aktionen in `src/input` – Maus/Tastatur und Gamepad gleichwertig.
- Bewegung immer mit `dt`; Physik im festen 60-Hz-Schritt.

## Befehle
- `npm run dev` – Entwicklungsserver
- `npm run typecheck`, `npm test`, `npm run test:e2e`
- `?test` in der URL überspringt den Startbildschirm, `?webgl` erzwingt WebGL2
- Debug-API im Browser: `window.__driftholm` (state inkl. camera.position, targets, press, release, look, advance, teleport, stopLoop/startLoop)
