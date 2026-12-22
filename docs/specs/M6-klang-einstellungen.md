# M6 – Klang & Einstellungen: die Insel bekommt eine Stimme

**Ziel:** Driftholm soll **klingen wie ein Ort**. Wind und Weite tragen die Ruhe, Holz, Kristall und Glut geben jeder Handlung
ihren Stoff, und im Gefecht schlägt ein Musikteppich in Trommeln um, ohne dass man den Wechsel als Schnitt hört. Dazu kommt ein
**Einstellungen-Menü**, das Touch, Gamepad und Tastatur gleich gut bedienen: Lautstärken, frei belegbare Tasten,
Touch-Knöpfe für die eigene Hand, Empfindlichkeit je Gerät, Grafikqualität und Bewegungsreduktion. Außerdem: **Feinschliff an
Effekten und Rückmeldung** (Treffer, Explosion, Schild, Bau; dosiertes Wackeln, Vibration), **Gamepad-Feinschliff**
(Totzonen, Kurven, Glyphen, Rumble) und ein **Inhaltshinweis** für die spätere Altersfreigabe.

**Auftrag des Leads (verbindlich):**
- Bestandsaufnahme des Klangs aus M1–M5; eigene Klangidentität; Musik-/Ambient-Ebene (prozedural oder kleine eigene Dateien,
  begründet entschieden; nur eigene/CC0-Assets, same-origin); Mischung, Prioritäten, Ducking, Zeitlupe; Kanäle Gesamt, Effekte,
  Musik, Ambiente; Mobil-Einschränkungen.
- Einstellungen aus der Pause, bedienbar mit Touch, Gamepad und Tastatur; Umbelegen über die Aktionen in `src/input` mit
  Konflikterkennung; Touch-Größe, -Deckkraft, Linkshänder; Empfindlichkeit je Gerät; Gleiter-Invertierung (Standard wie heute:
  invertiert); Grafik (Auto nach Gerät); FPS-Anzeige; Bewegungsreduktion. Speicherung getrennt vom Spielstand, versioniert.
- Effekte-Feinschliff, Gamepad-Feinschliff, Inhaltshinweis mit Vorschlag zur USK-Einstufung (Ziel ≤ 12, möglichst 6).

Baut auf M1–M5 auf. Alle Werte sind Vorschläge für `src/config/tuning.ts` (Blöcke `audio` erweitert, neu `music`, `settings`,
`pad`, `feedback`, `graphics`; `render` und `camera` ergänzt). Pegel in dB oder als Gain 0..1 (so angegeben), Zeiten in s
**Echtzeit**, sofern nicht „Simulationszeit“ steht.

---

## 1. Umfang

### 1.1 Drin
1. **Klang-Bestand und Lücken** (Kap. 3): Tabelle aller Spielereignisse aus M1–M5 mit Status; fehlende Klänge werden ergänzt.
2. **Klangidentität** (4): Materialfamilien Holz, Kristall, Glut, Messing/Mechanik, Wind; Varianten statt Wiederholung.
3. **Klang-Bäckerei** (5.2): Instrumente und Effekt-Varianten werden beim Start im `OfflineAudioContext` aus Code gerendert
   und dann nur noch abgespielt. Keine Audiodateien.
4. **Musik in Ebenen** (6): Zustände *Drift* (Ruhe/Fahrt) und *Sturm* (Kampf) über einem gemeinsamen Raster, dazu Heimkehr-Motiv,
   Sieg- und Niederlage-Klang, Stille-Fenster.
5. **Mischpult** (7): Busse Gesamt, Effekte, Musik, Ambiente (+ interner UI-Bus); Stimmen-Prioritäten; Ducking; Zeitlupe/Zeitraffer.
6. **Mobil** (8): Freigabe nach Geste, Hintergrund/Sperrbildschirm, Akku.
7. **Einstellungen-Menü** (9–11): Klang, Steuerung (Tastatur, Gamepad, Touch), Kamera, Grafik, Anzeige & Komfort, Info.
8. **Rückmeldung und Effekte** (12): Kamerawackeln mit Obergrenze, Vibration (Android, Gamepad), Effekte für Treffer,
   Explosion, Schild und Bau, Lesbarkeit im Kampf.
9. **Gamepad-Feinschliff** (13): radiale Totzone, Kurven, Glyphen je Controllerfamilie, Rumble.
10. **Inhaltshinweis** (14) auf Startbildschirm und unter Einstellungen → Info.
11. Debug-API, Unit-/E2E-Tests, Messziele.

### 1.2 Bewusst nicht drin – mit Begründung
| Kandidat | Warum nicht jetzt |
|---|---|
| Sprachausgabe/Erzähler | ESSENCE 6.2 verlangt „Qualität vor Menge“; eine schwache Vertonung schadet mehr als keine. Eigenes Paket mit Sprecher und Text. |
| Musik als Audiodateien (Ogg/Opus-Stems) | Entscheidung in 6.1: prozedural gebacken. Der Bus- und Ebenen-Aufbau nimmt später Dateien auf, ohne dass sich etwas daran ändert. |
| 3D-Raumklang (`PannerNode`, HRTF) | Stereo-Panorama plus Entfernung reicht bei Kopfhörer und Handy-Lautsprecher. HRTF kostet auf dem Handy merklich CPU. |
| Untertitel/visuelle Klanghinweise | Es gibt keine Sprache. Wichtige Klänge (Horn, Herzstein, Bombe) haben schon heute ein Bild (Toast, Marker, Leuchten). |
| Wechsel WebGPU ↔ WebGL2 im Menü | Geht nur mit Neuladen und ist Fehlersuche, kein Spielkomfort. `?webgl` bleibt. |
| Mehrsprachigkeit | Eigenes Paket. Neue Texte kommen gesammelt in ein Objekt, damit sie sich später übersetzen lassen. |
| Schwierigkeitsgrad im Menü | Berührt die Balance-Messungen aus M3–M5. Eigenes Paket. |

---

## 2. Grundsätze

1. **Eine Handlung, ein hörbarer Stoff.** Was aus Holz ist, klingt nach Holz; Kristall-Relikte klingen gläsern, Glut-Relikte
   warm und knisternd; Gegner kalt und metallisch-sirrend (ART-DIRECTION 6: Freund warm, Feind kalt – auch im Ohr).
2. **Nie zweimal derselbe Klang.** Jeder häufige Klang hat ≥ 4 gebackene Varianten plus Zufall bei Tonhöhe (±3 %) und Pegel
   (±1,5 dB). Das ist die Lehre aus dem „immer gleichen Geratter“ (ESSENCE 2).
3. **Wind ist das Herz.** Der prozedurale Wind bleibt, bekommt aber Böen, eine Kante und eine Höhenschicht. So wird er nicht
   „weggefiltert“.
4. **Die Mischung erklärt das Spiel.** Was wichtig ist (Horn, Herzstein, eigene Treffer), setzt sich durch; Fernes tritt zurück.
5. **Handy zuerst.** Jede Klangentscheidung muss auf dem Lautsprecher eines Pixel 7 tragen: wichtige Information liegt nicht
   unter 200 Hz, denn dort gibt ein Handy-Lautsprecher kaum etwas wieder.

---

## 3. Bestandsaufnahme (`src/audio/audio.ts`, Stand main nach M5)

**Technik heute:** ein `AudioContext`, alles mit Oszillatoren und einem 2-s-Rauschpuffer. Busse: `master` (0,6) → `fx`
(Tiefpass für die Zeitlupe) und `ui` (0,8). Wind, Horn und Trommel hängen **direkt an `master`** und lassen sich daher nicht
getrennt regeln. Effekt-Stimmen sind auf `audio.maxVoices` = 24 begrenzt (die älteste fällt weg, ohne Priorität). Die
Zeitlupe setzt den Tiefpass auf 2200 Hz, die Tonhöhe auf 0,8 und den Wind auf −3 dB; „Schnell“ begrenzt gleichartige Klänge über
`gate()`. Entfernung ist linear-quadratisch, das Panorama läuft über `StereoPannerNode`. Es gibt keine Lautstärke-Einstellung.

Legende: ✓ vorhanden · ◐ vorhanden, aber zu dünn (eine Variante, falscher Bus oder fehlender Stoff) · ✗ fehlt.

| Bereich | Ereignis | Heute | Status | M6 |
|---|---|---|---|---|
| **Figur** | Schritte (Gras, Holz, Fels) | – | ✗ | Schritte nach Untergrund, 4 Varianten je Stoff, an die Laufphase gekoppelt |
| | Sprung / Landung (weich, hart) | – | ✗ | Stoff-Absprung, Landung nach Fallgeschwindigkeit |
| | Jetpack | Rauschschleife | ◐ | Blasebalg-Puls + Düse, Zünden/Ausgehen, Warnung bei < 20 % Treibstoff, „leer“-Stottern |
| | Absturz von der Insel / Wiedereinstieg | – | ✗ | Fallwind (Rauschen steigt), Wiedereinstieg als weicher Kristallton am Herzstein |
| **Wind** | Wind-Ambiente nach `wind(t)` | Bandrauschen + LFO | ◐ | 3 Schichten: *Lee* (tief, nah), *Kante* (Pfeifen am Inselrand), *Höhe* (hell, mit Höhe über der Insel); Böen |
| | Fahrtwind (Gleiter, Reise) | Zuschlag auf Wind | ✓ | bleibt, zusätzlich in Schicht *Höhe* |
| **Insel** | Windrad-Knarzen, Generator-Summen | `creak`, `setHum` | ✓ | Summen auf den Ambiente-Bus, Knarzen in 4 Varianten |
| | Insel lebt (Taue, Gras, Vögel) | – | ✗ | Ambiente-Streuklänge (6.4) |
| **Bauen** | Hämmern, Feilen, Fertig-Glocke, Abriss, Zerstört | `hammer`, `file`, `bell`, `demolish`, `destroyed` | ◐ | Glocke und Hammer je 4 Varianten; Baubeginn „Holz setzt auf“; Fertig mit Staub-Puff (12.3) |
| | Bauansicht, Sockel wählen, Verweigern | `thunk`, `tick`, `deny` | ✓ | `deny` wird weicher (Holz-Doppelklopfen statt Summer) |
| **Relikte** | Aufnehmen Kristall/Glut, Ablegen, Truhe | `relic`, `plop`, Truhen-Klang | ✓ | Kristall: Glasharmonie; Glut: Knistern + warmer Ton; Nähe-Klingeln bleibt |
| **Kniffe** | Fund, Rolle, Werkbank | `kniffFound`, `scrollChime`, `paper` | ✓ | „Kniff gelernt“ als eigenes kurzes Motiv (2 Töne über dem Heimkehr-Motiv) |
| **Energie** | Vorrang wechseln, Drossel-Ticken, Drossel je Kreis | `leverClack`, `warnTick`, `throttle` | ✓ | unverändert, auf den UI-Bus |
| | Speicher leer / Flaute | – | ✗ | absinkender Messington, einmal je Ereignis |
| | Turm ohne Energie (Überlast, kein Schuss) | – | ✗ | trockenes Klicken statt Schuss, höchstens 3/s |
| | Schild aus (keine Energie) | `deny` | ◐ | eigener Klang „Kuppel fällt“ (absinkende Glasflächen) |
| | Schild fängt ab | `shieldPlop` | ✓ | Varianten, Lage aus dem Auftreffpunkt |
| **Türme** | Bemannter Schuss | `shot` (1 Variante) | ◐ | 5 Varianten, Schichtung Anschlag + Körper + Nachhall |
| | Automatik-Schuss | `shot` (gleich) | ◐ | eigene, leisere Stimme, damit man hört, wer schießt |
| | Überhitzung / wieder bereit | – | ✗ | Zischen beim Überhitzen, Messing-„Klink“ bei bereit |
| | Einsteigen / Aussteigen / Turmwechsel | – | ✗ | Hebel-Schnapp + kurzes Kurbeln |
| | Hagelturm Abschuss, Zerplatzen, Bombe abgefangen | `hailFire`, `hailBurst`, `bombIntercept` | ✓ | bleibt, Prioritätsklasse 2 |
| **Gegner** | Schwärmer-, Bomber-Schleife | je eine Schleife (nächster Gegner) | ◐ | je Typ 2 Schleifen (zwei nächste), sonst Schwarm-Teppich nach Anzahl |
| | Bolzen, Bombenpfeifen, Explosion, Abschuss | `bolt`, `bombWhistle`, `explosion`, `kill` | ◐ | Explosion nah/fern verschieden (fern: dumpf mit Verzögerung nach Entfernung, 340 m/s, höchstens 0,4 s) |
| | Torwache (M5) | Horn | ✓ | „Torwache wächst“: ein tiefer Horn-Stoß |
| **Herzstein** | Treffer, schwach, Knarzen | `heartHit`, `heartLow`, `islandCreak` | ✓ | Treffer mit Richtung (Panorama); unter 25 % ein Herzschlag in der Musikebene |
| **Wellen** | Vorwarnung, Wellenende | Horn ×3, Horn weich | ✓ | Horn bleibt das Signal; Musik wechselt auf *Sturm* |
| **Zeit** | Zeitlupe, Normal, Zeitraffer | `timeChange` + Bus-Filter | ✓ | Musik folgt (7.4) |
| **Gleiter** | Propeller, MG, Boost, Rempler, Zerstört, Nachbau | `setGlider`, `gliderGun`, … | ✓ | MG 4 Varianten; Start vom Steg, Landung |
| **Reise** | Taue, Ankunftsglocke, Hebel, Haken, Tausch | `ropeCreak`, `bell`, `leverClack`, `snagClack`, `tradeClink` | ✓ | Ankunft spielt das Heimkehr-Motiv statt nur der Glocke |
| | Karte öffnen/wählen/ablegen | `paper`, `tick` | ✓ | bleibt |
| | Plünderung im Hinterhalt | nur Horn | ✗ | Funkenstrom hörbar (aufsteigendes Knistern) |
| **Abschluss** | Sieg / Niederlage | – | ✗ | Sieg-Klang (4 s, aus dem Heimkehr-Motiv); Niederlage: Musik bricht ab, tiefer Glockenschlag, Wind bleibt |
| **UI** | Menü, Tafeln, Toast | `woodClick`, `tick`, `paper` | ✓ | Einstellungs-Regler: Holz-Raster-Ticks; Toast ohne Klang (zu häufig) |

**Befund:** Die Kampfereignisse sind weitgehend vertont. Es fehlen die **Körperklänge der Figur** (Schritte, Landung), die
**Ursache-Klänge der Energie** (Überlast, leer, Schild aus), **Turm-Zustände** (Überhitzung, Einsteigen), **Sieg/Niederlage**
und eine **Musikebene** jenseits der Trommel. Varianten gibt es kaum: häufige Klänge haben genau eine Form.

---

## 4. Klangidentität

### 4.1 Materialfamilien (eigen)
| Familie | Wo | Rezept (gebacken, 5.2) | Grundregister |
|---|---|---|---|
| **Holz** | Bauen, Menü, Schritte auf Planken, Turmmechanik | kurzer Rausch-Anschlag durch 2–3 Resonanzfilter (Modi 1 : 2,4 : 3,9), Abklingzeit 40–120 ms | 300–1500 Hz |
| **Kristall** | Kristall-Relikte, Kuppel, Herzstein, Wiedereinstieg | inharmonische Sinus-Teiltöne (1 : 2,32 : 3,71 : 5,1), lange Abklingzeit, leichtes Schweben (±2 Hz) | 700–4000 Hz |
| **Glut** | Glut-Relikte, Explosionen der Spielerseite, Plünderung | Knistern (dünne Impulse 2–6 kHz, Poisson-verteilt) + warmer Dreiecks-Ton | 120–600 Hz Körper, Knistern hoch |
| **Messing/Mechanik** | Hebel, Zahnräder, Geschütze, Hagelturm | Metallklick (Bandpass-Rauschen 3 kHz, Q 6) + Feder-Nachschwingen | 1–5 kHz |
| **Wind/Leinwand** | Wind, Jetpack (Blasebalg), Gleiter, Segel | gefiltertes Rauschen, langsam moduliert | breit |
| **Feind** | Schwärmer, Bomber, Bolzen | Sirren mit kalter Schwebung, Ringmodulation, keine warmen Obertöne | 600–2000 Hz bzw. tief pulsierend |

### 4.2 Raum
Offener Himmel: **kein Raumhall**, sondern ein dünnes, langes Echo in der Weite. Umsetzung: ein gemeinsamer Echo-Bus
(Verzögerung 0,22 s, Rückkopplung 0,25, Tiefpass 2,5 kHz), den Explosionen, Horn und Glocke mit kleinem Anteil (0,1–0,25)
anspeisen. Ein einzelner `DelayNode` ist billig und bringt viel Weite.

### 4.3 Anti-Checkliste Klang (ergänzt ESSENCE 6.5)
- Kein Motiv, keine Tonfolge und keine Instrumentierung, die an das Vorbild erinnert („Tribal-Perkussion + Blech“ meiden wir
  ausdrücklich; unser Markenzeichen ist **Holz + Kristall + Luft**).
- Keine fremden Samples, auch keine CC0-Samples in M6: alles entsteht aus Code. Kommt später ein CC0-Asset dazu, wird es mit
  Quelle und Lizenz in `docs/ASSETS.md` eingetragen.

