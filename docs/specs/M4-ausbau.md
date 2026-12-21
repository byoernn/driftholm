# M4 – Ausbau: Fortschritt, den man sich verdient

**Ziel:** Die Insel und ihr Baumeister **wachsen mit dem Spiel**. Was der Spieler in Kämpfen und beim Erkunden verdient, baut er
an seiner Insel ein: mehr Gürtelplätze und höhere Stapel, ein Lagerhaus für Relikte, mehr Zeitlupe, stärkere Erzeuger und ein
neues Abwehrgebäude gegen Schwärme und Bomben. Dafür kommt **genau ein neues System** dazu: **Kniffe** (gelernt) werden an der
**Werkbank** am Herzstein mit **Energie** ausgebaut. Alles andere nutzt vorhandene Bausteine (Relikte, Sockel, Energie-Kreise,
Wellen-Belohnungen). Eine zweite Mission gibt dem Fortschritt Raum, sich zu zeigen.

**Auftrag des Product Owners (verbindlich):**
- Der Gürtel stapelt bis zu einem Limit; **Gürtel-Erweiterungen** (mehr Plätze, höheres Stapellimit) und ein **Lagergebäude**
  muss man sich im Spiel erarbeiten.
- **Zeitlupe** bleibt begrenzt und strategisch; ihre **Reserve ist ausbaubar** (bisher fest +2 s nach Welle 3).
- Der Gürtel muss mit **8 Plätzen bei 640 px Breite** (und 844×390, Pixel 7 quer) passen, ohne HUD zu überdecken.
- Neue Gebäude ordnen sich den Energie-Kreisen aus M3.1 zu.

Baut auf M2 (5.2 Gürtel, 6.6 Zeitreserve), M3 (4 Wellen, 5 Türme, 10 Speicher) und M3.1 (Kreise, Vorrang, Wartung) auf. Alle Werte
sind Vorschläge für `src/config/tuning.ts` (neue Blöcke `progress`, `vault`, `combat.hail`, `missions`; Ergänzungen in
`build.buildings`, `belt`, `time.reserve`, `waves`, `save`). Einheiten wie M2: Energie **E**, Zeiten s, Winkel Grad,
Polarwinkel `atan2(z, x)`. Zeiten in **Simulationszeit**, sofern nicht „Echtzeit“ steht.

---

## 1. Umfang

### 1.1 Drin
1. **Kniffe und Werkbank** (Kapitel 2): Kniffe lernt man durch Wellen-Belohnungen und zwei versteckte Funde; an der Werkbank im
   Herzstein-Menü baut man sie mit Energie und Zeit aus (Kreis **Wartung**, nur in Ruhe). Ein Auftrag zugleich.
2. **Gürtel-Ausbau** (3): bis **8 Plätze** (Kniff „Gürtelöse“, 3 Stufen) und Stapellimit **3 → 5 → 9** (Kniff „Fassung“, 2 Stufen);
   gesperrte Plätze sind von Anfang an sichtbar.
3. **Touch-Layout für 8 Plätze** (3.4): feste Regel „einreihig, wenn es passt, sonst 2 × 4“, auf einem Gerät nie wechselnd.
4. **Truhenhaus** (4): neues Gebäude (Sockel), Lager mit 8 Fächern; nimmt Überlauf auf, Bau direkt aus der Truhe.
5. **Hagelturm** (5): neues Abwehrgebäude (Kreis **Abwehr**), Splittersalven gegen Schwärmer-Gruppen und **fallende Bomben**.
6. **Zeitreserve-Ausbau** (6): Kapazität 6 → 8 → 10 s, Aufladen 0,2 → 0,3 s/s; die feste Welle-3-Belohnung wird zum Kniff.
7. **Erzeuger-Ausbau** (7): Windräder +25 %, Generatoren +0,6 E/s und +50 Kapazität – Antwort auf den Energiedruck aus M3.1.
8. **Mission 2 „Sturmkante“** (8): 6 Wellen, schwerer, mit Kniff- und Relikt-Belohnungen; Missionsfolge und Missions-Startstand.
9. Speicherstand **Version 4**, Debug-API, Harness-Erweiterungen, E2E inkl. Touch.

### 1.2 Bewusst nicht drin (verschoben nach M5) – mit Begründung
| Kandidat | Warum nicht jetzt |
|---|---|
| **Hangar** (zweiter Gleiter, Gleiter-Ausbauten) | Ein zweiter Gleiter braucht Wechsel-Logik oder Gleiter-KI, Gleiter-Ausbauten berühren das frisch nachjustierte Flug- und Bolzen-Balancing (M3 17). Thema „Ausbau der Insel“ bleibt so fokussiert; der Gleiter funktioniert heute ohne Lücke. |
| **Verwundbarkeit der Figur, Handwaffe** | Gehört zur Entermannschaft (Gegner, die landen und zu Fuß kämpfen). Ohne sie gäbe es nichts, was die Figur sinnvoll trifft – nur Schaden ohne Spielentscheidung. Ein eigenes Kampf-Paket „M5 Entern“ mit HP, Tod/Respawn-Regeln und Handwaffe ist sauberer. |
| **Sockel-Erweiterung** (9./10. Sockel) | Würde die Sockel-Knappheit, die Truhenhaus und Hagelturm gerade zu einer Entscheidung macht, im selben Schritt wieder auflösen. Zuerst messen, wie knapp 8 Sockel mit 6 Gebäudetypen werden. |
| Turm-/Kuppel-Kniffe (Kühlrippen, Feinnaht …) | Kampfwerte sind nach M3.1 frisch gemessen; erst Erzeuger und Hagelturm einschwingen lassen. Das Kniff-System nimmt sie später ohne Umbau auf (nur Daten). |
| Reisen/Leitstand, Tastenbelegungs-Menü | Kein Teil dieses Auftrags. Vorschlag: eigenes Paket **„M4.1 Menüs & Tastenbelegung“** (GDD-Versprechen, M3.1 4.6 verweist darauf), Reisen in M5. |

---

## 2. Kniffe und Werkbank (`TUNING.progress`)

### 2.1 Idee in einem Satz
**Verdienen** (Welle oder Fund) → **Kniff gelernt** → an der **Werkbank** mit **Energie** ausbauen, wann man will.
Die Entscheidung liegt beim Ausbauen: Energie für den Kniff, für einen Bau oder für die Herz-Reparatur?

Warum so: Säule 3 der GDD („eine einzige Ressource“) bleibt wahr – es gibt keine Währung, keine Forschungspunkte, kein zweites
Inventar. Kniffe sind **Wissen**, kein Gegenstand: sie belegen keinen Gürtelplatz und können nicht verloren gehen.

### 2.2 Die Kniffe
Ein Kniff hat **Stufen**. Jedes „Lernen“ gibt **eine** ausbaubare Stufe (`learned[id] += 1`, höchstens `levels`); jeder Ausbau
setzt `done[id] += 1` (höchstens `learned[id]`). Gleichartige Funde sind dadurch reihenfolge-unabhängig (wer die dritte Gürtelöse
zuerst findet, baut einfach die nächste Stufe).

| ID | Name (Stufen) | Stufen | Kosten je Stufe | Dauer je Stufe | Wirkung je fertiger Stufe |
|---|---|---|---|---|---|
| `beltSlot` | Gürtelöse | 3 | 20 / 35 / 50 E | 8 / 10 / 12 s | +1 Gürtelplatz (5 → 8) |
| `stack` | Fassung (Toast/Zeile „Fassung 1/2“, „Fassung 2/2“; 11.3.4 F7a) | 2 | 30 / 60 E | 10 / 14 s | Stapellimit nächste Stufe aus `belt.stackSteps` (3 → 5 → 9) |
| `reserve` | Uhrfeder | 2 | 15 / 30 E | 6 / 8 s | Zeitreserve-Kapazität +2 s (6 → 8 → 10) |
| `regen` | Schnelles Aufziehen | 1 | 40 E | 10 s | Aufladen +0,1 s/s (0,2 → 0,3) |
| `windmill` | Zweiter Flügelkranz | 1 | 60 E | 12 s | alle Windräder: Erzeugung × 1,25 |
| `generator` | Druckkessel | 1 | 60 E | 12 s | alle Generatoren: +0,6 E/s, +50 Kapazität |

**Abgeleitete Werte (einzige Quelle der Wahrheit):** `belt.slots = slotsStart + done.beltSlot`, `belt.stackLimit =
stackSteps[done.stack]`, `reserve.max = 6 + 2 · done.reserve`, `reserve.regen = 0,2 + 0,1 · done.regen`, Windrad-Faktor
`1 + 0,25 · done.windmill`, Generator `+0,6 · done.generator` E/s und `+50 · done.generator` Kapazität. Die bisherigen
Laufzeitwerte (M2 5.2, 6.6) werden **daraus berechnet**, nicht mehr frei gespeichert.

### 2.3 Woher Kniffe kommen (Fortschrittsstruktur)

| Quelle | Kniff | Wann |
|---|---|---|
| Mission 1, Welle 1 | `beltSlot` | früh: das erste Gefühl „ich wachse“ |
| Mission 1, Welle 3 | `reserve` | ersetzt die bisherige feste Belohnung „+2 s“ |
| Mission 1, Welle 4 | `stack` | zusammen mit dem Kristall-Turm-Relikt |
| Fund **K1** (Heimatinsel, Felsnase unter dem Rand) | `beltSlot` | jederzeit, Erkundung |
| Fund **K2** (Mooszahn, hinter dem Moosfels) | `regen` | jederzeit, Erkundung |
| Mission 2, Welle 2 | `windmill` | wenn der Energiedruck mit dem Hagelturm steigt |
| Mission 2, Welle 3 | `beltSlot` | |
| Mission 2, Welle 4 | `reserve` | |
| Mission 2, Welle 5 | `generator` | vor der Schlusswelle |
| Mission 2, Welle 6 | `stack` | Sieg |

Summe = 10 Stufen = alle Kniffe einmal voll (3 + 2 + 2 + 1 + 1 + 1). Relikte (neue Gebäude) bleiben Relikte (4, 5, 8).
**Wellen-Kniffe werden beim Wellenende sofort gelernt** (kein Laufweg): Toast „Kniff gelernt: Gürtelöse – an der Werkbank
ausbauen“ (3,5 s Echtzeit, Warteschlange wie M3.1 6.4.2 Punkt 4, hinter „Welle n überstanden“). **Fund-Kniffe** sind
**Kniff-Rollen** in der Welt (2.5).

### 2.4 Werkbank (am Herzstein)
- **Ort:** keine eigene Baute, kein Sockel – die Werkbank ist eine Zeile im **Gebäudemenü des Herzsteins** (M3 2). Begründung:
  Meta-Fortschritt soll keinen der knappen Sockel kosten, und der Herzstein ist für jeden in der Inselmitte erreichbar.
  Herzstein-Menü neu: `['repair', 'workbench', 'mission', 'close']` (`mission` nur in `won`, Kapitel 8.3).
- **Werkbank-Tafel:** Holztafel wie das Gebäudemenü (gleiche Form, Position, Bedienung, M2 5.5). Infokopf „Werkbank · ausgebaut
  4/10 Stufen“. Eine **Zeile je Kniff mit `learned > done`**: Name + Stufe („Gürtelöse 2/3“), Wirkung („+1 Gürtelplatz“), Kosten
  und Dauer („35 E · 10 s“). Läuft ein Auftrag, steht seine Zeile oben: „Gürtelöse 2/3 – 64 % · Abbrechen“. Darunter „Schließen“.
  Höchstens 6 Kniff-Zeilen sichtbar, sonst Zeile „Weitere (n) …“ blättert. Ohne lernbare Kniffe: Text „Nichts zu bauen – Kniffe
  gibt es für überstandene Wellen und in versteckten Winkeln“.
- **Ausbau starten** (`confirm` auf einer Zeile): Auftrag beginnt sofort; die Tafel schließt (`workbench.closeOnStart`).
- **Energie:** wie ein Bau (M2 3.3 Schritt 4): Wunsch `cost / time` je Schritt, Kreis **Wartung** (M3.1 2), ausdrücklicher Auftrag.
  Bei leerem Speicher läuft er mit dem Wartungsanteil der Einnahme weiter – **nie Sackgasse**. „Energie sperrt nie“ (M2 5.3):
  Starten geht immer, auch bei 0 E.
- **Ein Auftrag zugleich** (`progress.jobsAtOnce` 1): andere Zeilen ausgegraut „Werkbank belegt“.
- **Im Kampf ruht die Werkbank:** In `warning`/`attack` ist die Zeile `workbench` ausgegraut („Werkbank ruht im Kampf“). Ein
  laufender Auftrag wird beim Beginn der Vorwarnung **`held`** (Sanduhr-Zähler der Weiche +1, M3.1 4.7), zieht 0 E und läuft in
  der nächsten Ruhe **ohne Eingabe** weiter – auch bei Vorrang „Wartung“. Begründung: Die Kampf-Energie aus M3.1 ist fein
  gemessen; Fortschritt gehört in die Ruhe.
- **Abbrechen:** 50 % der gezogenen Energie zurück (`cancelRefund`, wie Bauabbruch M2 5.6), der Kniff bleibt gelernt.
- **Fertig:** Glocke (M2 8.2), Toast „Ausbau fertig: Gürtelöse – 6 Plätze“, die neue Wirkung gilt sofort (neuer Gürtelplatz
  pulsiert, Windräder bekommen den zweiten Kranz usw.).
- **Sichtbar in der Welt:** Während eines Auftrags steht neben der Herzstein-Wiege ein kleiner Werkbock mit Schraubstock und
  Pergament; Feilen/Hammer-Takt wie eine Baustelle (räumlich, 30 m); Fortschrittsring über dem Herzstein (bis 40 m).
- **Hinweis:** Gibt es in Ruhe einen lernbaren Kniff und keinen Auftrag, trägt das Herz-Medaillon unten links einen kleinen
  Messing-Hammer (der Schraubenschlüssel der Herz-Erinnerung bleibt unten rechts, M3.1 3.2). Einmal je Ruhephase Toast
  „Werkbank: 2 Kniffe bereit“ (nicht in der ersten Ruhe nach dem Lernen, dort kam schon „Kniff gelernt“).

### 2.5 Kniff-Funde in der Welt (`progress.finds`)
| ID | Ort | Kniff | Gedanke |
|---|---|---|---|
| **K1** | Heimatinsel, **Felsnase in einer Felskerbe unter dem Rand** bei **170°** (Neufassung 11.3.4): senkrechte Felswand, Außenfläche am weitesten Randpunkt, Krone 0,3 m unter Randhöhe; Scheibe r = 3,2 m steckt 0,7 m in der Wand (begehbar ≈ 5,7 m nach außen), Oberseite **6 m unter Randhöhe**; der Felskegel ragt dort (± 14°) nicht über den Rand | `beltSlot` | Wer über die Kante springt, entdeckt sie; Rückweg mit Jetpack (Gipfel +15 m) bequem. Bewusst *unter* der Insel – das Zuhause hat noch Geheimnisse. |
| **K2** | Mooszahn, r = 9 m / **300°**, im Schatten eines großen Moosfelsens (Deko-`avoid` r = 2 m) | `regen` | Belohnt, wer die Nachbarinsel ganz absucht, nicht nur die Lichtsäulen. |

- **Aussehen:** Pergamentrolle mit zwei Messingkappen und rotbrauner Kordel, schwebt 0,6 m über Grund, wippt ± 0,1 m, **keine
  Lichtsäule**, nur ein warmes Glimmen und ab 12 m ein leises Klingeln (zwei hohe Holzklangstäbe alle 3 s) – gefunden wird mit
  Augen und Ohren.
- **Aufsammeln** wie Relikte (≤ 1,2 m horizontal, ≤ 2,0 m vertikal), **immer** möglich (kein Gürtel nötig). Klang: Papierrascheln
  + kleine Glocke; Toast „Kniff gefunden: Gürtelöse“. Gesammelt in `progress.found` (gespeichert).
- Absturz an K1 vorbei → Respawn wie M1. K1 liegt außerhalb der Bauansicht-Grenze (`edge + islandMargin`) – Bauen dort geht
  nicht, Hinweis wie M2 („Nur auf deiner Insel“).

---

## 3. Gürtel-Ausbau (`TUNING.belt`)

