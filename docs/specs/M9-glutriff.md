# M9 – Glutriff: Kapitel 2, Aufwind über der Glut

**Ziel:** Hinter dem Sturmauge glimmt der Horizont rot (Epilog M7, Zeile 5). Dort liegt das **Glutriff**, die dritte und letzte
Region der Himmelskarte, und mit ihm **Kapitel 2** der Kampagne (Missionen 6–10). Tief unter den Wolken glüht der **Glutgrund**.
Seine Hitze steigt in **Aufwind-Säulen** (Thermik) nach oben, und der Wind schläft fast ein (**Flaute**). Der Sturm aus M7 schob
seitlich, die Glut hebt **nach oben**: Gleiter steigen ohne Boost, die Figur erreicht mit dem Jetpack hohe Felsnadeln, Bomben fallen
in warmer Luft langsamer. Die Räuber nutzen dieselbe Luft: **Aschesegler** (antriebslose Flugmaschinen) schrauben sich in den Säulen
hoch und stoßen dann herab, und **Krampen** setzen sich auf Gebäude und legen sie still. Am Ende wartet die **kalte Esse**, die
Schmiede der Räuber. Sie liegt tief unter der Insel, atmet in einem festen Rhythmus und lässt sich nur zwischen zwei Atemzügen
verwunden. Sie ist ein Endgegner mit klar anderem Muster als der Sturmträger.

**Auftrag des Leads (verbindlich):**
- Spezifikation für Kapitel 2 / Region 3 „Glutriff“ mit Missionen 6–10. Jede Mission bringt ein neues Gebäude oder einen neuen
  Feind (GDD 2, „Kampagne v1“).
- Eigene Umweltmechanik (Glut, Asche, Lavagestein, Thermik als Gegenstück zum Sturm). Sie muss Bewegung, Gleiter und Taktik
  verändern, nicht nur die Optik.
- Mittel- oder Endgegner mit klar anderem Muster als der Sturmträger. Gegner bleiben kalt und fremd (Räuber-Flugmaschinen), ohne
  Piloten. USK ≤ 12; Richtwert bleibt USK 6: keine Menschen in Gefahr, kein Blut.
- Freischaltung nach dem Kampagnenende (freies Spiel) und Übergang aus dem Epilog-Ausblick „Glutriff – folgt“.
- Einbindung in Energie-Vorrang, Gürtel/Lager, Zeitlupe (begrenzt, strategisch), Zeit 0,3×/1×/3×, invertierte Gleiter-Nickachse
  und Touch.
- Grafik direkt im neuen Stil (M8). Je Asset eine Begründung „eigene Form, weil …“. Budget Pixel 7: ≤ 270 k Dreiecke und
  ≤ 520 Draw-Calls.
- Region-Lead in der Musik: „tiefes Rohrblatt (Glutriff)“ (M6 6.3).
- Pflichtabschnitt „Abgleich mit dem Original“. Offene Fragen mit je einem Vorschlag. Umfang in Stufen geschnitten.

Baut auf M1–M8 auf (Stand `main` 412a5fa). Alle Spielwerte sind Vorschläge für `src/config/tuning.ts`: **neu** `ember`,
`build.buildings.vent`, `build.buildings.hangar`, `enemies.soarer`, `enemies.clamp`, `enemies.forge`, `missions.m6`–`m10`,
`travel.updraft`, `campaign.chapter2`; **ergänzt** `travel.sheets/nodes/legs/regions/plan`, `relics.spawns`, `glider`, `music`,
`audio`, `save`, `feedback`, `render`. Art-Werte (Dichten, Segmente) gehören wie in M8 nach `src/art/config.ts`. Einheiten wie
bisher: Energie **E**, Zeiten in s **Simulationszeit** (sofern nicht „Echtzeit“ steht), Winkel in Grad (Polarwinkel
`atan2(z, x)`), Strecken in m. Speicherversion **6 → 7**.

---

## 1. Umfang

### 1.1 Drin
1. **Freischaltung und Übergang** (2): drittes Kartenblatt „Glutriff“ nach Sieg M5. Der Randknoten „Glutriff – folgt“ wird zum
   echten Übergang, mit einer Kapitel-Tafel bei der ersten Abfahrt.
2. **Kartenblatt „Glutriff“** (3): sechs Wegpunkte I–N und acht Teilstücke, eines davon ist Mission 8.
3. **Umweltmechanik „Glut“** (4): Glutstufen 0–3, **Thermik-Säulen** (Gleiter, Figur, Bomben), **Steigstoß** (Puls der Säulen
   im Kampf), **Flaute**, Sicht und Licht von unten.
4. **Steigfund** (5): neue Ereignisart auf Fahrt. Ein Relikt-Bündel steigt in einer Säule auf und muss vorher geborgen werden.
   Dazu kommen **Hochfunde** auf Felsnadeln, die man nur mit Aufwind erreicht.
5. **Mission 6 „Schlotfeuer“** (6) mit dem **Steigschlot**, neues Gebäude 1/2.
6. **Mission 7 „Hohe Kerne“** (7) mit dem **Aschesegler**, neuer Feind 1/3.
7. **Mission 8 „Aschestrom“** (8), eine Passage mit der **Krampe**, neuer Feind 2/3.
8. **Mission 9 „Kalte Siegel“** (9) mit der **Schwingenhalle**, neues Gebäude 2/2.
9. **Mission 10 „Die kalte Esse“** (10) mit der **Glutesse**, Endgegner (neuer Feind 3/3), dazu Epilog Kapitel 2 und freies Spiel.
10. **Grafik im neuen Stil** (12), **Klang und Musik** mit Rohrblatt-Lead (13), Steuerung (14), **Speicher v7** (15), Werte (16),
    Messplan V1–V26 (17), Debug-API (18), Abgleich mit dem Original (19), Abnahme (21), Tests (22), Risiken (23), Stufen (24),
    offene Fragen (25).

### 1.2 Bewusst nicht drin – mit Begründung
| Kandidat | Warum nicht |
|---|---|
| Kampf zu Fuß / Figur mit Trefferpunkten | Die Krampe erfüllt die Aufgabe der GDD-„Entermannschaft“ (sie zwingt den Spieler aus dem Turm). Dafür braucht es kein Figurenkampf-System: Gelöst wird mit **E halten**. |
| Lava-Schaden an der Figur, brennende Figur | USK-Richtwert 6. Wer von der Insel fällt, wird wie bisher nach 3 s am Herzstein neu gesetzt. Der Sturz endet in Asche und Wolken, nicht in Lava. |
| Thermik über der Heimatinsel ohne Gebäude | Die Heimatinsel bleibt ruhiger Grund. Thermik auf der eigenen Insel gibt es nur über den **Steigschlot**, den der Spieler selbst baut (Entscheidung statt Zufall). |
| Blitze oder Böen im Glutriff | Die Regionen sollen sich unterscheiden (ESSENCE 6.3). Im Glutriff gilt Sturmstufe 0, im Sturmgürtel Glutstufe 0. Beide Systeme bleiben getrennt und bitgleich (V1). |
| Vierte Region, Kapitel 3 | Mit M10 hat die Kampagne v1 ihre 10 Missionen (GDD 2). Ein Ausblick ist offene Frage 8. |
| Neues Spiel+, Schwierigkeitsgrad im Menü | Eigenes Paket (wie M6/M7 1.2). |
| Neuer Kniff | Alle 12 Kniff-Stufen sind seit M3 lernbar. Fortschritt in M9 kommt über 4 neue Relikt-Arten, Hochfunde und Steigfunde (5). |
| Gegner reagieren auf Thermik (außer Seglern) | Würde die Flug-KI aus M3 umbauen und V1 brechen. Nur der Aschesegler ist für die Thermik gebaut. |

---

## 2. Freischaltung und Übergang aus dem Epilog

### 2.1 Bedingung
Das Blatt **„Glutriff“** wird frei, sobald `missionsWon` die Mission `m5` enthält (= `campaign.done`). Vorher bleibt der
Randknoten „Glutriff – folgt“ auf Blatt 2 gesperrt (Schloss, wie M7 A24).

### 2.2 Erlebnis beim Freischalten
1. **Sieg M5 → Epilog** (M7 9, unverändert). Die letzte Epilog-Zeile („Hinter dem Sturmgürtel glimmt der Horizont rot …“) bekommt
   ein **glimmendes Ende**: Der Text färbt sich in 2 s von Tinte nach Glut (`#ff8a3c`). Darunter steht eine neue Zeile in kleiner
   Schrift: „Neu auf der Himmelskarte: Glutriff“.
2. **Knöpfe** bleiben „Weiter frei spielen“ (vorausgewählt) und „Zur Himmelskarte“. Der zweite öffnet Blatt 2. Der Randknoten
   „Glutriff“ (97, 6) **pulsiert** (Glutfarbe, 1,2 Hz, 6 s), das Schloss ist weg.
3. **Ohne Karte:** Wer frei weiterspielt, sieht beim nächsten Öffnen der Karte den pulsierenden Randknoten einmal (gleiche Regel).
   Am Horizont von H steht eine rote **Glutsäule** in Kursrichtung H → I. Sie entspricht dem Fernlicht der Laterne (M7 26.1), nur
   warm: 1 Mesh, 1 Draw-Call, nebelfrei.
4. **Erste Abfahrt H → I:** Beim Ablegen erscheint die **Kapitel-Tafel** (Holztafel wie die Sieg-Tafel, 3,5 s Echtzeit,
   überspringbar mit jeder Aktion): „Kapitel 2 · Glutriff“, darunter ein Satz: „Unter dem Riff glüht der Grund. Wo die Hitze
   steigt, steigen auch die Räuber.“ Danach blendet die Musik zum Rohrblatt-Lead über (13.1).
5. **Alte Stände (v6 mit `campaign.done`)**: Nach der Migration (15.3) erscheint beim ersten Laden einmal der Toast „Hinter dem
   Sturmauge glimmt ein Weg – Himmelskarte“ (6 s). Der Randknoten pulsiert beim nächsten Öffnen der Karte.

### 2.3 Warum so
Der Ausblick steht seit M7 auf der Karte. Die Freischaltung nimmt das vorhandene Versprechen auf, statt eine neue Mechanik
einzuführen. Das freie Spiel bleibt ungestört: Niemand wird ins Glutriff gezwungen, und Sturmgürtel und Wolkenmeer bleiben bereisbar.

---

## 3. Himmelskarte: drittes Blatt (`travel.sheets`, `travel.nodes`, `travel.legs`)

### 3.1 Blatt und Reiter
- Dritter Reiter „Glutriff“ (≥ 44 × 40 px), gesperrt bis `m5`. `tabPrev`/`tabNext` blättern wie in M7 3.2 durch drei Blätter.
- **Randknoten:** Blatt 2: I bei (97, 6) (ersetzt `campaign.teaserMap`). Blatt 3: H bei (6, 30). Bedienung wie M7: 1. Tipp wählt,
  2. Tipp blättert.
- **Eigene Zeichnung:** dieselbe Segeltuch- und Tintenart. Das Riff erscheint als Kette schwarzer Tintenflecken mit glutroten
  Rissen, Aufwinde als kleine Spiralen (nach oben offen), die Esse als umgedrehte Glocke unten rechts. Das Blatt ist zum unteren
  Rand hin leicht angesengt (Verlauf, keine Textur).

### 3.2 Wegpunkte (Blatt `ember`)
| ID | Name | Art | Karte | Ankerinsel (Seed, r, Plateau, Tiefe, Kante, Höhe) | Inhalt |
|---|---|---|---|---|---|
| `I` | Aschhafen | Rast | (24, 16) | 109, 9, 0,9, 14, 12 m, −3 m; Glutfels (12.1) | Relikt **I1** `vent:crystal` (r 4, 200°, Plateau); **Hochfund I2** `hailTower:glut` auf Felsnadel (22 m über Plateau, in Riffsäule) |
| `J` | Kesselgrund | Mission `m6` | (26, 44) | 113, 10, 1,0, 20, 14 m, −2 m; großer Riffschlot 55 m vor der Heimatinsel | – |
| `K` | Glimmhang | Rast | (46, 30) | 127, 8, 0,7, 12, 12 m, −5 m | **Hochfund K1** `vent:glut` (30 m, Säule); Händler fest (Glut-Ankauf, 5.3) – **Lead-Entscheidung (Korrekturrunde I–L): kommt mit Teilkapitel L–M (M8), nicht in I–L** |
| `L` | Basaltwald | Mission `m7` | (64, 14) | 131, 11, 1,1, 24, 14 m, −1 m; 4 Basaltnadeln (20–38 m) mit je einer Säule | – |
| `M` | Siegelriff | Mission `m9` | (76, 44) | 137, 9, 0,9, 18, 14 m, −3 m; 3 Siegelfelsen 60–110 m entfernt (9.2) | – |
| `N` | Essengrund | Mission `m10` | (92, 26) | 139, 6, 0,5, 8, 18 m, −6 m; schmale Nadel über dem Schlund | – |

- **Mindestabstände** bei 380 × 300 px (3,8 px je x-Einheit, 5 px je y-Einheit): H-Rand–I ≈ 98 px, I–J ≈ 140, J–K ≈ 103,
  I–K ≈ 109, K–L ≈ 105, L–M ≈ 157, K–M ≈ 134, M–N ≈ 109, L–N ≈ 122. Alle ≥ 56 px ✓ (M5 R46). Gilt auch für 844 × 390,
  863 × 360 und 915 × 412 (A5).
- **Hochfunde** sind normale Relikte (M2) an hohen Fundorten. Aufheben wie bisher durch Berühren. Erreichbar sind sie nur mit
  Aufwind: zu Fuß über Sprung, Jetpack und Säule (4.3) oder mit dem Gleiter-Fanghaken (Radius 3,5 m). Beide Wege sind gleich gut.

### 3.3 Teilstücke
| ID | von–nach | Länge | Kurs | Gegend | Glut | Ereignis-Lose | Freigabe |
|---|---|---|---|---|---|---|---|
| `H-I` | Sturmauge – Aschhafen | 650 m | 60° | Glutsaum „Flaute, erste Aufwinde“ | 1 | Steigfund 2 · Händler 1 | `m5` |
| `I-J` | Aschhafen – Kesselgrund | 520 m | 170° | Aschebank „Steigfund, Räuber gesichtet“ | 1 | Steigfund 1 · Hinterhalt 1 · Wrack 1 | `m5` |
| `J-K` | Kesselgrund – Glimmhang | 600 m | 40° | Schlotgasse „viele Aufwinde“ | 1, Säulen × 1,5 | Steigfund 1 · Hinterhalt 1 · Händler 1 | `m6` |
| `I-K` | Aschhafen – Glimmhang | 700 m | 80° | Funkenflur „lange Fahrt, ruhig“ | 1 | Steigfund 2 · Wrack 1 | `m6` |
| `K-L` | Glimmhang – Basaltwald | 560 m | 20° | Steigwand „Räuber reiten die Thermik“ | 1 | Hinterhalt 2 (mit Seglern ab Sieg `m7`, davor ohne) · Steigfund 1 | `m6` |
| `L-M` | Basaltwald – Siegelriff | 900 m | 140° | Aschestrom „Mission 8 · Fahrt durch die Asche“ | 2 | Mission `m8` | `m7` |
| `K-M` | Glimmhang – Siegelriff | 850 m | 110° | Aschestrom-Rand „erst nach Mission 8“ | 1 | Steigfund 1 · Händler 1 | `m8` |
| `M-N` | Siegelriff – Essengrund | 480 m | 30° | Schlund „nur mit kalten Siegeln“ | 2 | kein Ereignis; Ankunft beginnt `m10` | `m9` |

- **Plan-Regeln Glutblatt** zusätzlich zu M5 5.2, mit eigenem Zufallsstrom `mulberry32(seed ^ hash('ember'))`, damit Wolkenmeer- und
  Sturm-Pläne bitgleich bleiben: Jeder einfache Weg I→L (`[I-J, J-K, K-L]`, `[I-K, K-L]`) hat **≥ 1 Steigfund** und
  **≤ 1 Hinterhalt** je Teilstück, Händler kommt mindestens einmal vor. Rückfall-Plan: H-I Steigfund, I-J Wrack, J-K Händler,
  I-K Steigfund, K-L Steigfund, K-M Händler.
- Fahrkosten wie M5 (1,0 E/s, 8 m/s): H–I 81 E, I–J 65 E, J–K 75 E, I–K 88 E, K–L 70 E, L–M 113 E (Mission), K–M 106 E,
  M–N 60 E. Das Zugsegel wirkt. **Flaute:** Fahren kostet im Glutriff gleich viel, aber Windräder liefern weniger (4.5). Die Fahrt
  ist also teurer im Verhältnis zur Einnahme. Das ist gewollt, und der Steigschlot gleicht es aus.
- Mission 8 ist ein Teilstück wie M3 „Schleierpass“. Die Fahrt **ist** die Mission (8).

---

## 4. Umweltmechanik „Glut“ (`TUNING.ember`)

### 4.1 Glutstufen
| Stufe | Wann | Säulen | Steigstoß | Wind | Sicht |
|---|---|---|---|---|---|
| **0 Kalt** | außerhalb des Glutriffs | – | – | wie bisher | wie bisher |
| **1 Glimmen** | Glutriff in Ruhe, auf Fahrt, vor Missionen | ja, Grundstärke | – | **Flaute** (4.5) | Aschedunst, Licht von unten |
| **2 Glutatem** | Glutriff in Vorwarnung/Angriff, Teilstück L–M, M–N | ja, × 1,1 | alle 16–24 s je Säule | Flaute | dichter |
| **3 Ausbruch** | Schlusswellen M6/M7/M9, M10 Phase 3 | ja, × 1,2 | alle 10–16 s je Säule | Flaute | dichter, Glut heller |

- **Grundsatz wie beim Sturm:** Im Glutriff wird es nur im Kampf gefährlich. In der Ruhe sind Säulen ein Werkzeug (Fliegen,
  Klettern, Steigfunde) und nie eine Bedrohung.
- Übergänge laufen über `ember.blendTime` 4 s. Zufallszeiten kommen aus `emberRng = mulberry32(voyage.seed ^ hash(nodeOrLeg) ^ wave)`
  und sind damit je Spielstand und Welle reproduzierbar (Checkpoint, Harness).

### 4.2 Thermik-Säulen
**Was:** senkrechte Aufwind-Zylinder mit fester Weltlage. Sichtbar sind flimmernde Hitze, aufsteigende Aschewirbel und Funken an
der Basis (12.2).

| Säulenart | Wo | Kern / Rand (Radius) | Höhe (relativ zum Herzstein-Fuß) |
|---|---|---|---|
| **Riffsäule** | an Ankerplätzen: 3–5 je Wegpunkt (Lage aus dem Wegpunkt-Seed, 45–110 m von der Heimatinsel-Mitte, nie über der Heimatinsel); auf Teilstücken weltfest, die Insel fährt an ihnen vorbei (Abstand 40–90 m, alle 120–200 m eine) | 12 m / 24 m | −140 … +120 m |
| **Schlotsäule** | über einem **Steigschlot** des Spielers (6.2) | 8 m / 16 m (Glut 10,4 / 20,8) | Insel … +90 m |
| **Missionssäulen** | Basaltnadeln L (7), Siegelfelsen M (9), Esse N (10) | je Mission | je Mission |

**Stärke** `lift(r) = liftMax × clamp((rOuter − r) / (rOuter − rCore), 0, 1)` (im Kern voll, zum Rand linear auf 0).
Stufenfaktor 1,0 / 1,1 / 1,2. Während eines Steigstoßes × 2,2.

