# Diagnosemodus (TrueGames-Standard, mit Versand an truegames-diag)

**Ziel:** Bei Fehlern oder Ruckeln kann eine Person freiwillig technische Einträge sammeln und als Datei weitergeben, damit eine
Cloud-Session sie auswerten kann. Grundlage ist der gemeinsame Standard aller TrueGames-Spiele: `docs/diagnose.md` im Repo
`byoernn/truegames-core` (Stand Kern v0.14.2, 28.12.2026). Der Standard hat Vorrang; Abweichungen stehen in Abschnitt 8.

**Entscheidung des Product Owners (23.12.2026):** Versand an den TrueGames-Diagnosedienst `truegames-diag` ist freigegeben
(frühere Fassung: ohne Versand). Bei laufender Diagnose gehen die Einträge an `/api/v1/diag` des eigenen Workers und von dort per
Service Binding an `truegames-diag` (Standard Kap. 2, 5.3, 6). Datei-Export und App-Weg bleiben zusätzlich.

> **Für den Product Owner – einmalig im Cloudflare-Dashboard:** Secret `TG_SALT` im Worker `driftholm` setzen (Abschnitt 6a).
> Bis dahin antwortet `/api/v1/diag` mit `404 diag_disabled`; das Spiel sendet dann nichts und bietet nur Datei und App an.

## 1. Einbindung

- `truegames-core` als npm-Abhängigkeit per Git-Tag: `"truegames-core": "github:byoernn/truegames-core#v0.14.2"`. Das Lockfile
  hält den Commit (`19a68e2…`). npm lädt das öffentliche Repo als Tarball über HTTPS (geprüft: `npm ci` ohne SSH und ohne `git`
  im PATH), also auch in GitHub CI und Cloudflare Workers Builds. Das Paket hat kein `prepare`-Skript; es wird nichts gebaut.
- Genutzt werden im Browser nur die reinen Module `truegames-core/diag` (Format, `redact()`, erlaubte Attribute, Lauf-ID),
  `truegames-core/files` (`saveFile`, `appBridge`) und `CORE_VERSION` aus `truegames-core/shared`; im Worker `handleDiag` aus
  `truegames-core/server`. Typen: `src/types/truegames-core.d.ts`. Kern v0.8.1 reicht: `driftholm` steht seit 0.8.1 in `SERVICES`
  von `truegames-diag`; neuere Commits im Kern (Stand 23.12.2026) ändern nur Doku.
- `createDiag()` aus `truegames-core/client` wird weiterhin **nicht** genutzt (Abschnitt 8). In v0.8.1 gilt weiter: keine Begrenzung
  der Nachrichten an die App auf 10/s (alle Teile in einer Schleife), `localStorage` wird bei jedem Eintrag geschrieben (Ringpuffer
  bis 400 KB je Eintrag neu serialisiert), dazu eine globale Hülle um `window.fetch`. Lauf, Puffer, App-Takt und Versand stehen
  daher in `src/systems/diag.ts` (DOM-frei, Unit-Tests), im gleichen Speicherformat wie `createDiag` (`truegames.diag.v1`:
  `{ run, since, records, sent, app }`; `sent` = bis wohin gesendet).
- Alles kommt von der eigenen Origin (Vite-Paket), kein CDN.

| Datei | Inhalt | Paket |
|---|---|---|
| `src/diag/gate.ts`, `src/systems/diagKey.ts` | Prüfen „läuft ein Lauf?“, Nachladen | Hauptpaket |
| `src/diag/runtime.ts` | Handler, Band, Datei, App-Weg, FPS | eigenes Paket, nur bei laufender Diagnose |
| `src/systems/diag.ts` | Lauf, Ringpuffer, Auto-Aus, App-Nachrichten, Takt, Versand (`DiagSender`) | im Paket von `runtime.ts` |
| `worker/index.ts` | Worker: `/api/v1/diag` → `handleDiag`, sonst Static Assets | Cloudflare Worker (eigenes Bündel von Wrangler) |

Zuwachs Hauptpaket: +1,5 kB gzip (Texte, Schalter, Nachladen; mit Versand +0,1 kB für den längeren Datenschutztext). Diagnose-Paket:
6,3 kB gzip (enthält `diag.js` und `files.js` des Kerns; Versand +0,9 kB). Worker-Bündel: 4,3 KiB.

## 2. Bedienung

- **Standard aus.** Schalter „Diagnose“ (An/Aus) in Einstellungen › Info, darunter bei laufender Diagnose die Knopfzeile
  „Diagnose-Datei speichern“ und der Datenschutztext. Bedienung wie jede Zeile des Menüs (Aktionen aus `src/input`, Maus, Touch).
