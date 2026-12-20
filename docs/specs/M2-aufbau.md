# M2 – Aufbau

**Ziel:** Die Insel wird zum eigenen Zuhause, das man ausbaut. Der Spieler findet Relikte, trägt sie im **Relikt-Gürtel**,
wählt in einer **Draufsicht** einen Sockel und baut; er sieht Energie fließen und trifft erste Layout-Entscheidungen.
Bauen soll sich **handwerklich und befriedigend** anfühlen (Gerüst, Hammer, Glocke) und darf nie in eine Sackgasse führen.
Mit der **Zeitsteuerung** (Zeitlupe / Normal / Schnell) bestimmt der Spieler selbst, ob er nachdenkt oder vorspult.
Alle Werte stehen in `src/config/tuning.ts` (Blöcke `energy`, `wind`, `build` inkl. `build.view`/`build.buildingMenu`/`build.repair`,
`belt`, `time`, `relics`, `neighborIsland`, `save`).
Einheiten: Energie in **E**, Raten in E/s, Zeiten in s, Winkel in Grad; Polarwinkel immer `atan2(z, x)`.
**Simulationszeit** = Echtzeit × Zeitfaktor (Kapitel 6); wo „Echtzeit“ steht, läuft die Zeit unabhängig vom Zeitfaktor.

> Überarbeitung 2 (Entscheidungen des Product Owners): Radialmenü am Sockel ersetzt durch Gürtel → Draufsicht-Bauansicht →
> Gebäudemenü (wie im Original, eigene Gestaltung); neue Zeitsteuerung; Abschnitt „Abgleich mit dem Original“ (11);
> „Auswirkung auf bestehenden Code“ (12); Abnahmekriterien neu nummeriert.

---

## 1. Umfang

**Drin**
- 8 Sockel auf der Heimatinsel; die 2 bestehenden Geschütztürme stehen auf Sockel 0 und 1. Schildpylone nur auf den **Kraftlinien-Sockeln** 3 und 6.
- 4 Gebäudetypen: Windrad, Generator, Geschützturm, Schildpylon – je als Kristall- oder Glut-Variante.
- Energie als einzige Ressource: Speicher, Erzeugung, Verbrauch (Bau, Reparatur, Turmschüsse, Schildpylon), Flaute-Regeln.
- Globaler Wind `wind(t)` (deterministisch), treibt Windräder und darf den Wind-Sound modulieren.
- 6 Relikte zum Finden: 3 auf der Heimatinsel, 3 auf **einer neuen, begehbaren Nachbarinsel** (per Jetpack erreichbar).
- **Relikt-Gürtel** mit 5 Plätzen (stapelbar je Relikt-Art), Relikt ablegen.
- **Draufsicht-Bauansicht** mit weichem Kamera-Übergang, Sockel-Markierungen, Auswahl per Maus/Tasten/Gamepad/Touch.
- **Gebäudemenü** an bestehenden Gebäuden: Info, Benutzen, Reparieren, Abreißen, Bau abbrechen.
- **Zeitsteuerung** 0,3× / 1× / 3×, jederzeit umschaltbar (Kapitel 6).
- HUD: Energieleiste mit Bilanz, Wind-Wimpel, Gürtel-Leiste, Zeit-Anzeige, Sockel-Markierungen, Gebäudezustand.
- Prozedurale Bau-Sounds, Gerüst-Animation, drehende Windräder.
- Spielstand in `localStorage`.
- Debug-API-Erweiterungen für QA.

**Explizit NICHT drin (kommt später)**
- Keine Gegner/Wellen, kein Herzstein-Objekt, keine Niederlage (M3). Gebäude-Schaden gibt es nur über die Debug-API.
- Keine automatisch feuernden Türme (M3). Nur der vom Spieler besetzte Turm schießt.
- Kein Gleiter, kein Hangar, kein Flakturm, kein Reparaturschrein, kein Leitstand (M3/M4).
- Keine Wirkung der Schildkuppel gegen Schaden (Werte vorgemerkt, wirksam ab M3); in M2 ist sie sichtbar und verbraucht Energie.
- **Kein Umbau in einem Schritt** mehr (früher Radialmenü): wer tauschen will, reißt ab und baut neu.
- Kein Lager-Gebäude für Relikte; Gürtel-Erweiterung (6. Platz) erst später (offene Frage 14).
- Insel bewegt sich nicht; Heimat- und Nachbarinsel wippen **nicht** (statische Collider).
- Kein Tastenbelegungs-Menü (M4).
- **Bleibt:** Übungsballons, Punktezähler, alles aus M1.

---

## 2. Datenmodell

### 2.1 Gebäude (`TUNING.build.buildings`)

| Typ (`id`) | Zweck | Baukosten | Bauzeit | HP | Erzeugung / Verbrauch | Kollision (Zylinder r × h) | Sockel |
|---|---|---|---|---|---|---|---|
| Windrad (`windmill`) | günstiger Erzeuger, schwankt mit dem Wind | 20 E | 6 s | 150 | **+1,5 E/s × wind(t)** (0,6 … 1,5; Mittel ≈ 1,05) | 0,9 × 6,5 m | alle |
| Generator (`generator`) | verlässliche Grundlast + Speicher | 45 E | 10 s | 250 | **+1,2 E/s** konstant, **+100 Kapazität** | 1,3 × 2,6 m | alle |
| Geschützturm (`turret`) | bemannbarer Turm (Verhalten wie M1) | 40 E | 8 s | 300 | **0,25 E pro Schuss** (≈ 2,3 E/s bei Dauerfeuer), kein Ruheverbrauch | 1,45 × 2,6 m (wie M1) | alle |
| Schildpylon (`pylon`) | Schutzkuppel r = 12 m (Wirkung ab M3) | 50 E | 10 s | 200 | **−1,0 E/s**, solange eingeschaltet | 0,8 × 4,2 m | **nur 3, 6** (`onlySockets`) |

Bauzeiten, Raten und alle Timer in diesem Kapitel sind **Simulationszeit**.

**Glut-Variante** (stärker, einmalig; Multiplikatoren in `TUNING.build.glut`):
- Windrad, Generator: Erzeugung × 1,5 (Windrad 2,25 × wind, Generator 1,8 E/s). Generator-Kapazität bleibt +100.
- Geschützturm: Hitze pro Schuss × 0,7 (≈ 53 Schuss bis Überhitzung statt 38), HP × 1,5 (450).
- Schildpylon: Kuppelradius × 1,3 (15,6 m), Verbrauch unverändert.
- Baukosten und Bauzeit wie Kristall.

**Zustände eines Sockels:** `empty` → `building` (Fortschritt 0…1) → `ready` → (`demolishing` 0…1 → `empty`).
`ready`-Gebäude haben `hp` (0…max), `repairing` (bool) und Pylone zusätzlich `on` (bool) und `powered` (bool).

### 2.2 Relikte (`TUNING.relics`, `TUNING.belt`)

Ein Relikt ist der **Bauplan genau eines Gebäudetyps** in einer Variante. Relikt-Art (Schlüssel): `"<typ>:<variante>"`, z. B. `windmill:crystal`.
Relikte trägt der Spieler im **Gürtel** (5.2); es gibt kein weiteres Inventar.

| Variante | Farbe | Beim Bau | Beim Abriss (fertiges Gebäude) | Bei Zerstörung (HP 0) | Bei Bauabbruch |
|---|---|---|---|---|---|
| **Kristall** (`crystal`) | Blau | Relikt wird gebunden (−1 im Gürtel) | Relikt sofort zurück in den Gürtel* | Relikt kehrt nach **20 s** zurück* (fliegt sichtbar als Funke zum Gürtel) | Relikt zurück* |
| **Glut** (`glut`) | Rot/Orange | Relikt wird gebunden | **Relikt verloren** (doppelte Bestätigung, 5.6) | Relikt verloren | Relikt zurück* (Bau war nicht fertig) |

\*Passt das Relikt nicht in den Gürtel (5.2 „Gürtel voll“), erscheint es als **abgelegtes Relikt** schwebend über dem Sockelrand (zur Inselmitte hin) und kann dort aufgesammelt werden. Nie verloren.

Startgürtel (frischer Spielstand): Platz 1 = **1 × Kristall-Windrad**. Die vorgebauten Türme auf Sockel 0/1 gelten als Kristall-Türme (Abriss gibt 2 Kristall-Turm-Relikte, die sich auf einem Platz stapeln).

### 2.3 Sockel (`TUNING.build.sockets`)

8 Sockel, Mindestabstand Mitte–Mitte ≥ 8 m. Sockel 0/1 = bestehende Turmplätze aus M1; die übrigen liegen auf einem Ring r = 14 m.

| ID | x | z | Polar (r, °) | Start | Besonderheit |
|---|---|---|---|---|---|
| 0 | 11,00 | −9,00 | 14,2 / −39,3 | Geschützturm (Kristall), fertig | |
| 1 | −12,00 | 6,00 | 13,4 / 153,4 | Geschützturm (Kristall), fertig | |
| 2 | 13,52 | 3,62 | 14 / 15 | leer | |
| 3 | 5,92 | 12,69 | 14 / 65 | leer | **Kraftlinien-Sockel** (Pylon erlaubt) |
| 4 | −4,79 | 13,16 | 14 / 110 | leer | |
| 5 | −13,16 | −4,79 | 14 / 200 | leer | |
| 6 | −5,92 | −12,69 | 14 / 245 | leer | **Kraftlinien-Sockel** (Pylon erlaubt) |
| 7 | 3,62 | −13,52 | 14 / 285 | leer | |

- **Höhe:** Unterkante = `heightAt(x, z) − 0,15` (wie M1-Türme). Der Sockel ist eine **waagerechte Steinscheibe** r = 1,6 m, Höhe 0,3 m, mit eigenem Zylinder-Collider; er gleicht Hangneigung aus (Scheibe darf an der Hangseite tiefer in den Boden ragen).
- Gebäude stehen **auf** der Scheibe (Gebäude-y = Sockel-Oberkante). Der M1-Turm ersetzt seinen bisherigen Steinfuß durch Sockel + Turm; die Reichweite aus A10 (≤ 4,0 m Mitte–Mitte, ≤ 2,5 m Höhe) gilt unverändert **für alle Sockel** (für E am Sockel/Gebäude).
- **Kraftlinien-Sockel** (3, 6) tragen zusätzlich drei eingelassene Messingbänder, die zur Inselmitte zeigen – so ist schon in der Welt sichtbar, dass dort „mehr“ geht. Die Sockel liegen sich gegenüber; Kuppeln dort decken zusammen grob die halbe Insel ab.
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
| Bilanzanzeige | exponentiell geglättet, Zeitkonstante 1,0 s (Simulationszeit) |

### 3.2 Wind (`TUNING.wind`)
`wind(t) = clamp(0,7 + 0,2·sin(2π t/47) + 0,1·sin(2π t/13 + 1,3), 0,4, 1,0)`, `t` = Spielzeit (`state().time`, Simulationszeit; läuft in der Pause nicht, in Zeitlupe langsamer, bei Schnell schneller).
Wind weht aus 250°; alle Windradköpfe drehen sich mit 30°/s dorthin. Debug: `setWind(v)` überschreibt, `setWind(null)` gibt frei.