**Wirkung (Ziel-Steigrate bzw. Beschleunigung):**
| Was | Wirkung | Wert (Stufe 1, Kern) | Bemerkung |
|---|---|---|---|
| **Gleiter** | senkrechte Geschwindigkeit nähert sich `+lift` mit τ 0,8 s, **ohne** Schwerkraft-Tausch (geschenkte Höhe, keine Geschwindigkeitseinbuße); Boost-Vorrat lädt × 3 | **9 m/s** | Kreisen mit Mindesttempo (14 m/s, Lage 50° ⇒ Kurvenradius ≈ 17 m) bleibt in der Säule: ≈ 5–6 m/s Steigen. Geradeaus-Durchflug mit 24 m/s durch den Kern ⇒ ≈ 10–14 m Höhengewinn. Messziel V2 |
| **Figur in der Luft** (Sprung, Fall, Jetpack) | senkrechte Geschwindigkeit nähert sich `+lift_fig` mit τ 0,5 s; Jetpack-Verbrauch × 0,35 im Kern | **4 m/s** | Am Boden keine Wirkung. Ohne Jetpack schwebt die Figur im Kern langsam nach oben, mit Jetpack steigt sie 10 m/s. Oberkante der Säule: Wirkung läuft über 5 m aus (kein „Hochschießen“). Messziel V3 |
| **Bomben** | Fallbeschleunigung × `bombGravMul` 0,45 innerhalb des Rands (Glocke des Steigschlots: 6.2) | Fallzeit aus 28 m: 1,53 s → **2,28 s** | Der Bomben-Bodenkreis (M6) zeigt die längere Zeit: Er erscheint später und bleibt länger. Messziel V4 |
| Bomben im **Steigstoß** | zusätzlich +8 m/s nach oben (einmalig beim Einsetzen des Stoßes) | ≈ +1,5–2 s Fallzeit | „Die Glut wirft sie zurück“ |
| Feindbolzen, eigene Geschosse, Hagel | keine | – | Lesbarkeit und V1. Gezielt wird wie überall sonst |
| Schwärmer, Bomber, Krampen | keine | – | Gegner-KI bleibt unverändert (1.2) |
| **Aschesegler** | nutzt die Säulen (7.2) | – | einziger Gegner, der Thermik reitet |

**Die Entscheidungen, die Säulen schaffen:**
1. **Gleiter als Kletterer.** Wer sich in einer Säule hochschraubt, hat danach Höhe für Sturzangriffe (Schwerkraft-Tausch M3 ⇒
   Tempo). In M9/M10 ist die Säule auch der **Aufzug** zurück zur Insel (die Esse liegt tief, 10.2).
2. **Erkundung nach oben.** Hochfunde und Glutkerne liegen auf Nadeln. Man entscheidet zwischen Laufen + Jetpack (sicher, langsam)
   und Gleiter + Fanghaken (schnell, die Insel ist unbewacht).
3. **Bomben über warmer Luft.** Wo eine Glocke liegt (Steigschlot), fallen Bomben langsamer: Hagelturm und Schützen haben mehr
   Zeit, sie abzufangen (V4). Das ist eine Frage der Aufstellung (6.2).
4. **Rhythmus im Kampf.** Steigstöße sind angekündigt (4.3). Wer sie liest, gewinnt Höhe, und Segler in einem Stoß taumeln (7.2).

### 4.3 Steigstoß (Stufe ≥ 2)
- **Ablauf je Säule:** Vorwarnung `pulse.warn` **2,0 s** → Stoß `pulse.duration` **2,0 s** (Anstieg 0,3 s, Abfall 0,5 s) → Pause
  nach Tabelle 4.1. Säulen pulsieren versetzt (eigener Takt je Säule aus `emberRng`), höchstens 2 Stöße zugleich in Sichtweite.
- **Vorwarnung (lesbar ohne Text):** Die Funken an der Säulenbasis werden dichter und heller, der Aschewirbel dreht schneller, und
  ein tiefes Fauchen schwillt an (13.2). Am Gleiter-Rand-Marker (falls die Säule außerhalb des Bilds liegt) erscheint ein kleiner
  aufwärts zeigender Glutpfeil.
- **Wirkung:** Steigrate × 2,2 (Gleiter im Kern ≈ 20 m/s, begrenzt auf `glider.maxClimb` 22 m/s), Bomben +8 m/s aufwärts,
  Segler im Kern taumeln 2 s (7.2).
- **Sicherheit:** Ein Stoß drückt den Gleiter nie über `boundsMaxY` hinaus. Der Warnwind aus M3 greift wie bisher, und der Stoß
  wird oberhalb von `boundsMaxY − 15 m` auf × 1,0 gedämpft.

### 4.4 Sicht und Licht
| Wert | Stufe 0 (heute) | Stufe 1 | Stufe 2/3 |
|---|---|---|---|
| Nebel near/far (m) | 180 / 1300 | 150 / 800 | 120 / 600 |
| Nebelfarbe | Horizont-Ocker | Aschrosé `#9a7468` | `#7a5550` |
| Himmel oben | `#3f7fc4` | Dämmerviolett `#4b4f7a` | `#3c3e66` |
| Sonne | 1,0 | 0,7, wärmer (−500 K) | 0,6 |
| **Unterlicht** (Halbkugel-Licht von unten) | – | Glut `#ff8a3c`, 0,35 | 0,45; Stufe 3 pulsiert mit 0,2 Hz ± 0,05 |
| Aschepartikel (Windlinien-Pool, steigend/sinkend) | – | 24 (Touch 14) | 40 (Touch 20) |

- **Eigene Signatur:** Das Licht kommt **von unten**. Felsunterseiten, Wurzeln und die Bäuche der Gegner glühen warm, oben bleibt
  der Himmel kühl-violett. Das kehrt ART-DIRECTION 2 („warm auf kühl“) um: warm von unten, kühl von oben.
- **Lesbarkeit vor Stimmung** (wie M7 4.4): Gegner behalten den kalt-türkisen Randglanz (`storm.enemyRim` wird für Glutstufe ≥ 1
  wiederverwendet: `ember.enemyRim` 0,35). Marker ab 120 m. **Bombenkreis** bekommt im Glutriff einen hellen Kreide-Rand (2 px),
  weil Signalrot auf glutbeleuchtetem Boden sonst untergeht. Alle Warnzeichen (Bombenkreis, Schlackenmal 10.3, Krampen-Marker)
  sind nebelfrei.
- Die Heimatinsel bleibt **grün**. In Stufe ≥ 1 legt sich nur ein Hauch Asche auf die Gras-Oberseite (Shader-Parameter
  `ashTint` 0,12, kein Draw-Call).
- „Bewegung reduzieren“: Hitzeflimmern ohne Bildverzerrung (nur Partikel), Stoß ohne Kamerawackeln. „Blitze dämpfen“: Glut-Puls
  in Stufe 3 aus, Unterlicht ohne Puls, geraubter Kern leuchtet ruhig statt zu blinken (Korrekturrunde R3). Für Schlacken-Aufleuchten gilt der M7-Begrenzer (≤ 3 Aufhellungen je s).

### 4.5 Flaute
- Im Glutriff `ember.windMean` **0,45** (Schwankung wie bisher, Grenzen 0,3–0,65) statt 0,7. Windräder liefern dort ≈ 35 % weniger,
  der Zweite Flügelkranz hilft weiterhin.
- **Warum:** Die Region verschiebt die Energiefrage. Das Windrad (überall stark) verliert, der Steigschlot (nur hier stark)
  gewinnt. Wer seine Insel aus dem Sturmgürtel unverändert mitbringt, merkt es an der Bilanzanzeige, bevor es eng wird (Hinweis
  beim ersten Ankern an I: „Flaute – die Windräder drehen träge“).
- Zeit 3× bleibt die Antwort auf Warten in der Ruhe (M3, nur ohne Gegner).

---

## 5. Belohnungsquellen: Steigfund und Hochfunde (`travel.updraft`)

### 5.1 Steigfund (neue Ereignisart `updraft`)
Ein Bündel unter einem Ascheschirm treibt in einer Riffsäule neben der Fahrstrecke **nach oben** und ist weg, sobald es die
Säulenoberkante (+120 m) erreicht. Die Insel dreht nicht bei, die Säule zieht vorbei (wie Sturmgut, M7 6).
- Bei `eventAt` des Teilstücks: Toast „Steigfund voraus – ein Bündel steigt in der Glut“. Die Säule liegt `updraft.ahead` 220 m
  voraus, seitlich 50–80 m. Das Bündel startet auf −40 m und steigt mit 2,5 m/s (kein Stoß, Stufe 1). Lichtsäule wie Treibgut,
  nebelfrei.
- **Zeitfenster:** Das Bündel braucht 64 s bis oben. Die Säule ist bei Fahrt ≈ 55 s in Gleiter-Reichweite, bei Treiben deutlich
  länger, bei Voller Fahrt ≈ 37 s (die Säule fällt zurück, bevor das Bündel oben ist). Bergen mit dem Fanghaken (M5), abgeliefert
  wird bei der Landung.
- **Der Kniff:** Man fliegt **in** die Säule. Der Aufwind trägt den Gleiter zum Bündel, ein waagrechter Anflug von außen reicht
  meist nicht hoch genug (V13).
- **Inhalt:** `updraftPool` `['vent:glut', 'hangar:glut', 'generator:glut', 'pylon:glut', 'hailTower:glut', 'turret:glut',
  'lightningRod:glut']`, 2 Relikte je Bündel, verschiedene Arten. Der **erste** Steigfund eines Spielstands enthält immer
  `vent:crystal` + 1 aus dem Pool, falls I1 noch nicht gefunden ist. Kein Farmen: Ereignisse gibt es nur bei der ersten Befahrung
  (M5 5.2).

### 5.2 Hochfunde
I2 und K1 (3.2) liegen auf Nadelspitzen in Riffsäulen. Die Nadeln haben Kanten zum Festhalten (begehbare Spitze r 2,5 m). Ein
Hinweis-Toast erscheint, wenn man das erste Mal unter einer Säule auf dem Ankerfels steht: „Spring in den Aufwind – die Glut trägt
dich“. Gleiter-Fanghaken reichen auch (Relikt hängt am Haken und wird bei der Landung abgeliefert, M5 6.2).

### 5.3 Gürtel und Händler
- Neue Arten: `vent` und `hangar` je Kristall/Glut. Damit gibt es **9 Gebäude × 2 = 18 Relikt-Arten** bei weiterhin 8 Gürtelplätzen
  und 8 Truhenfächern. Die Auswahl wird enger und spannender. Messziel V20: Bis zur Ankunft an N werden ≥ 14 Arten angeboten.
- Händler im Glutriff (`buyPoolEmber`): `['vent:glut', 'hangar:glut', 'turret:glut', 'pylon:glut']`. Er kauft zusätzlich
  Sturm-Relikte (`lightningRod:*`) für 35 E an. Der Blitzfänger ist hier nutzlos (keine Blitze), und das Lager wird frei.
  **Korrekturrunde 4c (QA L8):** gilt für **beide** Varianten (`trader.sellExtraPrice` 35 E, auch `lightningRod:crystal`, vorher
  20 E) bei jedem Händler im Glutriff.
- **Fester Händler an K (Q4, Lead-Entscheidung):** Im Teilkapitel I–L bleibt es bei den Händlern auf den Teilstücken (H-I, J-K, K-M).
  Der feste Händler am Glimmhang kommt mit dem Teilkapitel L–M (Mission 8).

---

## 6. Mission 6 „Schlotfeuer“ und der Steigschlot (`missions.m6`, `build.buildings.vent`)

### 6.1 Steigschlot – Idee in einem Satz
Ein gedrungener Steinschlot mit Messingklappe **zapft die Glut unter der Insel an**. Er liefert Energie, die in der Flaute fehlt,
und hebt eine **Thermik-Säule** über der Insel. Unter ihr liegt eine **warme Glocke**, in der Bomben langsamer fallen. Dieselbe Säule
ist aber auch ein Aufzug für Aschesegler (ab M7).

### 6.2 Werte
| | Kristall | Glut |
|---|---|---|
| Kosten / Bauzeit / HP | 40 E / 9 s / 220 | 40 E / 9 s / 330 |
| Erzeugung im Glutriff (Klappe offen) | **1,6 E/s** | 2,2 E/s |
| Erzeugung im Glutriff (Klappe zu) | 0,8 E/s | 1,1 E/s |
| Erzeugung außerhalb | 0,3 E/s („Restwärme“), keine Säule | 0,4 E/s |
| Schlotsäule (Kern / Rand) | 8 / 16 m | 10,4 / 20,8 m (× `pylonRadiusMul` 1,3) |
| **Warme Glocke** (Bomben-Fall × 0,45), horizontal ab Schlot | **17 m** | 22 m |
| Höchstzahl | 2 je Insel | |
| Collider | r 1,2, Höhe 4,5 | |
| Sockel | alle | |

- **Rechnung Energie:** Kristall-Windrad in Flaute ≈ 1,5 × 0,45 = 0,68 E/s (Wolkenmeer 1,05). Kristall-Generator 1,2 E/s (+0,6
  Druckkessel). Ein offener Kristall-Schlot (1,6 E/s) ist im Glutriff der **beste Erzeuger**, außerhalb fast nichts wert. Man baut
  also um, wenn man in die Region kommt, und zahlt dafür einen der 8 Sockel.
- **Rechnung Glocke:** Sockel liegen 14 m von der Mitte. Der Herzstein liegt also in **jeder** Glocke (17 m). Bomben auf den Herzstein
  fallen 2,28 statt 1,53 s. Der Hagelturm (Bombenwache, M4) bekommt ≈ 0,75 s mehr, der bemannte Turm auch. Zwei Schlote bringen
  **keine** stärkere Glocke (Faktor gilt einmal), nur mehr Energie und eine zweite Säule.
- **Abgrenzung zum Pylon:** Der Pylon dämpft Schaden und kostet Energie (Grundlast). Der Schlot dämpft nichts, gibt Energie und
  verschafft Zeit. Beide zusammen ergänzen sich (V7: nicht dominant).

### 6.3 Klappe (Bedienung, ab M7 wichtig)
- **E tippen** am Schlot (wie „Benutzen“ am Pylon) schaltet die Klappe auf/zu. Gamepad Y, Touch Kontextknopf „Klappe“.
  Halten öffnet wie überall das Gebäudemenü.
- Zu: keine Säule, keine Glocke, halbe Erzeugung. Umschalten dauert 1,5 s (Klappe schwingt, Säule fällt in sich zusammen bzw.
  baut sich auf).
- **Warum es die Klappe gibt:** Ab M7 schrauben sich Aschesegler in jeder Säule hoch, auch in der eigenen, also **direkt über der
  Insel**. Offen heißt: Segler kreisen nah und gut treffbar über den Türmen, stoßen aber sofort herab. Zu heißt: Segler müssen von
  Riffsäulen 45–110 m draußen anfliegen (länger unterwegs, schwerer zu treffen), und die Insel verliert Energie und Glocke. Keine
  Stellung soll dominieren (V9).
- HUD: kleines Klappen-Zeichen am Gebäude-Lebensbalken (offen = Flamme, zu = Riegel). In der Weiche steht bei „Wartung“ nichts Neues.

### 6.4 Mission 6 „Schlotfeuer“ – das neue Element und warum
**Flaute zwingt zum Umbau.** Am Kesselgrund (J) wird die Flaute von Welle zu Welle tiefer (`windMean` 0,45 → 0,40 → 0,35 → 0,30).
Die Windräder verlieren, der Steigschlot trägt. Das Relikt I1 (Kristall-Steigschlot) liegt am Aschhafen offen da, und der erste
Steigfund enthält ebenfalls einen. Die Mission lehrt drei Dinge: (1) der Schlot als Erzeuger, (2) die Glocke über dem Herzstein,
(3) Steigstöße in W4.

**Ablauf:**
1. Ankunft an J ⇒ Ruhe **90 s** (Stufe 1). Einmal-Hinweis 5 s Echtzeit: „Flaute – baue einen Steigschlot auf einen Sockel“
   (nur wenn ein Schlot-Relikt im Gürtel oder in der Truhe liegt, sonst: „Flaute – spar Energie für die Wellen“).
2. Wellen W1–W4 mit Ruhe 40 s dazwischen. W1–W3 Stufe 2 ohne Steigstoß über der Insel (die Riffsäulen pulsieren schon), W4 Stufe 3.
3. Sieg nach W4 ⇒ „Das Feuer hält“. J–K und I–K werden frei.
4. Niederlage wie M3 (Checkpoint je Welle mit Flaute-Stand).

| Welle | Gruppen (t · Richtung · Inhalt) | gesamt | Härte | Flaute | Belohnung |
|---|---|---|---|---|---|
| 1 | 0 s · 200° · 8 S + 2 B; 12 s · 240° · 4 S | 12 S, 2 B | 2,25 | 0,45 | +30 E |
| 2 | 0 s · 30° · 8 S + 4 B; 18 s · 330° · 6 S + 2 B | 14 S, 6 B | 2,3 | 0,40 | Relikt `vent:glut` |
| 3 | 0 s · 120° · 10 S + 4 B; 15 s · 300° · 6 S + 4 B | 16 S, 8 B | 2,4 | 0,35 | +40 E |
| 4 | 0 s · 250° · 8 S + 6 B; 15 s · 70° · 8 S + 6 B; 30 s · 160° · 4 S | 20 S, 12 B | 2,45 | 0,30 | Relikt `pylon:glut` + **Sieg** |

(Stand `tuning.ts` nach Messung V6/V7, Stufe 2: Mit dem Entwurf – 1/3/4/6 Bomber, Härte 1,55–1,7 – hielt die M6-Insel mit Schlot 94 %
Herz und ohne Schlot 10/10; daher Bomber × 2 und Härte × 1,45.)

- Pool 24, höchstens 24 Gegner zugleich (W4 = 26 Plätze gestaffelt, die dritte Gruppe erscheint erst, wenn Plätze frei sind).
- **Rechnung:** M5-Insel (M7 Harness `M5_ISLAND`) **ohne** Schlot in Flaute 0,30: Windräder ≈ 0,45 E/s je Stück. Mit 1 Schlot statt
  1 Windrad ≈ +1,15 E/s ⇒ in W4 (≈ 90 s Angriff) ≈ +100 E, das sind ≈ 400 Turm-Schüsse. Messziele V5–V7.

---

## 7. Mission 7 „Hohe Kerne“ und der Aschesegler (`missions.m7`, `enemies.soarer`)

### 7.1 Das neue Element und warum
**Ein Gegner, der dieselbe Luft nutzt wie der Spieler.** Aschesegler haben keinen Antrieb. Sie müssen in Säulen Höhe gewinnen, bevor
sie angreifen können. Damit wird die Thermik zum Schlachtfeld: Säulen nahe der Insel (Steigschlot) holen sie heran, Steigstöße
bringen sie ins Taumeln, und wer sie im **Kreisen** trifft, trifft leicht. Im **Sturz** sind sie kaum zu erwischen.

### 7.2 Der Aschesegler (eigene Form, 12.4)
| Wert | | Bemerkung |
|---|---|---|
| HP | 45 (× Härte) | zwischen Schwärmer (30) und Bomber (480) |
| Gleitflug | 13 m/s, Sinken 2,5 m/s außerhalb von Säulen | Pool-Platz 1 |
| Kreisen in Säule | Radius 10 m, 7 m/s waagrecht, Steigen = `lift(r)` (wie Gleiter), Kurvenrate konstant | **leicht treffbar**: Automatik-Trefferquote gegen kreisende Segler wie gegen Bomber |
| Kipphöhe | Herzstein-Oberkante + 40 m (± 6, Los) | dann Sturz |
| Sturz | 32 m/s auf das Ziel, Abwurf eines **Glutpfeils** in 10 m Höhe (40 Schaden × Gegner-Schaden, Splitter r 2,5 m), dann Abfangen und Gleiten zur nächsten Säule | **schwer treffbar** (schnell, steil); Messziel V10 |
| Ziel | im Glutriff: Steigschlot > Generator > Windrad > anderes Gebäude; in M7: zuerst ein **ungeborgener Glutkern** (7.3), sonst Gebäude | nie Herzstein, nie Figur, nie Gleiter |
| Steigstoß | im Kern während eines Stoßes: **Taumeln 2 s** (kein Steigen, Rollen, 0 Ausweichen, Trefferkugel × 1,3) | Belohnung für Lesen des Rhythmus; Zeitlupe lohnt hier |
| Kein Aufwind erreichbar | nach 25 s ohne Säule: Abdrehen und Verschwinden (zählt als entkommen) | kein endloses Kreisen außerhalb des Glutriffs |
| Abschuss-Bonus Zeitreserve | +0,5 s | (Schwärmer 0,25, Bomber 1,0) |
| Erscheinen | **von unten**: aus 60–90 m unter der Inselkante, gleiten schräg zur nächsten Säule | „Sie steigen aus der Glut“ |

