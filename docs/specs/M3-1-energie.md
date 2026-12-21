# M3.1 – Energie im Kampf: Vorrang statt Überraschung

**Ziel:** Energie wird im Kampf eine **sichtbare, spürbare und faire Entscheidung**. Nichts Kostspieliges läuft im Kampf ohne
Zustimmung des Spielers an. Wird Energie knapp, sinkt die Versorgung **stufenweise und angekündigt** statt schlagartig. Der
Spieler legt mit **einem Tipp** fest, was zuerst Strom bekommt. In Ruhephasen erledigt sich die Wartung von selbst.
Dazu kommt: Das Gleiter-Nicken ist ab jetzt standardmäßig **invertiert** (Flugzeug-Logik), siehe 8.

**Auslöser (Product Owner, wörtlich):** „Wenn der Gleiter Energie automatisch kostet, kann es sein das einem diese in einem Kampf
plötzlich fehlt. Im Kampf muss der Spieler vlt selbst entscheiden können wo er wie viel Energie reinsteckt und was sich von selbst
erholt und was erst nach dem Kampf automatisch erholt. Das Balancing ist hier wichtig für ein gutes Spielgefühl.“

Baut auf M2 3.3 (Energie-Ablauf je Schritt) und M3 (5.1, 5.3, 6.4, 9.2, 17) auf. Alle Werte sind Vorschläge für
`src/config/tuning.ts` (neuer Block `energy.priority`, Ergänzungen in `pylon`, `glider`, `maintenance`). Zeiten in
Simulationszeit, sofern nicht „Echtzeit“ steht. Kampf = Mission in `warning` oder `attack` (`enemiesActive`), Ruhe = `calm` oder `won`.

---

## 1. Befund: Wo fehlt Energie heute „plötzlich“?

| Verbraucher | heute (M3) | Problem |
|---|---|---|
| Gleiter-Nachbau (30 E / 20 s = 1,5 E/s) | startet **automatisch** bei Zerstörung, auch mitten in der Welle | genau der Fall des PO: 30 E verschwinden ungefragt |
| Gleiter-Reparatur am Steg (0,6 E/s) | automatisch, sobald er beschädigt andockt | dito, kleiner |
| Schildkuppel (1 E/s + 0,05 E/HP) | zieht auch in Ruhe; bei leerem Speicher **schaltet sie ab** und bleibt aus | Schild fällt schlagartig, und keiner merkt es rechtzeitig |
| Automatik-Schüsse (0,25 E) | zuerst bedient (Schritt 3), bis 0 | Türme verstummen auf einen Schlag |
| Reparatur, Bau, Herz-Reparatur | gleichrangig anteilig (Schritt 4) | kein Vorrang wählbar |

Grundsatz-Vorschlag des Auftrags geprüft und **übernommen**, mit einer Ausnahme (Herzstein, 3.2): *In Ruhe läuft Wartung
automatisch; im Kampf läuft nichts Kostspieliges automatisch an, außer dem, was der Spieler freigegeben hat.*

---

## 2. Drei Kreise

Jeder Verbraucher gehört zu genau einem **Kreis**. Mehr Ebenen gibt es nicht.

| Kreis | Symbol (HUD) | Verbraucher |
|---|---|---|
| **Abwehr** (`defense`) | Geschützrohr | Automatik-Schüsse **und** bemannter Turm (0,25 E/Schuss) |
| **Schild** (`shield`) | Kuppelbogen | Grundlast eingeschalteter Kuppeln (1 E/s) + Absorption (0,05 E/HP) |
| **Wartung** (`maintenance`) | Schraubenschlüssel | Reparatur von Gebäuden und Herzstein, Gleiter-Reparatur am Steg, Gleiter-Nachbau, Bau |

Das Gleiter-MG kostet weiterhin nichts (M3 6.3). Abriss kostet nichts.

---

## 3. Ruhe und Kampf: was läuft von selbst?

### 3.1 Regeltabelle

| Verbraucher | in Ruhe | im Kampf |
|---|---|---|
| Automatik-Türme | feuern nicht (keine Gegner) | **laufen** (Schalter je Turm wie M3 5.1) |
| Bemannter Turm | läuft | läuft (Notbetrieb, wenn Abwehr nicht zahlen darf, 4.3) |
| Kuppeln | **Ruhebetrieb: 0 E/s**, Kuppel matt sichtbar | ab Beginn der **Vorwarnung** scharf: Hochfahren 2 s, dann 1 E/s |
| Gebäude-Reparatur | **automatisch** (Auto-Wartung) | nur **ausdrücklich** gestartete (Gebäudemenü) – automatische warten |
| Gleiter-Reparatur am Steg | automatisch | wartet; startet bei „Wartung vor“ oder per Halten von E/Y am Steg |
| Gleiter-Nachbau | automatisch | wartet („Nachbau nach der Welle“); startet bei „Wartung vor“ oder per Halten von E/Y am Steg |
| Herzstein-Reparatur | **nur von Hand** (Menü), dann sofort | nur von Hand, dann sofort |
| Bau | von Hand | von Hand |

**Ausdrücklich gestartet** heißt: Der Spieler hat den Auftrag selbst ausgelöst (Menüzeile „Reparieren“, Bau, Halten am Steg).
Solche Aufträge laufen im Kampf im Kreis Wartung. **Automatische** Aufträge (`auto = true`) warten im Kampf mit dem Zustand
`held` und laufen in der nächsten Ruhe ohne Zutun an – es sei denn, der Vorrang steht auf **Wartung** (Kapitel 4): dann laufen
auch sie sofort. Das ist die Antwort auf „was erholt sich von selbst und was erst nach dem Kampf“: Standard = nach dem Kampf,
ein Tipp auf „Wartung vor“ = jetzt.

### 3.2 Auto-Wartung in Ruhe (`maintenance`)
- Beim Eintritt in `calm`/`won` und bei jedem neuen Schaden in Ruhe bekommt jedes beschädigte fertige Gebäude einen automatischen
  Reparaturauftrag; der Gleiter einen Reparatur- bzw. Nachbauauftrag. Kosten und Raten wie bisher (M2 5.6, M3 2, 6.4, 17).
- **Ausnahme Herzstein:** wird **nicht** automatisch repariert. Begründung: Seine Reparatur ist *die* Entscheidung zwischen den
  Wellen (Energie fürs Herz oder für einen Bau) und trägt die Balance „passiv verliert knapp in Welle 5“ (M3 9.1). Statt
  Automatik eine deutliche Erinnerung: In Ruhe zeigt das Herz-Medaillon bei < 100 % ein Schraubenschlüssel-Symbol und der
  Toast „Herzstein beschädigt – reparieren ≈ 22 E“ kommt einmal je Ruhephase (Tippen auf das Medaillon öffnet am Handy das Menü
  am Herzstein, wenn die Figur ≤ 2,6 m davor steht, sonst zeigt ein Pfeil den Weg).
- Toast bei Wellenende: „Wartung läuft: 3 Gebäude, Gleiter · ≈ 28 E“.
- Testmodus (`?test`, Mission angehalten): Auto-Wartung und Ruhebetrieb der Kuppeln **aus** (M2-Verhalten), damit M2-Tests
  stabil bleiben; per Debug schaltbar (10).

---

## 4. Vorrang – das eine Steuerelement

### 4.1 Idee
Der Spieler wählt **einen** Kreis, der **Vorrang** hat. Die anderen beiden folgen in fester Reihenfolge
Abwehr → Schild → Wartung. Drei Stellungen, keine Regler:

| Stellung | Rang 1 | Rang 2 | Rang 3 |
|---|---|---|---|
| **Abwehr vor** (Standard) | Abwehr | Schild | Wartung |
| **Schild vor** | Schild | Abwehr | Wartung |
| **Wartung vor** | Wartung | Abwehr | Schild |

### 4.2 Verteilungsregel (je Physikschritt)
Jeder Rang hat eine **Schwelle** (Anteil der Kapazität) und ein **Gewicht**:

| Rang | Schwelle `floors` | Gewicht `weights` |
|---|---|---|
| 1 | **0 %** | **3** |
| 2 | **15 %** | **2** |
| 3 | **35 %** | **1** |

1. **Speicher nach Vorrang:** Ein Kreis darf aus dem Speicher ziehen, solange `stored` über seiner Schwelle liegt – nie darunter.
   Ist der Speicher reichlich, bekommt also jeder alles (wie heute).
2. **Einnahme wird immer geteilt:** Die Erzeugung dieses Schritts (`income · h`, inkl. Beute) wird auf alle Kreise **mit Bedarf**
   nach Gewicht aufgeteilt (bei Rang 1/2/3 alle mit Bedarf: 50 / 33 / 17 %). Nicht gebrauchte Anteile gehen an die übrigen
   (Wasserstand-Verfahren), der Rest in den Speicher. Für einen Kreis **oberhalb** seiner Schwelle bleibt sein Anteil einfach im
   Speicher (er zieht ihn dort). Ein Kreis **unterhalb** seiner Schwelle lebt nur von seinem Anteil: er ist **gedrosselt**.
3. Umsetzung: je Kreis ein zweckgebundenes Guthaben `credit` (Teil von `stored`, nicht zusätzlich), gespeist nur, solange der
   Kreis gedrosselt ist, gedeckelt auf `creditCap` = 2 E (reicht für einen Schuss und die Dämpfung einer Bombe, 1,5 E). Ausgaben nehmen erst das Guthaben, dann den Speicher
   oberhalb der Schwelle. Reihenfolge im Schritt unverändert: Schild (beginStep) → Schüsse → Wartung (endStep).
4. **Folge:** Kein Kreis fällt je auf null Versorgung, solange er Gewicht hat – **keine Sackgasse**, kein harter Ausfall.
5. **Umsetzung (Engineer, nach Messung):** Schwellen gelten **nur im Kampf** (`warning`/`attack`); in Ruhe ziehen alle Kreise bis 0
   wie in M2 (sonst hätte sich die Ruhe-Wirtschaft und die M2-Abnahme geändert). Hat genau ein Kreis Bedarf und keine Schwelle,
   wird nichts zweckgebunden (bitgleich zum alten Verhalten, Regression M2). Guthaben eines Kreises ohne Bedarf löst sich sofort
   auf (keine liegengebliebene Energie). Bedarf = geglätteter angefragter Verbrauch (`demandSmoothing` 0,5 s).

### 4.3 Verhalten der Verbraucher bei Drosselung
- **Automatik-Türme:** feuern, wenn der Kreis einen Schuss zahlen darf; sonst warten sie (keine Freigabe). Gedrosselt ergibt das
  eine sichtbar langsamere Feuerfolge (Rate ≈ Anteil / 0,25 E Schüsse/s, auf alle Automaten verteilt).
  **Nachtrag (6.4):** ersetzt durch **Notbetrieb der Automatik** – darf der Kreis Abwehr den Schuss nicht zahlen, feuert der
  Automat kostenlos mit halber Rate (`starvedIntervalMul` 2) weiter; Vollbetrieb kostet 1,25 E je Schuss. Gemischt ergibt das eine
  Rate ≈ ½ + ½ · Versorgung, nie unter ½ – gedrosselte Türme werden langsamer, aber nie stumm.
- **Überladung (Nachtrag 6.4):** Vorrang „Schild“ im Kampf überlädt die Kuppeln: Dämpfung 60 → 90 % (`boostAbsorb`), Grundlast
  × 1,5 (`boostDrainMul`), hoch in 0,5 s, herunter in 2 s; die Kuppel leuchtet kräftiger (`domeBoostGlow`). Kuppel-Versorgung
  fällt langsamer als sie steigt (`supplyFall` 1,5 s) – kurzes Umschalten auf „Abwehr“ lässt den Schild nachklingen.
- **Bemannter Turm:** Darf Abwehr nicht zahlen → **Notbetrieb** wie M2 (⅓ Rate, kostenlos). Hitzeleiste zeigt „Notbetrieb –
  Schild hat Vorrang“ bzw. „… Wartung hat Vorrang“, wenn der Grund der Vorrang ist.