### 3.3 Ablauf je Physikschritt (h = 1/60 s Simulationszeit), in dieser Reihenfolge
1. **Erzeugung:** `stored += h · (baseIncome + Σ Windrad·wind + Σ Generator)`; dann `stored = min(stored, capacity)`.
2. **Schildpylone** (eingeschaltet): je `drain · h` abziehen. Reicht der Speicher nicht, wird `stored = 0` und **alle** eingeschalteten Pylone **schalten sich ab** (`on = false`, `powered = false`, Kuppel erlischt, Toast „Schild abgeschaltet – keine Energie“). Abgeschaltete Pylone ziehen nichts mehr; **Wiedereinschalten nur von Hand** (E-Tippen / Menüzeile „Schild an“). **Entscheidung Producer (QA F2, ersetzt die Hysterese `pylonRestartAt`):** Ein Pylon, der bei leerem Speicher weiter jede Einnahme frisst, wäre eine Sackgasse (Grundstrom 0,5 E/s < Verbrauch 1 E/s, Bau steht für immer). So bleibt 3.1 „keine Sackgasse möglich“ wahr; der Spieler entscheidet bewusst, wann er das Schild wieder einschaltet.
3. **Turmschüsse:** Pro Schuss `0,25 E`. Ist `stored < 0,25`, schießt der Turm im **Notbetrieb**: Schussabstand × 3 (0,33 s ≈ 3 Schuss/s), keine Energie, Hitze pro Schuss unverändert. Der Turm wird also nie ganz nutzlos.
4. **Bau und Reparatur** (alle Sockel im Zustand `building` bzw. `repairing`, gleichrangig): Wunsch je Bau = `cost / buildTime · h`; je Reparatur = `costFraction · cost / maxHp · hpPerSec · h`. Verfügbar ist der Speicher; reicht er nicht für alle, wird anteilig verteilt. Fortschritt += `gezogen / cost` (Bau) bzw. HP += `gezogen / (costFraction · cost / maxHp)` (Reparatur). Ist nichts verfügbar, steht der Vorgang (**„pausiert“**). Folge: bei leerem Speicher läuft der Bau genau so schnell, wie Energie hereinkommt.
5. Abriss kostet keine Energie.

`starved = stored < 0,01 und (Bau/Reparatur wartet oder Pylon ohne Strom oder Turm im Notbetrieb)`.
Kapazität sinkt beim Abriss eines Generators; überschüssige Energie verfällt (`stored = min(stored, capacity)`).

### 3.4 Rechnung „geht es sich aus?“ (Simulationszeit; bei 3× ein Drittel davon in Echtzeit)
- **Start:** 60 E, Einnahme 0,5 E/s. Windrad bauen (20 E über 6 s): Speicher ≈ 60 − 20 + 3 = 43 E. Einnahme danach ≈ 0,5 + 1,05 = **1,55 E/s**.
- **Generator** (Relikt H1, 45 E): ab 43 E sofort baubar (zieht 4,5 E/s, 10 s; Einnahme deckt den Rest). Danach **2,75 E/s**, Kapazität 200.
- **Ein Turm im Dauerfeuer:** 38 Schuss · 0,25 = 9,5 E in 4 s, dann 1,35 s Abkühlung → Mittel ≈ **1,8 E/s** < 2,75 E/s. Ein bemannter Turm leert den Speicher also nicht.
- **Volle Insel** (realistisches Beispiel: 2 Türme vorgebaut + Turm H2, Windrad K, Windrad G (H3), Windrad K (N3), Generator, Pylon):
  Einnahme 0,5 + 0,7·(1,5 + 2,25 + 1,5) + 1,2 ≈ **5,4 E/s**, Pylon −1,0 → **+4,4 E/s** Überschuss. Gesamtbaukosten 20+20+20+45+40+50 = 195 E ≈ 60 E Start + ~2,5 min Einnahmen → der Ausbau ist in **≈ 5–8 min** Spielzeit inkl. Relikt-Suche schaffbar; mit Schnellvorlauf beim Warten spürbar kürzer.
- **Spannung für M3:** 3 Türme Dauerfeuer (≈ 5,4 E/s) + Pylon (1 E/s) übersteigen die Einnahme; 200 E Speicher reichen dann ≈ 3 min. Genau dieses Abwägen (Erzeuger vs. Verteidigung auf knappen Sockeln) ist gewollt.
- **Sockel-Knappheit:** 2 vorgebaute + 7 auffindbare Gebäude = 9 Gebäude für 8 Sockel → mindestens eine Entscheidung ist erzwungen. Zusätzlich passen Pylone nur auf 2 Sockel.
- **Gürtel-Knappheit:** Es gibt 6 verschiedene Relikt-Arten (Kristall-Windrad, -Generator, -Turm, -Pylon, Glut-Windrad, Glut-Turm) für 5 Plätze → wer alles sammelt, ohne zu bauen, muss etwas ablegen oder verbauen. Kein Zwang zur Sackgasse: Ablegen ist jederzeit möglich und umkehrbar.

---

## 4. Relikte finden

### 4.1 Nachbarinsel „Mooszahn“ (neu, begehbar)
- Erzeugt mit `createIsland(seed 41, radius 12, { plateau 1,0, depth 14 })`, **mit Trimesh-Collider** (wie Heimatinsel), dekoriert mit `decorateIsland` (eigener Seed, Relikt-Plätze r = 2 m frei halten).
- Richtung 135° von der Heimatinselmitte, **4 m tiefer** (`yOffset −4`).
- Abstand: Mittelpunkt so legen, dass der **kürzeste Kante-zu-Kante-Abstand entlang der Verbindungslinie 12 m ± 1** beträgt (mit den `edge()`-Radien beider Inseln in dieser Richtung berechnen, nicht mit dem Nennradius).
- **Erreichbarkeit (aus M1-Werten):** Ein Sprung allein trägt ≈ 9 m bis 4 m Fallhöhe → reicht **nicht**. Sprint + Sprung + Jetpack (Gipfel +15 m, 2,3 s Brenndauer) trägt > 25 m → **großzügig erreichbar**. Rückweg (4 m hoch, 12 m weit) ebenfalls bequem mit Jetpack. Zeitlupe ändert die Flugbahn nicht (gleiche Physik, nur langsamer abgespielt).
- Absturz zwischen den Inseln: Respawn wie M1 (y < −80 → nach 3 s am Startpunkt der Heimatinsel).
- Die 7 fernen Deko-Inseln bleiben Deko ohne Collider.
- Auf Mooszahn kann **nicht gebaut** werden (keine Sockel, Bauansicht gesperrt: Hinweis „Nur auf deiner Insel“).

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
- Nicht gefundene Relikte haben eine schmale, weiche **Lichtsäule** (14 m hoch, sichtbar bis 60 m), damit man sie von der Heimatinsel aus auf Mooszahn sieht. **Abgelegte** Relikte haben keine Lichtsäule, nur ein Glimmen.
- **Automatisch beim Drüberlaufen:** horizontal ≤ 1,2 m und vertikal ≤ 2,0 m zwischen Spielermitte und Relikt. Auch im Flug (Jetpack).
- **Nur wenn Platz im Gürtel** (5.2). Sonst bleibt das Relikt liegen, federt kurz weg (0,3 s), Hinweis „Gürtel voll – Relikt verbauen oder ablegen“ (höchstens alle 3 s Echtzeit).
- Feedback: Relikt fliegt 0,3 s in Richtung Spieler und verschwindet, Klang (Kristall: Glasglöckchen; Glut: Knistern + warmer Ton), Hinweis-Toast 2,5 s „Kristall-Relikt: Windrad“, der Gürtelplatz pulsiert.
- Gesammelte Fundort-Relikte bleiben weg (auch nach Neuladen, s. 9).

---

## 5. Bauen

Ablauf in einem Satz: **Relikt im Gürtel wählen → Kamera fährt in die Draufsicht → Sockel wählen → bestätigen → Gerüst wächst.**
Bestehende Gebäude bedient man **vor Ort** über das **Gebäudemenü**.

### 5.1 Eingabe-Aktionen (`src/input`)

Kontexte: **Fuß** (zu Fuß, kein Menü), **Bauansicht**, **Gebäudemenü**, **Turm**. In jedem Kontext gelten nur die dort genannten Aktionen; Zeitsteuerung gilt in allen Kontexten außer Pause.

| Aktion | Kontext | Maus/Tastatur | Gamepad (Standard-Mapping) | Touch |
|---|---|---|---|---|
| `interact` (wie M1) | Fuß | E (tippen) | Y (3) tippen | Kontextknopf |
| `buildingMenu` (Halten) | Fuß, an Turm/Pylon | E **halten** ≥ 0,35 s | Y halten ≥ 0,35 s | Knopf „⚙“ neben dem Kontextknopf (`TouchBuildingMenu`) |
| `beltSlot1…5` | Fuß, Bauansicht | 1 – 5 | – | Tippen auf Gürtelplatz |
| `beltPrev/Next` | Fuß | – | Steuerkreuz ← / → (14/15) | – |
| `buildView` (öffnen) | Fuß | B | X (2) | Tippen auf Gürtelplatz |
| `viewPrev/Next` (Sockel) | Bauansicht | Mausrad, A / D, ← / → | Steuerkreuz ← / →, linker Stick (Richtung) | Tippen auf Sockel |
| `viewPoint` (Cursor) | Bauansicht | Maus bewegen | – | – |
| `viewRelicNext/Prev` | Bauansicht | R (vor) / 1–5 direkt | RB / LB (5/4) | Tippen auf Gürtelplatz |
| `confirm` | Bauansicht, Gebäudemenü | LMB, E, Enter, Leertaste | A (0) | Knopf „Bauen ✓“ / Tippen auf Menüzeile |
| `cancel` | Bauansicht, Gebäudemenü | RMB, Rücktaste, Esc* | B (1) | Knopf „✕“ |
| `drop` (Relikt ablegen) | Bauansicht | X | Y (3) | Knopf „Ablegen“ |
| `menuUp/Down` | Gebäudemenü | W / S, ↑ / ↓, Mausrad | Steuerkreuz ↑ / ↓, linker Stick | – (Tippen) |
| `timeSlow` (Zeitlupe an/aus) | alle außer Pause** | T | Steuerkreuz ↑ (12) | Zeit-Schalter (6.3) |
| `timeFast` (Schnell an/aus) | alle außer Pause** | G | Steuerkreuz ↓ (13) | Zeit-Schalter (6.3) |

\*Esc gibt den Pointer-Lock frei → Pause; die Pause schließt Bauansicht und Gebäudemenü wie Abbrechen.
\*\*Ausnahme Gamepad im Gebäudemenü: dort navigiert das Steuerkreuz ↑/↓ die Zeilen, Zeitwechsel am Gamepad erst nach dem Schließen. Tastatur T/G und der Touch-Schalter gelten immer.

**Neue Gamepad-Belegung im Überblick:** A Sprung/Bestätigen · B Abbrechen · X Bauansicht · Y Benutzen (tippen) / Gebäudemenü (halten) / Ablegen (in Bauansicht) · LB/RB Turmwechsel bzw. Relikt wechseln · Steuerkreuz ←/→ Gürtel bzw. Sockel · Steuerkreuz ↑/↓ Zeitlupe/Schnell.

### 5.2 Relikt-Gürtel (`TUNING.belt`)

**Entscheidung (Product Owner, ersetzt v2):** Der Gürtel ist das Inventar. **Stapeln bis zu einem Limit**, und **Platzzahl wie Stapellimit sind Fortschritt**, den man sich später verdient:
- **Start:** 5 Plätze, Stapellimit **3** je Platz (`belt.slotsStart`, `belt.stackStart`).
- **Gürtelerweiterungen** (ab M4, nicht in M2): erhöhen Platzzahl (bis `belt.slotsMax` = 8) bzw. Stapellimit (Stufen `belt.stackSteps` = [3, 5, 9]).
- **Lager-Gebäude** (ab M4, nicht in M2): belegt einen Sockel und nimmt Relikte auf, die nicht in den Gürtel passen.
- **Für M2 heißt das:** Platzzahl und Stapellimit sind **Laufzeitzustand** (im Speicherstand gespeichert), nicht feste Konstanten, damit spätere Erweiterungen ohne Umbau möglich sind. Die HUD-Anzeige zeigt das Limit (z. B. „2/3“). Volle Stapel nehmen nichts mehr auf → Hinweis „Stapel voll“ bzw. „Gürtel voll“; das Relikt bleibt liegen.
- Debug-API: `setBelt(slots, stackLimit)` für Tests.

**Begründung:** Das Limit erzeugt Entscheidungen (verbauen, liegen lassen, tragen), und Erweiterungen geben dem Erkunden ein Ziel. Im Original wuchs der Gürtel laut Quellen offenbar im Spielverlauf (3–6 Plätze genannt, siehe 11).

