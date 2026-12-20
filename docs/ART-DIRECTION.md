# Art Direction – Driftholm

Grundlage ist die Stimmungsanalyse in `docs/ESSENCE.md`, Abschnitt 6. Ziel ist **dieselbe Wirkung mit eigener Handschrift**.

## Leitsätze
1. **Der Himmel ist die Bühne.** Er bekommt das größte Licht-Budget: Farbverlauf, Sonne mit Halo, Wolkenbänke über und unter der Insel, atmosphärische Fernsicht.
2. **Warmes Licht auf kühlem Himmel.** Die Sonne steht tief am Nachmittag, die Schatten sind blaugrau, nicht schwarz.
3. **Alles schwebt und lebt.** Inseln wippen, Gras und Bäume wehen, Segel flattern. Nichts ist statisch.
4. **Handwerk-Fantasy.** Holz, Segeltuch, Messing, Stein, Taue. Gebäude sehen aus, als hätten die Bewohner sie gebaut.
5. **Stilisiert-modern statt fotorealistisch.** Weiche Low-Poly-Formen, Flat Shading mit Vertex-Farben, handgemalte Akzente über Farbverläufe. Das bleibt schnell im Browser.
6. **Freund und Feind auf einen Blick.** Die eigene Seite ist warm und organisch, die Gegnerseite kalt und kantig, in anderer Farbfamilie.

## Palette (Richtwerte, Hex)
| Rolle | Farben |
|---|---|
| Himmel | Zenit `#3f7fc4`, Mitte `#8fc2e8`, Horizont `#f6d6a8` |
| Gras | `#7fae4f` → `#a9c35a` |
| Fels | `#8a6f5c`, `#b08a68`, `#5e4a40` |
| Holz | `#7b5434`, `#5a3a24` |
| Messing | `#c9a24a` |
| Akzent | Signalrot `#c8452f`, Glut `#ff8a3c` |

## Technik-Budget (Web)
- Prozedurale Geometrie und Instancing statt großer Modelldateien.
- Texturen nur bei Bedarf, dann KTX2 und höchstens 1024².
- Ziel: initialer Download unter 8 MB, 60 FPS auf integrierter GPU.

## Nicht erlaubt
Siehe die Anti-Checkliste in `ESSENCE.md` 6.5. Wir bauen keine Formen, Figuren, Gebäude oder Paletten-Werte eines bestehenden Spiels nach.