---

## 5. Klang-Technik

### 5.1 Aufbau
```
             ┌──── fx (Effekte) ── fxFilter (Zeitlupe) ──┐
 Quellen ───┼──── ui (unter Effekte geregelt) ───────────┤
             ├──── music ── musicFilter ── musicDuck ─────┼── master ── Limiter ── destination
             ├──── ambience ── ambFilter ── ambDuck ──────┤
             └──── echo (Send aus fx/music) ──────────────┘
```
- **Lautstärkeregler** (Einstellungen): Gesamt → `master`, Effekte → `fx` und `ui`, Musik → `music`, Ambiente → `ambience`.
  Regler wirken mit einer Rampe von 0,05 s, ohne Knacken. Skala: Regler 0–100 % → Gain `(p/100)^2` (wahrgenommen linear);
  0 % = stumm.
- **Limiter**: `DynamicsCompressorNode` (Schwelle −6 dB, Ratio 12, Attack 3 ms, Release 0,25 s) vor dem Ausgang. Das
  verhindert Übersteuern bei vielen Explosionen.
- **Umhängen:** Wind, Summen, Knarzen → `ambience`; Trommel → `music`; Horn bleibt bei `fx`, denn es ist Spielinformation und
  muss bei Musik = 0 hörbar bleiben.

### 5.2 Klang-Bäckerei (Entscheidung)
Beim ersten `start()` (nach der Geste) rendert ein `OfflineAudioContext` alle Instrumente und Effekt-Varianten in
`AudioBuffer`s, **in Häppchen von ≤ 8 ms je Bild** über `requestIdleCallback` (Ersatz: `setTimeout`). Danach ist jeder Klang
nur noch ein `AudioBufferSourceNode` plus Gain/Panner, statt 3–12 Oszillatoren und Filtern je Auslösung.

- **Warum:** Auf dem Handy sind viele kurzlebige Oszillator-/Filterknoten der teuerste Teil (Knotenaufbau im Haupt-Thread,
  Graph-Änderungen im Audio-Thread). Gebackene Puffer kosten beim Abspielen fast nichts, erlauben echte Varianten und machen
  Klänge identisch reproduzierbar (Seed).
- **Ablauf:** Rezept = Funktion `(ctx: BaseAudioContext, seed) => void`, die heutige `tone`/`noiseBurst`-Bausteine benutzt.
  Bis eine Variante gebacken ist, spielt der heutige Live-Weg (Rückfall, kein stummer Start).
- **Grenzen:** gebackene Gesamtdauer ≤ 24 s Mono (≈ 4,6 MB bei 48 kHz Float32), Backzeit gesamt ≤ 400 ms CPU auf Pixel 7,
  verteilt über ≤ 3 s nach dem Start.
- **Schleifen** (Wind, Jetpack, Propeller, Gegner-Sirren, Summen) bleiben live, weil sie dauerhaft modulieren; sie sind wenige
  und langlebig.

### 5.3 Stimmen und Prioritäten (`audio.voices`)
Jede Auslösung hat eine Klasse. Ist das Gesamtlimit erreicht, wird die **leiseste Stimme der niedrigsten Klasse** beendet (mit
20 ms Ausblendung), nicht mehr die älteste. Eine neue Stimme, die niedriger eingestuft ist als alle laufenden, wird verworfen.

| Klasse | Inhalt | Eigenes Limit |
|---|---|---|
| 0 Signal | Horn, Herzstein-Treffer, Herzstein schwach, Sieg/Niederlage, Verweigern | nie verdrängt |
| 1 Eigene Handlung | eigene Schüsse, Treffer-/Abschussbestätigung, Jetpack-Zünden, Bau-Glocke, Relikt | 8 |
| 2 Nahes Gefecht | Explosionen < 60 m, Bolzen, Bomben, Schild, Hagelturm | 10 |
| 3 Fernes/Ambientes | Explosionen > 60 m, Automatik-Schüsse, Schritte, Knarzen, Streuklänge | 8 |

- Gesamt höchstens **24** gleichzeitige Effekt-Stimmen (wie heute) + feste Schleifen (≤ 12) + Musik (≤ 10 Stimmen, 6.3).
- **Je Klang-Art:** höchstens 4 gleichzeitige Explosionen, 3 Automatik-Schüsse, 2 Schild-Klänge; gleiche Art innerhalb 30 ms →
  zusammengefasst (lauter statt doppelt, +2 dB, höchstens +4 dB).
- Schritte nur von der Figur; bei Zeitraffer gilt `gate()` wie bisher.

---

## 6. Musik und Ambiente

### 6.1 Entscheidung: prozedural mit gebackenen Instrumenten, keine Dateien
| Kriterium | Prozedural (gebacken + Sequenzer) | Kleine Dateien (Opus-Stems) |
|---|---|---|
| Downloadgröße | 0 KB Audio, ≈ 15 KB Code | ≥ 300–600 KB für 2 Zustände × Ebenen bei 48 kbit/s |
| Adaptivität (Drift ↔ Sturm, Biome, Herzschlag) | auf Takt genau, beliebig fein | an Stem-Grenzen gebunden |
| Eintönigkeit (Lehre aus dem Vorbild) | endlose Varianten aus Regeln | 18 Tracks klangen „gleich“ – mehr Dateien = mehr Bytes |
| Klangqualität | begrenzt auf Synthese; „handgemacht warm“ ist mit Pluck/Glas/Pad gut erreichbar | beliebig (echte Instrumente) |
| IP-Sicherheit | volle Kontrolle | nur bei eigener Komposition |
| Handy-Leistung | wenige Puffer-Stimmen, Planung im Voraus | Dekodieren einmalig, sonst billig |

**Entscheidung:** prozedural. Es passt zum ganzen Projekt (keine Assets, Download < 8 MB, ART-DIRECTION Technik-Budget), es
beantwortet die Eintönigkeit des Vorbilds direkt und die Trommel aus M3 liegt schon im Raster. Busse und Ebenen sind so
gebaut, dass ein späteres eigenes Stück als Datei eine Ebene ersetzen kann (offene Frage 3).

### 6.2 Raster und Harmonik
- Grundton **D**, Modus **D-Dorisch** in der Ruhe (staunend, nicht traurig), im Sturm wechselt die Begleitung zu **D-Äolisch**
  (nur Sexte b6 statt 6). Tempo-Raster **96 BPM** (gleich `audio.drumBpm`), die Ruhe spielt halbiertes Zeitgefühl (48).
- Akkordfolge aus einem Vorrat eigener Zweitakt-Bausteine (i–IV, i–VII, i–v, IV–i …), per Zufall mit Seed verkettet; Melodien
  entstehen aus einem **eigenen Kernmotiv** (5 Töne, siehe 6.5) durch Umkehrung, Verschiebung und Rhythmusvarianten.

### 6.3 Ebenen und Instrumente (gebacken)
| Ebene | Drift (Ruhe/Fahrt) | Sturm (Vorwarnung/Angriff) |
|---|---|---|
| Teppich | weiches Pad (zwei verstimmte Dreiecke, Tiefpass 1,2 kHz, Anschwellen 2 s) | Pad dunkler (800 Hz) |
| Zupf | Hackbrett-artiger Pluck (Rausch-Anschlag + Kamm-Resonanz, gebacken je Ton) | Ostinato in Achteln, gedämpft |
| Lead (Region) | Holzflöten-artig: Sinus + Atemrauschen (Wolkenmeer); später Glas (Sturmgürtel), tiefes Rohrblatt (Glutriff) | schweigt oder Kernmotiv in Halben |
| Perkussion | – (höchstens Windspiel-Glöckchen) | Rahmentrommel (heutige `drumHit`, gebacken, 3 Varianten), Holzblock, Kettenrasseln als Shaker |

- **Höchstens 10 Musikstimmen** gleichzeitig; Planung 0,25 s im Voraus (wie die Trommel heute) in `update(realDt)`.
- **Übergang Drift → Sturm:** mit der Vorwarnung (`setDrums(true)`); Teppich bleibt, Zupf wird zum Ostinato am nächsten Taktanfang,
  Perkussion blendet in 2 Takten ein. **Sturm → Drift:** nach Wellenende `audio.drumFadeOut` (4 s) Ausklang, dann 8 s Stille im
  Lead, danach Drift-Phrase.
- **Stille-Fenster (gegen Eintönigkeit):** Drift spielt Phrasen von 45–90 s, danach 25–60 s nur Ambiente. Während der Fahrt
  (M5) Phrasen eher lang, beim Bauen eher kurz.

### 6.4 Ambiente
- Wind in drei Schichten (Tabelle 3): *Lee* immer; *Kante* steigt, wenn die Figur näher als 6 m am Inselrand steht (Pfeifen:
  schmaler Bandpass 1,1–1,6 kHz, Q 8, langsam wandernd); *Höhe* steigt mit Höhe über dem Inselboden (0 bei 0 m, voll bei 25 m)
  und mit Fahrtwind.
- **Böen:** alle 6–14 s (Zufall) eine Böe von 1,5–3 s, +3 dB und heller; sichtbar gekoppelt, wenn `wind(t)` steigt.
- **Streuklänge** (Klasse 3, Ambiente-Bus): Taue knarzen, Segel schlägt, ferner Vogelruf (gebacken aus gefiltertem Sinus-Chirp,
  eigene Form), Windspiel. Je 8–20 s einer, zufällig im Panorama, nie zweimal derselbe hintereinander. In Kampfphasen aus.

### 6.5 Motive
- **Kernmotiv „Heimkehr“** (eigen, 5 Töne in D-Dorisch; Vorschlag als Tonstufen in `TUNING.music.motif`, endgültig legt es
  fest, wer den Klang verantwortet; Prüfung gegen 4.3 vor dem Merge). Erklingt bei: Ankunft an einem Wegpunkt (statt nur Glocke), erster
  Start einer Sitzung, Sieg.
- **Sieg-Klang:** Kernmotiv als Zupf + Glocke, 4 s, danach Drift.
- **Niederlage:** Musik bricht nach Viertelnote ab, tiefer Glockenschlag (Kristall, 110 Hz), Wind bleibt; nach der Tafel Stille
  bis zum Neustart.
- **Herzschlag:** Herzstein unter `heart.lowFraction` → leiser Pulston im Sturm-Teppich auf jeder Zählzeit 1 (ergänzt das
  vorhandene `heartLow`).

---

## 7. Mischung

### 7.1 Grundpegel (bei allen Reglern 100 %)
| Bus | Gain | Bemerkung |
|---|---|---|
| master | 0,6 | wie heute |
| fx | 1,0 | |
| ui | 0,8 | wie heute |
| music | 0,45 | Musik liegt **unter** den Effekten |
| ambience | 0,9 | Wind-Werte aus `audio.windGainMin/Max` gelten innerhalb |

### 7.2 Ducking
| Auslöser | Wirkung | Anstieg / Rückkehr |
|---|---|---|
| Angriffsphase (`attack`) | Ambiente −4 dB, Musik-Teppich −3 dB | 1,5 s / 3 s |
| Horn klingt | Musik −8 dB, Ambiente −6 dB | 0,15 s / 1,0 s |
| Herzstein-Treffer, nahe Explosion < 25 m | Musik −4 dB | 0,03 s / 0,6 s |
| Tafel (Sieg/Niederlage), Einstellungen offen | Effekte −10 dB, Schleifen pausiert (wie heute in der Pause) | 0,2 s / 0,3 s |

Ducking ist eine Gain-Automation auf `musicDuck`/`ambDuck`, kein echter Sidechain-Kompressor (billig, vorhersagbar).

### 7.3 Pause und Einstellungen
In der Pause laufen Ambiente (−6 dB) und Musik (−6 dB) weiter, Effekt-Schleifen sind stumm. Beim Verschieben eines
Lautstärke-Reglers erklingt ein Probe-Klang auf genau diesem Bus (Effekte: Holzklick; Musik: Pluck; Ambiente: kurze Böe),
höchstens alle 0,25 s.

### 7.4 Zeitlupe und Zeitraffer
| | Effekte | Musik | Ambiente |
|---|---|---|---|
| Zeitlupe (0,3) | Tiefpass 2200 Hz, Tonhöhe 0,8 (wie heute) | Tiefpass 1400 Hz, −3 dB, **Tempo bleibt** (das Raster darf nicht reißen); Zupf spielt nur noch Halbe | −3 dB (wie heute) |
| Zeitraffer (3×) | `gate()` 0,15 s je Quelle (wie heute) | unverändert | unverändert |

Warum nicht auch die Musik verlangsamen: ein Sequenzer mit 0,3-fachem Tempo klingt wie ein kaputtes Gerät, der Filter allein
vermittelt das „Unter-Wasser“-Gefühl ausreichend.

---

## 8. Mobil

1. **Freigabe nach Geste:** `sfx.start()` bleibt im ersten `click`/`pointerup` auf dem Startbildschirm. Zusätzlich: Ist
   `ctx.state` nach einer Geste noch `suspended` oder `interrupted` (iOS bei Anruf), versucht jede weitere Geste `resume()`
   (einmal je 1 s). Erst nach `running` beginnt die Bäckerei.
2. **Hintergrund:** `visibilitychange → hidden` ⇒ `ctx.suspend()` (spart Akku, auch in der Pause nach 30 s ohne Eingabe).
   Zurück ⇒ `resume()` beim nächsten Tippen bzw. sofort, wenn das Spiel läuft.
3. **Akku/Leistung:** `latencyHint: 'interactive'` (Desktop), `'balanced'` auf Touch-Geräten. Keine `AudioWorklet`s in M6.
   Schleifen mit Pegel < −60 dB werden 0,5 s nach Erreichen stumm **getrennt** (`disconnect`) und erst bei Bedarf neu
   verbunden.
4. **Stummschalter des Geräts:** iOS-Webaudio folgt dem Klingelschalter je nach Version; wir zeigen nichts dazu an (kein
   verlässliches Signal).
5. **Einbettung später (Katalog, `iframe`):** Ton nur mit `allow="autoplay"` nötig, sobald vor einer Geste gespielt würde (tun
   wir nicht); Vibration ist in fremden `iframe`s in Chrome gesperrt → Vibration fällt dann still aus (12.2).

---

## 9. Einstellungen-Menü: Aufbau und Bedienung

### 9.1 Zugang
- **Startbildschirm/Pause** (`#start`): neue Knopfreihe unter dem Start-Knopf: „Einstellungen“. Der heutige Knopf
  „Gleiter-Nicken“ wandert ins Menü (Steuerung → Gleiter). Mit Gamepad wird die Pause eine Liste: „Weiter“ (vorgewählt),
  „Einstellungen“; A bestätigt, Start setzt fort (wie heute).
- Das Menü ist eine eigene DOM-Tafel über dem Spiel. Das Spiel bleibt pausiert; die Szene zeichnet auf Touch-Geräten nur jedes
  2. Bild (wie die Karte, `render.mapFrameSkip`).

### 9.2 Layout (Touch zuerst)
- **Reiter** oben: Klang · Steuerung · Kamera · Grafik · Komfort · Info. Bei schmaler Breite (< 700 px) waagerecht
  scrollbar, der aktive Reiter bleibt sichtbar.
- **Zeilen** darunter, senkrecht scrollbar, Zeilenhöhe ≥ 48 px, Tippfelder ≥ 44 × 44 px (Mindestmaß 40 px wie M5 bleibt die
  harte Grenze in Tests).
- **Regler** sind keine dünnen Schieber, sondern „− Wert +“ mit großen Knöpfen links/rechts; zusätzlich ziehbar über die
  ganze Zeile (Touch und Maus). Schritte siehe 10.
- **Fußleiste:** „Zurück“ (links), „Reiter zurücksetzen“ (rechts, mit Rückfrage „Wirklich? – Ja / Nein“).
- **Hochformat** (Pixel 7, 412 × 915): Reiter oben als Zwei-Zeilen-Raster, Zeilen volle Breite. **Querformat 640 × 360:**
  Reiter oben eine Zeile (scrollbar), Zeileninhalt zweispaltig (Beschriftung links, Steuerelement rechts), Fußleiste fest.

### 9.3 Bedienung
| | Tastatur/Maus | Gamepad | Touch |
|---|---|---|---|
| Zeile wählen | ↑/↓, W/S, Mausrad, Zeigen | Steuerkreuz ↑/↓, linker Stick | tippen, wischen = scrollen |
| Wert ändern | ←/→, A/D, Klick auf −/+ | Steuerkreuz ←/→, linker Stick (Wiederholung nach 0,35 s alle 0,08 s) | −/+ tippen, Zeile ziehen |
| Reiter | Q/E, Tab/Umschalt+Tab, Klick | LB/RB | tippen |
| Bestätigen | Enter, Leertaste, Klick | A | tippen |
| Zurück | Esc, Rücktaste | B | „Zurück“ |

- **Neue Aktionen** in `src/input`: `menuLeft`, `menuRight`, `tabPrev`, `tabNext`. Sie und `menuUp/Down`, `confirm`, `cancel`,
  `pause` sind im Menü **fest** (nicht umbelegbar), damit man sich nie aussperrt.
