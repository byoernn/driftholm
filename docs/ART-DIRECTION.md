# Art Direction – Driftholm

Grundlage ist die Stimmungsanalyse in `docs/ESSENCE.md`, Abschnitt 6. Ziel ist **dieselbe Wirkung mit eigener Handschrift**.

## Leitsätze
1. **Der Himmel ist die Bühne.** Er bekommt das größte Licht-Budget: Farbverlauf, Sonne mit Halo, Wolkenbänke über und unter der Insel, atmosphärische Fernsicht.
2. **Düster als Grundton durch Materialien, warm nur an der Hoffnung** (PO 1.1.2027). Verwittertes Holz, Patina, ausgeblichenes Segeltuch, gemalte Oberflächen; Vorlage ist v1 „Verwittert“. Das Licht ist ein neutraler Tag. Wetter und Nässe sind eine eigene Stimmung, kein Grundstil. Warm-gesättigt sind nur Herzstein, Kristalle, Glut und die Lichter der Heimatinsel.
3. **Alles schwebt und lebt.** Inseln wippen, Gras und Bäume wehen, Segel flattern. Nichts ist statisch.
4. **Handwerk-Fantasy.** Holz, Segeltuch, Messing, Stein, Taue. Gebäude sehen aus, als hätten die Bewohner sie gebaut.
5. **Stilisiert-modern statt fotorealistisch.** Weiche Low-Poly-Formen, Flat Shading mit Vertex-Farben, handgemalte Akzente über Farbverläufe. Das bleibt schnell im Browser.
6. **Freund und Feind auf einen Blick.** Die eigene Seite ist warm und organisch, die Gegnerseite kalt und kantig, in anderer Farbfamilie.

## Palette (Richtwerte, Hex)
| Rolle | Farben |
|---|---|
| Himmel | Tageshimmel aus `src/world/sky.ts` (Stimmung `tag`) |
| Gras | Textur wie bisher, ohne Entsättigung |
| Fels | `#8a6f5c`, `#b08a68`, `#5e4a40` |
| Holz | `#7b5434`, `#5a3a24` |
| Messing | `#c9a24a` |
| Akzent | Signalrot `#c8452f`, Glut `#ff8a3c` (einzige warm-satte Farbe neben Herzstein und Kristallen) |
| Glutriff | Eigene Kuppel (graublau, getönt), Nebel `#7a6454` → `#66513f`, Himmel oben `#55504b`: warm und rauchig, kein Rosa |

## Stil und Stimmung
- **Stil:** Materialien, Eigenfarben und Texturen (`src/art/`). Hier entsteht der düstere Grundton. Seit Runde 24 sind Gras, Fels, Holz, Stein, Messing und Tuch gemalte Kacheln nach v1 (Auftrag 014, `src/art/material/`, Build-Vorstufe `scripts/materialkacheln.py`). Eisen, Tau, Rinde und Laub sind noch im Code erzeugt. Seit Runde 24b gibt es zwei Slots für spätere Kacheln: Einzelstein für einzeln modellierte Quader (vorerst aus der Steinkachel ohne Fugen) und eine Nahbereichs-Detailschicht der Wiese (vorerst gezeichnete Halme).
- **Stimmung:** Licht, Himmel, Nebel, Wolken, Farbabstufung und Nässe. Die Werte stehen in `ART.mood` (`src/art/config.ts`), die Technik in `src/art/mood.ts`. Die Stimmung gilt in beiden Stilen.
  - `tag` (Standard): Tageslicht wie vor Runde 19. Dunkle Töne leicht angehoben (`grade.lift` 0,008). Im Glutriff warmer Rand und Fülllicht an der Figur, eine warm-rauchige eigene Kuppel und eine neutrale Sonne.
  - `nass` (`?mood=nass`, Runde 22): graublaue Wolkendecke, dunkle Wolkenbänke, entsättigt mit Oliv-Grün, fleckige Nässe auf Stein mit Wolkenspiegelung. Für Sturm oder ein einzelnes Level.
  - `alt` (`?mood=alt`): Stand vor Runde 19 ohne jede Anpassung, nur für Vergleichsbilder.
- Die Lesbarkeit hängt nicht an der Stimmung: Der Säulen-Dunst wird hinter der Figur dünner (`TUNING.ember.view.hazeClear`).

**Gemerkt für ein einzelnes Level (nicht gebaut):** „Ascheschleier“ (Vorlage v2): fast schwarzweiß, Aschefall, Kreidegrau. Für den Normalbetrieb zu graustufig.

## Technik-Budget (Web)
- Prozedurale Geometrie und Instancing statt großer Modelldateien.
- Texturen nur bei Bedarf, dann KTX2 und höchstens 1024².
- Ziel: initialer Download unter 8 MB, 60 FPS auf integrierter GPU.

## Nicht erlaubt
Siehe die Anti-Checkliste in `ESSENCE.md` 6.5. Wir bauen keine Formen, Figuren, Gebäude oder Paletten-Werte eines bestehenden Spiels nach.
