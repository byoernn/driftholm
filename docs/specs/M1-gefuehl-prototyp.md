# M1 – Gefühl-Prototyp

**Ziel:** Die Steuerung fühlt sich gut an, bevor Inhalte dazukommen.
Alle Werte stehen in `src/config/tuning.ts`.

## Umfang
- Heimatinsel (prozedural, vorerst statisch), Himmel, Wolken, ferne wippende Inseln
- Spielfigur zu Fuß: laufen, sprinten, springen, Jetpack
- 2 Geschütztürme, die man besetzen kann; Wechsel von Turm zu Turm
- Übungsziele (Ballonbojen), Treffer-Feedback, Punktezähler
- Weicher Kameraübergang zwischen den Modi
- Maus/Tastatur und Gamepad
- Prozeduraler Sound: Wind, Schuss (variiert), Treffer, Jetpack
- Debug-API `window.__driftholm` für automatisierte Tests (inkl. Kameraposition/-rotation und `targets()`)
- Pause: Esc gibt die Maus frei (pausiert), P / Gamepad-Start pausiert und setzt fort, Gamepad-Start/A startet vom Startbildschirm

## Abnahmekriterien (messbar)
| ID | Kriterium | Sollwert |
|---|---|---|
| A1 | Laufgeschwindigkeit nach 0,5 s W gedrückt | 5,2 m/s ± 0,1 |
| A2 | Sprintgeschwindigkeit (W + Shift) | 8,5 m/s ± 0,1 |
| A3 | Beschleunigung 0 → Laufgeschwindigkeit | ≤ 0,15 s |
| A4 | Abbremsen nach Loslassen | ≤ 0,12 s bis 0 |
| A5 | Sprunghöhe (Tippen) | 1,6 m ± 0,15 |
| A6 | Sprung bis 0,1 s nach Verlassen einer Kante möglich (Coyote Time) | ja |
| A7 | Jetpack: Halten von Leertaste in der Luft hebt die Figur (zündet sofort bei Druck in der Luft nach Coyote Time, sonst nach 0,15 s in der Luft gehalten); Treibstoff sinkt; leer → fällt | ja |
| A8 | Treibstoff lädt sich am Boden wieder auf | ja |
| A9 | Fall unter y = −80 → Respawn auf der Insel nach 3 s | ja |
| A10 | E in Turm-Nähe → Modus `turret`: horizontal ≤ 2,6 m vom Sockel-Bezugsradius (1,4 m, also ≤ 4,0 m Mitte–Mitte) und Höhendifferenz Füße ↔ Sockelfuß ≤ 2,5 m | ja |
| A11 | Kameraübergang dauert 0,35 s ± 1 Frame und springt nicht | ja |
| A12 | Turm dreht maximal 110°/s seitlich, 80°/s nach oben/unten; folgt der Mausrichtung (auch > 180°), Überschwingen bei 10°-Korrektur < 3 % | ja |
| A13 | Dauerfeuer (≈ 9,1 Schuss/s, Feuerrate nicht auf 60-Hz-Schritte gerundet) → Überhitzung nach 4,0 s ± 0,5 s. Abkühlung beginnt erst 0,35 s nach dem letzten Schuss. Nach Überhitzung Feuern erst wieder ≤ 35 % Hitze, spätestens 1,5 s nach Loslassen wieder feuerbereit | ja |
| A14 | Q/Tab wechselt zum nächsten Turm ohne Aussteigen | ja |
| A15 | Treffer auf Ballon → Punkte +1, Ballon verschwindet, kommt nach 4 s wieder | ja |
| A16 | Diagonal laufen ist nicht schneller als geradeaus | ja |
| A17 | 60 FPS bei 1280×720 im WebGL2-Fallback (Referenzrechner) | Playtest |

## Playtest-Fragen an den Product Owner
1. Fühlt sich das Laufen zu schwer oder zu leicht an?
2. Ist der Jetpack-Schub angenehm, zu schwach oder zu stark?
3. Ist die Trägheit des Turms angenehm schwer oder schon träge?
4. Ist der Kameraübergang zu schnell oder zu langsam?
