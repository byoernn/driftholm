# M3 – Kampf

**Ziel:** Die Insel wird verteidigt. Himmelsräuber greifen in **angekündigten Wellen** an, zwischen den Wellen bleibt Zeit
zum Bauen und Reparieren. Der **Herzstein** in der Inselmitte ist das, was der Spieler schützt: fällt er, ist die Mission
verloren. Türme feuern **von selbst** (Energie pro Schuss), der Spieler entscheidet, wo er selbst eingreift: im Turm, im
**Gleiter** oder als Baumeister mit Schildkuppel und Reparatur. Die Zeitsteuerung wird im Kampf zur begrenzten
Denkpause. Hauptgerät des Product Owners ist das **Smartphone im Querformat**; Touch, Maus/Tastatur und Gamepad sind gleichwertig.

Alle Werte sind **Vorschläge für `src/config/tuning.ts`** (neue Blöcke `heart`, `enemies`, `waves`, `mission`, `combat`,
`glider`; Änderungen in `build.buildings.turret`/`pylon`, `time`, `save`). Einheiten wie M2: Energie **E**, Zeiten s,
Winkel Grad, Polarwinkel `atan2(z, x)`. Alle Kampfzeiten laufen in **Simulationszeit** (skaliert mit dem Zeitfaktor, M2 6.4),
sofern nicht „Echtzeit“ steht.

---

## 1. Umfang

**Drin**
- **Herzstein** in der Inselmitte mit HP, sichtbarem Zustand, Reparatur über das Gebäudemenü; Niederlage bei HP 0.
- **Zwei Gegnertypen:** Schwärmer (greifen Türme/Gebäude an), Bomber (greifen den Herzstein an).
- **Mission „Erste Wacht“**: 5 Wellen mit Ruhephase, Vorwarnung und Angriff; Sieg nach Welle 5; Relikt-/Energie-Belohnungen.
- **Automatisch feuernde Türme** (Zielwahl, Vorhalt, halbe Feuerrate, Energie pro Schuss); bemannt = voller Turm wie M2.
- **Schildkuppel wirksam:** dämpft Schaden im Inneren, kostet dafür Energie.
- **Schaden an Gebäuden**, Zerstörung und Reparatur nach M2-Regeln.
- **Gleiter** an einem festen **Startsteg**: besteigen, Arcade-Flug, MG, Autopilot zurück, Abspringen, Nachbau.
- Zeitsteuerung im Kampf: Schnell gesperrt, Zeitlupe begrenzt (+ Reserve-Bonus für Abschüsse), automatische Zeitlupe in der Bauansicht.
- Kampf-HUD (Herz-Medaillon, Wellen-Zeile, Richtungspfeile, Sieg/Niederlage-Tafel), Kampfklänge, einfache Kampftrommel.
- Speicherstand Version 3 mit **Wellen-Checkpoint**.
- Debug-API für Gegner, Wellen, Herzstein, Gleiter.

**Explizit NICHT drin (vorgemerkt)**
- Entermannschaft, Luftschiff-Boss, Flakturm, Hangar, Reparaturschrein, Leitstand, Reisen (M4/M5).
- Handwaffe/Fähigkeit der Figur; die Figur zu Fuß wird **nicht** beschossen und hat keine HP (M4).
- Gleiter-Raketen (RMB/LT) – Taste bleibt frei (M4).
- **Gürtel-Erweiterungen, Lager-Gebäude** (M4, siehe M2 5.2) – Wellen belohnen in M3 nur mit Relikten, Energie, Zeitreserve.
- Schwierigkeitsgrade im Menü (nur Multiplikatoren in `tuning.ts`, 9.4), Tastenbelegungs-Menü (M4), Musik-Stems (M5).

---

## 2. Herzstein (`TUNING.heart`)

| Größe | Wert |
|---|---|
| Ort | Heimatinsel-Mitte (0, 0), steht auf dem Boden (`heightAt(0, 0)`) |
| HP | **800** (`hp`) |
| Collider | Zylinder r = 1,4 m, h = 3,2 m; Deko hält 4 m Abstand (`clearRadius`, in `decorateIsland`-`avoid`) |
| Reichweite E | wie Sockel (`build.interactRange` 2,6 ab Bezugsradius 1,4) |
| Reparatur | **25 HP/s**, **0,05 E je HP** (voll von 0: 40 E in 32 s); Energie über M2 3.3 Schritt 4, gleichrangig mit Bauten |
| Regeneration | keine (nur Reparatur) |

**Zustand sichtbar (diegetisch zuerst):** Ein Bernstein-warmer Stein in einer gedrechselten Holz-Messing-Wiege, von Wurzeln
umfasst, schwebt 0,4 m über der Wiege und dreht sich langsam (12°/s). Licht pulsiert: bei vollen HP 0,5 Hz warm-gold;
mit sinkenden HP linear bis **1,6 Hz** und Farbe Gold → Orange `#ff8a3c` → Signalrot `#c8452f`.
Risse (leuchtende Nähte) erscheinen in **3 Stufen** bei < 66 %, < 33 %, < 15 % (`crackStages`). Unter 25 % (`lowWarn`):
leises Knarzen der ganzen Insel alle 4 s und Mini-Shake 0,05 (nur zu Fuß/Turm). Treffer: weißer Lichtblitz 0,1 s + tiefer Gong.

**Gebäudemenü am Herzstein** (E/Y tippen, Touch Kontextknopf „⚙ Herzstein“): Infokopf „Herzstein · HP 512 / 800 · Welle 3/5“,
Zeilen `['repair', 'close']`. Reparatur-Kosten-Text „≈ 14 E“. Abriss gibt es nicht.

**Niederlage:** HP 0 → Kapitel 4.5. Der Herzstein kann nicht auf andere Weise zerstört werden; Absturz der Figur ist kein Verlust.

---

## 3. Gegner – Himmelsräuber (`TUNING.enemies`)

### 3.1 Formsprache (eigen, ART-DIRECTION Leitsatz 6)
Kalt und kantig gegen die warme Insel: **Schiefermetall** `#3b4a5c`/`#5e6f86`, straffe dunkle Segelhaut `#2a2f3d`,
Leuchtnähte in kaltem Türkis `#5ff0e0`. Keine Insekten, keine organischen Formen, keine Figuren aus anderen Spielen.
Prozedural, Low-Poly, **InstancedMesh je Typ** (Draw-Calls: höchstens +6 für Gegner, Geschosse, Bomben).
- **Schwärmer:** schmaler Pfeilkörper (2,2 m) mit zwei rautenförmigen Segelflügeln, türkises „Auge“ vorn, Leuchtspur hinten.
- **Bomber:** schwerer, sechseckiger Rumpf (7 m) unter einem facettierten, dunkel-violetten Tragkörper (`#4a3d63`), Bombenschacht glüht türkis, wenn er wirft. Langsames Pendeln.

### 3.2 Werte

| | Schwärmer (`swarmer`) | Bomber (`bomber`) |
|---|---|---|
| HP | **30** | **480** (Balance 9.5; vorher 300) |
| Fluggeschwindigkeit | **16 m/s** | **6 m/s** |
| Wenderate | 140°/s | 25°/s |
| Trefferkugel (Rumpf + Flügelansatz, 9.5) | r = **1,1 m** (vorher 1,4 – umschloss das ganze Modell) | r = **2,5 m** (vorher 3,0) |
| Ziel | nächster fertiger **Turm**; sonst nächstes Gebäude (auch Baustelle); sonst Herzstein. Neu wählen, wenn Ziel zerstört | **Herzstein** (immer) |
| Angriff | Bolzen: alle **1,5 s**, **6 Schaden**, 45 m/s, Lebensdauer 3 s, ab ≤ 30 m Abstand | Bomben: Abwurf mit Vorhalt, **3 je Überflug** im Abstand 0,35 s, **6 je Bomber** (dann Abflug) |
| Schaden | 6 je Bolzen (Treffer am Ziel-Collider) | **50** je Bombe (9.5; vorher 40), voll bis 1,5 m Abstand zur Collider-Oberfläche, linear auf 30 % bei 4,0 m (`bombRadius`) |
| Beute (Energie) | **+2 E** | **+10 E** |
| Zeitreserve-Bonus | +0,25 s | +1,0 s |

**Verhalten Schwärmer:** Anflug in Gruppenformation (Abstand 4 m) bis 60 m vor das Ziel, dann **Kreisen** um das Ziel in
14–22 m Radius und 4–10 m über Zielhöhe, mit zufälligen Kursschwenks (Ausweichen alle 1,2 ± 0,4 s, ±25°). Feuert, wenn
das Ziel im 20°-Kegel vor ihm liegt. **Gleiter-Aggro:** Ist der Gleiter in der Luft und ≤ 40 m entfernt, wechselt jeder
Schwärmer mit 30 % Wahrscheinlichkeit (einmal je 3 s geprüft) auf den Gleiter. Fliegt nie tiefer als 3 m über Gelände
(Bodenstrahl voraus, 4 Hz).

**Ausweichen der Schwärmer (9.5):**
- **Weben im Anflug:** Der Kurs pendelt sinusförmig um den Formationskurs, **±25°** (`weaveDeg`), Periode je Schwärmer zufällig
  **1,6–2,6 s** (`weavePeriodMin/Max`), Phase zufällig – die Formation fliegt nicht mehr wie an der Schnur gezogen.
- **Unter Feuer:** Fliegt ein Spielergeschoss (Turm, Automatik, Gleiter) näher als **6 m** (`threatRadius`) vorbei oder trifft, gilt der
  Schwärmer **0,5 s** als bedroht (`threatMemory`) und weicht **sofort** aus: im Anflug kehrt er die Webrichtung um (Kurs springt auf
  die Gegenseite), beim Kreisen schlägt er einen neuen Kursschwenk zur Gegenseite (½…1 × 25°) und eine neue Bahnhöhe (4–10 m) ein.
  Danach Sperre **0,9 ± 0,3 s** (`evadeInterval`, `evadeJitter`). Die Bahn bleibt im 14–22-m-Band (C9).

**Verhalten Bomber:** Fliegt in **28 m über Herzstein-Oberkante** gerade auf den Herzstein zu. Abwurf, wenn der
vorhergesagte Aufschlagpunkt (Bombe erbt die Horizontalgeschwindigkeit, Fallzeit √(2·28/24) ≈ 1,53 s, Vorhalt ≈ 9 m)
≤ 3 m vom Herzstein liegt. Danach 60 m weiterfliegen, wenden (Wenderate 25°/s ≈ 7 s Kurve), zweiter Überflug.
Nach 6 Bomben dreht er ab und verschwindet bei 260 m (zählt als „entkommen“, nicht als Abschuss).
**Bomben** sind Objekte (Kugel r = 0,6 m, 1 HP): ein **bemannter** Turm oder der Gleiter kann sie abschießen; automatische Türme zielen nicht auf Bomben.

### 3.3 Feindgeschosse
Bolzen und Bomben sind sichtbare, gepoolte Objekte (Bolzen: türkis leuchtende Raute mit kurzer Spur). Treffer prüfen
gegen Gebäude-Collider (Sockel-Zylinder aus M2), Herzstein-Collider, Gleiter (Kugel r = 1,5 m) und Gelände (Bombe explodiert
bei Bodenkontakt). Die Figur zu Fuß ist **kein** Ziel und wird nicht getroffen (1).

### 3.4 Schaden an Gebäuden
Gebäude-HP aus M2 2.1. HP 0 → Zerstörung nach M2 5.6 (Kristall kehrt nach 20 s zurück, Glut verloren). Baustellen haben
HP = Fortschritt × max HP (mind. 20); zerstörte Baustelle: Relikt zurück wie Bauabbruch, gezogene Energie verloren.
Ein Turm, in dem der Spieler sitzt, wird zerstört → Spieler steigt automatisch aus (Ausstiegspunkt M1), Toast „Turm zerstört!“.

---