### 3.1 Regeln (Ergänzung zu M2 5.2)
- Platzzahl 5…8 und Stapellimit 3/5/9 kommen aus den Kniffen (2.2). Ein neuer Platz hängt **rechts** an; nichts rutscht
  (Muskelgedächtnis 1–8). Ein höheres Stapellimit gilt sofort für alle Plätze **und** die Truhe (4).
- **Gesperrte Plätze sind sichtbar** (`belt.showLocked`): Die Leiste zeigt **immer 8 Felder**; gesperrte als leere Lederöse mit
  kleinem Schloss, Deckkraft 0,45 (`lockedOpacity`). So ändert sich das Layout beim Freischalten nicht, und der Spieler sieht,
  was es noch zu verdienen gibt.
- Gesperrten Platz wählen (Taste 6–8, Tippen): dumpfes Doppelklopfen, Hinweis „Platz 7 gesperrt – Kniff ‚Gürtelöse‘ an der
  Werkbank“ (höchstens alle 3 s Echtzeit), keine Bauansicht. Gamepad ←/→ überspringt gesperrte Plätze.
- Anzeige der Stapel wie heute „2/5“ (Limit klein dahinter), volle Stapel bernstein (`.n.full`).

### 3.2 Steuerung Gürtel

| Aktion | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Platz 1–8 wählen / Bauansicht öffnen | **1–8** (Aktionen `beltSlot1…8` gibt es schon) | Steuerkreuz ← / → (nur freie Plätze), X öffnet | Tippen auf Platz |
| Gesperrter Platz | Taste → Hinweis | wird übersprungen | Tippen → Hinweis |

### 3.3 Desktop/Gamepad-Layout
Unten Mitte, **einreihig 8 × 60 px**, Abstand 6 px: 8 · 60 + 7 · 6 + 2 · 12 = **546 px** – passt ab 640 px Breite. Bei
Fensterhöhe ≤ 520 px wie heute auf 0,8 skaliert (437 px). Infofeld der Bauansicht, Toast und Gamepad-Hinweis bleiben darüber.
Gleiter-HUD (unten links) überdeckt nichts, weil der Gürtel im Gleiter ausgeblendet ist.

### 3.4 Touch-Layout (verbindliche Lösung)

**Ist-Stand (640×360, gemessen an `style.css`):** Pause x 14–58 · Zeitschalter x 66–202, y 12–60 · Weiche x 66–198, y 64–104
(aufgeklappt in Zeitlupe bis ≈ x 216, y ≈ 150) · Energieleiste mit Wellenzeile Mitte, y 8–42, Herz-Medaillon rechts daneben
(≈ x 428–468, y 8–48) · Trefferbox oben rechts (y 14–32) · Kontextknopf rechts, y 58–106, Breite je nach Text · „⚙“ y 114–162 ·
Gürtel heute 5 × 40 px ab y 50 (x ≈ 208–432). **Ein 8er-Gürtel einreihig (≈ 351 px, x ≈ 144–495) würde bei 640 px die Weiche
und den Kontextknopf überdecken.**

**Regel „ein- oder zweireihig, je Gerät fest“:**
1. Freies Band oben: links rechts der Weiche (`prio.right + sideMarginPx`), rechts links der **Kontextknopf-Reserve**
   (`viewport − 18 px − ctxReservePx − sideMarginPx`). `ctxReservePx` = 160 px ist zugleich die **Höchstbreite des
   Kontextknopfs** (längere Texte werden mit „…“ gekürzt – heute längster „Turm besetzen“ ≈ 150 px).
2. Breite einreihig `W1 = 8 · s + 7 · g + 2 · p` mit `s` = 40 px (Tippziel ≥ 40, M3 17), `g` = 3 px, `p` = 5 px → **351 px**.
3. Passt `W1` ins freie Band → **einreihig**, sonst **zwei Reihen à 4** (Reihe 1 = Plätze 1–4, Reihe 2 = 5–8):
   `W2 = 4 · 40 + 3 · 3 + 10 = 179 px`, Höhe `2 · 40 + 3 + 4 = 87 px`. Waagerecht auf Bildmitte, oben an `y = 50 px`
   (+ `safe-area-inset-top`) wie heute.
4. Die Entscheidung fällt beim Layout (Start, Größenänderung, Drehung), **nie** durch Freischalten – gesperrte Felder halten die
   Plätze (3.1).

| Gerät (CSS-px) | freies Band | Ergebnis | Gürtel-Rechteck (x, y) | nächster Nachbar |
|---|---|---|---|---|
| **640×360** | 210 … 450 = 240 px < 351 | **2 × 4** | 230–410, 50–137 | Weiche (aufgeklappt) 14 px links; Medaillon ≥ 18 px rechts |
| **844×390** | 210 … 654 = 444 px ≥ 351 | **einreihig** | 246–597, 50–94 | Kontextknopf ≥ 69 px rechts |
| **Pixel 7 quer** (Playwright-Profil, 863×360) | 210 … 673 = 463 px | **einreihig** | 256–607, 50–94 | dito |

**Folgeregeln, damit nichts kollidiert:**
- **Toast** (Touch, zu Fuß) sitzt bei `top = max(124 px, Gürtel-Unterkante + 6 px)` → 143 px bei 640×360, 124 px sonst.
- **Gebäudemenü und Werkbank-Tafel:** Solange eine Tafel offen ist, ist der Gürtel ausgeblendet (dort braucht man ihn nicht);
  die Tafel bleibt an ihrem M2-Platz (rechtsbündig ab y = 126 px, unter ✕ und Kontextknopf).
- **Turm und Gleiter:** Gürtel ausgeblendet (wie M3 17). ~~Im Angriff Deckkraft 0,75~~ – ersetzt durch die Kampf-Regel unten (11.3.3 L1).
- **Nachbesserung L1 (Lead-Playtest, verbindlich):** Auf Touch zeigt der zweireihige Gürtel (640×360) **eingeklappt nur eine Reihe**
  – die Reihe des gewählten Platzes (Plätze 1–4 bzw. 5–8) – und rechts daneben eine **Lasche „+4“** (`belt.fold.tabPx` 40 × 44 px,
  Abstand `gapPx`). Antippen klappt die andere Reihe für `fold.expandTime` 4 s (Echtzeit) auf (Lasche „▴“, erneutes Antippen klappt
  zu); jede Berührung des Gürtels verlängert. In **Vorwarnung und Angriff** ist der Touch-Gürtel (alle Größen) **kompakt**: sichtbarer
  Ring `combatSlotPx` 32 px in unverändert 40-px-Tippfeldern (Innenabstand), ohne Lederband, Deckkraft `combatOpacityTouch` 0,55,
  nach Berührung `touchFullTime` 2 s voll. Das Layout (Feld-Rechtecke der sichtbaren Plätze) ändert sich dadurch nicht; der Toast
  bleibt unter der aufgeklappten Höhe (143 px bei 640×360), damit er nie verdeckt wird.
- **Richtungsmarker** halten 56 px Abstand zu allen Bedienelementen – der Gürtel zählt dazu (M3 8.1).
- **Touch-Bauansicht:** Gürtel **immer einreihig** unten Mitte (dort ist Platz: zwischen „Ablegen“ x ≤ 92 und „Bauen ✓“ x ≥ 534
  liegen bei 640 px 442 px). Mit Truhenhaus kommt links an der Leiste der **Reiter „Truhe“** (40 × 40 px, 3 px Abstand) dazu:
  Breite 351 + 43 = 394 px → x 123–517 bei 640 px, Abstände ≥ 17 px. Das Infofeld bleibt oben (M3 17); die Kamera passt sich über
  `fitViewPx` an (Ziel ≤ 50 m wie B13).
- Alle Maße als CSS-Variablen aus `tuning.ts` (`--slot-touch`, `--belt-gap`, `--belt-pad`, `--ctx-max`), das Umschalten über eine
  Klasse `belt-2row` am `#belt` (gesetzt von `hud.ts` nach der Rechnung oben, nicht per Media-Query – die Weiche ist dynamisch).

---

## 4. Truhenhaus – Lager für Relikte (`TUNING.build.buildings.vault`, `TUNING.vault`)

### 4.1 Werte
| Größe | Wert |
|---|---|
| Baukosten / Bauzeit / HP | **30 E** / **8 s** / **180** |
| Sockel | alle; **höchstens 1 Truhenhaus** je Insel (`maxCount` 1) |
| Energie | **verbraucht nichts** (kein Kreis); Bau und Reparatur laufen wie jedes Gebäude im Kreis Wartung |
| Fassung | **8 Fächer**, je eine Relikt-Art, Stapel bis zum **aktuellen Stapellimit** des Gürtels (3/5/9) |
| Kollision | Zylinder r = 1,3 m, h = 3,0 m |
| Glut-Variante | HP × 1,5 (270), sonst gleich (in M4 nicht erhältlich, nur Daten) |

Herkunft: **Kristall-Truhenhaus-Relikt** als Belohnung für den **Sieg in Mission 1** (8.1).
**Aussehen:** Bohlenhaus mit Satteldach aus Segeltuch, vorn eine große beschlagene Truhe mit Messingschloss, seitlich ein
Flaschenzug mit Korb. Fächer-Füllstand sichtbar als kleine Relikt-Glimmer in einem Gitterfenster (Kristall blau, Glut orange).

### 4.2 Verhalten
- **Überlauf statt Liegenlassen:** Passt ein Relikt nicht in den Gürtel (M2 4.3) und gibt es ein **fertiges** Truhenhaus mit
  passendem Fach, wird es trotzdem aufgesammelt und fliegt als Funke zur Truhe (`vault.flightTime` 2,0 s, auch von Mooszahn).
  Toast „Gürtel voll – Relikt zur Truhe“. Gleiches gilt für Kristall-Rückkehr und Abriss-Rückgabe (M2 2.2): Reihenfolge
  **Gürtel → Truhe → abgelegt am Sockel**. Wellen-Belohnungen bleiben abgelegte Relikte am Herzstein (man soll sie sehen).
- **Bau aus der Truhe:** In der Bauansicht schaltet `viewStoreToggle` die Leiste zwischen **Gürtel** und **Truhe** (gleiche
  8 Positionen, Fächer statt Plätze). Wählen, Sockel, Bestätigen wie M2 5.3; verbraucht wird aus der gezeigten Leiste.
- **Ein- und Auslagern:** `drop` in der Bauansicht bedeutet mit Truhenhaus: in der Gürtel-Leiste **„Einlagern“** (1 Relikt
  Gürtel → Truhe), in der Truhen-Leiste **„Auslagern“** (Truhe → Gürtel). Passt es nicht: Doppelklopfen + Grund („Truhe voll“,
  „Gürtel voll“). Ist die Truhe voll, legt „Einlagern“ wie bisher auf den Boden ab (M2 5.2). Ohne Truhenhaus ändert sich nichts.
- **Zerstörung/Abriss:** Der Inhalt fällt als **abgelegte Relikte** im Kreis r = 2,5 m um den Sockel (zur Inselmitte hin
  versetzt), nichts geht verloren (Grenze `save.maxDropped`, neu 144). Das Kristall-Truhenhaus-Relikt kehrt nach 20 s zurück (M2).
- **Gebäudemenü:** Zeilen `['repair', 'demolish', 'close']`; Infokopf „Truhenhaus · 5/8 Fächer · Stapel bis 5“.

### 4.3 Steuerung (Bauansicht, neu)
| Aktion | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Gürtel ↔ Truhe (`viewStoreToggle`) | **F** | **X** (in der Bauansicht frei) | Reiter „Truhe“ / „Gürtel“ links an der Leiste |
| Einlagern / Auslagern (`drop`) | X | Y | Knopf „Einlagern“ bzw. „Auslagern“ (Platz von „Ablegen“) |

Neue Aktion in `src/input`: `viewStoreToggle` (`KeyF`, `Pad2`, `TouchStoreToggle`), nur Kontext **Bauansicht** (dort hat `Pad2`
keine andere Bedeutung; zu Fuß bleibt X = Bauansicht öffnen).

**Warum ein Gebäude und nicht nur ein größerer Gürtel:** Das Truhenhaus kostet einen der 8 Sockel – Lager gegen Abwehr oder
Erzeugung ist genau die Layout-Entscheidung, die M2 3.4 will. Der Gürtel bleibt das, was man *trägt*; die Truhe ist, was man
*besitzt*.

---

## 5. Hagelturm – Abwehr gegen Schwärme und Bomben (`build.buildings.hailTower`, `TUNING.combat.hail`)

### 5.1 Rolle
Die Automatik-Türme jagen einzelne Ziele und schießen nie auf Bomben (M3 3.2). Der Hagelturm füllt beide Lücken: Er feuert
**Splittersalven mit Zeitzünder**, die in einem Umkreis treffen – gut gegen enge Schwärmer-Gruppen und gegen **fallende Bomben**,
schwach gegen Bomber selbst. Kreis **Abwehr** (M3.1). Er ist ein Gegenstück zur Kuppel: Die Kuppel dämpft dauerhaft (Kreis
Schild, Grundlast), der Hagelturm fängt Bomben ab (Kreis Abwehr, Kosten nur beim Feuern) – eine echte Wahl zwischen den Kreisen.

### 5.2 Werte
| Größe | Wert | Begründung |
|---|---|---|
| Baukosten / Bauzeit / HP | **45 E** / **10 s** / **220** | wie Generator teuer, weniger robust als ein Turm (300) |
| Sockel | alle | |
| Bemannbar | **nein** (nur Automatik, Schalter `auto` wie Türme) | kein neues Steuerungsschema |
| Reichweite | **8 … 45 m** (Drehpunkt → Zielpunkt) | deckt von jedem Sockel (r = 14 m) Herzstein und Bombenbahn (≈ 31 m schräg) |
| Salvenabstand | **1,4 s**; Glut 1,05 s (Nachmessung 11.3; vorher 1,6 / 1,2) | Bombenabwehr braucht die Salve im Abwurf-Fenster; 1,6 s verpasste zu viele Bomben |
| Geschoss | 55 m/s, gerade, Zeitzünder am vorausberechneten Treffpunkt (eine Vorhalt-Iteration wie M3 5.1) | |
| Ausrichten | 0,2 s Richtzeit vor jedem Schuss, kein Neigungslimit (Steilfeuer) | |
| Splitterradius | **4,5 m**: voller Schaden bis 2,0 m, linear auf 50 % bei 4,5 m, darüber 0 | |
| Schaden | **12** je Ziel im Radius; gegen Bomber × 0,5 (Nachmessung 11.3; vorher 14) | Schwärmer (30 HP) nach 3 Salven; gegen Schwärmer bewusst schwächer als ein Automatik-Turm |
| Bomben | 1 HP → im Radius zerstört (Explosion in der Luft, kein Bodenschaden) | |
| Energie | **5 E je Salve** (Nachmessung 11.3; vorher 4) aus Kreis Abwehr; darf Abwehr nicht zahlen → **Notbetrieb** mit doppeltem Salvenabstand, 0 E (wie M3.1 Nachtrag 6.4) | |
| Glut-Variante | Salvenabstand 1,05 s, HP × 1,5 (330) | |
| Kollision | Zylinder r = 1,2 m, h = 3,4 m | |

### 5.3 Zielwahl (4 Hz, wie Automatik)
1. **Bombe**, deren vorhergesagter Aufschlag ≤ 6 m von Herzstein oder Gebäude-Collider liegt und die in Reichweite abgefangen
   werden kann → Salve auf den Abfangpunkt.
2. **Bombenwache:** Ist ein Bomber ≤ 45 m (horizontal) vom Herzstein (gleiche Grenze wie der Bomber-Vorrang der Türme, M3 5.1),
   feuert der Hagelturm **nicht** auf Schwärmer, sondern hält die Salve für Bomben bereit. Lesbar: Das Rohrbündel richtet sich
   steil über das Herz, Messing-Glimmen am Verschluss.
3. **Schwärmer-Gruppe:** Zielpunkt = vorhergesagte Position des Schwärmers, in dessen 4,5-m-Umkreis die meisten Schwärmer
   liegen (Gleichstand: der nächste). Einzelne Schwärmer nur, wenn keine Gruppe ≥ 2 existiert.
4. **Bomber** nur, wenn sonst nichts in Reichweite ist.

