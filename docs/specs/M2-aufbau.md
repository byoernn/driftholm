# M2 – Aufbau

**Ziel:** Die Insel wird zum eigenen Zuhause, das man ausbaut. Der Spieler findet Relikte, baut auf festen Sockeln,
sieht Energie fließen und trifft erste Layout-Entscheidungen. Bauen soll sich **handwerklich und befriedigend**
anfühlen (Gerüst, Hammer, Glocke) und darf nie in eine Sackgasse führen.
Alle Werte stehen in `src/config/tuning.ts` (Blöcke `energy`, `wind`, `build`, `relics`, `neighborIsland`, `save`).
Einheiten: Energie in **E**, Raten in E/s, Zeiten in s, Winkel in Grad; Polarwinkel immer `atan2(z, x)`.

---

## 1. Umfang

**Drin**
- 8 Sockel auf der Heimatinsel; die 2 bestehenden Geschütztürme stehen auf Sockel 0 und 1.
- 4 Gebäudetypen: Windrad, Generator, Geschützturm, Schildpylon – je als Kristall- oder Glut-Variante.
- Energie als einzige Ressource: Speicher, Erzeugung, Verbrauch (Bau, Turmschüsse, Schildpylon), Flaute-Regeln.
- Globaler Wind `wind(t)` (deterministisch), treibt Windräder und darf den Wind-Sound modulieren.
- 6 Relikte zum Finden: 3 auf der Heimatinsel, 3 auf **einer neuen, begehbaren Nachbarinsel** (per Jetpack erreichbar).
- Radial-Baumenü für Maus/Tastatur, Gamepad und Touch; Bauen, Umbauen, Abriss, Bauabbruch.
- HUD: Energieleiste mit Bilanz, Wind-Wimpel, Relikt-Inventar, Sockel-Markierungen, Gebäudezustand.
- Prozedurale Bau-Sounds, Gerüst-Animation, drehende Windräder.
- Spielstand in `localStorage`.
- Debug-API-Erweiterungen für QA.

**Explizit NICHT drin (kommt später)**
- Keine Gegner/Wellen, kein Herzstein-Objekt, keine Niederlage (M3). Gebäude-Schaden gibt es nur über die Debug-API.
- Keine automatisch feuernden Türme (M3). Nur der vom Spieler besetzte Turm schießt.
- Kein Gleiter, kein Hangar, kein Flakturm, kein Reparaturschrein, kein Leitstand (M3/M4).
- Keine Wirkung der Schildkuppel gegen Schaden (Werte vorgemerkt, wirksam ab M3); in M2 ist sie sichtbar und verbraucht Energie.
- Insel bewegt sich nicht; Heimat- und Nachbarinsel wippen **nicht** (statische Collider).
- Kein Tastenbelegungs-Menü (M4).
- **Bleibt:** Übungsballons, Punktezähler, alles aus M1.

---

## 2. Datenmodell

### 2.1 Gebäude (`TUNING.build.buildings`)

| Typ (`id`) | Zweck | Baukosten | Bauzeit | HP | Erzeugung / Verbrauch | Kollision (Zylinder r × h) |
|---|---|---|---|---|---|---|
| Windrad (`windmill`) | günstiger Erzeuger, schwankt mit dem Wind | 20 E | 6 s | 150 | **+1,5 E/s × wind(t)** (0,6 … 1,5; Mittel ≈ 1,05) | 0,9 × 6,5 m |
| Generator (`generator`) | verlässliche Grundlast + Speicher | 45 E | 10 s | 250 | **+1,2 E/s** konstant, **+100 Kapazität** | 1,3 × 2,6 m |
| Geschützturm (`turret`) | bemannbarer Turm (Verhalten wie M1) | 40 E | 8 s | 300 | **0,25 E pro Schuss** (≈ 2,3 E/s bei Dauerfeuer), kein Ruheverbrauch | 1,45 × 2,6 m (wie M1) |
| Schildpylon (`pylon`) | Schutzkuppel r = 12 m (Wirkung ab M3) | 50 E | 10 s | 200 | **−1,0 E/s**, solange eingeschaltet | 0,8 × 4,2 m |

**Glut-Variante** (stärker, einmalig; Multiplikatoren in `TUNING.build.glut`):
- Windrad, Generator: Erzeugung × 1,5 (Windrad 2,25 × wind, Generator 1,8 E/s). Generator-Kapazität bleibt +100.
- Geschützturm: Hitze pro Schuss × 0,7 (≈ 53 Schuss bis Überhitzung statt 38), HP × 1,5 (450).
- Schildpylon: Kuppelradius × 1,3 (15,6 m), Verbrauch unverändert.
- Baukosten und Bauzeit wie Kristall.

**Zustände eines Sockels:** `empty` → `building` (Fortschritt 0…1) → `ready` → (`demolishing` 0…1 → `empty`).
`ready`-Gebäude haben `hp` (0…max) und Pylone zusätzlich `on` (bool) und `powered` (bool).

### 2.2 Relikte (`TUNING.relics`)

Ein Relikt ist der **Bauplan genau eines Gebäudetyps** in einer Variante. Inventarschlüssel: `"<typ>:<variante>"`, z. B. `windmill:crystal`.

