# M10 – Maßstab und Tempo: kleinere Figur, ruhigere Kamera, langsameres Laufen und Fliegen

**Ziel:** Die Heimatinsel soll sich wieder wie ein **Ort** anfühlen, auf dem eine kleine Figur unterwegs ist, und nicht wie eine
Bühne, auf der eine große Figur steht. Laufen und Fliegen werden ruhiger, damit Wege über die Insel und Flüge zwischen Inseln
Zeit haben, wahrgenommen zu werden (ESSENCE 5, „Geborgenheit im Kleinen gegenüber der Weite des Himmels“).

**Auslöser (Playtest Product Owner, Handy, `main` 69c013c):** „Die Lauf- und Fluggeschwindigkeit sind zu schnell und die Größe der
Figur im Vergleich zur Insel und den Gebäuden zu groß. Schau dir nochmal das Original an.“ Auf dem Playtest-Screenshot (Pixel,
hochkant) nimmt die Figur etwa **27 %** der Bildhöhe ein und steht links. Der Bauplatz daneben wirkt klein.

**Grundsatz (Lead-Vorgabe):** Die **Welt bleibt, wie sie ist** (Inselradien, Sockelpositionen, Gebäude-Collider, Reichweiten in m).
Wir **verkleinern die Figur**, stellen die **Kamera weiter weg und etwas höher** und **senken das Tempo**. So bleiben Bauplätze,
Kampf-Geometrie und Funde gültig, und die Welt wirkt trotzdem größer.

Alle Werte sind Vorschläge für `src/config/tuning.ts`. **Neu** sind `player.modelScale`, `camera.portrait` und `camera.restPitch`.
Einheiten: m, s (Simulationszeit), Grad, wo angegeben. „fh“ = Figurhöhen (Figur nach M10: **1,40 m**).

Messskript für alle Ist- und Sollwerte: `tests/measure/m10-massstab.spec.ts`. Es läuft nicht mit `test:e2e`. Aufruf:
`PW_PORT=4393 npx playwright test --config tests/measure/playwright.measure.config.ts --trace off`.

---

## 1. Abgleich mit dem Original (Project Nomads, 2002)

### 1.1 Stand der Recherche
Im Netz dieser Sitzung waren **alle Bild- und Videoquellen gesperrt**: YouTube, MobyGames (Screenshots), Wikipedia, GameSpot,
archive.org, speedrun.com, macinplay. Das Fan-Repository *wanderer*, das Spielwerte aus den Originaldaten enthalten könnte, ließ
sich nicht anhängen. Es gibt daher **keine eigenen Pixelmessungen am Original**. Ausgewertet wurden nur Auszüge aus Suchergebnissen.
Zahlen zum Original sind deshalb **Schätzungen mit Spanne** und als solche markiert. Der Abschnitt 1.4 beschreibt, wie der Product
Owner die Werte in 10 Minuten an einem Video selbst messen kann. Danach werden die Zielwerte in Stufe 2 nachgezogen.

Markierungen wie in ESSENCE: **[gesichert]** (mehrere Quellen), **[einzelne Quelle]**, **[unsicher]** (Eindruck oder abgeleitet),
**[unbekannt]**.

### 1.2 Was die Quellen hergeben
| Thema | Befund | Sicherheit / Quelle |
|---|---|---|
| Perspektive | Third-Person-Verfolgerkamera beim Laufen. Zum Bauen zoomt die Kamera in die Vogelperspektive mit Überblick über die ganze Insel. | [gesichert] – Gamezone-Test, DemoNews, GameSpot E3-2002-Eindrücke („eher wie Konsolen-Rollenspiel als PC-Strategie“) |
| Kamera-Kritik | „Probleme mit der Kamera im Third-Person-Modus“. Kein Seitwärtsgehen, nur Drehen. | [einzelne Quelle] – Gamer's Temple |
| Figur und Sprung | Die Figur kann nicht springen. Stattdessen gibt es ein Jetpack, das schwer zu kontrollieren ist. Kleine Hindernisse sind deshalb mühsam. | [einzelne Quelle] – Gamer's Temple |
| Laufen | Man läuft zu Fuß von Gebäude zu Gebäude. Die Figuren laufen unterschiedlich schnell: eine leichte Figur ist „etwas schneller“ als die anderen. | [einzelne Quelle] – deutscher Test (Suchergebnis) |
| Jetpack | „Kurzzeitig fliegen, um höherliegende Landschaften zu erreichen“, „mit dem Jetpack durch die Lüfte gleiten“. | [gesichert] – mehrere deutsche Tests |
| Insel / Bauplatz | Gebäude stehen auf festen Plätzen. „Man hat nicht viel Platz.“ Fans editierten Spielstände, um mehr bauen zu können. | [gesichert] – GameSpot-Auszug, ESSENCE 5 |
| Flugzeuge | Mit Flugzeugen werden fremde Inseln erkundet und angegriffen. Man fliegt zwischen den Inseln. Eine Insel kann Momentum auf die Figur übertragen (Speedrun-Glitch-Guide). | [gesichert] Mechanik; **Geschwindigkeiten [unbekannt]** |
| Gebäudegröße zur Figur | In keiner Quelle beschrieben. | [unbekannt] |
| Kameraabstand, FOV, Bildanteil der Figur | In keiner Quelle beschrieben. | [unbekannt] |