### 5.4 Aussehen und Klang (eigen)
Gedrungene Steintrommel mit Weidengeflecht-Haube, darauf ein Bündel aus **fünf kurzen Messingrohren**, die steil nach oben
zeigen. Salve: dumpfes „Plopp-Wumm“ (Rauschen Tiefpass 300 Hz + Sinus 70 Hz), Zerplatzen als warmer Funkenregen
(Messing/Glut-Palette, freundlich – nicht die kalte Gegnerfarbe), dazu ein hölzernes Prasseln wie Hagel auf Dach (≥ 3 Varianten).
Abgefangene Bombe: kurzer heller Metallklang + kleiner Lichtblitz.

### 5.5 Rechnung
**Nachmessung (11.3):** Die Rolle ist geschärft – der Hagelturm ist der **Bombenfänger**, kein Schwarm-Brecher. Gemessen trifft eine
Salve im Kampf nur ≈ 1,5 Schwärmer (nicht 2–3; die Kreisbahnen ziehen die Gruppen auseinander) und der Turm steht ≈ 60 % der
Angriffszeit ohne Ziel in Reichweite oder auf Bombenwache. Deshalb: kürzerer Salvenabstand (1,4 s) für die Bomben-Fenster, weniger
Schaden (12) gegen Schwärmer, teurere Salve (5 E). Ergebnis: in den bomberlastigen Wellen W4/W6 der Sturmkante ≈ 21 % weniger
Gebäude- und Herzschaden als ein vierter Automatik-Turm auf demselben Sockel; gegen reine Schwärmer ≈ 22 % mehr Gebäudeschaden
(S4/S4b). Die Rechnung unten ist der ursprüngliche Entwurf.
- **Gegen Bomben:** Ein Überflug wirft 3 Bomben in 0,7 s; der Hagelturm hat höchstens **eine** Salve in diesem Fenster
  (1,6 s Abstand). Frühe Abfänge (0,6 s nach dem Abwurf liegen Bombe 1 und 2 ≈ 3,6 m auseinander) treffen oft zwei. Erwartet
  ≈ 1,3 abgefangene Bomben je Überflug → Herzschaden je Überflug ≈ 146 → ≈ 83 (**≈ −43 %**; Kuppel −60 %). Beides zusammen
  ≈ 33. Flugzeit bis zur Bombe ≈ 31 m / 55 m/s ≈ 0,56 s + 0,2 s Richtzeit < 1,53 s Fallzeit → abfangbar, wenn geladen.
- **Gegen Schwärmer:** Gruppe in Formation (4 m Abstand) → ≈ 2–3 Treffer je Salve ≈ 14 · 2,5 / 1,6 ≈ **22 Schaden/s** gegen
  Gruppen bei **2,5 E/s**. Ein Automatik-Turm macht gegen Schwärmer ≈ 20 Schaden/s bei ≈ 5,6 E/s (1,25 E je Schuss), ist aber
  gegen Einzelziele und Bomber deutlich stärker und reicht 75 m weit. Effizienter gegen Gruppen, nutzlos gegen Bomber, kurze
  Reichweite – gewollt; geprüft in S4/S6/S9.

---

## 6. Zeitlupe: begrenzt, strategisch, ausbaubar (`TUNING.time.reserve`)

- **Bleibt:** Zeitlupe 0,3×, Reserve in Echtzeit, Aufladen nur außerhalb der Zeitlupe und nicht bei Schnell, Abschuss-Bonus
  (+0,25 / +1,0 s), Aktivieren ab 1 s, Tod sperrt (M2 6.6, M3 7).
- **Neu:** Kapazität und Aufladen nur noch über Kniffe: `reserve` 6 → 8 → 10 s, `regen` 0,2 → 0,3 s/s. Die Welle-3-Belohnung
  „+2 s“ entfällt als Sofortwirkung und wird zum Kniff `reserve` – die Zeitlupe kostet jetzt eine bewusste Investition (15 E).
- **Grenzen** unverändert `maxCap` 30 s / `regenCap` 2 s/s (Speicher-Härtung).
- **Rechnung „Denkpause, kein Dauerzustand“ (Fortschreibung M3 7.2):** Mission 2, Welle 6 (≈ 110 s): 10 s Reserve + Aufladen
  ≈ 0,3 · 50 s Pausen ≈ 15 s + Abschuss-Bonus 17 · 0,25 + 5 · 1 ≈ 9 s → ≈ 34 s Echtzeit Zeitlupe ≈ **10 s Simulationszeit
  ≈ 9 %** der Welle. Ziel: auch voll ausgebaut **≤ 15 %** je Welle (S8). Ohne Ausbau bleibt es bei 5–10 % (M3 7.2).
- HUD: Die Reserve-Leiste an der Zeit-Anzeige (Desktop) bzw. der Füllstand im Zeitlupe-Feld (Touch) bekommen bei 8/10 s keine
  neue Größe – die Leiste zeigt den Anteil; beim Ausbau blinkt sie einmal hell auf.

---

## 7. Erzeuger-Ausbau (Kniffe `windmill`, `generator`)

- **Zweiter Flügelkranz:** jedes Windrad × 1,25 (Kristall 1,875 · wind, Glut 2,81 · wind). Sichtbar: ein zweiter, kleinerer
  Kranz aus fünf Segeltuchflügeln vor dem ersten, dreht gegenläufig.
- **Druckkessel:** jeder Generator +0,6 E/s (Kristall 1,8, Glut 2,4 E/s) und +50 Kapazität (150 je Generator). Sichtbar: ein
  kupferner Kessel mit Manometer neben der Trommel, kräftigere Dampfwölkchen.
- Wirkt auf alle bestehenden und künftigen Bauten dieses Typs (global, kein Zustand je Sockel – Zerstörung kostet keinen Ausbau).
- **Nachmessung (11.3):** Auf der Standard-Insel M2 (Kristall- + Glut-Generator, Kristall-Windrad) bringen beide Kniffe bei mittlerem
  Wind **+32 % Einnahme** (4,55 → 6,01 E/s) und +100 Kapazität – der Effekt greift (Unit-Test in `m4balance`). Die früher gemeldeten
  „+1 %“ stammten aus S7 (Energieverbrauch Hagel + Kuppel), nicht von den Erzeuger-Kniffen. Weil der Kniff `generator` bisher erst nach
  W5 kam, wirkte er nur in W6; er kommt jetzt nach **W3** (8.2), damit der Ausbau die knappen Wellen W4–W6 trägt.
- **Rechnung (Mission 2, Welle 6, typische Insel: 3 Türme, 1 Hagelturm, 1 Kuppel, Kristall- + Glut-Generator, 1 Kristall-Windrad):**
  - ohne Kniffe: Einnahme 0,5 + 1,2 + 1,8 + 1,05 = **4,55 E/s**, Kapazität 300; Bedarf ≈ 2 Automaten zu 50 % (5,6) + bemannt 1,8
    + Hagel 1,5 + Kuppel 1,0 + Absorption 0,5 ≈ 10,4 → Bilanz ≈ −5,1 E/s (+ Beute ≈ 0,75) → Speicher leer nach ≈ 70 s →
    Drosselung in der Schlussphase.
  - mit beiden Kniffen: Einnahme 0,5 + 1,8 + 2,4 + 1,31 = **6,0 E/s**, Kapazität 400 → Bilanz ≈ −3,6 E/s → hält ≈ 110 s, also
    etwa die ganze Welle. Der Ausbau verschiebt die Drosselung aus der Welle hinaus, ohne den Druck aus M3.1 abzuschaffen
    (ohne Erzeuger-Bauten bleibt es eng). Gemessen in S5.

---

## 8. Mission 2 „Sturmkante“ und Missionsfolge (`TUNING.missions`)

### 8.1 Mission 1 „Erste Wacht“ – neue Belohnungen
Wellen und Gegner **unverändert** (M3 4.2). `reward` wird zur Liste `rewards` (neue Art `kniff`):

| Welle | bisher | neu |
|---|---|---|
| 1 | +30 E | +30 E · Kniff `beltSlot` |
| 2 | Relikt Glut-Generator | unverändert |
| 3 | Zeitreserve +2 s | **Kniff `reserve`** |
| 4 | Relikt Kristall-Geschützturm | Relikt Kristall-Geschützturm · Kniff `stack` |
| 5 | Relikt Glut-Schildpylon + Sieg | Relikt Glut-Schildpylon · **Relikt Kristall-Truhenhaus** + Sieg |

### 8.2 Mission 2 „Sturmkante“
Ruhe vor Welle 1 **150 s**, danach **90 s**, Vorwarnung 15 s, Timeout 180 s (wie M3). **Stand nach der Nachmessung (11.3):**
W1–W3 führen ein (gestaffelte Gruppen, damit die Wellen nicht in 20 s vorbei sind), W4–W6 sind die eigentliche Steigerung:
bomberlastig aus mehreren Richtungen und mit **Sturm-Härte** (`hpMul` 1,3 seit 11.3.3, vorher 1,45 – alle Gegner der Welle haben 30 % mehr
Trefferpunkte). Dort wird die Energie knapp; Vorrang (M3.1), Erzeuger-Ausbau und Hagelturm entscheiden.

| Welle | Gruppen (Zeit · Richtung · Inhalt) | gesamt | Härte | Belohnung |
|---|---|---|---|---|
| 1 | 0 s · 100° · 6 S; 15 s · 140° · 6 S; 30 s · 120° · 4 S | 16 S | 1 | Relikt **Kristall-Hagelturm** |
| 2 | 0 s · 250° · 8 S + 1 B; 32 s · 290° · 8 S | 16 S, 1 B | 1 | Kniff `windmill` |
| 3 | 0 s · 30° · 10 S; 10 s · 30° · 2 B; 40 s · 210° · 8 S | 18 S, 2 B | 1 | Kniff **`generator`** (vorher nach W5) |
| 4 | 0 s · 160° · 8 S + 2 B; 0 s · 340° · 8 S + 2 B; 20 s · 70° · 6 S + 2 B; 40 s · 250° · 8 S | 30 S, 6 B | 1,3 (vorher 1,45) | Kniff `reserve` |
| 5 | 0 s · 200° · 10 S; 12 s · 200° · 3 B; 25 s · 20° · 8 S + 2 B; 40 s · 110° · 8 S; 55 s · 290° · 6 S | 32 S, 5 B | 1,3 (vorher 1,45) | Kniff **`beltSlot`** (vorher nach W3) |
| 6 | 0 s · 90° · 6 S + 4 B; 15 s · 270° · 6 S + 4 B; 35 s · 180° · 6 S + 4 B; 55 s · 0° · 4 S + 4 B | 22 S, 16 B | 1,3 (vorher 1,45) | Kniff `stack` · Relikt **Glut-Hagelturm** + Sieg |

**Gegner-Pool:** Gleichzeitig höchstens `combat.maxEnemies` = 24 (unverändert); eine fällige Gruppe, für die kein Platz ist, wartet,
bis Plätze frei werden (bestehendes Verhalten von `Mission.step`). Die Wellen-Zeile zählt erschienene **und** wartende Räuber.
Jede einzelne Gruppe passt in den Pool. Länge ≈ 150 + 5 · 90 + 6 · 15 + ≈ 550 s Angriff ≈ 21 min Simulationszeit.
**Sturm-Härte** `hpMul` ist ein Feld der Welle (`WaveDef.hpMul`, Standard 1): `combat.spawn(…, { hpMul })` multipliziert die
Trefferpunkte (zusätzlich zu `mission.difficulty.enemyHp`), die Vorwarnung M3.1 (`reportThreat`) rechnet mit denselben Werten.
Mission 1 hat kein `hpMul` (× 1, bitgleich).

### 8.3 Missionsfolge
- **Sieg-Tafel Mission 1:** Knöpfe **„Weiter: Sturmkante“** (vorausgewählt), „Weiter bauen“, „Mission neu beginnen“.
  „Weiter: Sturmkante“ startet Mission 2 mit Ruhe 150 s; Insel, Gürtel, Truhe, Kniffe, Energie bleiben.
- **„Weiter bauen“** (freies Spiel): Herzstein-Menü bekommt die Zeile `mission` „Sturmkante beginnen“ (Bestätigung wie
  „Mission neu beginnen“, weil danach Wellen kommen).
- **Missions-Startstand:** Beim Start jeder Mission wird der vollständige Stand als `missionStart` gespeichert (wie der Checkpoint,
  ohne Verschachtelung). „Mission neu beginnen“ lädt ihn (Mission 1: frischer Stand wie M3 4.5; Mission 2: Stand beim Start der
  Sturmkante – der Fortschritt aus Mission 1 bleibt). Checkpoints je Welle wie M3 10.
- **Sieg Mission 2:** „Die Sturmkante hält“; Knöpfe „Weiter bauen“, „Mission neu beginnen“. Danach freies Spiel (weitere
  Missionen ab M5).
- Wellen-Zeile zeigt den Missionsnamen in Ruhe: „Sturmkante · Welle 2/6 in 1:12“ (Touch: ohne Namen, Platz).

---

## 9. Energie-Kreise (Einbindung M3.1)

| Neues | Kreis | Bemerkung |
|---|---|---|
| Hagelturm-Salve (5 E) | **Abwehr** | wie Automatik: Notbetrieb mit halber Rate bei Drosselung; Vorwarnungs-Prognose zählt seinen Schussbedarf mit (`warnShotFall`, Bedarf `energyPerBurst / reload`) |
| Werkbank-Auftrag | **Wartung** | ausdrücklich, nur in Ruhe aktiv; im Kampf `held` (zählt zur Sanduhr der Weiche) |
| Bau/Reparatur Truhenhaus und Hagelturm | **Wartung** | wie alle Gebäude |
| Truhenhaus-Betrieb | – | verbraucht nichts |
| Erzeuger-Kniffe | – | erhöhen Einnahme/Kapazität; Schwellen der Kreise wachsen mit der Kapazität (M3.1 4.2) |

Die Kerben der Energieleiste verschieben sich bei höherer Kapazität automatisch (Schwellen sind Anteile). Debug `circles.*.users`
zählt Hagelturm (Abwehr) und Werkbank-Auftrag (Wartung) als Verbraucher (M3.1 6.4.4 L4).

---

## 10. Werte für `tuning.ts`

### 10.1 Tabelle (alle neuen und geänderten Werte)