| Variante | Farbe | Beim Bau | Beim Abriss (fertiges Gebäude) | Bei Zerstörung (HP 0) | Bei Bauabbruch |
|---|---|---|---|---|---|
| **Kristall** (`crystal`) | Blau | Relikt wird gebunden (−1 Inventar) | Relikt sofort zurück | Relikt kehrt nach **20 s** zurück (fliegt sichtbar als Funke zum Inventar) | Relikt zurück |
| **Glut** (`glut`) | Rot/Orange | Relikt wird gebunden | **Relikt verloren** (doppelte Bestätigung, s. 5.4) | Relikt verloren | Relikt zurück (Bau war nicht fertig) |

Startinventar (frischer Spielstand): **1 × Kristall-Windrad**. Die vorgebauten Türme auf Sockel 0/1 gelten als Kristall-Türme (Abriss gibt 2 Kristall-Turm-Relikte).

### 2.3 Sockel (`TUNING.build.sockets`)

8 Sockel, Mindestabstand Mitte–Mitte ≥ 8 m. Sockel 0/1 = bestehende Turmplätze aus M1; die übrigen liegen auf einem Ring r = 14 m.

| ID | x | z | Polar (r, °) | Start |
|---|---|---|---|---|
| 0 | 11,00 | −9,00 | 14,2 / −39,3 | Geschützturm (Kristall), fertig |
| 1 | −12,00 | 6,00 | 13,4 / 153,4 | Geschützturm (Kristall), fertig |
| 2 | 13,52 | 3,62 | 14 / 15 | leer |
| 3 | 5,92 | 12,69 | 14 / 65 | leer |
| 4 | −4,79 | 13,16 | 14 / 110 | leer |
| 5 | −13,16 | −4,79 | 14 / 200 | leer |
| 6 | −5,92 | −12,69 | 14 / 245 | leer |
| 7 | 3,62 | −13,52 | 14 / 285 | leer |

- **Höhe:** Unterkante = `heightAt(x, z) − 0,15` (wie M1-Türme). Der Sockel ist eine **waagerechte Steinscheibe** r = 1,6 m, Höhe 0,3 m, mit eigenem Zylinder-Collider; er gleicht Hangneigung aus (Scheibe darf an der Hangseite tiefer in den Boden ragen).
- Gebäude stehen **auf** der Scheibe (Gebäude-y = Sockel-Oberkante). Der M1-Turm ersetzt seinen bisherigen Steinfuß durch Sockel + Turm; die Reichweite aus A10 (≤ 4,0 m Mitte–Mitte, ≤ 2,5 m Höhe) gilt unverändert **für alle Sockel**.
- `decorateIsland` bekommt alle 8 Sockel mit r = 4,5 m und alle Heimat-Relikte mit r = 2 m als `avoid`.
- Turmwechsel (Q/Tab/LB/RB) läuft nur über **fertige** Türme in Sockel-ID-Reihenfolge. Gibt es keinen fertigen Turm, ist kein Turm-Modus möglich.

---

## 3. Energie-Ökonomie

### 3.1 Werte (`TUNING.energy`)

| Größe | Wert |
|---|---|
| Startspeicher | 60 E |
| Grundkapazität | 100 E (+100 je Generator) |
| Grundstrom der Insel | +0,5 E/s, immer (keine Sackgasse möglich) |
| Bilanzanzeige | exponentiell geglättet, Zeitkonstante 1,0 s |

### 3.2 Wind (`TUNING.wind`)
`wind(t) = clamp(0,7 + 0,2·sin(2π t/47) + 0,1·sin(2π t/13 + 1,3), 0,4, 1,0)`, `t` = Spielzeit (`state().time`, läuft in der Pause nicht).
Wind weht aus 250°; alle Windradköpfe drehen sich mit 30°/s dorthin. Debug: `setWind(v)` überschreibt, `setWind(null)` gibt frei.

### 3.3 Ablauf je Physikschritt (h = 1/60 s), in dieser Reihenfolge
1. **Erzeugung:** `stored += h · (baseIncome + Σ Windrad·wind + Σ Generator)`; dann `stored = min(stored, capacity)`.
2. **Schildpylone** (eingeschaltet): je `drain · h` abziehen. Reicht der Speicher nicht, wird `stored = 0` und **alle** Pylone gehen auf `powered = false` (Kuppel erlischt). Sie gehen automatisch wieder an, sobald `stored ≥ 10` (Hysterese `pylonRestartAt`) – nur wenn der Spieler sie nicht ausgeschaltet hat.
3. **Turmschüsse:** Pro Schuss `0,25 E`. Ist `stored < 0,25`, schießt der Turm im **Notbetrieb**: Schussabstand × 3 (0,33 s ≈ 3 Schuss/s), keine Energie, Hitze pro Schuss unverändert. Der Turm wird also nie ganz nutzlos.
4. **Bau** (alle Sockel im Zustand `building`, gleichrangig): Wunsch je Bau = `cost / buildTime · h`. Verfügbar ist der Speicher; reicht er nicht für alle, wird anteilig verteilt. Fortschritt += `gezogen / cost`. Ist nichts verfügbar, steht der Bau (**„pausiert“**). Folge: bei leerem Speicher läuft der Bau genau so schnell, wie Energie hereinkommt.
5. Abriss kostet keine Energie.