### 1.3 Arbeitsschätzung zum Original (vom Product Owner zu bestätigen)
Die folgende Tabelle ist **keine Messung**. Sie gibt den Eindruck wieder, den Beschreibungen und Erinnerungen an das Genre der
frühen 2000er nahelegen. Jede Zeile ist **[unsicher]**. Die Zielwerte in Abschnitt 3 hängen nicht davon ab. Sie ergeben sich aus
dem Playtest-Befund und aus der Lesbarkeit auf dem Handy. Die Schätzung dient nur dazu, die Richtung zu prüfen.

| Größe | Schätzung Original | Driftholm heute | Richtung stimmt? |
|---|---|---|---|
| Bildanteil der Figur (Bildhöhe, Laufkamera) | etwa 10–18 % | 25 % (alle Formate) | Figur zu groß |
| Kamera | deutlich hinter und über der Figur, Blick leicht nach unten | 5,2 m hinter Schulter, fast waagrecht (−8,6°) | zu nah, zu flach |
| Gebäudehöhe (Türme, Windräder) | ein Vielfaches der Figur, etwa 3–8 fh | Windrad 3,7 fh, Turm/Generator 1,5 fh | niedrige Gebäude wirken klein |
| Inselquerung zu Fuß | eher „ein Weg“ als „ein paar Schritte“, grob 15–30 s | 10,7 s gehen, 6,6 s Sprint | zu schnell |
| Flug zwischen benachbarten Inseln | einige Sekunden bis zu einer halben Minute | Heimat ↔ Mooszahn 2,2 s (Mitte zu Mitte, Reisetempo) | zu schnell |

### 1.4 Messanleitung für den Product Owner (Original-Video, 10 Minuten)
Nur ansehen und messen. Es kommt nichts aus dem Original ins Repo (keine Bilder, keine Standbilder).
1. Ein Let's Play oder Longplay der ersten Mission öffnen, auf einem Standbild **anhalten**, wenn die Figur auf ebenem Boden in
   Laufkamera steht.
2. **Bildanteil:** Figurhöhe in px ÷ Bildhöhe in px. Ziel dieser Spezifikation: 14 % auf dem Desktop.
3. **Gebäude:** Höhe eines Turms oder Windrads neben der Figur in Figurhöhen.
4. **Laufen:** Zeit stoppen, wie lange die Figur von einem Gebäude zum nächsten oder quer über die Insel läuft. Die Strecke in
   Figurhöhen schätzen (z. B. Gebäudebreiten zählen).
5. **Fliegen:** Zeit vom Abheben bis zum Erreichen der nächsten Insel. Zeit für eine volle 180°-Kurve.
6. Werte als Kommentar an diese Spezifikation. Abweichungen über 30 % zu Abschnitt 3 lösen Stufe 2c aus.

### 1.5 Was wir übernehmen, was wir ändern
| Übernehmen (Mechanik / Gefühl) | Ändern, und warum |
|---|---|
| Laufkamera hinter und über der Figur, Blick leicht nach unten. Die Insel ist im Bild, nicht nur die Figur. | **Hochformat bekommt eigene Kameraregeln** (größeres Sichtfeld). Das Original kannte nur Querformat. Bei uns ist Hochkant auf dem Handy ein Hauptfall. |
| Wege über die Insel und Flüge zwischen Inseln brauchen spürbar Zeit. | Wir behalten **Sprint** und **Sprung**. Das Original hatte keinen Sprung (Kritikpunkt „kleine Hindernisse mühsam“). Wir senken nur das Tempo. |
| Gebäude überragen die Figur deutlich. | Wir erreichen das über die **kleinere Figur**, nicht über größere Gebäude. So bleiben Sockel, Collider und Reichweiten gleich. |
| — | **Keine** Übernahme von Figurenproportionen, Modellen oder Kameradetails aus Bildern. Wir übernehmen nur Verhältnisse (Figurhöhen, Sekunden). |

