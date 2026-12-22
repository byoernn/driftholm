# M5 – Reisen: die Insel legt ab

**Ziel:** Driftholm wird zum **Schiff**. Nach einer Mission legt die Insel ab und fährt über eine kleine **Himmelskarte** zum
nächsten Wegpunkt. Die Fahrt ist **kurz und spielbar** (60–120 s bei 1×): Wolken und ferne Inseln ziehen vorbei, man läuft, baut
und baut Kniffe aus wie in jeder Ruhe. Unterwegs passiert **ein Ereignis je Teilstück** – ein **Wrack** zum Bergen, ein
**Händler** zum Tauschen oder ein **Hinterhalt**. Die Fahrt kostet **Energie**, aber nie den Weg: ist der Speicher leer, treibt
die Insel langsamer weiter. **Mission 3 „Schleierpass“** bringt das neue Element dieses Meilensteins: **Fahrt unter Beschuss** –
die Insel fährt *während* der Wellen, und der **Fahrthebel** verteilt die Energie zwischen Antrieb und Abwehr.

**Auftrag des Leads (verbindlich):**
- Himmelskarte als eigene Ansicht (Desktop, Gamepad, Touch quer ab 640×360, Tippfelder ≥ 40 px); 5–7 Wegpunkte als verzweigter
  Pfad; Mission 1 und 2 werden Wegpunkte; mindestens eine neue Mission 3 mit neuem Element (kein Klon einer bekannten Mission).
- Fahrt spielbar und kurz, Zeitskala 0,3/1/3 gilt; Kosten aus der Energie mit klarer Entscheidung, keine Falle.
- Zufallsereignisse deterministisch per Seed: mindestens Wrack (Bergen per Gleiter oder Jetpack), Händler (Relikt ↔ Energie /
  Kniff-Material), Hinterhalt (kleine Welle, bestehender Kampf und Vorrang). Häufigkeit/Belohnung gegen die M4-Balance;
  Messziele für den Harness.
- Speicher: neue Version, Migration aus v4, Checkpoint in Fahrt und Ereignissen, kein Fortschrittsverlust.
- Karte ersetzt das bisherige „nächste Mission“. **Tastenbelegungs-Menü ist nicht Teil von M5.**

Baut auf M2 (Gürtel, Relikte, Bauen), M3 (Wellen, Gleiter, Checkpoint), M3.1 (Kreise, Vorrang) und M4 (Kniffe, Werkbank, Truhe,
Missionsfolge, Speicher v4) auf. Alle Werte sind Vorschläge für `src/config/tuning.ts` (neuer Block `travel`; Ergänzungen in
`missions`, `progress.kniffe`, `save`, `render`). Einheiten wie bisher: Energie **E**, Zeiten s **Simulationszeit** (sofern nicht
„Echtzeit“ steht), Winkel Grad, Polarwinkel `atan2(z, x)`, Strecken in m.

---

## 1. Umfang

### 1.1 Drin
1. **Himmelskarte** (Kap. 3): eine Ansicht, 6 Wegpunkte (einer gesperrt als Ausblick), 6 Teilstücke, verzweigt. Geöffnet über das
   Herzstein-Menü (Steuerpult an der Herzstein-Wiege) und die Sieg-Tafel.
2. **Fahrt** (4): Ablegen, Fahren, Anlegen; die Welt zieht an der Insel vorbei; Antrieb im Kreis **Wartung**; Grundfahrt ohne
   Energie; freie Bewegung, Bauen, Werkbank, Gleiter.
3. **Ankerplatz** (4.5): Die Nachbarinsel ist nicht mehr fest – jeder Wegpunkt bringt seine eigene Ankerinsel mit (Mooszahn ist
   die Ankerinsel des ersten Wegpunkts).
4. **Ereignisse** (5–8): Fahrplan je Spielstand aus einem Seed; Wrack (Bergegut an Deck, Treibgut in der Luft per **Fanghaken**
   des Gleiters), Händler (Tausch-Tafel), Hinterhalt (Nebenwelle mit **Plünderung** statt Niederlage).
5. **Kniff „Zugsegel“** (5.4): neue Kniff-Art, 2 Stufen, senkt die Fahrtkosten – aus dem ersten Wrack und aus Mission 3.
6. **Mission 3 „Schleierpass“** (9): Passage-Mission; Wellen nach Fahrzeit, Torwelle nach Strecke; **Fahrthebel** (Treiben /
   Fahrt / Volle Fahrt) als neues Bedienelement.
7. **Missionsfolge über die Karte** (10): Sieg-Tafel „Zur Himmelskarte“, Herzstein-Zeile „Himmelskarte“ statt „Sturmkante
   beginnen“; Ankunft an einem Missions-Wegpunkt beginnt die Mission.
8. **Speicher Version 5** (11): Reise, Fahrt, Ereignis-Zustand, Migration aus v4, Checkpoints.
9. Debug-API, Harness-Erweiterungen, Messziele V1–V15, E2E inkl. Touch.

### 1.2 Bewusst nicht drin – mit Begründung
| Kandidat | Warum nicht jetzt |
|---|---|
| Tastenbelegungs-Menü | Lead-Vorgabe: eigener Meilenstein. Neue Aktionen (`driveNext`, Karte) werden wie bisher als Aktionen in `src/input` angelegt, damit das Menü sie später ohne Umbau aufnimmt. |
| Insel bewegt sich physikalisch (Rapier-Körper, Neigen in Kurven) | Die Heimatinsel bleibt das **Bezugssystem** (Ursprung, feste Collider). Eine bewegte Insel würde Figur-Controller, Gleiter-Landung, Gegner-Anflug und alle M2–M4-Messungen berühren. Bewegung wird durch die **vorbeiziehende Welt** gezeigt (4.3) – das wirkt gleich und kostet nichts. |
| Mehr als eine Region, Missionen 4–10 | Die Karte ist datengetrieben (`travel.nodes/legs`); der gesperrte Wegpunkt „Sturmgürtel“ zeigt, dass es weitergeht. Inhalte folgen in eigenen Paketen. |
| Entermannschaft, Figuren-Verwundbarkeit, Hangar | wie M4 1.2 – eigenes Kampf-Paket. Der Hinterhalt nutzt nur vorhandene Gegner. |
| Wiederholbare Ereignisse (Farmen) | Ereignisse nur bei der **ersten** Befahrung eines Teilstücks (5.2). Sonst ließe sich Energie/Relikte endlos erfahren und die M4-Balance kippen. |
| Freies Steuern der Insel (Kurs mit dem Stick) | Säule 3 „wenig Verwaltung“: Die Entscheidung liegt in der Route und im Fahrthebel, nicht im Lenken. |

---

## 2. Spielablauf im Überblick

```
 [A Mooszahn] Mission 1 „Erste Wacht“ ──► Sieg ──► Himmelskarte
      │                                   (B oder C wählen, Kosten und Gegend sehen)
      ├── Teilstück A–B (Wolkenbank) ──► [B Lichtbank]  Rast, 1 Relikt ──┐
      │                                     │ B–C (Querweg)              ├── B–D / C–D ──► [D Sturmkante] Mission 2
      └── Teilstück A–C (Grat) ────────► [C Gratwacht] Rast, 1 Relikt ──┘
                                                                         [D] ──── Passage D–E = Mission 3 „Schleierpass“ ───► [E Stille Bucht]
                                                                                                                            └── E–F gesperrt: [F Sturmgürtel] „folgt“
```
- Bis zur Sturmkante fährt man **2 oder 3 Teilstücke** (A–B–D, A–C–D, A–B–C–D, A–C–B–D) und erlebt 2–3 Ereignisse.
- Zurückfahren ist immer erlaubt (z. B. nach Mooszahn, um vergessene Relikte zu holen) – kostet Fahrtenergie, bringt aber **kein
  neues Ereignis** auf schon befahrenen Teilstücken.
- Ein Rhythmus aus **Ruhe → Ausflug → Gefecht → Heimkehr** (ESSENCE 6.4) entsteht jetzt auch zwischen den Missionen.

---

## 3. Himmelskarte (`TUNING.travel.map`)

### 3.1 Öffnen und Rolle
- **Steuerpult an der Herzstein-Wiege** (kein Sockel, kein eigener Interaktionspunkt): Messing-Steuerrad mit Kartentisch, an der
  Wiege angebaut (Holz, Messing, Segeltuch – ART-DIRECTION 4). Begründung: Der Herzstein ist von überall in der Inselmitte
  erreichbar und hat schon ein Menü; ein zweiter Ort würde auf dem Handy einen weiteren Kontextknopf kosten.
- **Herzstein-Menü** neu: `['repair', 'workbench', 'map', 'close']`. Die Zeile `mission` aus M4 8.3 entfällt.
  - `map` heißt je nach Zustand: „Himmelskarte“ (angelegt), „Fahrt: Lichtbank · 62 %“ (unterwegs, Karte nur ansehen),
    **„Weiterfahren“** (`continue`, während Wrack/Händler – startet ohne Karte die Weiterfahrt, 6.5/7.4).
- **Sieg-Tafel** jeder Mission: Knöpfe **„Zur Himmelskarte“** (vorausgewählt), „Weiter bauen“, „Mission neu beginnen“
  (ersetzt „Weiter: Sturmkante“).
- Die Karte ist eine **Tafel über dem laufenden Spiel**: Die Simulation läuft weiter (wie Werkbank-Tafel), Zeitschalter wirkt.
  Während die Karte offen ist, zeichnet die 3D-Szene auf Touch-Geräten nur jedes 2. Bild (`render.mapFrameSkip` 2).

### 3.2 Aussehen (eigen)
- Holzrahmen wie die übrigen Tafeln (M2 5.5), darin **gezeichnete Karte auf Segeltuch**: tintenblaue Linien, ockerfarbene
  Wolkenbänke als Schraffur, Windrose mit Driftholm-Herz in der Mitte. Keine Anlehnung an Karten bestehender Spiele.
- **Wegpunkte** als Messingnieten (Ø 18 px Desktop, 22 px Touch; Tippfeld ≥ 44 px) mit Symbol:
  Anker = hier liegt die Insel · gekreuzte Bolzen = Mission (gewonnen: mit Lorbeer-Ring) · Zeltdach = Rast · Torbogen = Passage ·
  Schloss = gesperrt. Besuchte Wegpunkte gefüllt, unbesuchte hohl.
- **Teilstücke** als gestrichelte Tintenlinien; befahrene durchgezogen. Auf der Mitte jedes unbefahrenen Teilstücks ein
  **Gegend-Zeichen** (Wolkenbank = Treibgut-Feder, Grat = Laterne + Bolzen) – die Art des Ereignisses bleibt bis zur Fahrt verborgen,
  die Gegend gibt die Wahrscheinlichkeit an (5.1). Nach der Fahrt steht dort das Symbol des erlebten Ereignisses.
- Unterwegs: kleines Inselsymbol auf der Linie an der aktuellen Strecke, Ereignis-Punkt als Kringel.
- Offene Relikte eines Wegpunkts (nicht geborgen): Zahl am Wegpunkt („2 Relikte“), damit nichts vergessen wird.

### 3.3 Bedienung

| | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Wegpunkt wählen | Klick auf Wegpunkt; A/D bzw. ←/→ (und W/S) wechseln zwischen **erreichbaren** Nachbarn | Steuerkreuz / linker Stick | **Tipp** auf Wegpunkt |
| Ablegen | Knopf „Ablegen“ klicken, E / Enter | A | Knopf „Ablegen“ (≥ 48 px hoch) |
| Schließen | Esc / Backspace / Rechtsklick, ✕ | B | ✕ oben rechts (≥ 40 × 40 px) |

- Wählbar sind nur Nachbarn des aktuellen Wegpunkts über ein offenes Teilstück. Ein Tipp auf einen nicht erreichbaren Wegpunkt
  zeigt seine Karte ohne Knopf („Nicht direkt erreichbar“).
- **Zwei Schritte bis zur Abfahrt** (wählen, „Ablegen“). Bei Passage/Mission erscheint im Infofeld der Hinweis „Die Mission
  beginnt mit dem Ablegen“, der Knopf heißt dann „Mission beginnen“ (kein dritter Bestätigungsschritt – der Text ist die Warnung).
- Ablegen ist **gesperrt** (Knopf grau, Grund im Infofeld) wenn: eine Mission läuft (`calm/warning/attack` – „Erst die Mission
  abschließen“), die Figur nicht auf der Heimatinsel ist („Erst auf die eigene Insel zurück“), eine Fahrt läuft („Unterwegs“).
- Die Karte ist auch im Kampf und unterwegs **ansehbar**.

### 3.4 Infofeld (Inhalt je gewähltem Wegpunkt)
„**Lichtbank** · Rast · 1 Relikt“ / „640 m · ≈ 1:20 · ≈ 80 E“ / „Speicher 140 E“ / „Wolkenbank: ruhige Luft, Treibgut gesichtet“.
- Reicht der Speicher nicht (Speicher + erwartete Einnahme der Fahrt < Kosten), steht in Bernstein: „Speicher reicht für ≈ 60 % –
  danach Grundfahrt (langsamer, ≈ 1:55)“. **Kein Sperren** – die Insel kommt immer an (4.2).
- Mission: „**Sturmkante** · Mission 2 · 6 Wellen · Ankunft beginnt die Ruhe (2:30)“.
- Zahlen kommen aus derselben Rechnung wie die Fahrt (`voyage.estimate(leg)`), Rundung auf 5 E und 5 s.

### 3.5 Layout
- **Desktop/Gamepad** (≥ 960 px): Tafel 80 % der Breite, max. 960 × 560 px, Karte links (70 %), Infofeld rechts.
- **Touch 640×360:** Tafel randlos (Ränder 8 px, Sicherheitsabstand Notch `env(safe-area-inset-*)`), Karte links **≥ 380 × 300 px**,
  Infofeld rechts ≥ 210 px breit; „Ablegen“ unten im Infofeld 48 px hoch, volle Infofeld-Breite. Wegpunkte so angeordnet, dass der
  kleinste Abstand zweier Wegpunkt-Mittelpunkte ≥ 56 px ist (Kartenkoordinaten in `travel.nodes[].map` 0–100 × 0–60 werden auf die
  Kartenfläche skaliert). HUD (Gürtel, Weiche, Medaillon, Stick-Zone) ist bei offener Karte ausgeblendet; Toasts erscheinen über
  der Tafel (oben Mitte).
- **844×390 / 863×360:** wie 640, Karte breiter.

---

## 4. Die Fahrt (`TUNING.travel.drive`, `travel.visual`)

### 4.1 Ablauf eines Teilstücks
| Abschnitt | Dauer / Strecke | Was passiert |
|---|---|---|
| **Ablegen** | `undockTime` 8 s, Insel beschleunigt in `accelTime` 6 s | Ankerinsel löst sich und treibt zurück (4.5), Taue-Knarzen, Windfahnen drehen in den Fahrtwind |
| **Fahrt** | Strecke `leg.length` (480–800 m) mit Stufen-Geschwindigkeit | Welt zieht vorbei; bei `eventAt` (35–65 % der Strecke, aus dem Fahrplan) **dreht die Insel bei** (Bremsen 6 s) – Ereignis (5–8) – danach geht es weiter |
| **Anlegen** | Bremsen `decelTime` 6 s, `dockTime` 8 s | Neue Ankerinsel kommt aus der Ferne, legt sich an den Ankerplatz; Glocke + Toast „Lichtbank erreicht“; Speichern |

Nominale Fahrzeit bei Stufe „Fahrt“ (8 m/s, voll versorgt): A–B 80 s, A–C 90 s, B–C 60 s, B–D 100 s, C–D 75 s (+ Ab-/Anlegen ≈ 14 s,
sie zählen nicht zur Strecke). Mit Zeitskala 3× (erlaubt, solange keine Gegner aktiv sind; M3 7) schrumpft das auf 20–35 s
Echtzeit – wer warten will, wartet kurz; wer auf der Insel etwas zu tun hat, hat Zeit.

### 4.2 Antrieb und Kosten – die Entscheidung
- Der **Antrieb** ist ein Verbraucher im Kreis **Wartung** (M3.1 2), ausdrücklicher Auftrag (läuft also auch im Kampf, mit dem
  Rang des Kreises). Bedarf je Stufe:

| Stufe | Geschwindigkeit voll versorgt | Bedarf | Kosten je 100 m |
|---|---|---|---|
| **Treiben** (`drift`) | 4 m/s | 0 E/s | 0 E |
| **Fahrt** (`cruise`, Standard) | 8 m/s | 1,0 E/s | 12,5 E |
| **Volle Fahrt** (`full`) | 12 m/s | 2,5 E/s | 20,8 E |

- **Geschwindigkeit** = `drift.speed + (stufe.speed − drift.speed) · Versorgung` (Versorgung 0…1 = Zuteilung / Bedarf, geglättet
  wie die Kreise, `demandSmoothing`). Bei leerem Speicher teilt sich der Antrieb mit Bau/Reparatur/Werkbank die Einnahme (M3.1 4.2)
  und fährt mindestens mit Grundfahrt 4 m/s. **Die Insel bleibt nie stehen** – außer beim Beidrehen für ein Ereignis.
- Teilstück-Kosten bei „Fahrt“: A–B 80 E, A–C 90 E, B–C 60 E, B–D 100 E, C–D 75 E; mit Zugsegel 1/2 (5.4) × 0,8 / × 0,6.
  Bezug: Eine M1-Ende-Insel nimmt in Ruhe ≈ 4,5–5,5 E/s ein (Grund 0,5 + 2 Generatoren + 2 Windräder), eine Fahrt also ≈ 20 % der
  Einnahme derselben Zeit (Messziel V2).
- **Die Entscheidungen:** (1) **Route** – kurz/billig oder lang mit anderer Gegend; (2) **Wann ablegen** – erst Herzstein reparieren,
  Kniff ausbauen, bauen, oder sofort; (3) unterwegs **was mit der Energie** – sie fließt in Antrieb, Werkbank und Bau zugleich;
  (4) ab Mission 3 der **Fahrthebel** (Treiben spart, Volle Fahrt eilt). Keine Entscheidung führt in eine Sackgasse: Kosten werden
  laufend gezogen (wie ein Bau), nie vorab; „Energie sperrt nie“ (M2 5.3).
- **Fahrthebel** ist ab dem Start von Mission 3 freigeschaltet (`drive.unlockMission` `'m3'`) und gilt danach auch auf normalen
  Fahrten. Vorher fährt die Insel immer mit „Fahrt“ (kein Bedienelement, kein Erklärbedarf vor seinem Auftritt).

### 4.3 Die Welt zieht vorbei (Darstellung, ohne Physik)
Die Heimatinsel bleibt im Ursprung; bewegt wird alles andere entgegen dem **Kurs** (Polarwinkel `leg.heading`, nur Darstellung):
- **Wolken:** die vorhandene Instanz-Wolkenschicht (`sky.ts`, eine InstancedMesh) bekommt eine Verschiebung `offset += −v · dt ·
  visual.cloudScrollMul` mit Umlauf in einem Kasten von `cloudWrap` 1200 m – kein neuer Draw Call.
- **Ferne Inseln:** `farIslands.count` 6 Instanzen aus `variants` 3 vorgebauten, vereinfachten Inselformen (aus `createIsland` mit
  wenig Segmenten, eine zusammengeführte Geometrie je Variante, **keine Collider, keine Schatten**), seitlich 150–600 m, Höhe
  −60…+40 m, erscheinen hinter dem Fernnebel (`fadeIn` 500 m) und verschwinden hinter der Insel. ≤ 3 Draw Calls.
- **Fahrtwind:** Windlinien-Partikel aus dem bestehenden Pool (`streaks.count` 40, Touch 20) nur bei v > `streaks.minSpeed` 6 m/s.
  Windräder und Windfahnen drehen sich in den **scheinbaren Wind** (Mittel aus `wind.fromDeg` und Fahrtwind, Gewicht
  `apparentWindMix` 0,5) – nur Darstellung; die **Erzeugung bleibt unverändert** (Balance).
- **Klang:** Windrauschen-Pegel steigt mit v (`audio`-Parameter `travelWindGain`), Taue knarzen beim Ablegen/Anlegen, Glocke bei
  Ankunft. Keine Kamera-Bewegung durch die Fahrt (Übelkeit am Handy); Sonne und Licht bleiben fest.
- **Mission 3:** zusätzlich Felsnadeln, die aus dem Wolkenmeer **unter** der Insel ragen (Spitzen ≤ −20 m relativ zur Inselkante,
  seitlich 90–160 m – kreuzen keine Gegnerbahn) und zwei **Torfelsen** am Ende (9.6).

### 4.4 Was der Spieler unterwegs darf
Alles wie in Ruhe: laufen, springen, Jetpack, bauen, abreißen, Werkbank, Truhe, Gleiter fliegen (der Gleiter fliegt im Bezugssystem
der Insel – er „fährt mit“), Zeitlupe/Schnell. Kampfsysteme ruhen bis zu einem Hinterhalt. Der Herzstein kann außerhalb von Wellen
nicht unter `minHpOutsideWave` fallen (M3, unverändert).