- Fokus ist immer sichtbar (warmer Messing-Rahmen, 3 px), auch bei Touch nach Gamepad-Eingabe.
- Jede Änderung wirkt **sofort** und wird nach 0,5 s Ruhe gespeichert (kein „Übernehmen“-Knopf). Ausnahme: Grafik-Stufen, die
  die Schattenkarte neu anlegen, wirken beim Schließen des Menüs.

---

## 10. Einstellungen: Inhalt

### 10.1 Klang
| Zeile | Werte | Standard |
|---|---|---|
| Gesamt | 0–100 %, Schritt 5 | 80 |
| Effekte | 0–100 % | 100 |
| Musik | 0–100 % | 70 |
| Ambiente | 0–100 % | 90 |
| Ton im Hintergrund | Aus / An | Aus |

### 10.2 Steuerung
**Tastatur & Maus** (nur Desktop sichtbar, außer ein Gerät ist angeschlossen): Liste der Aktionen, gruppiert nach Kontext
(11.1), je Aktion **zwei** Felder (Haupt/Zweit). **Gamepad** (sichtbar, sobald je ein Pad erkannt wurde): je Aktion **ein**
Feld; dazu „Sticks tauschen“ (Aus/An), „Kamera-Y umkehren“ (Aus/An), Totzone links/rechts (5–30 %, Std. 15 %),
Kurve (Linear / Standard / Fein), Vibration (0–100 %, Std. 60 %), Glyphen (Auto / Xbox-Stil / PlayStation-Stil / Neutral).
**Touch:** Knopfgröße (80–130 %, Schritt 10, Std. 100), Deckkraft (40–100 %, Std. 85), „Linkshänder“ (Aus/An), Stick-Bereich
(35–55 % der Breite, Std. 45), Vibration (Aus / Leicht / Stark, Std. Leicht; nur Android sichtbar), Vorschau-Knopf „Layout
ansehen“ (zeigt das Touch-Layout halbtransparent über der Szene, Tippen schließt).
**Gleiter:** „Nicken“ Flugzeug (hoch = runter) / Direkt (hoch = hoch), **Standard Flugzeug** (= `glider.invertPitch: true`, wie
heute); „Auto-Ausrichten“ Normal / Stark / Aus (heute nur per Debug; GDD 3.3 verlangt es einstellbar).

### 10.3 Kamera
| Zeile | Werte | Standard |
|---|---|---|
| Empfindlichkeit Maus | 0,25–3,0 ×, logarithmisch, 13 Stufen | 1,0 |
| Empfindlichkeit Gamepad | 0,25–3,0 × | 1,0 |
| Empfindlichkeit Touch | 0,25–3,0 × | 1,0 |
| Zielen im Turm (relativ) | 50–150 %, Schritt 10 | 100 |
| Y umkehren Maus / Touch | Aus/An je Gerät | Aus |
| Sichtfeld zu Fuß | 55–80°, Schritt 1 | 62 (`camera.fovFoot`) |

Die Faktoren multiplizieren die heutigen Grundwerte (`camera.mouseSensitivity`, `camera.gamepadSensitivity`,
`touch.lookSensitivity`, `touch.aimSensitivity`, `turret.aimSensitivity`); die Grundwerte bleiben die Stellschraube für das
Spielgefühl, die Faktoren gehören dem Spieler.

### 10.4 Grafik
| Zeile | Werte | Standard |
|---|---|---|
| Qualität | Auto / Niedrig / Mittel / Hoch / Eigene | Auto |
| Auflösung | 50–100 % von `maxPixelRatio(Touch)`, Schritt 10 | aus Stufe |
| Schatten | Aus / Weich (1024²) / Scharf (2048²) | aus Stufe |
| Effektdichte | Gering (0,5) / Normal (0,75) / Voll (1,0) – Faktor für Partikel, Windlinien, Ringe | aus Stufe |
| Bildrate begrenzen | Aus / 60 / 30 | Aus (Desktop), 60 (Touch) |

- **Stufen:** Niedrig = 60 %, Schatten aus, Effekte 0,5; Mittel = 80 %, Weich, 0,75; Hoch = 100 %, Scharf, 1,0.
  Ein geänderter Einzelwert setzt „Eigene“.
- **Auto:** Startstufe nach Gerät: Touch → Mittel; Desktop mit WebGPU → Hoch; Desktop WebGL2 → Mittel. Danach **sanfte
  Anpassung nur der Auflösung**: liegt die geglättete Bildrate 4 s lang unter 50 FPS (bzw. unter 27 bei Begrenzung 30), −10 %
  bis höchstens 60 %; liegt sie 10 s über 58 FPS, +10 % bis zur Stufen-Obergrenze. Nie im Kampf **hoch**stufen (kein Ruck im
  Gefecht), runter jederzeit.

### 10.5 Komfort & Anzeige
| Zeile | Werte | Standard |
|---|---|---|
| Kamerawackeln | 0–100 %, Schritt 10 | 100 (bei `prefers-reduced-motion`: 0) |
| Bewegung reduzieren | Aus / An – setzt Wackeln 0, Rückstoß-Kick 30 %, Boost-FOV 0, Kamerarollen im Gleiter 0, Windlinien halb | Aus (bei `prefers-reduced-motion`: An) |
| Blitze dämpfen | Aus / An – Explosions- und Kuppel-Aufhellung max. 40 %, kein Vollbild-Blitz | Aus |
| Treffer-Stopp (Hit-Stop) | Aus / An | An |
| FPS-Anzeige | Aus / An (oben rechts, klein, über der FPS-Glättung `debug.fpsSmoothing`) | Aus |
| Hinweise zurücksetzen | Knopf: Einmal-Hinweise (z. B. Gleiter-Nicken) erscheinen wieder | – |

### 10.6 Info
Inhaltshinweis (14), Version/Commit, „Alle Einstellungen zurücksetzen“ (mit Rückfrage), Hinweis „Einstellungen sind getrennt
vom Spielstand gespeichert“.

---

## 11. Tastenbelegung und Speicherung

### 11.1 Kontexte und Konflikte
Heute stecken in `DEFAULT_KEYS` absichtliche Doppelbelegungen (z. B. `KeyA` = laufen links **und** `viewPrev`; `Pad4` =
`nextTurret` **und** `viewRelicPrev`), die nur funktionieren, weil die Aktionen in verschiedenen Modi gelten. Das Menü braucht
diese Zuordnung ausdrücklich:

| Kontext | Aktionen |
|---|---|
| Überall im Spiel | `pause`, `timeSlow`, `timeFast`, `priorityNext`, `driveNext`, `beltSlot1–8`, `beltPrev`, `beltNext` |
| Zu Fuß | `moveForward/Back/Left/Right` (neu), `jump`, `sprint`, `fire`, `aim`, `interact`, `buildView` |
| Turm | `fire`, `aim`, `nextTurret`, `interact` |
| Gleiter | `moveForward/Back` (= Schub ±), `moveLeft/Right` (= Rollen), `fire`, `aim`, `glideBoost`, `glideHome` |
| Bauansicht | `viewPrev`, `viewNext`, `viewRelicNext`, `viewRelicPrev`, `viewStoreToggle`, `drop`, `confirm`, `cancel` |
| Menüs (fest) | `menuUp/Down/Left/Right`, `tabPrev/Next`, `confirm`, `cancel` |

- **Konflikt** = derselbe Code in zwei Aktionen, die **einen Kontext teilen** („Überall“ teilt mit allen). Beim Belegen zeigt die
  Zeile: „**F** ist schon *Benutzen* (Zu Fuß). Tauschen? – Tauschen / Abbrechen“. „Tauschen“ gibt der anderen Aktion den alten
  Code dieser Aktion (oder lässt das Feld leer, wenn es keinen gab; leeres Hauptfeld wird rot markiert).
- **Gesperrte Codes:** `Escape` (Pointer-Lock), `Pad9` (Start = Pause), `Pad16` (Home), `F1–F12`, `MetaLeft/Right`. Touch-Codes
  sind nicht umbelegbar (Layout statt Belegung).
- **Umbau `poll()`:** WASD/Pfeile und `Pad4/5`-Rollen sind heute fest in `Input.poll` verdrahtet. Sie werden zu den Aktionen
  `moveForward/Back/Left/Right` (Standard: W/↑, S/↓, A/←, D/→) bzw. im Gleiter-Kontext `Pad4/Pad5` als Rollen über dieselben
  Aktionen. Sticks bleiben Achsen (nicht umbelegbar), mit „Sticks tauschen“.
- **Belegen:** Feld wählen → „Taste drücken … (Esc/B bricht ab)“; 5 s ohne Eingabe bricht ab. Maus-Tasten und Mausrad sind
  belegbar; ein Klick auf das Feld selbst zählt nicht als Belegung (erst das nächste `mousedown`).
- **Anzeige:** Kontextanzeige und Hinweise („E Benutzen“) lesen künftig die aktuelle Belegung statt fester Texte.

### 11.2 Speicherformat
- Schlüssel `driftholm.settings`, JSON `{ v: 1, audio: {...}, controls: { keys: { [action]: string[] }, pad: { [action]: string },
  ... }, camera: {...}, graphics: {...}, comfort: {...}, touch: {...} }`. **Getrennt** von `TUNING.save.key` – „Spiel neu“ löscht
  die Einstellungen nicht.
- Belegungen werden **nur als Abweichung** von `DEFAULT_KEYS` gespeichert: kommt in einem späteren Meilenstein eine neue
  Aktion dazu, bekommt sie ihren Standard.
- **Migration:** fehlt `driftholm.settings`, wird `driftholm.opt.invertPitch` übernommen (`'0'` → Direkt) und danach gelöscht.
- **Härtung:** unbekannte Felder werden verworfen, Zahlen geklemmt, unbekannte Codes/Aktionen verworfen, Konflikte beim Laden
  aufgelöst (spätere Belegung gewinnt, die andere fällt auf ihren Standard). Unlesbar → Standardwerte, `console.warn`, kein
  Absturz. `v` > bekannte Version → lesen, was bekannt ist, nicht zurückschreiben, bis der Spieler etwas ändert.
- Größe ≤ 4 KB.

---

## 12. Rückmeldung und Effekte

### 12.1 Kamerawackeln (`feedback.shake`)
- Alle Quellen laufen über `rig.addShake(a)` und werden mit `Kamerawackeln %` multipliziert.
- **Obergrenze:** Summe der Stöße je 0,5 s ≤ 0,6 (Stärke-Einheit wie heute, 1 = `camera.shakeAngle`); Überschuss verfällt.
  Heute summieren sich 9 Schüsse/s × `shakePerShot` 0,12 ≈ 1,1/s im Dauerfeuer – das bleibt erlaubt, aber nichts kommt mehr
  oben drauf.
- **Dauerfeuer:** Schuss-Wackeln nach 1 s Dauerfeuer auf 50 % (das Gefühl kommt vom Rohr-Rücklauf und Klang, nicht vom Bild).
- Zeitlupe: Wackeln × 0,5 (die Zeitlupe soll beruhigen).

### 12.2 Vibration (`feedback.vibrate`)
- **Android/Chrome:** `navigator.vibrate(ms)`, nur wenn vorhanden, Einstellung ≠ Aus, Seite sichtbar und nicht in einem
  fremden `iframe`. iOS kennt die API nicht → Zeile ausgeblendet.
- **Gamepad:** `gamepad.vibrationActuator.playEffect('dual-rumble', …)`, wenn vorhanden; Stärke × Gamepad-Vibration %.
- **Muster** (Touch „Leicht“; „Stark“ = ×1,6; Gamepad schwach/stark 0..1, Dauer ms):

| Ereignis | Touch (ms) | Gamepad (schwach/stark, ms) |
|---|---|---|
| Eigener Abschuss Bomber | 30 | 0,2 / 0,6, 120 |
| Herzstein-Treffer | 50 | 0,3 / 0,8, 180 |
| Eigenes Gebäude zerstört | 25, Pause 40, 25 | 0,2 / 0,5, 150 |
| Gleiter-Rempler / -Treffer | 20 | 0,4 / 0,2, 80 |
| Bau fertig | 12 | 0,15 / 0, 60 |
| Bemannter Schuss | – (zu häufig) | 0,08 / 0, 30 (nur Gamepad) |

- **Grenze:** höchstens eine Vibration je 0,25 s (Touch) bzw. 0,1 s (Gamepad); in der Pause und bei Tafeln nichts.

### 12.3 Effekte
| Effekt | Heute | M6 |
|---|---|---|
| **Treffer** (Spieler → Gegner) | 4 Funken, Treffermarker, `hit` | Funkenfarbe nach Waffe (Turm: Messing-Gelb, Gleiter: Weiß-Gold), Gegner blitzt 60 ms türkis-weiß auf, 3 Varianten Trefferklang |
| **Explosion** | Partikel `fire`/`cold`, Shake | 3 Schichten: kurzer Lichtblitz (Sprite, 80 ms, gedämpft mit „Blitze dämpfen“), Feuerball (bestehende Partikel), langsamer Rauch (6 graue Partikel, 2 s, steigt); Trümmer kalt-schiefer (Feindfarben) – kein Feuer an Menschen, keine Körper |
| **Schild** | warmer Ring beim Durchtritt, Kuppel-Blitz | Ring an der **Auftreffstelle** (nicht nur Mitte), Sechseck-Raster flackert 0,25 s lokal; „Kuppel fällt“: Kuppel zerfällt in 12 Scherben, 0,6 s |
| **Bau** | Hammer, Glocke | Staub-Puff am Sockel bei Baubeginn (8 Partikel, Erdfarben), beim Fertigstellen Messing-Funken + Ring am Boden (0,5 s) |
| **Bombe im Anflug** | Pfeifen, Marker | Bodenkreis am Einschlagpunkt ab 1,5 s vorher (Signalrot, pulsierend) |

- **Lesbarkeit im Kampf:** Feindgeschosse sind immer türkis/kalt, Spielergeschosse warm – keine Ausnahme. Partikel innerhalb
  von 2 m vor der Kamera werden ausgeblendet (verdecken sonst Fadenkreuz und Figur). Höchstens 300 Partikel gleichzeitig ×
  Effektdichte; bei Überschuss verfallen zuerst Rauch, dann Funken, nie Warnzeichen.

---

## 13. Gamepad-Feinschliff (`pad`)

- **Totzone radial** statt je Achse (heute `DEADZONE = 0.18` je Achse, das erzeugt „Ecken“): innen 0,15, außen 0,95
  (Auslenkung ≥ 0,95 gilt als 1), Bereich dazwischen neu skaliert.
- **Kurven** für den Blick-Stick: Linear `v`, Standard `v^1.6`, Fein `v^2.2`. Bewegungs-Stick immer linear.
  Turm: zusätzlich „Feinzone“ – unter 40 % Auslenkung × 0,6 (präzises Nachführen), darüber Standardkurve.
- **Trigger:** `fire`/`aim` lösen ab `button.value ≥ 0,3` aus (heute `pressed`, je Browser verschieden).
- **Glyphen:** Familie aus `gamepad.id`: Hersteller `045e`/„xinput“/„Xbox“ → Xbox-Stil (A/B/X/Y, LB/RB/LT/RT); `054c`,
  „DualSense“, „Wireless Controller“ → PlayStation-Stil (Formen ✕ ○ □ △, L1/R1/L2/R2); `057e`/„Pro Controller“ → Nintendo-
  Familie mit **Positions**-Glyphen; sonst Neutral (Punkt an Süd/Ost/West/Nord). Glyphen sind eigene einfache SVG-Formen, keine
  Logos oder Marken-Grafiken. Bei Familie Nintendo bleibt die Belegung **positionsgleich** (Süd = springen), nur die Beschriftung
  passt sich an.
- **Nur Standard-Mapping:** `gamepad.mapping !== 'standard'` → Hinweis-Toast „Controller ohne Standard-Belegung – Tasten
  bitte im Menü prüfen“ (einmal je Gerät).
- **Rumble** siehe 12.2.

---

## 14. Inhaltshinweis und Altersfreigabe

### 14.1 Prüfung des Inhalts (Stand main nach M5)
| Frage | Befund im Code | Bewertung |
|---|---|---|
| Wen bekämpft man? | Schwärmer und Bomber (`EnemyType = 'swarmer' \| 'bomber'`), dargestellt als kantige Flugmaschinen aus Schiefermetall mit Segelhaut und türkisen Leuchtnähten (`combatView.ts`). **Keine sichtbaren Piloten oder Körper.** | Gewalt gegen Maschinen, Fantasy-Kontext |
| Wie sieht Zerstörung aus? | Partikel `fire`, `cold`, `wood`, `spark`, `smoke`, `brass`; Explosion, Trümmer | **kein Blut, keine Verletzungsdarstellung** |
| Kann die Figur sterben? | Nur durch Sturz von der Insel (`player.dead`), Neustart am Herzstein nach 3 s; keine Treffer auf die Figur | keine Darstellung von Tod |
| Wortwahl | „Räuber“, „Himmelsräuber“, „Verfolger“, „Plünderung“ | deutet Personen an, ohne sie zu zeigen (offene Frage 6) |
| Sonstiges | keine Sprache, kein Chat, keine Käufe, kein Glücksspiel (Händler tauscht Spielwerte), keine Daten außer `localStorage` | unkritisch |
| Druck/Ängstigung | Zeitdruck in Wellen, Horn und Trommeln; dunkle Szenen gibt es nicht | gering |

