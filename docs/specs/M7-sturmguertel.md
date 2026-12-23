# M7 – Sturmgürtel: durch das Gewitter ins Auge

**Ziel:** Hinter der Stillen Bucht öffnet sich der **Sturmgürtel**, die zweite Region der Himmelskarte. Hier ist das Wetter ein
Mitspieler: **Böen** versetzen Gleiter, Geschosse und Bomben, **Blitze** schlagen in das Höchste auf der Insel ein, und die Sicht
wird enger. Was dem Spieler schadet, kann er nutzen: Der **Blitzfänger** (neues Gebäude) zieht Blitze an und macht aus jedem
Einschlag eine **Ladung**, die dem **Vorrang** folgt – Kettenblitz für die Abwehr, Funkenkuppel für den Schild, Energie für die
Wartung. **Mission 4 „Gewitterwacht“** fragt, wofür man die Ladungen ausgibt: für die eigene Abwehr oder für die **Sturmlaterne**,
die den Weg ins Auge zeigt. **Mission 5 „Auge des Sturms“** schließt den ersten Bogen der Kampagne mit dem **Sturmträger** ab,
einem Luftschiff der Räuber mit Schwachstellen (neuer Feindtyp, zugleich Endgegner). Danach folgt ein kurzer **Epilog**, und
das freie Spiel geht weiter.

**Auftrag des Leads (verbindlich):**
- F freischalten, neue Region mit 2–3 Wegpunkten und eigener Umweltmechanik „Sturm“: lesbar, fair, am Handy spielbar.
- 1–2 neue Missionen mit klarem Ziel und Spannungsbogen; Abschluss der ersten Kampagne oder Begründung für M8.
- Höchstens **1** neuer Feindtyp und höchstens **1** neues Gebäude bzw. Kniff, jeweils mit einer echten neuen Entscheidung;
  Wechselwirkung mit Energieverteilung, Schild, Zeitlupe und Gürtel.
- Neue Relikt-/Belohnungsquelle, die Fortschritt und Gürtel-Limit spannend hält.
- Klang und Effekte im Rahmen der M6-Systeme (kein großes Download-Budget).
- Fix: Auf dem Startbildschirm (Pixel 7 quer) schimmert die Gürtelleiste des HUD durch das Overlay und liegt hinter dem
  Schriftzug „Driftholm“.

Baut auf M1–M6 auf. Alle Werte sind Vorschläge für `src/config/tuning.ts` (neu: `storm`, `build.buildings.lightningRod`,
`travel.cargo`, `missions.m4`, `missions.m5`, `enemies.carrier`, `campaign`; ergänzt: `travel.nodes/legs/regions/plan/map`,
`audio`, `music`, `save`, `render`). Einheiten wie bisher: Energie **E**, Zeiten in s **Simulationszeit** (sofern nicht
„Echtzeit“ steht), Winkel in Grad (Polarwinkel `atan2(z, x)`), Strecken in m. Die aktuelle Speicherversion ist **5**
(`TUNING.save.version`); M7 hebt auf **6**.

---

## 1. Umfang

### 1.1 Drin
1. **Kartenblatt „Sturmgürtel“** (Kap. 3): zweites Blatt der Himmelskarte mit den Wegpunkten **F Funkenriff** (Rast),
   **G Laternenfels** (Mission 4) und **H Sturmauge** (Mission 5) sowie vier Teilstücken; E–F wird freigeschaltet.
2. **Sturm** (4): drei Sturmstufen, Böen mit Vorwarnung, Blitze mit Blitzmal, engere Sicht. Er wirkt nur im Sturmgürtel;
   außerhalb bleibt alles bitgleich.
3. **Blitzfänger** (5): neues Gebäude (Kristall und Glut), zieht Blitze an und speichert **Ladungen**, deren Ziel der Vorrang
   bestimmt.
4. **Sturmgut** (6): neue Ereignisart auf Sturm-Teilstücken. Treibende Bündel ziehen **während der Fahrt** vorbei und werden per
   Gleiter-Fanghaken geborgen; der Fahrthebel bestimmt, wie viel Zeit man dafür hat.
5. **Mission 4 „Gewitterwacht“** (7): Verteidigung am Laternenfels; die Sturmlaterne braucht 6 Funken, und jede Ladung geht
   entweder in die Laterne oder in die Abwehr.
6. **Mission 5 „Auge des Sturms“** (8) mit dem **Sturmträger** (einziger neuer Feindtyp): drei Phasen, Teil-Schwachstellen.
7. **Abschluss der ersten Kampagne** (9): Epilog-Tafel, Statistik, Ausblick, danach freies Spiel.
8. **Klang und Effekte** (10) über die M6-Bäckerei und die M6-Busse: Donner, Blitz, Regen, Böen-Pfeifen, Blitzfänger, Glas-Lead
   der Region, Sturmträger, Epilog.
9. **Startbildschirm-Fix** (11).
10. Speicher **Version 6** (13), Debug-API (16), Harness und Messziele V1–V18 (15), Unit-, Balance- und E2E-Tests inkl. Touch (20).

### 1.2 Bewusst nicht drin – mit Begründung
| Kandidat | Warum nicht jetzt |
|---|---|
| Entermannschaft / Figur mit Trefferpunkten | Braucht ein Kampfsystem für die Figur und berührt alle M3–M5-Messungen. Der Sturmträger ist der einzige neue Feind. |
| Neuer Kniff | Lead-Grenze „1 Gebäude **oder** Kniff“: Der Blitzfänger schafft die neue Entscheidung. Alle Kniffe sind nach M3 voll lernbar (12 Stufen); Fortschritt in M7 kommt über Relikte und Glut-Varianten. |
| Dritte Region „Glutriff“ und Missionen 6–10 | Der erste Bogen (Mooszahn → Sturmauge) schließt in M7. Die Karte ist datengetrieben, ein drittes Blatt kostet später nur Daten und Inhalte. |
| Sturm auch im Wolkenmeer | Die Regionen sollen sich unterscheiden (ESSENCE 6.3 „Licht pro Biom“), und M1–M3 bleiben bitgleich (V1). |
| Gegner von Böen versetzen | Sie würden die Flug-KI aus M3 destabilisieren und wären schwer zu messen. Die Räuber „reiten den Sturm“; versetzt werden nur Geschosse und Bomben – also auch die feindlichen (4.2). |
| Echter Regen-Shader, volumetrische Wolken | Leistung am Handy. Regen als Streifen aus dem vorhandenen Windlinien-Pool, Sicht über Nebelwerte (4.4). |
| Schwierigkeitsgrad im Menü, Neues Spiel+ | Eigenes Paket (M6 1.2). Der Epilog bietet nur „Weiter frei spielen“. |

---

## 2. Spielablauf im Überblick

```
 [E Stille Bucht] (M3 gewonnen; Relikt E1 = Blitzfänger Kristall)
      │
      ├── E–F „Sturmfront“ (700 m) ──► [F Funkenriff] Rast, Relikt F1 ──┐
      │                                     │ F–G „Gewitterzelle“ (640 m)  │
      └── E–G „Böenschneise“ (1000 m) ──────┴──────────────────────────► [G Laternenfels] Mission 4 „Gewitterwacht“
                                                                               │  (Laterne voll → Schlusswelle → Sieg)
                                                                               └── G–H „Augenwand“ (500 m, nach Sieg M4)
                                                                                     └──► [H Sturmauge] Mission 5 „Auge des Sturms“
                                                                                              └── Sieg → Epilog → freies Spiel
```
- Bis Mission 4 fährt man 1–2 Sturm-Teilstücke (E–G oder E–F–G) und erlebt dort Böen, mindestens ein Sturmgut und auf F–G eine
  Gewitterzelle. Der erste Blitz kommt erst **nach** dem Fund des Blitzfänger-Relikts (E1). So ist der Gegenspieler nie zuerst da.
- Spannungsbogen der Region: **Staunen** (Sturmfront, Wetterleuchten) → **Lernen** (erste Zelle, erste Ladung) →
  **Abwägen** (Mission 4: Laterne oder Abwehr) → **Höhepunkt** (Mission 5, Endgegner) → **Heimkehr** (Epilog, der Himmel klart auf).

---

## 3. Himmelskarte: zweites Blatt (`travel.sheets`, `travel.nodes`, `travel.legs`)

### 3.1 Warum Blätter statt einer größeren Karte
Bei 640×360 hat die Kartenfläche ≥ 380 × 300 px, und zwei Wegpunkte müssen ≥ 56 px auseinanderliegen (M5 R46). Mit drei weiteren
Wegpunkten auf demselben Blatt würde der Abstand A–B unter 56 px fallen. Darum bekommt jede Region ein **Kartenblatt** mit eigenem
0–100 × 0–60-Raster. Die Touch-Prüfungen aus M5 gelten je Blatt unverändert.

### 3.2 Aussehen und Bedienung
- Beim Öffnen zeigt die Karte das Blatt des aktuellen Wegpunkts. Oben auf der Kartenfläche sitzen zwei Reiter aus Segeltuch,
  „Wolkenmeer“ und „Sturmgürtel“ (je ≥ 44 × 40 px; der zweite ist gesperrt, bis M3 gewonnen ist).
- **Randknoten:** Ein Wegpunkt des Nachbarblatts erscheint am Blattrand als halbe Messingniete mit Pfeil (Blatt 1: F bei (96, 12);
  Blatt 2: E bei (6, 40)). Ein Tipp **wählt** ihn wie einen normalen Wegpunkt (Infofeld, „Ablegen“). Ein zweiter Tipp blättert
  um. So bleibt „Abfahrt mit 2 Tipps“ (M5 R48) auch über die Blattgrenze erhalten.
- Blatt 2 ist **eigen gezeichnet**: dieselbe Segeltuch- und Tintenart, aber Sturmbänder als graublaue Schraffur, Blitzzeichen
  als kleine Zickzack-Feder und das Auge als Spirale in der Mitte rechts.

| | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Blatt wechseln | `tabPrev`/`tabNext` – auf der Karte nur **Q** bzw. **Umschalt+Tab / Tab**, weil `KeyE` dort „Ablegen“ (`confirm`) bleibt; Klick auf den Reiter | LB / RB (`Pad4`/`Pad5`) | Tipp auf den Reiter |
| Wegpunkt wählen, ablegen, schließen | wie M5 3.3 | wie M5 | wie M5 |

### 3.3 Wegpunkte (Blatt `storm`)
| ID | Name | Art | Kartenlage | Ankerinsel | Inhalt |
|---|---|---|---|---|---|
| `E` | Stille Bucht | Rast | Blatt 1 (82, 30); Randknoten Blatt 2 (6, 40) | unverändert | **neu: Relikt E1** `lightningRod:crystal` (r 4, 60°) |
| `F` | Funkenriff | Rast | (30, 16) | Seed 91, r 9, Plateau 0,8, Tiefe 16, Kante 12 m, Höhe −3 m; Deko: drei schiefe Glasfelsen, die bei Blitzen nachglimmen | Relikt **F1** `hailTower:crystal` (r 3, 150°) |
| `G` | Laternenfels | Mission `m4` | (58, 40) | Seed 97, r 10, Plateau 1,0, Tiefe 22, Kante 14 m, Höhe −2 m; **Sturmlaterne** (7.2) am Rand zur Heimatinsel | – |
| `H` | Sturmauge | Mission `m5` | (88, 24) | Seed 103, r 7, Plateau 0,6, Tiefe 10, Kante 16 m, Höhe −6 m; ruhige Felsnadel im Auge | – |

- Mindestabstand der Mittelpunkte bei 640×360 (Blatt 380 × 300 px): E–F ≈ 103 px, F–G ≈ 117 px, G–H ≈ 125 px, E–G ≈ 198 px. ✓
- **Sieg M3** schaltet den Reiter „Sturmgürtel“ frei, F wird wählbar. Gespeicherte Stände nach M3 bekommen das durch die
  Migration (13.3).

### 3.4 Teilstücke
| ID | von–nach | Länge | Kurs | Gegend (Zeichen, Text) | Sturm | Ereignis-Lose |
|---|---|---|---|---|---|---|
| `E-F` | Stille Bucht – Funkenriff | 700 m | 30° | Sturmfront „Böen, Wetterleuchten“ | Stufe 1, Zelle 55–80 % mit `damageMul` 0,5 | Sturmgut 3 · Händler 1 |
| `F-G` | Funkenriff – Laternenfels | 640 m | 330° | Gewitterzelle „Blitze, Räuber gesichtet“ | Stufe 1, Zelle 30–70 % | Hinterhalt 2 · Sturmgut 1 · Händler 1 |
| `E-G` | Stille Bucht – Laternenfels | 1000 m | 10° | Böenschneise „starke Böen, viel Treibgut“ | Stufe 1, **Böen ×1,5**, keine Zelle | Sturmgut 2 · Hinterhalt 1 · Händler 1 |
| `G-H` | Laternenfels – Sturmauge | 500 m | 20° | Augenwand „nur mit Laternenlicht“ | Stufe 2, keine Zelle, kein Ereignis | gesperrt bis Sieg M4; Ankunft beginnt M5 |

- **Plan-Regeln Sturmblatt** (zusätzlich zu M5 5.2, eigener RNG-Strom `mulberry32(seed ^ hash('storm'))`, damit die
  Wolkenmeer-Pläne bitgleich bleiben): Jeder einfache Weg E→G (`[E-F, F-G]`, `[E-G]`) hat **≥ 1 Sturmgut** und **≤ 1 Hinterhalt**;
  Sturmgut und Händler kommen je mindestens einmal vor. Rückfall-Plan: E-F Sturmgut, F-G Händler, E-G Sturmgut.
- Kosten bei „Fahrt“ wie M5 (1,0 E/s, 8 m/s): E–F 88 E, F–G 80 E, E–G 125 E, G–H 63 E; Zugsegel wirkt.
- **Gewitterzelle:** ein fester Abschnitt eines Teilstücks, in dem Blitze fallen (4.3). Er hat ein Kartenzeichen und steht im
  Infofeld („Gewitterzelle bei 190–450 m“). Die Zelle liegt fest im Raum, also bedeutet langsamer fahren auch **länger** darin
  sein – je nach Insel ein Vorteil (Blitzfänger) oder ein Nachteil.
- Auf E–F gilt `damageMul` 0,5, und die ersten zwei Einschläge treffen freien Boden: Man sieht das Blitzmal, bevor ein Blitz etwas kostet.

---

## 4. Umweltmechanik „Sturm“ (`TUNING.storm`)

### 4.1 Sturmstufen
| Stufe | Wann | Böen | Blitze | Sicht |
|---|---|---|---|---|
| **0 Still** | außerhalb des Sturmgürtels; Ankerplatz E | – | – | wie bisher |
| **1 Böenzeit** | Sturmgürtel in Ruhe, auf Fahrt, vor Missionen | alle 10–16 s, Stärke 1 | nur in Gewitterzellen | Sturm-Nebel |
| **2 Gewitter** | Sturmgürtel in **Vorwarnung/Angriff** (Missionen, Hinterhalte), G–H | alle 9–14 s, Stärke 2 | alle 10–16 s | Sturm-Nebel, dunkler |
| **3 Sturmruf** | Mission 5 Phase 3; Mission 4 Schlusswelle | alle 8–12 s, Stärke 3 | alle 6–10 s | wie 2, Blitze heller |

- **Grundsatz:** Gewitter herrscht in der Region nur, wenn gekämpft wird („die Räuber reiten das Gewitter“). Ruhe bleibt Ruhe:
  bauen, reparieren und ausbauen ohne Blitzschaden (ESSENCE 6.4, Rhythmus).
- Übergänge laufen über `storm.blendTime` 4 s (Nebel, Licht, Regen); die Stufe springt mit dem Phasenwechsel.
- Alle Zufallszeiten kommen aus `stormRng = mulberry32(voyage.seed ^ hash(nodeOrLeg) ^ wave)`, sind also je Spielstand und Welle
  reproduzierbar (Checkpoint, Harness).
- **Wind im Sturmgürtel:** `wind(t)` bekommt `storm.windMean` 0,9 statt 0,7 (gleiche Schwankung, Grenzen 0,6–1,2). Windräder
  erzeugen dort ≈ 25 % mehr.

### 4.2 Böen
**Ablauf:** Vorwarnung `gust.warn` **2,5 s** → Böe `gust.duration` **3 s** (Anstieg/Abfall je 0,5 s) → Pause bis zur nächsten.
Richtung = `storm.fromDeg` 250° ± `gust.spreadDeg` 50° (Los).

**Vorwarnung (lesbar ohne Text):**
- Der Wimpel im HUD (`#wind-pennant`, besteht schon) schwenkt in die Böenrichtung und bekommt einen Messingpfeil; der Rand
  pulsiert zweimal.
- In der Welt läuft eine **Schlierenwand** aus 12 Windlinien (vorhandener Pool) quer über die Insel aus der Böenrichtung.
- Das M6-Böen-Pfeifen (Ambiente) steigt schon in der Vorwarnung an.

**Wirkung (Beschleunigung quer, in Böenrichtung, m/s² bei Stärke 1/2/3):**
| Was | 1 | 2 | 3 | Bemerkung |
|---|---|---|---|---|
| Gleiter | 4 | 6 | 7 | plus Rollimpuls 8° (Auto-Level fängt ab). Über 3 s ≈ 18–30 m Versatz ohne Gegensteuern – sichtbar, aber gut auszusteuern |
| Figur **in der Luft** (Sprung, Jetpack) | 1,5 | 2 | 2,5 | Luftkontrolle 60 % (GDD 3.1) übersteuert das; **am Boden keine Wirkung** (kein Abrutschen über die Kante) |
| Eigene und feindliche Geschosse (Turm, Gleiter-MG, Bolzen, Hagel) | 4 | 6 | 7 | Turmschuss 140 m/s auf 75 m ⇒ ≈ 0,9 m Versatz bei Stärke 2; Feindbolzen ≈ 1,5 m |
| Bomben | × `bombMul` 0,6 | | | Fall aus 28 m ≈ 1,5 s ⇒ ≈ 4 m Versatz bei Stärke 2 |
| Sturmgut-Bündel | Versatz `cargo.gustShift` 8 m, weich | | | 6.2 |
| Gegner, Insel, Gebäude | – | – | – | 1.2 |

**Die Entscheidungen, die Böen schaffen:**
1. **Bemannen lohnt in Böen.** Die Automatik hält mit Vorsteuerung auf das Ziel, rechnet die Böe aber **nicht** ein (sie ist
   „unsere“ Technik, nicht schlau). Der Spieler sieht den Wimpel und hält vor. Messziel V2: Die Trefferquote der Automatik sinkt
   in Böen um 20–40 %, die des bemannten Bots (hält vor) um höchstens 10 %. Säule „Spieler bemannt = Bonus“ (GDD 5).
2. **Bomben treiben nach Lee.** Bomber halten auf den Herzstein und gleichen eine Böe aus, die beim Abwurf schon weht
   (`bomber.gustLead` 0,7 – sie gleichen 70 % aus). Eine Böe, die erst nach dem Abwurf kommt, versetzt die Bombe auf die
   **Leeseite**. Gebäude und Kuppeln auf der Leeseite (Hauptrichtung 70°, gegenüber `fromDeg`) bekommen mehr Streutreffer – eine
   Frage der Aufstellung: Wo steht der Pylon?
3. **Zeitlupe in Böen:** Wer während einer Böe auf Zeitlupe schaltet, hat für das Vorhalten 3,3-mal so viel Echtzeit. Die
   Reserve bleibt begrenzt (M4 6).
4. **Windräder:** Während einer Böe erzeugen sie × `gust.windmillMul` 1,5 (bei Stärke 1; 1,6/1,7 bei 2/3). In Böen gibt es mehr
   Energie – aber Windräder sind hoch und ziehen Blitze an (4.3).

### 4.3 Blitze
**Wann:** nur bei Stufe ≥ 2 oder in einer Gewitterzelle. Abstand `strike.interval` je Stufe (gleichverteilt), nie zwei
Blitzmale zugleich (außer beim Blitzruf des Sturmträgers, 8.4).

**Ablauf eines Einschlags:**
1. **Ziel wählen:** Mit Wahrscheinlichkeit `strike.groundShare` 0,25 trifft er freien Boden der Heimatinsel (Zufallspunkt
   ≥ 4 m von Figur, Herzstein und Sockeln entfernt). Sonst trifft er ein **Gebäude** (fertig oder Baustelle), gewichtet mit seiner
   Höhe (`collider.height`; Windrad 6,5 > Blitzfänger 9 > Pylon 4,2 > Hagelturm 3,4 > Truhe 3,0 > Turm/Generator 2,6). Der
   **Herzstein ist nie Ziel**: Er leitet Blitze in den Fels (Text im Infofeld des Herzsteins, einmal als Toast).
2. **Umlenken:** Liegt der Zielpunkt im **Fangradius** eines fertigen Blitzfängers, schlägt der Blitz dort ein; bei mehreren
   Fängern nimmt er den nächstgelegenen (5).
3. **Blitzmal** `strike.warn` **2,0 s**: auf dem Ziel ein kaltweißer Zickzack-Ring (eigene Form, nicht Signalrot – Rot bleibt
   der Bombe), darüber ein Vorleuchten aus der Wolkendecke, steigendes Knistern. Das Blitzmal sitzt **immer** schon am Endziel
   (nach dem Umlenken): Der Spieler sieht, wohin es geht.
4. **Einschlag:** Gebäude `strike.damage` **60** (× Härte der Welle; Glut-Gebäude haben ohnehin × 1,5 HP). **Kuppeln dämpfen
   Blitze wie jeden Schaden** (M3 5.3: `absorb`, Kosten `absorbCost` im Kreis Schild). Freier Boden: kein Schaden. Figur näher als
   2,5 m: 1,5 m sanfter Schubs vom Einschlag weg, kein Schaden, kein Sturz am Boden.
5. **Donner:** nach `Abstand / 340` s (in der Nähe sofort), 4.6/10.

**Warum fair:** Der Blitz trifft nur, was vorher 2 s lang markiert war, er trifft nie den Herzstein oder die Figur, und Schaden
gibt es nur im Kampf oder in angekündigten Zellen. Ein Windrad (150 HP) hält ohne Kuppel 3 Einschläge aus; ein Kristall-Relikt
kommt nach Zerstörung zurück (M2).

### 4.4 Sicht
| Wert | Stufe 0 (heute) | Stufe 1 | Stufe 2/3 |
|---|---|---|---|
| Nebel (near/far, m) | 180 / 1300 | 120 / 620 | 90 / 460 |
| Nebelfarbe | Horizont-Ocker | Schiefer-Blaugrau `#6f7f96` | `#56627a` |
| Sonnenlicht | 1,0 | 0,75, kühler (+600 K) | 0,6 |
| Regen-Streifen (Pool aus M5 4.3, schräg nach `fromDeg`) | – | 20 (Touch 12) | 36 (Touch 18) |

**Lesbarkeit von Gegnern hat Vorrang vor Stimmung:**
- Innerhalb der Turmreichweite (75 m) liegt kein Nebel über Gegnern: Feind-Materialien bekommen in Stufe ≥ 1 einen Randglanz
  (`storm.enemyRim` 0,35, kalt-türkis, M6 12.3). Gegner hinter dem Nebel bekommen die bestehenden Richtungsmarker (M3) ab 120 m
  statt ab Bildrand.