`starved = stored < 0,01 und (Bau wartet oder Pylon ohne Strom oder Turm im Notbetrieb)`.
Kapazität sinkt beim Abriss eines Generators; überschüssige Energie verfällt (`stored = min(stored, capacity)`).

### 3.4 Rechnung „geht es sich aus?“
- **Start:** 60 E, Einnahme 0,5 E/s. Windrad bauen (20 E über 6 s): Speicher ≈ 60 − 20 + 3 = 43 E. Einnahme danach ≈ 0,5 + 1,05 = **1,55 E/s**.
- **Generator** (Relikt H1, 45 E): ab 43 E sofort baubar (zieht 4,5 E/s, 10 s; Einnahme deckt den Rest). Danach **2,75 E/s**, Kapazität 200.
- **Ein Turm im Dauerfeuer:** 38 Schuss · 0,25 = 9,5 E in 4 s, dann 1,35 s Abkühlung → Mittel ≈ **1,8 E/s** < 2,75 E/s. Ein bemannter Turm leert den Speicher also nicht.
- **Volle Insel** (realistisches Beispiel: 2 Türme vorgebaut + Turm H2, Windrad K, Windrad G (H3), Windrad K (N3), Generator, Pylon):
  Einnahme 0,5 + 0,7·(1,5 + 2,25 + 1,5) + 1,2 ≈ **5,4 E/s**, Pylon −1,0 → **+4,4 E/s** Überschuss. Gesamtbaukosten 20+20+20+45+40+50 = 195 E ≈ 60 E Start + ~2,5 min Einnahmen → der Ausbau ist in **≈ 5–8 min** Spielzeit inkl. Relikt-Suche schaffbar.
- **Spannung für M3:** 3 Türme Dauerfeuer (≈ 5,4 E/s) + Pylon (1 E/s) übersteigen die Einnahme; 200 E Speicher reichen dann ≈ 3 min. Genau dieses Abwägen (Erzeuger vs. Verteidigung auf knappen Sockeln) ist gewollt.
- **Sockel-Knappheit:** 2 vorgebaute + 7 auffindbare Gebäude = 9 Gebäude für 8 Sockel → mindestens eine Entscheidung ist erzwungen.

---

## 4. Relikte finden

### 4.1 Nachbarinsel „Mooszahn“ (neu, begehbar)
- Erzeugt mit `createIsland(seed 41, radius 12, { plateau 1,0, depth 14 })`, **mit Trimesh-Collider** (wie Heimatinsel), dekoriert mit `decorateIsland` (eigener Seed, Relikt-Plätze r = 2 m frei halten).
- Richtung 135° von der Heimatinselmitte, **4 m tiefer** (`yOffset −4`).
- Abstand: Mittelpunkt so legen, dass der **kürzeste Kante-zu-Kante-Abstand entlang der Verbindungslinie 12 m ± 1** beträgt (mit den `edge()`-Radien beider Inseln in dieser Richtung berechnen, nicht mit dem Nennradius).
- **Erreichbarkeit (aus M1-Werten):** Ein Sprung allein trägt ≈ 9 m bis 4 m Fallhöhe → reicht **nicht**. Sprint + Sprung + Jetpack (Gipfel +15 m, 2,3 s Brenndauer) trägt > 25 m → **großzügig erreichbar**. Rückweg (4 m hoch, 12 m weit) ebenfalls bequem mit Jetpack.
- Absturz zwischen den Inseln: Respawn wie M1 (y < −80 → nach 3 s am Startpunkt der Heimatinsel).
- Die 7 fernen Deko-Inseln bleiben Deko ohne Collider.

### 4.2 Fundorte (`TUNING.relics.spawns`, Polar relativ zur jeweiligen Inselmitte, y = Boden + 1,0 m)

| ID | Insel | r / Winkel | Relikt | Gedanke |
|---|---|---|---|---|
| H1 | Heimat | 21 m / 40° | Kristall-Generator | am Rand, gut sichtbar – erstes Erfolgserlebnis |
| H2 | Heimat | 19 m / 230° | Kristall-Geschützturm | hinter Bäumen auf der Rückseite |
| H3 | Heimat | 7 m / 300° | Glut-Windrad | nah am Start, aber zwischen Felsen |
| N1 | Mooszahn | 3 m / 0° | Kristall-Schildpylon | Belohnung für den ersten Sprung |
| N2 | Mooszahn | 6 m / 120° | Glut-Geschützturm | |
| N3 | Mooszahn | 7 m / 240° | Kristall-Windrad | |

### 4.3 Aussehen und Aufsammeln
- Relikt = schwebender, facettierter Körper (Kristall: kühles Blau, klare Kanten; Glut: Orange `#ff8a3c` mit glühenden Rissen) in einer **Messing-Fassung**, darin ein kleines Prägesymbol des Gebäudetyps. Wippt ± 0,25 m mit 0,6 Hz, dreht 40°/s.
- Nicht gefundene Relikte haben eine schmale, weiche **Lichtsäule** (14 m hoch, sichtbar bis 60 m), damit man sie von der Heimatinsel aus auf Mooszahn sieht.
- **Automatisch beim Drüberlaufen:** horizontal ≤ 1,2 m und vertikal ≤ 2,0 m zwischen Spielermitte und Relikt. Auch im Flug (Jetpack).
- Feedback: Relikt fliegt 0,3 s in Richtung Spieler und verschwindet, Klang (Kristall: Glasglöckchen; Glut: Knistern + warmer Ton), Hinweis-Toast 2,5 s „Kristall-Relikt: Windrad“, Inventar-Zähler pulsiert.
- Gesammelte Relikte bleiben weg (auch nach Neuladen, s. 8).

