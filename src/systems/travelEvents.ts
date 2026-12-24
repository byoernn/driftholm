import { TUNING, type KniffId, type SheetId } from '../config/tuning';
import { DEG } from '../core/math';
import { KNIFF_IDS, kniffCost, kniffLevels, kniffName } from './progress';
import { BUILDING_NAMES, parseRelicKey, VARIANT_NAMES, type RelicKey } from './types';
import { mulberry32 } from './voyage';

/**
 * M5 6–8: Inhalte der Reise-Ereignisse aus dem Ereignis-Seed (Wrack-Teile, Händler-Angebot, Hinterhalt-Richtung) und die
 * Zeilen der Tausch-Tafel. DOM-frei, vom Spiel und von den Tests gemeinsam genutzt.
 */

export const relicLabel = (key: string): string => {
  const k = parseRelicKey(key);
  return k ? `${VARIANT_NAMES[k.variant]}-${BUILDING_NAMES[k.type]}` : key;
};

/** Teil eines Wracks: Deck-Kiste (Lage polar um die Wrackmitte) bzw. Treibgut (Lage relativ zur Heimatinselmitte) */
export interface WreckPart {
  id: string;
  kind: 'deck' | 'drift';
  /** Relikt-Schlüssel oder `kniff:<id>` (Kniff-Rolle) */
  key: string;
  /** deck: Winkel (rad) und Abstand (m) um die Wrackmitte; drift: Welt-x/z (m) relativ zur Heimatinsel, y relativ zur Inselkante */
  a: number; r: number;
  x: number; y: number; z: number;
}

/** Zwei verschiedene Einträge aus einem Pool (bei Pool-Größe 1: derselbe). */
function pickDistinct(pool: readonly string[], n: number, rnd: () => number): string[] {
  const left = [...pool];
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    if (left.length === 0) left.push(...pool);
    out.push(left.splice(Math.floor(rnd() * left.length) % left.length, 1)[0]);
  }
  return out;
}

/** Winkelabstand (Grad, 0..180) */
export const angleGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/**
 * Wrack-Inhalt (6.2): deckCount Kisten mit verschiedenen Glut-Relikten aus deckPool; driftCount Treibgut im erlaubten Raum
 * (Abstand driftDist zur Heimatinselmitte, Höhe driftHeight relativ zur Inselkante, ± driftSectorDeg um den Ankerplatz,
 * ≥ driftMinGap m voneinander, nicht ± padClearDeg um den Gleitersteg). Erstes Wrack: Treibgut 0 = Kniff-Rolle.
 */
export function wreckParts(seed: number, first: boolean): WreckPart[] {
  const W = TUNING.travel.wreck;
  const rnd = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const parts: WreckPart[] = [];
  const deckKeys = pickDistinct(W.deckPool, W.deckCount, rnd);
  for (let i = 0; i < W.deckCount; i++) {
    const a = (i / W.deckCount) * Math.PI * 2 + (rnd() - 0.5) * 0.8;
    parts.push({ id: `deck${i}`, kind: 'deck', key: deckKeys[i], a, r: W.deckR, x: 0, y: 0, z: 0 });
  }
  const driftKeys = first
    ? [`kniff:${W.firstWreckKniff}`, ...pickDistinct(W.driftPool, Math.max(0, W.driftCount - 1), rnd)]
    : pickDistinct(W.driftPool, W.driftCount, rnd);
  const dock = TUNING.travel.dock.angleDeg, pad = TUNING.glider.padAngleDeg;
  const placed: { x: number; z: number }[] = [];
  for (let i = 0; i < W.driftCount; i++) {
    let x = 0, y = 0, z = 0;
    for (let tries = 0; tries < 64; tries++) {
      const deg = dock + (rnd() * 2 - 1) * W.driftSectorDeg;
      const d = W.driftDist[0] + (W.driftDist[1] - W.driftDist[0]) * rnd();
      y = W.driftHeight[0] + (W.driftHeight[1] - W.driftHeight[0]) * rnd();
      x = Math.cos(deg * DEG) * d; z = Math.sin(deg * DEG) * d;
      if (angleGap(deg, pad) <= W.padClearDeg) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < W.driftMinGap)) continue;
      break;
    }
    placed.push({ x, z });
    parts.push({ id: `drift${i}`, kind: 'drift', key: driftKeys[i], a: Math.atan2(z, x), r: Math.hypot(x, z), x, y, z });
  }
  return parts;
}