---

## 2. Istwerte Driftholm (`main` 69c013c, gemessen)

Messung mit `tests/measure/m10-massstab.spec.ts` (`?test&webgl`, SwiftShader, Kamera in Ruhestellung nach dem Start). Der
Bildanteil wird aus der Kamera-Pose der Debug-API berechnet (Füße bis Hutkante 1,75 m). Auf dem Screenshot bestätigt.

| Größe | Wert | in fh (1,75 m) |
|---|---|---|
| Figur: Modell / Kapsel | 1,75 m / 1,80 m (Radius 0,35, halbe Höhe 0,55) | 1 |
| Heimatinsel: Radius min / Ø / max | 26,0 / 28,2 / 30,0 m (Durchmesser Ø 56 m) | 32 fh |
| Mooszahn (Nachbarinsel): Abstand Mitte / Kante, Höhe | 53 m / 12 m, 5 m tiefer | 30 / 7 fh |
| Sockel (Bauplatz) Durchmesser | 3,2 m | 1,8 fh |
| Gebäude-Collider-Höhe: Windrad / Pylon / Herzstein / Turm, Generator | 6,5 / 4,2 / 3,2 / 2,6 m | 3,7 / 2,4 / 1,8 / 1,5 fh |
| Gehen / Sprint (Sollwert) | 5,2 / 8,5 m/s | 3,0 / 4,9 fh/s |
| Inselquerung gemessen (52,7 m, Hügel) | **10,7 s** gehen (4,9 m/s), **6,6 s** Sprint (8,0 m/s) | |
| Sprunghöhe / Schwerkraft | 1,6 m / −24 m/s² | 0,9 fh |
| Jetpack: Steigen max, Brenndauer voll | 6 m/s, 2,2 s (≈ 13 m Steigweg) | |
| Gleiter min / Reise / max / Boost | 14 / 24 / 34 / 46 m/s | Reise 13,7 fh/s |
| Gleiter: Wenderadius bei Reisetempo (70 °/s) | 19,6 m | |
| Gleiter: Heimat → Mooszahn (Mitte zu Mitte, Reise) | 2,2 s; Kantenlücke 12 m in 0,5 s | |
| Laufkamera | Abstand 5,2 m, Pivot 1,6 m über Kapselmitte, Schulter 0,6 m, Neigung −0,15 rad, FOV 62° (vertikal, in allen Formaten) | |

**Bildanteil der Figur (Laufkamera, Ruhestellung):**
| Format | Bildanteil Höhe | Figur px | waagr. Sichtfeld | sichtbare Breite auf Höhe der Figur |
|---|---|---|---|---|
| Desktop 1280×720 | 25,3 % | 182 | 94° | 11,9 m = 6,8 fh |
| Pixel 7 hoch 412×915 | 25,3 % | 231 | **30°** | **3,0 m = 1,7 fh** |
| Pixel 7 quer 915×412 | 25,3 % | 104 | 106° | 14,9 m = 8,5 fh |

**Hauptbefund:** Das FOV ist **vertikal fest** (62°). Im Hochformat bleiben dann nur **30° waagrecht**. Auf Höhe der Figur sieht
man nur 3 m Breite. Die Figur füllt das Bild, und die Schulter-Verschiebung von 0,6 m schiebt sie deutlich aus der Mitte (wie auf
dem Playtest-Screenshot). Das ist der größte Einzelgrund für „Figur zu groß“ auf dem Handy. Die Figurgröße selbst ist der zweite.

---

## 3. Zielwerte

