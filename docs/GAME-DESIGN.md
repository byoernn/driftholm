# Arbeitstitel: „Driftholm“ – Game Design & Steuerungsgefühl

Ein **eigenes** Spiel im Genre „fliegende Insel als Basis + Action + Aufbau“, inspiriert vom
Spielgefühl der frühen 2000er Insel-Action-Spiele. Eigene Welt, eigene Figuren, eigene Grafik.

---

## 1. Design-Säulen

1. **Die Insel ist dein Zuhause und dein Schiff.** Alles dreht sich darum, sie auszubauen, zu bewegen und zu verteidigen.
2. **Nahtloser Rollenwechsel.** In Sekunden vom Läufer zum Schützen zum Piloten – ohne Ladebildschirm, mit weichem Kameraübergang.
3. **Wenig Verwaltung, viel Action.** Eine einzige Ressource (Energie), feste Bauplätze, klare Entscheidungen.
4. **Gefühl vor Realismus.** Arcade-Physik, die sich gewichtig anfühlt, aber nie frustriert.

---

## 2. Core Loop

```
 Erkunden (zu Fuß / Gleiter)
      │  findet Relikte (Baupläne)
      ▼
 Bauen auf Sockeln ──► Energie verteilen
      │
      ▼
 Verteidigen (Wellen von Himmelsräubern)
      │  Herzstein muss überleben
      ▼
 Weiterreisen (Insel zu neuem Wegpunkt steuern) ──► nächste Mission
```

### Systeme

| System | Regel |
|---|---|
| **Herzstein** (Kern der Insel) | Hält die Insel zusammen. Fällt er, ist die Mission verloren. Sichtbarer Zustand durch Leuchten + Risse. |
| **Energie** | Einzige Ressource. Erzeugt von Windrädern/Generatoren. Kostet: Bauen, Reparieren, Feuern von Türmen, Nachbau von Gleitern. |
| **Sockel** | Feste Bauplätze auf der Insel (6–12 je nach Insel). Erzwingen klare Layout-Entscheidungen. |
| **Relikte** | Jedes Relikt = ein Gebäude. **Kristall-Relikte** (blau) kehren nach Zerstörung zurück, **Glut-Relikte** (rot) sind stärker, aber einmalig. |
| **Gebäude** | Windrad, Generator, Geschützturm, Flakturm, Hangar (baut Gleiter automatisch nach), Schildpylon, Reparaturschrein, Leitstand (Insel steuern). |
| **Spielfigur** | Handwaffe + Spezialfähigkeit, Jetpack mit Treibstoff (von Anfang an verfügbar). |
| **Reisen** | Insel fährt entlang von Wegpunkten auf der Himmelskarte; unterwegs Zufallsereignisse (Wrack, Händler, Hinterhalt). |

### Herzstein-Stufen und Bauschulen (Entscheidung Product Owner, 1.1.2027)

- **Schule aus den Relikten:** Der Spieler wählt keine Schule. Der Herzstein wächst in der Schule, aus der die meisten eingesetzten Relikte stammen. Bei Gleichstand bleibt die bisherige Schule. Zuerst gibt es zwei Schulen, passend zu den Relikt-Varianten: Glut → Glutschmiede, Kristall → Kristallweber. Weitere Schulen (Wurzelbinder, Sturmrufer, Runenformer) kommen erst mit neuen Relikt-Varianten.
- **Stufen wirken spielerisch, maßvoll:**

| Stufe | Wann | Wirkung |
|---|---|---|
| I Keim | Start | 800 Lebenspunkte (wie bisher) |
| II | nach Mission 3 | +15 % Lebenspunkte |
| III | nach Kapitel 1 (Mission 5) | +15 % Lebenspunkte, +0,2 Energie/s |
| IV | vor dem Finale (Mission 9) | +15 % Lebenspunkte, +0,2 Energie/s; Schutzimpuls vorgemerkt |