| Pfad | Wert | Bedeutung |
|---|---|---|
| `progress.kniffe.beltSlot` | `{ levels: 3, cost: [20, 35, 50], time: [8, 10, 12] }` | Gürtelöse |
| `progress.kniffe.stack` | `{ levels: 2, cost: [30, 60], time: [10, 14] }` | Fassung (Stufen → `belt.stackSteps`) |
| `progress.kniffe.reserve` | `{ levels: 2, cost: [15, 30], time: [6, 8], perLevel: 2 }` | Uhrfeder, +2 s je Stufe |
| `progress.kniffe.regen` | `{ levels: 1, cost: [40], time: [10], perLevel: 0.1 }` | Schnelles Aufziehen |
| `progress.kniffe.windmill` | `{ levels: 1, cost: [60], time: [12], mul: 1.25 }` | Zweiter Flügelkranz |
| `progress.kniffe.generator` | `{ levels: 1, cost: [60], time: [12], income: 0.6, capacity: 50 }` | Druckkessel |
| `progress.jobsAtOnce` | 1 | Aufträge zugleich |
| `progress.holdInCombat` | true | Auftrag ruht in `warning`/`attack` |
| `progress.cancelRefund` | 0,5 | Anteil der gezogenen Energie bei Abbruch |
| `progress.learnToastTime` | 3,5 s Echtzeit | „Kniff gelernt“ |
| `progress.workbench.maxRows`, `closeOnStart` | 6, true | Tafel |
| `progress.finds` | `[{ id: 'K1', island: 'home', ledge: { deg: 170, out: 1.0, below: 6, radius: 2.2 }, kniff: 'beltSlot' }, { id: 'K2', island: 'neighbor', r: 9, deg: 300, kniff: 'regen' }]` | Fundorte |
| `progress.scroll` | `{ floatHeight: 0.6, bobAmp: 0.1, chimeRange: 12, chimeInterval: 3 }` | Kniff-Rolle |
| `belt.showLocked`, `belt.lockedOpacity` | true, 0,45 | gesperrte Felder |
| `belt.touchLayout` | `{ gapPx: 3, padPx: 5, ctxReservePx: 160, sideMarginPx: 12, cols2Row: 4, toastGapPx: 6, storeTabPx: 40 }` | 3.4 |
| `belt.lockedHintCooldown` | 3 s Echtzeit | Hinweis gesperrter Platz |
| `build.buildings.vault` | `{ cost: 30, buildTime: 8, hp: 180, maxCount: 1, slots: 8, collider: { radius: 1.3, height: 3.0 }, onlySockets: null }` | Truhenhaus |
| `vault.flightTime`, `vault.spillRadius` | 2,0 s, 2,5 m | Überlauf-Funke, Verteilen bei Zerstörung |
| `build.glut.vaultHpMul` | 1,5 | nur Daten |
| `build.buildings.hailTower` | `{ cost: 45, buildTime: 10, hp: 220, collider: { radius: 1.2, height: 3.4 }, onlySockets: null }` | Hagelturm |
| `combat.hail` | `{ rangeMin: 8, rangeMax: 45, reload: 1.4, glutReload: 1.05, shellSpeed: 55, aimTime: 0.2, burstRadius: 4.5, fullRadius: 2.0, falloffMin: 0.5, damage: 12, bomberMul: 0.5, energyPerBurst: 5, starvedIntervalMul: 2, bombThreatRadius: 6, bombWatchRange: 45, groupMin: 2, retargetHz: 4 }` | 5.2/5.3 |
| `build.glut.hailHpMul` | 1,5 | Glut-Hagelturm HP 330 |
| `time.reserve.max` | 6 (Grundwert; + Kniffe) | unverändert als Basis |
| `time.reserve.regenPerSec` | 0,2 (Grundwert; + Kniffe) | unverändert als Basis |
| `waves.list[*].reward` → `rewards` | Liste, neue Art `{ kind: 'kniff', id }` | 8.1 |
| `missions` | `{ order: ['m1', 'm2'], m2: { name: 'Sturmkante', calmFirst: 150, calmBetween: 90, list: […8.2] } }` | Mission 2 |
| `waves.list[*].hpMul`, `missions.m2.list[*].hpMul` | optional, Standard 1; M2 W4–W6 **1,3** (11.3.3 B1; vorher 1,45) | Sturm-Härte (Nachmessung 11.3) |
| `combat.maxEnemies` | 24 (unverändert) | gleichzeitig; spätere Gruppen warten (8.2) |
| `save.version` | **4** | |
| `save.maxDropped` | **144** (8 Plätze × 9 + 8 Fächer × 9) | |

### 10.2 Stellschrauben bei der Messung (in dieser Reihenfolge)
*Nachmessung (11.3):* zusätzlich Mission 2 Sturm-Härte `hpMul` (W4–W6, 1,2–1,6), Bomber je Gruppe in W4–W6, Staffelung (Zeitversatz)
der Gruppen in W1–W3 und die Reihenfolge der Kniff-Belohnungen.

1. Hagelturm: `energyPerBurst` (3–5), `damage` (12–16), `reload` (1,4–1,8), `burstRadius` (4–5).
2. Mission 2: Bomberanzahl in W4/W6 (±1), Schwärmer-Gruppengröße (±2).
3. Kniff-Kosten nur, wenn S10 verfehlt wird (Faktor 0,75–1,25 gemeinsam).
4. Erzeuger-Kniffe (`mul` 1,2–1,3; `income` 0,5–0,7) nur, wenn S5 verfehlt wird.

---

## 11. Balance-Messplan (`npm run balance`, `tests/sim`)

### 11.1 Harness-Erweiterungen (`tests/sim/harness.ts`)
- `Scenario.mission: 'm1' | 'm2'` (Wellenliste; mit `campaign` alle Wellen der Mission nacheinander).
- `Scenario.kniffe: Partial<Record<KniffId, number>>` (fertige Stufen von Beginn an) und `kniffPolicy: 'none' | 'afterHeart'`
  (Bot baut in jeder Ruhe nach der Herz-Reparatur den billigsten lernbaren Kniff aus; Wellen-Kniffe werden wie im Spiel gelernt).
- Bautyp `hailTower` in `builds`; der Harness nutzt dieselbe Zielwahl wie das Spiel (neues gemeinsames Modul
  `src/turret/hailTower.ts`, analog `autoTurret.ts`).
- `reserveModel: true`: Zeitreserve in Echtzeit mitrechnen (Zeitlupe-Schritt = Sim-Schritt / 0,3), Bot-Regel `slowGreedy`
  (Zeitlupe an, sobald ≥ 1 s Reserve und ein Gegner ≤ 75 m vom Herz ist).
- Nachmessung: Vorrang-Regel `active` (Schild vor, solange ein Bomber ≤ 60 m vom Herz ist **oder** der Speicher ≥ 40 % hält, sonst
  Abwehr vor – Konstante `ACTIVE_SHIELD_SHARE` im Harness; **ersetzt in 11.3.3 B1** durch `ACTIVE_RULE`), `rebuildInCalm` (zerstörte Gebäude werden in der Ruhe mit dem
  zurückgekehrten Kristall-Relikt aus dem Gürtel wieder aufgebaut, Energie wie ein normaler Bau; Glut-Relikte sind verloren),
  `waveStats` zusätzlich mit `used` (gezogene Energie), `time`, `minEnergy`, `income` (mittlere Einnahme im Angriff), `hail` mit
  `byKind`/`watchTime`/`idleTime`/`busyTime`, Ergebnisfeld `rebuilt`.
- Neue Ergebnisfelder: `hail { bursts, swarmerHits, bomberHits, bombsDowned, energy }`, `bombsDropped`, `throttleTime` je Kreis
  und Welle (gibt es für M3.1), `slowShare` (Anteil der Wellen-Simulationszeit in Zeitlupe), `kniffeDone` je Ruhe,
  `heartRepairDeferred` (Ruhephasen, in denen der Bot die Herz-Reparatur wegen eines Kniffs verschob – bei `afterHeart` 0).

### 11.2 Szenarien (Seeds 1–10, sofern nicht anders angegeben)

„Standard-Insel M2“: Sockel 0/1/2 Turm (Kristall), 3 Glut-Pylon, 4 Kristall-Generator, 5 Glut-Generator, 6 Kristall-Windrad,
7 Hagelturm (Kristall); Turm 0 bemannt (Bot), Herz-Reparatur in jeder Ruhe, `kniffPolicy: 'afterHeart'`. **Aktiver Spieler
(Nachmessung):** Vorrang-Regel `active` statt `bomber60` und Wiederaufbau in der Ruhe (`rebuildInCalm`) – ohne Wiederaufbau
schaukelt ein einziger verlorener Turm die Kampagne auf (Messung „S3 alt“ in 11.3), das tut kein aktiver Spieler.
Kriterien mit „(N)“ sind in der Nachmessung neu gefasst (Lead-Vorgaben, Begründung in 11.3).

| # | Szenario | Ziel |
|---|---|---|
| S1 | **Regression M3.1:** M1–M9 aus M3.1 6.3 mit neuen Belohnungen (Bot baut keine Kniffe) | Ergebnisse **bitgleich** zu M3.1 6.4.4 (Belohnungen wirken nur über Kniffe; der Harness rechnet keine Reserve) |
| S2 | M2 passiv: nur Start-Türme, Herz voll zu Beginn, keine Reparatur | **verloren spätestens in Welle 3** in ≥ 8/10 (Mission 2 verlangt Ausbau) |
| S3 | M2 aktiv, Standard-Insel, Kampagne W1–6 | **gewonnen 10/10**, (N) Herz am Ende Ø **50–75 %** (echte Steigerung), Abwehr-Drosselzeit Ø ≤ 20 s je Welle; (N) ohne situatives Umschalten (Vorrang fest Abwehr bzw. fest Schild, sonst wie S3) Drosselung in W4–W6 in ≥ 7/10 |
| S4 | wie S3, aber Sockel 7 = 4. Turm statt Hagelturm (W1 ohne Belohnungs-Relikt gebaut) | gewonnen ≥ 8/10; (N) **Abwägung:** Hagel-Variante in den bomberlastigen Wellen W4+W6 mit ≥ 15 % weniger Gebäude- + Herzschaden; gegen reine Schwärmer (S4b) ist der Turm besser (weniger Gebäudeschaden). *Bisher:* Hagel-Variante mit ≥ 15 % weniger Gebäudeschaden in den Schwärmer-Wellen W1/W5, Turm-Variante in mindestens einer Bomber-Welle (W4/W6) gleich gut oder besser beim Herzschaden **oder** sparsamer (Energie am Wellenende). Keine Variante in Herz- **und** Gebäudeschaden **und** Energie über alle Wellen besser |
| S4b | (N) Schwärmer isoliert: M2 Welle 1 als Einzelwelle, Start-Türme 0/1 Automatik, Sockel 7 Hagelturm bzw. Turm, 300 E | Turm-Variante weniger Gebäudeschaden |
| S5 | wie S3, aber Kniffe `windmill`/`generator` nie ausgebaut | Abwehr-Drosselzeit W4–W6 Ø ≥ 2 × S3, ≥ 1 Drosselung in W5 oder W6 in ≥ 6/10; trotzdem gewonnen ≥ 8/10 (Druck spürbar, keine Sackgasse) |
| S6 | Hagel isoliert: M1 Welle 3 (2 Bomber), Türme Automatik aus, Hagelturm auf Sockel 2 bzw. 7, volle Energie | abgefangene Bomben Ø **1,0–1,8 je Überflug**; (N) Herzschaden −25 … −65 % gegenüber ohne Hagelturm (bisher −50 %: 1,8 von 3 Bomben sind schon 60 % – die alte Obergrenze widersprach der Abfangquote) |
| S7 | M1 Welle 5 passiv + Kuppel über dem Herz, mit/ohne Hagelturm, volle Energie | mit Hagel ≤ 60 % des Herzschadens nur mit Kuppel; Energieverbrauch der Welle kombiniert ≥ +25 % (Schutz kostet) |
| S8 | Zeitlupe: S3 mit `reserveModel`, `slowGreedy`, a) ohne Kniffe, b) `reserve` 2 + `regen` 1 | `slowShare` je Welle a) ≤ 10 %, b) ≤ 15 %, in jeder Welle; b) > a) um ≥ 2 Prozentpunkte (Ausbau spürbar) |
| S9 | Robustheit: S3/S4 mit (N) `hail.damage` 10/14, `reload` 1,25/1,55, `energyPerBurst` 4/6 (je einzeln, um die neuen Werte) | S3-Ziele halten; S4-Abwägung bleibt in ≥ 4 von 6 Varianten |
| S10 | Ruhe-Wirtschaft: S3, Bot `afterHeart` | jeder erhaltene Kniff ist spätestens in der **übernächsten** Ruhe ausgebaut (≥ 8/10 Läufe), `heartRepairDeferred` = 0; Kniff-Kosten ≤ 35 % der Ruhe-Einnahme |

Ergebnisse trägt der Engineer wie in M3.1 6.4 als Abschnitt 11.3 mit Tabelle ein. Regressionen in
`tests/unit/m4balance.test.ts`: S1 (Auszug M1/M5 aus M3.1), S2, S3, S6.

### 11.3 Messergebnisse (Engineer, `npm run balance -- tests/sim/m4.test.ts`, Seeds 1–10)

#### 11.3.1 Messung 1 (Stand bei Abgabe der Umsetzung, „vorher“)

Harness-Erweiterungen wie 11.1 umgesetzt (`mission`, `realCalm`, `kniffe`, `kniffPolicy: 'afterHeart'`, `kniffNever`, `hailTower` über das
gemeinsame Modul `src/turret/hailTower.ts`, `reserveModel`/`slowGreedy` mit der echten `TimeControl`, neue Ergebnisfelder `hail`,
`bombsDropped`, `waveStats` je Welle mit `throttle`/`slowShare`, `kniffeDone`, `kniffLog`, `heartRepairDeferred`, `energyUsed`).
Szenarien in `tests/sim/m4scenarios.ts`; S3 startet mit den Mission-1-Kniffen (`beltSlot` 1, `reserve` 1, `stack` 1) ausgebaut.

**Eine Wertänderung nach Messung:** Mission 2, Wellen 1–3: jede Schwärmer-Gruppe **+2** (Stellschraube 10.2/2) – W1 2 × 6 S,
W2 8 S + 1 B / 8 S, W3 10 S / 2 B / 8 S (gesamt 12 / 17 / 20 Gegner, Grenze 22 bleibt). Vorher fiel die passive Insel erst in W4
(S2 0/10). Alle übrigen Werte wie 10.1.

| # | Ziel | Messung | erfüllt |
|---|---|---|---|
| S1 | M1–M9 aus M3.1 bitgleich | Ausgabe von `tests/sim/m31.test.ts` zeilengleich zum Stand vor M4 (183 Zeilen, `diff` leer); Auszug M1/M5 als Regression | ja |
| S2 | passiv verloren spätestens W3 in ≥ 8/10 | 8/10 (L2 ×8, L4 ×2); vor der Anpassung 0/10 (alle L4/L5) | ja (nach Anpassung) |
| S3 | gewonnen 10/10, Herz Ø ≥ 40 %, Abwehr-Drossel Ø ≤ 20 s/Welle | 10/10, Herz Ø 786 (98 %), Drossel 0,0 s in allen Wellen; Gebäudeschaden je Welle Ø 67/86/62/64/46/78; Hagel Ø 33 Salven, 48 Schwärmer-Treffer, 3,7 von 7,1 Bomben ab | ja (deutlich leichter als gedacht) |
| S4 | ≥ 8/10; Hagel ≥ 15 % weniger Gebäudeschaden W1+W5; Turm in W4/W6 gleich gut oder sparsamer | 10/10; Gebäudeschaden W1+W5 Hagel Ø 113 / Turm Ø 106 (Hagel **7 % mehr**); Herzschaden W4 0/0, W6 14/20 (Hagel besser); Energie W6-Ende 369/333 | nein (Abwägung trägt nicht) |
| S5 | Drossel W4–6 ≥ 2 × S3, ≥ 1 Drosselung W5/W6 in ≥ 6/10, ≥ 8/10 gewonnen | 10/10 gewonnen, aber **keine** Drosselung (auch S3 hat keine); Energie W6-Ende 212 statt 369 | nein |
| S6 | 1,0–1,8 Bomben je Überflug; Herzschaden −25 … −50 % | Sockel 7: 1,00 je Überflug, −51 %; Sockel 2: 0,70, −40 % (ohne Hagelturm zerbricht das Herz: 800) | teilweise |
| S7 | mit Hagel ≤ 60 % Herzschaden; Energie ≥ +25 % | 34 % (60 / 174); Energie +1 % (452 / 447) – gesparte Kuppel-Dämpfung gleicht die Salven aus | teilweise |
| S8 | a) ≤ 10 %, b) ≤ 15 % je Welle; b) − a) ≥ 2 Pp | a) 14,4/11,5/10,4/9,2/9,2/9,2 %; b) 21,6/16,2/14,4/12,9/12,7/12,4 %; Δ Ø 4,4 Pp | teilweise (W1–W3 bzw. W1–W2 zu hoch) |
| S9 | S3 hält; S4-Abwägung in ≥ 4/6 Varianten | S3 hält in 6/6 (10/10, Herz ≥ 98 %, Drossel 0 s); S4-Abwägung in 0/6 (Hagel −10 … −7 % „weniger“) | teilweise |
| S10 | Kniffe spätestens übernächste Ruhe in ≥ 8/10, `heartRepairDeferred` 0, Kosten ≤ 35 % der Ruhe-Einnahme | 10/10, 0, 6 % | ja |

**Bewertung und Empfehlung an Designer/PO (offene Punkte):**
- Die „Standard-Insel M2“ ist energetisch zu reich (2 Generatoren + Windrad, Wellenende-Speicher Ø 240–370 E): Es gibt keine
  Drosselung, deshalb können S5 (Erzeuger-Kniffe spürbar) und die S4-Abwägung mit den freigegebenen Stellschrauben (10.2) nicht
  erreicht werden – Hageldaten 12–16 Schaden / 1,4–1,8 s / 3–5 E ändern S4 um höchstens 3 Pp (S9). Vorschlag: Messinsel mit nur einem
  Generator oder Mission 2 mit mehr Schwärmern ab W4; das ist eine Designentscheidung und wurde nicht eigenmächtig geändert.