- Bomben-Bodenkreis (M6) und Blitzmal sind nebelfrei (`fog: false`).
- Der Sturmträger ist immer sichtbar (eigenes Material ohne Nebel, Silhouette gegen das Wetterleuchten).

### 4.5 Blitz-Helligkeit und Lichtempfindlichkeit
- **Wetterleuchten** (Wolken leuchten von innen, Stufe ≥ 1, alle 6–20 s): flächig, höchstens +15 % Helligkeit, 200 ms.
- **Einschlag:** Licht +35 % für 120 ms, Blitzstrahl als Bänder-Mesh (3 Segmente, 0,15 s).
- **M6-Einstellung „Blitze dämpfen“** (`settings.dimFlashes`): Einschlag +12 %, Wetterleuchten +5 %, kein Vollbild-Aufhellen.
  **In jedem Fall** gilt: höchstens 3 Aufhellungen je Sekunde Echtzeit (WCAG 2.3.1); zusätzliche fallen weg (Klang bleibt).
- „Bewegung reduzieren“ (M6): Schlierenwand ohne Kamerawackeln, Einschlag ohne Wackeln.

### 4.6 Handy
- Alle Sturm-Hinweise sitzen im Bild (Blitzmal, Schlierenwand) oder am Wimpel. Neue Bedienelemente gibt es nicht.
- Kosten im Rahmen: Regen und Schlieren nutzen die vorhandene Windlinien-InstancedMesh (+0 Draw Calls), Blitzstrahl 1 Draw Call,
  Blitzmal 1 (Pool von 3). Nebel und Licht sind nur Parameter.

---

## 5. Blitzfänger – das neue Gebäude (`build.buildings.lightningRod`)

### 5.1 Idee in einem Satz
Ein hoher Messingmast mit Kupferkrone und Glaskugel **zieht im Fangradius alle Blitze auf sich**: Er schützt die Gebäude darunter
und macht aus jedem Einschlag eine **Ladung**. Wohin die Ladung geht, entscheidet der **Vorrang** – das Steuerelement, das der
Spieler schon kennt (M3.1).

### 5.2 Werte
| | Kristall | Glut |
|---|---|---|
| Kosten / Bauzeit / HP | 35 E / 8 s / 200 | 35 E / 8 s / 300 |
| Fangradius (horizontal, ab Mast) | **18 m** | 23,4 m (× `pylonRadiusMul` 1,3) |
| Ladungen im Mast (höchstens) | 1 | 2 |
| Collider | r 0,6, Höhe 9 | gleich |
| Sockel | alle | alle |
| Energie im Betrieb | 0 | 0 |

- Ein Sockel liegt 14 m von der Mitte. Ein Mast mit 18 m Fangradius deckt ≈ die Hälfte der Insel (Messziel V5: 45–65 % der
  Gebäude-Einschläge), zwei gegenüberliegende Masten fast alles (85–100 %). Der zweite Mast bringt also weniger als der erste –
  und er kostet einen der **8 Sockel**, die auch Turm, Generator oder Pylon wollen. Das ist die Aufstellungs-Entscheidung.
- Ein Blitzfänger wird selbst nicht beschädigt, wenn er Blitze fängt. Bomben, Bolzen und Blitze, die er nicht fängt (Blitzruf mit
  Ziel außerhalb), treffen ihn wie jedes Gebäude.
- Außerhalb des Sturmgürtels ist er ein hoher Mast ohne Aufgabe (bewusst; der Spieler entscheidet, ob er ihn mitnimmt).

### 5.3 Ladung: Ziel folgt dem Vorrang
Fängt der Mast einen Blitz, bekommt er **+1 Ladung** (Glaskugel glüht; über dem Mast ein kleines Zeichen in der Farbe des
Vorrang-Kreises). Ist er voll, gehen `rod.overflowE` 10 E direkt in den Speicher.

| Vorrang (im Kampf) | Ladung wird zu … | Auslöser |
|---|---|---|
| **Abwehr** | **Kettenblitz**: 150 Schaden am nächsten Gegner im Umkreis `chain.range` 45 m um den Mast, springt bis zu 3-mal auf den jeweils nächsten Gegner im Umkreis von 15 m, je Sprung × 0,7 (150 / 105 / 74 / 51). Teile des Sturmträgers nehmen × 2. | sofort, wenn ein Gegner in Reichweite ist; sonst bleibt sie im Mast |
| **Schild** | **Funkenkuppel**: alle Kuppeln dämpfen 8 s lang mit `boostAbsorb` 0,9 **ohne** Grundlast und **ohne** Ermüdung (M4 B1) | sofort, wenn mindestens ein Gegner lebt; sonst bleibt sie |
| **Wartung** | **+30 E** in den Speicher (gedeckelt durch die Kapazität). In Mission 4: **+1 Funke in die Sturmlaterne** (7.2) | sofort |
| außerhalb des Kampfs (Gewitterzelle auf Fahrt) | +30 E in den Speicher | sofort |

- Wechselt der Vorrang, folgen gespeicherte Ladungen dem neuen Ziel (nach `rod.switchDelay` 0,5 s – kein Fehlauslösen beim
  Durchschalten).
- **Weiche (HUD):** Neben dem aktiven Kreis steht ein kleiner Funken-Zähler „⚡2“ (Summe der Ladungen aller Masten), solange
  mindestens ein Blitzfänger steht. In der Zeitlupe zeigt die aufgeklappte Weiche (M3.1 4.7) zusätzlich „Ladung → Kettenblitz“.
- **Rechnung (Wartung):** Gewitter alle 13 s im Mittel, mit einem Mast ≈ 55 % gefangen ⇒ ≈ 1,3 E/s; mit zwei Masten ≈ 2,1 E/s.
  Zum Vergleich: ein Kristall-Generator bringt 1,2 E/s (+0,6 mit Druckkessel) und +100 Kapazität. Im Sturm ist der Blitzfänger also
  ein **gleichwertiger** Erzeuger, aber nur im Kampf, und er schützt die Gebäude. Ein Generator wirkt immer und überall.
- **Rechnung (Abwehr):** Ein Kettenblitz ⇒ 2–4 Schwärmer (30 HP × Härte 1,3 = 39) oder ein Drittel eines Bombers (480 × 1,3).
  Etwa 4 Ladungen je Welle. Das ist stark gegen Schwarmgruppen und gibt beim Abschuss Zeitreserve (M3 Abschuss-Bonus) – eine
  zweite Quelle für die Zeitlupe.

### 5.4 Aussehen und Klang (eigen)
Dreibein-Mast aus vernietetem Messing mit Holzstreben, oben eine Krone aus gebogenen Kupferzinken, die eine Glaskugel halten
(Kristall: blaues Glimmen; Glut: Kugel mit Glutfaden). Bei Ladung kriechen Funken die Zinken hinauf. Klang: tiefes Brummen bei
Ladung (Ambiente-Schleife), beim Fangen ein kurzer Glasanschlag mit Knistern, Kettenblitz als helles Zischen mit Glas-Teiltönen
(Familie Kristall + Glut, M6 4.1).

---

## 6. Sturmgut – die neue Belohnungsquelle (`travel.cargo`)

### 6.1 Idee
Im Sturmgürtel treiben Lasten zerrissener Räuberfrachter durch die Luft: **Bündel unter flatternden Sturmplanen**. Die Insel dreht
**nicht** bei – das Sturmgut zieht während der Fahrt vorbei, und wer es haben will, startet den Gleiter. So zählen der Gleiter, der
Fanghaken (M5) **und** der Fahrthebel: Treiben gibt doppelt so viel Zeit wie Fahrt.

### 6.2 Ablauf
- Bei `eventAt` des Teilstücks erscheint ein Toast „Sturmgut voraus – 3 Bündel“, das Kartenzeichen wird zur Plane. Drei Bündel
  tauchen `cargo.spawnAhead` 260 m voraus auf: seitlich 40–80 m (abwechselnd links/rechts), Höhe −5…+25 m zur Inselkante, je
  `cargo.spacing` 60 m hintereinander. Lichtsäule wie Treibgut (sichtbar bis 220 m, nebelfrei).
- Die Bündel ruhen in der Welt, die Insel fährt an ihnen vorbei: Sie wandern also mit −v am Spieler vorbei und verwehen 260 m
  hinter der Insel („vom Sturm verweht“).
  Sichtbare Zeit je Bündel: Volle Fahrt ≈ 43 s, Fahrt ≈ 65 s, Treiben ≈ 130 s (ohne Fahrthebel – vor M3 – immer „Fahrt“).
- Böen versetzen die Bündel um bis zu `gustShift` 8 m quer (weich, 1,5 s).
- **Bergen:** Fanghaken wie M5 6.2 (Radius 3,5 m, **höchstens 2 am Haken**, Abliefern bei der Landung am Steg). Bei 3 Bündeln
  braucht man also zwei Anflüge oder entscheidet sich. Nicht geborgene Bündel sind weg; das ist angekündigt und keine Falle.
- **Inhalt** (Ereignis-Seed): Das **erste Sturmgut eines Spielstands** enthält `lightningRod:crystal` + 2 Glut-Relikte aus
  `cargoPool`, jedes weitere 3 Relikte aus `cargoPool`
  `['lightningRod:glut', 'hailTower:glut', 'vault:glut', 'turret:glut', 'pylon:glut', 'windmill:glut', 'generator:glut']`,
  jedes Bündel eine andere Art. Gürtel voll ⇒ Truhe ⇒ am Steg abgelegt (M4-Überlauf).

### 6.3 Warum das den Gürtel spannend hält
- Mit dem Blitzfänger gibt es **7 Gebäude × 2 Varianten = 14 Relikt-Arten**, aber höchstens 8 Gürtelplätze und 8 Truhenfächer;
  jeder Platz hält eine Art. Messziel V16: Bis zur Ankunft an H werden mindestens 11 verschiedene Arten angeboten.
- Sturmgut bringt drei **verschiedene** Glut-Arten auf einmal. Man muss wählen: behalten (Sockel-Ersatz), beim Händler verkaufen
  (35 E, M5 7.2; im Sturmgürtel kauft der Händler zusätzlich `lightningRod:glut`) oder liegen lassen.
- Kein Farmen: Sturmgut gibt es wie alle Ereignisse nur bei der **ersten** Befahrung (M5 5.2).

### 6.4 Sturmgut und Gewitterzelle
Auf F–G können Sturmgut und Zelle zusammentreffen: Die Insel fährt durch Blitze, während der Spieler draußen fliegt. Blitze
treffen nie den Gleiter (Stufe 1 hat keine Luftblitze). Gefährlich wird es, wenn der Spieler die Insel unbeaufsichtigt lässt –
mit Blitzfänger ist sie geschützt. Eine echte Abwägung, aber keine Falle (Zellen-Schaden ist begrenzt, V4).

---

## 7. Mission 4 „Gewitterwacht“ (`missions.m4`)

### 7.1 Das neue Element und warum
**Jede Ladung ist entweder Schutz oder Fortschritt.** Die Sturmlaterne auf dem Laternenfels braucht **6 Funken**, um den Weg durch
die Augenwand zu zeigen. Funken kommen von Ladungen, die man mit Vorrang **Wartung** abgibt – und die dann der Abwehr und dem
Schild fehlen. Jede überstandene Welle gibt außerdem **1 Funke von selbst**. Ist die Laterne voll, kommt nach der laufenden Welle die
**Schlusswelle**.
- Wer mutig lädt, ist nach 2–3 Wellen am Ziel, kämpft aber mit weniger Abwehr. Wer nur verteidigt, braucht 6 Wellen und die
  Schlusswelle: länger, mehr Beute, mehr Risiko für die Gebäude. Am besten fährt, wer im **Rhythmus** lädt – also wenn die Welle
  gerade beherrscht ist (Messziele V7–V9).
- Wie in M3 („Speicher am Tor entscheidet“) ist die Lehre ablesbar: Laterne-Zähler und Funken-Zähler stehen nebeneinander.
- **Kein Klon:** Ein Signalfeuer verteidigen ist ein allgemeines Muster. Unsere Eigenheit ist die Kopplung *Wetter → Ladung →
  Vorrang → Missionsfortschritt* über die eine Ressource.

### 7.2 Die Sturmlaterne
- Steht auf der Ankerinsel G am Rand zur Heimatinsel (Kante 14 m entfernt): ein Turm aus Glasringen in Holzgerüst, 7 m hoch, mit
  6 Glaskammern, die sich nacheinander füllen. Sie ist kein Gebäude des Spielers, nicht angreifbar und ohne HP – sie ist Ziel,
  nicht Last.
- **Funke abliefern:** Gibt ein Mast bei Vorrang Wartung eine Ladung ab, springt ein Lichtbogen vom Mast zur Laterne (0,4 s), eine
  Kammer leuchtet auf, Glockenton aus dem Heimkehr-Motiv (Ton n von 6, M6 6.5). Kein Laufweg, keine Reichweite.
- **Selbst-Funke:** Am Ende jeder Welle (außer der Schlusswelle) +1 Funke („Das Gewitter streift die Laterne“). Das ist die
  Sicherung gegen eine Sackgasse: Auch ohne Blitzfänger ist die Mission nach 6 Wellen lösbar (V8).
- **HUD:** Wellenzeile „Gewitterwacht · Laterne 3/6 · Welle 3 in 0:40“ (Touch: „Laterne 3/6 · W3 0:40“). Volle Laterne: Toast
  „Die Laterne brennt – die Räuber kommen, um sie zu löschen!“.

### 7.3 Ablauf
1. Erste Ankunft an G (M3 gewonnen): Mission 4 beginnt mit **Ruhe 150 s** (Kap. 26 Nachtrag: **75 s**) (Stufe 1, keine Blitze), `missionStart` = Stand bei
   Ankunft. Einmaliger Hinweis-Toast (5 s Echtzeit): „Ladungen folgen dem Vorrang – Wartung füllt die Laterne“.
2. Wellen W1… mit Ruhe `calmBetween` **75 s** (Kap. 26 Nachtrag: **35 s**) dazwischen; in Vorwarnung und Angriff herrscht Gewitter (Stufe 2).
3. Funken 6/6 erreicht ⇒ die laufende Welle läuft zu Ende, dann 20 s (Kap. 26 Nachtrag: **12 s**) Ruhe, dann die **Schlusswelle** (Stufe 3); sie wächst mit der Zahl der überstandenen Wellen (Kap. 26 Nachtrag). Ist die Laterne
   schon in der Ruhe voll, beginnt die Schlusswelle nach dieser Ruhe.
4. Schlusswelle überstanden ⇒ **Sieg** „Das Licht hält“. G–H wird frei (Kartenzeichen: Lichtstrahl durch die Augenwand).
5. Herzstein 0 ⇒ Niederlage wie M3 (Welle wiederholen = Checkpoint **mit Funkenstand**, Mission neu = `missionStart`).

### 7.4 Wellen (Härte = `hpMul`, Gegner-Pool 24)
| Welle | Gruppen (t · Richtung · Inhalt) | gesamt | Härte | Belohnung |
|---|---|---|---|---|
| 1 | 0 s · 220° · 8 S; 12 s · 250° · 6 S + 1 B | 14 S, 1 B | 1,3 | +30 E |
| 2 | 0 s · 40° · 8 S + 2 B; 20 s · 200° · 8 S | 16 S, 2 B | 1,3 | Relikt `lightningRod:glut` |
| 3 | 0 s · 120° · 10 S + 2 B; 15 s · 300° · 6 S + 2 B | 16 S, 4 B | 1,35 | +40 E |
| 4 | 0 s · 250° · 8 S + 3 B; 20 s · 70° · 8 S + 2 B; 35 s · 160° · 4 S | 20 S, 5 B | 1,4 | Relikt `pylon:glut` |
| 5 | 0 s · 0° · 10 S + 3 B; 15 s · 180° · 8 S + 3 B | 18 S, 6 B | 1,45 | +40 E |
| 6+ | wie 5 (nur wenn die Laterne noch nicht voll ist; danach wiederholt sich W5 mit Härte +0,05) | 18 S, 6 B | 1,5 | +20 E |
| **Schluss** | 0 s · 135° (von der Laterne her) · 6 S + 3 B aus 160 m; 10 s · 315° · 6 S + 3 B; 25 s · 45° · 6 S | 18 S, 6 B | 1,4 | Relikt `turret:glut` + **Sieg** |

- Höchstens 24 Gegner zugleich; die Schlusswelle hat genau 24.
- Die Schlusswelle „Lichtlöscher“ zielt mit den Bombern weiter auf den **Herzstein** (nicht auf die Laterne – die Laterne ist
  unverwundbar, 7.2). Der Name ist Erzählung, keine neue Regel.
- **Rechnung (1 Kristall-Mast, Wartung bei jeder Ladung):** ≈ 5 Einschläge je Welle, ≈ 55 % gefangen ⇒ ≈ 3 Funken + 1 Selbst-Funke
  ⇒ voll nach W2 ⇒ 3 Wellen (≈ 6 min mit Ruhe). Rhythmus (≈ 1,5 Funken je Welle aus Ladungen) ⇒ voll nach W3/W4 ⇒ 4–5 Wellen
  (≈ 8–9 min). Nur Abwehr ⇒ 6 Wellen + Schluss (≈ 13 min). Ziele in V7–V9.

### 7.5 Ankunft
Kein Händler, kein Ereignis an G. Nach dem Sieg bleibt die Laterne an (Lichtsäule bis in die Wolken, nebelfrei, auch von F aus
sichtbar) – ein sichtbares Zeichen des eigenen Fortschritts.

---

## 8. Mission 5 „Auge des Sturms“ und der Sturmträger (`missions.m5`, `enemies.carrier`)

### 8.1 Das neue Element und warum
Ein **Endgegner mit Teil-Schwachstellen**, der die Systeme der Region zusammenführt: Er **ruft Blitze** auf die Insel (Blitzfänger
schützen), **setzt Schwärmer aus** (Hagelturm und Kettenblitz helfen), **fliegt Bombenteppiche** (Kuppel und Aufstellung helfen)
und ist am verwundbarsten, wenn man ihn **gezielt** trifft (Bemannen, Zeitlupe). Der GDD sieht das Luftschiff als Boss vor (GDD 2).
Es ist der einzige neue Feindtyp in M7.

### 8.2 Der Sturmträger (eigene Form)
Ein langgestreckter Rumpf aus kaltem, schiefergrauem Blech mit kantigen Spanten (Feindseite: kalt und symmetrisch,
ART-DIRECTION 6), darüber zwei **Segelwerke** – Rotorgondeln mit gespannten, türkis leuchtenden Sturmsegeln, die Blitze rufen –, am
Bauch eine **Luke** für Schwärmer und vorn ein **Kiel** mit Kernglas. Länge 32 m. Keine Besatzung sichtbar (Flugmaschinen ohne
sichtbare Piloten, Altersempfehlung ab 6); beim Absturz lösen sich bunte **Fracht-/Beuteschirme** – Kisten mit Relikt-Beute, die
zur Insel schweben (Märchenton, M6 14; Entscheidung Frage 8 in 23).

| Teil | HP (× Missionshärte) | Trefferkugel | Regel |
|---|---|---|---|
| **Segelwerk links / rechts** | je 1100 | r 2,8 | Jedes zerstörte Segelwerk: Tempo −35 %, Blitzruf-Abstand +10 s, +40 E, Zeitreserve +2 s |
| **Luke** | 300 | r 2,0 | nur **offen** verwundbar (öffnet alle 25 s für 5 s, setzt 4 Schwärmer aus). Zerstört: bleibt 40 s zu, dann neu |
| **Kiel** | 3000 | r 3,5 | Schaden × 0,3, solange ein Segelwerk steht („Sturmhülle“); beide zerstört ⇒ × 1,0 |

- **Flugbahn:** Kreis um den Herzstein, Radius 55–65 m, Höhe 32 m über der Herzstein-Oberkante (Abstand zu den Türmen 60–75 m, also in
  Automatik-Reichweite), 7 m/s, Kurvenrate 12°/s. Er zählt als **4 Plätze** des Gegner-Pools (`carrier.poolSlots`), damit bei
  ihm höchstens 20 weitere Gegner fliegen.
- **Bombenteppich** alle 45 s: Er schwenkt aus dem Kreis, überfliegt die Insel auf einer Linie über den Herzstein und wirft 8 Bomben
  (Abstand 0,3 s; Bombenwerte wie M3, `bombMul` der Böen gilt). Bomben-Bodenkreise (M6) zeigen die Linie 1,5 s vorher.
- **Blitzruf** alle 30 s (solange beide Segelwerke stehen; mit einem 40 s; ohne keiner): **3 Blitzmale zugleich** auf drei
  verschiedenen Gebäuden (Regeln 4.3, Warnzeit 2,5 s). Die Segelwerke leuchten 2 s vorher auf – wer sie in dieser Zeit trifft, sieht,
  warum das wichtig ist.
- **Kettenblitz × 2** auf alle Teile: Der Sturmträger zieht Blitze an – auch die eigenen.

### 8.3 Ablauf und Phasen
| Phase | Beginn | Inhalt | Sturm |
|---|---|---|---|
| Ruhe | Ankunft an H | 120 s, Vorbereitung | Stufe 1 |
| **1 Vorhut** | Ruhe vorbei | Welle: 0 s · 0° · 10 S + 2 B; 15 s · 180° · 8 S + 2 B (Härte 1,4) | Stufe 2 |
| **2 Der Sturmträger** | 20 s nach Phase 1 | Sturmträger taucht 300 m voraus aus der Wolkenwand auf (Kamerafahrt 2 s, nur ohne „Bewegung reduzieren“), dazu Begleitgruppe 6 S; Luke/Teppich/Blitzruf | Stufe 2 |
| **3 Sturmruf** | Kiel < 35 % | Sturmträger sinkt auf 22 m, Teppich alle 30 s, Blitze ohne Mast-Ruf alle 6–10 s (Stufe 3) | Stufe 3 |
| **Sieg** | Kiel 0 | Absturz in die Wolken (4 s), Fracht-/Beuteschirme (Relikt-Beute), das Auge reißt auf: Sonne, Nebel 0 → Epilog (9) | → 0 |

- **Checkpoints** am Beginn jeder Phase (Sturmträger-Zustand inkl. Teil-HP; Phase 3 beginnt mit dem Stand beim Unterschreiten).
  Lead-Entscheidung (Korrekturrunde): Beim Laden des Phase-3-Checkpoints („Welle wiederholen“) steht der Herzstein auf mindestens
  `missions.m5.checkpointHeartFloor` = **40 %** – nur anheben, nie senken (kein aussichtsloser Neuanfang mit fast leerem Herz).
- **Belohnung:** Kernglas des Sturmträgers = Relikt `lightningRod:glut` + Sieg (der Fortschritt danach ist der Epilog).
- **Bedrohungs-Anzeige:** Oben Mitte eine Leiste aus drei Abschnitten (Segelwerk L | Kiel | Segelwerk R) mit Luken-Symbol darunter
  (offen = pulsierend). Desktop 360 × 14 px, Touch 240 × 10 px unter der Wellenzeile, ohne Überlappung mit Gürtel/Weiche
  (Bounding-Box, 20.2). Bei offener Luke erscheint ein Richtungsmarker an der Luke.