- **Plätze sind ortsfest:** Neue Art belegt den ersten freien Platz (links zuerst); wird ein Stapel 0, wird der Platz frei, die anderen rutschen **nicht** nach (Muskelgedächtnis 1–5).
- **Aufnehmen:** gleiche Art vorhanden und Stapel < Stapellimit → +1; sonst freier Platz → neue Art; sonst „Gürtel voll“ (4.3).
- **Ablegen** (nur in der Bauansicht, `drop`): ein Relikt des gewählten Platzes erscheint 1,2 m vor der Figur auf Brusthöhe und schwebt dort (gleiches Wippen/Drehen wie Fundort-Relikte, ohne Lichtsäule). Nur möglich, wenn die Figur auf der Heimatinsel **steht** (`grounded`) – kein Ablegen im Flug oder über dem Abgrund. Wieder aufsammelbar, sobald die Figur den Aufsammelradius verlassen hat **und** ≥ 1,5 s vergangen sind (verhindert sofortiges Wiederaufnehmen). Abgelegte Relikte werden gespeichert.
- **Auswahl:** Es gibt immer einen *gewählten* Platz (zuletzt benutzt; beim Start Platz 1). Leere Plätze sind wählbar, öffnen aber keine Bauansicht (Hinweis „Platz leer“).
- **Anzeige** (7): Leiste mit 5 Feldern; je Feld Prägesymbol des Gebäudes, Rahmen in Variantenfarbe, Stapelzahl unten rechts (ab 2), Tastenziffer oben links (nur Maus/Tastatur).

### 5.3 Draufsicht-Bauansicht (`TUNING.build.view`)

**Öffnen** (nur zu Fuß, nicht im Turm):
- 1–5 / Tippen auf Gürtelplatz: wählt den Platz **und** öffnet die Bauansicht.
- B / X: öffnet mit dem gewählten Platz (leer → erster belegter Platz; Gürtel leer → Hinweis „Kein Relikt im Gürtel“, nichts öffnet).
- E / Y / Kontextknopf an einem **leeren Sockel** in Reichweite: öffnet mit **diesem Sockel vorgewählt** und dem gewählten Platz, falls dessen Relikt dort erlaubt ist, sonst dem ersten Platz, dessen Relikt dort erlaubt ist.
- **Wo:** Die Figur muss horizontal innerhalb des Heimatinsel-Rands + 1,0 m sein (`edge(winkel) + islandMargin`), auch im Jetpack-Flug über der Insel. Sonst Hinweis „Nur auf deiner Insel“. **Begründung „von überall auf der Insel“:** Die Draufsicht zeigt ohnehin alle Sockel; zum Sockel laufen zu müssen wäre doppelte Arbeit, besonders auf dem Smartphone. Die Einschränkung auf die eigene Insel bewahrt den Ortsbezug („ich baue *hier*, auf meinem Zuhause“) und lässt Raum für spätere Insel-Mechaniken.

**Kamera:**
- Ziel = Heimatinselmitte, um 25 % der Strecke zur Figur hin verschoben (`focusTowardPlayer`), damit die eigene Figur sichtbar bleibt. Höhe 36 m über dem Ziel, Neigung 68° nach unten, FOV 50°. Gierwinkel = der der Fußkamera beim Öffnen (Orientierung bleibt erhalten, „oben“ auf dem Bildschirm = vorher „vorne“).
- Übergang hin und zurück **0,6 s ease-in-out in Echtzeit** (Position, Blickrichtung und FOV gemeinsam interpoliert). Während des Übergangs ist Auswahl schon möglich, Bestätigen erst nach Ende.
- Alle 8 Sockel müssen bei 16:9 und 4:3 sowie im Hochformat-Fallback vollständig im Bild sein (sonst Höhe automatisch erhöhen).
- **Einpassen (Nachtrag nach QA B13):** Grundhöhe 36 m; die Kamera wird automatisch angehoben (und ihr Ziel verschoben), bis jeder Sockel im **freien** Bildbereich liegt.
  - **Desktop/Gamepad:** freier Bereich ohne Energieleiste oben und Infofeld/Gürtel unten (`safeDesktop`) → bei 16:9 und 4:3 **42 m** (+6 m). Akzeptiert: die Insel bleibt gut lesbar, kein Sockel liegt unter Infofeld oder Gürtel.
  - **Touch:** Die Kamera passt sich an die **tatsächlichen Bedienflächen** an (`fitViewPx`): kein Sockel-Marker (Radius `touchMarkerPx` = 20 px) darf ein Bedienelement berühren; Gürtel und Infofeld dürfen dagegen den Inselrand überdecken. Dazu liegt in der Touch-Bauansicht der **Gürtel unten Mitte** (zwischen „Ablegen“ und „Bauen ✓“, gut mit den Daumen erreichbar) und das **Infofeld oben** unter der Energieleiste (zweizeilig, kompakt). Erreicht: **49 m bei 640×360** (kleinster Sockelabstand 58 px ≈ 1,3 × Trefferradius) und **44 m bei 844×390** (67 px ≈ 1,5 ×). Ziel ≤ 50 m erfüllt; 1,5 × `touchHitPx` (66 px) wird bei 640×360 nicht ganz erreicht, weil die 360 px Höhe abzüglich Bedienleisten oben (≈ 80 px) und Gürtel unten (≈ 60 px) begrenzt – Treffer bleiben eindeutig (nächster Sockel gewinnt, Radius 44 px < halber Abstand + Marker).

**Welt und Figur:** Die Welt läuft weiter im aktuellen Zeitfaktor (6.2: automatische Zeitlupe nur im Kampf, ab M3). Die Figur bremst normal ab und steht; keine Bewegung, kein Springen, kein Schießen, keine Kameradrehung. Touch-Stick, Blick-Wischen und Kampfknöpfe sind ausgeblendet.

**Sockel-Markierungen** (für das Relikt des gewählten Platzes):

| Zustand | Bedingung | Darstellung | wählbar |
|---|---|---|---|
| **frei** | `empty`, Typ erlaubt, nicht blockiert | warm leuchtender Messingring, Nummer, sanftes Pulsieren 1 Hz | ja |
| **gewählt** | frei + aktuell gewählt | heller Ring, schwebender Pfeil, **Geister-Vorschau** des Gebäudes (Deckkraft 0,45, Variantenfarbe) | – |
| **belegt** | `building`/`ready`/`demolishing` | grau, kleines Gebäudesymbol | nein |
| **ungeeignet** | Typ hier nicht erlaubt (`onlySockets`) | grau, Schloss-Symbol | nein |
| **blockiert** | Abstand Figur ↔ Sockelmitte < 1,6 + 0,35 + 0,2 = **2,15 m** (horizontal) | rot gestrichelter Ring, Figur-Symbol | nein |

- Nicht wählbare Sockel kann der Maus-Cursor trotzdem „berühren“: Das Infofeld nennt dann den Grund („Belegt: Windrad“, „Nur auf Kraftlinien-Sockel“, „Figur steht im Weg“).
- **Infofeld** (Bildschirmrand unten, nicht über der Insel): Relikt (Name, Variante, Stapel), Baukosten, Bauzeit, Erzeugung/Verbrauch, gewählter Sockel. Reicht der Speicher nicht für die volle Baurate: bernsteinfarben „Speicher reicht nicht – Bau dauert länger“. **Energie sperrt nie.**
- Gibt es für das Relikt keinen wählbaren Sockel: kein Sockel gewählt, Infofeld „Kein freier Sockel für dieses Relikt“, Bestätigen verweigert (dumpfes Doppelklopfen). Relikt wechseln oder ablegen bleibt möglich.

**Auswahl:**
- **Reihenfolge** für vor/zurück: wählbare Sockel im Uhrzeigersinn um die Inselmitte, wie auf dem Bildschirm gesehen; Startauswahl = der wählbare Sockel, der der Figur am nächsten ist (oder der vorgewählte). Am Ende springt die Auswahl zum Anfang.
- **Maus:** virtueller Cursor aus rohen Deltas (nicht sichtbar, solange er nichts tut; als kleiner Messing-Punkt sichtbar, sobald bewegt). Gewählt wird der nächstgelegene wählbare Sockel innerhalb 90 px um den Cursor; außerhalb bleibt die Auswahl. **Mausrad** vor/zurück (eine Raste = ein Sockel).
- **Tastatur:** A/D oder ←/→.
- **Gamepad:** Steuerkreuz ←/→ vor/zurück. Linker Stick ab 0,55 Auslenkung: wählbarer Sockel, dessen Bildschirmrichtung von der aktuellen Auswahl aus am besten zur Stickrichtung passt (kleinster Winkel, max. 60° Abweichung); Wiederholsperre 0,25 s, solange der Stick ausgelenkt bleibt.
- **Touch:** Tippen auf einen Sockel (Trefferradius ≥ 44 px auf dem Bildschirm) wählt ihn; Bauen erst mit Knopf **„Bauen ✓“** (unten rechts, ≥ 64 px). Kein Bauen durch bloßes Tippen – verhindert Fehlbau.
- **Relikt wechseln** in der Bauansicht: 1–5 / R / LB/RB / Tippen auf Gürtelplatz. Die Markierungen aktualisieren sich sofort; die Sockelauswahl bleibt, wenn sie für das neue Relikt wählbar ist.

**Bestätigen** (`confirm`): Relikt wird gebunden (−1 im Gürtel), Bau startet (5.4), satter „Thunk“, die Kamera fährt zurück (bei `stayOpenAfterBuild: true` bleibt die Ansicht offen). Das Gerüst ist sofort sichtbar – in der Rückfahrt sieht man es noch von oben.
**Abbrechen** (`cancel`): Kamera fährt zurück, nichts passiert. Bauansicht schließt auch bei Pause, Tod/Respawn und wenn die Figur die Insel verlässt (z. B. durch Wegrutschen).

### 5.4 Bau läuft
- Gerüst erscheint sofort und hat ab Baustart den Collider des fertigen Gebäudes (niemand läuft in eine Baustelle). Fortschritt nach 3.3 (4). Der Spieler kann weggehen; mehrere Baustellen gleichzeitig sind erlaubt.
- **Fertig:** Gebäude erscheint, Glocke, Staubring. Steht der Spieler dennoch im Gebäude-Collider (Sicherheitsnetz), wird er radial 0,5 m hinter den Rand geschoben.

### 5.5 Gebäudemenü (`TUNING.build.buildingMenu`)

**Konfliktlösung E am Turm:** E **tippen** bleibt immer die **Hauptfunktion** des Gebäudes; E **halten** ≥ 0,35 s öffnet das Gebäudemenü. Wo ein Gebäude keine Hauptfunktion hat, öffnet bereits das Tippen das Menü.

| Ziel in Reichweite | E / Y tippen (beim **Loslassen** < 0,35 s) | E / Y halten ≥ 0,35 s (öffnet noch während des Haltens) | Touch |
|---|---|---|---|
| leerer Sockel | Bauansicht mit diesem Sockel (5.3) | – | Kontextknopf „Bauen“ |
| Geschützturm | **einsteigen** | Gebäudemenü | Kontextknopf „Turm besetzen“ + „⚙“ |
| Schildpylon | **Schild an/aus** | Gebäudemenü | Kontextknopf „Schild an/aus“ + „⚙“ |
| Windrad, Generator | Gebäudemenü (beim **Drücken**, sofort) | – | Kontextknopf „⚙ Gebäude“ |
| Baustelle | Gebäudemenü (beim Drücken) | – | Kontextknopf „⚙ Baustelle“ |
| Abriss läuft | nichts, Hinweis „Wird abgerissen“ | – | – |

Kontext-Hinweis an Turm/Pylon: `[E] Turm besetzen · [E halten] Gebäude` (Gamepad `[Y]`). Ein Halte-Ring um das Tastensymbol füllt sich in 0,35 s. Begründung: Einsteigen ist die häufigste Handlung und muss ein Tipp bleiben (M1-Gefühl); Abriss/Reparatur sind selten und vertragen ein Halten – das schützt zugleich vor versehentlichem Abriss. Touch bekommt einen eigenen Knopf, weil Halten auf Glas schlecht entdeckbar ist.