/** Händler-Angebot (7.2): Kauf-Relikt aus buyPool per Ereignis-Seed */
export function traderOffer(seed: number, storm: boolean | SheetId = false): RelicKey {
  // M7 6.3: im Sturmgürtel eigener Pool (mit Glut-Blitzfänger); Wolkenmeer bitgleich. M9 5.3: Glutriff eigener Pool – Arten, die es
  // in dieser Stufe noch nicht gibt (Schwingenhalle), fallen heraus
  const T = TUNING.travel.trader;
  const P = storm === 'ember' ? T.buyPoolEmber.filter((k) => !!parseRelicKey(k)) : storm === true || storm === 'storm' ? T.buyPoolStorm : T.buyPool;
  const rnd = mulberry32((seed ^ 0x85ebca6b) >>> 0);
  return P[Math.floor(rnd() * P.length) % P.length] as RelicKey;
}

/** Lage der Insel beim Hinterhalt (Etappe 3, Leitentscheidung V4/V5): Sockel, Kurs, Fahrt-Fortschritt */
export interface AmbushContext {
  sockets: readonly { x: number; z: number; state: string; type: string | null; variant: string | null; hp: number }[];
  /** Kurs des Teilstücks (Grad, wie tripHeading) – Heck = Kurs + 180° */
  headingDeg: number;
  /** schon befahrene Teilstücke (Streckenfortschritt der Reise) */
  legsDone: number;
}

/**
 * Abwehr-Gewicht einer Richtung (Grad): fertige Türme und Pylone, gewichtet mit cos des Winkelabstands (nur die zugewandte
 * Hälfte zählt). Glut zählt mehr (`weakSide.glutMul`).
 */
export function sideDefense(ctx: AmbushContext, deg: number): number {
  const W = TUNING.travel.ambush.weakSide;
  let s = 0;
  for (const k of ctx.sockets) {
    if (k.state !== 'ready' || k.hp <= 0 || !k.type) continue;
    const w = (W.weights as Record<string, number>)[k.type] ?? 0;
    if (w <= 0) continue;
    const c = Math.cos((deg - Math.atan2(k.z, k.x) / (Math.PI / 180)) * (Math.PI / 180));
    if (c > 0) s += w * c * (k.variant === 'glut' ? W.glutMul : 1);
  }
  return s;
}

/**
 * Hinterhalt (8.1): Anflugrichtung, Belohnungs-Relikt und Härte. Ohne Kontext (alte Aufrufe/Tests): Drehung per Seed.
 * Mit Kontext (Etappe 3): Die Hauptgruppe kommt aus der am schwächsten verteidigten Richtung (`dirOffsets`); bei Gleichstand
 * (± `weakSide.tie`) aus der Richtung, die dem Heck am nächsten liegt. Härte `hpMul + hpPerLeg · min(hpLegs, legsDone)`.
 */
export function ambushSetup(seed: number, ctx?: AmbushContext): { dirOffset: number; reward: string; hpMul: number } {
  const A = TUNING.travel.ambush;
  const rnd = mulberry32((seed ^ 0xc2b2ae35) >>> 0);
  let dirOffset = A.dirOffsets[Math.floor(rnd() * A.dirOffsets.length) % A.dirOffsets.length];
  const reward = A.rewardPool[Math.floor(rnd() * A.rewardPool.length) % A.rewardPool.length];
  if (!ctx) return { dirOffset, reward, hpMul: A.hpMul };
  const stern = ctx.headingDeg + 180;
  let best = Infinity, bestStern = -Infinity;
  for (const d of A.dirOffsets) {
    const s = sideDefense(ctx, d + A.weakSide.mainDir);
    const st = Math.cos((d + A.weakSide.mainDir - stern) * (Math.PI / 180));
    if (s < best - A.weakSide.tie || (s <= best + A.weakSide.tie && st > bestStern)) {
      if (s < best - A.weakSide.tie) best = s; else best = Math.min(best, s);
      bestStern = st; dirOffset = d;
    }
  }
  const hpMul = A.hpMul + A.hpPerLeg * Math.min(A.hpLegs, Math.max(0, ctx.legsDone));
  return { dirOffset, reward, hpMul };
}

/**
 * M5 QA F2: Toast der Plünderung – nennt genau, was weg ist; nie „0 E“. „Die Räuber plündern 32 E und 1 Kristall-Windrad“,
 * „… plündern 56 E und drehen ab“, „… plündern 1 Glut-Pylon und drehen ab“, „Die Räuber finden nichts und drehen ab“.
 */
export function plunderText(energy: number, relic: string | null): string {
  const e = Math.round(energy);
  const r = relic ? `1 ${relicLabel(relic)}` : '';
  if (e >= 1 && r) return `Die Räuber plündern ${e} E und ${r}`;
  if (e >= 1) return `Die Räuber plündern ${e} E und drehen ab`;
  if (r) return `Die Räuber plündern ${r} und drehen ab`;
  return 'Die Räuber finden nichts und drehen ab';
}