- **Zeitlupe:** Die Luke ist 5 s offen (≈ 17 s Echtzeit in Zeitlupe); Abschüsse von Teilen geben +2 s Reserve. Messziel V12:
  Zeitlupe-Anteil je Phase ≤ 15 %.

### 8.4 Rechnung
- Gesamt-HP 1100 · 2 + 3000 (Kiel ab beiden Segelwerken voll) + Luke ≈ 5200 × Härte 1,0. Bemannter Turm: 10 Schaden je 0,11 s ⇒
  ≈ 90/s (bezahlt); Automatik ≈ 45/s je Turm bei Versorgung. Mit 1 bemanntem + 2 automatischen Türmen und ≈ 50 % Treffern
  ≈ 90/s ⇒ ≈ 60 s reine Feuerzeit; mit Schwärmern, Teppichen und Wartung ⇒ Phase 2–3 ≈ 4–6 min (Messziel V10).
- **Die Entscheidung:** Segelwerke zuerst (weniger Blitze, langsamer, Kiel verwundbar) **oder** Luke (weniger Schwärmer, Abwehr
  frei) **oder** Kiel unter der Sturmhülle (schnell, wenn die Abwehr steht). V11: Keine Reihenfolge darf dominieren.

---

## 9. Abschluss der ersten Kampagne (`campaign`)

**Entscheidung:** Der erste Bogen endet in M7 und wird **nicht** auf M8 verschoben. Begründung: Das Ziel steht seit M5 auf der
Karte („Sturmgürtel – folgt“), die Region liefert mit dem Sturmträger einen natürlichen Höhepunkt, und ein Abschluss gibt dem
Product Owner einen spielbaren Bogen von Anfang bis Ende (≈ 2–3 h). Ein späteres Kapitel 2 (Glutriff) setzt auf dem freien Spiel auf.

- **Epilog-Tafel** (nach 4 s Absturz und Aufklaren): Holztafel wie die Sieg-Tafel, Titel **„Das Auge schließt sich“**. Darunter
  fünf kurze Zeilen im Märchenton, eigener Text (Entwurf):
  „Der Sturm, der die Räuber trug, fiel in sich zusammen. / Über Driftholm riss der Himmel auf. / Die Laterne am Laternenfels
  brennt weiter, für alle, die nach euch kommen. / Die Insel ist euer Zuhause – und sie hat gelernt zu reisen. / Hinter dem
  Sturmgürtel glimmt der Horizont rot …“
- **Statistik:** Spielzeit (Simulationszeit, gerundet), Missionen 5/5, Relikte gefunden x/y, Kniff-Stufen 12/12, Abschüsse,
  Sturmträger-Zeit.
- **Knöpfe:** „Weiter frei spielen“ (vorausgewählt) · „Zur Himmelskarte“. Kein „Mission neu beginnen“ (Mission 5 lässt sich auf
  der Karte über H erneut beginnen: Zeile „Auge des Sturms erneut“ im Infofeld, startet ab `missionStart` und ändert den
  Kampagnenstand nicht).
- **Klang:** Das Heimkehr-Motiv (M6 6.5) erklingt einmal vollständig mit Zupf, Glocke **und** Glas-Lead; danach 20 s Stille, dann Drift.
- **Danach:** Im Sturmgürtel herrscht nur noch Böenzeit (Stufe 1), Gewitterzellen bleiben auf F–G (Energie für Masten, nicht
  farmbar über die Kapazität hinaus). Auf Blatt 2 erscheint am rechten Rand ein gesperrter Randknoten „Glutriff – folgt“
  (offene Frage 2). `campaign.done = true` mit Zeitpunkt und Statistik im Spielstand.

---

## 10. Klang und Effekte (im Rahmen der M6-Systeme)

Alles entsteht aus Code in der **Klang-Bäckerei** (M6 5.2). Es gibt keine Audiodateien. Neue gebackene Länge ≤ **3,0 s**
(M6-Grenze 24 s gesamt, Bestand prüfen: `state().audio.bake.seconds` + 3,0 ≤ 24).

| Ereignis | Bus / Klasse | Rezept (Familie) | Varianten |
|---|---|---|---|
| Böen-Vorwarnung, Böe | Ambiente / 3 | bestehende Böen-Schicht (M6 6.4) stärker moduliert, Pfeifen-Bandpass 1,4–2,0 kHz | live |
| Regen | Ambiente / Schleife | Rauschen, Hochpass 3 kHz, langsame Dichte-Modulation | live |
| Blitzmal (Laden) | Effekte / 2 | Glut-Knistern, Dichte steigt 2 s, Tonhöhe +1 Oktave | 3 |
| Einschlag nah (< 40 m) | Effekte / 0 (Signal) | heller Rausch-Riss 4–8 kHz + Kristall-Teiltöne, Echo-Send 0,25 | 4 |
| Donner fern | Ambiente / 3 | Rauschen durch Tiefpass 180→600 Hz, 2,5 s Grollen, Echo; **Verzögerung = Abstand/340 s** | 3 |
| Wetterleuchten | – | still (nur Licht) | – |
| Blitzfänger fängt / lädt | Effekte / 1 | Glasanschlag + Knistern; Ladung hält ein leises Brummen (Ambiente-Schleife je Mast, max. 2 hörbar) | 3 |
| Kettenblitz | Effekte / 1 | Zischen + Glas-Arpeggio je Sprung (Tonhöhe steigt) | 3 |
| Funkenkuppel | Effekte / 1 | Kuppel-Klang (M6) + Kristall-Schimmer | 2 |
| Laterne: Funke n | UI / 0 | Ton n des Heimkehr-Motivs als Glas-Glocke | 6 (je Ton) |
| Sturmträger: Dröhnen | Effekte / Schleife | tiefer Puls mit Ringmodulation (Familie Feind), Pegel nach Abstand | live |
| Sturmträger: Ankunfts-Ruf | Effekte / 0 | eigenes **zweitöniges** Signal (nicht das Räuber-Horn): Sägezahn durch Formantfilter, fallend | 1 |
| Luke öffnet / Segelwerk fällt | Effekte / 2 | Messing-Klack + Kettenrasseln / Feind-Explosion schwer + Segelflattern | 2 / 2 |
| Epilog | Musik | Heimkehr-Motiv voll (6.5), Glas-Lead | – |

- **Musik:** Die Region bekommt den in M6 6.3 vorgesehenen **Glas-Lead** (Glasharmonika-artig: Sinus-Teiltöne 1 : 2 : 3,01 mit
  langsamem Anschwellen). Im Sturm-Zustand spielt zusätzlich ein tiefer Puls auf Zählzeit 1 und 3 (Rahmentrommel tiefer gestimmt).
  In Phase 3 von Mission 5 wechselt der Modus wie im Kampf (D-Äolisch), das Ostinato verdoppelt sich auf Sechzehntel im letzten Takt
  jeder Phrase.
- **Ducking:** Einschlag nah wie „nahe Explosion“ (M6 7.2: Musik −4 dB). Der Donner duckt nichts.
- **Effekte (M6 12.3 fortgeschrieben):** Blitzstrahl aus 3 Bändern mit Verzweigung (Zufall je Seed), Einschlagfunken 12 (gekappt
  durch das Partikel-Budget × Effektdichte; Warnzeichen fallen nie weg), Brandfleck 6 s am Boden (Decal-Pool 6), Glasfelsen auf F
  glimmen 3 s nach. Vibration: Einschlag < 20 m 20 ms (Touch), Gamepad 0,3/0,1 · 90 ms; Segelwerk zerstört wie Bomber-Abschuss.
  Kamerawackeln: Einschlag < 30 m 0,15 (unter der M6-Obergrenze).
- **Download-Budget M7:** JS-Zuwachs ≤ **25 KB gzip** (Code, Rezepte, Texte), keine Audio- oder Texturdateien, neue Modelle
  prozedural (Mast, Laterne, Sturmträger als zusammengeführte Geometrien, ≤ 6 Draw Calls für den Sturmträger).

---

## 11. Startbildschirm-Fix

**Befund:** `#start` (z-index 20) hat einen halbdurchsichtigen Verlauf (`#f6d6a855` → `#3f7fc4aa`). Das HUD (`#hud`, z-index 11)
wird dahinter schon aufgebaut. Auf Touch sitzt der Gürtel oben (`top: 50px`) und schimmert auf dem Pixel 7 quer (915 × 412) genau
hinter dem Schriftzug durch.

**Lösung:** Solange der Startbildschirm sichtbar ist, trägt `body` die Klasse `at-start`. Dazu gilt:
```css
body.at-start #hud, body.at-start #touch, body.at-start #toast { visibility: hidden; }
```
- Gesetzt beim Laden, entfernt im selben Handler, der `#start` die Klasse `hidden` gibt (Spielstart). Das HUD wird nicht
  ausgeblendet, sondern nur unsichtbar: Layout-Messungen (Touch-Gürtel, Marker-Blocker) laufen weiter und sind beim Start fertig.
- Öffnet man die Einstellungen vom Startbildschirm aus (M6), bleibt das HUD verborgen. `?test` überspringt den Startbildschirm,
  die Klasse wird dann nie gesetzt.
- Die 3D-Szene bleibt als Hintergrund sichtbar (gewollt: Himmel als Bühne).
- **Prüfung:** E2E auf 915 × 412, 844 × 390, 640 × 360 (Touch) und 1280 × 720: `getComputedStyle(#belt).visibility === 'hidden'`;
  `elementFromPoint` an der Mitte der Gürtel-Box und der `h1`-Box liefert ein Element innerhalb von `#start`; Screenshot
  `m7-start-*`. Nach dem Tipp auf „Tippen zum Spielen“ ist `#belt` sichtbar (A11 in 19).

---

## 12. Steuerung

Es gibt **keine neue Aktion** (bewusst: der Sturm nutzt Vorrang, Gleiter, Fahrthebel, Zeitlupe).

| Neu bedienbar | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Kartenblatt wechseln | Q / Tab (E bleibt „Ablegen“), Klick auf den Reiter | LB / RB | Reiter ≥ 44 × 40 px |
| Ladungsziel wählen | Vorrang **V** (wie bisher) | wie M3.1 | Weiche (wie bisher) |
| Blitzfänger bauen | Bauansicht wie jedes Gebäude | wie M2 | wie M2 |
| Epilog-Knöpfe | Pfeile/Enter, Klick | Steuerkreuz / A | Tipp (≥ 48 px) |

Kontextanzeige unten rechts: Im Sturmgürtel steht bei aktiver Böe kein zusätzlicher Text. Die Information liegt am Wimpel (4.2).

---

## 13. Speicherstand (Version 6)

### 13.1 Format (Version 5 plus)
```json
{
  "version": 6,
  "missionsWon": ["m1", "m2", "m3", "m4"],
  "voyage": { "…": "wie v5", "plan": { "E-F": { "kind": "cargo", "at": 0.42, "seed": 311 }, "…": {} }, "cargoSeen": 1,
              "trip": { "leg": "E-F", "event": { "kind": "cargo", "taken": ["c0"], "hooked": ["c2"], "gone": ["c1"] } } },
  "buildings": [{ "socket": 2, "type": "lightningRod", "variant": "crystal", "charges": 1 }],
  "mission": { "id": "m5", "…": "wie v5",
               "lantern": { "…": "nur m4" },
               "carrier": { "phase": 3, "hp": { "podL": 0, "podR": 3300, "hatch": 900, "core": 3100 }, "hatchDown": 12.5 } },
  "campaign": { "done": false, "doneAt": 0, "epilogSeen": false, "stats": { "kills": 0, "relics": 0 } }
}
```
- `charges` je Blitzfänger (0 … Höchstzahl); `mission.lantern` nur bei `m4`.
- **`mission.carrier`** (Korrekturrunde: so umgesetzt) nur bei `m5`, solange der Sturmträger fliegt – im **Hauptstand** wie im
  **Checkpoint** (Checkpoint = Stand beim Beginn von Phase 3): `{ phase: 2 | 3, hp: { podL, podR, hatch, core }, hatchDown }` –
  Teil-HP (0 = zerstört; Luke: HP der geschlossenen Luke), `hatchDown` = Sekunden, die die Luke nach ihrer Zerstörung noch zu bleibt.
  Lage, Kurs und Bahnwinkel werden **nicht** gespeichert: der Sturmträger taucht beim Laden neu auf (Anflug).
- **`campaign.epilogSeen`** (Korrekturrunde): Epilog-Tafel gesehen. Fehlt das Feld (ältere v6-Stände) oder ist es `false`, während
  `done` gilt, wird der Epilog nach dem Laden nachgeholt (`campaign.epilogDelay` s); ohne `done` immer `false`. Keine neue Version.
- **Abgeleitet, nicht gespeichert:** Sturmstufe, Böen- und Blitz-Zeitpunkte (aus `stormRng` und Zeit seit Phasenbeginn),
  Nebel, Licht.

### 13.2 Wann gespeichert wird (zusätzlich zu M5 11.3)
Jeder abgelieferte Funke (Laterne), jedes geborgene Sturmgut-Bündel, Sieg M4, Ende einer Phase in M5 (Checkpoint), Epilog.
Ladungen werden mit dem nächsten Autosave (10 s) gesichert; sie sind klein und gehen höchstens 10 s verloren.

### 13.3 Migration v5 → v6
| v5-Stand | v6 |
|---|---|
| immer | Sturm-Plan für `E-F`, `F-G`, `E-G` aus dem **vorhandenen** `voyage.seed` (eigener RNG-Strom, 3.4); alte Teilstücke unverändert; `cargoSeen 0`; `campaign { done: false }` |
| `missionsWon` enthält `m3` | Blatt 2 frei, `E-F`/`E-G` wählbar; Relikt **E1** liegt an E, falls nicht in `collected` |
| Insel liegt an E | E1 erscheint sofort (Lichtsäule, Toast „Ein Funke im Fels der Bucht …“ einmal) |
| `checkpoint`/`missionStart` | rekursiv mit derselben Regel |
| Gebäude | `charges` = 0 |

### 13.4 Härtung
Unbekannte Gebäudeart `lightningRod` in einer v5-Datei wird verworfen (kam dort nicht vor); `charges` auf [0, Höchstzahl der
Variante] geklemmt; `lantern` auf [0, 6]; `mission.id` `m4`/`m5` nur, wenn `missionsWon` die Vorgänger enthält, sonst Rückfall auf
den letzten gültigen Wegpunkt; `mission.carrier.hp` auf [0, max] geklemmt, `phase` ∈ {2, 3} (3 nur mit Kiel unter `phase3At`),
Kiel 0 ⇒ Stand verworfen; Sturm-Plan muss die Regeln 3.4
erfüllen, sonst neu aus dem Seed; `campaign.done` nur mit `m5` in `missionsWon`.

---

## 14. Werte für `tuning.ts`

| Pfad | Wert | Bezug |
|---|---|---|
| `storm` | `{ fromDeg: 250, windMean: 0.9, windMin: 0.6, windMax: 1.2, blendTime: 4, levels: { 1: { gustEvery: [10, 16], gustAccel: 4, airAccel: 1.5, millMul: 1.5, strikeEvery: null }, 2: { gustEvery: [9, 14], gustAccel: 6, airAccel: 2, millMul: 1.6, strikeEvery: [10, 16] }, 3: { gustEvery: [8, 12], gustAccel: 7, airAccel: 2.5, millMul: 1.7, strikeEvery: [6, 10] } }, enemyRim: 0.35, markerFrom: 120 }` | 4.1, 4.2, 4.4 |
| `storm.gust` | `{ warn: 2.5, duration: 3, ramp: 0.5, spreadDeg: 50, gliderRollDeg: 8, projectileMul: 1, bombMul: 0.6, streakWall: 12 }` | 4.2 |
| `enemies.bomber.gustLead` | 0.7 | 4.2 |
| `storm.strike` | `{ warn: 2.0, groundShare: 0.25, groundClear: 4, damage: 60, nudgeRadius: 2.5, nudge: 1.5, firstGroundOnly: 2, heightWeight: true, flashLight: 0.35, flashTime: 0.12, flashDim: 0.12, sheetLight: 0.15, sheetDim: 0.05, sheetEvery: [6, 20], maxFlashesPerSec: 3, scorchTime: 6, scorchPool: 6, sound: 340 }` | 4.3, 4.5 |
| `storm.fog` | `{ 1: { near: 120, far: 620, color: '#6f7f96', sun: 0.75 }, 2: { near: 90, far: 460, color: '#56627a', sun: 0.6 }, 3: { near: 90, far: 460, color: '#56627a', sun: 0.6 } }` | 4.4 |
| `storm.rain` | `{ count: [0, 20, 36, 36], countTouch: [0, 12, 18, 18], slantDeg: 20 }` | 4.4 |
| `build.buildings.lightningRod` | `{ cost: 35, buildTime: 8, hp: 200, radius: 18, charges: 1, glutCharges: 2, collider: { radius: 0.6, height: 9 }, onlySockets: null }`; Glut über `glut.pylonRadiusMul` (Radius) und neu `glut.rodHpMul` 1.5 | 5.2 |
| `combat.rod` | `{ overflowE: 10, switchDelay: 0.5, maintenanceE: 30, chain: { range: 45, damage: 150, hops: 3, hopRange: 15, falloff: 0.7, carrierMul: 2 }, shieldBurst: { time: 8, absorb: 0.9 } }` | 5.3 |
| `travel.sheets` | `[{ id: 'cloud', label: 'Wolkenmeer', nodes: ['A','B','C','D','E'], edge: [{ node: 'F', x: 96, y: 12 }] }, { id: 'storm', label: 'Sturmgürtel', nodes: ['F','G','H'], edge: [{ node: 'E', x: 6, y: 40 }], unlock: 'm3' }]`; Reiter `{ px: 44, h: 40 }` | 3 |
| `travel.nodes` | F/G/H laut 3.3 (`sheet: 'storm'`), E + Relikt E1 | 3.3 |
| `relics.spawns` | `+ { id: 'E1', island: 'E', r: 4, angleDeg: 60, building: 'lightningRod', variant: 'crystal' }, { id: 'F1', island: 'F', r: 3, angleDeg: 150, building: 'hailTower', variant: 'crystal' }` | 3.3 |
| `travel.legs` | `E-F` 700/30°/`stormfront`/{cargo 3, trader 1}/cell [0.55, 0.8] dmg 0.5; `F-G` 640/330°/`thundercell`/{ambush 2, cargo 1, trader 1}/cell [0.3, 0.7]; `E-G` 1000/10°/`gustlane`/{cargo 2, ambush 1, trader 1}/gustMul 1.5; `G-H` 500/20°/`eyewall`/mission m5, `unlock: 'm4'`, storm 2 | 3.4 |
| `travel.regions` | `stormfront`, `thundercell`, `gustlane`, `eyewall`, `eyewallDone`, `stormLocked` (Glutriff) mit Label/Text/Zeichen | 3.4 |
| `travel.plan.storm` | `{ paths: [['E-F','F-G'], ['E-G']], minCargoPerPath: 1, maxAmbushPerPath: 1, require: ['cargo','trader'], fallback: { 'E-F': 'cargo', 'F-G': 'trader', 'E-G': 'cargo' } }` | 3.4 |
| `travel.cargo` | `{ count: 3, spawnAhead: 260, spacing: 60, lateral: [40, 80], height: [-5, 25], despawnBehind: 260, gustShift: 8, gustShiftTime: 1.5, beamRange: 220, firstKey: 'lightningRod:crystal', pool: ['lightningRod:glut','hailTower:glut','vault:glut','turret:glut','pylon:glut','windmill:glut','generator:glut'] }` | 6 |
| `travel.trader.buyPoolStorm` | `['lightningRod:glut', 'turret:glut', 'pylon:glut', 'hailTower:glut']` | 6.3 |
| `missions.order` | `['m1','m2','m3','m4','m5']` | |
| `missions.m4` | `{ name: 'Gewitterwacht', victoryTitle: 'Das Licht hält', calmFirst: 150, calmBetween: 75, lanternNeed: 6, autoSpark: 1, finalDelay: 20, repeatHpStep: 0.05, hintTime: 5, list: [W1–W5 laut 7.4], repeat: {W6}, final: {Schluss} }` | 7 |
| `missions.m5` | `{ name: 'Auge des Sturms', victoryTitle: 'Das Auge schließt sich', calmFirst: 120, vanguard: {…8.3}, escort: { swarmers: 6 }, carrierDelay: 20, phase3At: 0.35, hpMul: 1.0 }` | 8 |
| `enemies.carrier` | `{ length: 32, poolSlots: 4, radius: [55, 65], altitude: 32, altitudeP3: 22, speed: 7, turnDeg: 12, parts: { podL: { hp: 1100, r: 2.8 }, podR: { hp: 1100, r: 2.8 }, hatch: { hp: 300, r: 2.0 }, core: { hp: 3000, r: 3.5 } }, hullMul: 0.3, podSlow: 0.35, podStrikeDelay: 10, podRewardE: 40, podReserve: 2, hatchEvery: 25, hatchOpen: 5, hatchSwarmers: 4, hatchClosed: 40, carpetEvery: 45, carpetEveryP3: 30, carpetBombs: 8, carpetSpacing: 0.3, callEvery: 30, callStrikes: 3, callWarn: 2.5, callGlow: 2, appearDist: 300, appearCam: 2, crashTime: 4 }` | 8.2 |
| `campaign` | `{ epilogDelay: 4, lines: [5 Zeilen 9], silenceAfter: 20, teaser: 'Glutriff' }` | 9 |
| `music.regionLead` | `{ cloud: 'flute', storm: 'glass' }`; `music.stormPulse` `{ beats: [1, 3] }` | 10 |
| `audio.bakeBudgetM7` | 3.0 s | 10 |
| `feedback.vibrate.strikeNear` | `{ touch: 20, pad: [0.3, 0.1, 90], range: 20 }`; `feedback.shake.strike` `{ amount: 0.15, range: 30 }` | 10 |
| `render.storm` | `{ boltSegments: 3, boltTime: 0.15, decalPool: 6, sparkCount: 12 }` | 10 |
| `save.version` | **6** | 13 |

Typen: `BuildingType` + `'lightningRod'` (inkl. `BUILDING_TYPES`, `BUILDING_NAMES` „Blitzfänger“), `MissionId` + `'m4' | 'm5'`,
`NodeId` + `'F' | 'G' | 'H'`, `LegId` + `'E-F' | 'F-G' | 'E-G' | 'G-H'`, `TravelEventKind` + `'cargo'`, `StormLevel = 0 | 1 | 2 | 3`,
`CarrierPart = 'podL' | 'podR' | 'hatch' | 'core'`.

### 14.1 Stellschrauben bei der Messung (in dieser Reihenfolge)
1. Mission 4: `lanternNeed` (5–7), Fangradius (16–20 m), `strikeEvery` Stufe 2 (± 2 s), Härte W3–W5 (± 0,05), `autoSpark` (fest 1).
2. Mission 5: Teil-HP (± 20 %), `hullMul` (0,2–0,4), `carpetEvery` (40–55 s), `callEvery` (25–40 s), `hatchEvery`.
3. Böen: `gustAccel` (± 1), `bombMul` (0,4–0,8), `gustLead` (0,5–0,9).
4. Blitze: `damage` (40–80), `groundShare` (0,2–0,35).
5. Sturmgut: `lateral`, `spacing` – nur bei V13-Verfehlung.

