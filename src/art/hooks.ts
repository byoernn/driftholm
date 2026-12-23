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
  /** Runde 4 – Bauwerke: Modell je Typ/Variante (gleiche Schnittstelle wie modelGeo), Materialsatz, Gerüst */
  buildingGeo?: (type: any, variant: any) => any;
  buildingMats?: () => any;
  scaffoldGeo?: (type: any) => any;
  /** Fundament je Bauplatz (Weltlage, Unterkante, Ausrichtung, Gelände, Kraftlinien-Platz) */
  socketGeo?: (x: number, z: number, bottomY: number, rotY: number, heightAt: (x: number, z: number) => number, power: boolean) => any;
  /** Herzstein: Sockel/Fassung (statisch), Kristall-Geometrie und Höhe der Kristallmitte (lokal, vor der Skalierung) */
  heart?: () => { base: any; stone: any; stoneY: number };
  /** Startsteg: Geometrie und Material der festen Teile (lokal, +X nach außen) */
  launchPad?: (L: number, Wd: number, dock: number, mast: [number, number, number]) => { geometry: any; material: any; sock: any };
  /** Wasserfall über die Kante: Objekte (lokal zur Insel) */
  waterfall?: (WF: any, a: number, e: number, top: number) => any[];
}

export const artHooks: ArtHooks = {};

/** `?art=neu` gesetzt? */
export function artNeuRequested(search: string): boolean {
  return new URLSearchParams(search).get('art') === 'neu';
}