- **Wechselwirkung Klappe (6.3):** Ein Segler wählt die Säule mit der kürzesten Zeit bis zur Kipphöhe, also meist die eigene
  Schlotsäule, falls offen und ≤ 90 m entfernt. Messziel V9.
- **Hagelturm** trifft kreisende Segler gut (Gruppen in derselben Säule, `groupMin` 2).
- Die Gleiter-Bergung ist gefährlich: Segler greifen den Gleiter nicht an, aber Schwärmer behalten ihre Gleiter-Aggro (M3).

### 7.3 Ablauf und Glutkerne
Auf dem Basaltwald (L) stehen vier Basaltnadeln (20, 26, 32, 38 m über dem Plateau). Auf jeder glimmt ein **Glutkern**, eine Kugel
aus warmem Glas in einer Steinfassung, aus der die Räuber ihre Glutpfeile ziehen. Jede Nadel steht in einer eigenen Säule
(Kern 10 m, Rand 20 m).
- **Ziel:** **3 von 4** Kernen bergen. Kerne werden wie Relikte durch Berühren aufgenommen (Figur: fliegt sofort zum Herzstein und
  setzt sich in die Wiege, sichtbar als warmes Glimmen) oder mit dem Gleiter-Fanghaken (abgeliefert bei der Landung).
- **Segler wollen sie auch:** Ein Segler, der auf einer Nadel mit ungeborgenem Kern kippt, stößt **auf die Nadel** und packt den
  Kern. Er trägt ihn 12 s lang mit Sinken 1 m/s davon (Kern am Segler sichtbar, Richtungsmarker). Wird er in dieser Zeit
  abgeschossen, sinkt der Kern an einem Ascheschirm langsam (1,5 m/s) und kann erneut geborgen werden. Sonst ist er weg und **wächst
  nach 90 s auf der Nadel nach** („Das Riff glüht nach“). So gibt es keine Sackgasse.
- **Wellen** laufen, bis 3 Kerne geborgen sind. Dann folgen 12 s Ruhe und eine **Schlusswelle** (Stufe 3), danach Sieg
  „Die Kerne glühen in Driftholm“. K–L→L–M (Mission 8) wird frei.
- **HUD:** Wellenzeile „Hohe Kerne · Kerne 1/3 · Welle 2 in 0:30“ (Touch: „Kerne 1/3 · W2 0:30“). Ein geraubter Kern blinkt als
  Marker mit Restzeit-Ring.
- **Belohnung der Kerne:** Jeder geborgene Kern gibt +40 E und +1 s maximale Zeitreserve **für die Dauer der Mission** (nicht
  dauerhaft, der Kniff-Fortschritt bleibt bei 12/12). Das ist die strategische Zeitlupe für die Schlusswelle.

| Welle | Gruppen (t · Richtung · Inhalt) | gesamt | Härte |
|---|---|---|---|
| 1 | 0 s · unten · 4 Segler; 10 s · 220° · 8 S | 8 S, 4 G | 2,3 |
| 2 | 0 s · unten · 6 G; 15 s · 40° · 8 S + 4 B | 8 S, 4 B, 6 G | 2,4 |
| 3 | 0 s · 120° · 8 S + 4 B; 10 s · unten · 6 G; 25 s · 300° · 6 S + 2 B | 14 S, 6 B, 6 G | 2,3 |
| 4+ | wie 3, Härte +0,05 je Wiederholung (höchstens 16 Wellen) | | |
| **Schluss** | 0 s · unten · 8 G; 10 s · 180° · 8 S + 6 B; 20 s · unten · 4 G | 8 S, 6 B, 12 G | 2,55 |

(Stand `tuning.ts` nach Messung V8–V10; W3 ist bewusst weicher als W2, siehe „Warum (V8)“ unten.)

(G = Aschesegler, „unten“ = Erscheinen unter der Inselkante, Richtung je Gruppe aus dem Los.)

- **Ruhe:** erste 90 s, dazwischen **50 s** (Lead-Entscheidung V8, vorher 35 s). Kerne lassen sich **auch in der Ruhe** bergen. Die
  Segler der nächsten Welle erscheinen dann aber mit der Vorwarnung schon an den Nadeln. Die Ruhe ist die sichere, aber knappe
  Gelegenheit (Rechnung: Figur mit Jetpack + Säule ≈ 25–40 s je Kern inklusive Rückweg; Gleiter ≈ 20 s für 2 Kerne).
- **Kerne wachsen in den Ruhen nach (Lead-Entscheidung V8):** Zu Beginn glüht nur der unterste Kern (20 m). Die übrigen reifen der
  Reihe nach, je einer **15 s nach Beginn der Ruhe nach Welle 1, 2 und 3** („Ein Glutkern ist nachgewachsen“). Mit dem Aufglühen
  kreisen **2 Segler geplant** aus dem Glutdunst heran (32 m über dem Plateau, um die Nadel verteilt, gleich in ihrer Säule): ein Wettlauf in der Ruhe –
  wer zögert, verliert den Kern an einen Sturz. Der vierte Kern ist die Reserve nach einem Raub. Bis zu ihrer Welle „schlummern“
  die Kerne (im Speicherstand als Nachwachsen mit Sonderwert, kein neues Feld).
- **Rechnung Dauer (neu):** 90 s Ruhe (Kern 1) + W1 + 50 s Ruhe (Kern 2) + W2 + Ruhe (Kern 3, dann 12 s) + Schlusswelle ⇒ ohne Raub
  ≈ 7,5 min, mit einem verlorenen Kern eine Welle mehr ⇒ ≈ 9–10 min. Messziel V8 (7–10 min).
- **Warum (V8):** Mit allen vier Kernen von Beginn an und 25–35 s Ruhen war die Mission nach ≈ 5,5 min vorbei (zwei Kerne in der
  ersten Ruhe, einer in W1), die Wellen selbst sind nach ≈ 1 min geräumt. Härter machen allein hätte die Dauer kaum verlängert, nur
  das Herz geleert. Das Nachwachsen gibt jeder Ruhe ein Ziel und dem Raub einen festen Takt (Raubdruck bleibt: Ø 1,3 geraubt), die
  Wellen behalten ihre M6-artige Härte. W3 (nur noch nach einem Raub nötig) ist auf Härte 2,3 gesenkt, damit ein Raub die Mission
  verlängert, aber selten kippt.

---

## 8. Mission 8 „Aschestrom“ und die Krampe (`missions.m8`, `enemies.clamp`)

### 8.1 Das neue Element und warum
**Ein Feind, der den Spieler aus dem Turm holt.** Die Krampe landet auf einem Gebäude und legt es still. Türme schießen nicht auf
eigene Gebäude, also muss der Spieler **hinlaufen und sie abhebeln**. Damit wird die Absicht der GDD-„Entermannschaft“ ohne
Figurenkampf und ohne Personen eingelöst: Bleibe ich im Turm oder laufe ich los? Die Passage (Fahrt unter Beschuss wie M3) gibt
der Wahl Takt. Der Fahrthebel bestimmt, wie lange man im Aschestrom ist.

### 8.2 Die Krampe (eigene Form, 12.4)
| Wert | | Bemerkung |
|---|---|---|
| HP im Flug | 50 (× Härte), Trefferkugel 1,0 m | Pool-Platz 1 |
| Anflug | in **Trauben zu 3** (Formation 3 m), 10 m/s, leichtes Pendeln; nicht auf den Gleiter | gut für Hagelturm und bemannten Turm |
| Ziel | Steigschlot, dann der **bemannte** Turm, dann der **Pylon** (Kuppel fällt aus, solange sie sitzt), dann Generator, Turm, Windrad; je schon festgekrallter oder anfliegender Krampe rückt ein Ziel 1,5 Ränge nach hinten (Trauben verteilen sich); nie Herzstein (Lead-Entscheidung Stufe 4a: mehr Wirkung statt nur härterer Bomben) | holt den Spieler aus dem Turm |
| **Festkrallen** | landet auf dem Dach (Haltepunkt je Modell). Gebäude **blockiert**: keine Erzeugung, kein Feuer, keine Kuppel, keine Ladung; 3 HP/s Schaden | Zustand im Lebensbalken: Krallen-Zeichen, Gebäude flackert kalt-türkis |
| **Lösen** | Figur ≤ `interactRange` (2,6 m), **E halten 0,8 s** (Gamepad Y, Touch Kontextknopf „Lösen“ halten). Die Krampe springt ab, taumelt und fällt in die Wolken (kein Knall, kein Abschuss-Bonus) | auch im bemannten Turm möglich? **Nein** – aussteigen (E) |
| Kuppel | In einer **überladenen** Kuppel (Vorrang Schild, M3.1) **gleitet sie ab** (kein Festkrallen) und sucht ein anderes Ziel außerhalb; normale Kuppel: dämpft nur ihren Schaden | Vorrang bekommt im Glutriff eine neue Bedeutung (V13) |
| Gleichzeitig | höchstens ~~4~~ **8** festgekrallt (Korrekturrunde 4c, 8.4); weitere kreisen über dem Ziel | Lesbarkeit |
| Abschuss im Flug | normaler Abschuss, +0,25 s Zeitreserve | |

### 8.3 Ablauf (Teilstück L–M, 900 m)
- Mechanik wie Mission 3 (Passage, `missions.m3`): Wellen kommen an festen **Streckenmarken**, das Tor liegt bei 780 m. Wer das Tor
  erreicht, ist durch: Die laufende Welle endet mit der Ankunft, Sieg „Aus der Asche“.
- **Aschestrom:** Glutstufe 2 auf der ganzen Strecke. Riffsäulen alle 120 m dicht an der Strecke (40–60 m), Sicht wie Stufe 2.
- **Fahrthebel:** Volle Fahrt ≈ 65 s bis zum Tor (wenige Wellen, aber kaum Zeit zum Lösen zwischen den Trauben), Fahrt ≈ 98 s,
  Treiben ≈ 195 s (alle Wellen, viel Zeit zum Lösen, mehr Schaden). Kosten wie M5.

| Welle | Streckenmarke | Inhalt | Härte |
|---|---|---|---|
| 1 | 40 m | 6 S; 10 s später 1 Traube (3 K) von vorn | 1,6 |
| 2 | 200 m | 8 S + 1 B; 2 Trauben (je 3 K) von beiden Seiten | 1,6 |
| 3 | 380 m | 4 G (aus der Asche); 2 Trauben; 6 S | 1,65 |
| 4 | 560 m | 8 S + 2 B; 3 Trauben gestaffelt (0/12/24 s) | 1,7 |
| 5 | 700 m | 6 S + 2 B; 2 Trauben; endet am Tor | 1,75 |

(K = Krampe.) Belohnungen: W2 `turret:glut`, W4 `generator:glut`, Sieg +60 E und Relikt `vent:crystal`, falls kein Schlot im Besitz.

- ~~**Kein Scheitern durch Blockade allein:** … Das Risiko ist der Ausfall, nicht die Zerstörung.~~ **Ersetzt durch 8.4
  (Lead-Entscheidung Korrekturrunde 4c):** Blockierte Gebäude erholen sich sofort nach dem Lösen; eine **sitzen gelassene** Krampe
  zerstört ihr Gebäude aber (Schaden steigt mit der Haltedauer) und springt dann zum nächsten.
- **Rechnung:** Je Traube Ø 1,5 Landungen ohne Kuppel; bei Fahrt ≈ 8 Trauben ⇒ ≈ 12 Landungen. Lösen kostet einschließlich Laufweg
  ≈ 4–7 s je Krampe. Messziele V11–V13.

### 8.4 Korrekturrunde 4c – Lösen muss sich lohnen (Lead-Entscheidung nach QA/Review, `enemies.clamp`)
**Befund (Messung Stufe 4a/4b):** `ignore` (nie lösen) gewann bei Fahrt 10/10 (V12-Ziel 3–7/10), die Blockade-Zeit `free`/`ignore`
lag bei 62 % (Ziel ≤ 40 %), und Vorrang Schild brachte +35 Pp Herz gegenüber Abwehr (V13). Ursachen: (1) 3 HP/s zerstören in
einer Welle kaum ein Gebäude; (2) mit höchstens 4 Krallungen war der Pool mit `ignore` schnell voll – weitere Krampen kreisten
harmlos, der Pylon blieb frei; (3) die ermüdete Überladung (`boostEff` 0,5) lag genau auf `repelBoost` 0,5 – die Kuppel stieß
Krampen dauerhaft ab, Schild war ohne Gegenleistung besser.

**Regeln (neu):**
| Regel | Wert (`tuning.ts`) | Warum |
|---|---|---|
| Schaden steigt mit der Haltedauer | ab `rampDelay` 25 s je s um `rampPerSec` 0,6 × Grundschaden, höchstens `rampMax` 8× | wer bald löst, verliert wenig; eine sitzen gelassene Krampe zerstört ein unbeschädigtes Gebäude (250–300 HP) in ≈ 35–45 s. Früher Anstieg (10 s) ließ Treiben auf 0/10 fallen (Energie-Kollaps) – 25 s gibt Zeit für den Laufweg |
| Stapeln | je weitere Krampe am selben Gebäude +`stackMul` 25 % | mehrere Krampen auf einem Gebäude sind dringender |
| Sprung | zerstört eine Krampe ihr Gebäude, löst sie sich und fliegt (gleiche Welle, zählt nicht neu) das nächste Ziel an – höchstens `hopMax` 1-mal, danach fällt sie ab; Abriss, Bombe, Missionsende: fällt ab wie bisher | ohne Sprung „befreite“ die Zerstörung die Krampe – ignorieren wäre wieder billig (ohne Sprung gemessen: V12 7/10, Schild − Abwehr +30 Pp); ein Sprung genügt, Ketten über die ganze Insel braucht es nicht |
| Höchstzahl | `maxAttached` 8 (vorher 4) | mit 4 war der Pool bei `ignore` gesättigt, weitere Krampen schadeten nicht |
| Abgleiten | `repelBoost` 0,6 (vorher 0,5) | nur die **frische** Überladung (`boostEff` 1) stößt ab; die ermüdete (0,5) dämpft nur noch. Schild bleibt eine Antwort auf eine Traube, keine Dauerlösung |
| Lösen | die am längsten sitzende Krampe zuerst; Halten in **Spielzeit** (Zeitlupe/Schnell wirken wie auf die Krampe); Reichweite im **Raum** zum Gebäude-Zylinder (auch vom Dach, aus der Luft per Jetpack, am Schlot) | Review 2, QA L1 |
| Schlot mit Krampe | Säule und warme Glocke aus, solange eine Krampe sitzt | QA L1: Blockade gilt vollständig |
| Halle mit Krampe | Nachbau und Flicken mit Grundwerten; die Gleiter-HP (Glut-Halle 150) werden **nicht** gekürzt | Review 1: kein dauerhafter Verlust durch eine kurze Blockade |
| Statistik | Krampen zählen nie als „entkommen“ (gelöst, abgefallen, abgedreht) | QA L6 |

**Herz-Differenz Schild vs. Abwehr (V13, Lead: ≤ 15 Pp):** Mit `repelBoost` 0,6 kostet Vorrang Schild Abwehr (Türme schwächer),
hält Krampen aber nur in der frischen Überladung fern. Gemessen 4c siehe 17.2.

**Ausnahme Mission 9 (Abweichung, Lead entscheidet; `missions.m9.clampRamp` false):** In „Kalte Siegel“ ist die Figur bauartbedingt
30–60 s je Siegel im Gleiter unterwegs. Mit Anstieg und Sprung zerstörten die Krampen einer Traube in dieser Zeit Schlot, Generatoren
und Pylon; V14 fiel von 10/10 auf 5–6/10 (Messung 4c, immer in der Schlusswelle, Energie 0). Da die M9-Härte bis zum Playtest bleibt,
gilt in M9 der feste Grundschaden von Stufe 4b (kein Anstieg, kein Sprung, Stapeln ohne Wirkung); Blockade und Lösen wie überall.

---

## 9. Mission 9 „Kalte Siegel“ und die Schwingenhalle (`missions.m9`, `build.buildings.hangar`)

### 9.1 Schwingenhalle – Idee
Eine Halle aus Holzspanten und Segeltuch, die **Gleiter schnell nachbaut und am Steg flickt**. Sie kostet einen Sockel und bringt
keinen Schaden und keine Energie, nur **Flugzeit**. Das ist genau das, was M9 und M10 verlangen (GDD 2 nennt den Hangar als Gebäude).

| | Kristall | Glut |
|---|---|---|
| Kosten / Bauzeit / HP | 45 E / 10 s / 260 | 45 E / 10 s / 390 |
| Gleiter-Nachbau (heute 30 E / 20 s) | **15 E / 6 s** | 10 E / 4 s |
| Flicken am Steg (Gleiter gelandet) | 12 HP/s, 0,1 E je HP (Kreis Wartung) | 20 HP/s |
| Gleiter-HP | 120 (unverändert) | **+30** (150) |
| Höchstzahl | 1 | |
| Collider | r 1,6, Höhe 3,2 | |
| Sockel | alle | |

- Ohne Halle: Nachbau wie bisher (30 E / 20 s), Flicken nur über Wartung (M3.1).
- **Entscheidung:** Ein Sockel für Flugzeit gegen einen Turm, Generator oder Schlot. In M9 (Siegel nur mit dem Gleiter) und M10
  (Phase 2 nur mit dem Gleiter) wiegt das schwer, sonst wenig. Messziel V15: nicht dominant.

### 9.2 Mission 9 – das neue Element und warum
**Ein Rätsel in der Luft, während die Insel allein steht.** Am Siegelriff (M) schweben drei Siegelfelsen, Ruinen alter
Riff-Bewohner (nur Steine, keine Figuren), aus denen die Esse ihre Glut zieht. In jedem steht ein **Siegelring** (Steinring,
Innenradius 6 m) **mitten in einer Säule**. Ein Siegel schließt sich, wenn der Gleiter den Ring **von unten nach oben**
durchfliegt, getragen vom Aufwind. Ein waagrechter Durchflug zählt nicht (Ring leuchtet kurz rot-kalt: „Von unten, mit der Glut“).

| Siegel | Lage (vom Heimat-Mittelpunkt) | Ringhöhe | Säule | Besonderheit |
|---|---|---|---|---|
| Ost | 70 m, 80° | +10 m | Kern 12 / Rand 24 | einfach, zuerst gezeigt |
| Süd | 95 m, 200° | **−40 m** | Kern 12 / Rand 24 | unter der Inselkante, Rückweg über die Säule |
| Nord | 110 m, 330° | **+55 m** | Kern 10 / Rand 20, steigt nur im **Steigstoß** bis zum Ring | Rhythmus: Stoß abwarten, dann einfliegen |

- **Ablauf:** Ruhe 90 s ⇒ Wellen W1–W4 (Ruhe 30 s). Siegel können jederzeit geschlossen werden, Reihenfolge frei. Ein geschlossenes
  Siegel verlöscht (Glut aus, Ring kalt-grau) und **schwächt die folgenden Wellen**: je Siegel −2 Schwärmer und Härte −0,05 (sichtbare
  Belohnung). Sind alle 3 zu: nach der laufenden Welle 12 s Ruhe, dann Schlusswelle, dann Sieg „Die Glut weicht“. M–N wird frei.
- **Ohne Siegel keine Sackgasse:** Nach W4 wiederholt sich W4 (Härte +0,05) bis alle drei Siegel geschlossen sind. Die Insel wird
  von Welle zu Welle stärker beansprucht. Der Druck ist da, eine Falle ist es nicht.
