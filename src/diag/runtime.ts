/**
 * Diagnose – nachgeladenes Modul (docs/specs/diagnose.md). Wird nur geladen, wenn die Diagnose läuft oder eingeschaltet wird.
 * Erfasst: window.onerror, unhandledrejection, console.error/warn, Ladezeiten, Renderer, FPS je Minute, Missionsereignisse
 * (nur Kennungen). Keine Eingaben. Band „Diagnose aktiv · <Lauf-ID>“ mit „Datei speichern“/„Beenden“.
 * Versand: neue Einträge alle 10 s, beim Einschalten, bei „online“ und beim Verlassen (fetch mit keepalive) an /api/v1/diag
 * (eigene Origin, Worker → truegames-diag); ≤ 64 KB, ≤ 200 Einträge je Sendung (DiagSender in src/systems/diag.ts).
 * App-Weg (TrueGames-App, window.TrueGames): neue Einträge als { type: 'diag', records } – ≤ 64 KB, ≤ 200 Einträge, ≤ 10 Nachrichten/s.
 */
import { appBridge, saveFile } from 'truegames-core/files';
import { TUNING } from '../config/tuning';
import { TEXT } from '../ui/texts';
import { AppQueue, DiagCore, DiagSender, SEND_PATH, type DiagAttrs, type DiagLevel } from '../systems/diag';
import type { DiagBootInfo, DiagOptions, DiagRuntime } from './gate';

const D = TUNING.diag;
const T = TEXT.diag;

interface AppObj { apiVersion: number; postMessage(msg: string): void }
/** Objekt der TrueGames-App (apiVersion ≥ 1), sonst null */
function appObj(): AppObj | null {
  const tg = (window as unknown as { TrueGames?: AppObj }).TrueGames;
  return tg && tg.apiVersion >= 1 && typeof tg.postMessage === 'function' ? tg : null;
}