- **Kuppeln: Teilversorgung statt Abschalten.** Versorgungsgrad `supply` = bezahlte / gewünschte Grundlast, geglättet
  (Zeitkonstante `supplySmoothing` 0,5 s). Dämpfung = `absorb · supply` (voll 60 %). Absorptionskosten zahlt der Kreis Schild; reicht
  es im Kampf nicht, **streckt der Kreis Schild sie vor** (Schuld bis `creditCap` 2 E) und tilgt sie aus seinen nächsten
  Einnahme-Anteilen – die Kuppel ist danach ein paar Sekunden schwächer (Rückmeldung „Treffer hat sie erschöpft“). Erst wenn auch
  die Schuldgrenze erreicht ist, wird nur der bezahlbare Teil gedämpft. (Ein zunächst umgesetzter fester Rest von 1,5 E für die
  Dämpfung ließ die Kuppel beim Erreichen von 0 E ≈ 9 s ganz ausfallen – genau der Abgrund, den M3.1 abschaffen soll; ersetzt.)
  Die Kuppel wird mit `supply` blasser und flackert unter 50 %.
  **Das automatische Abschalten bei leerem Speicher entfällt** (M2 3.3 Schritt 2, Ereignis `pylonAutoOff`); von Hand ausschalten
  bleibt. Die Sackgasse, gegen die es eingeführt wurde, verhindern jetzt Ruhebetrieb und Einnahme-Teilung.
- **Wartung:** Aufträge laufen anteilig langsamer (wie heute bei Mangel), Zustand „pausiert“ nur, wenn der Anteil 0 ist.

### 4.4 Verhalten bei 0 Energie
Alle Kreise sind gedrosselt und teilen nur die Einnahme (mindestens Grundstrom 0,5 E/s). Mit Abwehr vor und Bedarf in allen
Kreisen: Abwehr 0,25 E/s (= 1 Schuss/s à 0,25 E), Schild 0,17, Wartung 0,08 E/s. Die Insel ist nie ganz wehrlos, aber deutlich
schwach – das soll man fühlen. **Nachtrag:** Automaten feuern bei 0 E im Notbetrieb (½ Rate, kostenlos) plus die wenigen
bezahlten Schüsse (0,25 E/s ÷ 1,25 E); der bemannte Turm wie bisher ⅓ Rate kostenlos. Die Energieleiste pulsiert rot wie M2 (`starved`).

### 4.5 Vorwarnung
- **Prognose** je Kreis mit Bedarf: `eta = (stored − Schwelle) / −netSmoothed`, nur wenn `netSmoothed < −0,1 E/s`.
  **Nachbesserung (6.4.2/6.4.3):** zweistufig. **Stufe 1 „gelb, still“** (pessimistische Prognose aus Bilanz, gehaltenem
  Schussbedarf und Anflug): Kerbe pulsiert dezent gelb, kein Ton. **Stufe 2** (Prognose aus Kampf-Mitteln und Dauerverbrauch;
  Anflug zählt nur bei Ankunft ≤ 8 s und Bedarf der Gegner über der Reserve) ist die eigentliche Vorwarnung (unten).
  Beide erlöschen erst, wenn ihre Prognose 1,5 s lang über 12 s liegt (kein Flackern).
- Stufe 2: `eta ≤ warnEta` (**10 s**) → **Vorwarnung**: Kerbe dieses Kreises auf der Energieleiste pulsiert bernstein, leises
  Ticken (2 Hz, Holzklöppel) aus der Energieleiste; beim Rang-1-Kreis Text „Speicher leer in 0:08“.
- Schwelle erreicht → **gedrosselt**: Symbol des Kreises bernstein, Klang „Drossel“ (zwei fallende Messingtöne, je Kreis eigene
  Tonhöhe), Toast **einmal je Kreis und Welle**: „Wartung gedrosselt – unter 35 %“. Erholung über Schwelle + 2 % (Hysterese
  `warnHysteresis`) → Symbol wieder hell, steigender Ton.
- **Erste Drosselung je Mission:** zusätzlich Hinweis „[T] Zeitlupe · [V] Vorrang wechseln“ (Gamepad „[↑] · [View]“,
  Touch „Zeitlupe · Symbol antippen“), 4 s Echtzeit.

### 4.6 Bedienung

| | Maus/Tastatur | Gamepad | Touch |
|---|---|---|---|
| Vorrang weiterschalten (Abwehr → Schild → Wartung → Abwehr) | **V** tippen | **View/Back** (`Pad8`) | – |
| Vorrang direkt wählen | Klick auf ein Kreis-Symbol (nur bei freiem Mauszeiger) | – | **ein Tipp** auf das Kreis-Symbol |

- Wirkt in allen Modi (zu Fuß, Turm, Gleiter, Bauansicht, Gebäudemenü), nicht in Pause/Tafeln. Jede Stellung ist mit höchstens
  2 Tasten/1 Tipp erreichbar. Umschalten wirkt **sofort** und kostet nichts.
- Neue Aktionen in `src/input`: `priorityNext` (`KeyV`, `Pad8`), `priorityDefense`/`priorityShield`/`priorityMaintenance`
  (`TouchPrioDefense`/`…Shield`/`…Maint`). Belegung frei änderbar (M4-Menü).
- Rückmeldung beim Umschalten: Schalthebel-Klack + Toast 1,2 s Echtzeit „Vorrang: Schild“; Kerben auf der Energieleiste wandern
  mit 0,2 s Echtzeit an die neuen Stellen.
- Die Stellung **bleibt** über Wellen hinweg erhalten und wird gespeichert. Bei Beginn jeder Vorwarnung erscheint sie im
  Vorwarnungs-Toast: „Räuber im Anflug · Vorrang: Wartung [V]“, damit niemand mit vergessenem „Wartung vor“ in die Welle geht.

### 4.7 HUD: die Energie-Weiche

- **Energieleiste** (M2, unverändert breit) bekommt **zwei Kerben** an den Schwellen von Rang 2 und 3, jeweils mit dem kleinen
  Symbol des Kreises darüber. Wer die Füllung über die Kerbe sinken sieht, weiß, wer jetzt gedrosselt wird – ohne Zahlen.
- **Weiche:** drei Kreis-Symbole in einer Reihe, Rang-1-Symbol größer mit Messingrahmen. Je Symbol ein Zustandspunkt:
  hell = voll versorgt · bernstein = gedrosselt · grau = kein Bedarf · Sanduhr = Aufträge warten auf Ruhe (`held`, mit Anzahl).
  - Desktop/Gamepad: rechts an der Energieleiste, Symbole 28 px.
  - Touch: Reihe direkt **unter dem Zeitschalter** (oben links), Symbole mit **Tippziel ≥ 40 px**; darf Stick-Zone, Zeitschalter,
    Pause, Herz-Medaillon, Gürtel und Randmarker nicht überlappen (Bounding-Box-Prüfung wie M3 QA-T1, 640×360 und 844×390).
  - In Turm und Gleiter sichtbar (Touch: 80 % Deckkraft, bei Berührung 2 s voll).
- **In Zeitlupe** klappt die Weiche auf (Denkpause): je Kreis Name, Versorgung in % und Prognose („Schild drosselt in 0:12“,
  „Abwehr: 54 %“). Damit ist die Zeitlupe der Ort zum Umverteilen; Umschalten in Zeitlupe kostet keine extra Reserve.
- Dezente Fluss-Anzeige: Die Bilanz „−2,7/s“ der Energieleiste bekommt bei Drosselung ein kleines Symbol des stärksten
  Verbrauchers davor (z. B. Rohr „−2,7/s“).

### 4.8 Zusammenspiel mit der Zeitlupe
Alle Raten laufen in Simulationszeit: Zeitlupe (0,3×) streckt die 10-s-Vorwarnung auf ≈ 33 s Echtzeit. Die Reserve (6–8 s +
Abschuss-Bonus, M3 7.2) reicht für 2–3 Umverteilungs-Momente je Welle. Keine automatische Zeitlupe beim Drosseln (wäre
bevormundend und würde Reserve ungefragt verbrauchen); stattdessen der Hinweis aus 4.5.

---

## 5. Gleiter: Nachbau und Reparatur am Steg

- Zerstört im Kampf → Zustand `rebuilding` mit `held = true`: Gerüst am Steg, Schild „Nachbau nach der Welle“, Hinweis
  `[E halten] Nachbau jetzt · 30 E` (Gamepad Y halten, Touch Kontextknopf „Nachbau jetzt“). Halten = ausdrücklicher Auftrag
  (läuft dann im Kreis Wartung).
- Beschädigt angedockt im Kampf: `[E] fliegen · [E halten] reparieren` (Kosten im Hinweis, z. B. „≈ 6 E“).
- Bei „Wartung vor“ laufen beide sofort; bei Wellenende laufen sie automatisch an.
- Verteilung wie jeder Wartungsauftrag; Raten unverändert (`rebuildCost` 30 / `rebuildTime` 20, `dockRepairHpPerSec` 6,
  `dockRepairCostPerHp` 0,1).

---

## 6. Balance

### 6.1 Rechnungen (Simulationszeit, Kapazität 200 = Grund + 1 Generator, Schwellen 30 / 70 E)

**W5 „Festung“** (4 Türme, 2 Kuppeln, 1 Windrad, 1 Generator, Turm 0 bemannt; M3 9.2): Einnahme 2,75 + Beute 0,8 ≈ **3,55 E/s**;
Bedarf Abwehr 3,8 (3 Automaten 2,0 + bemannt 1,8), Schild 2,5 (inkl. Absorption), Wartung 0,3 → Bilanz −3,05 E/s, Start 200 E.

| Zeit | heute (M3) | neu, Abwehr vor | neu, Umschalten auf Schild vor bei der Schild-Vorwarnung |
|---|---|---|---|
| 0–43 s | alles voll | alles voll | alles voll |
| 43 s | – | Wartung unter 70 E gedrosselt (Vorwarnung ab 33 s); ihr Bedarf 0,3 E/s ist durch ihren Einnahme-Anteil (0,59) gedeckt | dito |
| ≈ 46 s | – | Vorwarnung Schild | Spieler schaltet auf Schild vor |
| ≈ 56 s | – | Schild gedrosselt: 1,30 E/s → `supply` 52 %, Dämpfung ≈ 31 % | Abwehr unter 30 E gedrosselt: 1,30 E/s = 34 % Feuer, Schild voll |
| ≈ 62 s | – | Vorwarnung „Speicher leer“ | – |
| ≈ 66 s | **Speicher leer, beide Kuppeln aus, Automaten stumm** – ohne Vorwarnung | – | – |
| ≈ 72 s | – | Speicher leer: Abwehr 1,95 E/s (≈ 52 % Feuer), Schild 52 %, Wartung voll | Schild hält bis ≈ 112 s (Ende der Welle) |

Lesart: Statt eines Abgrunds bei 66 s drei angekündigte Stufen mit 10–16 s Abstand; der Spieler entscheidet, ob ihm in der
Schlussphase Herz-Schutz oder Feuerkraft wichtiger ist. Beide Wege sind vertretbar – das ist die gewünschte Entscheidung.

**Gleiter im Kampf zerstört** (W4, bei t = 30 s): heute −30 E in den folgenden 20 s (1,5 E/s ≈ 6 Automatik-Schüsse/s weniger
Spielraum); neu 0 E bis Wellenende, außer der Spieler will ihn sofort.

**W5 „ausgewogen“** (M3 9.2, −0,6 E/s): ohne Reparatur im Kampf keine Drosselung; startet der Spieler mitten in der Welle die
Herz-Reparatur (+1,25 E/s), unterschreitet er nach ≈ 70 s die Wartungs-Kerbe → genau dann wird „Wartung vor“ eine Frage.

**Passiv** (nur Start-Türme, nie bauen, nie Herz reparieren): Abwehr vor ist für Automaten identisch zu heute (Schwelle 0, keine
Kuppeln, keine Wartung im Kampf) → Harness-Werte M3 9.5 unverändert (W3 ≈ 290, W4 292, W5 434). Herz zu Beginn W5:
800 − 290 − 292 ≈ 218 < 434 → **verloren in Welle 5** wie bisher. Auto-Wartung repariert nur Türme (billig, ≈ 5–10 E je Ruhe).

**Ruhebetrieb der Kuppeln** spart je Kuppel 90 E je Ruhephase (vorher zog sie 1 E/s auch in Ruhe). Die Ruhe-Wirtschaft wird
dadurch lockerer – gewollt: Die Spannung gehört in den Kampf. Kosten je Welle und Kuppel: 15 E Vorwarnung + Angriff.

### 6.2 Werte für `tuning.ts`