- **Segler jagen den Weg:** In M9 sind 40 % der Segler „Wächter“: Sie kreisen in den Siegelsäulen und stoßen nicht auf die Insel,
  sondern **sperren** den Ring. Ein Wächter im Ring lässt den Durchflug nicht zählen. Sie sind leichte Ziele für das Gleiter-MG
  (kreisend). Die Insel ist derweil unbewacht, was die Automatik gut übernimmt.
- **HUD:** Wellenzeile „Kalte Siegel · Siegel 1/3 · Welle 2 in 0:25“ (Touch: „Siegel 1/3 · W2 · 0:25“, QA L7). Siegel-Marker am Rand
  (wie Kern-Marker) mit Höhenpfeil ▲/▼ (Korrekturrunde 4c, QA M3: bezogen auf die Kamera, ab `ui.sealArrowDy` 4 m; der Ring-Marker
  dreht sich nicht mit).
- **Korrekturrunde 4c:** Durchflug zählt nur im Steigflug mit Steigwinkel ≥ `missions.m9.minClimbDeg` 15° (Review 6; flach ⇒ „Steil
  von unten, mit der Glut“); der Kreuzungspunkt wird auf der Ringebene interpoliert (auch große Schritte). Der Ring liegt waagrecht
  in genau dieser Ebene (Bild = Logik). Die Schlusswelle von M9 läuft auf **Glutstufe 3** (QA M5). Nach dem Sieg bleiben alle Ringe
  kalt. Aussehen: alte Steinruine – behauene Segmente mit Fugen, eins abgesackt, eins angeschlagen, Moos/Asche, Glut nur in den
  Fugen, Siegelfelsen mit einem ganzen und einem abgebrochenen Pfeiler (beide Stile; neu mit Atlas-Texturen). Aufleuchten bei „Blitze
  dämpfen“ gekappt und ohne Weiß (QA L5).

| Welle | Inhalt (Richtungen aus dem Los) | Härte | Belohnung |
|---|---|---|---|
| 1 | 10 S + 2 B; 4 G (2 Wächter) | 1,6 | +40 E |
| 2 | 12 S + 2 B; 1 Traube K; 4 G (2 W) | 1,65 | Relikt `hangar:crystal` (falls keiner im Besitz, sonst `vent:glut`) |
| 3 | 12 S + 2 B; 2 Trauben K; 6 G (2 W) | 1,7 | +40 E |
| 4 (+) | 12 S + 2 B; 2 Trauben; 6 G (3 W) | 1,75 (+0,05) | +20 E |
| **Schluss** | 10 S + 2 B; 1 Traube; 6 G | 1,75 | Relikt `generator:glut` + **Sieg** |

- **Rechnung:** Ost ≈ 30 s, Süd ≈ 45 s (unten, Rückweg in der Säule), Nord ≈ 40–60 s (Stoß abwarten). Mit 1–2 Gleiter-Verlusten
  und Nachbau ⇒ ≈ 3–4 min Flugzeit, verteilt auf 2–3 Wellen ⇒ Mission ≈ 9–12 min (V14).
- **Umsetzung Stufe 4b (Abweichung nach Messung V14/V15, `tests/sim/m9m9.test.ts`):** Härte je Welle −0,05 gegenüber dem Entwurf,
  Bomber in W2–W4 und Schluss auf 2 (Entwurf 3/4/4/6), Schlusswelle mit 1 Traube. Grund: Die Insel steht in M9 ohne Figur
  (Gleiter unterwegs), mit dem Entwurf verlor der Siegel-Bot 4–7 von 10 Läufen, fast immer in der Schlusswelle durch Bomben.
  Wächter entstehen mit dem Wellenbeginn unter dem Ring (`enemies.soarer.guard`: Ring r 3,5 m, Auf/Ab 1,2 m, steigen 4 m/s, höchstens
  `guardMax` 2 je Ring), zählen zu keiner Welle (die Welle endet ohne sie) und drehen ab, sobald ihr Siegel zu ist oder die Mission
  endet. Der Siegel-Bot fliegt einmal je Wellenzyklus (Ruhe bzw. Welle ohne Bomber in 80 m und ≤ 4 Gegnern), schießt die Wächter
  am Ring ab und holt das letzte Siegel (es ruft die Schlusswelle) erst ab 60 % Herz; Verlustwahrscheinlichkeit 10 % je Flug + 30 %
  je Wächter.
- **Messung (Seeds 1–10):** V14 mit Halle: Sieg 10/10, Dauer Ø 7,5 min, Herz Ende Ø 94 % (Minimum Ø 82 %), Gleiter-Verluste Ø 1,2
  (Nachbau Ø 5 s). V15 Turm statt Halle: Sieg 10/10, Ø 8,1 min, Herz Ø 94 % (Differenz 0,1 Pp), Verluste Ø 1,2 (Nachbau Ø 16 s,
  Wiederholwellen Ø 0,3). „Nie fliegen“: 0/10, im Schnitt 2,5 Wiederholwellen bis zum Verlust (keine Sackgasse, Druck steigt).
  **Abweichung V14:** Dauer unter 9–12 min – die Dauer ergibt sich aus Ruhe 90 s + 4 Wellen; der Bot schließt Ost schon in der ersten
  Ruhe. Längere Ruhen (`calmBetween` 40) verkürzten die Dauer nicht (der Bot fliegt früher). Ein menschlicher Spieler braucht für die
  Flüge (Rückweg Süd, Stoß Nord) deutlich länger als der Bot; Abgleich im Playtest. Die Halle lohnt sich messbar nur über die Nachbauzeit
  (5 s statt 16 s), nicht über Sieg oder Herz – im Sinne von V15 „nicht dominant“.

---

## 10. Mission 10 „Die kalte Esse“ (`missions.m10`, `enemies.forge`)

### 10.1 Das neue Element und warum – klar anders als der Sturmträger
| | Sturmträger (M5) | **Glutesse (M10)** |
|---|---|---|
| Lage | kreist um die Insel in Turmreichweite | **steht still, tief unter der Insel** (außer Turmreichweite) |
| Verwundbar | immer (Teile), Reihenfolge frei | nur im **Atemfenster** (Rhythmus 40 s, auf den Musiktakt gelegt) |
| Wer trifft | Türme (bemannt + Automatik), Kettenblitz | Phase 2 **nur der Gleiter**, Phase 3 Türme + Gleiter |
| Bedrohung | Bombenteppich, Blitzruf, Schwärmer aus der Luke | **Schlackenbögen von unten** (Bodenmarker), Segler aus den Schloten, Krampen-Trauben |
| Bewegung des Spielers | Turm-zu-Turm, Zeitlupe für die Luke | **Sturzflug hinunter, Säule hinauf** (Thermik als Aufzug), Zeitlupe für das Fenster |
| Höhepunkt | Sinkflug in Phase 3 | **Aufstieg**: die Esse steigt neben die Insel, alle Systeme gemeinsam |

Die Esse führt alle Elemente des Kapitels zusammen: Thermik (Weg zum Ziel), Steigschlot (eigener Aufzug, 10.4), Segler, Krampen,
Hagelturm (fängt Schlacke), Schwingenhalle (Gleiter-Nachschub).

### 10.2 Die Glutesse (eigene Form, 12.4)
Eine Räuber-Schmiede in Gestalt einer **umgedrehten, gestuften Glocke** aus kaltem Schiefer-Guss, 46 m Durchmesser, 38 m hoch. Oben
sitzt eine Krone aus drei schrägen Schloten, an den Flanken hängen vier **Blasebälge** (Faltenbälge aus Schuppenblech mit türkiser
Membran), unten pulsiert der **Kaltherd** (kalt-weiß-türkis). Sie brennt **kalt**: Wo das Riff warm-orange glüht, leuchtet die
Esse fremd türkis. Freund und Feind sind so auf einen Blick getrennt (ART-DIRECTION 6). Keine Besatzung, keine Fenster mit
Gestalten. Sie baut die Flugmaschinen der Räuber, das ist die Erzählung, nicht die Regel.

| Teil | HP (× Missionshärte) | Trefferkugel | Regel |
|---|---|---|---|
| **Blasebalg** × 4 (N/O/S/W) | je 700 | r 3,5 | nur im **Atemfenster** offen (Membran sichtbar). Zerstört: Glühen ab dem **nächsten Zyklus 1 Takt** kürzer (Korrekturrunde, Lead: das Taktraster hat Vorrang vor „−3 s“), je Schlackenbogen −1 Brocken, +30 E, +2 s Reserve |
| **Schlote** × 3 | unverwundbar | – | werfen Schlacke, setzen Segler aus |
| **Kaltherd** | 3200 | r 5,0 | erst in Phase 3 offen. Lage: in der Schale **über dem Schalengrund** (Mitte 19 m unter der Oberkante, Grund bei ≈ 23,6 m); beim Aufstieg hebt er sich in die Mündung (Mitte 3 m über der Oberkante) – von Gleiter und Inselturm sichtbar und trefferbar (Korrekturrunde B1) |

- **Hülle:** Die Glocke ist ein **massiver Körper** mit geschlossenem Schalengrund. Schüsse, die die Wand oder den Grund treffen,
  prallen sichtbar ab (Funken); offene Teile (Bälge im Atem, Herd in Phase 3) sind aus der Hülle ausgespart. Die Hülle verdeckt
  auch die Sichtlinie der Automatik-Türme (wie die Insel). Ein Gleiter, über dem sich die Hülle hebt, wird hinausgeschoben.
- **Membran:** im Glühen glutrot, kurz vor dem Atem orange pulsierend, im Atmen **türkis** (klar unterscheidbar).

- **Lage Phase 1–2:** Mittelpunkt 70 m waagrecht von der Heimatmitte (Richtung aus dem Seed, nie unter dem Steg), Oberkante
  **−75 m** unter dem Herzstein-Fuß. Turm-Neigung (min −25°) reicht nicht hinab. Flugraum im Glutriff an N:
  `glider.boundsMinY` −60 → **−150** m (nur dort; 14.3).
- **Pool:** 6 Plätze (`forge.poolSlots`), es bleiben 18 für Begleiter.

### 10.3 Atem-Rhythmus und Angriffe (Phase 2)
- **Zyklus 40 s = 16 Takte** bei 96 BPM (2,5 s je Takt): **Glühen 27,5 s (11 Takte)** → **Atmen 12,5 s (5 Takte)**. Beginn immer
  auf einem Taktanfang der Musik (V23). Die Glühdauer wird **zu Zyklusbeginn eingefroren**: Zerstörte Bälge kürzen erst den nächsten
  Zyklus, je Balg um **1 ganzen Takt** (`bellowsGlowCutBars`), mindestens Vorwarnung + 1 Takt. Ein Balg, der im Atmen fällt, verkürzt
  das laufende Fenster nicht. Vorwarnung 2 Takte vor dem Atmen: Die Bälge blähen sich, **die Trommeln setzen mit der Vorwarnung aus**
  (nicht erst mit dem Atem), der Teppich schwillt an („einatmen“).
- **Glühen:** Bälge geschlossen (Panzer, Treffer prallen ab, Funkenspritzer als Rückmeldung).
  - **Schlackenbogen** alle 9 s: 3 Brocken (bei 4 Bälgen; je zerstörtem Balg −1, mindestens 1) fliegen von den Schloten in hohem
    Bogen **von unten** auf Gebäude oder freien Boden (Gewichtung wie Blitzziele M7 4.3, nie Herzstein, nie ≤ 4 m an der Figur).
    **Schlackenmal** 3,0 s vorher am Ziel: Ring aus drei nach innen zeigenden Kerben in Kreideweiß mit türkiser Füllung (eigene
    Form: nicht Bombenrot, nicht Blitz-Zickzack). Schaden 45 (× Gegner-Schaden), Splitter r 3 m. Kuppeln dämpfen. **Der Hagelturm
    schießt Brocken im Flug ab** (Flugzeit 4 s; Trefferkugel 1,2 m, 1 Salve genügt) – seine Bombenwache (M4) erkennt sie als Bombe.
  - **Segler** aus den Schloten: 2 je Glühen (sie steigen in den Riffsäulen auf).
- **Atmen:** Die vier Bälge öffnen sich, die Esse saugt Luft. Ein **Sog** zieht den Gleiter im Umkreis von 30 m sanft zur Esse
  (2 m/s², gut auszusteuern) – „sie atmet dich ein“. Er hilft beim Treffen und warnt vor dem Zu-nah-Kommen. **Kollision** mit der
  Esse: Gleiter-Aufprall wie Fels (M3, 15 Schaden), kein Sofort-Verlust.
- **Der Weg:** Sturzflug von der Insel über die Kante hinunter (Schwerkraft-Tausch ⇒ ≈ 40 m/s), Bälge im Vorbeiflug beschießen,
  dann in eine **Riffsäule** (2–3 liegen 30–60 m neben der Esse) oder die eigene Schlotsäule (10.4) und hinauf zur Insel.
  Ein Atemfenster reicht für ≈ 1 Balg bei gutem Anflug (MG 6 Schaden × 11 Schuss/s ≈ 67/s nominal, ≈ 50 % Treffer ⇒ ≈ 33/s;
  700 × 1,0 ⇒ ≈ 21 s). Also 1–2 Fenster je Balg, **8–10 Fenster** für alle vier (≈ 5–7 min).
- **Ermüdung (Notweg):** Ab dem **6. Atemfenster** steigt die Esse je Zyklus um 6 m (höchstens bis −45 m). Dann reichen bemannte
  Türme auf den Inselseiten zur Esse hin knapp hinab (−25° auf 60–70 m ≈ −30 m). Wer den Gleiter meidet, gewinnt sehr viel langsamer
  und unter mehr Schlacke (V17).

### 10.4 Steigschlot als Aufzug
Steht auf der Insel ein offener Steigschlot, reicht seine Säule in M10 **bis hinab zur Esse** (−150 m). Der Spieler hat damit einen
eigenen Aufzug direkt neben dem Steg. Belohnt wird, wer den Schlot aus M6 behalten hat. Aber: Segler nutzen ihn auch (6.3).

### 10.5 Phasen
| Phase | Beginn | Inhalt | Glut |
|---|---|---|---|
| Ruhe | Ankunft an N | 120 s; Hinweis „Die Esse atmet – im Atem ist sie verwundbar. Nur der Gleiter kommt hinab.“ | 1 |
| **1 Vorhut** | Ruhe vorbei | 10 S + 2 B; 6 G aus der Asche; 1 Traube K (Härte 1,7) | 2 |
| **2 Glutatem** | 20 s nach Phase 1 | Rhythmus 10.3; Begleitung je Zyklus 4 S (ab Zyklus 3 + 1 B); jeder 2. Zyklus 1 Traube K | 2 |
| **3 Aufstieg** | alle 4 Bälge zerstört | Die Esse steigt in 12 s neben die Insel (Mittelpunkt 80 m, Oberkante +5 m; Kamerafahrt 2 s, nicht bei „Bewegung reduzieren“). Der **Kaltherd** liegt offen, in Turmreichweite. Schlackenbogen alle 7 s (3 Brocken, keine Bälge mehr zum Schwächen), Segler 3 je 20 s, Trauben alle 30 s | 3 |
| **Sieg** | Kaltherd 0 | Die Esse erkaltet: Das Türkis erlischt von unten nach oben (3 s), Dampf, sie sinkt langsam in die Glut (6 s). **Fracht-/Beuteschirme** steigen mit dem Aufwind (Relikt-Beute) – keine Explosion von Personen, keine Besatzung. Glut → 1, Licht klart auf → Epilog (11) | → 1 |

- **Checkpoints** am Beginn jeder Phase (Esse-Zustand: Teil-HP; Phase 2 beginnt beim Laden mit „Glühen“, Takt 0).
  Herz-Untergrenze beim Laden **40 %** (wie M5, `checkpointHeartFloor`) – beim Laden des Spielstands ebenso wie bei „Welle
  wiederholen“. Der Esse-Stand (Teil-HP, Kampfzeit) gilt nur im Checkpoint der Esse-Welle; ein in der Ruhe gespeicherter Stand
  beginnt die Esse frisch.
- **Bedrohungs-Leiste** (oben Mitte, Maße wie M7 8.3): vier kleine Balg-Felder um ein großes Herd-Feld, darunter ein **Atem-Bogen**
  (füllt sich im Glühen, pulsiert im Atmen). Touch 240 × 10 px, ohne Überlappung (A29). Richtungsmarker am Rand zeigen offene Bälge
  mit ▼ (unter der Insel).
- **Zeitlupe:** Ein Atemfenster dauert 12,5 s (in Zeitlupe ≈ 42 s Echtzeit). Jeder zerstörte Balg gibt +2 s Reserve. Messziel V18:
  Zeitlupen-Anteil je Phase ≤ 15 %.
- **Rechnung Phase 3:** Kaltherd 3200 × 1,0. Bemannter Turm ≈ 90/s bezahlt, 2 Automatik ≈ 90/s, Gleiter ≈ 33/s ⇒ ≈ 30–45 s reine
  Feuerzeit, mit Schlacke, Krampen und Wartung ≈ 2–3 min. Gesamt Phase 2+3 ≈ 7–10 min (V16).

---

## 11. Abschluss Kapitel 2 und freies Spiel (`campaign.chapter2`)

- **Epilog-Tafel 2** (nach 6 s Sinken und Aufklaren), Titel **„Die Esse erkaltet“**, fünf eigene Zeilen im Märchenton (Entwurf):
  „Tief im Riff ist die kalte Glut erloschen. / Keine neuen Räuberschwingen steigen mehr aus der Asche. / Die Kerne aus dem Basaltwald
  wärmen jetzt euren Herzstein. / Wo die Glut warm bleibt, trägt sie euch hinauf, nicht hinab. / Driftholm treibt weiter – wohin ihr
  wollt.“
- **Statistik:** Spielzeit Kapitel 2 (Echtzeit ohne Pause), Missionen 10/10, Relikte x/18 (Arten = Gebäude-Varianten, die die Insel
  besitzt: gebaut, im Gürtel, in der Truhe), Abschüsse (davon Segler), Krampen gelöst, Esse-Zeit (läuft über Checkpoints weiter).
  Nach dem Sieg zeigt die Wellenzeile „Die Esse erkaltet“.
- **Knöpfe:** „Weiter frei spielen“ (vorausgewählt) · „Zur Himmelskarte“. Mission 10 lässt sich über N erneut beginnen (Infozeile
  „Die kalte Esse erneut“, ohne Einfluss auf den Kampagnenstand), ebenso M6–M9 an ihren Wegpunkten.
- **Wiederholungen (Korrekturrunde, Lead):** keine Relikte, Kniffe oder Energie aus Wellen erneut; je Sieg nur eine kleine feste
  Energie-Belohnung (`campaign.chapter2.replayReward` 25 E), Siegtafel statt Epilog. Das Flag `MissionData.replay` wird gespeichert
  (nur für eine schon gewonnene Mission ab M6, gehärtet). Im Pause-Menü **„Wiederholung abbrechen“**: Stand wie vor dem Start
  (Insel, Energie, Wegpunkt), ohne Strafe; „Mission neu beginnen“ startet dieselbe Wiederholung von diesem Stand.
- **Klang:** Heimkehr-Motiv vollständig mit Zupf, Glocke, Glas-Lead **und** Rohrblatt (alle drei Region-Leads einmal zusammen),
  danach 20 s Stille, dann Drift.
- **Danach:** Glutriff bleibt Stufe 1 (Thermik, Flaute). Hinterhalte auf K–L bleiben mit Seglern (erste Befahrung schon verbraucht –
  kein Farmen). Keine weitere Region wird angekündigt (offene Frage 8). `campaign.chapter2 = { done: true, doneAt, epilogSeen, stats }`.

---

## 12. Grafik (direkt im neuen Stil, M8)