- S6/S7: Ein Überflug wirft 3 Bomben in 0,7 s, der Hagelturm hat höchstens eine Salve darin; die Lage zur Anflugrichtung entscheidet
  (Sockel 7 1,0, Sockel 2 0,7). Werte unverändert gelassen, weil Sockel 7 schon am oberen Rand der Herzschaden-Senkung liegt.
- S8: Die frühen Wellen sind kurz (≈ 40–60 s), Startreserve plus Abschuss-Bonus füllen dort einen großen Anteil; die Reserve-Werte
  sind laut 6 fest. Ab W4 liegen beide Varianten im Ziel.

#### 11.3.2 Nachmessung (Designer + Systems Engineer, „nachher“)

**Prüfung auf Logikfehler zuerst (Lead-Vorgabe):**
- **Hagelturm +7 % Gebäudeschaden – kein Logikfehler.** Geprüft: Splitter treffen nur Gegner und Bomben (`CombatSim.hailBurst`),
  abgefangene Bomben platzen in der Luft ohne Bodenschaden; der Sockel-Vergleich ist fair (beide Varianten auf Sockel 7, sonst
  gleich – dass ein Turm Schwärmer auf sich zieht, ein Hagelturm nicht, ist M3 3.2); die Zielwahl hält Salven nur bei Bombenwache
  zurück (≈ 35 von 270 s Angriff). Ursache waren die Daten: im Kampf trifft eine Salve ≈ 1,5 statt 2–3 Schwärmer, der Turm stand
  ≈ 70 % der Angriffszeit ohne Ziel, und Bomber starben in W2–W4 vor dem ersten Abwurf (0 Bomben) – der Hagelturm hatte nichts zu
  fangen. Messwerkzeug dafür: `hail.byKind/watchTime/idleTime/busyTime` im Harness.
- **Erzeuger-Kniffe „+1 %“ – kein Fehler, Verwechslung.** Die +1 % waren der Energieverbrauch in S7 (Hagel + Kuppel). Die Kniffe
  wirken (+32 % Einnahme auf der Standard-Insel, neuer Unit-Test); sie kamen nur so spät (`generator` nach W5), dass sie allein W6
  betrafen, und die Insel war ohnehin nie knapp.
- **Harness: zwei Verzerrungen des „aktiven Spielers“ behoben** (keine Spiellogik): (1) ohne Wiederaufbau schaukelt ein verlorener
  Turm die Kampagne auf – jetzt `rebuildInCalm`; (2) `bomber60` schaltet bei Energie-Überfluss auf Abwehr und verliert die
  Schild-Überladung (0,9 statt 0,6 Dämpfung, auch für Gebäude in der Kuppel) – jetzt Regel `active` (Schild vor auch bei Speicher
  ≥ 40 %). Messung „S3 alt“ zeigt den Unterschied (4/10 statt 10/10).
- **M1 unverändert:** `hpMul` fehlt in Mission 1 (× 1 bitgleich), die Hagelwerte wirken erst ab dem Hagelturm-Relikt (M2 W1);
  `tests/sim/m31.test.ts` liefert vorher/nachher dieselbe Ausgabe (190 Zeilen, `diff` leer).

**Stellschrauben (alle in `tuning.ts`; Code nur für das neue Wellenfeld `hpMul`):**

| Wert | vorher | nachher | Wirkung |
|---|---|---|---|
| `missions.m2.list` W1–W3 | Gruppen gleichzeitig (12/17/20 Gegner) | gestaffelt (16/17/20; zweite/dritte Gruppe nach 15–40 s) | Wellen 40–50 s statt 17–43 s → Zeitlupe-Anteil ≤ 15 %; S2 fällt jetzt in W3 |
| `missions.m2.list` W4–W6 | 15/20/22 Gegner, 3/3/5 Bomber | 36/37/38 Gegner, **6/5/16 Bomber**, 4–5 Gruppen aus verschiedenen Richtungen | Bomben landen wirklich; Energie wird knapp |
| `missions.m2.list[3–5].hpMul` (neu) | – | **1,45** | Sturm-Härte: zähere Gegner ab W4, Energiebedarf je Welle ≈ 800–1200 E statt 500–700 |
| Kniff-Belohnungen M2 | W3 `beltSlot`, W5 `generator` | W3 **`generator`**, W5 `beltSlot` | Erzeuger-Ausbau wirkt in W4–W6 |
| `combat.hail.reload` / `glutReload` | 1,6 / 1,2 s | **1,4 / 1,05 s** | Salve öfter im Abwurf-Fenster: abgefangene Bomben S3 3,7 → 70 je Kampagne (von 7 → 143 Abwürfen) |
| `combat.hail.damage` | 14 | **12** | gegen Schwärmer schwächer als ein Automat (S4b) |
| `combat.hail.energyPerBurst` | 4 E | **5 E** | Schutz kostet; Hagel-Variante endet W6 trotzdem mit mehr Energie als die Turm-Variante (190 / 130 E) |

**Messtabelle vorher/nachher** (Seeds 1–10; Herz in % von 800; „Drosselung“ = Abwehr oder Schild > 0,5 s in einer Welle):

| # | Ziel (N = neu gefasst) | vorher | nachher | erfüllt |
|---|---|---|---|---|
| S1 | M1–M9 aus M3.1 bitgleich | bitgleich | bitgleich (`diff` leer, Unit-Auszug M1/M5 unverändert) | ja |
| S2 | passiv verloren spätestens W3 in ≥ 8/10 | 8/10 (L2 ×8, L4 ×2) | **9/10** (L3 ×9, L4 ×1) | ja |
| S3 | 10/10; (N) Herz Ø 50–75 %; Abwehr-Drossel Ø ≤ 20 s/Welle | 10/10, Herz **98 %**, Drossel 0 s, nie Drosselung | **10/10**, Herz Ø **71 %** (67–77 % je Seed), Abwehr-Drossel 0/0/0/5,7/0/33,5 s (Ø 6,5 s/Welle), Drosselung W4–W6 in 10/10; Speicher am Wellenende W4–W6 Ø 146/289/190 E (vorher 279/238/369) | ja |
| S3 fest | (N) ohne situatives Umschalten: Drosselung W4–W6 in ≥ 7/10 | – | fest **Abwehr**: Drosselung 9/10, aber nur **2/10 gewonnen** (Herz 1 %); fest **Schild**: Drosselung 10/10, 10/10 gewonnen, Herz 71 % | ja (Drosselung); siehe offene Punkte |
| S3 alt | Info: `bomber60`, ohne Wiederaufbau | (= S3 vorher) | 4/10 gewonnen, Herz 27 % | – |
| S4 | ≥ 8/10; (N) W4+W6 Hagel ≥ 15 % weniger Gebäude- + Herzschaden | 10/10; W1+W5 Hagel **+7 %** Gebäudeschaden | 10/10 (Turm-Variante Herz 50 %); W4 548/635, W6 374/526 → Hagel **21 % weniger**; W5 (schwärmerlastig) Turm besser 376/438 | ja |
| S4b | (N) gegen Schwärmer Turm besser | – | Gebäudeschaden Hagel 180 / Turm 141 → Turm **22 % weniger** | ja |
| S5 | Drossel W4–6 ≥ 2 × S3, Drosselung W5/W6 in ≥ 6/10, ≥ 8/10 gewonnen | keine Drosselung (S3 auch nicht) | Abwehr-Drossel W4–6 Ø **36,9 s** vs. S3 13,1 s (**× 2,8**), W5/W6 in 10/10, 10/10 gewonnen, Herz 54 %; Einnahme W4–6 4,55 vs. 6,01 E/s → Erzeuger-Kniffe **+32 %** | ja |
| S6 | 1,0–1,8 Bomben je Überflug; (N) Herz −25 … −65 % | Sockel 7: 1,00 / −51 %; Sockel 2: 0,70 / −40 % | Sockel 7: **1,50 / −64 %**; Sockel 2: **1,25 / −57 %** | ja |
| S7 | mit Hagel ≤ 60 % Herzschaden; Energie ≥ +25 % | 34 %; +1 % | 0 % (0 / 174); Energie **+6 %** (474 / 447) | teilweise |
| S8 | a) ≤ 10 %, b) ≤ 15 % je Welle; b) − a) ≥ 2 Pp | a) 14,4/11,5/10,4/9,2/9,2/9,2; b) 21,6/16,2/14,4/12,9/12,7/12,4 | a) **9,2/10,0/9,6/6,1/6,7/5,7**; b) **13,5/14,2/13,4/7,7/8,6/7,2**; Δ Ø 2,9 Pp | ja |
| S9 | S3 hält; Abwägung in ≥ 4/6 | S3 6/6; Abwägung 0/6 | S3 hält in 6/6 (10/10, Herz 66–71 %); Abwägung in **5/6** (verfehlt nur `reload` 1,55: W4+W6 11 %) | ja |
| S10 | Kniffe spätestens übernächste Ruhe ≥ 8/10, `heartRepairDeferred` 0, Kosten ≤ 35 % | 10/10, 0, 6 % | 10/10, 0, 6 % (Seed 1: `windmill`@2, `generator`@3, `reserve`2@4, `beltSlot`2@5) | ja |

**Begründungen und offene Punkte (an PO):**
- **Vorrang ist in der Sturmkante Pflicht.** Wer nie umschaltet (Standard „Abwehr vor“), verliert 8/10 (meist in W6). Das ist die
  gewollte Steigerung („M3.1-Vorrang hat Gewicht“), aber hart; mildern ginge über `hpMul` W5 1,3 oder 2 statt 3 Bomber bei 12 s in W5.
- **Situativ ≈ fest Schild.** Die Schild-Überladung (0,9 Dämpfung, auch für Gebäude in der Glut-Kuppel) ist bei gefülltem Speicher
  fast immer richtig; situatives Umschalten lohnt nur, wenn der Speicher knapp ist und kein Bomber nah ist. Das ist eine Eigenschaft
  von M3.1 (`boostAbsorb`), wegen S1 nicht angefasst.
- **S7 Energie +6 % statt +25 %:** Der Hagelturm spart der Kuppel Dämpfungskosten (0,05 E je HP); der Mehrverbrauch bleibt klein,
  der Schutz ist groß (Herz 0). Der Preis des Hagelturms ist der Sockel (kein vierter Turm) und seine Schwäche gegen Schwärmer (S4b).
- **S8:** W1–W3 (40–50 s) liegen weiter über W4–W6 (b: 13–14 % gegen 7–9 %), weil die volle Reserve ein Budget je Welle ist.
  Weiter senken ginge nur über `time.reserve` (Abschuss-Bonus, Kapazität) – das verändert das Zeitlupe-Gefühl in Mission 1, darum
  nicht angefasst.
- **G47:** W6 hat 24 Gegner gleichzeitig mit 16 Bombern (bisher 22/5) – Bildrate auf dem Pixel 7 im Playtest prüfen.
- Regressionen in `tests/unit/m4balance.test.ts`: S1-Auszug, S2, S3 (10/10, Herz 50–75 %, Drosselung W4–W6 ≥ 7/10), S4b,
  Erzeuger-Kniffe ≥ +25 %, S6.


#### 11.3.3 Nachbesserung (Lead-Playtest L1/L2, Review R1–R6, Balance B1, Leistung G47)

**Lead-Playtest**
- **L1 Touch-Gürtel verdeckt den Himmel – erledigt** (Regel in 3.4 „Nachbesserung L1“): 640×360 eingeklappt eine Reihe (Reihe des
  gewählten Platzes) + Lasche „+4“, aufgeklappt 4 s; Vorwarnung/Angriff auf allen Touch-Größen kompakt (Ring 32 px im 40-px-Tippfeld,
  ohne Lederband, Deckkraft 0,55 bis zur Berührung). Belegte Fläche oben Mitte bei 640×360 zu Fuß: 87 → 44 px Höhe (Reihe) + Lasche;
  im Kampf nur noch vier gedämpfte Ringe. Werte `belt.combatSlotPx`, `belt.combatOpacityTouch`, `belt.fold` (ersetzt
  `attackOpacityTouch` 0,75). Debug `state().belt.view` = `{ shownRows, folded, expanded, compact, tab }`. TT1/TT3 und M3 QA-T1 prüfen
  eingeklappt, aufgeklappt (Überlappung, Tippziel Lasche ≥ 40 px) und kompakt (Ring 32 px, Deckkraft 0,55).
- **L2 – erledigt:** Backend-Kennung (WebGL2/WebGPU) auf Touch nur mit `?debug`, Desktop unverändert.

**Review**
- **R1 – erledigt:** `applySave(…, inCheckpoint)` behält den vorhandenen Missions-Startstand; `saveCheckpoint` (Vorrang-Wechsel im
  Kampf) schreibt ihn mit; „Mission neu beginnen“ in einer späteren Mission ohne Startstand beginnt **dieselbe** Mission mit der
  jetzigen Insel neu (Herzstein voll), nie Mission 1. Tests: Unit „Review R1“ (Checkpoint laden, Speicher im Kampf, Neubeginn aus dem
  Startstand), E2E T8b (Neuladen im Kampf, „Welle wiederholen“, Neubeginn → Sturmkante mit Startstand-Sockeln).
- **R2 – erledigt:** `Vault.snapshot()` zählt Funken im Flug als eingelagert (Platz war beim Abflug reserviert; passt ausnahmsweise
  nichts, wird hinter den 8 Fächern angehängt und beim Laden abgelegt – nie verloren). Test: Unit „Review R2“ (Fund gesammelt +
  Relikt in der Truhe nach Laden, auch auf bestehendem Stapel und mit mehreren Funken).
- **R3 – erledigt:** Kniff-Wirkungs-/Ergebnistexte aus `TUNING.progress.kniffe` formatiert (`deNum`).
- **R4 – erledigt:** `Progress.ready`/`readyMask()` ohne Array; Herzstein-/Werkbank-Zeilen prüfen Änderungen über `Sig` (Werte statt
  Zeichenketten je Bild).
- **R5 – erledigt:** Fund-Aufbau (`progress.findLayout`, Moosfels mit einem Radius für Darstellung und Collider), Feil-Klang
  (`progress.fileSoundLift`), Funken-Ablage (`vault.spillLandShare`), zweiter Flügelkranz (`windmill.rotor2SpeedMul`), Truhen-Glimmer
  (`vault.glimmerSpin`), Wache-Glimmen (`hailTower.watchGlow`), Wache-Zielhöhe (`combat.hail.watchAimHeight`) in `tuning.ts`;
  Bot-Reichweiten im Harness als benannte Konstanten (`BOMBER_NEAR_RANGE`, `SLOW_GREEDY_RANGE` – Bot-Regeln, keine Spielwerte).
- **R6 – erledigt:** Abgedrehte Gegner (`countedOut`) zählen weder für die Bombenwache noch als Gruppennachbarn.
- **Kleinigkeiten – erledigt:** Fuß-Hinweis „1–<Plätze>“; Tafel-Bestätigung in späteren Missionen „Wirklich? Zurück zum
  Missionsbeginn“; Werkbank-Auftrag startet nicht in `lost`; `typeCount`/`atMaxCount` nur noch in `types.ts`; toter Filter in
  `m4.spec.ts` entfernt.

**B1 – „immer Schild“ war dominant (Lead-Entscheidung).** In c2391f8 war „fest Schild vor“ mit 10/10 und Herz 71 % genauso gut wie
situatives Umschalten – die Überladung (0,9 statt 0,6 Dämpfung) kostete nur Grundlast × 1,5, bei vollem Speicher also nichts.

*Gewählte Stellschraube: Die Überladung ermüdet* (`build.buildings.pylon.fatigue*`): Dauerbetrieb zählt als Last (s, gewichtet mit
dem Überladungsgrad). Bis `fatigueHold` **12 s** wirkt sie voll, dann sinkt ihr Zusatz in `fatigueFade` **6 s** auf `fatigueFloor`
**0,5** (Dämpfung 0,9 → 0,75); ohne Überladung erholt sie sich mit `fatigueRecover` **4 s/s** (nach 3 s Abwehr vor wieder frisch).
Die Grundlast × 1,5 läuft weiter. Ausgleich: Sturmkante W4–W6 `hpMul` 1,45 → **1,3** (die Dauer-Überladung trug vorher die Mission).