```ts
energy: {
  // … bestehend …
  priority: {
    /** Standard-Stellung; Reihenfolge der übrigen Kreise */
    default: 'defense' as EnergyCircle,
    order: ['defense', 'shield', 'maintenance'] as readonly EnergyCircle[],
    /** Schwelle je Rang (Anteil der Kapazität) und Gewicht für die Einnahme-Teilung */
    floors: [0, 0.15, 0.35] as readonly number[],
    weights: [3, 2, 1] as readonly number[],
    /** zweckgebundenes Guthaben je gedrosseltem Kreis (E, ≥ ein Schuss); zugleich Grenze der vorgestreckten Schild-Dämpfung */
    creditCap: 2,
    /** Vorwarnung ab Prognose (s Sim), nur bei Bilanz unter warnNet (E/s); Erholung bei Schwelle + Hysterese */
    warnEta: 10, warnNet: -0.1, warnHysteresis: 0.02,
    /** Nachbesserung 6.4.2: Hysterese der Vorwarnung, gehaltener Schussbedarf, Anflug-Prognose */
    warnEtaClear: 12, warnClearHold: 1.5, warnShotFall: 15, warnMinApproachSpeed: 5,
    /** Nachschärfung 6.4.3 (zweistufig): Stufe 2 aus Kampf-Mitteln, Anflug nur bei Ankunft ≤ 8 s und Bedarf > Reserve */
    warnAvgMinT: 10, warnArriveMax: 8, warnNeedPerHp: 0.15, warnNeedPriorHp: 200, warnNeedMargin: 0.5, warnRearm: 0.05,
    /** Glättung des Kuppel-Versorgungsgrads (s) */
    supplySmoothing: 0.5,
    /** Hinweis „[T] Zeitlupe · [V] Vorrang“: einmal je Mission, Dauer (s Echtzeit) */
    hintTime: 4,
    /** Toast beim Umschalten (s Echtzeit), Kerben-Bewegung (s Echtzeit) */
    switchToastTime: 1.2, notchMoveTime: 0.2,
  },
},
maintenance: {
  /** Auto-Wartung in Ruhe; Herzstein ausgenommen (3.2) – nie automatisch, deshalb kein Schalter (Nachbesserung 6.4.2) */
  autoInCalm: true,
  /** automatische Aufträge warten im Kampf, außer bei Vorrang „Wartung“ */
  holdAutoInCombat: true,
  /** Halten am Steg für ausdrücklichen Gleiter-Auftrag (s Echtzeit, wie Gebäudemenü) */
  holdTime: 0.35,
},
// build.buildings.pylon:
calmDrain: 0,            // Ruhebetrieb
spinUp: 2,               // Hochfahren bei Vorwarnung (s), Dämpfung linear 0 → voll
autoOffWhenEmpty: false, // ersetzt das Abschalten aus M2 3.3 (QA F2)
// glider:
invertPitch: true,       // Kapitel 8
```
`EnergyCircle = 'defense' | 'shield' | 'maintenance'`. Unverändert: Schusskosten 0,25 E, Kuppel 1 E/s und 0,05 E/HP, alle
Reparaturraten, Nachbau 30 E / 20 s.

**Nachtrag (6.4) – zusätzliche Werte:**
```ts
energy.priority.supplyFall: 1.5,               // Kuppel-Versorgung fällt langsamer (s)
build.buildings.pylon: { boostAbsorb: 0.9, boostDrainMul: 1.5, boostUp: 0.5, boostDown: 2, domeBoostGlow: 0.6 },
combat.autoTurret: { energyPerShot: 1.25 /* war 0,25 */, starvedIntervalMul: 2 /* Notbetrieb ½ Rate */ },
```
Bemannter Turm unverändert (0,25 E, Notbetrieb ⅓). Kuppel-Grundlast 1 E/s und 0,05 E/HP unverändert.

**Stellschrauben bei der Messung** (in dieser Reihenfolge): `floors` (Rang 2: 0,10–0,20; Rang 3: 0,30–0,45), `weights`
(3/2/1 ↔ 4/2/1), `warnEta` (8–12 s). Schusskosten nur anfassen, wenn E8 ohne Wartung im Kampf nie drosselt.

### 6.3 Messplan (`npm run balance`)

Harness-Erweiterungen (`tests/sim/harness.ts`): `Scenario.priority`, `priorityScript: { t: number; priority: EnergyCircle }[]`,
`gliderDestroyedAt?: number` (setzt `sim.glider` auf `rebuilding`), `repairHeartAt?: number`, `campaign: true` (Wellen 1…5
nacheinander mit Ruhephasen 90 s inkl. Erzeugung, Auto-Wartung und optionalem Herz-Reparieren; Herz-HP wird übernommen),
`income` aus echten Bauten statt `infiniteEnergy`. Neue Ergebnisfelder: Zeit je Kreis gedrosselt, Zeitpunkte Vorwarnung/Drosselung,
**Vorwarnzeit** (Vorwarnung → Drosselung) je Kreis, Abwehr-Versorgung Ø, Schild-`supply` Ø, Herzschaden, `minEnergy`.

| # | Szenario | Seeds | Ziel |
|---|---|---|---|
| M1 | Passiv, Kampagne W1–5, Start-Türme, Abwehr vor, keine Herz-Reparatur | 1–10 | **verloren in Welle 5** in ≥ 8/10; W1–W4 überstanden 10/10 |
| M2 | Passiv Einzelwellen (wie M3 9.5) | 1–20 | bitgleich zu M3 9.5 (Regression: Abwehr vor = altes Verhalten) |
| M3 | Festung W5, Abwehr vor, Start 200 E | 1–10 | erste Abwehr-Drosselung ≥ 25 s nach der ersten Vorwarnung; Herzschaden ≤ heute |
| M4 | Festung W5, Script „Schild vor“ ab Schild-Vorwarnung | 1–10 | im Mittel weniger Herzschaden **und** mehr Gebäudeschaden/-verluste als M3 – echte Abwägung, kein Weg ist in beiden Werten besser |
| M5 | Aktiv, Kampagne: Bot bemannt Turm 0, Herz in jeder Ruhe reparieren, 1 Kuppel Sockel 3, Script: Schild vor solange ein Bomber ≤ 60 m vom Herz, sonst Abwehr vor | 1–10 | **gewonnen 10/10**, Herz am Ende ≥ 40 % |
| M6 | wie M5, aber nie umschalten (Abwehr vor) | 1–10 | gewonnen ≥ 8/10, Herz am Ende im Mittel ≥ 10 Prozentpunkte unter M5 (Umschalten lohnt sich spürbar) |
| M7 | W4, Gleiter bei t = 30 s zerstört, sonst wie M5 | 1–10 | Energie am Wellenende = ohne Zerstörung ± 1 E; Nachbau startet bei `calm` |
| M8 | W5 ausgewogen (M3 9.2) + Herz-Reparatur bei t = 20 s | 1–10 | Wartung wird gedrosselt (≥ 1 Drosselung), Abwehr nie unter 80 % Versorgung |
| M9 | Robustheit: M1/M3/M5 mit `floors` ±0,05 je Rang und `weights` 4/2/1 | 1–10 | Ziele M1 und M5 halten |

Die Tabelle mit Ergebnissen kommt wie in M3 9.5 als Abschnitt in diese Spezifikation (Engineer), Regressionen in
`tests/unit/m3balance.test.ts` (M1, M2, M5).

### 6.4 Messergebnisse (Engineer, `npm run balance -- tests/sim/m31.test.ts`, Seeds 1–10)

Werte unverändert wie 6.2 (`floors` 0 / 0,15 / 0,35, `weights` 3 / 2 / 1, `warnEta` 10 s, `creditCap` 2). Zusätzlich in
`tuning.ts`: `warnEtaClear` 12 s (Vorwarnung erlischt erst über 12 s Prognose), `demandSmoothing` 0,5 s, `demandMin` 0,02 E/s,
`soundCooldown` 2 s, `tickHz` 2, Touch `touchTargetPx` 40 / `touchDimOpacity` 0,8 / `touchFullTime` 2 s,
`maintenance.heartMedalRange` 2,6 m, Kuppel `domeMatte` 0,35 / `domeFlickerHz` 7, `audio.throttleHz`. `shieldReserve` entfällt
(siehe 4.3, Vorstrecken). Harness: dieselben Module wie das Spiel (`BaseSim`, `CombatSim`, `Mission`, `autoTurret.ts`),
Auto-Wartung an, Ruhebetrieb der Kuppeln in der Kampagne; Einzelwellen starten ohne Vorwarnung (Kuppeln voll hochgefahren).

| # | Ergebnis | Ziel | |
|---|---|---|---|
| M1 | Kampagne passiv: W1/W2 0, W3 292, W4 292 Herzschaden, **verloren in W5 10/10** | verloren in W5 ≥ 8/10, W1–4 10/10 | ✔ |
| M2 | Einzelwellen p2/m2/p2k/p4 W1–5, Seeds 1–20: Herzschaden, Kills, Schüsse, Gebäudeschaden **bitgleich** zum Stand vor M3.1; einzig `energyEnd` teils −1 E (Auto-Wartung beginnt im Schritt des Wellenendes) | bitgleich | ✔ |
| M3 | Festung W5, Start 200 E: Herzschaden 0, Speicher min Ø 180 E, **keine Vorwarnung, keine Drosselung** (Bilanz positiv: Automaten feuern nur auf Ziele, 336 Schüsse in 64 s ≈ 1,3 E/s statt 3,8 E/s aus 6.1; Einnahme 2,75 + Beute ≈ 3,7 E/s) | Abwehr-Drosselung ≥ 25 s nach Vorwarnung; Herzschaden ≤ heute (heute 0) | ✘ Szenario nicht knapp |
| M4 | = M3 (Schild-Vorwarnung kommt nie) | echte Abwägung | ✘ nicht messbar |
| M5 | Kampagne aktiv (bomber60): **gewonnen 10/10**, Herz am Ende Ø 95 % (min 91 %), Vorwarnungen Abwehr/Schild in W5, keine Drosselung (min 32 E) | gewonnen 10/10, Herz ≥ 40 % | ✔ |
| M6 | nie umschalten: gewonnen 10/10, Herz Ø 95 % → **Δ zu M5 = 0 Pp** | gewonnen ≥ 8/10 ✔, Δ ≥ 10 Pp | ✘ (nichts knapp, Vorrang wirkungslos) |
| M7 | W4, Gleiter bei 30 s zerstört: Energie am Wellenende Δ = **0 E** (10/10), am Ende wartend 10/10, Nachbau beginnt im ersten Ruhe-Schritt | Δ ± 1 E, Nachbau bei `calm` | ✔ |
| M8 | Ausgewogen W5, Herz 300 HP, Reparatur bei 20 s (−25 E): Speicher min Ø 187 E, **keine Wartungs-Drosselung**, Abwehr nie unter 100 % | ≥ 1 Drosselung, Abwehr ≥ 80 % | ✘ Szenario nicht knapp (Abwehr-Teil ✔) |
| M9 | `floors` ±0,05 und `weights` 4/2/1: M1 10/10 verloren in W5, M5 10/10 gewonnen (Herz Ø 95 %) | M1, M5 halten | ✔ |

**Zusatzmessung „knappe Festung“** (4 Türme, 2 Kuppeln, kein Erzeuger, Start 100 E, Turm 0 bemannt), damit die Regel überhaupt
greift:

| Stellung | Herzschaden Ø | Gebäudeschaden Ø | Abwehr-Versorgung Ø | Kuppel-Versorgung Ø | Wellendauer |
|---|---|---|---|---|---|
| vor M3.1 (Kuppeln schalten bei 0 E ab) | 97 | 60 | – | – | 70 s |
| Abwehr vor | **0** | 59 | 100 % | 80 % (Schild-Vorwarnung Ø 24 s, Drosselung ab 44 s) | 64 s |
| Schild vor ab Schild-Vorwarnung | 281 | 91 | 38 % | 80 % | 82 s |
| Schild nur bei Bomber ≤ 60 m (bomber60) | 281 | 91 | 38 % | 80 % | 82 s |