### 4.5 Ankerplatz statt fester Nachbarinsel
- Es gibt **einen** Ankerplatz (Richtung `anchor.angleDeg` 135°, wie Mooszahn heute). An ihm liegt je Wegpunkt dessen
  **Ankerinsel** (`travel.nodes[].anchor`: Seed, Radius, Tiefe, Kantenabstand, Höhe). A = Mooszahn mit den heutigen Werten
  (`neighborIsland`, Relikte N1–N3, Fund K2) – bitgleich zum bisherigen Spiel, solange man nicht ablegt.
- **Ablegen:** Ankerinsel bewegt sich als kinematischer Körper weg (Figur darauf wird mitgenommen), ab `anchor.colliderDrop` 40 m
  Kantenabstand werden ihre Collider entfernt, ab 400 m wird sie entsorgt (Geometrie freigeben). **Anlegen:** neue Ankerinsel wird
  bei 400 m aufgebaut (Geometrie, Deko, Relikte), Collider ab 40 m, Endlage nach `dockTime`. Immer höchstens **eine** Ankerinsel
  (+ während des Übergangs die alte als reine Darstellung).
- Relikte und Funde einer Ankerinsel liegen in deren lokalen Koordinaten und wandern mit. IDs bleiben stabil (`N1`…`N3`, `K2`; neu
  `B1`, `C1`); geborgene stehen weiter in `collected`/`progress.found`.
- Ereignisse nutzen denselben Platz: Wrack und Händler legen dort an (6, 7), weil er während der Fahrt frei ist.

---

## 5. Ereignisse und Fahrplan (`TUNING.travel.legs`, `travel.plan`)

### 5.1 Teilstücke

| ID | von–nach | Länge | Kurs (Darstellung) | Gegend (Kartenzeichen, Text) | Ereignis-Lose (Gewicht) |
|---|---|---|---|---|---|
| `A-B` | Mooszahn – Lichtbank | 640 m | 20° | Wolkenbank „ruhige Luft, Treibgut gesichtet“ | Wrack 3 · Stille 1 |
| `A-C` | Mooszahn – Gratwacht | 720 m | 340° | Grat „Handelsroute, Räuber gesichtet“ | Händler 2 · Hinterhalt 2 |
| `B-C` | Lichtbank – Gratwacht | 480 m | 270° | Querwind „wechselhaft“ | Wrack 1 · Händler 1 · Hinterhalt 1 |
| `B-D` | Lichtbank – Sturmkante | 800 m | 350° | Grat „Räuber gesichtet“ | Hinterhalt 2 · Händler 1 · Wrack 1 |
| `C-D` | Gratwacht – Sturmkante | 600 m | 30° | Wolkenbank „Treibgut gesichtet“ | Wrack 2 · Händler 1 |
| `D-E` | Sturmkante – Stille Bucht | 1100 m (25; vorher 1800 m) | 0° | Passage **Mission 3** (9) | – (eigene Wellen) |
| `E-F` | Stille Bucht – Sturmgürtel | – | – | gesperrt „folgt“ | – |

„Stille“ = kein Ereignis, nur Fahrt (bewusst: Atempause, ESSENCE 6.4).

### 5.2 Fahrplan (deterministisch)
- Beim **frischen Spielstand** wird `voyage.seed` gezogen (32 Bit, `Math.random` einmalig; im Testmodus `travel.plan.testSeed` 1
  bzw. Debug `setVoyageSeed`) und gespeichert. Daraus entsteht der **Fahrplan**: je Teilstück Ereignisart, `eventAt`
  (gleichverteilt in `[eventAtMin 0,35, eventAtMax 0,65]`) und Ereignis-Seed (Inhalte, Positionen, Richtungen).
- **Regeln, gegen die der Plan geprüft wird** (alle vier einfachen Wege A→D: A-B-D, A-C-D, A-B-C-D, A-C-B-D):
  1. jeder Weg hat **≥ 1 Wrack** (Bergen ist das Herz des Reisens),
  2. jeder Weg hat **≤ 1 Hinterhalt** (vor der Sturmkante kein Zermürben),
  3. jede der drei Arten kommt im Plan **mindestens einmal** vor (wer die Karte erkundet, sieht alles).
- Verletzt ein Zug die Regeln, wird mit demselben RNG neu gezogen (höchstens `plan.maxTries` 32); danach Rückfall-Plan
  `plan.fallback`: A-B Wrack, A-C Händler, B-C Hinterhalt, B-D Wrack, C-D Wrack (erfüllt alle Regeln). Der Plan wird **gespeichert**
  (nicht bei jedem Laden neu berechnet), damit Tuning-Änderungen laufende Spielstände nicht umwürfeln.
- **Nur die erste Befahrung** eines Teilstücks (gleich in welcher Richtung) hat ein Ereignis. Danach ist es „befahren“.
- Inhalte (Relikt-Arten, Positionen, Hinterhalt-Richtung) kommen aus dem Ereignis-Seed (`mulberry32(seed ^ hash(legId))`), sind
  also für denselben Spielstand stabil – auch nach Laden mitten im Ereignis.

### 5.3 Beidrehen und Weiterfahren
- Bei `eventAt` bremst die Insel in 6 s auf 0 („Insel dreht bei“, Glocke ×2), der Antrieb zieht nichts mehr (`held`), Toast nennt
  das Ereignis. Wrack/Händler legen in `dockTime` 8 s am Ankerplatz an. Hinterhalt beginnt sofort mit der Vorwarnung.
- **Weiterfahren** (Wrack, Händler) nur auf Wunsch des Spielers: Herzstein-Zeile „Weiterfahren“, beim Händler zusätzlich die letzte
  Zeile der Tausch-Tafel. Kein Zeitdruck, kein automatisches Ablegen (keine Falle für jemanden, der gerade auf dem Wrack steht).
- Beim Hinterhalt geht es nach Wellenende **automatisch** nach `ambush.resumeDelay` 5 s weiter (Toast „Weiterfahrt“).

### 5.4 Kniff „Zugsegel“ (`progress.kniffe.sail`)
| ID | Name | Stufen | Kosten | Dauer | Wirkung je Stufe | Quelle |
|---|---|---|---|---|---|---|
| `sail` | Zugsegel | 2 | 30 / 50 E | 8 / 10 s | Antriebs-Bedarf × (1 − 0,2 · Stufen) – also 0,8 / 0,6 | Stufe 1: Treibgut des **ersten** Wracks; Stufe 2: Torwelle Mission 3 |

Gilt für alle Stufen und auch in Mission 3. Sichtbar: zusätzliches Rahsegel am Steuerpult. Werkbank-Kopf „ausgebaut x/12 Stufen“.
Findet ein Spielstand kein Wrack mehr (alle Wege befahren, Wrack verpasst), gibt der Händler die Rolle als Tausch an (7.2) – der
Kniff ist nie unerreichbar.

---

## 6. Wrack (`TUNING.travel.wreck`)

### 6.1 Idee
Ein zerschelltes Lastenfloß – zersplitterte Planken, ein zerrissenes Ballonsegel, verstreute Kisten mit Messingbeschlägen
(eigene Form, Handwerk-Fantasy) – treibt an. **Zwei Wege zum Bergen:** an Deck per **Sprung + Jetpack** (wie der Weg nach Mooszahn)
und in der Luft per **Gleiter** (Treibgut, nur fliegend erreichbar). Beides belohnt die Kernfähigkeiten aus M1/M3 ohne neues
Steuerschema.

### 6.2 Werte und Aufbau
- Wrack-Insel: `createIsland(seed, radius 6, { plateau 0.6, depth 6 })` plus Planken-Deko, Kantenabstand `edgeGap` **10 m**, Höhe
  `yOffset` −3 m (Mooszahn: 12 m / −4 m, bewährt mit Jetpack-Gipfel +15 m).
- **Bergegut an Deck:** `deckCount` 2 Kisten, aufsammeln wie Relikte (≤ 1,2 m horizontal, ≤ 2,0 m vertikal), Inhalt je ein
  Glut-Relikt aus `deckPool` `['windmill:glut', 'generator:glut', 'turret:glut', 'pylon:glut']` (2 verschiedene). Gürtel voll →
  Überlauf wie M4 (Truhe, sonst federt die Kiste zurück und bleibt liegen).
- **Treibgut:** `driftCount` 2 schwebende Bündel (Kiste unter kleinem Segeltuch-Schirm), Lichtsäule wie Relikte, aber sichtbar bis
  `beamRange` 220 m. Lage: Abstand zur Inselmitte `[40, 75]` m, Höhe `[−8, +22]` m relativ zur Inselkante, Winkel innerhalb
  ± `driftSectorDeg` 70° um den Ankerplatz, Mindestabstand untereinander 15 m, nie in Gleiter-Start- und Landebahn (± 20° um
  `glider.padAngleDeg`). Inhalt: **erstes Wrack des Spielstands**: Kniff-Rolle `sail` + 1 Glut-Relikt; jedes weitere Wrack:
  2 Glut-Relikte.
- **Fanghaken (neu, Gleiter):** passiv. Kommt die Gleitermitte einem Treibgut näher als `snagRadius` **3,5 m**, hängt es sich an
  (Seil-Klack, Toast „Treibgut am Haken (1/2)“), höchstens `snagMax` 2. Abgeliefert wird bei der **Landung am Steg** (auch per
  Autopilot) – in den Gürtel / die Truhe / sonst abgelegt am Steg. Wird der Gleiter zerstört, segelt das Treibgut in `snagReturn`
  4 s an seinen Platz zurück (nie verloren, solange das Wrack da ist). Kein Fanghaken ohne Wrack (nur Treibgut ist fangbar).
- Der Gleiter selbst bleibt unverändert (Werte, Bolzen, Autopilot, M3 6).

### 6.3 Weiterfahren
Herzstein-Zeile „Weiterfahren“. Liegt noch Bergegut/Treibgut draußen, kommt einmal die Rückfrage-Zeile „Noch 2 Bergegüter
draußen – trotzdem weiterfahren?“ (Bestätigen/Zurück). Nicht geborgenes Gut ist danach weg (bewusste Entscheidung, angekündigt).
Hängt Treibgut am fliegenden Gleiter, bleibt es am Haken und wird bei der Landung abgeliefert. Steht die Figur auf dem Wrack, ist
„Weiterfahren“ ausgegraut („Erst auf die eigene Insel zurück“).

### 6.4 Rechnung (Wert eines Wracks)
4 Glut-Relikte (bzw. 3 + Zugsegel). Glut-Relikte sind stark, aber einmalig (M2), und brauchen einen der 8 Sockel – ihr Wert liegt
im **Ersatz** eines Kristall-Gebäudes oder im **Verkauf** beim Händler (35 E, 7.2): 4 × 35 = 140 E Gegenwert ≈ die Kosten von
1,5 Teilstücken. Wrack und Händler greifen ineinander: Bergen lohnt sich auch für Spieler mit voller Insel.

---

## 7. Händler (`TUNING.travel.trader`)

### 7.1 Idee
Ein kleines Krämerfloß mit Laternenkranz und Flickenballon legt **direkt an der Inselkante** am Ankerplatz an (Planke, `dockGap`
0,6 m). Gehandelt wird von der Kante aus: in Reichweite `interactRange` 3 m des Planken-Endpunkts erscheint der Kontextknopf
„Handeln“ (E / Y / Tippen). Kein Sprung, kein Absturzrisiko – Komfort am Handy.

### 7.2 Tausch-Tafel
Holztafel wie die Werkbank (gleiche Form, Position, Bedienung, Zeilen ≥ 48 px Touch). Kopf: „Krämerfloß · Speicher 140 E“.
Zeilen (höchstens 6 sichtbar, sonst „Weitere (n) …“):

| Zeile | Inhalt | Regel |
|---|---|---|
| **Verkaufen** (je Relikt-Art im Gürtel/Truhe eine Zeile) | „Glut-Windrad (2) → +35 E“ | Kristall `sellCrystal` 20 E, Glut `sellGlut` 35 E; je Tipp 1 Stück; je Besuch höchstens `sellMax` 3 Stück. Energie über `credit` (gedeckelt durch Kapazität – ist der Speicher voll, ist die Zeile grau „Speicher voll“, nichts verfällt) |
| **Kaufen** (1 Angebot) | „Glut-Geschützturm ← 60 E“ | Art aus `buyPool` per Ereignis-Seed, Preis `buyGlut` 60 E, einmal je Besuch; Gürtel und Truhe voll → grau „Kein Platz“. Zahlung sofort aus dem Speicher (Handel ist kein Auftrag); zu wenig Energie → grau „Zu wenig Energie“ |
| **Fertigteil** (Kniff-Material) | „Fertigteil: Gürtelöse 2/3 sofort fertig ← 1 Relikt“ | nur wenn ein Kniff `learned > done` hat (der billigste); Preis 1 beliebiges Relikt, das im zweiten Schritt gewählt wird (Zeilen wie Verkaufen, „… geben“). Der Ausbau ist sofort fertig, ohne Energie und Zeit; läuft gerade ein Auftrag desselben Kniffs, wird er mit voller Erstattung von `drawn` beendet. Einmal je Besuch |
| ersatzweise **Kniff-Rolle** | „Kniff-Rolle: Zugsegel ← 1 Relikt“ | statt Fertigteil, wenn `sail` noch nicht gelernt und kein Fertigteil möglich |
| **Weiterfahren** | „Leb wohl – weiterfahren“ | schließt die Tafel und startet die Weiterfahrt (5.3) |
| Schließen | | Tafel zu, Händler bleibt |

- **Kein Kreislauf:** Kaufpreis ≥ `noLoopFactor` 1,6 × Verkaufspreis derselben Variante (60 ≥ 1,6 × 35). Höchstens 105 E Gewinn je
  Besuch (Messziel V6).
- Jeder Handel speichert sofort (11.3). Steht man im Gürtel-Platzmangel, nimmt die Truhe auf (M4).

---

## 8. Hinterhalt (`TUNING.travel.ambush`)

### 8.1 Ablauf
- Die Insel dreht bei, sofort **Vorwarnung** `warningTime` **10 s** (statt 15: die Insel ist unterwegs ohnehin „wach“; der Vorrang
  ist sichtbar im Toast „Hinterhalt! · Vorrang: Abwehr [V]“), dann **Angriff**. Alle Kampfregeln gelten unverändert: Kreise und
  Vorrang (M3.1), Kuppeln hochfahren, Werkbank und Auto-Wartung `held`, Zeitschnell → Normal, Zeitlupe/Reserve, Abschuss-Beute.
- **Nebenwelle** statt Mission: `sim.mission` bleibt (Phase `won` der letzten Mission); die Phasenmaschine läuft für die Dauer des
  Hinterhalts mit `side = { kind: 'ambush' }` durch `warning → attack` und kehrt danach nach `won` zurück. `wavesDone`,
  `missionsWon`, `missionStart` bleiben unberührt.
- **Gruppen** (Richtungen relativ, + Drehung `dirOffset` ∈ {0, 90, 180, 270}° aus dem Ereignis-Seed):

| t | Richtung | Inhalt |
|---|---|---|
| 0 s | 300° | 6 Schwärmer |
| 15 s | 60° | 4 Schwärmer + 1 Bomber |

  gesamt 10 S + 1 B, Härte 1, `attackTimeout` 120 s. (Zum Vergleich: M1 Welle 4 = 10 S + 3 B.)
- **Belohnung** bei Sieg: +30 E und 1 Glut-Relikt aus `rewardPool` (neben dem Herzstein abgelegt wie Wellen-Relikte).

### 8.2 Plünderung statt Niederlage
Fällt der Herzstein im Hinterhalt auf **`plunderAt` 20 %** seiner HP, ist der Hinterhalt **verloren, aber nicht die Reise**:
Die Räuber greifen `plunderShare` **40 %** des Speichers ab (sichtbarer Energie-Funkenstrom vom Herz zu den Gegnern), drehen ab
(zählen als entkommen) und die Fahrt geht weiter. Keine Belohnung. Der Herzstein sinkt im Hinterhalt nie unter `plunderAt`.
Toast: „Die Räuber plündern 56 E und drehen ab“. Begründung: Ein Fehlschlag zwischen zwei Missionen soll spürbar sein, aber
keinen Missionsstand und keine Bauten kosten (GDD 5: Frust vermeiden).

### 8.3 Checkpoint
Beim Beginn der Vorwarnung wird wie bei Wellen ein Checkpoint geschrieben (11.3). Neuladen im Hinterhalt beginnt ihn erneut ab
der Vorwarnung mit dem Stand von damals; es gibt kein „Welle wiederholen“ (es gibt keine Niederlage).

---

## 9. Mission 3 „Schleierpass“ – Fahrt unter Beschuss (`TUNING.missions.m3`)

### 9.1 Das neue Element und warum
**Die Insel fährt während der Wellen, und der Spieler entscheidet, wohin die Energie fließt: Antrieb oder Abwehr.** Wellen kommen
nach **Fahrzeit**; wer schnell fährt, ist früher durch und begegnet weniger Wellen, geht aber mit leerem Speicher ans Tor. Wer
treibt, kämpft öfter, erbeutet mehr und kommt mit vollem Speicher an. Am besten fährt, wer im **Rhythmus** schaltet: Volle Fahrt
in den Ruhestücken, Treiben/Abwehr im Gefecht.
- Es ist **kein neues System**, sondern die Verbindung zweier vorhandener: Antrieb im Kreis Wartung (4.2) + Vorrang (M3.1). Neu ist
  nur der **Fahrthebel** als Bedienelement. Das passt zu Säule 1 („die Insel ist dein Schiff“) und zum Wunsch nach Missionsvielfalt
  („nicht nur Abschießen“, ESSENCE 6.4).
- **Kein Klon:** Begleitschutz-, Ausbruch- und Durchbruchsmissionen sind allgemeine Genre-Muster. Unsere Eigenheit ist die
  Kopplung *Fahrtstufe ↔ Wellenzahl ↔ Energie der Abwehr* über eine einzige Ressource; uns ist keine Mission bekannt, die das so löst.
- Abgelehnte Alternativen: neue Gegnerart (Entermannschaft braucht Figuren-HP, siehe 1.2), Wetter-Mechanik (Sicht-/Nebel-Effekte
  sind am Handy frustrierend und teuer), Begleitschutz einer zweiten Insel (zweiter Herzstein = doppelte Verwaltung).

### 9.2 Ablauf
1. Nach dem Sieg an der Sturmkante liegt die Insel an D; Vorbereitung **ohne Zeitlimit**. Auf der Karte führt nur `D-E` weiter
   (Torbogen-Symbol, „Mission 3 · Fahrt unter Beschuss · ≈ 3–7 min“; nach 25 ≈ 3,5–7 min, Rhythmus ≈ 3,5 min).
2. **„Mission beginnen“** = Ablegen. `missionStart` wird **vorher** geschrieben (Stand an D, angelegt). Fahrthebel wird
   freigeschaltet; einmaliger Hinweis (Toast 5 s Echtzeit): „Fahrthebel [C]: Treiben spart, Volle Fahrt eilt – Wartung vor gibt dem
   Antrieb Vorrang“.
3. **Fahrt** über `length` 1800 m (**25: 1100 m**) mit Hebel-Stufe; Antriebs-Bedarf im Pass × `passWindMul` **2** („Gegenwind im Pass“): Fahrt 2,0,
   Volle Fahrt 5,0 E/s.
4. **Wellen nach Fahrzeit** (`at`, s seit dem Ablegen; Vorwarnung 15 s vorher). Läuft eine Welle noch, wenn die nächste fällig ist,
   wartet diese bis Wellenende + `minGap` 10 s (nie zwei Wellen zugleich).
5. **Tor bei `gateAt` 1700 m (25: 950 m; die Torwache wächst mit der Fahrzeit bis hierher, 25.1):** Die Insel hält zwischen den Torfelsen (bremst 6 s). Eine laufende Welle wird zu Ende gekämpft,
   **noch nicht begonnene Wellen entfallen** („Die Verfolger fallen zurück“), dann **Torwelle** (immer). Danach die letzten 100 m,
   Ankunft an E → **Sieg**.
6. Herzstein auf 0 → Niederlage wie M3 („Welle wiederholen“ = Checkpoint mit Strecke, „Mission neu beginnen“ = `missionStart`).

### 9.3 Wellen