### 3.1 Verhältnisse (verbindlich, daraus die Zahlen)
| Verhältnis | Heute | Ziel |
|---|---|---|
| Bildanteil Figur, Desktop / Quer | 25 % | **13–15 %** |
| Bildanteil Figur, Hochkant | 25 % | **9–12 %** |
| Sichtbare Breite auf Höhe der Figur, Hochkant | 1,7 fh | **≥ 4,5 fh** |
| Inseldurchmesser | 32 fh | **40 fh** (Figur kleiner, Insel gleich) |
| Niedrige Gebäude (Turm, Generator) | 1,5 fh | **1,9 fh** |
| Windrad | 3,7 fh | **4,6 fh** |
| Inselquerung gehen / Sprint | 10,7 / 6,6 s | **15 ± 1 s / 10 ± 1 s** |
| Gleiter Heimat → Mooszahn (Mitte zu Mitte, Reise) | 2,2 s | **3,3 ± 0,3 s** |
| Gleiter: Rand der Flugzone in Reisetempo (320 m) | 13 s | **20 ± 2 s** |

### 3.2 Werte für `tuning.ts` (Stufe 1)
| Schlüssel | Alt | Neu | Begründung |
|---|---|---|---|
| `player.modelScale` (**neu**) | (1) | **0,8** | Modell 1,75 → 1,40 m. Gleichmäßig skaliert, keine neuen Proportionen. Düsenflammen und Fackeln skalieren mit. |
| `player.radius` / `halfHeight` | 0,35 / 0,55 | **0,28 / 0,42** | Kapsel 1,80 → 1,40 m, passt zum Modell |
| `player.walkSpeed` / `sprintSpeed` | 5,2 / 8,5 | **3,6 / 5,6** | Querung 15 / 10 s. In fh/s: 2,6 / 4,0, ruhiger Trab statt Rennen. Vorab gemessen: 15,4 s gehen. |
| `player.jumpHeight` | 1,6 | **1,25** | 0,9 fh wie bisher |
| `player.controller.autostepMaxHeight` / `snapToGround` | 0,45 / 0,35 | **0,38 / 0,3** | etwa im Verhältnis der Figur. Nicht unter 0,38, damit Wurzeln und Plankenkanten begehbar bleiben. |
| `player.walkBobFreq` / `walkBobHeight` / `walkBobFullSpeed` | 2,2 / 0,06 / 3 | **2,75 / 0,048 / 2,2** | Schrittweite × 0,8: Frequenz je m steigt um 1/0,8, sonst „schwebt“ die kleinere Figur. |
| `player.leanPerSpeed` | 0,015 | **0,02** | gleiche Vorlage beim Sprint wie bisher |
| `jetpack.maxRiseSpeed` / `burnPerSec` | 6 / 0,45 | **5 / 0,375** | ruhigeres Steigen. Der **Steigweg bleibt ≈ 13 m** (5 m/s × 2,67 s), damit Simse, Funde und Felsnadeln erreichbar bleiben. |
| `audio.footsteps.stepLen` | 1,4 | **1,1** | Schrittweite × 0,8 |
| `camera.distance` | 5,2 | **7,6** | |
| `camera.height` | 1,6 | **1,5** | Pivot 2,2 m über den Füßen (0,8 m über dem Kopf) |
| `camera.shoulder` | 0,6 | **0,45** | Figur näher an der Bildmitte |
| `camera.restPitch` (**neu**) und `camera.exitPitch` | −0,15 | **−0,26** (≈ −15°) | Blick leicht nach unten, die Insel liegt im Bild. Start, Respawn und Aussteigen verwenden `restPitch`. |
| `camera.fovFoot` | 62 | **60** | Querformat. Mit Abstand 7,6 vorab gemessen: 17,4 % bei Figur 1,75 m, also **≈ 14 % bei 1,40 m**. |
| `camera.crownFade.targetHeight` | 0,5 | **0,4** | Brusthöhe der kleineren Figur |
| `camera.portrait` (**neu**) | — | **{ minHFovDeg: 46, maxVFovDeg: 85, distanceMul: 1.0 }** | Bei Seitenverhältnis < 1: vertikales FOV = max(fovFoot, 2·atan(tan(minHFov/2) / aspect)), höchstens maxVFov. Pixel 7 hoch: ≈ 85° vertikal / 45° waagrecht. Gilt auch für das Gleiter-FOV (`glider.fov` als Untergrenze). Der FOV-Regler in den Einstellungen wirkt weiter auf `fovFoot`. |
| `glider.speedMin` / `speedCruise` / `speedMax` / `speedBoost` | 14 / 24 / 34 / 46 | **10 / 16 / 23 / 31** | × ≈ 0,67. Heimat → Mooszahn 3,3 s, Rand der Flugzone 20 s |
| `glider.throttleAccel` / `speedFollow` / `boostFollow` / `speedDrag` | 10 / 8 / 16 / 3 | **7 / 5,5 / 11 / 2** | gleiche Zeitkonstanten relativ zum Tempo |
| `glider.gravityExchange` | 9 | **6** | Sturzflug gewinnt relativ gleich viel Tempo |
| `glider.yawRateDeg` | 70 | **60** | Wenderadius bei Reisetempo 15,3 m (≈ 2,5 Spannweiten). Bisher 19,6 m. Ein engerer Radius wirkt bei weniger Tempo wendig, nicht zappelig. |
| `glider.windLinesFrom` | 30 | **20** | Windlinien weiter erst über Reisetempo |
| `glider.camBack` / `camUp` | 9 / 2,6 | **9 / 2,6** (unverändert) | Gleiter bleibt gleich groß. Weniger Tempo heißt weniger Nachziehen (`camSpeedLag` wirkt je m/s). |