- Die Werte stehen später nur in `src/config/tuning.ts`. Nach dem Einbau prüft die Balance-Simulation alle Missionen; wird es zu leicht, werden die Gegner angepasst.
- Abgleich mit dem Original: Dort hängt die Inselgesundheit an einem zentralen Gebäude (eine Fan-Quelle). Ob es wächst, ist **unbekannt**. Wachstum und Schulen sind eigene Mechanik.
- Grafik der Stufen: Tafel von Astra in ki-bruecke PR #7; die Zuordnung dort ist nur ein Beispiel. Einbau nach den Materialkacheln (Auftrag 014).

### Feinde (Himmelsräuber)
- **Schwärmer** – kleine schnelle Gleiter, Ziel: Türme.
- **Bomber** – langsam, zielen auf den Herzstein. Priorität!
- **Entermannschaft** – landen per Seil, kämpfen zu Fuß → zwingt den Spieler aus dem Turm.
- **Luftschiff** – Boss, mit Schwachstellen.

### Kampagne v1
10 Missionen über 3 Regionen (Wolkenmeer, Sturmgürtel, Glutriff). Jede Mission führt ein neues Gebäude oder einen neuen Feind ein.

---

## 3. Steuerung – das Herzstück

Gamepad ist **gleichwertig** zu Maus/Tastatur. Alle Tasten frei belegbar.
Wechsel zwischen Modi: **E / Gamepad Y** in der Nähe eines Turms/Gleiters/Leitstands.
Jeder Wechsel: Kamera fliegt in **0,35 s** mit Ease-in-out zur neuen Position, FOV morpht mit.

### 3.1 Zu Fuß (Third Person)
| Aktion | Maus/Tastatur | Gamepad |
|---|---|---|
| Laufen | WASD (inkl. **Seitwärts**) | linker Stick |
| Kamera | Maus (Orbit, Schulterkamera) | rechter Stick |
| Sprinten | Shift | L3 |
| Springen / Jetpack halten | Space (tippen/halten) | A |
| Schießen | LMB | RT |
| Fähigkeit | RMB | LT |
| Interagieren / Einsteigen / Bauen | E | Y |
| Baumenü am Sockel | E (halten) → Radialmenü | Y halten |

**Gefühl:** Beschleunigung 0→max in 0,12 s, Bremsen 0,08 s; Luftkontrolle 60 %; „Coyote Time“ 0,1 s; Jetpack mit sanftem Schub statt Rakete, Treibstoff-Ring an der Figur. Am Inselrand ein dezenter Warnwind statt unsichtbarer Wand; Absturz → Respawn am Herzstein nach 3 s.

### 3.2 Geschützturm
| Aktion | Maus/Tastatur | Gamepad |
|---|---|---|
| Zielen | Maus | rechter Stick (mit Zielhilfe) |
| Feuern | LMB | RT |
| Zoom | RMB | LT |
| Zum nächsten Turm springen | Q / Tab | LB / RB |
| Aussteigen | E | Y |

**Gefühl:** Turm dreht mit begrenzter Drehrate und leichter Trägheit (fühlt sich schwer an), Fadenkreuz folgt sofort, Rohr holt nach. Überhitzung statt Munition. Rückstoß-Kamerakick, Mündungsfeuer, Treffermarker + Ton. **Turm-zu-Turm-Wechsel** ohne Aussteigen ist ein Kern-Komfortfeature.

### 3.3 Gleiter (Arcade-Flug)
| Aktion | Maus/Tastatur | Gamepad |
|---|---|---|
| Steuern (Nicken/Gieren) | Maus | linker Stick |
| Rollen | A / D | LB / RB |
| Schub +/− | W / S | rechter Stick hoch/runter |
| Boost | Shift | L3 |
| MG | LMB | RT |
| Raketen | RMB | LT |
| Zurück zur Insel (Autopilot) | R | B |

**Gefühl:** Gleiter richtet sich automatisch waagerecht aus, wenn man loslässt (einstellbar: Auto-Level an/aus/stark). Verfolgerkamera an einer Feder (leicht nachziehend), FOV +8° bei Boost, Windlinien. Keine Abstürze durch Strömungsabriss – Mindestgeschwindigkeit immer gegeben.