- **`?diag=1`:** Das Spiel fragt einmal nach (Standard Kap. 5.2): Nach dem Start öffnet sich Einstellungen › Info mit Fokus auf
  „Diagnose“; die Zeile sagt „Über die Adresse angefragt – zum Einschalten auf ‚An‘ stellen“. Bestätigen = Schalter umlegen
  (Enter/A/Tippen). Läuft schon ein Lauf, fragt es nicht.
- **Band** „Diagnose aktiv · <Lauf-ID>“ mit „Datei speichern“ und „Beenden“. Lage: oben links (Desktop; dort ist das HUD frei),
  im Touch-Modus auf dem Pausebildschirm oben rechts. Knöpfe ≥ 40 px. Rückmeldung nach dem Speichern 3 s im Band.
  Das Band liegt unter allen Dialogen (Himmelskarte, Einstellungen, Layout-Vorschau) und verdeckt nie deren Knöpfe.
  **Touch, Spiel läuft:** nur eine kleine Marke „Diagnose“ unten links, ohne Knöpfe und tippdurchlässig (`pointer-events: none`),
  in der Bauansicht ausgeblendet (dort liegt der Gürtel). Playtest: das Band oben rechts deckte ✕ des Herzstein-/Gebäudemenüs,
  „Benutzen“ und ⚙ ab. Speichern/Beenden im Spiel über die Pause (Band) oder Einstellungen › Info.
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

**Aus = kein Aufwand:** Das Modul wird nicht geladen, es gibt keine Handler und keine Anfrage an `/api/v1/diag`. Der Spielpfad
prüft je Bild nur `diag !== null` (keine Allokation). An: FPS zählt zwei Zahlen je Bild; ein Eintrag entsteht nur je Minute.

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

## 5a. Versand an `/api/v1/diag` (Standard Kap. 5.3)

- Nur bei laufender Diagnose (Code im nachgeladenen Paket). Endpunkt `/api/v1/diag` der eigenen Origin, `POST`,
  `content-type: application/json`, `credentials: omit`. Inhalt: `ExportLogsServiceRequest` wie die Datei, aber nur die noch
  nicht gesendeten Einträge.
- Wann: beim Einschalten, beim Fortsetzen nach Neuladen, alle 10 s (`flushInterval`), beim Ereignis `online` und beim Verlassen
  der Seite (`pagehide`: eine Sendung mit `fetch` + `keepalive`, ohne auf die Antwort zu warten; die Einträge gelten dann als
  gesendet, damit sie beim nächsten Aufruf nicht doppelt kommen). Offline (`navigator.onLine === false`) bleibt alles im Puffer.
- Grenzen: je Sendung ≤ 200 Einträge und ≤ 64 KB (UTF-8, ganze Anfrage samt Resource); mehr wird auf mehrere Sendungen
  nacheinander verteilt. Höchstens 50 Sendungen je Stunde und Seite (der Collector nimmt 60 je Stunde und IP-Hash an).
- Antworten: 2xx = gesendet. Netzfehler und 5xx (auch `503 diag_unavailable`) = später erneut, Wartezeit 10 s und dann doppelt
  bis 300 s. `429` = 600 s Pause. Andere 4xx (`404 diag_disabled`, `400 bad_service`/`invalid`, `413`, `415`) = Versand für
  diese Seite aus (`__driftholm.diag().remote === 'off'`); Datei und App gehen weiter. Ein neuer Lauf versucht es wieder.
- Der Puffer bleibt nach dem Versand bis „Beenden“ erhalten; die Datei enthält immer alle Einträge des Laufs. Nebenläufig
  verworfene Einträge (Ringpuffer) verschieben den Stand `sent` korrekt mit.
- Die eigenen Sendungen werden nicht als Netzfehler erfasst (Driftholm hat keine andere eigene API).

## 5b. Worker (`worker/index.ts`, `wrangler.jsonc`)

Driftholm war ein reines Static-Assets-Deployment; jetzt gibt es einen kleinen Worker. Workers Builds bleibt unverändert
(`npm run build`, `npx wrangler deploy`).

- `"run_worker_first": ["/api/*"]`: Der Worker läuft nur für `/api/*`. Alle anderen Pfade liefern die Static Assets direkt, wie
  bisher mit `not_found_handling: single-page-application`. Ruft der Worker doch für andere Pfade, reicht er an `env.ASSETS` durch.