Unverändert in Stufe 1: Inselradien, Sockelpositionen und -radius, Gebäude-Collider, alle Reichweiten in m (`interactRange`,
`boardRange`, `pickupRadius`), Turmkamera, Bauansicht, Gegnertempo, Reisetempo der Insel (`travel.speeds`), Schwerkraft.

### 3.3 Sollen Gebäude oder Bauplätze relativ größer werden?
Mit der Figur auf 1,40 m wachsen alle Gebäude relativ um 25 %. Turm und Generator kommen damit auf 1,9 fh, die Sockelscheibe auf
2,3 fh. **Vorschlag:** In Stufe 1 die Gebäude **nicht** vergrößern. Erst den Playtest abwarten. Wenn der Bauplatz danach noch klein
wirkt, folgt Stufe 2c: Darstellung von Turm und Generator × 1,15. Collider und Sockel bleiben gleich. Das betrifft nur `src/art`
und braucht keine Balance-Messung. Größere Sockel (`socketRadius`) würden Bauansicht, Deko-Abstände, Figur-Blockade und
Kuppelradien verschieben. Das lohnt sich nur, wenn es der Product Owner ausdrücklich will (offene Frage F2).

---

## 4. Auswirkungen

| Bereich | Auswirkung | Maßnahme |
|---|---|---|
| **Kollider Figur** | Die Kapsel wird kleiner. Engstellen werden leichter begehbar, die Figur stößt seltener an. `turretLogic` (Ausstiegspunkt), `geometry.ts` (Sockel-Blockade) und `pushOutMargin` lesen die Werte aus TUNING und passen sich an. | E2E: Aussteigen aus jedem Turm landet auf dem Boden. Kein Fall durch Planken (Steg, Floß, Sims K1). |
| **Bauplätze** | keine Änderung an Sockeln. Die Blockade-Distanz sinkt um 0,07 m. | Bauansicht-Tests bleiben grün |
| **Reichweiten** | Werte in m bleiben gleich. Relativ wirken sie 25 % größer (die Figur „greift weiter“). Das ist erwünscht, denn mit dem weiteren Kamerablick passt es zur Wahrnehmung. | `interactMaxHeight` 2,5 m: prüfen, ob sie bei Figur 1,40 m von Simsen aus noch greift (sollte) |
| **Sprung / Jetpack** | Sprung 1,25 m. Prüfen: alle Stellen, die bisher nur mit Sprung (ohne Jetpack) erreichbar waren. | Liste aus E2E (`m2.spec` j1, `m5-events` hop, Sims K1). Wo nötig, Jetpack-Pflicht akzeptieren oder Stufen ergänzen. |
| **Sprung Heimat → Mooszahn** | Lücke 12 m, 5 m tiefer. Mit Sprint 5,6 m/s und Jetpack (2,7 s) ≈ 15 m Weite. Gehend (3,6 m/s) ≈ 10 m: reicht **nicht**. | Abnahme A9. Wenn Sprint nicht reicht: `airControl` 0,6 → 0,75 statt Tempo zu erhöhen. |
| **Kamera** | Größerer Abstand → mehr Kamera-Kollisionen mit Stämmen und Felsen, die Kamera springt öfter nach vorn. Kronen blenden schon aus (`crownFade`). | Abnahme A6. Bei mehr als 1 Sprung je 10 s Laufen über die Insel: `collisionPadding` prüfen, Stämme in `crownFade` aufnehmen. |
| **Touch-Steuerung** | `lookSensitivity` ist in rad/px. Bei 85° FOV hochkant dreht dieselbe Wischstrecke relativ zum Bildausschnitt weniger. Auto-Sprint ab 92 % Auslenkung bleibt. | Kein Änderungsvorschlag. Playtest-Frage F4. Die Knöpfe verdecken die Figur nicht (Figur im unteren Bilddrittel, Sprungknopf rechts unten): Abnahme A5. |
| **Gamepad / Maus** | keine Änderung (rad pro Eingabe) | — |
| **Gleiter-Kampf** | Schwärmer fliegen 16 m/s, so schnell wie unsere Reise. Der Gleiter holt sie nur mit „voll“ (23) oder Boost (31) ein. Das Bord-MG (180 m/s) braucht weniger Vorhalt. | Balance in Stufe 2 (V-M10-4) |
| **Thermik (M9)** | Bei 10 m/s Mindesttempo kreist der Gleiter enger. Beim Durchflug mit 16 statt 24 m/s bleibt er länger im Kern und gewinnt mehr Höhe. | V2 und V21 neu messen. Wahrscheinlich `ember.thermal.glider.lift` senken oder `maxClimb` halten. |
| **Autopilot / Landen** | Das Tor in 45 m Abstand und mit 18 m Radius ist für 24 m/s ausgelegt. Bei 16 m/s dauert der Endanflug 50 % länger, die Lenkung ist relativ straffer. | E2E-Landung (`m3-glider.spec`), `m3glider.test` (Landezeit ≤ Weg/Reise + 7 s skaliert mit) |
| **Missionen und Zeiten** | Wege zu Fuß (Turm zu Turm, Reparatur, Kern zurücktragen) dauern ~45 % länger. Gleiterphasen (M7 Kernjagd, M9 Siegel, M10 Phase 2) dauern länger. Missionsdauern und Herz-Werte verschieben sich. | Stufe 2: V-Messungen in 4.1 |
| **Animation** | Der Laufzyklus hängt an `walkPhase += dt · speed · walkBobFreq`. Die neue Frequenz ergibt beim Gehen ≈ 1,6 Laufzyklen/s (heute 1,8), passend zur kürzeren Schrittweite. | Abnahme A10 (keine gleitenden Füße) |
| **Audio** | Schrittabstand 1,1 m. Der Fahrtwind des Gleiters (`travelWindGain` bis 12 m/s) bleibt. | — |
| **Speicherstand** | keine neuen gespeicherten Daten | keine Versionsänderung |

