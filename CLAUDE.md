# Driftholm – Hinweise für Claude

Eigenes Insel-Action-Webspiel (Three.js WebGPURenderer + Rapier WASM, TypeScript, Vite). Statisch gehostet auf Cloudflare Pages.

## Team
Rollen liegen in `.claude/agents/`. Ablauf pro Feature: game-designer (Spezifikation) → gameplay-/systems-engineer (Umsetzung) → qa-engineer + reviewer (parallel) → Preview-Deploy → Playtest durch den Product Owner → Merge.

## Regeln
- **Abgleich mit dem Original:** Jede Spezifikation enthält den Abschnitt „Abgleich mit dem Original“: Wie löst das Vorbild (Project Nomads, 2002) diese Mechanik? Was übernehmen wir als Mechanik, was ändern wir und warum? Unbekanntes als unbekannt markieren. Übernommen werden nur Spielmechaniken und Spielgefühl – nie Namen, Figuren, Grafik, Sound, Levels oder UI-Gestaltung.
- **IP:** Driftholm ist ein eigenes Spiel. Nichts aus bestehenden Spielen übernehmen (Namen, Figuren, Orte, Levels, Modelle, Texturen, Musik, Sounds, Look). Siehe `docs/ESSENCE.md` 6.5.
- **Grafik mit Astra (ChatGPT):** Jede Überarbeitung von Grafik oder Szenen läuft mit Astra über einen Auftrag im Repo `byoernn/ki-bruecke`: Vorschläge vorher, Prüfung der Spielbilder nachher (Product Owner, 25.12.2026). Regeln dort in `AGENTS.md`, Vorlage `bilder/vorlage-grafikauftrag.md`.
- **Grundstil (PO 1.1.2027):** Der düstere Grundton kommt aus den Materialien (verwittert, Patina, ausgeblichenes Holz, gemalte Oberflächen), nicht aus dem Wetter. v1 „Verwittert“ (`ki-bruecke/bilder/driftholm/stil/`) ist die Vorlage für Materialien. Stil (Materialien, Eigenfarben, Texturen) und Stimmung (Licht, Wetter, Farbabstufung, Nässe; `ART.mood`) sind getrennt. Standard-Stimmung ist `tag` (neutraler Tag), `?mood=nass` ist Runde 22 für Sturm oder ein einzelnes Level, v2 „Ascheschleier“ ist für ein Level vorgemerkt. Warm nur Heimat, Herzstein, Glut.
- Spielwerte nur in `src/config/tuning.ts`.
- Eingaben nur über Aktionen in `src/input` – Maus/Tastatur und Gamepad gleichwertig.
- Bewegung immer mit `dt`; Physik im festen 60-Hz-Schritt.

## Befehle
- `npm run dev` – Entwicklungsserver
- `npm run typecheck`, `npm test`, `npm run test:e2e`
- `?test` in der URL überspringt den Startbildschirm, `?webgl` erzwingt WebGL2
- Debug-API im Browser: `window.__driftholm` (state inkl. camera.position, targets, press, release, look, advance, teleport, stopLoop/startLoop)