---

## 5. Bauen

### 5.1 Neue Eingabe-Aktionen (`src/input`)
| Aktion | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| `interact` (wie M1) | E | Y (3) | Kontextknopf |
| `buildMenu` (neu, direkt öffnen) | B | – (Y halten) | Knopf „Bauen“/„Umbau“ (`TOUCH_CODES.build = 'TouchBuild'`) |
| `menuConfirm` | LMB, E | A (0) | Tippen auf Segment |
| `menuCancel` | RMB, Esc*, B | B (1) | Tippen außerhalb / auf ✕ in der Mitte |
| `menuVariant` | R, Mausrad | X (2) | Tippen auf Varianten-Chip in der Mitte |

\*Esc gibt den Pointer-Lock frei → Pause; die Pause schließt das Menü wie Abbrechen.

### 5.2 Ablauf am Sockel
1. **Annähern:** In Reichweite (≤ 4,0 m Mitte–Mitte, ≤ 2,5 m Höhe; bei mehreren der nächste) leuchtet der Messingring des Sockels auf, Kontext-Hinweis erscheint:
   - leerer Sockel: `[E] Bauen` (Gamepad `[Y]`), Touch-Knopf „Bauen“.
   - fertiger Turm: `[E] Turm besetzen · [E halten] Umbau`; Touch: Kontextknopf „Turm besetzen“ + Knopf „Umbau“.
   - fertiger Pylon: `[E] Schild an/aus · [E halten] Umbau`; Touch: „Schild an“/„Schild aus“ + „Umbau“.
   - Windrad/Generator: `[E] Umbau` (tippen genügt); Touch: „Umbau“.
   - im Bau: `[E] Baustelle` → Menü mit „Bau abbrechen“.
2. **Menü öffnen:**
   - Leerer Sockel, Windrad, Generator, Baustelle: E/Y **drücken** öffnet sofort.
   - Turm/Pylon: E/Y **tippen** (Loslassen < 0,35 s) = Benutzen (Einsteigen bzw. Schild schalten), ausgelöst beim **Loslassen**. E/Y **halten ≥ 0,35 s** öffnet das Menü noch während des Haltens.
   - B (Tastatur) bzw. Touch-Knopf öffnet immer sofort.
3. **Gebäude wählen** (5.3) → **Bau läuft:** Relikt wird gebunden, Gerüst erscheint sofort, Fortschritt nach 3.3 (4). Der Spieler kann weggehen; mehrere Baustellen gleichzeitig sind erlaubt.
4. **Fertig:** Gebäude erscheint, Glocke, Staubring. Steht der Spieler im Gebäude-Collider, wird er radial 0,5 m hinter den Rand geschoben (nie hineinbauen, nie festklemmen).

### 5.3 Radialmenü
- **Form:** Ring um die Bildschirmmitte, Außenradius = clamp(0,3 · min(Breite, Höhe), 110, 170) px, Innenradius 40 %. **6 Segmente à 60°**, Segment 0 oben (Mitte bei 0°), im Uhrzeigersinn:
  `0 Geschützturm · 1 Windrad · 2 Generator · 3 Abriss · 4 Schildpylon · 5 (leer, in M2 nicht gezeichnet)`.
  Feste Plätze für Muskelgedächtnis.
- **Welt läuft weiter** (keine Pause, keine Zeitlupe). Solange das Menü offen ist: keine Bewegung (Spieler bremst normal ab), keine Kameradrehung, kein Schießen, kein Sprung. Touch-Stick und Blick-Wischen sind deaktiviert, übrige Touch-Knöpfe ausgeblendet.
- **Mitte (Infofeld)** zeigt fürs markierte Segment: Name, Variante (Chip „Kristall n / Glut n“), Baukosten, Bauzeit, Erzeugung/Verbrauch, bei Abriss die Rückgabe („+10 E, Kristall zurück“ / „Glut geht verloren“). Ohne Markierung: Sockel-Nr. und aktuelles Gebäude. Auf Touch zusätzlich ein ✕ (Abbrechen).
- **Auswählen**
  - Maus: virtueller Cursor aus den rohen Maus-Deltas (px, ohne Empfindlichkeit), auf Außenradius begrenzt; markiert ist das Segment in Cursor-Richtung, sobald |Cursor| ≥ 30 px. Bestätigen: LMB oder E drücken; **wurde mit E-Halten geöffnet, bestätigt das Loslassen von E** das markierte Segment (ohne Markierung bleibt das Menü offen).
  - Gamepad: linker **oder** rechter Stick (der stärker ausgelenkte), Auswahl ab Auslenkung 0,5; markiertes Segment bleibt markiert, wenn der Stick zurückfedert. Bestätigen: A, oder Loslassen von Y (wenn per Halten geöffnet). B bricht ab.
  - Touch: Tippen auf ein Segment = sofort bestätigen. Kürzeste Segmentkante ≥ 64 px. Tippen außerhalb des Rings oder auf ✕ = Abbrechen.
