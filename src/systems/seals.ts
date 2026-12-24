import { TUNING, type NodeId, type WaveDef, type WaveGroupDef } from '../config/tuning';
import { DEG } from '../core/math';

/**
 * M9 9.2 – Siegel der Mission 9 „Kalte Siegel“ (docs/specs/M9-glutriff.md). DOM-frei, für Spiel und Harness, deterministisch, ohne
 * Allokation je Schritt.
 *
 * Gespeichert (MissionData.seals, 15.1): geschlossene Siegel, Zahl der Wiederholungen der letzten Welle, Schlusswelle fällig/läuft.
 * Ringe: Lage vom Heimat-Mittelpunkt (die Insel liegt während der Mission am Siegelriff), Höhe über dem Herzstein-Fuß.
 */
export type SealId = 'east' | 'south' | 'north';
export const SEAL_IDS: readonly SealId[] = ['east', 'south', 'north'];
export const SEAL_NODE: NodeId = 'M';
export const isSealMission = (id: string) => id === 'm9';

export interface SealData {
  east: boolean; south: boolean; north: boolean;
  /** Wiederholungen der letzten Welle (Härte + repeatHpStep je Wiederholung) */
  repeats: number;
  /** alle Siegel zu: Schlusswelle folgt nach der laufenden Welle bzw. finalDelay s Ruhe; final = Schlusswelle läuft */
  finalDue: boolean;
  final: boolean;
}
export const freshSeals = (): SealData => ({ east: false, south: false, north: false, repeats: 0, finalDue: false, final: false });
export const sealsClosed = (d: SealData) => (d.east ? 1 : 0) + (d.south ? 1 : 0) + (d.north ? 1 : 0);
export const sealOpen = (d: SealData, i: number) => !d[SEAL_IDS[i]];

/** Ringmitte (Heimat-Koordinaten; y relativ zum Herzstein-Fuß) */
export function sealSpot(i: number, out: { x: number; y: number; z: number }) {
  const s = TUNING.missions.m9.seals[i];
  out.x = Math.cos(s.deg * DEG) * s.dist; out.z = Math.sin(s.deg * DEG) * s.dist; out.y = s.h;
  return out;
}

/**
 * Wellen-Definition der Mission 9 für Index i (0-basiert): Liste, ab dem Listenende die letzte Welle mit repeats × repeatHpStep mehr
 * Härte; je geschlossenem Siegel − sealEase.swarmers Schwärmer je Gruppe mit Schwärmern und − sealEase.hp Härte; Schlusswelle fest.
 * Gecacht je (Index, Siegel, Wiederholungen, Schluss) – kein Objekt je Schritt.
 */
const cache = { key: -1, list: null as readonly WaveDef[] | null, w: null as WaveDef | null };
export function sealWave(i: number, d: SealData | null | undefined): WaveDef {
  const M = TUNING.missions.m9;
  if (d?.final) return M.final;
  const idx = Math.max(0, Math.min(M.list.length - 1, i));
  const closed = d ? sealsClosed(d) : 0, rep = d ? Math.min(99, d.repeats) : 0;
  const key = idx * 10000 + closed * 100 + rep;
  if (cache.key === key && cache.list === M.list && cache.w) return cache.w;
  const base = M.list[idx];
  const E = M.sealEase;
  const groups: WaveGroupDef[] = base.groups.map((g) => (g.swarmers > 0 && closed > 0 ? { ...g, swarmers: Math.max(0, g.swarmers - E.swarmers * closed) } : g));
  const w: WaveDef = { ...base, groups, hpMul: (base.hpMul ?? 1) + rep * M.repeatHpStep - closed * E.hp };
  cache.key = key; cache.list = M.list; cache.w = w;
  return w;
}

/**
 * Durchflug-Prüfung (9.2): Strecke (px,py,pz) → (x,y,z) des Gleiters (Welt-y relativ zum Herzstein-Fuß: yRel). Ergebnis:
 * 'pass' = von unten nach oben durch den Ring (waagrecht ≤ ringR beim Kreuzen, Steigen ≥ minVy, Steigwinkel ≥ minClimbDeg), 'wrong' = von oben nach unten durch den
 * Ring, '' = kein Durchgang.
 */
export function ringCross(i: number, px: number, pyRel: number, pz: number, x: number, yRel: number, z: number, vy: number): '' | 'pass' | 'wrong' {
  const M = TUNING.missions.m9, s = M.seals[i];
  const up = pyRel < s.h && yRel >= s.h, down = pyRel >= s.h && yRel < s.h;
  if (!up && !down) return '';
  const dy = yRel - pyRel, u = Math.abs(dy) > 1e-9 ? (s.h - pyRel) / dy : 0;
  const cx = px + (x - px) * u, cz = pz + (z - pz) * u;
  const rx = Math.cos(s.deg * DEG) * s.dist, rz = Math.sin(s.deg * DEG) * s.dist;
  if ((cx - rx) ** 2 + (cz - rz) ** 2 > M.ringR * M.ringR) return '';
  if (down) return 'wrong';
  // Korrekturrunde 4c (Review 6): nur im Steigflug – Steigen ≥ minVy und Steigwinkel der Strecke ≥ minClimbDeg (flach zählt nicht)
  const dh = Math.hypot(x - px, z - pz);
  return vy >= M.minVy && Math.atan2(dy, dh) >= M.minClimbDeg * DEG ? 'pass' : 'wrong';
}