| Welle | `at` | Gruppen (t · Richtung · Inhalt) | gesamt | Härte | Belohnung |
|---|---|---|---|---|---|
| 1 | 40 s | 0 s · 180° · 8 S | 8 S | 1 | +20 E |
| 2 | 110 s | 0 s · 150° · 6 S; 10 s · 210° · 4 S + 1 B | 10 S, 1 B | 1 | +20 E |
| 3 | 180 s | 0 s · 120° · 8 S + 1 B; 15 s · 240° · 6 S + 1 B | 14 S, 2 B | 1 | Relikt **Glut-Geschützturm** |
| 4 | 250 s | 0 s · 90° · 8 S + 1 B; 15 s · 270° · 8 S + 1 B | 16 S, 2 B | 1,15 | +30 E |
| 5 | 320 s | 0 s · 180° · 10 S + 2 B; 20 s · 60° · 6 S + 1 B | 16 S, 3 B | 1,15 | Relikt **Glut-Schildpylon** |
| **Tor** | bei 1700 m | 0 s · 0° · 6 S + 2 B; 15 s · 330° · 4 S + 2 B; 30 s · 30° · 6 S | 16 S, 4 B | 1,2 | Kniff `sail` · Relikt **Glut-Generator** + Sieg |

Richtung: Kurs der Passage ist 0° (Darstellung); 180° = von hinten (Verfolger), 0° = von vorn (Torwache). Gegner-Pool 24 wie M4.

**Stand nach 26 (QA-Nachbesserung):** Welle 5 entfällt (vier Wellen + Tor); ihr Relikt **Glut-Schildpylon** kommt mit Welle 4 (dazu
weiter +30 E). Begründung und Messung in 26.2.

**Stand nach 25 (Balance Fahrthebel):** `at` 35 / 120 / 160 / 200 / 250 s (Inhalte W1–W5 wie 13.5); Torwelle 0 s · 0° · 4 S + 6 B und
5 s · 330° · 2 S + 6 B, beide aus 130 m (Torwache an den Torfelsen), Härte 1,5; dazu die **Verfolger**: ab 1:35 Fahrzeit je 12 s
+1 Bomber (höchstens +6, 10 s nach Beginn aus 180°, 130 m), Härte +0,04 je Stufe – 18 bis 24 Räuber. Drehen in der Passage alle
Übrigen einer Welle schon ab (Bomben abgeworfen), ist die Welle vorbei.

**Rechnung (voll versorgt, ohne Beidrehen):** Ankunft am Tor bei Treiben 425 s (alle 5 Wellen + Tor), Fahrt 213 s (W1–W3 + Tor),
Volle Fahrt 142 s (W1–W2 + Tor). Im Gefecht bekommt der Antrieb bei Vorrang Abwehr nur den Wartungsanteil (Rang 3, Schwelle 35 %,
Gewicht 1) und fällt Richtung Grundfahrt – die Zahlen streuen deshalb nach Spielweise (Messziele V8–V12). Wer schnell fährt,
verpasst die Relikte von W3/W5 (bewusst: „wer langsam fährt, erbeutet mehr“).

### 9.4 Fahrthebel – Bedienung

| | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Stufe weiterschalten (Treiben → Fahrt → Volle Fahrt → Treiben) | **C** | **R3** (`Pad11`) | Hebel-Knopf (≥ 40 × 40 px) |
| Stufe direkt | Klick auf Hebel-Symbol (freier Mauszeiger) | – | – |

- Neue Aktion `driveNext` (`KeyC`, `Pad11`, `TouchDrive`) in `src/input`; wirkt in allen Modi (zu Fuß, Turm, Gleiter, Bauansicht),
  nicht in Pause/Tafeln – wie der Vorrang. Nur sichtbar/aktiv, wenn freigeschaltet **und** die Insel fährt oder fahrbereit ist.
- **HUD:** kleiner Messing-Hebel mit drei Kerben rechts neben der Vorrang-Weiche (Desktop: an der Energieleiste, 28 px; Touch: in
  der Reihe der Weiche unter dem Zeitschalter, oben links, mit ≥ 6 px Abstand zur Weiche). Stellung und Versorgung: Hebel-Kerbe +
  Zustandspunkt wie bei der Weiche (hell = versorgt, bernstein = gedrosselt).
- Rückmeldung: Hebel-Klack, Toast 1,2 s Echtzeit „Volle Fahrt“; Fahrtwind-Pegel folgt der Geschwindigkeit.
- In der Wellen-Zeile während der Passage: „Schleierpass · 1040/1800 m · Welle 3 in 0:24“ (Touch ohne Namen).
- In der **Zeitlupe** klappt die Weiche auf (M3.1 4.7); dort steht zusätzlich „Antrieb: 54 % · 6,2 m/s · Tor in 1:52“.
- Die Wartungs-Zeile der Weiche trägt während einer Fahrt ein kleines Segel-Zeichen (Antrieb gehört zur Wartung) – so ist ohne
  Erklärung lesbar, dass „Wartung vor“ den Antrieb bevorzugt.

### 9.5 Speicher und Checkpoints der Passage
Checkpoint je Vorwarnung mit Strecke, Hebel-Stufe, Welle; „Welle wiederholen“ setzt dorthin zurück. Speichern in Ruhe-Stücken
wie überall (Strecke ± 0,1 m). `missionStart` = angelegt an D vor dem Ablegen.

### 9.6 Ankunft und Ausblick
Nach der Torwelle öffnen sich die Torfelsen optisch (Wolkenschleier zieht auf, warmes Licht), Ankunft an der **Stillen Bucht**:
Ankerinsel mit Wasserfall, keine Relikte. Sieg-Tafel „Durch den Schleier“. Danach freies Spiel; die Karte zeigt E–F gesperrt
(„Sturmgürtel – folgt“).

---

## 10. Wegpunkte und Missionsfolge (`TUNING.travel.nodes`)

| ID | Name | Art | Kartenlage (0–100 × 0–60) | Ankerinsel | Inhalt |
|---|---|---|---|---|---|
| `A` | Mooszahn | Mission `m1` | (10, 30) | bisherige `neighborIsland` | Relikte N1–N3, Fund K2 (unverändert) |
| `B` | Lichtbank | Rast | (32, 14) | Seed 57, r 8, Tiefe 10, Kante 12 m, Höhe −3 m | Relikt **B1** `windmill:crystal` (r 3, 40°) |
| `C` | Gratwacht | Rast | (32, 46) | Seed 63, r 9, Tiefe 12, Kante 12 m, Höhe −5 m | Relikt **C1** `generator:crystal` (r 4, 200°) |
| `D` | Sturmkante | Mission `m2` | (56, 30) | Seed 71, r 10, Tiefe 24 (Felsturm), Kante 14 m, Höhe −2 m | – |
| `E` | Stille Bucht | Rast (Ziel) | (82, 30) | Seed 83, r 11, Tiefe 14, Kante 12 m, Höhe −4 m | – |
| `F` | Sturmgürtel | gesperrt | (96, 12) | – | „folgt“ |

- **Neues Spiel:** Insel an A, Mission 1 wie bisher (Ruhe 150 s). **M1 bleibt bitgleich** (Messziel V1).
- **Sieg M1:** „Zur Himmelskarte“ öffnet die Karte (A angelegt, B/C wählbar).
- **Ankunft an D** (erstmals, `m2` nicht gewonnen): Mission 2 beginnt sofort mit Ruhe 150 s, `missionStart` = Stand bei Ankunft.
  Das Infofeld hat das vorher angekündigt. Toast „Sturmkante erreicht – Räuber in 2:30“.
- **Sieg M2:** Karte → `D-E` (Mission 3). **Sieg M3:** freies Spiel an E.
- **Rast-Relikte** B1/C1 sind Kristall-Ökonomie-Relikte (zweites Windrad/zweiter Generator als Ersatz) – stärken die Sturmkante kaum,
  weil die 8 Sockel die Grenze sind (Messziel V7).
- **„Mission neu beginnen“**: M1 → frischer Stand **inklusive Reise an A**, aber mit **demselben Seed und Fahrplan**, damit „neu
  beginnen“ kein Würfeln nach besseren Ereignissen ist. M2/M3 → `missionStart` (enthält die Reise an D).
- `missions.order` wird `['m1', 'm2', 'm3']`; `nextMission()` wird nur noch für Texte genutzt; die Folge bestimmt die Karte.

---

## 11. Speicherstand (Version 5)

### 11.1 Format
Schlüssel bleibt `driftholm.save.v1`. **Version 5** = Version 4 plus:
```json
{
  "version": 5,
  "voyage": {
    "seed": 2874019311,
    "plan": { "A-B": { "kind": "wreck", "at": 0.47, "seed": 912 }, "A-C": { "kind": "trader", "at": 0.52, "seed": 77 }, "…": {} },
    "node": "B",
    "visited": ["A", "B"],
    "legsDone": ["A-B"],
    "wrecksSeen": 1,
    "drive": "cruise",
    "driveUnlocked": false,
    "trip": {
      "leg": "B-D", "dir": 1, "dist": 312.4, "drawn": 40.2, "status": "event",
      "event": { "kind": "wreck", "taken": ["deck0", "drift1"], "hooked": [] }
    }
  },
  "missionId": "m2",
  "missionsWon": ["m1"]
}
```
- `trip.status`: `undocking | sailing | event | docking`; `event.kind` `wreck | trader | ambush | calm`; Wrack: `taken` (geborgene
  Teile), `hooked` (am Haken – wird beim Laden **zurück an den Platz** gelegt, der Gleiter steht nach dem Laden am Steg, M3 10);
  Händler: `{ sold: n, bought: bool, part: bool }`; Hinterhalt: nur im Checkpoint (unten).
- Passage (Mission 3): `trip.leg = 'D-E'`, zusätzlich in `mission` die Felder `passage: { dist, nextWave, gateDone }`.
- **Abgeleitet, nicht gespeichert:** Geschwindigkeit, Versorgung, Ankerinsel-Lage (aus `node`/`trip`), Ferninseln, Wolkenversatz.

### 11.2 Laden mitten in der Fahrt
- `sailing`: Insel fährt bei `dist` weiter (keine Ankerinsel; Welt-Darstellung neu verteilt), Beschleunigung 6 s aus dem Stand
  (Laden ist ein Halt).
- `undocking`/`docking`: wird als `sailing` am Anfang bzw. als angelegt am Ziel behandelt (Übergänge sind kurz und ohne Inhalt).
- `event` Wrack/Händler: Wrack/Floß liegt bereits angelegt am Ankerplatz, geborgene Teile fehlen, Angebote wie gespeichert.
- Hinterhalt/Passage im Kampf: Checkpoint (11.3).

### 11.3 Wann gespeichert wird (zusätzlich zu M4 12)
Ablegen (vorher), alle `autosaveInterval` 10 s unterwegs, Beidrehen (Ereignisbeginn), jedes geborgene Teil (auch Abliefern vom
Haken), jeder Handel, Weiterfahren, Anlegen. **Checkpoints:** Beginn der Vorwarnung eines Hinterhalts und jeder Passagen-Welle
(vollständiger Stand inkl. `voyage`, wie M3 10). Funde und geborgene Teile werden wie M4 11.3.4 F6 sofort auch in Checkpoint und
`missionStart` eingetragen (nichts Erworbenes geht durch „Welle wiederholen“ verloren).

### 11.4 Migration v4 → v5
| v4-Stand | v5 |
|---|---|
| `missionId 'm1'` (beliebige Phase) | `node 'A'`, `visited ['A']`, `trip null` |
| `missionId 'm2'`, M2 läuft oder gewonnen | `node 'D'`, `visited ['A', 'D']`, `legsDone []` (kein Ereignis wurde erlebt; alle Teilstücke bleiben „unbefahren“ und haben ihr Ereignis noch, falls man zurückfährt) |
| Mooszahn-Relikte N1–N3/K2 nicht geborgen und `node 'D'` | bleiben an A (Karte zeigt „n Relikte“); kein Verlust |
| `checkpoint`/`missionStart` | rekursiv mit derselben Regel migriert |
| immer | neuer `seed`, Plan berechnet, `drive 'cruise'`, `driveUnlocked false`, `wrecksSeen 0`, Kniff `sail` 0 |

### 11.5 Härtung
`node`/`visited`/`legsDone` nur bekannte IDs, `node` ∈ `visited`; `plan` muss die Regeln 5.2 erfüllen, sonst neu aus `seed`;
`trip.dist` ∈ [0, Länge], `drawn` ≥ 0; `trip.leg` muss am Knoten hängen; unbekannte `event.kind` → `calm`; `taken` nur bekannte
Teil-IDs; `sold` ≤ `sellMax`; `passage.dist` geklemmt; `trip` während einer laufenden Mission (außer Passage) verworfen.
`?test` startet frisch, speichert nicht (außer `?save`) – unverändert.

---

## 12. Werte für `tuning.ts`

| Pfad | Wert | Bedeutung |
|---|---|---|
| `travel.map` | `{ widthMax: 960, heightMax: 560, mapShare: 0.7, nodePx: 18, nodePxTouch: 22, nodeHitPx: 44, minNodeGapPx: 56, confirmHeightPx: 48, roundEnergy: 5, roundTime: 5 }` | 3.2–3.5 |
| `render.mapFrameSkip` | 2 (nur Touch) | 3.1 |
| `travel.nodes` | Tabelle 10 (`id, name, kind, map: {x, y}, mission?, anchor?, relics?`) | Wegpunkte |
| `travel.legs` | Tabelle 5.1 (`id, a, b, length, heading, region, pool, mission?, locked?`) | Teilstücke |
| `travel.regions` | `{ cloudbank: { label: 'Wolkenbank', hint: 'ruhige Luft, Treibgut gesichtet' }, ridge: {…}, crosswind: {…}, passage: {…} }` | Gegend-Texte |
| `travel.plan` | `{ eventAtMin: 0.35, eventAtMax: 0.65, maxTries: 32, testSeed: 1, fallback: { 'A-B': 'wreck', 'A-C': 'trader', 'B-C': 'ambush', 'B-D': 'wreck', 'C-D': 'wreck' }, maxAmbushPerPath: 1, minWreckPerPath: 1 }` | 5.2 |
| `travel.drive` | `{ drift: { speed: 4, rate: 0 }, cruise: { speed: 8, rate: 1.0 }, full: { speed: 12, rate: 2.5 }, default: 'cruise', accelTime: 6, decelTime: 6, unlockMission: 'm3', circle: 'maintenance' }` | 4.2 |
| `travel.dock` | `{ undockTime: 8, dockTime: 8, colliderDrop: 40, spawnDistance: 400, angleDeg: 135 }` | 4.5 |
| `travel.visual` | `{ cloudScrollMul: 1.0, cloudWrap: 1200, farIslands: { count: 6, variants: 3, lateral: [150, 600], height: [-60, 40], fadeIn: 500 }, streaks: { count: 40, countTouch: 20, minSpeed: 6 }, apparentWindMix: 0.5, needles: { count: 10, lateral: [90, 160], topBelow: -20 } }` | 4.3 |
| `audio.travelWindGain` | `{ min: 0, max: 0.35, atSpeed: 12 }` | 4.3 |
| `travel.wreck` | `{ radius: 6, plateau: 0.6, depth: 6, edgeGap: 10, yOffset: -3, deckCount: 2, deckPool: ['windmill:glut', 'generator:glut', 'turret:glut', 'pylon:glut'], driftCount: 2, driftDist: [40, 75], driftHeight: [-8, 22], driftSectorDeg: 70, driftMinGap: 15, padClearDeg: 20, beamRange: 220, firstWreckKniff: 'sail' }` | 6.2 |
| `glider.snag` | `{ radius: 3.5, max: 2, returnTime: 4 }` | Fanghaken |
| `travel.trader` | `{ dockGap: 0.6, interactRange: 3, sellCrystal: 20, sellGlut: 35, sellMax: 3, buyPool: ['turret:glut', 'pylon:glut', 'generator:glut', 'windmill:glut'], buyGlut: 60, partPrice: 1, noLoopFactor: 1.6, maxRows: 6 }` | 7.2 |
| `travel.ambush` | `{ warningTime: 10, attackTimeout: 120, groups: [{ t: 0, dir: 300, swarmers: 6, bombers: 0 }, { t: 15, dir: 60, swarmers: 4, bombers: 1 }], dirOffsets: [0, 90, 180, 270], rewards: [{ kind: 'energy', amount: 30 }], rewardPool: ['turret:glut', 'pylon:glut', 'windmill:glut'], plunderAt: 0.2, plunderShare: 0.4, resumeDelay: 5 }` | 8 |
| `progress.kniffe.sail` | `{ name: 'Zugsegel', levels: 2, cost: [30, 50], time: [8, 10], rateCut: 0.2 }` | 5.4 |
| `missions.order` | `['m1', 'm2', 'm3']` | |
| `missions.m3` (Stand 25: `length` 1100, `gateAt` 950, `passWindMul` 5, `gateGrow`, Gruppen mit `dist`) | `{ name: 'Schleierpass', victoryTitle: 'Durch den Schleier', length: 1800, gateAt: 1700, passWindMul: 2, minGap: 10, warningTime: 15, attackTimeout: 180, driveHintTime: 5, list: […9.3 mit at], gate: {…9.3} }` | 9 |
| `missions.m1/m2.victoryTitle` | unverändert | |
| `save.version` | **5** | 11 |
| `save.maxDropped` | 144 (unverändert) | |

Typen: `MissionId = 'm1' | 'm2' | 'm3'`, `KniffId` + `'sail'`, `WaveDef.at?`, `TravelEventKind = 'wreck' | 'trader' | 'ambush' |
'calm'`, `DriveStage = 'drift' | 'cruise' | 'full'`, `NodeId`, `LegId`.

### 12.1 Stellschrauben bei der Messung (in dieser Reihenfolge)
1. Mission 3: `passWindMul` (1,5–2,5), `full.rate` (2–3), Bomber in W4/W5/Tor (±1), Tor-Härte (1,1–1,3), `at` der Wellen (± 20 s).
2. Hinterhalt: Gruppengröße (± 2 S), Bomber 0–2, `plunderAt` (0,15–0,3).
3. Teilstück-Kosten: `cruise.rate` (0,7–1,3) bzw. Längen, nur wenn V2 verfehlt wird.
4. Händler-Preise nur bei V6/V7-Verfehlung; Wrack-Inhalt (Glut → Kristall) nur bei V7-Verfehlung.

---

## 13. Balance-Messplan (`npm run balance`, `tests/sim`)

### 13.1 Harness-Erweiterungen (`tests/sim/harness.ts`)
- **Reise-Modul DOM-frei** (`src/systems/voyage.ts`): Plan, Strecke, Antrieb als Wartungsverbraucher, Ereignis-Zustände – vom
  Spiel und vom Harness gemeinsam genutzt (wie `autoTurret.ts`, `hailTower.ts`).
- `Scenario.leg: LegId` (Fahrt simulieren: Einnahme, Bedarf, Strecke, Zeit), `Scenario.event: 'ambush'` (Nebenwelle 8.1 mit
  Plünderregel), `Scenario.mission: 'm3'` (Passage mit Strecke, Tor, Hebel).
- Bot-Regeln Hebel: `fixed:drift|cruise|full`; **`rhythm`** (Volle Fahrt, solange kein Gegner der laufenden Welle lebt und keine
  Vorwarnung läuft; ab Vorwarnung bis Wellenende Treiben – **ab 13.6 ersetzt**, s. dort); `dash` (Volle Fahrt + Vorrang Wartung durchgehend). Vorrang-Regel wie M4
  `active` (sofern nicht anders angegeben); Herz-Reparatur in jeder Ruhe; `kniffPolicy: 'afterHeart'`; `rebuildInCalm`.
- Inseln: **„M1-Ende-Insel“** = Sockel 0/1 Turm (Kristall), 2 Kristall-Turm, 3 Glut-Pylon, 4 Kristall-Generator, 5 Glut-Generator,
  6 Kristall-Windrad, 7 Glut-Windrad; Kniffe `beltSlot` 1, `reserve` 1, `stack` 1. **„M3-Insel“** = Standard-Insel M2 (M4 11.2) + alle
  M4-Kniffe fertig + `sail` 1; Start mit vollem Speicher.
- Ergebnisfelder neu: `trip { time, drawn, minStored, avgSupply }`, `ambush { won, plundered, heartLoss, plunderE }`, `passage
  { arriveTime, gateTime, wavesFaced, wavesSkipped, lootE, rewardsTaken, driveSupplyByPhase }`.

### 13.2 Messziele (Seeds 1–10, sofern nicht anders angegeben)