### 12.1 Grundsätze
- Alle neuen Modelle entstehen mit dem M8-Bausatz (`kit.ts`, Werkstoff-Atlas, `enemyArt.ts`): **eine Baustufe = ein Draw-Call**,
  Gegner instanziert (Körper + Leuchtteile). Schnittstellen wie M8 19.2 (`ModelGeo` mit vier Baustufen, gleiche Drehpunkte).
- **Stil „Einfach“** (solange er besteht, 25 Frage 6): Jedes neue Modell bekommt eine schlichte Fassung aus denselben Grundkörpern
  mit Vertex-Farben (gleiche Silhouette, gleiche Collider). Neue **Formen** werden nur einmal entworfen.
- Signalfarben (Schlackenmal, Bombenkreis, Krampen-Zeichen, Atem-Bogen) werden nie texturiert (M8 8.4).
- **USK:** keine Gestalten in Fahrzeugen, keine Kanzeln, keine brennenden Figuren. Glutpfeile zünden nichts dauerhaft an (Funken 1 s).

### 12.2 Welt
| Asset | Neudesign | Technik | Budget (Dreiecke / DC) | eigene Form, weil … |
|---|---|---|---|---|
| **Glutfels-Ankerinseln** I–N | gleicher Bruchstück-Generator (M8 17), aber Oberseite **Asche** (grau-ocker, feine Rippen) statt Gras, Basalt mit **sechseckigen Säulenbrüchen** an den Abbruchkanten, Glutadern in Fugen (Leuchtzelle im Atlas, glimmt im Takt der Stufe) | `terrain.ts` + neues Material „Glutfels“ (Steigung: Asche/Basalt) | ≤ 22 k / 3 je Ankerinsel (Touch 14 k) | … die Säulenkanten ein eigenes Riff-Merkmal ergeben, das im Wolkenmeer und Sturmgürtel nicht vorkommt |
| **Basaltnadeln** (L, Hochfunde) | gestapelte Sechskant-Säulen, leicht verdreht, oben Plattform mit Steinfassung | Kit, InstancedMesh je Insel | ≤ 1,2 k je Nadel / 1 gesamt | … die Stapelform „gewachsen, nicht gebaut“ liest und die Spitze als Ziel klar ist |
| **Riffsäule** (Thermik) | flimmernder Zylinder ohne harte Kante (Fresnel-Ausblendung), Aschewirbel als aufsteigende Spirale aus 40 Flocken, Funkenkranz an der Basis; Stoß: Wirbel schneller, Funken dichter | 1 InstancedMesh Zylinder (16 Seiten, offen) + Flocken im Windlinien-Pool | 32 je Säule + Flocken / **2 gesamt** | … Aufwind sonst unsichtbar ist; die Spirale zeigt Richtung und Stärke ohne Pfeil |
| **Glutgrund** (tief unten) | Lava-/Aschekruste 300 m unter der Insel: verzerrte Schollen in vielen Größen, längs einer Fließrichtung gestreckt, zusammenhängend dunkel; nur in wenigen Strömungsbändern glühen unterbrochene Adern; Muster blendet mit dem Abstand zu einer weichen Fläche aus (kein Kachel-Moiré), Rauch/Dunst darüber, eigener dunklerer Nebel (Befund Stufe 3: Voronoi las wie gefliester Boden) | 1 Ebene, Node-Material (Rauschen, kein Bild) | 2 / 1 | … „Licht von unten“ eine Quelle braucht |
| **Glutkern** (M7) | Kugel aus warmem Glas mit innerem Glutfaden in dreiarmiger Steinfassung | Kit + Glow | ≤ 600 / 2 | eigenes Fassungs-Motiv |
| **Siegelring** (M9) | dicker Steinring mit eingelegten Messingrunen (Muster, keine Schrift), steht schräg in der Säule; offen glüht er innen warm, geschlossen ist er kalt-grau | Kit | ≤ 1,5 k / 1 je Ring | … ein Ring die Durchflug-Richtung sofort zeigt |
| **Steigfund-Bündel** | Kisten unter einem runden Ascheschirm (Tuch mit Brandlöchern), Seilnetz | Kit + Tuch (Vertex-Wind) | ≤ 1,2 k / 2 | wie M7-Sturmgut, aber Schirm statt Plane, weil es steigt statt treibt |
| **Himmel Glutriff** | Verlauf Dämmerviolett → Aschrosé → Glut am unteren Horizont; dünnere Wolkendecke unten (Lücken zur Glut) | Shader-Parameter; Wolken-Instanzen unten −40 % | 0 / 0 (spart Dreiecke) | – |

### 12.3 Gebäude (eigene Seite)
| Asset | Neudesign | Budget | eigene Form, weil … |
|---|---|---|---|
| **Steigschlot** | gedrungener, nach oben verjüngter Feldsteinschlot auf breitem Fundament, umlaufend drei Eisenbänder, oben eine schräg aufklappende **Messingklappe** an Scharnieren mit Gegengewicht (Stein an Kette), seitlich ein kleines Glutfenster aus Glas (Variantenfarbe), Holzleiter, Ascheschütte am Fuß | ≤ 5 k / 4 Stufen | … er als einziges Bauwerk „nach oben atmet“: breite Kehle + Klappe ergeben eine Silhouette, die sich klar vom Glutkessel (waagrecht, Schlot dünn) unterscheidet; offen/zu ist an der Klappe von weitem lesbar |
| **Schwingenhalle** | lange, niedrige Halle aus gebogenen Holzspanten (wie ein umgedrehter Bootsrumpf), mit Segeltuch **in Bahnen** (4 Bahnen mit Fugen und Saumleisten, Korrekturrunde 4c) bespannt und geflickt, offene Stirnseite mit Gleitschiene aus Messing, Flaschenzug mit Tau, Werkbank mit Ersatzflügel | ≤ 6 k / 4 | … der umgedrehte Rumpf das Motiv „hier wohnen Schwingen“ ohne Symbol erzählt und flach genug ist, um Turm-Schussfelder nicht zu verdecken |

### 12.4 Gegner
| Asset | Neudesign | Budget | eigene Form, weil … |
|---|---|---|---|
| **Aschesegler** | sehr breite, dünne Schwinge (Spannweite 7 m) aus Schieferrippen mit **türkiser Segelhaut**, kein Rumpf, nur ein schmaler Kiel mit Auge vorn; Flügelspitzen nach unten gebogen; im Sturz klappt die Schwinge halb an (Pfeilform) | ≤ 500 / 2 (instanziert) | … die flache, breite Fläche „gleitet ohne Motor“ zeigt und sich von Schwärmer (Sichel, klein) und Bomber (Buckel) im Umriss klar unterscheidet; Kreisen = offene Schwinge, Sturz = Pfeil |
| **Krampe** | kleine, kantige Klammer aus drei gebogenen Schieferzangen um eine türkise Kernkugel, drei Haltebeine; festgekrallt greifen die Zangen um die Dachkante. **Korrekturrunde 4c:** festgekrallt steht sie aufrecht auf vier Gelenkbeinen (Knie hoch, Krallen im Dach, `render.ember.clampLegs`) statt flach aufzuliegen (+1 instanzierter Draw-Call) | ≤ 300 / 2 (instanziert) | … eine Zange die Wirkung „hält fest“ erklärt; klein genug für 4 auf einem Gebäude ohne Formverlust |
| **Glutesse** | 12.2 / 10.2: gestufte umgedrehte Glocke mit Gussrippen, drei schräge Schlote mit Zackenkragen, vier Faltenbälge (Schuppenblech, türkise Membran), Kaltherd als facettierter Kristall unten (kalt, nicht Bernstein), Gürtel aus Krallen am Rand; keine Öffnungen mit Gestalten | **≤ 14 k Desktop / 9 k Touch**, ≤ 8 DC (Körper, Bälge, Schlote, Herd, Leuchtteile, Ringe, Marker) | … eine **stehende**, von unten kommende Form das Gegenteil des langen, kreisenden Sturmträgers ist; die Glocke liest als „Schmiede“, die Bälge als „atmet“ |

### 12.5 Effekte
| Effekt | Neudesign | Budget |
|---|---|---|
| Schlackenbogen | glühender Klumpen (türkis-weiß) mit kurzem Schweif, Spur aus Funken | Pool 12, 1 DC |
| Schlackenmal | Kreidering mit drei Kerben, türkise Füllung, wächst 3 s | Pool 6, 1 DC |
| Hitzeflimmern | nur an Säulenrändern, Brechung im Shader (Desktop), Touch: nur Flocken | 0 DC zusätzlich |
| Glutpfeil | schmaler Stachel mit Leuchtspur, Einschlag: kurzer Funkenkranz, kein Feuer | Pool 8, 1 DC |
| Krampe festgekrallt | kalt-türkises Flackern am Gebäude (Instanzfarbe), Kette aus 3 Funken | 0 DC |
| Atemzug der Esse | Ansaug-Schlieren (Windlinien-Pool, zur Esse hin) | 0 DC |

### 12.6 Budgets und Messpunkte
| Messung | Grenze Pixel 7 | Grenze Desktop |
|---|---|---|
| Dreiecke Totale J (Heimat + Ankerinsel + 4 Säulen + Schlot) | **≤ 270 k** | ≤ 400 k |
| Dreiecke M10 Phase 3 (Esse + 20 Gegner + Schlacke) | **≤ 270 k** | ≤ 400 k |
| Draw-Calls Totale (beide Lagen) | **≤ 520** | ≤ 520 |
| Glutriff-Zuwachs gegenüber Sturmgürtel-Totale (Draw-Calls) | ≤ +15 | ≤ +15 |
| gzip Stil-Paket (nachgeladen) | ≤ 60 kB gesamt | |

**Spar-Hebel** (Stand M8 r9: 262,6 k Pixel 7, nur 7 k Luft): im Glutriff **keine** Sturm-Objekte (Regen, Laterne, Blitzfänger-Effekte),
untere Wolken −40 % (spart ≈ 10–15 k auf Touch), Ankerinseln Touch 14 k statt 22 k, Basaltnadeln instanziert, Esse auf Touch 9 k.
Reicht das nicht: Grasbüschel der Heimat im Glutriff −20 % (Asche-Hauch kaschiert es). Messung `artInfo().tris` und
`renderInfo()` in drei Aufnahmen (J Ruhe, L–M Fahrt, N Phase 3).

---

## 13. Klang und Musik (M6-Systeme)

### 13.1 Rohrblatt-Lead (Region-Lead Glutriff, M6 6.3)
- **Klangrezept „reed“** (live im Sequencer, nicht gebacken): Pulswelle mit Tastverhältnis 0,28 (ungeradzahlig betonte Teiltöne,
  „hohl“), Tiefpass 900 Hz mit Hüllkurve (Anschlag 60 ms auf 1,6 kHz, Abfall 0,4 s), leichtes Atemrauschen (Bandpass 1,2 kHz,
  −24 dB), Vibrato 4,5 Hz ± 8 Cent nach 0,5 s. Lage **D2–A3** (73–220 Hz), eine Oktave unter der Flöte. Klingt nach
  Bassklarinette/Fagott, ist aber eine eigene Synthese.
- `music.regionLead.ember = 'reed'`. In der Ruhe spielt das Rohrblatt das Kernmotiv in Halben (tief, getragen), im Sturm-Zustand
  schweigt es oder setzt Ankertöne auf Zählzeit 1.
- **Glut-Puls** im Kampf: statt des Sturm-Pulses (M7) ein **Atem-Schwellen** des Teppichs über 2 Takte (Tiefpass 600 → 1400 Hz) alle
  4 Takte. In M10 Phase 2 folgt es dem Esse-Zyklus (10.3): Glühen = Trommeln + Ostinato, Atmen = Trommeln aus, Teppich schwillt,
  Rohrblatt hält den Grundton. Die Musik **ist** dort die Ansage.
- Kapitel-Tafel (2.2): Rohrblatt spielt das Motiv einmal allein. Epilog 2: alle drei Leads (11).

### 13.2 Ereignisse
Neue gebackene Länge ≤ **2,0 s** (Budget `audio.bake.maxSeconds` 27 → 29 s), der Rest live.

| Ereignis | Bus / Klasse | Rezept | Varianten |
|---|---|---|---|
| Thermik (Nähe Säule) | Ambiente / Schleife | Rauschen, Bandpass 300–700 Hz, langsames Wogen; Pegel nach Abstand zum Kern; im Gleiter lauter mit Steigrate | live |
| Steigstoß Vorwarnung / Stoß | Ambiente / 2 | Fauchen steigt 2 s (Bandpass wandert 200 → 900 Hz), Stoß: tiefes Wummern + Funkenknistern | live |
| Glut-Knistern (Ankerinseln) | Ambiente / 3 | Streu-Knistern (wie M7 Blitzmal, langsamer) | live |
| Steigschlot läuft / Klappe | Effekte / Schleife, 1 | tiefes Fauchen je nach Erzeugung; Klappe: Messing-Klack + Kettenrasseln | live / 2 |
| Segler kreist / Sturz | Effekte / 2 | leises Segelschlagen; **Sturz-Pfeifen** fallend (Sinus + Rauschen, Tonhöhe folgt der Geschwindigkeit, eigener Verlauf) | live |
| Glutpfeil-Einschlag | Effekte / 1 | kurzer Zischer + Steinsplitter | 3 (gebacken, 0,6 s) |
| Krampe landet / löst sich | Effekte / 1 | Zangen-Klack + Ratsche; Lösen: Hebel-Knarzen + „Plopp“ + fallendes Klirren | 2 + 2 (gebacken, 0,8 s) |
| Krampe blockiert (Gebäude) | Effekte / 2 | stotterndes Brummen des Gebäudes | live |
| Esse: Atem | Effekte / Schleife | Blasebalg: gefiltertes Rauschen ein/aus, auf 5 Takte gestreckt; Ansaugen hörbar | live |
| Esse: Schlackenbogen / Schlackenmal | Effekte / 2 / 0 (Signal) | Zischen + fallender Ton; Mal: kaltes Glas-Ticken in Achteln | live |
| Esse: Ruf beim ersten Atmen | Effekte / 0 | eigenes **dreitöniges** Signal, tiefer als der Sturmträger, Formant „o“ | 1 (gebacken, 0,6 s) |
| Esse erkaltet | Musik + Effekte | Herd-Glas klingt aus (fallender Glas-Ton), Dampf, dann Epilog-Motiv | live |

- **Ducking:** Schlackeneinschlag nah wie „nahe Explosion“ (M6 7.2). Steigstoß duckt nichts.
- **Vibration:** Krampe landet auf dem Gebäude, in dem man sitzt: Touch 30 ms, Gamepad 0,4/0,2 · 120 ms. Schlacke < 20 m wie Blitz
  (M7). Steigstoß im Gleiter: Gamepad 0,15/0,05 · 300 ms (weich).
- **Download-Budget M9:** JS-Zuwachs Hauptpaket ≤ **30 KB gzip**, Stil-Paket ≤ +12 kB gzip, keine Audio- oder Bilddateien.

---

## 14. Steuerung und Einbindung in bestehende Systeme

### 14.1 Neue Bedienung (keine neue Aktion)
| Neu bedienbar | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Kartenblatt 3 | Q / Tab, Klick auf den Reiter | LB / RB | Reiter ≥ 44 × 40 px |
| Steigschlot-Klappe | **E tippen** am Schlot (Halten = Gebäudemenü) | Y tippen | Kontextknopf „Klappe“ |
| Krampe lösen | **E halten 0,8 s** am Gebäude | Y halten | Kontextknopf „Lösen“ halten (Füllring) |
| Kapitel-Tafel überspringen | jede Taste / Klick | jede Taste | Tipp |

Kontextanzeige unten rechts: am Schlot „E Klappe · E halten Menü“, an einem gekrallten Gebäude „E halten Lösen“. Kein Thermik-Text:
Die Information liegt in der Welt (Spirale, Flimmern).

### 14.2 Systeme
| System | Einbindung |
|---|---|
| **Energie-Vorrang** (M3.1) | Steigschlot-Erzeugung ist Einnahme (folgt den Kreisen wie Windrad/Generator). **Schild** überladen hält Krampen fern (8.2). **Wartung** flickt Krampen-Schäden und den Gleiter in der Halle. Abwehr wie bisher. Kein neuer Kreis, keine neue Weiche. |
| **Gürtel / Lager** | 4 neue Relikt-Arten (18 gesamt, 5.3). Händler kauft Blitzfänger an (Platz schaffen). Truhenhaus unverändert. |
| **Zeitlupe** (begrenzt) | Gute Momente: Atemfenster der Esse, Segler im Steigstoß-Taumeln, Siegel-Durchflug, Lösen unter Druck (die Figur läuft in Zeitlupe ebenfalls langsamer, also kein Vorteil beim Lösen – bewusst). Kern-Bonus M7 (+1 s Kapazität je Kern, nur in der Mission), Balg +2 s. Ziel ≤ 15 % je Welle/Phase (V18). |
| **Zeit 0,3×/1×/3×** | 3× nur ohne Gegner (M3); in der Flaute die Antwort auf Warten. Steigfund-Bündel steigen in Simulationszeit, 3× verkürzt also auch das Fenster (gewollt, ehrlich). Esse-Rhythmus in Simulationszeit; Musik-Synchronisierung nur bei 1× (bei 0,3× wird der Takt nicht gestreckt; die Atem-Ansage läuft dann über Bild und Klang-Effekt, V23 misst bei 1×). |
| **Invertierte Nickachse** (Gleiter, Standard „Flugzeug“, M3.1 8) | Thermik braucht kein Nicken (Kreisen = Rollen/Gieren). Alle Hinweistexte sagen „Nase runter/hoch“, nie „Stick runter“. Der Sturz zur Esse ist der erste Pflicht-Sturzflug: Beim ersten Start in M10 erscheint der bestehende Nick-Hinweis (M3.1) erneut einmal, falls der Spieler die Achse nie geändert hat. |
| **Gleiter-Flugraum** | `boundsMinY` −60 m, im Glutriff an N und für die Siegelsäule Süd (M) **−150 m** (`ember.boundsMinY`); Warnwind wie bisher. |
| **Touch** | Klappe/Lösen über den vorhandenen Kontextknopf (≥ 48 px). Neue HUD-Zeilen (Kerne, Siegel, Esse-Leiste, Atem-Bogen) ohne Überlappung mit Gürtel (ein-/aufgeklappt, kompakt), Weiche, Zeitschalter, Hebel, Pause, Medaillon; Pixel 7 quer und hoch, 640 × 360, 844 × 390, 915 × 412 (A29). Hitzeflimmern auf Touch nur als Flocken (Leistung). |
| **Gamepad** | Zielhilfe des Gleiter-MG (neu, nur Gamepad/Touch, wie Turm M3): 2° Kegel auf Bälge, Segler, Krampen – Bälge sind große, langsame Ziele, die Hilfe macht Phase 2 für Pad/Touch fair. **Umsetzung 4b:** Die Zielhilfe des Gleiter-MG gab es schon (M3, `glider.gun.aimAssistDeg` 4° Pad/Touch, `aimAssistDegMouse` 1,5° Maus) für alle Gegner einschließlich Segler und Krampen; die Werte bleiben (2° wäre eine Verschlechterung gegenüber M3–M8). Test: `tests/unit/m9seals.test.ts`. |

---

## 15. Speicherstand (Version 7)