Lesart (kritisch): Die Regel tut technisch, was sie soll – Vorwarnung 20 s vor der ersten Drosselung, keine Sackgasse, kein
Kuppel-Ausfall, gegenüber M3 deutlich weniger Herzschaden (97 → 0). **Eine echte Abwägung ist sie in der heutigen Wirtschaft aber
nicht:** „Schild vor“ hebt die Kuppel-Versorgung praktisch nicht (80 % → 80 %, bei leerem Speicher bekommt der Schild nur seinen
Einnahme-Anteil 3/6 statt 2/6), kostet die Abwehr aber 60 Prozentpunkte – Gegner leben länger, die Welle dauert länger, das Herz
nimmt mehr Schaden. Auch mit `weights` 6/2/1 oder 10/1/1 und `floors` 0,3/0,5 bleibt „Abwehr vor“ in beiden Werten besser
(gemessen, Herzschaden „Schild vor“ 298–583). Die erlaubten Stellschrauben (6.2) können das nicht drehen; die Szenarien M3/M4/M6/M8
werden außerdem in der heutigen Wirtschaft gar nicht knapp. **Offen für Game-Designer/PO** (keine Werte geändert): (a) gedrosselte
Automaten im Notbetrieb wie der bemannte Turm (⅓ Rate, kostenlos), damit „Schild vor“ die Türme nicht stumm macht; (b) „Schild vor“
mit echtem Bonus (z. B. Dämpfung 60 → 80 %); (c) Wirtschaft in W5 knapper (Kuppel 1 → 1,5 E/s) – sonst bleibt der Vorrang ein
Sicherheitsnetz, das selten greift.

#### 6.4.1 Nachtrag: Notbetrieb der Automatik, knappere Wirtschaft, Überladung (Entscheidung Lead: a + c, b falls nötig)

Ziel: echte Entscheidung – Bomber-Phasen sprechen für „Schild vor“, Schwärmer-Phasen für „Abwehr vor“; ein situatives Skript
(Schild vor, solange ein Bomber ≤ 60 m vom Herz ist, sonst Abwehr vor) schlägt beide statischen Stellungen um ≥ 15 % Herzschaden
(Seeds 1–10). Harness: `RUNS=E` misst Festung und knappe Festung je in den drei Stellungen `abwehr` / `schild` / `situativ`
(`tests/sim/m31scenarios.ts`, `stance()`), dazu eine Phasen-Probe (W5 ersetzt durch „Bomber-Lage“ 3 Bomber + 4 Schwärmer bzw.
„Schwärmer-Lage“ 16 Schwärmer). `OV="pfad=wert;…"` überschreibt Tuning-Werte für Sweeps (gemeinsam mit `sweep.test.ts`).
Spiel und Harness nutzen dieselbe Logik (`BaseSim.shotStarved`, `stepAutoTurret`).

**Hebel und Werte**
- **(a) Notbetrieb der Automatik**, kostenlos, **½ Rate** (`starvedIntervalMul` 2). ⅓ wie beim bemannten Turm war zu schwach: in
  der knappen Festung lag der Herzschaden dann in allen drei Stellungen bei 350–420, „situativ“ hatte nichts zu verteilen.
- **(c) Wirtschaft knapper über die Schusskosten der Automatik: 0,25 → 1,25 E** (Vollbetrieb verdoppelt die Feuerrate gegenüber
  dem Notbetrieb). Kuppel-Grundlast höher (1,25–1,5 E/s) oder Turm-Unterhalt brachen M5 (magere Wirtschaft, 1 Kuppel) bzw. M1;
  höhere `absorbCost` wirkte verkehrt (die Kuppel konnte Bomben nicht mehr bezahlen). Verglichen (knapp-Vorteil situativ / Festung
  drosselt / kürzeste Vorwarnzeit knapp): 1,0 E → 57 % / nein / 13,8 s; **1,25 E → 52 % / ja / 4,5 s**; 1,1 E → 50 % / teils /
  6,2 s; 0,75 E + Kuppel 1,5 E/s → 11 % ✘. Gewählt 1,25, weil nur damit die Festung in W5 tatsächlich drosselt (Auftrag c).
- **(b) Überladung bei „Schild vor“ war nötig:** Mit (a)+(c) allein blieb „Schild vor“ schlechter (die Kuppel bekam bei leerem
  Speicher nur ihren Einnahme-Anteil, die Dämpfung stieg kaum). Mit Überladung 90 % Dämpfung zu 1,5 × Grundlast lohnt Schild in
  Bomber-Lagen. Rampe 0,5 s hoch / 2 s herunter und `supplyFall` 1,5 s verhindern, dass „situativ“ beim Zurückschalten noch
  fallende Bomben ungedämpft abbekommt.

**Vorher (Stand vor dem Nachtrag) → nachher, Seeds 1–10**

| # | vorher | nachher | Ziel | |
|---|---|---|---|---|
| M1 | verloren W5 10/10, W1–4 10/10 | verloren W5 10/10, W1–4 10/10 (W3 292, W4 292–438) | ≥ 8/10 | ✔ |
| M3 Festung, Abwehr vor | Herz 0, nie gedrosselt (min Ø 180 E) | Herz 0, Gebäude 59; Schild gedrosselt 10/10 (ab Ø 60 s, Vorwarnzeit min 18,7 s), Abwehr nie (min 12 % Versorgung) | knapp in W5 | ✔ (Schild) |
| M4 Festung, Schild ab Vorwarnung | = M3 | Herz 0, Gebäude 56; Abwehr gedrosselt 10/10 ab Ø 45 s, Vorwarnzeit min 18,0 s | Abwägung | ~ (Herz bleibt 0) |
| M5 aktiv, bomber60 | gewonnen 10/10, Herz Ø 95 % (min 91) | **gewonnen 10/10, Herz Ø 66 % (min 54)** | 10/10, ≥ 40 % | ✔ |
| M6 nie umschalten | Herz Ø 95 %, Δ 0 Pp | Herz Ø 40 %, **Δ zu M5 = 26 Pp** | Δ ≥ 10 Pp | ✔ (vorher ✘) |
| M7 Gleiter zerstört | Δ 0 E | Δ 0 E, Nachbau in Ruhe 10/10 | ± 1 E | ✔ |
| M8 ausgewogen + Herz-Reparatur | keine Wartungs-Drosselung (min 187 E) | keine Wartungs-Drosselung (min Ø 102 E), Abwehr 100 % | ≥ 1 Drosselung | ✘ unverändert offen |
| M9 floors ±0,05 / weights 4/2/1 | M1, M5 halten | M1 10/10 verloren W5; M5 10/10 gewonnen, Herz Ø 61–66 % | halten | ✔ |

**Entscheidungsmessung (Herzschaden Ø, Seeds 1–10; aller Herzschaden stammt von Bomben, Schwärmer-Bolzen treffen das Herz nicht)**

| Szenario | Abwehr vor | Schild vor | situativ | situativ vs. beste statische |
|---|---|---|---|---|
| knappe Festung vorher | 0 | 281 | 281 | – (Abwehr vor dominiert) |
| **knappe Festung nachher** | 144 (Gebäude 85) | 188 (Gebäude 87) | **69** (Gebäude 75) | **−52 %** ✔ (Ziel ≥ 15 %) |
| Festung nachher | 0 (Gebäude 59) | 0 (Gebäude 59) | 0 (Gebäude 51) | Herz nicht unterscheidbar |
| Phase knapp: Bomber-Lage | 138 | **92** | 98 | Schild vor schlägt Abwehr vor um 33 % ✔ |
| Phase knapp: Schwärmer-Lage | Herz 0, Gebäude 89, E-Ende 2 | Herz 0, Gebäude 58, E-Ende 4 | = Abwehr | ✘ Schild vor auch hier besser (Gebäude) |
| Phase Festung: Schwärmer-Lage | Herz 0, Gebäude 65, **E-Ende 124** | Herz 0, Gebäude 53, E-Ende 108 | = Abwehr | Abwehr spart Energie, Schild schützt Gebäude |

Unit-Regel (`tests/unit/m3balance.test.ts`): knapp, Seeds 1–8, situativ ≤ 0,85 × beste statische Stellung.

**Vorwarnzeit (Vorwarnung → erste Drosselung, Minimum je Welle, Drosselungen ≤ 2 s nach einem Umschalten ausgenommen):** Einzelwellen
≥ 10 s (Festung 17,6–18,7 s, knapp Abwehr vor 12,3/16,4 s, M7 20,8 s) – **Ausnahme:** knapp „Schild vor“, Kreis Abwehr min 4,5 s
(Ø-Vorwarnung 10 s, Drosselung Ø 20 s; die teuren Automaten-Salven leeren den Speicher schneller, als die geglättete Prognose
nachzieht). Kampagne M5/M6, Kreis Schild: min 1,0–1,6 s, weil der Speicher am Ende der Ruhe mit wenig Reserve in die Welle geht.
Eine pegelbasierte Zusatz-Vorwarnung und `warnEta` 12/14 s änderten das nicht messbar (verworfen). Kein Totalausfall: Automaten
bleiben im Notbetrieb aktiv, Kuppeln teilversorgt.

**Bewusste Regression (Einzelwellen-Sweep p2/m2/p2k/p4, Seeds 1–20, echte Energie):** p2 W2 jetzt mit etwas Herzschaden (7/20),
p2 W5 ab 60 E Start verloren 19/20 (vorher Ø 434), p4 ohne Erzeuger W3 ≈ 250 (vorher 0), W5 434 (vorher 0). Mit unbegrenzter
Energie sind alle Werte bitgleich zu vorher. Folge des Auftrags (c): Ohne Erzeuger reicht der Speicher für Automaten-Vollbetrieb
nicht mehr; Unit-Goldwerte (M2) und E2E C22 (jetzt mit „genug Energie“ in beiden Läufen) angepasst.

**Lesart:** Die Entscheidung ist jetzt echt, wo die Energie knapp ist: Bomber im Anflug → Schild vor (Überladung), sonst Abwehr vor
(doppelte Feuerrate) – das Skript schlägt beide festen Stellungen deutlich. In der reich versorgten Festung entscheidet der Vorrang
über Energie und Gebäudeschaden, nicht über den Herzschaden (alle Bomber fallen vor dem Abwurf). In der Schwärmer-Lage ist „Abwehr
vor“ nur beim Energie-Rest besser; den Gebäudeschaden senkt auch dort die Überladung (offen, Kapitel 13).

**Weitere Umsetzungs-Abweichungen (Engineer):**
- Herz-Medaillon (3.2): Steht die Figur weiter als 2,6 m vom Herzstein, zeigt ein Tipp statt eines Pfeils den Hinweis
  „Herzstein: zur Inselmitte gehen“ (kein Weg-Pfeil umgesetzt).
- Stick-Zone (4.7/E19): Die Stick-Zone ist die linke Bildhälfte über die ganze Höhe – auch Zeitschalter und Pause liegen darin.
  „Keine Überlappung“ ist deshalb so umgesetzt und geprüft: Die Weiche liegt oben links unter dem Zeitschalter in der oberen
  Bildhälfte, ihre Symbole fangen die Berührung ab (kein Stick, keine Bewegung beim Tippen), und sie überlappt kein anderes
  Bedienelement und hält Abstand zu Randmarkern.
- Touch: Kerben-Symbole liegen in der Energieleiste statt darüber (die Leiste sitzt am oberen Bildrand).
- Erste-Drosselung-Hinweis lautet „[T] Zeitlupe · [V] Vorrang wechseln“ (wie 4.5).

#### 6.4.2 Nachbesserung (Review dafe0ee, Lead-Playtest, Lead-Entscheidungen A–D)

**Vorwarnung (Lead A, Review 9).** Die Prognose nimmt jetzt die pessimistischste von drei Abnahmen (E/s):
1. gemessen: `−netSmoothed` (wie bisher);
2. **gehaltener Schussbedarf:** Türme mit Ziel melden je Schritt ihren vollen Bedarf (Automatik `1,25 E / (0,11 s · 2)` je Turm,
   bemannt beim Feuern), steigt sofort, fällt mit `warnShotFall` 15 s – Feuerpausen zwischen zwei Salven heben die Warnung nicht
   auf; dazu Bedarf Schild und Wartung, minus Erzeugung;
3. **Anflug:** Türme ohne Ziel schätzen im Zielwahl-Takt, wann der nächste Gegner in Reichweite ist (`approachTime`: Abstand
   jenseits 75 m / Geschwindigkeit, mindestens `warnMinApproachSpeed` 5 m/s) → `eta = Ankunft + (Speicher − Schwelle) / Bedarf`.