| # | Szenario | Ziel |
|---|---|---|
| V1 | **Regression M1:** M3.1/M4-Szenarien mit Mission 1 | **bitgleich** zu M4 11.3.3 (Reisen ändert M1 nicht) |
| V2 | Teilstücke A–B…C–D bei „Fahrt“, M1-Ende-Insel, Speicher 50 % | Kosten je Teilstück ≤ **35 %** der Einnahme derselben Zeit; Ankunft ≤ 1,1 × nominal; Speicher nie 0 |
| V3 | wie V2, Speicher 0, nur Grundstrom (alle Erzeuger zerstört) | Ankunft in ≤ **2,2 × nominal** in 10/10 (Grundfahrt trägt; keine Sackgasse) |
| V4 | Hinterhalt, M1-Ende-Insel, aktiver Bot (Turm 0 bemannt), Speicher 60 % | Sieg (keine Plünderung) **10/10**; Herzverlust Ø **5–20 %**; Dauer Ø ≤ 90 s; Speicher am Ende ≥ 25 % |
| V5 | Hinterhalt passiv (nur Automatik, Vorrang fest Abwehr) | Plünderung in **2–6/10** (spürbar, nicht sicher); Herz nie < 20 % (Regel) |
| V6 | Händler: alle Angebots-Kombinationen | Kaufpreis ≥ 1,6 × Verkaufspreis je Variante; Energiegewinn je Besuch ≤ 105 E; kein Zustand mit negativem Bestand |
| V7 | **Reisebeute gegen M2** (M4 S3, Regel `active`): a) „keine Beute“, b) „maximale Beute“ (Sockel 0/1 Glut-Turm statt Kristall, `sail` 1, Startspeicher +105 E) | a) unverändert zu M4 (10/10, Herz 73 % ± 2); b) 10/10, Herz ≤ **82 %** (höchstens +9 Pp – die Sturmkante bleibt fordernd) |
| V8 | **M3 Rhythmus** (`rhythm`, M3-Insel) | Sieg **10/10**, Herz am Ende Ø **45–75 %**, Ankunft Ø 200–320 s |
| V9 | M3 feste Stufen (`fixed:drift`, `fixed:cruise`, `fixed:full`, Vorrang `active`) | beste feste Stufe ≤ Rhythmus **− 10 Pp** Herz **oder** ≥ 2 Siege weniger (der Hebel ist eine Entscheidung, keine Einstellung) |
| V10 | M3 `dash` (Volle Fahrt + Wartung vor) | Sieg **≤ 7/10** (Wagnis, nicht dominant) und Ankunft Ø ≤ 180 s |
| V11 | M3 `fixed:drift` | Sieg ≥ **8/10** (sicherer Weg bleibt gangbar); Beute-Energie (Abschüsse + Belohnungen) ≥ **1,5 ×** `dash` |
| V12 | M3 passiv (Automatik, keine Reparatur, `fixed:cruise`) | verloren in ≥ 7/10 (Mission verlangt Spiel) |
| V13 | M3 Speicher 0 und keine Erzeuger ab Torwelle-Beginn | keine Sackgasse: Torwelle endet (Sieg oder Timeout), Ankunft folgt in 10/10 |
| V14 | **Fahrplan**, Seeds 1–1000 | Regeln 5.2 in **100 %**; jede Art ≥ 1× je Plan; Anteil je Teilstück und Art innerhalb ± 8 Pp der Los-Gewichte (nach Regelprüfung, Info-Tabelle); Rückfall-Plan in ≤ 1 % |
| V15 | Leistung: M3 Torwelle (bis 24 Gegner) bei voller Fahrt-Darstellung, `advanceQuiet` | Spiel-Tick ohne Zeichnen ≤ **1,5 ms** Ø; zusätzliche Draw Calls der Fahrt ≤ 6; Smartphone ≥ 45 FPS bei 1× (Playtest) |

Ergebnisse trägt der Engineer wie M4 11.3 als Abschnitt 13.3 ein. Regressionen in `tests/unit/m5balance.test.ts`: V1 (Auszug),
V3, V4, V7a, V8, V14.

### 13.3 Ergebnisse (Etappe 1: V1–V3)

Gemessen mit `npm run balance` (Seeds 1–10) bzw. `tests/sim/m5.test.ts`; Insel „M1-Ende“ wie 13.1, Fahrt „Fahrt“ (8 m/s, 1 E/s).

| # | Ergebnis | Ziel |
|---|---|---|
| V1 | Alle 165 Messzeilen von `tests/sim/m31.test.ts`, `m4.test.ts` und `sweep.test.ts` **zeichengleich** zur Messung vor Etappe 1 (Ausgabe sortiert verglichen); `m4balance` S1-Auszug (M1 Seeds 1–8) unverändert | bitgleich ✓ |
| V2 | A–B 80,0 s / 80 E, A–C 90,0 s / 90 E, B–C 60,0 s / 60 E, B–D 100,0 s / 100 E, C–D 75,0 s / 75 E (je × 1,000 nominal); Kosten 16,4–16,8 % der Einnahme derselben Zeit (≈ 6,1 E/s); Speicher min 184 E (Start 50 % = 184 E, wird nie angegriffen) | ≤ 35 %, ≤ 1,1 ×, nie 0 ✓ |
| V3 | nur Grundstrom (0,5 E/s), Türme/Pylon bleiben stehen: Versorgung Ø 0,17, v min 4,67 m/s, Ankunft × 1,71 nominal auf allen Teilstücken (10/10, beide Richtungen) | ≤ 2,2 × ✓ |

### 13.4 Ergebnisse (Etappe 2: V1, V4–V7, V14)

Gemessen mit `npm run balance -- tests/sim/m5.test.ts` (Seeds 1–10; V14 Seeds 1–1000). Harness neu: `ambush: true` (Nebenwelle wie
im Spiel nach `ambushSetup(seed)`, Mission vorher gewonnen), `calmRules`, `energyAdd`; Ergebnisfeld `ambush { outcome, time,
plunderE }`. Hinterhalt-Insel = „M1-Ende“ (13.1), Speicher 60 % = 180 E.

| # | Ergebnis | Ziel |
|---|---|---|
| V1 | Alle Messzeilen von `m31.test.ts`, `m4.test.ts`, `sweep.test.ts` (226 Zeilen, sortiert verglichen) **zeichengleich** zu vor Etappe 2; Räuber des Hinterhalts (Welle 100) zählen nie in die Missions-Statistik | bitgleich ✓ |
| V4 | aktiv (Turm 0 bemannt, Regel `active`): **Sieg 10/10**, Dauer Ø 43,6 s (43–45 s), Speicher am Ende 100 % (Erzeuger füllen nach); **Herzverlust 0 %** in 10/10 | Sieg ✓, Dauer ✓, Speicher ✓; Herzverlust **5–20 % verfehlt** (s. u.) |
| V5 | passiv (nur Automatik, Vorrang fest Abwehr): Sieg 10/10, Herz 100 %, **Plünderung 0/10** | 2–6/10 **verfehlt** (s. u.); Herz ≥ 20 % ✓ |
| V6 | Angebote nur Glut (`buyPool`); Glut: Kauf 60 E / Verkauf 35 E = **× 1,71**; Kristall wird nur verkauft (20 E); Gewinn je Besuch max **105 E** (3 × Glut); Kauf → Rückverkauf −25 E; Verkauf nur aus Gürtel/Truhe (`takeRelic` nimmt nie mehr als vorhanden) | ≥ 1,6 ×, ≤ 105 E, nie negativ ✓ |
| V7 | a) M4 S3 ohne Beute: 10/10, Herz Ø **72,5 %**; b) Sockel 0/1 Glut-Turm, `sail` 1, +105 E: 10/10, Herz Ø **73,3 %** (+0,8 Pp) | a) 73 ± 2 ✓; b) ≤ 82 % ✓ |
| V14 | Regeln 5.2 **1000/1000**, jede Art ≥ 1× **1000/1000**, Rückfall **0/1000** (mit `maxTries` 128; bei 32 waren es 22/1000 = 2,2 %) | ✓ |

V14 Info-Tabelle (Anteil nach Regelprüfung / Los-Gewicht): A–B Wrack 89 % / 75 %, Stille 11 % / 25 %; A–C Händler 60 % / 50 %,
Hinterhalt 40 % / 50 %; B–C Wrack 57 % / 33 %, Händler 21 % / 33 %, Hinterhalt 22 % / 33 %; B–D Hinterhalt 38 % / 50 %, Händler
20 % / 25 %, Wrack 43 % / 25 %; C–D Wrack **100 %** / 67 %. Die ± 8 Pp sind mit diesen Losen und Regeln nicht erreichbar: Der Weg
A–C → C–D braucht ein Wrack, A–C hat keins im Los, also ist C–D immer Wrack; „jede Art ≥ 1×“ und „≤ 1 Hinterhalt je Weg“ ziehen
die übrigen Anteile mit. Das ist nur Info (13.2); Stellschraube wären die Lose (z. B. A–C mit Wrack-Los), nicht die Regeln.

**V4/V5 – Abweichung mit Begründung:** Die M1-Ende-Insel (3 Türme, Glut-Pylon) wehrt 10 S + 1 B ab, bevor ein Räuber das Herz
trifft. Gegenprobe: dieselbe Insel gegen **M1 Welle 5** (14 S + 4 B) ebenfalls 0 Herzschaden in 5/5; selbst die Stellschraube am
Anschlag (8 S / 6 S + 2 B) bringt aktiv 0 % und passiv 3/10 Bomben-Treffer (−7 % Herz), aber keine Plünderung; die Start-Insel
(nur Sockel 0/1) gewinnt passiv ebenfalls ohne Herzschaden (Gebäude nehmen den Schaden). Herzverlust 5–20 % und 2–6/10
Plünderungen sind mit den erlaubten Stellschrauben (12.1/2) nicht erreichbar; die Werte bleiben wie spezifiziert (der Hinterhalt
kostet Gebäude-HP 46–92 und Energie für die Abwehr). Vorschlag an den Designer: Hinterhalt-Härte über `hpMul` oder einen eigenen
Bomber-Anteil neu festlegen (Etappe 3).

### 13.5 Ergebnisse (Etappe 3: V1, V4/V5 neu, V8–V13, V15)

Gemessen mit `npm run balance -- tests/sim/m5.test.ts` (Seeds 1–10), Regressionen in `tests/unit/m5balance.test.ts`. Harness neu:
`passage: true` (Passage D→E wie im Spiel: `mission.begin('m3')`, `voyage.depart('E', …, true)`, Wellen nach Fahrzeit, Tor, Ankunft
= Sieg), `driveRule` (`fixed:drift|cruise|full`, `rhythm`, `dash` laut 13.1; `rhythm` treibt, solange eine Vorwarnung läuft oder ein
Räuber der laufenden Welle lebt), `repairHeart`, `starveAtGate` (V13); Ergebnisfeld `passage { arriveTime, gateTime, wavesFaced,
wavesSkipped, lootE, rewardsTaken, supplyCalm, supplyCombat, storedAtGate, heartGate, heartMin, heartEnd, won }`. Insel: „M3-Insel“
(13.1, Standard-Insel M4 11.2 + M4-Kniffe + `sail` 1, kein Turm bemannt, Regel `active`, Neubau in Ruhe). **„Herz am Ende“ = nach
der Torwelle** (`heartGate`): Der Bot repariert laut 13.1 in jeder Ruhe, also auch auf den letzten 100 m – bei Ankunft stünde sonst
immer ≈ 100 %.

**Hinterhalt neu (Leitentscheidung V4/V5, Designer-Freigabe):** Die Hauptgruppe kommt aus der **am schwächsten verteidigten
Richtung** (`ambush.weakSide`: fertige Türme Gewicht 1, Pylone 0,5, Glut × 1,5, cos-gewichtet; geprüft in 45°-Schritten
`dirOffsets`; Gleichstand → die Richtung näher am **Heck**). Zusammensetzung 8 S + 4 B, nach 15 s 6 S + 3 B 40° daneben (vorher 6 S
/ 4 S + 1 B, Drehung per Los), Härte `hpMul` 1,2 + 0,05 je befahrenem Teilstück (höchstens 3 → 1,35; Streckenfortschritt der Reise).
Die Härte steht im Checkpoint (`side.hpMul`, gekappt). Harness: Kurs A–C (340°), 0 Teilstücke.

| # | Ergebnis | Ziel |
|---|---|---|
| V1 | `m31.test.ts`, `m4.test.ts`, `sweep.test.ts`: alle 168 Messzeilen **zeichengleich** zu vor Etappe 3 (sortiert verglichen mit einem Worktree von HEAD); Unit V1-Auszug unverändert | bitgleich ✓ |
| V4 | aktiv: **Sieg 10/10**, Herzverlust Ø **12,4 %** (max 13,3 %), Dauer Ø 69,8 s, Speicher am Ende min 56,7 %; Seeds 11–20: 12,3 % | 5–20 % ✓, ≤ 90 s ✓, ≥ 25 % ✓ |
| V5 | passiv: **Plünderung 5/10** (Seeds 11–20: 5/10), Herz nie < 20 %; aktive Regel plündert 0/10 | 2–6/10 ✓; aktiv ≤ 1/10 ✓ |
| V8 | `rhythm`: **Sieg 10/10**, Herz nach Tor Ø **58,9 %**, Tor Ø 232 s, **Ankunft Ø 387 s** | Sieg ✓, Herz ✓, Ankunft 200–320 s **verfehlt** |
| V9 | `fixed:drift` 10/10, **65,4 %**; `fixed:cruise` 10/10, 57,3 %; `fixed:full` **7/10**, 15,5 % | ≥ 10 Pp oder ≥ 2 Siege: gegen `full` ✓ (−43 Pp, −3 Siege), gegen `cruise` (−1,6 Pp) und `drift` (+6,5 Pp) **verfehlt** |
| V10 | `dash`: **Sieg 6/10**, Herz 8,5 %, Ankunft Ø 380 s; Lead „immer Volle Fahrt“ (`fixed:full`) **7/10** | ≤ 7/10 ✓; Ankunft ≤ 180 s **verfehlt** |
| V11 | `fixed:drift`: Sieg 10/10, Beute Ø **389 E** = 2,0 × `dash` (190 E) | ≥ 8/10 ✓, ≥ 1,5 × ✓ |
| V12 | passiv (`fixed:cruise`, keine Reparatur/Regel/Neubau/Kniffe): **verloren 10/10** | ≥ 7/10 ✓ |
| V13 | Speicher 0 und alle Erzeuger zerstört ab Torwelle: 10/10 enden (Niederlage in der Torwelle), **nie hängend**; Ankunft 0/10 | keine Sackgasse ✓; „Ankunft 10/10“ **verfehlt** (s. u.) |
| V15 | Spiel-Tick ohne Zeichnen (`advanceQuiet`, SwiftShader, Testinsel): Welle 1 in Fahrt 0,41–0,53 ms; **Welle 5 in Fahrt** (11 Räuber, 4 m/s) 0,46–0,52 ms; **Torwelle mit 24 Räubern** (Höchstzahl `combat.maxEnemies`) 0,16–0,56 ms; Fahrt-Kulisse: +1 Draw Call (Nadeln, eine InstancedMesh) + 2 Torfelsen-Gruppen (je ~8 Meshes, nur in der Passage sichtbar) | ≤ 1,5 ms ✓; Draw Calls: Torfelsen nicht zusammengeführt (s. u.) |

**Stellschrauben (Abweichung von 12.1, mit Messreihe):** Mit den Spezifikationswerten (passWindMul 2, full.rate 2,5, Wellen 9.3) war
Mission 3 gegen die M3-Insel wirkungslos: alle Hebel-Regeln 10/10, Herz nach Tor 97–100 %, Versorgung immer 1,00 (Einnahme ≈ 6 E/s >
Bedarf Volle Fahrt 4 E/s; der Speicher blieb voll). Messreihe (Seeds 1–10, Herz nach Tor `rhythm / drift / cruise / full / dash`):

| Werte | Ergebnis |
|---|---|
| Spezifikation (pw 2, full 2,5) | 100 / 100 / 97 / 98 / 98 %, alle 10/10 |
| alle Wellen hpMul 1,3, Bomber +1–3 | 84 / 85 / 84 / 83 / 83 %, alle 10/10 |
| + pw 4, full 3 | 84 / 85 / 83 / 78 / 78 % |
| + Tor 3 × (6–8 S + 6 B), hpMul 1,3 | 56 / 53 / 54 / 45 / 45 %, alle 10/10 |
| + Tor 3 × 10 B | 39 / 44 / 37 / 0,1 (1/10) / 3,5 % (1/10) |
| pw 6, full 2,5, W3–W5 + Tor stärker | 58 / 46 / 50 / 22 (8/10) / 21 % (8/10) |
| Tor ≤ 24 Räuber (z. B. 2 S + 6 B je Gruppe), pw 5, full 3 | 60–71 / 59–71 / 60–72 / 41–66 / 40–63 %, **alle 10/10** |
| **gewählt:** pw 5, full 3, W2 −1 B, W4/W5 +1 B je Gruppe, Tor 6 S + 8 B / 4 S + 8 B / 6 S + 4 B, hpMul 1,3 | 59 / 65 / 57 / 16 (7/10) / 9 % (6/10) |

Gewählt wurde die Reihe, die V8 (Sieg, Herz), V10 (Sieg), V11, V12 und die Lead-Ziele „immer Volle Fahrt ≤ 7/10“ und „Treiben ≥ 8/10“
gleichzeitig erfüllt. Werte außerhalb 12.1: `passWindMul` **5** (2,5), Tor-Bomber **+6/+6/+4** (± 1); im Rahmen: `full.rate` 3,
Tor-Härte 1,3, W2/W4/W5 ± 1 Bomber. Die Torwelle hat damit 36 Räuber; gleichzeitig fliegen höchstens 24 (`combat.maxEnemies`), der
Rest erscheint, sobald Platz ist – deshalb dauert sie lange (s. Ankunft).

**Warum V9 (gegen Treiben/Fahrt) und die Ankunftszeiten strukturell nicht erreichbar sind:**
1. Der Bot repariert laut 13.1 in jeder Ruhe, Gebäude werden neu gebaut – Schaden aus W1–W5 ist bis zum Tor verheilt. Das Herz nach
   dem Tor hängt nur an der **Torwelle** und am **Speicher bei Torbeginn**; am Tor hält die Insel, der Antrieb braucht dort 0 E/s.
2. Treiben verbraucht nichts und kommt immer mit vollem Speicher (400 E) an; Fahrt verbraucht 2 × 0,8 × 5 = 4 E/s < Einnahme und
   kommt fast voll an (329 E). Der Rhythmus fährt in der Ruhe Volle Fahrt (12 E/s, gedrosselt) und kommt mit weniger an (231 E).
   Solange die Einnahme über dem Fahrt-Bedarf liegt, kann keine Hebel-Regel mit Antrieb im Herz besser sein als Treiben. Liegt der
   Fahrt-Bedarf darüber (pw ≥ 8), wird Volle Fahrt so stark gedrosselt, dass sie nicht mehr schneller ist (Messreihe pw 6).
3. Die Wellen kommen nach Fahrzeit (W1 bei 40 s … W5 bei 320 s); jede Regel sieht dieselben Wellen bis zum Tor. Der Vorteil
   schnellen Fahrens ist „weniger Wellen“ – bei verheilendem Schaden ist das nur Zeit, kein Herz.
4. Ankunft 200–320 s (V8) bzw. ≤ 180 s (V10) verlangen eine Torwelle von ≤ 60 s; eine Torwelle, die das Herz auf 45–75 % drückt,
   dauert mit 24 gleichzeitigen Räubern 120–150 s.
Der Hebel ist trotzdem eine Entscheidung: Volle Fahrt/`dash` verlieren 3–4 von 10 (leerer Speicher am Tor), Treiben ist sicher, aber
dauert 602 s statt 387 s und bringt die doppelte Beute. **Vorschlag an den Designer:** Torwelle mit der Fahrzeit härter machen
(„Verfolger holen auf“: `gate.hpMul` + k · max(0, Fahrzeit − 200 s)) – dann kostet Treiben Herz, und der Rhythmus wird messbar
besser. Das ist eine neue Regel (nicht in 12.1) und wurde nicht eingebaut.

**V13:** Ohne Speicher und Erzeuger kann die M3-Insel die Torwelle (36 Räuber) nicht halten; die Mission endet in 10/10 mit der
Niederlage in der Torwelle („Welle wiederholen“ lädt den Checkpoint vom Vorwarnungsbeginn mit Speicher). Eine Sackgasse (Insel steht
am Tor, Welle endet nie) gibt es nicht: Die Torwelle endet spätestens nach `attackTimeout` 180 s, die Grundfahrt (4 m/s) trägt die
letzten 100 m auch ohne Energie (Unit `passage.test.ts`, Ankunft nach der Torwelle mit Speicher 0).


### 13.6 Messreihe Fahrthebel (Leitentscheidung „Verfolger holen auf“, Abschnitt 25)

**Vorher festgelegt (vor der Messreihe):**
- **Maß:** das Lead-Maß ohne Ersatz – *Herz nach der Torwelle* (`heartGate`, verloren = 0 %), Seeds 1–10. Der Rhythmus muss **jede**
  feste Stufe um **≥ 10 Pp** schlagen. Kein Kombi-Maß (Sieg/Herz/Beute) – es wurde nicht gebraucht und daher nicht eingeführt.
  Zusätzlich: „immer Volle Fahrt“ ≤ 7/10 Siege, Treiben ≥ 8/10 Siege, Rundendauer (Rhythmus 200–320 s, Treiben spürbar länger und
  ≤ ~420 s, `dash` ≤ 180 s), V4/V5 halten, V1 bitgleich, höchstens 24 Räuber zugleich.