/** QA F8: Auszahlung eines Verkaufs – höchstens der Preis, höchstens der freie Platz im Speicher (ganze E, nie negativ) */
export function sellPay(price: number, stored: number, capacity: number): number {
  return Math.max(0, Math.min(price, Math.floor(capacity - stored + 1e-9)));
}

/** Verkaufspreis einer Relikt-Art (Kristall/Glut); station: fester Händler mit Glut-Ankauf (M9 5.3) */
export function sellPrice(key: string, station = false, ember = station): number {
  const k = parseRelicKey(key), T = TUNING.travel.trader;
  // M9 5.3 / Korrekturrunde 4c (QA L8): im Glutriff kauft der Händler Blitzfänger beider Varianten zu sellExtraPrice an
  if (ember && T.sellExtra.includes(key)) return T.sellExtraPrice;
  return k?.variant === 'glut' ? (station ? T.station.sellGlut : T.sellGlut) : T.sellCrystal;
}

/** Billigster Kniff mit ausbaubarer Stufe (learned > done) – Fertigteil (7.2); null = keiner */
export function cheapestPart(learned: Record<KniffId, number>, done: Record<KniffId, number>): KniffId | null {
  let best: KniffId | null = null, bestC = Infinity;
  for (const id of KNIFF_IDS) {
    if (learned[id] <= done[id]) continue;
    const c = kniffCost(id, done[id] + 1);
    if (c < bestC) { bestC = c; best = id; }
  }
  return best;
}

export type TraderRowKind = 'sell' | 'buy' | 'part' | 'scroll' | 'give' | 'back' | 'continue' | 'close' | 'more';
export interface TraderRow { kind: TraderRowKind; key?: string; label: string; sub: string; enabled: boolean; reason: string }

/** Zustand für die Tausch-Tafel */
export interface TraderCtx {
  stored: number; capacity: number;
  /** Bestand je Relikt-Art in Gürtel + Truhe (Reihenfolge: Gürtel, dann Truhe) */
  relics: readonly { key: string; n: number }[];
  canStore: (key: string) => boolean;
  sold: number; bought: boolean; part: boolean;
  buyKey: string;
  learned: Record<KniffId, number>; done: Record<KniffId, number>;
  /** Tafel im zweiten Schritt „… geben“ (Fertigteil bzw. Kniff-Rolle) */
  giving: 'part' | 'scroll' | null;
  page: number;
  /** QA F10: Grund, warum „Leb wohl“ (Weiterfahren) gerade nicht geht ('' / fehlt = darf) */
  leaveBlock?: string;
  /** M9 5.3: fester Händler (Glut-Ankauf, eigene Verkaufsgrenze, kein „Leb wohl“) */
  station?: boolean;
  /** Korrekturrunde 4c: Händler im Glutriff (Blitzfänger-Ankauf zu sellExtraPrice) */
  ember?: boolean;
}

/**
 * Zeilen der Tausch-Tafel (7.2): Verkaufen je Relikt-Art, Kaufen (1 Angebot), Fertigteil bzw. ersatzweise Kniff-Rolle, Weiterfahren,
 * Schließen; höchstens maxRows sichtbar, sonst „Weitere (n) …“. Im zweiten Schritt (giving): je Relikt-Art „… geben“ und Zurück.
 */