---

## 15. Balance-Messplan (`npm run balance`, `tests/sim`)

### 15.1 Harness-Erweiterungen (`tests/sim/harness.ts`)
- **Sturm-Modul DOM-frei** (`src/systems/storm.ts`): Stufe, Böen-Zeitplan, Blitzziel-Wahl inkl. Umlenken, Böen-Beschleunigung für
  Geschosse/Bomben – vom Spiel und vom Harness gemeinsam genutzt (wie `voyage.ts`).
- `Scenario.region: 'storm'`, `Scenario.mission: 'm4' | 'm5'`, `Scenario.cell: LegId` (Gewitterzelle auf Fahrt), `Scenario.cargo`.
- **Inseln:** „M4-Insel“ = M3-Insel (M5 13.1) + Sockel 2 Kristall-Blitzfänger statt Kristall-Windrad; „M4-Insel ohne Mast“ =
  M3-Insel; „Zwei Masten“ = Sockel 2 und 5 Blitzfänger (Glut + Kristall) statt Windrad und Kristall-Generator.
- **Bot-Regeln Ladung** (M4): `lanternFirst` (Vorrang Wartung, sobald eine Ladung im Mast ist, danach zurück auf `active`),
  `defense` (nie Wartung für Ladungen; Vorrang `active`), `rhythm` (Wartung nur, wenn Speicher > 50 %, Herz > 60 % und keine Bombe
  in der Luft; sonst `active`).
- **Bot-Regeln Ziel** (M5): `podsFirst`, `hatchFirst` (Luke, wenn offen, sonst Segelwerke), `coreFirst`; Bemannung Turm 0 mit
  Vorhalten inkl. Böe (`aimGust: true`); `passive` (nur Automatik).
- **Bot Gleiter** (Sturmgut): fliegt das nächste Bündel an, landet bei 2 am Haken oder wenn keines mehr erreichbar ist.
- Ergebnisfelder neu: `storm { gusts, strikes, rodCaught, buildingDmg, destroyed }`, `rod { charges, chainKills, shieldBursts,
  maintE }`, `lantern { sparks, auto, wavesNeeded, time }`, `carrier { phaseTimes, partsOrder, carpetsHit }`,
  `cargo { caught, missed, flights }`, `aim { hitRateGust, hitRateCalm }`.

### 15.2 Messziele (Seeds 1–10, sofern nicht anders angegeben)
| # | Szenario | Ziel |
|---|---|---|
| V1 | **Regression:** alle M3.1/M4/M5-Szenarien (Missionen 1–3, Teilstücke A–E, Hinterhalt) | **bitgleich** zu M6-Stand (Sturm wirkt nur im Sturmgürtel) |
| V2 | Trefferquote in Böen (Stufe 2) gegen ohne, Welle M4/W3 | Automatik −20 … −40 %; bemannter Bot mit `aimGust` ≤ −10 % (Lead-Entscheidung Stufe 2: eigene Turmgeschosse × `storm.gust.turretShotMul` 7, siehe 25) |
| V3 | Bomben in Böen | Herz-Treffer je Bombe ≥ 60 % des Werts ohne Böen; Lee-Gebäude bekommen ≥ 1,5 × so viele Streutreffer wie Luv-Gebäude |
| V4 | Gewitterzelle F–G bei „Fahrt“, M3-Insel **ohne** Mast, keine Kuppel aktiv | Gebäudeschaden Ø 120–260 HP, zerstört ≤ 1 Gebäude in 10/10, Herz unverändert |
| V5 | Fang-Anteil (1000 Einschläge, Sockel-Varianten) | 1 Mast 45–65 % der Gebäude-Einschläge (Spec-Lage; Einzelmast auf günstigen Sockeln bis ≈ 75 % akzeptiert – ein guter Standort wird belohnt, Kap. 26 Nachtrag); 2 gegenüberliegende 85–100 % |
| V6 | Mast-Energie: M4 mit „Zwei Masten“ gegen M4-Insel | Siege nicht mehr als **+1** von 10, Herz Ø ≤ +8 Pp (lohnend, nicht dominant) |
| V7 | **M4 `rhythm`** (M4-Insel) | Sieg **10/10**, Herz am Ende Ø **45–75 %**, Wellen bis Schluss 3–5, Dauer Ø 7–10 min |
| V8 | M4 `defense` und M4 ohne Mast (nur Selbst-Funken) | `defense` Sieg ≥ 8/10, Wellen = 6, Herz ≤ `rhythm` − 10 Pp **oder** ≥ 2 Siege weniger; ohne Mast Sieg ≥ 6/10 (keine Sackgasse) |
| V9 | M4 `lanternFirst` | Sieg 5–8/10 (Wagnis), Dauer Ø ≤ 6,5 min |
| V10 | **M5 `podsFirst`**, M4-Insel + Belohnungen aus M4 | Sieg **10/10**, Herz Ø **35–70 %**, Phase 2+3 Ø 4–7 min |
| V11 | M5 `hatchFirst`, `coreFirst` gegen `podsFirst` | je ≥ 8/10; Herz-Unterschied zur besten Reihenfolge ≤ 15 Pp (keine dominiert) |
| V12 | Zeitlupe-Anteil (aktiver Bot, Reserve voll ausgebaut) | ≤ **15 %** je Welle bzw. Phase |
| V13 | Sturmgut, Gleiter-Bot | geborgen Ø: Treiben 3/3 in 10/10; Fahrt ≥ 2/3 in 10/10; Volle Fahrt ≤ 2/3 in ≥ 7/10 |
| V14 | Sturm-Plan, Seeds 1–1000 | Regeln 3.4 in 100 %; Rückfall ≤ 1 %; Wolkenmeer-Plan bitgleich zum v5-Plan desselben Seeds |
| V15 | M5 passiv (`passive`) | Sieg **0–4/10** (Lead-Entscheidung Korrekturrunde, vorher 2–6/10): Endgegner darf fordern; Bossgefühl V10/V11 hat Vorrang |
| V16 | Relikt-Angebot bis H (alle Quellen, Seeds 1–100) | ≥ 11 verschiedene Arten angeboten; > 8 in ≥ 95 % der Seeds |
| V17 | Lichtsicherheit: M5 Phase 3, 60 s | ≤ 3 Aufhellungen in jedem 1-s-Fenster; mit `dimFlashes` Spitzen-Zuschlag ≤ 0,12 |
| V18 | Leistung: M5 Phase 3 mit Sturmträger + 20 Gegnern, Stufe 3, `advanceQuiet` | Tick Ø ≤ **1,5 ms**; Draw Calls Sturm + Sturmträger ≤ +10; Pixel 7 ≥ 45 FPS bei 1× (Playtest) |

Regressionen in `tests/unit/m7balance.test.ts`: V1 (Auszug), V5, V7, V10, V14, V17. Ergebnisse trägt der Engineer als
Abschnitt „Ergebnisse“ ein (vorher/nachher wie M5 13.3).

---

## 16. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().storm` | `{ level, region, gust: { phase: 'idle'\|'warn'\|'blow', dir, accel, next }, strike: { phase, next, target: { kind, x, z, socket?, rod? } \| null, last }, fog: { near, far }, flashes: [t…] (letzte 10 s) }` |
| `state().rods` | `[{ socket, variant, charges, radius, x, z }]`; `state().priority.charges` (Summe, Zähler an der Weiche) |
| `state().mission.lantern` | `{ sparks, need, auto, finalDue }` (nur `m4`) |
| `state().carrier` | `{ phase, x, y, z, parts: { podL, podR, hatch, core: { hp, max, open? } }, nextCarpet, nextCall, nextHatch }` \| null |
| `state().cargo` | `{ parts: [{ id, x, y, z, key, taken, hooked, gone }] }` |
| `state().map.sheet`, `mapSheet(id)` | aktuelles Blatt; Blatt wechseln wie der Reiter |
| `state().startScreen` | `{ visible, hudHidden }` |
| `state().campaign` | `{ done, doneAt, stats }`; `state().epilog` `{ open, rows }` |
| `setStorm(level)` | Stufe erzwingen (Test; überschreibt Region bis `setStorm(null)`) |
| `forceGust(dir?, level?)`, `forceStrike({ socket? \| x, z })` | Böe/Blitz jetzt (Warnzeit läuft normal) |
| `setCharges(socket, n)`, `setLantern(n)` | Ladung / Funken setzen |
| `carrierPhase(n)`, `damageCarrier(part, hp)`, `openHatch()` | Endgegner steuern |
| `spawnCargo()`, `hookCargo(i)` | Sturmgut sofort / an den Haken |
| `campaignEnd()` | Sieg M5 erzwingen → Epilog |

---

## 17. Abgleich mit dem Original

**Grundsatz (wie M4–M6):** Beschrieben werden nur **allgemeine Genre-Mechaniken**. Keine Namen, Figuren, Orte, Levels, Begriffe,
Grafik, Musik oder UI des Vorbilds. Alle Begriffe hier (Sturmgürtel, Funkenriff, Laternenfels, Sturmauge, Böenzeit, Gewitter,
Sturmruf, Blitzmal, Blitzfänger, Ladung, Kettenblitz, Funkenkuppel, Sturmgut, Sturmlaterne, Gewitterwacht, Sturmträger,
Segelwerk, Sturmhülle, Glutriff) sind eigen.

**Quellenlage:** Eine neue Websuche (Dez. 2026) lieferte keine Treffer zum Vorbild (nur fachfremde Ergebnisse); die bekannten
Seiten waren schon in früheren Runden nicht abrufbar. Es gelten die Befunde aus `docs/ESSENCE.md` mit deren Markierungen.
**Zu Wetter, Endgegnern und dem Kampagnenende des Vorbilds liegt uns nichts Belastbares vor.**

| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Wetter als Spielmechanik | Im Vorbild **unbekannt**. Belegt sind Wind als Klangträger (drei Wind-Loops, **[einzelne Quelle]**) und wechselndes Licht je Gebiet **[gesichert]** | Licht und Stimmung je Region | Wetter **wirkt** (Böen, Blitze) und ist angekündigt; Gewitter nur im Kampf, damit die Ruhe Ruhe bleibt (Rhythmus, ESSENCE 6.4) |
| Biome mit eigener Stimmung | „sattgrüne Wiesen … vulkanische Ruinen … frostige Klippen“ **[einzelne Quelle]** | eine Region je Kartenblatt mit eigener Licht-/Nebel-Signatur | eigene Region „Sturm“ (nicht in der Quelle genannt), eigener Glas-Lead (M6) – gegen die kritisierte Eintönigkeit |
| Gebäude, die Umweltenergie nutzen | Windräder/Windmühlen als Teil der Architektur **[gesichert für die Gebäudetypen]**; ein Blitz-Gebäude ist **unbekannt** | Erzeuger an Wetter gekoppelt | Blitzfänger als Schutz **und** Quelle, Ziel über den vorhandenen Vorrang statt eigener Bedienung (Säule 3) |
| Endgegner / großes Luftschiff | Ob das Vorbild Bossgegner hatte, ist **unbekannt**; im Genre allgemein üblich (Boss mit Schwachstellen) | Endgegner mit zerstörbaren Teilen | Teile beeinflussen sein Verhalten (weniger Blitze, langsamer, Hülle fällt) – lesbar über eine dreiteilige Leiste; keine Besatzung sichtbar, Fracht-/Beuteschirme mit Relikt-Beute (Ton, Altersempfehlung ab 6; keine Personen) |
| Missionsvielfalt | Kritik: Missionen **repetitiv** **[gesichert]** | – | M4 hat ein Ziel *neben* dem Überleben (Laterne), M5 einen Endgegner; jede Mission bringt ein neues Element (GDD 2) |
| Kampagnenende | Kritik: Story bricht ab, „unzusammenhängend“ **[gesichert, dass es Kritik gab]** | – | klarer Abschluss des ersten Bogens mit kurzem Epilog im Märchenton; freies Spiel danach (Lehre: schlanke, gut erzählte Beats, ESSENCE 6.4) |
| Bergen in der Luft | Ausflüge auf fremde Inseln (u. a. per Jetpack) **[gesichert]**; Bergen im Flug **unbekannt** | Ausflug während der Reise | Bündel ziehen an der fahrenden Insel vorbei; der Fahrthebel bestimmt die Zeit (Kopplung mit M5) |

Übernommen werden nur Mechaniken; Formen (Mast, Laterne, Luftschiff), Symbole, Klänge, Texte und HUD sind eigen (ESSENCE 6.5,
ART-DIRECTION, M6 4.3).

---

## 18. Auswirkung auf bestehenden Code

| Datei | Änderung |
|---|---|
| `src/config/tuning.ts` | Kap. 14; Typen |
| **neu** `src/systems/storm.ts` | Stufe je Region/Phase, Böen-Zeitplan, Beschleunigung, Blitzziel-Wahl, Umlenken, Zellen auf Fahrt – DOM-frei |
| **neu** `src/systems/carrier.ts` | Sturmträger: Flugbahn, Teile, Luke, Teppich, Blitzruf, Phasen – DOM-frei |
| `src/systems/base.ts` | Gebäude `lightningRod`, Ladungen, Ziel nach Vorrang, Funkenkuppel (Kuppel-Regeln), Überlauf in den Speicher |
| `src/systems/combat.ts`, `enemies.ts` | Böen auf Geschosse/Bomben, Bomber `gustLead`, Kettenblitz, Teil-Trefferkugeln, Pool-Plätze des Sturmträgers |
| `src/systems/glider.ts` | Böen-Beschleunigung und Rollimpuls; Fanghaken auch für Sturmgut |
| `src/systems/mission.ts` | `m4` (Laterne, Selbst-Funke, Schlusswelle, Wiederholwelle), `m5` (Phasen, Checkpoints), Missionsfolge bis `m5`, Epilog-Auslöser |
| `src/systems/voyage.ts`, `travelEvents.ts` | Blätter, neue Knoten/Teilstücke, Sturm-Plan (eigener RNG-Strom), Ereignis `cargo` ohne Beidrehen, Zellen |
| `src/systems/save.ts` | Version 6, Migration v5, Härtung 13.4 |
| `src/systems/types.ts` | `BuildingType` + `lightningRod` |
| `src/world/sky.ts` | Nebel/Licht/Farbe je Sturmstufe mit Überblendung, Wetterleuchten |
| **neu** `src/world/stormView.ts` | Regen, Schlierenwand, Blitzmal, Blitzstrahl, Brandflecken, Funken |
| `src/world/buildingModels.ts` | Blitzfänger (Kristall/Glut), Ladungs-Glühen |
| `src/world/voyageView.ts`, `eventView.ts` | Ankerinseln F/G/H, Sturmlaterne, Glasfelsen, Sturmgut-Bündel, Augenwand |
| `src/world/combatView.ts` | Sturmträger (Modell, Teile, Luke, Absturz, Fracht-/Beuteschirme), Kettenblitz, Randglanz der Gegner |
| `src/ui/skyMap.ts` | Blätter, Reiter, Randknoten, Zellen-Zeichen |
| `src/ui/hud.ts`, `src/style.css` | Wimpel-Böenpfeil, Funkenzähler an der Weiche, Laterne in der Wellenzeile, Sturmträger-Leiste, Epilog-Tafel, **`body.at-start`** (11) |
| `src/audio/bake.ts`, `audio.ts`, `music.ts` | Rezepte 10, Donner-Verzögerung, Regen-/Mast-Schleifen, Glas-Lead, Sturm-Puls, Epilog |
| `src/main.ts` | Startbildschirm-Klasse, Debug-API 16, Verdrahtung |
| `tests/sim/harness.ts` | 15.1 |

---

## 19. Abnahmekriterien

`?test&webgl`, `setVoyageSeed(1)`, `setSeed(1)`, Zeiten Simulationszeit, sofern nicht anders angegeben.

**Startbildschirm**
| ID | Kriterium | Sollwert |
|---|---|---|
| A1 | Ohne `?test`, Touch 915 × 412 / 844 × 390 / 640 × 360 und Desktop 1280 × 720: `#belt`, `#hud`, `#touch` `visibility: hidden`; `elementFromPoint` auf Gürtel-Mitte und `h1`-Mitte liegt in `#start` | ja |
| A2 | Nach Spielstart: HUD sichtbar, Gürtel-Lage wie M4 3.4 (unverändert gegenüber main) | ja |
| A3 | Einstellungen vom Startbildschirm geöffnet und geschlossen: HUD bleibt verborgen | ja |

**Karte**
| ID | Kriterium | Sollwert |
|---|---|---|
| A4 | Vor Sieg M3: Reiter „Sturmgürtel“ gesperrt, F-Randknoten mit Schloss. Nach Sieg M3: Reiter frei, F wählbar von E | ja |
| A5 | Blatt 2 bei 640 × 360: Kartenfläche ≥ 380 × 300 px, Tippfelder ≥ 44 px, Mittelpunkt-Abstände ≥ 56 px, Reiter ≥ 44 × 40 px, keine Überlappung (Bounding-Box); 844 × 390, 863 × 360, 915 × 412 ebenso | ja |
| A6 | Randknoten: 1. Tipp wählt (Infofeld, „Ablegen“ aktiv), 2. Tipp blättert; Abfahrt E→F mit 2 Tipps | ja |
| A7 | `voyagePlan(s)` für s = 1…1000: Sturm-Regeln erfüllt, Wolkenmeer-Teil bitgleich zu M5 | ja |
| A8 | G–H gesperrt bis Sieg M4, danach wählbar; Ankunft an H startet M5 (Ruhe 120 s) | ja |

**Sturm**
| ID | Kriterium | Sollwert |
|---|---|---|
| A9 | Region Wolkenmeer: `storm.level` 0, keine Böen/Blitze; Region Sturmgürtel in Ruhe 1, in Vorwarnung/Angriff 2 | ja |
| A10 | Böe: Vorwarnung 2,5 s ± 1 Frame (Wimpel-Pfeil, Schlierenwand), Dauer 3 s; Gleiter-Querbeschleunigung 6 ± 0,1 m/s² bei Stufe 2; Figur am Boden 0, in der Luft 2 ± 0,05 | ja |
| A11 | Geschoss mit 140 m/s über 75 m in Stufe-2-Böe: Querversatz 0,85 ± 0,1 m; Bombe aus 28 m (Fallzeit ≈ 1,53 s, `bombMul` 0,6): 4,2 ± 0,4 m | ja |
| A12 | Blitz: Blitzmal 2,0 s vor dem Einschlag, sitzt am Endziel; nie am Herzstein; nie ≤ 4 m von der Figur bei Bodenzielen; Gebäudeschaden 60 (Kuppel: × 0,4) | ja |
| A13 | Blitzfänger fängt alle Gebäude-Einschläge mit Zielpunkt im Radius 18 m (Glut 23,4), nimmt keinen Schaden, `charges` +1; voll ⇒ +10 E | ja |
| A14 | Ladung bei Vorrang Abwehr: Kettenblitz 150/105/74/51 auf bis zu 4 Ziele im Sprungabstand ≤ 15 m; ohne Gegner in 45 m bleibt die Ladung | ja |
| A15 | Ladung bei Schild: 8 s Dämpfung 0,9, Kuppel-Grundlast 0, Ermüdung unverändert; bei Wartung: +30 E (gedeckelt) | ja |
| A16 | Vorrang-Wechsel: gespeicherte Ladung folgt nach 0,5 s dem neuen Ziel; Weiche zeigt Funkenzähler | ja |
| A17 | Sicht: Nebel und Licht laut 4.4 nach 4 s Überblendung; Gegner < 75 m mit Randglanz; Marker ab 120 m | ja |
| A18 | Lichtsicherheit V17 (Unit über den Blitz-Zeitplan + E2E-Messung der Licht-Spitzen) | ja |

**Sturmgut, Mission 4, Mission 5, Epilog**
| ID | Kriterium | Sollwert |
|---|---|---|
| A19 | Sturmgut: kein Beidrehen; 3 Bündel 260 m voraus, seitlich 40–80 m, Abstand 60 m; verwehen bei −260 m; Fanghaken ≤ 2; erstes Sturmgut enthält `lightningRod:crystal` | ja |
| A20 | M4: Ruhe 150 s ohne Blitze; jede Welle +1 Selbst-Funke; Funke über Wartung +1 mit Lichtbogen; bei 6/6 Schlusswelle nach Wellenende + 20 s; Sieg „Das Licht hält“; Checkpoint enthält Funken | ja |
| A21 | M4 Wiederholwelle: ohne Funken aus Ladungen kommen W6, W7 … bis 6/6, Härte +0,05 je Wiederholung | ja |
| A22 | M5: Phasen 1→2→3 laut 8.3; Luke nur offen verwundbar; Kiel × 0,3 bis beide Segelwerke fallen; Segelwerk fällt ⇒ Tempo × 0,65, +40 E, +2 s Reserve; Blitzruf 3 Blitzmale; Teppich 8 Bomben | ja |
| A23 | Sturmträger belegt 4 Pool-Plätze; nie mehr als 24 Gegner-Plätze | ja |
| A24 | Sieg M5 ⇒ Absturz 4 s ⇒ Epilog-Tafel mit Text, Statistik, zwei Knöpfen; `campaign.done`; Sturmgürtel danach Stufe 1; Randknoten „Glutriff – folgt“ | ja |
| A25 | Niederlage M4/M5: „Welle wiederholen“ ⇒ Stand der Phase/Welle (Funken, Teil-HP); „Mission neu beginnen“ ⇒ `missionStart` | ja |

**Speicher, Klang, Touch, Regression**
| ID | Kriterium | Sollwert |
|---|---|---|
| A26 | v6 speichern/laden: Ladungen, Funken, Sturmgut-Teile, Sturmträger-Checkpoint, Kampagne | ja |
| A27 | Migration v5 (an E nach M3; an D; laufende M3; Checkpoints): Blatt 2 frei bzw. gesperrt, E1 erscheint, Wolkenmeer-Plan unverändert, nichts verloren; Härtung 13.4 mit 15 manipulierten Ständen ohne Fehler | ja |
| A28 | Klang: `lastSounds` enthält je Ereignis aus 10 die `id`; Donner-Verzögerung = Abstand/340 ± 0,05 s; gebackene Länge gesamt ≤ 24 s; JS-Zuwachs ≤ 25 KB gzip | ja |
| A29 | Touch: Sturmträger-Leiste, Laternen-Zeile und Funkenzähler überlappen Gürtel (ein-/aufgeklappt, kompakt), Weiche, Zeitschalter, Hebel, Pause, Medaillon nicht (640 × 360, 844 × 390, 915 × 412); Epilog-Knöpfe ≥ 48 px | ja |
| A30 | Regression: M1–M6-Abnahmen und E2E-Suiten unverändert grün (angepasst nur: Missionsfolge-Texte nach M3, Karte mit Reitern) | ja |
| A31 | Balance V2–V16 erfüllt oder Abweichung begründet; V18 gemessen | Messung |
| A32 | Spielgefühl: Böen sind spürbar und fair, Blitze lesbar, der Blitzfänger ist eine echte Wahl, die Laterne fühlt sich wie eine Abwägung an, der Endgegner wie ein Höhepunkt, der Epilog wie ein Ende | Playtest |