**Form:** kompaktes Holztafel-Panel mit Messingrand, rechts neben der Bildschirmmitte, oben ein **Infokopf**, darunter Zeilen (40 px, Touch 48 px). Öffnen/Schließen 0,12 s (Echtzeit). Welt läuft weiter; Figur steht, Kamera steht.
**Touch (Nachtrag QA F3/Review R3):** Das Panel liegt rechtsbündig unter Gürtel und ✕-Knopf (überdeckt keines von beiden, auch nicht bei 640×360), die Zeilen stehen zweispaltig (je 48 px hoch, Zusatztext unter der Beschriftung). Das Panel fängt Tipps selbst ab: Tippen auf Infokopf oder Rand schließt **nicht**; nur Tippen außerhalb, „✕“ oder die Zeile „Schließen“ schließen.

**Infokopf:** Gebäudename, Variante (Kristall/Glut), Sockel-Nr., HP-Leiste „HP 180 / 250“, Erzeugung/Verbrauch (live), bei Baustelle Fortschritt in % und „pausiert“, bei Pylon „an/aus · mit/ohne Strom“.

**Zeilen** (nur passende werden gezeigt, Reihenfolge fest):

| Zeile | bei | Wirkung | ausgegraut, wenn |
|---|---|---|---|
| Turm besetzen | Turm | wie E-Tippen | – |
| Schild an / aus | Pylon | wie E-Tippen | – |
| Reparieren (Kosten „≈ 12 E“) | fertiges Gebäude | startet Reparatur (5.6) | HP voll („Unbeschädigt“) oder Reparatur läuft („Wird repariert – 64 %“) |
| Abreißen (Rückgabe „+10 E · Kristall zurück“ / „+10 E · Glut geht verloren“) | fertiges Gebäude | Abriss (5.6) | Spieler sitzt im Turm (Menü dort ohnehin nicht erreichbar) |
| Bau abbrechen („Relikt zurück · +5 E“) | Baustelle | Abbruch (5.6) | – |
| Schließen | immer | schließt | – |

**Bedienung:** markiert ist anfangs die erste Zeile. W/S, ↑/↓, Mausrad, Steuerkreuz ↑/↓ oder linker Stick (Schwelle und Wiederholsperre wie Bauansicht: 0,55 / 0,25 s) bewegen die Markierung; E/LMB/Enter/Leertaste/A bestätigt. **Wurde mit Halten geöffnet, bestätigt das Loslassen nichts.** RMB/Rücktaste/B schließen. Touch: Tippen auf Zeile = ausführen; Tippen außerhalb oder „✕“ schließt.
Ausgegraute Zeile bestätigen: dumpfes Doppelklopfen, Zeile wackelt 0,2 s, Grund steht in der Zeile.
Das Menü schließt automatisch, wenn die Figur > Reichweite + 1,0 m vom Sockel ist, das Gebäude verschwindet (Zerstörung) oder bei Pause.

### 5.6 Abriss, Abbruch, Reparatur, Zerstörung
- **Abriss** eines fertigen Gebäudes: 2,0 s (Gerüst-Animation rückwärts), danach Sockel leer, **+50 % der Baukosten** zurück (gedeckelt durch Kapazität), Relikt nach Tabelle 2.2.
- **Glut-Abriss:** erste Bestätigung färbt die Zeile signalrot mit „Glut geht verloren – nochmal bestätigen“; zweite Bestätigung innerhalb **3 s Echtzeit** (`glutConfirmTime`) reißt ab, sonst zurückgesetzt.
- **Bauabbruch:** sofort, Relikt zurück (beide Varianten), 50 % der bereits gezogenen Energie zurück.
- **Reparatur:** zieht Energie nach 3.3 (4), +30 HP/s, Gesamtkosten = 0,5 · Baukosten · fehlende HP / max HP (Windrad von 30 auf 150 HP: 0,5 · 20 · 120/150 = 8 E in 4 s). Läuft weiter, wenn der Spieler weggeht; Gebäude bleibt dabei voll funktionsfähig. In M2 nur nach `damage()` erlebbar; ab M3 wichtig.
- **Zerstörung** (HP 0, in M2 nur `damage()`): Gebäude fällt in sich zusammen (Bretter-Partikel), Sockel leer, Relikt nach 2.2.

---

## 6. Zeitsteuerung (`TUNING.time`)

### 6.1 Stufen und Wechsel
- Drei Stufen: **Zeitlupe 0,3×**, **Normal 1×**, **Schnell 3×**. Start und nach Laden immer Normal (Zeitfaktor wird nicht gespeichert).
- `timeSlow` (T / Steuerkreuz ↑): ist Zeitlupe aktiv → Normal, sonst → Zeitlupe. `timeFast` (G / Steuerkreuz ↓): ist Schnell aktiv → Normal, sonst → Schnell. So kommt man mit **einem** Druck in jede Stufe und mit einem zweiten zurück zu Normal.
- Wechsel nicht hart, sondern exponentiell mit Zeitkonstante **0,12 s Echtzeit** (nach 0,36 s ≥ 95 % erreicht). Klang: kurzes „Ausatmen“ (abwärts gleitender Rauschfilter) bei Zeitlupe, „Aufziehen“ (Uhrwerk-Ticks) bei Schnell.
- **Pause** (P/Esc/Start) ist unabhängig: Zeitfaktor 0, nach der Pause gilt die vorherige Stufe.
- **3× statt 2×:** Bauzeiten 6–10 s werden zu 2–3,3 s Echtzeit, Energie-Warten (z. B. 45 E bei 1,55 E/s ≈ 29 s) zu ≈ 10 s – deutlich spürbar. 2× wäre beim Energiewarten zu zaghaft.
- **0,3× statt 0,5×:** soll eine echte Denkpause sein; 0,5× fühlt sich nur „zäh“ an. Kleiner als 0,25× wirkt wie eingefroren und lässt Ballons/Geschosse unlesbar stehen.

### 6.2 Standardverhalten in Menüs
- **Bauansicht:** `autoSlow: 'combat'` – automatisch Zeitlupe **nur, wenn Gegner aktiv sind** (ab M3; in M2 also nie). Beim Schließen wird eine **automatisch** gesetzte Zeitlupe zurückgenommen; hat der Spieler in der Bauansicht selbst umgeschaltet, bleibt seine Wahl. Begründung: Wer in Ruhe baut, will eher vorspulen als warten (PO-Wunsch); im Kampf ist die Draufsicht ein Moment der Übersicht und soll nicht zur Falle werden. Option `'always'`/`'never'` für Playtests.
- **Gebäudemenü:** kein automatischer Wechsel.
- **M3-Grenze (vorgemerkt):** Schnell nur, wenn keine Gegner aktiv (`fastOnlyWithoutEnemies`). Startet eine Welle bei Schnell → automatisch Normal + Toast „Angriff! Zeit normal“. Schnell-Taste während des Kampfs: verweigert (Doppelklopfen, Zeit-Anzeige wackelt). Zeitlupe ist **begrenzt** (6.6).

### 6.6 Zeitreserve – Zeitlupe ist begrenzt (Entscheidung Product Owner)
Zeitlupe ist ein **strategisches Mittel für Echtzeitkämpfe**, kein Dauerzustand. Sie verbraucht eine **Zeitreserve** (`TUNING.time.reserve`):
- **Kapazität** 6 s Echtzeit Zeitlupe (`reserve.max`), Start voll.
- **Verbrauch** 1 s pro Sekunde Echtzeit, solange Zeitlupe aktiv ist (auch während des Übergangs).
- **Aufladen** nur außerhalb der Zeitlupe, nach `reserve.regenDelay` = 1,5 s, mit `reserve.regenPerSec` = 0,2 s/s (leer → voll in 30 s). Bei Schnell **kein** Aufladen (sonst lädt man per Vorspulen auf).
- **Aktivieren** nur mit mindestens `reserve.minToActivate` = 1 s; sonst Doppelklopfen + Anzeige wackelt.
- **Leer** → automatisch zurück auf Normal, kurzer Klang („Uhr läuft ab“).
- **Nur die Pause** verbraucht nichts. **Entscheidung Producer:** Auch bei offenem Gebäudemenü (und in der Bauansicht) läuft die Reserve ab – das Menü ist kein Versteck, um die Zeitlupe gratis zu halten. Automatische Zeitlupe (M3, `autoSlow: 'combat'`) verbraucht ebenfalls Reserve und wird nur gesetzt, wenn die Aktivierung gelingt (`autoSlowed` bleibt sonst `false`).
- **Tod:** Stirbt die Figur, springt die Zeit sofort auf Normal; solange sie tot ist bzw. auf den Respawn wartet, wird keine Reserve verbraucht und Zeitlupe ist gesperrt (Doppelklopfen). Begründung (QA H2): Sonst dauert das Respawn-Warten in Zeitlupe real bis zu 10 s und leert die Reserve.
- **Anzeige:** Ring/Leiste an der Zeit-Anzeige; blinkt unter 1 s. Touch: Füllstand im Zeitlupe-Feld des Drei-Feld-Schalters.
- **Später (M4+):** Kapazität und Aufladung als Fortschritt (Relikte/Gebäude) – im Speicherstand bereits als Laufzeitwerte führen.
- **Grenzen im Speicherstand:** Kapazität höchstens `reserve.maxCap` = 30 s (mindestens `minToActivate`), Aufladerate höchstens `reserve.regenCap` = 2 s/s.
- **Abnahme:** 6 s Zeitlupe → automatisch Normal (± 1 Frame); Aktivieren mit 0,5 s Reserve verweigert; nach 1,5 s Verzögerung lädt 0,2 s/s; bei 3× kein Aufladen; im Gebäudemenü 2 s Zeitlupe → Reserve −2 s ± 0,1; Tod in Zeitlupe → Normal, Reserve unverändert bis zum Respawn.

### 6.3 Anzeige
- **Maus/Tastatur & Gamepad:** rechts neben der Energieleiste ein kleines Zeit-Symbol (stilisierte Sanduhr aus Messing) mit Text „0,3×“ / „1×“ / „3×“. Bei 1× nach 2 s auf 40 % Deckkraft gedimmt; bei Zeitlupe/Schnell voll sichtbar mit Farbton (Zeitlupe kühles Blau, Schnell Bernstein). Darunter für 2 s der Tastenhinweis „[T] Zeitlupe · [G] Schnell“ (Gamepad „[↑] / [↓]“) nach jedem Wechsel und beim ersten Spielstart.
- **Bildwirkung Zeitlupe:** leichte Vignette (0,25) und Entsättigung (0,2), in 0,12 s ein-/ausgeblendet. Schnell: keine Bildwirkung außer der Anzeige (schnell drehende Windräder sprechen für sich).
- **Touch:** Drei-Feld-Schalter „0,3× | 1× | 3×“ (je ≥ 44 × 44 px) oben links rechts neben dem Pause-Knopf; Tippen wählt direkt die Stufe. Aktive Stufe hervorgehoben.

### 6.4 Was skaliert wird (Simulationszeit = Echtzeit × Faktor)
**Skaliert:** Physik-Akkumulator (Anzahl der festen 60-Hz-Schritte), Spielerbewegung und Jetpack (inkl. Treibstoff), Schwerkraft/Flugbahnen, Geschosse, Übungsballons, Turm-Feuerrate, Hitze und Abkühlung, Energie (Erzeugung, Verbrauch, Bilanzglättung), Wind `wind(t)` und Windrad-Rotoren, Bau-, Abriss-, Reparaturfortschritt, Kristall-Rückkehr (20 s), Respawn-Verzögerung, Relikt-Wippen/Drehen, Gerüst-Überschwingen, Spielzeit `state().time`, Hammerschlag-Takt, M3: Gegner, Wellen-Timer.
**Nicht skaliert (Echtzeit):** Kamera (Folgen, Übergänge, Bauansicht-Fahrt, FOV, Shake-Abklingen), **Turm-Ausrichtung** (Zielen folgt der Eingabe in Echtzeit – sonst wäre Zeitlupe zum Zielen nutzlos), Eingabe-Empfindlichkeit und Stick-Wiederholsperren, alle UI-Animationen (Menüs, Toasts, Pulsieren, Halte-Ring, Glut-Bestätigungsfrist), Autosave-Intervall, Bildrate/FPS-Anzeige, Hinweis-Cooldowns, Zeit-Rampe selbst.
**Technik:** `simDt = dt · scale`; Physikschritte pro Bild höchstens 12. Reicht das nicht (langsames Gerät bei 3×), läuft das Spiel langsamer statt zu stocken: überschüssiger Akkumulator wird verworfen, die Anzeige zeigt dann den tatsächlichen Faktor (z. B. „2,4×“). Render-Interpolation bleibt (Zeitlupe ruckelt nicht trotz nur 18 Physikschritten/s).