- **Variante:** Standard ist Kristall, wenn vorhanden, sonst Glut. R / Mausrad / X / Chip wechselt (nur wenn beide vorhanden).
- **Ausgegraut** (Deckkraft ≤ 0,45, Symbol entsättigt, kleines Schloss): kein Relikt des Typs im Inventar („Kein Relikt – finde eines“); gleicher Typ+Variante wie schon gebaut („Steht schon hier“); Abriss bei leerem Sockel. Bestätigen auf Ausgegrautem: nichts passiert, dumpfes Doppelklopfen, Segment wackelt 0,2 s, Begründung im Infofeld. **Energie graut nie aus** – zu wenig Energie verlangsamt nur den Bau; das Infofeld zeigt dann bernsteinfarben „Speicher reicht nicht – Bau dauert länger“.
- **Öffnen/Schließen:** 0,12 s Aufklapp-Animation (Skalierung 0,85 → 1, Ausblenden umgekehrt). Kontext-Hinweis zeigt im Menü: `[Maus] Wählen · [LMB] Bauen · [R] Variante · [RMB] Abbrechen` (Gamepad entsprechend).
- Verlässt der Sockel die Reichweite (z. B. Respawn), schließt das Menü (= Abbrechen).

### 5.4 Abriss, Umbau, Abbruch
- **Abriss** (Segment 3) eines fertigen Gebäudes: 2,0 s (Gerüst-Animation rückwärts), danach Sockel leer, **+50 % der Baukosten** zurück (gedeckelt durch Kapazität), Relikt nach Tabelle 2.2. Wer im besetzten Turm sitzt, kann ihn nicht abreißen (Menü nur zu Fuß).
- **Glut-Abriss:** erste Bestätigung färbt das Segment signalrot mit „Glut geht verloren – nochmal bestätigen“; zweite Bestätigung innerhalb 3 s reißt ab, sonst zurückgesetzt.
- **Umbau:** anderes Gebäude auf bebautem Sockel wählen = Abriss (2 s, Rückgabe wie oben, Glut-Doppelbestätigung) und anschließend automatisch Bau des neuen Gebäudes.
- **Bauabbruch** (Segment 3 an einer Baustelle, Text „Bau abbrechen“): sofort, Relikt zurück (beide Varianten), 50 % der bereits gezogenen Energie zurück.
- **Zerstörung** (HP 0, in M2 nur `damage()`): Gebäude fällt in sich zusammen (Bretter-Partikel), Sockel leer, Relikt nach 2.2.

---

## 6. HUD

| Element | Ort | Verhalten |
|---|---|---|
| **Energieleiste** | oben Mitte, 220 px breit | Messing-Füllung (`#c9a24a`) im dunklen Holzrahmen; Text „84 / 200“; Bilanz „+1,6/s“ in Grasgrün (`#a9c35a`) bzw. „−0,8/s“ in Signalrot (`#c8452f`), geglättet (1 s). Bei `starved`: Rahmen pulsiert rot (1 Hz). Immer sichtbar (zu Fuß und im Turm). |
| **Wind-Wimpel** | links neben der Leiste | kleiner Stoffwimpel, flattert schneller und steht steiler bei mehr Wind |
| **Relikt-Inventar** | unter der Energieleiste | je vorhandenem Typ ein Symbol mit blauer und roter Zahl; Typen mit 0/0 ausgeblendet; pulsiert bei Zugang |
| **Sockel in der Welt** | Welt | Sockelscheibe immer sichtbar. Leere Sockel: schwach glimmende Rillen + schwebende Messing-Raute bis **25 m** Entfernung. In Reichweite: Ring leuchtet, Raute hebt sich. |
| **Baufortschritt** | über der Baustelle | Ring 0–100 %, immer sichtbar bis 40 m; bei „pausiert“ blinkt ein kleines Sanduhr-Symbol |
| **Gebäudezustand** | über dem Gebäude | HP-Leiste nur wenn beschädigt oder Spieler ≤ 8 m. Pylon ohne Strom: Kuppel aus, Blitz-Symbol durchgestrichen. Turm im Notbetrieb: Hitzeleiste bekommt gestrichelten Rand + Text „Notbetrieb“. |
| **Toast** | unten Mitte über dem Kontext-Hinweis | Relikt gefunden, „Bau fertig: Windrad“, 2,5 s |

Touch: Energieleiste und Inventar kollidieren nicht mit Pause (oben links) und Kontextknopf (oben rechts). Der neue Knopf „Bauen“/„Umbau“ sitzt direkt unter dem Kontextknopf.

---

## 7. Feedback und Look

