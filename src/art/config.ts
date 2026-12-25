/**
 * M8 Grafik-Neubau: Darstellungswerte des neuen Stils (keine Spielwerte – die bleiben in src/config/tuning.ts).
 * Budgets siehe docs/specs/M8-grafik-neubau.md, Abschnitt „Budgets“.
 */
export interface MoodPreset {
  label: string; sky: string[]; fog: [string, number, number]; sun: [string, number]; disc: [string, number]; halo: [string, number];
  hemi: [string, string, number]; exposure: number; clouds: [string, number]; emberFog: number; emberSun: number; emberSky: number; emberGrey: number; heart: [string, number, number];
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
  tile: { grass: 4.5, rock: 5, soil: 1.6, wood: 1.3, stone: 1.4, brass: 0.6, iron: 0.6, canvas: 1.2, rope: 0.25, bark: 1.2, leaves: 1.6 },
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
   * Stilproben „Düster als Grundton“ (PO 25.12.2026), URL ?mood=a|b|c. Je Stimmung: Himmelskuppel (Zenit, Mitte, Horizont, unter dem
   * Horizont, Abgrund), Nebel (Farbe, near, far m), Sonne (Farbe, Stärke, Scheibe/Hof: Farbe, Deckkraft 0 = aus), Himmelslicht
   * (oben, Boden, Stärke), Belichtung, Wolken-Tönung (Farbe, Anteil), Glutriff (Nebelfarbe × emberFog, Sonne × emberSun,
   * Himmel × emberSky, Rauch: Anteil Entsättigung emberGrey), warmes Herzlicht (Farbe, Stärke, Reichweite m; 0 = aus).
   */
  mood: {
    a: {
      label: 'Dämmerung',
      sky: ['#2c3f66', '#6d7f9e', '#d79a72', '#8a6f78', '#2d3550'], fog: ['#8d8597', 150, 1050],
      sun: ['#ffbe86', 2.1], disc: ['#ffcf9a', 0.85], halo: ['#ff9f6a', 0.22], hemi: ['#8ea6cf', '#7a6458', 0.85],
      exposure: 0.92, clouds: ['#c4a6a6', 0.75], emberFog: 0.8, emberSun: 0.8, emberSky: 0.8, emberGrey: 0.2, heart: ['#ffb060', 0, 0],
    },
    b: {
      label: 'Blaue Stunde',
      sky: ['#0d1526', '#1f3150', '#4a5f80', '#2b3a55', '#0c1220'], fog: ['#34435c', 110, 820],
      sun: ['#a9bde6', 1.05], disc: ['#dfe8ff', 0.55], halo: ['#9fb4e0', 0.1], hemi: ['#7690c2', '#40404e', 1.0],
      exposure: 1.0, clouds: ['#4e5e80', 1], emberFog: 0.62, emberSun: 0.65, emberSky: 0.6, emberGrey: 0.3, heart: ['#ff9a4a', 40, 38],
    },
    c: {
      label: 'Sturmgrau',
      sky: ['#3b434f', '#69727e', '#8f949a', '#6e747c', '#3a3f48'], fog: ['#7c838c', 120, 900],
      sun: ['#d9dde4', 1.35], disc: ['#e8ecf2', 0], halo: ['#ffffff', 0], hemi: ['#9aa6b6', '#5f5f60', 1.0],
      exposure: 0.95, clouds: ['#868d97', 0.95], emberFog: 0.6, emberSun: 0.7, emberSky: 0.65, emberGrey: 0.5, heart: ['#ffb060', 0, 0],
    },
  } as Record<string, MoodPreset>,
  /** helle, abgegriffene Kanten (Anteil Aufhellung) */
  edgeWear: 0.28,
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