## 4. Wellen und Mission (`TUNING.waves`, `TUNING.mission`)

### 4.1 Ablauf

```
 Ruhe (calm) ──► Vorwarnung (warning, 15 s) ──► Angriff (attack) ──► Ruhe … ──► nach Welle 5: Sieg (won)
                                                     │ Herzstein HP 0
                                                     ▼
                                               Niederlage (lost)
```

| Phase | Dauer | Was passiert |
|---|---|---|
| `calm` | vor Welle 1: **150 s**; danach **90 s** (`calmFirst`, `calmBetween`) | Bauen, Reparieren, Erkunden, Schnell erlaubt. Wellen-Zeile zeigt Countdown. |
| `warning` | **15 s** (`warningTime`) | Signalhorn (3 Stöße), Richtungs-Marker für jede Gruppe der Welle, Zeit fällt auf Normal (7.1), **Checkpoint** wird geschrieben (10). |
| `attack` | bis alle Gegner besiegt/entkommen, höchstens **180 s** (`attackTimeout`) | Gruppen erscheinen zu ihren Zeitpunkten in 220 m Entfernung, 18–45 m Höhe, aus ihrer Richtung. Nach Timeout drehen alle Übrigen ab (zählt als überstanden). |
| Wellenende | sofort | Toast „Welle 2 überstanden“, Belohnung (4.3), Horn weich (1 Stoß), Kampftrommel klingt in 4 s aus. |
| `won` | dauerhaft | Sieg-Tafel (4.5), danach **freies Spiel** ohne Wellen. |
| `lost` | bis zur Wahl | Niederlage-Sequenz und -Tafel (4.5). |

Ein Gegner gilt als **aktiv**, solange er existiert. `enemiesActive = phase ∈ {warning, attack}` (für Zeitsteuerung und autoSlow).
Übungsballons werden in `warning`/`attack` ausgeblendet und erscheinen in `calm`/`won` wieder (keine Verwechslung mit Gegnern).

### 4.2 Wellen der Mission „Erste Wacht“ (`TUNING.waves.list`)

Richtung = Polarwinkel, **aus dem** die Gruppe kommt. Zeit = Sekunden nach Angriffsbeginn.

| Welle | Gruppen (Zeit · Richtung · Inhalt) | gesamt | Belohnung |
|---|---|---|---|
| 1 | 0 s · 200° · 4 Schwärmer | 4 S | **+30 E** |
| 2 | 0 s · 60° · 6 S; 8 s · 60° · 1 Bomber | 6 S, 1 B | Relikt **Glut-Generator** |
| 3 | 0 s · 300° · 4 S; 0 s · 120° · 4 S; 10 s · 300° · 1 B; 10 s · 120° · 1 B | 8 S, 2 B | **Zeitreserve +2 s** Kapazität (6 → 8 s) |
| 4 | 0 s · 20° · 5 S + 1 B; 20 s · 200° · 5 S + 2 B | 10 S, 3 B | Relikt **Kristall-Geschützturm** |
| 5 | 0 s · 90° · 6 S + 1 B; 15 s · 250° · 6 S + 2 B; 35 s · 160° · 2 S + 1 B | 14 S, 4 B | Relikt **Glut-Schildpylon** + Sieg |

Höchstens **18 Gegner** gleichzeitig (Welle 5) – Grenze `combat.maxEnemies` = 24 lässt Luft für Debug/Tests.
**Relikt-Belohnungen** erscheinen als **abgelegtes Relikt** (M2 5.2) schwebend 2,5 m neben dem Herzstein mit Lichtsäule und
Toast „Belohnung: Glut-Generator – am Herzstein“ – so gibt es nie ein Problem mit vollem Gürtel.
Zufall (Kursschwenks, Höhe, Aggro) über einen **seedbaren RNG** (`mission.seed`, Debug `setSeed`), damit Tests deterministisch sind.

### 4.3 Missionsbeginn
- Frischer Spielstand: Phase `calm`, Countdown 150 s läuft **sofort**. Hinweis-Toast beim Start: „Räuber sind unterwegs – erste Welle in 2:30. Bau deine Verteidigung!“.
- Bestehender M2-Spielstand (Migration, 10): Gebäude bleiben, Mission beginnt ebenfalls bei `calm` 150 s, Herzstein voll.
- Welle 1 ist mit den zwei vorgebauten Türmen allein im Automatikbetrieb zu überstehen (5.4) – Einsteiger werden nicht überrollt.

### 4.4 Sieg
Nach Welle 5 → `won`: Sieg-Tafel „Die Insel hält stand“ mit Werten (Räuber besiegt / entkommen, Gebäude verloren,
Herzstein-HP, Spielzeit), Knöpfe **„Weiter bauen“** (freies Spiel, keine Wellen bis M4) und „Mission neu beginnen“.

### 4.5 Niederlage
1. Herzstein HP 0 → Zeit sofort Normal, dann **Niederlage-Sequenz 2,5 s Echtzeit** in 0,3× (verbraucht **keine** Reserve):
   Kamera fährt in 0,6 s auf eine Totale des Herzsteins, Risse gleißen, Insel bebt (Shake 0,4), Licht wird weiß.
2. Alle Gegner und Geschosse verschwinden, Eingaben außer der Tafel ruhen.
3. Tafel „Der Herzstein ist zerbrochen“ mit zwei Knöpfen (Touch ≥ 64 px hoch; Gamepad ↑/↓ + A; Tastatur ↑/↓/Enter, Maus):
   - **„Welle N wiederholen“** (vorausgewählt): lädt den **Checkpoint** vom Beginn der Vorwarnung dieser Welle (10) und startet die Vorwarnung neu.
   - **„Mission neu beginnen“**: frischer Missionsstand (Wellen 0, Herzstein voll, Spielstand wie bei `?fresh`). Bestätigungsfrage, weil Bauten verloren gehen.

---

## 5. Türme im Kampf

### 5.1 Automatikbetrieb (`TUNING.combat.autoTurret`)
Jeder fertige, **nicht bemannte** Turm mit `auto = true` (Standard) bekämpft Gegner selbst:

| Größe | Wert | Begründung |
|---|---|---|
| Reichweite | **75 m** (Turmdrehpunkt → Gegner) | deckt von r = 14 m aus die ganze Insel plus Anflugschneise |
| Zielwahl | alle 0,25 s: nächster Gegner in Reichweite, Sichtlinie frei (1 Strahl gegen Insel-Collider), Neigung im Turmbereich (−25…55°). **Vorrang Bomber**, sobald ein Bomber ≤ 45 m (horizontal) vom Herzstein ist | Spieler muss die Schwärmer selbst abfangen, wenn die Türme auf Bomber gehen |
| Ausrichten | gleiche `rotateTurret`-Dynamik wie bemannt (Trägheit, 110°/s), aber in **Simulationszeit** | Zeitlupe verlangsamt Automaten wie die Welt |
| Vorsteuerung | Winkelrate des Zielpunkts (aus zwei Schritten desselben Ziels geschätzt, × `feedForward` = 1) wird der Drehrate aufgeschaltet; bei Zielwechsel neu | ohne sie läuft der Turm einem Schwärmer, der ihn in 18 m umkreist (≈ 50°/s), um ω/`aimGain` ≈ 8° hinterher und kommt nie unter die Feuerfreigabe – ein einzelner Turm konnte sich nicht selbst verteidigen (9.5) |
| Vorhalt | Abfangpunkt mit `projectileSpeed` 140 m/s und Zielgeschwindigkeit (eine Iteration) | |
| Streuung | ±1,2° (gleichverteilt, Kegel) | Automaten sind brauchbar, nicht perfekt |
| Feuerfreigabe | Zielfehler < 3° | |
| Schussabstand | `fireInterval` × **2** = 0,22 s (≈ 4,5 Schuss/s) | bemannt = doppelte Feuerrate → Bonus, nicht Pflicht |
| Hitze | wie bemannt (0,027/Schuss, Glut × 0,7) → überhitzt nach 38 Schuss = 8,4 s Dauerfeuer | |
| Energie | **0,25 E/Schuss**; bei `stored < 0,25` feuern Automaten **gar nicht** (Notbetrieb nur bemannt, M2 3.3) | Energie-Spannung: ohne Strom schweigen die Automaten |
| Geschossschaden | **10** je Treffer (bemannt wie automatisch) | |

Gebäudemenü am Turm bekommt die Zeile **„Automatik an / aus“** (`auto`), Reihenfolge `['enter', 'auto', 'repair', 'demolish', 'close']`
(M2-Zeilen-IDs beibehalten). Ausgeschaltet spart Energie; Zustand wird gespeichert. HUD über dem Turm: kleines Zahnrad-Symbol, wenn Automatik aus.

### 5.2 Bemannt
Unverändert M2 (volle Feuerrate, Notbetrieb, Turmwechsel). Neu: Treffer auf Gegner zeigen Treffermarker (Kreuz, 0,15 s) +
`sfx.hit()`; Abschuss: großer Marker, Explosion, **Hit-Stop 40 ms** (Echtzeit-Einfrieren der Simulation) nur bei Bomber-Abschuss.
Zielhilfe Gamepad/Touch im Turm: Geschosse werden innerhalb eines **2°-Kegels** zum nächsten Gegner hin gelenkt (`aimAssistDeg`).

### 5.3 Schildkuppel (wirksam)
- **Regel:** Schaden an einem Ziel (Gebäude, Herzstein, Gleiter am Steg), dessen Mittelpunkt in einer **eingeschalteten und
  versorgten** Kuppel liegt, wird um **60 %** (`pylon.absorb`) verringert. Mehrere Kuppeln stapeln nicht.
- **Kosten:** je abgefangenem HP **0,05 E** (`pylon.absorbCost`), dem nächstgelegenen Pylon belastet. Reicht der Speicher nicht,
  schaltet sich der Pylon nach M2 3.3 Schritt 2 ab (Toast „Schild abgeschaltet – keine Energie“).
- **Radius neu: 15 m** (statt 12; Glut 19,5 m). **Begründung:** Die Kraftlinien-Sockel 3 und 6 liegen 14 m von der Inselmitte;
  mit 12 m könnte keine Kristall-Kuppel den Herzstein schützen – die wichtigste Kampfentscheidung (Schild über das Herz) wäre unmöglich.
  15 m deckt Herzstein (1 m Rand) und je zwei Nachbarsockel (Sockel 3 → 2: 11,8 m, → 4: 10,7 m).
- **Bild/Klang:** Geschoss oder Bombe durchquert die Kuppel → an der Durchtrittsstelle ein warmer Nahtlinien-Ring (0,3 s) und ein
  weiches „Stoff-Plopp“; Kuppel atmet bei Treffern kurz heller.
- Bomben/Bolzen fliegen **durch** die Kuppel (sie stoppt nichts); sie dämpft nur. Einfach erklärbar und testbar.

---

## 6. Gleiter (`TUNING.glider`)

### 6.1 Startsteg und Besteigen
- **Startsteg:** fester Holzsteg (kein Sockel), am Inselrand in Richtung **345°**: Fußpunkt bei `edge(345°) − 2,5 m`, 6 m lang
  nach außen über den Rand ragend, 1,2 m breit, mit Messing-Startschiene. Collider begehbar. Deko-`avoid` r = 5 m.
- Ein Gleiter. Am Steg (`docked`) liegt er auf der Schiene. **Besteigen:** E/Y tippen bzw. Touch-Kontextknopf „Gleiter fliegen“,
  wenn die Figur ≤ 3,0 m vom Gleiter und ≤ 2,0 m Höhenunterschied hat. Kontext-Hinweis `[E] Gleiter fliegen`.
- **Start:** Kamerawechsel 0,35 s (M1), dann **1,5 s Startlauf** automatisch: beschleunigt auf der Schiene auf Reisegeschwindigkeit,
  hebt mit +10° ab; Steuerung ab dem Abheben (Eingaben während des Startlaufs werden ignoriert).