### 3.4 Leitstand (Insel steuern)
- Kamera zieht weit heraus, Himmelskarte mit Wegpunkten.
- Klick/Stick + A auf Wegpunkt → Insel gleitet majestätisch dorthin (langsame Beschleunigung, Wolken ziehen vorbei).
- Während der Fahrt ist freies Verlassen des Leitstands möglich.

### 3.5 Allgemein
- Pause-Menü mit Tastenbelegung, Maus-Empfindlichkeit je Modus, Invert-Y je Modus, FOV.
- Kontextanzeige unten rechts: zeigt immer nur die Tasten des aktuellen Modus.
- Kein Lock-on nötig, aber dezente Zielhilfe auf dem Gamepad.

---

## 4. Look & Feel (eigener Stil)

- **Stil:** stilisiert, weiche Low-Poly-Formen mit Farbverläufen, malerischer Himmel, volumetrisch wirkende Wolken (Billboard-/Raymarch-Mix), Sonnenuntergangspalette.
- **Insel:** Felsunterseite mit hängenden Wurzeln und Wasserfällen, die ins Nichts stürzen.
- **Feedback:** Screen Shake (dosiert), Hit-Stop 40 ms bei schweren Treffern, Partikel, räumlicher Sound (WebAudio).
- **UI:** diegetisch wo möglich (Treibstoff am Rücken, Herzstein-Leuchten), sonst minimal.

---

## 5. Was wir gegenüber den Schwächen alter Genre-Vertreter besser machen

| Bekannte Kritik im Genre | Lösung |
|---|---|
| Keine Tastenbelegung | Alles frei belegbar, Gamepad gleichwertig |
| Kein Seitwärtslaufen | Volles WASD-Strafing |
| Jetpack schwer kontrollierbar | Sanfter Schub, Luftkontrolle, Coyote Time |
| Schwache Turm-KI zwingt zum Mikromanagement | Brauchbare Auto-Türme, Spieler bemannt = Bonus, nicht Pflicht |
| Repetitive Missionen | Jede Mission neues Element; Zufallsereignisse beim Reisen |
| Bugs/Frust | Checkpoints, Respawn, Schwierigkeitsgrade |

---

## 6. Technik

- **Three.js `WebGPURenderer`** (WebGL2-Fallback automatisch), TSL-Shader für Himmel/Wolken.
- **Rapier** (Rust → WebAssembly) für Physik und Character Controller.
- **TypeScript + Vite**, statischer Build.
- Assets: eigene/CC0 glTF-Modelle, komprimiert (Draco/KTX2).
- **Hosting:** Cloudflare Pages (Deployment über GitHub Actions).
- Später Multiplayer: WebRTC + Cloudflare Worker als Signalisierung.

## 7. Meilensteine

1. **M1 – Gefühl-Prototyp:** Insel im Himmel, Figur läuft/springt/Jetpack, ein Turm bemannbar, Kamerawechsel. *Ziel: Steuerung fühlt sich gut an.*
2. **M2 – Aufbau:** Sockel, Relikte, Energie, Radial-Baumenü.
3. **M3 – Kampf:** Feindwellen, Herzstein, Gleiter fliegbar.
4. **M4 – Reisen & Mission 1–3**, Menüs, Tastenbelegung.
5. **M5 – Polish:** Sound, Effekte, Gamepad-Feinschliff, restliche Missionen.

### 3.6 Touch (Smartphone/Tablet, Querformat)
| Aktion | Touch |
|---|---|
| Laufen | Schwebender Stick links (erscheint unter dem Daumen); ganz ausgelenkt = Sprint |
| Kamera / Zielen | Rechts wischen (im Turm feinere Empfindlichkeit) |
| Springen / Jetpack | Knopf „Sprung“ tippen / halten |
| Feuer / Zoom / Nächster Turm | Knöpfe im Turm-Modus (Zoom schaltet um) |
| Einsteigen / Aussteigen | Kontextknopf oben rechts, erscheint nur wenn möglich |
| Pause | Knopf oben links |

Start per Tippen schaltet Vollbild und, wo der Browser es erlaubt, Querformat ein. Auf Touch-Geräten laufen Auflösung (max. 1,5×) und Schattenkarte (1024²) reduziert.