### 15.1 Format (Version 6 plus)
```json
{
  "version": 7,
  "missionsWon": ["m1", "m2", "m3", "m4", "m5", "m6", "m7"],
  "voyage": { "…": "wie v6", "plan": { "H-I": { "kind": "updraft", "at": 0.4, "seed": 517 } }, "updraftSeen": 1,
              "trip": { "leg": "H-I", "event": { "kind": "updraft", "taken": false, "hooked": false, "gone": false } } },
  "buildings": [{ "socket": 3, "type": "vent", "variant": "crystal", "open": true },
                { "socket": 5, "type": "hangar", "variant": "glut" }],
  "mission": { "id": "m10", "…": "wie v6",
               "cores": { "got": ["c1", "c3"], "regrow": { "c2": 41.5 } },
               "seals": { "east": true, "south": false, "north": false },
               "forge": { "phase": 2, "hp": { "bN": 0, "bE": 700, "bS": 312, "bW": 700, "core": 3200 }, "breaths": 4, "rise": 0 } },
  "campaign": { "done": true, "…": "wie v6",
                "chapter2": { "unlocked": true, "done": false, "doneAt": 0, "epilogSeen": false, "titleSeen": true,
                              "stats": { "kills": 0, "soarers": 0, "clampsFreed": 0 } } }
}
```
- `open` nur bei `vent` (fehlt ⇒ `true`). `mission.cores` nur bei `m7` (`regrow`: Restzeit bis Nachwachsen in s), `seals` nur bei
  `m9`, `forge` nur bei `m10` (im Haupt- **und** Checkpoint-Stand wie `mission.carrier`; `breaths` = abgelaufene Atemfenster für die
  Ermüdung, `rise` = bereits gestiegene Meter).
- **Krampen (Korrekturrunde 4c, Review 3):** je fertigem Gebäude die **Zahl** der festgekrallten Krampen (`sockets[i].clamps`, nur
  `ready`, ganzzahlig, Summe ≤ `maxAttached`). Beim Laden werden die Haltepunkte neu verteilt, die Haltedauer beginnt bei 0 (der
  Schadensanstieg startet neu). Die frühere Begründung „der Checkpoint liegt am Wellenbeginn, wo keine sitzen“ trug nicht: Krampen
  sitzen auch in der Ruhe weiter, und Ruhe-Autosave + Neuladen hätte sie entfernt (Exploit). Fliegende Krampen werden weiter
  verworfen (der Checkpoint liegt am Wellenbeginn).
- **Siegel im Checkpoint (QA M4, Review 4):** Ein geschlossenes Siegel bleibt immer erhalten. Wird es im Kampf geschlossen, wird es
  sofort in den Checkpoint nachgetragen (`saveCheckpoint`); Laden und „Welle wiederholen“ behalten es (Schlusswelle fällig, wenn alle
  drei zu sind).
- **Fester Händler (QA L4):** Verkaufszähler, Kauf und Fertigteil des Besuchs am selben Wegpunkt (`voyage.station`); Neuladen setzt sie
  nicht zurück, Ablegen schon.
- **Nicht gespeichert:** fliegende Krampen, Segler, geraubte Kerne im Flug (Kern gilt als „wächst nach“ mit voller Zeit), Glutstufe, Säulen-Takte, Steigstöße (aus `emberRng`).

### 15.2 Wann gespeichert wird (zusätzlich zu M7 13.2)
Jeder geborgene Kern, jedes geschlossene Siegel, jeder zerstörte Balg, Phasenwechsel M10, geborgener Steigfund, Klappe umgeschaltet
(mit dem nächsten Autosave), Epilog 2, Kapitel-Tafel gesehen.

### 15.3 Migration v6 → v7
| v6-Stand | v7 |
|---|---|
| immer | Glut-Plan für alle Glut-Teilstücke aus dem **vorhandenen** `voyage.seed` (eigener Strom, 3.3); Wolkenmeer- und Sturm-Pläne unverändert; `updraftSeen 0`; `campaign.chapter2 { unlocked: false, done: false }` |
| `missionsWon` enthält `m5` | `chapter2.unlocked = true`, Blatt 3 frei, H–I/I–J wählbar; Relikt I1 liegt an I, Hochfunde I2/K1 an ihren Nadeln; Toast 2.2 Punkt 5 einmal |
| Insel liegt an H | Fernsäule 2.2 Punkt 3 sichtbar |
| `checkpoint` / `missionStart` | rekursiv mit derselben Regel |
| Gebäude | unverändert (keine neuen Arten in v6) |

### 15.4 Härtung
Unbekannte Arten `vent`/`hangar` in v6-Dateien verworfen; `open` boolesch (sonst `true`); höchstens 2 `vent`, 1 `hangar` (Überzählige ⇒
Relikt in die Truhe bzw. am Steg abgelegt); `mission.id` `m6`–`m10` nur, wenn die Vorgänger in `missionsWon` stehen, sonst Rückfall
auf den letzten gültigen Wegpunkt; `cores.got` ⊆ {c1…c4}, höchstens 3, `regrow` auf [0, 90]; `seals` nur bekannte Schlüssel;
`forge.hp` auf [0, max] geklemmt, `phase` ∈ {2, 3} (3 nur mit allen Bälgen 0), Herd 0 ⇒ Stand verworfen; `breaths` ∈ [0, 99], `rise` ∈
[0, 30]; `chapter2.unlocked` nur mit `m5`, `chapter2.done` nur mit `m10` in `missionsWon`; Glut-Plan muss 3.3 erfüllen, sonst neu aus
dem Seed.

**Korrekturrunde 4c:** `missionsWon` nur als **lückenlose Folge** laut `missions.order` (nach einer Lücke verworfen; Review 5).
Mission 9 im Zustand „gewonnen“ nur mit `m9` in `missionsWon`, sonst Ruhe vor der letzten Welle, Siegel bleiben (QA L2). Unbekannte
Variante bei `vent`/`hangar` ⇒ `crystal` statt Stand verwerfen (QA L3). Mission 9 nur am Siegelriff `M` – an einem anderen Wegpunkt
Rückfall auf „Mission 8 gewonnen“, im Checkpoint ungültig (QA L4).

---

## 16. Werte für `tuning.ts`

| Pfad | Wert | Bezug |
|---|---|---|
| `ember` | `{ blendTime: 4, windMean: 0.45, windMin: 0.3, windMax: 0.65, levelMul: [0, 1, 1.1, 1.2], enemyRim: 0.35, markerFrom: 120, boundsMinY: -150, ashTint: 0.12 }` | 4.1, 4.4, 4.5 |
| `ember.thermal` | `{ riff: { core: 12, outer: 24, bottom: -140, top: 120, perNode: [3, 5], dist: [45, 110], legEvery: [120, 200], legSide: [40, 90] }, glider: { lift: 9, tau: 0.8, boostRegenMul: 3, maxClimb: 22 }, figure: { lift: 4, tau: 0.5, jetBurnMul: 0.35, topFade: 5 }, bombGravMul: 0.45 }` | 4.2 |
| `ember.pulse` | `{ warn: 2, duration: 2, rampIn: 0.3, rampOut: 0.5, every: { 2: [16, 24], 3: [10, 16] }, mul: 2.2, bombKick: 8, maxVisible: 2, ceilingDamp: 15, soarerTumble: 2, tumbleHitMul: 1.3 }` | 4.3 |
| `ember.fog` | `{ 1: { near: 150, far: 800, color: '#9a7468', sun: 0.7, sky: '#4b4f7a', under: 0.35 }, 2: { near: 120, far: 600, color: '#7a5550', sun: 0.6, sky: '#3c3e66', under: 0.45 }, 3: { …2, underPulse: [0.2, 0.05] } }`; `ember.ash` `{ count: [0, 24, 40, 40], countTouch: [0, 14, 20, 20] }` | 4.4 |
| `build.buildings.vent` | `{ cost: 40, buildTime: 9, hp: 220, output: 1.6, closedMul: 0.5, outsideOutput: 0.3, column: { core: 8, outer: 16, top: 90 }, bell: 17, maxCount: 2, toggleTime: 1.5, collider: { radius: 1.2, height: 4.5 }, onlySockets: null }`; Glut: `glut.ventOutputMul` 1.375, Radien über `glut.pylonRadiusMul`, HP über neu `glut.ventHpMul` 1.5 | 6.2 |
| `build.buildings.hangar` | `{ cost: 45, buildTime: 10, hp: 260, rebuildCost: 15, rebuildTime: 6, glutRebuildCost: 10, glutRebuildTime: 4, patchRate: 12, glutPatchRate: 20, patchCostPerHp: 0.1, glutGliderHp: 30, maxCount: 1, collider: { radius: 1.6, height: 3.2 }, onlySockets: null }` | 9.1 |
| `enemies.soarer` | `{ hp: 45, glide: 13, sink: 2.5, circleR: 10, circleSpeed: 7, tipAbove: 40, tipJitter: 6, dive: 32, dropAt: 10, dartDamage: 40, dartSplash: 2.5, seekRange: 150, giveUp: 25, hitRadius: 1.6, spawnBelow: [60, 90], poolSlots: 1, killBonus: 0.5, guardShare: 0.4, coreCarry: 12, coreCarrySink: 1, targetOrder: ['vent', 'generator', 'windmill'] }` | 7.2, 9.2 |
| `enemies.clamp` | `{ hp: 50, speed: 10, cluster: 3, spacing: 3, hitRadius: 1.0, dps: 3, maxAttached: 4, freeHold: 0.8, freeRange: 2.6, boostDomeRepels: true, targetOrder: ['vent', 'generator', 'windmill', 'mannedTurret', 'turret'], killBonus: 0.25 }` | 8.2 |
| `enemies.forge` | `{ poolSlots: 6, dist: 70, top: -75, riseDist: 80, riseTop: 5, riseTime: 12, cycleBars: 16, glowBars: 11, warnBars: 2, parts: { bellows: { hp: 700, r: 3.5 }, core: { hp: 3200, r: 5 } }, bellowsGlowCutBars: 1, bellowsReward: 30, bellowsReserve: 2, slag: { every: 9, everyP3: 7, count: 3, warn: 3, flight: 4, damage: 80 /* Korrekturrunde V16 */, splash: 3, hitRadius: 1.2, groundShare: 0.25 }, soarersPerGlow: 2, soarersP3: [3, 20], clampEveryOther: true, clampEveryP3: 30, suck: { radius: 30, accel: 2 }, tireFrom: 6, tireRise: 6, tireMax: -45, crashTime: 6, coolTime: 3 }` | 10 |
| `glider.aimAssistDeg` | 2 (nur Gamepad/Touch) – umgesetzt: bestehende `glider.gun.aimAssistDeg` 4 / Maus 1,5 (14) | 14.2 |
| `travel.sheets` | + `{ id: 'ember', label: 'Glutriff', nodes: ['I','J','K','L','M','N'], edge: [{ node: 'H', x: 6, y: 30 }], unlock: 'm5' }`; Blatt `storm` edge + `{ node: 'I', x: 97, y: 6 }` | 3.1 |
| `travel.nodes`, `relics.spawns` | I–N laut 3.2; I1, I2, K1 (Hochfunde mit `height` über Plateau) | 3.2 |
| `travel.legs`, `travel.regions` | laut 3.3; Regionen `glowfringe`, `ashbank`, `ventlane`, `sparkfield`, `risewall`, `ashstream`(+`Done`), `ashstreamEdge`, `maw`, `emberLocked` | 3.3 |
| `travel.plan.ember` | `{ paths: [['I-J','J-K','K-L'], ['I-K','K-L']], minUpdraftPerPath: 1, maxAmbushPerLeg: 1, require: ['updraft','trader'], fallback: {…3.3} }` | 3.3 |
| `travel.updraft` | `{ ahead: 220, lateral: [50, 80], start: -40, rise: 2.5, top: 120, beamRange: 220, items: 2, firstKey: 'vent:crystal', pool: [5.1] }`; `travel.trader.buyPoolEmber` laut 5.3, `sellExtra: ['lightningRod:crystal','lightningRod:glut']` | 5 |
| `missions.order` | `['m1', …, 'm5', 'm6', 'm7', 'm8', 'm9', 'm10']` | |
| `missions.m6` | `{ name: 'Schlotfeuer', victoryTitle: 'Das Feuer hält', calmFirst: 90, calmBetween: 40, windByWave: [0.45, 0.4, 0.35, 0.3], list: [6.4], hintTime: 5 }` | 6.4 |
| `missions.m7` | `{ name: 'Hohe Kerne', victoryTitle: 'Die Kerne glühen in Driftholm', calmFirst: 90, calmBetween: 50, need: 3, cores: [{ id: 'c1', h: 20, ripe: 0 }, { id: 'c2', h: 26, ripe: 1 }, { id: 'c3', h: 32, ripe: 2 }, { id: 'c4', h: 38, ripe: 3 }], ripeDelay: 15, ripeSoarers: 2, regrow: 90, coreEnergy: 40, coreReserveCap: 1, finalDelay: 12, repeatHpStep: 0.05, list: [7.3], final: {…} }` | 7.3 |
| `missions.m8` | `{ name: 'Aschestrom', victoryTitle: 'Aus der Asche', length: 900, gateAt: 780, list: [8.3 mit at in m] }` (Passage wie `m3`) | 8.3 |
| `missions.m9` | `{ name: 'Kalte Siegel', victoryTitle: 'Die Glut weicht', calmFirst: 90, calmBetween: 30, seals: [{ id: 'east', dist: 70, deg: 80, h: 10 }, { id: 'south', dist: 95, deg: 200, h: -40 }, { id: 'north', dist: 110, deg: 330, h: 55, pulseOnly: true }], ringR: 6, sealEase: { swarmers: 2, hp: 0.05 }, finalDelay: 12, list: [9.2] }` | 9.2 |
| `missions.m10` | `{ name: 'Die kalte Esse', victoryTitle: 'Die Esse erkaltet', calmFirst: 120, vanguard: {…10.5}, phase2Delay: 20, escort: { swarmers: 3, bomberFrom: 1, hpMul: 1.5 } /* Korrekturrunde V16; Vorhut-Härte 1,4 */, hpMul: 1.0, checkpointHeartFloor: 0.4 }` | 10.5 |
| `campaign.chapter2` | `{ titleTime: 3.5, epilogDelay: 6, title: 'Die Esse erkaltet', lines: [11], silenceAfter: 20, unlockToast: 6, teaserPulseHz: 1.2, teaserPulseTime: 6, farBeam: { radius: 14, height: 360 } }`; `campaign.teaserMap` entfällt (Randknoten I) | 2, 11 |
| `music.regionLead` | `{ cloud: 'flute', storm: 'glass', ember: 'reed' }`; `music.reed` `{ duty: 0.28, lp: 900, lpPeak: 1600, attack: 0.06, decay: 0.4, breathDb: -24, vibHz: 4.5, vibCent: 8, vibDelay: 0.5, octave: -1 }`; `music.emberBreath` `{ everyBars: 4, swellBars: 2, lp: [600, 1400] }`; `music.gain.reed` 0.3 | 13.1 |
| `audio.bake.maxSeconds` | 27 → **29** | 13.2 |
| `feedback.vibrate.clampLand`, `.pulse` | laut 13.2 | 13.2 |
| `render.ember` | `{ slagPool: 12, markPool: 6, dartPool: 8, flakesPerColumn: 40 }` | 12.5 |
| `save.version` | **7** | 15 |

Typen: `BuildingType` + `'vent' | 'hangar'` (`BUILDING_NAMES` „Steigschlot“, „Schwingenhalle“), `MissionId` + `'m6'…'m10'`,
`NodeId` + `'I'…'N'`, `LegId` + 8 Teilstücke, `TravelEventKind` + `'updraft'`, `EmberLevel = 0 | 1 | 2 | 3`,
`EnemyType` + `'soarer' | 'clamp' | 'forge'`, `ForgePart = 'bN' | 'bE' | 'bS' | 'bW' | 'core'`.

### 16.1 Stellschrauben bei der Messung (in dieser Reihenfolge)
1. Thermik: `glider.lift` (7–11), `riff.core/outer` (± 3 m), `bombGravMul` (0,35–0,6).
2. M6: `windByWave`, Härte W3–W4 (± 0,05), `vent.output` (1,3–1,9).
3. Segler: `tipAbove` (30–50), `dive` (26–36), `dartDamage` (30–50), `guardShare` (M9).
4. Krampe: `dps` (2–5), `freeHold` (0,6–1,2), Trauben je Welle.
5. Esse: Balg-HP (± 20 %), `glowBars`/Zyklus (nur ganze Takte), `slag.every`, `tireFrom` (5–8), Herd-HP.
6. Halle: `rebuildTime` (4–10) – nur bei V15-Verfehlung.

---

## 17. Balance-Messplan (`npm run balance`, `tests/sim`)

### 17.1 Harness-Erweiterungen
- **Glut-Modul DOM-frei** (`src/systems/ember.ts`): Stufe, Säulenlage (Seed), `lift(r)`, Stoß-Zeitplan, Bomben-Fallfaktor, Flaute –
  gemeinsam für Spiel und Harness (wie `storm.ts`).
- `Scenario.region: 'ember'`, `Scenario.mission: 'm6' … 'm10'`, `Scenario.vent: { sockets, open }`, `Scenario.hangar`.
- **Inseln:** „M6-Insel“ = `M5_ISLAND` + Belohnungen M5, Windrad auf Sockel 6 bleibt; „M6-Insel + Schlot“ = Kristall-Schlot statt
  Windrad auf Sockel 6; „Zwei Schlote“ = zusätzlich Glut-Schlot statt Hagelturm auf 7 (Lehre aus M7 V6: keinen Generator ersetzen).
  „M7-Insel“ = M6-Insel + Schlot + Belohnungen M6 usw. (fortlaufend).
- **Bot-Regeln:** `ventOpen` / `ventClosed` / `ventSmart` (zu, wenn ≥ 2 Segler in der eigenen Säule kreisen); Bergung `figure` (Jetpack +
  Säule) / `glider` (Fanghaken) / `mixed`; Krampen `free` (aussteigen und lösen, Weg-Planung zum nächsten) / `ignore`; Siegel-Bot
  (Gleiter fliegt Siegel in fester Reihenfolge Ost → Süd → Nord, wartet auf Stoß); Esse `gliderPhase2` (Sturz, MG auf offenen Balg,
  Säule zurück) / `turretsOnly`; Zeitlupe-Bot wie M7.
- **Gleiter-Bot Thermik:** fliegt in den Kern, kreist mit Mindesttempo und Lage 50°, verlässt die Säule auf Zielhöhe.
- Ergebnisfelder: `ember { pulses, gliderClimb, figureMaxH, bombFallTime }`, `vent { energy, toggles }`, `soarer { spawned, killsCircle,
  killsDive, darts, coresStolen }`, `clamp { landed, freed, blockedSec, byTarget }`, `seals { times, gliderLosses }`,
  `forge { breaths, bellowsOrder, phaseTimes, slagHits, slagShot, rise }`.

