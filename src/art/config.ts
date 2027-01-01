/**
 * M8 Grafik-Neubau: Darstellungswerte des neuen Stils (keine Spielwerte – die bleiben in src/config/tuning.ts).
 * Budgets siehe docs/specs/M8-grafik-neubau.md, Abschnitt „Budgets“.
 */
/**
 * Stimmung (Runde 23): Licht, Wetter, Farbabstufung und Nässe – getrennt vom Stil (Materialien, Eigenfarben, Texturen).
 * Fehlt `light`, bleibt das Tageslicht aus sky.ts (Stand vor Runde 19); fehlt `wet`, ist die Nässe aus.
 */
export interface MoodPreset {
  label: string;
  light?: {
    sky: string[]; skyBands: [string, number]; fog: string; sun: [string, number, number]; disc: [string, number]; halo: [string, number];
    hemi: [string, string, number]; exposure: number; clouds: [string, number, number];
  };
  grade: { sat: number; olive: number; shadow: string; lift: number };
  wet?: { dark: number; rough: number; roughDry: number; roughWet: number; dim: number; sheen: [string, number, number]; amber: [string, number] };
  figureLift?: number;
  figureEmber: { rim: string; rimK: number; rimPow: number; lift: number; edge: number };
  /** dome (Runde 23): eigene Kuppel im Glutriff (Farben wie light.sky, Bänder), darauf wirkt die Tönung `sky`; sun: Sonnenfarbe im Glutriff */
  ember: { fog: string[]; sky: string[]; clouds: string; sat: number; dome?: { sky: string[]; bands: [string, number] }; sun?: string };
}

