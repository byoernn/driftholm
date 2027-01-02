# M8 – Grafik-Neubau: weg vom Vektor-Spielzeug, hin zur gemalten Handwerkswelt

**Ziel:** Driftholm soll nicht mehr nach „Vektor-Playmobil“ aussehen – glatte, einfarbige Primitive mit Flat Shading –, sondern nach
einer **handgemachten, warmen Craft-Fantasy-Welt**: Gras, das man fast riechen kann, Fels mit Schichten und Schmutz in den Fugen,
Holz mit Maserung und abgegriffenen Kanten, Messing mit Patina, Segeltuch mit Flicken. Die Formen bleiben stilisiert und gut
lesbar; der Detailgrad steigt vor allem über **Texturen, Fasen, Verdeckung (AO) und Kleinteile**.

**Auftrag des Product Owners (verbindlich):**
- Grafikstil mit dem Original vergleichen; die Modelle werden **von Grund auf neu entworfen**, damit es nicht mehr nach Vektor-
  Playmobil-Grafik aussieht.
- „Gerade die Art und Wirkung von Texturen und der Stil der Gebäudeformen ist für die Atmosphäre entscheidend. Es muss keine 1:1-
  Kopie sein, aber trotzdem den Stil wahren.“ ⇒ Stilprinzipien vom Original ableiten (Abschnitt 4), Entwürfe bleiben eigene
  Designs (je Asset eine Zeile „eigene Form, weil …“). **Texturwirkung hat Vorrang.**

**Stand:** Machbarkeitsbeweis umgesetzt hinter `?art=neu` (Abschnitt 13). Ohne den Schalter ist das Spiel bitgleich zum bisherigen
Stand – M7 (Branch `feat/m7-sturmguertel`) kann parallel weiterlaufen.

---

## 1. Umfang

### 1.1 Drin
- Ist-Analyse: was den Playmobil-Eindruck erzeugt (2).
- Vergleich mit dem Original nach Kategorien (3) und Stilprinzipien (4).
- Neue Art-Direction (5), Technik (6), Budgets (7).
- Vollständige Asset-Liste inkl. M7-Neuheiten mit Neudesign, Technik, Budget und „eigene Form, weil …“ (8).
- Stufenplan (10), Abnahmekriterien (11), Testplan (12), Risiken (14), offene Fragen (15).
- Machbarkeitsbeweis: Textur-/Material-Infrastruktur, Insel (Oberseite, Felsunterseite, Bewuchs), Turm, Gleiter (13).

### 1.2 Bewusst nicht drin – mit Begründung
- **Fotorealismus / PBR-Scans:** passt nicht zu „gemalt, warm“, kostet Download und Lesbarkeit.
- **Externe Texturen oder Modelle:** keine Fremd-Hosts, keine Fremd-Assets (ESSENCE 6.5). Alles wird prozedural im Browser
  gebacken – 0 Byte Bilddateien.
- **Neue Spielwerte:** M8 ändert kein Gameplay. Collider, Trefferkugeln, Bauflächen und Größen bleiben gleich.
- **Post-Processing (SSAO, Bloom, Farbkorrektur):** erst Stufe 5, nach Messung; Mobil-Budget hat Vorrang.

---

## 2. Ist-Analyse: woher der Playmobil-Eindruck kommt

Aufnahmen „vorher“: `docs/qa/grafik-shots/alt-*.jpg` (Desktop 1280×720 und Pixel 7 quer, je „webgpu“ und `?webgl`).

| Ursache | Wo | Wirkung |
|---|---|---|
| **Flat Shading + einfarbige Vertex-Farben** | alle Modelle (`buildingModels.ts`, `island.ts`, `turret.ts`, `gliderView.ts`) | jede Fläche ist ein glatter Farbblock – wirkt wie Spritzguss |
| **Keine Texturen, keine Normalmaps** | überall (7 Texturen in der ganzen Szene, alle für UI/Effekte) | keine Materialaussage: Holz, Stein, Metall unterscheiden sich nur im Farbton |
| **Primitive mit wenigen Segmenten, ohne Fasen** | Zylinder 6–12 Seiten, Boxen mit scharfen Kanten | harte, spielzeughafte Kanten ohne Lichtkante |
| **Keine Verdeckung (AO)** | Fugen, Bodenkontakt, Innenecken | Teile „schweben“ aufeinander, nichts sitzt im Dreck |
| **Glatte Ikosaeder-Kronen, Kegel-Wurzeln** | Bäume, Unterseite | Baukasten-Bäume, Bonbon-Wurzeln |
| **Flache Wiese** | Insel-Oberseite | grüner Teller statt Wiese |
| **Felsunterseite als glatter Kegel** | Insel-Unterseite | Schokoladen-Kegel statt Gestein |
| **Kapselfigur** | `player.ts` | Spielfigur-Ästhetik |
| **Puffwolken aus Ikosaedern** | `sky.ts` | Watte-Kugeln |
| **Keine Abnutzung** | überall | alles fabrikneu, nichts „gebaut“ |

Was **gut** ist und bleibt: Licht (tiefe warme Sonne, blaugraue Schatten), Himmelsverlauf, Silhouetten-Lesbarkeit, Freund/Feind-
Farblogik, Maßstab.

---

## 3. Vergleich mit dem Original (Project Nomads, 2002)

**Quellenlage:** Nur Text-Snippets per Websuche (Reviews, Beschreibungen). gamespot.com und en.wikipedia.org waren aus der
Arbeitsumgebung nicht abrufbar (Host gesperrt). Es wurden **keine Bilder oder Dateien des Originals** heruntergeladen oder ins
Repo gelegt. Alles Visuelle ist daher **„aus Texten abgeleitet“** oder **„unbekannt“** markiert.

Zitierte Snippets (sinngemäß):
- ImpulseGamer: Grafik 9/10. – Gamer's Temple: „lighting, textures, models … great“.
- GameSpot (E3-Vorschau): „lively buildings … environmental visual effects“.
- Retro Replay: „stylized textures and vibrant color palette“.
- Gameswelt: Inseln, Bäume und Wiesen wippen im Wind, Rauch steigt auf, Lichteffekte.
- Gamewatcher: Inseln treiben durch Wolkendunst.
- Engine: Nebula Device (Radon Labs) – Zeitgenosse mit handgemalten, niedrig aufgelösten Texturen (allgemeines Wissen über die
  Engine-Generation; konkrete Texturauflösung des Spiels **unbekannt**). Ein Community-Mod „4× Real-ESRGAN Upscale“ existiert –
  daraus folgt nur, dass die Originaltexturen niedrig aufgelöst waren.
- MobyGames: Gebäudetypen u. a. Geschütztürme, Windmühlen, Lagersilos.

| Kategorie | Original (Wirkung) | Quelle | Driftholm jetzt | Lücke |
|---|---|---|---|---|
| **Geometrie** | für 2002 detailreich, „lively buildings“ | Text | wenige Primitive, scharfe Kanten | groß |
| **Texturierung** | stilisiert, gemalt, kräftige Farben; niedrige Auflösung, viel Wiederholung | Text + abgeleitet | keine | **sehr groß** |
| **Materialien** | Holz/Metall/Stein unterscheidbar | abgeleitet | nur Farbton | groß |
| **Abnutzung** | gebrauchte Welt, „zusammengebaut“ | abgeleitet | fabrikneu | groß |
| **Vegetation** | Bäume und Wiesen, die im Wind wippen | Text | glatte Kugelkronen, Wiese flach | groß |
| **Inselunterseiten** | Felsinseln im Wolkendunst | Text; Form **unbekannt** | glatter Kegel | groß |
| **Himmel** | Wolkendunst, Lichteffekte | Text | Verlauf + Puffwolken | mittel |
| **Licht** | gelobt („lighting … great“) | Text | warm, gut | klein |
| **Effekte** | Rauch, Licht, Umwelteffekte | Text | vorhanden (M3/M6) | klein–mittel |
| **Maßstab/Silhouette** | Gebäude prägen die Inselsilhouette | abgeleitet | lesbar, aber „Spielzeugmaßstab“ | mittel |
| **Figur** | **unbekannt** | – | Kapsel | groß (unabhängig vom Original) |

**Fazit:** Die größte Lücke ist nicht die Polygonzahl, sondern **Texturierung und Materialaussage**. Das deckt sich mit der
Einschätzung des Product Owners.

---

## 4. Stilprinzipien (vom Original abgeleitet)

Abgeleitet wird **Wirkung**, nicht Form. Markierung: (T) aus Texten abgeleitet, (A) allgemeine Kenntnis der Engine-/Spielgeneration,
(U) unbekannt – Driftholm-Entscheidung.

### 4.1 Texturcharakter
| Merkmal | Prinzip | Herkunft |
|---|---|---|
| gemalt oder fotografisch | **gemalt**: klare Farbflächen, Pinselstruktur, keine Fotodetails | (T) „stylized textures“ |
| Farbtemperatur, Sättigung | **warm und kräftig**, Grün ins Gelbgrün, Holz ins Rotbraun | (T) „vibrant color palette“ |
| Detaildichte | mittel: Großform zuerst, Feindetail nur in Fugen und Kanten | (A) |
| Schmutz in Fugen | **dunkel und warm** (nie grau/schwarz), Kanten hell abgegriffen | (A)/(U) |
| Kontrast | mittel-hoch innerhalb eines Materials, damit Formen auch auf dem Handy lesen | (U) |
| Maßstab der Details | Bretter, Steine, Grasbüschel in „echter“ Größe (Kachel in Metern, nicht je Objekt) | (U) |
| Tiling-Wirkung | Wiederholung erlaubt, aber durch Tönung je Teil und große Rauschmasken gebrochen | (A) niedrige Auflösung ⇒ viel Kachelung |

### 4.2 Gebäude-Formensprache
| Merkmal | Prinzip | Herkunft |
|---|---|---|
| organisch oder kantig | **eigene Seite organisch-gebaut** (Bauch, Kuppel, Rundung), Gegner kantig | (U) + ART-DIRECTION 6 |
| Symmetrie | grob symmetrisch, im Detail gebrochen (schief gesetzte Bohle, Flicken) | (U) |
| zusammengebastelt vs. gebaut | **gebaut aus Erreichbarem**: Holz, Tau, Stein, Messing; sichtbare Verbindungen (Nieten, Bänder, Bünde) | (T) „lively buildings“, (A) |
| Kuppeln, Bögen, Streben | Streben und Spanten sichtbar, Dächer/Kappen gerundet | (U) |
| Proportionen, Überhänge | kopflastig erlaubt (Mühlenkopf, Turmkrone), Sockel breit | (U) |
| Materialmix | je Gebäude 3–4 Materialien, eines dominiert | (U) |
| Sitz auf der Insel | **eingegraben**: Sockel aus Feldsteinen, Bodenschmutz, Gras an der Kante | (U) |
| Silhouettenrhythmus | jedes Gebäude hat ein Erkennungsmerkmal in der Silhouette (Flügel, Krone, Kuppel, Lauf) | (U), Gameplay-Lesbarkeit |

**Stil ja, Kopie nein:** Kein Gebäude, keine Insel, keine Figur und keine Palette des Originals wird nachgebaut. Die Paletten-Werte in
`src/art/bakeCore.ts` sind eigene Werte, erweitert aus `ART-DIRECTION.md`.

---

## 5. Neue Art-Direction

**Leitbild:** *„Gemalte Handwerkswelt“* – wie ein liebevoll bemaltes Holzmodell, das in der Abendsonne steht.

1. **Material vor Farbe.** Jede Fläche erzählt, woraus sie ist: Maserung, Fuge, Korn, Patina.
2. **Fasen überall.** Keine messerscharfe Kante; jede Kante fängt Licht (gefaste Boxen, gedrechselte Profile).
3. **Dreck sitzt unten und innen.** Vertex-AO aus Verdeckern, Bodenkontakt, dunkle Fugen; helle Abnutzung an Außenkanten.
4. **Großform ruhig, Kleinform reich.** Silhouetten bleiben einfach und lesbar; Details auf Nieten, Bünde, Halme, Kiesel.
5. **Warm gegen kalt.** Eigene Seite warm-organisch, Gegner kalt-kantig (Schiefer, Türkis) – unverändert.
6. **Weich schattiert statt Flat Shading.** Glatte Normalen + Normalmaps. *ART-DIRECTION Leitsatz 5 („Flat Shading mit
   Vertex-Farben“) wird mit der Übernahme von M8 ersetzt durch: „Stilisiert gemalt: weiche Schattierung, gebackene Handwerks-
   texturen, Fasen und Verdeckung; Vertex-Farben nur noch für Tönung und AO.“*

Palette: Richtwerte aus ART-DIRECTION bleiben Mitte; ergänzt um Schatten- und Lichttöne je Material (`C` in `bakeCore.ts`).

---

## 6. Technik

| Baustein | Umsetzung | Datei |
|---|---|---|
| **Gebackene Texturen** | CPU-Generatoren (periodisches Wertrauschen, fbm, Zellrauschen), kachelnd; je Material Albedo (sRGB), Normale aus Höhe, ORM (AO/Rauheit/Metall). 512² Gras/Fels, 256² Rest | `src/art/noise.ts`, `bakeCore.ts`, `textures.ts` |
| **Backen im Worker** | 4 Worker parallel zum Start von Rapier/Renderer, Puffer werden übertragen; Rückfall Hauptthread | `bakeWorker.ts`, `textures.ts` |
| **Materialien** | `MeshStandardMaterial` + Vertex-Farben; Normalmaps ohne Tangenten. Fels als Node-Material (TSL): Moos/Gras von oben über `normalWorld.y`, Gras planar über `positionWorld.xz` (Triplanar-Teil) | `materials.ts` |
| **Bausatz (Kit)** | gefaste Box (44 Dreiecke), Drechselprofile, verjüngte Röhren, Stäbe; UV als Box/Zylinder in Metern, Maserung längs; Tönung je Teil, Kantenabnutzung, Vertex-AO aus Verdeckerkugeln + Bodenkontakt; ein Draw-Call je Material | `kit.ts` |
| **Instancing** | Grasbüschel je Insel als `InstancedMesh` | `islandArt.ts` |
| **LOD** | Ferninseln (Himmelsdeko) grob: 10 Ringe × 48 Segmente, Unterseite ohne Unterteilung | `islandArt.ts` |
| **Triplanar** | voll erst Stufe 3 für Fels an steilen Wänden, wenn Nähte stören | – |
| **KTX2** | nicht nötig: keine Bilddateien. Falls später Backzeit auf schwachen Handys zu hoch: einmal backen, in IndexedDB cachen (Stufe 5) | – |
| **Einschalten** | `?art=neu` lädt `src/art/install.ts` dynamisch (eigenes Paket) und setzt Hooks (`src/art/hooks.ts`), die `island.ts`, `turret.ts`, `gliderView.ts` abfragen | `hooks.ts`, `main.ts` |

Art-Werte (Auflösungen, Kachelgrößen, Dichten) liegen in `src/art/config.ts` – das sind **keine Spielwerte**, sie gehören nicht in
`tuning.ts`. Keine Allokation pro Bild: der neue Stil erzeugt alles beim Start.

---

## 7. Budgets

| Größe | Grenze Desktop | Grenze Pixel 7 | Gemessen PoC (Desktop) |
|---|---|---|---|
| Dreiecke Totale (Heimatinsel + Himmel) | ≤ 400 k | ≤ 300 k | 289 k (alt 129 k) |
| Draw-Calls Totale | ≤ 520 | ≤ 520 | 494 (alt 484) |
| Draw-Calls Turm-Nahsicht (gebaute Basis) | ≤ 340 | ≤ 340 | 307–333 (alt 98–301)¹ |
| Texturspeicher (GPU, mit Mipmaps) | ≤ 24 MB | ≤ 24 MB | ≈ 18 MB (2 × 512² + 9 × 256², je 3 Karten) |
| Backzeit Texturen (Wandzeit, Worker) | ≤ 400 ms | ≤ 1 000 ms | 325 ms / Pixel-7-Emu 471 ms |
| Start bis spielbereit, Zuwachs | ≤ + 1,0 s | ≤ + 2,5 s | + 0,9 s / + 2,5 s |
| gzip-Zuwachs Hauptpaket | ≤ + 5 kB | – | + 1,3 kB |
| gzip Stil-Paket (nachgeladen) | ≤ 60 kB | – | 15,0 kB + Worker 7,6 kB (roh) |
| CPU-Bildzeit Totale (Submit) | ≤ + 30 % | ≤ + 30 % | siehe 13.3 |

¹ Unterschiedliche Kamera-Treffer je Lauf (gleiche Szene). Dreiecke je Asset: Tabelle in 8; Live-Werte liefert
`__driftholm.artInfo().tris`.

Je-Asset-Budgets (Dreiecke): Heimatinsel Oberseite ≤ 8 k, Unterseite ≤ 14 k, Bewuchs (Gras) ≤ 20 k, Baum ≤ 1,5 k, Turm ≤ 9 k,
Gleiter ≤ 6 k, Gebäude je ≤ 8 k, Figur ≤ 4 k, Gegner Schwärmer ≤ 600 / Bomber ≤ 2 k (instanziert), Sturmträger ≤ 12 k.

---

## 8. Asset-Liste

Spalten: **Neudesign** – **Technik** – **Budget (Dreiecke / Draw-Calls)** – **Stufe** – **eigene Form, weil …**
Status: ✅ im Machbarkeitsbeweis, ◻ offen.

### 8.1 Welt
| Asset | Neudesign | Technik | Budget | Stufe | eigene Form, weil … |
|---|---|---|---|---|---|
| ✅ **Insel-Oberseite** (Runde 2) | Bruchstück einer Landschaft: Umriss mit geraden Abbrüchen, Buchten und gezackter Feinkante; Relief mit Hügeln, Mulden, weichen Terrassen und Rippen; Bruchkante stellenweise bis 2,4 m hoch; Fels tritt an steilen Stellen aus der Wiese | `terrain.ts` (reine Rechnung), 34 × 144 Netz = Collider; Steigungs-Material (Gras/Fels) | 9,9 k / 1 | 1 | Umriss und Relief aus eigenem Generator; Abbruch-Polygon je Seed |
| ✅ **Felsunterseite** (Runde 2) | Bruchwand (2–6 m senkrecht) mit gemeinsamer Schichtfolge grau-ocker/hellgrau/warmbraun/rotbraun, darunter Gesteinskörper mit Lappen, Ausbeulungen, Höhlungen, versetzter Hauptspitze und 1–4 Nebenzapfen | Polarnetz + Zapfen in einer Geometrie; Fels-Collider (Gleiter) aus derselben Form, innen liegend | 13,5 k / 2 | 1 | eigene Zapfen-Kaskade, Schichtfolge eigene Werte |
| ✅ **Bäume** (Runde 2) | 3 Grundformen × 4 Tönungen; Krone aus 15–18 kleinen Blattbüscheln mit Lücken (einzelne Blätter in der Textur, Alpha-Test), weiche Wolken-Normalen, Äste zwischen den Büscheln sichtbar | Kit; Laub-Textur mit Alpha, doppelseitig | 1,6 k / 2 | 1 | eigene Büschel-Anordnung (Spirale) |
| ✅ **Felsen** | verschobene, gefaste Brocken | Fels ohne Moos | 180 / 1 | 1 | prozedural |
| ✅ **Wurzeln unten** | hängende, verjüngte Wurzelstränge | `taperTube`, Holzmaterial | ~1 k / 1 | 1 | prozedural |
| ✅ **Grasbüschel** | 6-Halm-Büschel, Randsaum | `InstancedMesh` | ≤ 16 k / 1 je Insel | 1 | generisch |
| ✅ **Ferninseln** | grobe Fassung desselben Stils | LOD | 3 k / 3 | 1 | wie oben |
| ◻ **Herzstein + Wiege** | Bernsteinkern mit inneren Rissen, gedrechselte Wiege mit Messingbändern, Wurzelgriff | Kit, Glas-/Glow-Material | ≤ 4 k / 4 | 2 | eigenes Wiegen-Motiv aus M3 |
| ◻ **Startsteg** | Bohlen mit Nagelköpfen, Tau-Poller, Messingschiene mit Patina, Windsack aus geflicktem Tuch | Kit | ≤ 4 k / 5 | 2 | eigenes Steg-Design aus M3 |
| ◻ **Sockel/Bauflächen** | Feldsteinring statt Scheibe, Bauplan-Markierung als Kreideline | Kit | ≤ 1 k / 2 | 2 | eigene Bausprache |
| ◻ **Relikte, Kniff-Funde** | facettiertes Glas mit Innenleben, Pergament mit Faser-Textur | Kit + Glow | ≤ 800 / 2 | 3 | eigene Formen aus M2/M4 |
| ◻ **Ankerinseln, Wrack, Krämerfloß** | gleicher Insel-/Holzbaukasten | Kit | ≤ 15 k / 6 | 3 | eigene Formen aus M5 |

### 8.2 Gebäude (eigene Seite)
| Asset | Neudesign | Technik | Budget | Stufe | eigene Form, weil … |
|---|---|---|---|---|---|
| ✅ **Turm „Fasswall-Kanone“** | gemauerte Trommel auf Feldsteinkranz, Messing-Drehring mit Nieten, Lafette aus bauchigen Fassdauben mit Eisenreifen, Bohlenschild, Messingverschluss mit Kühlrippen und Handrädern, Eisenläufe mit Manschetten | Kit, 8 Material-Slots; Slots wie `turret.ts` (Animation unverändert) | 7,5 k / ≈ 9 | 1 | Fass-Lafette ist eigenes Motiv („aus Fässern gebaut“), nicht aus einem Spiel |
| ◻ **Windrad** | Bruchsteinsockel, Holzturm mit Schindeln, Segelflügel mit Flicken und Lattenrost, Messingnabe | Kit + Segeltuch | ≤ 8 k / 6 | 2 | Bockmühlen-Mischform mit Segeltuchflügeln, eigene Proportion |
| ◻ **Generator** | Kupferkessel mit Nieten, Schwungrad, Holzbock, Kristall-/Glutkammer im Glas | Kit + Glow | ≤ 6 k / 6 | 2 | eigene Kessel-auf-Bock-Form |
| ◻ **Pylon** | Holzgittermast mit Tau-Abspannung, Glaskugelkrone | Kit | ≤ 4 k / 4 | 2 | eigene Fachwerkform |
| ◻ **Truhenhaus** | Fachwerkhütte mit Schindeldach, Beschläge, Truhe sichtbar im Erker | Kit | ≤ 6 k / 5 | 2 | eigenes Haus-Truhen-Motiv aus M4 |
| ◻ **Hagelturm** | Steinturm mit Holz-Krone, Hagelkanonen-Trichter aus Messing | Kit | ≤ 6 k / 5 | 2 | eigene Trichterkrone |
| ◻ **Gerüst / Baustelle** | Stangen mit Bünden, Planen | Kit | ≤ 2 k / 3 | 2 | generisch |
| ◻ **Schildkuppel** | Glaskuppel mit Messing-Rippen, Fresnel-Glanz | Node-Material | ≤ 2 k / 2 | 3 | eigene Rippenstruktur |
| ◻ **Blitzfänger (M7)** | Dreibein aus vernietetem Messing mit Holzstreben, Krone aus Kupferzinken mit Glaskugel; Funkenkriechen | Kit + Glow | ≤ 6 k / 5 | 2 | M7 5.4 eigenes Dreibein-Zinken-Motiv |
| ◻ **Sturmlaterne (M7)** | 7 m Holzgerüst mit 6 Glasringkammern, Messingdeckel | Kit + Glas | ≤ 6 k / 4 | 3 | M7 7.2 eigenes Glasring-Turm-Motiv |

### 8.3 Fahrzeug, Figur, Gegner
| Asset | Neudesign | Technik | Budget | Stufe | eigene Form, weil … |
|---|---|---|---|---|---|
| ✅ **Gleiter „Bogenschwinge“** | gewölbte Segeltuchflügel mit gebogter Hinterkante, Latten und Flicken, Holme mit Messingmuffen, Tauverspannung vom Königsmast, Messinggondel mit Eisenbändern, Dreiblatt-Propeller | Kit; Leinwand/Holz/Messing | 5,2 k / 4 | 1 | Fledermaus-Bogenflügel + Gondel ist eigene Kombination |
| ◻ **Figur** | gedrungene Bastler-Figur: Lederschürze, Werkzeuggurt, Schal, Fliegerbrille; Gelenke gefast, Stoff-Textur | Kit, später Skinning | ≤ 4 k / 3 | 3 | eigene Figur (keine Gestalt aus dem Original bekannt oder genutzt) |
| ◻ **Schwärmer** | kantiger Schieferpfeil mit Segelhaut-Textur, Leuchtnähte | Kit, instanziert | ≤ 600 / 2 | 3 | Feindseite kalt-kantig (ART-DIRECTION 6) |
| ◻ **Bomber** | Spantenrumpf aus Schieferblech mit Nieten, violetter Tragkörper | Kit, instanziert | ≤ 2 k / 2 | 3 | wie oben |
| ◻ **Sturmträger (M7)** | 32 m Schieferrumpf mit Spanten, zwei Rotorgondeln mit türkisen Sturmsegeln, Bauchluke, Kiel mit Kernglas; keine Besatzung | Kit; Trefferzonen klar abgesetzt | ≤ 12 k / 6 | 3 | M7 8.2 eigene Form |
| ◻ **Sturmgut-Bündel (M7)** | verschnürte Kisten unter flatternder Plane, Tau-Netz | Kit + Plane (Vertex-Wind) | ≤ 1,5 k / 3 | 3 | M7 6.1 |
| ◻ **Ballonbojen (Übungsziele)** | geflickter Ballon, Korb | Kit | ≤ 1,5 k / 3 | 3 | eigenes Motiv |