- `/api/v1/diag` → `handleDiag(request, env, { service: 'driftholm', salt: env.TG_SALT })` aus `truegames-core/server`: nur
  `POST`, nur `application/json` ≤ 64 KB, erzwingt `service.name = driftholm`, bildet den Hash der IP-Adresse mit `TG_SALT` und
  ruft `env.DIAG.ingest(payload, { service, ipKey })` (Service Binding auf `truegames-diag`, Entrypoint `DiagService`). Die IP
  selbst verlässt den Worker nicht.
- Ohne Binding `DIAG` **oder ohne Secret `TG_SALT`**: `404 { error: 'diag_disabled' }`. Der Kern nähme ohne `TG_SALT` ein festes
  Salz; dann wäre der Hash bei IPv4 umkehrbar (Kern: docs/architektur.md, Geheimnisse). Driftholm ist hier strenger und sendet
  dann gar nicht – so ist ein Deploy vor dem Setzen des Secrets unschädlich.
- Wirft das Binding (Dienst nicht erreichbar, RPC-Fehler): `503 { error: 'diag_unavailable' }`, kein Absturz.
- Andere `/api/*`-Pfade: `404 { error: 'not_found' }` (JSON, nicht die SPA-Seite).
- `"observability": { "enabled": false }`: keine Workers Logs für `driftholm`, also keine Request-Metadaten (IP) der
  Diagnose-Anfragen. Gespeichert wird nur bei `truegames-diag` (dort `invocation_logs = false`).

## 6. Werte

Spielwerte in `TUNING.diag` (`fpsWindow` 60 s, `flushInterval` 10 s, `saveDelay` 2 s, `noteTime` 3 s, `sendRetryBase` 10 s,
`sendRetryMax` 300 s, `sendLimitWait` 600 s). Vom Standard fest vorgegebene Grenzen (24 h, 400 KB, 64 KB, 200 Einträge, 10/s an
die App) und das Budget von 50 Sendungen je Stunde stehen als Konstanten in `src/systems/diag.ts`.

## 6a. Einrichtung durch den Product Owner (Cloudflare)

Voraussetzungen, die schon erfüllt sein sollten: `truegames-diag` ist im selben Cloudflare-Konto deployt (Kern-Doku: live) und
`driftholm` steht in dessen `SERVICES` (seit Kern 0.8.1; `truegames-diag` muss mit diesem Stand deployt sein, sonst antwortet er
`400 bad_service` und das Spiel stellt den Versand ab).

1. Cloudflare-Dashboard → **Workers & Pages** → Worker **driftholm** → **Settings** → **Variables and Secrets** → **Add**.
2. Typ **Secret**, Name `TG_SALT`, Wert: eine Zufallszeichenfolge mit mindestens 32 Zeichen (Kern: docs/architektur.md,
   Geheimnisse), z. B. erzeugt mit `openssl rand -base64 48` oder `node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"`.
   Den Wert nirgends ablegen; er wird nur hier gebraucht. Nicht derselbe Wert wie `DIAG_SALT` von `truegames-diag`.
3. **Deploy** bzw. speichern. Alternative auf der Kommandozeile: `npx wrangler secret put TG_SALT` im Repo-Verzeichnis.
4. Prüfen: im Spiel Diagnose einschalten, in den Entwicklerwerkzeugen die Anfrage `POST /api/v1/diag` mit Antwort
   `200 { run, accepted, rejected }` ansehen; oder über die Workers Observability API von `truegames-diag` nach der Lauf-ID suchen.

Secrets bleiben bei jedem `wrangler deploy` (Workers Builds) erhalten; nur `vars` würden überschrieben. Reihenfolge ist egal: Ohne Secret antwortet die Route `404 diag_disabled`, das Spiel läuft normal und bietet nur Datei/App an.

## 7. Datenschutz (Info-Seite)

Text nach Standard Kap. 10 (Versand an Cloudflare, höchstens 7 Tage). Angepasst nur: „keine Spielstände“ statt „keine
Partie-Codes“ (Driftholm hat keine Partie-Codes), dazu ein Satz zu Datei/App und das Auto-Aus nach 24 h:

> Diagnose (freiwillig, standardmäßig aus): Wenn du sie einschaltest, speichert das Spiel technische Einträge in diesem Browser,
> zum Beispiel Fehlermeldungen und Ladezeiten. Solange sie läuft, sendet es diese Einträge an den Diagnosedienst von TrueGames bei
> Cloudflare. Gespeichert sind nur eine zufällige Lauf-ID, die Version, der Browsertyp und die technischen Einträge. Keine
> IP-Adresse, keine Namen, keine Spielstände, keine Eingaben. Cloudflare löscht die Einträge nach höchstens 7 Tagen. Mit „Datei
> speichern“ sicherst du sie zusätzlich als Datei; in der TrueGames-App gehen sie an das Diagnoseprotokoll der App. Nach 24
> Stunden schaltet sich die Diagnose selbst aus. „Beenden“ schaltet die Diagnose aus und löscht die Einträge in diesem Browser.