### 7.1 Formsprache (eigene Handschrift, keine Vorlage aus bestehenden Spielen)
Grundidee: **„Werkstatt der Inselbewohner“** – alles wirkt zusammengezimmert, geflickt, liebevoll; Holz trägt, Segeltuch fängt, Messing verbindet, Stein gründet. Warme Palette aus ART-DIRECTION, Akzentfarbe je Variante (Kristall: kühles Blau in Fassungen; Glut: glühende Nähte `#ff8a3c`).
- **Sockel:** runde, leicht unebene Steinplatte aus 6 Segmenten, Messing-Ring in die Fugen gegossen, eingeritzte Wellenlinien (Wind-Ornament).
- **Windrad:** dreibeiniger Holzbock mit Seilverspannung, oben ein drehbarer Kopf mit **fünf Segeltuch-Flügeln** auf Holzspieren (cremeweiß, je ein rotbrauner Flickstreifen), Messingnabe, hinten eine **Stoff-Windfahne** wie ein langes Banner. Flügel drehen mit `2,4 · wind` rad/s, Banner flattert.
- **Generator:** gedrungene Steintrommel, darauf ein offenes **Messing-Schwungrad** (dreht konstant ~1 U/s), seitliches Bullauge mit warmem Glimmen, kleine Dampfwölkchen aus einem Kupferrohr.
- **Geschützturm:** M1-Modell auf der Sockelscheibe (unverändert).
- **Schildpylon:** drei schräg gestellte, mit Tauen gebundene Holzstangen, die einen Messingreif tragen; darin schwebt langsam kreisend ein Kristall. Kuppel: halbtransparent, warm-weiß, mit feinen **„Nahtlinien“ wie genähte Stoffbahnen** (Meridiane), leichtes Atmen der Deckkraft. Kein Waben-/Hex-Muster.
- **Gerüst:** Holzstangen + Querlatten + ein Seil mit Eimer. Wächst in **4 Stufen** (bei 25/50/75/100 % springt jeweils ein Teil des Gebäudes mit kurzem Überschwingen 1,0 → 1,08 → 1,0 in 0,15 s heraus), Gerüst verschwindet bei 100 % mit Staubring.

### 7.2 Sound (prozedural, WebAudio, keine Dateien – wie M1)
- **Hammerschlag** alle 0,45 ± 0,12 s an jeder Baustelle (räumlich, bis 30 m hörbar): kurzer Rausch-Burst, Bandpass 900–1400 Hz, + Sinus-„Tock“ 180 Hz, Abklingzeit 60 ms, Tonhöhe ± 12 %. Nie zweimal gleich.
- **Bau fertig:** kleine Glocke = 3 Sinus mit Verhältnissen 1 : 2,76 : 5,4 bei ≈ 880 Hz, 1,2 s Ausklang, leise.
- **Abriss:** Holzknacken (Rauschen, schneller Hochpass-Sweep abwärts) + 3–5 fallende „Bretter“-Tocks.
- **Menü:** Öffnen = weicher Holzklick, Markierung wechseln = sehr kurzer Tick (2 kHz, 10 ms), Bestätigen = satter „Thunk“, verweigert = dumpfes Doppelklopfen.
- **Relikte:** Kristall = Glasglöckchen (zwei hohe Sinus, leicht verstimmt); Glut = Knistern (Rausch-Impulse) + warmer tiefer Ton.
- **Windrad:** leises Holzknarzen, Rate proportional zur Drehzahl; Generator: tiefes Summen + gelegentliches Zischen.
- **Wind-Sound** (bestehend) darf mit `wind(t)` lauter/heller werden (Gain 0,12 … 0,2).

---

## 8. Persistenz

**Ja**, in `localStorage`, Schlüssel `driftholm.save.v1`.

```json
{
  "version": 1,
  "savedAt": 1766246400000,
  "time": 312.4,
  "energy": 84.2,
  "inventory": { "windmill:crystal": 1, "turret:glut": 1 },
  "collected": ["H1", "H3", "N1"],
  "crystalReturns": [{ "key": "generator:crystal", "remaining": 12.5 }],
  "sockets": [
    { "id": 0, "state": "ready", "type": "turret", "variant": "crystal", "hp": 300, "on": true },
    { "id": 2, "state": "building", "type": "windmill", "variant": "crystal", "progress": 0.42, "drawn": 8.4 },
    { "id": 3, "state": "empty" }
  ]
}
```
- **Speichern:** nach Bau-Start, Bau-Ende, Abriss, Abbruch, Aufsammeln, alle 10 s und bei `visibilitychange`/`pagehide`.
- **Laden** beim Start. Abriss im Gange wird beim Laden sofort abgeschlossen. Spielerposition wird nicht gespeichert (Start am Spawn).
- `?fresh` ignoriert und überschreibt den Stand. **`?test` startet immer frisch und speichert nicht**, außer zusätzlich `?save`.
- Unlesbarer Stand oder andere `version` → frischer Start, kein Absturz, Warnung in der Konsole.

---

## 9. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().energy` | `{ stored, capacity, income, drain, net, netSmoothed, wind, starved }` (income/drain/net = momentane E/s) |
| `state().inventory` | z. B. `{ 'windmill:crystal': 1 }` |
| `state().nearSocket` | ID des Sockels in Reichweite oder −1 |
| `state().buildMenu` | `{ open, socket, hovered, variant, openedByHold }` (`hovered` = Segment 0–5 oder −1) |
| `state().turret.starved` | Turm im Notbetrieb |
| `sockets()` | `[{ id, x, y, z, state, type, variant, progress, hp, on, powered }]` |
| `relics()` | `[{ id, island, x, y, z, building, variant, collected }]` |
| `neighborIsland()` | `{ x, y, z, edgeGap }` (gemessener Kante-zu-Kante-Abstand) |
| `build(socket, type, variant = 'crystal', { instant = false, free = false })` | startet Bau wie über das Menü (verbraucht Relikt; `free` = ohne Relikt/Energie); `instant` = sofort fertig; gibt `false` zurück, wenn nicht erlaubt |
| `demolish(socket, { instant = false })` | Abriss/Abbruch wie über das Menü (ohne Glut-Rückfrage) |
| `giveRelic(type, variant, n = 1)` | Inventar ändern (n darf negativ sein) |
| `setEnergy(n)` | Speicher setzen (begrenzt auf 0…capacity) |
| `setWind(v \| null)` | Wind fixieren / freigeben |
| `damage(socket, hp)` | Gebäude-HP abziehen (HP 0 → Zerstörung) |
| `togglePylon(socket)` | wie E-Tippen |
| `save()`, `load()`, `clearSave()` | Persistenz direkt auslösen |