- **Gleiter-Modell (eigen):** Segeltuch-Deltaflügel (Spannweite 6 m) auf Holzrippen, Messing-Gondel mit Propeller hinten,
  cremeweiß mit rotbraunem Flickstreifen – Werkstatt-Look der Insel, klar unterscheidbar von den kalten Räubern.

### 6.2 Flugmodell (Arcade, keine Strömungsabrisse)
Zustand: Position, Geschwindigkeit `v` (skalar, entlang Nase), Gier `yaw`, Nick `pitch`, Kurvenlage `bank` (optisch + Kurve).
Eingabe `steer.x` (Kurve, −1…1), `steer.y` (Nicken), `throttle` (−1…1), `boost`, `fire`.

| Größe | Wert |
|---|---|
| Geschwindigkeit | min **14**, Reise **24**, max **34**, Boost **46 m/s** |
| Schub | Zielgeschwindigkeit ändert sich mit `throttle` × **10 m/s²** (bleibt stehen, wenn losgelassen); `v` folgt mit 8 m/s² |
| Schwerkraft-Tausch | `v += −9 · sin(pitch) · h` (Steigen bremst, Sturzflug beschleunigt), danach auf [min, max bzw. Boost] begrenzt → **nie unter 14 m/s** |
| Nicken | bis **75°/s** bei voller Auslenkung; Nickwinkel begrenzt auf ±70° (keine Loopings, Kamera bleibt ruhig) |
| Kurve | Kurvenlage-Ziel = `steer.x` × **50°**; Gierrate = **70°/s** × sin(bank)/sin(50°) |
| Auto-Level | ohne Eingabe gehen `bank` und `pitch` exponentiell auf 0: Zeitkonstante **0,6 s** (`autoLevel: 'normal'`), 0,25 s (`'strong'`), aus (`'off'`, nur Bank geht mit 2 s zurück) |
| Boost | **3 s** Vorrat, lädt mit 0,33 s/s (leer → voll in 9 s) nach 1 s ohne Boost; FOV +8° |
| HP | **120**; Bolzen-Treffer 6. Bei < 30 % raucht der Gleiter |
| Kollision | Kugel r = 1,2 m, Shape-Cast gegen Inseln/Gebäude/Herzstein je Schritt: Aufprall → Geschwindigkeitsanteil ins Hindernis gespiegelt, Nase +15°, **15 Schaden**, 0,4 s Steuerung gedämpft. Kein Absturz durch Aufprall, nur durch HP 0 |
| Flugraum | Radius **320 m** um die Heimatinsel, Höhe −60…+140 m (relativ Herzstein). Außerhalb: „Warnwind“ dreht den Gleiter mit 60°/s zurück, Hinweis „Zu weit draußen“ |

**Kamera:** Verfolger an einer Feder: 9 m hinter, 2,6 m über dem Gleiter, Blick 20 m voraus; Schärfe 6 (Echtzeit), FOV 68° (+8 Boost),
Windlinien ab 30 m/s. Kamera-Shake bei Treffer 0,15.

### 6.3 Waffe: Bord-MG
| Größe | Wert |
|---|---|
| Schussabstand | 0,09 s (≈ 11 Schuss/s), zwei Läufe abwechselnd |
| Schaden | **6** je Treffer |
| Geschoss | 180 m/s, Lebensdauer 1,6 s, Konvergenz 60 m voraus |
| Hitze | 0,025/Schuss (40 Schuss ≈ 3,6 s), Abkühlung nach 0,3 s mit 0,8/s, überhitzt bis 0,35 |
| Energie | **keine** (Kosten des Gleiters sind Risiko, Zeit und Nachbau) |
| Zielhilfe | Kegel **4°** bei Gamepad/Touch, **1,5°** bei Maus (`aimAssistDeg`) – lenkt Geschosse zum nächsten Gegner im Kegel |

Fadenkreuz: Messingring in Konvergenzentfernung; über Gegnern im Kegel färbt es sich warm.

### 6.4 Zurück, Abspringen, Zerstörung, Nachbau
- **Autopilot** (R / B / Touch „⌂“): fliegt mit Reisegeschwindigkeit eine Anflugkurve zum Steg und landet (Ziel: 2 s Ausrollen auf
  der Schiene), dann Aussteigen neben dem Steg. Jede Lenkeingabe > 0,5 bricht den Autopiloten ab. Dauer ≈ Abstand / 24 m/s + 4 s.
- **Abspringen** (E / Y / Kontextknopf „Abspringen“): nur wenn der Gleiter horizontal über der Heimatinsel und ≤ 20 m über Grund ist.
  Figur erscheint 1,5 m unter dem Gleiter mit dessen halber Geschwindigkeit und **vollem Jetpack**; der leere Gleiter fliegt per
  Autopilot allein zum Steg. Außerhalb dieses Bereichs: Hinweis „Zum Abspringen tief über die Insel fliegen“.
- **Zerstörung** (HP 0): Explosion, Figur wird an der Stelle mit vollem Jetpack ausgeworfen (fällt sie ins Nichts → Respawn nach M1).
  Gleiter wird am Steg **nachgebaut: 30 E über 20 s** (Energie wie Bau, M2 3.3 Schritt 4), Gerüst am Steg.
- Zeitsteuerung, Pause und Herzstein-Niederlage gelten auch im Flug. Bauansicht/Gebäudemenü sind im Flug gesperrt.

### 6.5 Steuerung Gleiter

| Aktion | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Lenken (Kurve/Nicken) | Maus: virtueller Stick (Mausweg 160 px = volle Auslenkung, zentriert sich mit 0,35 s Zeitkonstante); kleiner Messing-Lenkpunkt | linker Stick | schwebender Stick links (wie zu Fuß), ganz ausgelenkt = volle Rate |
| Rollen in die Kurve | A / D (addiert ±1 auf `steer.x`) | LB / RB | – (Stick) |
| Schub + / − | W / S | rechter Stick hoch/runter | automatisch Reise; „Bremse“ halten = Mindestgeschwindigkeit |
| Boost | Shift | L3 | Knopf „Boost“ |
| MG | LMB | RT | Knopf „Feuer“ (halten, 88 px) |
| Autopilot heim | R | B | Knopf „⌂“ |
| Abspringen / Aussteigen | E | Y | Kontextknopf oben rechts |
| (Raketen) | RMB – M4 | LT – M4 | – |

**Nicken-Richtung:** Maus/Stick/Touch nach oben = **Nase hoch** (wie Fußkamera). Eigene Option `glider.invertPitch` (Standard `false`)
für Spieler mit Flugsimulator-Gewohnheit – im Pause-Menü als Schalter „Gleiter: Nicken umkehren“.
**Touch-Layout im Flug** (bewährte M2-Plätze, keine neuen Überlappungen): links Stick-Zone (45 % Breite); „Feuer“ 88 px auf dem Platz von
„Sprung“/„Feuer“; „Boost“ 62 px auf dem Platz von „Zoom“; „Bremse“ 62 px auf dem Platz von „Turm“; „⌂“ 52 px auf dem Platz von „⚙“;
Kontextknopf „Abspringen“ wie M2 oben rechts. Zeitschalter/Pause wie M2.

Neue Aktionen in `src/input`: `glideBoost` (ShiftLeft, Pad10, TouchBoost), `glideBrake` (TouchBrake), `glideHome` (KeyR, Pad1, TouchHome);
Achsen `input.glide = { steerX, steerY, throttle }` (Maus-Stick, linker Stick, Touch-Stick; W/S bzw. rechter Stick y; A/D bzw. LB/RB auf `steerX`).
`fire` und `interact` werden wiederverwendet. Kontext `glider` schließt die Fuß-, Turm- und Bau-Aktionen aus.

---

## 7. Zeitsteuerung im Kampf (`TUNING.time`)

### 7.1 Regeln
- **Schnell nur in `calm`/`won`** (`fastOnlyWithoutEnemies`, `enemiesActive` aus 4.1). Beginnt die **Vorwarnung** bei Schnell → sofort
  Normal (Rampe 0,12 s) + Toast „Angriff naht! Zeit normal“. G/↓/Touch „3×“ in `warning`/`attack`: verweigert (Doppelklopfen,
  Anzeige wackelt, Hinweis „Im Kampf kein Schnellvorlauf“ höchstens 1× je 3 s).
  **Warum schon bei der Vorwarnung:** Sonst verpasst man bei 3× die 15 s Warnung (5 s Echtzeit) – die Warnung soll gehört werden.
- **Zeitlupe** wie M2 6.6 (Reserve 6 s, Aufladen 0,2 s/s nach 1,5 s, nicht bei Schnell). Neu: **Abschuss-Bonus** +0,25 s (Schwärmer) /
  +1,0 s (Bomber), gedeckelt durch die Kapazität – wer kämpft, verdient sich Denkpausen. Welle 3 belohnt mit +2 s Kapazität.
- **Bauansicht im Kampf:** `autoSlow: 'combat'` greift jetzt: Öffnen in `warning`/`attack` → Zeitlupe, wenn die Reserve reicht
  (`autoSlowed` nur dann `true`, QA-Hinweis H4); Schließen nimmt sie zurück. Reserve läuft dabei ab (M2 6.6).
- Hit-Stop (40 ms) und Niederlage-Sequenz verbrauchen keine Reserve.

### 7.2 Rechnung „Denkpause, kein Dauerzustand“
Eine Welle dauert 50–120 s Simulationszeit. Mit 6 s Reserve + Aufladen (0,2 s/s → in 60 s Kampf nach Pausen max. ~10 s) +
Abschuss-Bonus (Welle 5: 14 · 0,25 + 4 · 1 = 7,5 s) stehen in Welle 5 rechnerisch ≈ 20 s Echtzeit Zeitlupe zur Verfügung
= ≈ 6 s Simulationszeit, also **≈ 5–10 % der Welle** in Zeitlupe. Genug für 3–5 gezielte Momente (Bomber über dem Herz,
Bauansicht für eine Notreparatur), zu wenig, um den Kampf durchgehend zu verlangsamen.

---

## 8. HUD, Klang, Rückmeldung

### 8.1 HUD

| Element | Ort | Verhalten |
|---|---|---|
| **Herz-Medaillon** | links neben dem Wind-Wimpel (Touch: **rechts** neben der Energieleiste, 40 px – links liegt der Zeitschalter, bei 640 px bleiben dort nur ≈ 10 px) | rundes Messing-Medaillon 48 px mit Bernstein-Stein; HP-Ring (Gold → Rot), Zahl „74 %“. Bei Treffer blitzt es 0,2 s; < 25 % pulsiert der Rahmen rot (1 Hz Echtzeit). Immer sichtbar, auch im Turm/Gleiter. |
| **Wellen-Zeile** | unter der Energieleiste (Desktop); Touch: als zweite Zeile **im** Energieleisten-Rahmen (11 px Schrift), damit der Gürtel oben bleibt | `calm`: „Welle 2/5 in 1:12“ (Simulationszeit, `m:ss`); `warning`: „Räuber im Anflug · 0:09“ in Signalrot, blinkt; `attack`: „Welle 2/5 · 5 Räuber“; `won`: „Insel gehalten“. |
| **Richtungs-Marker** | Bildschirmrand | Für Gegner außerhalb des Bildes: Pfeil am Rand (Schwärmer-Gruppe: kleiner Doppelpfeil, Bomber: großer Pfeil mit Bombensymbol), höchstens 8, nach Entfernung sortiert; in `warning`: ein großer Pfeil je Gruppe + am Horizont in dieser Richtung kalte türkise Lichtstreifen (Welt). Touch: Marker halten 56 px Abstand zu Bedienelementen. |
| **Gegner-HP** | über Bombern | schmale Leiste, sobald beschädigt, bis 120 m |
| **Gebäudezustand** | wie M2 | HP-Leiste jetzt bei jedem Treffer 3 s sichtbar; zerstörte Gebäude: Toast „Windrad zerstört“ |
| **Treffermarker** | Bildmitte (Turm, Gleiter) | Kreuz 0,15 s; Abschuss größer + Ton |
| **Gleiter-HUD** | unten links (Touch: über dem Stick-Bereich, halbtransparent) | Geschwindigkeit als Bogen, Boost-Leiste, MG-Hitze, Gleiter-HP; Hinweis-Zeile „[R] heim · [E] abspringen“ |
| **Sieg-/Niederlage-Tafel** | Mitte | Holztafel wie Gebäudemenü, große Knöpfe (Touch ≥ 64 px) |