**Der Auftrag „Fantasy-Gewalt gegen Maschinen/Kreaturen, ohne Blut“ stimmt**, mit der Einschränkung, dass es heute nur
Maschinen sind (keine Kreaturen) und die Wortwahl Personen andeutet.

### 14.2 Vorschlag Einstufung
- **USK 6** (Ziel des Leads). Begründung: kampfbetontes Spielprinzip in klar unrealistischem Fantasy-Rahmen (schwebende Inseln,
  Märchen-Ton), Gegner sind Maschinen ohne Personendarstellung, keine Verletzungen, kein Blut, gewaltfreie Grundmotive (Bauen,
  Reisen, Tauschen) überwiegen; Explosionen sind stilisiert. Für USK 0 ist das Abschießen als Kernhandlung zu prägend.
- **Weg:** Für digitale Kataloge vergibt die USK Kennzeichen über das IARC-Verfahren (Fragebogen); die Antworten aus 14.1 sind
  die Grundlage. Ob der künftige Katalog IARC nutzt oder selbst einstuft, ist **unbekannt** (offene Frage 7). Die Einstufung
  ist ein Vorschlag des Designs, keine Zusage.
- **Was die Einstufung kippen könnte** (Anti-Checkliste für spätere Meilensteine): sichtbare Piloten, die getroffen werden;
  Entermannschaft (GDD 2) als **Personen** im Nahkampf; Schreie; realistische Waffen. Die Entermannschaft sollte deshalb als
  mechanische Wesen (Aufziehfiguren, Bolzenträger o. Ä.) entworfen werden.

### 14.3 Text
Startbildschirm, unter dem Start-Knopf, klein (12 px, 70 % Deckkraft), eine Zeile:
> „Fantasy-Kämpfe gegen Flugmaschinen · kein Blut · Altersempfehlung ab 6 Jahren“

Info-Reiter, ausführlich:
> „Driftholm enthält Kämpfe in einer Fantasy-Welt: Du verteidigst deine Insel gegen Flugmaschinen, die explodieren, wenn sie
> getroffen werden. Es gibt kein Blut und keine Verletzungen. Die Spielfigur kann nur von der Insel fallen und kehrt sofort
> zurück. Keine Käufe, kein Chat, keine Datenübertragung – Spielstand und Einstellungen bleiben auf diesem Gerät.
> Hinweis: Explosionen erzeugen kurze Lichtblitze; unter Komfort → „Blitze dämpfen“ lassen sie sich abschwächen.“

„Altersempfehlung“ statt „freigegeben ab“, solange keine Prüfung vorliegt; nach Einstufung wird das Kennzeichen eingesetzt.

---

## 15. Werte für `tuning.ts`

```ts
audio: {
  // … bestehende Werte bleiben …
  buses: { master: 0.6, fx: 1, ui: 0.8, music: 0.45, ambience: 0.9 },
  volumeRamp: 0.05,
  limiter: { thresholdDb: -6, ratio: 12, attack: 0.003, release: 0.25 },
  echo: { delay: 0.22, feedback: 0.25, lowpass: 2500 },
  voices: { max: 24, perClass: [Infinity, 8, 10, 8] as readonly number[], nearDist: 60, mergeWindow: 0.03, mergeDbStep: 2, mergeDbMax: 4,
            perKind: { explosion: 4, autoShot: 3, shield: 2 }, cullFade: 0.02 },
  variation: { pitch: 0.03, gainDb: 1.5, variants: 4 },
  bake: { sliceMs: 8, maxSeconds: 24, deadline: 3 },
  wind: { edgeDist: 6, edgeBand: [1100, 1600] as readonly number[], edgeQ: 8, heightFull: 25,
          gustEvery: [6, 14] as readonly number[], gustLen: [1.5, 3] as readonly number[], gustDb: 3 },
  scatter: { every: [8, 20] as readonly number[] },
  duck: { attack: { ambDb: -4, musicDb: -3, in: 1.5, out: 3 }, horn: { musicDb: -8, ambDb: -6, in: 0.15, out: 1 },
          impact: { musicDb: -4, in: 0.03, out: 0.6, dist: 25 }, panel: { fxDb: -10, in: 0.2, out: 0.3 } },
  pauseDb: -6,
  slowMusic: { lowpass: 1400, db: -3 },
  farExplosion: { soundSpeed: 340, maxDelay: 0.4 },
  footsteps: { stepLen: 1.4, landHardSpeed: 7 },
  jetpackLowFuel: 0.2,
  starvedClickRate: 3,
  previewInterval: 0.25,
  suspendAfterPause: 30,
  quietDisconnectDb: -60,
},
music: {
  bpm: 96, root: 'D', calmMode: 'dorian', stormMode: 'aeolian',
  motif: [0, 4, 3, 1, 2] as readonly number[],          // Tonstufen, legt der Klang-Verantwortliche endgültig fest
  maxVoices: 10, lookahead: 0.25,
  phrase: [45, 90] as readonly number[], silence: [25, 60] as readonly number[],
  stormBarsIn: 2, calmLeadRest: 8,
  victoryTime: 4, defeatBellHz: 110,
},
settings: {
  key: 'driftholm.settings', version: 1, legacyInvertKey: 'driftholm.opt.invertPitch', saveDelay: 0.5, maxBytes: 4096,
  defaults: { master: 80, fx: 100, music: 70, ambience: 90, bgAudio: false,
              sensMouse: 1, sensPad: 1, sensTouch: 1, turretAim: 100, invertMouse: false, invertTouch: false, invertPad: false, fovFoot: 62,
              touchScale: 100, touchOpacity: 85, leftHanded: false, stickZone: 45, touchVibrate: 'light',
              padDeadInner: 15, padCurve: 'standard', padVibrate: 60, padGlyphs: 'auto', swapSticks: false,
              gliderInvert: true, autoLevel: 'normal',
              quality: 'auto', shake: 100, reduceMotion: false, dimFlashes: false, hitStop: true, showFps: false },
  sens: { min: 0.25, max: 3, steps: 13 },
  rebindTimeout: 5,
  reservedCodes: ['Escape', 'Pad9', 'Pad16', 'MetaLeft', 'MetaRight', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'] as readonly string[],
  repeatDelay: 0.35, repeatRate: 0.08,
  rowHeight: 48, minTap: 44, narrowTabs: 700,
},
pad: { deadInner: 0.15, deadOuter: 0.95, curves: { linear: 1, standard: 1.6, fine: 2.2 }, turretFine: { below: 0.4, mul: 0.6 }, trigger: 0.3 },
feedback: {
  shake: { windowSec: 0.5, maxSum: 0.6, sustainAfter: 1, sustainMul: 0.5, slowMul: 0.5 },
  vibrate: { touchGap: 0.25, padGap: 0.1, strongMul: 1.6,
             patterns: { bomberKill: [30], heartHit: [50], buildingLost: [25, 40, 25], gliderBump: [20], built: [12] } },
  rumble: { bomberKill: [0.2, 0.6, 120], heartHit: [0.3, 0.8, 180], buildingLost: [0.2, 0.5, 150], gliderBump: [0.4, 0.2, 80], built: [0.15, 0, 60], shot: [0.08, 0, 30] },
  reduceMotion: { kickMul: 0.3, boostFov: 0, camRoll: 0, windLinesMul: 0.5 },
  dimFlash: 0.4,
  hitFlash: 0.06, particleBudget: 300, particleNearCull: 2,
},
graphics: {
  presets: { low: { scale: 0.6, shadow: 0, fx: 0.5 }, mid: { scale: 0.8, shadow: 1024, fx: 0.75 }, high: { scale: 1, shadow: 2048, fx: 1 } },
  autoStart: { touch: 'mid', webgpu: 'high', webgl: 'mid' },
  adapt: { lowFps: 50, lowFps30: 27, lowFor: 4, highFps: 58, highFor: 10, step: 0.1, minScale: 0.6 },
  fpsCapTouch: 60,
},
```

### 15.1 Stellschrauben beim Playtest (in dieser Reihenfolge)
1. `audio.buses.music` und `settings.defaults.music` – Musik zu präsent → −3 dB-Schritte.
2. `audio.duck.horn` – Horn geht unter → Musik tiefer ducken.
3. `audio.variation.pitch` – Varianten hörbar „verstimmt“ → 0,02.
4. `feedback.shake.maxSum` und `sustainMul` – Dauerfeuer zu unruhig/zu flach.
5. `pad.curves.standard`, `pad.turretFine` – Gamepad-Zielen zu träge/zu nervös.
6. `feedback.vibrate.patterns` – zu viel Brummen am Handy → `heartHit` zuerst lassen, Rest kürzen.

---

## 16. Messziele

| # | Ziel | Messung |
|---|---|---|
| Z1 | **Audio-CPU:** Bildrate mit Ton ≥ 97 % der Bildrate mit `audio.enabled = false` in der Kampfszene „Welle 4, 12 Gegner, Dauerfeuer, Zeitlupe an/aus“ | E2E-Leistungslauf Chrome Desktop mit CPU-Drossel 4×, Mittel über 20 s; Pixel 7 manuell (Debug `state().fps`) ≤ 2 FPS Unterschied |
| Z2 | Aktive Audio-Knoten im schlimmsten Fall ≤ 160, Effekt-Stimmen ≤ 24, Musikstimmen ≤ 10 | Debug `state().audio.nodes/voices/musicVoices` |
| Z3 | **Bäckerei:** fertig ≤ 3 s nach `start()`, kein Bild > 33 ms durch die Bäckerei, gebackene Länge ≤ 24 s | Debug `state().audio.bake`; Performance-Trace |
| Z4 | **Download:** keine Audiodateien; JS-Zuwachs (gzip) ≤ **40 KB für M6 gesamt** (Lead-Entscheidung Stufe 4, vorher 30 KB für Klang + Musik + Menü); CSS und HTML werden getrennt ausgewiesen | `vite build`, Vergleich mit main |
| Z5 | **Gesamt-FPS:** kein Rückgang > 3 % gegenüber main in den M5-Szenen (Fahrt, Kampf) bei Qualität „Hoch“ (Desktop) bzw. „Mittel“ (Touch) | E2E-Leistungslauf, 3 Läufe Median |
| Z6 | **Menü-Bedienbarkeit:** alle Steuerelemente ≥ 40 × 40 px (Ziel 44), keine Überlappung, nichts außerhalb des Bildes, aktiver Reiter sichtbar – bei 640 × 360, 844 × 390, 915 × 412 (Pixel 7 quer), 412 × 915 (Pixel 7 hoch), 1280 × 720 | Bounding-Box-Prüfung (Helfer aus `tests/e2e/layout-helpers.ts`) |
| Z7 | Menü öffnen ≤ 100 ms bis zum ersten Bild, Reiterwechsel ≤ 50 ms | Performance-Trace |
| Z8 | Jede Einstellung ist ohne Maus erreichbar und änderbar (nur Gamepad; nur Tastatur) | E2E mit `press` |
| Z9 | Lautstärke 0 % auf einem Bus ⇒ Bus-Gain < 0,001 nach 0,1 s; Musik 0 % ⇒ Horn bleibt hörbar (fx-Gain unverändert) | Debug `state().audio.buses` |
| Z10 | Kein Klang vor der ersten Geste; nach `visibilitychange hidden` ist `ctx.state = suspended` innerhalb 0,5 s | E2E |
| Z11 | Varianz: 20 aufeinanderfolgende Auslösungen eines häufigen Klangs (Schuss, Schritt) nutzen ≥ 4 verschiedene Varianten, nie dieselbe zweimal hintereinander | Unit (Auswahl-Logik, Seed) |

---

## 17. Debug-API (`window.__driftholm`, Ergänzungen)

| Aufruf | Rückgabe / Wirkung |
|---|---|
| `state().audio` | bisher `{ lowpass, drums, horn, voices, chimes }` **+** `{ ctxState, buses: { master, fx, ui, music, ambience } (aktueller Gain), duck: { music, ambience }, music: { state: 'drift' \| 'storm' \| 'silence' \| 'victory' \| 'defeat', voices, bar, mode }, nodes, voicesByClass: number[], bake: { done, seconds, ms }, lastSounds: [{ id, variant, cls, t }] (letzte 32) }` |
| `state().settings` | gesamter Einstellungs-Stand (wie gespeichert, nach Härtung) |
| `setSetting(path, value)` | z. B. `setSetting('audio.music', 0)`; wirkt wie im Menü, speichert |
| `resetSettings(tab?)` | Reiter oder alles |
| `settingsOpen(tab?)`, `settingsClose()`, `settingsRects()` | Menü wie Tippen; Bildschirm-Rechtecke aller Steuerelemente für Bounding-Box-Tests |
| `rebind(action, slot, code)` | wie Belegen inkl. Konfliktprüfung; Rückgabe `{ ok, conflict?: { action, context } }` |
| `padProfile(id)` | simuliert `gamepad.id` → Glyphen-Familie (Test ohne echtes Gerät) |
| `state().feedback` | `{ shakeSum, vibrateLog: [{ t, pattern }], rumbleLog: [...] }` (Aufrufe werden protokolliert, auch wenn das Gerät nichts kann) |
| `state().graphics` | `{ quality, scale, shadow, fx, fpsCap, adapted }` |
| `playSound(id, variant?)` | einzelnen Klang auslösen (Hörprobe, Tests) |

---

## 18. Abgleich mit dem Original

**Grundsatz (wie M4/M5):** Beschrieben werden nur allgemeine Mechaniken und Wirkungen. Keine Melodien, Klänge, Namen, Begriffe,
Menügestaltung oder Symbole des Vorbilds. Alle Begriffe hier (Klang-Bäckerei, Drift/Sturm, Heimkehr-Motiv, Kuppel, Lee/Kante/Höhe)
sind eigen. **Quellenlage:** wie `docs/ESSENCE.md` (Stand 19.12.2026), keine neuen Quellen; die Seiten waren nicht abrufbar.

| Thema | Vorbild | Driftholm übernimmt | Driftholm ändert – warum |
|---|---|---|---|
| Musik-Charakter | überwiegend ambient, untermalend **[gesichert]**; dramatisches Trommeln im heißen Kampf **[gesichert]**; Wechsel mit dem Spielverlauf, Technik (Layering oder Trackwechsel) **[unsicher]** | Ruhe-Teppich, der im Kampf in Trommeln umschlägt (als Prinzip) | eigene Harmonik und Instrumente (Holz, Kristall, Luft statt Tribal + Blech); nahtloser Wechsel auf einem Raster statt Trackwechsel |
| Abwechslung | spätere Kritik: viele Stücke, die sich stark ähneln; Audio „etwas eintönig“ **[gesichert, dass es Kritik gab]** | – | prozedurale Phrasen mit Seed, Stille-Fenster, Lead-Farbe je Region – Antwort auf die Eintönigkeit |
| Wind | einer von drei Wind-Loops je Insel, wird bald nicht mehr wahrgenommen **[einzelne Quelle]** | Wind als Stimmungsträger | prozedural in drei Schichten mit Böen, an Ort und Höhe gekoppelt |
| Waffenklang | Geschütze gut hörbar, Geratter klingt immer gleich **[gesichert]** | wuchtige, gut hörbare Geschütze | ≥ 4 Varianten + Zufall je Klang, Stimmen-Prioritäten |
| Sprachausgabe | deutsch gelobt, englisch kritisiert **[gesichert]** | – | in M6 bewusst keine Sprache (1.2) |
| UI-Klänge | in keiner Quelle beschrieben **[unbekannt]** | – | warm, hölzern, kurz (ESSENCE 6.2) |
| Optionen: Lautstärke, Grafik | **unbekannt** | – | vier Kanäle, Grafikstufen mit Auto |
| Tastenbelegung | „Steuerung ohne frei belegbare Tasten“ als Schwäche **[gesichert, ESSENCE 4]** | – | alles belegbar, Konflikterkennung, Gamepad und Touch gleichwertig (GDD 5) |
| Gamepad-Unterstützung | **unbekannt** | – | volle Unterstützung mit Glyphen und Rumble |
| Altersfreigabe | **unbekannt** (keine Quelle in ESSENCE) | – | eigene Einstufung aus dem eigenen Inhalt (14) |

---

## 19. Auswirkung auf bestehenden Code

