/**
 * Typen für die genutzten Teile von truegames-core (JavaScript ohne eigene Typen), Stand v0.8.1.
 * Quelle: github.com/byoernn/truegames-core – src/shared/diag.js (Export ./diag), src/client/files.js (Export ./files) und CORE_VERSION aus src/shared/engine.js (Export ./shared).
 */
declare module 'truegames-core/diag' {
  export type DiagAttrValue = { stringValue: string } | { intValue: string } | { doubleValue: number } | { boolValue: boolean };
  export interface DiagAttr { key: string; value: DiagAttrValue }
  export interface LogRecord {
    timeUnixNano: string;
    severityNumber: number;
    severityText: string;
    body: { stringValue: string };
    attributes: DiagAttr[];
  }
  export interface ExportLogsServiceRequest {
    resourceLogs: { resource: { attributes: DiagAttr[] }; scopeLogs: { scope: { name: string; version: string }; logRecords: LogRecord[] }[] }[];
  }
  export const DIAG_SCOPE: { name: string; version: string };
  export const DIAG_LIMITS: { bytes: number; records: number; body: number; stack: number; attr: number };
  export const RUN_ALPHABET: string;
  export const SEVERITY: { DEBUG: 5; INFO: 9; WARN: 13; ERROR: 17; FATAL: 21 };
  export const RECORD_KEYS: Set<string>;
  export const RESOURCE_KEYS: Set<string>;
  export function isRun(v: unknown): v is string;
  export function newRun(rand?: (n: number) => Uint8Array): string;
  export function redact(text: unknown, max?: number): string;
  export function toAttrs(obj: Record<string, unknown>): DiagAttr[];
  export function makeRecord(level: string, event: string, body?: string, attrs?: Record<string, string | number | boolean | undefined | null>, now?: number): LogRecord;
  export function makeRequest(resource: Record<string, string>, records: LogRecord[]): ExportLogsServiceRequest;
  export function normalize(payload: unknown, opts: { services: Set<string>; service?: string; now?: number }):
    | { ok: true; run: string; service: string; version: string; resource: Record<string, unknown>; records: { t: number; severity: string; event: string | null; body: string; attrs: Record<string, unknown> }[]; rejected: number }
    | { ok: false; error: string };
}

declare module 'truegames-core/shared' {
  export const CORE_VERSION: string;
}

declare module 'truegames-core/files' {
  export interface TrueGamesBridge { apiVersion: number; postMessage(msg: string): void }
  export type SaveResult = 'saved' | 'cancelled' | 'busy' | 'error' | 'sent' | 'download' | 'too_large';
  export const FILE_LIMIT: number;
  export function appBridge(win?: unknown): TrueGamesBridge | null;
  export function safeName(name: string): string;
  export function saveFile(file: { name: string; mime?: string; data: string | Uint8Array | ArrayBuffer }, opts?: { win?: unknown; timers?: unknown }): Promise<SaveResult>;
}