### 8.2 Klang (prozedural, keine Dateien)
- **Signalhorn (Vorwarnung):** 3 Stöße à 1,2 s: zwei leicht verstimmte Sägezähne (110/116 Hz) durch Tiefpass 900 Hz, Anschwellen 0,3 s. Wellenende: 1 weicher Stoß.
- **Kampftrommel:** ab Vorwarnung tiefe Rahmentrommel (Sinus-Sweep 120→55 Hz + Rauschen) auf jedem Schlag bei 96 BPM, Akzent jede 4. Zählzeit, Lautstärke 0,12; klingt 4 s nach Wellenende aus. Grundlage für den Sturm-Zustand (ESSENCE 6.1).
- **Schwärmer:** helles, schwirrendes Sirren (zwei Sinus 620/655 Hz mit Vibrato 9 Hz), räumlich bis 80 m; Bolzen: kurzes Zischen 2 kHz.
- **Bomber:** tiefes Pulsieren 48 Hz mit 1,5 Hz Amplitudenmodulation bis 150 m; Bombe: fallender Pfeifton 1200→400 Hz über die Fallzeit.
- **Explosion:** Rausch-Burst, Tiefpass 600 Hz, 0,5 s; Bomber-Abschuss zusätzlich Metallklang (3 unharmonische Sinus) – je ≥ 3 Varianten (Tonhöhe ±12 %).
- **Herzstein-Treffer:** tiefer Gong 70 Hz + kurzes Knacken; < 25 %: dumpfer Doppelschlag alle 1,5 s (leise, nicht nervig).
- **Treffer:** `sfx.hit()` wie M1; Abschuss: hellerer Doppelton. Schild-Absorption: weiches Stoff-Plopp.
- **Gleiter:** Propeller-Surren, Tonhöhe ∝ Geschwindigkeit; Wind lauter mit Tempo (Wind-Sound aus M1 nach Gleiter-Tempo); MG: hölzernes Rattern, 4 Varianten.
- Zeitlupe/Schnell-Regeln aus M2 6.5 gelten für alle neuen Effekt-Sounds. Gleichzeitig höchstens 24 Effekt-Stimmen; Älteste leiseste wird verworfen.

---

## 9. Balance und Energie-Spannung

### 9.1 Treffer- und Zeitrechnungen
- **Anflug:** Schwärmer 220 m / 16 m/s ≈ **14 s**; Bomber 220 m / 6 m/s ≈ **37 s** bis zum Herzstein, davon ab Eintritt in die
  Reichweite eines Turms auf der Anflugseite (≈ 89 m von der Mitte) noch ≈ **13 s** bis zum Abwurf (Vorhalt 9 m).
(Werte nach der Balance-Überarbeitung 9.5; gemessene Trefferquoten statt Annahmen.)
- **Automatik gegen Bomber:** Bomber fliegen langsam und gerade → gemessen **≈ 95 %** Treffer (nicht 70 %): 4,5 · 0,95 · 10 ≈ 43 Schaden/s
  → 480 HP in ≈ 11 s; Überhitzung nach 38 Schuss + 1,35 s Pause → **≈ 12,5 s** je Turm, zwei Türme ≈ 6 s. Unter **≈ 21 m** horizontalem
  Abstand zum Turm liegt ein Bomber in 28 m Höhe über der Neigungsgrenze (55°) – über der Inselmitte können die Türme nicht auf ihn feuern.
  Darum entscheidet der **Anflug** (75 m Reichweite → ≈ 21 m), ob der erste Überflug stattfindet; im Wendemanöver nach dem Überflug
  (60 m weiter, ≈ 7 s Kurve) fällt er fast immer. Passiv bedeutet das: **ein Überflug je Bomber**, wenn die Türme vorher mit Schwärmern beschäftigt sind.
- **Bemannt gegen Bomber:** 9,1 · 85 % · 10 ≈ 77 Schaden/s → 480 HP ≈ 6,2 s, also mit einer Überhitzungspause **≈ 7,6 s**; zusammen mit der
  Automatik des Nachbarturms ≈ 4 s – bemannt holt man den Bomber vor dem Abwurf herunter, passiv nicht.
- **Gleiter gegen Bomber:** 11 · 60 % · 6 = 40 Schaden/s → 480 HP ≈ 12 s + Überhitzung ≈ **14 s**; Vorteil: man fängt ihn 150 m vor der Insel ab
  (Gleiter-Werte gehören zum Gleiter-Arbeitspaket und bleiben hier unverändert).
- **Automatik gegen Schwärmer:** gemessen **≈ 40–50 %** Treffer (Trefferkugel 1,1 m, Weben, Ausweichschwenks) → 3 Treffer in ≈ 6–7 Schuss ≈ **1,4 s**.
  Vier Schwärmer (W1) beschädigen die Türme um zusammen ≈ 30 HP; Welle 1 ist **ohne Spielereingriff** zu schaffen.
- **Herzstein:** Ein Überflug mit 3 Bomben ≈ 50 + 50 + 46 = **≈ 146 Schaden** (ungeschützt) bzw. **≈ 58** unter der Kuppel.
  800 HP ≈ **5–6 ungeschützte Überflüge**. Welle 5 passiv: 3 Überflüge ≈ 434; zusammen mit Welle 3 und 4 (je ≈ 292) verliert, wer nie
  repariert, nie baut und nie selbst schießt, die Mission in Welle 5 knapp. Mit Kuppel über dem Herz: 3 · 58 = 174. Gewollt: **Mission 1 ist gnädig**,
  aber Bomber zu ignorieren rächt sich.

### 9.2 Energie
| Lage | Einnahme | Verbrauch | Bilanz |
|---|---|---|---|
| W1 typischer Stand (Windrad + Generator gebaut, 2 Türme) | 0,5 + 1,05 + 1,2 = **2,75 E/s** | 2 Automaten zu ~50 % feuernd: 2 · 1,125 · 0,5 = 1,1 E/s | **+1,6 E/s** – entspannt |
| W5 ausgewogen: 3 Türme, 2 Pylone, 2 Windräder (1 Glut), 1 Generator | 0,5 + 0,7 · (1,5 + 2,25) + 1,2 ≈ **4,3 E/s** + Beute ≈ 0,8 E/s | 2 Automaten zu 60 %: 1,35; 1 bemannt (Mittel mit Abkühlen, M2 3.4): 1,8; 2 Pylone: 2,0; Absorption ≈ 0,5 | **≈ −0,6 E/s**, dazu Reparaturen im Kampf (≈ 20–40 E) → Speicher sinkt in Welle 5 um ≈ 90–110 E: eng, aber hält |
| W5 „Festung“: 4 Türme, 2 Pylone, 1 Windrad, 1 Generator | 0,5 + 1,05 + 1,2 = 2,75 + Beute 0,8 ≈ **3,6 E/s** | 3 Automaten 2,0 + 1 bemannt 1,8 + Pylone 2,0 + Absorption 0,5 = 6,3 | **≈ −2,7 E/s** → 200 E leer nach ≈ 75 s, danach schweigen die Automaten und die Kuppeln fallen |
| Gleiter statt Turm | – | MG kostet nichts; Nachbau 30 E | Gleiter entlastet die Energie, kostet aber Übersicht |

Konsequenz: Wer Erzeuger gegen Türme tauscht, hat in Welle 5 zu wenig Strom; Automatik-Abschalten,
Gleiter-Einsatz und Windräder werden echte Entscheidungen. Beute (+2/+10 E) belohnt schnelles Abfangen.

### 9.3 Mission-Länge (Spieltempo)
Ruhe 150 + 4 · 90 = 510 s, Vorwarnungen 5 · 15 = 75 s, Angriffe ≈ 45/60/75/90/110 s = 380 s → **≈ 16 min Simulationszeit**.
Mit 3× in den Ruhephasen (510 s → 170 s Echtzeit) ≈ **10–11 min Echtzeit** – eine Handy-Sitzung. Ruhephasen sind lang genug
für 1–2 Bauten (6–10 s) + Reparatur + Relikt-Weg zur Nachbarinsel (≈ 40 s hin und zurück).

### 9.4 Schwierigkeit (nur Tuning, Menü in M4)
`mission.difficulty = { enemyHp: 1.0, enemyDamage: 1.0, calmMul: 1.0 }`. Vorschlag „leicht“ für Playtests: 0,7 / 0,7 / 1,3.

### 9.5 Balance-Messung und Überarbeitung (Abnahme C22)

**Befund (vorher, Stand `feat/m3-kampf`):** Welle 5 mit nur den 2 Start-Türmen ging in 18 von 20 Seeds **ohne Herzschaden** aus
(C22 verlangte 10/10 mit Schaden). Die gemeldete Automatik-Trefferquote von 75–82 % war ein Mittel, das die Bomber-Treffer dominierten:
gegen Bomber ≈ 94 % (langsam, gerade), gegen Schwärmer ≈ 50 %. Die Messungen zeigten zwei weitere Fehler im Verhalten:
- Ein Turm konnte Schwärmer, die **ihn selbst** in 14–22 m umkreisen, praktisch nicht treffen: Die Drehung lief ohne Vorsteuerung
  ω/`aimGain` ≈ 8° hinterher, über der Feuerfreigabe von 3°. Zwei Türme deckten sich gegenseitig, ein einzelner Turm verlor schon
  Welle 1 (16/20 Seeds verloren) – „Automaten verteidigen sinnvoll“ war verletzt.
- Weil daran hing, ob ein Turm überlebt, kippte Welle 3 hart zwischen 0 und 800 Schaden (4/20 verloren), Welle 5 dagegen war trivial.
- Allein die Streuung zu erhöhen hätte das nicht behoben: sie trifft alle Fälle gleich und kippte in der Messung des Engineers hart.

**Änderungen**
| Bereich | vorher | nachher | Warum |
|---|---|---|---|
| Automatik: Vorsteuerung (`autoTurret.feedForward`) | – | **1** (Winkelrate des Zielpunkts aufgeschaltet) | Türme verteidigen sich selbst; Treffer entscheiden Ausweichen und Trefferkugel, nicht ein Regelfehler |
| Schwärmer: Weben im Anflug (`weaveDeg`, `weavePeriodMin/Max`) | – | **±25°**, 1,6–2,6 s | keine Formation „an der Schnur“; Weitschüsse (bemannt, Gleiter) brauchen Gefühl |
| Schwärmer: Ausweichen unter Feuer (`threatRadius`, `threatMemory`, `evadeInterval`, `evadeJitter`) | – | **6 m**, 0,5 s, 0,9 ± 0,3 s | reagiert auf Beschuss: Webrichtung umkehren bzw. Schwenk + neue Bahnhöhe |
| Schwärmer: Trefferkugel | 1,4 m | **1,1 m** | 1,4 m umschloss das ganze Modell (Spannweite 2,9 m, dünne Flügel); 1,1 m = Rumpf + Flügelansatz |
| Bomber: Trefferkugel | 3,0 m | **2,5 m** | Rumpf + Tragkörper ohne Segelspitzen; Wirkung auf die Balance klein (Bomber werden zu ≈ 95 % getroffen) |
| Bomber: HP | 300 | **480** | entscheidet, ob ein Bomber den Anflug durch die Automatik übersteht (9.1); 480 liegt mitten im stabilen Bereich |
| Bombe: Schaden | 40 | **50** | ein Überflug ≈ 146 statt 110, damit „ein Überflug je Bomber“ das Herz spürbar trifft |