### 6.5 Audio
- **Zeitlupe:** Tiefpass auf dem Effekt-Bus 2200 Hz (Rampe 0,12 s), neu ausgelöste Effekt-Sounds mit Tonhöhe × 0,8 (gilt für prozedurale Oszillatoren und Rausch-Filterfrequenzen). Wind-Ambiente: −3 dB, keine Tonhöhenänderung. UI-Klänge unverändert.
- **Schnell:** keine Tonhöhenänderung (kein „Mickey-Maus“-Effekt). Gleichartige Effekt-Sounds je Quelle höchstens alle 0,15 s Echtzeit (Hammer rattert nicht).
- **Normal:** wie bisher.

---

## 7. HUD

| Element | Ort | Verhalten |
|---|---|---|
| **Energieleiste** | oben Mitte, 220 px breit | Messing-Füllung (`#c9a24a`) im dunklen Holzrahmen; Text „84 / 200“; Bilanz „+1,6/s“ in Grasgrün (`#a9c35a`) bzw. „−0,8/s“ in Signalrot (`#c8452f`), geglättet (1 s), **pro Sekunde Simulationszeit**. Bei `starved`: Rahmen pulsiert rot (1 Hz Echtzeit). Immer sichtbar (zu Fuß und im Turm). |
| **Wind-Wimpel** | links neben der Leiste | kleiner Stoffwimpel, flattert schneller und steht steiler bei mehr Wind |
| **Zeit-Anzeige** | rechts neben der Leiste (Touch: Schalter oben links) | 6.3 |
| **Relikt-Gürtel** | Maus/Tastatur & Gamepad: **unten Mitte**, 5 × 60 px; Touch: **oben Mitte unter der Energieleiste**, 5 × 48 px (kollidiert nicht mit Stick-Zone links und Knöpfen rechts); **Touch-Bauansicht: unten Mitte** zwischen „Ablegen“ und „Bauen ✓“ (5.3) | Gestaltung: Lederriemen mit fünf Messing-Fassungen, gewählter Platz hebt sich 4 px und bekommt eine helle Kante. Zu Fuß nach 4 s ohne Änderung auf 50 % Deckkraft gedimmt; in Bauansicht voll. Im Turm ausgeblendet. Gamepad-Hinweis „[←][→] · [X] Bauen“ unter der Leiste, wenn ein Gamepad aktiv ist. |
| **Sockel in der Welt** | Welt | Sockelscheibe immer sichtbar. Leere Sockel: schwach glimmende Rillen + schwebende Messing-Raute bis **25 m** Entfernung. In Reichweite: Ring leuchtet, Raute hebt sich. |
| **Baufortschritt** | über der Baustelle | Ring 0–100 %, immer sichtbar bis 40 m; bei „pausiert“ blinkt ein kleines Sanduhr-Symbol |
| **Gebäudezustand** | über dem Gebäude | HP-Leiste nur wenn beschädigt, in Reparatur oder Spieler ≤ 8 m. Pylon ohne Strom: Kuppel aus, Blitz-Symbol durchgestrichen. Turm im Notbetrieb: Hitzeleiste bekommt gestrichelten Rand + Text „Notbetrieb“. |
| **Bauansicht-Infofeld** | unten Mitte (über dem Gürtel); Touch: oben unter der Energieleiste, zwischen Zeitschalter und ✕ | 5.3 |
| **Gebäudemenü** | rechts der Bildschirmmitte; Touch: rechtsbündig **unter Gürtel und ✕**, Zeilen zweispaltig (je 48 px) | 5.5 |
| **Toast** | unten Mitte über dem Kontext-Hinweis (Desktop über dem Gürtel); Touch: unter dem Gürtel, bei offenem Gebäudemenü am unteren Rand, in der Bauansicht **über dem Infofeld** (verdeckt keine Sockel, QA H7) | Relikt gefunden, „Bau fertig: Windrad“, „Gürtel voll“, 2,5 s Echtzeit |

Touch-Knöpfe: „Bauen“/„⚙“ sitzen direkt unter dem Kontextknopf (oben rechts). In der Bauansicht: „Bauen ✓“ unten rechts (≥ 64 px), „Ablegen“ unten links, „✕“ oben rechts; Stick, Sprung, Feuer, Zielen ausgeblendet.

---

## 8. Feedback und Look

### 8.1 Formsprache (eigene Handschrift, keine Vorlage aus bestehenden Spielen)
Grundidee: **„Werkstatt der Inselbewohner“** – alles wirkt zusammengezimmert, geflickt, liebevoll; Holz trägt, Segeltuch fängt, Messing verbindet, Stein gründet. Warme Palette aus ART-DIRECTION, Akzentfarbe je Variante (Kristall: kühles Blau in Fassungen; Glut: glühende Nähte `#ff8a3c`).
- **Sockel:** runde, leicht unebene Steinplatte aus 6 Segmenten, Messing-Ring in die Fugen gegossen, eingeritzte Wellenlinien (Wind-Ornament). Kraftlinien-Sockel zusätzlich mit drei Messingbändern.
- **Windrad:** dreibeiniger Holzbock mit Seilverspannung, oben ein drehbarer Kopf mit **fünf Segeltuch-Flügeln** auf Holzspieren (cremeweiß, je ein rotbrauner Flickstreifen), Messingnabe, hinten eine **Stoff-Windfahne** wie ein langes Banner. Flügel drehen mit `2,4 · wind` rad/s, Banner flattert.
- **Generator:** gedrungene Steintrommel, darauf ein offenes **Messing-Schwungrad** (dreht konstant ~1 U/s), seitliches Bullauge mit warmem Glimmen, kleine Dampfwölkchen aus einem Kupferrohr.
- **Geschützturm:** M1-Modell auf der Sockelscheibe (unverändert).
- **Schildpylon:** drei schräg gestellte, mit Tauen gebundene Holzstangen, die einen Messingreif tragen; darin schwebt langsam kreisend ein Kristall. Kuppel: halbtransparent, warm-weiß, mit feinen **„Nahtlinien“ wie genähte Stoffbahnen** (Meridiane), leichtes Atmen der Deckkraft. Kein Waben-/Hex-Muster.
- **Gerüst:** Holzstangen + Querlatten + ein Seil mit Eimer. Wächst in **4 Stufen** (bei 25/50/75/100 % springt jeweils ein Teil des Gebäudes mit kurzem Überschwingen 1,0 → 1,08 → 1,0 in 0,15 s heraus), Gerüst verschwindet bei 100 % mit Staubring.
- **Bauansicht:** Von oben wirkt die Insel wie ein **Bauplan auf Pergament**: Wasser/Himmel unter der Insel um 30 % abgedunkelt, Sockelmarkierungen als feine Messing-Linien. Geister-Vorschau in Variantenfarbe mit Bleistift-Schraffur-Kante.

### 8.1a Fußkamera und Baumkronen (Nachtrag Producer)
Befund: Baumkronen schoben sich direkt vor die Kamera und verdeckten die halbe Sicht – die Kamera-Kollision kennt nur die Stämme. **Lösung: Kronen ausblenden statt die Kamera zu verkürzen.** Kronen in die Kollision aufzunehmen ließe die Kamera beim Laufen durch den Wald ständig vor- und zurückspringen (große Kugeln auf Kopfhöhe, dicht beieinander); das widerspricht „Kamera nie springen“. Stattdessen gilt jede Krone als Kugel: Liegt sie auf der Sichtlinie Kamera → Figur (Abstand < Radius + 0,35 m) oder näher als Radius + 1,2 m an der Kamera, wird sie in 0,18 s (Echtzeit) auf 22 % Deckkraft ausgeblendet (`TUNING.camera.crownFade`), danach ebenso wieder eingeblendet. Umgesetzt mit wenigen vorab erzeugten durchsichtigen Material-Stufen je Laubfarbe (kein Shader-Neubau je Baum, mobilgerät-tauglich). Nur zu Fuß; im Turm und in der Bauansicht bleiben alle Kronen sichtbar.

### 8.2 Sound (prozedural, WebAudio, keine Dateien – wie M1)
- **Hammerschlag** alle 0,45 ± 0,12 s Simulationszeit an jeder Baustelle (räumlich, bis 30 m hörbar): kurzer Rausch-Burst, Bandpass 900–1400 Hz, + Sinus-„Tock“ 180 Hz, Abklingzeit 60 ms, Tonhöhe ± 12 %. Nie zweimal gleich. Bei Schnell höchstens alle 0,15 s Echtzeit je Baustelle.
- **Bau fertig:** kleine Glocke = 3 Sinus mit Verhältnissen 1 : 2,76 : 5,4 bei ≈ 880 Hz, 1,2 s Ausklang, leise.
- **Abriss:** Holzknacken (Rauschen, schneller Hochpass-Sweep abwärts) + 3–5 fallende „Bretter“-Tocks.
- **Bauansicht:** Öffnen = Papierrascheln (gefiltertes Rauschen, 0,3 s) + leiser Aufwärts-Sweep; Sockelwechsel = sehr kurzer Tick (2 kHz, 10 ms); Bestätigen = satter „Thunk“; verweigert = dumpfes Doppelklopfen; Ablegen = weiches „Plopp“.
- **Gebäudemenü:** Öffnen = weicher Holzklick, Zeilenwechsel = Tick, Reparatur läuft = leises Feilen im Takt.
- **Relikte:** Kristall = Glasglöckchen (zwei hohe Sinus, leicht verstimmt); Glut = Knistern (Rausch-Impulse) + warmer tiefer Ton.
- **Windrad:** leises Holzknarzen, Rate proportional zur Drehzahl; Generator: tiefes Summen + gelegentliches Zischen.
- **Wind-Sound** (bestehend) darf mit `wind(t)` lauter/heller werden (Gain 0,12 … 0,2).
- **Zeit:** siehe 6.5.

---

## 9. Persistenz

**Ja**, in `localStorage`, Schlüssel `driftholm.save.v1` (Schlüssel bleibt), **Format-Version 2**.

```json
{
  "version": 2,
  "savedAt": 1766246400000,
  "time": 312.4,
  "energy": 84.2,
  "belt": [
    { "key": "windmill:crystal", "n": 2 },
    null,
    { "key": "turret:glut", "n": 1 },
    null,
    null
  ],
  "beltSelected": 0,
  "dropped": [{ "key": "pylon:crystal", "x": 3.1, "y": 6.2, "z": -4.0 }],
  "collected": ["H1", "H3", "N1"],
  "crystalReturns": [{ "key": "generator:crystal", "remaining": 12.5 }],
  "sockets": [
    { "id": 0, "state": "ready", "type": "turret", "variant": "crystal", "hp": 280, "on": true, "repairing": true },
    { "id": 2, "state": "building", "type": "windmill", "variant": "crystal", "progress": 0.42, "drawn": 8.4 },
    { "id": 3, "state": "empty" }
  ]
}
```
- **Migration von Version 1:** `inventory` wird in Schlüsselreihenfolge in die Plätze 1–5 einsortiert (Stapel > 9 → Rest als abgelegte Relikte), überzählige Arten werden als abgelegte Relikte im Kreis r = 3 m um den Spawnpunkt gespeichert. Danach als Version 2 speichern. Andere Versionen → frischer Start.
- **Speichern:** nach Bau-Start, Bau-Ende, Abriss, Abbruch, Reparatur-Start/-Ende, Aufsammeln, Ablegen, alle 10 s **Echtzeit** und bei `visibilitychange`/`pagehide`.
- **Laden** beim Start. Abriss im Gange wird beim Laden sofort abgeschlossen. Spielerposition und Zeitfaktor werden nicht gespeichert (Start am Spawn, Normal).
- `?fresh` ignoriert und überschreibt den Stand. **`?test` startet immer frisch und speichert nicht**, außer zusätzlich `?save`.
- Unlesbarer Stand → frischer Start, kein Absturz, Warnung in der Konsole.
- **Härtung gegen manipulierte/fremde Stände (QA F1, Review R1/R2):** Stapel werden auf die größte Stapelstufe (`max(belt.stackSteps)` = 9) gekappt, Migration v1 je Art auf `save.maxDropped`; abgelegte Relikte (gespeicherte + Überlauf) insgesamt höchstens `save.maxDropped` = 72 (= 8 Plätze × 9), der Rest verfällt. Stapellimit nur aus `belt.stackSteps`, Platzzahl ganzzahlig 1…`slotsMax`, sonst Startwerte. `crystalReturns`: Restzeit auf [0, `crystalReturnTime`] geklemmt, Einträge mit ungültigem Sockel werden verworfen. Zeitreserve-Fortschritt auf `reserve.maxCap`/`regenCap` begrenzt.