Für Touch-Tests: `press('TouchBuild')`/`release('TouchBuild')` und ein Menü-Tipp per `menuTap(slot)` (simuliert Finger auf Segmentmitte; `slot = -1` = außerhalb).

**Auswirkung auf M1-Tests:** Einsteigen am Turm geschieht jetzt beim **Loslassen** von E (Tippen < 0,35 s). E2E-Test A10 muss `press('KeyE')`, 1 Frame, `release('KeyE')` nutzen.

---

## 10. Abnahmekriterien (messbar)

Alle Werte über `?test&webgl`, deterministisch mit `advance()`, sofern nicht „Playtest“.

| ID | Kriterium | Sollwert |
|---|---|---|
| B1 | `sockets()` liefert 8 Sockel an den Positionen aus 2.3 (x/z ± 0,05 m); Sockel 0/1 `ready`, Typ `turret`, Variante `crystal`; übrige `empty` | ja |
| B2 | Sockelmitten paarweise ≥ 8 m; keine Deko (Baum/Fels) näher als 4,5 m an einer Sockelmitte; Sockeloberseite waagerecht (Neigung < 1°) | ja |
| B3 | Frischer Stand: `energy.stored` = 60, `capacity` = 100, `inventory` = `{windmill:crystal: 1}`, 6 Relikte `collected = false` | ja |
| B4 | Grundstrom: nur Startgebäude, kein Feuern, `setEnergy(0)`, 10 s → `stored` = 5,0 ± 0,05 | ja |
| B5 | Windrad: `setWind(1)` → Erzeugung +1,5 E/s ± 0,01; `setWind(0.4)` → +0,6; Rotor dreht 2,4 · wind rad/s ± 5 %; `wind(t)` ohne Override bleibt stets in [0,4; 1,0] | ja |
| B6 | Generator: +1,2 E/s konstant, `capacity` +100; Abriss senkt Kapazität und kappt `stored` | ja |
| B7 | Bau Windrad bei ausreichendem Speicher: Dauer 6,0 s ± 1 Frame; Gesamtabzug 20,0 ± 0,1 E; nach 3,0 s Fortschritt 0,50 ± 0,02 | ja |
| B8 | Bau bei leerem Speicher: `setEnergy(0)`, nur Grundstrom (0,5 E/s), Windrad-Bau → Fortschritt 2,5 %/s ± 0,1; mit eingeschaltetem Pylon (Bilanz ≤ 0) → Fortschritt steht, `starved = true` | ja |
| B9 | Turmschuss kostet 0,25 E: 38 Schuss Dauerfeuer → `stored` −9,5 ± 0,3 E (bei `setWind` fix und gemessener Einnahme herausgerechnet) | ja |
| B10 | Notbetrieb: bei `stored < 0,25` feuert der Turm mit Schussabstand 0,33 ± 0,02 s, `stored` sinkt nicht unter 0, Hitze pro Schuss unverändert | ja |
| B11 | Pylon: verbraucht 1,0 E/s wenn an; E-Tippen schaltet an/aus; bei leerem Speicher `powered = false`, wieder an bei `stored ≥ 10` | ja |
| B12 | `0 ≤ stored ≤ capacity` in jedem Frame (10 min Zufalls-Bau/Abriss/Feuer-Skript) | ja |
| B13 | Relikt: Spieler ≤ 1,2 m horizontal und ≤ 2,0 m vertikal → Inventar +1, `collected = true`, Toast; bei 1,4 m horizontal → nicht | ja |
| B14 | Nachbarinsel: Collider vorhanden (Spieler steht `grounded` auf ihr), `edgeGap` = 12 ± 1 m, Höhe −4 ± 0,5 m | ja |
| B15 | Sprung zur Nachbarinsel: vom Heimatrand (Teleport, Blick zur Insel) Sprint + Sprung + Halten → Landung auf Mooszahn in 10/10 Läufen; nur Sprung ohne Halten → Landung **nicht** auf Mooszahn; Rückweg mit Jetpack in 10/10 | ja |
| B16 | Menü öffnen: E-Druck an leerem Sockel in Reichweite → `buildMenu.open` im selben Frame; an fertigem Turm E halten → offen nach 0,35 s ± 1 Frame, Modus bleibt `foot`; E tippen (5 Frames) → beim Loslassen Modus `turret` | ja |
| B17 | Außer Reichweite (> 4,0 m Mitte–Mitte oder > 2,5 m Höhe) öffnet E kein Menü und zeigt keinen Bau-Hinweis | ja |
| B18 | Menü offen: Spieler-Geschwindigkeit nach 0,12 s = 0, Kamera-yaw/pitch unverändert bei `look()`, keine Schüsse, kein Sprung | ja |
| B19 | Maus-Auswahl: `look(0,−100)` → `hovered = 0`; `look(87,−50)` (Summe vom Zentrum) → 1; `look(20,0)` (< 30 px) → −1; LMB baut markiertes Segment; Loslassen von E nach Halten baut markiertes Segment | ja |
| B20 | Gamepad: Stick 0,6 nach rechts-oben (60°) → `hovered = 1`; Stick 0,4 → keine Änderung; A bestätigt, B schließt ohne Bau; Loslassen von Y nach Halten bestätigt | ja |
| B21 | Touch: Knopf „Bauen“ nur sichtbar, wenn `nearSocket ≥ 0` und zu Fuß; Tippen öffnet Menü; `menuTap(1)` baut Windrad; `menuTap(-1)` schließt ohne Bau; kürzeste Segmentkante ≥ 64 px bei 640×360; Stick/Wischen im Menü wirkungslos | ja |
| B22 | Ausgegraut: ohne Relikt Deckkraft ≤ 0,45, Bestätigen baut nicht, Inventar/Energie unverändert, Infofeld nennt Grund | ja |
| B23 | Variante: Standard Kristall; mit beiden Varianten wechselt R / X / Chip; gebaute Variante = angezeigte | ja |
| B24 | Abriss fertiges Kristall-Windrad: 2,0 s ± 1 Frame, +10 E, Inventar `windmill:crystal` +1 | ja |
| B25 | Abriss Glut: erste Bestätigung reißt nicht ab; zweite innerhalb 3 s → Abriss, Relikt nicht zurück; nach 3 s ohne zweite Bestätigung zurückgesetzt | ja |
| B26 | Bauabbruch bei 50 %: Relikt zurück (auch Glut), +50 % der gezogenen Energie (Windrad: +5 E ± 0,1) | ja |
| B27 | Zerstörung per `damage()`: Kristall-Relikt nach 20 s ± 1 Frame zurück im Inventar; Glut nicht | ja |
| B28 | Umbau: Turm → Windrad in einem Menüschritt: 2 s Abriss, dann 6 s Bau; Turm-Relikt zurück | ja |
| B29 | Glut-Werte: Glut-Windrad bei `setWind(1)` +2,25 E/s; Glut-Turm überhitzt nach 53 ± 2 Schuss, HP 450 | ja |
| B30 | Turmwechsel Q/Tab/LB/RB nur über fertige Türme; ohne fertigen Turm kein Turm-Modus; Baustelle eines Turms nicht besetzbar | ja |
| B31 | Spieler steht beim Fertigstellen im Gebäude → danach außerhalb des Colliders, `grounded` innerhalb 0,5 s, nie unter killY | ja |
| B32 | HUD: Energietext = `round(stored) / capacity`; Bilanz-Vorzeichen und Farbe korrekt (grün ≥ 0, rot < 0); bei `starved` Puls-Klasse gesetzt | ja |
| B33 | Persistenz (`?test&save`): bauen, Relikt sammeln, Seite neu laden → gleiche Sockelzustände, Inventar, `collected`, Energie ± 1 E; `?fresh` → Startzustand; kaputtes JSON → Startzustand ohne Fehler | ja |
| B34 | `?test` ohne `save` schreibt nichts nach `localStorage` | ja |
| B35 | Bau-Feedback: Gerüst sichtbar ab Baustart, 4 Wachstumsstufen, Fortschrittsring, Hammer ≥ 1 Schlag je 0,6 s, Glocke bei Fertigstellung | Playtest + Screenshot |
| B36 | Performance: alle 8 Sockel bebaut + Kuppel sichtbar: 60 FPS bei 1280×720 WebGL2 (Referenzrechner); Smartphone ≥ 45 FPS | Playtest |
| B37 | Bestehende M1-Kriterien A1–A16 weiter bestanden (A10 mit E-Loslassen) | ja |