export function traderRows(c: TraderCtx): TraderRow[] {
  const T = TUNING.travel.trader;
  const rows: TraderRow[] = [];
  const part = cheapestPart(c.learned, c.done);
  if (c.giving) {
    const what = c.giving === 'part' && part ? `Fertigteil ${kniffName(part)}` : `Kniff-Rolle ${kniffName('sail')}`;
    for (const r of c.relics) rows.push({ kind: 'give', key: r.key, label: `${relicLabel(r.key)} (${r.n})`, sub: `geben für ${what}`, enabled: true, reason: '' });
    rows.push({ kind: 'back', label: 'Zurück', sub: '', enabled: true, reason: '' });
    return paged(rows, c.page, T.maxRows);
  }
  const sellMax = c.station ? T.station.sellMax : T.sellMax;
  for (const r of c.relics) {
    const price = sellPrice(r.key, c.station, c.ember ?? c.station), pay = sellPay(price, c.stored, c.capacity);
    // QA F8: verkauft, solange Platz ist – ausgezahlt wird bis zur Speichergrenze; ohne Platz grau „Speicher voll“
    const reason = c.sold >= sellMax ? `Höchstens ${sellMax} je Besuch` : pay <= 0 ? 'Speicher voll' : '';
    const sub = pay > 0 && pay < price ? `verkaufen → +${pay} E (Speicher fast voll)` : `verkaufen → +${price} E`;
    rows.push({ kind: 'sell', key: r.key, label: `${relicLabel(r.key)} (${r.n})`, sub, enabled: !reason, reason });
  }
  {
    const reason = c.bought ? 'Schon gekauft' : !c.canStore(c.buyKey) ? 'Kein Platz' : c.stored < T.buyGlut - 1e-9 ? 'Zu wenig Energie' : '';
    rows.push({ kind: 'buy', key: c.buyKey, label: relicLabel(c.buyKey), sub: `kaufen ← ${T.buyGlut} E`, enabled: !reason, reason });
  }
  const anyRelic = c.relics.length > 0;
  if (part) {
    const lvl = c.done[part] + 1;
    const reason = c.part ? 'Schon getauscht' : !anyRelic ? 'Kein Relikt' : '';
    rows.push({ kind: 'part', label: `Fertigteil: ${kniffName(part)} ${lvl}/${kniffLevels(part)}`, sub: `sofort fertig ← ${T.partPrice} Relikt`, enabled: !reason, reason });
  } else if (c.learned.sail <= 0) {
    const reason = c.part ? 'Schon getauscht' : !anyRelic ? 'Kein Relikt' : '';
    rows.push({ kind: 'scroll', label: `Kniff-Rolle: ${kniffName('sail')}`, sub: `← ${T.partPrice} Relikt`, enabled: !reason, reason });
  }
  // QA F10: „Leb wohl“ grau mit Grund, solange nicht weitergefahren werden kann (z. B. Figur auf dem Floß) – wie die Wrack-Zeile
  if (!c.station) rows.push({ kind: 'continue', label: 'Leb wohl', sub: 'weiterfahren', enabled: !c.leaveBlock, reason: c.leaveBlock ?? '' });
  rows.push({ kind: 'close', label: 'Schließen', sub: c.station ? 'Der Krämer bleibt am Glimmhang' : 'Händler bleibt', enabled: true, reason: '' });
  return paged(rows, c.page, T.maxRows);
}

/** Blättern: feste Zeilen am Ende (Weiterfahren/Schließen bzw. Zurück) bleiben, davor höchstens maxRows − Rest − 1 und „Weitere“ */
function paged(rows: TraderRow[], page: number, maxRows: number): TraderRow[] {
  if (rows.length <= maxRows) return rows;
  const tailKinds: TraderRowKind[] = ['continue', 'close', 'back'];
  const tail = rows.filter((r) => tailKinds.includes(r.kind));
  const body = rows.filter((r) => !tailKinds.includes(r.kind));
  const per = Math.max(1, maxRows - tail.length - 1);
  const pages = Math.ceil(body.length / per);
  const pg = ((page % pages) + pages) % pages;
  const shown = body.slice(pg * per, pg * per + per);
  return [...shown, { kind: 'more', label: `Weitere (${body.length - shown.length}) …`, sub: '', enabled: true, reason: '' }, ...tail];
}

/** Weltlage eines Wrack-Teils (Laufzeit) */
export interface PartPos { x: number; y: number; z: number }

/**
 * M5 6.2: Laufzeit-Zustand eines angelegten Wracks – Lagen der Teile, Fanghaken (am Haken, Rückkehr nach Zerstörung). Die Listen
 * `taken`/`hooked` gehören dem Ereignis der Fahrt (gespeichert); diese Klasse hält nur Abgeleitetes. DOM-frei.
 */
export class WreckState {
  parts: WreckPart[] = [];
  /** aktuelle Weltlage je Teil (Deck: auf dem Wrack; Treibgut: am Platz, am Haken am Gleiter, auf dem Rückweg) */
  pos: PartPos[] = [];
  /** Platz (Ruhelage) je Teil */
  home: PartPos[] = [];
  /** Rückweg nach Zerstörung des Gleiters: verbleibende Zeit (s, < 0 = keiner) und Startpunkt */
  back: { t: number; x: number; y: number; z: number }[] = [];
  taken: string[] = [];
  hooked: string[] = [];
  /** Kiste war voll (Gürtel+Truhe) – erst nach Verlassen des Radius erneut versuchen */
  blocked: boolean[] = [];
  seed = -1;

  /** Teile aus dem Ereignis übernehmen (taken/hooked: Listen des Ereignisses, werden direkt geändert). */
  setup(seed: number, first: boolean, taken: string[], hooked: string[]) {
    this.seed = seed;
    this.parts = wreckParts(seed, first);
    this.pos = this.parts.map(() => ({ x: 0, y: 0, z: 0 }));
    this.home = this.parts.map(() => ({ x: 0, y: 0, z: 0 }));
    this.back = this.parts.map(() => ({ t: -1, x: 0, y: 0, z: 0 }));
    this.blocked = this.parts.map(() => false);
    this.taken = taken;
    this.hooked = hooked;
  }

  clear() { this.parts = []; this.pos = []; this.home = []; this.back = []; this.blocked = []; this.seed = -1; this.taken = []; this.hooked = []; }