*Warum diese und nicht die anderen:* **Höhere Grundlast** (gemessen × 3 / 5 / 8) trifft situatives Spiel genauso – in der
Sturmkante sind fast immer Bomber nah –, ab × 5 verlieren alle Spielweisen die Mission und die knappe Festung kippt (situativ −15 %
schlechter als statisch). **Energie je abgefangenem Schaden** verteuert genau die Momente, in denen auch der situative Spieler
schaltet, und unterscheidet „immer“ nicht von „im richtigen Moment“. Die **Ermüdung** bestraft nur den Dauerbetrieb und belohnt den
Rhythmus, der sich gut anfühlt: Bomber über der Insel → Schild vor, Kuppel leuchtet auf; Welle der Schwärmer → Abwehr vor, Kuppel
erholt sich. Lesbar ohne Erklärung über das Kuppel-Leuchten (folgt der *wirksamen* Überladung `boostEff`), dazu einmal je Mission
der Toast „Überladung ermüdet – kurz Abwehr vor, dann ist sie wieder frisch“.

*Hinweis zu Beginn der Sturmkante:* Zu Beginn der ersten Vorwarnung in Mission 2 kommt einmal je Missionsbeginn (Toast-Warteschlange,
direkt hinter dem Vorwarnungs-Toast mit Vorrang) „Bomber über der Insel: Schild vor [V] – die Überladung ermüdet, dazwischen Abwehr
vor“ (`missions.m2.prioHintTime` 5 s).

*Aktiver Spieler im Harness (Regel `active`, ersetzt „Schild vor bei Bomber ≤ 60 m oder Speicher ≥ 40 %“):* Schild vor, solange eine
Bombe fällt oder ein Bomber ≤ 25 m (horizontal) vom Herz ist; ist die Überladung ermüdet, Abwehr vor, bis die Last ≤ 50 % von
`fatigueHold` ist (`ACTIVE_RULE`). Robustheit der Regel (nur Reichweite variiert): 20 m 10/10 · 76 %, 25 m 10/10 · 73 %, 30 m
10/10 · 72 %, 35 m 10/10 · 76 %, 45 m 10/10 · 69 %.

**Messtabelle B1** (Seeds 1–10, Herz am Ende in % von 800; „vorher“ = c2391f8):

| Szenario | Ziel | vorher | nachher | erfüllt |
|---|---|---|---|---|
| M2 situativ (`active`, S3) | 10/10, Herz 50–75 % | 10/10, 71 % | **10/10, 73 %** (66–77) | ja |
| M2 fest Schild | situativ ≥ +10 Pp oder ≥ +2 Siege | 10/10, 71 % (Δ 0) | 10/10, **38 %** (26–48) → **Δ 35 Pp** | ja |
| M2 fest Abwehr („nie umschalten“) | darf verlieren | 2/10, 1 % | 8/10, 12 % (Δ 61 Pp) | ja |
| M2 M3.1-Regel `bomber60` (Info) | – | 10/10, 70 % | 10/10, 43 % (hält zu lange – ermüdet) | – |
| knappe Festung (M3.1 6.4) | situativ ≥ 15 % besser als beste statische | Abwehr 144 / Schild 187 / situativ 69 → 52 % | Abwehr 144 / Schild 206 / situativ 73 → **49 %** | ja |
| M3.1 M1 passiv | verliert W5 ≥ 8/10 | 10/10 | **10/10** (bitgleich, keine Kuppel) | ja |
| M3.1 M5 aktiv `bomber60` | 10/10, Herz ≥ 40 % | 10/10, 67 % (min 57) | **10/10, 65 %** (min 55) | ja |
| M3.1 M6 nie umschalten | Abstand ≥ 10 Pp | 37 % → Δ 30 Pp | 37 % → **Δ 27 Pp** | ja |
| M3.1 Vorwarnzeit (Tabelle 6.4.2) | ≥ 8 s überall | kürzeste wie vorher | unverändert bis auf M4 Festung Schild ab Vorwarnung, Abwehr: min 22,9 → 11,6 s; alle ≥ 8 s, nie ohne Vorwarnung | ja |
| M3.1 M9 Robustheit | M1/M5 halten | M5 61–66 % | M5 59–63 % | ja |

**Folgen für die M4-Ziele (Nachmessung erneut, `npm run balance -- tests/sim/m4.test.ts`):**

| # | Ziel | nachher (11.3.3) | erfüllt |
|---|---|---|---|
| S1 | ~~bitgleich~~ (aufgegeben, Lead) – M3.1-Ziele halten | M1 bitgleich, Rest siehe Tabelle B1 | ja |
| S2 | passiv verloren bis W3 ≥ 8/10 | 9/10 (L3 ×9, L4 ×1) | ja |
| S3 | 10/10, Herz 50–75 %, Abwehr-Drossel Ø ≤ 20 s | 10/10, 73 %, Abwehr-Drossel 0/0/0/0/0/9,8 s, Drosselung W4–6 in 8/10 | ja |
| S3 fest | (N, Nachmessung) Drosselung W4–6 ≥ 7/10 | Schild 6/10, Abwehr 3/10 – **ersetzt** durch das B1-Ziel (feste Stellung verliert jetzt am Herz, nicht an der Energie) | ersetzt |
| S4 | ≥ 8/10; W4+W6 Hagel ≥ 15 % weniger | 10/10 (Herz 18 %); Hagel **18 %** weniger | ja |
| S4b | gegen Schwärmer Turm besser | Turm 22 % weniger Gebäudeschaden | ja |
| S5 | Drossel × ≥ 2, W5/W6 ≥ 6/10, ≥ 8/10 gewonnen | × 3,9; 10/10; **8/10** gewonnen (Herz 17 %); Erzeuger-Kniffe +32 % | ja (knapp) |
| S6 | 1,0–1,8 je Überflug; Herz −25 … −65 % | Sockel 7 1,50 / −64 %, Sockel 2 1,25 / −57 % (unverändert) | ja |
| S7 | ≤ 60 %; Energie ≥ +25 % | 0 %; +6 % (unverändert) | teilweise (wie 11.3.2) |
| S8 | a) ≤ 10 %, b) ≤ 15 %, Δ ≥ 2 Pp | a) max 10,0 %, b) max 14,2 %, Δ 3,1 Pp; Siege a) 5/10 b) 5/10 (Info: ohne Erzeuger-Kniffe wie S5 knapp) | ja |
| S9 | S3 hält; Abwägung ≥ 4/6 | S3 hält 6/6 (10/10, 65–75 %); Abwägung 5/6 (verfehlt `reload` 1,55: 13 %) | ja |
| S10 | ≥ 8/10, 0, ≤ 35 % | 10/10, 0, 6 % | ja |

Regressionen: `tests/unit/m4balance.test.ts` (S1-Auszug neu gefasst, B1 situativ vs. feste Stellung), `tests/unit/m31energy.test.ts`
(Ermüdung: voll bis 12 s, Abfall auf 0,5, Erholung), `tests/unit/m3balance.test.ts` (M5, knappe Festung) unverändert grün.

**G47 Leistung (Mission 2 Welle 6, 24 Gegner gleichzeitig – 16 Bomber + 8 Schwärmer, Pool laufend aufgefüllt –, 2 Hageltürme,
Kuppel, Automaten):** Playwright `advanceQuiet` (voller Spiel-Tick ohne Zeichnen: Simulation, Kampf, Hagel, Ansichten, HUD),
Chromium/SwiftShader im Container, 6 Blöcke à 300 Ticks: **Ø 0,45–0,82 ms/Tick**, Spitzen 2,1–4,2 ms. Reines Harness (Node, nur
Systeme): ≈ 0,03 ms/Tick. Unter der Grenze 1,5 ms – keine Optimierung nötig; die Bildrate auf dem Pixel 7 bleibt Playtest (Zeichnen).

#### 11.3.4 QA-Nachbesserung (QA-Bericht `docs/qa/M4.md`, F1–F7; Lead-Entscheidungen)

**K1 Felsnase (F1–F3) – neu gestaltet.** Bisher lag die innere Hälfte der Scheibe *unter* dem Inselrand (Jetpack stieß an die
Oberseite), der natürliche Lauf über die Kante flog hinaus, Gegensteuern zog darunter, und „Space + W“ drückte sich unter den Rand
(11,5 s, Treibstoff 0,02). Jetzt: eine **Felskerbe** – senkrechte Felswand, deren Außenfläche am weitesten Randpunkt im Bereich der
Nase liegt (`IslandData.rimReach`), Krone `wallTopDrop` 0,3 m unter Randhöhe (von oben unter dem Gras verborgen); der Felskegel ist
dort (± `notchHalfDeg` 14°) auf den Rand zurückgenommen, damit nichts über der Nase hängt. Die Scheibe (r 3,2 m, `inset` 0,7 m in
der Wand) reicht ≈ 5,7 m nach außen. Folgen: Die ganze begehbare Fläche liegt außerhalb von Rand und Felskegel; wer gegensteuert,
stößt an die Wand und rutscht auf die Nase; „Space + W“ steigt an der Wand entlang über den Rand. Maße in
`progress.finds[K1].ledge` (`radius`, `inset`, `wallThickness`, `wallMargin`, `wallTopDrop`, `notchHalfDeg`; `out` entfällt).
Messung (QA4-1/QA4-1b, echte Eingabe, Anlauf 4 m innerhalb der Kante, Kante 28,81 m, Wand 28,98 m, Außenrand 34,68 m):

| Anlauf | Landung (r) | | Rückweg „Space + W sofort“ (Treibstoff voll) | Zeit | Treibstoff |
|---|---|---|---|---|---|
| W gehalten | 32,98 m ✓ | | vom Landepunkt (W gehalten) | 1,40 s | 0,67 |
| W nach dem Abgang los | 29,68 m ✓ | | vom Wandfuß | 1,37 s | 0,68 |
| S kurz (≈ 0,15 s) | 29,72 m ✓ | | vom Außenrand | 1,80 s | 0,54 |
| S gehalten | 29,35 m ✓ (an der Wand hinab) | | Außenrand, erst senkrecht, dann W | 3,3 s | 0,05 |

Jetpack senkrecht von fünf Stellen (Wandfuß Mitte/links/rechts, Mitte, Außenrand): nie Decke, immer über Randhöhe und zurück.
Grenzen (bewusst): Sprint oder Sprung über die Kante (≈ 35–36 m) fliegt über die Nase hinaus → Respawn wie bisher. Entdeckung:
Bei normaler Kamera ist die Nase vom Rand aus nicht zu sehen, erst beim steilen Blick hinab; das Klingeln (12 m) bleibt der Hinweis.

**F4 – erledigt:** Last und Ermüdung der Überladung zählen nur, wenn eine fertige, eingeschaltete Kuppel steht
(`BaseSim.hasActiveDome`); ohne Kuppel kein Toast „Überladung ermüdet“, der Hinweis „einmal je Mission“ bleibt aufgespart.
**F5 – erledigt:** „Mission neu beginnen“ in Mission 1 setzt die Hinweise „einmal je Mission“ (Sturmkante, Ermüdung) zurück wie
Mission 2 und jeder Missionsbeginn.
**F6 – Entscheidung: Ein Fund ist ein dauerhafter Erkundungsfund** (12 „Speichern bei Kniff gefunden“ gilt auch im Kampf).
`BaseSim.collectFind` trägt Fund + Stufe in Checkpoint und Missions-Startstand nach (`recordFindIn`, Rest unverändert), im Kampf
wird sofort der Checkpoint gespeichert; der frische Neubeginn von Mission 1 behält Funde (`keepFinds`, gelernt, nicht ausgebaut).
Format v4 unverändert – keine Migration nötig (alte Stände ohne Fund: die Rolle liegt einfach noch da). Relikte im Kampf bleiben wie
in M3 (Checkpoint) – sie sind Bau-Ressource der Welle, kein Wissen.
**F7 – Texte:** (a) Spezifikation folgt dem Spiel: „Fassung“ mit Stufenzahl wie alle Kniffe (eine Benennung je Kniff, Stufe als
Zahl – Toasts, Werkbank und Herzstein-Zeile bleiben einheitlich). (b) Ausgegraute Werkbank-Zeilen zeigen „Werkbank belegt ·
Wirkung · Kosten · Dauer“ der richtigen Stufe (läuft Fassung 1, zeigt Fassung 2/2 „Stapel bis 9 · 60 E · 14 s“; Debug-Zeile ebenso).
(c) Gürtel und Truhe voll: „Gürtel voll und Truhe voll – Relikt verbauen oder ablegen“. (d) Touch: „Überladung ermüdet –
Vorrang-Symbol oben links tippen: kurz Abwehr vor, dann ist sie wieder frisch“; Desktop/Gamepad weiter mit [V]/[View].
(e) „Kniff gelernt“ nur, wenn die Welle wirklich eine Stufe gab (`waveEnd.learned`).

**Abgleich mit dem Original:** Wie das Vorbild versteckte Inhalte unter oder an Inseln platzierte und ob Funde einen Rückschlag
überdauerten, ist **unbekannt** (keine Quelle, 14). Übernommen wird nur das Genre-Prinzip „Erkundung wird dauerhaft belohnt“; die
Felskerbe ist eigene Gestaltung.

Tests: Unit `tests/unit/m4qafix.test.ts` (F4, F6 – scheitert ohne den Fix –, F7b/c/e); E2E QA4-1/-1b (K1 neu, ohne `test.fail`),
QA4-3b/-4/-5b ohne `test.fail`, QA4-5b zusätzlich „Welle wiederholen“/„Mission neu beginnen“, QA4-7/-9/-10/-T3 prüfen die Texte.
Prüfung: `npm run typecheck` fehlerfrei; `npm test` 286/286 (19 Dateien); volle E2E-Suite lokal (`?webgl`, ohne CI) 183/183.
Balance (`npm run balance`, Seeds 1–10) **unverändert** gegenüber 11.3.3 – F4 betrifft nur Stände ohne Kuppel: M3.1 M1 passiv
10/10 verloren, M5 10/10 · 65 % (min 55 %), M6 37 %, knappe Festung Abwehr 144 / Schild 206 / situativ 73 → 49 %; M4 S2 9/10,
S3 10/10 · 73 %, fest Schild 38 %, fest Abwehr 8/10 · 12 %, S4 10/10 (Hagel 18 % weniger), S5 8/10, S6 1,25/1,50, S8 10,0/14,2 %,
S10 10/10. K1 hat auf die Balance keinen Einfluss (Harness ohne Felsnase).

---

## 12. Speicherstand (Version 4)

Schlüssel bleibt `driftholm.save.v1`. **Version 4** = Version 3 plus:
```json
{
  "version": 4,
  "progress": {
    "learned": { "beltSlot": 2, "stack": 1, "reserve": 1 },
    "done": { "beltSlot": 1, "reserve": 1 },
    "job": { "id": "beltSlot", "level": 2, "progress": 0.42, "drawn": 14.7, "held": false },
    "found": ["K1"]
  },
  "vault": [{ "key": "turret:glut", "n": 2 }, null, null, null, null, null, null, null],
  "missionId": "m2",
  "missionsWon": ["m1"],
  "missionStart": { "…": "vollständiger v4-Stand ohne missionStart/checkpoint" }
}
```
- **Abgeleitet, nicht gespeichert:** Gürtel-Platzzahl, Stapellimit, Reserve-Kapazität/-Aufladen (2.2). Der Reserve-Füllstand wird
  wie bisher nicht gespeichert; nach dem Laden ist die Reserve voll.
- Gürtel-Array hat die Länge der freigeschalteten Plätze (5…8); Stapel > Limit werden beim Laden in die Truhe bzw. als abgelegte
  Relikte verschoben (nie gelöscht, Grenze `maxDropped`).
- **Speichern:** zusätzlich bei Kniff gelernt/gefunden, Auftrag Start/Ende/Abbruch, Ein-/Auslagern, Missionsstart. **Funde sind
  dauerhaft (11.3.4 F6):** Ein Fund wird sofort auch in den Kampf-Checkpoint und den Missions-Startstand eingetragen (nur `found` +
  eine gelernte Stufe) und im Kampf als Checkpoint gespeichert; „Welle wiederholen“, Neuladen und „Mission neu beginnen“ (auch der
  frische Neubeginn von Mission 1) behalten ihn. Format unverändert v4, keine Migration.