### 8.4 Himmel und Effekte
| Asset | Neudesign | Technik | Budget | Stufe | eigene Form, weil … |
|---|---|---|---|---|---|
| ✅ **Wolken** (Runde 2) | weiche Puffs: glatte Kugelnormalen, Rand blendet über den Blickwinkel aus, oben warm-hell, unten kühl | gleiche Instanzen und Bewegung wie bisher, Node-Material (keine Textur) | 72 k / 1 (wie bisher) | 2 | generisch |
| ✅ **Trümmer** (Runde 2) | schwebende Erdschollen mit Graskappe und Felssplitter an den Abbrüchen zur Nachbarinsel und unter dem Rand | 2 InstancedMesh je Insel (nicht bei Ferninseln) | < 3 k / 3 | 2 | generisch |
| ◻ **Himmel** | Verlauf bleibt; Sonnenhalo, Dunstband am Horizont | Shader | – / 1 | 4 | – |
| ◻ **Blitzmal / Blitzstrahl (M7)** | kaltweißer Zickzack-Ring (nicht Rot), gezackter Strahl mit Verästelungen, kurzes Aufleuchten | Linien-Mesh, additiv | ≤ 500 / 2 | 3 | M7 4.3 |
| ◻ **Regen (M7)** | schräge, kurze Streifen, dichter im Gürtel | `InstancedMesh` | ≤ 4 k / 1 | 3 | generisch |
| ◻ **Rauch, Funken, Baustaub** | weiche Puffs statt weißer Dreiecke | Billboards | – | 4 | generisch |

**Gameplay-Lesbarkeit:** Silhouette, Farbfamilie und Größe jedes Gebäudes/Gegners bleiben; Trefferzonen (Sturmträger) und Warnungen
(Blitzmal, Bombenkreis) behalten ihre Signalfarben und werden **nicht** texturiert. **Altersfreigabe:** keine Menschen in Gefahr,
kein Blut; Fahrzeuge ohne sichtbare Piloten (M7 8.2).

---

## 9. Auswirkung auf bestehenden Code
- Neu: `src/art/*` (eigenes Paket, nur bei `?art=neu` geladen).
- Hooks (je 1–3 Zeilen): `island.ts` (`createIsland` Ende, `decorateIsland` Anfang), `turret.ts` (`geos`, `turretMats`),
  `gliderView.ts` (Konstruktor), `main.ts` (Laden, Licht, Debug).
- `decorateIsland` wird im neuen Stil mit **identischer Zufallsfolge** nachgebaut: Platzierung und Collider bleiben gleich.
- Zusatzmeshes hängen unter `group.children[0]`, damit die Collider-Schleife in `main.ts` sie nicht erfasst.
- Debug: `__driftholm.artInfo()` (bakeMs, bakeMode, bakeEach, tris, worldMs), `renderInfo()`, `photoCam(x,y,z,tx,ty,tz)`.

## 10. Umsetzungsstufen
1. **Infrastruktur + Insel, Turm, Gleiter** (✅ PoC). Abnahme durch PO per Preview mit `?art=neu`.
2. **Gebäude + Herzstein + Steg + Wolken + Blitzfänger** (Formensprache 4.2; je Gebäude Vorher/Nachher).
3. **Figur, Gegner, M7-Assets (Sturmträger, Laterne, Sturmgut, Blitz, Regen), Relikte, Ankerinseln.**
4. **Effekte und Himmel**, danach Schalter umdrehen: neuer Stil Standard, `?art=alt` für eine Version, dann alten Code entfernen;
   ART-DIRECTION Leitsatz 5 ersetzen.
5. **Optional nach Messung:** Qualitätsstufe „Einfach“ = alter Stil (PO-Entscheidung, Runde 2), SSAO. Textur-Cache (IndexedDB) ist seit Runde 2 umgesetzt.

## 11. Abnahmekriterien (je Stufe)
- Vorher/Nachher-Aufnahmen aller betroffenen Szenen: `docs/qa/grafik-shots/{alt,neu}-{webgpu,webgl}-{desktop,pixel7}-{szene}.jpg`
  (`SHOTS=1 ART=alt|neu npx playwright test m8-grafik -g Aufnahmen --workers 1 --trace off`).
- PO-Urteil: „wirkt nicht mehr nach Playmobil“ für jede Szene der Stufe.
- Budgets aus 7 eingehalten (Logs des Aufnahmetests, `artInfo().tris`).
- Keine Konsolenfehler in beiden Backends; Rauchtest `m8-grafik` grün.
- Gameplay unverändert: E2E `m1`, `m3`, `m3-glider`, `m6-perf` grün, auch mit `?art=neu` im Rauchtest.
- Freund/Feind und Warnungen auf Pixel 7 in 1 s unterscheidbar.

## 12. Testplan
- Unit: keine Spielwerte betroffen; bestehende 458 Tests grün.
- E2E: `tests/e2e/m8-grafik.spec.ts` (Rauchtest in CI; Aufnahmen nur mit `SHOTS=1`).
- Perf: Aufnahmetest loggt Startzeit, Backzeit, Draw-Calls, Dreiecke, CPU-Bildzeit; Pixel 7 mit 4× CPU-Drossel.
- **WebGPU:** Headless-Chromium hat ohne Schalter kein WebGPU, der Lauf „webgpu“ nimmt den automatischen WebGL2-Rückfall. Mit
  `GPU=1` startet Chromium mit `--enable-unsafe-webgpu` (SwiftShader); dort verliert das Gerät in dieser Umgebung **alt wie neu**
  den Kontakt („Device Lost“) bzw. scheitert an Puffergrößen – das ist eine Grenze der Software-GPU, kein M8-Fehler. **Echtes
  WebGPU muss der PO auf dem Gerät prüfen.**

## 13. Machbarkeitsbeweis (umgesetzt)