---

## 20. Testplan

### 20.1 Unit (`tests/unit/`)
- `storm.test.ts`: Stufen je Region/Phase, Böen-Zeitplan (Seed), Beschleunigungen, Blitzziel-Gewichte, Umlenken (mehrere Masten,
  nächster), Bodenziele mit Abstand, nie Herzstein, Lichtsicherheit (V17), Bomber-`gustLead`.
- `rod.test.ts`: Fangen, Überlauf, Ladungsziele je Vorrang, `switchDelay`, Kettenblitz-Sprünge und Abfall, Funkenkuppel ohne
  Grundlast/Ermüdung.
- `lantern.test.ts`: Selbst-Funke, Schlusswelle-Fälligkeit (in Welle / in Ruhe), Wiederholwelle mit Härte.
- `carrier.test.ts`: Teile, Hülle, Luke-Fenster, Tempo, Blitzruf-Abstand je Segelwerk, Phase 3 bei 35 %, Pool-Plätze.
- `cargo.test.ts`: Lage, Verwehen, Böen-Versatz, Inhalt (erstes Sturmgut), Fahrthebel-Zeiten.
- `m7save.test.ts`: v6 rund, Migration v5 (Tabelle 13.3), Härtung 13.4.
- `m7balance.test.ts`: V1-Auszug, V5, V7, V10, V14, V17.

### 20.2 E2E (`tests/e2e/m7.spec.ts`, `tests/e2e/m7-touch.spec.ts`)
| # | Ablauf | Kriterien |
|---|---|---|
| T1 | Startbildschirm ohne `?test` auf vier Größen: Sichtbarkeit, `elementFromPoint`, Screenshot; Start ⇒ HUD sichtbar; Einstellungen vom Start | A1–A3 |
| T2 | M3 per Debug gewinnen ⇒ Karte ⇒ Reiter ⇒ F (Randknoten 2 Tipps) ⇒ Fahrt E–F mit `event: 'cargo'` ⇒ Bündel, `hookCargo`, Landung ⇒ Relikte | A4, A6, A19 |
| T3 | Sturmgürtel: `forceGust` (Wimpel, Gleiter-Versatz, Figur am Boden/in der Luft), `forceStrike` auf Windrad ohne/mit Mast und Kuppel | A9–A13, A17 |
| T4 | Ladungsziele: Vorrang Abwehr mit Schwärmern in 45 m, Schild, Wartung; Wechsel | A14–A16 |
| T5 | M4: `travelTo('G', { instant: true })`, Ruhe, Wellen mit `setLantern`, Schlusswelle, Sieg; Niederlage ⇒ Checkpoint mit Funken | A20, A21, A25 |
| T6 | M5: `travelTo('H')`, `carrierPhase`, `damageCarrier`, `openHatch`, Teppich, Blitzruf; Sieg ⇒ Epilog | A22–A24 |
| T7 | Speicher v6 in M4/M5/Sturmgut, v5-Stände migrieren, manipulierte Stände | A26, A27 |
| T8 | Klang-Ereignisse (`lastSounds`), Donner-Verzögerung, Bäckerei-Länge, Build-Größe | A28 |
| T9 | Leistungslauf M5 Phase 3 (nur lokal) | V18 |
| **Touch** | | |
| TT1 | 640 × 360, 844 × 390, 863 × 360, 915 × 412: Karte Blatt 2, Reiter, Randknoten, Bounding-Box | A5 |
| TT2 | M4 und M5 Touch: Laternen-Zeile, Funkenzähler, Sturmträger-Leiste gegen Gürtel (eingeklappt/aufgeklappt/kompakt), Weiche, Hebel, Zeitschalter; Weiche per Tipp wechselt Ladungsziel | A29, A16 |
| TT3 | Sturmgut per Touch-Gleiter: Start am Steg, Kontextknopf, Landung | A19 |
| TT4 | Screenshots `m7-*` (Start, Karte Blatt 2, Böe, Blitzmal, Mast mit Ladung, Laterne, Sturmträger, Epilog) je Größe für den Playtest | A32 |

### 20.3 Playtest Product Owner (Pixel 7 quer, Kopfhörer und Lautsprecher)
Startbildschirm prüfen; E–F mit Sturmgut (Gleiter, einmal mit Treiben); eine Gewitterzelle mit und ohne Mast; Mission 4 einmal
„nur Abwehr“ und einmal mit Laterne laden; Mission 5 vollständig; Epilog. Einmal mit „Blitze dämpfen“.

---

## 21. Risiken

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Böen fühlen sich am Handy wie „Steuerung kaputt“ an | Frust im Gleiter | Vorwarnung 2,5 s am Wimpel und in der Welt, nur quer, Auto-Level bleibt; Stellschraube `gustAccel`; Playtest A32 früh in Stufe 1 |
| Blitze wirken willkürlich | „unfair“ | Blitzmal immer am Endziel, Gewichtung nach Höhe erklärbar, kein Herzstein, keine Figur; Toasts beim ersten Mal („Blitze treffen das Höchste“, „Der Blitzfänger zieht sie an“) |
| Blitzlicht und Lichtempfindlichkeit | Gesundheit, Freigabe | harte Grenze 3/s, „Blitze dämpfen“, Messziel V17, Hinweis im Inhaltshinweis (M6 14) ergänzen: „Lichtblitze bei Gewitter (dämpfbar)“ |
| Sicht im Nebel versteckt Gegner | Lesbarkeit | kein Nebel auf Gegnern in Turmreichweite, Randglanz, Marker ab 120 m |
| Vorrang mit Doppelbedeutung (Energie + Ladung) verwirrt | falsche Entscheidungen | Funkenzähler direkt am aktiven Kreis, Zeitlupen-Zeile „Ladung → …“, einmaliger Hinweis in M4 |
| Endgegner-Umfang (Modell, KI, Phasen) | Verzug | eigenes DOM-freies Modul, Stufe 4 nur M5; Rückfallplan: Phase 3 als reine Werteänderung (kein Sinkflug) |
| Pool und Leistung mit Sturmträger + 20 Gegnern + Regen | Ruckler | Pool-Plätze, Regen aus vorhandener Instanz, V18 früh auf dem Pixel 7 |
| Migration v5 mit laufender M3 | verlorene Stände | rekursiv wie v4→v5; E1 nur bei `m3` gewonnen; Unit-Tabelle 13.3 |
| Kampagnenende fühlt sich abrupt an | Enttäuschung | Epilog mit Statistik, Musik-Motiv, klarer Himmel; freies Spiel geht weiter, Ausblick Glutriff |

---

## 22. Umsetzungsstufen (für einen Entwickler-Agenten, 4 Runden)

**Stufe 1 – Startbildschirm-Fix, Kartenblatt, Region, Böen**
- `body.at-start` (11), Tests T1 (A1–A3) – zuerst, eigenständig abnehmbar.
- `travel.sheets`, Knoten F/G/H, Teilstücke, Sturm-Plan (eigener RNG-Strom), Reiter/Randknoten in `skyMap.ts`; Ankerinseln F/G/H
  (G ohne Laterne-Funktion, H ohne Mission); E1/F1.
- `storm.ts` mit Stufen, Böen (Gleiter, Figur, Geschosse, Bomben, Windräder), Sicht/Licht/Regen, Wimpel, Schlierenwand.
- Speicher v6 (Gerüst, Migration v5, Härtung der Plan-Teile), Debug `state().storm`, `setStorm`, `forceGust`, `mapSheet`.
- Tests: `storm.test.ts` (Böen), `m7save` (Migration), T2 ohne Sturmgut, TT1; A4–A11, A17, A27 (Teil), V1, V2, V3, V14.

**Stufe 2 – Blitze, Blitzfänger, Sturmgut**
- Blitze (Ziel, Umlenken, Blitzmal, Schaden, Kuppel-Dämpfung, Donner), Lichtsicherheit, Gewitterzellen auf Fahrt.
- Gebäude `lightningRod` (Modell, Bauen, Relikte, Gürtel/Truhe), Ladungen, Ziele nach Vorrang, Kettenblitz, Funkenkuppel,
  Funkenzähler an der Weiche.
- Ereignis `cargo` (ohne Beidrehen, Bündel, Böen-Versatz, Fanghaken), Händler-Pool im Sturm.
- Klang Stufe 2: Blitz, Donner, Regen, Mast, Kettenblitz (Bäckerei).
- Tests: `rod`, `cargo`, `storm` (Blitze); T2–T4, TT3; A12–A16, A18, A19; V4, V5, V6, V13, V16, V17.

**Stufe 3 – Mission 4 „Gewitterwacht“**
- `missions.m4`, Laterne (Modell, Funken, Lichtbogen, Selbst-Funke), Schlusswelle, Wiederholwelle, Wellenzeile, Hinweis,
  Checkpoint mit Funken; G–H freischalten.
- Harness-Regeln `lanternFirst`/`defense`/`rhythm`, Messung V7–V9, V12; Ergebnisse eintragen.
- Tests: `lantern`; T5, TT2 (M4-Teil); A20, A21, A25.

**Stufe 4 – Mission 5, Sturmträger, Epilog, Klang-Feinschliff**
- `carrier.ts` + Modell/Effekte, Phasen, Bedrohungs-Leiste, Checkpoints, Kamerafahrt; Epilog-Tafel, Kampagnenstand, Ausblick;
  Glas-Lead, Sturm-Puls, Sturmträger-Klänge, Epilog-Motiv.
- Harness `podsFirst`/`hatchFirst`/`coreFirst`/`passive`, Messung V10, V11, V15, V18; Leistungslauf Pixel 7.
- Tests: `carrier`; T6–T9, TT2 (M5-Teil), TT4; A22–A24, A26, A28–A32.

Jede Stufe endet mit grünem `npm run typecheck`, `npm test`, `npm run test:e2e`, einem spielbaren Stand und einem Preview-Deploy
für den Playtest (Stufe 1 sofort wegen des Startbildschirm-Fixes).

---

## 23. Offene Fragen an den Product Owner (Standard ist entschieden)

1. **Kampagnenende in M7** – einverstanden, dass der erste Bogen mit dem Sturmträger endet und das Spiel danach frei weiterläuft?
   Standard: ja, Epilog + freies Spiel.
2. **Ausblick „Glutriff – folgt“** nach dem Epilog sichtbar – Vorfreude oder lieber erst zeigen, wenn es kommt? Standard: sichtbar
   (wie damals „Sturmgürtel – folgt“).
3. **Gewitter nur im Kampf** (Ruhe bleibt blitzfrei) – oder sollen auch Ruhephasen gelegentlich Blitze haben? Standard: nur im
   Kampf und in angekündigten Zellen auf Fahrt.
4. **Böen versetzen auch eigene Turmschüsse** (Bemannen wird in Böen wertvoller) – oder nur Gegner-Geschosse und Gleiter?
   Standard: alle Geschosse gleich (fair, lesbar).
5. **Ladung folgt dem Vorrang** – ist die Doppelrolle der Weiche verständlich, oder wünschst du einen eigenen Schalter am Mast?
   Standard: Vorrang (kein neues Bedienelement am Handy).
6. **Laterne mit 6 Funken** und Selbst-Funke je Welle – passt die Länge (≈ 6–13 min je nach Spielweise)? Standard: 6.
7. **Endgegner-Dauer** ≈ 4–7 min (Phase 2+3) – für eine Handy-Sitzung passend? Standard: ja; Checkpoint je Phase.
8. **Rettungsschirme beim Absturz** des Sturmträgers (zeigt: niemand kommt zu Schaden) – gewünscht für Ton und Altersfreigabe?
   Standard: ja.
   **Entscheidung (Lead):** **Keine Rettungsschirme mit Personen** – das Spiel zeigt keine Menschen an Bord (Altersempfehlung ab 6,
   „Flugmaschinen ohne sichtbare Piloten“). Stattdessen lösen sich beim Absturz **Fracht-/Beuteschirme**: Kisten mit Relikt-Beute
   schweben an bunten Schirmen zur Insel (8.2, 8.3, 17). Alle übrigen Fragen: Standard angenommen.
9. **Kamerafahrt beim Auftauchen** des Sturmträgers (2 s, nicht bei „Bewegung reduzieren“) – oder keine Kamerabewegung?
   Standard: ja, kurz.
10. **Epilog-Text** (Entwurf in 9) – Ton passend, oder lieber noch kürzer (3 Zeilen)? Standard: 5 Zeilen, später mit Erzählerstimme
    ersetzbar (M6 1.2).

---

## 24. Umsetzungsnachweis Stufe 1 (Startbildschirm, Kartenblatt, Region, Böen)

**Entscheidungen des Leads:** alle offenen Fragen (23) mit dem Standard angenommen, **außer Frage 8**: keine Rettungsschirme mit
Personen, stattdessen Fracht-/Beuteschirme mit Relikt-Beute (eingetragen in 8.2, 8.3, 17, 18, 23). Betrifft Stufe 4.

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| Startbildschirm-Fix (11): `body.at-start` blendet `#hud`, `#touch`, `#toast` aus (`visibility: hidden`), entfernt beim Start; `?test` startet ohne; `state().startScreen` | `index.html`, `src/style.css`, `src/main.ts` | ✓ |
| Blätter `travel.sheets` (Wolkenmeer, Sturmgürtel ab Sieg M3), Reiter aus Segeltuch (≥ 44 × 40 px), Randknoten (1. Tipp wählt, 2. Tipp blättert; Schloss, solange das Zielblatt gesperrt ist), Sturmblatt mit Schraffur, Blitz- und Augen-Zeichen; Q/Umschalt+Tab/LB zurück, Tab/RB weiter, E bleibt „Ablegen“ | `src/ui/skyMap.ts`, `src/main.ts`, `src/style.css` | ✓ |
| Kontext „Karte“ in der Belegung, Kontexttabelle (`contextTable`, `contextDoubles`), `mapSheetStep` | `src/input/bindings.ts` | ✓ |
| Wegpunkte F/G/H mit Ankerinseln, Teilstücke E–F, F–G, E–G (Pools, Böenschneise × 1,5) und G–H (gesperrt bis Sieg M4), Regionen; Relikt F1 | `src/config/tuning.ts` | ✓ |
| Sturm-Plan aus eigenem Strom `mulberry32(seed ^ hash('storm'))`, Regeln 3.4, Rückfall-Plan; Wolkenmeer-Teil unverändert (`cloudPlan`); Ereignisart `cargo` hinten an `EVENT_KINDS` | `src/systems/voyage.ts` | ✓ |
| Sturm DOM-frei (`Storm`): Stufe je Region/Kampf/Teilstück, Böen-Zeitplan je Ort und Welle (`mulberry32(seed ^ hash(Ort) ^ Welle)`), Vorwarnung 2,5 s → Böe 3 s (Rampe 0,5 s), Beschleunigungen Gleiter/Figur/Geschosse/Bomben, Windrad-Faktor, Wind im Gürtel (Mittel 0,9) | `src/systems/storm.ts`, `src/systems/base.ts` | ✓ |
| Wirkung: Bolzen, Bomben, eigene Schüsse, Hagel (Geschwindigkeitszuwachs je Schritt), Bomber-`gustLead` 0,7, Gleiter-Querversatz + Rollimpuls 8°, Figur nur in der Luft, Windräder × millMul – überall nur bei `env > 0` (Wolkenmeer bitgleich) | `src/systems/combat.ts`, `src/systems/glider.ts`, `src/player/movement.ts`, `src/player/player.ts` | ✓ |
| Sicht 4.4: Nebel/Farbe/Sonne/Himmelslicht je Stufe mit 4 s Überblendung; Regen und Schlierenwand (12 Linien) im Windlinien-Pool (+0 Draw Calls, Helligkeit je Instanz); Randglanz der Gegner; Marker ab 120 m auch im Bild | `src/world/sky.ts`, `src/world/voyageView.ts`, `src/world/combatView.ts`, `src/main.ts` | ✓ |
| Wimpel: schwenkt mit Messingpfeil in Schubrichtung (bildbezogen), Rand pulsiert zweimal; Touch: eigener Wimpel rechts unter dem Zähler während Vorwarnung/Böe; Böen-Schicht des Winds steigt in der Vorwarnung (`audio.wind.stormGustDb`) | `src/ui/hud.ts`, `index.html`, `src/style.css`, `src/audio/audio.ts` | ✓ |
| Speicher v6: `voyage.cargoSeen`, `campaign`; Migration v5 → v6 (Sturm-Plan aus dem Seed, rekursiv in Checkpoint/Startstand); Härtung je Blatt-Teil, Wegpunkte gesperrter Blätter, Fahrten auf gesperrten Teilstücken, Kampagne | `src/systems/save.ts`, `src/systems/voyage.ts` | ✓ |
| Debug: `state().storm` (Stufe, Region, Böe, Nebel, Regen/Wand, Wimpel, Gleiter-Versatz, Figur), `setStorm`, `forceGust`, `state().map.sheet/sheets`, `mapSheet`, `mapEdgeTap`, `winMission` | `src/main.ts` | ✓ |
| Harness: `Scenario.storm`, `gustAlways` (Dauerböe), `aimGust`; `Result.storm` | `tests/sim/harness.ts` | ✓ |

**Tests:** Unit `tests/unit/storm.test.ts` (A9–A11, Zeitplan, gustLead, Wind/Windräder), `m7save.test.ts` (V14/A7, v6 rund,
Migration v5 an E/an D mit Checkpoint, 15 manipulierte Stände), `m7bindings.test.ts` (0 Doppelbelegungen je Kontext – Standard
und nach jedem Tauschen –, Karte, `mapSheetStep`). Balance `tests/sim/m7.test.ts` (V2, V3; `test.skip` in CI). E2E
`tests/e2e/m7.spec.ts` (T1 1280 × 720, T2 Tastatur, T3 Böen) und `tests/e2e/m7-touch.spec.ts` (T1, TT1 Karte, TT1 Böen bei
915 × 412, 844 × 390, 640 × 360, Pixel 7 quer und hoch). Screenshots `tests/e2e/screenshots/m7-start-*`, `m7-map-storm-*`,
`m7-map-edge-*`, `m7-gust-*`.

**Messwerte**
| # | Ergebnis |
|---|---|
| V1 | m31/m4/m5-Messungen (`npm run balance`, 10 Tests) vor (93285e5) und nach M7 Stufe 1: Ausgabe zeilengleich (311 Zeilen, nur Reihenfolge der parallelen Dateien verschieden) – **bitgleich** ✓ |
| V14/A7 | Seeds 1–1000: Regeln 3.4 in 100 %, Rückfall **0/1000**; Wolkenmeer-Teil bitgleich zum v5-Plan (FNV über alle 1000 Pläne = `75855158`, wie 93285e5) ✓ |
| A10 | Vorwarnung 150 Frames (2,5 s), Böe 3 s ± 1 Frame; Stufe 2: Gleiter 6,0, Figur am Boden 0, in der Luft 2,0 m/s²; E2E-Gleiter nach einer Böe 14,99 m/s Versatz in Schubrichtung, quer 0, nach 6 s < 1 m/s ✓ |
| A11 | Geschoss 140 m/s über 75 m: 0,85 ± 0,1 m; Bombe aus 28 m: 4,2 ± 0,4 m (Unit, gleiche Integration wie `combat.ts`) ✓ |
| A17 | Nebel nach 4 s 120/620 (Stufe 1), 90/460 (Stufe 2); Sonne 0,75/0,6 ✓ |
| V2 | Dauerböe Stärke 2, M3-Insel W3, Seeds 1–10: Automatik 72,0 % → 70,6 % (**−2,0 %**, Ziel −20 … −40 % ✗); bemannt mit Vorhalten 72,8 % → 70,1 % (−3,7 %, Ziel ≥ −10 % ✓) |
| V3 | Knappe Insel W5, Seeds 1–10: Herz-Treffer je Bombe 1,00 ohne Böe, 1,00 in Dauerböe, 1,00 mit Böen-Zeitplan (Ziel ≥ 60 % ✓); Lee/Luv **nicht messbar** – keine Bombe trifft ein Gebäude |

**Abweichungen (begründet)**
1. **Relikt E1 (Blitzfänger an der Stillen Bucht)** folgt mit dem Gebäude in Stufe 2; F1 ist da.
2. **G und H** sind in Stufe 1 Rastplätze mit Hinweis („Mission 4 „Gewitterwacht“ – folgt“, „Mission 5 – folgt“); G–H ist bis zum
   Sieg in M4 gesperrt. Ereignis `cargo` steht im Plan, wirkt aber erst mit dem Sturmgut (Stufe 2) – die Fahrt läuft dann ruhig.
3. **Karte:** `menuUp/menuDown` gehören nicht zum Kontext „Karte“ (Mausrad wäre doppelt mit viewPrev/viewNext belegt); die Karte
   wertet sie wie bisher zusätzlich aus. Randknoten tragen `data-edge` statt `data-node` (Selektoren bleiben eindeutig).
4. **Touch-Wimpel:** In der Touch-Energiezeile ist der Wimpel seit M6 ausgeblendet (Platz). Für die Böe erscheint ein eigener
   Wimpel mit Pfeil rechts unter dem Zähler (`#gust-touch`, nur während Vorwarnung und Böe, gespiegelt bei Linkshändern;
   E2E prüft, dass er nichts überlappt).
5. **Randglanz** ist ein kalt-türkiser Eigenleucht-Anteil des Feind-Materials (`storm.enemyRim`), kein Fresnel-Rand – gleiche
   Wirkung gegen den Nebel ohne neuen Shader.
6. **Neue Werte:** `storm.gust.gliderDriftTau` 1,2 s (der Gleiter-Versatz klingt nach der Böe ab, sonst triebe er endlos),
   `storm.fog[].cool`, `storm.rain.fallSpeed/length`, `storm.gust.wall*/pulses/firstMin`, `audio.wind.stormGustDb` 7.
7. **Angepasste Alt-Tests** (A30): Speicherversion 5 → `TUNING.save.version` (m3-qa QA-4, m4 T9, m5-qa QA5-4), m2 B1 (F1 an A
   verborgen), m5 T1 (Plan enthält Sturm-Teilstücke mit `cargo`; das F-Schloss sitzt am Randknoten).

**Offene Punkte**
1. **V2 verfehlt:** Die Automatik verliert in Dauerböe nur ≈ 2 % Trefferquote. Grund: Trefferradius der Gegner
   (`radius · hitRadiusFactor`) ist groß gegen den Versatz (0,85 m auf 75 m; die meisten Schüsse fallen auf kürzere Entfernung).
   Die Stellschraube 14.1 (`gustAccel` ± 1) reicht dafür nicht; „Bemannen lohnt in Böen“ trägt so nicht. Vorschlag für den
   Designer: `gust.projectileMul` (heute 1) für Geschosse anheben oder V2 als „spürbar, nicht entscheidend“ umformulieren.
2. **V3 Lee/Luv** ist mit den vorhandenen Szenarien nicht messbar (alle Bomben treffen den Herzstein). Braucht ein Szenario mit
   Gebäuden in Bombenreichweite des Herzsteins oder einen Abwurf-Streuwert – Messung mit Stufe 2/3 nachholen.