- **Rhythmus-Regel (Harness `RHYTHM`, nur aus dem HUD ablesbar):** *In Ruhe Volle Fahrt, solange die Energieleiste über 60 % steht,
  sonst Fahrt. Ab „Räuber im Anflug“ bis zum Wellenende Fahrt; fällt die Leiste unter 30 %, Treiben.* Abzulesen an Wellenzeile
  (Phase) und Energieleiste (Füllstand) – keine verborgenen Werte. Die alte Regel aus 13.1 (Volle Fahrt in Ruhe ohne Rücksicht auf den
  Speicher, Treiben in Wellen) wird als Info mitgemessen.
- **V13 neu gelesen:** „Ankunft 10/10“ bei Speicher 0 und ohne Erzeuger widerspricht V10 (ohne Energie *muss* die Torwelle gewinnbar
  verloren gehen, sonst ist Volle Fahrt dominant). Gemessen werden deshalb beide Teile getrennt: (a) wie bisher – die Torwelle endet
  (Sieg oder Niederlage), nie hängend; (b) **Sackgassen-Probe** mit gehaltenem Herzstein (≥ 1 HP, Harness `holdHeart`): Torwelle
  endet, Grundfahrt trägt bis zur Ankunft – **10/10**.

**Vorher (Stand 1d20981) / nachher (Stand 25), Seeds 1–10** (`npm run balance -- tests/sim/m5.test.ts`):

| Regel | vorher: Sieg · Herz nach Tor · Ankunft · Tor erreicht | nachher: Sieg · Herz nach Tor · Ankunft · Tor erreicht · Torwache (Stufe) · Speicher am Tor |
|---|---|---|
| `rhythm` | 10/10 · 58,9 % · 387 s · 232 s (alte Regel) | **10/10 · 71,5 % · 206 s** · 104 s · 19 (1) · 240 E |
| `fixed:drift` | 10/10 · **65,4 %** · 602 s · 430 s | **10/10** · 30,7 % · **415 s** · 294 s · 24 (6) · 363 E |
| `fixed:cruise` | 10/10 · 57,3 % · 384 s · 225 s | 10/10 · 45,4 % · 251 s · 143 s · 22,3 (4,3) · 400 E |
| `fixed:full` | 7/10 · 15,5 % · 380 s · 225 s | **3/10** · 2,9 % · 198 s · 95 s · 18,5 (0,5) · 0 E |
| `dash` | 6/10 · 8,5 % · 380 s · 225 s | 3/10 · 2,9 % · **197 s** · 95 s · 18,5 (0,5) · 0 E |
| passiv (V12) | verloren 10/10 | verloren 10/10 |
| alte Rhythmus-Regel (Info) | (= `rhythm` vorher) | 4/10 · 11,4 % · 241 s · 116 s · 19,9 (1,9) · 120 E |
| Seeds 11–20 (Gegenprobe) | – | `rhythm` 10/10 · 69,7 %; drift 10/10 · 27,0 %; cruise 10/10 · 44,2 %; full 2/10 · 3,0 % |

| # | nachher | Ziel |
|---|---|---|
| V8 | Sieg 10/10, Herz 71,5 %, Ankunft 206 s | ✓ |
| V9 (Lead) | Rhythmus − Fahrt **+26,1 Pp**, − Treiben **+40,8 Pp**, − Volle Fahrt **+68,6 Pp** (und −7 Siege) | ≥ 10 Pp gegen jede feste Stufe ✓ |
| V10 | `dash` 3/10; Ankunft **197 s**; „immer Volle Fahrt“ 3/10 | Sieg ≤ 7/10 ✓; Ankunft ≤ 180 s **knapp verfehlt** (+17 s, s. u.) |
| V11 | Treiben 10/10, Beute 238 E = 3,7 × `dash` (64 E); Ankunft 415 s | ✓ (≥ 8/10, ≥ 1,5 ×, ≤ ~420 s) |
| V12 | passiv verloren 10/10 | ✓ |
| V13 | (a) 10/10 enden (alle Niederlage in der Torwelle, nie hängend); (b) Herz gehalten: Ankunft **10/10** (Ø 223 s) | ✓ (Lesart oben) |
| V4/V5 | unverändert: aktiv 10/10, Herzverlust 12,4 %, passiv Plünderung 5/10 (0 Teilstücke). Nach Review-Fix R1 wirkt die Härte nach Strecke: nach 3 Teilstücken (×1,35) aktiv 10/10, Herzverlust 15,3 %, 0 Plünderungen; **passiv 10/10 geplündert** (Info, s. 25.4) | ✓ |
| V1 | `m31`, `m4`, `sweep`: 168 Messzeilen **zeichengleich** zu 1d20981 (sortiert, Worktree) | bitgleich ✓ |
| V15 | Torwelle: höchstens 18 + 6 = **24** Räuber (Grundbesetzung + Höchststufe = `combat.maxEnemies`, Unit-Test; E2E T8c höchstens 18 gleichzeitig gezählt); Spiel-Tick ohne Zeichnen (T8, SwiftShader): Welle 1 in Fahrt 0,57 ms, Torwelle 0,32 ms | ≤ 24 ✓, ≤ 1,5 ms ✓ |

**Warum `dash` nicht ≤ 180 s:** `dash` und Rhythmus fahren in den Ruhestücken gleich schnell und erreichen das Tor 9 s auseinander
(95 s / 104 s); danach kosten Vorwarnung und Torwelle ≈ 80 s, Restweg und Anlegen ≈ 20 s (Bomber brauchen von 130 m bis zum
letzten Abwurf ≈ 60 s). Ein Ziel „Rhythmus
≥ 200 s“ und „`dash` ≤ 180 s“ verlangt 20 s Abstand, den nur ein langsamerer Rhythmus brächte – der dann gegen Fahrt verliert. Die
Siege von `dash` (3/10) kommen mit 2–10 % Herz knapp durch und dauern länger. Vorschlag: V10-Ankunft auf ≤ 200 s setzen.

---

## 14. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().voyage` | `{ seed, node, visited, legsDone, plan, drive, driveUnlocked, trip: { leg, dir, dist, length, speed, supply, demand, status, event } \| null, anchor: { node, x, z, colliders: bool } }` |
| `state().map` | `{ open, selected, reachable: [id], nodes: [{ id, x, y, w, h (Bildschirm-Rechteck) }], confirm: { x, y, w, h, enabled, reason }, estimate: { length, time, cost, coverage } }` |
| `state().wreck` | `{ parts: [{ id, kind: 'deck' \| 'drift', x, y, z, key, taken, hooked }], gap }` |
| `state().trader` | `{ open, rows: [{ kind, label, enabled, reason }], sold, bought, part }` |
| `state().mission.passage` | `{ dist, gateAt, length, nextWave, nextAt, gateDone, skipped }` |
| `setVoyageSeed(n)` | Plan aus Seed neu (nur frischer Stand / Test) |
| `voyagePlan(seed)` | Plan berechnen ohne Wirkung (Unit/E2E) |
| `travelTo(node, { instant?, event? })` | Fahrt starten; `instant` springt zur Ankunft; `event` erzwingt Art für dieses Teilstück |
| `advanceTrip(m)` | Strecke um m vorrücken (springt bis vor `eventAt`, nicht darüber hinaus) |
| `forceEvent(kind)` | aktuelles Teilstück: Ereignis jetzt |
| `setDrive(stage)` | Hebel |
| `mapOpen()`, `mapTap(node)`, `mapConfirm()`, `mapClose()` | Karte wie Tippen |
| `snagDrift(i)` | Treibgut i an den Haken (ohne Flug) |
| `traderOpen()`, `traderTap(row)` | Tausch-Tafel |
| `continueTrip()` | wie „Weiterfahren“ |
| Touch | `press('TouchDrive')`; Karte über `mapTap` mit Bildschirm-Rechtecken prüfbar |

---

## 15. Abgleich mit dem Original

**Grundsatz (PO, wie M4 14):** Beschrieben werden nur **allgemeine Genre-Mechaniken**. Keine Namen, Figuren, Orte, Levels,
Begriffe, Grafik, Musik oder UI des Vorbilds. Alle Begriffe hier (Himmelskarte, Ankerplatz, Steuerpult, Fahrthebel, Zugsegel,
Krämerfloß, Fanghaken, Plünderung, Mooszahn, Lichtbank, Gratwacht, Sturmkante, Schleierpass, Stille Bucht, Sturmgürtel) sind eigen.

**Quellenlage:** Neue Suchen (Dez. 2026) lieferten keine Auszüge zur Reise-Mechanik des Vorbilds; die Seiten selbst waren nicht
abrufbar. Es gelten die Befunde aus `docs/ESSENCE.md` (Abschnitte 4, 5) mit deren Markierungen. **Vieles ist unbekannt.**

| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Die eigene Insel als bewegliche Basis | Kern der Prämisse: Man steuert eine eigene Insel als mobile Basis und navigiert durch den Himmel **[gesichert, ESSENCE Eckdaten/5]**; *wie* gesteuert wurde (frei, per Ziel, per Gebäude) ist **unbekannt** | Insel fährt zu Zielen, Spieler bleibt währenddessen als Figur auf ihr | Zielwahl auf einer Karte statt freiem Lenken (Säule 3, Handy-Bedienung); die Welt zieht vorbei, die Insel bleibt physikalisch fest (Leistung, Stabilität) |
| Ruhe → Ausflug → Gefecht | Rhythmus aus Treiben/Bauen und Ausbrüchen; die Insel hält für Ausflüge auf fremde Inseln (u. a. per Jetpack) **[gesichert, ESSENCE 4]** | Beidrehen für Ereignisse; Ausflug per Jetpack auf das Wrack | zusätzlich Bergen **per Gleiter** (Fanghaken), damit beide Fortbewegungsarten zählen |
| Kampagnen-/Missionsstruktur | Missionen nacheinander; Kritik: **repetitiv** **[gesichert, ESSENCE 4]**; ob es eine Karte mit Verzweigung gab: **unbekannt** | Missionen an Orten einer Reise | verzweigte Karte mit sichtbaren Kosten und Gegend-Hinweisen; jede Mission bringt ein neues Element (M3: Fahrt unter Beschuss) – direkte Antwort auf „repetitiv“ |
| Zufallsereignisse unterwegs | Im Vorbild **nicht belegt**; Genre-üblich in Reise-/Roguelike-Spielen (Begegnungen zwischen Knoten) | Begegnungen auf Teilstücken | **deterministisch je Spielstand**, nur bei Erstbefahrung, mit Regeln (≥ 1 Wrack, ≤ 1 Hinterhalt je Weg) – keine Pechsträhne, kein Farmen; Plünderung statt Niederlage |
| Handel | Im Vorbild **unbekannt**; Genre-üblich | Tausch gegen die eine Ressource | kein zweites Geld: Relikte ↔ Energie ↔ Kniff-Fortschritt; Kreislauf-Sperre über Preisabstand |
| Bewegung kostet Ressource | Im Vorbild **unbekannt** | Antrieb aus der Energie | laufender Verbrauch im Kreis Wartung (bestehende Regeln), **Grundfahrt ohne Energie** – nie gestrandet (GDD 5: Frust vermeiden) |
| Kämpfen während der Fahrt | Im Vorbild **unbekannt** (Quellen beschreiben Kämpfe auf/um Inseln, nicht ob während der Fahrt) | – | eigene Mission „Fahrt unter Beschuss“ mit Fahrthebel; Kopplung an den Vorrang aus M3.1 |
| Verfolger, die aufholen (Zeitdruck auf einer Fahrt) | Im Vorbild **unbekannt**; Genre-üblich (Zeitdruck durch wachsende Gegnerzahl, „Verfolger“) | Die Wartezeit hat einen Preis | Sichtbar und vorhersagbar statt verdeckt: feste Sollzeit, feste Schritte, Zahl in der Wellenzeile, Toast je Stufe (25.1) |

Übernommen werden nur Mechaniken; Formen, Symbole, Kartenbild, Klänge, Begriffe und HUD sind eigen (ESSENCE 6.5, ART-DIRECTION).

---

## 16. Auswirkung auf bestehenden Code

| Datei | Änderung |
|---|---|
| `src/config/tuning.ts` | Kap. 12; Typen `MissionId` + `m3`, `KniffId` + `sail`, `DriveStage`, `NodeId`, `LegId`, `TravelEventKind`, `WaveDef.at?` |
| **neu** `src/systems/voyage.ts` | Plan (Seed, Regeln, Rückfall), Knoten/Teilstücke, Fahrt-Zustand, Antrieb (Bedarf je Stufe, Versorgung → Geschwindigkeit), Ereignis-Zustände Wrack/Händler/Hinterhalt, Schätzung fürs Infofeld – DOM-frei, Unit-testbar |
| `src/systems/base.ts` | Antrieb als Verbraucher im Kreis Wartung (ausdrücklich, `held` beim Beidrehen); `MissionData.side` (Nebenwelle), Plünder-Grenze für den Herzstein |
| `src/systems/mission.ts` | `m3`-Passage (Wellen nach `at`, Warteschlange `minGap`, Tor nach Strecke, Wellen entfallen), Nebenwelle `startSide(def)` mit Rückkehr nach `won`, Plünderung; `missionWaves/missionCalm/missionName` für `m3` |
| `src/systems/progress.ts` | Kniff `sail`; `KNIFF_IDS` + `sail`; Fertigteil (`completeNext()` mit Erstattung) |
| `src/systems/glider.ts` | Fanghaken (passiv, `snag`), Ereignis `snagged`, Abliefern bei `landed`, Rückkehr bei Zerstörung |
| `src/systems/buildingMenu.ts` | Herzstein-Zeilen `map`/`continue`; Tausch-Tafel (gleiche Komponente wie Werkbank-Tafel); Karte als Tafel |
| `src/systems/save.ts` | Version 5, `voyage`, `passage`, Migration v4 (rekursiv für Checkpoint/Startstand), Härtung 11.5 |
| `src/input/input.ts`, `touch.ts` | `driveNext` (`KeyC`, `Pad11`, `TouchDrive`), Karten-Aktionen über bestehende `menu*`/`confirm`/`cancel`, Tippen auf Wegpunkte |
| `src/ui/hud.ts`, `src/style.css` | Himmelskarte (DOM/SVG), Infofeld, Fahrthebel neben der Weiche, Wellen-Zeile mit Fahrt/Strecke, Segel-Zeichen an der Wartung, Sieg-Tafel-Knöpfe |
| `src/world/sky.ts` | Wolkenversatz mit Umlauf |
| **neu** `src/world/voyageView.ts` | Ankerplatz (Ankerinsel bauen/bewegen/entsorgen), Ferninseln, Felsnadeln/Torfelsen, Wrack, Krämerfloß, Treibgut, Steuerpult |
| `src/world/island.ts` | vereinfachte Fern-Variante (wenig Segmente, ohne Collider-Daten) |
| `src/audio/audio.ts` | Fahrtwind-Pegel, Taue, Ankunftsglocke, Seil-Klack, Hebel-Klack, Plünder-Klang |
| `src/main.ts` | Nachbarinsel → Ankerplatz (bisheriger Mooszahn-Aufbau wird zur Ankerinsel von A), Kartenfluss, Debug-API 14, Missionsfolge über die Karte |
| `tests/sim/harness.ts` | 13.1 |
| Tests | M4 G3 (Herzstein-Zeilen), G37/G39 (Sieg-Tafel-Knöpfe, „Weiter: Sturmkante“ → „Zur Himmelskarte“), T8 (Missionsfolge über `travelTo('D', { instant: true })`), Werkbank-Kopf x/12 |

---

## 17. Abnahmekriterien

`?test&webgl`, `setVoyageSeed(1)`, `setSeed(1)`, Zeiten Simulationszeit, sofern nicht anders angegeben.

**Karte**

| ID | Kriterium | Sollwert |
|---|---|---|
| R1 | Frischer Stand: `voyage.node 'A'`, `visited ['A']`, Plan erfüllt 5.2; Herzstein-Menü `['repair', 'workbench', 'map', 'close']`; `map` in M1-Ruhe öffnet die Karte, „Ablegen“ grau mit Grund „Erst die Mission abschließen“ | ja |
| R2 | Sieg M1: Sieg-Tafel drei Knöpfe, „Zur Himmelskarte“ vorausgewählt → Karte offen, `reachable` = `['B', 'C']`, F gesperrt sichtbar | ja |
| R3 | Infofeld A→B: 640 m, Zeit ≈ 1:20 ± 5 s, Kosten ≈ 80 ± 5 E, Gegend-Text; bei Speicher 0 Bernstein-Hinweis mit Abdeckung und Grundfahrt-Zeit, Knopf **aktiv** | ja |
| R4 | Wahl per Tastatur (A/D), Gamepad (Steuerkreuz), Klick und Tippen ergibt denselben `selected`; nur erreichbare Nachbarn mit Knopf; Esc/B/✕ schließt | ja |
| R5 | Figur auf Mooszahn: Knopf grau „Erst auf die eigene Insel zurück“; zurück auf der Heimatinsel: aktiv | ja |
| R6 | Nach einer Fahrt: Teilstück durchgezogen mit Ereignis-Symbol; Wegpunkt mit offenen Relikten zeigt die Anzahl | ja |
| R7 | Karte offen: Simulation läuft (Energie ändert sich, Zeitschalter wirkt), HUD-Gürtel/Weiche ausgeblendet; Touch: Szene zeichnet jedes 2. Bild | ja |

**Fahrt**

| ID | Kriterium | Sollwert |
|---|---|---|
| R8 | A–B mit Ereignis `calm` erzwungen, voller Speicher: Strecke 640 m in 80 s ± 2 s (ohne Ab-/Anlegen); Antriebs-Bedarf 1,0 ± 0,05 E/s im Kreis Wartung (`circles.maintenance.users` ≥ 1); gezogene Energie 80 ± 3 E | ja |
| R9 | Speicher 0, nur Grundstrom: Insel fährt nie langsamer als 4,0 m/s − 1 %, kommt an; Bau läuft parallel weiter (beide teilen die Einnahme) | ja |
| R10 | Ablegen: Mooszahn bewegt sich weg, Collider ab 40 m entfernt (`anchor.colliders false`), Mesh ab 400 m entsorgt; Ankunft B: Ankerinsel mit Relikt B1, Collider ab 40 m, Endlage Kante 12 ± 0,3 m | ja |
| R11 | Unterwegs: Laufen, Bauen, Werkbank-Auftrag, Gleiterstart und -landung funktionieren; Zeitschnell erlaubt (3×) und verkürzt die Echtzeit entsprechend | ja |
| R12 | Darstellung: Wolkenversatz wächst mit v, Ferninseln ziehen vorbei (≤ 6 Instanzen, keine Collider), Windlinien nur > 6 m/s; Windrad-Erzeugung unverändert (± 0) gegenüber Stillstand | ja |
| R13 | Zurückfahren B→A: kein Ereignis (`plan` ignoriert befahrene Teilstücke), Kosten wie hin | ja |

**Ereignisse allgemein**

| ID | Kriterium | Sollwert |
|---|---|---|
| R14 | `voyagePlan(s)` für s = 1…1000: alle Regeln 5.2 erfüllt; gleicher Seed → gleicher Plan (bitgleich); Plan überlebt Speichern/Laden unverändert | ja |
| R15 | Beidrehen bei `eventAt` ± 1 m; Antrieb `held` (0 E/s); Toast mit Ereignisart; Speichern | ja |
| R16 | Nur Erstbefahrung: zweites Befahren desselben Teilstücks (beide Richtungen) ohne Ereignis | ja |

**Wrack**

| ID | Kriterium | Sollwert |
|---|---|---|
| R17 | Wrack legt an: Kante 10 ± 0,3 m, Höhe −3 ± 0,2 m; 2 Deck-Kisten, 2 Treibgut im erlaubten Raum (Abstand 40–75 m, Höhe −8…+22 m, ± 70° um Ankerplatz, ≥ 15 m voneinander, nicht in ± 20° um den Steg) | ja |
| R18 | Bot-Skript Anlauf + Sprung + Jetpack vom Inselrand erreicht das Wrack 10/10, Rückweg 10/10 | ja |
| R19 | Deck-Kiste aufsammeln → Glut-Relikt im Gürtel (bzw. Truhe), Speichern; Inhalte 2 verschiedene aus `deckPool` | ja |
| R20 | Fanghaken: Gleiter fliegt ≤ 3,5 m an Treibgut → `hooked`; > 3,6 m → nicht; höchstens 2; Landung am Steg (auch Autopilot) liefert ab; Gleiter zerstört → Treibgut nach 4,0 s ± 1 Frame zurück am Platz | ja |
| R21 | Erstes Wrack: ein Treibgut enthält Kniff-Rolle `sail` (→ `learned.sail` 1), `wrecksSeen` 1; zweites Wrack: kein `sail` | ja |
| R22 | „Weiterfahren“ mit offenem Gut → Rückfrage; Bestätigen → Wrack treibt ab, Fahrt geht weiter; Figur auf dem Wrack → Zeile grau | ja |

**Händler**