---

## 10. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().energy` | `{ stored, capacity, income, drain, net, netSmoothed, wind, starved }` (income/drain/net = momentane E/s Simulationszeit) |
| `state().belt` | `{ slots: [{ key, n } \| null × 5], selected }` |
| `state().inventory` | abgeleitet: `{ 'windmill:crystal': 1 }` (Summe über Gürtel; bleibt für bestehende Tests) |
| `state().nearSocket` | ID des Sockels in Reichweite oder −1 |
| `state().buildView` | `{ open, transition (0..1), relicSlot, socket (gewählt oder −1), marks: ['free'\|'occupied'\|'unsuitable'\|'blocked' × 8], autoSlowed }` |
| `state().buildingMenu` | `{ open, socket, rows: [id…], hovered, openedByHold, glutArmed }` |
| `state().timeScale` | `{ step: 'slow'\|'normal'\|'fast', target, current }` |
| `state().turret.starved` | Turm im Notbetrieb |
| `state().shotsFired` | abgegebene Turmschüsse gesamt (`shots` = aktive Geschosse) |
| `state().camera.crownsOccluding` / `crownsFaded` | Baumkronen, die gerade die Sicht der Fußkamera verdecken bzw. ausgeblendet sind |
| `sockets()` | `[{ id, x, y, z, state, type, variant, progress, hp, on, powered, repairing }]` |
| `relics()` | `[{ id, island, x, y, z, building, variant, collected }]` |
| `dropped()` | `[{ key, x, y, z, pickable }]` |
| `neighborIsland()` | `{ x, y, z, edgeGap }` (gemessener Kante-zu-Kante-Abstand) |
| `build(socket, type, variant = 'crystal', { instant = false, free = false })` | startet Bau wie über die Bauansicht (verbraucht Relikt aus dem Gürtel; `free` = ohne Relikt/Energie); `instant` = sofort fertig; `false`, wenn nicht erlaubt (belegt, `onlySockets`, blockiert) |
| `demolish(socket, { instant = false })` | Abriss/Abbruch wie über das Gebäudemenü (ohne Glut-Rückfrage) |
| `repair(socket)` | Reparatur starten |
| `giveRelic(type, variant, n = 1)` | Gürtel ändern (n darf negativ sein); gibt Anzahl zurück, die tatsächlich Platz fand |
| `setEnergy(n)`, `setWind(v \| null)`, `damage(socket, hp)`, `togglePylon(socket)` | wie bisher |
| `setTimeScale(step \| number, { instant = false })` | Zeitstufe setzen; `instant` überspringt die Rampe (für Tests) |
| `viewTap(socket)` / `viewConfirm()` | Touch-Simulation in der Bauansicht (Sockel antippen / „Bauen ✓“) |
| `beltTap(slot)` | Touch-Simulation Gürtelplatz (0–4) |
| `save()`, `load()`, `clearSave()` | Persistenz direkt auslösen |

`advance(frames, dt)` bleibt in **Echtzeit**-dt; der Zeitfaktor wirkt also wie im Spiel.
Für Touch-Tests: `press('TouchBuildingMenu')`/`release(...)`, `press('TouchTimeSlow'|'TouchTimeNormal'|'TouchTimeFast')`.

**Auswirkung auf M1-Tests:** Einsteigen am Turm geschieht beim **Loslassen** von E (Tippen < 0,35 s). E2E-Test A10 nutzt `press('KeyE')`, 1 Frame, `release('KeyE')`.

---

## 11. Abgleich mit dem Original (Project Nomads, 2002)

**Quellenlage:** Direkter Abruf der Seiten war im Netzwerk gesperrt; ausgewertet wurden Suchergebnis-Auszüge (Stand 20.12.2026). Handbuch und Referenzkarte existieren online (s. Quellen), ihr Text war nicht lesbar → Details, die nur dort stehen könnten, sind als **unbekannt** markiert. Übernommen werden **nur Mechaniken**; Gestaltung, Namen, Begriffe, Look und UI sind eigen (Gürtel als Lederriemen mit Messingfassungen, Bauplan-Draufsicht, Holztafel-Menü).

| Mechanik | Original (Quelle) | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| **Artefakte tragen** | Gürtel mit **5 Plätzen** [Q2]; ein Walkthrough nennt je nach Fortschritt 4, 5 und 6 Plätze [Q6], ein Test „anfangs nur drei“ [Q5], Spielstand-Wert `setmaxartefacts` bis 6 [Q9] → Platzzahl wächst offenbar im Spielverlauf. Eigene Taste „Artefakt wegwerfen“ auf der Referenzkarte [Q8]. Stapeln: **unbekannt**. | Gürtel mit 5 Plätzen als einziges Inventar; Ablegen möglich. | **Stapeln je Art** (Original unbekannt): unsere Relikte sind gleichartige Baupläne; ohne Stapeln wäre der Gürtel reine Verwaltung. Fester 5er-Gürtel in M2; Erweiterung als spätere Belohnung offen (Frage 14). |
| **Bauen** | Artefakt im Gürtel wählen → Kamera wechselt in **Draufsicht**, freie Plätze werden durchgeschaltet mit dem **Mausrad**, **Klick** baut [Q4, Q1]. **Steht die Figur im Weg, kann nicht gebaut werden** [Q7]. Artefakt „entfaltet“ sich schnell zum Gebäude [Q1]. Ob die Welt beim Platzieren pausiert/verlangsamt: **unbekannt**. Ob man von überall auf der Insel bauen kann: **unbekannt** (Auszüge sprechen nur von „Artefakt wählen, Inselteil wählen“). | Ablauf Gürtel → Draufsicht → Platz durchschalten (Mausrad) → bestätigen; Figur-im-Weg-Regel; Bauen von überall auf der eigenen Insel. | **Sichtbare Bauzeit mit Gerüst** statt schnellem Entfalten: Bauen soll handwerklich wirken, und Energie-Engpässe sollen spürbar sein. Zusätzlich Maus-Cursor, Gamepad, Touch. Welt läuft weiter (+ freie Zeitsteuerung) statt Annahme über das Original. |
| **Bauplätze / Platzmangel** | Gebäude nur auf **vordefinierten Plätzen** („Sockel“) [Q5], etwa ein halbes Dutzend pro Insel [Q2]; **manche Gebäude nur auf bestimmten Plätzen** (z. B. Hangar) [Q1]; „wenig Platz“, aber kaum Strategie bei der Platzwahl [Q3]. | Feste Sockel (8), Knappheit, typ-gebundene Plätze (Pylon nur auf Kraftlinien-Sockeln). | Platzwahl soll **mehr** Strategie tragen als im Original (Kritik [Q3]): Pylon-Kuppel-Abdeckung, Wege zu Türmen, Sockel-/Gürtel-Knappheit erzwingen Entscheidungen. |
| **Gebäude bedienen** | Hinlaufen, **Benutzen-Taste**, Menü mit mehreren Optionen [Q2]; jedes Gebäude kann **repariert** oder **in sein Artefakt zerlegt** werden [Q2]. Konkrete Menü-Form: **unbekannt**. Konflikt Benutzen/Turm: **unbekannt**. | Hinlaufen + E, Gebäudemenü mit Reparieren/Abreißen, Relikt zurück. | Am Turm: E tippen = einsteigen, E halten = Menü (unsere Lösung, Original unbekannt). Abriss gibt zusätzlich 50 % Energie zurück (Anreiz zum Umplanen). |
| **Artefakt-Typen rot/blau ↔ Glut/Kristall** | Artefakte sind **rot oder blau** [Q1]. **Rot = eine Ladung**: Gebäude zerstört → Artefakt weg; **blau = wiederverwendbar**: kehrt aus den Trümmern zurück [Q10, Q11]. Rot+blau in der „Artefakt-Presse“ ergibt ein Ergebnis mit einer Ladung [Q6]. Ob rote Artefakte beim **Zerlegen** verloren gehen: **unbekannt**. Ob rote stärker sind: **unbekannt**. | Zwei Sorten: Kristall (blau, kehrt nach Zerstörung zurück), Glut (rot/orange, einmalig). | Glut ist **stärker** (×1,5 Erzeugung usw.), damit „einmalig“ eine echte Abwägung wird statt nur ein Nachteil. Glut geht auch beim Abriss verloren (doppelte Bestätigung). Kristall kehrt nach **20 s** zurück (sichtbarer Funke) statt aus Trümmern aufzusammeln – weniger Laufarbeit. Keine Presse in M2. |
| **Energie** | Eine Insel-Energie; genutzt für **Bau, Betrieb von Geschütztürmen, Reparatur** [Q7, Q12]. Basisinsel hat einen **Windgenerator** [Q2]; Kraftwerk nötig, „Sammler“ hilft [Q5]. Drei Helden mit unterschiedlichen, aber funktional gleichen Energiequellen (Sonne, Wind, Erdwärme) [Q12, Q13]. Genaue Raten/Kapazitäten: **unbekannt**. | Eine Ressource Energie; Verbraucher Bau/Turmschüsse/Reparatur; Windrad als Grunderzeuger, Generator als Kraftwerk. | **Wind schwankt** sichtbar (`wind(t)`) → Windrad vs. Generator ist eine Entscheidung. **Grundstrom 0,5 E/s**: nie Sackgasse. Turm im Notbetrieb statt Ausfall. |
| **Nachbarinsel / Jetpack** | Figur hat ein **Jetpack**, das je Level über ein Power-up aktiviert wird [Q5]. Wie andere Inseln erreicht werden (Fliegen der Insel, Gleiter, Andocken): in den Auszügen **unbekannt**. | Jetpack als Weg zur Nachbarinsel. | Jetpack ist von Anfang an da (M1-Gefühl), Nachbarinsel als kleine Sprung-Herausforderung mit Relikt-Belohnung. Insel-Fliegen erst später. |
| **Zeit** | **Keine Zeitsteuerung belegt**: in keiner gefundenen Quelle (Tests, Vorschau, Wiki-Auszüge) ist Zeitlupe/Schnellvorlauf/Spieltempo erwähnt. Ob beim Bauen pausiert wird: **unbekannt**. Handbuch/Referenzkarte konnten nicht gelesen werden – ein Tempo-Regler dort ist **nicht ausgeschlossen**. | – | **Neu in Driftholm** (PO-Wunsch): Zeitlupe als Denkpause im Kampf, Schnell gegen Warten beim Aufbau. Ab M3 Schnell nur ohne Gegner, damit es kein „Kampf überspringen“ wird. |

