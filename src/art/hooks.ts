/**
 * M8 Grafik-Neubau: Einhängepunkte für den neuen Stil (`?art=neu`). Diese Datei ist absichtlich klein und ohne Three-Abhängigkeit,
 * damit die bestehenden Modelle sie importieren können, ohne dass der Stil-Code im Hauptpaket landet. Der eigentliche Code wird
 * nur bei `?art=neu` per dynamischem Import geladen (`src/art/install.ts`) und trägt sich hier ein.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ArtHooks {
  /** nach createIsland: Darstellung der Insel ersetzen (Collider-Daten bleiben unverändert) */
  island?: (data: any, seed: number) => void;
  /** statt decorateIsland: gleiche Plätze und Zufallsfolge, neue Modelle */
  decorate?: (data: any, seed: number, avoid: { x: number; z: number; r: number }[], opts: any) => { x: number; z: number }[];
  /** Geschützturm: Geometrien/Materialien je Teil (gleiche Knoten, gleiche Drehpunkte) */
  turretGeos?: () => any;
  turretMats?: (glut: boolean) => any;
  /** Gleiter: Segel, Rahmen, Propeller */
  glider?: () => { canvas: any; frame: any; prop: any };
  /** Wolken: Puff-Geometrie und -Material (gleiche Instanzen, gleiche Bewegung) */
  clouds?: () => { geometry: any; material: any };
}

export const artHooks: ArtHooks = {};

/** `?art=neu` gesetzt? */
export function artNeuRequested(search: string): boolean {
  return new URLSearchParams(search).get('art') === 'neu';
}