| ID | Kriterium | Sollwert |
|---|---|---|
| R23 | Floß an der Kante (Spalt 0,6 ± 0,1 m); Kontextknopf „Handeln“ ≤ 3 m vom Planken-Ende, sonst nicht | ja |
| R24 | Verkaufen: Kristall +20 E, Glut +35 E, 1 Stück je Tipp, nach 3 Stück alle Verkaufszeilen grau; Speicher voll → Zeile grau „Speicher voll“, kein Relikt verschwindet | ja |
| R25 | Kaufen: −60 E, Relikt im Gürtel/Truhe; zu wenig Energie oder kein Platz → grau mit Grund; nur einmal | ja |
| R26 | Fertigteil: billigster Kniff mit `learned > done` sofort fertig, 1 gewähltes Relikt weg, Energie unverändert; laufender Auftrag desselben Kniffs → `drawn` voll zurück; ohne lernbaren Kniff und ohne `sail` → statt dessen Zeile „Kniff-Rolle: Zugsegel“ | ja |
| R27 | „Leb wohl – weiterfahren“ startet die Fahrt; jeder Handel speichert (`?test&save`, Neuladen mitten im Handel: Angebote wie vorher) | ja |

**Hinterhalt**

| ID | Kriterium | Sollwert |
|---|---|---|
| R28 | Beidrehen → Vorwarnung 10 s ± 1 Frame → Angriff; Gruppen laut 8.1 (Anzahl, Typ, Zeitversatz ± 1 Frame, Richtung inkl. `dirOffset` ± 5°); `mission.wavesDone`, `missionsWon`, `missionStart` unverändert | ja |
| R29 | Im Hinterhalt: Werkbank-Auftrag `held`, Zeitschnell → Normal, Vorrang wirkt, Checkpoint geschrieben | ja |
| R30 | Sieg: +30 E, 1 Glut-Relikt am Herzstein, nach 5 s Weiterfahrt automatisch | ja |
| R31 | `damageHeart` bis 20 %: Hinterhalt endet sofort, Herz bleibt ≥ 20 %, Speicher −40 % ± 0,5 E, Gegner drehen ab, keine Belohnung, Fahrt geht weiter; Phase wieder `won` | ja |
| R32 | Neuladen im Angriff → Stand vom Vorwarnungsbeginn, Hinterhalt beginnt erneut | ja |

**Mission 3**

| ID | Kriterium | Sollwert |
|---|---|---|
| R33 | Nach Sieg M2: Karte bietet nur `D-E` mit „Mission beginnen“; Bestätigen schreibt `missionStart` (angelegt an D), dann Ablegen; Hebel freigeschaltet, Hinweis-Toast 1× | ja |
| R34 | Hebel: C / R3 / Touch-Knopf schalten drift → cruise → full → drift; Toast; wirkt zu Fuß, im Turm, im Gleiter, in der Bauansicht; nicht in Pause/Tafeln | ja |
| R35 | Antriebs-Bedarf in der Passage: Fahrt 2,0 / Volle Fahrt 5,0 E/s (± 2 %), mit `sail` 1 × 0,8; Geschwindigkeit = 4 + (Stufe − 4) · Versorgung ± 0,05 m/s | ja |
| R36 | Wellen beginnen bei `at` (Vorwarnung 15 s vorher) ± 1 Frame; fällige Welle wartet, bis die laufende endet + 10 s | ja |
| R37 | Bei 1700 m ± 1 m: Insel hält; laufende Welle läuft zu Ende, nicht begonnene entfallen (`skipped`), Torwelle beginnt (Gruppen laut 9.3); danach Ankunft bei 1800 m → `won`, Sieg-Tafel „Durch den Schleier“ mit drei Knöpfen | ja |
| R38 | `setDrive('full')` voll versorgt ab Start: Wellen 1–2 + Tor, `skipped` = [3, 4, 5]; `setDrive('drift')`: alle 5 + Tor | ja |
| R39 | Belohnungen laut 9.3; Torwelle → `learned.sail` +1 | ja |
| R40 | Niederlage → „Welle wiederholen“ setzt Strecke, Hebel, Welle vom Checkpoint (Strecke ± 0,1 m); „Mission neu beginnen“ → angelegt an D, Stand = `missionStart` | ja |

**Missionsfolge, Speicher**

| ID | Kriterium | Sollwert |
|---|---|---|
| R41 | Erste Ankunft an D: Mission 2 beginnt mit Ruhe 150 s, `missionStart` = Stand bei Ankunft; zweite Ankunft (M2 gewonnen): keine Mission | ja |
| R42 | „Mission neu beginnen“ in M1 nach einer Reise: frischer Stand an A mit **demselben** Seed/Plan | ja |
| R43 | v5 speichern/laden in jedem `trip.status` und Ereignis (11.2): Strecke ± 0,1 m, `drawn` ± 0,1 E, Wrack-Teile, Händler-Zähler; Treibgut am Haken liegt nach dem Laden wieder an seinem Platz | ja |
| R44 | Migration v4: `m1` → A; `m2` (läuft) → D mit M2-Stand, Mooszahn-Relikte an A erhalten; `checkpoint`/`missionStart` migriert; keine Bauten/Gürtel/Truhe/Kniffe verloren | ja |
| R45 | Härtung (11.5): fremde Knoten, `dist` 99999, Plan regelwidrig, `sold` 50, `trip` mitten in M2 → begrenzt/verworfen, kein Fehler | ja |

**Touch**

| ID | Kriterium | Sollwert |
|---|---|---|
| R46 | **640×360** Karte: Kartenfläche ≥ 380 × 300 px, jeder Wegpunkt-Tippbereich ≥ 44 px, Abstand der Wegpunkt-Mittelpunkte ≥ 56 px, „Ablegen“ ≥ 48 px hoch, ✕ ≥ 40 × 40 px; keine Überlappung von Kartenfläche, Infofeld, ✕ und Notch-Sicherheitsrand (Bounding-Box) | ja |
| R47 | 844×390 und 863×360: gleiche Prüfungen | ja |
| R48 | Ein Tipp auf einen Wegpunkt wählt ihn (kein Doppeltipp nötig); ein Tipp auf „Ablegen“ fährt los: Abfahrt mit **2 Tipps** ab offener Karte | ja |
| R49 | Fahrthebel-Knopf ≥ 40 × 40 px, ≥ 6 px zur Weiche, keine Überlappung mit Zeitschalter, Pause, Medaillon, Gürtel (auch eingeklappt/aufgeklappt, M4 G16), Randmarkern; in Turm/Gleiter 80 % Deckkraft wie die Weiche; Tipp fängt die Berührung ab (kein Stick) | ja |
| R50 | Tausch-Tafel und Herzstein-Zeile „Weiterfahren“: Zeilen ≥ 48 px, Tafel überlappt ✕ und Kontextknopf nicht; Gürtel bei offener Tafel ausgeblendet | ja |
| R51 | Kontextknopf „Handeln“ erscheint am Planken-Ende und nur dort; Wrack-Rückfrage als Tafel-Zeilen ≥ 48 px | ja |

**Regression, Leistung, Gefühl**

| ID | Kriterium | Sollwert |
|---|---|---|
| R52 | Regression: M1 A1–A16, M2 B1–B62, M3 C1–C61, M3.1 E1–E34, M4 G1–G48 (G3, G37, G39, T8 angepasst) bestanden | ja |
| R53 | Balance V1, V3, V4, V7a, V8, V14 erfüllt (Unit `m5balance`); V2, V5, V6, V7b, V9–V13 erfüllt oder Abweichung mit Begründung in 13.3 | ja / Messung |
| R54 | Leistung V15 | Messung / Playtest |
| R55 | Spielgefühl: Fahrt wirkt wie Fahrt (nicht wie Ladebildschirm); Ereignisse sind ohne Erklärung lesbar; der Fahrthebel ist eine echte Wahl; Karte am Handy treffsicher | Playtest |

---

## 18. Testplan

### 18.1 Unit (`tests/unit/`)
- `voyage.test.ts`: Plan-Regeln (1000 Seeds), Rückfall, Determinismus, Erstbefahrung, Schätzung (Zeit/Kosten/Abdeckung), Antrieb
  Versorgung → Geschwindigkeit, Grundfahrt, Zugsegel-Faktor, Beidrehen/Weiterfahren-Zustände.
- `trader.test.ts`: Preise, `sellMax`, Kreislauf-Sperre, Fertigteil mit/ohne laufenden Auftrag, Rollen-Ersatz.
- `ambush.test.ts`: Nebenwelle ändert Missionsdaten nicht, Plünder-Grenze, Rückkehr nach `won`.
- `passage.test.ts`: `at`-Zeitplan, `minGap`, Tor bei 1700 m, entfallende Wellen, Belohnungen, Checkpoint-Inhalt.
- `save.test.ts`: v5 rund, Migration v4 (Tabelle 11.4), Härtung 11.5, Treibgut am Haken.
- `m5balance.test.ts`: V1-Auszug, V3, V4, V7a, V8, V14.

### 18.2 Sim (`npm run balance -- tests/sim/m5.test.ts`)
V1–V15 laut 13.2, Ergebnistabelle in 13.3 (vorher/nachher wie M4).

### 18.3 E2E (`tests/e2e/m5.spec.ts`, `tests/e2e/m5-touch.spec.ts`)

| # | Ablauf | Kriterien |
|---|---|---|
| T1 | M1 per `startWave(5)` + `killAllEnemies` gewinnen → Sieg-Tafel → Karte → B wählen → Infofeld prüfen → Ablegen | R1–R4 |
| T2 | Fahrt A–B mit `travelTo('B', { event: 'calm' })`, `advance` bis Ankunft; Energie/Zeit; Ankerinsel-Wechsel; B1 aufsammeln | R8, R10, R12 |
| T3 | Speicher 0, Erzeuger zerstört → Fahrt kommt an; parallel Bau | R9 |
| T4 | Wrack erzwingen: Jetpack-Skript zum Wrack und zurück, Deck-Kisten, `snagDrift` + Gleiter-Landung, echter Flug durch ein Treibgut (Autopilot-Kurs aus Debug), Gleiter zerstören → Rückkehr; Weiterfahren mit Rückfrage | R17–R22 |
| T5 | Händler erzwingen: Handeln, alle Zeilenarten, Grenzen, Speichern/Neuladen mitten im Handel | R23–R27 |
| T6 | Hinterhalt erzwingen: Gruppen, Sieg; zweiter Lauf `damageHeart` → Plünderung; Neuladen im Angriff | R28–R32 |
| T7 | Plan-Determinismus im Browser (`voyagePlan` gleich Node-Ergebnis für Seeds 1–50); Rückfahrt ohne Ereignis | R13–R16 |
| T8 | Missionsfolge: `travelTo('D', { instant: true })` → M2-Ruhe; M2 gewinnen → Karte → `D-E` → Passage mit `setDrive('full')` und `'drift'`, Tor, Sieg; Niederlage → Welle wiederholen / neu beginnen | R33–R41 |
| T9 | Speicher: v5 in jedem Status, v4-Stände (`m1`, `m2` laufend, `m2` gewonnen), manipulierte Stände | R42–R45 |
| **Touch** | | |
| TT1 | 640×360 (`hasTouch`): Karte öffnen über Medaillon → Menü → Himmelskarte; Bounding-Box-Prüfung; `mapTap('B')` + Tipp auf „Ablegen“ | R46, R48 |
| TT2 | 844×390, 863×360: wie TT1 | R47 |
| TT3 | Passage: Hebel-Knopf in Fuß/Turm/Gleiter, Bounding-Box gegen Weiche, Zeitschalter, Gürtel (eingeklappt, aufgeklappt, kompakt im Kampf), Randmarker | R49 |
| TT4 | Händler: Kontextknopf, Tafel-Zeilen, Gürtel ausgeblendet; Wrack-Rückfrage | R50, R51 |
| TT5 | Screenshots `tests/e2e/screenshots/m5-*` (Karte, Fahrt, Wrack, Händler, Hinterhalt, Passage am Tor) je Größe für den Playtest | R55 |

---

## 19. Risiken

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Nachbarinsel → Ankerplatz berührt viel Code in `main.ts` (Collider, Relikte, Funde, Deko, Debug `neighborIsland`) | Regressionen M2/M4 (N1–N3, K2, Mooszahn-Tests) | Etappe 1 baut zuerst den Ankerplatz **ohne Fahrt** um: A muss bitgleich zum heutigen Mooszahn stehen (Debug `neighborIsland()` liefert dieselben Werte), erst dann Fahrt |
| „Insel bewegt sich nicht wirklich“ fühlt sich falsch an | Fahrt wirkt wie Kulisse | Parallaxe aus drei Ebenen (Wolken unten/oben, Ferninseln, Windlinien), scheinbarer Wind an Windrädern, Ablegen/Anlegen der Ankerinsel als sichtbarer Beweis; Playtest R55 |
| Leistung am Handy: zweite Insel beim Anlegen + alte beim Ablegen, Ferninseln | Ruckler beim Inselwechsel | Ankerinsel-Aufbau verteilt über mehrere Bilder (Geometrie, dann Deko, dann Collider), Ferninseln vorgebaut beim Start, ohne Schatten; V15 früh auf dem Pixel 7 messen |
| Fahrplan-Regeln zu eng/zu weit | immer dieselben Ereignisse bzw. Pechsträhnen | V14 misst Verteilung; Regeln und Lose sind Daten |
| Glut-Relikte aus Wrack/Händler/Hinterhalt machen die Sturmkante leicht | M4-Balance kippt | Sockel-Grenze, V7b mit Obergrenze +9 Pp; Stellschraube 12.1/4 (Wrack-Inhalt teilweise Kristall) |
| Mission 3: eine Hebel-Stellung dominiert | keine Entscheidung | V9/V10/V11 mit Ober- und Untergrenzen, Stellschrauben `passWindMul`, `full.rate`, Tor-Stärke |
| Nebenwelle in der Phasenmaschine (Hinterhalt) verwechselt Missionsdaten | falsche `wavesDone`/Sieg | eigener `side`-Zweig, Unit `ambush.test.ts` prüft Unverändertheit; Checkpoint-Pfad wie M3 |
| Touch-Platz oben links (Zeitschalter, Weiche, + Hebel) bei 640×360 | Überlappung, Fehltipps | Hebel nur sichtbar, wenn freigeschaltet und relevant; Bounding-Box-Prüfung R49; Ausweichplan: Hebel als vierter Eintrag *in* der aufgeklappten Weiche |
| Migration v4 → v5 bei laufender Sturmkante | verlorene Mooszahn-Relikte | bleiben an A, Karte zeigt sie (R44) |
| Umfang | Verzug | Etappen 20 – jede für sich spielbar und testbar |

---

## 20. Umsetzungs-Etappen (für einen Entwickler-Agenten, 3 Runden)

**Etappe 1 – Karte, Fahrt, Ankerplatz (spielbare Reise ohne Ereignisse)**
- Tuning-Blöcke `travel.map/nodes/legs/regions/drive/dock/visual`, Typen; `voyage.ts` (Knoten, Teilstücke, Fahrt-Zustand, Antrieb,
  Schätzung; Plan zunächst nur `calm`).
- Ankerplatz-Umbau (Mooszahn als Ankerinsel von A, bitgleich), Ab-/Anlegen, Ankerinseln B–E mit B1/C1.
- Fahrt-Darstellung (Wolkenversatz, Ferninseln, Windlinien, scheinbarer Wind, Klang).
- Himmelskarte (Desktop/Gamepad/Touch), Herzstein-Zeile `map`, Sieg-Tafel „Zur Himmelskarte“, Ankunft an D startet M2.
- Speicher v5 (ohne Ereignis-Felder), Migration v4, Debug-API (Karte, Fahrt), Unit `voyage`/`save`, E2E T1–T3, TT1–TT2, R1–R13,
  R41–R47, Messziele V1–V3.

**Etappe 2 – Ereignisse**
- Fahrplan mit Seed, Regeln, Rückfall (V14); Beidrehen/Weiterfahren.
- Wrack (Insel, Deck-Kisten, Treibgut, **Fanghaken** im Gleiter), Kniff `sail`.
- Händler (Floß, Kontextknopf, Tausch-Tafel inkl. Fertigteil/Rolle).
- Hinterhalt (Nebenwelle, Plünderung, Checkpoint).
- Speicher-Felder der Ereignisse, Debug-API, Harness `leg`/`ambush`, Unit `trader`/`ambush`, E2E T4–T7, TT4; R14–R32; V4–V7.

**Etappe 3 – Mission 3 „Schleierpass“**
- `missions.m3`, Passage in `mission.ts` (Zeitplan, `minGap`, Tor, entfallende Wellen), `passWindMul`.
- Fahrthebel: Aktion `driveNext`, HUD (Desktop + Touch neben der Weiche), Segel-Zeichen, Wellen-Zeile mit Strecke, Zeitlupen-Zeile.
- Felsnadeln, Torfelsen, Stille Bucht; Sieg-Tafel.
- Checkpoint/`missionStart` der Passage, Harness `m3` mit Bot-Regeln, Messung V8–V13 und V15, Ergebnisse in 13.3;
  E2E T8–T9, TT3, TT5; R33–R40, R48–R55.

Jede Etappe endet mit grünem `npm run typecheck`, `npm test`, `npm run test:e2e` und einem spielbaren Stand.

---

## 21. Offene Fragen an den Product Owner (Standard ist entschieden)

1. **Ankunft an der Sturmkante startet sofort die Ruhe** – oder soll man an D erst „Mission beginnen“ wählen? Standard: sofort,
   vorher im Infofeld angekündigt (ein Schritt weniger am Handy).
2. **Ereignis nur bei Erstbefahrung** – einverstanden, oder sollen spätere Fahrten eine kleine Chance auf Händler haben? Standard:
   nur erste Befahrung (kein Farmen).
3. **Plünderung statt Niederlage im Hinterhalt** (40 % Speicher) – zu mild/zu hart? Standard: 40 %.
4. **Karte nur über Herzstein-Menü und Sieg-Tafel** – reicht das, oder wünschst du einen eigenen Karten-Knopf im HUD? Standard:
   kein HUD-Knopf (Platz oben links ist knapp).
5. **Fahrthebel erst ab Mission 3** – oder schon ab der ersten Fahrt? Standard: ab Mission 3 (neues Element dort einführen).
6. **Mission 3 Länge** ≈ 3–7 min je nach Spielweise – passend für eine Handy-Sitzung? Standard: ja.
7. **Wrack-Treibgut nur per Gleiter** – oder sollen auch Jetpack-Wege zu einzelnen Teilen führen? Standard: Deck = Jetpack,
   Treibgut = Gleiter (beide Fähigkeiten zählen).
8. **Gesperrter Ausblick „Sturmgürtel“** auf der Karte – Vorfreude oder Enttäuschung, solange nichts folgt? Standard: sichtbar.

---

## 22. Umsetzungsnotizen Etappe 1 (Gameplay-Engineer)

Umgesetzt: Karte (R1–R7), Fahrt (R8–R13), R41–R47 (R48 mit), Speicher v5, Debug-API, Unit/Sim/E2E T1–T3, TT1–TT2. Abweichungen
und Entscheidungen:

1. **Offene Fragen (Kap. 21)** mit den Standards entschieden: Ankunft an D startet sofort die Ruhe (Toast „Sturmkante erreicht –
   Räuber in 2:30“, im Infofeld angekündigt); Ereignisse nur bei Erstbefahrung; Karte nur über Herzstein-Menü und Sieg-Tafel;
   Fahrthebel erst ab Mission 3 (in Etappe 1 kein Bedienelement); „Sturmgürtel“ sichtbar gesperrt.
2. **Passage D–E** ist in Etappe 1 gesperrt („Passage folgt“), weil Mission 3 erst in Etappe 3 kommt (`legOpen`: ein Teilstück mit
   `mission` außerhalb von `missions.order` ist zu). Die Stille Bucht (E) ist nur per Debug `travelTo('E', { instant: true })`
   erreichbar. `missions.order` bleibt `['m1', 'm2']`.
3. **Ankerinseln B–E werden beim Start vorab gebaut** und versteckt statt bei 400 m aufgebaut/entsorgt (kein Ruckeln beim
   Anlegen, ~4 kleine Inseln Geometrie). Versteckte Inseln zeichnen nicht und haben abgeschaltete Collider.
4. **Collider der Ankerinseln** sind elternlose statische Collider (kein kinematischer Körper): Lage = lokale Lage + Inselmitte per
   `setTranslation`, abgeschaltet (`setEnabled(false)`) ab `colliderDrop` 40 m **echtem** Kantenabstand. Mooszahn behält exakt
   die bisherigen Collider-Ausdrücke – am Ankerplatz bitgleich. Die Figur wird auf einer bewegten Ankerinsel mitgenommen
   (Verschiebung zur Kinematik-Lage addiert).