| Datei | Änderung |
|---|---|
| `src/config/tuning.ts` | Kap. 15; Typen `SettingsV1`, `QualityLevel`, `PadFamily`, `SoundClass` |
| `src/audio/audio.ts` | Busse, Limiter, Echo, Prioritäten statt „älteste fällt“, Varianten, neue Klänge (3), Wind-Schichten, Ducking, Suspend |
| **neu** `src/audio/bake.ts` | Rezepte, Offline-Rendern in Häppchen, Variantenwahl (DOM-frei, Unit-testbar mit Fake-Kontext) |
| **neu** `src/audio/music.ts` | Sequenzer (Raster, Modi, Phrasen, Stille, Übergänge, Motive), Seed |
| **neu** `src/systems/settings.ts` | Format v1, Standardwerte, Härtung, Migration, Speichern mit Verzögerung (DOM-frei) |
| **neu** `src/ui/settingsMenu.ts`, `src/style.css` | Tafel, Reiter, Zeilen, Regler, Belegungsfelder, Layouts hoch/quer |
| `src/input/input.ts` | Aktionen `moveForward/Back/Left/Right`, `menuLeft/Right`, `tabPrev/Next`; Kontext-Tabelle; Konfliktprüfung; radiale Totzone, Kurven, Trigger-Schwelle, Sticks tauschen; Belegungen aus Einstellungen; Glyphen-Familie |
| `src/input/touch.ts` | Skalierung, Deckkraft, Spiegelung, Stick-Bereich aus Einstellungen |
| `src/camera/cameraRig.ts` | Wackel-Obergrenze, Faktor, Bewegungsreduktion |
| `src/world/combatView.ts` | Explosion in Schichten, Treffer-Aufblitzen, Schild an der Auftreffstelle, Bomben-Bodenkreis, Partikel-Budget × Effektdichte |
| `src/world/baseView.ts` | Bau-Staub, Fertig-Ring, Kuppel-Zerfall |
| `src/ui/hud.ts` | FPS-Anzeige, Tastenbeschriftungen aus der Belegung, Glyphen |
| `index.html` | Knopf „Einstellungen“, Inhaltshinweis; „Gleiter-Nicken“-Knopf entfällt |
| `src/main.ts` | Pause als Liste (Gamepad), Menüfluss, Grafikstufen, Auto-Anpassung, Vibration/Rumble-Aufrufe, neue Klang-Ereignisse, Debug-API 17 |

---

## 20. Abnahmekriterien

`?test&webgl`, Einstellungen vor jedem Test mit `resetSettings()` zurückgesetzt.

**Klang**
- K1 Alle ✗/◐-Zeilen aus Kap. 3 lösen ihren Klang aus (`state().audio.lastSounds` enthält die erwartete `id`).
- K2 Busse: Effekte 0 % ⇒ Schuss stumm, Wind hörbar; Musik 0 % ⇒ Horn hörbar; Ambiente 0 % ⇒ Wind-Gain < 0,001 (Z9).
- K3 Prioritäten: 40 Explosionen in 0,5 s ⇒ ≤ 4 gleichzeitig, Horn währenddessen nicht verdrängt, Stimmen ≤ 24.
- K4 Zeitlupe: `buses`-Filter Effekte 2200 Hz, Musik 1400 Hz, Takt der Musik unverändert (`music.bar` steigt mit 96 BPM in Echtzeit).
- K5 Vorwarnung ⇒ `music.state = 'storm'` am nächsten Taktanfang (≤ 2,5 s); Wellenende ⇒ `'drift'`/`'silence'` nach ≤ 12 s.
- K6 Horn ⇒ Musik-Duck ≤ −7 dB innerhalb 0,2 s; nach Hornende Rückkehr ≥ −1 dB innerhalb 1,5 s.
- K7 Z3, Z10, Z11 erfüllt.

**Einstellungen**
- E1 Menü aus Startbildschirm und Pause erreichbar mit Maus, Tastatur, Gamepad, Touch.
- E2 Z6 auf allen fünf Größen; Z8 für Gamepad-only und Tastatur-only.
- E3 Belegen: `interact` auf `KeyF` ⇒ Konflikt mit `viewStoreToggle`? Nein (andere Kontexte) ⇒ ok; `interact` auf `Space`
  ⇒ Konflikt mit `jump` (Zu Fuß) ⇒ Tauschen ⇒ `jump` = `KeyE`. Danach spielt sich das so (E2E Sprung mit E).
- E4 Gesperrte Codes lassen sich nicht belegen; `Escape` bricht ab.
- E5 Speichern: Neuladen behält alle Werte; „Spiel neu“ (`?fresh`) lässt Einstellungen unverändert; alter Schlüssel
  `driftholm.opt.invertPitch = '0'` ⇒ Gleiter „Direkt“, alter Schlüssel gelöscht.
- E6 Härtung: 20 manipulierte Stände (falsche Typen, riesige Zahlen, unbekannte Aktionen, doppelte Codes, `v: 99`) ⇒ kein
  Absturz, Werte geklemmt, Konflikte aufgelöst.
- E7 Touch: Knopfgröße 130 % ⇒ keine Überlappung bei 640 × 360; Linkshänder ⇒ Stick rechts, Knöpfe gespiegelt, Kontextknopf
  oben links, Pause oben rechts; Deckkraft 40 % sichtbar.
- E8 Empfindlichkeit Maus 2,0 ⇒ `look.x` doppelt so groß wie bei 1,0 für dasselbe Delta (Unit); Gamepad und Touch getrennt.
- E9 Gleiter-Standard ist „Flugzeug“ (invertiert) bei leerem Speicher.
- E10 Grafik: „Niedrig“ ⇒ Pixelverhältnis 0,6 × Obergrenze, Schatten aus; Auto auf Touch = Mittel; Auto-Anpassung senkt bei
  simulierter Last (Debug) in ≤ 5 s um 10 %, hebt im Kampf nicht an.
- E11 FPS-Anzeige An ⇒ Element sichtbar, nicht überlappend mit Zeitschalter/Weiche (Touch).
- E12 `prefers-reduced-motion: reduce` (Playwright `reducedMotion`) ⇒ Wackeln 0, Bewegung reduzieren An bei leerem Speicher.

**Rückmeldung, Gamepad, Hinweis**
- R1 Wackeln: 10 nahe Explosionen in 0,5 s ⇒ `shakeSum` ≤ 0,6; Wackeln 0 % ⇒ Kamera-Offset 0.
- R2 Vibration: Bomber-Abschuss ⇒ `vibrateLog` enthält `bomberKill`; zwei Ereignisse in 0,1 s ⇒ nur eines; Aus ⇒ nichts.
- R3 Radiale Totzone: Stick (0,1; 0,1) ⇒ 0; (0,96; 0) ⇒ 1; Diagonale (0,7; 0,7) ⇒ Länge ≥ 0,99 (Unit).
- R4 Glyphen: `padProfile('054c-0ce6-…DualSense')` ⇒ PlayStation-Stil in Kontextanzeige; unbekannt ⇒ Neutral.
- R5 Trigger 0,25 ⇒ kein Schuss, 0,35 ⇒ Schuss.
- R6 Inhaltshinweis auf dem Startbildschirm sichtbar (alle Größen, keine Überlappung) und vollständig im Info-Reiter.
- R7 Explosion mit „Blitze dämpfen“ ⇒ Blitz-Deckkraft ≤ 0,4.

**Download (Lead-Entscheidung zu Stufe 4)**
- Z4 gilt für M6 gesamt: JS-Zuwachs gegenüber main ≤ 40 KB gzip; CSS und HTML werden getrennt ausgewiesen und zählen nicht
  in die 40 KB. Für Stufe 4 bleiben damit ≈ 10 KB.

---

## 21. Testplan

### 21.1 Unit (`tests/unit/`)
- `settings.test.ts`: Standardwerte, Migration alter Schlüssel, Härtung (E6), Abweichungs-Speicherung der Belegung, Größe ≤ 4 KB.
- `rebind.test.ts`: Kontext-Tabelle, Konfliktfälle (E3), Tauschen, gesperrte Codes, Auflösung beim Laden.
- `padCurve.test.ts`: radiale Totzone, Kurven, Turm-Feinzone, Trigger (R3, R5).
- `audioMix.test.ts`: Prioritäten mit Fake-Kontext (K3), Varianten-Auswahl (Z11), Ducking-Zielwerte, Zeitlupen-Ziele (K4).
- `music.test.ts`: Sequenzer deterministisch je Seed, Übergang am Taktanfang, Stille-Fenster, ≤ 10 Stimmen.
- `feedback.test.ts`: Wackel-Fenster (R1), Vibrations-Abstand (R2).

### 21.2 E2E (`tests/e2e/m6.spec.ts`, `tests/e2e/m6-touch.spec.ts`)
| # | Ablauf | Kriterien |
|---|---|---|
| T1 | Start ohne Geste ⇒ kein Ton; Klick ⇒ `running`; Bäckerei fertig; Tab verstecken ⇒ `suspended` | Z3, Z10 |
| T2 | Lautstärken über Menü (Tastatur) ändern, Probe-Klang, Neuladen | K2, E5 |
| T3 | Welle per Debug: Vorwarnung → Sturm → Wellenende; Horn-Duck; Zeitlupe | K4–K6 |
| T4 | Klang-Ereignisse aus Kap. 3 der Reihe nach erzwingen (Debug), `lastSounds` prüfen | K1 |
| T5 | Belegen mit Tastatur und mit Gamepad (`press('Pad…')`), Konflikt, Tauschen, Spielen mit neuer Belegung | E3, E4, Z8 |
| T6 | Grafikstufen, Auto, simulierte Last | E10 |
| T7 | Leistungslauf Kampf mit/ohne Ton (nur lokal, wie die langen Simulationen) | Z1, Z2, Z5 |
| **Touch** | | |
| TT1 | 640 × 360, 844 × 390, 915 × 412, 412 × 915: Menü öffnen über Pause-Knopf, alle Reiter, Bounding-Box | Z6, E2 |
| TT2 | Knopfgröße 130 %, Linkshänder, Deckkraft; Spielen (Stick, Sprung, Kontextknopf) | E7 |
| TT3 | Startbildschirm mit Inhaltshinweis, Screenshots `m6-*` für den Playtest | R6 |

### 21.3 Playtest Product Owner (Pixel 7, Kopfhörer **und** Lautsprecher)
Hörprobe Ruhe 3 min (Wind, Streuklänge, Musik mit Stille), eine Welle, eine Fahrt; Menü quer und hoch; Linkshänder einmal
ausprobieren; Vibration Leicht/Stark; Gamepad am Desktop mit Glyphen.

---

## 22. Risiken

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Prozedurale Musik klingt „billig“ oder nervt | Spieler stellen Musik ab | Stille-Fenster, Musik-Grundpegel unter Effekten, Playtest früh in Stufe 3; Rückfall: nur Ambiente + Trommel (heutiger Stand) |
| Bäckerei ruckelt auf schwachen Handys | Hänger in den ersten Sekunden | Häppchen ≤ 8 ms, Live-Rückfall bis fertig, Messung Z3 |
| Umbau `Input.poll` (WASD als Aktionen) bricht M1–M5-Tests | Regressionen | Stufe 2 beginnt mit unveränderten Standardbelegungen; alle bestehenden E2E-Läufe müssen ohne Änderung grün sein |
| Doppelbelegungen werden fälschlich als Konflikt gemeldet | verwirrendes Menü | Kontext-Tabelle 11.1 ist Daten; Unit-Test prüft, dass `DEFAULT_KEYS` konfliktfrei ist |
| Menü bei 640 × 360 zu eng | Fehltipps | zweispaltige Zeilen, Fußleiste fest, Bounding-Box-Tests auf fünf Größen |
| Schattenkarte zur Laufzeit wechseln ist im WebGPU-Renderer heikel | Absturz/Speicherleck | Wechsel nur beim Schließen des Menüs, alte Karte entsorgen; Rückfall: Hinweis „wirkt nach Neustart“ |
| Vibration nervt | schlechtes Spielgefühl am Handy | Standard „Leicht“, wenige Ereignisse, Abstand 0,25 s, offene Frage 4 |
| Gamepad-IDs uneinheitlich je Browser | falsche Glyphen | Neutral als sicherer Rückfall, manuelle Wahl im Menü |

---

## 23. Umsetzungsstufen (für einen Entwickler-Agenten, 4 Runden)

**Stufe 1 – Gerüst: Einstellungen, Busse, Grafik, Hinweis**
- `settings.ts` (Format v1, Härtung, Migration), Menü-Tafel mit Reitern Klang, Kamera (nur Empfindlichkeit/Invertierung/FOV),
  Grafik, Komfort, Info; Pause als Gamepad-Liste; Knopf „Gleiter-Nicken“ → Menü.
- Audio-Busse, Limiter, Lautstärken, Umhängen von Wind/Trommel/Summen, Suspend im Hintergrund.
- Grafikstufen, Auto, Bildratenbegrenzung, FPS-Anzeige, Wackel-Faktor/Obergrenze, Bewegung reduzieren, Blitze dämpfen.
- Inhaltshinweis (Startbildschirm + Info). Debug `settings*`, `state().audio.buses`, `state().graphics`.
- Tests: `settings.test.ts`, T1, T2, T6, TT1, TT3; E1, E2 (ohne Belegung), E5, E6, E9–E12, K2, R1, R6, R7.

**Stufe 2 – Steuerung: Belegung, Touch, Gamepad**
- Aktionen `move*`, `menuLeft/Right`, `tabPrev/Next`; `poll()`-Umbau; Kontext-Tabelle, Konflikte, Belegen, gesperrte Codes;
  Beschriftungen aus der Belegung.
- Touch: Größe, Deckkraft, Linkshänder, Stick-Bereich, Vorschau.
- Gamepad: radiale Totzone, Kurven, Turm-Feinzone, Trigger, Sticks tauschen, Glyphen, Rumble; Touch-Vibration.
- Tests: `rebind`, `padCurve`, `feedback`; T5, TT2; E3, E4, E7, E8, R2–R5.

**Stufe 3 – Klangidentität**
- `bake.ts` (Rezepte, Häppchen), Varianten, Prioritätsklassen, Zusammenfassen; fehlende Klänge aus Kap. 3; Wind-Schichten,
  Böen, Streuklänge; Echo.
- `music.ts`: Drift/Sturm, Übergänge, Stille, Motive, Sieg/Niederlage, Herzschlag; Ducking; Zeitlupe für Musik.
- Tests: `audioMix`, `music`; T3, T4, T7; K1, K3–K7, Z1–Z3, Z11.

**Stufe 4 – Effekte-Feinschliff und Auto-Anpassung**
- Treffer-Aufblitzen, Explosion in Schichten, Schild an der Auftreffstelle, Kuppel-Zerfall, Bau-Staub/Ring, Bomben-Bodenkreis,
  Partikel-Budget × Effektdichte, Nah-Ausblenden.
- Auto-Auflösung (Anpassung), Leistungsläufe Z1/Z5 auf Desktop und Pixel 7, Screenshots für den Playtest.
- Tests: Ergänzungen in `m6.spec.ts`; Z5, R7 erneut.

Jede Stufe endet mit grünem `npm run typecheck`, `npm test`, `npm run test:e2e` und einem spielbaren Stand.

---

## 24. Offene Fragen an den Product Owner (Standard ist entschieden)

1. **Musik-Lautstärke ab Werk 70 %** – oder leiser, damit Wind die Hauptrolle hat? Standard: 70 % bei Grundpegel 0,45.
2. **Stille-Fenster** (25–60 s nur Wind zwischen Musikphrasen) – willkommen oder „ist der Ton kaputt“? Standard: an.
3. **Später echte Instrumente als kleine Dateien** (≤ 600 KB, eigene Aufnahme) für Heimkehr-Motiv und Titel? Standard: nein in M6,
   der Aufbau lässt es zu.
4. **Vibration am Handy ab Werk** „Leicht“ – oder aus? Standard: Leicht (Android), wenige Ereignisse.
5. **Bildrate am Handy auf 60 begrenzen** (spart Akku bei 90/120-Hz-Displays) – oder frei? Standard: 60.
6. **Wortwahl „Räuber“** – beibehalten (Fantasy-typisch, deutet Personen nur an) oder zu „Raubmaschinen/Schwarm“ schärfen, um
   USK 6 abzusichern? Standard: beibehalten, Darstellung bleibt menschenleer; Entermannschaft später als mechanische Wesen.
7. **Altersfreigabe-Weg:** Nutzt der Katalog IARC (dann Fragebogen) oder eine eigene Prüfung? Standard: Hinweis „Altersempfehlung
   ab 6“ bis zur Klärung.
8. **Gamepad-Glyphen PlayStation-Stil mit Formsymbolen** – in Ordnung, oder nur Neutral + Xbox-Buchstaben? Standard: Auto mit allen
   drei Familien, eigene schlichte Zeichen.
9. **Kamerawackeln** auch ohne Bewegungsreduktion um 30 % leiser als heute (Dauerfeuer)? Standard: nur Obergrenze + Dauerfeuer-
   Abschwächung, Grundwerte unverändert.

---

## 25. Umsetzungsnachweis Stufe 1 (Gerüst)