  get active() { return this.parts.length > 0; }
  /** Index eines Teils (Schleife ohne Rückruf – läuft im festen Schritt) */
  index(id: string) { for (let i = 0; i < this.parts.length; i++) if (this.parts[i].id === id) return i; return -1; }
  /** Teil noch draußen (nicht geborgen, nicht am Haken) */
  open(i: number) { const id = this.parts[i].id; return !this.taken.includes(id) && !this.hooked.includes(id); }
  /**
   * Anzahl noch nicht geborgener Teile (draußen oder am Haken). Review R3: Teile am Haken zählen mit – „Weiterfahren“ fragt nach,
   * solange der Gleiter noch Treibgut trägt.
   */
  outside(): number { let n = 0; for (let i = 0; i < this.parts.length; i++) if (!this.taken.includes(this.parts[i].id)) n++; return n; }

  /** Ruhelagen setzen (Deck: Wrackmitte + Boden; Treibgut: relativ zur Heimatinsel, Höhe über der Inselkante edgeY) */
  place(wx: number, wy: number, wz: number, groundLocal: (lx: number, lz: number) => number, edgeY: number, lift: number) {
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i], h = this.home[i];
      if (p.kind === 'deck') {
        const lx = Math.cos(p.a) * p.r, lz = Math.sin(p.a) * p.r;
        h.x = wx + lx; h.z = wz + lz; h.y = wy + groundLocal(lx, lz) + lift;
      } else { h.x = p.x; h.y = edgeY + p.y; h.z = p.z; }
      if (this.back[i].t < 0 && !this.hooked.includes(p.id)) { this.pos[i].x = h.x; this.pos[i].y = h.y; this.pos[i].z = h.z; }
    }
  }

  /**
   * Fanghaken (6.2): fliegender Gleiter (Mitte gx/gy/gz) näher als snag.radius an einem Treibgut am Platz → am Haken
   * (höchstens snag.max). Gibt die ID des neu gefangenen Teils zurück oder null.
   */
  snag(gx: number, gy: number, gz: number): string | null {
    const S = TUNING.glider.snag;
    if (this.hooked.length >= S.max) return null;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (p.kind !== 'drift' || !this.open(i) || this.back[i].t >= 0) continue;
      const q = this.pos[i];
      if (Math.hypot(q.x - gx, q.y - gy, q.z - gz) < S.radius) { this.hooked.push(p.id); return p.id; }
    }
    return null;
  }

  /** Am Haken hängende Teile mitführen (Seil unter dem Gleiter) */
  carry(gx: number, gy: number, gz: number) {
    for (let k = 0; k < this.hooked.length; k++) {
      const i = this.index(this.hooked[k]);
      if (i < 0) continue;
      const q = this.pos[i];
      const S = TUNING.glider.snag;
      q.x = gx; q.y = gy - S.ropeDrop - k * S.ropeGap; q.z = gz;
    }
  }

  /** Landung am Steg: Teile vom Haken abliefern (Rückgabe: IDs; Aufrufer verteilt Inhalte und setzt taken) */
  deliver(): string[] {
    const out = [...this.hooked];
    this.hooked.length = 0;
    for (const id of out) if (!this.taken.includes(id)) this.taken.push(id);
    return out;
  }

  /** Gleiter zerstört: Teile am Haken segeln in snag.returnTime s an ihren Platz zurück */
  release() {
    for (const id of this.hooked) {
      const i = this.index(id);
      if (i < 0) continue;
      const q = this.pos[i];
      this.back[i] = { t: TUNING.glider.snag.returnTime, x: q.x, y: q.y, z: q.z };
    }
    this.hooked.length = 0;
  }

  /** Rückwege fortschreiben (fester Schritt) */
  step(h: number) {
    const T = TUNING.glider.snag.returnTime;
    for (let i = 0; i < this.back.length; i++) {
      const b = this.back[i];
      if (b.t < 0) continue;
      b.t -= h;
      const hm = this.home[i], q = this.pos[i];
      if (b.t <= 1e-9) { b.t = -1; q.x = hm.x; q.y = hm.y; q.z = hm.z; continue; }
      const u = 1 - b.t / T, e = u * u * (3 - 2 * u);
      q.x = b.x + (hm.x - b.x) * e; q.y = b.y + (hm.y - b.y) * e + Math.sin(u * Math.PI) * TUNING.glider.snag.returnArc; q.z = b.z + (hm.z - b.z) * e;
    }
  }

  /** Teil auf dem Rückweg? */
  returning(i: number) { return this.back[i]?.t >= 0; }
}

// ---------- M7 6: Sturmgut ----------