5. **Ab-/Anfahrtrichtung der Ankerinsel** folgt dem Kurs, ist aber auf ± `dock.approachMaxDeg` 75° um die radiale Richtung des
   Ankerplatzes (135°) geklemmt – sonst würde z. B. bei Kurs 340° eine Ankerinsel quer durch die Heimatinsel ziehen. Neuer Wert
   in `travel.dock`.
6. **Ablegen/Anlegen:** Der Antrieb zieht nur in der Fahrt (`sailing`), nicht beim Ab-/Anlegen; die Strecke zählt nur in der
   Fahrt. Ablegen 8 s (Rampe 6 s), Anlegen 8 s (lineares Bremsen 6 s). So erfüllt A–B genau R8 (640 m / 80 s / 80 E).
7. **Wolken und ferne Inseln:** Umlaufkasten `cloudWrap` **1800 m** statt 1200 m: Die heutigen Wolkenbänke liegen bis 740 m weit;
   bei 1200 m würden sie beim ersten Verschieben springen bzw. am Rand schrumpfen. Umlauf je Wolkenbank (Puffs bleiben
   zusammen), Ausblenden über die Größe am Kastenrand (`wrapFade` 150 m), Matrizen werden nur bei geänderter Verschiebung neu
   geschrieben. **Ferne Inseln:** statt 6 neuer Instanzen ziehen die vorhandenen 7 fernen Inseln aus `sky.ts` mit (keine neuen
   Formen, keine Collider, keine zusätzlichen Draw Calls); `travel.visual.farIslands` entfällt.
8. **Windlinien:** eigene kleine InstancedMesh (1 Draw Call, 40 / Touch 20), nicht der Kampf-Pool (der gehört den Gegner-Bahnen).
   Scheinbarer Wind dreht Windradköpfe und Windsack (nur Darstellung, Erzeugung unverändert – V1).
9. **Seed:** Ein neues Spiel außerhalb von `?test` zieht einen zufälligen Fahrplan-Seed, `?test` nutzt `plan.testSeed` 1;
   „Mission neu beginnen“ in M1 behält Seed und Plan (R42). Plan in Etappe 1: alle Teilstücke „Stille“ mit `eventAt` aus dem Seed.
10. **Laden:** Eine Fahrt wird nur geladen, wenn die Mission gewonnen ist (abgelegt wird nur nach einem Sieg); in Ruhe/Vorwarnung/
    Angriff einer laufenden Mission wird sie verworfen (11.5). Ablegen → Fahrt am Anfang, Anlegen → Ankunft im nächsten Schritt,
    die Insel beschleunigt aus dem Stand. Die Welt-Verschiebung (nur Darstellung) beginnt nach dem Laden bei 0.
    Gespeichert wird beim Ablegen, bei der Ankunft und unterwegs alle `autosaveInterval` 10 s (bestehender Takt, Phase `won`).
11. **Karte:** Linksklick ist kein „Ablegen“ (die Maus bedient die Knöpfe); E/Enter/Leertaste/A legen ab. Bei offener Karte
    schaltet das Steuerkreuz ↑/↓ nicht die Zeit (es wählt), Tastatur T/G schon. Der Zeiger-Verlust bei offener Karte pausiert nicht.
    Unterwegs zeigt die Karte das Ziel mit „Fahrt · n %“ und grauem „Ablegen“ (Grund „Unterwegs“). Infofeld-Auffrischung alle
    0,2 s Echtzeit (keine DOM-Arbeit je Bild).
12. **Herzstein-Zeile** „Himmelskarte“ bzw. unterwegs „Fahrt: Lichtbank · 62 %“; Wellenzeile unterwegs ebenso. Die Sieg-Tafel hat
    bei jeder Mission drei Knöpfe; `victoryChoice('next' | 'map')` öffnet die Karte.
13. **Leistung** (SwiftShader, `advanceQuiet`, Ø je Tick): Ruhe 0,17 ms, Fahrt 0,27 ms, Anlegen (Collider wandern) 0,30–0,48 ms;
    zusätzliche Draw Calls der Fahrt: 1 (Windlinien) + die jeweils sichtbare Ankerinsel.

Offen für Etappe 2: Ereignisse (Wrack, Händler, Hinterhalt) inkl. Beidrehen (`held` ist vorbereitet), Fahrplan mit Los-Gewichten und
Regeln 5.2 (Etappe 1 prüft nur Struktur/`eventAt`), Kniff `sail` (`rateMul` vorbereitet), Ereignis-Symbole auf befahrenen Teilstücken (jetzt: Linie
durchgezogen, Gegend-Zeichen bleibt).

## 23. Umsetzungsnotizen Etappe 2 (Gameplay-Engineer)

Umgesetzt: Fahrplan mit Losen und Regeln 5.2 (R14–R16), Beidrehen/`held`, Wrack (R17–R22), Händler (R23–R27), Hinterhalt
(R28–R32), Ereignis-Symbole auf befahrenen Teilstücken, Speicher v5 mit Ereignis-Zuständen, Debug-API, R50/R51, Lead-Playtest L1/L2;
Unit `voyage`/`trader`/`ambush`/`m5save`/`m5balance`, Harness `ambush`, E2E T4–T7 + R18 (`m5-events.spec.ts`), TT4
(`m5-events-touch.spec.ts`). Ergebnisse V1, V4–V7, V14 in 13.4. Abweichungen und Entscheidungen:

1. **Fahrplan:** Die Zeitpunkte `at` kommen wie in Etappe 1 aus dem Seed (bitgleich), die Arten aus einem eigenen Zufallsstrom
   (Lose je Teilstück, bis `maxTries` Würfe, dann `fallback`). `maxTries` **128** statt 32: Mit 32 griff der Rückfall in 2,2 % der
   Seeds (Ziel ≤ 1 %), mit 128 in 0 %. Pläne, die schon mit ≤ 32 Würfen gelangen, sind unverändert. Die Verteilung weicht
   strukturbedingt von den Losen ab (C–D immer Wrack, 13.4) – nur Info.
2. **Beidrehen:** Bremsen (`heaveTime` 6 s, linear, die Strecke läuft weiter) und Anlegen des Besuchers (`dock.dockTime` 8 s, aus
   `plan.approach` 120 m in Kursrichtung) laufen **gleichzeitig**; nach 8 s „liegt an“ (Toast). Antrieb `held` (0 E/s) während des
   ganzen Ereignisses. Beidrehen-Toast wird **sofort** gezeigt (nicht hinter wartenden Toasts), dazu zwei Glockenschläge.
   Weiterfahren: der Besucher bleibt in Gegenrichtung zurück und verschwindet ab `spawnDistance`.
3. **„Weiterfahren“** steht im Herzstein-Menü vor „Himmelskarte“ (nur Wrack/Händler; Hinterhalt fährt nach `resumeDelay` 5 s von
   selbst weiter). Grau mit Grund: „Erst auf die eigene Insel zurück“ (Figur auf dem Wrack), „Legt noch an“. Die **Wrack-Rückfrage**
   ersetzt die Zeilen durch „Trotzdem weiterfahren“ (Unterzeile „Noch n Bergegüter draußen“) und „Zurück“ – kürzer als der Text in
   6.3, damit er bei 640 px in eine 48-px-Zeile passt.
4. **Wrack:** eigene Insel aus `createIsland` je Ereignis-Seed mit Trimesh-Collider (an, solange es anliegt), Rippen/Mast als Deko.
   Deck-Kisten werden wie Relikte im Vorbeigehen aufgesammelt (Gürtel, sonst Truhe); sind beide voll, bleibt die Kiste liegen, bis
   die Figur den Radius verlässt und wiederkommt. Treibgut: Lichtsäule + Bündel; Fanghaken nur fliegend und nur solange das Wrack
   anliegt; Ablieferung beim Landen/Andocken am Steg (auch Autopilot), spätestens bei der Ankunft am Ziel; sind Gürtel und Truhe
   voll, wird es am Steg abgelegt (Hinweis). Gleiter zerstört → Teile segeln in `returnTime` 4 s an ihren Platz zurück (Bogen).
   R18 per Bot (Anlauf, Sprung, Jetpack, über dem Ziel loslassen; wartet wie ein Spieler auf vollen Treibstoff): 10/10 hin, 10/10
   zurück.
5. **Händler:** Floß mit Ballon an der Kante (Spalt 0,6 m), Kontextknopf „Handeln“ ≤ 3 m vom Planken-Ende (Touch: Kontextknopf,
   Desktop: E). Tafel im Gebäudemenü-Rahmen (Kennung `TRADER`), Zeilen zweizeilig (Relikt-Name / „verkaufen → +20 E“, „kaufen ←
   60 E“, „sofort fertig ← 1 Relikt“), sonst brechen sie bei 640 px um. Fertigteil/Kniff-Rolle in zwei Schritten (Zeile → Relikt
   wählen, „Zurück“). Jeder Handel speichert sofort. Gürtel bei offener Tafel ausgeblendet (auch Desktop, R50). Das Kauf-Angebot
   ist nur Glut (`buyPool`); Kristall wird nur verkauft.
6. **Hinterhalt:** Nebenwelle `sim.mission.side` (Welle 100). Vorwarnungs-Toast sofort und vorn; Checkpoint beim Beginn der
   Vorwarnung; Herz-Klemme auf `plunderAt` im Schadens-Pfad; Plünderung mit Funkenstrom (1,5 s) und Toast; Räuber zählen nie in die
   Missions-Statistik (auch Abschüsse im Schritt des Siegs). Belohnungs-Relikt neben dem Herzstein bei 200°.
7. **L1 (Toast über der Karte):** Bei offener Himmelskarte werden Toasts **zurückgehalten** (höchstens 4) und nach dem Schließen
   nachgeholt. Dringendes (Vorwarnung einer Welle, Hinterhalt) erscheint als **Hinweisband oben im Infofeld** (6 s, gelb mit rotem
   Rand); so verdeckt nichts den Kartenrand und die Warnung bleibt sichtbar. **L2:** Infofeld-Titel = Name (eine Zeile, Ellipse),
   darunter klein „Art · n Relikte“ (`MapInfo.sub`).
8. **Karte:** befahrene Teilstücke zeigen das Symbol ihres Plan-Ereignisses (Wrack, Floß, gekreuzte Bolzen; Stille: Strich) in
   Rotbraun statt des Gegend-Zeichens. Unterwegs/beigedreht steht im Infofeld „Beigedreht · Wrack“ usw.
9. **Speicher v5:** `trip.event` mit `kind, phase, first, taken, sold, bought, part, outcome`; Härtung: unbekannte Art → Stille,
   `taken` nur gültige Teil-IDs ohne Doppelte, `sold` auf `sellMax` geklemmt, `hooked` wird nie geladen (Treibgut liegt wieder am
   Platz). Laden mitten im Ereignis: Wrack liegt wieder an (genommene Teile fehlen), Händler mit seinen Zählern, Hinterhalt aus dem
   Checkpoint ab der Vorwarnung (mit Lage/Belohnung). **Abweichung:** Geborgenes und Gehandeltes wird nicht in `missionStart`
   nachgetragen – „Mission neu beginnen“ nach einer Fahrt setzt auf den Stand bei Missionsbeginn zurück (wie bisher alle Fortschritte
   seit dem Start).
10. **Zugsegel:** wirkt als `rateMul` (× 0,8 je Stufe) auf Bedarf, Schätzung und Infofeld; Kniff-Rolle aus dem ersten Wrack lernt
    Stufe 1 (Herzstein-/Werkbank-Zeilen wie andere Kniffe). **Nicht umgesetzt:** sichtbares Segel am Modell (nur Wirkung).
11. **Debug-API neu:** `forceEvent(kind)`, `setDrive(stage)`, `snagDrift(i)`, `traderOpen()`, `traderTap(row)`,
    `continueTrip({ confirm })` (→ `'confirm'` bei Rückfrage), `heartMenuOpen()`, `heartTap(row)`, `voyagePlan(seed?)`;
    `state().wreck { parts[], gap, outside, confirm }`, `state().trader { open, near, rows[], sold, bought, part, offer, gap, plank,
    raft }`, `state().mission.side`, `state().hud.heldToasts / mapAlert`.
12. **Leistung** (SwiftShader, `advanceQuiet`, Ø je Tick, gemessen neben laufender E2E-Suite): Wrack angelegt 0,20 ms, Hinterhalt
    mit 11 Räubern 0,29 ms. Keine Allokationen je Schritt in Ereignis-Logik (Teile-Suche ohne Rückruf, Tafel-Zeilen nur bei
    Änderung der Signatur).

Offen für Etappe 3: Mission 3 „Schleierpass“ mit Fahrthebel (Bedienelement; `setDrive` existiert nur als Debug), Härte des
Hinterhalts (V4 Herzverlust 0 %, V5 keine Plünderung – 13.4, Entscheidung Designer), sichtbares Zugsegel, R29-Teil „Werkbank
`held` im Hinterhalt“ nur über die bestehende Kampf-Logik (kein eigener E2E-Schritt).

---

## 24. Umsetzungsnotizen Etappe 3 (Gameplay-Engineer)

Umgesetzt: Teilstück D–E offen, Mission 3 „Schleierpass“ (9.1–9.6: Wellen nach Fahrzeit, Mindestabstand, Tor mit Halt, entfallende
Wellen, Torwelle, Restweg, Ankunft = Sieg „Durch den Schleier“), Fahrthebel als Bedienelement (R34, R49), Sieg/Niederlage/Checkpoint/
Neubeginn für die Passage (R37, R40), Speicher v5 mit Passage (Fahrzeit, Tor-Zustand, entfallene Wellen; gehärtet), Hinweis-Toasts,
sichtbares Zugsegel, Passage-Kulisse, Hinterhalt neu (Leitentscheidung V4/V5). Tests: Unit `passage.test.ts` (7), Ergänzungen
`ambush`/`voyage`/`m5balance` (Etappe 3), Harness `passage`/`driveRule`, Messung `m5.test.ts` V8–V13; E2E `m5-m3.spec.ts` (T8, T8b,
R29) und `m5-m3-touch.spec.ts` (TT3/TT5 je 640×360, Pixel 7, 844×390). Ergebnisse in 13.5. Abweichungen und Entscheidungen:

1. **Missionsbeginn (R33/R40):** „Mission beginnen“ (Karte, Infofeld „Die Mission beginnt mit dem Ablegen“, Schätzung mit
   `passWindMul`) beginnt Mission 3, schaltet den Hebel frei und schreibt `missionStart` **angelegt an D** (Mission begonnen, noch
   nicht abgelegt); danach Ablegen und Speichern. „Mission neu beginnen“ lädt diesen Stand und **legt sofort wieder ab**. Die Fahrzeit
   der Passage läuft nur, solange die Insel unterwegs ist (ein geladener Stand „angelegt an D“ bringt keine Wellen). Der Debug-Aufruf
   `travelTo('E')` nimmt denselben Weg.
2. **Tor (R37):** Die Insel bremst linear in `gateBrake` 6 s und steht **genau** bei `gateAt` (das Bremsen beginnt bei
   gateAt − v · gateBrake / 2). Läuft beim Erreichen eine Welle, wird sie zu Ende gekämpft; danach entfallen die nicht begonnenen
   (Toast „Die Verfolger fallen zurück – n Wellen entfallen“) und die Torwelle beginnt. Toast „Das Tor – die Insel hält, bis die
   Torwelle vorbei ist“ (vorn in der Schlange), danach „Tor frei – Kurs Stille Bucht“. Niederlage: Die Insel hält an (`halted`).
3. **Wellenzeile:** „Schleierpass · 1040/1800 m · Welle 3 in 0:24“ (Touch ohne Namen), vor dem Tor „… · Tor in 0:12“, danach
   „… · Ankunft in 0:09“; Angriff „Welle 3/6 · 12 Räuber · 1040/1800 m“, Torwelle „Torwelle · 36 Räuber · 1700/1800 m“ (Zahl inkl.
   noch nicht erschienener); Sieg „Schleierpass durchquert“. Zeitlupe (Weiche aufgeklappt): vierte Zeile „Antrieb: 54 % · 6,2 m/s ·
   Tor in 1:52“. Während der Fahrt trägt das Wartungs-Symbol ein kleines Segel (Antrieb = Wartungsverbraucher).
4. **Fahrthebel (R34, R49):** Aktion `driveNext` (C / R3 = `Pad11` / Touch-Knopf `TouchDrive`), drift → cruise → full → drift, Toast
   „Fahrthebel: Volle Fahrt“ 1,2 s, Hebelklang; in allen Modi (Fuß, Turm, Gleiter, Bauansicht, Karte), nicht in Pause, Tafeln und
   Niederlage-Sequenz. Desktop: 28-px-Symbol in der Energieleiste rechts neben der Weiche. Touch: **eckiger** 44-px-Knopf links unter
   dem Pause-Knopf (14/64 px, 8 px zur Weiche, Messingrahmen, Stufe als kleine Beschriftung darunter) – rund wie die Weiche sah er im
   ersten Screenshot wie ein vierter Weichen-Knopf aus. Zustandspunkt bernstein, wenn der Antrieb gedrosselt ist; in Turm/Gleiter
   80 % Deckkraft; Randmarker meiden ihn (`TOUCH_CONTROLS`). Der Hinweis-Toast „Fahrthebel [C]: Treiben spart, Volle Fahrt eilt –
   Wartung vor gibt dem Antrieb Vorrang“ kommt einmal je Sitzung beim ersten Ablegen in die Passage (nicht im Spielstand).
5. **R35:** Antriebs-Bedarf in der Passage jetzt Fahrt **5,0** / Volle Fahrt **15,0** E/s (× 0,8 mit `sail` 1), weil `passWindMul`
   5 und `full.rate` 3 (13.5). `full.rate` gilt für jede Fahrt mit freigeschaltetem Hebel (also erst nach Mission 3 außerhalb der
   Passage), V2/V3 messen „Fahrt“ und sind unverändert.
6. **Hinterhalt (Leitentscheidung):** `ambushSetup(seed, ctx)` wählt die Richtung der Hauptgruppe nach Abwehr-Gewicht
   (`sideDefense`, schwächste Seite, Gleichstand → Heck) und die Härte nach befahrenen Teilstücken; das Relikt kommt weiter aus dem
   Seed. Ohne Kontext (alte Tests) bleibt die Drehung per Los. Spielstand: `side.hpMul` (gekappt auf hpMul … hpMul + 3 · hpPerLeg),
   `dirOffsets` jetzt in 45°-Schritten (Speicher prüft weiter gegen die Liste).
7. **R29-Rest:** E2E-Schritt „Werkbank `held` im Hinterhalt“ (Fortschritt steht, Zeit schnell → normal, Checkpoint) und „läuft nach
   dem Sieg weiter“ (`m5-m3.spec.ts`).
8. **Sichtbares Zugsegel:** Steuerpult an der Herzstein-Wiege (eigene Form: Pult mit schrägem Kartentisch, Messing-Steuerrad seitlich,
   kurzer Mast mit zwei Rahen, `travel.helm`); `sail` 1 = Rahsegel, `sail` 2 = zusätzlich Toppsegel; das Rad pendelt, solange die
   Insel fährt. Kein Collider (Deko im Herzstein-Bereich).
9. **Kulisse (3.4/9.6):** Felsnadeln als **eine** InstancedMesh (36 Desktop / 20 Touch), Spitzen −22 … −36 m, seitlich 90–160 m,
   nur ± 420 m um die Insel gesetzt; zwei Torfelsen bei 1700 m, ± 70 m seitlich, gleiten nach der Torwelle in 4 s um 40 m auseinander;
   alles nur in der Passage sichtbar. Wasserfall an der Stillen Bucht (Wasserband über die Kante zur Heimatinsel hin, Gischt).
   **Nicht umgesetzt:** Wolkenschleier/warmes Licht nach dem Tor (9.6) – nur das Öffnen der Felsen.
10. **Debug-API:** `passageState()` (`{ drive, unlocked, dist, gate, passage, speed, supply, demand, time, skipped, scenery, sails }`),
    `state().mission.passage` = Spielstand-Feld `{ time, lastEnd, skipped }` (statt der Felder aus 14), `state().voyage.trip.passage/
    gate`, `state().voyage.driveActive/driveVisible`, `hudRects().drive`; `travelTo('E')` beginnt die Passage wie die Karte.
11. **Balance:** 13.5 – V4/V5 jetzt erfüllt; V8 (Ankunft), V9 (gegen Treiben/Fahrt), V10 (Ankunft), V13 (Ankunft) mit Begründung
    und Messreihe verfehlt; Vorschlag „Torwelle härter mit der Fahrzeit“ an den Designer.
12. **Beobachtung (bestand vorher):** Bei 640×360 überdeckt die aufgeklappte Weichen-Liste in der Zeitlupe den Anfang eines
    gleichzeitigen Toasts; die neue Antriebs-Zeile verlängert die Liste um eine Zeile.
13. **E2E-Lauf (lokal, ohne CI):** 205 Tests, 203 bestanden; `m5-m3.spec.ts` T8 (Messung R35 hing am Speicherstand der Testinsel,
    jetzt mit vollem Speicher gemessen) danach einzeln bestanden. `m4-qa.spec.ts` QA4-1b überschreitet die 120-s-Grenze knapp
    (≈ 2,0 min) – **bestand schon vor Etappe 3** (auf 02dd8de nachgestellt), unabhängig von der Passage.