`eta ≤ warnEta` (10 s) → Vorwarnung; sie erlischt erst, wenn die Prognose `warnClearHold` 1,5 s lang über `warnEtaClear` 12 s
liegt oder fehlt (vorher: sofort aus, sobald die Bilanz über −0,1 E/s stieg – Flackern). Spiel und Harness nutzen dieselbe
Logik (`BaseSim.updateCircles`, `stepAutoTurret`, `stepMannedTurret`).

**Messung Vorwarnzeit** (`npm run balance -- tests/sim/m31.test.ts`, Seeds 1–10; je Welle erste Drosselung eines Kreises,
ohne Drosselungen ≤ 2 s nach einem Vorrang-Wechsel; gemessen ab Beginn der Vorwarnung, die unmittelbar vor der Drosselung lief –
auch aus der Vorwarnungs-Phase der Mission; strenger als in 6.4.1, dort ab der *ersten* Vorwarnung der Welle). „Vorher“ = Stand
d9a7faa mit derselben Messung. Einsätze = wie oft die Vorwarnung je Lauf anging (Flackern).

| Szenario | Kreis | vorher min / Ø (ohne Vorwarnung) | Einsätze vorher | **nachher min / Ø** | Einsätze nachher |
|---|---|---|---|---|---|
| M1 passiv Kampagne | Abwehr | 0,0 / 0,9 s (11 von 16) | 35,6 | **27,9 / 43,3 s** (0) | 5,7 |
| M3 Festung, Abwehr vor | Schild | 1,1 / 2,2 s | 5,5 | **34,3 / 48,8 s** | 1,0 |
| M4 Festung, Schild ab Vorwarnung | Abwehr | 3,2 / 3,7 s | 6,1 | **33,3 / 34,0 s** | 1,0 |
| M5 Kampagne bomber60 | Schild | 1,0 / 4,4 s | 13,2 | **10,6 / 20,1 s** | 5,9 |
| M6 Kampagne Abwehr vor | Abwehr | 0,0 / 2,4 s (8 von 19) | 32,6 | **23,7 / 37,8 s** | 6,3 |
| M6 Kampagne Abwehr vor | Schild | 0,9 / 4,6 s | 9,6 | **10,9 / 20,7 s** | 5,9 |
| M7 W4 Gleiter zerstört | Abwehr / Schild | 3,4 / 3,7 s · 10,9 / 11,2 s | 3,5 / 5,1 | **22,9 / 24,0 s · 30,4 / 34,2 s** | 1,9 / 1,8 |
| Festung situativ | Abwehr / Schild | 3,5 s · 0,9 / 2,3 s | 4,0 / 5,7 | **20,2 s · 37,6 / 47,2 s** | 2,0 / 1,0 |
| Festung Schild vor | Abwehr | 3,0 / 3,5 s | 6,4 | **34,9 / 35,8 s** | 1,0 |
| knapp Abwehr vor | Abwehr / Schild | 0,0 / 2,2 s (5 von 10) · 3,9 / 11,3 s | 8,4 / 1,3 | **23,6 / 33,9 s · 20,2 / 22,5 s** | 1,0 / 1,0 |
| **knapp Schild vor** | Abwehr / Schild | 0,0 / 2,7 s (5 von 10) · 10,3 / 12,7 s | 1,0 / 3,4 | **12,5 / 14,8 s · 17,8 / 20,0 s** | 1,0 / 1,0 |
| knapp Schild ab Vorwarnung | Abwehr / Schild | 0,0 / 0,0 s (10 von 10) · 13,5 / 17,8 s | 1,0 / 3,8 | **12,1 / 15,2 s · 18,2 / 21,2 s** | 1,0 / 1,0 |
| knapp situativ | Schild | 3,9 / 11,3 s | 2,3 | **20,2 / 22,5 s** | 1,0 |

Ziel **≥ 8 s überall: erfüllt** (kürzeste 10,6 s, Kampagne M5, Kreis Schild; keine Drosselung mehr ohne Vorwarnung).
Preis: Die Vorwarnung ist länger an (z. B. Festung „Abwehr vor“ Kreis Abwehr Ø 46 s je Welle, obwohl er dort nie drosselt –
die vier Türme *könnten* 200 E in ≈ 10 s leeren). Sie geht aber Ø nur ≈ 1× je Welle an statt 3–35×. Balance unverändert bzw.
im Rahmen: M1 verloren W5 10/10 (W1–4 10/10), M5 gewonnen 10/10 Herz Ø 67 % (min 57 %), M6 Ø 37 % (**Δ 30 Pp**),
knapp situativ −52 % gegenüber der besten statischen Stellung, M7 Δ 0 E. (M6 verlor 3 Pp, weil die Dämpfungsschuld jetzt
wirklich bezahlt wird, s. u.)

**Review-Findings**
1. **Gleiter-Auftrag** erlischt beim Verlassen des Stegs (Gleiter `docked`, aber nicht am Steg) und bei Zerstörung (Zustand
   `docked → rebuilding`); ein ausdrücklicher Nachbau-Auftrag (Gleiter schon zerstört) bleibt. Toast bei Zerstörung liest den
   tatsächlichen Wartezustand (`glider.held`).
2. **„Kein Strom“** nur für eine hochgefahrene Kuppel (`spin > 0`) ohne Versorgung – Ruhebetrieb ist kein Stromausfall.
3. **Erst-Hinweis Gleiter:** beim ersten Besteigen je Gerät (`localStorage driftholm.hint.gliderPitch`) 4 s „Maus/Stick hoch =
   Nase runter · umstellbar im Pausemenü“ (bei `invertPitch = false` „Nase hoch“), über die Toast-Warteschlange.
4. **Toast-Warteschlange am Wellenende:** „Welle n überstanden“ und Belohnung kommen zuerst, was im selben Bild schon angestoßen
   war (Wartung läuft, Energie war knapp) bleibt dahinter (vorher gelöscht bzw. überschrieben, wenn mehrere Schritte in ein Bild
   fielen).
5. **Keine Auto-Wartung nach einer Niederlage** – weder neue Aufträge noch die im Kampf angelegten wartenden.
6. **Dämpfungsschuld** wird nie erlassen: Tilgung auch, wenn der Schild einziger Verbraucher ohne Schwelle ist (vorher blieb sie
   dort stehen); sobald der Kreis Schild wieder über seiner Schwelle ziehen darf, direkt aus dem Speicher; beim Phasenwechsel aus
   dem Speicher beglichen; der Speicherstand sichert `Speicher − Schuld`. **Zusammenspiel mit der Überladung:** Die Überladung
   dämpft mehr (90 %) und streckt damit je Treffer mehr vor; die Schuld bleibt auf `creditCap` 2 E begrenzt, und weil sie jetzt
   auch bei „Schild vor“ (Rang 1, oft einziger Verbraucher) getilgt wird, kann die Überladung keine Dämpfung mehr dauerhaft auf
   Pump bekommen. Messbar: Festung-/Kampagnenwerte ±0–3 Pp.
7. **Bau „pausiert“** nur ohne jede Zuteilung (`stalled`); bei Teilversorgung läuft er sichtbar langsamer ohne Hinweis.
8. Magic Numbers: Toast-Band der Touch-Bauansicht wird gemessen (`#toast` als Hindernis, CSS hält es mindestens eine Zeile hoch),
   Flackertiefe `pylon.domeFlickerDepth`, Herz-Erinnerung ab `maintenance.heartRemindMinDamage`; `touchTargetPx`/`touchDimOpacity`
   als CSS-Variablen; `maintenance.includeHeart` gestrichen (Herzstein ist nie automatisch).
9. Vorwarnung mit Hysterese (oben).
10. Tests: B39 erwartet jetzt den Wartungsanteil 0,833 ± 0,05 %/s; „kein Aussetzer“ prüft ab dem ersten Schritt und die Tilgung
    gegen einen Zwilling ohne Schuld (Dauer ≈ Schuld / Schild-Anteil, Kuppel währenddessen schwächer); neue Tests s. 12 (E29–E34).

**Kleinigkeiten:** Kreis-Knöpfe fangen den Zeiger (`setPointerCapture`, Loslassen kommt immer an); `hud.setPriority` baut Klassen
und Texte nur bei Zustandsänderung; V/View nutzt `sim.cyclePriority()`; bemannter Turm über gemeinsamen Helfer
`stepMannedTurret` (Spiel und Harness); Umschalt-Toast erscheint sofort, ein gerade sichtbarer anderer Toast rückt an den
Anfang der Warteschlange statt verloren zu gehen.

**Lead-Playtest (Pixel 7 quer):** L1 kein Tipp-Rechteck (`-webkit-tap-highlight-color: transparent` für alle Elemente);
L2 Kerben-Symbole liegen auf Touch links neben der Kerbe und unter der Zahl (`z-index`), die Zahl bleibt lesbar;
L3 die Liste in der Zeitlupe ist nach Rang sortiert (Vorrang oben).

**Lead-Entscheidungen:**
- **B** Die Überladung wirkt weiter allgemein (auch gegen Schwärmer-Schaden an Gebäuden) – faire Abwägung Energie gegen
  Gebäudeschaden. Keine Änderung.
- **C** Ohne Erzeuger wird es enger – gewollt. Wurde in einer Welle ein Kreis gedrosselt, kommt zu Beginn der folgenden Ruhe
  einmal der Toast **„Energie war knapp – mehr Erzeuger bauen“** (Ereignis `energyShort`, Warteschlange, nicht nach Niederlage
  oder Sieg).
- **D** M8 (Wartung wird nie gedrosselt) ist akzeptiert: Im Kampf läuft Wartung nur auf ausdrücklichen Auftrag, automatische
  Aufträge warten – deshalb fehlt der Bedarf, der gedrosselt werden könnte.

#### 6.4.3 Nachschärfung: zweistufige Vorwarnung (Lead: Fehlalarm)

Die Vorwarnung aus 6.4.2 lief in der Festung bei „Abwehr vor“ Ø 46 s je Welle mit Ticken, obwohl dort nie gedrosselt wird –
ein Fehlalarm. Jetzt zwei Stufen (`BaseSim.updateCircles`, Spiel und Harness gleich):

- **Stufe 1 „gelb, still“** (`circles.*.pre`, `etaPre`): die pessimistische Prognose aus 6.4.2 (Bilanz, gehaltener
  Schussbedarf, Anflug). Nur die Kerbe pulsiert dezent gelb (`.notch.pre`), kein Ton, kein Text, kein Ereignis.
- **Stufe 2 „Warnung“** (`warn`, `eta`; Ticken, „Speicher leer in 0:08“, Ereignis `circleWarn`): die kleinste von
  1. **Kampf-Mittel:** Abnahme aus den über den Kampf gemittelten Zuteilungen je Kreis (Mittel über mindestens `warnAvgMinT`
     10 s), stückweise über die Schwellen: Kreise über ihrer Schwelle ziehen ihr Mittel, darunter nur ihren Anteil an der
     Einnahme (gewichtet wie 4.2);
  2. **Dauerverbrauch:** Bedarf von Schild und Wartung (soweit nicht vorher gedrosselt) minus Einnahme – trägt Kuppeln und
     Wartung ohne Mittelungs-Verzug (E16);
  3. **Anflug/Salve** wie Stufe 1, aber nur, wenn ein Gegner in ≤ `warnArriveMax` 8 s eintrifft (+2 s Hysterese, solange
     Stufe 2 an ist) **und** die erschienenen Gegner mehr brauchen als die Reserve: `Bedarf · warnNeedMargin (0,5) > Speicher −
     Schwelle`, Bedarf = Trefferpunkte der gemeldeten Gegner (Warnphase: ganze Welle; Angriff: lebende, nahe zuerst –
     `MissionSystem.reportThreat`) × gemessene Speicher-Abnahme je abgebautem Trefferpunkt in diesem Kampf (Vorgabe
     `warnNeedPerHp` 0,15 E/TP für die ersten `warnNeedPriorHp` 200 TP).
- **Wieder scharf:** Nach einer Drosselung tickt Stufe 2 desselben Kreises erst wieder, wenn der Speicher über Schwelle +
  `warnRearm` (5 % der Kapazität) stieg; ein Vorrang-Wechsel macht alle Kreise sofort wieder scharf. (Verhindert Dauer-Ticken
  am Rand der Schwelle.) Beide Stufen mit Hysterese wie 6.4.2 (12 s / 1,5 s). **Ersetzt in 6.4.4 (F2):** nach einer Drosselung
  bis zum Wellenende still, `warnRearm` entfällt.