**Entscheidungen des Leads:** alle offenen Fragen (24) mit dem Standard angenommen; zu Frage 8 ergänzt: Glyphen nur als eigene
schlichte Zeichen, keine markenrechtlich geschützten Formsymbole nachbilden (betrifft Stufe 2).

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| Einstellungs-Speicher v1 (11.2): Standardwerte je Gerät, Härtung, Migration `driftholm.opt.invertPitch`, Speichern 0,5 s nach der letzten Änderung, `v` > 1 nur lesen, ≤ 4 KB | `src/systems/settings.ts` (DOM-frei) | ✓ |
| Menü-Tafel mit Reitern Klang · Steuerung · Kamera · Grafik · Komfort · Info, Fußleiste „Zurück“/„Reiter zurücksetzen“ mit Rückfrage, Regler „− Wert +“ und Ziehen über die Zeile, Fokusrahmen 3 px Messing, Wiederholung 0,35 s/0,08 s | `src/ui/settingsMenu.ts`, `src/ui/texts.ts`, `src/style.css` | ✓ |
| Pause als Liste „Weiter“/„Einstellungen“ (Tastatur ↑↓ Enter, Gamepad Steuerkreuz/A, Start setzt fort), Knopf „Gleiter-Nicken“ → Steuerung | `index.html`, `src/main.ts` | ✓ |
| Neue Aktionen `menuLeft/Right`, `tabPrev/Next` (Umschalt+Tab als virtueller Code `ShiftTab`); Empfindlichkeit je Gerät, Y-Umkehr je Gerät, Zielen im Turm, Sichtfeld zu Fuß | `src/input/input.ts`, `src/camera/cameraRig.ts` | ✓ |
| Busse Gesamt/Effekte(+UI)/Musik/Ambiente, Limiter, Regler `(p/100)²` mit 0,05-s-Rampe, Probe-Klang je Bus (≤ 1/0,25 s); Wind, Summen, Knarzen → Ambiente; Trommel → Musik; Horn → Effekte (nach dem Zeitlupen-Filter, wie bisher ungefiltert); Suspend im Hintergrund, „Ton im Hintergrund“, Wiederaufnahme nach Geste | `src/audio/audio.ts` | ✓ |
| Grafikstufen Niedrig/Mittel/Hoch/Eigene + Auto nach Gerät, Schatten beim Schließen des Menüs, Bildratenbegrenzung (Touch 60), Auto-Anpassung der Auflösung | `src/systems/graphics.ts`, `src/main.ts` | ✓ |
| Kamerawackeln: Faktor, Obergrenze 0,6 je 0,5 s, Dauerfeuer × 0,5 nach 1 s, Zeitlupe × 0,5; Bewegung reduzieren (Wackeln 0, Kick 30 %, Boost-FOV 0, Rollen 0, Windlinien ½); Blitze dämpfen; Treffer-Stopp schaltbar; FPS-Anzeige | `src/systems/feedback.ts`, `src/main.ts`, Views | ✓ |
| Inhaltshinweis Startbildschirm (kurz) und Info-Reiter (ausführlich), Version/Commit | `index.html`, `src/ui/texts.ts`, `vite.config.ts` | ✓ |
| Debug: `state().settings/settingsMenu/graphics/feedback`, `state().audio.{ctxState,buses,targets}`, `setSetting`, `resetSettings`, `settingsOpen/Close/Rects/FocusRow`, `addShake`, `flashTest`, `simulateFps`, `graphicsAdapt`, `audioStart` | `src/main.ts` | ✓ |

**Tests:** Unit `tests/unit/settings.test.ts` (Standardwerte, Migration, Speichern, 20 manipulierte Stände E6, Wackel-Fenster R1,
Auto-Anpassung E10). E2E `tests/e2e/m6.spec.ts` (E1, E2/Z8 nur Tastatur und nur Gamepad, E5, E9–E12, K2, R1, R6, R7, T1, T2, T6,
Z6 bei 1280 × 720) und `tests/e2e/m6-touch.spec.ts` (TT1/TT3, Z6, R6, E11 bei 640 × 360, 844 × 390, Pixel 7 quer 863 × 360,
915 × 412, Pixel 7 hoch 412 × 839, 412 × 915). Screenshots `tests/e2e/screenshots/m6-*`.

**Abweichungen (begründet)**
1. **Empfindlichkeit:** 13 feste, annähernd logarithmische Stufen (`settings.sensSteps`, Verhältnis 1,17–1,43) statt exakt
   geometrischer Teilung – nur so liegen der Standard 1,0 und der Prüfwert 2,0 (E8) genau auf dem Raster.
2. **Belegungen** (`controls.keys/pad`) sind im Format v1 enthalten und werden gehärtet (unbekannte Aktionen, gesperrte/ungültige
   Codes, höchstens zwei Felder, nur Abweichungen), aber erst in Stufe 2 angewendet und belegbar. Doppelte Codes werden beim
   Laden vorerst kontextunabhängig aufgelöst (spätere Belegung gewinnt); die kontextgenaue Prüfung (11.1) kommt mit Stufe 2.
   Der Reiter **Steuerung** enthält in Stufe 1 nur den Gleiter (Nicken, Auto-Ausrichten).
3. **Effektdichte** ist Teil der Stufen und des Formats, die Menüzeile erscheint erst mit dem Partikel-Budget (Stufe 4) – eine
   Zeile ohne Wirkung wäre im Playtest irreführend.
4. **Auto-Anpassung der Auflösung** ist schon in Stufe 1 enthalten (E10 steht im Testplan der Stufe 1). Im Testmodus (`?test`)
   ist sie aus, weil SwiftShader dauerhaft unter 50 FPS liegt; Debug `graphicsAdapt(true)` + `simulateFps(n)`. Die ruhige
   Zeit für das Hochstufen zählt erst nach dem Kampf (nicht im Kampf angesammelt).
5. **Pegel:** Mit den Standardreglern (Gesamt 80 %, Musik 70 % bei Grundpegel 0,45) ist alles um ≈ 4 dB leiser als in M5, die
   Kampftrommel (jetzt Musik) um ≈ 13 dB – so wie 7.1 es vorsieht. Feinabstimmung des Trommelpegels gehört zur Musik (Stufe 3);
   Stellschraube 15.1 Nr. 1.
6. **Blitze dämpfen** wirkt in Stufe 1 auf die vorhandenen Aufhellungen (Herzstein-Treffer, Kuppel ≤ 40 %); den Explosions-Blitz
   gibt es erst in Stufe 4. Ein Vollbild-Blitz existiert nicht.
7. **Pause:** „Bestätigen“ (Enter, Leertaste, E, A) wählt den markierten Eintrag; bisher setzten nur P/Start/A fort. Ducking in
   der Pause (7.3, −6 dB) und „Suspend nach 30 s Pause“ (8.2) folgen mit dem Mischpult in Stufe 3.
8. **Bestehender Test angepasst:** `m31.spec.ts` E21 bediente den entfernten Knopf `#opt-invert`; er nutzt jetzt den Schalter im
   Menü (Ablauf und Erwartungen sonst gleich). Der Hinweistext „umstellbar im Pausemenü“ bleibt (Pause → Einstellungen).
9. **FPS-Anzeige** sitzt unter dem Trefferzähler (oben rechts) – dort überlappt sie weder Zeitschalter noch Fahrthebel.

**Messwerte (lokal, Chromium/SwiftShader, `?test&webgl`)**
| Ziel | Messung |
|---|---|
| Z4 Download | Bundle gzip 2 044,1 → 2 055,0 KB (**+10,9 KB** für Stufe 1; Budget M6 gesamt ≤ 30 KB), keine Audiodateien |
| Z6 Bedienmaße | kleinstes Steuerelement **44 px** bei 640 × 360, 844 × 390, 863 × 360, 915 × 412, 412 × 839, 412 × 915, 1280 × 720; keine Überlappung, aktiver Reiter sichtbar |
| Z8 ohne Maus | 24 Zeilen in 6 Reitern nur mit Tastatur und nur mit Gamepad geändert (+ Fußleiste/Rückfrage) |
| Z9/K2 | Musik 0 % ⇒ Musik-Bus 0 nach Rampe, Effekte-Bus unverändert 1,0; Effekte 0 % und Ambiente 0 % ⇒ < 0,001 |
| Z10 | kein AudioContext vor der Geste; `hidden` ⇒ `suspended` nach ≈ 7 ms |
| E10 | Auto-Anpassung bei 20 FPS: −10 % nach 250 Bildern (4,2 s); 12 s Kampf bei 60 FPS ⇒ kein Hochstufen |
| R1 | 10 Stöße à 0,35 in 0,5 s ⇒ `shakeSum` = 0,60; Wackeln 0 % ⇒ Stärke 0 |
| R7 | Blitze dämpfen ⇒ Herzstein 0,40, Kuppel 0,37 (ohne: 1,0) |
| Balance | `npm run balance` gegen ca00014: Ausgabe zeilenweise identisch (bit-identisch) |

### 25.2 Umsetzungsnachweis Stufe 2 (Steuerung)

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| Bewegung als Aktionen `moveForward/Back/Left/Right` (WASD/Pfeile; Gleiter: Schub und Rollen, LB/RB als Zugabe von Links/Rechts) | `src/input/actions.ts`, `src/input/input.ts` | ✓ |
| Kontext-Tabelle, feste Aktionen, kontextgenaue Konflikterkennung, Tauschen, gesperrte Codes, Auflösung beim Laden (spätere Belegung gewinnt, die andere fällt auf ihren Standard bzw. ein leeres Feld zurück), wirksame Belegung inkl. Zugaben (Rad, Pad4/5) | `src/input/bindings.ts` (DOM-frei) | ✓ |
| Reiter **Steuerung**: Bereiche Tastatur & Maus (2 Felder), Gamepad (1 Feld) mit Sticks tauschen, Y-Umkehr, Totzone, Blick-Kurve, Vibration, Tasten-Zeichen; Touch mit Knopfgröße, Deckkraft, Linkshänder, Stick-Bereich, Vibration (nur wenn möglich), „Layout ansehen“; Gleiter. Bereiche je Gerät (Tastatur ab erster Taste, Gamepad ab erstem Signal) | `src/ui/settingsMenu.ts`, `src/ui/texts.ts`, `src/style.css` | ✓ |
| Belegen: Feld wählen (Klick/Bestätigen, ← → wechselt das Feld) → „Taste …“; Esc bzw. B bricht ab, 5 s ohne Eingabe ⇒ Abbruch; gesperrte Codes ⇒ kurzer Hinweis in der Zeile; Maustasten und Rad über die Tafel; Konflikt ⇒ „Leertaste ist schon „Springen / Jetpack“ (Zu Fuß). Tauschen?“ mit Tauschen/Abbrechen, bei festen Aktionen nur OK | `src/ui/settingsMenu.ts` | ✓ |
| Gamepad: radiale Totzone (5–30 %, außen 0,95), Kurven Linear/Standard/Fein nur für den Blick, stetige Turm-Feinzone, Trigger-Schwelle 0,3, Sticks tauschen, Rumble (`dual-rumble`) je Ereignis, Hinweis bei `mapping ≠ 'standard'` einmal je Gerät | `src/input/padMath.ts`, `src/input/input.ts`, `src/main.ts` | ✓ |
| Glyphen: Familie aus `gamepad.id` (Xbox / PlayStation / Nintendo / Neutral), Auswahl im Menü schlägt die Erkennung. Xbox-Stil: Buchstaben; sonst eigene Positions-Punkte (Süd/Ost/West/Nord) und Schulter-Namen L1/R1 bzw. L/R/ZL/ZR – keine Herstellersymbole. Tastaturnamen deutsch, Tastatur-Lage über `navigator.keyboard.getLayoutMap` wo vorhanden | `src/input/glyphs.ts`, `src/ui/keyLabels.ts` | ✓ |
| Alle Tasten-Hinweise (zu Fuß, Turm, Gleiter, Bauansicht, Menü, Vorrang/Zeitlupe, Fahrthebel, Gürtelziffern, Tafel) aus der Belegung; zwischengespeichert, neu nur bei Änderung von Belegung/Zeichen/Gerät | `src/ui/keyLabels.ts`, `src/ui/hud.ts`, `src/main.ts` | ✓ |
| Touch: Knopfgröße 70–130 % (`--tz`, Randabstände fest; bei knapper Höhe rücken „Nächster“/„Bremse“ neben „Zielen“), Deckkraft (`--top`), Linkshänder-Spiegelung (Stick rechts, Knöpfe, Pause, Zeitschalter, Vorrang, Fahrthebel, Energie, Treffer gespiegelt), Vorschau über der Szene (Tippen schließt) | `src/input/touch.ts`, `src/style.css` | ✓ |
| Vibration am Handy: nur Touch-Gerät mit `navigator.vibrate`, sichtbar, nicht im fremden iframe (praktisch Android); Standard „Leicht“, „Stark“ × 1,6, Aus; Abstand ≥ 0,25 s (Gamepad 0,1 s); nie in Pause/Tafeln; Schüsse nur als Rumble | `src/systems/feedback.ts` (`Haptics`, DOM-frei) | ✓ |
| Hochformat (Pixel 7): Energie rechtsbündig neben dem Herz-Medaillon, Trefferzähler unter dem Zeitschalter links, Gürtel bei 112 px ⇒ keine Überlappung Medaillon/Treffer/Zeitschalter/Vorrang/Gürtel | `src/style.css`, `src/ui/hud.ts` | ✓ |
| Debug: `rebind(action, slot, code, swap?)`, `padProfile(id)`, `hapticTest(ev)`, `touchRects()`, `touchPreview(on)`, `bindGroups()`, `state().controls` (wirksame Tasten, Familie, Pad-Optionen, Hinweise, Touch-Layout), `state().haptics` (`vibrateLog`, `rumbleLog`) | `src/main.ts` | ✓ |

**Tests:** Unit `rebind.test.ts` (Kontexte, Standard konfliktfrei, E3, E4, Tauschen, Zugaben, Laden, Glyphen R4),
`padCurve.test.ts` (R3, Kurven, Feinzone, R5-Schwelle), `feedback.test.ts` (R2 Abstand, Stark/Aus, Rumble, Ringpuffer).
E2E `m6-controls.spec.ts` (T5/E3/E4/Z8 Tastatur und Gamepad, Spielen mit neuer Belegung, Neuladen, Zurücksetzen, R2 Rumble,
R3, R4, R5, Hinweis bei Nicht-Standard-Pad, Z6 640 × 360/1280 × 720) und `m6-touch-controls.spec.ts` (TT2/E7 130 % ohne
Überlappung zu Fuß/Turm/Gleiter bei 640 × 360, 844 × 390, 863 × 360, 412 × 839; Linkshänder; Deckkraft 40 %; Vorschau; R2 Touch;
Hochformat-HUD rechts- und linkshändig).

**Abweichungen (begründet)**
1. **Kontext-Tabelle (11.1):** Gürtel 1–8/zurück/weiter nur „Zu Fuß“ (im Turm/Gleiter ohne Wirkung); `interact` auch im
   Gleiter (Abspringen); Feuer/Zielen in Zu Fuß, Turm und Gleiter; Bestätigen/Zurück in Bauansicht und Menü (fest). So ist die
   Standardbelegung konfliktfrei und E3 verhält sich wie beschrieben.
2. **Zugaben:** Codes über die Felder hinaus (Rad ↑/↓ für Sockel, Pad4/Pad5 für Turmwechsel und Gleiter-Rollen, Num-Ziffern) bleiben
   als „+…“ in der Zeile sichtbar und wirken, bis eine Partner-Aktion denselben Code in ein Feld legt.
3. **Gespeicherte Belegung gleich dem Standard** wird nicht gespeichert – der bestehende Unit-Fall „Gamepad doppelt“ erwartet
   deshalb `pad = {}` statt `{interact: 'Pad3'}`.
4. **Z8:** In `m6.spec.ts` werden Belegungszeilen beim Durchlauf nur angesteuert (Belegen prüft T5); mit Gamepad zeigt „Steuerung“
   6 Zeilen mehr (Gamepad-Optionen), die Erwartung ist `nPad = nKey + 6`.
5. **Glyphen ohne erkannte ID** (nur simulierte `Pad…`-Codes) zeigen A/B/X/Y wie M1–M5. Nachgebildete Test-Pads (`QA-Testpad`)
   werden als „Neutral“ erkannt (Positions-Punkte, LB/RB).
6. **Tab** ist nicht gesperrt, aber fest in Menüs; zu Fuß belegbar. Gamepad-Codes sind auf die 17 Standard-Knöpfe begrenzt.
7. **Musik ab Werk 70 %** ist bereits so (`tuning.ts`, Unit); die 65 % in `m6-touch.spec.ts` sind der Wert nach +/−/− (kein Fehler).

**Messwerte (lokal, Chromium/SwiftShader, `?test&webgl`)**
| Ziel | Messung |
|---|---|
| Z4 Download | Bundle (gzip -9, JS/CSS/HTML/WASM) 1 995,4 → 2 005,4 KB: **+10,0 KB** für Stufe 2 (M6 bisher ≈ +21 KB, Budget ≤ 30 KB) |
| Z6 | kleinstes Steuerelement im Reiter Steuerung **44 px** bei 640 × 360 und 1280 × 720 (Belegungsfelder 96 × 44 bzw. 76 × 44) |
| E3 | Sprung mit E nach dem Tauschen: 1,67 m (A5: 1,6 ± 0,15) |
| R2 | Rumble je bemanntem Schuss, Abstand ≥ 0,1 s; Touch „Leicht“ Herzstein-Treffer `[50]` ms, zweites Ereignis in 0,1 s entfällt |
| R5 | RT 0,25 ⇒ 0 Schüsse, 0,35 ⇒ 5 Schüsse in 0,5 s |
| TT2/E7 | 130 %: keine Überlappung/alles im Bild bei 640 × 360, 844 × 390, 863 × 360, 412 × 839 (zu Fuß, Turm, Gleiter); Linkshänder-Stick rechts bewegt (5,2 m) |
| Hochformat | Pixel 7 412 × 839: Medaillon 354..394 × 8..48, Energie 206..348 × 8..30, Treffer 14..71 × 116..133, Zeitschalter 66..202 × 12..60, Vorrang 66..198 × 64..104, Gürtel 115..298 × 112..160 – keine Überlappung (linkshändig gespiegelt ebenso) |
| Prüfläufe | `npm run typecheck` sauber; Unit 30 Dateien / 417 Tests grün; E2E 258/258 grün (36,4 min); `npm run balance` gegen ca00014 inhaltlich identisch (nur Reihenfolge der Ausgabeblöcke verschieden) |