- **Migration v3 → v4:** `wavesDone ≥ 3` oder gespeicherte Reserve-Kapazität ≥ 8 → `reserve` learned = done = 1 (bereits
  erhaltene +2 s bleiben); für bereits überstandene Wellen von Mission 1 werden ihre Kniffe als **gelernt** (nicht ausgebaut)
  nachgetragen; bei `phase = 'won'` erscheint das Truhenhaus-Relikt am Herzstein. Gürtel mit > 5 Plätzen aus Debug-Ständen →
  `beltSlot` learned = done = Plätze − 5. `missionId = 'm1'`, `missionStart` = null (Neubeginn = frisch wie bisher).
- **Härtung:** `done ≤ learned ≤ levels`, unbekannte Kniff-IDs verworfen, `job` nur bei `learned > done` und passender Stufe,
  `progress`/`drawn` geklemmt; Truhe genau 8 Fächer, Stapel ≤ Limit (Überschuss → abgelegt); `found` nur bekannte IDs;
  `missionId` nur aus `missions.order`; `missionStart` ohne Verschachtelung, rekursiv geprüft, sonst verworfen.
- `?test` startet frisch, speichert nicht (außer `?save`) – unverändert.

---

## 13. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().progress` | `{ learned: {…}, done: {…}, job: { id, level, progress, drawn, held } \| null, found: [], ready: n }` |
| `state().belt` | zusätzlich `{ slotCount, stackLimit, locked (Anzahl), layout: { rows, cols }, rects: [{ slot, x, y, w, h, locked }] }` |
| `state().vault` | `{ socket (−1 ohne), slots: [{ key, n } \| null × 8], open (Leiste in der Bauansicht zeigt Truhe) }` |
| `state().hail` | `[{ socket, auto, reload, target: 'bomb' \| 'group' \| 'swarmer' \| 'bomber' \| null, watch (Bombenwache), bursts, bombsDowned, starved }]` |
| `state().workbench` | `{ open, rows: [{ id, level, cost, time, disabled, reason }], hovered }` |
| `state().mission` | zusätzlich `{ id: 'm1' \| 'm2', name, missionStart: bool }` |
| `state().timeScale.reserve` | zusätzlich `{ max, regen }` (abgeleitet) |
| `learnKniff(id, n = 1)`, `completeKniff(id, n = 1)` | lernen bzw. sofort ausbauen (ohne Energie) |
| `startKniff(id)`, `cancelKniff()` | Auftrag wie über die Tafel |
| `workbenchOpen()`, `workbenchTap(row)` | Tafel öffnen / Zeile wählen (Touch-Simulation) |
| `vaultGive(key, n)`, `viewStoreToggle()`, `vaultTap(slot)` | Truhe füllen, Leiste umschalten, Fach antippen |
| `dropBomb({ x, z, y? })` | Bombe ohne Bomber erzeugen (Hagelturm-Tests) |
| `startMission('m1' \| 'm2')` | Mission mit Ruhe beginnen (schreibt `missionStart`) |
| `victoryChoice('next')` | neuer Tafel-Knopf „Weiter: Sturmkante“ |
| `findKniff(id)` | Fund-Kniff aufsammeln (ohne Weg) |
| Touch | `press('TouchStoreToggle')`, `beltTap(slot)` jetzt 0–7 |

---

## 14. Abgleich mit dem Original

**Grundsatz dieses Kapitels (PO):** Beschrieben werden nur **allgemeine Genre-Mechaniken**. Keine Namen, Figuren, Inhalte,
Gebäudenamen, Grafik, Musik oder UI des Vorbilds; alle Begriffe in Driftholm („Kniff“, „Werkbank“, „Gürtelöse“, „Truhenhaus“,
„Hagelturm“, „Sturmkante“) sind eigen. **Quellenlage:** keine neue Recherche; es gelten die Auszüge aus M2 11 und M3.1 9
(nur Suchergebnis-Auszüge, Handbuch nicht lesbar). Vieles ist **unbekannt**.

| Mechanik (allgemein) | Vorbild / Genre | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Inventar wächst mit dem Fortschritt | Im Vorbild wuchs die Zahl der Trageplätze offenbar im Spielverlauf (M2 11 [Q5, Q6, Q9], mehrere unsichere Quellen); **wie** sie wuchs, ist **unbekannt**. Genre-üblich: Plätze als Belohnung. | wachsende Platzzahl als Belohnung | zusätzlich **Stapellimit** als zweite Achse; Ausbau kostet Energie (Entscheidung statt automatischer Belohnung); gesperrte Plätze sind sichtbar |
| Lagergebäude | Genre-Standard in Aufbauspielen; ob das Vorbild eines hatte: **unbekannt** | Lager als Gebäude auf einem Bauplatz | Lager nimmt Überlauf von überall auf und erlaubt Bau direkt daraus – weniger Laufarbeit, aber kostet einen knappen Sockel |
| Gebäudestufen / Verbesserungen | Eine unsichere Fan-Quelle nennt stufenabhängige Bau-/Reparaturkosten (M3.1 9 [N1]) – Hinweis auf Gebäudestufen, Details **unbekannt** | Verbesserungen gegen Ressource | **global je Gebäudetyp** statt je Gebäude (keine Verwaltung je Sockel, Zerstörung kostet keinen Ausbau), eine Werkbank für alles |
| Belohnung je Kampfabschnitt | Genre-Standard (Wellen-/Missionsbelohnungen); im Vorbild: **unbekannt** | feste Belohnungen je Welle | Mischung aus festen Belohnungen (planbar) und versteckten Funden (Erkundung, ESSENCE 5: Erkunden als Reiz) |
| Luftabwehr mit Flächenwirkung | Genre-Standard (Turmverteidigung, Insel-Action); ein Luftabwehr-Gebäude ist in der GDD ohnehin vorgesehen; Details im Vorbild **unbekannt** | Flächenabwehr gegen Gruppen | eigenes Gebäude mit **Bombenabwehr** und „Bombenwache“ als lesbare Rolle; Kosten im Kreis Abwehr (M3.1) |
| Stärkere Energieerzeugung | Im Vorbild gab es Kraftwerke/Erzeuger (M2 11 [Q5, Q7]); Ausbau: **unbekannt** | Erzeuger als Schlüssel der Wirtschaft | Ausbau als Kniff, damit der Energiedruck aus M3.1 eine Antwort bekommt, die man sich verdient |
| Zeitsteuerung | Im Vorbild **nicht belegt** (M2 11) | – | eigene Mechanik; jetzt mit ausbaubarer Reserve |
| Mehrere Missionen nacheinander | Genre-Standard; Kampagnenstruktur des Vorbilds im Detail **unbekannt** | Missionsfolge mit übernommener Insel | Missions-Startstand statt Neustart der ganzen Kampagne (Frust vermeiden, GDD 5) |
| Schild-Überladung ermüdet (11.3.3 B1) | Ob das Vorbild Schilde überladen oder ermüden ließ: **unbekannt** (keine Quelle). Genre-üblich: begrenzte Spezialfähigkeiten mit Abklingzeit/Hitze | begrenzte Dauer einer starken Abwehr | weiche Ermüdung statt harter Abklingzeit (kein Abschalten, nur Wirkung sinkt; Erholung durch Umschalten) – macht den Vorrang zur wiederkehrenden Entscheidung statt zur Dauerstellung |

Übernommen werden nur Mechaniken; Formen, Symbole, Klänge, Begriffe und HUD sind eigen (ESSENCE 6.5, ART-DIRECTION).

---

## 15. Auswirkung auf bestehenden Code

| Datei | Änderung |
|---|---|
| `src/config/tuning.ts` | 10.1; `WaveReward` um `{ kind: 'kniff'; id }`, `WaveDef.rewards` als Liste; Typen `KniffId`, `BuildingType` + `vault`, `hailTower` |
| neu `src/systems/progress.ts` | Kniffe (learned/done), abgeleitete Werte, Auftrag (Energie über `BaseSim` Kreis Wartung, `held` im Kampf), Funde – DOM-frei, Unit-testbar |
| neu `src/systems/vault.ts` | 8 Fächer, Überlauf-Reihenfolge Gürtel → Truhe → Boden, Ein-/Auslagern, Verteilen bei Zerstörung |
| neu `src/turret/hailTower.ts` | Zielwahl, Bombenwache, Salve, Splitterschaden – gemeinsam für Spiel und Harness |
| `src/systems/belt.ts` | Platzzahl/Stapellimit aus `progress`; `addSlot()`; gesperrte Plätze in der Auswahl überspringen |
| `src/systems/base.ts` | neue Gebäudetypen, `maxCount`, Werkbank-Auftrag als Wartungsverbraucher, Erzeuger-Faktoren, Kapazität, Hagel-Schüsse über `shotStarved`/Kreis Abwehr |
| `src/systems/combat.ts` | Splitterschaden, Bomben abfangen (Ereignis `bombIntercepted`) |
| `src/systems/mission.ts` | Missionsliste, `rewards` als Liste, Kniff-Belohnung, Missionsfolge, `missionStart` |
| `src/systems/buildingMenu.ts`, `buildView.ts` | Herzstein-Zeilen `workbench`/`mission`; Werkbank-Tafel; Truhen-Leiste, `maxCount`-Grund „Nur ein Truhenhaus“ |
| `src/systems/time.ts` | Reserve-Kapazität/Aufladen aus `progress` |
| `src/systems/save.ts` | Version 4, Migration v3, Härtung (12) |
| `src/input/input.ts`, `touch.ts` | `viewStoreToggle`, Truhe-Reiter, Knopf „Einlagern/Auslagern“, Gürtel 0–7 |
| `src/ui/hud.ts`, `src/style.css` | 8 Felder mit Sperre, Layout-Rechnung 3.4 (`belt-2row`), Toast-Lage, Werkbank-Tafel, Medaillon-Hammer, Sieg-Tafel-Knöpfe |
| `src/world/` | Modelle Truhenhaus, Hagelturm (Instancing der Salven), Kniff-Rolle, Felsnase K1, Werkbock am Herzstein, zweiter Flügelkranz, Druckkessel |
| `src/audio/audio.ts` | Salve, Hagelprasseln, Bombe abgefangen, Rollen-Klingeln, Werkbank-Feilen |
| `src/main.ts` | Debug-API 13, Missionsfolge |
| `tests/sim/harness.ts` | 11.1 |
| Tests | M3 C17 (W3 → Kniff statt +2 s), C19 (Sieg-Tafel drei Knöpfe), B53/M3.1 E19 (Gürtel 8 Felder, Layout 3.4); Unit-Goldwerte M1-Belohnungen |

---

## 16. Abnahmekriterien

`?test&webgl`, Mission per Debug gestartet, `setSeed(1)`, Zeitangaben Simulationszeit, sofern nicht anders angegeben.

**Kniffe und Werkbank**

| ID | Kriterium | Sollwert |
|---|---|---|
| G1 | Frischer Stand: `progress.learned`/`done` leer; `belt.slotCount` 5, `stackLimit` 3, Reserve 6 s / 0,2 s/s; HUD zeigt 8 Gürtelfelder, davon 3 gesperrt (`belt.locked` = 3) | ja |
| G2 | Ende M1 Welle 1: Energie +30 (gedeckelt), `learned.beltSlot` = 1, Toast „Kniff gelernt …“ genau 1× nach „Welle 1 überstanden“; Ende Welle 3: `learned.reserve` = 1, `reserve.max` bleibt 6 | ja |
| G3 | Herzstein-Menü: Zeilen `['repair', 'workbench', 'close']` (in `won` zusätzlich `mission`); Werkbank-Tafel zeigt genau die Kniffe mit `learned > done` mit Stufe, Kosten, Dauer | ja |
| G4 | `beltSlot` Stufe 1 bei vollem Speicher: fertig nach 8,0 s ± 1 Frame, Energie −20,0 ± 0,1 E (Einnahmen herausgerechnet); danach `slotCount` 6, Platz 6 nicht mehr gesperrt, Glocke, Toast | ja |
| G5 | Zweiter Auftrag während eines laufenden: Zeile ausgegraut „Werkbank belegt“, Bestätigen ändert nichts | ja |
| G6 | Auftrag zählt als Verbraucher im Kreis Wartung (`circles.maintenance.users` ≥ 1, `demand` ≈ cost/time ± 5 %); bei `setEnergy(0)` und nur Grundstrom läuft er mit der Einnahme weiter (Fortschritt > 0 nach 10 s), nie „pausiert“ | ja |
| G7 | Eintritt `warning` mit laufendem Auftrag: `job.held = true`, Weiche-Sanduhr +1, Energieabzug durch den Auftrag 0 bis Wellenende (auch bei `setPriority('maintenance')`); Zeile `workbench` ausgegraut „Werkbank ruht im Kampf“; in `calm` läuft er ohne Eingabe weiter, Fortschritt erhalten ± 0,01 | ja |
| G8 | Abbrechen bei 50 %: +50 % der gezogenen Energie ± 0,1 E, `learned` unverändert, `job` = null | ja |
| G9 | `learnKniff('beltSlot', 2)`: nach Ausbau Stufe 1 bleibt die Zeile mit Stufe 2/3, 35 E, 10 s | ja |
| G10 | K1: Felsnase bei 170° ± 2°, Oberseite 6 ± 0,3 m unter Randhöhe, `grounded` auf ihr; Bot-Skript Sprung über die Kante + Jetpack erreicht sie in 10/10, Rückweg auf die Insel 10/10; Aufsammeln → `learned.beltSlot` +1, Rolle weg, nach Neuladen (`?test&save`) weiter weg | ja |
| G11 | K2 auf Mooszahn r = 9 ± 0,3 m / 300° ± 2°: Aufsammeln → `learned.regen` = 1; Rolle hat keine Lichtsäule; Klingeln ab ≤ 12 m (`state().audio`) | ja |
| G12 | Abgeleitete Werte: `completeKniff` beltSlot ×3 → `slotCount` 8; stack ×2 → `stackLimit` 9; reserve ×2 → 10 s; regen → 0,3 s/s; windmill → Kristall-Windrad bei `setWind(1)` +1,875 ± 0,01 E/s; generator → Kristall-Generator +1,8 ± 0,01 E/s, Kapazität +150 je Generator | ja |

**Gürtel und Layout**

| ID | Kriterium | Sollwert |
|---|---|---|
| G13 | Tasten 6–8 öffnen die Bauansicht mit freigeschaltetem Platz; gesperrter Platz: keine Bauansicht, Hinweis höchstens 1× je 3 s Echtzeit; Steuerkreuz ←/→ überspringt gesperrte | ja |
| G14 | Nach `stack` Stufe 1: Stapellimit 5, 6. Aufnahme derselben Art scheitert („Stapel voll“), Anzeige „n/5“; bestehende Stapel bleiben; Truhe übernimmt das Limit | ja |
| G15 | Neuer Platz hängt rechts an; Plätze 1–5 behalten Inhalt und Position | ja |
| G16 | **Touch 640×360**, zu Fuß in `calm` und in `attack` mit Randmarkern: Gürtel 2 × 4 (Reihe 1 = Plätze 1–4), **eingeklappt eine Reihe + Lasche, aufgeklappt 4 s beide Reihen (L1)**; im Kampf Ring 32 px, Deckkraft 0,55; jedes Feld ≥ 40 × 40 px; Abstand ≥ 4 px (Bounding-Box) zu Pause, Zeitschalter, Weiche (auch aufgeklappt in Zeitlupe mit Prognose-Text), Energieleiste inkl. Wellenzeile und Kerben-Symbolen, Herz-Medaillon, Trefferbox, Kontextknopf (längster Text, Breite ≤ 160 px), „⚙“, Toast, Feuer/Sprung/Zoom/Turm-Knöpfen; Randmarker ≥ 56 px | ja |
| G17 | **Touch 844×390 und Pixel 7 quer (863×360):** Gürtel einreihig 8 Felder (keine Lasche), im Kampf kompakt wie G16, gleiche Prüfungen wie G16 | ja |
| G18 | Layout konstant: Feld-Rechtecke (`belt.rects`) vor und nach `completeKniff('beltSlot', 3)` gleich (± 0 px); `belt.layout` ändert sich nur bei Größenänderung | ja |
| G19 | Touch-Bauansicht (alle drei Größen), mit Truhenhaus: Leiste einreihig unten mit Reiter „Truhe“, Abstand ≥ 12 px zu „Ablegen/Einlagern“ und „Bauen ✓“; Kamerahöhe ≤ 50 m; kein Sockel-Marker unter einem Bedienelement; kleinster Sockelabstand ≥ `touchHitPx` | ja |
| G20 | Touch: Gebäudemenü oder Werkbank-Tafel offen → Gürtel ausgeblendet; Tafel überlappt ✕ und Kontextknopf nicht; Zeilen ≥ 48 px; Toast bei 640×360 zu Fuß bei `top` ≥ Gürtel-Unterkante + 6 px | ja |
| G21 | Desktop 1280×720 und 1024×768: einreihig 8 × 60 px unten Mitte, überlappt weder Infofeld der Bauansicht noch Toast noch Gamepad-Hinweis; bei 960×520 skaliert 0,8 | ja |

