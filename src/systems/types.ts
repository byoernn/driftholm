import { TUNING } from '../config/tuning';

/** Gebäudetypen und Varianten (M2, docs/specs/M2-aufbau.md 2.1/2.2). */
/** M9: 'vent' (Steigschlot) – in Stufe 1 nur als Relikt (nicht baubar, `build.buildings.vent.buildable`) */
export type BuildingType = 'windmill' | 'generator' | 'turret' | 'pylon' | 'vault' | 'hailTower' | 'lightningRod' | 'vent' | 'hangar';
export type Variant = 'crystal' | 'glut';
export type RelicKey = `${BuildingType}:${Variant}`;

export const BUILDING_TYPES: readonly BuildingType[] = ['turret', 'windmill', 'generator', 'pylon', 'vault', 'hailTower', 'lightningRod', 'vent', 'hangar'];
export const VARIANTS: readonly Variant[] = ['crystal', 'glut'];

export const BUILDING_NAMES: Record<BuildingType, string> = {
  turret: 'Geschützturm', windmill: 'Windrad', generator: 'Generator', pylon: 'Schildpylon', vault: 'Truhenhaus', hailTower: 'Hagelturm', lightningRod: 'Blitzfänger', vent: 'Steigschlot', hangar: 'Schwingenhalle',
};
export const VARIANT_NAMES: Record<Variant, string> = { crystal: 'Kristall', glut: 'Glut' };

export const relicKey = (type: BuildingType, variant: Variant): RelicKey => `${type}:${variant}`;

export function isBuildingType(v: unknown): v is BuildingType {
  return typeof v === 'string' && (BUILDING_TYPES as readonly string[]).includes(v);
}
export function isVariant(v: unknown): v is Variant {
  return v === 'crystal' || v === 'glut';
}
export function parseRelicKey(k: string): { type: BuildingType; variant: Variant } | null {
  const [t, v] = k.split(':');
  return isBuildingType(t) && isVariant(v) ? { type: t, variant: v } : null;
}

export interface BuildingStats {
  cost: number; buildTime: number; hp: number;
  /** Erzeugung E/s (Windrad: Faktor vor wind(t)) */
  output: number;
  /** zusätzliche Speicherkapazität */
  capacity: number;
  /** Dauerverbrauch E/s (Pylon, wenn eingeschaltet) */
  drain: number;
  /** Kuppelradius (Pylon) */
  domeRadius: number;
  /** Hitze-Multiplikator pro Schuss (Turm) */
  heatMul: number;
  collider: { radius: number; height: number };
  /** nur auf diesen Sockeln baubar; null = überall */
  onlySockets: readonly number[] | null;
}

/** Werte eines Gebäudes inkl. Glut-Multiplikatoren. */
/** M9 6.2: volle Erzeugung eines Steigschlots im Glutriff (E/s) – ohne Allokation (je Schritt/Bild) */
export function ventFullOutput(variant: Variant): number {
  return TUNING.build.buildings.vent.output * (variant === 'glut' ? TUNING.build.glut.ventOutputMul : 1);
}

export function buildingStats(type: BuildingType, variant: Variant): BuildingStats {
  const B = TUNING.build.buildings, G = TUNING.build.glut;
  const glut = variant === 'glut';
  const base = {
    cost: B[type].cost, buildTime: B[type].buildTime, collider: B[type].collider,
    onlySockets: type === 'pylon' ? B.pylon.onlySockets : null,
  };
  switch (type) {
    case 'windmill':
      return { ...base, hp: B.windmill.hp, output: B.windmill.output * (glut ? G.outputMul : 1), capacity: 0, drain: 0, domeRadius: 0, heatMul: 1 };
    case 'generator':
      return { ...base, hp: B.generator.hp, output: B.generator.output * (glut ? G.outputMul : 1), capacity: B.generator.capacity, drain: 0, domeRadius: 0, heatMul: 1 };
    case 'turret':
      return { ...base, hp: B.turret.hp * (glut ? G.turretHpMul : 1), output: 0, capacity: 0, drain: 0, domeRadius: 0, heatMul: glut ? G.turretHeatMul : 1 };
    case 'pylon':
      return { ...base, hp: B.pylon.hp, output: 0, capacity: 0, drain: B.pylon.drain, domeRadius: B.pylon.radius * (glut ? G.pylonRadiusMul : 1), heatMul: 1 };
    case 'vault':
      return { ...base, hp: B.vault.hp * (glut ? G.vaultHpMul : 1), output: 0, capacity: 0, drain: 0, domeRadius: 0, heatMul: 1 };
    case 'hailTower':
      return { ...base, hp: B.hailTower.hp * (glut ? G.hailHpMul : 1), output: 0, capacity: 0, drain: 0, domeRadius: 0, heatMul: 1 };
    case 'lightningRod':
      return { ...base, hp: B.lightningRod.hp * (glut ? G.rodHpMul : 1), output: 0, capacity: 0, drain: 0, domeRadius: 0, heatMul: 1 };
    case 'vent':
      return { ...base, hp: B.vent.hp * (glut ? G.ventHpMul : 1), output: B.vent.output * (glut ? G.ventOutputMul : 1), capacity: 0, drain: 0, domeRadius: 0, heatMul: 1 };
    case 'hangar':
      return { ...base, hp: B.hangar.hp * (glut ? B.hangar.glutHpMul : 1), output: 0, capacity: 0, drain: 0, domeRadius: 0, heatMul: 1 };
  }
}