### 4.1 V-Messungen, die erneut geprüft werden müssen (Balance-Harness, `npm run balance`)
**V1-Bitgleichheit wird bewusst gebrochen.** Neue Referenz ist der Commit von Stufe 1. Zur Kontrolle, dass nur Tempo und Größe
wirken:
- **Szenarien ohne Figur und Gleiter** (Wellen mit Automatik-Türmen, M3.1/M4/M5-Teilstücke ohne Bot-Wege, Sturm, Hinterhalt) müssen
  **bitgleich** zu 69c013c bleiben. Eine Abweichung dort ist ein Fehler, keine Balance-Folge.
- **Neu zu messen** (Ziele aus den jeweiligen Specs bleiben gültig, wo nicht anders genannt):

| # | Quelle | Was | Erwartung nach Stufe 1 |
|---|---|---|---|
| V-M10-1 | M7 Kernjagd (`m7.test` Weg-Modell `20 / walkSpeed`, Gleiter in Reise) | Missionsdauer, geraubte Kerne | länger. Kerne ggf. mehr verloren → `enemies.*.carryAway` prüfen |
| V-M10-2 | M9 V2 Thermik | Steigen beim Kreisen 5–9 m/s; Durchflug 10–16 m | Durchflug wahrscheinlich > 16 m → Lift oder Kernradius anpassen |
| V-M10-3 | M9 V3 Figur + Jetpack in Säule | ≥ 2,5 × ohne Säule; 25 m mit ≤ 60 % Treibstoff | Steigweg gleich, Dauer länger: prüfen |
| V-M10-4 | M9 V14/V15, V16/V17 (Siegel, Esse Phase 2 mit Gleiter) | Sieg, Dauer, Gleiterverluste | Dauer +10–25 %. Ziele halten, sonst Gegner-HP senken, nicht das Tempo zurückdrehen |
| V-M10-5 | M9 V21 Steigfund (Gleiter-Bot in Säule) | Bergungsquote | Volle Fahrt der Insel (12 m/s) gegen Gleiter-Reise 16 m/s: knapp. Muss ≥ 6/10 bleiben |
| V-M10-6 | M9 V26 Kapitel-2-Länge | Σ 100–160 min | höchstens +15 % |
| V-M10-7 | `m3glider.test` (Wenderadius, Landezeit), `movement.test` | lesen TUNING, sollten grün bleiben | rot = Logikfehler |