### 17.2 Messziele (Seeds 1–10, sofern nicht anders angegeben)
| # | Szenario | Ziel |
|---|---|---|
| V1 | **Regression:** alle M3.1–M7-Szenarien (Missionen 1–5, Teilstücke A–H, Sturm, Hinterhalt) | **bitgleich** zum Stand 412a5fa (Glut wirkt nur im Glutriff) |
| V2 | Gleiter in Riffsäule, Stufe 1: Kreisen mit Mindesttempo; Geradeaus-Durchflug 24 m/s durch den Kern | Kreisen **5–9 m/s** Steigen; Durchflug **10–16 m** Höhengewinn; Stoß-Spitze ≤ 22 m/s; nie über `boundsMaxY` |
| V3 | Figur: Sprung + Jetpack voll im Kern einer Säule gegen ohne Säule | erreichbare Höhe **≥ 2,5 ×** ohne Säule; 25 m über Boden mit ≤ 60 % Treibstoff |
| V4 | Bomben auf den Herzstein in der Glocke (Kristall-Schlot) | Fallzeit 2,2–2,4 s (ohne 1,53 s); Hagelturm-Abfang je Bombe **+25 … +50 %** gegenüber ohne Glocke |
| V5 | Flaute: Windrad-Erzeugung Glutriff / Wolkenmeer | 0,6–0,7 |
| V6 | **M6** aktiver Bot, M6-Insel + Schlot | Sieg **10/10**, Herz Ø **45–75 %**, Dauer Ø 8–12 min |
| V7 | M6 ohne Schlot; M6 „Zwei Schlote“ | ohne: Sieg **6–9/10** (Schlot lohnt, ist nicht Pflicht); zwei: Siege ≤ +1 gegenüber einem, Herz ≤ +8 Pp |
| V8 | **M7** `mixed`, M7-Insel | Sieg **10/10**, Herz Ø **45–70 %**, Dauer Ø **7–10 min** (Lead-Entscheidung, vorher 8–12; siehe 7.3 „Warum (V8)“), geraubte Kerne Ø 0,5–2 |
| V9 | M7 `ventOpen` vs `ventClosed` vs `ventSmart` | Siege je ≥ 8/10; Herz-Spanne ≤ 12 Pp (keine Stellung dominiert) |
| V10 | Segler-Trefferquote Automatik: Kreisen vs Sturz | Kreisen **≥ 2 ×** Sturz; im Stoß-Taumeln ≥ Kreisen |
| V11 | **M8** `free` bei Fahrt / Treiben / Volle Fahrt | Fahrt **10/10**, Herz Ø 45–75 %; Treiben ≥ 8/10; Volle Fahrt ≥ 8/10; Blockade-Zeit `free` ≤ 40 % von `ignore`. **Gemessen 4c:** Fahrt 10/10, Herz Ø 52 %; Treiben **7/10** (Abweichung, W5; vorher 10/10 – der Anstieg kostet bei 236 s Fahrt und 20 Landungen); Volle Fahrt 10/10, 84 %; Blockade+Ausfall (Gebäude-s blockiert + zerstört bis Wiederaufbau) `free`/`ignore` Fahrt **36 %**, Treiben **29 %** (vorher 62 %/46 %) |
| V12 | M8 `ignore` (nie lösen) | Sieg **3–7/10** (Lösen lohnt deutlich, Spiel bleibt gewinnbar). **Gemessen 4c:** Fahrt **3/10** (vorher 10/10), Herz Ø 9 %, Ø 5,9 Gebäude durch Krampen zerstört; Treiben 0/10; Rhythmus 8/10 |
| V13 | Krampen-Landungen mit Vorrang Schild (überladen) vs Abwehr, Pylon auf Sockel 3 | Landungen im Kuppelbereich **−50 … −100 %**; Abwehr-Verlust durch Schild-Vorrang sichtbar (Krampen-Abschüsse **−10 … −35 %**). Angepasst in Stufe 4a (Lead): Auf der M8-Insel liegen nur Pylon, Generator 4 und Turm 2 unter der Kuppel – eine überladene Kuppel hält sie vollständig frei (−100 %), und die Schild-Überladung kostet die Türme gemessen −32 % Krampen-Abschüsse. **Korrekturrunde 4c (Lead: Herz-Differenz Schild − Abwehr ≤ 15 Pp):** gemessen `ignore` **+10,1 Pp** (vorher +35), `free` **+1,9 Pp**; Landungen im Kuppelbereich jetzt +35 % statt −100 % (Abweichung, gewollt: nur die frische Überladung stößt ab), Krampen-Abschüsse −4 % |
| V14 | **M9** Siegel-Bot mit Halle | Sieg **10/10**, Dauer Ø 9–12 min, Gleiter-Verluste Ø 1–3. **Gemessen 4c** (Schlusswelle auf Glutstufe 3, M9 ohne Anstieg/Sprung): 10/10, Dauer Ø 7,7 min (Abweichung wie 4b), Herz Ende Ø 96 %, Verluste Ø 1,3 |
| V15 | M9 ohne Halle (Turm statt Halle) | Sieg ≥ 7/10; Herz-Differenz zu „mit Halle“ ≤ 10 Pp (Halle lohnt, dominiert nicht). **Gemessen 4c:** 10/10, 8,3 min, Herz Ø 93 %, Differenz 2,8 Pp |
| V16 | **M10** `gliderPhase2`, M10-Insel + Halle + Schlot | Sieg **10/10**, Herz Ø **35–70 %**, Phase 2+3 Ø **7–10 min**, Atemfenster bis Phase 3 Ø 8–10 |
| V17 | M10 `turretsOnly` (Gleiter nie) | Sieg **0–3/10**; falls Sieg: Dauer ≥ 1,5 × V16 |
| V18 | Zeitlupen-Anteil (aktiver Bot, Reserve voll) | ≤ **15 %** je Welle bzw. Phase (M6–M10) |
| V19 | Glut-Plan, Seeds 1–1000 | Regeln 3.3 in 100 %; Rückfall ≤ 1 %; Wolkenmeer- und Sturm-Plan bitgleich zum v6-Plan desselben Seeds |
| V20 | Relikt-Angebot bis N (alle Quellen, Seeds 1–100) | ≥ **14** verschiedene Arten angeboten; > 8 in 100 % |
| V21 | Steigfund, Gleiter-Bot (fliegt in die Säule) gegen waagrechten Anflug | Treiben/Fahrt: geborgen 10/10; Volle Fahrt ≥ 6/10; waagrechter Anflug ohne Säule ≤ 3/10 (die Säule ist der Kniff) |
| V22 | Schlacke: Hagelturm-Abfang in M10 Phase 2 | Hagelturm fängt 30–60 % der Brocken in seinem Bereich; Schlackenschaden ohne Hagelturm ≤ 1,6 × mit |
| V23 | Esse-Rhythmus bei Zeit 1× | Atmen beginnt auf einem Taktanfang ± 1 Bild; 40 s Zyklus ± 1 Bild |
| V24 | Lichtsicherheit M10 Phase 3, 60 s | ≤ 3 Aufhellungen je 1-s-Fenster; „Blitze dämpfen“ ohne Glut-Puls |
| V25 | Leistung M10 Phase 3 (Esse + 18 Gegner + Schlacke), Stufe 3 | Tick Ø ≤ **1,5 ms**; Pixel 7 Dreiecke ≤ 270 k, Draw-Calls ≤ 520; Pixel 7 ≥ 45 FPS bei 1× (Playtest) |
| V26 | Kapitel-2-Länge (aktive Bots, Missionen + typische Fahrten) | Σ **100–160 min** Spielzeit (M7-Bogen ≈ 2–3 h für M1–M5) |

Regressionen in `tests/unit/m9balance.test.ts`: V1 (Auszug), V2, V4, V6, V16, V19, V23.

---

## 18. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().ember` | `{ level, region, wind, columns: [{ id, kind, x, z, core, outer, pulse: 'idle'\|'warn'\|'blow', next }], glider: { lift, inColumn }, figure: { lift }, bell: { active, radius } }` |
| `state().vents` | `[{ socket, variant, open, output, x, z }]` |
| `state().soarers`, `state().clamps` | Segler (Zustand `glide`/`circle`/`dive`/`tumble`, Säule, Ziel, Kern); Krampen (`fly`/`attached`, Gebäude, Restzeit) |
| `state().mission.cores` / `.seals` | `{ got, need, regrow, stolen }` / `{ east, south, north }` |
| `state().forge` | `{ phase, breath: 'glow'\|'warn'\|'breathe', bar, parts: { bN…core: { hp, max, open } }, breaths, rise, x, y, z }` \| null |
| `setEmber(level)`, `forcePulse(columnId?)` | Stufe erzwingen; Steigstoß jetzt (Vorwarnung läuft) |
| `setVent(socket, open)`, `spawnSoarers(n, column?)`, `spawnClamps(socketOrNull)`, `freeClamp(socket)` | Test-Hilfen |
| `setCores(n)`, `closeSeal(id)`, `forgePhase(n)`, `damageForge(part, hp)`, `forgeBreathe()` | Missionen steuern |
| `spawnUpdraft()`, `hookUpdraft()` | Steigfund sofort / an den Haken |
| `chapter2End()` | Sieg M10 erzwingen → Epilog 2 |

---

## 19. Abgleich mit dem Original

**Grundsatz (wie M4–M8):** Beschrieben werden nur **allgemeine Genre-Mechaniken**. Keine Namen, Figuren, Orte, Levels, Begriffe,
Grafik, Musik oder UI des Vorbilds. Alle Begriffe hier (Glutriff, Aschhafen, Kesselgrund, Glimmhang, Basaltwald, Siegelriff,
Essengrund, Glutstufen, Steigstoß, Steigfund, Hochfund, Steigschlot, Schwingenhalle, Aschesegler, Krampe, Glutesse, Kaltherd,
Blasebalg, Schlackenmal, Glutkern, Siegelring) sind eigen.

**Quellenlage (Websuche Dez. 2026):** Die Suche nach Endmissionen, Bossen und Vulkan-Gebieten des Vorbilds lieferte nur
Übersichtsseiten. Die bekannten Seiten waren wie in früheren Runden meist nicht direkt abrufbar, es gelten Snippets. Es wurden keine
Dateien, Bilder oder Videos des Originals geladen.
- Ein Review nennt Biome von sattgrünen Wiesen über **vulkanische Ruinen** bis zu frostigen Klippen **[einzelne Quelle, schon
  ESSENCE 3]**. Wie das Vorbild ein vulkanisches Gebiet **spielerisch** nutzt (Hitze, Thermik, Schaden), ist **unbekannt**.
- Ein Eintrag einer Tropes-Sammlung erwähnt einen **Endkampf gegen eine Königin des insektenartigen Gegnervolks** **[einzelne
  Quelle, Snippet, unsicher]**. Ablauf, Phasen und Schwachstellen sind **unbekannt**. Wir übernehmen davon nichts: Unser Endgegner
  ist eine Maschine (Schmiede), kein Lebewesen, und hat ein eigenes Muster.
- Ein Review kritisiert, dass manche Missionen **lang** sind und bei Misserfolg **von vorn** beginnen **[einzelne Quelle]**; ein
  anderes nennt das Spiel „unvollständig, fast überhastet“ **[einzelne Quelle]**. Missionen gelten als **repetitiv** **[gesichert,
  ESSENCE 4]**.
- Erkundung fremder Inseln, auch per Jetpack, gehört zum Kern **[gesichert, ESSENCE Eckdaten]**. Ein Review erwähnt
  Luftangriffe mit eigenen Flugmaschinen auf feindliche Inseln **[einzelne Quelle, widerspricht teils anderen Beschreibungen]**.
- Thermik, Aufwind oder Hitze als Mechanik: **keine Quelle**, im Vorbild **unbekannt**.

| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Spätes Gebiet mit Feuer-/Vulkanthema | „vulkanische Ruinen“ als Biom **[einzelne Quelle]**; Spielwirkung **unbekannt** | eine Region mit eigener Licht-/Farbsignatur | Hitze **wirkt** als senkrechte Kraft (Thermik) und als Flaute, Licht kommt von unten; kein Lava-Schaden an Personen (USK-Richtwert 6) |
| Aufwind / Thermik als Bewegungshilfe | im Vorbild **unbekannt**; im Genre üblich (Segelflug, Gleit-Spiele) | Aufwind hebt Fluggeräte und Figur | sichtbar als Spirale, angekündigte Stöße, wirkt auch auf Bomben und Gegner-Segler; Thermik als „Aufzug“ zum Endgegner |
| Erkundung nach oben (Jetpack) | Jetpack-Ausflüge **[gesichert]** | Figur erreicht Fundorte aus eigener Kraft | Fundorte auf Nadeln nur mit Aufwind erreichbar; Gleiter-Fanghaken als gleichwertiger zweiter Weg |
| Gegner, die Gebäude besetzen / den Spieler aus dem Turm zwingen | GDD-„Entermannschaft“ (eigener Entwurf); im Vorbild **unbekannt** | Bedrohung, die nur zu Fuß gelöst wird | Maschine statt Personen, kein Figurenkampf, „E halten“ zum Lösen; Kuppel-Vorrang als zweite Antwort |
| Endgegner | Endkampf gegen eine Schwarm-Königin **[einzelne Quelle, unsicher]**, Muster **unbekannt**; im Genre: Boss mit Schwachstellen und Phasen | Schwachstellen, Phasen, Checkpoints | **stehend, tief unten, rhythmisch** verwundbar (Atemfenster auf dem Musiktakt), Phase 2 nur per Gleiter, Phase 3 alle zusammen; Maschine (Schmiede), kalt-türkis; Beuteschirme statt Personen |
| Lange Missionen ohne Zwischenstand | Kritik **[einzelne Quelle]** | – | Checkpoint je Welle/Phase, Herz-Untergrenze 40 %, Nachwachsen der Kerne, Wiederholwellen statt Sackgasse |
| Missionsvielfalt | Kritik: repetitiv **[gesichert]** | – | fünf verschiedene Ziele: Umbau unter Flaute (M6), Bergung in der Höhe (M7), Passage mit Feind an Bord (M8), Luft-Rätsel (M9), Rhythmus-Endgegner (M10) |
| Hangar baut Fluggeräte nach | GDD-Gebäude; Hangar im Vorbild **unbekannt** | schnellerer Nachbau | Halle als Sockel-Entscheidung (Flugzeit gegen Feuerkraft), Flicken am Steg über Wartung |
| Kampagnenende | Kritik: Story bricht ab **[gesichert, dass es Kritik gab]** | – | zweiter Epilog im Märchenton, Statistik, freies Spiel; kein offenes Versprechen auf weitere Regionen |

Übernommen werden nur Mechaniken. Formen (Schlot, Halle, Segler, Krampe, Esse), Symbole, Klänge (Rohrblatt-Synthese, eigenes
Ruf-Signal), Texte und HUD sind eigen (ESSENCE 6.5, ART-DIRECTION, M8 4).