**Quellen** (nur über Suchergebnis-Auszüge ausgewertet):
- [Q1] Wikipedia „Project Nomads“ – https://en.wikipedia.org/wiki/Project_Nomads
- [Q2] GameSpot, Project Nomads Preview – https://www.gamespot.com/articles/project-nomads-preview/1100-2876551/
- [Q3] GameSpot, Project: Nomads Review – https://www.gamespot.com/reviews/project-nomads-review/1900-2896666/
- [Q4] PC Invasion, Project Nomads (PC) – https://www.pcinvasion.com/project-nomads-pc/
- [Q5] OldPCGaming, Project Nomads (2002) – https://oldpcgaming.net/project-nomads/
- [Q6] 8Gamers, Project Nomads: Walkthrough – http://8gamers.net/article/view/158861/
- [Q7] LaunchBox Games Database – https://gamesdb.launchbox-app.com/games/details/110408-project-nomads
- [Q8] Referenzkarte (PDF) – https://oldgamesdownload.com/wp-content/uploads/manuals/project-nomads_win_reference-card_en_a8z.pdf
- [Q9] Cheat Code Central / Cheatbook (setmaxartefacts) – https://www.cheatcc.com/articles/project-nomads-cheats-codes-cheat-codes-walkthrough-guide-faq-unlockables-for-pc-pc/ , https://www.cheatbook.de/files/projeno.htm
- [Q10] TV Tropes – https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/ProjectNomads
- [Q11] Encyclopedia Gamia – https://gamia-archive.fandom.com/wiki/Project_Nomads
- [Q12] r/ProjectNomads, General Info/Guides – https://www.reddit.com/r/ProjectNomads/comments/v16bvk/general_info_guides_faqs_manuals_etc
- [Q13] Steam-Gruppe Project Nomads fans – https://steamcommunity.com/groups/ProjectNomadsfans
- Handbuch (Internet Archive, Text nicht lesbar) – https://archive.org/details/project-nomads-manual

**Lohnt sich nachzulesen**, sobald `archive.org`/`oldgamesdownload.com` erreichbar sind: Handbuch und Referenzkarte zu Pause/Tempo beim Platzieren, Gürtel-Stapelung, Verlust roter Artefakte beim Zerlegen.

---

### 11.x Nachtrag Product Owner
- **Gürtel:** Original-Gürtel wuchs vermutlich im Spielverlauf → bei uns Stapellimit + Platzzahl als verdienbarer Fortschritt (Erweiterungen, Lager-Gebäude ab M4).
- **Zeitsteuerung:** Im Original nicht belegt (eigene Ergänzung). Zeitlupe als begrenzte Ressource für Echtzeitkämpfe; Schnellvorlauf für Wartezeiten.
- **Quelle der Wahl:** Original-Handbuch (archive.org, im Netzwerk derzeit gesperrt) und vom Product Owner gelieferte Screenshots aus Gameplay-Videos.

## 12. Auswirkung auf bestehenden Code (`src/systems/`)

| Datei | bleibt gültig | ändert sich / entfällt |
|---|---|---|
| `base.ts` (`BaseSim`) | Energie (3.3), Pylon-Hysterese, Turmschuss/Notbetrieb, Bau/Abriss/Abbruch/Zerstörung, Kristall-Rückkehr, `canBuild`/`build`/`demolish`, Ereignisse | `inventory` wird vom **Gürtel** verwaltet (neues Modul `belt.ts`: 5 Plätze, Stapel ≤ 9, `add` liefert „passt nicht“ → abgelegtes Relikt); `canBuild` prüft zusätzlich `onlySockets` und „Figur blockiert“ (Position als Parameter, Sim bleibt DOM-frei); **Reparatur** (`repairing`, Energie in Schritt 4); Rückgabe ins Inventar bei vollem Gürtel → Ereignis `relicOverflow` mit Sockel-ID. Das Umbau-Feld `next` wird nicht mehr benutzt (kann bleiben oder entfernt werden). |
| `interact.ts` (`InteractHold`) | Tippen/Halten-Logik (0,35 s, Loslassen = Benutzen) | `openMenu` öffnet jetzt das **Gebäudemenü**; leerer Sockel → Bauansicht; Windrad/Generator/Baustelle öffnen beim Drücken das Gebäudemenü. |
| `radialMenu.ts` | `effectiveVariant`, Infotexte (`slotInfo`-Zeilen für Kosten/Erzeugung/Rückgabe) als Vorlage für Infofeld/Infokopf | **entfällt** – ersetzt durch `buildView.ts` (Sockel-Markierungen, Auswahlreihenfolge, Cursor-Snap, Stick-Richtung; rein logisch, testbar) und `buildingMenu.ts` (Zeilen je Zustand, Glut-Bestätigung). `TUNING.build.menu` ist als veraltet markiert und wird mit der Datei gelöscht. `GLUT_CONFIRM_TIME` → `TUNING.build.glutConfirmTime`. |
| `save.ts` | Grundgerüst, `loadFrom`/`saveTo`, Fehlerbehandlung | Format-Version 2 (Gürtel, `beltSelected`, `dropped`, `repairing`) + Migration von 1 (9.); `TUNING.save.version` → 2 gemeinsam mit der Umstellung. |
| `geometry.ts` | `socketReach`, `pushOut`, `neighborPlacement`, `edgeGap`, `canPickup` | neu: `socketBlocked(px, pz, socket)`, `onHomeIsland(px, pz)`. |
| `wind.ts`, `types.ts` | unverändert | `types.ts`: `BuildingStats` um `onlySockets` ergänzen. |
| neu `time.ts` | – | Zeitstufen, Rampe, `simDt`, Schritt-Begrenzung (6.4), M3-Sperre. |
| außerhalb `systems` | – | `main.ts`: `simDt` für Physik/Targets/Shots, Turm-Ausrichtung mit Echtzeit-dt; `input.ts`: neue Aktionen (5.1); `cameraRig.ts`: Bauansicht-Pose + Übergang; `hud.ts`: Gürtel, Zeit, Infofeld, Gebäudemenü; `touch.ts`: neue Knöpfe/Schalter; `audio.ts`: Effekt-Bus mit Tiefpass/Tonhöhe. |

Unit-Tests in `tests/unit/m2systems.test.ts` für Radialmenü entfallen; Energie-/Bau-/Speicher-Tests bleiben und werden um Gürtel/Reparatur/Migration ergänzt.

---

## 13. Abnahmekriterien (messbar)

Alle Werte über `?test&webgl`, deterministisch mit `advance()`, sofern nicht „Playtest“. Zeitangaben in Simulationszeit, sofern nicht „Echtzeit“; Tests mit Zeitfaktor ≠ 1 nutzen `setTimeScale(…, { instant: true })`.

**Welt, Sockel, Relikte**

| ID | Kriterium | Sollwert |
|---|---|---|
| B1 | `sockets()` liefert 8 Sockel an den Positionen aus 2.3 (x/z ± 0,05 m); Sockel 0/1 `ready`, Typ `turret`, Variante `crystal`; übrige `empty` | ja |
| B2 | Sockelmitten paarweise ≥ 8 m; keine Deko näher als 4,5 m an einer Sockelmitte; Sockeloberseite waagerecht (Neigung < 1°) | ja |
| B3 | Frischer Stand: `stored` = 60, `capacity` = 100, `belt.slots` = `[{windmill:crystal, 1}, null, null, null, null]`, `selected` = 0, 6 Relikte `collected = false`, `dropped()` leer | ja |
| B4 | Relikt: ≤ 1,2 m horizontal und ≤ 2,0 m vertikal → Gürtel +1, `collected = true`, Toast; bei 1,4 m horizontal → nicht | ja |
| B5 | Nachbarinsel: Collider vorhanden (`grounded` auf ihr), `edgeGap` = 12 ± 1 m, Höhe −4 ± 0,5 m | ja |
| B6 | Sprung zur Nachbarinsel: Sprint + Sprung + Halten → Landung auf Mooszahn in 10/10 Läufen; nur Sprung → **nicht**; Rückweg mit Jetpack 10/10 | ja |

**Gürtel**

| ID | Kriterium | Sollwert |
|---|---|---|
| B7 | Gleiche Art stapelt auf demselben Platz bis zum Stapellimit (Start **3**, 5.2); die 4. Aufnahme dieser Art schlägt fehl („Stapel voll“). Nach `setBelt(8, 9)` stapelt sie bis 9, die 10. schlägt fehl | ja |
| B8 | 5 verschiedene Arten im Gürtel: 6. Art beim Drüberlaufen → nicht aufgenommen, `collected` bleibt `false`, Toast „Gürtel voll“ höchstens 1× je 3 s Echtzeit | ja |
| B9 | Leert sich Platz 2, bleiben Plätze 3–5 an ihrer Stelle; nächste neue Art belegt Platz 2 | ja |
| B10 | Ablegen: `dropped()` +1 im Abstand 1,2 ± 0,1 m vor der Figur, Gürtel −1; im Flug (`grounded = false`) verweigert; `pickable` erst nach Verlassen des Radius **und** ≥ 1,5 s | ja |
| B11 | Kristall-Abriss bei vollem Gürtel (andere 5 Arten): Relikt erscheint in `dropped()` am Sockel, nicht verloren | ja |

**Bauansicht**

| ID | Kriterium | Sollwert |
|---|---|---|
| B12 | Taste 1 zu Fuß auf der Heimatinsel → `buildView.open`, `relicSlot` = 0 im selben Frame; Kamera erreicht die Bauansicht-Pose nach 0,6 s **Echtzeit** ± 1 Frame – gleich bei Zeitfaktor 0,3, 1 und 3 | ja |
| B13 | Bauansicht-Pose: Neigung 68 ± 1°, FOV 50; alle 8 Sockel im Bild bei 1280×720, 1024×768 und 640×360. Kamerahöhe: Grundhöhe 36 m, automatisch angehoben bis alle Sockel im freien Bereich liegen (5.3): Desktop ≤ 48 m (gemessen 42 m); Touch ≤ 50 m bei 640×360 und 844×390 (gemessen 49 / 44 m), kein Sockel-Marker unter einem Bedienelement oder dem Toast, kleinster Sockelabstand ≥ `touchHitPx` | ja |
| B14 | Auf Mooszahn oder im Turm: 1–5/B/X öffnen nicht, Hinweis „Nur auf deiner Insel“ bzw. keine Reaktion im Turm | ja |
| B15 | Markierungen mit Kristall-Pylon gewählt (frischer Stand): Sockel 0/1 `occupied`, 3 und 6 `free`, 2/4/5/7 `unsuitable`; mit Windrad: 2–7 `free` | ja |
| B16 | Figur per `teleport` 1,5 m neben Sockelmitte 2 → Sockel 2 `blocked`, nicht wählbar, `build(2, …)` → `false`; bei 2,5 m → `free` | ja |
| B17 | Mausrad/D/→/Steuerkreuz → wählt den nächsten **wählbaren** Sockel im Uhrzeigersinn (Bildschirm), überspringt nicht wählbare, springt am Ende zum Anfang | ja |
| B18 | Maus-Cursor 60 px neben Sockel 3 (Bildschirm) → `socket = 3`; 120 px von jedem wählbaren Sockel → Auswahl unverändert | ja |
| B19 | Gamepad-Stick 0,7 Richtung eines Nachbarsockels (≤ 60° Abweichung) → dieser wird gewählt; Stick 0,4 → keine Änderung; gehalten → nächster Wechsel frühestens nach 0,25 s Echtzeit | ja |
| B20 | Touch: `beltTap(0)` öffnet; `viewTap(4)` wählt Sockel 4 ohne zu bauen; `viewConfirm()` baut; ✕ schließt ohne Bau; Trefferradius ≥ 44 px und „Bauen ✓“ ≥ 64 px bei 640×360 | ja |
| B21 | Bestätigen: Gürtel −1, Sockel `building`, Gerüst sichtbar, Ansicht schließt (Rückfahrt 0,6 s Echtzeit); ohne wählbaren Sockel: nichts passiert, Gürtel/Energie unverändert | ja |
| B22 | In der Bauansicht: Spielergeschwindigkeit nach 0,15 s = 0, `look()` ändert nichts, keine Schüsse, kein Sprung; Welt läuft (Ballon-Positionen ändern sich) | ja |
| B23 | E an leerem Sockel 4 in Reichweite → Bauansicht mit `socket = 4` vorgewählt | ja |

**Gebäudemenü**