Feste Zahlen in E2E, die angepasst werden: `m1.spec` (5,2 / 8,5 / 1,6 m), `m2.spec` (Sprunghöhe 1,6), `docs/specs/M1` A1/A2/A5.
Sie sollen künftig aus `TUNING` lesen.

---

## 5. Abnahmekriterien

| # | Prüfung | Ziel |
|---|---|---|
| A1 | Bildanteil Figur, Desktop 1280×720, Ruhestellung (Messskript) | **13–15 %** der Bildhöhe |
| A2 | Bildanteil Figur, Pixel 7 quer 915×412 | 13–15 % |
| A3 | Bildanteil Figur, Pixel 7 hoch 412×915 | **9–12 %**; waagr. Sichtfeld ≥ 44°; sichtbare Breite auf Höhe der Figur ≥ 4,5 fh (6,3 m) |
| A4 | Figur in Ruhestellung waagrecht | Kopfmitte innerhalb 40–60 % der Bildbreite (alle drei Formate) |
| A5 | Touch hochkant und quer, Knopfgröße 100 % und 150 % | kein Bedienelement überdeckt die Figur (`hudRects` gegen projizierte Figurbox) |
| A6 | 10 s Laufen quer über die Heimatinsel durch die Baumgruppe | Kamera springt ≤ 1-mal nach vorn (Abstand fällt in einem Bild um > 1 m) |
| A7 | Gehgeschwindigkeit eben / Sprint | 3,6 ± 0,1 / 5,6 ± 0,1 m/s |
| A8 | Inselquerung West → Ost (Messskript) | gehen **15 ± 1 s**, Sprint **10 ± 1 s** |
| A9 | Sprung + Jetpack mit Sprint von der Heimatinsel zum Mooszahn (kürzeste Lücke, volle Tankfüllung) | gelingt in 10/10 Versuchen (Bot, Seeds 1–10) |
| A10 | Laufzyklus | keine sichtbar gleitenden Füße (Sichtprüfung PO) |
| A11 | Sprunghöhe | 1,25 ± 0,1 m |
| A12 | Jetpack: Steigweg mit voller Füllung aus dem Stand | 13 ± 1,5 m (heute ≈ 13 m) |
| A13 | Gleiter in Reise, Heimat-Mitte → Mooszahn-Mitte waagrecht | **3,3 ± 0,3 s** |
| A14 | Gleiter-Wenderadius bei Reise, volle Lage | 15,3 ± 1 m |
| A15 | Szenarien ohne Figur und Gleiter (siehe 4.1) | bitgleich zu 69c013c |
| A16 | Alle Unit-, E2E- und Balance-Tests | grün (feste Zahlen auf TUNING umgestellt) |
| A17 | Leistung Pixel 7 | Bildrate ≥ M9-Stand (weiterer Blick = mehr im Bild): FPS-Abfall ≤ 5 % in der M9-Leistungsszene |

---

## 6. Stufenplan

### Stufe 1 – Werte und Kamera (gameplay-engineer, ≈ 1 Tag)
1. Die Werte aus 3.2 in `tuning.ts` übernehmen.
2. `player.modelScale` im Figurmodell anwenden (Wurzelknoten skalieren; Fußpunkt bleibt auf dem Kapselboden).
3. `camera.restPitch` einführen (Start, Respawn, Aussteigen).
4. Hochformat-FOV nach `camera.portrait` im `cameraRig` (Lauf- und Gleiterkamera), bei `resize` neu berechnen.
5. Feste Testzahlen auf `TUNING` umstellen (m1/m2-Spec).
6. Messskript laufen lassen und A1–A4, A7, A8, A11–A14 in `docs/qa/M10.md` eintragen.
7. Preview-Deploy → **Playtest PO** auf dem Handy (hoch und quer). Fragen F1–F5 abfragen.