/** Bündel eines Sturmguts: Inhalt, Lage entlang der Fahrt (s ab Teilstück-Beginn, m), seitlich (m, + = links), Höhe zur Inselkante */
export interface CargoPart { id: string; key: string; s: number; lat: number; y: number }

/**
 * Bündel eines Sturmguts (6.2) aus dem Ereignis-Seed: Lage s = at · Länge + spawnAhead + i · spacing (rückt nach vorn, wenn das letzte
 * sonst näher als endMargin am Ziel läge, nie näher als minAhead beim Erscheinen), seitlich lateral abwechselnd, Höhe height. Erstes
 * Sturmgut des Spielstands: firstKey + 2 aus pool, sonst 3 aus pool – jedes Bündel eine andere Art.
 */
export function cargoParts(seed: number, first: boolean, at: number, length: number): CargoPart[] {
  const C = TUNING.travel.cargo;
  const rnd = mulberry32((seed ^ 0x27d4eb2f) >>> 0);
  const keys = first ? [C.firstKey, ...pickDistinct(C.pool.filter((k) => k !== C.firstKey), C.count - 1, rnd)] : pickDistinct(C.pool, C.count, rnd);
  const start = at * length;
  let s0 = start + C.spawnAhead;
  const last = length - C.endMargin - (C.count - 1) * C.spacing;
  if (s0 > last) s0 = Math.max(start + C.minAhead, last);
  const side = rnd() < 0.5 ? 1 : -1;
  const out: CargoPart[] = [];
  for (let i = 0; i < C.count; i++) {
    const lat = (C.lateral[0] + (C.lateral[1] - C.lateral[0]) * rnd()) * (i % 2 === 0 ? side : -side);
    const y = C.height[0] + (C.height[1] - C.height[0]) * rnd();
    out.push({ id: `c${i}`, key: keys[i % keys.length], s: s0 + i * C.spacing, lat, y });
  }
  return out;
}

/**
 * Sturmgut-Zustand (6.2): Bündel ruhen in der Welt (die Insel fährt vorbei), Böen versetzen sie weich quer. Fanghaken wie beim Wrack
 * (6.2 M5), Abliefern bei der Landung. Listen taken/hooked/gone gehören dem Ereignis (werden direkt geändert). Keine Allokation je
 * Schritt.
 */
export class CargoState {
  parts: CargoPart[] = [];
  pos: PartPos[] = [];
  /** Rückweg nach Zerstörung des Gleiters (s, < 0 = keiner) */
  back: { t: number; x: number; y: number; z: number }[] = [];
  taken: string[] = [];
  hooked: string[] = [];
  gone: string[] = [];
  seed = -1;
  /** weicher Böen-Versatz (m, Welt) */
  shiftX = 0; shiftZ = 0;

  setup(seed: number, parts: CargoPart[], taken: string[], hooked: string[], gone: string[]) {
    this.seed = seed;
    this.parts = parts;
    this.pos = parts.map(() => ({ x: 0, y: 0, z: 0 }));
    this.back = parts.map(() => ({ t: -1, x: 0, y: 0, z: 0 }));
    this.taken = taken; this.hooked = hooked; this.gone = gone;
    this.shiftX = 0; this.shiftZ = 0;
  }
  clear() { this.parts = []; this.pos = []; this.back = []; this.taken = []; this.hooked = []; this.gone = []; this.seed = -1; }
  get active() { return this.parts.length > 0; }
  index(id: string) { for (let i = 0; i < this.parts.length; i++) if (this.parts[i].id === id) return i; return -1; }
  /** Bündel treibt noch (nicht geborgen, nicht am Haken, nicht verweht) */
  open(i: number) { const id = this.parts[i].id; return !this.taken.includes(id) && !this.hooked.includes(id) && !this.gone.includes(id); }
  /** noch treibende Bündel */
  drifting(): number { let n = 0; for (let i = 0; i < this.parts.length; i++) if (this.open(i)) n++; return n; }