| ID | Kriterium | Sollwert |
|---|---|---|
| B24 | Am fertigen Turm: E tippen (5 Frames) → beim Loslassen Modus `turret`, kein Menü; E halten → `buildingMenu.open` nach 0,35 s ± 1 Frame, Modus bleibt `foot`; Loslassen danach bestätigt nichts | ja |
| B25 | Am Windrad: E-Druck → Menü im selben Frame; Zeilen `['repair', 'demolish', 'close']`; an Baustelle `['cancel', 'close']`; am Pylon `['toggle', 'repair', 'demolish', 'close']` | ja |
| B26 | Touch: Knopf „⚙“ nur sichtbar, wenn ein bebauter Sockel in Reichweite ist und zu Fuß; Tippen öffnet Menü | ja |
| B27 | Außer Reichweite (> 4,0 m Mitte–Mitte oder > 2,5 m Höhe) kein Hinweis, kein Menü; offenes Menü schließt bei > 5,0 m | ja |
| B28 | Reparieren bei vollen HP ausgegraut: Bestätigen ändert nichts | ja |

**Abriss, Abbruch, Reparatur, Glut**

| ID | Kriterium | Sollwert |
|---|---|---|
| B29 | Abriss Kristall-Windrad: 2,0 s ± 1 Frame, +10 E, Gürtel `windmill:crystal` +1 | ja |
| B30 | Abriss Glut: erste Bestätigung reißt nicht ab; zweite innerhalb 3 s Echtzeit → Abriss, Relikt nicht zurück; nach 3 s zurückgesetzt (auch bei Zeitfaktor 3 gilt die Frist in Echtzeit) | ja |
| B31 | Bauabbruch bei 50 %: Relikt zurück (auch Glut), +50 % der gezogenen Energie (Windrad: +5 E ± 0,1) | ja |
| B32 | Reparatur: Windrad (150 HP) auf Sockel 2, `damage(2, 120)` → HP 30; `repair(2)` bei vollem Speicher → nach 4,0 s ± 1 Frame HP = 150, Energie −8,0 ± 0,1 E (Einnahmen herausgerechnet) | ja |
| B33 | Zerstörung per `damage()`: Kristall-Relikt nach 20 s ± 1 Frame zurück im Gürtel; Glut nicht | ja |
| B34 | Glut-Werte: Glut-Windrad bei `setWind(1)` +2,25 E/s; Glut-Turm überhitzt nach 53 ± 2 Schuss, HP 450 | ja |

**Energie**

| ID | Kriterium | Sollwert |
|---|---|---|
| B35 | Grundstrom: nur Startgebäude, `setEnergy(0)`, 10 s → `stored` = 5,0 ± 0,05 | ja |
| B36 | Windrad: `setWind(1)` → +1,5 E/s ± 0,01; `setWind(0.4)` → +0,6; Rotor 2,4 · wind rad/s ± 5 %; `wind(t)` stets in [0,4; 1,0] | ja |
| B37 | Generator: +1,2 E/s konstant, `capacity` +100; Abriss senkt Kapazität und kappt `stored` | ja |
| B38 | Bau Windrad bei ausreichendem Speicher: Dauer 6,0 s ± 1 Frame; Abzug 20,0 ± 0,1 E; nach 3,0 s Fortschritt 0,50 ± 0,02 | ja |
| B39 | Bau bei leerem Speicher: nur Grundstrom → Fortschritt 2,5 %/s ± 0,1, `starved = true`; mit eingeschaltetem Pylon (Bedarf > Einnahme) schaltet sich der Pylon bei `stored = 0` ab (`on = false`, Toast „Schild abgeschaltet – keine Energie“), danach läuft der Bau wieder mit 2,5 %/s ± 0,1 (keine Sackgasse, 3.3) | ja |
| B40 | Turmschuss 0,25 E: 38 Schuss (gezählt über `state().shotsFired`) → `stored` −9,5 ± 0,3 E (Einnahme herausgerechnet); Notbetrieb bei `stored < 0,25`: Schussabstand 0,33 ± 0,02 s, `stored` ≥ 0 | ja |
| B41 | Pylon: 1,0 E/s wenn an; E-Tippen schaltet; nur auf Sockel 3/6 baubar (`build(2,'pylon')` → `false`); leer → schaltet sich ab (`on = false`, `powered = false`, Toast), geht **nicht** von selbst wieder an; Einschalten von Hand bei Energie → `powered = true` | ja |
| B42 | `0 ≤ stored ≤ capacity` in jedem Frame (10 min Zufalls-Bau/Abriss/Reparatur/Feuer-Skript bei wechselnden Zeitfaktoren) | ja |

**Zeitsteuerung**

| ID | Kriterium | Sollwert |
|---|---|---|
| B43 | `advance(60)` (1 s Echtzeit) → `state().time` +0,30 ± 0,01 (Zeitlupe), +1,00 ± 0,01 (Normal), +3,00 ± 0,01 (Schnell) | ja |
| B44 | T: Normal → Zeitlupe → Normal; G: Normal → Schnell → Normal; T bei Schnell → Zeitlupe; Steuerkreuz ↑/↓ gleich; Touch-Schalter wählt direkt | ja |
| B45 | Rampe ohne `instant`: nach 0,36 s Echtzeit ≥ 95 % des Zielfaktors erreicht, kein Sprung > 50 % der Differenz in einem Frame | ja |
| B46 | Windrad-Bau bei Schnell: fertig nach 2,0 s Echtzeit ± 1 Frame; Energieabzug 20,0 ± 0,1 E (identisch zu 1×) | ja |
| B47 | Gleiche Simulation bei 0,3× und 1× (Sprung, gleiche Eingaben in Simulationszeit): Sprunghöhe 1,6 ± 0,1 m in beiden Fällen (Physik unverändert, nur langsamer) | ja |
| B48 | Nicht skaliert: `look(100, 0)` ergibt bei 0,3× und 3× dieselbe Kamera-yaw-Änderung (± 1 %); im Turm erreicht die Ausrichtung 30° Zielwechsel in derselben Echtzeit ± 1 Frame bei 0,3× und 1×; Toast-Dauer 2,5 s Echtzeit | ja |
| B49 | Pause bei Zeitlupe → `time` steht; nach Fortsetzen wieder 0,3× | ja |
| B50 | In M2 öffnet die Bauansicht ohne Tempowechsel (`autoSlowed = false`); mit `autoSlow: 'always'` → Zeitlupe beim Öffnen, Normal nach Schließen; hat der Spieler in der Ansicht selbst gewechselt, bleibt seine Wahl | ja |
| B51 | Schritt-Begrenzung: bei künstlich 10 FPS und 3× höchstens 12 Physikschritte pro Bild, kein Einfrieren; Anzeige zeigt tatsächlichen Faktor (≈ 2,0×) | ja |
| B52 | HUD: Zeit-Anzeige zeigt „0,3×“/„1×“/„3×“; bei Zeitlupe Vignetten-Klasse gesetzt; Effekt-Tiefpass bei Zeitlupe 2200 ± 100 Hz, sonst offen | ja |

**HUD, Persistenz, Regression**

| ID | Kriterium | Sollwert |
|---|---|---|
| B53 | HUD: Energietext = `round(stored) / capacity`; Bilanz-Vorzeichen/Farbe korrekt; bei `starved` Puls-Klasse; Gürtel unten Mitte (Desktop) bzw. oben Mitte (Touch), überlappt bei 640×360 weder Stick-Zone, Knöpfe noch Energieleiste | ja |
| B54 | Persistenz (`?test&save`): bauen, Relikt sammeln, ablegen, Seite neu laden → gleiche Sockelzustände, Gürtel (Plätze **und** Reihenfolge), `dropped`, `collected`, Energie ± 1 E; Zeitfaktor wieder 1×; `?fresh` → Startzustand; kaputtes JSON → Startzustand ohne Fehler | ja |
| B55 | Migration: v1-Stand mit 6 Arten im `inventory` → 5 im Gürtel, 1 in `dropped()` nahe Spawn, gespeichert als Version 2 | ja |
| B56 | `?test` ohne `save` schreibt nichts nach `localStorage` | ja |
| B57 | Turmwechsel Q/Tab/LB/RB nur über fertige Türme; Baustelle eines Turms nicht besetzbar; Spieler im Gebäude bei Fertigstellung → danach außerhalb, `grounded` ≤ 0,5 s | ja |
| B58 | Bau-Feedback: Gerüst ab Baustart, 4 Wachstumsstufen, Fortschrittsring, Hammer ≥ 1 Schlag je 0,6 s (1×), Glocke bei Fertigstellung; Kamerafahrt in die Draufsicht ruckelfrei | Playtest + Screenshot |
| B59 | Performance: alle 8 Sockel bebaut + Kuppel sichtbar, bei 3×: 60 FPS bei 1280×720 WebGL2 (Referenzrechner); Smartphone ≥ 45 FPS bei 1× und ≥ 30 FPS bei 3× | Playtest |
| B60 | Bestehende M1-Kriterien A1–A16 weiter bestanden (A10 mit E-Loslassen) | ja |
| B61 | Fußkamera (8.1a): Baumkrone zwischen Kamera und Figur → `camera.crownsOccluding > 0` und ausgeblendet (`crownsFaded > 0`), horizontaler Kameraabstand zur Figur bleibt > `camera.distance` − 1 m; Kamera umgedreht → nach `fadeTime` wieder alle eingeblendet | ja |
| B62 | Speicherstand-Härtung (9): Stand mit Stapel n = 200 000 startet in < 30 s ohne Fehler, Stapel ≤ 9, `dropped()` ≤ 72; absurde Werte für Stapellimit/Plätze/Zeitreserve/`crystalReturns` werden begrenzt bzw. verworfen | ja |

---

## 14. Playtest-Fragen an den Product Owner

1. **Bauablauf:** Fühlt sich „Gürtel wählen → Kamera fährt hoch → Sockel wählen → bauen“ flüssig an, oder ist die Kamerafahrt (0,6 s) zu lang/zu kurz?
2. Soll die Bauansicht nach dem Bauen **offen bleiben**, um gleich das nächste Relikt zu setzen (`stayOpenAfterBuild`)?
3. **Bauen von überall auf der Insel** – angenehm, oder fehlt der Ortsbezug (lieber nur in Sockelnähe)?
4. Smartphone: Sind Gürtel (oben), Sockel-Antippen und „Bauen ✓“ gut treffbar? Stört der Gürtel oben unter der Energieleiste?
5. **Gebäudemenü am Turm per E-Halten** – entdeckt man es ohne Erklärung? Lieber zusätzlich eine eigene Taste?
6. **Gürtel-Knappheit:** Ist „6 Arten für 5 Plätze“ eine schöne Entscheidung oder nervige Verwaltung? Ist Stapeln richtig, oder soll jedes Relikt einen Platz brauchen (härter, näher am Original)?
7. **Zeitlupe 0,3×:** echte Denkpause oder zu zäh? Ist die Bildwirkung (Vignette, gedämpfter Klang) angenehm?
8. **Schnell 3×:** genug, um Warten auf Energie/Bau zu überbrücken? Fühlt sich das Spiel bei 3× noch kontrollierbar an (Laufen, Springen)?
9. Tasten T/G bzw. Steuerkreuz ↑/↓ für die Zeit – gut erreichbar?
10. Bauansicht im Kampf (ab M3) automatisch in Zeitlupe – gewünscht, oder immer selbst entscheiden?
11. Soll Zeitlupe im Kampf (M3) unbegrenzt sein, oder eine Ressource (z. B. füllt sich langsam auf), damit sie nicht ständig an bleibt?
12. Fühlt sich der Bau mit 6–10 s richtig an – Vorfreude oder Warten (jetzt mit Schnellvorlauf)?
13. Ist der Unterschied Kristall/Glut beim Bauen verständlich? Tut der Glut-Verlust beim Abriss „gut weh“ oder nervt er?
14. Soll der Gürtel später wachsen (6. Platz als Belohnung, wie im Original offenbar üblich) oder ein Relikt-Lager als Gebäude kommen?
15. Sind die **Kraftlinien-Sockel** (Pylon nur auf 3/6) verständlich und eine gute Layout-Entscheidung, oder unnötige Einschränkung?
16. Ist der Sprung zur Nachbarinsel eine schöne Mini-Herausforderung oder zu leicht/zu schwer?
17. Lichtsäulen über Relikten: hilfreich oder zu „Spiel-UI“?