export const ART = {
  /** Runde 5 – Spielfigur: Gelenkpunkte (m, Füße bei 0) und Posen (rad) */
  figure: {
    hipX: 0.11, hipY: 0.84, shoulderX: 0.29, shoulderY: 1.4, armOut: 0.12,
    legSwing: 0.6, armSwing: 0.45, jumpLegs: -0.5, fallLegs: 0.25, jumpArms: 0.35, jetLegs: 0.35, jetArms: 0.55,
  },
  /** Kantenlänge großer Flächentexturen (Wiese, Fels) bzw. kleiner Materialtexturen (px) */
  texBig: 512,
  texSmall: 256,
  /** Runde 14: allererster Start (ohne Cache) – Vorschau-Texturen mit 1/n der Kantenlänge, volle Auflösung folgt im Hintergrund */
  texPreview: 4,
  anisotropy: 4,
  /** Kachelgröße je Material in m (eine Texturwiederholung) */
  tile: { grass: 4.5, rock: 5, soil: 1.6, wood: 1.3, stone: 1.4, brass: 0.6, iron: 0.6, canvas: 0.7, rope: 0.25, bark: 1.2, leaves: 1.15, stoneBlock: 0.8, grassNear: 0.8 },
  island: {
    /** Auflösung der Oberseite (Ringe × Segmente) und der Unterseite (Unterteilung je Collider-Segment/-Schicht) */
    rings: 26, segs: 120, underSub: 4, underLayerSub: 3,
    /** Schichtstufen des Felskegels: Höhe einer Lage (m), Überhang (m), Rissbreite */
    strataH: 1.7, ledge: 0.42, crevice: 0.5,
    /** Grasbüschel je 100 m² Oberfläche; Kanten-Fransen je m Rand */
    tuftsPer100: 16, fringePerM: 1.6,
    /** Runde 16: Anteil der Grasbüschel auf dem Handy (weitere Kamera zeigt mehr Boden; vorher 0,45) */
    tuftTouch: 0.8,
  },
  /** Vertex-Verdeckung: Mindesthelligkeit, Stärke der Kugel-Verdeckung */
  ao: { min: 0.38, strength: 1.0, ground: 0.5 },
  /**
   * Runde 17 – Effekte: Bildtafel-Größe je Partikelgröße (Rauch/Staub, Flamme), Deckkraft Rauch, Flammen-Additivanteil (1 = rein
   * additiv) und -Helligkeit, Funkenstrich (Länge = Größe × (a + b × Tempo), Breite × Größe, Helligkeit), Kristallsplitter-Skala,
   * Nah-Ausblenden (m über nearCull hinaus)
   */
  fx: { smokeScale: 1.7, smokeAlpha: 0.9, fireScale: 1.0, fireAdd: 0.5, fireGain: 1.15, sparkLen: [1.2, 0.18] as readonly number[], sparkWidth: 0.45, sparkGain: 1.25, crystalScale: 0.65, nearFade: 1.6,
    /** Runde 18: Schlackenbrocken – Größe (× Brocken), Glut-/Rauchpartikel je s der Flugspur */
    slagScale: 4.2, slagFire: 14, slagSmoke: 5 },
  /**
   * Stimmungen (`?mood=…`, Runde 23 – PO 1.1.2027). Der düstere Grundton kommt später aus den Materialien, nicht aus dem Wetter.
   * - `tag` (Standard): Tageslicht und Himmel wie vor Runde 19, keine Nässe, keine Entsättigung. Behalten: angehobene Tiefen
   *   (grade.lift, linear, wirkt unterhalb ~40 % Helligkeit – Maserung und Steinfugen bleiben lesbar), Figur im Glutriff (warmer
   *   Fresnel-Rand: Farbe, Stärke, Schärfe; Fülllicht; dunkle Außenkante `edge` aus) und der warm-rauchige Glutriff (Nebelfarbe
   *   und Himmel oben je Stufe 1..3, Wolken-Tönung, Sättigung der Abstufung).
   * - `nass` (Runde 22, „Verwittert + raues Wetter“; für Sturm oder ein einzelnes Level): helle graublaue Wolkendecke, weiches
   *   Licht, dunkle Wolkenbänke, entsättigt mit Oliv-Grün, fleckige Nässe mit Wolkenspiegelung und Bernstein-Reflex am Herzstein.
   * light: Himmelskuppel (Zenit, Mitte, Horizont, unter dem Horizont, Abgrund), Bänder (Farbe, Anteil), Nebelfarbe, Sonne (Farbe,
   * Stärke, Schattenstärke 0..1), Sonnenscheibe und Hof (Farbe, Deckkraft; 0 = aus), Himmelslicht (oben, Boden, Stärke),
   * Belichtung, Wolken (Tönung, Anteil, dunkle Bänke 0..1). grade: Sättigung, Oliv-Verschiebung des Grüns, Tönung der Schatten,
   * Anhebung dunkler Töne. wet: Abdunklung Boden/Stein, Faktor Rauigkeit Stein, Rauheit trocken/nass, Abdunklung nasser Flecken,
   * Fake-Spiegelung des Himmels (Farbe, Stärke, Fresnel-Schärfe), Bernstein-Reflex (Farbe, Stärke). figureLift: Fülllicht der
   * Spielfigur (fehlt = Atlas-Wert).
   */
  mood: {
    tag: {
      label: 'Tag',
      grade: { sat: 1, olive: 0, shadow: '#ffffff', lift: 0.008 }, figureLift: 0.08,
      figureEmber: { rim: '#ffe2ac', rimK: 3.5, rimPow: 4, lift: 1.9, edge: 0 },
      ember: {
        fog: ['#7a6454', '#66513f', '#66513f'], sky: ['#55504b', '#48423d', '#48423d'], clouds: '#9c7a64', sat: 0.92,
        dome: { sky: ['#8496a7', '#a8b5c1', '#c4cfd8', '#a9b3bc', '#5f6a76'], bands: ['#6c7b8b', 0.45] }, sun: '#eef0f0',
      },
    },
    nass: {
      label: 'Nass',
      light: {
        sky: ['#8496a7', '#a8b5c1', '#c4cfd8', '#a9b3bc', '#5f6a76'], skyBands: ['#6c7b8b', 0.45], fog: '#b0bac3',
        sun: ['#eef0f0', 1.55, 0.5], disc: ['#ffffff', 0], halo: ['#f4f6f8', 0.12], hemi: ['#c6cfd8', '#8f8874', 1.8],
        exposure: 1.0, clouds: ['#c8d0da', 1, 0.85],
      },
      grade: { sat: 0.68, olive: 0.6, shadow: '#eef3fb', lift: 0.022 },
      wet: { dark: 0.86, rough: 0.7, roughDry: 0.75, roughWet: 0.3, dim: 0.13, sheen: ['#c4cfd8', 0.83, 6], amber: ['#ffa040', 1.0] }, figureLift: 0.08,
      figureEmber: { rim: '#ffe2ac', rimK: 3.0, rimPow: 4, lift: 1.1, edge: 0 },
      ember: { fog: ['#7a6454', '#66513f', '#66513f'], sky: ['#55504b', '#48423d', '#48423d'], clouds: '#9c7a64', sat: 0.92 },
    },
  } as Record<string, MoodPreset>,
  /** helle, abgegriffene Kanten (Anteil Aufhellung) */
  edgeWear: 0.28,
  /**
   * Runde 24 – gemalte Materialkacheln (Auftrag 014): Die Eigenfarbe steckt in der Kachel. Darum wirken Teil-Tönungen (Vertex-Farben)
   * nur noch mit einem Anteil ihres Farbtons (tintKeep; Helligkeit aus Verdeckung und Kantenabrieb bleibt), die Holz-Aufhellung
   * entfällt, und das Moos in dunklen Stellen ist schwächer (mossDark; die Kachel hat eigenes Moos in den Fugen). Die pauschale
   * Aufhellung je Werkstoff (Runde 24: gain, Fels ×1,7, Messing ×1,5) ist seit Runde 24b durch `cells` und `rock` ersetzt. grassLum: mittlere Leuchtdichte der gemalten Wiese (alt 0,216) für die Großflecken im Geländeshader.
   * grassTint: Farbabgleich der Wiese im Gelände – die Kachel mittelt aus der Entfernung (Mip-Stufen) zu Khaki (sRGB ≈ 149/137/89),
   * v1 zeigt Salbei-Oliv; leicht grüner, ohne die Stroh- und Erdflecken zu übermalen.
   */
  painted: {
    tintKeep: 0.35, mossDark: 0.25, grassLum: 0.234,
    /**
     * Runde 24b – Atlaszellen: [ref, level] je Werkstoff. ref = Median der Vertex-Helligkeit (linear) der Zelle im Spiel
     * (gemessen: Holz 0,28, Stein 0,43, Messing 0,84, Fels 0,35); level = Helligkeit der Kachel bei dieser Vertex-Farbe.
     * lumK: Stauchung der Vertex-Helligkeit (Tönung × Verdeckung × Abrieb) um ref. Dritter Wert (optional): eigener Farbton-Anteil
     * der Vertex-Farbe (Messing 0: neutraler Test ohne alte Tints). Runde 24c: Einzelstein level 0,62 (die Kachel ist hell und beige,
     * sRGB ≈ 149/137/126), Laub außerhalb des Atlas (Faktor level/ref auf die fast neutrale Kronentönung × Kronenschattierung).
     */
    cells: { wood: [0.28, 0.7], stone: [0.43, 0.72], brass: [0.84, 0.9, 0], rock: [0.35, 0.75], canvas: [0.6, 0.85], block: [0.55, 0.62], leaves: [0.85, 1.35] } as Record<string, readonly number[]>,
    lumK: 0.75,
    /**
     * Runde 24b: Moosflecken auf waagerechten Stein-/Felsflächen bei gemalten Zellen (alt 0,8): Pixel-7-hoch zeigte vollständig
     * grüne Pflasterplatten, v1 hat einzelne Flechten (die Kachel bringt sie mit).
     */
    mossPatch: 0.2,
    /** Runde 24b: Tuch – Anteil der großflächigen matten Helligkeitsvariation (±) */
    clothVary: 0.14,
    /** Runde 24b: Messing-Patina – Schwellen der Weltlagen-Maske (lo..hi), Anteil k, Farbe (linear, matt, Graugrün) */
    brassPatina: { lo: 0.35, hi: 0.9, k: 0.75, c: [0.055, 0.085, 0.066] as readonly number[] }, grassTint: [0.86, 1.04, 0.92] as readonly number[],
    /**
     * Runde 24d – Farbführung der Laubkachel beim Ableiten (gegen Gelbstich und Tarnmuster): Helligkeit der Kachel um ihren
     * Mittelwert auf `contrast` gestaucht und auf die Salbei-Oliv-Rampe von Astra gelegt (dunkel/mittel/hell, sRGB, bei den
     * Perzentilen 10/50/90); `keep` = Anteil der Originalfarbe; `hole` = Schwelle für durchsichtige Lücken (Hochpass der
     * Helligkeit, von/bis), `gapDark` = Abdunklung der deckend gebliebenen Lücken (Faktor, nicht schwarz). Kachelmaß ART.tile.leaves 0,9 m statt 1,6 m.
     */
    /** Runde 24e – Einzelstein: Albedo-Kontrast um den Kachelmittelwert (1 = Kachel unverändert) */
    blockContrast: 1.1,
    leafGrade: { ramp: ['#48523c', '#62694c', '#85815b'] as readonly string[], contrast: 0.6, keep: 0.2, hole: [-0.1, -0.075] as readonly number[], gapDark: 0.85 },
    /**
     * Runde 24b – Fels (Inselunterseite, Fels im Gelände): dreiseitige Projektion statt Zylinder-UVs. Schichtfarbe der Vertex-Farben:
     * Farbton-Anteil tintKeep, Helligkeit relativ zu ref (Median der Schicht-Vertex-Farben) mit Exponent lumK; normal: Stärke der
     * Kachel-Normalen (kleinteilig gedämpft); lip: Aufhellung der Lagenkanten (helle Bruchkanten); top: Fels im Gelände.
     * Runde 24c (Klippen: grobe Bruchflächen und Schichtung vor feinen Streifen): scale = Kachelmaß der Projektion in m (statt
     * ART.tile.rock 5), fine = Kontrast der Kachel um ihren Mittelwert, facet = Anteil der Flächennormale (Bruchflächen),
     * lumK 1 statt 0,75 (Schichtfarben voll).
     */
    rock: { tintKeep: 0.5, ref: 0.36, lumK: 1.0, normal: 0.5, lip: 0.4, top: 1.0, scale: 7, fine: 0.7, facet: 0.35 },
    /**
     * Runde 24b – Nahbereichs-Gras (Slot `grassNear`): fade = voll sichtbar bis [0] m, ausgeblendet bei [1] m; k = Stärke der
     * Farbmodulation; mean = mittlere Albedo der Kachel `gras-nah` (linear, Runde 24c), meanProc = des prozeduralen Rückfalls
     * (Tests prüfen beide); normal = Anteil der Halm-Normalen.
     */
    near: { fade: [8, 18] as readonly number[], k: 1.3, mean: [0.262, 0.230, 0.081] as readonly number[], meanProc: [0.109, 0.109, 0.037] as readonly number[], normal: 0.9 },
  },
} as const;