**Truhenhaus**

| ID | Kriterium | Sollwert |
|---|---|---|
| G22 | Werte 30 E / 8 s / 180 HP, Energiebilanz ± 0; zweites Truhenhaus-Relikt: alle Sockel `unsuitable`, Grund „Nur ein Truhenhaus“, `build()` → false | ja |
| G23 | Überlauf: Gürtel voll (andere 5 Arten), fertiges Truhenhaus mit Platz → Aufsammeln auf Mooszahn gelingt, nach 2,0 s ± 1 Frame in `vault.slots`, Toast „Gürtel voll – Relikt zur Truhe“; Truhe voll → Verhalten wie B8 | ja |
| G24 | Kristall-Rückkehr und Abriss-Rückgabe bei vollem Gürtel landen in der Truhe; Truhe voll → abgelegt am Sockel (M2 B11) | ja |
| G25 | Bauansicht: F / X (Gamepad) / Reiter schalten `vault.open`; Bau aus der Truhe zieht 1 aus dem Fach, nicht aus dem Gürtel; Einlagern/Auslagern verschiebt genau 1 Relikt; Auslagern bei vollem Gürtel verweigert mit Hinweis; ohne Truhenhaus kein Reiter, `drop` = Ablegen wie M2 | ja |
| G26 | Zerstörung bei 12 Relikten in der Truhe: 12 abgelegte Relikte ≤ 2,5 m + 0,2 um den Sockel, Gesamtzahl erhalten; Kristall-Relikt des Truhenhauses nach 20 s ± 1 Frame zurück | ja |

**Hagelturm**

| ID | Kriterium | Sollwert |
|---|---|---|
| G27 | Werte 45 E / 10 s / 220 HP; E-Tippen öffnet Gebäudemenü `['auto', 'repair', 'demolish', 'close']`, kein Einsteigen; Turmwechsel Q/Tab überspringt ihn | ja |
| G28 | Gruppe aus 4 eingefrorenen Schwärmern (Abstand 3 m) 30 m vor dem Hagelturm: erste Salve ≤ 1,0 s, Abstand `reload` (1,4) ± 0,02 s; jede Salve trifft ≥ 3 Schwärmer; Schaden `damage` (12) bei ≤ 2,0 m, 50 % ± 0,3 bei 4,5 m, 0 bei 4,7 m; je Salve −`energyPerBurst` (5) E aus Kreis Abwehr | ja |
| G29 | Reichweite: Gruppe bei 48 m oder bei 6 m → keine Salve | ja |
| G30 | `dropBomb` aus 28 m über dem Herz, Hagelturm geladen: Bombe abgefangen (`bombsDowned` +1) in 10/10, kein Herzschaden; Bomber-Überflug (Türme Automatik aus): ≥ 1 von 3 Bomben abgefangen in 10/10 Seeds, Herzschaden je Überflug ≤ 110 | ja |
| G31 | Bombenwache: Bomber 40 m vom Herz, Schwärmer-Gruppe in Reichweite, keine Bombe → keine Salve (`watch = true`); Bomber 60 m → Salve auf die Gruppe | ja |
| G32 | Notbetrieb: Kreis Abwehr darf nicht zahlen → Salvenabstand 2 × `reload` (2,8) ± 0,05 s, 0 E (`starved = true`); Bomber-Treffer `damage` × 0,5 (6) | ja |
| G33 | Glut-Hagelturm: Salvenabstand 1,05 s, HP 330 | ja |
| G34 | Vorwarnung M3.1: Hagel-Schussbedarf geht in die Prognose ein (Unit: Salven aus 2 Hageltürmen + 2 Automaten → Stufe 2 ≥ 8 s vor der Abwehr-Drosselung) | ja |

**Zeit, Erzeuger, Missionen**

| ID | Kriterium | Sollwert |
|---|---|---|
| G35 | Nach `reserve` ×2 und `regen`: 10,0 s Zeitlupe → automatisch Normal (± 1 Frame); Aufladen 0,3 s/s nach 1,5 s; Abschuss-Bonus gedeckelt bei 10 s | ja |
| G36 | M1-Belohnungen laut 8.1 (Energie, Kniffe, Relikte in `dropped()` ≤ 3 m vom Herz); W5 legt Glut-Pylon **und** Kristall-Truhenhaus ab | ja |
| G37 | Sieg-Tafel M1: drei Knöpfe; `victoryChoice('next')` → `mission.id = 'm2'`, `calm` 150 s, Bauten/Gürtel/Truhe/Kniffe/Energie unverändert (± 0,1 E); „Weiter bauen“ → Herzstein-Zeile `mission` startet M2 nach Bestätigung | ja |
| G38 | M2 Wellen 1–6 erzeugen genau die Gruppen aus 8.2 (Anzahl, Typ, Zeitversatz ± 1 Frame, Richtung ± 5°); gleichzeitig nie mehr als `maxEnemies` (24), wartende Gruppen erscheinen nach | ja |
| G39 | M2 Belohnungen laut 8.2; nach Welle 6 `won`, Sieg-Tafel „Die Sturmkante hält“ mit zwei Knöpfen | ja |
| G40 | „Mission neu beginnen“ in M2 → Stand = `missionStart` (Sockel, Gürtel, Truhe, Kniffe, Energie ± 0,1); in M1 wie M3 C6 | ja |

**Speicher, Balance, Regression, Leistung**

| ID | Kriterium | Sollwert |
|---|---|---|
| G41 | v4 speichern/laden (`?test&save`): Kniffe, Auftrag (Fortschritt ± 0,01, `drawn` ± 0,1), Truhe, Funde, `missionId`, `missionStart`; Platzzahl/Stapellimit/Reserve stimmen mit den Kniffen überein | ja |
| G42 | Migration v3 (Welle 3 überstanden) → `reserve` learned = done = 1, Kniffe von W1 als gelernt; v3 in `won` → Truhenhaus-Relikt am Herzstein; Bauten/Gürtel erhalten | ja |
| G43 | Härtung: `done > learned`, `learned > levels`, unbekannte IDs, Truhe mit 20 Fächern, Stapel 50, `missionId 'x'`, verschachtelter `missionStart` → begrenzt bzw. verworfen, kein Fehler, nichts gelöscht außer über `maxDropped` | ja |
| G44 | Balance S2, S3, S6 erfüllt (Unit `m4balance`); ~~S1 bitgleich~~ → M1 bitgleich, M3.1-Ziele M1/M5/M6/Entscheidung halten, B1 situativ ≥ beste feste Stellung + 10 Pp (11.3.3) | ja |
| G45 | Balance S4, S5, S7–S10 erfüllt bzw. Abweichung mit Begründung in 11.3 dokumentiert | Messung |
| G46 | Regression: M1 A1–A16, M2 B1–B62, M3 C1–C61 (C17/C19 angepasst), M3.1 E1–E34 (E19 mit 8 Feldern) bestanden | ja |
| G47 | Leistung M2 Welle 6 (24 Gegner gleichzeitig, 2 Hageltürme, Salven): Desktop-Referenz 60 FPS, Smartphone ≥ 45 FPS bei 1×; Partikel ≤ `maxParticles`; Spiel-Tick ohne Zeichnen ≤ 1,5 ms (gemessen 11.3.3) | Playtest |
| G48 | Spielgefühl: Fortschritt fühlt sich verdient an; Werkbank ist eine echte Wahl gegen Bau/Reparatur; 8er-Gürtel am Handy treffsicher; Hagelturm und Bombenwache sind ohne Erklärung lesbar | Playtest |

---

## 17. E2E-Plan

Neue Dateien `tests/e2e/m4.spec.ts` (Desktop/Gamepad), `tests/e2e/m4-touch.spec.ts` (Touch); Hilfsfunktionen für
Bounding-Box-Prüfungen aus `m3-qa-helpers.ts` wiederverwenden (gleiche Liste der Bedienelemente + `#belt .slot`, Werkbank-Tafel,
Truhe-Reiter).

| # | Ablauf | Kriterien |
|---|---|---|
| T1 | Frischer Stand → `startWave(1, { skipWarning: true })`, `killAllEnemies()` → Toasts in Reihenfolge, Herzstein-Menü öffnen (E), Werkbank, Zeile Gürtelöse bestätigen, 8 s `advance` → Platz 6 frei, Taste 6 öffnet Bauansicht | G2–G4, G13 |
| T2 | Auftrag starten, `setMissionPhase('warning')` → `held`, Energie unverändert über 10 s, Weiche-Sanduhr; zurück `calm` → fertig | G7 |
| T3 | Abbrechen, zweiter Auftrag gesperrt, Stufen-Zeile | G5, G8, G9 |
| T4 | K1: `teleport` an den Rand bei 170°, Sprung + Jetpack-Skript, Landung, Aufsammeln, Rückweg (10 Läufe in Unit/Harness-Variante, 1 Lauf E2E mit Screenshot) | G10 |
| T5 | Truhenhaus bauen (`giveRelic('vault')`), Gürtel füllen, auf Mooszahn Relikt aufsammeln → Funke zur Truhe; Bauansicht F/Reiter, Bau aus der Truhe, Ein-/Auslagern; `damage` bis Zerstörung → Relikte verteilt | G22–G26 |
| T6 | Hagelturm `build(7, 'hailTower', 'crystal', { instant: true })`, `setEnemyAI(false)`, Gruppe spawnen → Salventakt und Schaden; `dropBomb` → abgefangen; Bombenwache; `setEnergy(0)` → Notbetrieb | G27–G33 |
| T7 | `completeKniff` alle → Werte; Zeitlupe 10 s; Windrad/Generator-Einnahme | G12, G35 |
| T8 | M1 durch `startWave(5)`+`killAllEnemies` gewinnen → Sieg-Tafel drei Knöpfe, `victoryChoice('next')` → M2; Wellen 1–6 Gruppen prüfen; „Mission neu beginnen“ → `missionStart` | G36–G40 |
| T9 | Speicher: v4 schreiben/laden, v3-Stände (Welle 3, `won`) migrieren, manipulierte Stände | G41–G43 |
| T10 | Desktop-Layout 1280×720, 1024×768, 960×520: Gürtel-Rechtecke, keine Überlappung mit Infofeld/Toast | G21 |
| **Touch** | | |
| TT1 | 640×360 (`hasTouch`, `?test&webgl`): zu Fuß `calm` → `belt.layout` 2 × 4, Bounding-Box-Prüfung aller Elemente; `setTimeScale('slow')` → Weiche aufgeklappt, erneut prüfen; `startWave(5)` mit Randmarkern (Gegner hinter der Kamera) → prüfen | G16 |
| TT2 | 844×390 und Pixel 7 quer: einreihig; gleiche Prüfungen | G17 |
| TT3 | Rechtecke vor/nach `completeKniff('beltSlot', 3)` gleich; Tippen auf gesperrten Platz 7 → Hinweis, kein `buildView.open`; nach Freischalten öffnet `beltTap(6)` (Platz 7) | G13, G18 |
| TT4 | Bauansicht mit Truhenhaus (alle drei Größen): Leiste + Reiter unten, Abstände, Kamerahöhe ≤ 50 m, Marker frei; `press('TouchStoreToggle')` → Truhe; Knopf „Auslagern“ | G19, G25 |
| TT5 | Herz-Medaillon antippen (≤ 2,6 m) → Menü → Werkbank-Zeile antippen; Gürtel ausgeblendet; Tafel neben ✕/Kontextknopf ohne Überlappung; Toast-Lage | G20 |
| TT6 | Turm und Gleiter: Gürtel ausgeblendet, M3 C46/QA-T1 weiter grün | G46 |
| TT7 | Screenshots je Größe (zu Fuß, Bauansicht, Werkbank) in `tests/e2e/screenshots/m4-*` für den Playtest | G48 |

---

## 18. Risiken

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| 2 × 4-Gürtel bei 640×360 belegt oben Mitte 87 px | weniger Sicht nach oben zu Fuß | nur zu Fuß sichtbar, gedimmt nach 4 s (50 %), im Angriff 75 %, in Turm/Gleiter weg; Playtest-Frage 19.3; Ausweichplan: Reihe 2 klappt erst bei Berührung von Reihe 1 auf (nicht Standard, weil ein Tipp mehr) |
| Hagelturm dominiert (effizient gegen Gruppen **und** Bomben) | Kuppel/Türme verlieren Sinn | S4/S6/S7/S9 mit klaren Ober- und Untergrenzen; Stellschrauben 10.2; Bombenwache kostet ihn Schwärmer-Feuer |
| Kniff-Kosten zu niedrig → keine Entscheidung; zu hoch → Herz-Reparatur leidet | Werkbank wird Pflicht-Klick oder Frust | S10 misst Kosten gegen Ruhe-Einnahme; Kosten gemeinsam skalierbar |
| Überlauf in die Truhe „von überall“ macht den Gürtel bedeutungslos | Gürtel-Entscheidungen verschwinden | Truhe nur 8 Fächer mit gleichem Stapellimit, kostet einen Sockel; Playtest-Frage 19.4 |
| Speicher v4: abgeleitete Werte statt gespeicherter, Migration aus v3 | verlorene Plätze/Relikte bei alten Ständen | Migration trägt verdiente Kniffe nach, nichts wird gelöscht (Überschuss → Truhe/Boden); G42/G43 |
| Mission 2 mit 24 Gegnern + Salven auf dem Handy | Bildrate < 45 FPS | Salven/Funken über bestehende Partikel-Pools und Grenzen (Touch 150), Instancing; G47 früh auf dem Pixel 7 messen |
| Regressionen in M3/M3.1-Tests durch Belohnungs-Liste und Herzstein-Menü | rote Altlasten | S1 bitgleich, C17/C19 gezielt angepasst, Belohnungen nur über Kniffe |
| K1 unter dem Inselrand schwer zu sehen/erreichen | Fund bleibt unentdeckt oder Absturz-Frust | Klingeln ab 12 m, Felsnase breit (r 2,2 m), Respawn wie M1; Playtest-Frage 19.5 |
| Umfang (9 Punkte) | Verzug | Reihenfolge der Umsetzung: (1) Kniffe + Werkbank + Gürtel/Layout, (2) Zeit/Erzeuger, (3) Truhenhaus, (4) Hagelturm, (5) Mission 2 – jede Stufe ist für sich spielbar und testbar |

---

## 19. Offene Fragen an den Product Owner (Standard ist entschieden)

1. **Kniffe sofort lernen, an der Werkbank mit Energie ausbauen** – oder sollen Wellen-Belohnungen sofort wirken (einfacher, aber
   ohne Entscheidung)? Standard: Werkbank, weil sie die Energie-Entscheidung zwischen den Wellen stärkt.
2. **Werkbank ruht im Kampf** – einverstanden, oder darf man im Kampf ausbauen (dann im Kreis Wartung mit Vorrang)? Standard: ruht.
3. **Gürtel 2 × 4 bei 640 px** oben Mitte – stört es beim Laufen? Alternative: zweite Reihe klappt erst bei Berührung auf.
   Standard: 2 × 4 immer sichtbar (gedimmt).
4. **Truhe nimmt Überlauf von überall auf** (auch auf Mooszahn) – zu bequem? Alternative: nur auf der Heimatinsel. Standard: überall
   (Handy-Komfort), Preis ist der Sockel.
5. **Ein Fund unter dem Inselrand (K1)** – schönes Geheimnis oder zu versteckt? Standard: mit Klingeln ab 12 m.
6. **Hagelturm nicht bemannbar** – oder soll man ihn auch selbst lenken können? Standard: nur Automatik (kein neues Steuerschema).
7. **Gesperrte Gürtelplätze sichtbar** – Ansporn oder Unruhe? Standard: sichtbar, gedimmt mit Schloss.
8. **Mission 2 mit 6 Wellen** (≈ 12–13 min Echtzeit) – Länge passend für eine Handy-Sitzung? Standard: ja.