**Fehlalarm-Zeit** (Harness): Sekunden Vorwarnung je Welle in Einsätzen, auf die bis `falseAlarmWindow` 20 s nach ihrem Ende
**keine Drosselung desselben Kreises** folgt; dazu Anteil der Einsätze ohne Folge. Für die Abwehr zusätzlich die Lesart
„Notbetrieb-Schuss zählt als Folge“ (der Speicher lief für die Automaten leer, 4.4 – für den Spieler sichtbar an halber
Feuerrate). **Vorwarnzeit** wie 6.4.2, aber Drosselungen ≤ `switchWindow` **5 s** nach einem Vorrang-Wechsel (auch im selben
Schritt) werden getrennt gezählt (vorher ≤ 2 s ausgenommen): Ein Wechsel setzt die Schwelle sofort neu, da gibt es nichts
vorherzusagen. Bei allen diesen Drosselungen (M5 30×, M7 10×, situativ 10× + 2×) lief Stufe 2 spätestens ab dem Wechsel.

Messung `npm run balance -- tests/sim/m31.test.ts`, Seeds 1–10. „Vorher“ = Stand f56a808 (einstufig) = heutige Stufe 1.
Fehlalarm als Ø s je Welle (Einsätze ohne Folge / alle); „–“ = keine Drosselung außerhalb des Wechsel-Fensters.

| Szenario | Kreis | **Stufe 2** Vorwarnzeit min / Ø | **Stufe 2** Fehlalarm (streng) | Stufe 2 Fehlalarm, Notbetrieb als Folge | Stufe 1 (= vorher) Vorwarnzeit min / Ø | Stufe 1 Fehlalarm |
|---|---|---|---|---|---|---|
| M3 Festung, Abwehr vor | Abwehr | – (nie gedrosselt) | 11,0 s (18/18) | **2,8 s** | – | **46,5 s** (20/20) |
| M3 Festung, Abwehr vor | Schild | 19,3 / 25,3 s | **7,0 s** (10/22) | – | 34,3 / 48,8 s | 0,0 s (0/11) |
| M4 Festung, Schild ab Vorwarnung | Abwehr | 22,9 / 23,8 s | 12,1 s (7/17) | **0,2 s** | 33,3 / 34,0 s | 21,0 s (9/23) |
| M4 Festung, Schild ab Vorwarnung | Schild | – (nie gedrosselt) | **2,8 s** (12/12) | – | – | 53,8 s (14/14) |
| Festung Schild vor | Abwehr / Schild | 22,7 / 23,8 s · – | 14,7 s (6/15) · **3,1 s** (11/11) | **0,2 s** · – | 34,9 / 35,8 s · – | 22,9 s · 53,1 s |
| Festung situativ | Abwehr / Schild | – (10× nach Wechsel, alle gewarnt) · 13,4 / 14,1 s | **6,7 s** (13/35) · **7,0 s** (20/42) | 3,4 s · – | – · 49,1 / 49,5 s | 7,8 s · 2,9 s |
| M1 passiv Kampagne | Abwehr | 11,9 / 29,0 s | 12,9 s (53/71) | 0,3 s | 27,9 / 43,3 s | 23,0 s |
| M5 Kampagne bomber60 | Abwehr / Schild | – (30× nach Wechsel, alle gewarnt) · 10,0 / 14,9 s | 1,0 s · 4,0 s | 1,0 s · – | – · 10,6 / 20,1 s | 3,6 s · 7,4 s |
| M6 Kampagne Abwehr vor | Abwehr / Schild | 10,3 / 30,4 s · 8,7 / 13,1 s | 9,2 s · 2,3 s | 2,2 s · – | 23,7 / 37,8 s · 10,9 / 20,7 s | 13,3 s · 5,2 s |
| M7 W4 Gleiter zerstört | Abwehr / Schild | – (10× nach Wechsel, alle gewarnt) · **6,2 / 7,4 s** | 0,3 s · 6,7 s | 0,3 s · – | – · 30,4 / 34,2 s | 5,9 s · 11,3 s |
| M8 ausgewogen (nie gedrosselt) | Abwehr / Schild / Wartung | – | 0 · 0 · 5,5 s (10/10) | – | – | 12,4 · 22,6 · 17,8 s |
| knapp Abwehr vor | Abwehr / Schild | 16,8 / 27,2 s · 14,4 / 16,8 s | 11,2 s (7/27) · 0 | 0,0 s · – | 23,6 / 33,9 s · 20,2 / 22,5 s | 11,5 s · 0 |
| knapp Schild ab Vorwarnung | Abwehr / Schild | 8,5 / 11,8 s · 8,1 / 11,2 s | 0 · 0 | 0 · – | 12,1 / 15,2 s · 18,2 / 21,2 s | 0 · 0 |
| knapp Schild vor | Abwehr / Schild | 9,7 / 12,1 s · 8,3 / 10,7 s | 0 · 0 | 0 · – | 12,5 / 14,8 s · 17,8 / 20,0 s | 0 · 0 |
| knapp situativ | Abwehr / Schild | – (10× nach Wechsel, alle gewarnt) · 14,4 / 16,8 s | 0 · 0 | 0 · – | – · 20,2 / 22,5 s | 0 · 0 |

**Ziele:**
- *Fehlalarm Ø ≤ 8 s je Welle in der Festung:* **Schild überall erfüllt** (2,8–7,0 s statt bis 54 s). **Abwehr streng gezählt
  nicht** (Abwehr vor 11,0 s, Schild ab Vorwarnung 12,1 s, Schild vor 14,7 s; situativ 6,7 s) – gezählt mit Notbetrieb als
  Folge 0,2–3,4 s. Diese Einsätze sind knappe Fälle: Die Salve leert den Speicher tatsächlich bis an die Schwelle 0, die
  Automaten feuern danach im Notbetrieb (Festung Abwehr vor Ø 3 Notbetrieb-Schüsse je Lauf), nur das Flag „gedrosselt“ (Speicher
  exakt 0) fällt nicht. Ticken ging dort von Ø 46,5 s auf 11,0 s je Welle zurück, die stillen 46 s liegen nur noch auf Stufe 1.
  Eine Variante, die die Abwehr schon bei Reserve < ein Schuss als gedrosselt meldet, macht diese Einsätze „mit Folge“, erzeugt
  aber am Wellenende Drosselungen mit nur 1–3 s Vorlauf – verworfen; zur Entscheidung an den Lead.
- *Vorwarnzeit Stufe 2 min ≥ 8 s:* überall außer **M7 Schild 6,2 s** (Ø 7,4 s) – erlaubter Rückfall auf ≥ 6 s. Begründung: Stufe 2
  rechnet mit gemessenen Mitteln und lässt den Anflug nur gefiltert zu; mehr Vorlauf dort gäbe nur die ungefilterte Anflug-
  Prognose, und genau die erzeugt die Festung-Fehlalarme. Stufe 1 lief in M7 ≥ 30 s vorher (Kerbe gelb).
- Keine Drosselung außerhalb des Wechsel-Fensters ohne Stufe-2-Vorwarnung („ohne 0“ überall).

**Balance** unverändert (Harness-Regel „Schild ab Vorwarnung“ schaltet jetzt bei Stufe 1, wie vor der Zweistufigkeit): M1
verloren W5 10/10 (W1–4 10/10), M5 gewonnen 10/10 Herz Ø 67 % (min 57 %), M6 Ø 37 % (Δ 30 Pp), M7 Δ 0 E und wartend 10/10,
M8 Wartung nie gedrosselt, knapp situativ 52 % besser als die beste statische Stellung.

**Tests:** Unit (`m31fixes`): Salve – Stufe 1 vor Stufe 2, beide ≥ 8 s vor der Drosselung und vor dem ersten Schuss, genau ein
Einsatz; reicht die Reserve für die gemeldeten Gegner → nur Stufe 1, kein `circleWarn`; brauchen sie mehr → Stufe 2 vor dem
ersten Schuss; nach einer Drosselung erst ab Schwelle + `warnRearm` wieder Stufe 2, Vorrang-Wechsel macht scharf. E29 gilt für
Stufe 2 (Ausnahme M7 Schild s. o.).


#### 6.4.4 Nachbesserung 2 (QA M3-1 F1–F7, Lead-Playtest L4)

- **L4 – Kreise ohne Verbraucher zählen bei den Schwellen nicht.** Verbraucher: Schild = eingeschaltete Kuppel; Wartung =
  laufender oder wartender Auftrag (Bau, Reparatur, Herzstein, Gleiter-Nachbau/-Reparatur); Abwehr = Turm; außerdem jeder Kreis,
  der im letzten Schritt Energie angefordert hat. Rangvergabe (`BaseSim.updateRanks`, je Schritt): Vorrang-Reihenfolge wie 4.1,
  Kreise ohne Verbraucher ans Ende – die übrigen rücken auf. „Schild vor“ ohne Kuppel → Abwehr Rang 1 (Schwelle 0), Wartung
  Rang 2. Ein Kreis ohne Verbraucher hat sofort keinen Bedarf (keine Drossel-Meldung einer gerade ausgeschalteten Kuppel).
  Anzeige: Kerben nur für Kreise mit Verbrauchern, Liste nach diesem Rang, Rang-1-Text für den Kreis auf Rang 1; der Messingrahmen
  bleibt beim gewählten Vorrang. Debug: `circles.*.users`, `shown`, `etaMeasured`, `rearm`.
- **F1 – Countdown springt nicht.** Die Zahl („Speicher leer in 0:07“, Liste „drosselt in 0:07“) kommt nur aus der gemessenen
  Prognose `etaMeasured` (Kampf-Mittel/Dauerverbrauch) und nur, solange diese ≤ `warnEta` ist und die Stufe-2-Prognose nicht mehr
  als `warnShowJump` (5 s) darunter liegt. Sonst Textform „Abwehr wird knapp“. Angezeigt wird `shown`: fällt höchstens 1 s je s
  (Sim), steigt nie; weicht die Prognose um > 5 s ab (gemessen höher, z. B. Beute; Salve tiefer), bleibt es bis zum Ende dieser
  Stufe-2-Phase bei der Textform. Folge im Spiel: Bei Salven der Abwehr steht meist „Abwehr wird knapp“, die Zahl erscheint vor
  allem bei Dauerverbrauch (Kuppeln, Wartung).
- **F2 – Nach einer Drosselung (mit Bedarf) tickt Stufe 2 dieses Kreises bis zum Wellenende nicht mehr**, außer der Spieler
  wechselt den Vorrang. Stufe 1 (Kerbe gelb) zeigt weiter; der gedrosselte Zustand ist bernstein. `warnRearm` entfällt.
- **F3 – Vorrang ist eine Spielerentscheidung:** `setPriority` schreibt die Stellung in den Checkpoint; im Kampf wird der
  gespeicherte Stand (= Checkpoint) nachgeschrieben. „Welle wiederholen“ und Neuladen übernehmen die zuletzt gewählte Stellung.
- **F4 –** Niederlage und „Welle wiederholen“ verwerfen wartende Kampf-Toasts. Der Hinweis „[T] Zeitlupe · [V] Vorrang“ gilt erst
  als verbraucht, wenn er tatsächlich zu sehen war (nur im Kampf).
- **F5 –** Der Gleiter-Erst-Hinweis erscheint sofort beim Einsteigen (ein sichtbarer Toast rückt danach), nur solange man im
  Gleiter sitzt (beim Aussteigen ausgeblendet/verworfen); `driftholm.hint.gliderPitch` wird erst beim Anzeigen gesetzt.
- **F6 –** „Räuber im Anflug · Vorrang: …“ steht vor allen anderen wartenden Toasts.
- **F7 –** Einheitlich aufgerundet (Liste wie Rang-1-Text). Stufe 1 bzw. Stufe 2 ohne Zahl in der Liste: „Schild: wird knapp“.
- **F8 –** keine Änderung.