### 25.3 Umsetzungsnachweis Stufe 3 (Klangidentität)

**Entscheidungen des Leads:** offene Fragen mit dem Standard (Musik 70 %, Stille-Fenster 25–60 s an, keine Audiodateien in M6).
„Taktwechsel“ heißt hier: jeder Zustandswechsel der Musik (Drift ↔ Sturm, Sieg, Motiv-Einwurf) geschieht am nächsten
Taktanfang; das Tempo bleibt immer 96 BPM.

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| Klang-Bäckerei (5.2): 26 Rezepte mit 1–5 Varianten in einem `OfflineAudioContext` je Rezept, Häppchen-Budget 4 ms Hauptthread (halbe `sliceMs`) über `requestIdleCallback` (Ersatz `setTimeout`), Start erst bei `running`, Rauschpuffer mit Seed, 10-ms-Ausblendung je Variante, gebacken 23,85 s ≤ 24 s; bis zum Backen spielt dasselbe Rezept live | `src/audio/bake.ts` (DOM-frei) | ✓ |
| Eigene Materialfamilien (4.3): Holz (Modal 1 : 2,4 : 3,9 + Anschlag), Kristall (1 : 2,32 : 3,71 : 5,1, ±2 Hz Schwebung), Glut (Poisson-Knistern), Messing (Bandpass-Klick + Feder), Leinwand/Wind (gefiltertes Rauschen), Gegner kalt (Schwebung ohne warmen Körper) | `src/audio/bake.ts` | ✓ |
| Alle ✗/◐-Zeilen aus Kap. 3: Schritte Gras/Holz/Fels (je 4 Varianten, an die Laufphase gekoppelt), Sprung, Landung weich/hart, Jetpack (Blasebalg-Puls, Zünden/Aus, < 20 % Warnung, Stottern), Absturz-Fallwind, Wiedereinstieg, Speicher leer/Flaute, Turm ohne Energie (≤ 3/s), Kuppel fällt, 5 Schuss-Varianten mit Echo, eigener Automatik-Schuss, Überhitzung/bereit, Einsteigen/Aussteigen/Wechsel, Baubeginn, Glocke/Hammer je 4 Varianten, Explosion nah/fern (340 m/s, ≤ 0,4 s, dumpfer), Plünderung, Sieg, Niederlage, „Kniff gelernt“, Heimkehr-Motiv, Gegner je Typ 2 Schleifen + Schwarm-Teppich | `src/audio/audio.ts`, `src/main.ts` | ✓ |
| Stimmen und Prioritäten (5.3): fester Pool (32 Plätze, Gain + Panner dauerhaft), Klassen 0–3 mit Limits 8/10/8, gesamt 24, je Art (Explosion 4, Metallklang 1, Automatik 3, Schild 2), verdrängt wird die leiseste Stimme der niedrigsten Klasse (20 ms Ausblendung), Klasse 0 nie; gleiche Art in 30 ms ⇒ +2 dB (≤ +4 dB) | `src/audio/mix.ts` (DOM-frei), `audio.ts` | ✓ |
| Varianten (Z11): nie zweimal dieselbe hintereinander, zusätzlich ±3 % Tonhöhe und ±1,5 dB | `mix.ts` `pickVariant`, `audio.ts` | ✓ |
| Wind in drei Schichten (6.4): Lee (Bandpass 420 Hz + LFO), Kante (Bandpass 1,1–1,6 kHz, Q 8, wandernd, < 6 m vom Rand), Höhe (Hochpass 1,8 kHz, 0–25 m über dem Boden, Fallgeschwindigkeit, Fahrtwind); Böen alle 6–14 s (+3 dB, heller, bei steigendem `wind(t)` sofort); Streuklänge Taue/Segel/Vogelruf/Windspiel alle 8–20 s, nie zweimal derselbe, im Kampf und in der Pause aus | `audio.ts`, `main.ts` | ✓ |
| Musik-Sequenzer (6.2–6.5): Achtel-Raster 96 BPM, D-Dorisch/D-Äolisch, Zweitakt-Bausteine per Seed, Kernmotiv (eigen, 5 Töne) mit Umkehrung/Krebs/Verschiebung/Rhythmusvarianten, Teppich (6 verstimmte Dreiecke, 1,2 kHz/800 Hz), Zupf, Holzflöte, Rahmentrommel/Holzblock/Kettenrasseln, Windspiel; Sturm am nächsten Taktanfang, Perkussion blendet in 2 Takten ein, Ausklang 4 s, dann 8 s ohne Lead; Phrasen 45–90 s (Fahrt eher lang), Stille 25–60 s; Sieg (Motiv + Glocke, 4 s), Niederlage (Abbruch nach einer Viertel, Glocke 110 Hz, Stille bis Neustart), Herzschlag im Sturm; höchstens 10 Musikstimmen (Teppich zählt 3) | `src/audio/music.ts` (DOM-frei), `audio.ts` | ✓ |
| Ducking (7.2–7.4): Angriff (Ambiente −4, Musik −3), Horn (Musik −8, Ambiente −6, sofort beim Stoß), Herzstein-Treffer/Explosion < 25 m (Musik −4), Menü/Tafel (Effekte −10), Pause (Musik und Ambiente −6 dB), Zeitlupe (Musik 1400 Hz, −3 dB, Tempo bleibt, Zupf nur auf Halben); Pause > 30 s ⇒ `suspend()`, „Weiter“ ⇒ `resume()` | `mix.ts` `duckTargets`, `audio.ts` | ✓ |
| Echo-Bus (Send aus Schuss, Glocke, Explosion, Horn), Hochpass 28 Hz vor dem Limiter (kein Gleichanteil), Schleifen < −60 dB nach 0,5 s getrennt | `audio.ts` | ✓ |
| Debug: `state().audio.{duck, filters, music{state,voices,bar,mode}, nodes, voicesByClass, bake, lastSounds, loops}`, `playSound(id, v)`, `renderSound(id, v)` und `renderMix(s, dt, script)` (WAV, Base64, über `OfflineAudioContext` mit dem echten Graphen), `audioSfx()` | `src/audio/debug.ts`, `src/main.ts` | ✓ |

**Tests:** Unit `tests/unit/audioMix.test.ts` (K3 mit 40 Explosionen + Dauerfeuer, Zusammenfassen, Verdrängen, Verwerfen,
Wiederverwendung; Z11 mit 20 Seeds × 6 Klängen; Ducking-Ziele K4/K6/Pause; Bäckerei mit Fake-Kontext) und
`tests/unit/music.test.ts` (deterministisch je Seed, Tempo in Zeitlupe, Sturm am Taktanfang ≤ 2,5 s und Ruhe ≤ 12 s, erneuter
Sturm im Ausklang, Phrasen/Stille-Fenster über 15 min, Motiv, Sieg mit Glocke, Niederlage bis `reset()`, Überspringen nach
Pause, ≤ 10 Stimmen). E2E `tests/e2e/m6-sound.spec.ts`: T1/Z3 Bäckerei, T3 (K4–K6, Knoten), K3/Z2 schlimmster Fall, Pause-Duck
und Aussetzen nach 30 s, T4/K1 (Ereignisse über das Spiel ausgelöst, 22 Klang-Gruppen), Pegelprüfung gerenderter Klänge und
Mischungen (Spitze < 0 dBFS, kein Übersteuern, Gleichanteil < 0,005, Busverhältnis), T7/Z1 nur lokal.

**Abweichungen (begründet)**
1. **Teppich live statt gebacken:** sechs dauerhafte Dreiecke mit Tiefpass (Akkordwechsel per `setTargetAtTime`) – ein
   gehaltener Klang ändert sich mit Akkord und Zustand, Backen bräuchte je Akkord einen eigenen Puffer (Budget 24 s).
2. **Live statt gebacken** bleiben die seltenen Klänge (Klasse 0, Bau, Reise, Figur außer Schritten); gebacken sind die häufigen
   (Schüsse, Schritte, Hammer, Glocke, Explosion, Bolzen, Schild, Treffer, Klick, Streuklänge) und alle Musik-Instrumente.
3. **Z2 schlimmster Fall:** Die Schätzung `nodes` (feste Knoten + 3 je gebackener, 8 je Live-Stimme, 2 je Musikstimme) liegt in
   echten Szenen deutlich unter 160 (Ruhe 44–88, Kampf T7 62, T3 Vorwarnung/Sturm 52). Der künstliche Fall „alle vier
   Gegner-Schleifen + alle Windschichten + Teppich + 10 Musikstimmen + 40 Explosionen + Herzstein-Treffer“ erreicht 146–186; der
   Test begrenzt ihn auf 200. Weniger Schleifen-Knoten hieße, die zweite Schleife je Gegnertyp (Kap. 3) aufzugeben.
4. **Kuppel fällt:** Das alte Ereignis `pylonAutoOff` gibt es nur noch mit `autoOffWhenEmpty` (M2). Der Klang folgt deshalb der
   Versorgung einer eingeschalteten Kuppel (fällt unter 50 %, wieder scharf ab 95 %, `audio.domeDown/domeUp`).
5. **K6 gemessen ab dem Hornstoß:** Das Horn erklingt im nächsten Spielbild nach dem Wellenstart; die Absenkung wird beim Stoß
   sofort gesetzt (nicht erst im folgenden Bild).
6. **Zusammenfassen nach der Spieluhr:** Das 30-ms-Fenster misst die Spielzeit (`update(dt)`), nicht die Kontextzeit – ein
   angehaltener Kontext (Zeit steht) würde sonst jede Wiederholung zusammenfassen (fiel in QA31-4 als fehlendes Ticken auf).
7. **Hörproben** (WAV) liegen nicht im Repo; `renderSound`/`renderMix` erzeugen sie bei Bedarf.
8. **Debug-Renderer im Hauptbundle:** als eigener Chunk spart er wegen des Vite-Vorlade-Helfers nur ≈ 10 Byte (gzip), deshalb
   statisch eingebunden.

**Messwerte (lokal, Chromium/SwiftShader, `?test&webgl`)**
| Ziel | Messung |
|---|---|
| Z3 Bäckerei | 26 Puffer, 23,85 s; fertig **0,19–0,24 s** nach `running` (Ziel ≤ 3 s); größtes Häppchen **6,5–8,4 ms** Hauptthread (Ziel: kein Bild > 33 ms), gesamt 39–57 ms |
| Z1/T7 | Kampf Welle 4 mit Automatik-Türmen, Dauerfeuer-Klänge, je 3 × 5 s abwechselnd mit angehaltenem Kontext: Bildrate mit Ton **97–98 %** der ohne Ton (SwiftShader, ≈ 9 FPS, Rendern dominiert; Pixel 7 steht im Playtest aus) |
| Z2 | Ruhe 44–88, Vorwarnung/Sturm 52, Kampf T7 62; künstlicher schlimmster Fall (K3) 146–186; Effekt-Stimmen ≤ 24 (K3: ≤ 21), Musik ≤ 10 |
| K3 | 40 Explosionen in 0,5 s: höchstens **4** gleichzeitig, Herzstein-Treffer (Klasse 0) nie verdrängt, Horn läuft |
| K4 | Zeitlupe: Filter Effekte 2200 Hz, Musik 1400 Hz; 2 Takte in 6,2 s (96 BPM ⇒ 2,48) |
| K5 | Sturm nach **1,5 s** (nächster Taktanfang, ≤ 2,5 s); Wellenende ⇒ Drift nach **3,9–5,8 s** (≤ 12 s) |
| K6 | Musik ≤ −7 dB beim Hornstoß (Abtastung 10 ms), Tiefe −8 dB; Rückkehr ≥ −1 dB **0,4–0,6 s** nach Hornende (≤ 1,5 s) |
| Pegel (gerendert) | Einzelklänge Spitze −20 … −0,9 dBFS, kein Sample ≥ 0 dBFS, Gleichanteil ≤ 0,0025; Mischung Sturm + Dauerfeuer + Explosionen: Spitze −6,1 dBFS, RMS −28 dBFS, kein Übersteuern, Gleichanteil < 10⁻⁶; Busse allein (RMS): Effekte −25, Musik −28, Ambiente −32 dBFS |
| Z4 Download | JS gzip 2 020,9 → 2 051,5 KB: **+29,9 KB** für M6 gesamt (Stufe 3: +10,4 KB), Ziel „JS-Zuwachs ≤ 30 KB“ knapp erfüllt; mit CSS/HTML +31,6 KB; keine Audiodateien |
| Balance | `npm run balance` gegen 72141c3: Ausgabe inhaltlich identisch (nur Reihenfolge der Ausgabeblöcke verschieden) |
| Prüfläufe | `npm run typecheck` sauber; Unit 32 Dateien / 439 Tests grün; E2E 265/265 grün (32,1 min) |

### 25.4 Umsetzungsnachweis Stufe 4 (Effekte-Feinschliff)

**Entscheidung des Leads:** Z4 gilt ab Stufe 4 für M6 gesamt als JS-Zuwachs ≤ 40 KB gzip (CSS/HTML getrennt ausgewiesen), siehe
Kap. 16 und 20.

**Umgesetzt**
| Bereich | Wo | Stand |
|---|---|---|
| Treffer: Funken nach Waffe (Turm Messing-Gelb, Gleiter Weiß-Gold), Gegner leuchtet die ersten 60 ms eines Treffers türkis-weiß (`feedback.fx.hitFlash`; die Simulationsdauer `enemies.hitFlash` bleibt) | `src/world/combatView.ts`, `src/main.ts` | ✓ |
| Explosion in drei Schichten: Lichtblitz (zur Kamera gedrehte Scheibe mit weichem Rand, prozedurale 32²-Textur, 80 ms Simulationszeit, ≤ 0,4 mit „Blitze dämpfen“, nie näher als `nearCull` um die Kamera ⇒ kein Vollbild-Blitz), Feuerball (bestehende Partikel), 6 graue Rauchteilchen (2 s, steigen, wachsen); kalt-schiefe Trümmer zusätzlich zur kalten Glut; gilt für Abschüsse und Bomben (Boden und Luft) | `combatView.ts`, `main.ts` | ✓ |
| Schild: Ring **und** flackerndes Sechseck-Raster (7 Waben, 0,25 s) an der Durchtrittsstelle; abgefangener Treffer ⇒ Ring + Raster auf der Kuppelhülle über dem getroffenen Ziel (nicht in der Mitte); „Kuppel fällt“ ⇒ 12 Scherben fallen nach außen und verblassen (0,6 s) | `combatView.ts`, `main.ts` | ✓ |
| Bau: Erdstaub am Sockelrand bei Baubeginn (8 Teilchen), Messing-Funken + Messing-Ring am Boden bei Fertigstellung (0,5 s); der Staubring aus M2 bleibt | `combatView.ts`, `main.ts` | ✓ |
| Bomben-Bodenkreis: Einschlagpunkt aus Fallparabel und Gelände (Herzstein-Oberkante über dem Herzstein), ab 1,5 s vor dem Einschlag, Radius = Schadensbereich (`enemies.bomb.falloffRadius`), Signalrot pulsierend (5 Hz), innerer Kreis zieht sich bis zum Einschlag zusammen; ohne Dunst, eigener Pool (wird nie verdrängt) | `combatView.ts` | ✓ |
| Partikel-Budget = `combat.maxParticles(Touch)` × Effektdichte, Teilchen je Ausbruch × Effektdichte; bei vollem Budget verdrängt ein neues Teilchen das älteste einer niedrigeren Klasse (Rauch/Staub → Funken → nie Feuer/Trümmer), Warnzeichen/Ringe/Blitze/Scherben in eigenen Pools; Teilchen näher als 2 m an der Kamera werden nicht gezeichnet; Zähler `active` statt Zählschleife | `combatView.ts` | ✓ |
| Menüzeile **„Effektdichte“** (Gering/Normal/Voll) im Reiter Grafik zwischen Schatten und Bildrate, wirkt sofort auf Budget, Teilchen je Ausbruch und Windlinien der Fahrt; ein geänderter Wert setzt „Eigene“ | `src/ui/settingsMenu.ts`, `src/ui/texts.ts`, `src/world/voyageView.ts` | ✓ |
| Lesbarkeit: Einschläge feindlicher Bolzen und verpuffende Räuber-Geschosse sprühen kalte Funken (vorher warm) – Feind kalt, Spieler warm ohne Ausnahme | `main.ts` | ✓ |
| Hochformat: aufgeklappte Vorrang-Liste (Zeitlupe) lag unter den Vorrang-Knöpfen über Gürtel und Trefferzähler (Pixel 7: Liste 66..184 × 108..157, Gürtel 115..298 × 112..160). Jetzt neben den Knöpfen (rechtshändig 204..322 × 52..94, linkshändig 90..208 × 52..94), Warnzeile ebenso; quer (640 × 360, 863 × 360, 844 × 390) überdeckt sie nichts und bleibt unverändert | `src/style.css` | ✓ |
| Debug: `fxState()` (Dichte, Budget, Teilchen je Klasse, gezeichnet, verdrängt, hellster Blitz seit dem letzten Aufruf, Pools, Lage des Bodenkreises/der Ringe), `fxBurst(kind, x, y, z, n, speed)`, `fxTest('explosion' \| 'shield' \| 'shatter', …)` | `main.ts` | ✓ |

