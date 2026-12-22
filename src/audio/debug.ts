import { TUNING } from '../config/tuning';
import { Sfx } from './audio';
import { R, makeNoise } from './bake';
import { rng } from '../core/math';

/**
 * M6 17 (Stufe 3): Hörproben und Messung über die Debug-API.
 * renderSound: ein Rezept roh (ohne Busse) in einen OfflineAudioContext; renderMix: die ganze Mischung (Busse, Ducking, Limiter,
 * Musik, Wind) offline, update() in festen Schritten, script(t, o) löst Klänge/Zustände aus.
 */
export function renderRecipe(id: string, v = 0, rate = 1): Promise<AudioBuffer> {
  const rc = R[id], sr = TUNING.audio.bake.rate, c = new OfflineAudioContext(1, Math.ceil((rc.l / rate + 0.05) * sr), sr);
  // gebackene Rezepte mit dem Zufall der Bäckerei (Variante 0 = genau der gespielte Klang), live gespielte mit Math.random wie im Spiel
  const B = TUNING.audio.bake, r = rc.n > 0 ? rng(B.seed + id.length * 31 + id.charCodeAt(0)) : Math.random;
  rc.f({ c, o: c.destination, t: 0, z: makeNoise(c, B.seed), r, p: rate }, v);
  return c.startRendering();
}

export function renderMix(live: Sfx, seconds: number, dt: number, script?: (t: number, o: Sfx) => void): Promise<AudioBuffer> {
  const o = new Sfx(), sr = TUNING.audio.bake.rate;
  o.bank = live.bank; o.vol = { ...live.vol };
  const c = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
  o.build(c);
  // Review R15: Zeitpunkte auf Render-Quanten (128 Samples) runden, doppelte überspringen; Ablehnungen abfangen
  const q = 128 / sr;
  let lastQ = 0;
  for (let t = dt; t < seconds - 1e-6; t += dt) {
    const at = Math.round(t / q) * q;
    if (at <= lastQ || at >= seconds) continue;
    const step = at - lastQ;
    lastQ = at;
    c.suspend(at).then(() => { o.update(step); script?.(at, o); return c.resume(); }).catch(() => undefined);
  }
  o.update(0); script?.(0, o);
  return c.startRendering();
}

/** AudioBuffer → WAV (16 bit PCM) als Base64 */
export function wavBase64(b: AudioBuffer): string {
  const ch = b.numberOfChannels, n = b.length, bytes = n * ch * 2, d = new DataView(new ArrayBuffer(44 + bytes));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); d.setUint32(4, 36 + bytes, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, ch, true);
  d.setUint32(24, b.sampleRate, true); d.setUint32(28, b.sampleRate * ch * 2, true); d.setUint16(32, ch * 2, true); d.setUint16(34, 16, true);
  w(36, 'data'); d.setUint32(40, bytes, true);
  const data: Float32Array[] = [];
  for (let c = 0; c < ch; c++) data.push(b.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { d.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true); o += 2; }
  const u = new Uint8Array(d.buffer);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Debug-Einstieg: Rezept bzw. Mischung als WAV, dazu die Gleitkomma-Spitze (vor der 16-bit-Klemmung) */
export async function render(kind: 'sound' | 'mix', live: Sfx, a: string | number, b: number, c?: number | ((t: number, o: Sfx) => void)) {
  const buf = kind === 'sound' ? await renderRecipe(a as string, b, (c as number) ?? 1) : await renderMix(live, a as number, b, c as (t: number, o: Sfx) => void);
  let peak = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); }
  return { wav: wavBase64(buf), peak, rate: buf.sampleRate, channels: buf.numberOfChannels, seconds: buf.length / buf.sampleRate };
}