**Messung** (`npm run balance -- tests/sim/m31.test.ts`, Seeds 1–10). Vorwarnzeit Stufe 2 (min / Ø) und Stufe 1 **unverändert**
gegenüber 6.4.3 (gemessen wird die erste Drosselung je Welle, die immer noch mit Stufe 2 kommt). Stufe 2 je Welle in s, vorher
(6.4.3) → nachher; Fehlalarm streng (Einsätze ohne Folge / alle). Nicht aufgeführte Zeilen unverändert (M3 Festung Abwehr vor
Abwehr 11,0 s, M5 Abwehr, M7 Abwehr, M8, knapp situativ/bomber60 Abwehr).

| Szenario | Kreis | Stufe 2 Vorwarnzeit min / Ø | Stufe-2-Zeit je Welle | Fehlalarm streng | mit Notbetrieb als Folge |
|---|---|---|---|---|---|
| M1 passiv Kampagne | Abwehr | 11,9 / 29,0 s | 22,6 → **21,9 s** | 12,9 s (53/71) → **12,6 s** (40/57) | 0,3 s |
| M3 Festung, Abwehr vor | Schild | 19,3 / 25,3 s | 32,6 → 32,5 s | 7,0 s (10/22) → 7,0 s (10/21) | – |
| M4 Festung, Schild ab Vorwarnung | Abwehr | 22,9 / 23,8 s | 33,7 → **25,9 s** | 12,1 s (7/17) → **4,4 s** (3/12) | 0,2 s |
| Festung Schild vor | Abwehr | 22,7 / 23,8 s | 35,0 → **28,1 s** | 14,7 s (6/15) → **9,1 s** (3/11) | 0,2 s |
| Festung situativ | Schild | 13,4 / 14,1 s | 28,6 → 28,0 s | 7,0 s (20/42) → 7,0 s (20/40) | – |
| M5 Kampagne bomber60 | Schild | 10,0 / 14,9 s | 18,2 → **14,4 s** | 4,0 s (44/119) → **1,9 s** (23/79) | – |
| M6 Kampagne Abwehr vor | Abwehr | 10,3 / 30,4 s | 24,3 → **19,3 s** | 9,2 s (46/78) → **6,4 s** (30/52) | 2,0 s |
| M7 W4 Gleiter zerstört | Schild | 6,2 / 7,4 s | 28,6 → **26,6 s** | 6,7 s (20/45) → **5,1 s** (14/35) | – |
| knapp Abwehr vor | Abwehr | 16,8 / 27,2 s | 48,8 → **27,2 s** | 11,2 s (7/27) → **0** (0/10) | 0 |
| knapp Schild ab Vorwarnung | Schild | 8,1 / 11,2 s | 19,9 → **11,2 s** | 0 (0/36) → 0 (0/10) | – |
| knapp Schild vor | Schild | 8,3 / 10,7 s | 19,4 → **10,7 s** | 0 (0/36) → 0 (0/10) | – |
| knapp situativ / bomber60 | Schild | 14,4 / 16,8 s | 22,6 → **20,5 s** | 0 (0/47) → 0 (0/18) | – |

Stufe 2 geht jetzt je Kreis und Welle höchstens einmal mit Folge an (knapp: genau 1,0 Einsätze statt 2,7–4,7). Der verbliebene
strenge Fehlalarm der Abwehr in der Festung (Abwehr vor 11,0 s, Schild vor 9,1 s) ist der Fall aus 6.4.3 ohne Flag-Drosselung
(Speicher bis an 0, dann Notbetrieb) – F2 greift dort nicht, weil nie „gedrosselt“ gemeldet wird. **Balance unverändert:** M1
verloren W5 10/10 (W1–4 10/10), M5 gewonnen 10/10 Herz Ø 67 % (min 57 %), M6 Ø 37 % (Δ 30 Pp), M7 Δ 0 E, wartend 10/10,
knapp situativ 52 % besser als die beste statische Stellung. L4 ändert die Harness-Werte nicht (dort hat jede gewählte Stellung
Verbraucher). Im Spiel (QA-Szenarien, E2E): QA31-1 Festung W5 Abwehr Stufe 2 42,9 → **25,8 s**, 2 → 1 Einsatz, Fehlalarm 17,1 → 0 s,
Ticks 88 → 54; QA31-2 knapp W4 Abwehr 52,3 → **26,6 s**, Ticks 103 → 53; QA31-3 Dauerfeuer 60 s Stufe 2 38–45 → **10,2 s**.

**Tests:** Unit `m31fixes2` (L4 Rangvergabe/Schwellen/kein Nachklingen, F1 Glättung/Textform/Salven-Zweig, F3 Checkpoint/Laden),
`m31fixes` (F2), `m31energy` E1/E10 mit Verbrauchern. E2E `m31.spec` „Nachbesserung 2“ (F5, F6, L4-Anzeige), E1/E10/E15/E18/E19
angepasst; QA31-2 (erste Drosselung je Kreis mit Vorlauf, ≤ 1 Stufe-2-Einsatz, Zahl steigt nie), QA31-1 dito, QA31-5 regulär
(F4), QA31-6 (F3), QA31-8 („wird knapp“, Zahl = `shown`), QA31-T3 (F5/F6).


---

## 7. Speicherstand
Version bleibt **3**, neue optionale Felder: `priority` (`'defense' | 'shield' | 'maintenance'`, ungültig/fehlend → `defense`),
je Sockel `repairAuto: boolean`, `heartRepairing` wie bisher, `glider.held: boolean`. Laden in Ruhe: `held` wird aufgehoben
(Auto-Wartung läuft). Der Checkpoint enthält die Stellung – **die zuletzt gewählte** (6.4.4 F3: ein Wechsel in Vorwarnung oder
Angriff wird in den Checkpoint und den gespeicherten Stand übernommen). Härtung wie M3 10.

---

## 8. Gleiter: Nicken standardmäßig invertiert

**PO:** „Stick hoch heißt man steuert nach unten. Links bleibt aber links.“
- `glider.invertPitch` Standard **`true`**: Stick/Maus/Touch-Stick nach oben = **Nase runter** (Flugzeug-Logik). Kurve
  (`steerX`), Rollen (A/D, LB/RB), Schub und Autopilot **unverändert**.
- Gilt für alle drei Eingabewege gleich (Maus-Lenkpunkt, linker Stick, Touch-Stick). Der Lenkpunkt im HUD bleibt da, wo die
  Maus hinzeigt; nur die Wirkung kehrt sich um.
- **Option bleibt** im Pausemenü, neu beschriftet: „Gleiter-Nicken: Flugzeug (hoch = runter)“ ↔ „Direkt (hoch = hoch)“.
- **Gespeicherte Wahl:** Schlüssel `driftholm.opt.invertPitch` bleibt. Fehlt er → Standard aus `tuning.ts` (heute liest
  `main.ts` „fehlt“ als `false`, das muss weg). Vorhandene Werte sind ausdrückliche Wahl des Spielers und bleiben gültig.
- Beim ersten Start eines Gleiters (je Gerät): Hinweis 4 s Echtzeit „Stick hoch = Nase runter · umstellbar im Pausemenü“.
- Tests: `stepFlight` bekommt in bestehenden Tests `invertPitch` ausdrücklich übergeben; C39 gilt mit `invertPitch: false`,
  neu E21.

---

## 9. Abgleich mit dem Original (Project Nomads, 2002)

**Quellenlage:** nur Suchergebnis-Auszüge (Stand 21.12.2026); Handbuch nicht lesbar. Vieles ist **unbekannt**.

| Mechanik | Original | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Energie als Speicher | Insel-Energie liegt in einem Speicher; aus ihm werden Bau, Neubau zerstörter Gebäude und Reparaturen bezahlt; der Spieler muss den Stand im Auge behalten [N1, Fan-Leitfaden – unsicher]. Bau-/Reparaturkosten hängen von Stufe und Größe des Gebäudes ab [N1]. | ein Speicher, Reparatur kostet Energie | Kosten fest je Gebäudetyp (M2) |
| Energie für Türme | Kraftwerke versorgen die Insel, Geschütze kosten Energie [O1, M2 Q7/Q12] | Schüsse kosten Energie | – |
| Gemeinsame Versorgung der Gebäude | Alle Gebäude hängen an einer gemeinsamen Energieversorgung der Insel – ein Genre-übliches Muster (Aufbau- und Verteidigungsspiele): wird es knapp, leiden alle Verbraucher zugleich (Angabe Lead, ohne Quelle); wie die Knappheit im Original verteilt wird, ist **unbekannt** | ein gemeinsamer Speicher für alle Gebäude | Knappheit macht die Abwehr langsamer statt stumm (Notbetrieb) und der Spieler lenkt sie mit dem Vorrang (Nachtrag 6.4) |
| Verteilung/Vorrang bei Mangel | **unbekannt** (kein Beleg, dass der Spieler Energie lenken konnte) | – | **eigene Lösung:** drei Kreise, ein Vorrang-Schalter, Schwellen mit Vorwarnung – Antwort auf PO-Feedback und auf die Genre-Kritik „Mikromanagement“ (GDD 5) |
| Automatische Reparatur | **unbekannt**; belegt ist nur Reparatur über das Gebäudemenü (M2 Q2) | Reparatur per Menü | Auto-Wartung in Ruhe (Komfort, Handy), Herzstein bewusst von Hand |
| Kern-Reparatur | Inselzerfall, wenn der „Leuchtturm“ nicht rechtzeitig repariert wird [O1, O2] | Kern muss aktiv repariert werden | Herzstein; keine Automatik, damit die Entscheidung bleibt |
| Nachbau von Fluggeräten | Hangar baut Fluggeräte; ob/was das kostet: **unbekannt** | – | Nachbau kostet Energie, im Kampf nur auf Wunsch (PO) |
| Flugsteuerung / Invertierung | **unbekannt**; Steuerung und fehlende Tastenbelegung kritisiert [O1, O6] | – | Flugzeug-Logik als Standard (PO), umschaltbar |

Übernommen werden nur Mechaniken; Symbole, Klänge, Begriffe und HUD sind eigen.

**Quellen:** [N1] r/ProjectNomads, „General Info, Guides, FAQs, Manuals etc.“ –
https://www.reddit.com/r/ProjectNomads/comments/v16bvk/ (Auszug über Spiegel, nicht geprüft) · [O1] Wikipedia „Project Nomads“ –
https://en.wikipedia.org/wiki/Project_Nomads (auch https://wikimili.com/en/Project_Nomads) · [O2], [O6], Q2/Q7/Q12 wie M3 13 bzw. M2 11.

---

## 10. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().energy.priority` | `'defense' \| 'shield' \| 'maintenance'` |
| `state().energy.circles` | `{ defense, shield, maintenance }` je `{ rank, floor (E), demand (E/s), got (E/s), supply (0..1), throttled, warn (Stufe 2), eta (s \| null, Stufe 2), pre (Stufe 1), etaPre (s \| null), credit, held (Anzahl wartender Aufträge) }` |
| `state().energy.pylons` | `[{ socket, on, supply, absorbEff }]` |
| `state().hud.priority` | `{ visible, expanded (Zeitlupe), notches: [{ circle, x }], hint }` |
| `state().glider.held` | bool |
| `setPriority(c)` | Vorrang setzen (wie Tippen) |
| `setAutoMaintenance(on)`, `setCalmRules(on)` | Auto-Wartung bzw. Ruhebetrieb der Kuppeln im Testmodus ein/aus |
| `repair(socket, { auto })` | Auftrag als automatisch (`auto: true`) oder ausdrücklich starten |
| `gliderDestroy()` | Gleiter zerstören (Nachbau-Tests) |
| `gliderOrder()` | wie Halten am Steg (ausdrücklicher Auftrag) |
| Touch | `press('TouchPrioDefense' \| 'TouchPrioShield' \| 'TouchPrioMaint')` |
| `sockets()[i].stalled`, `.label` (Nachbesserung) | Bau/Reparatur ohne jede Zuteilung; `label: { noPower, paused }` wie über dem Sockel angezeigt |

---

## 11. Auswirkung auf bestehenden Code