---

## 11. Playtest-Fragen an den Product Owner

1. Ist das Radialmenü mit E-**Halten** am Turm angenehm, oder lieber immer eine eigene Taste (B / Gamepad-Steuerkreuz)?
2. Soll die Welt beim offenen Menü weiterlaufen (jetzt so) oder in M3 bei Gefecht in Zeitlupe gehen?
3. Fühlt sich der Bau mit 6–10 s richtig an – Vorfreude oder Warten?
4. Ist der Sprung zur Nachbarinsel eine schöne Mini-Herausforderung oder zu leicht/zu schwer?
5. Ist der Unterschied Kristall/Glut im Moment des Bauens verständlich? Tut der Glut-Verlust beim Abriss „gut weh“ oder nervt er?
6. Sind 8 Sockel für 9 Gebäude die richtige Knappheit, oder soll die Insel (wie in ESSENCE gewünscht) später erweiterbar sein – z. B. ein Relikt, das einen 9. Sockel freischaltet?
7. Auf dem Smartphone: Sind die Knöpfe „Bauen/Umbau“ und die Segmente gut treffbar, verdeckt das Menü zu viel?
8. Lichtsäulen über Relikten: hilfreich oder zu „Spiel-UI“? Alternative: nur Glitzern in der Nähe.
9. Soll der Schildpylon schon in M2 etwas Spürbares tun (z. B. Übungsballons in der Kuppel leuchten auf), oder reicht „sieht gut aus, kostet Energie“ bis M3?