**Messverfahren:** `npm run balance` (Harness `tests/sim/harness.ts`): dieselben Logik-Module wie das Spiel (BaseSim, CombatSim,
Mission, Turm-Logik, Insel-Gelände, Rapier-Sichtlinie), Automatik-Schritt wie `main.ts`, 60-Hz-Schritt, Welle ohne Vorwarnung
nach 1 s Vorlauf – wie der E2E-Test C22. Abgleich im Browser (`?test&webgl`, C22, Seeds 1–8): Herzschaden ohne/mit Kuppel
434/174 in allen Seeds, identisch zum Harness. „Bot“ = bemannter Turm 0 mit voller Feuerrate, Zielhilfe 2°, mitführendem Zielen
und ±1° wanderndem Zielfehler (Näherung für einen Menschen; die Vorher-Zeile nutzt den Bot ohne Vorsteuerung, nur bedingt vergleichbar).
Energie: Start 60 E, keine Reparatur; Kuppel-Szenario mit voller Energie. 20 Seeds je Zeile, Trefferquoten Automatik gegen Schwärmer/Bomber.

| Szenario | Welle | vorher: Herzschaden Ø (min–max) · verloren | nachher: Herzschaden Ø (min–max) · verloren | Automatik-Treffer S/B vorher → nachher |
|---|---|---|---|---|
| passiv, 2 Start-Türme | 1 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 57%/- → 41%/- |
| passiv, 2 Start-Türme | 2 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 49%/91% → 45%/92% |
| passiv, 2 Start-Türme | 3 | 279 (0–800) · 4/20 | 290 (242–292) · 0/20 | 56%/97% → 47%/96% |
| passiv, 2 Start-Türme | 4 | 80 (0–234) · 0/20 | 292 (292–292) · 0/20 | 52%/94% → 49%/94% |
| passiv, 2 Start-Türme | 5 | 6 (0–75) · 0/20 | 434 (434–434) · 0/20 | 51%/94% → 45%/95% |
| passiv, 2 Türme + Kristall-Kuppel (Sockel 3) | 1 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 57%/- → 41%/- |
| passiv, 2 Türme + Kristall-Kuppel (Sockel 3) | 2 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 49%/91% → 45%/92% |
| passiv, 2 Türme + Kristall-Kuppel (Sockel 3) | 3 | 189 (0–800) · 3/20 | 116 (97–117) · 0/20 | 56%/97% → 47%/96% |
| passiv, 2 Türme + Kristall-Kuppel (Sockel 3) | 4 | 32 (0–93) · 0/20 | 117 (117–117) · 0/20 | 52%/94% → 49%/94% |
| passiv, 2 Türme + Kristall-Kuppel (Sockel 3) | 5 | 2 (0–30) · 0/20 | 174 (174–174) · 0/20 | 51%/94% → 45%/95% |
| passiv, 4 Türme | 1 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 51%/- → 31%/- |
| passiv, 4 Türme | 2 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 43%/79% → 36%/85% |
| passiv, 4 Türme | 3 | 6 (0–117) · 0/20 | 0 (0–0) · 0/20 | 44%/91% → 41%/94% |
| passiv, 4 Türme | 4 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 53%/84% → 38%/88% |
| passiv, 4 Türme | 5 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 41%/88% → 36%/89% |
| passiv, 4 Türme + Kuppel + Windrad + Generator | 1 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 51%/- → 31%/- |
| passiv, 4 Türme + Kuppel + Windrad + Generator | 2 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 43%/79% → 36%/85% |
| passiv, 4 Türme + Kuppel + Windrad + Generator | 3 | 2 (0–47) · 0/20 | 0 (0–0) · 0/20 | 44%/91% → 41%/94% |
| passiv, 4 Türme + Kuppel + Windrad + Generator | 4 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 53%/84% → 38%/88% |
| passiv, 4 Türme + Kuppel + Windrad + Generator | 5 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 41%/88% → 36%/89% |
| Turm 0 bemannt (Bot) + Turm 1 Automatik | 1 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 65%/- → 45%/- |
| Turm 0 bemannt (Bot) + Turm 1 Automatik | 2 | 0 (0–0) · 0/20 | 0 (0–0) · 0/20 | 72%/84% → 55%/88% |
| Turm 0 bemannt (Bot) + Turm 1 Automatik | 3 | 23 (0–233) · 0/20 | 0 (0–0) · 0/20 | 63%/96% → 49%/98% |
| Turm 0 bemannt (Bot) + Turm 1 Automatik | 4 | 0 (0–0) · 0/20 | 131 (0–146) · 0/20 | 54%/91% → 42%/94% |
| Turm 0 bemannt (Bot) + Turm 1 Automatik | 5 | 0 (0–0) · 0/20 | 153 (0–289) · 0/20 | 44%/94% → 44%/96% |
| nur Turm 0 (Automatik) | 1 | 734 (420–800) · 16/20 | 0 (0–0) · 0/20 | 74%/- → 56%/- |
| nur Turm 0 (Automatik) | 2 | 800 (800–800) · 20/20 | 146 (146–146) · 0/20 | 75%/- → 58%/97% |
| nur Turm 0 (Automatik) | 3 | 800 (800–800) · 20/20 | 419 (292–800) · 5/20 | 66%/- → 52%/97% |
| nur Turm 0 (Automatik) | 4 | 800 (800–800) · 20/20 | 688 (438–800) · 13/20 | 64%/100% → 57%/97% |
| nur Turm 0 (Automatik) | 5 | 800 (800–800) · 20/20 | 800 (800–800) · 20/20 | 72%/- → 56%/100% |

**Lesart:** Welle 1 schaffen die 2 Start-Türme allein (0 Schaden, kein Turm verloren). Ab Welle 3 trifft es passiv das Herz deutlich
(≈ 290 je Welle), Welle 5 passiv: **434 (54 %) in allen Seeds** – schwer beschädigt; wer seit Welle 3 nie repariert, verliert die
Mission in Welle 5 (290 + 292 + 434 > 800). Aktiv lohnt sich jede Maßnahme: Kuppel über dem Herz −60 %, zwei zusätzliche Türme
halten alle Wellen schadlos, **der bemannte Turm** halbiert den Schaden in Welle 4/5 (Bot). Die Werte hängen kaum vom Seed ab, weil
der Ablauf von den Bombern bestimmt wird (gerader Anflug), nicht vom Zufall der Schwärmer.

**Robustheit** (Welle 1/3/4/5 passiv, 10 Seeds, je ein Wert geändert; Ø (min–max), v = verloren):

