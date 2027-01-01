# Art Direction – Driftholm

Grundlage ist die Stimmungsanalyse in `docs/ESSENCE.md`, Abschnitt 6. Ziel ist **dieselbe Wirkung mit eigener Handschrift**.

## Leitsätze
1. **Der Himmel ist die Bühne.** Er bekommt das größte Licht-Budget: Farbverlauf, Sonne mit Halo, Wolkenbänke über und unter der Insel, atmosphärische Fernsicht.
2. **Düster als Grundton, warm nur an der Hoffnung** (PO 25.12.2026). Tag unter heller, graublauer Wolkendecke; weiches, diffuses Licht, weiche, blaugraue Schatten. Dunklere Wolkenbänke am Rand, helle Lücken. Farben entsättigt, Boden und Stein feucht. Warm-gesättigt sind nur Herzstein, Kristalle, Glut und die Lichter der Heimatinsel.
3. **Alles schwebt und lebt.** Inseln wippen, Gras und Bäume wehen, Segel flattern. Nichts ist statisch.
4. **Handwerk-Fantasy.** Holz, Segeltuch, Messing, Stein, Taue. Gebäude sehen aus, als hätten die Bewohner sie gebaut.
5. **Stilisiert-modern statt fotorealistisch.** Weiche Low-Poly-Formen, Flat Shading mit Vertex-Farben, handgemalte Akzente über Farbverläufe. Das bleibt schnell im Browser.
6. **Freund und Feind auf einen Blick.** Die eigene Seite ist warm und organisch, die Gegnerseite kalt und kantig, in anderer Farbfamilie.

## Palette (Richtwerte, Hex)
| Rolle | Farben |
|---|---|
| Himmel | Zenit `#6d86a2`, Mitte `#95a8ba`, Horizont `#bac4cc`, Nebel `#a8b3bd` |
| Wolken | Tönung `#c8d0da`, Bänke bis 55 % dunkler |
| Gras | Textur wie bisher, im Bild oliv (Sättigung 0,68, Grün → Oliv 0,6) |
| Fels | `#8a6f5c`, `#b08a68`, `#5e4a40` |
| Holz | `#7b5434`, `#5a3a24` |
| Messing | `#c9a24a` |
| Akzent | Signalrot `#c8452f`, Glut `#ff8a3c` (einzige warm-satte Farbe neben Herzstein und Kristallen) |
| Glutriff | Nebel `#7a6454` → `#66513f`, Himmel oben `#55504b`: warm und rauchig, kein Rosa |

Alle Werte der Stimmung stehen in `ART.mood.grund` (`src/art/config.ts`). Die Farbabstufung (Sättigung, Oliv, Schattentönung) sitzt in der Tonabbildung (`src/art/mood.ts`) und gilt in beiden Stilen.

**Gemerkt für ein einzelnes Level (nicht gebaut):** „Ascheschleier“ (Vorlage v2): fast schwarzweiß, Aschefall, Kreidegrau. Für den Normalbetrieb zu graustufig.

## Technik-Budget (Web)
- Prozedurale Geometrie und Instancing statt großer Modelldateien.
- Texturen nur bei Bedarf, dann KTX2 und höchstens 1024².
- Ziel: initialer Download unter 8 MB, 60 FPS auf integrierter GPU.

## Nicht erlaubt
Siehe die Anti-Checkliste in `ESSENCE.md` 6.5. Wir bauen keine Formen, Figuren, Gebäude oder Paletten-Werte eines bestehenden Spiels nach.
