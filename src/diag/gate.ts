/**
 * Diagnose – Teil im Hauptpaket (docs/specs/diagnose.md). Nur Prüfen, ob die Diagnose läuft, und Nachladen des Moduls.
 * Bei ausgeschalteter Diagnose wird src/diag/runtime.ts nie geladen; das Spiel hält nur eine null-Referenz.
 */
import { DIAG_KEY } from '../systems/diagKey';

/** Ladezeiten und Renderer, im Spiel ohnehin gemessen (ms seit Seitenstart bzw. Dauer) */
export interface DiagBootInfo {
  backend: string;
  rapierMs: number;
  /** Stil backen (nur ?art=neu), sonst null */
  bakeMs: number | null;
  /** Seitenstart bis Welt spielbereit */
  worldMs: number;
}

export interface DiagRuntime {
  readonly active: boolean;
  readonly run: string | null;
  /** Versand an /api/v1/diag: 'on' oder 'off' (Server meldet diag_disabled o. Ä.; dann nur Datei/App) */
  readonly remote: 'on' | 'off';
  start(): void;
  stop(): void;
  /** Datei speichern bzw. an die App übergeben; Rückgabe wie saveFile ('download', 'saved', 'app', …) */
  save(): Promise<string>;
  boot(info: DiagBootInfo): void;
  /** einmal je gezeichnetem Bild; ohne Allokation */
  frame(now: number): void;
  /** Missionsereignis nur als Kennungen (Mission, Art, Welle) */
  mission(missionId: string, kind: string, wave: number): void;
  on(fn: (active: boolean) => void): void;
}

export interface DiagOptions { version: string; storage: Storage | null }

/** Läuft eine Diagnose aus einem früheren Seitenaufruf (Schlüssel vorhanden)? Ablauf prüft erst das Modul. */
export function diagStored(storage: Storage | null): boolean {
  try { return !!storage?.getItem(DIAG_KEY); } catch { return false; }
}

let loading: Promise<DiagRuntime> | null = null;
/** Modul nachladen (eigenes Paket, eigene Origin) */
export function loadDiag(o: DiagOptions): Promise<DiagRuntime> {
  return (loading ??= import('./runtime').then((m) => m.createDiagRuntime(o)));
}
