/**
 * M8 Grafik-Neubau: Einhängepunkte für den neuen Stil (`?art=neu`). Diese Datei ist absichtlich klein und ohne Three-Abhängigkeit,
 * damit die bestehenden Modelle sie importieren können, ohne dass der Stil-Code im Hauptpaket landet. Der eigentliche Code wird
 * nur bei `?art=neu` per dynamischem Import geladen (`src/art/install.ts`) und trägt sich hier ein.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ArtHooks {
  /** Runde 24e: Werkstoff-Texturen (Debug-Messung des Texturspeichers) */
  texList?: () => any[];
  /** nach createIsland: Darstellung der Insel ersetzen (Collider-Daten bleiben unverändert) */
  island?: (data: any, seed: number, opts?: { glut?: boolean }) => void;
  /** M9 12.2: Glutriff – Basaltsäulen-Material (Kanten, Nadeln), Riffsäulen-Material, Glutgrund-Material, Glut-Leuchten (uniform) */
  ember?: () => { basalt: any; /** Glut-Leuchten der Adern/Risse (uniform, .value 0..1 je Bild) */ glow?: { value: number }; /** Runde 15: Basaltnadel-Geometrie (Fuß y = 0, Kopf y = height) */ needle?: (height: number) => any };
  /** statt decorateIsland: gleiche Plätze und Zufallsfolge, neue Modelle */
  decorate?: (data: any, seed: number, avoid: { x: number; z: number; r: number }[], opts: any) => { x: number; z: number }[];
  /** Geschützturm: Geometrien/Materialien je Teil (gleiche Knoten, gleiche Drehpunkte) */
  turretGeos?: () => any;
  turretMats?: (glut: boolean) => any;
  /** Gleiter: Segel, Rahmen, Propeller */
  glider?: () => { canvas: any; frame: any; prop: any };
  /** Wolken: Puff-Geometrie und -Material (gleiche Instanzen, gleiche Bewegung) */
  clouds?: (sunDir?: any) => { geometry: any; material: any; setTint?: (color: any, k: number) => void; setNearFade?: (a: number, b: number, k?: number) => void; setBanks?: (k: number) => void };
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
  /** Runde 5 – Gegner: je Typ Körper- und Leuchtgeometrie (Nase +X), gemeinsames Körpermaterial, Instanzfarben der Leuchtteile */
  /** Runde 17: Effekte im neuen Stil (Partikel-Bildtafeln, Brocken/Kristallsplitter, Leuchtspur, Edelstein) – siehe art/fxArt.ts */
  fx?: () => any;
  enemies?: () => { swarmer: { body: any; glow: any }; bomber: { body: any; glow: any }; soarer?: { body: any; glow: any; material?: any }; bomb?: any; bombMaterial?: any; material: any; setStormRim?: (c: any, k: number) => void; stormRimLevel?: () => number; accent: { swarmer: string; bomber: string; bomberDim: string } };
  /** M9 12.4 – Krampe: Körper und Leuchtteile (Nase +X, Mitte im Kern); Material = enemies().material */
  clamp?: () => { body: any; glow: any; /** Korrekturrunde 4c: Gelenkbeine (festgekrallt) */ legs?: any };
  /** Korrekturrunde 4c – Siegelring als Steinruine: Steingeometrie je Siegel (lokal, Ring waagrecht um 0) und Atlas-Material */
  seal?: () => { stone: (i: number) => any; material: any };
  /** M9 12.4 – Glutesse: Körper, Leuchtteile, Balg, Membran, Herd (gleiche Drehpunkte wie world/forgeModel.ts), Körpermaterial, Beuteschirm; lo = Touch-Fassung */
  forge?: (lo: boolean) => { body: any; glow: any; bellows: any; membrane: any; core: any; material: any; chute?: any; chuteMaterial?: any; /** Runde 18: Materialien der Leuchtteile/des Kaltherds/der Membran (Farbe und Deckkraft setzt die Ansicht), Schlackenmal-Ring */ glowMaterial?: any; coreMaterial?: any; membraneMaterial?: any; slagRing?: any };
  /** Runde 5 – Spielfigur: Körper (Füße bei y = 0, Blick −Z), Flamme, optional Gelenke für Lauf-/Flugposen */
  player?: () => { body: any; flame: any; pose: (phase: number, move: number, grounded: boolean, jet: boolean, vy: number, dt: number) => void };
  /** Runde 5 – Steuerpult am Herz: Gruppe (lokal), Rad (dreht um z), Zugsegel (Stufe 1, 2) */
  helm?: (mastHeight: number) => { root: any; wheel: any; sails: any[] };
  /** Runde 5 – Werkbock (Werkbank-Auftrag) */
  bench?: () => any;
  /** Runde 5 – Herzkristall-Material (liest emissive/emissiveIntensity wie das alte) */
  heartStoneMaterial?: () => any;
  /** Runde 6 – Fundort-Steine: vorhandene Form in neuen Fels übersetzen bzw. Moosfels neu bauen */
  findRock?: (geo: any, kind: 'ledge' | 'cap' | 'wall') => { geometry: any; material: any };
  findMossRock?: (size: number) => { geometry: any; material: any };
  /** Runde 9 – Sturmträger: Geometrien je Teil (gleiche Drehpunkte wie carrierModel.ts) und Körpermaterial (Rumpf, Gondeln, Luke) */
  carrier?: () => { hull: any; seams: any; pod: any; sail: any; hatch: any; core: any; chute?: any; chuteMaterial?: any; material: any };
  /** Runde 9 – Sturmlaterne: feste Teile (Sockel, Gerüst, Ringe, Haube) als eine Geometrie samt Material; Kammern bleiben */
  lanternFrame?: (H: number, n: number, bottom: number, top: number) => { geometry: any; material: any };
  /** Runde 12 – Reise-Ereignisse: Krämerfloß (Wurzel, pulsierende Laternen), Wrack-Trümmer (lokal zur Wrack-Insel), Kiste */
  traderRaft?: (r: number, plank: number, a: number) => { root: any; lanterns: any[] };
  wreckDeco?: (seed: number, heightAt: (x: number, z: number) => number, radius: number) => any;
  crate?: (size: number) => any;
}

export const artHooks: ArtHooks = {};

/** `?art=neu` gesetzt? */
export function artNeuRequested(search: string): boolean {
  return new URLSearchParams(search).get('art') === 'neu';
}