Alle Werte stehen in `TUNING.feedback.fx`; keine Allokation pro Bild (Pools, feste Vektoren); die Simulation ist unverändert.

**Tests:** E2E `tests/e2e/m6-fx.spec.ts`: Explosion in Schichten + R7 (Blitz 0,79 → gedämpft 0,32), Budget 150/225/300 je
Effektdichte und Verfall-Reihenfolge (Rauch → Funken, Feuer bleibt, Bodenkreis trotz vollem Budget), Nah-Ausblenden, Bodenkreis
(Vorlauf, Lage), Schild an der Durchtrittsstelle, Kuppel fällt (12 Scherben), Bau-Staub/-Ring, Menüzeile; Screenshots der
Kampfmomente bei 1280 × 720, 640 × 360, Pixel 7 quer (863 × 360) und hoch (412 × 839), je Effektdichte Voll/Gering
(`tests/e2e/screenshots/m6-fx-*`). `m6-sound.spec.ts` **K1 Nachtrag**: Herzstein-Treffer und „Kuppel fällt“ in Welle 1 (ohne
Türme, Kuppel ohne Energie), Heimkehr-Motiv bei der Ankunft A → B, Plünderung im Hinterhalt B → D durch die Räuber selbst (Herz
nur bis knapp über die Schwelle vorgeschädigt) – vorher nur per Debug-Aufruf geprüft. `m6-touch-controls.spec.ts`: Hochformat mit
offener Vorrang-Liste (rechts- und linkshändig). `tests/e2e/m6-perf.spec.ts` (nur auf Anforderung: `PERF=1 … --workers 1`):
Z5/Z1-Leistungsläufe, auch gegen einen main-Build (`PERF_BASE`) – in der parallelen Gesamtsuite verfälschten sie den Z1-Lauf aus
Stufe 3 (beide gleichzeitig, einer mit CPU-Drossel) und sind dort deshalb übersprungen.

**Abweichungen (begründet)**
1. **Effektdichte und Ringe:** Kuppel- und Bau-Ringe, Bodenkreise, Blitze und Scherben werden nicht ausgedünnt – sie sind
   Spielinformation bzw. einzelne Ereignisse; die Effektdichte wirkt auf Partikel und Windlinien.
2. **Blitz als weiche Scheibe** statt Sprite-Datei: prozedurale 32²-Textur im Code (keine Assets). Auf hellem Himmel ist er bewusst
   dezent (additiv auf hell = wenig Kontrast); vor Gelände und Gegnern deutlich.
3. **Treffer-Aufblitzen:** Die Simulation hält `enemies.hitFlash` (0,08 s) unverändert; die Darstellung zeigt davon nur die ersten
   60 ms (türkis-weiß statt weiß), damit die Spiellogik gleich bleibt.
4. **Bodenkreis über Gebäuden:** Der Einschlagpunkt berücksichtigt Gelände und Herzstein, nicht Gebäudedächer – dort erscheint der
   Kreis am Boden unter dem Dach und etwas später als 1,5 s vor dem Einschlag (Bomber zielen auf den Herzstein, der berücksichtigt ist).
5. **Stufe-4-Tests in eigener Datei** `m6-fx.spec.ts` statt Ergänzungen in `m6.spec.ts` (Übersicht, eigene Screenshot-Gruppe).

**Messwerte (lokal, Chromium/SwiftShader, `?test&webgl`)**
| Ziel | Messung |
|---|---|
| Z4 Download | JS gzip (-9) main 2 020,9 → 2 054,7 KB: **+33,8 KB für M6 gesamt** (Stufe 4: +3,1 KB), Ziel ≤ 40 KB erfüllt. Getrennt: CSS 8,9 → 10,6 KB (+1,7 KB), HTML 1,97 → 2,03 KB (+0,06 KB); keine Audio- oder Bilddateien |
| Z5 Desktop (Hoch, 1280 × 720) | Kampf Welle 4: main 8,49 / 8,48 / 8,15 / 8,13 FPS, M6 8,27 / 9,07 / 8,26 FPS (Median je 3 × 6 s); Fahrt: main 7,77 / 7,33 / 7,17 / 7,31, M6 7,32 / 7,09 / 7,66. Mediane über die Läufe gleich (Kampf 8,3 ↔ 8,3, Fahrt 7,3 ↔ 7,3); die Streuung zwischen Seitenaufrufen (±5 %) ist größer als jeder Unterschied – kein messbarer Rückgang |
| Z5 Pixel-7-Emulation (Mittel, CPU 4×) | Kampf: main 8,70 → M6 11,11 FPS; Fahrt: main 7,73 → M6 10,71 FPS (Stufe Mittel rendert mit Pixelverhältnis 1,2 statt 1,5) |
| Z1 Pixel-7-Emulation | Kampf mit/ohne Ton (Dauerfeuer-Klänge): 0,965 (3 Paare) bzw. 0,999 (5 Paare); Streuung der Einzelläufe ±5 % – im Mittel beider Läufe 0,98, Ziel ≥ 0,97 erfüllt; Einzelmessungen schwanken darum |
| R7 | Explosions-Blitz ungedämpft 0,79 im ersten Bild, gedämpft 0,32 (≤ 0,4) |
| Budget | höchstens 150 / 225 / 300 Teilchen bei Gering / Normal / Voll (Desktop); Touch 75 / 113 / 150 |
| Bodenkreis | erscheint 1,50 s vor dem Einschlag; Kreismitte ↔ letzte Bombenlage 0,03 m |
| Balance | `npm run balance` gegen 893d873: Ausgabe zeilenweise gleich (sortiert verglichen) |
| Prüfläufe | siehe Bericht des Abschlusslaufs |

**Offen**
- **Echte Gerätewerte Pixel 7** (Z1, Z5, Bildzeit mit vielen Explosionen) – nur emuliert (SwiftShader, CPU-Drossel); Messung im
  Playtest mit `state().fps` bzw. FPS-Anzeige.
- Blitz-Helligkeit (`feedback.fx.flash.gain`) und Bodenkreis-Puls im Playtest beurteilen (Stellschrauben).

## 26. QA-Nachbesserung

Grundlage: QA-Bericht `docs/qa/M6.md` (F1–F7) und Code-Review (R1–R18). Spiellogik M1–M5 unverändert; `npm run balance` liefert dieselben Werte wie vorher. Alle neuen Zahlen stehen in `src/config/tuning.ts`.

### 26.1 Belegung (F1, F6, R17)
- **Alle Partner:** `findConflicts(dev, a, code)` liefert jeden Partner mit gemeinsamem Kontext (feste Aktionen zuerst), `findConflict` nur noch den ersten davon. Die Rückfrage nennt alle: „A ist schon „Sockel zurück“ (Bauansicht) und „Links“ (Zu Fuß). Tauschen?“
- **Tauschen** nimmt allen Partnern den Code ab. Jeder Partner bekommt den alten Code der Aktion, aber nur, wenn er dort selbst keinen neuen Konflikt erzeugt; sonst bleibt das Feld leer (Anzeige „—“, wie beim Belegen ohne Taste). `RebindResult` meldet `swappedAll` und `conflicts`.
- **Feste Aktionen** (Esc, Pause, Bestätigen …) sind unantastbar: Hält ein fester Partner den Code, ist das Ergebnis `fixed`, und nichts ändert sich.
- **Invariante:** Nach jedem `rebind` läuft `allConflicts(dev)`. Verlierer ist immer der Partner, nie die gerade belegte Aktion und nie eine feste. Bleibt danach ein Konflikt, wird der Stand vor dem Aufruf wiederhergestellt, und das Ergebnis ist `conflict`.
- **Kontexte je Gerät (R17, F6):** Am Gamepad wirken `moveForward/Back/Left/Right` nur im Gleiter (Schub und Kurve; zu Fuß bewegt der linke Stick). `contextsOf('pad', a)` liefert dafür nur `glider`. Im Menü stehen diese Zeilen unter „Gamepad · Gleiter“ mit den Namen „Schub +“, „Schub −“, „Kurve links“ und „Kurve rechts“. Springen auf LB ist damit konfliktfrei.
- **Unit (`m6-qa-bindings.test.ts`):** Für Tastatur und Gamepad wird jede belegbare Aktion × jedes Feld × jeder Standard-Code (plus KeyI, KeyZ, Mouse1, Pad16) geprüft, jeweils mit Tauschen. Ergebnis: 0 doppelte Codes je Kontext, feste Aktionen unverändert, Ziel-Code wirklich belegt. Die bisherigen `it.fails` sind entfernt.

### 26.2 Ton (F2, R3, R4, R6, R7, R8, R15)
- **F2:** `Sfx.start()` prüft, ob `AudioContext` bzw. `webkitAudioContext` vorhanden ist. Bau und Start sind in `try` gekapselt. Bei einem Fehler wird der Kontext geschlossen, das Spiel läuft stumm weiter (`ctxState 'unavailable'`), und die Konsole zeigt eine Warnung. Fehlt `OfflineAudioContext`, entfällt das Vorab-Backen. Alle `resume/suspend` fangen Ablehnungen ab.
- **Freischalten** über `pointerdown`, `pointerup`, `touchend` und `keydown`, außerdem bei jeder Gamepad-Eingabe (`input.padActive`). Chrome erkennt Gamepad-Knöpfe nicht in jeder Version als Nutzeraktivierung. Das ist ein Playtest-Risiko; es bleibt die Freischaltung per Tipp oder Klick.
- **R4:** Gamepad-Eingaben setzen den 30-s-Zähler der Pause zurück.
- **R3:** Eine stille Schleife wird erst getrennt, wenn drei Bedingungen gelten: Ziel unter der Schwelle, Ausklang vorbei (`until`) und tatsächliche Verstärkung unter der Schwelle.
- **R6:** Der Rausch-Versatz wird auf `Pufferlänge − Dauer` begrenzt. Ist der Puffer zu kurz, läuft der Klang als Schleife.
- **R7:** Kein Sturm-Wechsel im Zustand „Niederlage“.
- **R8:** Gibt es keinen freien Platz, wird keine Stimme verdrängt; der neue Klang entfällt.
- **R15:** `renderMix` rundet die Zeitpunkte auf 128/sr, überspringt doppelte und fängt Ablehnungen ab. Der statische Import bleibt (25.3, Abweichung 8).
- **R13:** Der tautologische Test ist ersetzt; er prüft jetzt das Verhalten über `Sfx`. Lautstärken von Wind, Gegner-Schleifen, Düse und Summen stehen in `TUNING.audio`.

### 26.3 Effekte (F4, R14, R16)
- QA-Tuning übernommen:
  - `flash.time` 0,14; `gain` 2,4; Größen 4,5 / 7 / 5,5 / 3,5
  - Rauch [0,20; 0,19; 0,20], n 8, Größe 2,6, Lebensdauer 2,4 s
  - Radius `size · (radius[0] − radius[1]·k)`, Alpha-Rand `edge`
- **Ohne Tonemapping:** Blitz, Feuer und Feuerkern nutzen `toneMapped: false`; ACES hätte Orange zu Creme ausgebleicht. Feuerpartikel laufen über ein eigenes InstancedMesh (`hotParts`, gleiche Geometrie, kein zusätzlicher Speicher pro Frame).
- **Feuer:** Größe × 2 (`fire.size` [1,8; 1,8]), Farbe kräftiges Orange (`fire.color/colorVar`).
- **Feuerkern (neu):** Eine deckende, normal gemischte Scheibe je Blitz. Radius `size · core · √k`, Farbe Orange → Rot-Orange, Deckkraft × „Blitze dämpfen“. Ein additiver Blitz bringt vor hellem Himmel kaum Kontrast, die deckende Scheibe schon.
- **Gemessen** (QA6-F1, Pixel 7 quer, Bomber-Größe, Δ > 24, Kreis r 81 CSS-px):

| Ort | Bilder | QA-Ist vorher | QA-Vorschlag (gemessen von QA) | jetzt |
|---|---|---|---|---|
| Himmel 25 m | 3 | 2 252 px (1,6 %) | 10 361 (7,4 %) | **28 177 (20,1 %)** |
| Himmel 25 m | 45 (0,75 s) | 9 | 1 650 | **1 907** |
| Himmel 25 m | 90 (1,5 s) | 0 | 2 185 | **2 632** |
| Himmel 50 m | 3 | 617 | 1 908 | **5 816 (16,6 %)** |
| Gelände 14 m | 3 | 6 948 | – | **39 579** |

- **Im Kampf (QA6-F2):** In M2 Welle 6 und in der M3-Torwelle ist der Abschuss in Bildmitte als orangefarbener Ball mit dunklem Rauch lesbar (Bilder unter `docs/qa/m6-shots/nachbesserung-*`).
- **R7 (nachgemessen):** Mit „Blitze dämpfen“ ist `flashPeak` = 0,4. Der Feuerkern folgt derselben Grenze über die Deckkraft.
- **R14:** Rauch-Drift und -Wachstum, Gravitationsanteil der Scherben, Farben von Trümmern und Bau-Staub, Höhe des Fertig-Rings, Schild-Zielpunkt, Hysterese der Trigger und Lautstärken stehen in `tuning.ts`.
- **R16:** `ShadowNode` legt die Karte bei jedem Schattenpass mit `setSize(mapSize)` neu an (three 0.187), ein eigenes `dispose` wäre falsch. Der Debug-Zustand zeigt die wirksame Texturgröße (`graphics.shadowMapTex`). E2E E10 prüft Hoch → 1024/2048 → Hoch.

### 26.4 Anzeige und Gamepad (F3, F5, F7, R1, R2, R5, R10–R12, R18)
- **F3:** Die Hilfezeile auf Start- und Pausenbildschirm (`#start-keys`) wird aus der aktuellen Belegung erzeugt: beim Start, beim Öffnen der Pause und bei jeder Änderung der Tastennamen. Der Untertitel lautet jetzt „Prototyp M6 – Klang & Einstellungen …“.
- **F5:** Beim Linkshänder-Touch steht das Herz-Medaillon links neben dem Feld statt rechts, im Hochformat wieder rechts. Bei 640 × 360 gibt es keine Überlappung mehr.
- **F7:** Ohne Layout-API wird QWERTZ nur bei deutscher Browsersprache (`de`, `de-*`) angenommen; sonst neutrale US-Beschriftung (KeyZ → „Z“).
- **R1:** `FrameCap.shouldDraw` summiert den Sollzeitpunkt auf (`last = max(last + iv, now − iv)`). Bei 90, 120 und 144 Hz ergibt das 60 FPS, ohne nach einer Lücke Bilder aufzuholen (Unit `frameCap.test.ts`).
- **R2:** Stick-Werte werden zu Beginn jedes Abfragezyklus auf 0 gesetzt, nach dem Trennen bleibt also kein Drift.
- **R11:** Trigger mit Hysterese: an ab 0,3, aus unter `pad.triggerRelease` 0,2.
- **R5:** Das Schuss-Rumble hat einen eigenen Zeitstempel und unterbricht kein laufendes Ereignis-Rumble. Ereignisse halten `padGap` untereinander ein, Touch-Vibration bleibt unverändert.
- **R12:** Pause und Tafeln bestätigen nur über `confirm`.
- **R10:** Verwirft `serialize()` übergroße Belegungen, folgt `onChange('controls.bindings')`. Der Härte-Schlimmstfall (≈ 3,2 KB) bleibt unter 4 KB.
- **R18:**
  - Liegt ein neuer Stand vor, wird der alte Schlüssel `driftholm.opt.invertPitch` gelöscht.
  - Der Hinweis „umstellbar im Pausemenü“ bleibt; er stimmt weiterhin (Pause → Einstellungen), und M3.1-Tests prüfen ihn.
  - Das Budget der Back-Häppchen bleibt offen; gemessen bis 8,4 ms, Ziel ≤ 8 ms, nur einmal beim Start.

### 26.5 Bewusst offen
- **R9:** B/Pad1 ist im Menü nicht belegbar. Das ist Absicht: „Esc/B bricht ab“ (11.1) muss immer funktionieren, und Zurücksetzen stellt den Standard wieder her.
- **R15:** Der Debug-Import bleibt statisch (25.3). `window.__driftholm` ist wie bisher ungeschützt.
- **R1:** Die Zielrate der Auto-Anpassung ist nicht auf `min(cap, refresh)` gesetzt; mit dem neuen Begrenzer ist das nicht mehr nötig.
- **Playtest:** Ob ein Gamepad allein den Ton freischaltet (je nach Chrome-Version), lässt sich headless nicht prüfen.
