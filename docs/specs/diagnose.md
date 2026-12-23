# Diagnosemodus (TrueGames-Standard, ohne Versand)

**Ziel:** Bei Fehlern oder Ruckeln kann eine Person freiwillig technische Einträge sammeln und als Datei weitergeben, damit eine
Cloud-Session sie auswerten kann. Grundlage ist der gemeinsame Standard aller TrueGames-Spiele: `docs/diagnose.md` im Repo
`byoernn/truegames-core` (Stand Kern v0.8.1, 23.12.2026). Der Standard hat Vorrang; Abweichungen stehen in Abschnitt 8.

**Entscheidung des Product Owners (verbindlich):** kein Versand an einen Server. Kein Endpunkt `/api/v1/diag`, kein Service
Binding `DIAG`, kein `TG_SALT`, keine Änderung an `wrangler.jsonc`. Nur Datei-Export und der App-Weg über `window.TrueGames`.

## 1. Einbindung

- `truegames-core` als npm-Abhängigkeit per Git-Tag: `"truegames-core": "github:byoernn/truegames-core#v0.8.1"`. Das Lockfile
  hält den Commit (`19a68e2…`). npm lädt das öffentliche Repo als Tarball über HTTPS (geprüft: `npm ci` ohne SSH und ohne `git`
  im PATH), also auch in GitHub CI und Cloudflare Workers Builds. Das Paket hat kein `prepare`-Skript; es wird nichts gebaut.
- Genutzt werden nur die reinen Module `truegames-core/diag` (Format, `redact()`, erlaubte Attribute, Lauf-ID),
  `truegames-core/files` (`saveFile`, `appBridge`) und `CORE_VERSION` aus `truegames-core/shared`. Typen: `src/types/truegames-core.d.ts`.
- `createDiag()` aus `truegames-core/client` wird **nicht** genutzt (Abschnitt 8): Es enthält Versand und `fetch`-Hülle, begrenzt
  die Nachrichten an die App nicht auf 10/s und schreibt `localStorage` bei jedem Eintrag. Lauf, Puffer und App-Takt stehen
  daher in `src/systems/diag.ts` (DOM-frei, Unit-Tests), im gleichen Speicherformat wie `createDiag` (`truegames.diag.v1`:
  `{ run, since, records, sent, app }`).
- Alles kommt von der eigenen Origin (Vite-Paket), kein CDN.

| Datei | Inhalt | Paket |
|---|---|---|
| `src/diag/gate.ts`, `src/systems/diagKey.ts` | Prüfen „läuft ein Lauf?“, Nachladen | Hauptpaket |
| `src/diag/runtime.ts` | Handler, Band, Datei, App-Weg, FPS | eigenes Paket, nur bei laufender Diagnose |
| `src/systems/diag.ts` | Lauf, Ringpuffer, Auto-Aus, App-Nachrichten, Takt | im Paket von `runtime.ts` |

Zuwachs Hauptpaket: +1,35 kB gzip (Texte, Schalter, Nachladen). Diagnose-Paket: 5,4 kB gzip (enthält `diag.js` und `files.js`
des Kerns).

## 2. Bedienung

- **Standard aus.** Schalter „Diagnose“ (An/Aus) in Einstellungen › Info, darunter bei laufender Diagnose die Knopfzeile
  „Diagnose-Datei speichern“ und der Datenschutztext. Bedienung wie jede Zeile des Menüs (Aktionen aus `src/input`, Maus, Touch).
- **`?diag=1`:** Das Spiel fragt einmal nach (Standard Kap. 5.2): Nach dem Start öffnet sich Einstellungen › Info mit Fokus auf
  „Diagnose“; die Zeile sagt „Über die Adresse angefragt – zum Einschalten auf ‚An‘ stellen“. Bestätigen = Schalter umlegen
  (Enter/A/Tippen). Läuft schon ein Lauf, fragt es nicht.