**Quellen (Suchergebnisse, Snippets):** [All The Tropes – Project Nomads](https://AllTheTropes.org/wiki/Project_Nomads) ·
[TV Tropes – Project Nomads](https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/ProjectNomads) ·
[Retro Replay – Project Nomads (Mac)](https://retro-replay.com/db/macintosh/project-nomads) ·
[Gamewatcher – Project Nomads](https://www.gamewatcher.com/project-nomads/features) ·
[MobyGames – Project Nomads](https://www.mobygames.com/game/7565) · [Prima Games – Project Nomads (PC)](https://primagames.com/?p=311397) ·
weitere wie in `docs/ESSENCE.md`.

---

## 20. Auswirkung auf bestehenden Code

| Datei | Änderung |
|---|---|
| `src/config/tuning.ts` | Kap. 16; Typen |
| **neu** `src/systems/ember.ts` | Glutstufe, Säulen (Lage aus Seed, `lift`), Stoß-Zeitplan, Glocke, Flaute – DOM-frei |
| **neu** `src/systems/soarer.ts`, `clamp.ts`, `forge.ts` | Segler-KI (Säulensuche, Kreisen, Sturz, Taumeln, Kernraub), Krampe (Anflug, Krallen, Blockade, Lösen), Esse (Rhythmus, Teile, Schlacke, Aufstieg, Ermüdung) – DOM-frei |
| `src/systems/base.ts` | Gebäude `vent` (Erzeugung, Klappe, Glocke), `hangar` (Nachbau/Flicken), Blockade durch Krampen, Flaute im Windrad |
| `src/systems/combat.ts`, `enemies.ts` | Bomben-Fallfaktor in Glocke/Säulen, Stoß-Kick; Segler/Krampen/Esse im Pool; Hagelturm-Wache für Schlacke |
| `src/systems/glider.ts` | Thermik-Steigen, Boost-Aufladen, Stoß, Flugraum je Region, MG-Zielhilfe (Pad/Touch), Halle (HP, Nachbau, Flicken) |
| `src/player/movement.ts`, `player.ts` | Thermik in der Luft, Jetpack-Verbrauch; Lösen-Interaktion |
| `src/systems/mission.ts` | `m6`–`m10` (Flaute je Welle, Kerne, Passage m8, Siegel, Esse-Phasen, Checkpoints), Epilog 2 |
| `src/systems/voyage.ts`, `travelEvents.ts` | Blatt 3, Knoten I–N, Teilstücke, Glut-Plan (eigener Strom), Ereignis `updraft`, weltfeste Säulen auf Fahrt |
| `src/systems/save.ts` | Version 7, Migration v6, Härtung 15.4 |
| `src/systems/interact.ts` | Klappe (tippen), Lösen (halten) |
| `src/world/sky.ts` | Glut-Licht (Unterlicht), Nebel/Farbe je Stufe, Glutgrund |
| **neu** `src/world/emberView.ts` | Säulen, Flocken, Stoß, Schlacke, Schlackenmal, Glutpfeile |
| **neu** `src/world/forgeView.ts` | Esse (Teile, Atem, Aufstieg, Erkalten, Beuteschirme) |
| `src/world/voyageView.ts`, `eventView.ts` | Ankerinseln I–N (Glutfels), Nadeln, Kerne, Siegelringe, Steigfund-Bündel, Fernsäule |
| `src/art/*` | `buildingArt.ts` (Schlot, Halle), `enemyArt.ts` (Segler, Krampe, Esse), `terrain.ts`/`materials.ts` (Glutfels, Asche-Hauch), `findArt.ts` (Kerne, Ringe) |
| `src/ui/skyMap.ts` | Blatt 3, Reiter, Randknoten I/H, Zeichen |
| `src/ui/hud.ts`, `src/style.css` | Wellenzeilen M6–M10, Esse-Leiste mit Atem-Bogen, Klappen-/Krallen-Zeichen, Kapitel-Tafel, Epilog 2 |
| `src/audio/*` | Rohrblatt, Glut-Puls, Esse-Sync, Rezepte 13.2 |
| `src/main.ts` | Debug-API 18, Verdrahtung |
| `tests/sim/harness.ts` | 17.1 |

---

## 21. Abnahmekriterien

`?test&webgl`, `setVoyageSeed(1)`, `setSeed(1)`, Zeiten Simulationszeit, sofern nicht anders angegeben. Grafik-Kriterien zusätzlich mit
`?art=neu`.

**Freischaltung und Karte**
| ID | Kriterium | Sollwert |
|---|---|---|
| A1 | Vor Sieg M5: Reiter „Glutriff“ gesperrt, Randknoten I mit Schloss. Nach Sieg M5: Epilog-Zusatzzeile, Randknoten pulsiert 6 s, I wählbar von H | ja |
| A2 | Erste Abfahrt H → I: Kapitel-Tafel 3,5 s ± 1 Bild (Echtzeit), mit jeder Aktion überspringbar, einmal je Spielstand | ja |
| A3 | Blatt 3 bei 640 × 360, 844 × 390, 863 × 360, 915 × 412: Kartenfläche ≥ 380 × 300 px, Tippfelder ≥ 44 px, Abstände ≥ 56 px, Reiter ≥ 44 × 40 px, keine Überlappung | ja |
| A4 | `voyagePlan(s)` s = 1…1000: Glut-Regeln erfüllt; Wolkenmeer- und Sturm-Teil bitgleich | ja |
| A5 | Freigaben: J–K/I–K/K–L nach M6, L–M nach M7, K–M nach M8, M–N nach M9 | ja |

**Glut**
| ID | Kriterium | Sollwert |
|---|---|---|
| A6 | Wolkenmeer/Sturmgürtel: `ember.level` 0, keine Säulen; Glutriff Ruhe 1, Kampf 2, Schlusswellen/M10 P3 3 | ja |
| A7 | Gleiter im Kern (Stufe 1): Steigrate nähert sich 9 ± 0,1 m/s (τ 0,8 s), Geschwindigkeit unverändert; Rand 0 | ja |
| A8 | Figur in der Luft im Kern: +4 ± 0,05 m/s Ziel, am Boden 0; Jetpack-Verbrauch × 0,35 | ja |
| A9 | Bombe aus 28 m in Glocke: Fallzeit 2,28 ± 0,05 s; Bombenkreis zeigt sie | ja |
| A10 | Steigstoß: Vorwarnung 2,0 s ± 1 Bild, Stoß 2,0 s, × 2,2; Bomben +8 m/s; ≤ 2 Stöße zugleich sichtbar; oberhalb `boundsMaxY − 15` gedämpft | ja |
| A11 | Flaute: `wind` Mittel 0,45 im Glutriff, M6 je Welle laut 6.4 | ja |
| A12 | Sicht/Licht laut 4.4 nach 4 s; Gegner < 75 m mit Randglanz; Bombenkreis mit Kreiderand; Warnzeichen nebelfrei | ja |

**Gebäude, Gegner, Ereignisse**
| ID | Kriterium | Sollwert |
|---|---|---|
| A13 | Steigschlot: Werte 6.2; Klappe E tippen 1,5 s; zu ⇒ keine Säule/Glocke, × 0,5; außerhalb 0,3 E/s ohne Säule; höchstens 2 | ja |
| A14 | Schwingenhalle: Nachbau 15 E / 6 s (Glut 10 / 4), Flicken 12 (20) HP/s am Steg, Glut +30 Gleiter-HP; höchstens 1 | ja |
| A15 | Segler: sucht Säule ≤ 150 m, kreist r 10, kippt bei +40 ± 6 m, Sturz 32 m/s, Glutpfeil 40; Taumeln 2 s im Stoß; nie Herzstein/Figur/Gleiter; verschwindet nach 25 s ohne Säule | ja |
| A16 | Krampe: Trauben zu 3, landet auf Ziel laut Reihenfolge; Gebäude blockiert (keine Erzeugung/Feuer/Kuppel), 3 HP/s; E halten 0,8 s in ≤ 2,6 m löst; überladene Kuppel ⇒ kein Krallen; ≤ 4 gleichzeitig | ja |
| A17 | Steigfund: Säule 220 m voraus, Bündel steigt 2,5 m/s von −40 m, weg bei +120 m; Fanghaken; erster Steigfund mit `vent:crystal` (falls I1 nicht gefunden) | ja |
| A18 | Hochfunde I2, K1 nur mit Aufwind erreichbar (ohne Säule: höchste Sprung+Jetpack-Höhe < Nadelhöhe) | ja |

**Missionen**
| ID | Kriterium | Sollwert |
|---|---|---|
| A19 | M6: Ruhe 90 s, 4 Wellen, Flaute je Welle, W4 Stufe 3, Sieg „Das Feuer hält“, Checkpoint mit Flaute | ja |
| A20 | M7: 3 von 4 Kernen; Raub 12 s, Abschuss ⇒ Kern am Schirm; verloren ⇒ Nachwachsen 90 s; Schlusswelle nach 12 s; +1 s Reserve-Kapazität je Kern nur in M7 | ja |
| A21 | M8: Passage 900 m, Tor 780 m, Wellen an Streckenmarken, Sieg bei Ankunft | ja |
| A22 | M9: Siegel nur bei Durchflug von unten nach oben; Wächter im Ring sperrt; Nord nur im Stoß erreichbar; Wellen schwächer je Siegel; Wiederholwelle; Sieg | ja |
| A23 | M10: Rhythmus 16 Takte (11 Glühen / 5 Atmen), Atmen auf Taktanfang; Bälge nur im Atmen verwundbar; Balg fällt ⇒ nächster Zyklus 1 Takt kürzer, −1 Brocken, +30 E, +2 s; Schlackenmal 3 s; Hagelturm fängt Brocken; Ermüdung ab Fenster 6 (+6 m, bis −45 m); Phase 3 Aufstieg, Herd verwundbar; Sieg ⇒ Erkalten 3 s + Sinken 6 s ⇒ Epilog 2 | ja |
| A24 | Esse belegt 6 Pool-Plätze; nie mehr als 24 | ja |
| A25 | Steigschlot-Säule reicht in M10 bis −150 m | ja |
| A26 | Niederlage M6–M10: „Welle wiederholen“ ⇒ Stand der Welle/Phase (Kerne, Siegel, Bälge); Herz ≥ 40 % beim Laden des M10-Checkpoints; „Mission neu“ ⇒ `missionStart` | ja |
| A27 | Epilog 2: Text, Statistik, Knöpfe ≥ 48 px, `chapter2.done`, Glutriff danach Stufe 1, Missionen erneut spielbar | ja |

**Speicher, Klang, Grafik, Touch, Regression**
| ID | Kriterium | Sollwert |
|---|---|---|
| A28 | v7 speichern/laden: Schlot-Klappe, Halle, Kerne, Siegel, Esse-Checkpoint, Kapitel 2 | ja |
| A29 | Touch: neue Zeilen/Leisten/Kontextknöpfe überlappen nichts (640 × 360, 844 × 390, 915 × 412, Pixel 7 quer und hoch); Lösen per Halten mit Füllring | ja |
| A30 | Migration v6 (an H nach M5; an G; laufende M5; Checkpoints): Blatt 3 frei bzw. gesperrt, Funde liegen, Pläne unverändert; Härtung 15.4 mit 15 manipulierten Ständen ohne Fehler | ja |
| A31 | Klang: `lastSounds` enthält je Ereignis aus 13.2 die `id`; Rohrblatt spielt im Glutriff (`state().music.lead === 'reed'`); Bäckerei ≤ 29 s; JS-Zuwachs ≤ 30 KB gzip | ja |
| A32 | Grafik `?art=neu`: alle Assets aus 12 vorhanden; Pixel 7 ≤ 270 k Dreiecke und ≤ 520 Draw-Calls in drei Aufnahmen (J, L–M, N P3); Esse ≤ 8 DC; Stil „Einfach“ zeigt dieselben Silhouetten | ja |
| A33 | Regression: M1–M8-Abnahmen und E2E-Suiten unverändert grün (angepasst nur: Karte mit drei Reitern, Epilog-Zusatzzeile, Missionsfolge) | ja |
| A34 | Balance V2–V26 erfüllt oder Abweichung begründet; V25 gemessen | Messung |
| A35 | Spielgefühl: Thermik fühlt sich wie Aufwind an (Steigen ohne Kampf mit der Steuerung), Flaute als Umbau-Anlass, Segler lesbar, Krampen fordern ohne zu nerven, Siegel als kleines Luft-Rätsel, Esse als Höhepunkt mit eigenem Takt | Playtest |

---

## 22. Testplan

### 22.1 Unit (`tests/unit/`)
- `ember.test.ts`: Stufen je Region/Phase, Säulenlage (Seed), `lift(r)`, Stoß-Zeitplan, Glocke, Flaute, Flugraum.
- `vent.test.ts`, `hangar.test.ts`: Werte, Klappe, Höchstzahl, Nachbau, Flicken.
- `soarer.test.ts`: Säulenwahl (eigene Säule bevorzugt), Kreisen, Kipphöhe, Sturz, Taumeln, Kernraub, Aufgeben.
- `clamp.test.ts`: Zielreihenfolge, Krallen, Blockade, Lösen, Kuppel-Abgleiten, Höchstzahl.
- `forge.test.ts`: Rhythmus auf Takten, Teile, Schlacke, Ermüdung, Aufstieg, Pool-Plätze.
- `m9missions.test.ts`: M6 Flaute je Welle, M7 Kerne/Nachwachsen, M8 Passage, M9 Siegel/Wiederholwelle, M10 Phasen/Checkpoint.
- `m9save.test.ts`: v7 rund, Migration v6 (15.3), Härtung 15.4.
- `m9balance.test.ts`: V1-Auszug, V2, V4, V6, V16, V19, V23.

### 22.2 E2E (`tests/e2e/m9*.spec.ts`)
| # | Ablauf | Kriterien |
|---|---|---|
| T1 | M5 per Debug gewinnen ⇒ Epilog ⇒ Karte ⇒ Randknoten ⇒ H→I ⇒ Kapitel-Tafel | A1, A2, A5 |
| T2 | Glutriff: Gleiter in Säule (Steigrate), Figur springt in Säule, `forcePulse`, Bombe in Glocke | A6–A10, A12 |
| T3 | Steigschlot bauen, Klappe, Halle bauen, Gleiter verlieren/nachbauen | A13, A14 |
| T4 | Steigfund auf H–I, Hochfund I2 zu Fuß und per Haken | A17, A18 |
| T5 | M6 mit `travelTo('J', { instant: true })` bis Sieg; Niederlage ⇒ Checkpoint | A11, A19, A26 |
| T6 | M7: `spawnSoarers`, Kernraub, Abschuss, Nachwachsen, Sieg | A15, A20 |
| T7 | M8: Passage mit Krampen, Lösen per Tastatur/Gamepad, Kuppel-Abgleiten | A16, A21 |
| T8 | M9: Siegel per `closeSeal` und per echtem Durchflug (Ost), Wächter, Sieg | A22 |
| T9 | M10: `forgePhase`, `forgeBreathe`, `damageForge`, Schlacke + Hagelturm, Aufstieg, Sieg ⇒ Epilog 2 | A23–A25, A27 |
| T10 | Speicher v7, Migration v6, manipulierte Stände | A28, A30 |
| T11 | Klang-Ereignisse, Rohrblatt, Takt-Sync, Build-Größe | A31, V23 |
| T12 | Grafik `?art=neu`: Aufnahmen, `artInfo().tris`, `renderInfo()` (nur lokal für Leistung) | A32, V25 |
| **Touch** | | |
| TT1 | Blatt 3 auf vier Größen | A3 |
| TT2 | M7/M9/M10 Touch: Zeilen, Esse-Leiste, Atem-Bogen gegen Gürtel/Weiche/Zeitschalter/Hebel; Lösen per Halten; Klappe per Tipp | A29 |
| TT3 | Screenshots `m9-*` (Kapitel-Tafel, Säule, Stoß, Schlot offen/zu, Segler kreisend/Sturz, Krampe, Siegelring, Esse Glühen/Atmen/Aufstieg, Epilog 2) je Größe für den Playtest | A35 |

### 22.3 Playtest Product Owner (Pixel 7 quer, Kopfhörer und Lautsprecher)
Freischaltung aus dem Epilog; H–I mit Steigfund; Hochfund zu Fuß; M6 einmal ohne und einmal mit Schlot; M7 mit Klappe offen und zu;
M8 einmal Volle Fahrt, einmal Treiben; M9 vollständig; M10 vollständig (einmal mit, einmal ohne Halle). Einmal mit „Bewegung
reduzieren“ und „Blitze dämpfen“. Gleiter einmal mit invertierter, einmal mit normaler Nickachse.

---

## 23. Risiken

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Thermik fühlt sich am Handy wie „Gleiter zieht von allein“ an | Kontrollverlust | nur senkrecht, keine Lageänderung, weicher Übergang (τ 0,8 s), sichtbare Spirale; Stellschraube `lift`; Playtest Stufe 1 früh |
| Endgegner verlangt Gleiter-Können | Frust für Turm-Spieler | Atemfenster 12,5 s, Sog hilft, MG-Zielhilfe Pad/Touch, Halle, Zeitlupe; Ermüdung als Notweg (V17); offene Frage 3 |
| Krampen nerven (ständig aussteigen) | „Putzarbeit“ | ≤ 8 gleichzeitig (4c), Lösen auch vom Dach/aus der Luft, 3 HP/s (kein schneller Verlust), Kuppel-Vorrang als Alternative, nur M8–M10; V11/V12 |
| Pixel-7-Budget (heute 7 k Luft) | Ruckler | Spar-Hebel 12.6 zuerst umsetzen (Stufe 1), Messung je Stufe, Esse 9 k auf Touch |
| Neue Säulen-Physik bricht Bitgleichheit | Regression | Glut nur bei `ember.level > 0`, eigener Zufallsstrom; V1 je Stufe |
| Umfang (5 Missionen, 3 Gegner, 2 Gebäude) | Verzug | Stufenplan 24 mit Schnittlinie nach Stufe 3 (spielbares Teilkapitel), DOM-freie Module, Wiederverwendung (Passage = M3, Fanghaken = M5, Phasen/Checkpoint = M7) |
| Musik-Sync auf dem Takt zerbricht bei Zeitlupe/Pausen | unpassende Ansage | Takt nur bei 1×; Bild- und Klang-Ansage unabhängig von der Musik (13.1) |
| Glutfarbe kollidiert mit Signalrot und Glut-Relikten | Lesbarkeit | Kreiderand am Bombenkreis, Gegner und Esse kalt-türkis, Schlackenmal Kreide + Türkis |
| Altersfreigabe bei „Feuer“-Thema | Freigabe | keine brennenden Figuren, kein Lava-Tod, Glutpfeile ohne Brand, Beuteschirme statt Personen; Inhaltshinweis M6 14 ergänzen: „Feuer- und Glutdarstellung ohne Personen“ |

---

## 24. Umsetzungsstufen (für einen Entwickler-Agenten, 5 Runden)

**Stufe 1 – Freischaltung, Blatt, Glut-Region, Thermik, Steigfund, Grafik-Grundlage**
- Freischaltung (2), Blatt 3, Knoten I–N (J/L/M/N noch Rastplätze mit „Mission – folgt“), Teilstücke außer L–M (gesperrt), Glut-Plan.
- `ember.ts`: Stufen, Riffsäulen, Gleiter/Figur/Bomben-Wirkung (ohne Glocke), Flaute, Sicht/Licht/Unterlicht, Flocken; Ereignis
  `updraft`; Relikte I1/I2/K1; Kapitel-Tafel; Rohrblatt-Lead.
- Grafik: Glutfels-Ankerinseln, Nadeln, Riffsäule, Glutgrund, Himmel; **Spar-Hebel 12.6** und erste Pixel-7-Messung.
- Speicher v7 (Gerüst, Migration, Härtung der Plan-Teile); Debug `state().ember`, `setEmber`, `spawnUpdraft`.
- Tests: `ember`, `m9save`, T1, T2 (ohne Stoß/Glocke), T4, TT1; A1–A8, A11, A12, A17, A18, A30; V1, V2, V3, V5, V19, V21.

**Stufe 2 – Steigschlot, Steigstoß, Mission 6**
- Gebäude `vent` (Modell, Erzeugung, Klappe, Glocke, Säule), Steigstoß, `missions.m6`, Klänge Schlot/Stoß.
- Harness M6-Inseln; Messung V4, V6, V7, V18 (M6).
- Tests: `vent`, T3 (Schlot), T5; A9, A10, A13, A19.

**Stufe 3 – Aschesegler, Mission 7** *(Schnittlinie: danach ist ein spielbares Teilkapitel I–L fertig)*
- `soarer.ts` + Modell + Klänge, Kerne, Nachwachsen, `missions.m7`, Hinterhalte K–L mit Seglern, Wellenzeile.
- Messung V8, V9, V10.
- Tests: `soarer`, T6, TT2 (M7); A15, A20.

**Stufe 4 – Krampe und Mission 8, Schwingenhalle und Mission 9**
- `clamp.ts` + Modell, Lösen (alle Eingaben, Touch-Halten), Kuppel-Abgleiten, Passage `m8`; Gebäude `hangar`, Siegel, Wächter, `m9`;
  MG-Zielhilfe Pad/Touch.
- Messung V11–V15, V20.
- Tests: `clamp`, `hangar`, T3 (Halle), T7, T8; A14, A16, A21, A22.

**Stufe 5 – Glutesse, Mission 10, Epilog 2, Feinschliff**
- `forge.ts` + Modell (≤ 14 k / 9 k), Rhythmus mit Musik-Sync, Schlacke + Hagelturm-Wache, Ermüdung, Aufstieg, Erkalten, Leiste mit
  Atem-Bogen, Checkpoints; Epilog 2, Kapitel-Statistik; Klang Esse.
- Messung V16, V17, V22–V26; Leistungslauf Pixel 7.
- Tests: `forge`, T9–T12, TT2 (M9/M10), TT3; A23–A29, A31–A35.

Jede Stufe endet mit grünem `npm run typecheck`, `npm test`, `npm run test:e2e`, einem spielbaren Stand und einem Preview-Deploy für
den Playtest. Reicht die Zeit nicht, wird nach Stufe 3 gemergt (Glutriff mit M6/M7, L–M „Mission 8 – folgt“). Stufe 4–5 folgen
dann als eigener Merge.

---

## 25. Offene Fragen an den Product Owner (Vorschlag = vorläufige Entscheidung des Leads)

1. **Freischaltung erst nach Kampagnenende (Sieg M5)?**
   Vorschlag: **ja.** Das Kapitel setzt auf der fertigen Insel auf (alle Kniffe, 8 Sockel), und der Ausblick steht seit M7 auf der Karte.
   Ein früherer Zugang würde die Balance von M6–M10 auf zwei Inselstände verteilen.
2. **Fünf Missionen in einer Region** (Wolkenmeer 3, Sturmgürtel 2, Glutriff 5) – oder Glutriff auf zwei Blätter teilen?
   Vorschlag: **ein Blatt, sechs Wegpunkte.** Die Teilung brächte nur Blätterei. Die GDD-Zahl „10 Missionen über 3 Regionen“ bleibt
   erfüllt, und das letzte Kapitel darf das längste sein.
3. **Endgegner Phase 2 nur mit dem Gleiter?**
   Vorschlag: **ja, mit Notweg.** Das Muster unterscheidet sich so klar vom Sturmträger (Säule 2 „Rollenwechsel“). Ab dem 6. Atemfenster
   steigt die Esse in Turmreichweite (V17: Turm-Spieler können gewinnen, aber deutlich schwerer). Dazu Zielhilfe, Halle und Zeitlupe.
4. **Krampen zwingen zu Fuß** (E halten), ohne Kampf zu Fuß?
   Vorschlag: **ja.** Das löst die GDD-„Entermannschaft“ ohne Personen und ohne Figuren-HP ein. Die Kuppel (Vorrang Schild) ist die
   Alternative für Spieler, die im Turm bleiben wollen.
5. **Gegner und Esse kalt-türkis statt lava-orange?**
   Vorschlag: **ja.** Freund und Feind auf einen Blick (ART-DIRECTION 6). Warm ist das Riff und unsere Seite, kalt ist die Räuberseite.
   „Die kalte Esse“ macht das zum Teil der Erzählung.
6. **Grafikstil:** Neue Assets nur im neuen Stil und Standard auf „Neu“ umstellen?
   Vorschlag: **Formen nur einmal entwerfen** (M8-Bausatz) und für „Einfach“ eine schlichte Fassung aus denselben Grundkörpern ableiten.
   `TUNING.art.defaultStyle` wird mit **Stufe 1** auf `'neu'` gestellt, sobald der Pixel-7-Playtest die Glutriff-Totale ≤ 270 k und
   ≥ 45 FPS bestätigt. „Einfach“ bleibt Rückfall (M8 25).
7. **Altersfreigabe:** USK ≤ 12 wäre erlaubt – nutzen wir den Spielraum?
   Vorschlag: **nein, Richtwert 6 bleibt.** Kein Lava-Tod, keine brennenden Figuren, keine Personen. Glut und Feuer zeigen sich nur an
   Maschinen und Gestein. Der Ton bleibt märchenhaft (ESSENCE 6.4).
8. **Ausblick nach Kapitel 2?**
   Vorschlag: **kein Teaser.** Kampagne v1 ist mit 10 Missionen vollständig. Ein neues Versprechen ohne Plan wiederholt die Lehre
   „Story bricht ab“. Das freie Spiel und das erneute Spielen der Missionen bleiben.
9. **Steigschlot mit Klappe** (eine Bedienung mehr)?
   Vorschlag: **ja.** Die Bedienung kennt man vom Pylon (E tippen), sie ist erst ab M7 wichtig und schafft die Entscheidung
   „Aufzug für Segler oder Energie und Glocke“ (V9).
10. **Esse-Rhythmus auf den Musiktakt** (40 s = 16 Takte)?
    Vorschlag: **ja.** Die Musik wird zur Ansage (Atmen = Trommeln aus), ein eigenes Merkmal gegen die „eintönige“ Musik des Vorbilds.
    Bei 0,3× tragen Bild und Effektklang die Ansage.
11. **Kapitel-2-Schwierigkeit:** härter als Kapitel 1 (Härte 1,55–1,8)?
    Vorschlag: **ja, moderat.** Die Insel ist voll ausgebaut. Checkpoints je Welle und Phase, Herz-Untergrenze 40 % und
    Nachwachs-/Wiederholregeln verhindern Sackgassen.
12. **Gleiter-Flugraum nach unten** im Glutriff auf −150 m erweitern?
    Vorschlag: **ja, nur an N und für das Südsiegel.** Sonst bleibt die Grenze bei −60 m (Wolkendecke als Boden).
