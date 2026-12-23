import { TUNING, type NodeId, type SheetId } from '../config/tuning';
import { NODE_IDS, nodeDef } from '../systems/voyage';

/**
 * M5 3: Himmelskarte – Tafel über dem laufenden Spiel. Eigene Gestaltung: Holzrahmen, gezeichnete Karte auf Segeltuch,
 * Messingnieten mit Symbolen, gestrichelte Tintenlinien. Die Tafel zeigt nur an und meldet Wahl/Ablegen/Schließen; Inhalte (Texte,
 * Sperrgrund, Schätzung) liefert das Spiel über `MapModel`.
 */

/** icon: Gegend-Zeichen bzw. (befahren, ev) Ereignis-Symbol */
export interface MapLeg { id: string; a: NodeId; b: NodeId; done: boolean; open: boolean; icon: string; mid?: boolean; ev?: boolean }
/** Infofeld: title = Name (Zeile 1), sub = Art/Relikte klein darunter (L2) */
export interface MapInfo { title: string; sub?: string; lines: string[]; warn: string; button: string; blocked: string; canGo: boolean }
export interface MapModel {
  node: NodeId;
  visited: readonly NodeId[];
  reachable: readonly NodeId[];
  legs: readonly MapLeg[];
  /** offene Relikte je Wegpunkt */
  relics: Partial<Record<NodeId, number>>;
  /** Missionen gewonnen (Lorbeer-Ring) */
  won: Partial<Record<NodeId, boolean>>;
  /** unterwegs: Teilstück und Anteil 0..1 (Inselsymbol auf der Linie) */
  trip: { from: NodeId; to: NodeId; frac: number } | null;
  /** M7 3.2: freigeschaltete Blätter (gesperrter Reiter/Randknoten mit Schloss) */
  sheetsOpen: Partial<Record<SheetId, boolean>>;
  /** M9 2.2: Randknoten, der (einmal, teaserPulseTime s) in Glutfarbe pulsiert – ersetzt den Ausblick „Glutriff – folgt“ aus M7 */
  pulse?: NodeId | null;
}

/** M7 3.2: ein Punkt der Karte – Wegpunkt des Blatts oder Randknoten (Wegpunkt des Nachbarblatts am Rand) */
interface MapSpot { key: string; node: NodeId; edge: boolean; sheet: SheetId; x: number; y: number; btn: HTMLButtonElement }

const SVGNS = 'http://www.w3.org/2000/svg';

/** Kleine, eigene Symbole (24er-Raster, Mitte 12/12) */
const ICONS: Record<string, string> = {
  anchor: 'M12 4v14M8 7h8M5 13c1 4 4 6 7 6s6-2 7-6M12 4a1.6 1.6 0 1 0 0 .1',
  mission: 'M6 6l12 12M18 6L6 18M5 9l4-4M15 5l4 4',
  rest: 'M4 18L12 6l8 12zM12 6v12M9 18l3-5 3 5',
  arch: 'M5 19V11a7 7 0 0 1 14 0v8M9 19v-7a3 3 0 0 1 6 0v7',
  lock: 'M7 11h10v8H7zM9 11V8a3 3 0 0 1 6 0v3',
  feather: 'M6 18C8 10 13 6 19 5c-1 6-5 11-13 13zM6 18l8-8',
  lantern: 'M9 7h6v9H9zM10 7V5h4v2M12 16v3M7 19l10-10',
  wind: 'M4 9h10a3 3 0 1 0-3-3M4 14h14a3 3 0 1 1-3 3',
  island: 'M5 12h14l-4 6H9zM9 12c0-3 2-5 3-6 1 1 3 3 3 6',
  calm: 'M6 12h12',
  /** M5: Ereignis-Symbole befahrener Teilstücke – Wrack (gebrochene Planken), Händler (Ballon mit Korb), Hinterhalt (gekreuzte Bolzen) */
  wreck: 'M4 15l7-2 2 4M13 13l7-3M6 19h12M9 8l2 5M15 6l-2 7',
  /** M7: Blitzfeder (Gewitterzelle), Spirale (Augenwand), Plane (Sturmgut), Randknoten-Pfeil */
  bolt: 'M13 3L7 13h5l-2 8 7-11h-5z',
  eye: 'M12 12a2 2 0 1 1 2-2c0 3-3 5-6 4s-4-5-1-8 9-2 10 3-2 9-7 9',
  cargo: 'M5 10l7-5 7 5M6 10h12v8H6zM9 10v8M15 10v8',
  arrow: 'M5 12h12M13 7l5 5-5 5',
  trader: 'M12 3a5 5 0 0 1 5 5c0 3-3 5-5 6-2-1-5-3-5-6a5 5 0 0 1 5-5zM10 14l-1 3h6l-1-3M9 17h6v3H9z',
  ambush: 'M5 5l14 14M19 5L5 19M5 5h4M5 5v4M19 5h-4M19 5v4',
  /** M9: Aufwind (nach oben offene Spirale), Glocke (Esse), Steigfund (Bündel unter Schirm) */
  spiral: 'M12 20c-3 0-5-2-5-4.5S9 11 12 11s4 2 4 4-1.6 3-3 3-2-1-2-2M12 11V3M9 6l3-3 3 3',
  bell: 'M6 5h12l-2 4v5a4 4 0 0 1-8 0V9zM10 20h4',
  updraft: 'M5 10a7 5 0 0 1 14 0zM12 10v4M8 14h8v6H8zM12 3v2',
};