### 13.1 Inhalt
- Textur-/Material-Infrastruktur (`noise`, `bakeCore`, `bakeWorker`, `textures`, `materials`, `kit`): 11 Materialien.
- Insel: Oberseite, Felsunterseite mit Schichtblöcken und Moos, Bäume, Felsen, Wurzeln, Grasbüschel, Ferninsel-LOD.
- Turm „Fasswall-Kanone“, Gleiter „Bogenschwinge“.
- Licht leicht angepasst (Sonne #ffe8c8 2,9; Hemisphäre #bcdcff/#e0b282 1,15) – nur mit `?art=neu`.

### 13.2 Aufnahmen
`docs/qa/grafik-shots/` – je `alt-` und `neu-`, `webgpu`/`webgl`, `desktop`/`pixel7`, Szenen: total, unterseite, wurzeln, rand,
boden, turm, turmnah, gleiter, gebaeude, gegner, himmel, spielsicht.

### 13.3 Messung (SwiftShader-WebGL2, Container-CPU; relative Werte zählen)
| Wert | alt Desktop | neu Desktop | alt Pixel 7 (4× Drossel) | neu Pixel 7 |
|---|---|---|---|---|
| Start bis Debug-API | 1,9 s | 2,8 s | 3,6 s | 6,0 s |
| Texturen backen (Worker, Wand) | – | 0,33 s | – | 0,47 s |
| Weltaufbau (`worldMs`) | 0,11 s | 0,73 s | 0,44 s | 1,79 s |
| Draw-Calls Totale | 484 | 494 | 484 | 494 |
| Dreiecke Totale | 129 k | 289 k | 129 k | 289 k |
| CPU-Bildzeit Totale | 3,3 ms | 3,7–4,2 ms | 12–14 ms | 26–31 ms² |
| gzip Hauptpaket | 2 080,4 kB | 2 081,7 kB | | |
| Stil-Paket | – | 15,0 kB gzip + Worker 7,6 kB | | |

Werte aus einem ruhigen Lauf. Die letzte Aufnahmeserie lief parallel zu einer fremden E2E-Suite auf derselben Maschine
(Bildzeit Desktop dort 7–8 ms, Start 4,6–5,2 s) – Absolutwerte schwanken daher stark; verglichen wird nur alt gegen neu im selben Lauf.

² Die Pixel-7-Bildzeit ist SwiftShader-Rasterisierung unter CPU-Drossel und überschätzt ein echtes Gerät stark; Hauptkosten sind die
Grasbüschel-Instanzen. Stellschraube: `ART.island.tuftsPer100` (bereits 22 → 16 gesenkt), Qualitätsstufe in Stufe 5.

### 13.4 Ehrliche Selbstkritik
- Wiese, Inselrand, Turm und Gleiter wirken jetzt **gemalt-handwerklich** statt Spritzguss.
- Felsunterseite von unten noch zu gleichförmig braun; Blöcke könnten kräftiger, Farbe kühler/grauer gebrochen sein.
- Laubkronen lesen gut aus der Ferne, aus der Nähe noch „Brokkoli“ – Stufe 2: lockerere Ballen, Lichtränder.
- Gebäude, Herzstein, Steg, Figur, Wolken sind noch alt und brechen den Stil (bewusst, Stufen 2–3).

## 14. Risiken
| Risiko | Gegenmaßnahme |
|---|---|
| Collider weichen von der Optik ab | Unterseite folgt dem Collider-Gerüst exakt; Deko mit identischer Zufallsfolge |
| Backzeit auf schwachen Handys | Worker; Cache in IndexedDB (umgesetzt, Runde 2); Qualitätsstufe „Einfach“ = alter Stil |
| Dreiecke/Füllrate Gras auf Mobil | Dichte in `ART`, LOD/Ausblenden nach Distanz |
| WebGPU nur im Rückfall getestet | PO-Gerätetest; `GPU=1` für Geräte mit echter GPU |
| Draw-Calls steigen je Material | ein Call je Material und Modell; Materialien teilen |
| Kronen-Ausblendung (`crownFade.ts`) | Kronen nutzen eigene Materialien – Ausblendung muss für Stufe 2 geprüft werden |
| M7-Kollision | alles hinter `?art=neu`, Hooks minimal |

## 15. Abgleich mit dem Original
- **Wie löst das Vorbild es?** Stilisierte, gemalte, kräftige Texturen auf für 2002 detailreichen Modellen; lebendige Gebäude,
  Wolkendunst, Wind in Bäumen (Text-Quellen, 3). Konkrete Formen und Texturen: **unbekannt** und bewusst nicht recherchiert.
- **Was übernehmen wir?** Nur die **Wirkung**: Material vor Farbe, gemalter Charakter, gebaute Gebäude (4).
- **Was ändern wir und warum?** Eigene Formen, eigene Paletten, prozedurale Texturen ohne Bilddateien (Web-Download, IP),
  weiche Schattierung mit modernen Normalmaps statt niedrig aufgelöster Bitmaps.
- **ESSENCE 6.5 Anti-Checkliste:** keine Namen, Figuren, Gegnertypen, Insel- oder Gebäudedesigns des Originals; keine Originaldateien
  im Repo; keine Bilder des Originals angesehen oder abgelegt. ✔

## 16. Offene Fragen an den Product Owner
1. **Richtung bestätigen:** Trifft „gemalte Handwerkswelt“ (Aufnahmen `neu-*`) den gewünschten Stil? Mehr Sättigung oder mehr Patina?
2. **Fels:** eher warm-braun (jetzt) oder kühler grau-ocker geschichtet?
3. **Figur:** Bastler mit Schürze/Brille ok, oder andere Richtung?
4. **Ladezeit:** Ist +1 s Start (Desktop) / +2,5 s (Handy-Emulation) akzeptabel, oder soll der Textur-Cache vorgezogen werden?
5. **Reihenfolge:** Gebäude (Stufe 2) vor oder nach M7-Abschluss? Vorschlag: nach M7-Merge, damit Blitzfänger gleich neu entsteht.
6. **Qualitätsstufe:** Soll das Einstellungen-Menü (M6) eine Stufe „einfach“ mit dem alten Stil behalten?

---

## 17. Runde 2: Inseln als Bruchstücke einer Landschaft (umgesetzt, `?art=neu`)

**PO-Rückmeldung (wörtlich):** „Ja, das sieht besser aus, könnte aber noch besser sein. Die Inseln sind sehr eintönig in ihrer Form.
Es sieht nicht so aus, als sei eine echte Landschaft in fliegende Fragmente zerbrochen.“

**PO-Entscheidungen zu 16:** Sättigung/Patina ausgewogen („lebendig, aber gebraucht“); Fels gemischt grau-ocker/warmbraun; Figur
nach Vorschlag, aber später; Textur-Cache vorgezogen; Qualitätsstufe „Einfach“ behält den alten Stil.

### 17.1 Form (`src/art/terrain.ts`, reine Rechnung, Unit-getestet)
- **Umriss:** 7–10 Eckpunkte auf dem alten Rand, dazwischen gerade Abbrüche (zu 78 % Sehne, 22 % alter Rand), 1–2 Buchten, gezackte
  Feinkante. Zur Nachbarinsel hin (Ankerplatz-Richtung) liegt immer ein gerader Abbruch – bei der Heimatinsel und spiegelbildlich bei
  jeder Ankerinsel: Die Bruchkanten passen zueinander. Der neue Rand liegt **nie außerhalb** des alten und nie enger als die Schutzzonen.
- **Relief:** Hügel und Mulden (fbm), weiche Terrassen (halb gestuft), Rippen (Grat-Rauschen), Randprofil mit bis zu 2,4 m hoher
  Bruchkante. Steile Stellen zeigen Fels (Steigungs-Material).
- **Schutzzonen** (Werte aus `tuning.ts`, nur gelesen): 8 Bauplätze, Herzstein, Startpunkt, Steg-Achse, Fundorte und Relikte; innen
  exakt die alte Höhe, außen weicher Übergang (≥ 4,5 m). K1-Felsnase, Steg und Wasserfall: keine Buchten, keine Randanhebung.
- **Collider = Darstellung:** Die Oberseite ist ein Polarnetz (Heimatinsel 34 Ringe × 144 Segmente); genau diese Punkte und Dreiecke
  sind der Trimesh-Collider, und `heightAt` interpoliert im selben Dreieck. `edge`, `rimReach` und der Fels-Collider des Gleiters
  zeigen auf die neue Form. Nachbarinseln werden wie bisher über `edgeGap` platziert (Abstand bleibt gleich).
- **Balance:** unberührt – die Simulation (`npm run balance`, Unit) läuft ohne `?art=neu`; Bauplätze und Herzstein liegen auf
  denselben Höhen.

### 17.2 Unterseite, Trümmer, Bäume, Wolken
- Bruchwand mit **gemeinsamer Schichtfolge** aller Inseln (lokale Höhe, Seed-unabhängig): grau-ocker, hellgrau, ocker, warmbraun,
  rotbraun; Stufen je Lage verschieden stark; Blöcke, Fugen, Risse, Höhlungen; darunter ein gelappter Körper mit versetzter
  Hauptspitze und 1–4 Nebenzapfen.
- Trümmer: Erdschollen mit Graskappe und Felssplitter, gehäuft an der Abbruchseite (zwischen Heimat- und Ankerinsel).
- Kronen aus Blattbüscheln mit Lücken; Wolken weich (siehe Asset-Liste).
- Ferninseln: dieselben Regeln, grobes Netz (12 × 56), keine Trümmer.

### 17.3 Prüfungen
- `tests/unit/artTerrain.test.ts`: Rand innerhalb des alten, Steigung < 42° (Figur klettert bis 50°) auf allen Ankerinseln und der
  Heimatinsel, Bauplätze/Herzstein/Startpunkt auf alter Höhe und so eben wie bisher, Relief > 2,5 m, `heightAt` = Collider-Netz.
- `tests/e2e/m8-grafik.spec.ts` „Inselform“: mit `?art=neu` Bauplätze eben (Spanne ≤ 0,45 m), Figur läuft in 6 Richtungen je
  ≥ 5 m über das Relief und steht danach auf dem Netz.

### 17.4 Iterationen (je ein Commit)
1. Form, Collider, Bruchwand, Zapfen, Trümmer – Selbstkritik: Fels sonnseitig ausgebrannt, Zapfen mit sichtbarer Deckfläche.
2. Lockere Kronen, kräftigere Bruchwand, Licht (Sonne 2,6, Aufhellung 0,95) – Selbstkritik: Unterseite im Schatten noch ganz braun.
3. Weiche Wolken, Textur-Cache – Selbstkritik: Schichten wirken wie gleichmäßige Wellenlinien.
4. Lagen verschieden stark, großräumige Ausbeulungen, kühle Lagen, Aufhellung von unten neutraler, Trümmer mit unregelmäßiger Kappe.

Collage: `docs/qa/grafik-shots/iteration-collage.jpg` (links alter Stil, Mitte Probestand 1, rechts jetzt; je Totale, Unterseite,
Spielsicht).

### 17.5 Messung Runde 2 (SwiftShader-WebGL2; die Maschine war durch fremde Läufe stark ausgelastet – Werte schwanken um Faktor 2)
| Wert | alt | Probestand 1 | Runde 2 |
|---|---|---|---|
| Draw-Calls Totale | 485 | 494 | 514 (Budget ≤ 520) |
| Dreiecke Totale | 129 k | 289 k | 316 k (Desktop-Budget ≤ 400 k eingehalten; Pixel-7-Budget ≤ 300 k um 5 % überschritten – Stellschrauben: Netzauflösung auf Touch, Grasdichte) |
| CPU-Bildzeit Totale Desktop (ruhigster Lauf) | 3,2 ms | 3,7 ms | 3,9 ms |
| Start Desktop kalt / warm (Cache) | 2,2 s | 2,8 s | 3,6–4,7 s / 3,2–3,5 s |
| Texturen backen kalt / aus Cache | – | 0,33 s | 0,39–0,55 s / 0,04–0,10 s |
| Start Pixel 7 (4× Drossel) kalt / warm | 7,8 s | 6,0 s | 7,2 s (Ausreißer bis 25 s unter Last) / 5,8–5,9 s |
| gzip Hauptpaket / Stil-Paket | 2 080,4 kB | 2 081,7 / 15,0 kB | 2 081,8 / 20,1 kB (+ Worker 8 kB roh) |

Ehrliche Einordnung: Der Kaltstart ist der teuerste Punkt (Texturen backen, Shader übersetzen, größere Netze); der Cache spart beim
zweiten Start das Backen. Auf echten Geräten mit GPU ist die Shader-Übersetzung viel schneller als in SwiftShader – Gerätetest durch
den PO nötig.

### 17.6 Offen nach Runde 2
- Gebäude, Herzstein, Steg und Figur noch im alten Stil (Stufe 2–3, nach M7).
- Qualitätsstufe „Einfach“ = alter Stil: Schalter im Einstellungen-Menü verdrahten, sobald der neue Stil Standard wird.
- Trümmer schweben still – leichtes Wippen (wie die Ferninseln) wäre die nächste Belebung.

---

## 18. Runde 3: Saum, Trümmer, Großformen, Unterseite (umgesetzt, `?art=neu`)

**Kritik des Leads an der Collage aus Runde 2:** dunkler Saum an der Oberkante der Unterseite; Trümmer wie grünes Konfetti;
Oberseite aus der Ferne fast flach; Unterseite zu einheitlich dunkelbraun und tropfenförmig; Pixel-7-Budget überschritten.

### 18.1 Ursachen und Lösungen
| Punkt | Ursache | Lösung |
|---|---|---|
| Dunkler Saum | Erdband mit dunkler Erdtextur, 0,3 m Überhang, nach unten gewandt → nur Himmelsaufhellung von unten, dazu eine Normalen-Naht zwischen Erdband und Fels | Überhang 0,12 m, Erdkante im Felsmaterial (warm-hell getönt), Erdkante und Bruchwand in **einem** Gitter (gemeinsame Normalen) |
| Konfetti-Trümmer | viele kleine Kegel mit flacher Graskappe | 3 Größenstufen (an der Bruchkante 2 groß / 4 mittel / 6 klein, groß = nah an der Kante), Brocken wie kleine Inseln: Graskappe, Erdband, Schichtfels mit Absätzen, kurze Spitze, schräg gekippt, Würzelchen; Wippen und Drehen im Vertex-Shader (Attribut `bob`) – keine Matrix-Updates, keine Allokationen; 2 Zeichnungen je Insel |
| Flache Oberseite | Relief 1–2 m, Fels nur bei > 30° Steigung | Großformen: 1–4 Felsrücken/Kuppen je Insel (2–3,3 m nach der Begrenzung) mit steiler Seite; freiliegender Fels über das Attribut `rocky` mit derselben Schichtfolge wie die Bruchwände; Felsblöcke (Heimatinsel 7) mit Collider-Hülle im Trimesh |
| Einheitliche Unterseite | Lagen ähnlich hell, starke Abdunklung nach unten | Kalk- und Sandsteinlagen deutlich heller, Helligkeit je Lage, Moos auf Absätzen, Flechten, Tropfspuren; Silhouette mit tiefen Einschnitten (wachsen nach unten) und zwei Absätzen statt Tropfenform; Ranken mit Laub an der Bruchkante; wärmere Aufhellung von unten |
| Pixel-7-Budget | Kronen-Büschel und Grasbüschel | Touch-Geräte: Kronen-Büschel gröber (Ikosaeder Stufe 0), 60 % Grasbüschel, weniger Ranken |
| Rinnsal (optional) | – | Quelle an der höchsten Bruchkante der Heimatinsel, frei fallendes Band (16 m), Streifen laufen im Shader; 1 Zeichnung, keine Textur |

### 18.2 Gameplay-Absicherung
- Steigungsbegrenzung auf dem Netz: je Kante (27°) und je Dreieck (34°), **nur absenken**, Schutzzonen und Rand stehen fest
  → Unit-Test `artTerrain`: alle Inseln < 42° (Figur klettert bis 50°), Bauplätze/Herzstein/Start auf alter Höhe.
- Felsblöcke nur außerhalb der ebenen Kerne der Schutzzonen (rIn + 2,2 m), Bäume weichen ihnen aus; Collider = grobe Hülle,
  etwas kleiner als die Darstellung.
- E2E „Inselform“: Bauplätze eben, Figur läuft in 6 Richtungen über 12 m.

### 18.3 Iterationen
1. Saum, Trümmer neu, Felsrücken, lebendigere Unterseite, Touch-Sparstufe – Selbstkritik: Rinnsal fehlt, Trümmer noch kegelig,
   Fels auf den Rücken zu glatt.
2. Rinnsal, hellere Lagen, blockigere Trümmer, Ranken ruhiger – Selbstkritik: Rinnsal-Streifen als Zickzack, Naht unter dem
   Grasrand, keine Felsblöcke auf der Heimatinsel.
3. Erdkante und Wand in einem Gitter, Felsblöcke auch auf der Heimatinsel – Selbstkritik: Draw-Calls über Budget (523), Blöcke
   wirken wie Grashügel.
4. Blöcke in die Trümmer-Zeichnung eingebacken (515 Draw-Calls), Moos auf Blöcken gedämpft.
5. Steigungsbegrenzung ohne Allokationen und mit vorab berechneten Kantenlängen/Basis-Gradienten (Heimatinsel 150 → 60–90 ms).

Collage: `docs/qa/grafik-shots/iteration-collage-r3.jpg` (Alter Stil | Runde 2 | Runde 3; Totale, Unterseite, Spielsicht,
Trümmer nah).

### 18.4 Messung Runde 3
SwiftShader-WebGL2 ohne GPU, Maschine geteilt – Startzeiten schwanken stark (Pixel 7 kalt zwischen 8 und 23 s, in Runde 2 7–25 s).

| Wert | alt | Runde 2 | Runde 3 |
|---|---|---|---|
| Draw-Calls Totale | 485 | 514 | 515–519 (Budget ≤ 520) |
| Dreiecke Totale Desktop | 129 k | 316 k | 323–328 k (≤ 400 k) |
| Dreiecke Totale Pixel 7 | 129 k | 316 k | 269 k (≤ 300 k, Touch-Sparstufe) |
| CPU-Bildzeit Totale Desktop | 3,8–4,7 ms | 3,9–6,1 ms | 4,5–5,8 ms |
| CPU-Bildzeit Totale Pixel 7 (4× Drossel) | 21–22 ms | 23–38 ms | 22–27 ms |
| Start Desktop kalt / warm | 2,4 s | 3,6–4,7 / 3,2–3,5 s | 3,9–4,5 / 3,6–3,9 s |
| Start Pixel 7 kalt / warm | 7,8–9,5 s | 7,2–25 / 5,8 s | 8,4–23 / 5,8–7,7 s |
| gzip Hauptpaket / Stil-Paket | 2 080,4 kB | 2 081,8 / 20,1 kB | 2 081,9 / 24,1 kB |

Ehrliche Einordnung: Der Kaltstart auf schwachen Geräten bleibt der teuerste Punkt (Texturen backen, Shader übersetzen, Netze bauen);
der Textur-Cache hilft beim zweiten Start. Gerätetest auf einem echten Handy steht aus.

## 19. Runde 4: Gebäudeformen und Materialwirkung (umgesetzt, `?art=neu`)

Ziel: Bauwerke, Herzstein, Bauplätze, Steg und Wasserfall in der Formsprache „handgebaut, zusammengebastelt“: **Stein gründet,
Holz trägt, Eisen hält, Messing ist Mechanik, Glimmen ist der Farbakzent der Variante**. Mauerwerk und Maserung trägt die
Textur, die Geometrie trägt die Silhouette (wenige markante Teile statt vieler kleiner). Gegner und Figur bleiben unverändert.

### 19.1 Werkstoff-Atlas (Technik)
- Holz, Stein, Messing, Eisen, Fels, Tau und Segeltuch liegen in **einer** Textur (4 × 2 Zellen, je 256 px; große Texturen
  verkleinert), dazu eine Zelle „Glimmen“ ohne Textur (leuchtet in der Vertex-Farbe). Jedes Teil trägt seine Zelle im Attribut
  `cell` (`src/art/atlas.ts`). Abtastung mit eigenen Ableitungen (keine Mip-Naht), Normalen-Rahmen aus der ungekachelten UV.
- Ergebnis: **eine Baustufe = ein Zeichenaufruf** (vorher einer je Werkstoff). Der Geschützturm nutzt den Atlas ebenfalls.
- Im Shader: Holz verwittert (heller, leicht grau), Moos in den Fugen nach oben zeigender Stein-/Felsflächen, Metalle halb matt
  (ohne Umgebungsbild wirken volle Metalle im Schatten schwarz).
- Touch-Sparstufe: feine Fasen (≤ 2 cm) als schlichte Quader (12 statt 44 Dreiecke).

### 19.2 Entwürfe (je mit Begründung der eigenen Form)
Alle Modelle halten die Schnittstelle `ModelGeo` (vier Baustufen, gleiche Drehpunkte und Knoten): Bauanimation (Stufen mit
Überschwingen), Gerüst, Abriss-Trümmer, Treffer-Effekte, Lebensbalken und alle Animationen laufen unverändert.
Geister-Vorschau bleibt die schlichte alte Form (bewusst: Lesbarkeit im Baumodus).

| Bauwerk | Entwurf | Eigene Form, weil … | Farbakzent |
|---|---|---|---|
| Windrad | „Bockmühle“: verbrettertes, nach oben verjüngtes Mühlenhaus mit Schindelkragen auf vier Steinfüßen, darüber der offene Bock mit Leiter, Plattform mit Geländer, Haube mit Schindeldach, vier Gitterruten mit Tuchsegeln, Sterz mit Windfahne | … die hohe, offene Silhouette mit großem Kreuz als einziges Bauwerk „Wind“ liest; unten schwer, oben leicht | Nabenring, Laterne, Naht am zweiten Kranz |
| Generator | „Glutkessel“: gemauerter Feuerkasten mit Ecksteinen und Feuertür (Bullauge), liegender genieteter Kupferkessel in Holzsätteln, hoher Eisenschlot mit Funkenhut, Schwungrad seitlich am A-Bock, Holzstapel; Kniff: stehender Druckkessel | … er als einziges Bauwerk waagrecht-massig ist (Kessel + Schlot = „hier brennt etwas“) | Glimmspalt über der Feuertür, Nabe des Schwungrads |
| Kraftmast | „Steinmann mit Klaue“: dreilagiger Feldsteinhaufen, Kantholzmast mit Streben, Tau-Bunden und Eisenbändern, Messingklaue mit drei Fingern hält den schwebenden Kristall | … er die schmalste, spitzeste Silhouette ergibt | Ring unter der Klaue, Kristall |
| Truhenhaus | „Speicher“: Bruchsteinsockel, Fachwerk mit Bohlenwänden und Kopfbändern, steiles Bretterdach mit Überstand, beschlagene Tür, Gittertür hinten (Fächer-Glimmer), Truhe, Ladebaum mit Tau und Kiste | … es das einzige Haus ist – „hier wird verwahrt“ ohne Symbol | Laterne über der Tür, Glimmer |
| Hagelturm | „Mörserbastei“: gedrungene Feldsteintrommel, Kragsteine mit umlaufendem Holzgang und Tau-Geländer, Daubentrommel mit Eisenbändern, Messing-Drehkranz, drehbare Lafette mit fünf aufgeweiteten Mörserrohren | … er breit-niedrig mit „Stacheln“ nach oben wirkt, klar getrennt vom Geschützturm (liegende Läufe) | Drehkranz, Mündungsringe |
| Geschützturm | unverändert aus Runde 1 („Fasswall-Kanone“), jetzt im Atlas | – | Glimmband |
| Gerüst | geschälte Stangen mit Taubunden, Bohlenböden, Leiter, Rolle mit Eimer, je Typ passend zum Collider | … es zur Bauweise der Bauwerke gehört | – |
| Bauplatz | „Fundament“: sechs behauene Deckplatten mit Messing in den Fugen, geböschte Mauer nach unten (so tief, wie der Hang verlangt), Fußsteine, wo das Gelände unter die Platte fällt, Stützsteine, wo es dahinter ansteigt | … der Platz sichtbar im Gelände verankert ist (kein Teller, keine Mulde) | Messingrand, Kraftlinien-Bänder |
| Herzstein | „Krone im Steinring“: gestufter Sockel (grobe Feldsteine, behauene Lage, Deckplatte mit Messingring und Glimmfugen), Messingschale, vier patinierte Bronzeklauen mit Eisenbünden und oberem Ring als offene Krone, großer unregelmäßig facettierter Kristall mit drei Nebenkristallen, flache Wurzeln am Sockel | … er Mittelpunkt und Ziel aller Angriffe ist: die Krone ist von überall erkennbar | Kristall (Farbe folgt den HP wie bisher) |
| Steg | „Bohlensteg auf Kragbalken“: Widerlager aus Feldsteinen, ungleich breite Bohlen, Streben mit Eisenschuhen, Messing-Startschiene, Drehteller, Fangbügel, Poller mit Tau, Mast mit Laternenarm, Werkzeugkiste, Windsack | … der Steg aus der Inselkante wächst statt aufgesetzt zu wirken | Signallaterne |
| Wasserfall (Knoten E) | Lippe aus Felsbrocken, Band mit feinen, versetzt fallenden Fäden (Shader), unten zerstäubt, Gischt als drei weiche Bälle | … das Wasser über eine echte Kante fällt statt als Fläche zu hängen | – |

Herzstein: Puls, HP-Farbe, drei Rissstufen und Trefferblitz laufen unverändert; der Lichtball um den Kristall entfällt im neuen
Stil (verdeckte die Facetten), das Eigenleuchten ist gedämpft.

### 19.3 Gelände an Bauplätzen und Trümmer
- Bauplätze: innerhalb der Schutzzone exakt eben auf der Höhe der Mitte, Übergang 2,5 m (vorher folgte der Platz dem alten,
  leicht schrägen Gelände; das neue Relief ringsum ließ ihn eingesunken wirken). Höhe der Mitte unverändert (Unit-Test).
- Trümmer an der Bruchkante: **1–3 markante mittlere Brocken** nah an der Kante plus wenige kleine (vorher 2 große, 4 mittlere,
  6 kleine je Kante); rund um die Insel 3 statt 5 kleine.

### 19.4 Fehlerbehebung im Hauptcode
- Windrad: Der Rotor wurde beim Einhängen der Baustufen an die Wurzel umgehängt und saß am Boden. Jetzt bleibt er am Kopf
  (`baseView.ts`, gilt auch im alten Stil).

### 19.5 Iterationen
1. Atlas, alle Bauwerke, Herz, Fundamente, Steg, Wasserfall – Selbstkritik: Windrad wie ein Bohrturm (offen, dunkel), Herz als
   gelber Lichtball mit schwarzen „Spinnenbeinen“, Metalle im Gegenlicht schwarz, Bauplätze in Mulden, Pixel 7 bei 311 k.
   → Mühlenhaus mit Schindelkragen, größere Haube, Rotor-Fehler behoben, ebene Bauplätze mit Stützsteinen, Touch-Sparstufe (289 k).
2. Herz ohne Lichtball, facettierter größerer Kristall, höhere Bronzekrone, flache Wurzeln; Holz verwittert, Moos in Steinfugen,
   Metalle halb matt; Wasserfall mit feinen Fäden; Holzstapel am Kessel – Selbstkritik: Kristall noch etwas flach gelb (folgt
   der HP-Farbe), Moos aus der Ferne kaum sichtbar, Gerüst schlicht.

Collage: `docs/qa/grafik-shots/iteration-collage-r4.jpg` (Alter Stil | Runde 4; Totale, Herzstein nah, Gebäudegruppe,
Spielsicht); Einzelansichten `neu-webgl-desktop-nah*.jpg`, `-herz`, `-gruppe2`, `-steg`, `-wasserfall`; Zwischenstand
`r4-iteration1.jpg`. Gerüst: `GERUEST=1` (Hagelturm im Bau).

### 19.6 Messung Runde 4
SwiftShader-WebGL2 ohne GPU, Maschine geteilt (Bildzeiten schwanken je nach Last um den Faktor 2).

| Wert | alt | Runde 3 | Runde 4 |
|---|---|---|---|
| Draw-Calls Totale | 489 | 515–519 | **420–425** (Budget ≤ 520) |
| Dreiecke Totale Desktop | 129 k | 323–328 k | 366–372 k (≤ 400 k) |
| Dreiecke Totale Pixel 7 | 129 k | 269 k | 289–291 k (≤ 300 k) |
| CPU-Bildzeit Totale Desktop | 4,5 ms | 4,5–5,8 ms | 4,8–5,8 ms (unter Last bis 9 ms) |
| Start Desktop kalt / warm | – | 3,9–4,5 / 3,6–3,9 s | 6,8–7,2 / 5,1–7,2 s (Maschine stark belastet) |
| gzip Hauptpaket / Stil-Paket | – | 2 081,9 / 24,1 kB | 2 062,0 / 34,5 kB |

Dreiecke je Bauwerk (Desktop): Windrad ~6,1 k, Glutkessel ~4,6 k, Kraftmast ~2,0 k, Speicher ~3,9 k, Mörserbastei ~3,7 k,
Herzstein ~3,0 k, Fundament ~1,1–1,7 k, Steg ~3,2 k (alt: 0,4–0,8 k je Bauwerk).

## 20. Runde 5: Gegner, Figur, Herzkristall, Moos, Geist, Steuerpult

Alles nur hinter `?art=neu` (Hooks `enemies`, `player`, `helm`, `bench`, `heartStoneMaterial`, Geist über `buildingGeo`/
`buildingMats`). Ohne Schalter bleiben Modelle und Hauptpaket unverändert.

### 20.1 Abgleich mit dem Original
Im Vorbild sind die Gegner Flugmaschinen und Flugwesen, die Figur ist ein menschlicher Inselbewohner mit Gleiter bzw.
Rückentriebwerk (soweit aus Beschreibungen bekannt; genaue Gestalt der Gegner und der Figur: **unbekannt**, nicht genutzt).
Übernommen wird nur die Spielfunktion: Gegner auf große Distanz nach Typ unterscheidbar, Spielerfigur von hinten lesbar,
Herzstein als zentrales Lebens-Signal. Formen, Farben und Figur sind eigene Entwürfe (ESSENCE 6.5).

### 20.2 Neue Formen

| Asset | Neudesign | Technik | Dreiecke / Draw-Calls | eigene Form, weil … |
|---|---|---|---|---|
| **Schwärmer „Sichelspindel“** | fünfkantige Spindel, zwei nach hinten und oben geschwungene Sichelklingen mit Segelhaut, Rücken- und Heckdorn, Kinnkiel; türkises Auge und Leuchtnähte an den Klingenkanten | Bausatz → Atlas mit kaltem Randglanz, InstancedMesh (Körper + Leuchtteile) | ~0,4 k / 2 für alle | … ein Halbmond mit leuchtendem Punkt von vorn, oben und von der Seite als „klein, schnell, scharf“ lesbar ist und keine Flugzeug- oder Tiergestalt nachahmt |
| **Bomber „Schuppenträger“** | gedrungener Sechskantrumpf mit Spanten, drei überlappende violette Panzerschuppen (Buckel), hängende Stummelflügel mit Endscheiben, Heck-Schubkragen mit drei Leitdornen, zwei Bugzangen; violette Kiemen, Auge und Kragenglut, Bombenschacht türkis wie die Bomben | wie oben | ~1,1 k / 2 für alle | … der Buckel mit Zangen und hängenden Flügeln eine schwere, fremde Maschine zeigt, die sich in Größe, Umriss und Farbakzent (violett statt türkis) klar vom Schwärmer abhebt |
| **Figur „Bastler“** | erwachsene Proportionen (Kopf ≈ 1/7), Hemd mit gekrempelten Ärmeln, gewölbte Lederschürze mit Latz und Tasche, Werkzeuggurt (Hammer, Schlüssel, Taschen), Lederkappe mit Schutzbrille, Schal mit Knoten und Enden, Rückentriebwerk aus zwei Messingkesseln im Holzgestell, zwei Flammen; Augen, Brauen leicht gehoben | Atlas, fünf Teile (Körper, 2 Beine, 2 Arme) mit Gelenkposen | 3,4 k / 5 (alt 10) | … Handwerkerkleidung + Doppelkessel eine eigene, von hinten sofort lesbare Silhouette ergeben, passend zur Bauwelt |
| **Herzkristall** | inneres Leuchten (Kern hell, Rand farbig), Verlauf von tiefer Glut unten zu hellem Licht oben, Facetten je Fläche unterschiedlich hell, einzelne Facetten blitzen nacheinander auf | Node-Material, liest `emissive` der HeartView (Lebensfarbe bleibt das Signal) | wie Runde 4 | — |
| **Geister-Vorschau** | „Bauplan-Lichtbild“: das neue Modell in Endlage, durchscheinend in der Variantenfarbe, Kanten hell (Fresnel), langsam steigende Rasterlinien, keine Kantenlinien mehr | Node-Material, Geometrie aus den Baustufen | je Gebäude 1 | — |
| **Steuerpult** | Kartentisch auf Feldstein-Fuß, geschnitzter Pfosten mit Messingbändern, Kompass-Kuppel, Seitenrad (Messingkranz, Holzspeichen, gedrechselte Griffe), Mast mit Rah und Wanten, geflickte Segel | Atlas | 1,2 k + 0,7 k + 2 × 0,1 k / 4 | … Pult + Mast das Motiv „die Insel ist ein Schiff“ tragen |
| **Werkbock** | dicke Bohle auf gespreizten Rundholz-Böcken, Schraubstock, Bauplan mit Rolle und Stein, Werkzeug | Atlas | 0,8 k / 1 | — |
| **Moos** | auf Stein und Fels fleckig (Weltlage-Muster) schon ab schrägen Flächen, satter und dunkler als die Wiese; im Atlas zusätzlich in den Fugen | Shader (kein Zusatz-Draw-Call) | — | — |

**Gegner-Bausatz** (`src/art/enemyArt.ts`): `spindle`, `rib`, `scale` (Panzerschuppe), `blade` (Sichelklinge), `spike`,
`membrane`, `plate`, `GlowParts` (Nähte, Augen, Ringe), `finishFoe`, `foeMaterial`, Palette `FOE`. Damit lässt sich der Boss aus
M7 nach dem Merge aus denselben Teilen bauen (Körper + Leuchtteile, Trefferzonen als eigene Leucht-Geometrien).

**Treffer und Zerstörung:** unverändert – Leuchtteile tragen die Instanzfarbe (Treffer-Aufblitzen, Schacht an/aus),
Zerstörung über die bisherigen Partikel und Blitze. **Keine Piloten**, keine Kanzel.

**Posen der Figur** (`ART.figure`): Laufen = Bein- und Armschwung gegenläufig, Stärke nach Laufanteil (gleiche Schrittphase
wie das Wippen); Sprung/Fall = Beine angezogen bzw. gestreckt, Arme leicht seitlich; Triebwerk = Beine hängen nach hinten,
Arme ausgestellt. Übergang Boden ↔ Luft weich (8/s). Bauen hat keine eigene Animation (wie bisher).

### 20.3 Iterationen
1. Bausatz, beide Gegner, Figur, Kristall-Material, Geist, Pult, Werkbock, Moos – Selbstkritik: Gegner hell-silbrig (Randglanz
   über ganze Flügel), Akzente auf Distanz unsichtbar, Schwärmer von der Seite wie ein Düsenjäger, Kristall weiß ausgebrannt mit
   Pixelrauschen, Schürze als flaches Brett, Gesicht leer, Geist fehlte (kein freier Bauplatz in der Aufnahme).
2. Feindkörper dunkler, Randglanz nur an der Kante, Klingen biegen sich zur Sichel nach oben, breitere Leuchtnähte, Bomber mit
   violetten Kiemen; Kristall satter, Facetten-Hash je Fläche (kein Rauschen); gewölbte Schürze, Augen und Brauen; Moos
   fleckig auf Fels. Selbstkritik: Bomber-Akzent auf sehr große Distanz noch schwach, Moos auf alten Fundort-Steinen
   (`kniffFinds`, noch alter Stil) fehlt, Bomber nah meist von vorn/unten zu sehen.

Collage: `docs/qa/grafik-shots/iteration-collage-r5.jpg` (alt | neu; Gegnergruppe im Kampf, Gegner nah, Figur von hinten,
Spielsicht, Herzstein nah); Zwischenstand `r5-iteration1.jpg`; Einzelansichten `neu-webgl-desktop-figurvorn`, `-figurlauf`,
`-figurjet`, `-herzschwach` (wenig Leben), `-geist`, `-pult`.

### 20.4 Messung Runde 5
SwiftShader-WebGL2, Maschine geteilt (der alte Stil lag beim selben Lauf bei 8,7 ms statt sonst 4,5 ms).

| Wert | alt | Runde 4 | Runde 5 |
|---|---|---|---|
| Draw-Calls Totale | 489 | 420–425 | **386–387** (Budget ≤ 520; Figur 5 statt 10) |
| Dreiecke Totale Desktop | 129 k | 366–372 k | 378 k (≤ 400 k) |
| Dreiecke Totale Pixel 7 | 129 k | 289–291 k | **298,7 k** (≤ 300 k – knapp, nächste Runde Sparstufe für Figur/Pult auf Touch) |
| CPU-Bildzeit Totale Desktop | 8,7 ms (unter Last) | 4,8–5,8 ms | 10,5–11,3 ms (unter Last, gleiches Verhältnis wie Runde 4) |
| gzip Hauptpaket / Stil-Paket | – | 2 062,0 / 34,5 kB | 2 082,6 / 40,9 kB (Hauptpaket inkl. main-Stand 154de09) |

Gegner: Schwärmer 0,4 k, Bomber 1,1 k (je Körper + Leuchtteile, instanziert, 2 Draw-Calls je Typ wie bisher).

## 21. Runde 6: Touch-Sparstufe, Herzkristall-Tiefe, Fundort-Steine, Bomber, Ferninseln als Bruchstücke

Alles weiter nur hinter `?art=neu`.

### 21.1 Abgleich mit dem Original
Im Vorbild schweben viele kleinere Inseln um die Spielerinsel. Ob sie dort als Bruchstücke mit passenden Kanten gestaltet sind, ist
**unbekannt** und wurde nicht nachgebildet. Übernommen wird nur das Spielgefühl einer weiten, schwebenden Inselwelt. Bruchebenen,
Gegenstücke, Wurzeln und Schräglage sind eigener Entwurf (Wunsch des Product Owners: „echte Landschaft, in Stücke zerbrochen“).

### 21.2 Änderungen

| Punkt | Umsetzung | eigene Form, weil … |
|---|---|---|
| **Touch-Sparstufe** | Messung je Teil (`triBreakdown`): Wolken waren mit 72 k der größte Posten. Auf Touch eine gröbere Puff-Kugel (42 statt 80 Dreiecke, der Rand blendet ohnehin aus), Figur und Pult mit weniger Segmenten, Steuerrad ohne Griff-Drechselung. Desktop unverändert. | — |
| **Herzkristall** | 8 statt 6 Facetten-Seiten, 7 Profilringe. Jede Facette hat eine eigene Helligkeit (je nach Fläche und Blickwinkel). Ein innerer Kern mit Parallaxe: Der Blickstrahl wird 0,6 m ins Innere verlängert, sodass beim Umschauen eine leuchtende Säule wandert. Kantenlicht nur an echten Facettenkanten (Baryzentrik plus Maske, fast ebene Diagonalen bleiben dunkel). Der Verlauf geht von satter Tiefe (Rot betont) zu hellem Licht. Alles wird über `emissive` eingefärbt, die Lebensfarbe bleibt das Signal. | Schliff mit Kern ist eigener Entwurf |
| **Fundort-Steine** | Felsnase K1, Kerbwand und Moospolster aus dem Atlas, Formen unverändert (Collider und Wege bleiben). Der Moosfels K2 wird zum zerklüfteten Block mit schräger Bruchfläche, Moospolster und drei Steinen am Fuß. | … ein gebrochener Block mit Polster wie ein Stück der Insel wirkt, nicht wie ein Würfelkörper |
| **Bomber** | Violetter Leucht-Rückenkamm über den drei Panzerschuppen, dickere Flankennähte, kräftigeres Violett. Die Flügel hängen flacher (13° statt 22°), mit kleinen, gepfeilten Endscheiben. Die Naht an der Flügelvorderkante folgt jetzt dem Flügel (vorher schwebte sie daneben). | — |
| **Figur, Triebwerk** | Fehler behoben: Die Düsenflammen saßen nach der Drehung in den Kesseln. Jetzt hängen sie unter den Düsen. | — |
| **Ferninseln** | Eine fast senkrechte, leicht gezackte Bruchebene schneidet jede Ferninsel. Der Hauptteil endet an einer glatten Bruchwand mit durchlaufenden Schichten. Bei jeder zweiten Insel (nicht auf Touch) schwebt das abgesprengte Gegenstück daneben, gleiche Bruchkante, versetzt, gekippt und abgesenkt: Die Teile passen erkennbar zusammen. Aus der Bruchwand hängen acht abgerissene Wurzeln. Dazu je Insel Schräglage (±6°), Tiefe 45–105 % (Scholle bis Brocken), breitere bzw. blockigere Körper, 2–3 Felszapfen. Kein zusätzlicher Draw-Call. | … Bruchebene plus Gegenstück eine zerbrochene Landschaft erzählen, statt gleichförmiger Kreisel |
| **Schräge Schichten** | Alle Inseln: Gesteinsschichten je Insel geneigt (Heimat 3°, Ankerinseln bis 8°, Ferninseln bis 16°). | — |

### 21.3 Iterationen
1. Sparstufe, Kristall mit Kantenlicht und Kern, Fundort-Steine, Bomber-Kamm, Bruchebenen, Gegenstücke, Wurzeln. Selbstkritik:
   Kristall hell-beige (Kern zu breit, zu viel Weiß, ACES entsättigt), Flammen unsichtbar (saßen in den Kesseln), Gegenstück
   verdeckt hinter dem Hauptteil, Ferninseln unten noch kegelig, Moosfels-Szene von Bäumen verdeckt.
2. Kern schmal und gesättigt, Körper satter, Kantenlicht in Lebensfarbe. Flammen behoben, Figur-Triebwerk-Aufnahme nah.
   Gegenstück mit mehr Abstand, stärker gekippt und abgesenkt. Körper der Ferninseln variabel (Tiefe, Blockigkeit, Zapfen),
   dickere Wurzeln. Bomberflügel flacher, Naht folgt dem Flügel. Selbstkritik: Die Bomberflügel wirken von unten noch als große
   dunkle Fläche, die Wurzeln sind auf große Distanz kaum zu sehen. Die Ankerinseln (spielbar) bekommen nur schräge Schichten,
   keine Bruchebenen, weil Collider und Wege bleiben müssen.

Collage: `docs/qa/grafik-shots/iteration-collage-r6.jpg` (alt | neu bzw. r5 | r6; Totale, Ferninsel, Herzstein nah, Fundort K1,
Bomber Seitenansicht, Figur mit Triebwerk). Zwischenstand: `r6-iteration1.jpg`. Neue Szenen: `fern` (`fern1–3`, `fern1b–3b`),
`fundort` (`fundort`, `moosfels`), `bombernah`. Mit `TRIS=1` wird die Dreiecks-Aufteilung je Teil ins Log geschrieben.

### 21.4 Messung Runde 6
SwiftShader-WebGL2. Die Maschine war bei der Bildzeit-Messung stark belastet (Last 8–10 auf 4 Kernen), die Bildzeiten taugen
nur als Verhältnis.

| Wert | alt | Runde 5 | Runde 6 |
|---|---|---|---|
| Draw-Calls Totale | 491 | 386–387 | **385–386** (≤ 520) |
| Dreiecke Totale Desktop | 131 k | 378 k | 381–387 k (≤ 400 k) |
| Dreiecke Totale Pixel 7 | 129 k | 298,7 k | **264,1–264,2 k** (≤ 270 k) |
| CPU-Bildzeit Totale Desktop (unter Last) | 30,3 ms | – | 36,6–38,0 ms (Verhältnis zu alt wie in Runde 5) |
| gzip Hauptpaket / Stil-Paket | – | 2 082,6 / 40,9 kB | 2 083,1 / 43,0 kB |

Pixel 7 je Teil (sichtbar plus Schattenwerfer): Atlas-Bauten 49 k (Schatten), Wolken 38 k (vorher 72 k), Unterseiten 22 k,
Grasbüschel 12 k, Gelände 16 k, Bäume 16 k.

## 22. Runde 7: Bomber-Unterseite, Edelstein-Kristall, Figur im Gegenlicht, Bruchkanten der Ankerinseln, Ferninsel-Wurzeln

Alles nur hinter `?art=neu`. Collider, Wege und Spielwerte sind unverändert (`src/systems`, `src/config`, `tests/sim` nicht
angefasst).

### 22.1 Umsetzung
- **Bomber** (`enemyArt.ts`): Der Flügel ist keine Kiste mehr. Er ist ein gepfeiltes, flaches Prisma (`flatPrism`, Umriss mit
  Einkerbung an der Hinterkante). Unten tragen vier Spanten-Rippen und zwei hängende Bauchschuppen die Form, oben liegt eine
  Schuppenreihe, an der Spitze sitzt eine Sichel-Endflosse statt des Bretts. Der Schacht-Rahmen ist durch einen flachen Bauchkiel
  mit drei Spanten und einer Heckschuppe ersetzt. Der türkise Schacht ist jetzt ein schmaler Leuchtschlitz im Kiel, die
  Flügelnaht folgt der Pfeilung. Die Bomber haben eigene, hellere Töne (`BOM`). Das Feindmaterial bekommt Fülllicht
  (`lift` 1.0), weniger Metall (`metal` 0.2) und einen breiteren kalten Randglanz (`rimPow` 4, `rimK` 0.7).
- **Atlas-Material** (`atlas.ts`): neue Optionen `rimPow`, `rimK`, `lift` (Eigenhelligkeit aus Albedo × Vertexfarbe) und
  `metal`. Die Standardwerte bleiben wie bisher, der Cache-Schlüssel enthält alle Optionen.
- **Herzkristall** (`heartArt.ts`): Die Facettenhelligkeit springt hart (pow 3 statt 2, Bereich 0,03–1,1). Der Kern ist eine
  harte Lichtsäule, die über `refract` an jeder flachen Facette versetzt erscheint und dadurch an den Kanten bricht. Dazu kommen
  ein weicher Hof, innere Lichtsplitter (Hash des Blickstrahls), helle warmweiße Kanten und ein transluzenter Rand
  (Fresnel pow 2, golden). Die Diffusfarbe ist dunkler, damit nichts lackiert wirkt. Die Lebensfarbe bleibt das Signal.
  Die umgedrehte `smoothstep`-Grenze des Kernbands ist durch `1 - smoothstep` ersetzt.
- **Figur** (`playerArt.ts`): eigenes Atlas-Material mit warmem Randlicht (`#ffd6a0`, pow 2,5, ×0,9) und Fülllicht 0,24.
  Hemd, Hose und Leder sind eine Stufe heller.
- **Ankerinseln und Heimat** (`islandArt.ts`, nur Darstellung):
  - 2–3 Bruchflächen je Insel: Das Wandband unter der Erdkante wird in einem Winkelbereich auf eine senkrechte Ebene
    zurückgesetzt (bis 9 % des Radius). Die Erdkante bleibt stehen und wird so zum Überhang.
  - Abgeplatzte Schollen unter dem Rand: unregelmäßiges 5- bis 6-Eck oben, darunter spitz zulaufender Fels, leicht nach
    außen gekippt.
  - Abgerissene Wurzeln an den Bruchflächen.
  - Alles liegt in der Unterseiten-Geometrie: kein zusätzlicher Draw-Call, kein Collider. `rockVertices` und
    `colliderVertices` werden wie bisher aus `bodyAt` bzw. dem Gelände gebaut.
- **Ferninseln**: Wurzeln dicker (0,45–0,75 m), heller (warmes Ocker), mit Knicken statt gerader Zapfen. Dazu kommen Moosbärte
  und 6 weitere Stränge rundum unter dem Rand, damit sie aus jeder Richtung sichtbar sind. Auf Touch haben die Stränge
  3 Kanten und 3 Abschnitte (Desktop 4 und 5).

### 22.2 Iterationen und Selbstkritik
1. **Iteration 1** (`r7-iteration1.jpg`):
   - Der Bomberflügel war zwar geformt, blieb im Gegenlicht aber schwarz. Erst Fülllicht und weniger Metall machten Schuppen
     und Rippen lesbar.
   - Kristall: Die erste breite Kernsäule wusch den Stein weiß aus (die Brechung zieht jeden Frontpunkt zur Achse). Mit
     schmaler Säule (exp −140 r²) ist der Kern als gebrochene Lichtsäule sichtbar.
   - Die Figur ist im Gegenlicht deutlich heller.
   - Die Schollen der Ankerinseln waren anfangs Quader und standen zu stark gekippt. Ihre Oberseiten erschienen in der Totalen
     als grüne Moosflächen an der Wand.
2. **Iteration 2**:
   - Schollen als spitz zulaufende Vielecke, weiter in die Wand gesetzt, flacher gekippt, mit felsfarbener Oberseite.
   - Ferninsel-Wurzeln mit Knicken: lesen sich als Wurzeln, nicht als Zapfen.
   - Touch-Sparstufe für die Stränge.
   - Flügel ohne `ExtrudeGeometry`: Mit ihr wuchs das Hauptpaket um 6 kB gzip.
   - Offen: Die Bruchflächen der Ankerinseln sind auf Distanz nur schwach zu sehen, weil der begehbare Rand und die Erdkante
     bleiben müssen. Die Schollen sind in der Totalen eher Detail als Silhouette. Am Kristall wirkt die Kernsäule aus einem
     Blickwinkel noch etwas glatt.

Collage: `docs/qa/grafik-shots/iteration-collage-r7.jpg` (r6 | r7; Bomber Seite, Herzkristall Detail, Figur im Gegenlicht,
Totale, Unterseite Heimat, Ferninsel).

### 22.3 Messung Runde 7
SwiftShader-WebGL2 unter Last.

| Wert | Runde 6 | Runde 7 |
|---|---|---|
| Draw-Calls Totale | 385–386 | **385–386** (≤ 520) |
| Dreiecke Totale Desktop | 381–387 k | 385,1 k |
| Dreiecke Totale Pixel 7 | 264,1–264,2 k | **266,3 k** (≤ 270 k) |
| gzip Hauptpaket / Stil-Paket | 2 083,1 / 43,0 kB | 2 083,1 / 45,0 kB |

Pixel 7 je Teil: Unterseiten 23,4 k (vorher 22 k), alles andere unverändert.

## 23. Runde 8: Bernstein-Facetten, Bruchkanten in der Silhouette, Touch-Spielraum

Alles nur hinter `?art=neu`. Collider, Wege und Spielwerte sind unverändert.

### 23.1 Umsetzung
- **Herzkristall** (`heartArt.ts`): Das Material ist neu aufgebaut. Alle Werte hängen nur noch von der Facette ab: gerundete
  Normale (Zufallswert je Fläche) und der Blick zur Steinmitte. Es gibt keine pixelabhängigen Terme mehr (Kernsäule, Hof,
  Höhenverlauf, Fresnel-Rand entfallen). Dadurch ist jede Facette eine klar abgegrenzte, gleichmäßige Fläche.
  - Der Facettenton ist stufig (`smoothstep` auf den Zufallswert) zwischen tiefem Rotbraun und Honig-Gold, nach oben etwas
    heller.
  - Die Glut ist warm und gedämpft und erscheint nur auf Facetten, die dem Betrachter zugewandt sind (`ndv⁵`): Licht tief im
    Inneren, nicht weiß.
  - Hell sind nur einzelne Kanten (Zufall je Facette), die Spitze und kurze Facettenblitze.
  - roughness 0,22, dunkle Diffusfarbe.
- **Randschollen** (`addDebris`, nur Darstellung): `2 + Radius/9` abgerissene Randstücke je Insel hängen mit 0,3–0,7 m Spalt
  schräg nach außen gekippt am Rand (0,32–0,56 rad). Sie sind entlang des Rands gestreckt (1,5 : 0,65) und haben eine
  Graskappe, ein Erdband und geschichteten Fels. Die gerade Bruchseite zeigt zur Insel, ein leichtes Wippen bleibt. Die
  Bruchkante zur Nachbarinsel bleibt frei.
- **Heimat: fehlendes Stück.** In einer festen Richtung (`homeGapAngle`, nicht zur Nachbarinsel) ist die Unterseite bis tief
  in den Körper senkrecht zurückgesetzt (Abbruchwand, 80 % des Randradius, ±0,5 rad). Davor schwebt ein großes, abgesprengtes
  Stück (Radius 4,6 m) mit gerader Bruchseite zur Heimat. In der Totalen ist es Teil der Silhouette. Hinweis: Der grobe
  Gleiter-Collider der Unterseite (`rockVertices`) ist unverändert und füllt die Abbruchwand weiter.
- **Grüne Schollenoberseite:** Die Felsschollen aus Runde 7 in der Unterseiten-Geometrie sind entfernt. Ihre Oberseiten bekamen
  das Moos des Felsmaterials. Die Randschollen übernehmen ihre Rolle, mit echter Graskappe.
- **Touch-Spielraum:** Grasbüschel auf Touch ×0,45 statt ×0,6. Trümmer auf Touch mit 7 Seiten und 5 Ringen (Desktop 9 und 6).

### 23.2 Iterationen und Selbstkritik
1. **Iteration 1** (`r8-iteration1.jpg`):
   - Die Facetten sind klar, wirkten zuerst aber matt-orange wie Kunststoff. Mit Honig-Gold, stufigem Ton und stärkerer Glut
     auf zugewandten Flächen wirken sie wie Bernstein/Topas.
   - Die Randschollen waren anfangs rund und saßen zu tief: grüne Kleckse an der Wand. Danach sind sie gestreckt, höher gesetzt
     und stärker gekippt.
2. **Iteration 2**:
   - Abbruchwand an der Heimat und das dazu passende Stück in derselben Richtung.
   - Randschollen nicht im Bereich der Lücke.
   - Offen: Die Kappe des großen Stücks ist eben. Randschollen auf der Kameraseite wirken eher wie Simse als wie Silhouette.
     Die Glut im Kristall ist bewusst zurückhaltend.

Collage: `docs/qa/grafik-shots/iteration-collage-r8.jpg` (r7 | r8; Herzkristall Detail, Totale, Unterseite Heimat,
Bomber/Inselrand).

### 23.3 Messung Runde 8

| Wert | Runde 7 | Runde 8 |
|---|---|---|
| Draw-Calls Totale | 385–386 | **386** (≤ 520) |
| Dreiecke Totale Desktop | 385,1 k | 386,5 k |
| Dreiecke Totale Pixel 7 | 266,3 k | **263,9 k** (Ziel ≤ 265 k) |
| gzip Hauptpaket / Stil-Paket | 2 083,1 / 45,0 kB | 2 083,1 / 44,8 kB |

## 24. Runde 9: Sturmträger, Blitzfänger, Sturmlaterne, Herzkristall mit Tiefe, Abbruchwand, Randschollen

Alles nur hinter `?art=neu`. Collage: `docs/qa/grafik-shots/iteration-collage-r9.jpg`, Zwischenstand `r9-iteration1.jpg`.

- **Sturmträger** (`carrierArt` in `src/art/enemyArt.ts`, Hook `carrier`, genutzt in `CarrierView`): langer Achtkant-Rumpf in kaltem Schiefer, Rückenreihe aus violetten Panzerschuppen mit Dornenkamm, Bauchkiel vor und hinter der Luke, Heck mit Schubkragen und drei Sichelflossen, vorn ein Kielring mit drei Fangzangen um das Kernglas. Segelwerke: Spindelgondeln mit Ansaugring, Mast und Rah, gespannte Sturmhäute (Instanzfarbe wie bisher). Luke: Panzerplatte mit Rippen und türkiser Kante. Keine Kanzel, keine Besatzung. Gleiche Teile und Drehpunkte wie `carrierModel.ts` – Zeichenaufrufe unverändert (7 in der Aufnahme, Grenze 9). Touch: 6 statt 8 Seiten, weniger Schuppen und Nähte. Ringe/Markierungen auch in Sturmstufe 3 lesbar (Aufnahme `traegersturm`).
- **Blitzfänger** (`lightningRod` in `buildingArt.ts`): Feldsteinfuß, Dreibein aus Kantholz mit Eisenbändern, Eisenmast mit Kupfermanschetten und Abspannseilen, Zickzack-Fahne in Variantenfarbe, Korb aus fünf gebogenen Kupferzinken um die Glaskugel. Liefert `orb`, `orbY` (H − 0,75) und `tips`; `BaseView` nimmt das Modell nur, wenn alle drei vorhanden sind.
- **Sturmlaterne** (`src/art/lanternArt.ts`, Hook `lanternFrame`): Bruchstein-Sockel mit Bohlendeck, Kantholzpfosten mit Kopfbändern und wechselnden Streben, eisenbeschlagene Holzkränze, Kupferhaube mit Gratleisten. Glaskammern, Lichtsäule und Hof unverändert.
- **Herzkristall:** keine Drahtkanten; Facettenton je Fläche von Tiefrot bis Honig, Glut im Inneren über den gebrochenen Blickstrahl (je Facette anders stark), warmer Fresnel-Rand, Himmelsglanz auf nach oben spiegelnden Flächen.
- **Abbruchwand der Heimat:** Der Gleiter-Collider folgt unter dem Rand der Wandebene (`facetClamp(…, onlyGap)`); Wege und begehbare Fläche unverändert. Kennwert `artInfo().homeGap.colliderExcess` (vorher mehrere Meter, jetzt ≈ 0), E2E „Abbruchwand der Heimat“ prüft ≤ 0,05 m.
- **Randschollen:** drei Arten (schräges Randstück, steil gekippt und tiefer hängend, losgebrochener Klotz weiter draußen mit Gier-Drehung und stärkerem Wippen) statt gleichförmiger Simse.

| Messwert | r8 | r9 | Grenze |
|---|---|---|---|
| Dreiecke Pixel 7 (Totale) | 263,9 k | 262,6 k | ≤ 270 k |
| Dreiecke Desktop (Totale) | 386,5 k | 381,3 k | – |
| Draw-Calls (Totale) | 386 | 382 | ≤ 520 |
| Sturmträger Draw-Calls | – | 7 | ≤ 9 |
| Sturmträger Dreiecke Rumpf/Gondel/Luke (Desktop) | – | 1 241 / 306 / 220 | – |
| gzip Hauptpaket | 2 083,1 kB | 2 120,3 kB (inkl. M7 von main) | – |
| gzip Stil-Paket | 44,8 kB | 48,3 kB | – |

## 25. Runde 10: Einstellung „Grafikstil“, Rückfall, Startzeiten, Herzkristall

- **Einstellung** Einstellungen › Grafik › „Grafikstil“: „Neu“ / „Einfach“ (Einfach = bisheriger Stil). Gespeichert als `graphics.style` (`auto` = Standard, sonst ausdrückliche Wahl) im bestehenden Einstellungsformat (kein Versionssprung: fehlende Felder werden gehärtet). Anzeige bei `auto`: „Neu (Standard)“ (bis 25.12.2026: „Einfach (Standard)“; im Testmodus „Einfach (Standard)“, siehe Vorrang). Tastatur/Gamepad (links/rechts, Bestätigen) und Touch (Tippen) wie die anderen Zeilen; jeder Schritt wählt den anderen wirksamen Stil ausdrücklich. Weicht die Wahl vom laufenden Stil ab, folgen ein Hinweis und der Knopf „Jetzt neu laden“ (sichert Einstellungen und Spielstand, entfernt `?art=…` aus der Adresse, lädt neu). Ist die Sitzung per Adresse festgelegt, sagt eine Hinweiszeile das.
- **Vorrang:** `?art=neu` / `?art=alt` → ausdrückliche Einstellung → Standard `TUNING.art.defaultStyle` = `'neu'` (**seit PO-Entscheidung 25.12.2026**, vorher `'einfach'`). Im Testmodus (`?test`) ist der Standard immer „Einfach“, damit Tests ohne Parameter auch nach dem Umstellen des Standards den alten Stil bekommen; Menüanzeige, Neuladen-Hinweis und Schritt nutzen denselben Testmodus-Standard (`SettingsEnv.artDefault`, `artDefaultStyle(testMode)`), damit die Anzeige zum laufenden Stil passt. E2E `m8-stil` prüft zusätzlich einen frischen Start ohne `?test` (leerer Speicher, Desktop und Pixel 7): `artInfo().art === 'neu'`, Anzeige „Neu (Standard)“, kein Neuladen-Knopf. Grafik-E2E laufen ausdrücklich mit `?art=neu` (m8-grafik `ART=alt` jetzt mit `?art=alt`).
- **Rückfall:** Startet der Standard-Stil „Neu“ (nicht ausdrücklich gewählt, nicht per Adresse) langsamer als `TUNING.art.fallbackMs` (15 s, gemessen als `artInfo().worldMs`: Paket laden, Texturen backen, Welt bauen), wird `graphics.styleFallback` gesetzt: ab dem nächsten Start „Einfach“, einmal Hinweis-Toast. „Reiter zurücksetzen“ behält die Messung; ausdrückliches „Neu“ gilt trotzdem.
- **Herzkristall:** Facetten zweigeteilt (etwa 45 % dunkle Innenflächen, der Rest hell), feinere Facettenunterscheidung, lichterer Fresnel-Rand, Glanzpunkte an Facettenecken nur dort, wo die Facette das Oberlicht zur Kamera spiegelt (Schwerpunktkoordinaten `bary`, keine Linien).

**Startzeit, Pixel-7-Emulation (863×360, WebGL2/SwiftShader, CI-Maschine unter Last)** – `readyMs` = Navigation bis Debug-API, `worldMs` = Start bis Welt gebaut. CDP-Drosselung wirkt nur auf den Hauptfaden, nicht auf die Back-Worker.

| CPU | Stil | Start | readyMs | worldMs | bakeMs | Backen |
|---|---|---|---|---|---|---|
| 1× | Einfach | kalt | 3 556 | 359 | – | – |
| 1× | Einfach | warm | 2 690 | 327 | – | – |
| 1× | Neu | kalt | 6 525 | 1 800 | 634 | Worker |
| 1× | Neu | warm | 5 140 | 1 250 | 66 | Speicher (11 Treffer) |
| 4× | Einfach | kalt | 7 346 | 1 420 | – | – |
| 4× | Einfach | warm | 6 810 | 1 352 | – | – |
| 4× | Neu | kalt | 17 324 | 7 021 | 1 239 | Worker |
| 4× | Neu | warm | 14 955 | 6 273 | 217 | Speicher (11 Treffer) |

Befund: Der Mehraufwand von „Neu“ liegt weniger im Backen (Speicher spart ~1 s) als im Weltbau (Geometrie-Bausätze) und im ersten Zeichnen (Shader); 4× gedrosselt ≈ +10 s bis spielbereit. Die Schwelle 15 s für `worldMs` greift damit erst bei Geräten, die deutlich langsamer sind als die 4×-Schätzung. Echte Pixel-7-Werte liefert der Playtest (`artInfo()` im Debug-Fenster).

## 26. Runde 11: Herzkristall neu angesetzt, flache Restobjekte, Startzeit

**Herzkristall – neuer Ansatz statt Farbdrehen.** Form: unregelmäßige sechsseitige Säule mit schiefer Spitze und kurzer Gegenspitze, drei kleine Nebenkristalle; die oberen Ringe sind gleichmäßig skaliert, jede Fläche ist eben (geteilte Dreiecke haben dieselbe Normale – keine Papierfalten). Licht im Shader (ein Durchgang, Touch-tauglich): Körper in der Lebensfarbe mit Verlauf innerhalb der Facette (Höhe, Achsabstand, Blickwinkel), Glutkern mit Parallaxe (gebrochener Blickstrahl analytisch gegen ein inneres Ellipsoid – der Kern liegt im Stein und wandert beim Umschauen), Fresnel-Rand, Umgebungsglanz je Facette (Himmel oben kühl-hell, Horizont warm) als Aufhellung, Himmels-Spiegelung des Standardlichts gedämpft (sonst pastellig). Geprüft nah, aus der Spielsicht (~7 m) und in der Totale: die Lebensfarbe bleibt klar ablesbar.

**Einfarbig flache Flächen im neuen Stil (Prüfung).** Gefunden: Bomben (unbeleuchtetes Ikosaeder), Explosions-Glut und Trümmer (flache Tetraeder, unbeleuchtet), Fracht-Schirme des Sturmträgers (Kegelstücke in Flachfarben), Geschosse/Leuchtspur (gewollt leuchtend, bleiben), Hagel-Granaten, Wrack und Krämerfloß der Reise-Ereignisse (alte Flachfarben-Modelle – nächster Kandidat), Markierungsringe (UI, bleiben flach). Verbessert (die drei auffälligsten):
- Bombe aus dem Gegner-Bausatz: gerippter Eisenkörper, vier Leitflossen, türkiser Glimmring, Zündkappe – beleuchtet mit dem Feindmaterial.
- Explosion: Glut als runde, unregelmäßige Brocken mit hellem Kern zur Kamera (statt flacher Dreiecke), Trümmer und Rauch als beleuchtete Brocken.
- Fracht-Schirm: acht gewölbte Tuchbahnen (Sandgelb/Rostrot, Segeltuch-Textur, durchscheinend), Saum und Fangleinen aus Seil, genagelte Bretterkiste mit Eisenecken.

**Startzeit.** Messung je Etappe (`artInfo().boot`, Hooks `artInfo().hookMs`) und CPU-Profil (`PROFILE=1`/`art` in m8-stil). Größte Posten mit `?art=neu`, 4× gedrosselt: erstes Bild (Shader-Aufbau und -Übersetzung, ~4 s, auch im alten Stil ~3 s), Heimatinsel (~1 s), ferne Inseln (7 × ~120 ms), Atlas-Zusammenbau (~0,5 s), Ankerinseln (7 × ~90 ms), Bewuchs (~0,4 s). Umgesetzt:
- Atlas: Zellen gleicher Größe zeilenweise kopieren, halbe Größe 2×2 ohne innere Schleifen (0,52 → 0,07 s).
- Ferne Inseln werden erst nach dem ersten Bild gebaut (Lage sofort, gleiche Zufallsfolge; Debug `farIslands()` baut bei Bedarf sofort).
- Ferninsel-Bruch: Schnittabstand je Ecke einmal statt bis zu viermal (Rauschen).

| CPU | Stil | Start | spielbereit r10 | spielbereit r11 | Weltbau r10 | Weltbau r11 |
|---|---|---|---|---|---|---|
| 1× | Neu | kalt | 6 525 | 7 595 | 1 800 | 2 001 |
| 1× | Neu | warm | 5 140 | 5 829 | 1 250 | 1 031 |
| 4× | Neu | kalt | 17 324 | 13 872 | 7 021 | 5 192 |
| 4× | Neu | warm | 14 955 | 12 139 | 6 273 | 4 425 |
| 4× | Einfach | kalt | 7 346 | 6 412 | 1 420 | 1 208 |

(ms, Pixel-7-Emulation, belastete Maschine – Schwankung ±15 %; die 1×-Werte liegen im Rauschen.) Offen: Geometrie der Heimatinsel und der Bauwerke im Worker bauen bzw. in IndexedDB ablegen (die Insel liefert Funktionen wie `heightAt`, daher nicht trivial), Zahl der Shader-Programme beim ersten Bild senken.

## 27. Runde 12: Kristallkern, Wolken, Reise-Ereignisse, Testhygiene

**Herzkristall.** Der Glutkern ist kleiner und gedämpft und hat keine glatte Ellipse mehr. Ein 3D-Rauschen entlang des gebrochenen Blickstrahls formt ihn zu unregelmäßigen Glutsplittern. Je Facette ist er leicht versetzt, an Facettenkanten springt er also wie in echtem Schliff (Szene `herzkante`). Dazu kommen einzelne Rissflächen (Nullflächen eines Rauschens, nur stückweise sichtbar), die am Kern aufleuchten, und dunkle Einschlüsse. Facettenkanten zeigen feine Glanzlinien nur dort, wo die Sonne spiegelt. Der Glanz wandert langsam an der Kante entlang (Funkeln statt Umriss). Die Linienbreite ist in Pixeln fest (fwidth auf der Baryzentrik, Kantenmaske aus `crystalEdges`). Aus der Spielsicht (Desktop und Pixel 7) bleibt die Lebensfarbe klar ablesbar.

**Wolken.** Statt Kugelhaufen gibt es Impostor-Puffs: Jede Instanz ist ein zur Kamera gedrehtes Viereck, gezeichnet mit `SpriteNodeMaterial`; Mitte und Größe liest es selbst aus der Instanzmatrix. Lage, Umlauf, Reise-Verschiebung und Ausblendung bleiben wie bisher.
- Textur: vorgebackener 2×2-Atlas, 256², mit Mipmaps. Er enthält vier Haufenwolken aus Kugelballen mit flacher Unterseite und ausgefransten Rändern. Kanäle: Normale (RG), Dicke (B), Deckkraft (A).
- Licht im Shader: Sonnenseite warm-hell, Unterseite kühl-lavendel; im Gegenlicht ein dunklerer Kern und ein Silberrand an dünnen Stellen. Die Puffs atmen leicht, und Varianten werden gespiegelt.
- Werte stehen in `CLOUD_ART` in `src/art/config.ts`.
- Kosten: 2 statt 42–80 Dreiecke je Puff (−70 k Dreiecke Desktop, −36 k Pixel 7), weiterhin ein Zeichenaufruf.

**Reise-Ereignisse (eigene Entwürfe, `src/art/eventArt.ts`).** Maße und Lage sind unverändert: Deck-Oberkante, Planke, Laternenkranz und Collider passen.
- **Krämerfloß:** Daubenrumpf mit Seil- und Eisenreif, Bohlendeck, Seilgeländer (zur Planke offen), Bretterplanke mit Leisten, Mast. Der Ballon besteht aus Bahnen mit Flicken, Netzleinen und einem Laternenkranz auf Stützen; die Laternen haben Eisenkappen. Dazu ein Marktstand mit gestreiftem Dach, Kisten, Fässern, Säcken und einer Seilrolle.
- **Wrack:** Bohlen mit Splitterenden, Kiel und abgebrochene Spanten, gebrochener Mast mit Splitterkrone, Segel mit Löchern und Fransen, eingefallene Ballonhülle, zerbrochenes Fass, Seilrollen. Die Materialien werden geteilt und beim Abbau nicht freigegeben (`userData.artShared`).
- **Kisten** (Wrack-Deck, Treibgut): Brettfugen, Messingbänder und Schloss.
- Debug `eventShow('wreck'|'trader'|'')`, m8-grafik-Szene `ereignisse`.

**Testhygiene.** m8-stil schreibt Aufnahmen nur mit `SHOTS=1` nach `docs/qa/grafik-shots/`, sonst nach `test-results/m8-stil/`.

**Diagnose-Takt (D5).** Ursache lag im Code: Das gleitende Fenster der App-Warteschlange vermerkte jede Nachricht mit dem Zeitpunkt vor der Sendereihe. Stockte unter Last die Übergabe mitten in einer Reihe (z. B. Speicherbereinigung), ließ ein späterer direkter `pump()` die nächste Reihe zu früh zu, bis zu 19 Nachrichten in einer echten Sekunde. Jetzt vermerkt `AppQueue` jede Nachricht nach ihrer Übergabe mit der Echtzeit-Uhr (`performance.now`). Ein Unit-Test bildet die stockende Übergabe nach: alt rot, neu grün. Die Grenze von 10 je gleitender Sekunde ist unverändert.

**Budget (m8-grafik `TRIS=1`, Totale):** Desktop 310,9 k Dreiecke / 382 Draw-Calls (r11: 381,1 k / 381), Pixel 7 226,4 k / 382 (r11: 262,4 k / 382).

## 28. Runde 13: Wolken ohne Innenkonturen, Startzeit, Wracksegel

**Wolken.**
- *Ursache der Innenkonturen:* Jeder Puff hatte im Atlas einen eigenen Höhenrand (scharfer Abfall der Dicke, Normale kippt zur Seite) und ein eigenes Licht von unten nach oben. Wo Puffs sich überlagern, wurde dieser Rand innerhalb der Wolke als helle Linie sichtbar.
- *Atlas:* Die Höhe der Kugelballen ist jetzt ein weiches Maximum (log-sum-exp), ohne Kanten zwischen Ballen. Das Rauschen ist schwächer, und an der Silhouette gibt es keinen Sprung mehr.
- *Licht:* Die Atlas-Normale wirkt nur noch im dichten Inneren (`smoothstep` auf die Dicke); am dünnen Rand ist sie flach. Licht und Schatten kommen aus der Weltlage: die Höhe relativ zur Puffmitte und ein großes 3D-Rauschen über `positionWorld`. Benachbarte Puffs bekommen am selben Ort dieselbe Farbe, die Dichte überlagert sich deshalb weich, und nur die Außenkante zeichnet.
- *Nahe Kamera:* Puffs blenden zwischen 42 m und 14 m Abstand zur Puffmitte aus (`CLOUD_ART.nearFade`). Damit verdecken Wolken in Aufwindsäulen nicht mehr das halbe Bild.
- *Soft particles* (Tiefen-Weichzeichnung an Geometrie) sind nicht eingebaut. Sie bräuchten eine Tiefen-Textur der Szene, also einen zusätzlichen Durchgang (auf Touch zu teuer), und die Nahausblendung deckt den sichtbaren Fall ab.
- *Tönung (Schnittstelle für M9):* `artHooks.clouds()` liefert `setTint(color, k)`. Die Wolkenfarbe wird mit `mix(1, tint, k)` multipliziert. `sky.setCloudTint(color, k)` reicht das weiter, Debug: `cloudTint('#ff9a5a', 0.6)`. Ein Glutriff tönt so über die Regionslogik, und der Uniform-Wechsel kostet nichts.
- Szenen in m8-grafik: `wolken` (sucht den größten Puff; Aufnahmen nah, sehr nah und getönt) und `wolkenfix` (feste Kamera für den Vergleich mit r12).

**Startzeit.**
- *Wolken-Atlas:* Er wird jetzt in einem eigenen Worker gebacken (`cloudBake.ts`, `cloudWorker.ts`), parallel zu den Texturen, und in IndexedDB abgelegt (Schlüssel = Hash des Bake-Quelltexts). Vorher lag er bei 550 ms (4×) im Hauptthread.
- *Krämerfloß:* wird erst beim ersten Erscheinen gebaut, vorher 420 ms (4×) im Weltbau.
- *Ferne Inseln:* werden nach dem ersten Bild gebaut.
- *Geometrie-Cache* (`src/art/geoCache.ts`, IndexedDB, gleiche Datenbank wie die Texturen):
  - Erfasst sind Bauplatz-Sockel, Sturmlaterne, Gleiter und Herzstein.
  - Version: URL des gebauten Stil-Pakets mit Vites Inhalts-Hash. Jede Codeänderung ergibt eine neue Version; ältere Einträge werden gelöscht. Im Entwicklungsserver bleibt der Cache aus.
  - Schlüssel: alle Eingaben, bei Sockeln zusätzlich Spielwerte und 96 Geländeproben rund um den Platz. Damit greift auch eine Generator-Änderung.
  - Lesen: einmal vor dem Weltbau; neue Einträge werden 4 s nach dem Start gesammelt geschrieben.
  - Warm (1×) sind die vier Hooks von 286 ms auf 34 ms gefallen, das Bild ist unverändert.
- *Gleiter auf Atlas:* ein Material statt fünf, 12 Texturen und 9 Zeichenaufrufe weniger.
- *Heimatinsel nicht gecacht:* `islandArt` darf wegen M9 nicht angefasst werden, und die Insel setzt Seiteneffekte (Collider-Ecken, Felsblöcke, Unterseite). Sie ist mit Abstand der größte Posten (Insel 3: 0,4–1,3 s, ferne Inseln: 0,2–1,0 s).
- *Shader-Programme:* Neu sind es 80 (Einfach: 38). WebGL teilt Programme mit gleichem Quelltext; gleich gebaute Standard-Materialien kosten also kein eigenes Programm, und Zusammenlegen spart Texturen und Aufrufe, aber kaum Programme. Die Programme kommen von unterschiedlichen Shadern: Atlas-Varianten, Insel- und Fels-Shader, Instanz-Varianten und Schatten-Durchgang.
- *Warm-up per `renderer.compileAsync`* vor dem ersten Bild wurde gemessen und wieder verworfen. Unter SwiftShader wird ohnehin nacheinander übersetzt: Die Welt wurde später fertig (4× warm 8,6 s statt 6,3 s), und das erste Bild kam nicht früher. Auf echter Hardware mit paralleler Übersetzung kann es sich lohnen; das ist offen, mit Messung auf einem Gerät.
- Neue Messpunkte: `artInfo().boot.erstesBild`, `artInfo().geoCache`, `renderInfo().programs/pipelines`, Debug `materialList()`.

Startzeit (m8-stil `MEASURE=1`, ms, Pixel-7-Emulation, belastete Maschine, ±15 %):

| CPU | Stil | Start | bereit | Welt | erstes Bild |
|---|---|---|---|---|---|
| 1× | Einfach | kalt | 3 696 | 344 | 1 060 |
| 1× | Einfach | warm | 3 135 | 426 | 1 125 |
| 1× | Neu | kalt | 10 338 | 2 493 | 4 910 |
| 1× | Neu | warm | 8 777 | 1 504 | 4 495 |
| 4× | Einfach | kalt | 7 247 | 1 332 | 3 556 |
| 4× | Einfach | warm | 7 401 | 1 522 | 4 046 |
| 4× | Neu | kalt | 17 267 | 6 237 | 11 595 |
| 4× | Neu | warm | 15 291 | 4 776 | 10 412 |

Zwischen „Welt“ und „erstes Bild“ liegen im neuen Stil 3–6 s, fast nur Shader-Übersetzung und Pipeline-Aufbau (Profil: `getProgramParameter` 1,5 s, Knotenbau 2,9 s bei 4×). Das ist der nächste Hebel: weniger Shader-Varianten (Atlas-Varianten über Uniforms statt eigener Shader, Schattenmaterial teilen) oder Programm-Cache.

**Wracksegel.**
- *Stoff:* Das Tuch ist feiner unterteilt und hängt senkrecht an einer schräg gebrochenen Rah am Masttopp. Es besteht aus vier Bahnen, zwei Tönen. Die Falten sind senkrecht und unten tiefer, unten hängt das Tuch durch, rafft sich zur Mitte und rollt sich ein.
- *Saum:* Liektau an Ober- und Vorderkante.
- *Riss:* verläuft schräg von unten rechts. Die Eckpunkte werden auf die gezackte Risslinie gezogen, der Rand folgt also der Linie statt Gitter-Treppen. Dazu ein rundes Loch mit gewelltem Rand und lose Fäden am Riss. Szene `ereignisse`, Aufnahme `wracksegel`.

Collage: `docs/qa/grafik-shots/iteration-collage-r13.jpg` (r12 | r13: Wolken nah, Himmel, Totale, Wracksegel).

## 29. Runde 14: Startzeit

**Messung.**
- *Aufbau:* m8-stil-Startzeitmessung (Pixel-7-Emulation, WebGL2/SwiftShader, 4-Kern-Maschine unter Fremdlast). Je Stand drei Läufe hintereinander, dann der Median. „bereit“ heißt: Seitenaufruf, Debug-API da, zwei Schritte.
- *Zwei Durchgänge:* (A) r11 · r12 · r13, (B) r13 · r14, jeweils abwechselnd. r13 ist in beiden Durchgängen gemessen und dient als Anker für die Last.

| Stand | 1× kalt | 1× warm | 4× kalt | 4× warm | Welt 1× kalt/warm | erstes Bild 1× kalt/warm |
|---|---|---|---|---|---|---|
| Einfach (A, r11–r13) | 3,5–4,0 | 2,9–3,2 | 6,3–6,7 | 6,3–7,4 | 0,3/0,3–0,5 | 0,9/1,0 |
| r11 f625c0a (A) | 7,9 | 7,4 | 13,8 | 11,5 | 2,1/1,5 | – |
| r12 f77226c (A) | 10,6 | 8,5 | 18,7 | 14,3 | 3,0/1,7 | – |
| r13 04a07b9 (A) | 9,2 | 7,2 | 15,5 | 16,1 | 2,4/1,2 | 4,8/3,2 |
| r13 04a07b9 (B) | 9,7 | 7,5 | 15,1 | 12,8 | 2,8/1,1 | 5,1/3,6 |
| **r14 (B)** | **7,0** | **5,8** | **13,2** | **11,2** | 2,0/1,4 | **3,8/3,1** |
| Einfach (B) | 3,5 | 3,0 | 6,0–6,8 | 6,4–7,2 | 0,3/0,4 | 0,9/1,0 |

(Sekunden. „Welt“ und „erstes Bild“ zählen ab dem Start von `boot()`, ohne das Laden der Seite.)

**Widerspruch r10/r11 ↔ r13.**
- *Last:* r11 kommt unter den heutigen Bedingungen auf 7,9/7,4 s (1×) statt der damals gemessenen 6,5/5,1 s. Gut 1,5–2 s des Unterschieds sind also Messbedingungen: Fremdlast auf der Maschine und Streuung ±15–20 %.
- *Echter Rückschritt in r12:* +2,6 s kalt und +1,1 s warm bei 1×, +5 s bzw. +2,8 s bei 4×.
  - Weltbau: Der Wolken-Atlas wurde auf der CPU gebacken (0,55 s bei 4×), und das Krämerfloß wurde sofort gebaut (0,42 s bei 4×).
  - Erstes Bild: Neue Shader kamen hinzu – Wolken-Impostor mit Instanzmatrix-Zugriff und der Herzkristall.
- *r13* hat den Weltbau-Anteil zurückgeholt (Atlas im Worker, Floß bei Bedarf). Dafür kam im Wolken-Shader 3D-Rauschen dazu, das erste Bild blieb also teuer.

**Wohin die Zeit geht (Neu, 1× warm, Messwerkzeug `?probe`, Profil und Trace).**
1. *Weltbau ≈ 1,1–1,4 s:* Heimatinsel 0,3 s, Ankerinseln 0,35–0,45 s, Bauten 0,15 s, Rest 0,4 s.
2. *Erstes Zeichnen ≈ 1,6 s:* Knotenbau 0,3–0,5 s. Den Rest wartet das Programm auf das Linken der Shader (`getProgramParameter`).
3. *Nach dem ersten Bild ≈ 2–3 s Stillstand im Haupt-Thread:* Der Trace zeigt `GLES2::ReadPixels` im Commit. Der Software-Compositor liest das WebGL-Bild zurück und wartet, bis der GPU-Prozess das erste Bild gezeichnet hat. SwiftShader übersetzt jeden Pipeline-Zustand erst beim ersten Zeichnen (JIT): je Material 20–600 ms, Folgebilder ≈ 0,4 s.
   - Einfach hat denselben Effekt kleiner (≈ 1,3 s).
   - Auf echten Geräten fällt das Zurücklesen weg. Die Übersetzung beim Linken bleibt.
   - Texturen sind vernachlässigbar (Hochladen 10–50 ms).

**Maßnahmen r14** (Bild unverändert, siehe Collage):
- **Schatten-Shader geteilt:** three.js übernimmt für jedes Material mit `map`/`colorNode` dessen ganzen Farbgraphen in den Schatten-Shader, nur um Alpha zu lesen. Undurchsichtige Materialien teilen sich jetzt einen Tiefen-Shader (`shareShadowNodes`). Das sind 10 Shader-Programme und 6 Pipelines weniger: 67/36 → 57/30.
- **Ein Atlas-Shader:** Randglanz, Fülllicht, Metall und Sturm-Glanz sind jetzt Uniforms, die je Objekt aus `material.userData.atlas` gelesen werden (`onObjectUpdate`). Alle Atlas-Varianten (Bauten, Figur, Gegner, Tuch) teilen Knotengraph, Shader-Text und Pipeline. Nur die Seite und die Instanzierung trennen noch.
- **Wolken-Shader:** Verschachtelte Sinuswellen ersetzen das 3D-Gradientenrauschen. Die Ballengröße ist gleich, die JIT-Zeit sinkt um 40 %.
- **Nach dem ersten Bild einblenden** (`src/art/reveal.ts`): je Schritt eine Gruppe, die Übergänge laufen in Spielzeit.
  - Wolken blenden über die Deckkraft ein.
  - Gras wächst je Büschel aus dem Boden (gestaffelt, 0,7 s).
  - Schwebende Trümmer steigen 6 m auf (0,9 s).
  - Danach folgt je Schritt eine ferne Insel. Sie steigt 40 m aus der Tiefe auf, Maßstab 0,7 → 1, Dauer 1,6 s (`TUNING.render.farRise`). Vorher wurden alle sieben auf einmal gebaut, was ≈ 1 s Stocken auf dem Handy bedeutete.
  - Abschaltbar mit `?reveal=0`. Debug `revealAll()` zeigt alles sofort (Aufnahmen).
- **Weltbau parallel zum Backen:** `prebakeTextures` löst auf, sobald Cache und Geometrie-Cache gelesen sind. Texturen, die noch im Worker backen, bekommen einen Platzhalter und werden beim Eintreffen gefüllt. Vor dem ersten Bild wird gewartet (`artBakeDone`).
- **Allererster Start:** Der Worker backt zuerst Vorschauen mit ¼ Kantenlänge (1/16 der Rechenzeit, bilinear hochgerechnet; `ART.texPreview`). Sie reichen für das erste Bild. Die volle Auflösung folgt im Hintergrund und wird nach 1–2 s eingesetzt; nur sie kommt in den Cache. Der Wolken-Atlas wird nachgereicht und blendet ein.
- **Ferninseln:** je Bild eine statt aller auf einmal (siehe oben).

**Ziel erreicht?**
- *Warm, erstes Bild:* 3,1 s gegenüber Einfach 1,0 s. Das liegt im Rahmen von ≤ 2 s Abstand (2,1 s, Messstreuung ±0,3 s).
- *Kalt, erstes Bild:* 3,8 s gegenüber 0,9 s, also 2,9 s Abstand – noch nicht erreicht.
- *Spielbereit (1×):* warm 5,8 s gegenüber 3,0 s (1,9×), kalt 7,0 s gegenüber 3,5 s (2,0×). Das Ziel ≤ 1,5× ist noch nicht erreicht.

**Nächste Hebel:**
1. *Ankerinseln und Heimatinsel cachen:* Die Geometrie hat keine Seiteneffekte und lässt sich trennen. Das braucht einen Eingriff in `islandArt`, der für M9 gesperrt ist. Erwartet: −0,5 bis −0,8 s (1×), −2 s (4×).
2. *Weitere Pipelines aus dem ersten Bild:* Bewuchs (Blätter, Rinde), Rinnsal, alte Marker-Materialien. Bäume brauchen ein Einwachsen, das nicht wie Aufploppen wirkt.
3. *`compileAsync` auf echten Geräten erneut messen.* Mit `KHR_parallel_shader_compile` übersetzen die Treiber parallel; unter SwiftShader bringt es nichts.

**Messwerkzeuge:**
- `?probe`: Knotenbau- und Pipeline-Zeit je Material, Zeiten der ersten Bilder; Debug `probe()`, `probeFrames()`.
- `?probe2`: zusätzlich Objektpfad, Geometrie und Farbe je Material.
- `artInfo().boot` bekommt die Marken `seite`, `texturen`, `eingeblendet` und `fern` sowie `bakeFullMs`.

Collage: `docs/qa/grafik-shots/iteration-collage-r14.jpg` (r13 | r14: Totale und Spielsicht auf Desktop und Pixel 7, Figur).

## 30. Runde 15: Inselgeometrie im Cache, Bäume wachsen ein, Glutriff im neuen Stil

**Startzeit.**
- *Heimat- und Ankerinseln im Geometrie-Cache* (`islandArt`, `geoCache.bundleGet/bundlePut`). Zwischengespeichert werden nur Daten ohne Seiteneffekte:
  - Oberseite, Unterseite und Trümmer
  - Randlinie, Höhenfeld, Formen
  - Collider- und Felsblock-Arrays
  - Ausweichkreise der Findlinge
  - Unterseiten-Drehung und Lückenprüfung

  Der Schlüssel enthält Seed, Radius, Glut, Touch, Auflösung, den ganzen `terrainSpec` und Prüfsummen der alten Collider-/Fels-Arrays. Ändert sich ein Generatorwert, wird neu gebaut.
- *Bestimmtheit geprüft:* Zwischen Neubau und Cache-Treffer sind Höhenfeld, Rand, Collider, Felsen, Geometrie, Drehung und Lückenprüfung bitgleich (6 Läufe).
- *Alter Inselbau übersprungen:* Mit neuem Stil baut `island.ts` die alte Inselgeometrie nicht mehr. Die Collider kommen unverändert aus den Arrays.
- *Bewuchs-Grundformen im Cache:* Stämme, Kronen und Grasbüschel.
- *Bäume wachsen nach dem ersten Bild ein* (`reveal.ts`, `REVEAL_ART.treeGrow/treeStagger`): erst der Stamm, dann die Krone, gestaffelt über 0,5 s. Blätter und Rinde fehlen so im ersten Bild. Collider und Gruppenmaßstab bleiben unberührt.
- *Messung:* Pixel 7, je 3 Läufe, Median, in ms. r14 (main 69c013c) und r15 wurden in derselben Sitzung gemessen, mit 5,5 s Wartezeit vor dem warmen Neuladen, damit der Geometrie-Cache geschrieben wird. Die Maschine war stark ausgelastet (Last 6–8 auf 4 Kernen), die Streuung liegt bei ±30 %.

| Stand | CPU | Start | Einfach spielbereit | Neu spielbereit | Neu/Einfach | Neu Weltbau |
|---|---|---|---|---|---|---|
| r14 | 1× | warm | 4010 | 8204 | 2,0× | 1936 |
| r15 | 1× | warm | 4455 | 8399 | 1,9× | 2008 |
| r14 | 1× | kalt | 4042 | 9228 | 2,3× | 2547 |
| r15 | 1× | kalt | 3847 | 10680 | 2,8× | 3122 |
| r14 | 4× | warm | 10590 | 19455 | 1,8× | 6709 |
| r15 | 4× | warm | 8479 | 11081 | **1,3×** | **3954** |
| r14 | 4× | kalt | 8386 | 16219 | 1,9× | 6963 |
| r15 | 4× | kalt | 7908 | 15536 | 2,0× | 7670 |

  - Warm bei 4× (Handy-Fall) ist das Ziel ≤ 1,5× erreicht, der Weltbau sinkt um 41 %.
  - Bei 1× ist der Unterschied in diesem Lauf von der Last verdeckt. Ohne Last ergab das Profil (Messwerkzeug, 1× warm): Heimatinsel 270 → 55–85 ms, Ankerinseln 460 → 310–380 ms, Weltbau 1,38 → 0,76–0,84 s, erstes Bild 2,9 → 2,0–2,3 s.
  - Der kalte Start ändert sich nicht, weil dort kein Cache besteht.

**Glutriff (nur `?art=neu`, keine Spielwerte oder Collider geändert außer der Funkenfarbe in `tuning.ts`).**
- *Basaltnadeln* (`src/art/basaltArt.ts`, über `artHooks.ember.needle`):
  - **Vorher:** schwarze Prismen mit Höhenlinien-Adern.
  - **Jetzt:** Säulenbündel aus Basalt.
    - Unregelmäßige Sechskant-Hauptsäule mit Querfugen alle 1,2–2,6 m.
    - 4–7 Nebensäulen mit schräg gebrochenen Köpfen, dazu umgestürzte Trommeln am Fuß.
  - Die begehbare Kuppe ist flach und liegt genau auf der Spielhöhe, Collider und Höhen sind unverändert.
  - Glut glimmt nur in den unteren Fugen.
  - Neue Textur `basalt`: Kornstruktur, Plattung, Schrumpfrisse als Netz mit unregelmäßigen Kanten, Poren.
- *Glutfels-Inseln:*
  - Eigene Gesteinsbänder (graues Basalt, rostrote Lagen, helle Tuffbänder) statt der Heimatpalette.
  - Asche statt Moos.
  - Glut in Rissen und Klüften der Unterseite (Vertex-Attribut `glow`).
  - Oberseite aus neuer Textur `ash` (Aschedecke mit Rippen, unregelmäßige Schlackeflecken) und Basalt an Steilhängen.
  - Die alten „Kieselpunkte“ und Höhenlinien-Adern sind entfernt.
- *Steigschlot schwarz – Ursache gefunden:*
  - Was passierte: Der Atlas kopiert die Zellen der Einzeltexturen beim ersten Aufruf. Backten die Texturen da noch im Worker (Platzhalter seit r14), blieb die Zelle schwarz.
  - Das traf jedes Atlas-Objekt, das vor dem Eintreffen der Texturen gebaut wurde – hier zuerst sichtbar am Steigschlot.
  - Behoben: Neuer Haken `onTexLand` in `textures.ts`. Der Atlas trägt die Zelle beim Eintreffen nach (Vorschau und volle Auflösung).
- *Funken beim Stoß:* wärmer getönt (`ember.view.flake.core` [1, 0.56, 0.2], `coreGain` 0.15). Vorher wurden sie fast weiß.
- *Segler:* aschgrauer Körper mit warmem Randlicht. Vorher war er hell-türkis. Er hat ein eigenes Atlas-Material, Shader und Pipeline sind dieselben.

**Offen:**
- Die Nadeln wirken im Abendlicht noch etwas braun.
- Das Rissnetz ist aus der Nähe leicht regelmäßig.
- Den kalten Start messen, sobald die Maschine ohne Fremdlast ist.

Collage: `docs/qa/grafik-shots/iteration-collage-r15.jpg` (r14 | r15: Heimat-Totale, Glutriff-Totale an L, Basaltnadeln nah).

## 31. Runde 16: Boden und Figur bei weiterer Kamera, Glutriff-Feinschliff

**Sichtung (Pixel 7 quer und hoch, M10-Kamera).**
- *Boden:*
  - Kacheln sind nicht zu sehen.
  - Die Pinselstriche der Grastextur zeigten aber überall in dieselbe Richtung und wirkten wie Bewegungsunschärfe.
  - Große Flächen waren gleichförmig.
  - Im Hochformat ist das untere Bilddrittel naher Boden ohne Feinstruktur.
- *Grasbüschel:* Auf dem Handy waren es zu wenige (Faktor 0,45).
- *Figur:* Von hinten klein im Bild. Kessel und Hose hatten einen ähnlichen Helligkeitswert wie das Gras, beide Schalenden waren hinter den Kesseln verdeckt.
- *LOD-Grenzen:* Keine sichtbaren Sprünge in den Aufnahmen.

**Maßnahmen.**
- *Wiesenmaterial (`terrainMaterial`):*
  - Zwei Abtastungen der Grastextur, die zweite gedreht und skaliert, überblendet nach einem großräumigen Muster. Die Normale wird ebenso gemischt, mit zurückgedrehter Tangente.
  - Großflecken trocken/satt aus derselben Textur weit vergrößert.
  - Im Nahbereich (3–14 m) eine dritte, 3,7× dichtere Abtastung für Feinstruktur.
  - Kein Rauschen im Shader, eine Pipeline wie zuvor.
- *Grasbüschel:*
  - Auf dem Handy 0,8 statt 0,45 (`ART.island.tuftTouch`).
  - Drei Töne über die Instanzfarbe: satt, mittel, trocken.
- *Figur:*
  - Ein langes rotes Schalende über die rechte Schulter neben dem Kessel, sichtbar von hinten.
  - Die Hose ist dunkler (Helligkeitsabstand zum Gras).
- *Basaltnadeln:*
  - Kühler getönt (Blaugrau statt Braungrau, weniger Wärme am Fuß).
  - Rissnetz in zwei Ebenen: wenige große, stark verzerrte Hauptrisse mit wechselnder Stärke und stellenweise kleinere Zellen.
- *Siegelring:*
  - Behauene, verwitterte Blöcke statt glatter Fasenquader mit Mauerwerk-Textur. Sie sind gerundet, bauchig, mit Dellen und einer abgeschlagenen Ecke, je Block in Maß und Ton leicht verschieden, und bleiben in der alten Hülle (Fugen und Glut unverändert).
  - Moos- und Aschepolster als flache Buckelgruppen, die über die Kante hängen.
  - Neues Atlas-Uniform `moss` je Material: Ring 0,25, Gegner 0.
- *Schwingenhalle:*
  - Tuchbahnen als durchhängendes, beidseitiges Segel statt starrer Bretter.
  - Abwechselnd gebleichtes Leinen und verwaschenes Blaugrau, 5 cm Überlappung (vorher 8 cm Spalt mit dunklen Streifen).
  - Rostrote und ockerfarbene Flicken.
- *Krampe:*
  - Zangen und Beine aus Schiefer (Fels-Zelle, kühl getönt) statt rostig wirkendem Eisen.
  - Abgewetzte Außenkante, Schuppenplatte und Messingniet am Zangenansatz, Kniegelenke.
  - Vertex-Farben: Asche oben, angelaufene Krallenspitzen, Rost am Ansatz.
  - Rumpf 290 Dreiecke, Beine 120 (Budget ≤ 300 / ≤ 120).

**Budget Pixel 7** (Heimat, Spielsicht, SwiftShader):

| Messung | r15 | r16 |
|---|---|---|
| Draw-Calls | 220 | 220 |
| Dreiecke | 155 k | 161 k (Grasbüschel) |
| Bildzeit ohne Drosselung | ≈ 9,5 ms | ≈ 11,3 ms |
| Totale, CPU 4× | 40,7 ms | 44,4 ms |

Die Mehrkosten kommen aus den zusätzlichen Texturzugriffen der Wiese. Auf echter GPU sind sie deutlich kleiner; unter SwiftShader rechnet die CPU jeden Bildpunkt.

**Startzeit:** In dieser Runde kein neuer Hebel umgesetzt. Bewuchs ist seit r15 aus dem ersten Bild heraus.

Collage: `docs/qa/grafik-shots/iteration-collage-r16.jpg` (r15 | r16: Spielsicht quer, Siegelring, Schwingenhalle, Krampe nah, Basaltnadeln nah; unten Hochformat r15, r15, r16, r16).

## 32. Runde 17: Effekte, Partikel und Marker ohne flache Grundformen

**Auftrag:** In der Krampen-Aufnahme (r16) waren noch „Vektor“-Reste zu sehen. Die Runde sucht systematisch alle Effekte, Partikel, Beute und Marker im neuen Stil, die noch als flache Grundformen gezeichnet werden, und ersetzt sie. Spielwerte, Collider und Anzahl der Zeichnungen bleiben gleich. Geändert wird nur `?art=neu`.

**Die drei genannten Reste:**
- (a) Die beige Raute vor der Krampe ist der Sockel-Marker in `baseView` (Messing-Oktaeder über freien Bauplätzen).
- (b) Die hellblauen Brocken am Boden sind `burst('cold')`: Kristallsplitter von Krampe und Gegnern, als matte Ikosaeder gezeichnet.
- (c) Die weißen Sechseck-Puffs sind Rauch und Rauchfahne als beleuchtete Ikosaeder.

**Übersicht vorher (r16) → nachher (r17):**

| Effekt / Teil | Quelle | r16 | r17 |
|---|---|---|---|
| Rauch, Rauchfahne (Explosion, Hagel, Gleiter, Fehlzündung) | combatView `parts` | graue, beleuchtete Ikosaeder | weiche Bildtafeln „Rauchballen“: Atlas-Zelle mit Feinstruktur, von oben beleuchtet; je Ballen gedreht, wächst, blendet ein und aus |
| Baustaub | `parts` | braune Brocken | Staubballen (eigene Zelle, körniger) |
| Feuer, Glut (Abschuss, Bombe) | `hotParts` | gelbe, leuchtende Ikosaeder | Flammen-Bildtafeln: heißer Kern, rote Ränder, Zungen; kühlen mit der Zeit vom Gelb ins Rot ab |
| Treffer-, Kalt-, Messing-, Warmfunken | `parts` | winzige Brocken | Funkenstrich in Flugrichtung (Bildschirmebene), Länge nach Tempo, additiv |
| Kristallsplitter `cold` | `parts` | matte, hellblaue Brocken | schlanke Splitter mit Kristallglanz |
| Holz, Trümmer | `parts` | Brocken | feste Splitter in der Brocken-Zeichnung (matt, beleuchtet) |
| Kuppelscherben | `shards` | flache, additive Dreiecke | dünne Glassplitter mit Kristallglanz, schrumpfen am Ende |
| Spieler-/Geschützschüsse | `shots` | gelber Quader 2,4 × 0,12 | Leuchtspur: gekreuzte Bänder, Schweif läuft aus, heller Kopf |
| Hagelgranaten | `hail` | gelber Ikosaeder | kurze, breite Leuchtspur in Flugrichtung |
| Gegner-Bolzen | `bolts` | Oktaeder + Stab | Leuchtspur in Gegner-Akzentfarbe |
| Sockel-Marker | baseView | Messing-Oktaeder | geschliffener Bernstein (Krone, Rundiste, Pavillon) mit Kristallglanz |
| Relikte (Beute) | relicsView | Oktaeder/Dodekaeder + Drahtkanten | geschliffene Edelsteine (Kristall blau, Glut orange) mit Kristallglanz, ohne Drahtkanten |
| Krampen-Funken | clampView | Oktaeder 0,09 | kleiner Lichtstern (drei gekreuzte, auslaufende Bänder) |
| Sturm-Glutstücke | stormView | Oktaeder 0,28 | Lichtstern, additiv |

Nicht geändert (geprüft):
- Blitz und Feuerkern sind schon weiche Scheiben.
- Schild-Sechseckraster ist absichtlich ein Raster.
- Ringe, Bodenkreise und Vorwarn-Streifen sind Signale.
- Wasserfall (Streifen und Gischt), Wolken und die Fallschirm-Fracht des Händlers (Kiste aus dem Bausatz).
- Übungsziele (`targets.ts`) gibt es nur im Training, dort bleibt es beim alten Bild.
- Glimmer und Stabmarke an Bauplätzen und die Lampen sind sehr klein. Sie stehen für eine spätere Runde auf der Liste.

**Umsetzung** (`src/art/fxArt.ts`, Hook `artHooks.fx`, Werte in `ART.fx`):
- *Partikel-Atlas:* 512 × 128, vier Zellen: Rauch, Flamme, Funkenstrich, Staub. Prozedural erzeugt (Ballenkreise + fbm). RGB ist die Schattierung (Rauch oben hell, unten im Eigenschatten; Flamme mit Farbverlauf), A die Dichte.
- *Eine Zeichnung für alle weichen Partikel:*
  - Vormultipliertes Alpha (One, OneMinusSrcAlpha) mit Instanz-Attribut `pfx` (Zelle, Deckkraft, Additiv-Anteil).
  - Rauch mischt deckend, Funken rein additiv, Flammen zu 50 % additiv – alles in einer Zeichnung.
  - Nah-Ausblenden im Shader: von `nearCull` bis `nearCull + 1,6 m`. Der harte Schnitt bei `nearCull` auf der CPU bleibt.
- *Brocken und Kristallsplitter in der zweiten Zeichnung:*
  - Instanz-Attribut `ck` (0 = Fels/Holz matt, 1 = Kristall).
  - Kristallglanz nach dem Prinzip des Herzkristalls, aber billiger: Facetten verschieden hell, einzelne blitzen auf; Innenkern aus dem gebrochenen Blickstrahl; Fresnel-Rand vom Himmel gefärbt; dunkler Grundton.
  - Derselbe Glanz (`crystalMaterial`) dient für Kuppelscherben, Sockel-Marker und Relikte.
- *Leuchtspur:* Geometrie mit Vertex-Helligkeit und additiv. Ersetzt nur Geometrie und Material der bestehenden Instanz-Netze.
- Keine Allokation je Bild. Partikelbudget, Verdrängung (Rauch vor Funken vor Feuer/Trümmer) und `fxState` sind unverändert.

**Budget Pixel 7** (Heimat, Spielsicht, SwiftShader; „Effekte“ = Explosion, Rauchfahne, Kristallsplitter, Funken und Holz gleichzeitig, alle 10 Bilder neu):

| Messung | r16 | r17 |
|---|---|---|
| Draw-Calls ruhig | 220 | 218 (Drahtkanten der Relikte entfallen) |
| Draw-Calls mit Effekten | 225 | 224 |
| Dreiecke ruhig / mit Effekten | 160,9 k / 162,3 k | 161,3 k / 161,9 k |
| Bildzeit ruhig | ≈ 9,6 ms | ≈ 9,9 ms |
| Bildzeit mit Effekten (inkl. Auslöse-Aufrufe) | ≈ 56 ms | ≈ 58 ms |

Die Effektmessung schwankt zwischen Läufen um etwa ±3 ms. Der Unterschied liegt im Rauschen.

Collage: `docs/qa/grafik-shots/iteration-collage-r17.jpg` (r16 | r17 je Effekt: Sockel-Marker, Kristallsplitter, Rauch, Rauchfahne, Explosion früh und spät, Glut, Funken, Kaltfunken, Messingfunken, Holz/Trümmer, Baustaub, Kuppelscherben, Relikt). Die Leuchtspur ist in Standbildern aus Spielentfernung kaum zu sehen; sie ist im Spiel in Bewegung zu prüfen.

## 33. Runde 18: Glutesse im neuen Stil, offene Reste aus Runde 17

**Auftrag:** Die Glutesse (M9 Stufe 5) soll auf „echtes Material, kein Vektor“ gehoben werden: Gusseisen mit Schlackekruste, Glut in Rissen, Hitzeflimmern am Herd. Die Esse bleibt bei ≤ 6 Draw-Calls. Dazu kommen die offenen Reste aus Runde 17. Geändert ist nur `?art=neu`, ohne Spielwerte und Collider.

**Glutesse vorher (r17) → nachher (r18):**

| Teil | r17 | r18 |
|---|---|---|
| Rumpf | Atlas-Eisen, wirkte wie glattes braunes Leder; Randwulst mit Würfel-UV (Streifen-Moiré) | eigenes Rumpf-Material auf dem Atlas-Graphen, Details siehe unten |
| Leuchtteile | harte Leuchtstäbe längs der Rippen, Dreiecksquerschnitt-Ringe am Rand und an den Schloten | weiches, additives Licht, Details siehe unten |
| Kaltherd | flacher, einfarbiger Ikosaeder | Kristallgruppe aus spitzen Sechskant-Prismen; Facetten verschieden hell, Kern unten heller, Fresnel-Rand. Farbe und Deckkraft setzt weiter die Ansicht (Signal) |
| Balg-Membran | flache, einfarbige Scheibe | gewölbte Haut mit Falten und Adern, Mitte durchscheinend. Signalfarbe (glutrot/türkis) bleibt, das Muster liegt nur in der Helligkeit |
| Schlackenbrocken im Flug | die Bombe der Gegner | glühender Schlackebrocken in der Brocken-Zeichnung (Glut in Rissen, wandert nicht mit) mit Glut- und Rauchspur |
| Schlackenmal | glatter Ring | ausgefranster Spritzring; Radien im Mittel gleich, Signalfarbe untexturiert |
| Erkalten | Leuchtteile werden grau | auch die Rissglut erlischt mit; die Glocke steht dunkel und kalt |

Rumpf im Einzelnen:
- Gussnähte alle ~4,5 m, Ruß- und Rostläufer.
- Schlackekruste in Flecken (unten mehr), dazu herabgelaufene Schlackezungen unter dem Rand (Geometrie).
- Gezackte Glutrisse in Feldern: Mitte in der Leuchtfarbe, Rand dunkles Glutrot, unten breiter und heißer. Die Glockenspitze glimmt durch.
- Die Risse nehmen dasselbe Farbobjekt wie die Leuchtteile. So wirken Glühen, Atem, Phase 3 und Erkalten automatisch mit.
- Die Bälge im selben Material bleiben ohne Risse.

Leuchtteile im Einzelnen:
- Glutsaum innen am Rand, nach unten auslaufend, mit gleicher Teilung wie der Rumpf (kein Zickzack-Schnitt).
- Glühender Schalengrund.
- Glutscheiben in den Schlotmündungen.
- Hitzeflimmern: flimmernde Säulen über Schloten und Herd mit steigendem Rauschen. Sie hängen in derselben Zeichnung.

**Draw-Calls der Esse:** weiterhin 4–5: Rumpf, Leuchtteile mit Flimmern, Bälge, Membranen, Herd. Dazu kommen wie bisher Schwachstellen-Ringe, Male und Schirme nach Bedarf.
- Gesamt in Phase 3 +1 (199 → 200 auf Pixel 7). Grund: Während Schlacke fliegt, zeichnen Brocken und Spur in den bestehenden Effekt-Pools (zwei Zeichnungen statt einer Bombe).
- Dreiecke +1,3 k.
- Bildzeit gleich (SwiftShader, Pixel 7 quer, Phase 3: ≈ 3,85 ms in beiden Ständen, Blick über die Esse).
- Aus der Aufnahme-Spec: Desktop 200 → 201 Calls, Pixel 7 108 → 109.

**Offen aus Runde 17:**

| Teil | r17 | r18 |
|---|---|---|
| Übungsziele | facettierter Ikosaeder-Ballon, Tetraeder-Funken | glatte Tropfenform mit Bahnen, Treffer-Funken als Lichtsterne |
| Glimmer im Truhenhaus | Oktaeder 0,07 | winzige geschliffene Steine mit Kristallglanz |
| Stabmarke (Blitzableiter) | Oktaeder | Edelstein mit Facetten-Helligkeit; Signalfarbe bleibt |
| Lampen (Startsteg, Händlerfloß) | Oktaeder | kleine Laterne: Kolben (Mitte hell), Kappe, Fuß |
| Laternen-Kern | Oktaeder | geschliffener Leuchtkern |
| Wasserfall-Gischt | drei halbdurchsichtige Kugeln | drei weiche Dunst-Bildtafeln (Rauch-Zelle des Effekt-Atlas, drehen langsam) |

Nicht geändert:
- Die Fracht-Kiste (Bausatz-Kiste) und der Beuteschirm sind schon im neuen Stil.
- Epilog-2-Tafel und Kapitel-Tafeln sind HTML-Oberfläche und für beide Stile gleich (Holztafel mit Messingrand wie die übrigen Tafeln). Eine Änderung gehört nicht zu `?art=neu`. Geprüft, kein Bruch: Die Tafel steht frei über der Insel.

Collage: `docs/qa/grafik-shots/iteration-collage-r18.jpg` zeigt r17 | r18 für folgende Ansichten:
- Glühen (Totale), Aufstieg, Blick in die Schale, Herd offen;
- Bauch nah, Rand nah, Balg nah, Schlacke im Flug, Herd nah, Erkalten;
- Übungsziel, Wasserfall-Gischt.

Lampen, Glimmer und Stabmarke sind nicht in der Collage. Sie sind klein und brauchen eigene Spielstände.

## 34. Stilproben „Düster als Grundton“ (Schritt 1)

> **Verworfen (PO 25.12.2026):** A, B und C waren nur Tageszeiten, keine Stile. Gewählt wurde „Verwittert + raues Wetter“ (§35). Von hier bleiben die Haken (`mood.ts`, `sky.parts`, `setMoodBase`, `setVisibleFor`).

Vorgabe des Product Owners (25.12.2026): Die Grundstimmung wird düsterer. Stimmungsreferenz ist das eigene, KI-generierte Titelbild (Nacht/blaue Stunde, kühler Nebel, warmes Licht nur vom Herzstein). Die Modelle bleiben. Schritt 1 baut nur Proben, der Standard bleibt unverändert.

### Umsetzung

- URL `?mood=a|b|c` (nur neuer Stil). Ohne `?mood` ändert sich nichts.
- Werte: `ART.mood` in `src/art/config.ts`. Code: `src/art/mood.ts` (`applyMood`), Haken in `src/world/sky.ts` (`parts`, `setMoodBase`).
- Je Stimmung: Himmelskuppel (5 Farben), Nebel (Farbe, Strecke), Sonne (Farbe, Stärke), Sonnenscheibe und Hof, Himmelslicht, Belichtung, Wolken-Tönung, Glutriff-Abdunklung (Nebel, Sonne, Himmel, Entsättigung „Rauch“), warmes Herzlicht (nur B).
- Sturm, Blitz und Glutriff überblenden weiter von den neuen Grundwerten aus (`rebase`).
- Debug: `setVisibleFor('player'|'combat', an)` zeichnet sofort neu. Damit misst die Probe den Kontrast über eine Bilddifferenz.

| | A Dämmerung | B Blaue Stunde | C Sturmgrau |
| --- | --- | --- | --- |
| Himmel | Abendrot am Horizont, Rest-Blau oben | Nachtblau, heller Horizontstreifen | bedeckt, Grau |
| Sonne | warm, 2,1 | kühles Mondlicht, 1,05 | grau-weiß, 1,35, keine Scheibe |
| Nebel | violettgrau, 150–1050 m | blaugrau, 110–820 m | grau, 120–900 m |
| warmes Licht | Sonne | nur Herzstein (Punktlicht), Kristalle, Glut | Kristalle, Glut |

### Messung (Pixel 7, WebGL2 unter SwiftShader)

Kontrast: WCAG-Verhältnis der mittleren Leuchtdichte des Objekts gegen den Hintergrund an denselben Pixeln.

| Motiv | jetzt | A | B | C |
| --- | --- | --- | --- | --- |
| Figur zu Fuß, quer | 2,0 | 1,85 | 1,79 | 1,78 |
| Figur, hoch | 1,89 | 1,69 | 1,62 | 1,60 |
| Figur im Glutriff L | 1,09 | 1,7 | 1,38 | 1,96 |
| Gegner gegen Himmel | 3,28 | 2,29 | **1,53** | 1,99 |
| Bildzeit Median ms (3 Läufe) | 2,97 | 3,45 | 3,32 | 3,00 |

Die Bildzeit streut um ±0,6 ms. Ein Unterschied zwischen den Stimmungen ist nicht messbar.

Befund: Die Gegner sind im Original dunkle Formen vor hellem Himmel. In B sind Himmel und Gegner gleich dunkel. B braucht deshalb vor der Übernahme eine Lesbarkeits-Korrektur: Randlicht oder Eigenleuchten an Gegnern, Randlicht an der Figur.

Collage: `docs/qa/grafik-shots/stilproben-mood.jpg` (Zeilen = Motive, Spalten = jetzt | A | B | C).

## 35. Grundstimmung „Verwittert + raues Wetter“

Entscheidung des Product Owners (25.12.2026): Der Grundstil verbindet die Vorlage v1 „Verwittert“ mit v3 „Raues Wetter“. Beide Vorlagen sind von Astra (ChatGPT) übermalte Spielbilder. Sie liegen nicht im Repo. Die Modelle bleiben unverändert. Zusatzdetails aus den Übermalungen (z. B. der Leuchtkorb am Turm) übernehmen wir nicht.

Gemerkt, nicht gebaut: v2 „Ascheschleier“ (fast schwarzweiß, Aschefall) als mögliche Stimmung für ein einzelnes Level.

### Abgleich mit dem Original

- Das Vorbild hat einen eher düsteren Grundton mit warmen Inseln vor einem kühlen Himmel. Diese Stimmung übernehmen wir.
- Farbwerte, Himmel und Texturen des Vorbilds übernehmen wir nicht. Unsere Werte kommen aus den eigenen Vorlagen v1/v3.
- Wie das Vorbild Wetter technisch löst, ist nicht bekannt.

### Umsetzung

| Teil | Umsetzung | Ort |
| --- | --- | --- |
| Himmel | helle, graublaue Wolkendecke, keine Sonnenscheibe, schwacher heller Hof | `ART.mood.grund.sky`, `mood.ts` |
| Licht | Sonne neutral 1,55, Schattenstärke 0,62 (weichere Schatten), Himmelslicht 1,5 | `sun`, `hemi` |
| Wolken | Tönung `#c8d0da`; dunkle Bänke großräumig und zum Rand hin (bis 55 % dunkler), dazwischen helle Lücken | `cloudArt.ts` `setBanks` |
| Farbe | eigene Tonabbildung: ACES, dann Sättigung 0,68, Grün → Oliv 0,6, Schatten leicht kühl; warme, helle Töne (Herzstein, Kristalle, Glut) bleiben satt | `mood.ts` `installGrade` |
| Nässe | Stein und Fels 14 % dunkler und 30 % glatter, Wiese 8 % dunkler (nur neuer Stil) | `materials.ts`, `atlas.ts` |
| Figur | Fülllicht 0,08 statt 0,24: dunkle Silhouette vor hellerem Himmel und Gras | `figureLift` |
| Glutriff | Nebel `#7a6454` → `#66513f`, Himmel oben braungrau, Wolken als Rauch warm getönt, Sättigung 0,92: warm und rauchig, kein Rosa | `ember` |

- Gilt ohne `?mood` in beiden Stilen. Der einfache Stil bekommt Himmel, Licht, Nebel, Wolkenfarbe und Farbabstufung. Die Nässe gibt es nur im neuen Stil.
- `?mood=alt` zeigt die Stimmung vor dem Umbau, nur für Vergleichsbilder.
- Sturm, Blitz und Glutriff bauen auf den neuen Grundwerten auf (`sky.rebase`). Die Nebelstrecke in Ruhe bleibt 180–1300 m.
- Die Farbabstufung kostet keinen eigenen Bilddurchgang. Sie hängt als eigene Tonabbildung (`CustomToneMapping`) an jedem Material. Materialien mit `toneMapped: false` (Glühen, Funken) bleiben unberührt.
- Nicht gebaut:
  - Regenschauer (optional, kein Budget-Nachweis unter 0,5 ms);
  - Pfützenschimmer;
  - Lichtstrahlen durch Wolkenlücken.

### Messung (Pixel 7, WebGL2 unter SwiftShader)

Kontrast: WCAG-Verhältnis der mittleren Leuchtdichte des Objekts gegen den Hintergrund an denselben Pixeln (Bilddifferenz mit/ohne Objekt).

| Motiv | vorher (`?mood=alt`) | neu | Ziel |
| --- | --- | --- | --- |
| Gegner gegen Himmel (Kampf) | 3,28 | **3,39** | ≥ 2,5 |
| Figur zu Fuß, quer | 2,00 | **2,38** | ≥ 2 |
| Figur, hoch | 1,89 | **2,18** | ≥ 2 |
| Figur im Glutriff L | 1,07 | 1,15 | ≥ 2 (offen) |
| Bildzeit Median ms (5 Läufe, zu Fuß) | 3,19 | 3,33 | – |

- Die Bildzeit streut um ±0,7 ms. Die Farbabstufung kostet nicht messbar mehr.
- Offen: Im Glutriff steht die Figur dunkel auf dunklem Grund. Das war vorher auch so. Ein warmer Randglanz der Figur nur im Glutriff wäre der nächste Schritt.

Collage: `docs/qa/grafik-shots/stil-grund.jpg` (Spalten: Referenz jetzt | v1 | v3 | neu im Spiel).

## 36. Runde 21: Korrekturen nach der Prüfung durch Astra

Befund zu r20: Olivgras und bedecktes Licht treffen v1. Im Fußbild verschwinden Holzmaserung und Steinfugen im Schwarz. Von v3 fehlen die unterbrochenen Lichtreflexe auf nassen Flächen.

| Punkt | Umsetzung |
| --- | --- |
| Schatten | Stärke 62 → 50 %; Himmelslicht 1,7 → 1,8, Boden heller (`#8f8874`); dunkle Töne in der Tonabbildung angehoben (`grade.lift` 0,022 linear, wirkt unter ~40 % Helligkeit). Sättigung bleibt 0,68. |
| Nässe | Auf waagerechtem Stein fleckig nach einer Rauschmaske aus der Weltlage. Rauheit trocken 0,75, nass 0,30–0,40. Moos glänzt auf nassen Flecken mit (Rauheit 0,5). Nasse Flecken sind 18 % dunkler. Dazu eine Fake-Spiegelung der Wolkendecke `#c4cfd8` bei streifendem Blick. |
| Herzstein | Bernsteinfarbener Reflex `#ffa040` auf nassem Stein im Umkreis von 4,5 m (Emission, kein Punktlicht). Wirkt nur auf dem Steinsockel, denn um den Herzstein liegt Wiese, kein Pflaster. |
| Himmel | Zenit `#8496a7`, Horizont `#c4cfd8` (heller Streifen hinter den Gegnern). Breite, dunklere Bänder in der Kuppel (`skyBands`), Wolkenbänke mit größerer Wellenlänge. |
| Glutriff | Nur dort an der Figur: warmer Fresnel-Rand `#ffe2ac` (Stärke 3, Schärfe 4) und aufgehellter Rumpf (Fülllicht 1,1). Überblendet mit dem Glutriff-Gewicht (`setFigureEmber`). |

### Messung (Pixel 7, WebGL2 unter SwiftShader)

| Motiv | r20 | r21 | Ziel |
| --- | --- | --- | --- |
| Gegner gegen Himmel | 3,39 | 3,18 | ≥ 2,5 |
| Figur zu Fuß, quer | 2,38 | 2,21 | ≥ 2 |
| Figur, hoch | 2,18 | 2,04 | ≥ 2 |
| Figur im Glutriff L | 1,15 | **2,27** | ≥ 2 |
| Figur im Glutriff, Blick zur Säule | – | **2,07** | ≥ 2 |
| Turmsockel, dunkelste 10 % (sRGB 0–255) | 6 | 43 | Maserung lesbar |
| Bildzeit Median ms (5 Läufe, zu Fuß; Vergleich `?mood=alt`) | 3,33 (alt 3,19) | 3,33 (alt 3,79) | – |

Die Bildzeit streut um ±0,7 ms. Die Nässe und die Bänder kosten nicht messbar mehr.

Eigene Beurteilung:
- Die Schatten tragen jetzt Zeichnung: Steinfugen und Maserung sind lesbar.
- Die nassen Flecken glänzen auf Pflaster und Steinoberseiten. Sie wirken eher milchig als spiegelnd, weil es kein Umgebungsbild gibt.
- Der Himmel bleibt flacher als v1: Die Kuppel hat zu wenige Punkte für feine Wolkenstruktur.
- Im Blick zur Säule steht die Figur vor Gras, nicht direkt vor der hellen Säule. Die Messung gegen die Säule selbst ist offen.
- Kontraste von Figur und Gegner sinken leicht, weil die Schatten heller sind. Alle Ziele bleiben erfüllt.

Collage: `docs/qa/grafik-shots/stil-r21.jpg` (Spalten v1 | v3 | r20 | r21).

## 37. Runde 22: Figur vor der Säule, Nässe am Pflaster

Auftrag: ChatGPT hat r21 geprüft (PR #6) und den Grundstil als abnahmebereit bewertet. Zwei Punkte waren noch offen.

### Figur vor der Säule
- Neuer Messaufbau: Die Figur steht am Inselrand im Glutriff (Level L). Die Kamera sieht über die Figur auf die nächste aktive Riff-Säule. Die hellste Lichtbahn der Säule liegt direkt hinter der Figur. Gemessen wird quer und hoch (Pixel 7), im Stand und in 4 Bildern beim Laufen (Abstand je 8 Schritte).
- Maske: Das Rechteck der Figur auf dem Bildschirm kommt aus der Debug-Funktion `playerBox()`. Gemessen wird der Pixelunterschied mit und ohne Figur innerhalb dieses Rechtecks.
- Getestete Wege:
  1. Dunkle Außenkante (Fresnel-Band ganz außen dunkelt Albedo, Fülllicht und Randglanz ab, Parameter `edge`): Der Kontrast sank auf 1,6–1,8. Der Grund: Die Figur ist vor dem dunklen Abendhimmel heller als der Hintergrund, und eine dunkle Kante nimmt ihr Helligkeit. Der Weg ist eingebaut, steht aber auf 0 (`figureEmber.edge`).
  2. Säulen-Dunst hinter der Figur ausdünnen: Der Dunst der Säule wird in einem kleinen Kreis um die Figur auf dem Bildschirm schwächer (Restdeckkraft 15 %, weicher Übergang von 6 % bis 20 % der Bildhöhe, `TUNING.ember.view.hazeClear`). Ist die Figur verdeckt oder hinter der Kamera, wirkt nichts. Dieser Weg ist aktiv.

| Säule, Kontrast Figur | r21 | r22 |
|---|---|---|
| quer Stand | 1,96 | 2,71 |
| hoch Stand | 2,39 | 2,98 |
| quer Laufen (4 Bilder) | 1,96 / 2,26 / 1,13 / 1,56 | 2,72 / 2,82 / 2,21 / 2,58 |
| hoch Laufen (4 Bilder) | 2,46 / 1,75 / 2,27 / 1,53 | 2,92 / 2,89 / 2,93 / 2,57 |

Alle Bilder erreichen das Ziel von mindestens 2:1. Der Kontrast am Rand (3 px innen gegen 3 px außen) liegt bei 1,8–2,7.

### Nässe am Pflaster
- Die Spiegelung der Wolken folgt einer steileren Fresnel-Kurve: `pow(ndv, 6)` statt `pow(ndv, 3)`, Stärke 0,83 statt 0,55. Frontal ist sie etwa halb so stark, bei flachem Blick stärker.
- Die Spiegelung zerfällt in kurze, schräge Glanzstreifen (gestreckte Wellen), Restanteil 25 %.
- Nasse Flecken sind 13 % dunkler (`wet.dim`, vorher fest 18 % mit milchigem Reflex darüber).
- Fugen bleiben matt und trocken: Die Nässe wird mit dem Verdeckungs-Kanal des ORM-Atlas (`orm.r` unter 0,55) ausgeblendet.
- Der Himmel ist unverändert.
- Pflaster im Fußblick (Ausschnitt, sRGB-Grauwert): Mittel 77,6 → 73,2, hellste 5 % 142,7 → 119,3. Der milchige Schleier ist weg.

### Weitere Messwerte
- Kontraste unverändert: Fuß quer 2,21, hoch 2,04, Gegner 3,18, Glutriff quer 2,27, Säulenblick (alt) 2,09.
- Bildzeit (Pixel 7, SwiftShader): Säulenblick 1,95 ms (quer) und 2,59 ms (hoch); Fußblick quer 4,4 ms, hoch 2,9 ms. Das liegt im Rauschen der früheren Runden.

Collage: `docs/qa/grafik-shots/stil-r22.jpg` (Spalten v3 | r21 | r22; zu Fuß quer, Herzstein nah, Kampf, Figur vor Säule quer und hoch, auch beim Laufen).

## 38. Runde 23: Stimmung zurück auf neutralen Tag, Stil und Stimmung getrennt

Auftrag: Der Product Owner hat am 1.1.2027 entschieden (ki-bruecke PR #6, Kommentar 8278117219): R22 sieht nach Regenwetter aus und ist kein Grundstil. Der düstere Grundton soll später aus den Materialien kommen (Auftrag 007).

### Abgleich mit dem Original
- Das Vorbild zeigt am Tag helles, freundliches Licht. Jedes Gebiet hat eigene Farbtöne und eigenen Lichteinfall (ESSENCE 3). Die Stimmung entsteht dort aus Gebiet und Licht, nicht aus Dauerwetter. **[gesichert, Reviews]**
- Übernommen wird nur das Prinzip: neutraler Tag als Grundlicht, eigene Licht- und Nebel-Signatur je Gebiet (Glutriff), Wetter als Ausnahme. Farben, Himmel und Materialien sind eigene Werte.
- Ob das Vorbild eine Nässe-Darstellung hatte, ist **unbekannt**.

### Umsetzung
- **Stimmung ist ein eigener Baustein** (`ART.mood`, `src/art/mood.ts`). Sie umfasst Licht, Himmel, Nebel, Wolken, Farbabstufung und Nässe. Teile können fehlen: Ohne `light` bleibt das Tageslicht aus `sky.ts`, ohne `wet` ist die Nässe aus. Der Stil (Materialien, Eigenfarben, Texturen) bleibt davon unberührt.
- **`tag` (Standard, beide Stile):**
  - Licht, Himmel, Nebel und Wolken wie vor Runde 19.
  - Keine Nässe, keine Entsättigung, kein Oliv.
  - Tiefen angehoben mit `grade.lift` 0,008 (R22: 0,022).
  - Fülllicht der Figur 0,08 (vorher Atlas-Wert 0,24): Die Figur hebt sich dunkel vom hellen Gras und Himmel ab.
- **Glutriff in `tag`:**
  - Die Kuppel blendet auf eine eigene graublaue Kuppel über, die wie bisher getönt wird (`ember.dome`). Die Sonne wird neutral (`ember.sun`).
  - Damit ist der Glutriff warm-rauchig wie in R22, ohne den rosa Himmel von vor R19.
  - Das Umfärben der Kuppel läuft nur, wenn sich das Glutriff-Gewicht ändert.
  - Warmer Rand 3,5, Fülllicht 1,7 (R22: 3,0 / 1,1), weil das hellere Tageslicht fehlt. Die dunkle Außenkante bleibt aus.
- **Unabhängig von der Stimmung:** Der Säulen-Dunst wird hinter der Figur dünner (`hazeClear`, Runde 22). Der helle Horizont hinter den Gegnern kommt aus dem Tageshimmel.
- **`nass`** (`?mood=nass`): Runde 22 unverändert, mit Nässe-Technik. Vorgesehen für Sturm oder ein einzelnes Level.
- **`alt`** (`?mood=alt`): Stand vor Runde 19 ohne jede Anpassung. Nur für Vergleichsbilder.

### Messwerte (Pixel 7, SwiftShader, neuer Stil)
Kontrast: WCAG-Verhältnis Objekt gegen Hintergrund an denselben Pixeln. Bei der Säule liegt die Maske im Bildschirm-Rechteck der Figur.

| Motiv | vor R19 (alt) | R22 (nass) | R23 (tag) | Ziel |
|---|---|---|---|---|
| Gegner (Kampf) | 3,28 | 3,18 | 3,17 | ≥ 2,5 |
| Figur zu Fuß quer | 2,00 | 2,21 | 2,17 | ≥ 2 |
| Figur zu Fuß hoch | 1,89 | 2,04 | 2,06 | ≥ 2 |
| Glutriff quer (Figur vor Gras) | 1,05 | 2,27 | 2,12 | ≥ 2 |
| Glutriff, alter Säulenblick | 1,13 | 1,72 | 2,47 | ≥ 2 |
| Figur vor Säule quer, Stand / Laufen 4 Bilder | 1,13 / 1,07–1,26 | 2,86 / 2,59–2,86 | 3,01 / 3,07–3,35 | ≥ 2 |
| Figur vor Säule hoch, Stand / Laufen 4 Bilder | 1,10 / 1,01–1,03 | 2,96 / 2,90–3,01 | 3,08 / 3,25–3,36 | ≥ 2 |

Turmsockel im Fußblick (sRGB-Grauwert, Steinhaufen unten rechts; Detail = mittlerer Unterschied benachbarter Pixel):

| | p10 | p50 | p90 | Detail |
|---|---|---|---|---|
| vor R19 | 8 | 24 | 75 | 2,27 |
| R22 | 43 | 50 | 86 | 1,16 |
| R23 | 26 | 36 | 79 | 1,66 |

Die Tiefen saufen nicht mehr ab, Maserung und Fugen bleiben lesbar. Die Fläche ist weniger ausgewaschen als in R22.

Bildzeit (Fußblick, 5 Läufe im Wechsel, Median): vor R19 2,39 ms, R23 2,18 ms. Kampf 2,6 ms, Glutriff 2,1 ms, hoch 2,5 ms, Säule 1,5 ms. Die Unterschiede liegen im Rauschen.

Collage: `docs/qa/grafik-shots/stil-r23.jpg` (Spalten vor R19 | R22 | R23; Heimat-Totale, zu Fuß quer, Kampf, Glutriff, Figur vor Säule quer, Pixel 7 hoch, Figur vor Säule hoch beim Laufen).

## 39. Runde 24: Gemalte Materialkacheln (Auftrag 014)

Auftrag: Der Grundstil entsteht über die Materialien (PO 1.1.2027). Astra hat sechs nahtlose, gemalte Albedo-Kacheln nach v1 „Verwittert“ geliefert (ki-bruecke PR #14, Commit 177cc0a): Gras, Fels, Holz, Stein, Messing, Tuch, je 1024² PNG. Nur der Stil „neu“ nutzt sie. Der Stil „einfach“ bleibt unverändert.

### Abgleich mit dem Original
- Das Vorbild nutzt klassische, gemalt wirkende Texturen auf einfacher Geometrie. Das ist die Technik der Zeit um 2002. **[gesichert, Screenshots und Reviews]**
- Übernommen wird nur das Prinzip: Der Charakter kommt aus gemalten Oberflächen, nicht aus Licht und Wetter. Die Kacheln sind eigene Arbeiten (Astra, Auftrag 014). Aus dem Original wurde keine Datei und kein Muster übernommen.
- Welche Auflösungen und Kachelgrößen das Vorbild hatte, ist **unbekannt**.

### Einbau
- **Build-Vorstufe** `scripts/materialkacheln.py`: Sie verkleinert kachelnd (Rand ringsum fortgesetzt, Lanczos, linear gerechnet): Gras und Fels auf 512², Holz, Stein, Messing und Tuch auf 256². Je Datei wird das kleinere Format gewählt: WebP (Qualität 92) oder PNG. WebP ist überall kleiner bei einem PSNR von 40,9–42,2 dB, also ohne sichtbare Fehler. Die 1024er Master liegen nicht im Repo (9,4 MB), sondern in ki-bruecke. Ins Repo kommen die verkleinerten Dateien und `manifest.json` mit den Prüfsummen der Quellen. Zur Laufzeit wird nichts verkleinert.
- **Laden:** Der Textur-Worker lädt die Albedo (`src/art/material/*.webp`, Vite-Asset mit Hash), dekodiert sie (`createImageBitmap`, ohne Farbraumwandlung) und leitet Normalen und ORM ab (`derivePainted` in `bakeCore.ts`). Die gemalte Fassung geht gleich als Vorschau und in voller Auflösung raus. Schlägt das Laden fehl, backt der Worker prozedural (Rückfall). `?mat=proc` schaltet die Kacheln ab.
- **Cache:** Der Fingerabdruck enthält die Kachelfassung (`PAINTED_VERSION`), die Ableitung und den Modus (gemalt oder prozedural).
- **Zuordnung:** Gras und Fels gehen in die eigenen Texturen (Gelände, Inselunterseite, Trümmer). Holz, Stein, Messing und Tuch sowie Fels gehen in die Atlas-Zellen, der Atlas bleibt bei einem Zeichenaufruf. Eisen, Tau, Rinde, Laub, Erde, Basalt und Asche bleiben prozedural.
- **Normalen und ORM aus Masken**, nicht aus der Helligkeit allein. Lieber schwach als falsch:
  - Stein: Fugen sind lokal dunkle Linien (Albedo gegen ihre Umgebung). Sie werden zu Rinnen, die Quader leicht gefast. Verdeckung in den Fugen 50 %.
  - Fels: Risse und Lagenkanten aus derselben Maske, Facetten schwach aus der geglätteten Helligkeit, Flechten rauer.
  - Holz: Fasern als Hochpass quer zur Maserung, längs gestreckt, Risse als Rillen. Die Maserung läuft senkrecht im Bild, also längs am Bauteil wie bisher.
  - Messing: Patina (grünlich) ist matt und nicht metallisch, Oxidation rauer, Dellen schwach.
  - Tuch: Die Fäden sind bei 256 px nicht mehr in der Albedo. Die Normale kommt aus der Leinwandbindung des bisherigen Generators, dazu schwache Flecken.
  - Gras: schwacher Hochpass.
- **Keine doppelte Verfälschung** (ART.painted):
  - Teil-Tönungen (Vertex-Farben) behalten auf gemalten Zellen nur 35 % ihres Farbtons. Helligkeit, Verdeckung und Kantenabrieb bleiben.
  - Die Holz-Aufhellung (×1,32, grauer) entfällt. Das Moos in dunklen Stellen ist schwächer (0,25 statt 0,6).
  - Helligkeit je Werkstoff: Fels ×1,7 und Messing ×1,5, weil die Kacheln deutlich dunkler gemalt sind (mittlere Leuchtdichte Fels 0,15 statt 0,37, Messing 0,13 statt 0,30).
  - Die Wiese bekommt einen leichten Farbabgleich (×0,86/1,04/0,92): Aus der Entfernung mittelt die Kachel zu Khaki, v1 zeigt Salbei-Oliv. Die Großflecken im Geländeshader sind halb so stark, und ihre Schwellen sind auf die neue mittlere Helligkeit bezogen.
- **Kantenabrieb:** nur an echten Bauteilkanten (Baukasten, unverändert).
- **Figur im Glutriff:** Fülllicht 1,9 statt 1,7. Die Figur trägt jetzt die gemalten Zellen (Messing dunkler), der Kontrast vor Gras lag sonst bei 1,99.

### Messwerte (Pixel 7, SwiftShader)
Spalten: alt = Texturen vor R24 bei Stimmung `tag` (`?mat=proc`) | R24 `tag` | R24 `nass`.

| Kontrast | alt | R24 tag | R24 nass | Ziel |
|---|---|---|---|---|
| Gegner | 3,17 | 3,19 | 3,20 | ≥ 2,5 |
| Figur zu Fuß quer | 2,17 | 2,30 | 2,26 | ≥ 2 |
| Figur zu Fuß hoch | 2,06 | 2,16 | 2,07 | ≥ 2 |
| Glutriff quer | 2,12 | 2,06 | 2,42 | ≥ 2 |
| Glutriff, alter Säulenblick | 2,15 | 2,60 | 2,33 | ≥ 2 |
| Figur vor Säule, quer und hoch, Stand und 4 Bilder Laufen | 2,95–3,43 | 2,98–3,37 | 2,40–2,85 | ≥ 2 |

| Budget | alt | R24 | Grenze |
|---|---|---|---|
| Ladegröße Texturen | 0 (im Code erzeugt) | +170 KB (6 WebP) | +1,5 MB |
| Texturspeicher (GPU) | ≈ 18 MB | ≈ 18 MB (gleiche Größen) | 24 MB |
| Start kalt, CPU 1× / 4× (Median aus 3) | 3,13 s / 6,01 s | 3,17 s / 6,35 s | +0,5 s |
| Start warm, CPU 1× / 4× | 3,01 s / 6,22 s | 2,82 s / 6,04 s | +0,5 s |
| Textur Gras im Worker (laden + ableiten) | 150 ms (backen) | 170 ms | – |
| Bildzeit Fuß / Kampf / Gleiter / Glutriff / hoch | 3,2 / 2,7 / 1,3 / 2,2 / 2,4 ms | 2,9 / 2,9 / 1,4 / 2,1 / 2,2 ms | – |

Die Start- und Bildzeiten unterscheiden sich im Rahmen des Rauschens (±0,3 s bzw. ±0,5 ms). „Warm“ heißt hier: zweiter Start mit dem Cache, der beim ersten Start bis zum Neuladen gefüllt war.

### Selbstkritik
- **Gemalt wie v1?** Holz (ausgeblichen graubraun, Fasern längs), Tuch, Stein und die Inselunterseite wirken deutlich gemalter und verwitterter als vorher. Das ist auf den ersten Blick zu sehen. Die Wiese ist oliv mit Stroh und Erde statt sattgrün.
- **Matschig:** Die Wiese wirkt im Nahbereich (Hochformat, unteres Bilddrittel) streifig verschwommen. Die breiten Pinselstriche werden flach gesehen gestreckt. Vorher gab es feine Halme. Möglich ist eine kleinere Kachelfläche für den Nahbereich oder eine eigene Halm-Normale.
- **Gekachelt:** Auf großen Flächen ist keine Wiederholung zu sehen. Die Großflecken und die zweite gedrehte Abtastung im Geländeshader wirken weiter.
- **Tuch flach:** Die Segel und der Gleiter wirken flach. Die Bindung ist erst aus der Nähe als Normale zu sehen, aus der Entfernung bleibt ein ruhiges Leinen. Die Flicken sind Geometrie und helfen.
- **Skalierung:** Holz (1,3 m) und Messing (0,6 m) passen. Stein (1,4 m) zeigt auf kleinen Einzelquadern (Herzstein-Sockel) gemalte Fugen innerhalb eines Quaders („Stein im Stein“). Dafür wäre eine Stein-Kachel ohne Fugen für Einzelsteine nötig.
- **Stilbruch:** Die prozeduralen Baumkronen sind jetzt das sattgrünste Element im Bild und passen nicht mehr zur oliven Wiese. Eine gemalte Laub-Kachel wäre der nächste Schritt.

Collage: `docs/qa/grafik-shots/stil-r24.jpg` (Spalten alt | R24 tag | R24 nass; Heimat-Totale, zu Fuß quer, Turm, Windrad, Herzstein nah, Kampf, Gleiter, Glutriff, Glutriff von außen, Pixel 7 hoch).

## 40. Runde 24b: Korrekturen nach der Prüfung durch Astra (ohne neue Kacheln)

Auftrag: Astra hat R24 geprüft (ki-bruecke PR #14, Kommentar 8281247893). R24 `tag` bleibt die Basis. Neue Kacheln (`gras-nah`, `laub`, `stein-einzel`) gibt erst der PO frei. Diese Runde korrigiert nur mit vorhandenen Mitteln: Gras, Laub, Sockelsteine, Fels, Holz, Messing, Tuch. Die Stimmung `tag` bleibt unverändert.

### Abgleich mit dem Original
- Wie in §39: Übernommen wird nur das Prinzip gemalter Oberflächen. Keine Datei und kein Muster aus dem Vorbild. Die Vergleiche laufen gegen die eigenen v1-Vorlagen „Verwittert“.
- Ob das Vorbild eine Detailtextur für den Boden im Nahbereich hatte, ist **unbekannt**.

### 1. Gras: erst gemessen, dann korrigiert
Maß: Laplace-Energie (Hochfrequenz) im Bodenbereich derselben Kameras.

| Ursache | Befund |
|---|---|
| WebP gegen PNG (512², gleiche Verkleinerung) | WebP 0,0650, PNG 0,0636: WebP verliert keine Schärfe |
| Anisotropie 1× / 4× / 8× / 16× | flacher Blick 0,0108 / 0,0146 / 0,0147 / 0,0147; über 4× kein Gewinn (SwiftShader, auf GPU evtl. etwas mehr) |
| Mipmaps | nicht einzeln abgeschaltet; der Sprung 1× → 4× zeigt, dass schräg gesehene Mip-Stufen wirken, darüber bringt die Filterung nichts mehr |
| Welt-UVs | die Oberseite hat schon Welt-UVs (x, z / 4,5 m); Streckung an Hängen ≤ 1,2, Steilhänge zeigen Fels |
| Texeldichte | **Hauptursache:** 512 px auf 4,5 m = 114 px/m. Bei 1,5–3 m Abstand zeigt der Bildschirm 270–600 Bildpunkte je Meter. Die Kachel wird 2,4- bis 5-fach vergrößert |

Folgen:
- Anisotropie bleibt bei 4× (Budget). Mit `?aniso=n` lässt sie sich zum Messen überschreiben.
- **Nahbereichs-Detailschicht** (Slot `grassNear`, `ART.painted.near`): eigene Halmkachel in Weltmaß (`ART.tile.grassNear` 1,0 m), bis 8 m voll sichtbar, bei 8–18 m ausgeblendet. Sie moduliert die Makro-Wiese relativ zu ihrem Mittelwert (Farbe k = 0,75) und bringt Halm-Normalen (0,6). Die 4,5-m-Kachel bleibt die Makrofarbe. Platzhalter: prozedural gezeichnete Halmstriche (gebündelt, gerichtet mit Streuung, oliv/stroh/dunkeloliv), 256², im Worker gebacken. Die spätere Kachel `gras-nah` kommt in denselben Slot. Dann `ART.painted.near.mean` neu messen (ein Test prüft den Wert).
- Die alte Nahstruktur (dritte Abtastung der Makrokachel, 3,7-fach) entfällt.
- **Grasbüschel** oliv statt saftgrün (Grundfarbe linear 0,25/0,27/0,10), Töne oliv, salbei-oliv und stroh, Rauheit 1 (kein Glanz). Kein Schärfefilter.
- Ergebnis: Hochfrequenz im Nahbereich 2,4- bis 3,6-fach höher (flacher Blick 0,0146 → 0,0342, steiler Blick 0,0115 → 0,0338, Pixel 7 hoch unten 0,0354 → 0,0455).

### 2. Laub
- Kronentöne nach den Eigenfarb-Richtwerten #414b35, #62694c, #85815b und einem Zwischenton. Tönung = Zielfarbe geteilt durch die mittlere Laubtextur (linear 0,38/0,43/0,32) und die mittlere Kronenschattierung (0,8), im Sonnenlicht um etwa 12 % zurückgenommen. Jede Krone bekommt einen der vier Töne, die Laubbüsche der Trümmer auch.
- Matt: Rauheit 0,95 statt 0,7, Normalen 0,5 statt 1. Keine neue Geometrie, kein globaler Graufilter. Die Stimmung `nass` ist unabhängig davon.

### 3. Sockelsteine: eigener Slot „Einzelstein“
- Neuer Werkstoff `stoneBlock` (Atlas-Zelle 9 im freien 8. Atlasfeld, Textur `block`). Die Pflasterkachel `stone` bleibt für Plattenflächen und Mauerkerne.
- `block` wird vorerst aus `stone.webp` abgeleitet: Fugen (lokal dunkle Linien, erweitert um die hellen Fasen) werden mit der Farbe der Umgebung gefüllt, die Töne der einzelnen Steine angeglichen (Tiefpass ersetzt, Feinheiten bleiben). Normalen und Verdeckung kommen nur aus den Facetten, ohne Fugen. Die spätere Kachel `stein-einzel` kommt in denselben Slot (`PAINT_URL.block`).
- Zuordnung: Alle Feldsteine (`fieldstone`, auch die groben), die Deckplatte des Herzsteins und die Deckplatte des Generators. Die Segmentplatte des Geschützturms bleibt Pflaster.
- Grünes Pflaster (Pixel 7 hoch): Die Moosflecken auf waagerechten gemalten Stein- und Felsflächen sind auf 0,2 statt 0,8 reduziert (`ART.painted.mossPatch`). v1 hat einzelne Flechten, die bringt die Kachel selbst mit.

### 4. Fels
- **Holzmaserung erklärt:** Die Inselunterseite lief über Zylinder-UVs (Umfangswinkel, Höhe). An flachen Kegelflanken und schmalen Zapfen wurde die Kachel stark gestreckt bzw. gestaucht. Das ergab die waagerechten Striemen.
- **Dreiseitige Projektion** (Modellraum, Gewichte aus der Normalen hoch 4) für Farbe, Normalen und ORM, auf der Unterseite, den Trümmern und dem Fels im Gelände. Die Lagen der Kachel liegen waagerecht wie gemalt, im Maßstab 5 m.
- Kleinteilige Normalen auf 0,5 gedämpft.
- **Die Aufhellung ×1,7 entfällt.** Stattdessen werden die Schichtfarben (Vertex-Farben) auf die Kachel abgestimmt (`ART.painted.rock`): Farbton nur zu 50 %, Helligkeit relativ zu 0,36 mit Exponent 0,75. Die Lagen bleiben lesbar, dunkle Lagen drücken die Kachel nicht mehr ins Schwarze.
- Helle Bruchkanten: Lippen der Lagen (leicht nach oben zeigend) sind bis zu 40 % heller.
- Glutriff: Dieselbe Projektion gibt dem rötlichen Fels schichtige, gebrochene Flächen statt Holzstruktur. Die Glutfels-Inseln mit Basalt bleiben unverändert.

### 5. Holz, Messing, Tuch
- **Keine Vervielfachung alter Tints mit der neuen Albedo** (`ART.painted.cells`): Je gemalter Atlas-Zelle gibt es eine Bezugshelligkeit der Vertex-Farben (ref, gemessener Median: Holz 0,28, Stein 0,43, Messing 0,84, Fels 0,35) und eine Zielhelligkeit (level). Bei der Median-Vertex-Farbe zeigt die Zelle die Kachel × level. Tönung, Verdeckung und Kantenabrieb wirken nur relativ dazu und gestaucht (Exponent 0,75). Vorher lag Holz bei 0,28 × Kachel: Die Maserung am Turm verschwand im Dunkel.
- Holz: level 0,7. Die graubraunen Fasern sind am Windrad und am Turm erkennbar.
- Messing: neutraler Test ohne alte Tints (Farbton-Anteil 0). Statt ×1,5 eine großflächige matte Grünpatina (`ART.painted.brassPatina`, Weltlagen-Maske, nicht metallisch, Rauheit 0,9). Der Abrieb bleibt an den echten Kanten (Baukasten).
- Tuch: Kachel 0,7 m statt 1,2 m, dazu eine großflächige matte Helligkeitsvariation (±14 %).
- Normalen und ORM bleiben aus Materialmasken abgeleitet (§39). Neu ist nur der Einzelstein, ohne Fugenmaske.

### Messwerte (Pixel 7, SwiftShader, gleiche Kameras und gleiches Licht)

| Kontrast | R24 tag | R24b tag | Ziel |
|---|---|---|---|
| Gegner | 3,19 | 3,23 | ≥ 2,5 |
| Figur zu Fuß quer | 2,30 | 2,21 | ≥ 2 |
| Figur zu Fuß hoch | 2,18 | 2,08 | ≥ 2 |
| Glutriff quer | 2,06 | 2,17 | ≥ 2 |
| Figur vor Säule, quer und hoch, Stand und 4 Bilder Laufen | 2,98–3,37 | 3,05–3,52 | ≥ 2 |

Die Figur zu Fuß verliert etwas Kontrast, weil die Halmschicht den Boden hinter ihr heller und unruhiger macht. Das Glutriff hat jetzt mehr Reserve.

| Budget | R24 | R24b | Grenze |
|---|---|---|---|
| Ladegröße Texturen | 170 KB | 170 KB (Einzelstein aus stone.webp, Halme prozedural) | +1,5 MB |
| Texturspeicher (GPU) | ≈ 18 MB | ≈ 19 MB (+ Halmkachel 256², der Einzelstein liegt im freien Atlasfeld) | 24 MB |
| Start kalt, CPU 1× / 4× (Median aus 3) | 3,17 s / 6,35 s | 3,02 s / 5,39 s | +0,5 s |
| Start warm, CPU 1× / 4× | 2,82 s / 6,04 s | 2,73 s / 5,44 s | +0,5 s |
| Worker: Halmkachel / Einzelstein | – | 336 ms / 76 ms (parallel, danach im Cache) | – |
| Bildzeit Fuß / Kampf / Glutriff / hoch / Nahgras | 2,9 / 2,9 / 2,0 / 2,3 / 1,2 ms | 2,6 / 2,4 / 2,1 / 2,0 / 1,3 ms | – |

Die Fels-Projektion kostet 9 statt 3 Texturzugriffe auf der Unterseite. Die Bildzeit zeigt das im Rahmen des Rauschens nicht.

### Selbstkritik
- **Gras:** Aus der Nähe sind jetzt Halmgruppen zu sehen statt verschmierter Striche. Der Platzhalter wirkt noch etwas gleichförmig nadelig. Die gemalte `gras-nah` soll gebündelter und weicher sein.
- **Laub:** gedämpftes Oliv statt Grellgrün, matt. Die einzelnen Polygon-Blätter der Kronen bleiben sichtbar. Das löst erst eine gemalte Laubkachel oder ein Modellpass. Die hellste Krone wirkt im Sonnenlicht noch etwas gelblich.
- **Sockel:** keine Fugen mehr im Quader. Der abgeleitete Einzelstein zeigt noch schwache Reste des Steinmusters (helle Facetten). Das löst `stein-einzel`.
- **Fels:** keine Holzstruktur mehr, die Lagen sind im richtigen Maßstab. Die Unterseite in der Heimat-Totale ist um 13 % heller (mittlere Leuchtdichte 0,082 → 0,092), bleibt im Gegenlicht aber dunkel. Sie liegt im eigenen Schatten.
- **Messing:** Die Patina ist als matte Flecken zu sehen. Ob die Weltlagen-Maske auf kleinen Teilen zu gleichmäßig wirkt, muss Astra beurteilen.

Collage: `docs/qa/grafik-shots/stil-r24b.jpg` (Spalten R24 tag | R24b tag; Gras nah flach und steil, Laub am Windrad, Herzstein-Sockel, Turm nah, Heimat-Totale, Glutriff von außen, Glutriff-Insel nah, zu Fuß quer, Pixel 7 hoch; außer „zu Fuß“ ohne HUD).

## 41. Runde 24c: Zweite Kachellieferung (gras-nah, laub, stein-einzel)

Auftrag: Astra hat drei weitere Kacheln geliefert (ki-bruecke PR #14, Commit dbdee10, Kommentar 8283025756). Der PO hat sie freigegeben. Alle drei Kacheln sind 1024² RGB und nahtlos. Verwendet werden nur die Master, nicht die Versatz- und 3×3-Bilder. Licht und Wetter bleiben unverändert.

### Abgleich mit dem Original
Wie §39 und §40. Es sind eigene Kacheln, aus dem Vorbild wurde nichts übernommen.

### Einbau
- **Build-Vorstufe:** `scripts/materialkacheln.py` kennt jetzt neun Kacheln: `gras-nah` → `grassNear` 512², `laub` → `leaves` 256², `stein-einzel` → `block` 256².
  - Alle drei sind als WebP gespeichert (PSNR 40,3–42,9 dB).
  - Das Manifest enthält zusätzlich die mittlere Albedo (linear) je Kachel.
  - Die Ladegröße steigt von 170 KB auf 266 KB.
  - `PAINTED_VERSION` steht jetzt auf `k014-dbdee10-d3`, damit der Cache der alten Fassung verfällt.
- **gras-nah** liegt im Slot `grassNear` und wirkt als Nahdetail über `gras.png`, nicht als Ersatz.
  - Kachelmaß 0,8 m, Stärke der Farbmodulation 1,3, Halm-Normalen 0,9.
  - Bezug der Modulation ist die gemessene Kachel-Mitte (`near.mean`). Ein Test gleicht sie mit dem Manifest ab.
  - Der prozedurale Halmgenerator bleibt als Rückfall (`?mat=proc` oder Laden fehlgeschlagen), mit eigenem Bezug `meanProc`.
  - Normalen und ORM kommen aus dem Hochpass: Lücken liegen tiefer, die Oberfläche ist matt.
- **laub** liegt im Slot `leaves`.
  - Die Kachel hat kein Alpha. Darum werden die dunklen Lücken zwischen den Blattbüscheln durchsichtig (Maske aus lokaler Dunkelheit, etwa 11 %). So bleiben die Kronen durchbrochen.
  - Die Kronentönung ist fast neutral (je Krone grünlich, warm, kühl oder etwas dunkler). Die Helligkeit kommt aus `cells.leaves` (Faktor 1,5 / 0,85), nicht aus einem abdunkelnden Grundton.
  - Jede der zwölf Kronenvarianten hat eine eigene UV-Phase.
  - Rauheit 0,95, Normalen 0,5.
  - Im prozeduralen Modus gelten weiter die Tönungen aus Runde 24b. Der Geometrie-Cache-Schlüssel enthält den Modus.
- **Kronen im Fernbild fast schwarz: Ursache gefunden.** Die Kronen empfingen Schatten und verschatteten sich selbst durch ihre alpha-getesteten Büschel. Jetzt werfen sie Schatten, empfangen aber keinen. Licht und Tiefe kommen aus der Kronenschattierung (Vertex-Farben).
- **stein-einzel** liegt im Slot `stoneBlock` (Atlas-Zelle 9).
  - Kachelmaß 0,8 m, passend zu Blöcken von 0,4–0,9 m.
  - Die Kachel ist hell und beige (sRGB ≈ 149/137/126). Darum ist die Zielhelligkeit level 0,62 statt 0,8.
  - Normalen aus den Pinselfacetten (Stärke 2,5), Haarrisse als feine Rillen. Keine Fugen, keine Blockränder. Die Kantenabnutzung kommt aus den Meshkanten.
  - Die Ableitung aus der Steinkachel (Runde 24b) entfällt.
- **Klippen:** Die groben Bruchflächen und Schichten sind betont, feine Streifen gedämpft (`ART.painted.rock`):
  - Kachelmaß der Projektion 7 m statt 5 m.
  - Kontrast der Kachel um ihre Mitte 0,7.
  - 35 % Flächennormale: Die Facetten der Schichtblöcke werden als Bruchflächen lesbar.
  - Schichtfarben voll (lumK 1).

### Messwerte (Pixel 7, SwiftShader, gleiche Kameras und gleiches Licht)

| Kontrast | R24b | R24c | Ziel |
|---|---|---|---|
| Figur zu Fuß quer | 2,21 | 2,20 | ≥ 2 |
| Figur zu Fuß hoch | 2,08 | 2,08 | ≥ 2 |
| Glutriff quer | 2,17 | 2,17 | ≥ 2 |

Gegner und Säule wurden nicht neu gemessen. Am Himmel und an den Säulen hat sich nichts geändert.

| Nahbereich Gras (Hochfrequenz) | R24 | R24b (Platzhalter) | R24c (gras-nah) |
|---|---|---|---|
| flacher Blick | 0,0146 | 0,0342 | 0,0216 |
| steiler Blick | 0,0115 | 0,0338 | 0,0183 |
| Pixel 7 hoch, unten | 0,0354 | 0,0455 | 0,0377 |

| Budget | R24b | R24c | Grenze |
|---|---|---|---|
| Ladegröße Texturen | 170 KB | 266 KB | +1,5 MB |
| Texturspeicher (GPU) | ≈ 19 MB | ≈ 22 MB (Halmkachel 512² statt 256²: +3,1 MB; Laub gleich groß, Einzelstein im Atlas) | 24 MB |
| Start kalt, CPU 1× / 4× (Median aus 3, beide Stände direkt nacheinander gemessen) | 3,60 s / 6,41 s | 3,39 s / 6,39 s | +0,5 s |
| Start warm, CPU 1× / 4× | 3,04 s / 6,07 s | 3,23 s / 6,29 s | +0,5 s |
| Worker: gras-nah / Laub / Einzelstein | – | 176 / 29 / 34 ms | – |
| Bildzeit Fuß / Glutriff / hoch (je 3 Läufe im Wechsel) | 3,5–3,8 / 2,6–3,1 / 2,2–2,7 ms | 2,9–3,9 / 2,8–3,0 / 2,5–2,9 ms | – |

- Der Rechner war in dieser Runde stärker ausgelastet als in R24b. Darum sind alle Zeiten höher. Der Vergleich gilt nur zwischen den direkt nacheinander gemessenen Ständen.
- Im Rückfall `?mat=proc` backt der Halmgenerator jetzt 512² statt 256² (etwa 1,6 s im Worker, parallel zum Start).

### Selbstkritik
- **Gras:** Die gemalten Halmgruppen sind weicher und natürlicher als der Platzhalter. Die kreuzweise Gleichförmigkeit ist weg. Dafür ist der Nahbereich weniger scharf als in R24b (Hochfrequenz etwa −40 %), aber noch schärfer als in R24. Bei 3–10 m und flachem Blick wirkt die Wiese wieder leicht verwischt. Stärker modulieren wäre möglich. Ich habe darauf verzichtet, weil es wie ein Schärfefilter wirken würde.
- **Laub:** Die Kronen in der Nähe zeigen jetzt gemalte Blattbüschel. Im Fernbild sind sie oliv statt fast schwarz, im Gegenlicht aber weiter dunkel. Aus der Nähe wirken die Lücken (dunkles Kroneninneres) etwas fleckig wie Tarnmuster. Die polygonale Kronenform bleibt. Die kann erst ein Modellpass lösen.
- **Sockel:** Die Steine sind graubraun mit Pinselfacetten und Haarrissen, weniger glatt und weniger beige. In der Spielkamera sind die Haarrisse kaum zu sehen.
- **Klippen:** gröber und facettiert, die feinen Streifen treten zurück. Im Glutriff gut zu sehen, in der Heimat-Totale nur gering. Die flächigen Facetten zeigen an manchen Stellen die Dreiecke der Geometrie.

Collage: `docs/qa/grafik-shots/stil-r24c.jpg` (Spalten R24b tag | R24c tag; Gras nah flach und steil, Laub am Windrad, Bäume im Fernbild, Herzstein-Sockel, Turm nah, Heimat-Totale, Glutriff von außen, zu Fuß quer, Pixel 7 hoch).

## 42. Runde 24d: Laub nachgeführt

Auftrag: Im Motiv „Laub am Windrad“ wirkt die Krone aus der Nähe gelblich und fleckig wie ein Tarnmuster, schlechter als in R24b. Ziel ist ein gedämpftes Salbei-Oliv nach Astras Richtwerten (#414b35 / #62694c / #85815b). Keine neue Geometrie. Licht und Wetter bleiben unverändert.

### Abgleich mit dem Original
Wie §39. Es ist eine reine Farbabstimmung der eigenen Kachel.

### Ursachen
- Die Kachel selbst ist olivgelb (Mittel sRGB 96/97/63, wenig Blau).
- Die warme Kronenschattierung (oben Rot +5 %, Blau −10 %), die warme Kronentönung und der Faktor 1,5 haben das Gelb verstärkt.
- Die Lückenmaske (etwa 11 %) hat aus der Nähe dunkle Löcher gezeigt: das Tarnmuster.
- Kachelmaß 1,6 m: Einzelne Blätter wurden etwa 30 cm groß.

### Änderungen
- **Farbführung beim Ableiten** (`ART.painted.leafGrade`):
  - Die Helligkeit der Kachel wird um ihren Median auf 60 % gestaucht.
  - Dann wird sie auf die Rampe #414b35 → #62694c → #85815b gelegt (Perzentile 10/50/90). 20 % der Originalfarbe bleiben erhalten.
  - Lücken sind nur noch an den tiefsten Stellen durchsichtig. Die übrigen Lücken werden leicht abgedunkelt, nicht schwarz.
- Die Kronentönung ist ohne warmen Ton. Die Wärme der Kronenschattierung ist mit gemalter Kachel auf 30 % gesenkt. Im prozeduralen Rückfall bleibt alles wie bisher.
- Der Laubfaktor sinkt von 1,5 auf 1,35.
- Das Kachelmaß sinkt von 1,6 m auf 0,9 m. Das gilt auch für den prozeduralen Rückfall.
- `PAINTED_VERSION` steht jetzt auf `k014-dbdee10-d4`.

### Prüfung
- Kontrast der Figur zu Fuß: quer 2,21, hoch 2,08 (vorher 2,20 / 2,08).
- Im Fernbild bleiben die Kronen oliv und werden nicht schwarz.
- Collage: `docs/qa/grafik-shots/stil-r24d.jpg` (Spalten R24b | R24c | R24d).

### Selbstkritik
- Aus der Nähe ist das Laub jetzt ruhiges Salbei-Oliv mit feinen Blättern.
- Das Blattmuster ist auf den großen Kronenflächen noch als Wiederholung erkennbar.
- Die Kronen sind fast geschlossen. Ihre polygonale Form tritt dadurch wieder stärker hervor. Das kann erst ein Modellpass lösen.

## 43. Runde 24e: kleine Korrekturen vor dem Live-Schalten

Auftrag: Astras Schlussprüfung (ki-bruecke PR #15, Kommentar 8291473896) empfiehlt, mit kleinen Korrekturen live zu schalten. Keine neuen Texturen, keine höhere Auflösung. Licht, Wetter und Grading bleiben unverändert.

### Abgleich mit dem Original
Wie §39. Es ist eine reine Abstimmung der eigenen Kacheln.

### Änderungen
- **Laub:**
  - Die untere Rampenstufe ist von #414b35 auf #48523c gehoben.
  - A/B-Test des Kachelmaßes: 1,15 m gegen 0,9 m. Bei 1,15 m sind die einzelnen Blätter und Blattgruppen am Windrad klarer zu erkennen. Die Wiederholung fällt nicht stärker auf, weil die UV-Phasen je Krone bleiben. Übernommen: 1,15 m.
- **Einzelstein:**
  - Im Tageslicht wirken die Blöcke am Herzstein-Sockel graubraun, aber flach. Gemessen: obere Fläche sRGB ≈ 154/132/104, Helligkeitsstreuung innerhalb einer Fläche 9 %.
  - Darum ist der Albedo-Kontrast um den Kachelmittelwert um 10 % erhöht (`ART.painted.blockContrast` 1,1).
  - Die Wirkung ist im Bild kaum messbar (Streuung 9,2 % → 9,3 %), weil die Kachel selbst nur 4,4 % Kontrast hat.
- **Debug:** `__driftholm.texMem()` misst den Texturspeicher aus der Buchführung von three.js (`renderer.info.memory`), je Textur mit Namen und Größe.
- `PAINTED_VERSION` steht jetzt auf `k014-dbdee10-e1`.

### Messwerte (SwiftShader, Pixel 7, gleiche Kameras)

| Messung | R24d | R24e |
|---|---|---|
| Kontrast Gegner | 3,24 | 3,24 |
| Kontrast Figur quer | 2,21 | 2,21 |
| Kontrast Figur hoch | 2,08 | 2,08 |
| Kontrast Glutriff | 2,17 | 2,17 |
| Kontrast Säule | 3,01–3,54 | 3,01–3,52 |
| Krone quer, Schattenseite (Helligkeit linear) | 0,0280 | 0,0284 |
| Start kalt, CPU 1× / 4× | 2,99 / 5,42 s | 2,89 / 5,15 s |
| Start warm, CPU 1× / 4× | 2,62 / 5,14 s | 2,45 / 4,83 s |
| Bildzeit Fuß / Kampf / Gleiter / Glutriff / hoch / Gras (ms) | 2,5 / 3,4 / 1,35 / 2,1 / 2,3 / 1,1 | 2,5 / 2,4 / 1,3 / 2,4 / 1,95 / 1,1 |

- Die Bildzeiten schwanken im Rauschen.
- **Texturspeicher gemessen:** insgesamt 36,8 MB (26 Texturen).
  - Werkstoff-Texturen: 22,7 MB. Darin sind die Kacheln mit 14,3 MB (Gras und Fels je 4,2 MB, Gras-nah 2,8 MB, Holz, Laub und Rinde je 1,0 MB) und der Atlas mit 8,4 MB.
  - Schatten: 8,4 MB. Renderziele des Bildschirms: 5,4 MB. Sonstiges: 0,35 MB.
  - Der gerechnete Wert von etwa 22 MB aus §41 ist damit bestätigt.
- **Gras-Nahschicht:** Kamerafahrt in acht 1-m-Schritten, die Übergangszone 8–18 m wandert durchs Bild.
  - Es gibt keine sichtbare Kante. Die Sprünge in der Zeilenauswertung liegen an Objekten und am Horizont, nicht in der Wiese.
  - Flimmern bei 3 cm Kameraversatz je Bild: Pixel, die hin und zurück springen, nah 1,7 %, in 8–18 m 0,25 %, fern 0,2 %. Das ist gleich wie in R24d.
  - Ob es auf dem Handy flimmert, kann nur ein Gerätetest zeigen.

Collage: `docs/qa/grafik-shots/stil-r24e.jpg` (Spalten R24d | R24e).

### Selbstkritik
- Die gehobene Rampenstufe ist im Nahbild sichtbar. Die Schattenseite der Kronen im Fußbild wird dadurch aber nur um etwa 1 % heller. Dort kommt das Dunkel aus Licht und Kronenschattierung, und die bleiben laut Auftrag unverändert.
- Der Einzelstein-Kontrast ist wie verlangt um 10 % erhöht, die Änderung ist aber unter der Sichtbarkeitsgrenze.