3. Infofeld nennt schon „Wetterleuchten“/„Gewitterzelle“, Blitze kommen erst in Stufe 2.
4. Playtest A32 (Böen fühlen sich fair an, Pixel 7) steht aus.

---

## 25. Umsetzungsnachweis Stufe 2 (Blitze, Blitzfänger, Sturmgut)

**Entscheidungen des Leads zu den offenen Punkten aus Stufe 1:** (1) V2: Automatik-Türme verlieren in Böen 20–40 %, bemannt mit
Vorhalten ≤ 10 % – umgesetzt über `storm.gust.turretShotMul` **7** (nur eigene Turmgeschosse; Feindbolzen/Bomben unverändert).
(2) Pixel 7 hoch: „Räuber besiegt:“ überlappte den Gürtel – behoben, E2E-Überlappungsprüfung. (3) Startbildschirm hoch: Rand und
Zentrierung. (4) Kartentexte folgen dem Verhalten. (5) m6-sound T7/Z1: Median aus drei Durchgängen, Grenze 0,97 bleibt.
(6) **V3 Lee/Luv → Stufe 3** (Sockel liegen 14 m vom Herz, Bomber zielen aufs Herz, Böen-Drift ≤ 4–5 m, Bomben-Abfall 4 m – Bomben
erreichen die Gebäude kaum; braucht die Bomber-Ziele aus M4).

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| Blitze 4.3: nur Stufe ≥ 2 im Kampf oder in Gewitterzellen auf Fahrt (Zellen-Abstand `strike.cellEvery` 8–12 s), eigener Zufallsstrom, Abstand Beginn-zu-Beginn, nie zwei Blitzmale zugleich; erster Blitz erst nach Fund von E1 bzw. erstem Sturmgut; Ziel: Boden 25 % (≥ 4 m von Figur, Herz, Sockeln), sonst Gebäude nach Höhe; Herzstein nie Ziel; Blitzmal 2 s am Endziel; 60 × Wellenhärte, Kuppeln dämpfen normal; Schubs 1,5 m < 2,5 m ohne Schaden; E–F: erste 2 Zellen-Blitze auf Boden, Zellen-Schaden × `cellDamageMul` | `src/systems/storm.ts`, `src/systems/combat.ts`, `src/systems/base.ts`, `src/systems/mission.ts`, `src/player/player.ts` | ✓ |
| Blitzfänger 5 (`lightningRod`): Kristall 35 E / 8 s / 200 HP, Radius 18 m, 1 Ladung; Glut HP × 1,5, Radius × 1,3, 2 Ladungen; Collider r 0,6 h 9; fängt Gebäude-Blitze im Radius (nächster Mast), kein Eigenschaden, Überlauf +10 E; Ausschüttung nach Vorrang (0,5 s nach dem Wechsel): Abwehr → Kettenblitz 150 / ≤ 3 Sprünge ≤ 15 m × 0,7 (≤ 45 m), Schild → Funkenkuppel 8 s (Dämpfung 0,9, kein Pylon-Zug, keine Ermüdung, nur mit Gegner), Wartung/außer Kampf → +30 E; HUD „⚡n“ am aktiven Kreis, Weichen-Zeile „Ladung → …“; Relikt E1 (Stille Bucht), Ladungen im Spielstand | `src/systems/*`, `src/ui/hud.ts`, `src/world/buildingModels.ts`, `src/world/baseView.ts`, `src/systems/save.ts` | ✓ |
| Sturmgut 6: Ereignis ohne Beidrehen („Sturmgut voraus – 3 Bündel“), 3 Bündel 260 m voraus, seitlich 40–80 m abwechselnd, Höhe −5 … +25 m, Abstand 60 m, weltfest, verweht 260 m hinter der Insel; Böen-Versatz 8 m weich (1,5 s); Lichtsäule bis 220 m nebelfrei; Fanghaken (r 3,5, ≤ 2), Abliefern bei der Landung (Gürtel → Truhe → Steg); erstes Sturmgut = Kristall-Blitzfänger + 2 aus dem Pool; Speicher `{kind:'cargo', taken, hooked, gone}`; Händler im Gürtel `buyPoolStorm` (mit Glut-Blitzfänger) | `src/systems/travelEvents.ts`, `src/systems/voyage.ts`, `src/world/eventView.ts`, `src/main.ts` | ✓ |
| Darstellung: Blitzmal (Zickzack-Ring + Vorleuchten, nebelfrei), Strahl und Kettenblitz als Segment-InstancedMesh (Pool 96), Brandflecken (Pool 6), Funkenkuppel-Schimmer, Mast-Glaskugel (Ladung), Funken an der Spitze – alles über das Effekt-Budget × Effektdichte, ohne Zuweisung je Bild | `src/world/stormView.ts`, `src/world/baseView.ts` | ✓ |
| Licht 4.5: Einschlag +35 % 120 ms, Wetterleuchten +15 % 200 ms alle 6–20 s (Stufe ≥ 1), Begrenzer ≤ 3 Aufhellungen je echte Sekunde, „Blitze dämpfen“ +12 % / +5 %; Erschütterung nicht bei „Bewegung reduzieren“; Vibration `strikeNear` | `src/world/sky.ts`, `src/systems/storm.ts` (`FlashLimiter`), `src/main.ts` | ✓ |
| Klang: Einschlag, Fänger-Ladung, Kettenblitz, Funkenkuppel gebacken (+3,0 s); Donner (Verzögerung Abstand/340, nah sofort) und Blitzmal-Knistern live; fernes Grollen zum Wetterleuchten | `src/audio/bake.ts`, `src/audio/audio.ts` | ✓ |
| Texte: Herzstein-Infofeld im Gürtel „leitet Blitze in den Fels“, einmaliger Toast beim ersten Blitzmal; Karte: Sturmfront „Böen, Wetterleuchten, kurze Gewitterzelle“, Infozeile „Gewitterzelle bei x–y m – Blitze treffen Gebäude (halber Schaden)“ bzw. „– noch ohne Blitze“ vor dem Fund | `src/systems/buildingMenu.ts`, `src/config/tuning.ts`, `src/main.ts` | ✓ |
| Debug: `state().storm.strike`, `state().storm.flashes`, `state().rods`, `state().cargo`; `forceStrike(ziel?)`, `setCharges`, `spawnCargo`, `hookCargo` | `src/main.ts` | ✓ |

**Tests:** Unit `tests/unit/rod.test.ts` (14: Zielwahl, Umlenken, Ladung/Überlauf, Vorrang-Ausschüttung, Kettenblitz, Funkenkuppel,
Zellen, Zeitplan, Lichtbegrenzer), `tests/unit/cargo.test.ts` (8: Lage, Inhalt, Verwehen, Böen-Versatz, Haken, kein Beidrehen,
Speichern/Laden inkl. manipulierter Stände, Händler-Pool). `npm test`: **39 Dateien, 500 Tests** grün. Balance
`tests/sim/m7.test.ts` um V4, V5, V13, V16, V17 erweitert. E2E `tests/e2e/m7-s2.spec.ts` (10 Tests: T2 Blitze/Fänger, T4 Sturmgut,
Zähler-Überlappung – Desktop 1280 × 720, Pixel 7 quer, 640 × 360, Pixel 7 hoch); Startbildschirm-Test prüft Rand und Zentrierung.
Volllauf `npm run test:e2e`: **330 bestanden, 5 übersprungen** (CI-Schalter), 0 fehlgeschlagen. Screenshots
`tests/e2e/screenshots/m7-s2-blitzmal-*`, `m7-s2-einschlag-*`, `m7-s2-ladung-*`, `m7-s2-sturmgut-*`, `m7-s2-zaehler-*`,
`m7-start-pixel7-hoch.png`.

**Messwerte**
| # | Ergebnis |
|---|---|
| V1 | m31/m4/m5-Messungen (10 Tests) Stand Stufe 1 (890edf0) gegen Stufe 2: Ausgabe zeilengleich (201 Zeilen) – **bitgleich** ✓ |
| V2 | `turretShotMul` 7, Dauerböe 2, M3-Insel W3, Seeds 1–10: Automatik 72,0 % → 52,4 % (**−27,3 %** ✓); bemannt mit Vorhalten 72,8 % → 67,1 % (**−7,8 %** ✓); bemannt ohne Vorhalten −31,5 %. Sweep: Mul 2/3/4/5/6/7/8 → Automatik −1,6/−5,9/−9,8/−16,9/−21,9/−27,3/−32,4 % |
| V3 | Herz je Bombe 96,3 % des Werts ohne Böe ✓; Lee/Luv jetzt messbar, × 0,31 (10/32) ✗ – nach Stufe 3 verschoben (Lead) |
| V4 | Zelle F–G „Fahrt“, M3-Insel ohne Mast, Kuppeln aus: Gebäudeschaden Ø **132 HP** (60–240), 0 zerstört, Herz unverändert ✓ |
| V5 | 1000 Gebäude-Blitze: M4-Insel (1 Kristall-Mast Sockel 2) **47,8 %** ✓; „Zwei Masten“ (2 Glut + 5 Kristall) **100 %** ✓; Lagen zum Vergleich: Sockel 4 51,5 %, Sockel 7 44,9 %, 2 Kristall 4 + 7 83,7 % |
| V13 | Gleiter-Bot: Treiben 3/3 in 10/10 ✓, Fahrt 3/3 in 10/10 ✓, Volle Fahrt 2/3 in 10/10 ✓ |
| V16 | Seeds 1–100, alle Teilstücke bis H: min 11, Ø 12,1 Arten; ≥ 11 in 100/100, > 8 in 100/100 ✓ |
| V17 | gedrängte Folge (Blitz alle 0,2–1 s + Wetterleuchten, 60 s): höchstens 3 je 1-s-Fenster ✓; „Blitze dämpfen“ +12 % / +5 % ✓ |
| T7/Z1 | Ton an/aus, drei Durchgänge: Verhältnisse 0,968 / 0,977 / 1,014, Median **0,977** ≥ 0,97 ✓ |

**Abweichungen (begründet)**
1. **Donner und Blitzmal-Knistern live** statt gebacken (Abstand-abhängiger Filter, je Einschlag andere Länge); gebacken sind
   Einschlag, Fänger, Kettenblitz, Funkenkuppel. Back-Budget `audio.bake.maxSeconds` 24 → **27 s** (+3,0 s).
2. **Kein Dauer-Summen** des Blitzfängers; die Ladung hört man beim Fang (tiefes Summen im Fänger-Klang) und sieht sie an der Kugel.
3. **Boden-Einschläge werden nicht umgelenkt**, nur Gebäude-Blitze (der Fangradius schützt Gebäude, nicht Wiese).
4. **Zellen-Abstand** eigener Wert `storm.strike.cellEvery` 8–12 s (vorher wie Stufe 2: V4 lag bei Ø 108 HP).
5. **Außerhalb des Kampfs** geht eine gefangene Ladung sofort als +30 E in den Speicher (wie Vorrang Wartung); bei vollem
   Speicher verfällt der Rest wie beim Überlauf.
6. **Zähler Pixel 7 hoch** sitzt jetzt unter dem Gürtel (`--belt-top-portrait` + 56 px), FPS-Anzeige darunter.
7. **Weichen-Zeile** der Ladung hat eine eigene Klasse `.pspark` (zuerst `.pdrive` – brach Selektoren der M5-Tests).
8. **Angepasste Alt-Tests:** m2 B1 (E1 an A verborgen), m6-sound T7/Z1 (Median aus drei Durchgängen).
9. Sturmträger × 2 (Kettenblitz), Laternen-Funke (M4) und V6/V7–V12 folgen mit Mission 4/5 (Stufe 3).

**Offene Punkte**
1. **V3 Lee/Luv** (× 0,31, Ziel ≥ 1,5) – Stufe 3, sobald Bomber in M4 Gebäude anfliegen.
2. Lage-Abhängigkeit V5: zwei Kristall-Masten auf 4 + 7 fangen 83,7 % (knapp unter 85 %); die Spec-Aufstellung (2 Glut + 5) 100 %.
3. Blitzmal und Strahl sind auf dem hellen Ankerplatz (Stufe 1) gut sichtbar, die Himmels-Aufhellung dort kaum – im Kampf
   (Stufe 2, dunkler) wirkt sie stärker; Playtest A32/A33 (Fairness, Lichtempfindlichkeit, Pixel 7) steht aus.
4. Leistung V18 (Sturmträger + 20 Gegner) erst mit Stufe 3 messbar.


## 26. Umsetzungsnachweis Stufe 3 (Gewitterwacht, Funkenflug, Fang bis zur Kante, Lesbarkeit der Blitze)

**Aufträge des Leads aus Stufe 2:** (1) Mission 4 „Gewitterwacht“ vollständig, (2) Balance M4 (V6–V9, V12), (3) V3 Lee/Luv ≥ 1,5,
(4) V5 robust für sinnvolle Zwei-Mast-Aufstellungen, (5) Kettenblitz-Bonus gegen den Sturmträger vorbereiten, (6) Lesbarkeit der
Blitze (Kontrastkante, kurz dunklerer Himmel, Leuchtring) unter V17; Blitzfänger an der Form erkennbar.

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| Mission 4 (7): Laterne 6 Funken; Ladung bei Vorrang Wartung ⇒ Funke (auch in der Ruhe, solange die Laterne Funken nimmt), sonst Vorrang wie bisher; Selbst-Funke am Ende jeder Welle (nicht der Schlusswelle); voll ⇒ laufende Welle zu Ende, `finalDelay` 20 s Ruhe, Schlusswelle (Stufe 3, 24 Räuber, 135° aus 160 m); voll in der Ruhe ⇒ Schlusswelle nach dieser Ruhe; W6+ = W5 mit Härte + `repeatHpStep`; Sieg „Das Licht hält“, G–H frei | `src/systems/mission.ts` (`lanternWaves`, `addSpark`, `sparkSink`), `src/systems/combat.ts` (`stepRods`), `src/systems/base.ts` (Stufe 3 in der Schlusswelle) | ✓ |
| Speicher 13.4: `mission.lantern {sparks, auto, finalDue, final}` rund; Härtung: Funken ganzzahlig 0…6, Selbst-Funken ≤ Funken, `final` nur im Checkpoint einer Vorwarnung, `finalDue` nur bei voller Laterne; Mission 4 ohne gewonnene Mission 3 ⇒ Rückfall „Mission 3 gewonnen“; Checkpoint (Welle wiederholen) mit Funkenstand; Speichern bei jedem Funken | `src/systems/save.ts`, `src/main.ts` | ✓ |
| HUD/Texte: Wellenzeile „Gewitterwacht · Laterne 3/6 · Welle 3 in 0:40“ (Touch „Laterne 3/6 · W3 0:40“), „Schlusswelle“ statt Wellenzahl (kein „/7“); Hinweis-Toast beim Beginn (5 s); „Das Gewitter streift die Laterne“; „Die Laterne brennt – die Räuber kommen, um sie zu löschen!“; „Schlusswelle überstanden“; Weichen-Zeile „Ladung → Laterne“; Karte G: „Gewitterwacht · Laterne braucht 6 Funken · Ankunft beginnt die Ruhe (2:30)“ | `src/main.ts` | ✓ |
| Sturmlaterne (7.2/7.5): sechseckiger Turm aus 6 Glaskammern in Holzgerüst mit Kupferhaube, 7 m, am Rand der Ankerinsel G zur Heimatinsel (`edgeInset` 2,5 m, Bäume halten Abstand); Kammern leuchten nacheinander (kurzes Aufglühen), Hof bei voller Laterne; Lichtbogen Mast → Laterne 0,4 s; Glockenton n von 6 aus dem Heimkehr-Motiv; nach dem Sieg Lichtsäule 160 m (nebelfrei) | `src/world/lanternView.ts`, `src/world/stormView.ts` (`chain(…, time)`), `src/audio/audio.ts` (`lanternBell`) | ✓ |
| V3 Ursache und Mechanik „Funkenflug“ (Kap. 15.2 V3): siehe Abweichungen | `src/systems/combat.ts` (`throwEmbers`, `stepEmbers`, `DamageSource`), `tests/sim/harness.ts` | ✓ |
| V5 Fang bis zur Gebäudekante (`storm.strike.rodEdge`), Radius 18 → **19 m** | `src/systems/storm.ts` (`redirectToRod(…, reach)`), `src/systems/combat.ts`, `src/config/tuning.ts` | ✓ |
| Kettenblitz-Bonus vorbereitet: `Enemy.carrierPart` (`podL`/`podR`/`hatch`/`core`, sonst `null`), `chainHitDamage` = Kettenblitz-Schaden × `chain.carrierMul` 2 auf Teile des Sturmträgers; Kettenblitz nutzt ihn schon (heute immer × 1) – Stufe 4 setzt nur noch `carrierPart` an den Teilen | `src/systems/enemies.ts`, `src/systems/storm.ts`, `src/systems/combat.ts` | ✓ |
| Wellen: `WaveDef.strikeMul` – Blitzschaden der Welle getrennt von der Gegner-Härte (fehlt = `hpMul`; Missionen 1–3 unverändert) | `src/config/tuning.ts`, `src/systems/mission.ts` | ✓ |
| Lesbarkeit der Blitze: dunkle Kontrastkante (eigenes InstancedMesh, Breite × 2,6, Deckkraft 0,55) hinter Strahl, Kettenblitz und Lichtbogen; dunkle Unterlage unter dem Blitzmal und dunkler Schaft um das Vorleuchten; Himmel dunkelt 0,6 s vor dem Einschlag um bis zu 28 % ab (keine Aufhellung ⇒ V17 unberührt; „Blitze dämpfen“ halbiert); Leuchtring am Einschlagort (4,5 m, 0,6 s; gedämpft halb so hell) | `src/world/stormView.ts`, `src/world/sky.ts` (`setGloom`), `storm.strike.read` | ✓ |
| Blitzfänger an der Form: Zickzack-Fahne aus Kupferblech (Akzentfarbe der Variante) seitlich am oberen Mast, Mast kräftiger (r 0,1) – Umriss eindeutig, auch von fern; kein Detailmodell (M8) | `src/world/buildingModels.ts` | ✓ |
| Funkenflug-Darstellung: Glutstücke (Pool 36) fliegen auf flachem Bogen nach Lee, Funken bei der Landung | `src/world/stormView.ts` (`ember`), `src/main.ts` | ✓ |
| Debug: `state().mission.lantern {sparks, auto, finalDue, final, need, open}`, `state().lantern {x, y, z, visible}`, `state().storm.gloom`; `setLantern(n)` | `src/main.ts` | ✓ |
| Harness 15.1: `Scenario.lantern` (`lanternFirst`/`defense`/`rhythm` wie 15.1; `RHYTHM_CHARGE` 50 %/60 %), Ergebnis `lantern {sparks, auto, rodSparks, wavesBeforeFinal, time, won, finalReached}`, `rod {strikes, caught, chains, chainKills, domes, energy, buildingDmg, destroyed}`; Schadensquelle je Treffer (`bomb`/`bolt`/`strike`/`ember`) – Lee/Luv zählt nur Bomben und Funkenflug | `tests/sim/harness.ts`, `tests/sim/m7scenarios.ts`, `tests/sim/m7m4.test.ts` | ✓ |

**Tests:** Unit `tests/unit/lantern.test.ts` (9: Beginn/Wellenliste, Selbst-Funken bis zur Schlusswelle mit Stufe 3 und Sieg,
Funke aus Ladung bei Wartung, volle Laterne, voll in der Ruhe, Speicher/Härtung/Checkpoint, 13.4-Rückfall, Funkenflug,
Kettenblitz-Bonus), `tests/unit/m7balance.test.ts` (V7-Auszug, Seeds 1–3), `rod.test.ts` um die Kantenregel erweitert.
`npm test`: **41 Dateien, 510 Tests** grün. Balance: `tests/sim/m7.test.ts` (V3 neu gemessen, V5 mit Robustheitstabelle),
`tests/sim/m7m4.test.ts` (V6–V9, V12; `DIAG=rule[,none|two]` druckt Wellen je Seed). E2E `tests/e2e/m7-s3.spec.ts` (4 Tests: T5
Desktop 1280 × 720; TT2 Pixel 7 quer, 640 × 360, Pixel 7 hoch – Funke aus Ladung, Wellenzeile ohne Überlappung, volle Laterne,
Schlusswelle Stufe 3, Abdunkeln vor dem Einschlag, Niederlage ⇒ Welle wiederholen mit Funken, Sieg, Lichtsäule). Volllauf
`npm run test:e2e`: **334 bestanden, 5 übersprungen** (CI-Schalter), 0 fehlgeschlagen (m31 E15/E17 lief im Volllauf wegen eines
parallel gestarteten `npm test` in die Zeitgrenze und bestand einzeln wiederholt). `npm run balance`: 6 Dateien, 20 Tests grün
(1 Diagnose übersprungen). Screenshots
`tests/e2e/screenshots/m7-s3-{funke,ruhe,blitzmal,einschlag,niederlage,sieg,lichtsaeule}-{1280x720,pixel7-quer,640x360,pixel7-hoch}.png`.

**Messwerte** (Seeds 1–10)
| # | Ergebnis |
|---|---|
| V1 | m31/m4/m5-Messungen (`tests/sim/m31.test.ts`, `m4.test.ts`, `m5.test.ts`) Stand Stufe 2 (c1a4e35) gegen Stufe 3: Ausgabe zeilengleich (108 Zeilen) – **bitgleich** ✓ |
| V3 | Knappe Insel W5: Herz-Treffer je Bombe 1,000 ohne Böe, 0,963 in Dauerböe 2 (**96,3 %** ✓); Streutreffer an Gebäuden (Bombe + Funkenflug) **Lee 35 / Luv 0** in Dauerböe 2 ✓, Böen-Zeitplan Stufe 2 Lee 3 / Luv 0 ✓, ohne Böe 0 / 0 |
| V4 | unverändert Ø **132 HP**, 0 zerstört ✓ (Gewitterzellen nutzen `cellEvery`, nicht `strikeEvery`) |
| V5 | Festung, 1000 Gebäude-Blitze: M4-Insel (Kristall Sockel 2) **56,5 %** ✓; Zwei Masten (2 Glut + 5 Kristall) 100 % ✓; Kristall 4 + 7 **100 %** (vorher 83,7 %) ✓; **alle 10 Paare ≥ 130°: ≥ 85 %, schwächstes 4 + 6 (135°) 91,8 %** ✓. Einzelmast je Sockel 0–7: 55,5 / 75,4 / 56,5 / 64,3 / 59,2 / 72,1 / 58,6 / 61,7 % |
| V6 | Zwei Masten (Glut-Mast statt Kristall-Generator) gegen M4-Insel, `rhythm`: Siege 9 vs 10 (−1), Herz 12,8 % vs 75,8 % ✓ (nicht dominant – der fehlende Generator kostet mehr, als der zweite Mast bringt) |
| V7 | `rhythm`: Sieg **10/10** ✓, Herz am Ende Ø **75,8 %** (Ziel 45–75 %, ✗ um 0,8 Pp), Wellen bis Schluss **3** ✓, Dauer Ø **10,7 min** (Ziel 7–10, ✗) |
| V8 | `defense`: Sieg 10/10 ✓, Wellen 6 ✓, Herz 80,8 % (nicht ≤ rhythm − 10 Pp, ✗); ohne Mast: Sieg **4/10** (Ziel ≥ 6, ✗) |
| V9 | `lanternFirst`: Sieg 10/10 (Ziel 5–8, ✗), Wellen 2, Dauer Ø 8,2 min (Ziel ≤ 6,5, ✗) |
| V12 | `rhythm` mit Zeitlupen-Bot: Anteil je Welle Ø 11,5 %, max **14,6 %** ✓ |
| V17 | unverändert ≤ 3 Aufhellungen je 1-s-Fenster ✓, „Blitze dämpfen“ +12 % / +5 % ✓ (das Abdunkeln ist keine Aufhellung) |