- **Band** „Diagnose aktiv · <Lauf-ID>“ mit „Datei speichern“ und „Beenden“. Lage: oben links (Desktop; dort ist das HUD frei),
  im Touch-Modus oben rechts (links liegen Pause und Zeitknöpfe; das Band deckt dann die Trefferzahl ab). Knöpfe ≥ 40 px.
  Rückmeldung nach dem Speichern 3 s im Band.
- **Auto-Aus nach 24 h** (beim Laden, bei jedem Eintrag, alle 10 s und per Zeitgeber). **Beenden** löscht die Einträge.
- Ein Lauf übersteht Neuladen (gleiche Lauf-ID, Eintrag `diag.resume`).

## 3. Erfasst

| `event.name` | Stufe | Inhalt |
|---|---|---|
| `diag.start` | INFO | `driftholm <Version>`, `user_agent.original` (einmal je Lauf) |
| `diag.resume` | INFO | `url.path` nach Neuladen |
| `js.error` | ERROR | `window` `error`: Text, `code.filepath` (ohne Query), Zeile, Spalte, `exception.*` |
| `js.rejection` | ERROR | `unhandledrejection` |
| `console.error` / `console.warn` | ERROR / WARN | Text der Konsole, geschwärzt |
| `render.backend` | INFO | `WebGPU` oder `WebGL2` |
| `metric` | INFO | `page.load`, `page.ttfb`, `load.rapier` (Rapier-WASM), `load.bake` (Stil backen, nur `?art=neu`), `load.world` (Seitenstart bis spielbereit) in ms; `perf.fps` (1/s, Mittel je 60 s, Fenster beginnt nach verstecktem Tab neu) |
| `game.mission` | INFO | nur Kennungen: `<Missions-ID> <Ereignis> w<Welle>`, z. B. `m2 waveEnd w3`; `spawn` nicht |

Nicht erfasst: Eingaben, Spielstände, Namen, Freitext, Bilder. Alle Texte und Attribute laufen durch `makeRecord()`/`redact()` des
Kerns (URLs ohne Query/Fragment, Tokens → `[redacted]`, Text ≤ 2 KB, Stack ≤ 4 KB, sonst ≤ 256 Zeichen, nur Attribute aus
Kap. 3.4).

**Aus = kein Aufwand:** Das Modul wird nicht geladen, es gibt keine Handler. Der Spielpfad prüft je Bild nur `diag !== null`
(keine Allokation). An: FPS zählt zwei Zahlen je Bild; ein Eintrag entsteht nur je Minute.

## 4. Format und Datei

OTLP/HTTP JSON `ExportLogsServiceRequest` (Standard Kap. 3.1), Resource `service.name = driftholm`, `service.version =
<npm-Version>+<Commit>`, `truegames.run`, `truegames.core.version` (`CORE_VERSION` aus `truegames-core/shared`), `browser.language` (falls gesetzt). Scope `truegames.diag` Version `1`. Dateiname
`truegames-diag-driftholm-<Lauf-ID>.json`. Der Collector-Prüfer des Kerns (`normalize`) nimmt die Datei unverändert an
(Unit-Test). Ringpuffer in `localStorage` ≤ 400 KB, älteste Einträge zuerst weg; gespeichert gebündelt nach 2 s, Fehler sofort.

## 5. App-Weg (`window.TrueGames`)

- Gibt es `window.TrueGames` mit `apiVersion ≥ 1` und `postMessage`, gehen neue Einträge alle 10 s und beim Verlassen der Seite als
  `postMessage(JSON.stringify({ type: 'diag', records }))` an die App.
- Je Nachricht ≤ 64 KB (UTF-8, samt Hülle) und ≤ 200 Einträge; höchstens 10 Nachrichten je Sekunde (gleitendes Fenster,
  Warteschlange).
- „Datei speichern“: App `apiVersion ≥ 2` → `saveFile` des Kerns (Nachricht `saveFile`, Dialog der App); App v1 → alle Einträge des
  Laufs als `diag`-Nachrichten; ohne App → Blob-Download.