function svgIcon(name: string, size: number): SVGSVGElement {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size)); s.setAttribute('height', String(size));
  const p = document.createElementNS(SVGNS, 'path');
  p.setAttribute('d', ICONS[name] ?? ICONS.calm);
  s.appendChild(p);
  return s;
}

export class SkyMap {
  readonly root: HTMLDivElement;
  private frame: HTMLDivElement;
  private mapEl: HTMLDivElement;
  private svg: SVGSVGElement;
  private spots: MapSpot[] = [];
  private tabEls = new Map<SheetId, HTMLButtonElement>();
  private infoTitle: HTMLDivElement;
  private infoSub: HTMLDivElement;
  private alertEl: HTMLDivElement;
  private infoLines: HTMLDivElement;
  private infoWarn: HTMLDivElement;
  private go: HTMLButtonElement;
  private closeBtn: HTMLButtonElement;
  private tripMark: HTMLDivElement;
  private lastKey = '';
  private lastInfo = '';
  private pos = new Map<NodeId, { x: number; y: number }>();
  isOpen = false;
  selected: NodeId | null = null;
  /** M7 3.2: angezeigtes Kartenblatt */
  sheet: SheetId = 'cloud';
  /** Rückrufe (vom Spiel gesetzt) */
  onSelect: (id: NodeId) => void = () => {};
  /** M7: Tipp auf einen Randknoten (1. Tipp wählt, 2. Tipp blättert – entscheidet das Spiel) bzw. auf einen Reiter */
  onEdge: (id: NodeId) => void = () => {};
  onTab: (id: SheetId) => void = () => {};
  onGo: () => void = () => {};
  onClose: () => void = () => {};
  /** M9 2.2: pulsierender Randknoten (Glutfarbe) */
  private pulseNode: NodeId | null = null;
  /** Layout-Messwerte (Debug-API, Tests) */
  layout = { frameW: 0, frameH: 0, mapW: 0, mapH: 0, infoW: 0, minGap: 0, nodeHit: 0, goH: 0, closeW: 0, closeH: 0, portrait: false, sheet: 'cloud' as SheetId };