  /**
   * Lage fortschreiben (fester Schritt): dist = gefahrene Strecke, headingDeg = Kurs, edgeY = Inselkante; Böe (ux/uz, env 0..1)
   * versetzt weich um bis zu gustShift m. Bündel weiter als despawnBehind hinter der Insel verwehen (ID in `gone`, Rückgabe: Anzahl).
   */
  step(h: number, dist: number, headingDeg: number, edgeY: number, gust: { ux: number; uz: number; env: number }, bob = 0): number {
    const C = TUNING.travel.cargo, S = TUNING.glider.snag;
    const k = 1 - Math.exp(-h / C.gustShiftTime);
    this.shiftX += (gust.ux * gust.env * C.gustShift - this.shiftX) * k;
    this.shiftZ += (gust.uz * gust.env * C.gustShift - this.shiftZ) * k;
    const a = headingDeg * DEG, fx = Math.cos(a), fz = Math.sin(a);
    let lost = 0;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      const rel = p.s - dist;
      const hx = fx * rel - fz * p.lat + this.shiftX, hz = fz * rel + fx * p.lat + this.shiftZ;
      const hy = edgeY + p.y + Math.sin(bob + i * 2.1) * C.bobAmp;
      const b = this.back[i], q = this.pos[i];
      if (b.t >= 0) {
        b.t -= h;
        if (b.t <= 1e-9) b.t = -1;
        else {
          const u = 1 - b.t / S.returnTime, e = u * u * (3 - 2 * u);
          q.x = b.x + (hx - b.x) * e; q.y = b.y + (hy - b.y) * e + Math.sin(u * Math.PI) * S.returnArc; q.z = b.z + (hz - b.z) * e;
          continue;
        }
      }
      if (this.hooked.includes(p.id)) continue;
      q.x = hx; q.y = hy; q.z = hz;
      if (rel < -C.despawnBehind && this.open(i)) { this.gone.push(p.id); lost++; }
    }
    return lost;
  }

  /** Fanghaken: fliegender Gleiter näher als snag.radius an einem treibenden Bündel → am Haken (höchstens snag.max) */
  snag(gx: number, gy: number, gz: number): string | null {
    const S = TUNING.glider.snag;
    if (this.hooked.length >= S.max) return null;
    for (let i = 0; i < this.parts.length; i++) {
      if (!this.open(i) || this.back[i].t >= 0) continue;
      const q = this.pos[i];
      if (Math.hypot(q.x - gx, q.y - gy, q.z - gz) < S.radius) { this.hooked.push(this.parts[i].id); return this.parts[i].id; }
    }
    return null;
  }

  /** Bündel am Haken mitführen; offset: Anzahl der Wrack-Teile, die schon am Seil hängen */
  carry(gx: number, gy: number, gz: number, offset = 0) {
    const S = TUNING.glider.snag;
    for (let k = 0; k < this.hooked.length; k++) {
      const i = this.index(this.hooked[k]);
      if (i < 0) continue;
      const q = this.pos[i];
      q.x = gx; q.y = gy - S.ropeDrop - (k + offset) * S.ropeGap; q.z = gz;
    }
  }

  deliver(): string[] {
    const out = [...this.hooked];
    this.hooked.length = 0;
    for (const id of out) if (!this.taken.includes(id)) this.taken.push(id);
    return out;
  }

  /** Gleiter zerstört: Bündel segeln zurück an ihren Platz in der Welt */
  release() {
    for (const id of this.hooked) {
      const i = this.index(id);
      if (i < 0) continue;
      const q = this.pos[i], b = this.back[i];
      b.t = TUNING.glider.snag.returnTime; b.x = q.x; b.y = q.y; b.z = q.z;
    }
    this.hooked.length = 0;
  }
  returning(i: number) { return this.back[i]?.t >= 0; }
}

/**
 * M9 5.1 Steigfund: ein Bündel unter einem Ascheschirm in einer Riffsäule neben der Fahrstrecke. Die Säule liegt weltfest `ahead` m
 * voraus (Strecke s ab Fahrtbeginn) und `lateral` m seitlich; das Bündel steigt von `start` mit `rise` m/s und ist bei `top` weg.
 * Inhalt: items Relikte verschiedener Arten aus pool (Arten, die es in dieser Stufe noch nicht gibt, fallen heraus); der erste
 * Steigfund enthält firstKey, falls `firstKeyDue` (I1 noch nicht gefunden).
 */
export interface UpdraftPart { id: string; keys: string[]; s: number; lat: number }
export function updraftPart(seed: number, first: boolean, startDist: number, firstKeyDue: boolean): UpdraftPart {
  const U = TUNING.travel.updraft;
  const rnd = mulberry32((seed ^ 0x165667b1) >>> 0);
  const pool = U.pool.filter((k) => !!parseRelicKey(k));
  const keys = first && firstKeyDue ? [U.firstKey, ...pickDistinct(pool.filter((k) => k !== U.firstKey), U.items - 1, rnd)] : pickDistinct(pool, U.items, rnd);
  const side = rnd() < 0.5 ? 1 : -1;
  const lat = side * (U.lateral[0] + (U.lateral[1] - U.lateral[0]) * rnd());
  return { id: 'u0', keys, s: startDist + U.ahead, lat };
}

/** Höhe des Bündels nach t s Steigen (relativ zum Herzstein-Fuß) und ob es oben angekommen ist */
export const updraftHeight = (t: number) => TUNING.travel.updraft.start + TUNING.travel.updraft.rise * t;
export const updraftTopTime = () => (TUNING.travel.updraft.top - TUNING.travel.updraft.start) / TUNING.travel.updraft.rise;