/** Pfad ohne Query und Fragment */
function pathOf(u: string | undefined): string | undefined {
  if (!u) return undefined;
  try { return new URL(u, location.href).pathname; } catch { return String(u).split(/[?#]/)[0]; }
}
function textOf(a: unknown): string {
  if (a instanceof Error) return `${a.name}: ${a.message}`;
  if (typeof a === 'string') return a;
  try { return JSON.stringify(a) ?? String(a); } catch { return String(a); }
}

/**
 * Band oben links (Desktop: dort ist das HUD frei), im Touch-Modus auf dem Pausebildschirm oben rechts. Liegt unter allen
 * Dialogen (Karte 30, Einstellungen 40, Layout-Vorschau 41/42), nie über deren Knöpfen.
 * Playtest: im Touch-Spiel deckte das Band oben rechts ✕ (Gebäude-/Herzstein-Menü), „Benutzen“ und ⚙ ab. Darum läuft das Spiel
 * (Pausebildschirm #start verborgen), zeigt Touch nur eine kleine Marke unten links ohne Knöpfe, die Tipps durchlässt
 * (pointer-events: none; in der Bauansicht liegt dort der Gürtel → ausgeblendet); Speichern/Beenden über die Pause (Band) oder
 * Einstellungen › Info.
 */
const CSS = `#diag-band{position:fixed;top:calc(env(safe-area-inset-top) + 6px);left:calc(env(safe-area-inset-left) + 8px);z-index:29;display:none;
grid-template-columns:auto auto;gap:4px 6px;padding:4px 6px 6px;border-radius:10px;background:#2b1d12e6;border:2px solid #c9a24a;color:#fff3dc;
font-size:13px;font-weight:bold;white-space:nowrap;box-shadow:0 2px 8px #0008;user-select:none;-webkit-user-select:none;pointer-events:auto}
#diag-band.on{display:grid}#diag-band .db-text{grid-column:1/3;padding:0 2px}#diag-band .db-note{grid-column:1/3;padding:0 2px;font-weight:normal}
#diag-band .db-note:empty{display:none}#diag-band .db-mini{display:none}body.touch-mode #diag-band{left:auto;right:calc(env(safe-area-inset-right) + 8px)}
#diag-band button{font:inherit;color:#fff3dc;background:#5a3a24;border:2px solid #c9a24a88;border-radius:8px;min-height:40px;min-width:40px;
padding:0 10px;cursor:pointer;touch-action:manipulation}#diag-band button:hover{background:#7b5434}
body.touch-mode #start.hidden~#diag-band{top:auto;right:auto;left:calc(env(safe-area-inset-left) + 6px);bottom:calc(env(safe-area-inset-bottom) + 2px);
padding:0 5px;border-width:1px;border-radius:6px;font-size:10px;line-height:14px;box-shadow:none;opacity:.8;pointer-events:none}
body.touch-mode #start.hidden~#diag-band>*{display:none}body.touch-mode #start.hidden~#diag-band>.db-mini{display:block}
body.touch-mode.build-view #start.hidden~#diag-band{display:none}`;

export function createDiagRuntime(o: DiagOptions): DiagRuntime {
  const core = new DiagCore({ version: o.version, storage: o.storage, lang: document.documentElement.lang || undefined });
  const listeners = new Set<(active: boolean) => void>();
  const undo: (() => void)[] = [];
  const queue = new AppQueue((m) => appObj()?.postMessage(m), undefined, undefined, () => performance.now());
  // Versand an den eigenen Worker; fetch aus dem Original (nicht über Hüllen anderer Skripte), Cookies werden nicht gebraucht
  const doFetch = window.fetch.bind(window);
  const sender = new DiagSender(core, async (body, keepalive) => (await doFetch(SEND_PATH, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive, credentials: 'omit', cache: 'no-store',
  })).status, { retryBase: D.sendRetryBase * 1000, retryMax: D.sendRetryMax * 1000, limitWait: D.sendLimitWait * 1000 });
  let bootInfo: DiagBootInfo | null = null;
  let saveTimer = 0, pumpTimer = 0, noteTimer = 0;
  let busy = false;
  let fpsT0 = -1, fpsN = 0;
  let band: HTMLDivElement | null = null, bandText: HTMLSpanElement | null = null, bandNote: HTMLSpanElement | null = null;

  const emit = () => { for (const fn of listeners) { try { fn(core.active); } catch { /* egal */ } } };

  function log(level: DiagLevel, event: string, body?: string, attrs?: DiagAttrs) {
    if (busy) return; // console.warn aus dem eigenen Pfad nicht erneut erfassen
    busy = true;
    try {
      if (!core.log(level, event, body, attrs)) { if (!core.active) shutdown(); return; }
      if (level === 'ERROR' || level === 'FATAL') core.persist();
      else if (!saveTimer) saveTimer = window.setTimeout(() => { saveTimer = 0; if (core.dirty) core.persist(); }, D.saveDelay * 1000);
    } finally { busy = false; }
  }

  function pump() {
    const wait = queue.pump(performance.now());
    if (wait >= 0 && !pumpTimer) pumpTimer = window.setTimeout(() => { pumpTimer = 0; pump(); }, wait);
  }
  /** neue Einträge an den Server (nur online); danach Stand speichern */
  function send() {
    if (!core.active || navigator.onLine === false) return;
    void sender.flush().then((n) => { if (n && core.active && core.dirty) core.persist(); });
  }
  /** neue (all: alle) Einträge an die App; false = keine App */
  function toApp(all = false): boolean {
    if (!appObj()) return false;
    queue.push(core.takeAppMessages(all));
    pump();
    return true;
  }

  function bootRecords() {
    const nav = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
    if (nav) {
      if (nav.loadEventEnd > 0) core.metric('page.load', Math.round(nav.loadEventEnd), 'ms');
      if (nav.responseStart > 0) core.metric('page.ttfb', Math.round(nav.responseStart), 'ms');
    }
    const b = bootInfo;
    if (!b) return;
    log('INFO', 'render.backend', b.backend);
    core.metric('load.rapier', Math.round(b.rapierMs), 'ms');
    if (b.bakeMs !== null) core.metric('load.bake', Math.round(b.bakeMs), 'ms');
    core.metric('load.world', Math.round(b.worldMs), 'ms');
    core.persist();
  }

  function install() {
    if (undo.length) return;
    const on = <K extends keyof WindowEventMap>(ev: K, fn: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(ev, fn);
      undo.push(() => window.removeEventListener(ev, fn));
    };
    on('error', (e) => {
      const err = e.error as Error | undefined;
      log('ERROR', 'js.error', e.message || String(err ?? 'error'), {
        'code.filepath': pathOf(e.filename), 'code.lineno': e.lineno || undefined, 'code.column': e.colno || undefined,
        'exception.type': err?.name, 'exception.stacktrace': err?.stack,
      });
    });
    on('unhandledrejection', (e) => {
      const r = e.reason as Error | undefined;
      log('ERROR', 'js.rejection', r?.message ?? textOf(r), { 'exception.type': r?.name, 'exception.stacktrace': r?.stack });
    });
    on('pagehide', () => { toApp(); if (navigator.onLine !== false) sender.leave(); core.persist(); });
    on('online', () => send());
    const onVis = () => { fpsT0 = -1; };
    document.addEventListener('visibilitychange', onVis);
    undo.push(() => document.removeEventListener('visibilitychange', onVis));
    for (const [m, level] of [['error', 'ERROR'], ['warn', 'WARN']] as const) {
      const orig = console[m];
      console[m] = function (...args: unknown[]) {
        try { log(level, `console.${m}`, args.map(textOf).join(' ')); } catch { /* egal */ }
        return orig.apply(this, args);
      };
      undo.push(() => { console[m] = orig; });
    }
    const iv = window.setInterval(() => {
      if (core.expired()) { stop(); return; }
      toApp();
      send();
      if (core.dirty) core.persist();
    }, D.flushInterval * 1000);
    undo.push(() => window.clearInterval(iv));
    // Auto-Aus nach 24 h, auch ohne neue Einträge
    const off = window.setTimeout(() => stop(), core.remaining() + 1);
    undo.push(() => window.clearTimeout(off));
  }
  function uninstall() {
    for (const u of undo.splice(0).reverse()) { try { u(); } catch { /* egal */ } }
    if (saveTimer) { window.clearTimeout(saveTimer); saveTimer = 0; }
    if (pumpTimer) { window.clearTimeout(pumpTimer); pumpTimer = 0; }
  }

  function ensureBand() {
    if (band) return;
    const st = document.createElement('style');
    st.id = 'diag-style';
    st.textContent = CSS;
    document.head.appendChild(st);
    band = document.createElement('div');
    band.id = 'diag-band';
    band.setAttribute('role', 'status');
    band.innerHTML = `<span class="db-mini">${T.bandMini}</span><span class="db-text"></span><span class="db-note"></span><button type="button" class="db-save">${T.bandSave}</button><button type="button" class="db-stop">${T.bandStop}</button>`;
    bandText = band.querySelector('.db-text');
    bandNote = band.querySelector('.db-note');
    // Klicks bleiben im Band (nicht zum Startbildschirm/Spielfeld durchreichen), kein DOM-Fokus auf den Knöpfen
    for (const ev of ['click', 'pointerdown', 'mousedown', 'touchstart', 'contextmenu'] as const) band.addEventListener(ev, (e) => e.stopPropagation());
    band.addEventListener('mousedown', (e) => e.preventDefault());
    band.querySelector('.db-save')!.addEventListener('click', () => { void api.save(); });
    band.querySelector('.db-stop')!.addEventListener('click', () => api.stop());
    document.body.appendChild(band);
  }
  function showBand() {
    ensureBand();
    bandText!.textContent = T.band(core.run ?? '');
    bandNote!.textContent = '';
    band!.classList.add('on');
  }
  function note(text: string) {
    if (!bandNote) return;
    bandNote.textContent = text;
    if (noteTimer) window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => { noteTimer = 0; if (bandNote) bandNote.textContent = ''; }, D.noteTime * 1000);
  }

  /** ausgeschaltet (Beenden, Auto-Aus): Handler weg, Band weg, melden */
  function shutdown() {
    uninstall();
    queue.clear();
    fpsT0 = -1;
    band?.classList.remove('on');
    emit();
  }
  function stop() {
    if (core.active) core.stop();
    shutdown();
  }

  const api: DiagRuntime = {
    get active() { return core.active; },
    get run() { return core.run; },
    get remote() { return sender.state; },
    start() {
      if (core.active) return;
      core.start(navigator.userAgent);
      sender.reset();
      install();
      bootRecords();
      core.persist();
      showBand();
      emit();
      toApp();
      send();
    },
    stop,
    async save() {
      const req = core.exportRequest();
      if (!req) return 'error';
      core.persist();
      const file = { name: core.fileName(), mime: 'application/json', data: JSON.stringify(req, null, 1) };
      let r: string;
      // App ab apiVersion 2: Datei über saveFile; App v1: alle Einträge als 'diag' an die App; sonst Blob-Download
      if (appBridge(window)) r = await saveFile(file, { win: window });
      else if (toApp(true)) r = 'app';
      else r = await saveFile(file, { win: window });
      note(T.saved[r] ?? r);
      return r;
    },
    boot(info) {
      bootInfo = info;
      if (core.active) bootRecords();
    },
    frame(now) {
      if (fpsT0 < 0) { fpsT0 = now; fpsN = 0; return; }
      fpsN++;
      const dt = now - fpsT0;
      if (dt >= D.fpsWindow * 1000) {
        log('INFO', 'metric', '', { 'truegames.metric.name': 'perf.fps', 'truegames.metric.value': Math.round(fpsN * 10000 / dt) / 10, 'truegames.metric.unit': '1/s' });
        fpsT0 = now; fpsN = 0;
      }
    },
    mission(missionId, kind, wave) {
      log('INFO', 'game.mission', wave > 0 ? `${missionId} ${kind} w${wave}` : `${missionId} ${kind}`);
    },
    on(fn) { listeners.add(fn); },
  };

  // Laufende Diagnose aus einem früheren Seitenaufruf fortsetzen (abgelaufene hat DiagCore schon gelöscht)
  if (core.active) {
    install();
    log('INFO', 'diag.resume', '', { 'url.path': location.pathname });
    showBand();
    send();
  }
  return api;
}