Der Inhaltshinweis im Info-Reiter („keine Datenübertragung“) nennt die freiwillige Diagnose als Ausnahme.

## 8. Abweichungen vom Standard

| Standard | Driftholm | Grund |
|---|---|---|
| `createDiag()` aus `truegames-core/client` | eigener Lauf/Puffer/Versand auf `truegames-core/diag` | Takt 10/s für die App fehlt im Kern; Speichern je Eintrag; globale `fetch`-Hülle |
| `handleDiag` ohne `TG_SALT`: festes Salz | ohne `TG_SALT` `404 diag_disabled` | Hash der IP sonst bei IPv4 umkehrbar |
| Versand alle 10 s | zusätzlich höchstens 50 Sendungen/h; Wiederholung mit Wartezeit, Abbruch bei 4xx | Grenze des Collectors (60/h je IP), keine Dauerschleife |
| Datenschutztext Kap. 10 | „keine Spielstände“ statt „keine Partie-Codes“; Satz zu Datei/App und 24 h | Driftholm hat keine Partie-Codes |
| `perf.fps` „Mittelwert über 5 s“ (Kap. 3.5, Beispiel) | Mittel über 60 s | Auftrag: grobe Metrik je Minute, wenig Einträge |
| Netzfehler eigener `fetch`-Aufrufe | nicht erfasst | Driftholm hat keine eigene API |
| neue `event.name`-Werte | `render.backend`, `game.mission`, `diag.resume` | Werte sind frei (nur Schlüssel sind begrenzt) |

## 9. Tests

- Unit `tests/unit/diag.test.ts`: Format gegen Kap. 3 (Resource, Scope, Severity, `timeUnixNano` als String, `normalize` des Kerns),
  Schwärzung (URL, Bearer, JWT, fremde Attribute, Längen), Neuladen, Auto-Aus, Beenden, Ringpuffer, App-Nachrichten (64 KB/200),
  Takt 10/s. Versand: aus = keine Sendung, Sendung von `normalize` angenommen, nur neue Einträge, ≤ 64 KB/200, jeder Eintrag einmal,
  Wiederholung mit Wartezeit (Netzfehler, 5xx, Obergrenze), 429, Abbruch bei 404/400/413/415, 50/h, Verlassen mit keepalive,
  Beenden während einer Sendung, Neuladen, Ringpuffer während einer Sendung.
- Unit `tests/unit/worker.test.ts`: Assets-Durchreichung, unbekannte `/api/*`, `/api/v1/diag` → `handleDiag` → `DIAG.ingest`
  (service `driftholm`, IP-Hash statt IP, abhängig von `TG_SALT`), Antworten des Collectors, Prüfungen des Kerns (405/413/415/400),
  ohne Binding, ohne `TG_SALT`, Binding wirft (503), Assets ohne Binding/Secret.
- CI: `npm run typecheck` prüft auch `worker/`; zusätzlich `npm run build` und `npx wrangler deploy --dry-run` (Bündel, Bindings).
- E2E `tests/e2e/diag.spec.ts` (immer `?webgl`): D1 Schalter an, D2 Beenden löscht, D3 Datei = gültiges JSON mit erwarteten
  Einträgen und Schwärzung, D4 `?diag=1` fragt nach, Bestätigen per Taste, D5 App-Weg mit gemocktem `window.TrueGames` (v1 und v2),
  D6 aus = Diagnose-Paket nicht angefragt und keine Anfrage an `/api/v1/diag`, D7 Band im Touch-Modus (Pause: Band, Spiel: Marke; `tests/e2e/playtest-touch.spec.ts`: verdeckt keine Bedienelemente), D8 Versand (per
  `page.route` beantwortet, da `vite preview` keinen Worker hat): Format, ≤ 64 KB/200, jeder Eintrag einmal, Takt, Verlassen,
  Beenden; D9 `404 diag_disabled` → Versand aus, Datei geht weiter.

## 10. Abgleich mit dem Original

Das Vorbild (Project Nomads, 2002) hatte nach allem, was bekannt ist, keinen Diagnosemodus, keine Fehlerprotokolle für Spieler und
keinen Export oder Versand technischer Daten; als PC-Spiel von CD lief es ohne Online-Teil. Nicht bekannt ist, ob es interne Debug-Ausgaben
gab. Übernommen wird nichts. Der Diagnosemodus ist reine Technik für die Fehlersuche im Web-Spiel und folgt dem TrueGames-Standard;
er ändert keine Spielmechanik und kein Spielgefühl.