/**
 * Steigfund-Zustand: Lage der Säule (weltfest, die Insel fährt vorbei), Höhe des Bündels aus der Steigzeit (Ereignis-Zeit ev.t).
 * Fanghaken wie Sturmgut (Radius glider.snag.radius), Abliefern bei der Landung. Listen taken/hooked/gone gehören dem Ereignis.
 */
export class UpdraftState {
  part: UpdraftPart | null = null;
  /** Lage der Säulenmitte und des Bündels (Welt, m) */
  readonly col = { x: 0, z: 0 };
  readonly pos = { x: 0, y: 0, z: 0 };
  /** Rückweg nach Zerstörung des Gleiters (s, < 0 = keiner) */
  readonly back = { t: -1, x: 0, y: 0, z: 0 };
  taken: string[] = [];
  hooked: string[] = [];
  gone: string[] = [];
  seed = -1;

  setup(seed: number, part: UpdraftPart, taken: string[], hooked: string[], gone: string[]) {
    this.seed = seed; this.part = part;
    this.taken = taken; this.hooked = hooked; this.gone = gone;
    this.back.t = -1;
  }
  clear() { this.part = null; this.taken = []; this.hooked = []; this.gone = []; this.seed = -1; this.back.t = -1; }
  get active() { return this.part !== null; }
  /** Bündel steigt noch (nicht geborgen, nicht am Haken, nicht weg) */
  get open() { const id = 'u0'; return !!this.part && !this.taken.includes(id) && !this.hooked.includes(id) && !this.gone.includes(id); }
  /** Säule wirkt (solange das Ereignis läuft) */
  get columnOn() { return !!this.part; }

  /**
   * Lage fortschreiben: dist = gefahrene Strecke, headingDeg = Kurs, t = Steigzeit. Oben angekommen ⇒ weg (Rückgabe true in diesem
   * Schritt). Keine Allokation.
   */
  step(h: number, dist: number, headingDeg: number, t: number, bob = 0): boolean {
    const p = this.part;
    if (!p) return false;
    const a = headingDeg * DEG, fx = Math.cos(a), fz = Math.sin(a);
    const rel = p.s - dist;
    this.col.x = fx * rel - fz * p.lat; this.col.z = fz * rel + fx * p.lat;
    const hy = updraftHeight(t) + Math.sin(bob) * TUNING.travel.updraft.bobAmp;
    const b = this.back, q = this.pos;
    if (b.t >= 0) {
      b.t -= h;
      if (b.t <= 1e-9) b.t = -1;
      else {
        const S = TUNING.glider.snag, u = 1 - b.t / S.returnTime, e = u * u * (3 - 2 * u);
        q.x = b.x + (this.col.x - b.x) * e; q.y = b.y + (hy - b.y) * e + Math.sin(u * Math.PI) * S.returnArc; q.z = b.z + (this.col.z - b.z) * e;
        return false;
      }
    }
    if (this.hooked.includes(p.id)) return false;
    q.x = this.col.x; q.y = hy; q.z = this.col.z;
    if (this.open && t >= updraftTopTime() - 1e-9) { this.gone.push(p.id); return true; }
    return false;
  }

  /** Fanghaken: fliegender Gleiter näher als snag.radius am steigenden Bündel → am Haken */
  snag(gx: number, gy: number, gz: number, hookedElsewhere: number): boolean {
    const S = TUNING.glider.snag;
    if (!this.open || this.back.t >= 0 || hookedElsewhere >= S.max) return false;
    const q = this.pos;
    if (Math.hypot(q.x - gx, q.y - gy, q.z - gz) < S.radius) { this.hooked.push(this.part!.id); return true; }
    return false;
  }

  /** Bündel am Haken mitführen; offset: Anzahl anderer Teile am Seil */
  carry(gx: number, gy: number, gz: number, offset = 0) {
    if (!this.part || !this.hooked.includes(this.part.id)) return;
    const S = TUNING.glider.snag;
    this.pos.x = gx; this.pos.y = gy - S.ropeDrop - offset * S.ropeGap; this.pos.z = gz;
  }

  /** Abliefern (Landung): Relikt-Schlüssel des Bündels, sonst [] */
  deliver(): string[] {
    if (!this.part || !this.hooked.includes(this.part.id)) return [];
    this.hooked.length = 0;
    if (!this.taken.includes(this.part.id)) this.taken.push(this.part.id);
    return [...this.part.keys];
  }

  /** Gleiter zerstört: Bündel segelt zurück in seine Säule */
  release() {
    if (!this.part || !this.hooked.includes(this.part.id)) return;
    this.hooked.length = 0;
    const b = this.back, q = this.pos;
    b.t = TUNING.glider.snag.returnTime; b.x = q.x; b.y = q.y; b.z = q.z;
  }
}