/** Touch-Geräte: kleinere Texturen (gesetzt von install) */
export const ART_RUNTIME = { touch: false };

/** Dreiecke je Asset (Debug, für die Budget-Tabelle der Spezifikation) */
export const ART_STATS: Record<string, number> = {};
export const tris = (g: { index: { count: number } | null; getAttribute(n: 'position'): { count: number } }) => Math.round((g.index ? g.index.count : g.getAttribute('position').count) / 3);

/** M8 Runde 12: Impostor-Wolken (src/art/cloudArt.ts) – Breite/Höhe je Instanzmaßstab, Licht, Silberrand, Atmen */
/** M8 Runde 14 (Startzeit): Einblenden nach dem ersten Bild – Gras wächst je Büschel (s, gestaffelt über s), Trümmer steigen auf (m, s) */
export const REVEAL_ART = { grassGrow: 0.35, grassStagger: 0.35, debrisDrop: 6, debrisRise: 0.9, treeGrow: 0.7, treeStagger: 0.5 };

export const CLOUD_ART = {
  width: 2.7,
  height: 3.0,
  lit: [1.0, 0.97, 0.92] as [number, number, number],
  shade: [0.6, 0.62, 0.76] as [number, number, number],
  silver: 0.18,
  backCore: 0.18,
  /** nahe Puffs ausblenden: unsichtbar unter [0] m, voll ab [1] m (Abstand zur Puffmitte) */
  nearFade: [14, 42] as [number, number],
  /** Runde 14: Einblenden, wenn der Atlas erst nach dem Start eintrifft (ms) */
  fadeInMs: 900,
  /** Maßstab des großräumigen Licht-Rauschens (1/m) */
  volScale: 0.035,
  opacity: 0.95,
  breathe: 0.03,
  breatheSpeed: 0.15,
};