| Datei | Änderung |
|---|---|
| `src/config/tuning.ts` | 6.2 |
| `src/systems/base.ts` | Kreise, Ränge, Schwellen, Einnahme-Teilung, Guthaben; `payShot`/`canPayShot` je Kreis; Kuppel `supply` statt Abschalten; Ruhebetrieb; `held`/`auto` je Auftrag; Prognose und Ereignisse `circleWarn`, `circleThrottled`, `circleRecovered` |
| `src/systems/combat.ts` | Absorption mit `absorb · supply`, Kosten über Kreis Schild |
| `src/turret/autoTurret.ts` | Freigabe über `sim.shotStarved()` (gemeinsam mit Harness und bemanntem Turm); Nachtrag: Notbetrieb statt Warten |
| `src/systems/mission.ts` | Phasenwechsel melden (Kuppeln hochfahren, Auto-Wartung starten, `held` aufheben) |
| `src/input/input.ts`, `touch.ts` | Aktionen 4.6, Touch-Weiche |
| `src/ui/hud.ts`, `src/audio/audio.ts` | 4.5, 4.7 |
| `src/systems/glider.ts`, `src/main.ts` | 5, 8 (`invertPitch`-Standard, Menütext, Hinweis), Debug-API 10 |
| `src/systems/save.ts` | 7 |
| `tests/sim/harness.ts` | 6.3 |
| Tests | M2 B39/B41 und M3 C24/C30 (Abschalten bei leerem Speicher) werden durch E7/E8/E10 ersetzt; C39 mit `invertPitch: false` |

---

## 12. Abnahmekriterien

`?test&webgl`, Mission per Debug gestartet, `setSeed(1)`, Kapazität 200 (Generator gebaut), sofern nicht anders angegeben.

| ID | Kriterium | Sollwert |
|---|---|---|
| E1 | Standard: `priority = 'defense'`; Schwellen Abwehr 0, Schild 30 ± 0,1, Wartung 70 ± 0,1 E; `setPriority('shield')` → Schild 0, Abwehr 30, Wartung 70; `'maintenance'` → Wartung 0, Abwehr 30, Schild 70 | ja |
| E2 | V / `Pad8` schaltet Abwehr → Schild → Wartung → Abwehr; Touch-Tipp auf ein Symbol wählt direkt; wirkt zu Fuß, im Turm, im Gleiter, in der Bauansicht; in Pause nicht | ja |
| E3 | Reichlich Speicher (> 70 E): alle Kreise bekommen ihren vollen Bedarf (Abzug = Summe ± 0,01 E/s) | ja |
| E4 | Speicher 50 E, Bilanz negativ, Bau läuft: Wartung zieht nicht aus dem Speicher (Speicher sinkt nicht durch Bau), Bau läuft mit Wartungsanteil der Einnahme weiter (> 0) | ja |
| E5 | Einnahme-Teilung bei 0 E, nur Grundstrom 0,5 E/s, Bedarf in allen Kreisen, Abwehr vor: got Abwehr 0,25 ± 0,01, Schild 0,167 ± 0,01, Wartung 0,083 ± 0,01 E/s (Mittel über 10 s) | ja |
| E6 | Wasserstand: wie E5, aber Wartung ohne Bedarf → Abwehr 0,30 ± 0,01, Schild 0,20 ± 0,01 E/s | ja |
| E7 | Kuppel bei leerem Speicher schaltet **nicht** ab (`on` bleibt true, kein `pylonAutoOff`); `supply` = got/Bedarf ± 0,05; nach 15 s bei 0 E (Schild-Guthaben voll) `damageHeart(100)` unter der Kuppel bei `supply` 0,5 → −70 ± 2 HP | ja |
| E8 | Keine Sackgasse: Kuppel an, Speicher 0, nur Grundstrom, Bau eines Windrads läuft → Bau wird fertig (≤ 20 E / 0,083 E/s + 5 %) | ja |
| E9 | Bezahlte Schüsse à 0,25 E bei 0 E, Abwehr vor, Grundstrom allein, Bedarf in allen drei Kreisen (Kuppel an, Bau läuft, Gegner in Reichweite): zusammen 1,0 ± 0,1 Schuss/s über 20 s; ohne Schild-/Wartungsbedarf 2,0 ± 0,1 (Automaten zahlen seit dem Nachtrag 1,25 E und feuern zusätzlich im Notbetrieb, E26) | ja |
| E10 | Bemannter Turm, Schild vor, Speicher 20 E (< 30): Notbetrieb (⅓ Rate, keine Kosten), Text „Notbetrieb – Schild hat Vorrang“; bei Abwehr vor volle Rate mit Kosten | ja |
| E11 | Ruhe: Kuppel `on` zieht 0 E/s; Eintritt `warning` → nach 2,0 ± 0,1 s volle Dämpfung und 1 E/s | ja |
| E12 | Auto-Wartung: Turm auf 150 HP bei Wellenende → Reparatur startet in `calm` ohne Eingabe; Herzstein mit Schaden wird **nicht** repariert, Toast „Herzstein beschädigt …“ genau 1× je Ruhephase | ja |
| E13 | Im Kampf beschädigter Turm: kein automatischer Auftrag (`held` +1); Menü „Reparieren“ → läuft sofort (ausdrücklich); `setPriority('maintenance')` → auch automatische laufen | ja |
| E14 | Gleiter im Kampf zerstört: `held = true`, 0 E Verbrauch bis Wellenende; danach Nachbau 20,0 s ± 1 Frame, −30 ± 0,2 E; E-Halten am Steg (0,35 s) startet sofort | ja |
| E15 | Vorwarnung: Bilanz −2 E/s, Speicher 90 E, Abwehr vor → Wartungs-Vorwarnung bei Speicher 90 E (eta 10 s) ± 1 E, Drosselung bei 70 E ± 0,5; Klang und Toast je 1×; Hysterese: Erholung erst über 74 E | ja |
| E16 | Rang-1-Vorwarnung „Speicher leer in 0:10“ erscheint ≥ 9 s vor `stored < 0,01` bei konstanter Bilanz | ja |
| E17 | Hinweis „[T] Zeitlupe · [V] Vorrang“ bei der ersten Drosselung je Mission, 4 s Echtzeit, nicht ein zweites Mal | ja |
| E18 | Zeitlupe: Weiche aufgeklappt (`hud.priority.expanded`), Prognose-Texte vorhanden; Umschalten verbraucht keine zusätzliche Reserve | ja |
| E19 | HUD: Kerben an den Schwellen (Pixel ± 2), wandern beim Umschalten; Touch-Weiche Tippziel ≥ 40 px, keine Überlappung mit Stick-Zone, Zeitschalter, Pause, Medaillon, Gürtel, Randmarkern auf 640×360, 844×390 | ja |
| E20 | Speicherstand: `priority` und `glider.held` gespeichert; ungültiger Wert → `defense`; Laden in `calm` hebt `held` auf | ja |
| E21 | Gleiter: frischer Stand → `invertPitch = true`, `steerY = 1` → Nickrate −75 ± 3°/s, `steerX = 1` → Kurve rechts wie bisher; Schalter im Pausemenü → +75°/s, bleibt nach Neuladen; gespeichertes `'0'`/`'1'` wird respektiert | ja |
| E22 | Balance M1, M2, M5 aus 6.3 erfüllt (Unit-Test `m3balance`) | ja |
| E23 | Balance M3, M4, M6–M9 erfüllt bzw. Abweichung mit Begründung dokumentiert (Stand nach Nachtrag: 6.4.1) | Messung |
| E24 | Regression: M1 A1–A16, M2 B1–B62 (außer B39/B41 → E7/E8), M3 C1–C61 (außer C24/C30 → E7/E9; C39 mit `invertPitch: false`) bestanden | ja |
| E26 | Automatik (Nachtrag): mit Energie Schussabstand 0,22 s und 1,25 E je Schuss; Kreis Abwehr darf nicht zahlen → Notbetrieb mit doppeltem Abstand, 0 E Kosten, nie stumm (Unit N1, E2E C24) | ja |
| E27 | Überladung: Vorrang Schild im Kampf → Dämpfung 90 %, Grundlast × 1,5, Rampe 0,5 s hoch / 2 s herunter; in Ruhe keine Überladung (Unit N2); Kuppel-Versorgung fällt mit 1,5 s, steigt mit 0,5 s (N3) | ja |
| E28 | Entscheidung: knappe Festung, situativ ≤ 0,85 × beste statische Stellung (Herzschaden, Seeds 1–8, Unit `m3balance`) | ja |
| E29 | Nachbesserung, Vorwarnung: jede erste Drosselung je Welle hat ≥ 8 s Vorwarnung Stufe 2 (Harness, alle Szenarien 6.4.3; Drosselungen ≤ 5 s nach Vorrang-Wechsel getrennt, M7 Schild ≥ 6 s); Fehlalarm-Zeit gemessen (6.4.3); Unit: Salve aus 4 Automaten gegen anfliegende Bomber → Vorwarnung ≥ 8 s vor der Drosselung und vor dem ersten Schuss, genau ein Einsatz; Bedarf setzt 1 s aus → kein zweites `circleWarn` | ja |
| E30 | Gleiter-Auftrag erlischt beim Abheben und bei Zerstörung; späterer Nachbau wartet im Kampf (Unit) | ja |
| E31 | Ruhebetrieb zeigt kein „kein Strom“ (E2E mit `setCalmRules(true)`); Erst-Hinweis Gleiter einmal je Gerät, 4 s (E2E) | ja |
| E32 | Keine Auto-Wartung nach Niederlage; Dämpfungsschuld wird getilgt (einziger Verbraucher, über Schwelle, Phasenwechsel) und nicht mitgespeichert (Unit) | ja |
| E33 | Wellenende mit 3 Schritten je Bild: „überstanden“, „Belohnung“, „Wartung läuft“ und „Energie war knapp – mehr Erzeuger bauen“ erscheinen je 1× (E2E); `energyShort` nur nach Drosselung, nicht nach Niederlage (Unit) | ja |
| E34 | Bau „pausiert“ nur ohne Zuteilung (Unit); B39 0,833 ± 0,05 %/s | ja |
| E25 | Spielgefühl: Energie-Engpass wird vor dem Eintreten bemerkt, Vorrang ist mitten im Kampf ohne Hinsehen umschaltbar (Handy, Gamepad), Gleiter-Invertierung fühlt sich natürlich an | Playtest |

---

## 13. Offene Fragen an den Product Owner (Standard ist entschieden)

1. **Herzstein ohne Auto-Wartung** (3.2) – Standard: von Hand, mit Erinnerung. Alternative: auch automatisch, dann muss Welle 5
   deutlich härter werden.
2. **Drei Stellungen** statt Reglern – reicht „was hat Vorrang“, oder willst du zusätzlich einen Kreis ganz abschalten können?
   Standard: nein (Kuppel/Automatik haben schon eigene Aus-Schalter).
3. **Vorrang bleibt über Wellen erhalten** – oder bei jeder Vorwarnung zurück auf „Abwehr vor“? Standard: bleibt, wird im
   Vorwarnungs-Toast genannt.
4. **Kuppeln ruhen zwischen den Wellen** (0 E) – einverstanden? Macht die Ruhe-Wirtschaft lockerer.
5. **Bau im Kampf zählt zur Wartung** – passt das, oder soll Bauen im Kampf immer vorgehen (ausdrücklicher Befehl)?
   Standard: Wartung, damit eine Baustelle nicht die Türme leer saugt.
6. **Gleiter-Invertierung für die Maus** gilt mit – oder soll die Maus „direkt“ bleiben und nur Stick/Touch invertiert sein?
   Standard: alle gleich (ein Schalter).
7. **Nachtrag 6.4.1** (entschieden in 6.4.2: (a) gewollt, Hinweis-Toast; (b) gelöst, ≥ 10,6 s; (c) akzeptiert; (e) bleibt
   allgemein): (a) Ohne Erzeuger (Einzelwellen p2/p4) ist die Automatik jetzt deutlich schwächer – gewollt als
   Druck zum Bau von Erzeugern, oder Start-Speicher erhöhen? (b) Vorwarnzeit in der Kampagne für den Schild nur 1–2 s und in der
   knappen Festung bei „Schild vor“ für die Abwehr 4,5 s – Ziel ≥ 8 s dort verfehlt; Vorschlag: Prognose mit Schuss-Bedarf statt
   geglätteter Bilanz. (c) M8 drosselt die Wartung weiterhin nie. (d) In der reich versorgten Festung bleibt der Herzschaden in
   jeder Stellung 0 – die Entscheidung wirkt dort nur auf Energie und Gebäude. (e) In Schwärmer-Lagen senkt die Überladung auch
   den Gebäudeschaden; soll sie nur gegen Bomben wirken?