**Gewählte Werte (Kap. 14, nach Messung):** `lightningRod.radius` 19 (Kante); `storm.levels[2].strikeEvery` 12–18 s (Stellschraube
14.1 ± 2 s); M4 W1–W5 `hpMul` 1,43 / 1,43 / 1,49 / 1,54 / 1,6 (Spec × 1,1), `strikeMul` = Spec-Härte 1,3 … 1,45; W6+ 1,65 /
Blitz 1,5; Schlusswelle `hpMul` **3,2**, `strikeMul` **0,6**; `storm.gust.embers` { count 3, spreadDeg 30, dist 6–13 m, flight
0,9 s, radius 2 m, damage 14, minEnv 0,3 }.

**Abweichungen und Gegenvorschläge (Lead entscheidet)**
1. **V3 – Ursache:** Die Stufe-2-Messung „× 0,31“ zählte Blitzeinschläge (60 × Härte > Bolzen-Schwelle) als Bombentreffer. Echte
   Bomben trafen nie ein Gebäude: Sockel liegen 14 m vom Herz, Bomber zielen im `dropWindow` 3 m aufs Herz, Böen-Drift ≤ 4 m,
   Splitter ≤ 4 m. Nach der Korrektur stand 0 / 0 – keine Parameter-Schraube (Drift, Splitter) erreicht die Sockel, ohne V3-Herz
   (≥ 60 %) zu brechen. **Neue Mechanik „Funkenflug“:** Platzt eine Bombe am Boden, während eine Böe weht (Hüllkurve ≥ 0,3), trägt
   der Sturm 3 Glutstücke fächerförmig (± 30°) 6–13 m × Hüllkurve nach Lee; jedes trifft Gebäude im Umkreis von 2 m um die
   Collider-Kante mit 14 × Gegner-Schaden (Kuppeln dämpfen). Deterministisch aus der Bomben-Nummer (kein Zufallszug ⇒ V1
   bitgleich). Lehre: Lee-Seite schützen bzw. Lee-Gebäude in Böen reparieren.
2. **V5:** Mittelpunkt-Regel mit 18 m: Paare 1 + 2 und 2 + 5 fielen auf 75–83 %. Kantenregel + 19 m macht alle Paare ≥ 130°
   robust (≥ 91,8 %). Folge: Einzelmast auf Sockel 1 (75 %) und 5 (72 %) liegt über 65 % – der Spec-Fall (Sockel 2) bleibt 56,5 %.
   Vorschlag: Ziel „1 Mast 45–65 %“ auf „45–75 % je Sockel“ anpassen oder den Radius je Sockel nicht weiter stellen.
3. **M4-Insel (15.1):** „Sockel 2 statt Kristall-Windrad“ ist in der M3-Insel (STANDARD) widersprüchlich – dort steht das
   Kristall-Windrad auf Sockel 6, Sockel 2 trägt den Turm. Umgesetzt: Kristall-Mast **auf Sockel 6** (statt Windrad); Zwei Masten:
   zusätzlich Glut-Mast **auf Sockel 4** (statt Kristall-Generator). V5 misst weiter auf der Festung mit Sockel 2 (wie Stufe 2).
4. **V7–V9 – strukturelle Grenze der M4-Insel:** Die M3-Insel mit allen M3-Kniffen und vollem Speicher verliert in W1–W5 ≤ 10 %
   Herz je Welle und repariert in der Ruhe vollständig; damit entscheidet **nur die Schlusswelle** über „Herz am Ende“, und die
   Ladungs-Regeln unterscheiden sich kaum (die Laterne ist in 2–3 Wellen voll, `rhythm` lädt fast so oft wie `lanternFirst`, weil
   die Bedingungen „Speicher > 50 %, Herz > 60 %, keine Bombe“ in W1–W3 fast immer gelten). Ein Ladungs-Verzicht im Kampf kostet nur
   die Kettenblitze/Funkenkuppel weniger Sekunden (Vorrang wechselt nach 0,5 s zurück). Gemessen (Auszug aus 60 Läufen je Regel):
   Gegner-Härte × 1,0 … 1,5 und Schlusswelle 1,4 … 3,4 bewegen alle Regeln gemeinsam; „ohne Mast“ verliert vor allem an Blitzen der
   Schlusswelle (daher `strikeMul`) und an 6 Wellen Blitzschaden ohne Fänger (Ø 1230 HP, 9 zerstört). **Dauer:** Ruhe 150 s +
   75 s je Welle + 20 s vor dem Schluss = 5,3 min Ruhe bei 3 Wellen – „≤ 6,5 min“ (V9) und „7–10 min“ (V7) sind mit den
   Ruhezeiten aus 7.3 nicht erreichbar (Spec-Rechnung 7.4 ließ die Ruhe weg).
   **Gegenvorschläge:** (a) Funke kostet Abwehr spürbar: Wartung im Kampf hält den Vorrang `funkenHold` s (z. B. 6 s) fest, bevor
   er zurückgestellt werden kann – dann wird `lanternFirst` ein Wagnis; (b) die Schlusswelle wächst mit der Zahl der überstandenen
   Wellen (wer lange wartet, trifft auf mehr Bomber) – dann zahlt `defense` mit Herz; (c) Ruhe in M4 `calmBetween` 45 s und
   `calmFirst` 90 s, oder V7/V9-Dauer auf 9–12 bzw. ≤ 8,5 min; (d) „ohne Mast“ zählt als Sackgassen-Schutz schon mit 4/10, oder
   der Blitzschaden in M4 ohne Mast sinkt (`cellDamageMul`-ähnlich für Missionen). Stand jetzt: (V7) Sieg 10/10, 3 Wellen, Herz
   75,8 %; Regression `m7balance` sichert Sieg, 3–5 Wellen und Herz 60–90 %.
5. **Wellen-Feld `strikeMul`** neu (14): Blitze nicht mit der Gegner-Härte der Schlusswelle (3,2) skalieren, sonst zerstören sie
   eine Insel ohne Mast in Sekunden.

**Abgleich mit dem Original (Ergänzung zu 17)**
| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Glut/Brand breitet sich mit dem Wind aus | Genre-üblich (Brand mit Windrichtung in Aufbau-/Strategiespielen); beim Vorbild **unbekannt** | Wind trägt Schaden auf die windabgewandte Seite | eigene Form: nur in Böen, kurzer Flug weniger Glutstücke, kein dauerhafter Brand – lesbar, kein Flächenschaden; Lehre „Lee schützen“ passt zu den Böen aus Stufe 1 |
| Fangbereich eines Blitzableiters | Genre-üblich (Schutzradius); Vorbild **unbekannt** | Radius um den Mast | gemessen bis zur Gebäudekante statt zur Mitte – große Gebäude knapp außerhalb gelten als geschützt, wie Spieler es erwarten |
| Leuchtfeuer/Signal füllen und verteidigen | allgemeines Muster (Ziel aufladen, Schlusswelle); Vorbild **unbekannt** | Fortschritt durch Füllen, dann letzte Welle | Füllen über dieselbe Ressource wie Schutz (Ladung ↔ Vorrang), siehe 7.1 |
| Blitz-Ankündigung | Genre-üblich (Bodenmarker vor dem Einschlag) | Marker am Ziel vor dem Einschlag | eigene Lesbarkeit: dunkle Kontrastkanten, kurzes Abdunkeln statt zusätzlicher Aufhellung (Lichtsicherheit V17) |

**Offene Punkte:** V7 (Herz +0,8 Pp, Dauer), V8 (Herzabstand defense, ohne Mast 4/10), V9 – Entscheidung zu Gegenvorschlag 4;
V5-Einzelmast-Grenze (Abweichung 2); Lantern-Modell und Lichtsäule sind Blockformen (Detailmodelle M8); Playtest Pixel 7 für die
Lesbarkeit (Abdunkeln 28 % – ggf. stärker/schwächer).

### 26.1 Nachtrag: Lead-Entscheidungen zu Kap. 26 und Umsetzung

**Entscheidungen des Leads**
1. **V7–V9:** Gegenvorschlag 4 angenommen – (a) Ladungsbindung, (b) Schlusswelle wächst mit den überstandenen Wellen, (c) kürzere
   Ruhe in M4 (Zeitziele bleiben), (d) gedeckelte Herz-Reparatur nur, falls (a)–(c) nicht reichen.
2. **V8 ohne Mast:** 4/10 ist zu hart – eigener Faktor für Blitzschaden auf Gebäude in M4 ohne Mast, Ziel ≥ 6/10; mit Mast klar besser.
3. **V5:** Einzelmast 75 % (Sockel 1) bzw. 72 % (Sockel 5) über 65 % ist akzeptiert – **ein guter Standort wird belohnt**. Die
   Spec-Lage (Sockel 2, 56,5 %) bleibt im Zielband; V5 in 15.2 entsprechend ergänzt.