## 6. Werte

Spielwerte in `TUNING.diag` (`fpsWindow` 60 s, `flushInterval` 10 s, `saveDelay` 2 s, `noteTime` 3 s). Vom Standard fest
vorgegebene Grenzen (24 h, 400 KB, 64 KB, 200 Einträge, 10/s) stehen als Konstanten in `src/systems/diag.ts`.

## 7. Datenschutz (Info-Seite)

Text nach Standard Kap. 10, angepasst an „kein Versand“:

> Diagnose (freiwillig, standardmäßig aus): Wenn du sie einschaltest, speichert das Spiel technische Einträge in diesem Browser,
> zum Beispiel Fehlermeldungen, Ladezeiten und die Bildrate. Driftholm sendet diese Einträge an keinen Server. Mit „Datei
> speichern“ sicherst du sie als Datei und gibst sie selbst weiter; in der TrueGames-App gehen sie an das Diagnoseprotokoll der
> App. Gespeichert sind nur eine zufällige Lauf-ID, die Version, der Browsertyp und die technischen Einträge. Keine IP-Adresse,
> keine Namen, keine Spielstände, keine Eingaben. Nach 24 Stunden schaltet sich die Diagnose selbst aus. „Beenden“ schaltet die
> Diagnose aus und löscht die Einträge in diesem Browser.

## 8. Abweichungen vom Standard

| Standard | Driftholm | Grund |
|---|---|---|
| Versand alle 10 s an `/api/v1/diag` (Kap. 5.3, 6) | kein Versand | Entscheidung des Product Owners |
| Datenschutztext nennt Versand an Cloudflare, 7 Tage | Text ohne Versand, mit Datei/App und 24 h | sonst falsch |
| `createDiag()` aus `truegames-core/client` | eigener Lauf/Puffer auf `truegames-core/diag` | kein Versand nötig; Takt 10/s für die App fehlt im Kern; Speichern je Eintrag |
| `perf.fps` „Mittelwert über 5 s“ (Kap. 3.5, Beispiel) | Mittel über 60 s | Auftrag: grobe Metrik je Minute, wenig Einträge |
| Netzfehler eigener `fetch`-Aufrufe | nicht erfasst | Driftholm hat keine eigene API |
| neue `event.name`-Werte | `render.backend`, `game.mission`, `diag.resume` | Werte sind frei (nur Schlüssel sind begrenzt) |

## 9. Tests

- Unit `tests/unit/diag.test.ts`: Format gegen Kap. 3 (Resource, Scope, Severity, `timeUnixNano` als String, `normalize` des Kerns),
  Schwärzung (URL, Bearer, JWT, fremde Attribute, Längen), Neuladen, Auto-Aus, Beenden, Ringpuffer, App-Nachrichten (64 KB/200),
  Takt 10/s.
- E2E `tests/e2e/diag.spec.ts` (immer `?webgl`): D1 Schalter an, D2 Beenden löscht, D3 Datei = gültiges JSON mit erwarteten
  Einträgen und Schwärzung, D4 `?diag=1` fragt nach, Bestätigen per Taste, D5 App-Weg mit gemocktem `window.TrueGames` (v1 und v2),
  D6 aus = Diagnose-Paket nicht angefragt, D7 Band im Touch-Modus.

## 10. Abgleich mit dem Original

Das Vorbild (Project Nomads, 2002) hatte nach allem, was bekannt ist, keinen Diagnosemodus, keine Fehlerprotokolle für Spieler und
keinen Export technischer Daten; als PC-Spiel von CD lief es ohne Online-Teil. Nicht bekannt ist, ob es interne Debug-Ausgaben
gab. Übernommen wird nichts. Der Diagnosemodus ist reine Technik für die Fehlersuche im Web-Spiel und folgt dem TrueGames-Standard;
er ändert keine Spielmechanik und kein Spielgefühl.