### Stufe 2 – Balance neu messen und nachjustieren (systems-engineer + game-designer)
- **2a:** `npm run balance` vor/nach. A15 prüfen (bitgleich ohne Figur und Gleiter). V-M10-1 bis V-M10-7 messen.
- **2b:** Nachjustieren **über Gegner, Lift und Zeiten, nicht über das Lauf- oder Flugtempo**. Reihenfolge: Thermik-Lift (V2,
  V21), M7 Kernraub-Tempo, Gegner-HP in Gleiterphasen. Missionsdauern dürfen um bis zu +15 % steigen.
- **2c (bedingt):** Nur wenn der Playtest „Bauplatz wirkt noch klein“ ergibt oder die Original-Messung (1.4) mehr als 30 %
  abweicht: Darstellung niedriger Gebäude × 1,15 (nur `src/art`), Kamera-/Tempowerte um höchstens einen Schritt nachziehen.

---

## 7. Offene Fragen an den Product Owner (je mit Vorschlag)

| # | Frage | Vorschlag |
|---|---|---|
| F1 | Kannst du an einem Original-Video die Werte aus 1.4 messen (Bildanteil, Gebäude in Figurhöhen, Querungs- und Flugzeit)? Die Quellen waren für uns gesperrt. Alternativ: YouTube, MobyGames und Wikipedia für die Sitzung freigeben. | Messen oder Freigabe, dann Stufe 2c entscheiden |
| F2 | Sollen **Bauplätze** selbst größer werden (Sockel, mehr Abstand), oder reicht es, dass die Figur kleiner ist? | Erst Figur kleiner (Stufe 1), dann entscheiden |
| F3 | Hochkant: ist ein weites Sichtfeld (≈ 85° vertikal) angenehm, oder lieber weniger FOV und dafür mehr Kameraabstand? | 85° / Abstand 1,0×. Wenn es „fischaugig“ wirkt: 75° und `distanceMul` 1,2 |
| F4 | Fühlt sich Gehen mit 3,6 m/s richtig an, oder soll der Unterschied zwischen Gehen und Sprint größer sein (z. B. 3,2 / 6,0)? | 3,6 / 5,6 testen |
| F5 | Soll der Sprung zum Mooszahn auch **gehend** (ohne Sprint) gelingen? | Nein: Sprint + Jetpack ist ein kleiner Kniff. Sonst `airControl` erhöhen. |
| F6 | Soll die **Insel-Reise** (Himmelskarte, 4–12 m/s) auch langsamer werden? Sie war nicht Teil des Feedbacks. | Unverändert lassen |

---

## Quellen
Alle Quellen nur über Auszüge aus Suchergebnissen ausgewertet. Ein direkter Abruf war im Netz der Sitzung gesperrt.
- [GameSpot – E3 2002 Impressions](https://www.gamespot.com/articles/e3-2002project-nomads-impressions/1100-2867746/)
- [GameSpot – Project: Nomads Review](https://www.gamespot.com/reviews/project-nomads-review/1900-2896666/)
- [Gamer's Temple – Review](https://www.gamerstemple.com/game-reviews/pc/375/project-nomads-review)
- [Gamezone.de – Test](https://www.gamezone.de/Project-Nomads-Spiel-28624/Tests/Project-Nomads-im-Gamezone-Test-988806/)
- [DemoNews – Test](https://www.demonews.de/games/spieletests/project-nomads/)
- [macinplay.de – Preview](https://macinplay.de/spiele-tests/macintosh-games/project-nomads-preview/)
- [maybemattis.de – Review](https://maybemattis.de/review/project-nomads)
- [PC Games – „Kompromissloser Genre-Mix“](http://www.pcgames.de/aid,79691)
- [Speedrun.com – Guide / Glitch Guide](https://www.speedrun.com/project_nomads/guides/tkzh9)
- [8Gamers – Walkthrough (Flugzeug zwischen Inseln)](http://8gamers.net/article/view/158861/)
- [StrategyWiki – Project Nomads](https://strategywiki.org/wiki/Project_Nomads)
- [archive.org – Project Nomads mit Mods (verweist auf Walkthrough-Playlist)](https://archive.org/details/project-nomads-with-mods)