4. **7.5 Laterne von F aus sichtbar:** jetzt umsetzen (im Budget).
5. **HUD-Warnzeilen:** mehr Kontrast vor weißen Wolken, einheitlich, im HUD-Stil.

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| (a) **Ladungsbindung** `missions.m4.chargeBind` **12 s**: gibt ein Mast im Kampf (Vorwarnung/Angriff) bei Vorrang Wartung einen Funken in die Laterne, sitzt der Vorrang 12 s auf Wartung fest (jeder weitere Funke erneuert sie). Umschalten (Taste, Gamepad, Antippen, Weiterschalten) wird abgewiesen: Abweis-Klang und Toast „Ladungsbindung – Wartung hält noch n s“; beim ersten Funken einer Bindung Toast „Ladung gebunden – Vorrang Wartung für 12 s“. In der Ruhe bindet nichts; Kampfende und Laden eines Stands lösen die Bindung (nicht gespeichert). | `src/systems/base.ts` (`chargeBind`, `setPriority`), `src/systems/combat.ts` (`stepRods`), `src/main.ts`, `src/systems/save.ts` | ✓ |
| (b) **Schlusswelle wächst** `missions.m4.finalGrow` { from 4, bomberPer 1, hpPer 0, energyPer 10, max 6 }: ab der 5. überstandenen Welle wird je Welle ein Schwärmer zum Bomber (reihum über die Gruppen, weiter genau 24 Räuber) und die Belohnung steigt um 10 E je Stufe. Gecacht je Stufe (`lanternFinal`). | `src/systems/mission.ts` | ✓ |
| (c) **Ruhe M4** `calmFirst` 150 → **75 s**, `calmBetween` 75 → **35 s**, `finalDelay` 20 → **12 s** (kurze Atempause vor der Schlusswelle – wer im Kampf voll macht, geht mit unreparierter Insel hinein). | `src/config/tuning.ts` | ✓ |
| Wellen: **W2 8 S + 4 B** (statt 2 B) – die Welle, in der `lanternFirst` füllt; Ladungsbindung kostet hier spürbar. **Schlusswelle Grundbesetzung** 3 S + 6 B (160 m, 135°) · 3 S + 6 B (315°) · 4 S + 2 B (45°) = 10 S + 14 B, Härte 3,2 → **3,0**, Blitz 0,6. | `src/config/tuning.ts` | ✓ |
| (d) gedeckelte Herz-Reparatur: **nicht nötig** (a–c erreichen V7–V9), nicht umgesetzt. Probelauf (Reparatur je Ruhe ≤ 0/100/200 HP) änderte `lanternFirst` um ≤ 2 Pp. | – | – |
| V8: **`missions.m4.noRodStrikeMul` 0,75** – Mission 4, im Kampf, kein fertiger Blitzfänger ⇒ Blitzschaden auf Gebäude × 0,75 (Herz unberührt; mit Mast unverändert; nicht Hinterhalt). | `src/systems/base.ts` (`stepStorm`) | ✓ |
| 7.5 **Fernlicht**: nach dem Sieg steht eine nebelfreie, additive Lichtsäule (1 Mesh, 1 Draw Call, Radius 14 m, 360 m hoch, Fuß −60 m) am Himmel in Kursrichtung F → G, Abstand = Weg bis G (mind. 260 m) – am Funkenriff F und auf der Fahrt F–G (in beide Richtungen); aus, sobald die Ankerinsel G selbst zu sehen ist (dort die echte Säule). `missions.m4.lantern.far`. Debug `state().lanternFar {visible, x, z}`. | `src/world/lanternView.ts` (`LanternFarBeam`), `src/main.ts` | ✓ |
| **HUD-Warnzeilen** einheitlich (`#wave-line.warn`, `#prio .peta`, `#prio .pl.warn/.throttled`): dunkle Kontur (vier Richtungen + Schein) und Lederplatte im HUD-Ton (#2b1d12, Wellenzeile als ausgeblendetes Band, „drosselt in“ als Plakette); Puls über die Farbe statt über die Deckkraft (Text immer voll deckend). Geprüft per Screenshot vor Himmel und vor reinem Weiß (ungünstigster Fall). | `src/style.css` | ✓ |
| Harness: `rhythm` lädt im Kampf zusätzlich nur, wenn kein Bomber ≤ 120 m vom Herz ist („Welle beherrscht“, `RHYTHM_CHARGE.bomberRange`); die Ladungsbindung gilt auch für den Bot (abgewiesenes Umschalten zählt nicht als Wechsel). | `tests/sim/harness.ts` | ✓ |

**Messwerte** (Seeds 1–10, `npm run balance`)
| # | vorher (Kap. 26) | jetzt |
|---|---|---|
| V1 | bitgleich | m31/m4/m5-Messungen Stand e6c9aaf gegen jetzt: 199 Ausgabezeilen gleich (sortiert, ohne Laufzeiten) – **bitgleich** ✓ |
| V5 | 56,5 %; Einzelmast bis 75,4 % | unverändert; Einzelmast-Grenze per Lead-Entscheidung akzeptiert ✓ |
| V6 | Siege −1, Herz −63 Pp | Zwei Masten (Glut-Mast statt Kristall-Generator): Siege **0/10** (−10), Herz −60 Pp – formal ✓ (nicht dominant), aber siehe offene Punkte |
| V7 `rhythm` | 10/10, Herz 75,8 %, 3 Wellen, 10,7 min | **10/10**, Herz Ø **60,4 %**, Wellen **3–4** (Ø 3,6), Dauer Ø **9,6 min** ✓ |
| V8 `defense` | 10/10, Herz 80,8 % | **9/10**, Wellen 6, Herz Ø **40,6 %** (rhythm − 19,8 Pp) ✓ |
| V8 ohne Mast | 4/10 | **9/10**, Herz Ø 47,4 %, 15,1 min, zerstört Ø 2,8, Blitzschaden Ø 1118 HP ✓ |
| V9 `lanternFirst` | 10/10, 8,2 min | **5/10**, 2 Wellen, Dauer Ø **6,25 min** ✓ (Herz der Sieger Ø 11,7 %) |
| V12 | max 14,6 % | Ø 11,2 %, max **13,4 %** ✓ |
| V2–V4, V13, V16, V17 | ✓ | unverändert ✓ |

Robustheit (Seeds 1–20, Sweep): `rhythm` 20/20, Herz Ø 57,6 %; `lanternFirst` 12/20; `defense` 16/20, Herz Ø 38,4 %; ohne Mast
(Faktor 0,75) 19/20. **Mit Mast klar besser:** `rhythm` mit Mast 10/10 in 9,6 min ohne zerstörtes Gebäude gegen ohne Mast 9/10 in
15,1 min mit Ø 2,8 zerstörten Gebäuden und 8 × so viel Blitzschaden. Hinweis: `defense` *mit* Mast hat weniger Herz als ohne Mast
(40,6 % gegen 47,4 %), weil auf der M4-Insel der Mast das Kristall-Windrad ersetzt (weniger Energie in der Schlusswelle, die den
Speicher leert) – der Mast lohnt sich über Funken und Gebäudeschutz, nicht als reiner Abwehrbau.

**Warum gerade diese Stellschrauben (Messung):** Ohne Druck vor der Schlusswelle waren `rhythm` und `lanternFirst` gleich (beide
füllen in W1/W2, die Insel verliert dort ≤ 20 HP): Ladungsbindung allein (6 … 1000 s) änderte `lanternFirst` nicht, Härte der
Schlusswelle (3,2 … 4,5) wirkt kaum (die Welle endet über `attackTimeout`, Schaden kommt von den Bombern). Wirksam sind (1) Bomber
in W2, die die gebundene Insel treffen, (2) die kurze Pause `finalDelay` danach, in der Gebäude und Speicher nicht nachkommen, und
(3) mehr Bomber in der Schlusswelle. Die Insel wird mit jeder Ruhe stärker (Kniffe, Speicher), darum wächst die Schlusswelle erst ab
der 5. Welle (`from` 4) – sonst träfe sie `rhythm` härter als `lanternFirst`. Die Ergebnisse reagieren stufig auf `finalDelay`
(12 s: 5/10, 14 s: 8/10, 16 s: 8/10); 12 s liegt am unteren Rand von V9, 20 Seeds bestätigen 12/20.

**Tests:** Unit `tests/unit/lantern.test.ts` +3 (Ladungsbindung, Schlusswelle wächst, Faktor ohne Mast), `tests/unit/m7balance.test.ts`
V7-Auszug neu (45–75 %) und V9-Auszug (Seeds 1–4: 1–3 Siege, 2 Wellen, ≤ 7 min). E2E `tests/e2e/m7-s3b.spec.ts` (4 Tests:
Ladungsbindung mit Toast, Fernlicht von F und aus an G, Warnzeile 1280 × 720 und Pixel 7 quer). Screenshots
`tests/e2e/screenshots/m7-s3b-{ladungsbindung,fernlicht}-1280x720.png`, `m7-s3b-warnzeile{,-nah,-weiss}-{1280x720,pixel7-quer}.png`.

**Abgleich mit dem Original (Ergänzung)**
| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Fortschritt bindet Ressourcen (Kanalisieren) | genre-üblich (Aufladen bindet den Spieler/Turm); Vorbild **unbekannt** | Wer Fortschritt macht, kann kurz nicht umschalten | Bindung trifft den Vorrang (eine Insel-Entscheidung), nicht die Figur; feste, angezeigte Dauer |
| Endwelle skaliert mit Spieldauer | genre-üblich; Vorbild **unbekannt** | Längeres Zögern ⇒ härteres Finale | Wachstum als Bomber statt mehr Gegner (Pool 24 bleibt), Belohnung wächst mit |
| Fernsichtbares Ziel-Leuchtfeuer | genre-üblich (Landmarke); Vorbild **unbekannt** | Fortschritt am Himmel sichtbar | eigene Form: kalte Säule in Kursrichtung, nur nach dem Sieg |

**Offene Punkte:** V6 „Zwei Masten“ verliert jetzt 0/10 (Glut-Mast ersetzt den Kristall-Generator; die härtere Schlusswelle leert den
Speicher) – keine Dominanz, aber eine Falle für Spieler, die den Generator abreißen; Vorschlag: V6-Szenario mit Mast statt Windrad
messen oder in M8 Energie-Hinweis vor der Schlusswelle. V9 liegt mit 5/10 am Rand des Zielbands (stufige Reaktion auf `finalDelay`).
Fernlicht und Lichtsäule bleiben Blockformen (M8); Playtest Pixel 7 für Ladungsbindung (12 s fühlbar, nicht frustrierend?) und
Warnzeilen-Kontrast.

**Nachtrag zu 26.1 – offene Punkte umgesetzt (Lead-Auftrag Stufe 4)**

| Bereich | Wo | Stand |
|---|---|---|
| **V6 „Zwei Masten“ ohne Generator-Abriss:** das Szenario ersetzt jetzt den **Hagelturm auf Sockel 7** durch einen Glut-Mast (vorher: Kristall-Generator auf Sockel 2). Der Fall „Mast statt Generator“ bleibt als eigenes Szenario **V6b Abriss** stehen und misst die Falle mit und ohne Reaktion auf den Energie-Hinweis. | `tests/sim/m7scenarios.ts`, `tests/sim/m7m4.test.ts` | ✓ |
| **Energie-Hinweis vor der Schlusswelle** `missions.m4.energyHint` { from 3, horizon 60, need 550, hysteresis 0,05, toastTime 6 }: ab 3 Funken (oder Laterne voll) bis zum Angriff der Schlusswelle prüft die Mission *Speicher-Kapazität + Erzeugung × 60 s*. Unter 550 E einmal der Toast „Für die Schlusswelle reicht die Energie absehbar nicht“ – er nennt das Problem, keine Lösung. Erlischt erst über 550 × 1,05 E (kein Flackern) und kann dann erneut kommen; nicht gespeichert (Laufzeit). Debug `state().mission.lantern.{energyHint, forecast}`. | `src/systems/mission.ts` (`finalEnergyForecast`, `energyHintWindow`), `src/main.ts` | ✓ |
| **V9 `finalDelay` 12 → 11,5 s** – mitten in der ruhigen Lage statt am Rand (Sweep unten). | `src/config/tuning.ts` | ✓ |

**Messwerte** (Seeds 1–10, sofern nicht anders angegeben)
| # | 26.1 | jetzt |
|---|---|---|
| V6 Zwei Masten (Sockel 7) | 0/10, Herz −60 Pp (Generator abgerissen) | **10/10**, Siege **+0**, Herz −29,0 Pp ✓ (lohnend über Funken/Schutz, nicht dominant) |
| V6 Mast statt Turm (Sockel 2, Probe) | – | 10/10, Herz 71,0 % (+12 Pp) – dominant, darum nicht als V6-Szenario gewählt |
| V6b Abriss (Mast statt Generator) | 0/10 | ohne Reaktion **0/10** (Hinweis in **10/10** Läufen); mit Reaktion (Generator nach dem Hinweis zurückgebaut) **5/10**, Herz Ø 31,3 %, 7,99 min |
| Hinweis-Fehlalarm | – | **0/10** bei M4-Insel (`rhythm`), Zwei Masten und `lanternFirst` |
| V7 `rhythm` | 10/10, 60,4 % | **10/10**, Herz Ø **62,7 %**, Wellen 3–4, 9,61 min ✓ |
| V8 `defense` / ohne Mast | 9/10 · 9/10 | **9/10**, 6 Wellen, Herz Ø 36,5 % ✓ · ohne Mast **9/10**, Herz Ø 46,5 % ✓ |
| V9 `lanternFirst` | 5/10 (12 s) | **5/10**, Seeds 1–20: **13/20**, Dauer Ø **6,24 min** ✓ |
| V12 | max 13,4 % | Ø 11,2 %, max **13,4 %** ✓ |

**`finalDelay`-Sweep** (`lanternFirst`, Siege von 20 Seeds): 10 s → 11 · 10,5 → 12 · 11 → 11 · 11,25 → 13 · **11,5 → 13** · 11,75 → 14 ·
12 → 12 · 12,25 → 11 · 12,5 → 17 · … · 20 → 18. Die Reaktion bleibt stufig; zwischen 10 und 12,25 s liegt eine ruhige Lage
(11–14/20), ab ≈ 12,4 s springt `lanternFirst` auf 17–20/20. 11,5 s liegt mitten in der ruhigen Lage.

**Tests:** E2E `tests/e2e/m7-s3b.spec.ts` „Energie-Hinweis“ (vor 3 Funken kein Hinweis; ab 3 Funken Toast ohne Gebäudenamen; mit
mehr Generatoren steigt die Prognose über 550 × 1,05 E und der Hinweis erlischt; Startinsel G: Prognose 130 E → 646 E), Screenshot
`tests/e2e/screenshots/m7-s3b-energiehinweis-1280x720.png`. Sim: `tests/sim/m7m4.test.ts` V6/V6b mit Hinweis-Zähler.

**Abgleich mit dem Original (Ergänzung)**
| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Vorwarnung bei absehbarem Ressourcenmangel | Genre-üblich (Aufbauspiele: „Energie knapp“); im Vorbild **unbekannt** | Das Spiel macht eine absehbare Falle sichtbar | Prognose (Kapazität + Erzeugung) statt Füllstand, nur im Prüfzeitraum vor der Schlusswelle; nennt das Problem, **keine Lösung** (die Wahl bleibt beim Spieler, Säule 3); eigener Text und HUD-Toast |

---

## 27. Umsetzungsnachweis Stufe 4 (Auge des Sturms, Sturmträger, Kampagnenende)

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| **Sturmträger** (DOM-frei): vier Teile als Gegner vom Typ `carrier` mit `carrierPart` (Segelwerk L/R, Luke, Kiel), belegt 4 Pool-Plätze (A23); Anflug aus 300 m, Kreisbahn 55–65 m, Phase 3 sinkt auf 22 m. Luke nur offen verwundbar (5 s, alle 25 s, 4 Schwärmer), Kiel × 0,3 bis beide Segelwerke fallen (Sturmhülle). Segelwerk fällt ⇒ Tempo × 0,65, +40 E, +2 s Reserve, Blitzruf um 10 s verzögert. Bombenteppich 8 Bomben auf der Bahn über das Herz, Blitzruf 3 Blitzmale (A22). | `src/systems/carrier.ts`, `src/systems/mission.ts`, `src/systems/combat.ts` | ✓ |
| **Phasen und Checkpoint:** Phase 1 Vorhut (2 Gruppen), Phase 2 Sturmträger mit Geleit, Phase 3 „Sturmruf“ ab Kiel < 35 %: Ansage (Toast + Wellenzeile „Phase 3/3 · Sturmruf“ + Leiste rot), Checkpoint mit Teil-HP (A25); „Welle wiederholen“ setzt dort ein. | `src/systems/mission.ts`, `src/main.ts`, `src/systems/save.ts` (`parseCarrier`) | ✓ |
| **Kettenblitz-Bonus** über `carrierPart`: `combat.rod.chain.carrierMul` 2 | `src/systems/combat.ts` | ✓ |
| **Lesbarkeit:** Schwachstellen-Ringe (goldene Billboards, wachsen mit dem Abstand, nur verwundbare Teile; Kiel blass solange Sturmhülle), Rand-Marker für Kiel und offene Luke, dreiteilige **Bedrohungsleiste** unter der Wellenzeile (Segelwerk · Kiel · Segelwerk, Hülle schraffiert, Luken-Bügel, Phase 3 rot), Bodenkreise 1,5 s vor dem Teppich, Segel leuchten beim Blitzruf, Kamera-Schwenk beim Auftauchen. Touch: Leiste rückt unter den Gürtel und zwischen Zeitschalter und Medaillon (A29). | `src/world/carrierView.ts`, `src/ui/hud.ts`, `src/style.css`, `index.html` | ✓ |
| **Altersempfehlung ab 6:** nur Flugmaschinen; keine Besatzung sichtbar; beim Absturz sinken **Fracht-/Beuteschirme** (Kisten) ab, keine Rettungsschirme. | `src/world/carrierModel.ts` (`cargoChuteGeo`) | ✓ |
| **Grafik:** Boss im bestehenden Low-Poly-Stil (Schieferblech, türkise Leuchtnähte, Segel in Region-Türkis, Phase 3 warm), **Mesh-Aufbau getrennt von der Logik** (`carrierModel.ts` baut, `carrierView.ts` bewegt) – austauschbar für den M8-Neubau hinter `?art=neu`. 6 Draw Calls Sturmträger + Ringe/Bodenkreise/Schirme (gemessen 7 in Phase 3). | `src/world/carrierModel.ts`, `src/world/carrierView.ts` | ✓ |
| **Klänge** (live, nicht gebacken): Dröhnen (Puls 1,2 s, Reichweite 260 m, Pan), Ruf beim Auftauchen und vor dem Blitzruf, Luke, Segelwerk-Absturz (Abstand/Pan), Epilog-Motiv. `lastSounds` je Ereignis (A28). | `src/audio/audio.ts`, `src/audio/bake.ts` | ✓ |
| **Musik** über den bestehenden Sequencer: neue Stimmen **Glas** (Lead der Sturm-Region, schwellend) und **Puls** (Schläge 1/3 im Sturmgürtel), Boss-Variante mit Sechzehntel-Ostinato im 7. von 8 Takten, Epilog-Thema (Glocke + Glas) und danach 20 s Stille. Eigene Motive, nichts aus dem Vorbild. | `src/audio/music.ts` | ✓ |
| **Kampagnenende:** Sieg M5 ⇒ Absturz 4 s ⇒ Epilog-Tafel (Titel, 5 Märchenzeilen, Statistik: Spielzeit, Missionen, Relikte, Kniff-Stufen, Abschüsse, Sturmträger-Zeit; Knöpfe „Weiter frei spielen“ / „Zur Himmelskarte“ ≥ 48 px), `campaign.done`, Sturmgürtel danach Stufe 1, Randknoten **„Glutriff – folgt“** auf Blatt 2 (A24). „Auge des Sturms erneut“ an H startet M5 ab Missionsbeginn, Kampagnenstand bleibt. | `src/main.ts`, `src/ui/skyMap.ts`, `src/style.css` | ✓ |
| Speicher v6 **unverändert** (Felder `mission.carrier` und `campaign` waren in 13.1 vorgesehen); Härtung: unlesbarer Sturmträger-Stand ⇒ frischer Sturmträger. | `src/systems/save.ts` | ✓ |
| Harness: `carrierRule` (`podsFirst`, `hatchFirst`, `coreFirst`, `passive`), Ergebnis `carrier {…}`; `M5_ISLAND` = M4-Insel + Belohnungen aus M4. | `tests/sim/harness.ts`, `tests/sim/m7scenarios.ts`, `tests/sim/m7m5.test.ts` | ✓ |

**Abweichungen von Kap. 14** (Stellschrauben 14.1 reichten nicht)
- `missions.m5.hpMul` **1,0 → 3,0**: mit Spec-Lage fiel der Sturmträger beim aktiven Bot nach ≈ 2 min, Herz Ø 95 %.
- **neu** `enemies.carrier.carpetBombMul` **2** (Teppich-Bombe × Bombenschaden): Teil-HP, `hullMul`, `carpetEvery`, `callEvery` (14.1)
  verschoben nur die Dauer, kaum das Herz; erst schwerere Teppich-Bomben bringen V10 ins Band.
- Teppich-Takt Start-zu-Start, **gleicher Bodenabstand** der Bomben (`carpetSpacing × speed / v`): sonst bestrafte `podsFirst` (langsamer
  Träger ⇒ dichterer Teppich) genau die empfohlene Reihenfolge.
- Bahnregler/Einflug-Werte `orbitGain`, `carpetLateral`, `carpetEntry*`, `first*`, `approachBrake`, `crashFall`, `sinkRate`,
  `humEvery` und Darstellungswerte `feedback.carrier`, `audio.carrierRange` sind neu (in 14 nicht beziffert).

**Messwerte** (Seeds 1–10, `npm run balance`, `tests/sim/m7m5.test.ts`)
| # | Ziel | gemessen |
|---|---|---|
| V10 `podsFirst` | 10/10, Herz 35–70 %, Phase 2+3 4–7 min | **10/10**, Herz Ø **69,2 %**, Phase 2+3 Ø **4,24 min** ✓ |
| V11 `hatchFirst` / `coreFirst` | je ≥ 8/10, Spanne ≤ 15 Pp | **10/10** (72,2 %) / **10/10** (81,0 %, 5,39 min); Spanne **11,8 Pp** ✓ |
| V12 Zeitlupe je Phase | ≤ 15 % | max **12,8 %** ✓ |
| V15 `passive` | 2–6/10 | **1/10** ✗ – siehe unten |
| V18 Tick (Harness, Phase 3 + 20 Gegner, Stufe 3) | – | Ø **0,054 ms** je Schritt (32 129 Schritte) |
| V18 Tick im Spiel, Desktop (Chromium/SwiftShader, WebGL2, 1280 × 720; `perfRun`/`advanceQuiet`, 600 Bilder) | Ø ≤ 1,5 ms | Median **1,2 ms** (11 Läufe 0,84–2,33 ms), Spitzen 6–16 ms; Bild mit Zeichnen Ø 9–14 ms ✓ (Median) |
| V18 Tick im Spiel, Pixel-7-Emulation (quer, DPR 2,625, Touch; gleiche CPU) | Ø ≤ 1,5 ms | Median **1,6 ms** (9 Läufe 1,20–2,94 ms), Spitzen 10–23 ms; Bild Ø 10–11 ms – unter Fremdlast (paralleler Agent, Last 3,5 auf 4 Kernen) nicht belastbar; Vergleich: M4-Leistungstest QA4-T4 (Ziel < 1,5 ms) misst in derselben Lage 1,26–1,93 ms, auch auf dem Stand vor Stufe 4. 45 FPS auf echtem Pixel 7 ⇒ Playtest |
| V18 Draw Calls Sturm + Sturmträger | ≤ +10 | Sturmträger **7** (Phase 3, inkl. Ringe/Bodenkreise/Schirme) ✓; Renderer-Zähler gesamt Ø 90 (Desktop) bzw. 109 (Pixel 7) je Bild mit 15 Gegnern |
| A28 JS-Zuwachs (gzip) | ≤ 25 KB | **+11,0 KB** (2 080 470 → 2 091 729 B, gzip -9, Stand 9216c27 → jetzt) ✓ |
| A28 Bäckerei | ≤ 24 s | unverändert (neue Klänge live) ✓ |
| V1 | bitgleich | `m31`, `m4`, `m5`, `m7`, `m7m4`, `sweep` Stand 9216c27 gegen jetzt: 328 Ausgabezeilen gleich (sortiert, ohne Laufzeiten) – **bitgleich** ✓ (M1–M4 unverändert) |

**V15 (Abweichung):** `passive` (nur Automatik, Vorrang-Regel `active`) gewinnt 1/10. Die Reaktion ist eine Kante: `carpetBombMul`
1,2 → 7/10, 1,35 → 9/10, 1,5 → 8/10, 1,8/1,9 → 0/10, 2,0 → 1/10, 2,5 → 0/10; im Band 2–6 lag kein Wert, der zugleich V10 (Herz
≤ 70 %) hält (1,5: `podsFirst` 82,4 %). Entschieden für V10/V11 (Bossgefühl für Mitspieler) – passiv ist M5 fast nicht zu gewinnen,
der Endgegner verlangt Mitspielen. Vorschlag an den Lead: V15 auf „0–4/10“ senken oder in M8 eine Passiv-Hilfe (z. B. Kuppel-
Automatik beim Teppich) prüfen.

**Abnahme**
| # | Nachweis |
|---|---|
| A22 | Unit `tests/unit/carrier.test.ts` (8), E2E T6 (Phasen, Luke, Hülle, Segelwerk-Belohnung, Teppich, Blitzruf) |
| A23 | Unit `carrier.test.ts` (Pool 24 nie überschritten) |
| A24 | E2E T6 und TT2/TT4 (Absturz, Epilog, Knöpfe, `campaign.done`, „Glutriff – folgt“) |
| A25 | E2E T6 („Welle wiederholen“ mit Teil-HP der Phase 3) |
| A26 | E2E T7 (Checkpoint und Kampagne überstehen Speichern/Laden) |
| A28 | E2E T8 (Dröhnen, Ruf, Luke, Segelwerk, Epilog in `lastSounds`), Bäckerei ≤ 24 s, gzip oben |
| A29 | E2E TT2/TT4 Pixel 7 quer, 640 × 360, Pixel 7 hoch: Leiste überlappt nichts, Epilog-Knöpfe ≥ 48 px |
| A30 | volle E2E-Suite: 351 Tests, alle grün oder nur lastbedingt rot (siehe Tests) |
| A31 | Messwerte oben (V15 begründet) |
| A32 | Playtest |

**Tests:** `npm run typecheck` ✓ · `npm test` 520/524 ✓, 4 Zeitüberschreitungen unter Last (`m3balance` 2, `m4balance` B1, `m6-qa-bindings` 1) – einzeln 27/27 grün · `npm run balance` 7 Dateien, 22 Tests ✓ (1 übersprungen: CI) · E2E
`tests/e2e/m7-s4.spec.ts` 8/8 (T6 Desktop, T7 Speicher, T8 Klänge, T9/TT9 Leistung lokal Desktop/Pixel 7, TT2/TT4 Pixel 7 quer, 640 × 360,
Pixel 7 hoch). Volle E2E-Suite (351): m1 + m2-qa mit 1 Worker, Rest mit 3 Workern ⇒ 311 grün, 5 übersprungen (CI-/Leistungsläufe),
14 rot – alle Zeitüberschreitungen bzw. Leistungsgrenzen (Bildzeit headless ≈ 150–300 ms, A17 misst 4 FPS). Wiederholung mit 1 Worker:
8 grün; 6 bleiben rot (`m2` B43–B52, `m3` C23–C26, `m31` E15/E17, `m4-qa-touch` QA4-T4 640 × 360, `m4-qa` QA4-1, `m6-qa-fx` QA6-P1)
– **derselbe Satz scheitert auf dem Stand vor Stufe 4 (9216c27) in derselben Lage ebenso** (A/B-Lauf: B43, C23, E15, QA4-T4 Pixel 7 rot),
also keine Regression. Auf einer ruhigen Maschine erneut prüfen.

**Screenshots** `tests/e2e/screenshots/m7-s4-{phase2,luke,teppich,phase3,absturz,epilog,karte}-{1280x720,pixel7-quer,640x360,pixel7-hoch}.png`.
Selbst geprüft: Rumpf war zunächst fast schwarz (Gegenlicht) ⇒ helleres Schieferblech, leichtes Eigenlicht, türkise Leuchtnähte,
größere Segel; Ausblick-Beschriftung lag auf der Kompassrose und wurde abgeschnitten ⇒ oben rechts auf dem Blatt; Leiste auf Touch lag
auf dem Gürtel bzw. dem Zeitschalter (Hochformat) ⇒ rückt darunter und wird bei Bedarf schmaler (≥ 120 px).

**Abgleich mit dem Original (Ergänzung zu 17)**
| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Endgegner mit Schwachstellen und Phasen | Bossgegner im Vorbild **unbekannt**; im Genre üblich (Teile zerstören, Phasenwechsel) | zerstörbare Teile, Phasen mit Ansage | Teile ändern das Verhalten (Tempo, Blitzruf, Hülle); Reihenfolge frei (V11); Bedrohungsleiste und Ringe statt Lebensbalken über dem Gegner; Checkpoint vor Phase 3 |
| Bombenteppich mit Bodenmarkierung | genre-üblich (Telegraphing); Vorbild **unbekannt** | Angriff wird vorher am Boden gezeigt | Kreise in Bahnrichtung 1,5 s vorher; Kuppel als Antwort im Hinweis-Toast |
| Boss-Musik | Musik des Vorbilds **nicht übernommen**; Boss-Varianten genre-üblich | Steigerung im Kampf | eigener prozeduraler Sequencer, eigene Stimmen (Glas, Puls) und Motive |
| Abspann / Epilog nach dem Bogen | Kritik am abrupten Ende **[gesichert, dass es Kritik gab]** | – | eigene Märchenzeilen, Statistik, freies Spiel danach, Ausblick auf eine nächste Region (eigener Name) |
| Absturz des Gegners | genre-üblich | sichtbarer Sieg | Fracht-/Beuteschirme statt Personen (Alter ab 6) |

**Offene Punkte:** V15 – per Lead-Entscheidung auf 0–4/10 gesenkt (Kap. 28). Playtest Pixel 7: Bossgefühl, Lesbarkeit der Ringe aus der Ferne, Phase-3-Tempo, 45 FPS bei 1×
(nur auf echtem Gerät messbar). Sturmträger in M8 neu modellieren (`carrierModel.ts` austauschen). Bekannt und unverändert:
`npm test` meldet auf ausgelasteter Maschine Zeitüberschreitungen in `m3balance`, `m4balance` B1, `m6-qa-bindings` (einzeln grün).

---

## 28. Korrekturrunde (QA und Review zu Stufe 4)

**Lead-Entscheidungen**
- **V15** Ziel **0–4/10** (vorher 2–6/10). Begründung: Der Endgegner darf fordern; das Bossgefühl für Mitspieler (V10/V11) hat Vorrang.
- **Phase-3-Checkpoint**: Herzstein beim Laden mindestens `missions.m5.checkpointHeartFloor` = 0,4 (nur anheben).

**Behoben**
| # | Befund | Änderung |
|---|---|---|
| A | Steigung Insel E 42,4° (`?art=neu`) | Fundorte im Übergang der Inselmitte (E1, r 4) mit 8 m statt 5 m Übergang – zwischen den zwei flachen Kreisen lag ein Steilstück (`src/art/terrain.ts`); Testziel unverändert |
| B | T3 liest die Pfeil-Deckkraft während der CSS-Überblendung | `expect.poll` bis Deckkraft > 0,5 (`tests/e2e/m7-helpers.ts`) |
| 1 | Blitzfänger als Kraftsäule unter `?art=neu`, NaN-Lagen | Modell-Hook des neuen Stils für den Blitzfänger aus (altes Modell bis zur M8-Neugestaltung); E2E mit `?art=neu` (Kugel sichtbar, Lagen endlich) |
| 2 | Sturm-Glanz unter `?art=neu` wirkungslos | eigenes Gegner-Material mit Glanz-Uniform (Randbetonung), andere Netze unberührt; E2E alt/neu |
| 3 | Himmel stellte nach Sturm/Blitz die alten Lichtwerte her | `sky.rebase()` nach `tuneArtScene` |
| 4 | Nach Abbruch sofort neuer Teppich | Abbruch ⇒ voller Abstand; Frist `carpetGiveUp` jetzt in Flugstrecke (× `speed / v`), sonst brach mit zerstörten Segelwerken jeder zweite Anflug ab |
| 5 | Teppich-Einschläge außerhalb der Kreise in Böen | jede Bombe wird auf ihren angekündigten Kreis geworfen, Versatz der laufenden Böe vorgehalten (`Storm.bombDrift`; eine neue Böe weht frühestens nach ihrer Vorwarnung 2,5 s > Fallzeit). Unit-Test Stufe 3 mit Böe in 6 Lagen: größte Abweichung 0,69 m (Kreis ≥ 2,8 m) |
| 6 | Epilog nicht gespeichert | `campaign.epilogSeen` (13.1), Nachholen nach dem Laden |
| 7 | Materialien des Blitzfängers nicht freigegeben | `removeBuilding` gibt Kugel- und Ladungszeichen-Material frei |
| 8 | `Color.set(string)` je Bild | vorab angelegte Farben, `copy()` |
| 9 | Blitzruf-Flackern ignoriert „Blitze dämpfen“ | gemeinsamer weicher Sinus für Segel und Nähte (`feedback.carrier.flicker`), gedämpft 0,7 Hz, Hub 0,3, Spitze 0,5 (sonst 2,9 Hz, 1, 1) |
| 10 | Ankündigung ohne Blitz, wenn ein Segelwerk nach dem Leuchten fällt | angekündigter Ruf folgt; längerer Abstand ab dem nächsten Ruf |
| 11 | – | Herz-Untergrenze Phase-3-Checkpoint (oben) |
| 12 | Spec 13.1 ≠ Code | 13.1/13.4 auf `mission.carrier { phase, hp, hatchDown }` (Haupt- und Checkpoint-Stand) |
| 13 | Magische Zahlen | `enemies.carrier.approachLead/approachReach/approachMinFrac/approachTurnMul/hatchFirstGap/hatchRetry/carpetWarnWindow`, `feedback.carrier.fx` (unverändert) |
| 14 | `partMax` ohne Schwierigkeit, feste `chainIdx`-Länge, `FlashLimiter(0)` | `× difficulty.enemyHp` (1,0 ⇒ bitgleich), Länge `chain.hops + 1`, max 0 lässt nichts durch |
| 15 | Desktop: „Abwehr wird knapp“ über „Phase 2/3 · Sturmträger“ | Warnzeile in eigener Zeile unter der Wellenzeile bzw. unter der Bedrohungs-Leiste |
| 16 | Pixel 7 hoch: Energie/Wellenzeile unter dem Zeitschalter | Energieleiste 82 px, lange Wellenzeilen umbrechen, Bedrohungs-Leiste rechtsbündig verankert |
| 17 | Belohnungs-Toast am Epilog gedrängt/verdeckt | Belohnung als Zeile in der Epilog-Tafel |
| 18 | „Welle 2 überstanden“ beim Absturz | „Sturmträger besiegt“ |

**Abweichung von Kap. 14:** `enemies.carrier.carpetBombMul` **2 → 2,1** (Teppiche treffen jetzt ihre Kreise, keine Abbruch-Schleifen
mehr ⇒ V10 stieg auf 70,3 %).

**Messwerte** (Seeds 1–10, `npm run balance`)
| # | Ziel | vorher (a247f7f) | jetzt |
|---|---|---|---|
| V10 `podsFirst` | 10/10, Herz 35–70 %, 4–7 min | 10/10, 69,2 %, 4,24 min | **10/10, 65,8 %, 4,23 min** ✓ |
| V11 `hatchFirst` / `coreFirst` | je ≥ 8/10, Spanne ≤ 15 Pp | 10/10 (72,2 %) / 10/10 (81,0 %), 11,8 Pp | **10/10 (67,2 %) / 10/10 (59,2 %), 8,0 Pp** ✓ |
| V12 | ≤ 15 % | 12,8 % | **12,8 %** ✓ |
| V15 `passive` | 0–4/10 | 1/10 | **0/10** ✓ |
| Abgebrochene Anflüge je Lauf | – | (nicht gezählt) | 0,0 |
| V1 | bitgleich | – | alle übrigen Balance-Ausgaben (m31, m4, m5, m7, m7m4, sweep) bitgleich zu a247f7f ✓ |