| Änderung | W1 | W3 | W4 | W5 |
|---|---|---|---|---|
| Basis | 0 (0–0) v0 | 287 (242–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| combat.autoTurret.spreadDeg=0.8 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| combat.autoTurret.spreadDeg=2 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 449 (434–580) v0 |
| combat.autoTurret.range=65 | 0 (0–0) v0 | 292 (292–292) v0 | 330 (292–388) v0 | 449 (434–580) v0 |
| combat.autoTurret.range=85 | 0 (0–0) v0 | 0 (0–0) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| enemies.swarmer.hitRadius=0.9 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 475 (434–800) v1 |
| enemies.swarmer.hitRadius=1.3 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| enemies.bomber.hitRadius=2.0 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| enemies.bomber.hitRadius=3.0 | 0 (0–0) v0 | 287 (242–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| enemies.bomber.hp=430 | 0 (0–0) v0 | 136 (0–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| enemies.bomber.hp=530 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 449 (434–580) v0 |
| combat.autoTurret.fireErrorDeg=2 | 0 (0–0) v0 | 287 (242–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| combat.autoTurret.fireErrorDeg=4 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| combat.autoTurret.feedForward=0.7 | 0 (0–0) v0 | 292 (292–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |
| enemies.swarmer.weaveDeg=0;enemies.swarmer.threatRadius=0 | 0 (0–0) v0 | 287 (242–292) v0 | 292 (292–292) v0 | 434 (434–434) v0 |

Welle 4 und 5 bleiben unter allen Einzeländerungen stabil: Schaden 292–580, nie unter 290 (Ausnahme: Schwärmer-Kugel 0,9 m → 1/10 Seeds
verloren, weil ein Turm fällt). Welle 3 liegt an einer Kante: Reichweite 85 m lässt beide W3-Bomber vor dem Abwurf fallen, Bomber 430 HP etwa die Hälfte. Das ist gewollt tolerierbar (W3 ist die erste Welle mit zwei Bombern), wird aber
beim nächsten Tuning der Reichweite/Bomber-HP mitgemessen. **Ausweichen** (Weben + Ausweichschwenk) verändert die passiven Ergebnisse
kaum: Die Automatik schießt fast nur auf kreisende Schwärmer aus kurzer Entfernung (≈ 15–30 m), wo die Geschossflugzeit (≈ 0,15 s)
zu kurz ist, um auszuweichen. Gedacht ist es für Weitschüsse (bemannt im Anflug, Gleiter) und für das Bild – das ist im Harness nicht
messbar (die Automatik schießt kaum auf anfliegende Schwärmer) und wird im Playtest beurteilt. Die Balance tragen Vorsteuerung,
Trefferkugeln, Bomber-HP und Bombenschaden.

---

## 10. Speicherstand (`TUNING.save`, Version 3)

Schlüssel bleibt `driftholm.save.v1`, **Format-Version 3** = Version 2 plus:
```json
{
  "version": 3,
  "mission": { "id": "m1", "wavesDone": 2, "phase": "calm", "calmLeft": 41.2, "heartHp": 640, "stats": { "kills": 14, "escaped": 1, "lost": 2 } },
  "turretAuto": { "0": true, "1": false },
  "glider": { "state": "docked", "hp": 120, "rebuildLeft": 0 },
  "checkpoint": null
}
```
- **Gespeichert wird nur in `calm`/`won`** (Ereignisse wie M2, alle 10 s Echtzeit, `pagehide`). In `warning`/`attack` schreibt das Spiel
  **keinen** Live-Stand, sondern beim Eintritt in `warning` einmal den **Checkpoint**: den vollständigen v3-Stand dieses Moments
  (ohne verschachtelten Checkpoint) in `checkpoint`, Phase `warning`.
- **Laden mitten in der Welle** (Tab geschlossen, Absturz): Ist `checkpoint` gesetzt, wird er geladen → Vorwarnung dieser Welle beginnt neu
  (volle 15 s). Gegner werden nie gespeichert. Begründung: Kampfzustand mit 18 Gegnern und Geschossen zu speichern ist fehleranfällig;
  15–120 s Wiederholung sind fair und erklären sich von selbst („Welle 3 beginnt erneut“, Toast).
- Wellenende → `checkpoint = null`, normaler Stand mit `wavesDone + 1`.
- Niederlage → Stand bleibt beim Checkpoint (Neuladen während der Tafel = „Welle wiederholen“).
- Spielerposition und Zeitfaktor werden weiterhin nicht gespeichert; der Gleiter steht nach dem Laden am Steg (`docked`, oder `rebuilding`).
- **Migration v2 → v3:** Mission frisch (`wavesDone 0`, `calm` 150 s, Herz voll), alle Türme `auto = true`, Gleiter `docked`.
- **Härtung** (wie M2 R1): `wavesDone` ganzzahlig 0…5, `calmLeft` auf [0, `calmFirst`], `heartHp` auf [1, `heart.hp`] (0 → voll + `calm`),
  `phase` nur `calm`/`won` außerhalb des Checkpoints (sonst `calm`), Checkpoint rekursiv gleich geprüft, unplausibel → verworfen.
- `?test` startet frisch, speichert nicht (außer `?save`). Neu: `?test` startet mit **angehaltener Mission** (`mission.autostart = false` im Testmodus),
  damit M1/M2-Tests nicht von Wellen gestört werden; `startWave()` bzw. `resumeMission()` startet sie.

---

## 11. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().mode` | jetzt `'foot' \| 'turret' \| 'glider'` |
| `state().mission` | `{ phase, wave (1-basiert, 0 vor Welle 1), wavesTotal, wavesDone, timer (Rest der Phase, s Sim), enemiesLeft, spawnedPending, kills, escaped, paused (Testmodus), checkpoint: bool }` |
| `state().heart` | `{ hp, max, ratio, crackStage 0..3, shielded (in versorgter Kuppel), repairing }` |
| `state().enemies` | `[{ id, type, x, y, z, vx, vy, vz, hp, state: 'approach'\|'circle'\|'bombRun'\|'leave', target: 'heart'\|'glider'\|socketId }]` |
| `state().combat` | `{ enemyShots, bombs, playerShots, particles, hitStop, absorbed (E gesamt), lastDamage: { target, amount, absorbed } }` |
| `state().turrets` | `[{ socket, auto, manned, target (enemy id \| -1), firing, shotsFired }]` |
| `state().glider` | `{ state: 'docked'\|'launching'\|'flying'\|'autopilot'\|'returning'\|'destroyed'\|'rebuilding', x, y, z, speed, targetSpeed, yaw, pitch, bank, hp, boost, heat, rebuildLeft, inBounds }` |
| `state().timeScale.enemiesActive` | bool |
| `state().audio` | zusätzlich `{ drums (bool), horn (bool), voices (aktive Effekt-Stimmen) }` |
| `state().hud` | zusätzlich `{ waveText, heartText, markers: [{ x, y, kind }], overlay: 'none'\|'victory'\|'defeat' }` |
| `spawnEnemy(type, { x, y, z, target? })` | erzeugt Gegner, gibt `id` zurück (oder −1 bei `maxEnemies`) |
| `killEnemy(id)`, `killAllEnemies()` | Abschuss mit Beute/Bonus (für Ablauf-Tests) |
| `damageEnemy(id, n)` | Schaden wie ein Treffer |
| `startWave(n, { skipWarning = false, skipCalm = true })` | springt zur Vorwarnung (bzw. direkt zum Angriff) der Welle n |
| `setMissionPhase(phase, timer?)`, `resumeMission()`, `pauseMission()` | Ablauf steuern (Testmodus) |
| `setHeartHp(n)`, `damageHeart(n)` | Herzstein setzen / Schaden (über Kuppel-Regel) |
| `setEnemyAI(on)` | KI einfrieren (Gegner schweben, feuern nicht) für Zielfunktions-Tests |
| `setSeed(n)` | RNG der Mission |
| `setTurretAuto(socket, on)` | Automatik schalten |
| `gliderBoard()`, `gliderExit()`, `gliderPose({ x, y, z, yaw, pitch, speed })`, `gliderInput({ steerX, steerY, throttle, boost, fire })` | Gleiter-Tests (Eingabe überschreibt bis `gliderInput(null)`) |
| `checkpointSave()`, `checkpointLoad()` | Checkpoint direkt |
| `defeatChoice('retry' \| 'restart')`, `victoryChoice('continue' \| 'restart')` | Tafel-Knöpfe |
| Touch | `press('TouchBoost'\|'TouchBrake'\|'TouchHome')` |

---

## 12. Leistungsgrenzen (`TUNING.combat`)

| Grenze | Wert | Verhalten bei Überschreitung |
|---|---|---|
| Gegner gleichzeitig | **24** (`maxEnemies`) | Gruppe wartet, bis Platz frei (Spawn verzögert, nicht verworfen) |
| Feindbolzen | **64** (`maxEnemyShots`) | ältester Bolzen verfällt |
| Bomben | **24** (`maxBombs`) | Abwurf ausgelassen |
| Spielergeschosse (Türme + Gleiter) | **200** (`maxPlayerShots`) | ältestes verfällt |
| Partikel (Explosionen, Trümmer, Funken) | **300** (`maxParticles`), Touch **150** | neue Effekte kleiner |
| Zielwahl Automatik | 4 Hz je Turm, ≤ 1 Sichtstrahl je Wahl | – |
| Gegner-Bodenstrahl | 4 Hz je Gegner, versetzt | – |
| Draw-Calls zusätzlich | ≤ 10 (Instancing je Typ) | – |
| Bildrate | Desktop-Referenz 60 FPS bei Welle 5 (1280×720, WebGL2); **Smartphone ≥ 45 FPS** bei Welle 5 in 1× | Playtest |

---

## 13. Abgleich mit dem Original (Project Nomads, 2002)

**Quellenlage:** Wie in M2 nur Suchergebnis-Auszüge (Stand 20.12.2026); Handbuch, Referenzkarte und Walkthroughs waren nicht lesbar.
Viele Kampf-Details sind deshalb **unbekannt**. Übernommen werden nur Mechaniken; Gegnernamen, -völker, -formen, Gebäude, Klänge,
UI und Level sind eigen (ESSENCE 6.5).

| Mechanik | Original (Quelle) | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| **Kern / Niederlage** | Die Inselgesundheit hängt an einem zentralen Gebäude (ein „Leuchtturm“); ist sie niedrig und wird es nicht rechtzeitig repariert, **zerfällt die Insel und stürzt ab** [O2, einzelne Quelle]. Ob die Mission dann neu startet oder ein Spielstand geladen wird: **unbekannt**. | Ein Kern-Gebäude, dessen Verlust die Mission beendet; Reparatur als Gegenmittel. | Eigener **Herzstein** mitten auf der Insel (GDD), Zustand diegetisch (Puls, Risse). Wellen-**Checkpoint** statt Neustart der ganzen Mission (Lehre „Bugs/Frust“, GDD 5). |
| **Gegner** | Gegnerische Einheiten und Inseln; Spieler kämpft „gegen viele Feinde von seinen Türmen aus“ [O2]. Gegnerseite laut Fan-Beschreibungen Schwärme bzw. ein technikversessenes Volk (ESSENCE 6) [unsicher]. KI macht es Neulingen schwer [O4]. Konkrete Typen/Verhalten: **unbekannt**. | Luftgegner, die die Insel angreifen. | Zwei klar lesbare **Rollen** (Turmjäger, Herz-Bomber) statt vieler Typen; kalte, kantige eigene Formsprache; Mission 1 bewusst gnädig (gegen [O4]). |
| **Wellen / Ankündigung / Ruhe** | Struktur der Angriffe (Wellen, Ankündigung, Pausen): **unbekannt**. Bekannt ist nur der Rhythmus Ruhe ↔ Kampf (ESSENCE 4) und „Trommeln, wenn der Kampf heiß wird“ (ESSENCE 1). | Rhythmus Ruhe → Kampf, Trommeln im Kampf. | Feste, angekündigte Wellen mit Countdown, Horn und Richtungs-Markern – gut planbar, auch am Handy; Sieg nach 5 Wellen. |
| **Automatische Türme** | Geschütze werden gebaut und vom Spieler besetzt [O1, O3]. Ob unbesetzte Türme selbst feuern und wie gut: **unbekannt**. GDD 5 nennt „schwache Turm-KI zwingt zum Mikromanagement“ als Genre-Kritik – **keine Primärquelle gefunden** [unsicher]. | Türme als Hauptverteidigung, bemannbar. | **Brauchbare Automatik** mit halber Feuerrate; bemannt = Bonus. Energie pro Schuss macht Automatik zur Abwägung. Automatik je Turm abschaltbar. |
| **Fluggeräte** | Spieler kann in **Jäger oder Bomber** steigen und Feinde/feindliche Inseln angreifen [O2]; Hangar nur auf bestimmten Plätzen [O1]; Wahl zwischen Geschützen, Raketen, Flugzeugen spielt sich sehr unterschiedlich [O3]. Flugmodell, Steuerung, Absturzverhalten: **unbekannt**; Steuerung allgemein kritisiert [O6]. | Selbst fliegbares Fluggerät als Alternative zum Turm. | Ein **Gleiter** an festem Startsteg (Hangar erst M4); Arcade-Flug mit Auto-Level, Mindestgeschwindigkeit, kein Absturz durch Aufprall; Touch/Gamepad gleichwertig (Lehre [O6]). |
| **Schild** | Schutzschild-Gebäude/-Zauber: **unbekannt** (Figuren konnten zaubern [O2]). | – | Eigene Kuppel mit Dämpfung statt Blockade – energiehungrig, damit sie Entscheidung bleibt. |
| **Zeitsteuerung im Kampf** | nicht belegt (M2 11). | – | Eigene Ergänzung: Zeitlupe als begrenzte, verdienbare Denkpause; Schnell im Kampf gesperrt. |
| **Beute** | **unbekannt** | – | Kleine Energie-Beute + Zeitreserve je Abschuss: aktives Eingreifen lohnt sich. |

**Quellen** (Suchergebnis-Auszüge; zusätzlich M2 [Q1]–[Q13]):
- [O1] Wikipedia „Project Nomads“ – https://en.wikipedia.org/wiki/Project_Nomads
- [O2] AllTheTropes „Project Nomads“ – https://AllTheTropes.org/wiki/Project_Nomads (Leuchtturm/Inselzerfall, Jäger/Bomber, Türme)
- [O3] PC Games, Test „Lust auf Neues?“ – https://www.pcgames.de/Project-Nomads-Spiel-28624/Tests/Lust-auf-Neues-89973/
- [O4] Gameswelt, Test – https://www.gameswelt.de/project-nomads/test/project-nomads-3715/2
- [O5] GameSpot, Review – https://www.gamespot.com/reviews/project-nomads-review/1900-2896666/ („fairly generic shooter“ → wir setzen auf Entscheidungen statt reiner Ballerei)
- [O6] Prima Games, Project Nomads (PC) – https://primagames.com/?p=311397 (Hauptkritik: Steuerung)

**Lohnt sich nachzulesen:** Handbuch (archive.org) zu Angriffsablauf, Turm-Automatik und Flugsteuerung.

---

## 14. Auswirkung auf bestehenden Code

| Datei | Änderung |
|---|---|
| `src/config/tuning.ts` | neue Blöcke `heart`, `enemies`, `waves`, `mission`, `combat`, `glider`; `turret.damage` 10, `autoTurret`; `pylon.radius` 12 → **15**, `pylon.absorbCost` 0,05; `time.reserve.killBonus`; `save.version` 3; `touch.gliderSensitivity` |
| neu `src/systems/mission.ts` | Phasen-Zustandsautomat, Wellenliste, Belohnungen, Checkpoint-Auslöser – rein logisch, Unit-testbar |
| neu `src/systems/enemies.ts` | Gegner-KI (Zielwahl, Kreisen, Bombenlauf mit Vorhalt), seedbarer RNG, Pools – ohne Three.js |
| neu `src/systems/combat.ts` | Schaden, Kuppel-Dämpfung + Energiekosten, Bomben-Flächenschaden, Treffer gegen Collider |
| neu `src/systems/glider.ts` | Flugmodell (6.2), Autopilot, Startlauf, Flugraum – rein logisch; Kollision über übergebenen Shape-Cast |
| `src/turret/turretLogic.ts` | `autoTarget`, `leadPoint`, Feuerfreigabe; `fireTurret` unverändert nutzbar (intervalMul 2); `autoTrack` + `rotateTurret(…, feedForward)` für die Vorsteuerung der Automatik (9.5) |
| neu `tests/sim/harness.ts`, `npm run balance` | kopfloses Balance-Harness und Messtabelle (9.5); Regressionsprüfung in `tests/unit/m3balance.test.ts` |
| `src/systems/base.ts` | Herzstein als Sonder-Ziel (HP, Reparatur in Schritt 4), `auto` je Turm, Gleiter-Nachbau in Schritt 4, Beute-Gutschrift, Absorptionskosten |
| `src/systems/buildingMenu.ts` | Zeile `auto`; Menü am Herzstein (`['repair','close']`) |
| `src/systems/time.ts` | `enemiesStarted()` bei `warning`; Abschuss-Bonus; `autoSlowed` nur bei gelungener Aktivierung |
| `src/systems/save.ts` | Version 3, Migration v2, Checkpoint, Härtung |
| `src/input/input.ts`, `touch.ts` | Kontext `glider`, Aktionen `glideBoost/glideBrake/glideHome`, Achsen `glide`, Touch-Layout Flug, Tafel-Knöpfe |
| `src/world/` | neu `heartView.ts`, `enemiesView.ts` (Instancing), `gliderView.ts`, `launchPad`; `projectiles.ts` um Schaden/Herkunft und Obergrenze erweitern |
| `src/camera/cameraRig.ts` | Gleiter-Verfolgerkamera, Niederlage-Totale |
| `src/ui/hud.ts`, `src/audio/audio.ts` | 8.1 / 8.2 |
| `src/main.ts` | Mode `glider`, Kampfschleife, Debug-API 11; `?test` mit angehaltener Mission |
| Tests | `tests/unit/base.test.ts`: Glut-Kuppelradius 15,6 → **19,5**; M1/M2-E2E laufen mit angehaltener Mission unverändert |

---

## 15. Abnahmekriterien (messbar)

Alle Werte über `?test&webgl` mit `advance()`, Mission per Debug-API gestartet, `setSeed(1)`; Zeitangaben Simulationszeit, sofern nicht „Echtzeit“.

**Herzstein**

| ID | Kriterium | Sollwert |
|---|---|---|
| C1 | Frischer Stand: `heart.hp` = 800, Herzstein bei (0, 0) ± 0,05, keine Deko < 4 m | ja |
| C2 | `setHeartHp(500)` → `crackStage` 1; 250 → 2; 100 → 3; HUD-Medaillon zeigt „63 %“/„31 %“/„13 %“ | ja |
| C3 | Reparatur am Herzstein (E-Menü `repair`) von 400 HP bei vollem Speicher: nach 16,0 s ± 1 Frame 800 HP, Energie −20,0 ± 0,2 E (Einnahmen herausgerechnet) | ja |
| C4 | `setHeartHp(1)`, `damageHeart(5)` → `mission.phase = 'lost'`; Niederlage-Sequenz 2,5 s Echtzeit ± 1 Frame, Reserve unverändert, danach Tafel mit 2 Knöpfen; keine Gegner/Geschosse mehr | ja |
| C5 | `defeatChoice('retry')` → Zustand = Checkpoint (Sockel, Energie ± 0,1, Gürtel, Herz-HP), Phase `warning` mit 15 s, gleiche Welle | ja |
| C6 | `defeatChoice('restart')` (nach Bestätigung) → frischer Missionsstand (Welle 0, `calm` 150 s, Herz 800, Sockel wie B1) | ja |

**Gegner**

| ID | Kriterium | Sollwert |
|---|---|---|
| C7 | `spawnEnemy('swarmer')` 220 m entfernt: Horizontalgeschwindigkeit 16 ± 0,5 m/s im Anflug; Bomber 6 ± 0,2 m/s | ja |
| C8 | Schwärmer-Zielwahl: mit Türmen → nächster Turm; alle Türme abgerissen → nächstes Gebäude; keine Gebäude → `target = 'heart'`; Zielwechsel ≤ 0,25 s nach Zerstörung | ja |
| C9 | Kreisender Schwärmer bleibt 14–22 m (horizontal) vom Ziel und ≥ 3 m über Gelände (10 s Messung, jedes Frame) | ja |
| C10 | Bolzen: Abstand 1,5 ± 0,05 s je Schwärmer, 6 Schaden am Ziel ohne Kuppel; Figur zu Fuß im Schussweg wird nicht getroffen und nicht geschoben | ja |
| C11 | Bomber mit `setEnemyAI` normal, keine Türme (Automatik aus): 1. Überflug 3 Bomben, Herz −146 ± 15; nach 2. Überflug `leave`, entkommt bei 260 m (`escaped` +1), Herz −292 ± 30 gesamt | ja |
| C12 | Bomben-Fallzeit aus 28 m: 1,53 ± 0,05 s; Schaden 50 bei Abstand ≤ 1,5 m zur Oberfläche, 15 ± 1 bei 4,0 m, 0 bei 4,2 m | ja |
| C13 | Gleiter-Aggro: Gleiter fliegend 30 m neben 10 Schwärmern, 9 s → mindestens 1, höchstens 9 zielen auf `'glider'` (Seed 1: Wert festhalten, deterministisch) | ja |
| C14 | Beute: Schwärmer-Abschuss +2 E, Bomber +10 E (gedeckelt durch Kapazität); Zeitreserve +0,25 / +1,0 s (gedeckelt) | ja |

**Wellen und Mission**

| ID | Kriterium | Sollwert |
|---|---|---|
| C15 | Frischer Stand ohne Testmodus-Pause: `phase = 'calm'`, `timer` 150 ± 0,1, Welle 1 beginnt nach 150 s mit `warning` (15 s) | ja |
| C16 | Wellen 1–5 erzeugen genau die Gruppen aus 4.2 (Anzahl, Typ, Zeitversatz ± 1 Frame, Richtung ± 5°, Entfernung 220 ± 5 m, Höhe 18–45 m) | ja |
| C17 | Wellenende, sobald alle Gegner besiegt/entkommen: Belohnung aus 4.2 (Energie +30 bzw. Relikt in `dropped()` ≤ 3 m vom Herzstein bzw. `reserve.max` +2), `calm` 90 s, `checkpoint` = null | ja |
| C18 | Timeout: Welle mit eingefrorenen, unerreichbaren Gegnern endet nach 180 s Angriff; Gegner fliegen ab (`leave`) und gelten als entkommen | ja |
| C19 | Nach Welle 5: `phase = 'won'`, Sieg-Tafel; „Weiter bauen“ → keine weiteren Wellen in 10 min, Schnell erlaubt | ja |
| C20 | Übungsballons in `warning`/`attack` unsichtbar und nicht treffbar, in `calm` wieder da | ja |
| C21 | Welle 1 nur mit den 2 Start-Türmen im Automatikbetrieb, kein Spielereingriff, Seed 1–10: in 10/10 überstanden, Herz 800 HP, mindestens 1 Turm steht | ja |
| C22 | Welle 5 ohne Bau (nur Start-Türme), keine Reparatur, Herz zu Beginn 800, Seeds 1–8: **schwer beschädigt** – Schaden ≥ 250 in jedem Seed, Mittel 320–640 (gemessen 434); mit Kristall-Pylon auf Sockel 3 eingeschaltet und genug Energie: Schaden am Herz ≤ 45 % des Schadens ohne Kuppel (gleicher Seed; gemessen 174 = 40 %). Unit-Test `m3balance`: zusätzlich 4 Türme ≤ 25 %, bemannter Turm 0 ≤ 70 % des passiven Schadens, Wellen 3/4 passiv mit Herzschaden ohne Verlust, ein einzelner Turm übersteht Welle 1 | ja |

**Türme und Kuppel**

| ID | Kriterium | Sollwert |
|---|---|---|
| C23 | Automatik: Gegner (KI eingefroren) 60 m vor Turm 0 → Turm feuert innerhalb 1,0 s; Schussabstand 0,22 ± 0,02 s; bei 80 m kein Feuer | ja |
| C24 | Automatik-Energie: 0,25 E/Schuss; `setEnergy(0)` und Grundstrom unter 0,25 E: Automaten feuern nicht; bemannter Turm feuert im Notbetrieb (M2 B40) | ja |
| C25 | Vorrang: Schwärmer bei 30 m und Bomber bei 60 m vom Turm, Bomber 40 m vom Herzstein → Turm zielt auf den Bomber; Bomber 60 m vom Herzstein → auf den Schwärmer | ja |
| C26 | Treffer: Geschossschaden 10; eingefrorener Bomber 60 m vor Turm 0, nur dieser automatisch: Abschuss nach 48 ± 1 Treffern (480 HP) = **11,9 ± 0,3 s** nach dem ersten Schuss: 46 Schussabstände à 0,22 s + eine Überhitzungspause 1,35 s (nach 38 Schuss) + **Flugzeit** 60 m / 140 m/s = 0,43 s (ruhendes Ziel, Streuung 1,2° ≈ 1,3 m < Trefferkugel 2,5 m). Korrektur: Der frühere Sollwert 6,4 s (300 HP) vergaß die Flugzeit des letzten Geschosses; richtig wären 6,8 s gewesen | ja |
| C27 | Gebäudemenü am Turm: Zeilen `['enter', 'auto', 'repair', 'demolish', 'close']`; `auto` aus → keine Automatik-Schüsse, wird gespeichert | ja |
| C28 | Bemannter Turm feuert nicht automatisch, volle Feuerrate (0,11 s); Aussteigen → Automatik übernimmt ≤ 0,5 s | ja |
| C29 | Kuppel: Pylon Kristall-Radius 15,0, Glut 19,5; `damageHeart(100)` mit versorgter Kuppel über dem Herz (Sockel 3) → −40 HP, Energie −3,0 ± 0,05 E; ohne Kuppel −100 HP | ja |
| C30 | Absorption bei leerem Speicher: Pylon schaltet ab (`on = false`, Toast), weiterer Schaden ungedämpft | ja |
| C31 | Zwei Kuppeln über demselben Ziel: Dämpfung bleibt 60 % (kein Stapeln), Kosten nur beim näheren Pylon | ja |
| C32 | Gebäude-Zerstörung durch Bolzen: Kristall-Relikt kehrt nach 20 s zurück (M2 B33); Turm mit Spieler darin zerstört → `mode = 'foot'` am Ausstiegspunkt | ja |
| C33 | Bombe von bemanntem Turm getroffen → zerstört in der Luft, kein Bodenschaden; Automaten zielen nie auf Bomben | ja |

**Gleiter**

| ID | Kriterium | Sollwert |
|---|---|---|
| C34 | Startsteg in Richtung 345° ± 2°, ragt über den Inselrand; Figur ≤ 3,0 m vom Gleiter → Hinweis + E-Tippen → `mode = 'glider'`, Kamerawechsel 0,35 s ± 1 Frame; bei 3,5 m keine Reaktion | ja |
| C35 | Startlauf 1,5 s ± 1 Frame, danach `speed` = 24 ± 1, `state = 'flying'`; Eingaben im Startlauf wirkungslos | ja |
| C36 | Ohne Eingabe nach Auslenkung (bank 50°, pitch 30°): nach 1,8 s (3 τ) |bank| < 3° und |pitch| < 2° (`autoLevel 'normal'`); `'off'`: pitch bleibt ± 1° | ja |
| C37 | Mindestgeschwindigkeit: 20 s Vollsteigen (steerY = 1) bei Schub −1 → `speed` ≥ 14,0 in jedem Frame; kein Zustand `stall` | ja |
| C38 | Höchstwerte: Schub +1 waagerecht → 34 ± 0,5; Boost → 46 ± 0,5, Boost leer nach 3,0 ± 0,1 s, voll nach 1 s + 9 s; FOV +8 ± 0,5 | ja |
| C39 | Kurve: steerX = 1 → bank 50 ± 2°, Gierrate 70 ± 3°/s; Nickrate bei steerY = 1: 75 ± 3°/s, pitch ≤ 70° | ja |
| C40 | Kollision: Gleiter frontal mit 24 m/s gegen Inselfels → kein Durchdringen (Abstand ≥ 1,0 m zur Oberfläche), −15 HP, weiter `flying` | ja |
| C41 | MG: Schussabstand 0,09 ± 0,01 s, Schaden 6, überhitzt nach 40 ± 1 Schuss, keine Energiekosten | ja |
| C42 | Autopilot (R/B/Touch ⌂) aus 150 m Entfernung: landet am Steg in ≤ 150/24 + 6 s, danach `mode = 'foot'` ≤ 3 m neben dem Steg; Lenkeingabe 0,6 bricht ab | ja |
| C43 | Abspringen über der Insel ≤ 20 m über Grund: `mode = 'foot'`, Jetpack-Treibstoff 1,0, Gleiter `returning` → `docked` am Steg; bei 30 m über Grund verweigert mit Hinweis | ja |
| C44 | Gleiter HP 0 → Figur ausgeworfen (`foot`), Gleiter `rebuilding`; Nachbau 20,0 s ± 1 Frame, −30 ± 0,2 E; danach `docked` | ja |
| C45 | Flugraum: Gleiter bei 330 m Abstand dreht ohne Eingabe innerhalb von 6 s zurück (`inBounds` wieder true); Höhe nie > 145 / < −65 m | ja |
| C46 | Touch im Flug (640×360 und 844×390): Stick links steuert (`steerX/Y`), Knöpfe Feuer (≥ 88 px), Boost, Bremse, ⌂ (≥ 52 px) sichtbar, überlappen sich, Zeitschalter, Herz-Medaillon und Energieleiste nicht; Bremse halten → Zielgeschwindigkeit 14 | ja |
| C47 | Gamepad im Flug: linker Stick lenkt, rechter Stick y ändert Zielgeschwindigkeit ±10 m/s², L3 Boost, RT MG, B Autopilot, Y Abspringen; LB/RB addieren Kurve | ja |

**Zeitsteuerung**

| ID | Kriterium | Sollwert |
|---|---|---|
| C48 | Bei 3× in `calm`: Eintritt in `warning` → Faktor Normal (≥ 95 % nach 0,36 s Echtzeit), Toast „Angriff naht! Zeit normal“ | ja |
| C49 | G / ↓ / Touch 3× in `warning`/`attack` → verweigert (`denied`), Faktor bleibt; in `calm` erlaubt | ja |
| C50 | Bauansicht öffnen in `attack` mit Reserve ≥ 1 s → Zeitlupe, `autoSlowed = true`; mit 0,5 s → Normal, `autoSlowed = false`; Schließen → zurück auf vorherige Stufe | ja |
| C51 | Hit-Stop 40 ± 17 ms Echtzeit bei Bomber-Abschuss; Reserve unverändert; in Zeitlupe nur kein zusätzlicher Verbrauch | ja |

**HUD, Klang, Speicher, Leistung, Regression**

| ID | Kriterium | Sollwert |
|---|---|---|
| C52 | Wellen-Zeile zeigt in `calm` „Welle n/5 in m:ss“, in `warning` „Räuber im Anflug“, in `attack` Anzahl Gegner (= `enemiesLeft`); Touch: im Energieleisten-Rahmen, Gürtel unverdeckt (640×360) | ja |
| C53 | Richtungs-Marker: Gegner hinter der Kamera → Marker am Bildrand in seiner Richtung (Winkelfehler ≤ 10°), höchstens 8; Touch-Marker berühren kein Bedienelement | ja |
| C54 | Klang: Horn in `warning` (3 Stöße), Trommel aktiv während `warning`/`attack`, aus 4 s nach Ende (`state().audio.drums`); Effekt-Stimmen ≤ 24 | ja |
| C55 | Speicherstand v3: in `calm` speichern/laden → Welle, Rest-Countdown ± 1 s, Herz-HP, `auto`-Schalter, Gleiter-Zustand gleich | ja |
| C56 | Neuladen in `attack` (Welle 3) → Checkpoint geladen: Phase `warning` Welle 3, Gegner 0, Sockel/Energie/Gürtel wie bei Vorwarnungsbeginn; Toast „Welle 3 beginnt erneut“ | ja |
| C57 | Migration: M2-Stand (v2) → v3 mit `wavesDone 0`, `calm` 150 s, Herz 800, Bauten erhalten; manipulierte v3-Stände (wavesDone 99, heartHp −5, phase 'attack' ohne Checkpoint, verschachtelter Checkpoint) → begrenzt bzw. verworfen, kein Fehler | ja |
| C58 | Grenzen: 40 × `spawnEnemy` → höchstens 24 Gegner; Dauerfeuer aller Türme + Gleiter → Spielergeschosse ≤ 200, Feindbolzen ≤ 64, Bomben ≤ 24, Partikel ≤ 300 (Touch 150) in jedem Frame | ja |
| C59 | Leistung Welle 5 (18 Gegner, 3 Türme, Gleiter fliegt): Desktop-Referenz 60 FPS (1280×720 WebGL2); Smartphone Querformat ≥ 45 FPS bei 1×, ≥ 30 FPS bei Zeitlupe-Übergang | Playtest |
| C60 | Kampfgefühl: Treffer/Abschüsse klar lesbar, Herzstein-Zustand ohne HUD erkennbar, Gleiter fühlt sich am Handy und mit Gamepad steuerbar an | Playtest |
| C61 | Regression: M1 A1–A16 und M2 B1–B62 weiter bestanden (Mission im Testmodus angehalten; Unit-Test Glut-Kuppelradius auf 19,5 m angepasst) | ja |

---

## 16. Offene Fragen an den Product Owner
Standardentscheidungen sind getroffen; die Umsetzung kann ohne Antwort starten.

1. **5 Wellen, ≈ 10 min mit Schnellvorlauf** – passende Länge für die erste Mission, oder kürzer (3 Wellen) für den ersten Playtest?
2. **Niederlage:** „Welle wiederholen“ (Checkpoint) als Standard – oder soll eine Niederlage härter sein (nur Missions-Neustart)?
3. **Kuppel-Radius 15 m** (statt 12), damit ein Pylon das Herz schützen kann – einverstanden?
4. **Gleiter-Nicken:** Stick/Maus hoch = Nase hoch (Standard) – oder lieber Flugzeug-Logik (Stick hoch = Nase runter)?
5. **Touch-Schub automatisch** (Reisegeschwindigkeit, Boost/Bremse als Knöpfe) – oder ein Schubregler am rechten Rand?
6. **Automatik-Türme mit halber Feuerrate** – fühlt sich das Bemannen genug lohnend an, ohne dass Automaten nutzlos wirken?
7. **Gleiter-MG ohne Energiekosten** – richtig, oder soll auch der Gleiter Energie verbrauchen (dann stärker)?
8. **Abschuss-Bonus für die Zeitreserve** – schöne Belohnung oder zu kompliziert?
9. Sollen **Wellen früher gerufen** werden können (Knopf „Welle jetzt“, mit Bonus), oder reicht der Schnellvorlauf in der Ruhe?
10. Figur zu Fuß unverwundbar in M3 – okay bis zur Handwaffe/Entermannschaft (M4)?
11. **Bomber 480 HP** (9.5): Mit dem Gleiter-MG dauert ein Bomber jetzt ≈ 14 s statt 9 s. Gleiter-MG-Schaden im Playtest prüfen (Gleiter-Arbeitspaket).

## 17. Nachbesserung (nach QA, Review und Lead-Playtest)
Entscheidungen von Lead/Producer, umgesetzt auf `feat/m3-kampf`. Werte stehen in `src/config/tuning.ts`.

- **Gleiter nach zweitem Absprung (QA F1):** Beim Besteigen/Zurücksetzen werden Autopilot-Phase und -Zeit zurückgesetzt; der
  leere Gleiter fliegt wieder zum Steg und dockt an (E2E QA-9 ohne `test.fail`). C42 prüft jetzt zusätzlich einen Ring aus
  8 Startpunkten in 150 m: Landung ≤ Weglänge/24 m/s + 7 s (Weglänge = Wendekreis-Bogen + Strecke zum Tor + Torabstand).
- **Keine Niederlage außerhalb einer Welle:** Eine Welle endet erst, wenn auch ihre Bomben und Feindbolzen weg sind
  (`CombatSim.projectiles(wave)`). Die Niederlage wird nur in warning/attack geprüft; in calm/won kann Herzschaden das Herz
  höchstens auf `heart.minHpOutsideWave` = **1 HP** bringen. Folge in der Balance-Tabelle: Bombenschaden nach dem letzten
  Abschuss zählt jetzt zur Welle (p2 W1 25 → 26, p4k W1 14 → 16, m2 W1 17 → 19, m2 W3 5/10 Sockel beschädigt, m2 W4 10/10);
  C22 (p2 W5) unverändert.
- **Niederlage-Ablauf:** Ab Phase lost ist die Statistik eingefroren (Abschüsse, Entkommene, Verluste, Zeit) und die
  Gegner-KI aus, bis die Tafel geschlossen wird.
- **Automatik-Turm** ist ein gemeinsames Modul (`src/turret/autoTurret.ts`) für Spiel und Balance-Harness; der Harness achtet
  den Automatik-Schalter. Balance-Ausgabe bitgleich zum Stand davor.
- **Schwärmer-Bolzen auf den Gleiter** zielen mit Vorhalt × `swarmer.gliderLead.leadFactor` = **0,7** und einem Zielfehler
  (Streukegel `scatterDeg` = **4°**). Messung (`tests/unit/m3gliderBolts.test.ts`, 6 verfolgende Schwärmer, Gleiter 120 HP,
  Patrouille über der Insel, 20 Seeds): gerade fliegend Median **31,7 s** bis zur Zerstörung (Ziel 25–40 s), mit
  Kurven **56,3 s**, Kurven + Boost **58,8 s**. Hinweis: „geradeaus“ heißt Patrouille über der Insel (gerade bis 120 m, dann
  wenden) – auf einer echten Geraden hängt der 24-m/s-Gleiter die 16-m/s-Schwärmer ab (Median 101 s).
- **Schildkuppel** dämpft nur den angedockten Gleiter, nicht den fliegenden. Durchquert ein Bolzen oder eine Bombe die
  Kuppel (Halbellipsoid, Höhe `pylon.domeHeight` = 0,62 × Radius), erscheint an der Durchtrittsstelle ein heller Ring
  (`combat.domeRingTime` 0,3 s, gepoolt, `domeRings` = 16, ein Draw-Call) und in Hörweite das weiche Plopp.
- **Gleiter-Reparatur am Steg:** Angedockt und beschädigt repariert er sich mit `glider.dockRepairHpPerSec` = **6 HP/s** für
  `dockRepairCostPerHp` = **0,1 E/HP** über die gemeinsame Reparatur-Energieverteilung; ohne Energie pausiert sie.
- **Trefferbox oben rechts:** In der Mission „Räuber besiegt: N“ (Abschüsse der Mission, Ballontreffer zählen nicht). Mit
  `?test` (Mission pausiert) bleibt „Treffer N“ der Übungsballons.
- **Touch-Gürtel:** Im Turm und im Gleiter ausgeblendet. Zu Fuß kompakt (Plätze `belt.slotPxTouch` = **40 px**, Tippziel
  ≥ 40 px) direkt unter Energie-/Wellenzeile, nie in der Bildmitte; im Angriff Deckkraft `attackOpacityTouch` = **0,75**,
  bei Berührung `touchFullTime` = 2 s voll. Bauansicht: Info-Zeile einzeilig (Sockel vorn) unter Wellenzeile und Herz-Medaille (QA F2); Kamerahöhe
  bleibt ≤ 50 m (640×360: 47 m). Per
  Bounding-Box geprüft auf 640×360, 844×390 und Pixel 7 quer (QA-T1, inkl. Randmarker und Trefferbox).
- **Pause:** Feind-Klangschleifen verstummen in der Pause; auf Touch pausiert das Spiel, wenn die App in den Hintergrund geht.
- **Speicherstand:** Baustellenschaden wird gespeichert und beim Laden auf [0, max HP] begrenzt; Nachbauzeit des Gleiters auf
  `glider.rebuildTime` gekappt; Zähler-Obergrenze `save.maxStat`. Ein Belohnungsrelikt geht bei vollem Boden
  (`save.maxDropped`) nie verloren: Das älteste normale abgelegte Relikt weicht.
- **Aufräumarbeiten:** Magische Zahlen aus Mission, Gegnern, Kampf, Gleiter und `main.ts` nach `tuning.ts`; Ereignislisten
  werden getauscht statt neu angelegt; Pools werden nur bei Änderung hochgeladen und bei 0 Instanzen ausgeblendet.