## 25. Balance Fahrthebel (Leitentscheidung, Systems-Engineer)

Auftrag: Der Hebel war keine Entscheidung (Treiben am sichersten, Rhythmus nicht besser als Fahrt/Treiben, Runden 6–10 min). Lead-
Entscheidung mit Designer-Freigabe: **„Der Pass schließt sich – die Verfolger holen auf.“** Messung und Ziele in 13.6.

### 25.1 Neue Regel: die Torwache wächst mit der Fahrzeit
- `missions.m3.gateGrow { from 95, every 12, max 6, dir 180, t 10, dist 130, swarmers 0, bombers 1, hpPer 0.04 }`: ab 1:35 Fahrzeit je
  12 s eine **Stufe** (höchstens 6). Je Stufe ein Bomber mehr in einer Verfolger-Gruppe (aus 180°, 10 s nach Beginn der Torwelle) und
  Härte +0,04. Grundbesetzung 18 (`gate`), mit Höchststufe 24 = `combat.maxEnemies` – nie mehr als 24 zugleich, ohne Warteschlange.
- Die Größe steht beim Erreichen des Tors fest (`passage.gateT` = Fahrzeit am Tor, im Spielstand/Checkpoint, gehärtet auf 0 …
  `time`). Eine beim Tor laufende Welle wird zu Ende gekämpft; die Zeit bis dahin zählt mit (wer in eine Welle hineinfährt, zahlt).
- **Sichtbar:** Wellenzeile in Ruhe „Schleierpass · 640/1100 m · Welle 2 in 0:24 · Torwache 19“ (Touch „… · Tor 19“), vor dem Tor
  „… · Tor in 0:12 · Torwache 19“; Zeitlupe-Zeile „Antrieb: 54 % · 6,2 m/s · Tor in 0:52 · Torwache 19 · +1 in 0:08“. Toasts: beim
  Ablegen (einmal je Sitzung, nach dem Hebel-Hinweis) „Die Verfolger holen auf: ab 1:35 wächst die Torwache – wer trödelt, trifft am
  Tor auf mehr“; je Stufe „Die Verfolger holen auf – Torwache wächst auf 19 Räuber“ (erste) bzw. „Torwache wächst: 20 Räuber“; am
  Tor „Torwache: 22 Räuber“. Debug: `passageState().guard { grown, size, gateT }`.
- Logik in `src/systems/mission.ts` (`gateGrowth`, `gateSize`, `gateNextGrowth`, `passageGateWave`, `Mission.def`), vom Spiel und vom
  Harness geteilt; HUD rechnet ohne Allokation (Zahl), die Wellen-Definition wird einmal beim Beginn der Torwelle gebaut.

### 25.2 Rundendauer
- Strecke D–E **1100 m** (vorher 1800), Tor bei **950 m** (Restweg 150 m), Wellen `at` 35/120/160/200/250 s. Die Torwache lauert an
  den Torfelsen: Gruppen der Torwelle starten **130 m** vor der Insel (`WaveGroupDef.dist`, Standard `waves.spawnDistance` 220 m).
- **Nur in der Passage:** Drehen alle Übrigen einer Welle schon ab (alle Bomben abgeworfen), ist die Welle vorbei; sie zählen als
  entkommen (vorher hing jede Welle ≈ 30 s an abfliegenden Bombern bis 260 m). Mission 1/2 unverändert (V1 bitgleich).
- Ergebnis (13.6): Rhythmus 206 s, Fahrt 251 s, Treiben 415 s, `dash` 197 s (V10 knapp verfehlt, Begründung 13.6).

### 25.3 Warum der Rhythmus jetzt gewinnt (Messbefund)
Das Herz nach dem Tor hängt an zwei Größen: **Speicher am Tor** und **Stufe der Torwache**. Treiben kommt voll, aber spät (Stufe 6);
Fahrt kommt voll, fährt aber in Welle 2 hinein (Tor 143 s, Stufe 4); Volle Fahrt kommt am frühesten, aber leer (0 E, 3/10). Der
Rhythmus fährt nur mit Speicher > 60 % voll, hält in Wellen Fahrt, schlüpft vor Welle 2 durchs Tor (104 s, Stufe 1) und hat 240 E.
Die Schwelle ist empfindlich (bei 50 % statt 60 % nur 47 % Herz): **Speicher am Tor entscheidet** – das ist die eigentliche Lehre des
Hebels und im HUD direkt ablesbar.

### 25.4 Review-Befunde (Stand 1d20981), Status
| # | Befund | Status |
|---|---|---|
| R1 | Hinterhalt spawnte mit `ambush.hpMul` statt `side.hpMul` | **behoben** (`stepSide` nutzt `side.hpMul`); Unit-Test auf `maxHp` (Schwärmer und Bomber). V4/V5 bei 0 Teilstücken unverändert; nach 3 Teilstücken aktiv 10/10, 15,3 %, passiv 10/10 geplündert – die Plünder-Grenze ist sehr steil (×1,20 → 5/10, ×1,23 → 9/10). Belassen (spätere Hinterhalte sollen härter sein, aktiv bleibt sicher); **offen an den Designer**: `hpPerLeg` oder V5 für spätere Teilstücke |
| R2 | Plünderung ohne Kampf bei Herz ≤ 20 % | **behoben**: Plünderung nur im Angriff und erst nach einem Treffer auf den Herzstein in dieser Nebenwelle (`combat.heartHits`, zählt auch Treffer, deren Schaden unten begrenzt wird); kein Anheben des Herzsteins. Unit-Test |
| R3 | Treibgut am Haken ging beim Neuladen nach dem Weiterfahren verloren | **behoben**: `wreck.outside()` zählt Teile am Haken mit (Rückfrage greift); `loadEvent` behält bei `done` die gehakten Teile, `restoreEvent` liefert sie beim Laden ab. Unit-Tests (`m5save`, `trader`) |
| R4 | Neues Spiel nach unlesbarem Stand mit Seed 1 | **behoben** (`doLoad`: bei `invalid` außerhalb `?test` neuer Seed) |
| R5 | Hebel-Stufe im Kampf nicht im Checkpoint | **behoben** (`BaseSim.setDrive` trägt sie wie den Vorrang in den Checkpoint ein, Speichern im Kampf); Unit-Test, E2E T8c |
| R6 | Wrack-Materialien nie freigegeben | **behoben** (Deko-Materialien einmal angelegt und wiederverwendet; Insel-Materialien in `hideWreck` freigegeben) |
| R7 | Kernabnahme M3 nur lokal | **behoben**: `m5-m3.spec.ts` T8c (läuft auch auf CI, ≈ 14 s): Torwache wächst sichtbar, Halt am Tor, Torwelle ≤ 24, Hebel im Checkpoint, Welle wiederholen, Sieg, Mission neu beginnen → an D |
| R8 | schwache Testaussagen | **behoben**: Timeout-Test erzwingt `timeout` (Bomber behalten ihre Bomben) und prüft „keine Belohnung“; `m5save` prüft die Nebenwelle vor dem Härten; R1/R2-Regressionen ergänzt |
| R9 | Iterator je Bild in `PassageScenery.update` | **behoben** (Index-Schleife) |

### 25.5 Tests und Laufzeit
- Unit: `passage.test.ts` (+4: Stufen/Größe/Höchstzahl, Rückmeldung + `gateT` + Härte + Speicher, Wellenende beim Abdrehen, R5),
  `ambush.test.ts` (R1, R2, R8), `m5save.test.ts` (R3, R8), `trader.test.ts` (R3), `m5balance.test.ts` (V8 mit Ankunft, V9-Auszug,
  V13 mit gehaltenem Herz).
- E2E: `m5-m3.spec.ts` T8 an die neue Strecke angepasst, T8c neu (CI). `m4-qa.spec.ts` QA4-1b: die Jetpack-Schleife läuft Bild für
  Bild im Browser ohne Zeichnen (`advanceQuiet`, gleiche Spiel-Logik) statt mit zwei Rundreisen je Bild – Messwerte (maxUp, ceiling,
  home) unverändert, Laufzeit ≈ 2 min → ≈ 4 s; die 120-s-Grenze bleibt.
- Läufe nach der letzten Code-Änderung (a27471c): `npm run typecheck` ✓, `npm test` **357/357**, `npm run balance` 11/11 (Werte 13.6),
  volle E2E-Suite lokal ohne `CI` **206/206** (wegen Container-Neustarts in sieben Teilläufen über alle 21 Dateien, gleicher Build,
  ein Vorschau-Server; T8, T8b, T8c, QA4-1b grün).

### 25.6 Abgleich mit dem Original (Ergänzung)
Wie das Vorbild Zeitdruck auf Reisen erzeugt, ist **unbekannt** (die Befunde in `docs/ESSENCE.md` und Abschnitt 15 beschreiben
weder Verfolger noch Fristen während einer Fahrt; in dieser Runde wurde nicht neu recherchiert). „Gegner holen auf, wenn man trödelt“ ist ein allgemeines Genre-Muster (Zeitdruck durch wachsende
Gegnerzahl). Wir übernehmen davon nur die Mechanik und machen sie **lesbar statt verdeckt**: feste Sollzeit, feste Schritte, die Zahl
der Torwache steht in der Wellenzeile, jede Stufe meldet sich mit einem Toast. Keine Namen, Figuren, Orte oder Darstellung aus
bestehenden Spielen; „Torwache“, „Verfolger“, „Schleierpass“ sind eigene Begriffe (Tabelle 15 um eine Zeile ergänzt).


---

## 26. QA-Nachbesserung (Befunde F1–F10 aus `docs/qa/M5.md`, Lead-Entscheidungen; Gameplay-Engineer)

### 26.1 Behebung je Befund
| # | Lead-Entscheidung | Umsetzung | Nachweis |
|---|---|---|---|
| F1 (major) | Herz bleibt nach der Plünderung bis zum Ende der Nebenwelle ≥ `plunderAt`; Bomben in der Luft verpuffen harmlos, Räuber drehen ab | `Mission.checkPlunder`: `CombatSim.fizzle(wave)` löscht Bomben und Bolzen der Räuber (Ereignis `fizzle` → kleiner Rauch-/Funkenhauch, `combatView.fx.fizzle`, kein Knall, kein Schaden), `allLeave`, dazu `holdHeart(wave, plunderAt · HP)`: Untergrenze im Schadens-Pfad, solange Räuber dieser Welle fliegen oder Geschosse von ihnen unterwegs sind (hebt sich in `CombatSim.step` selbst auf). Gleiche Logik im Harness | Unit `m5qafix` (2), E2E QA5-7: Herz nach der Plünderung min **160 HP = 20 %** (vorher 1 HP) |
| F2 | Beute = 40 % des Speichers **bei Angriffsbeginn**; fehlt Energie, ersatzweise **ein** Relikt (Truhe vor Gürtel, die häufigste Art, Gleichstand die billigere = Kristall), sonst entfällt der Rest; Toast nennt genau, was weg ist, nie „0 E“ | `Mission.plunderBase` (Speicher beim Start des Angriffs; Neuladen beginnt ab der Vorwarnung neu → kein Ausnutzen), `BaseSim.plunderLoot(want, restMin)` + `commonestRelic`, `travel.ambush.plunderRestMin` 1 E; Ereignis `sideEnd.plunderRelic`; Toast `plunderText`: „Die Räuber plündern 32 E und 1 Kristall-Windrad“ / „… 56 E und drehen ab“ / „… 1 Glut-Schildpylon und drehen ab“ / „Die Räuber finden nichts und drehen ab“ | Unit `m5qafix` (4), `ambush` R30 angepasst; E2E QA5-8 („plündern 1 E und 1 Kristall-Windrad“) |
| F3 | Ankunftsschätzung mit der Geschwindigkeit der gewählten Stufe (Rampe), nie 0 als Divisor | `Voyage.etaTo(m, dock)`: Zielgeschwindigkeit der Stufe bei jetziger Versorgung, Anfahr-Rampe aus dem Stand (am Tor/beigedreht ramp 0), Ablegen-Rest, „Ankunft“ + Anlegen; mindestens `drive.etaMinSpeed` 1 m/s | Unit (alle drei Stufen aus dem Stand am Tor, Abweichung < 15 %); E2E QA5-11: **„Ankunft in 0:49“, real 48,5 s** (vorher 2:30 bei 48 s) |
| F4 | Touch „Wache 18“ statt „Tor 18“ | Touch-Wellenzeile „… · Wache 18“, Zeitlupe „… · Tor in 1:55 · Wache 19“ | E2E QA5-T3 (3 Größen), TT3 |
| F5 | Antriebs-Zeile in der Zeitlupe in allen Stufen inkl. Treiben | Zeile, solange eine Fahrt läuft; ohne Bedarf (Treiben, beigedreht) steht die Stufe statt der Versorgung: „Antrieb: Treiben · 4,0 m/s · Tor in 3:54 · Torwache 18 · wächst in 1:23“ | E2E QA5-10b |
| F6 | Aufgeklappte Weiche verdeckt die Wellenzeile nicht | Desktop: Liste 34 px unter der Weiche (unter Wellenzeile und Zeit-Hinweis), Touch unverändert (Liste liegt dort links unter der Weiche) | E2E QA5-10c (Desktop: Liste ab y 80, Wellenzeile y 50–66; sichtbarer Text frei von Liste und Medaillon), QA5-T3 (640×360, 863×360, 844×390: Text der Wellenzeile frei von Liste und Medaillon) |
| F7 | Vor dem Wachsen „Wache wächst in m:ss“ (Desktop ausgeschrieben, Touch kurz), danach „+1 in …“ | Desktop Wellenzeile und Zeitlupe „Torwache 18 · wächst in 1:23“, danach „Torwache 19“ bzw. Zeitlupe „Torwache 19 · +1 in 0:12“. Touch: Zeitlupe „Wache wächst in 1:23“, danach „Wache 19“; die Touch-Wellenzeile bleibt bei „Wache 18“ – mit Frist lief ihr Text bei 640 px unter das Herz-Medaillon (Bildschirmfoto der ersten Fassung) | E2E QA5-10c, QA5-T3 |
| F8 | Händler-Zeile verkauft, solange Platz ist; Auszahlung bis zur Grenze, Zeile nennt den Betrag; bei 0 Platz grau „Speicher voll“; kein Ausnutzen über Neuladen | `sellPay(price, stored, capacity)` (ganze E bis zur Grenze) in Zeile und Handel; „verkaufen → +10 E (Speicher fast voll)“; der Verkauf zählt wie jeder in `sold` (gespeichert) | Unit `m5qafix`, `trader` R25 angepasst |
| F9 | D–E nach dem Sieg ohne „Mission 3“ | Gegend `passageDone` („Passage: befahren · ruhige Fahrt“), gilt nach dem Sieg in der Mission des Teilstücks | E2E QA5-9 (Karte an D, E gewählt) |
| F10 | „Leb wohl“ grau mit Grund, solange die Figur auf dem Floß steht | `TraderCtx.leaveBlock` = Grund aus `continueReason()` („Erst auf die eigene Insel zurück“), Zeilen-Signatur enthält ihn | Unit `m5qafix`, E2E QA5-6 |

### 26.2 Zusatz: Welle 5 entfällt
**Messung** (Harness neu: `passage.waveTimes` = Fahrzeit bei Vorwarnung und Ende je Welle; Seeds 1–10, M3-Insel wie 13.6):
`fixed:drift` W1 20–51 s · W2 105–143 s · W3 153–212 s · **W4 222–294 s · Tor 294 s** (10/10 gleich ± 1 s); `fixed:cruise` W1, W2, Tor 143 s;
`rhythm` nur W1, Tor 104 s. Welle 4 läuft bei „Treiben“ bis zur Ankunft am Tor; die Vorwarnung von Welle 5 käme frühestens bei
W4-Ende + `minGap` = 304 s – nach dem Tor. Eine frühere `at` hilft nicht (W5 bei 250/230/220 s und W4 bei 190 s gemessen: jeweils
4 Wellen, identische Werte), weil die Wellen bei Treiben schon lückenlos aufeinander folgen (`minGap`). Welle 5 erreichbar zu machen
hieße, die Passage für Treiben zu verlängern (Ankunft > 420 s, gegen 13.6) oder die Wellen zu verkürzen (gegen V8–V12).
**Entscheidung:** Welle 5 entfällt (Mission 3 = 4 Wellen + Tor, Torwelle ist jetzt Welle 5/5); ihr Relikt **Glut-Schildpylon** kommt
mit **Welle 4**, der letzten regelmäßig erreichten Welle (+30 E bleiben). Nicht auf den Torsieg: dann bekäme ihn jede Spielweise und
„wer langsam fährt, erbeutet mehr“ (9.1) verlöre sein zweites Relikt; Treiben hat ohnehin das schwächste Herz nach dem Tor.
Spieler, die mit bemanntem Turm schneller räumen, erreichten Welle 5 bisher gelegentlich (E2E T8b mit sofortigem Abschuss) – sie
bekommen den Pylon jetzt eine Welle früher.

### 26.3 Messwerte danach (`npm run balance`, Seeds 1–10)
| # | Ergebnis | Ziel |
|---|---|---|
| V1 | `m31`, `m4`, `sweep`: 168 Messzeilen **zeichengleich** zu 5999130 (sortiert, Worktree) | bitgleich ✓ |
| V4 | aktiv Sieg 10/10, Herzverlust Ø 12,4 %, Dauer Ø 69,8 s, Speicher-Ende min 56,7 % (unverändert) | ✓ |
| V5 | passiv Plünderung **5/10**, Herz min 20,0 %; Beute jetzt je Plünderung 4–40 E **+ 1 Relikt** (Kristall-Geschützturm aus dem Gürtel; vorher 0–2 E) | 2–6/10 ✓ |
| V4/V5 nach 3 Teilstücken | aktiv 10/10, 0 geplündert, 15,3 %; passiv 10/10 geplündert (Info, unverändert) | ✓ |
| V8 | `rhythm` 10/10, Herz nach Tor 71,5 %, Ankunft 206 s, Tor 104 s | ✓ |
| V9 (Lead) | Treiben 30,7 % (−40,8 Pp), Fahrt 45,4 % (−26,1 Pp), Volle Fahrt 2,9 % (−68,6 Pp, 3/10) | ≥ 10 Pp gegen jede feste Stufe ✓ |
| V10 | `dash` 3/10, Ankunft 197 s (Lead: ≤ 200 s gilt) | ✓ |
| V11 | Treiben 10/10, Beute 238 E = 3,7 × `dash`, Ankunft 415 s; Relikte/Kniffe 4 (vorher 3: der Glut-Schildpylon kommt jetzt an) | ✓ |
| V12 | passiv verloren 10/10 (jetzt in Welle 5 = Torwelle) | ✓ |
| V13 | (a) 10/10 enden (Niederlage in der Torwelle), (b) Herz gehalten: Ankunft 10/10, Ø 223 s | ✓ |
| V15 | E2E T8b: Tick in der letzten Welle vor dem Tor (W4, 10 Räuber, 4 m/s) 0,55–0,68 ms; Torwelle (T8) 0,45 ms | ≤ 1,5 ms ✓ |

Alle Herz-/Zeitwerte V8–V13 sind gegenüber 13.6 **unverändert** (Welle 5 wurde nie erreicht; die Torwelle heißt nur Welle 5 statt 6).

### 26.4 Tests
- Unit neu: `tests/unit/m5qafix.test.ts` (11: F1 ×2, F2 ×4, F3 ×2, F8, F10, Wellenplan); angepasst `ambush` R30 (Bezug Angriffsbeginn),
  `trader` R25 (grau erst ohne Platz).
- E2E: `test.fail` von QA5-7 (F1), QA5-8 (F2), QA5-10b (F5), QA5-10c (F6), QA5-11 (F3), QA5-T3 (F4) entfernt; QA5-T3 läuft jetzt auf
  drei Touch-Größen und prüft den **sichtbaren Text** der Wellenzeile gegen Liste und Medaillon (Range-Box), QA5-10c ebenso auf
  Desktop; QA5-6 prüft „Leb wohl“ grau (F10), QA5-9 die Karte nach dem Sieg (F9), QA5-8 den Toast-Wortlaut (F2). `m5-m3` T8/T8b und
  TT3 an vier Wellen bzw. „Wache“ angepasst.

### 26.5 Läufe nach der letzten Code-Änderung
`npm run typecheck` ✓ · `npm test` **368/368** (26 Dateien) · `npm run balance` **11/11** (Werte 26.3; V1 zeichengleich) · volle E2E-Suite
lokal ohne `CI` in **einem** Lauf mit Playwrights eigenem `webServer` (Build + Vorschau, danach beendet): **228/228 bestanden**
(32,5 min, 4 Worker), keine `test.fail`-Markierungen mehr in den M5-QA-Specs.