  constructor(parent: HTMLElement) {
    const el = (tag: string, cls: string, p?: HTMLElement) => { const e = document.createElement(tag); e.className = cls; p?.appendChild(e); return e; };
    this.root = el('div', 'skymap') as HTMLDivElement;
    this.root.id = 'skymap';
    this.frame = el('div', 'sm-frame', this.root) as HTMLDivElement;
    this.mapEl = el('div', 'sm-map', this.frame) as HTMLDivElement;
    this.svg = document.createElementNS(SVGNS, 'svg');
    this.svg.classList.add('sm-lines');
    this.mapEl.appendChild(this.svg);
    const spot = (node: NodeId, edge: boolean, sheet: SheetId, x: number, y: number) => {
      const b = el('button', edge ? 'sm-node sm-edge' : 'sm-node', this.mapEl) as HTMLButtonElement;
      // Randknoten tragen data-edge (Ziel-Wegpunkt) statt data-node – `.sm-node[data-node=X]` bleibt eindeutig (M5/M6-Tests, Selektoren)
      if (edge) b.dataset.edge = node; else b.dataset.node = node;
      b.dataset.sheet = sheet;
      const rivet = el('span', 'sm-rivet', b);
      rivet.appendChild(svgIcon(edge ? 'arrow' : 'rest', 14));
      el('span', 'sm-label', b).textContent = edge ? `${nodeDef(node).name} ›` : nodeDef(node).name;
      el('span', 'sm-count', b);
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (edge) this.onEdge(node); else this.onSelect(node); });
      b.addEventListener('click', (e) => e.preventDefault());
      this.spots.push({ key: edge ? `${sheet}:${node}` : node, node, edge, sheet, x, y, btn: b });
    };
    for (const sh of TUNING.travel.sheets) {
      for (const id of sh.nodes) { const m = nodeDef(id).map; spot(id, false, sh.id, m.x, m.y); }
      for (const e of sh.edge) spot(e.node, true, sh.id, e.x, e.y);
    }
    // Knoten ohne Blatt-Eintrag (Sicherheitsnetz) liegen auf dem Wolkenmeer
    for (const id of NODE_IDS) if (!this.spots.some((q) => q.node === id && !q.edge)) { const m = nodeDef(id).map; spot(id, false, 'cloud', m.x, m.y); }
    // M7 3.2: Reiter aus Segeltuch oben auf der Kartenfläche
    const tabs = el('div', 'sm-tabs', this.mapEl);
    for (const sh of TUNING.travel.sheets) {
      const t = el('button', 'sm-tab', tabs) as HTMLButtonElement;
      t.dataset.sheet = sh.id;
      t.textContent = sh.label;
      t.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.onTab(sh.id); });
      t.addEventListener('click', (e) => e.preventDefault());
      this.tabEls.set(sh.id, t);
    }
    this.tripMark = el('div', 'sm-trip', this.mapEl) as HTMLDivElement;
    this.tripMark.appendChild(svgIcon('island', 20));
    const info = el('div', 'sm-info', this.frame);
    this.alertEl = el('div', 'sm-alert', info) as HTMLDivElement;
    this.infoTitle = el('div', 'sm-title', info) as HTMLDivElement;
    this.infoSub = el('div', 'sm-sub', info) as HTMLDivElement;
    this.infoLines = el('div', 'sm-text', info) as HTMLDivElement;
    this.infoWarn = el('div', 'sm-warn', info) as HTMLDivElement;
    el('div', 'sm-keys', info).textContent = 'A/D wählen · E ablegen · Q/Tab Blatt · Esc schließen';
    this.go = el('button', 'sm-go', info) as HTMLButtonElement;
    this.go.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (!this.go.classList.contains('off')) this.onGo(); });
    this.closeBtn = el('button', 'sm-close', this.frame) as HTMLButtonElement;
    this.closeBtn.textContent = '✕';
    this.closeBtn.setAttribute('aria-label', 'Karte schließen');
    this.closeBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.onClose(); });
    // Klicks/Tipps auf die Tafel nicht an das Spiel weiterreichen
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    parent.appendChild(this.root);
    window.addEventListener('resize', () => { if (this.isOpen) this.relayout(); });
  }

  open() {
    this.isOpen = true;
    this.root.classList.add('open');
    this.lastKey = ''; this.lastInfo = '';
    this.relayout();
  }

  close() {
    this.isOpen = false;
    this.root.classList.remove('open');
    this.setAlert('');
  }

  /** L1: dringender Hinweis (z. B. Hinterhalt-Vorwarnung) als Band oben im Infofeld; '' = aus */
  setAlert(text: string) {
    if (this.alertEl.textContent === text) return;
    this.alertEl.textContent = text;
    this.alertEl.classList.toggle('on', !!text);
  }
  get alert(): string { return this.alertEl.textContent ?? ''; }

  /** Größen nach 3.5: Desktop 80 % (max. 960 × 560), sonst randlos mit 8 px; Karte ≥ 380 × 300, Infofeld ≥ 210 px.
   *  Hochformat (Telefon hochkant): Karte oben über die volle Breite, Infofeld darunter (Beschriftungen kollidieren sonst). */
  relayout() {
    const M = TUNING.travel.map;
    const touch = document.body.classList.contains('touch-mode');
    const vw = window.innerWidth, vh = window.innerHeight;
    const wide = !touch && vw >= M.widthMax;
    const portrait = !wide && vh > vw;
    const fw = wide ? Math.min(M.widthMax, Math.round(vw * M.widthShare)) : vw - 2 * M.edgePx;
    const fh = wide ? Math.min(M.heightMax, vh - 2 * M.edgePx) : vh - 2 * M.edgePx;
    this.root.classList.toggle('wide', wide);
    this.root.classList.toggle('portrait', portrait);
    this.frame.style.width = wide ? `${fw}px` : '';
    this.frame.style.height = wide ? `${fh}px` : '';
    // nach dem Setzen messen (Sicherheitsabstände der Notch stecken im CSS)
    const fr = this.frame.getBoundingClientRect();
    const pad = M.gapPx;
    const infoEl = this.frame.querySelector('.sm-info') as HTMLElement;
    let mapW: number, mapH: number, infoW: number;
    if (portrait) {
      // Innenmaß ohne Rahmenlinie und Polster
      const cw = this.frame.clientWidth - 2 * pad, ch = this.frame.clientHeight - 2 * pad;
      mapW = Math.floor(cw);
      mapH = Math.floor(Math.max(0, Math.min(mapW * M.portraitAspect, ch - M.gapPx - M.portraitInfoMinPx)));
      infoW = mapW;
      infoEl.style.width = '';
      this.closeBtn.style.top = `${pad + mapH + M.gapPx}px`;
    } else {
      // Innenbreite ohne Rahmenlinie (vorher mit – das Infofeld ragte um die Rahmenstärke in den Rand)
      const inner = this.frame.clientWidth - 2 * pad - M.gapPx;
      infoW = Math.max(M.infoMinPx, Math.round(inner * (1 - M.mapShare)));
      mapW = Math.floor(inner - infoW);
      mapH = Math.floor(this.frame.clientHeight - 2 * pad);
      infoEl.style.width = `${infoW}px`;
      this.closeBtn.style.top = '';
    }
    this.mapEl.style.width = `${mapW}px`;
    this.mapEl.style.height = `${mapH}px`;
    const nodePx = touch ? M.nodePxTouch : M.nodePx;
    this.root.style.setProperty('--sm-node', `${nodePx}px`);
    this.root.style.setProperty('--sm-hit', `${M.nodeHitPx}px`);
    this.root.style.setProperty('--sm-go', `${M.confirmHeightPx}px`);
    this.root.style.setProperty('--sm-close', `${M.closePx}px`);
    this.svg.setAttribute('width', String(mapW)); this.svg.setAttribute('height', String(mapH));
    this.svg.setAttribute('viewBox', `0 0 ${mapW} ${mapH}`);
    let minGap = Infinity;
    // M7 3.2: nur die Punkte des angezeigten Blatts (Wegpunkte + Randknoten); pos = Lage je Wegpunkt auf diesem Blatt
    this.pos.clear();
    const vis = this.visibleSpots();
    for (const q of this.spots) {
      const on = vis.includes(q);
      q.btn.style.display = on ? '' : 'none';
      if (!on) continue;
      const x = M.padPx + (q.x / M.spanX) * (mapW - 2 * M.padPx), y = M.padPx + (q.y / M.spanY) * (mapH - 2 * M.padPx);
      this.pos.set(q.node, { x, y });
      q.btn.style.left = `${x}px`; q.btn.style.top = `${y}px`;
    }
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const p = this.pos.get(vis[i].node)!, q = this.pos.get(vis[j].node)!;
      minGap = Math.min(minGap, Math.hypot(p.x - q.x, p.y - q.y));
    }
    for (const [id, t] of this.tabEls) t.classList.toggle('on', id === this.sheet);
    this.root.style.setProperty('--sm-tab-w', `${M.tabPx}px`);
    this.root.style.setProperty('--sm-tab-h', `${M.tabH}px`);
    this.root.style.setProperty('--sm-tab-inset', `${M.tabInsetPx}px`);
    this.placeLabels(mapW, mapH, nodePx);
    this.layout = { frameW: fr.width, frameH: fr.height, mapW, mapH, infoW, minGap, nodeHit: M.nodeHitPx, goH: M.confirmHeightPx, closeW: M.closePx, closeH: M.closePx, portrait, sheet: this.sheet };
    this.lastKey = '';
  }

  /**
   * Beschriftungen ohne Überschneidung: unter dem Wegpunkt, sonst darüber (Relikt-Zähler wechselt dann nach unten); waagerecht in
   * die Kartenfläche geschoben. Gierig in Wegpunkt-Reihenfolge – bei fünf/sechs Wegpunkten genügt das.
   */
  private placeLabels(mapW: number, mapH: number, nodePx: number) {
    const M = TUNING.travel.map;
    const E = M.labelEdgePx, G = M.labelGapPx;
    type Box = { x: number; y: number; w: number; h: number };
    const hit = (a: Box, b: Box) => a.x < b.x + b.w + G && b.x < a.x + a.w + G && a.y < b.y + b.h + G && b.y < a.y + a.h + G;
    const vis = this.visibleSpots();
    const rivets: Box[] = vis.map((q) => { const p = this.pos.get(q.node)!; return { x: p.x - nodePx / 2, y: p.y - nodePx / 2, w: nodePx, h: nodePx }; });
    // M7: die Reiter sind Hindernisse für die Beschriftungen
    const mr = this.mapEl.getBoundingClientRect();
    const placed: Box[] = [...this.tabEls.values()].map((t) => { const r = t.getBoundingClientRect(); return { x: r.left - mr.left, y: r.top - mr.top, w: r.width, h: r.height }; });
    for (const q of vis) {
      const b = q.btn;
      const lab = b.querySelector('.sm-label') as HTMLElement;
      const p = this.pos.get(q.node)!;
      const w = lab.offsetWidth, h = lab.offsetHeight;
      const x = Math.max(E, Math.min(mapW - E - w, p.x - w / 2));
      const below: Box = { x, y: p.y + nodePx / 2 + 1, w, h };
      const above: Box = { x, y: p.y - nodePx / 2 - 1 - h, w, h };
      const free = (r: Box) => r.y >= E && r.y + r.h <= mapH - E && !placed.some((q) => hit(r, q)) && !rivets.some((q) => hit(r, q));
      const up = !free(below) && free(above);
      const r = up ? above : below;
      placed.push(r);
      b.classList.toggle('lab-up', up);
      lab.style.setProperty('--dx', `${Math.round((x - (p.x - w / 2)) * 10) / 10}px`);
    }
  }

  /**
   * M7 9 / M9 2.1: Ausblick zum Glutriff sichtbar und offen (Debug/Tests) – seit M9 der Randknoten I auf dem Sturmgürtel-Blatt ohne
   * Schloss (vorher eigener „Glutriff – folgt“-Stempel)
   */
  get teaserShown(): boolean {
    const q = this.spots.find((p) => p.edge && p.sheet === 'storm' && p.node === 'I');
    return !!q && this.isOpen && this.sheet === 'storm' && !q.btn.classList.contains('locked');
  }
  /** M9 2.2: Randknoten, der gerade pulsiert (Debug/Tests) */
  get pulsing(): NodeId | null { return this.pulseNode; }

  /** Karte zeichnen (nur bei Änderung) und Infofeld setzen. */
  update(model: MapModel, info: MapInfo | null) {
    const pn = model.pulse ?? null;
    if (pn !== this.pulseNode) {
      this.pulseNode = pn;
      for (const q of this.spots) q.btn.classList.toggle('pulse', q.edge && q.node === pn);
    }
    const key = JSON.stringify([model, this.selected, this.layout.mapW, this.layout.mapH]);
    if (key !== this.lastKey) { this.lastKey = key; this.draw(model); }
    const ik = info ? JSON.stringify(info) : '';
    if (ik !== this.lastInfo) {
      this.lastInfo = ik;
      this.infoTitle.textContent = info?.title ?? 'Himmelskarte';
      this.infoSub.textContent = info?.sub ?? '';
      this.infoSub.style.display = info?.sub ? '' : 'none';
      this.infoLines.replaceChildren(...(info?.lines ?? ['Wegpunkt wählen']).map((t) => { const d = document.createElement('div'); d.textContent = t; return d; }));
      this.infoWarn.textContent = info?.blocked || info?.warn || '';
      this.infoWarn.classList.toggle('blocked', !!info?.blocked);
      this.go.textContent = info?.button ?? 'Ablegen';
      this.go.style.display = info && info.button ? '' : 'none';
      this.go.classList.toggle('off', !info?.canGo);
    }
  }

  private draw(m: MapModel) {
    while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
    const mk = (tag: string, attrs: Record<string, string | number>) => {
      const e = document.createElementNS(SVGNS, tag);
      for (const k in attrs) e.setAttribute(k, String(attrs[k]));
      this.svg.appendChild(e);
      return e;
    };
    const W = this.layout.mapW, H = this.layout.mapH;
    const storm = this.sheet === 'storm', ember = this.sheet === 'ember';
    this.mapEl.classList.toggle('storm', storm);
    this.mapEl.classList.toggle('ember', ember);
    if (ember) {
      // M9 3.1: Blatt 3 eigen gezeichnet – Riff als Kette schwarzer Tintenflecken mit glutroten Rissen, Aufwinde als kleine, nach oben
      // offene Spiralen, die Esse als umgedrehte Glocke unten rechts; zum unteren Rand angesengt (Verlauf in CSS)
      const blots: [number, number, number][] = [[0.12, 0.62, 13], [0.3, 0.78, 10], [0.5, 0.62, 15], [0.66, 0.84, 11], [0.84, 0.7, 13], [0.4, 0.3, 9], [0.72, 0.42, 8]];
      for (const [fx, fy, r] of blots) {
        const x = W * fx, y = H * fy;
        mk('path', { class: 'sm-blot', d: `M${x - r} ${y} q ${r * 0.3} ${-r * 1.1} ${r} ${-r * 0.8} q ${r * 0.9} ${-r * 0.2} ${r} ${r * 0.6} q ${-r * 0.1} ${r * 0.9} ${-r * 0.9} ${r * 0.8} q ${-r * 0.9} ${0} ${-r * 1.1} ${-r * 0.6} z` });
        mk('path', { class: 'sm-crack', d: `M${x - r * 0.5} ${y + r * 0.1} l ${r * 0.35} ${-r * 0.3} l ${r * 0.2} ${r * 0.25} l ${r * 0.45} ${-r * 0.35}` });
      }
      for (const [fx, fy] of [[0.2, 0.42], [0.56, 0.46], [0.9, 0.5], [0.36, 0.56]]) {
        const x = W * fx, y = H * fy;
        mk('path', { class: 'sm-spiral', d: `M${x} ${y + 9} c -4 0 -6 -3 -4 -5 s 6 -1 5 2 s -3 2 -3 0 M${x} ${y + 4} v -11 m -3 3 l 3 -3 l 3 3` });
      }
      // Q8: links neben der Windrose (Mitte W − 34, Arme 26) statt anteilig – auf schmalen Karten (Pixel 7 hoch) lag sie darauf
      const bx = W - 34 - 26 - 30, by = H - 36;
      mk('path', { class: 'sm-bell', d: `M${bx - 12} ${by - 10} h 24 l -5 8 v 6 a 7 7 0 0 1 -14 0 v -6 z M${bx - 4} ${by + 10} h 8` });
    } else if (storm) {
      // M7 3.2: Blatt 2 eigen gezeichnet – Sturmbänder (graublaue Schraffur), Blitzfedern, das Auge als Spirale rechts der Mitte
      for (let i = 0; i < 6; i++) mk('path', { class: 'sm-hatch storm', d: `M${W * (0.04 + i * 0.16)} ${H * (0.9 - (i % 3) * 0.3)} l ${W * 0.12} ${-H * 0.12} m ${-W * 0.09} ${H * 0.05} l ${W * 0.12} ${-H * 0.12}` });
      for (const [fx, fy] of [[0.18, 0.7], [0.44, 0.18], [0.72, 0.72]]) mk('path', { class: 'sm-bolt', d: `M${W * fx} ${H * fy} l -5 9 h 5 l -4 9 l 10 -12 h -5 l 4 -6 z` });
      const ex = W * 0.86, ey = H * 0.4;
      mk('path', { class: 'sm-eye', d: `M${ex} ${ey} m 3 0 a 3 3 0 1 0 -6 0 a 7 7 0 1 0 14 0 a 12 12 0 1 0 -24 0 a 17 17 0 1 0 34 0` });
    } else
    // Wolkenbänke als Schraffur, Windrose mit Herz
    for (let i = 0; i < 5; i++) mk('path', { class: 'sm-hatch', d: `M${W * (0.08 + i * 0.2)} ${H * (0.82 - (i % 2) * 0.62)} q ${W * 0.05} -10 ${W * 0.1} 0 t ${W * 0.1} 0` });
    const rx = W - 34, ry = H - 34;
    mk('circle', { class: 'sm-rose', cx: rx, cy: ry, r: 20 });
    mk('path', { class: 'sm-rose', d: `M${rx} ${ry - 26}L${rx + 4} ${ry}L${rx} ${ry + 26}L${rx - 4} ${ry}Z M${rx - 26} ${ry}L${rx} ${ry - 4}L${rx + 26} ${ry}L${rx} ${ry + 4}Z` });
    mk('path', { class: 'sm-heart', d: `M${rx} ${ry + 4}l-4 -4a2.3 2.3 0 0 1 4 -3a2.3 2.3 0 0 1 4 3z` });
    for (const l of m.legs) {
      const p = this.pos.get(l.a), q = this.pos.get(l.b);
      if (!p || !q) continue;
      mk('line', { class: `sm-leg${l.done ? ' done' : ''}${l.open ? '' : ' closed'}`, x1: p.x, y1: p.y, x2: q.x, y2: q.y });
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      const g = mk('g', { class: `sm-region${l.ev ? ' ev' : ''}`, transform: `translate(${mx - 8} ${my - 8}) scale(0.66)` });
      const bg = document.createElementNS(SVGNS, 'circle');
      bg.setAttribute('cx', '12'); bg.setAttribute('cy', '12'); bg.setAttribute('r', '12');
      g.appendChild(bg);
      const path = document.createElementNS(SVGNS, 'path');
      path.setAttribute('d', ICONS[l.icon] ?? ICONS.calm);
      g.appendChild(path);
    }
    for (const t of this.tabEls.values()) {
      const id = t.dataset.sheet as SheetId;
      t.classList.toggle('on', id === this.sheet);
      t.classList.toggle('locked', !m.sheetsOpen[id]);
    }
    for (const sp of this.visibleSpots()) {
      const b = sp.btn, id = sp.node;
      const d = nodeDef(id);
      const here = !m.trip && m.node === id;
      // Randknoten: Pfeil zum Nachbarblatt, Schloss solange das Blatt des Wegpunkts gesperrt ist
      const edgeLocked = sp.edge && !m.sheetsOpen[d.sheet ?? 'cloud'];
      const icon = here ? 'anchor' : d.kind === 'locked' || edgeLocked ? 'lock' : sp.edge ? 'arrow' : d.kind === 'mission' ? 'mission' : 'rest';
      const rivet = b.querySelector('.sm-rivet')!;
      rivet.replaceChildren(svgIcon(icon, 14));
      b.classList.toggle('visited', m.visited.includes(id));
      b.classList.toggle('here', here);
      b.classList.toggle('reach', m.reachable.includes(id));
      b.classList.toggle('sel', this.selected === id);
      b.classList.toggle('won', !!m.won[id]);
      b.classList.toggle('locked', d.kind === 'locked' || edgeLocked);
      const n = m.relics[id] ?? 0;
      (b.querySelector('.sm-count') as HTMLElement).textContent = n > 0 ? (n === 1 ? '1 Relikt' : `${n} Relikte`) : '';
    }
    const tp = m.trip ? this.pos.get(m.trip.from) : undefined, tq = m.trip ? this.pos.get(m.trip.to) : undefined;
    if (m.trip && tp && tq) {
      const p = tp, q = tq;
      this.tripMark.style.display = '';
      this.tripMark.style.left = `${p.x + (q.x - p.x) * m.trip.frac}px`;
      this.tripMark.style.top = `${p.y + (q.y - p.y) * m.trip.frac}px`;
    } else this.tripMark.style.display = 'none';
  }

  /** Mittelpunkt eines Wegpunkts in Seitenkoordinaten (Tests: echter Tipp) */
  nodeCenter(id: NodeId): { x: number; y: number } | null {
    const b = this.visibleSpots().find((q) => q.node === id)?.btn;
    if (!b || !this.isOpen) return null;
    const r = b.querySelector('.sm-rivet')!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /** Rechtecke der Bedienelemente (Tests) */
  rects() {
    const r = (e: Element) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
    const nodes: Record<string, { x: number; y: number; w: number; h: number }> = {};
    const labels: Record<string, { x: number; y: number; w: number; h: number }> = {};
    for (const q of this.visibleSpots()) { nodes[q.node] = r(q.btn); labels[q.node] = r(q.btn.querySelector('.sm-label')!); }
    const tabs: Record<string, { x: number; y: number; w: number; h: number }> = {};
    for (const [id, t] of this.tabEls) tabs[id] = r(t);
    const edges = this.visibleSpots().filter((q) => q.edge).map((q) => q.node);
    // Q8: Zeichen der Karte (Windrose, Esse) für Bounding-Box-Tests
    const rose = this.svg.querySelector('path.sm-rose'), bell = this.svg.querySelector('.sm-bell');
    const deco = { rose: rose ? r(rose) : null, bell: bell ? r(bell) : null };
    return { frame: r(this.frame), map: r(this.mapEl), info: r(this.frame.querySelector('.sm-info')!), go: r(this.go), close: r(this.closeBtn), nodes, labels, tabs, edges, deco, sheet: this.sheet, vw: window.innerWidth, vh: window.innerHeight };
  }

  /** M7 3.2: Blatt wechseln (Lage neu, Zeichnung im nächsten update) */
  setSheet(id: SheetId) {
    if (this.sheet === id) return;
    this.sheet = id;
    if (this.isOpen) this.relayout();
  }

  /** Punkte des angezeigten Blatts */
  private visibleSpots(): MapSpot[] { return this.spots.filter((q) => q.sheet === this.sheet); }

  /** Wegpunkt auf dem angezeigten Blatt sichtbar (als Wegpunkt oder Randknoten)? */
  shows(id: NodeId): boolean { return this.spots.some((q) => q.sheet === this.sheet && q.node === id); }
  /** Randknoten auf dem angezeigten Blatt? */
  isEdge(id: NodeId): boolean { return this.spots.some((q) => q.sheet === this.sheet && q.node === id && q.edge); }
}