/** M7 5.2: Blitzfänger – Fangradius (m, horizontal; Glut × pylonRadiusMul) und Höchstzahl der Ladungen */
export function rodRadius(variant: Variant): number {
  return TUNING.build.buildings.lightningRod.radius * (variant === 'glut' ? TUNING.build.glut.pylonRadiusMul : 1);
}
export function rodMaxCharges(variant: Variant): number {
  const R = TUNING.build.buildings.lightningRod;
  return variant === 'glut' ? R.glutCharges : R.charges;
}

/** M4: höchstens so viele Gebäude dieses Typs je Insel (Truhenhaus 1), sonst unbegrenzt */
export function maxCount(type: BuildingType): number {
  if (type === 'vent') return TUNING.build.buildings.vent.maxCount;
  if (type === 'hangar') return TUNING.build.buildings.hangar.maxCount;
  return type === 'vault' ? TUNING.build.buildings.vault.maxCount : Infinity;
}

/** Gebäude dieses Typs auf den Sockeln (alle Zustände außer leer) – einzige Zählung (BaseSim.buildRefusal, Bauansicht). */
export function typeCount(sockets: readonly { state: string; type: BuildingType | null }[], type: BuildingType): number {
  let n = 0;
  for (const s of sockets) if (s.state !== 'empty' && s.type === type) n++;
  return n;
}

/** Ist die Höchstzahl dieses Typs (Truhenhaus 1) schon erreicht? */
export function atMaxCount(sockets: readonly { state: string; type: BuildingType | null }[], type: BuildingType): boolean {
  return typeCount(sockets, type) >= maxCount(type);
}

/** Darf dieser Gebäudetyp auf dem Sockel stehen (Kraftlinien-Sockel)? */
export function allowedOnSocket(type: BuildingType, socket: number): boolean {
  // M9 Stufe 1: Steigschlot noch nicht baubar (nur Relikt)
  if (type === 'vent' && !TUNING.build.buildings.vent.buildable) return false;
  const only = type === 'pylon' ? TUNING.build.buildings.pylon.onlySockets : null;
  return !only || only.includes(socket);
}

/** Zahl mit deutschem Dezimalkomma. */
export function fmt(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',');
}

/**
 * M9 9.1: Gleiter-Werte nach der Schwingenhalle (variant = Variante einer fertigen, nicht blockierten Halle; null = keine): Nachbau-Kosten
 * (E) und -Dauer (s), Flicken am Steg (HP/s, E je HP), Höchst-HP. Ohne Halle die Werte aus `glider` (unverändert).
 */
export interface GliderShop { rebuildCost: number; rebuildTime: number; patchRate: number; patchCostPerHp: number; maxHp: number }
export function gliderShop(variant: Variant | null, out: GliderShop): GliderShop {
  const GL = TUNING.glider, H = TUNING.build.buildings.hangar;
  if (!variant) {
    out.rebuildCost = GL.rebuildCost; out.rebuildTime = GL.rebuildTime; out.patchRate = GL.dockRepairHpPerSec; out.patchCostPerHp = GL.dockRepairCostPerHp; out.maxHp = GL.hp;
    return out;
  }
  const g = variant === 'glut';
  out.rebuildCost = g ? H.glutRebuildCost : H.rebuildCost;
  out.rebuildTime = g ? H.glutRebuildTime : H.rebuildTime;
  out.patchRate = g ? H.glutPatchRate : H.patchRate;
  out.patchCostPerHp = H.patchCostPerHp;
  out.maxHp = GL.hp + (g ? H.glutGliderHp : 0);
  return out;
}
