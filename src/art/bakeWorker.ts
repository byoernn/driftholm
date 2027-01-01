/// <reference lib="webworker" />
import { bakeRaw, derivePainted, upscaleRaw, type RawTex, type TexKey } from './bakeCore';

/**
 * M8: backt Materialtexturen außerhalb des Hauptthreads und schickt die Puffer zurück (übertragen, nicht kopiert).
 * Runde 14: mit `preview` zuerst alle Texturen in einem Viertel der Kantenlänge (1/16 der Rechenzeit, auf volle Größe
 * hochgerechnet) – damit steht beim allerersten Start das erste Bild früher –, danach in voller Auflösung.
 * Runde 24: Werkstoffe mit `url` laden die gemalte Albedo (WebP/PNG, schon in Zielgröße) und leiten Normalen und ORM ab; schlägt
 * das Laden fehl, wird prozedural gebacken (Rückfall). Die gemalte Fassung geht gleich als Vorschau und als volle Auflösung raus.
 */
async function painted(key: TexKey, size: number, url: string): Promise<RawTex | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    if (bmp.width !== size || bmp.height !== size) { bmp.close(); return null; }
    const cv = new OffscreenCanvas(size, size), ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) { bmp.close(); return null; }
    ctx.drawImage(bmp, 0, 0); bmp.close();
    const px = new Uint8Array(ctx.getImageData(0, 0, size, size).data.buffer);
    return derivePainted(key, size, px);
  } catch { return null; }
}

const post = (r: RawTex, ms: number, stage: 'preview' | 'full') =>
  (self as unknown as Worker).postMessage({ ...r, ms, stage }, [r.alb.buffer, r.nrm.buffer, r.orm.buffer]);
const copy = (r: RawTex): RawTex => ({ key: r.key, size: r.size, alb: r.alb.slice(), nrm: r.nrm.slice(), orm: r.orm.slice() });

self.onmessage = async (e: MessageEvent<{ jobs: { key: TexKey; size: number; url?: string }[]; preview: number }>) => {
  const { jobs, preview } = e.data;
  const have = new Map<TexKey, { r: RawTex; ms: number }>();
  for (const job of jobs) {
    if (!job.url) continue;
    const t0 = performance.now();
    const r = await painted(job.key, job.size, job.url);
    if (r) have.set(job.key, { r, ms: performance.now() - t0 });
  }
  if (preview > 1) for (const job of jobs) {
    const t0 = performance.now();
    const p = have.get(job.key);
    if (p) { post(copy(p.r), p.ms, 'preview'); continue; }
    post(upscaleRaw(bakeRaw(job.key, Math.max(16, job.size / preview)), job.size), performance.now() - t0, 'preview');
  }
  for (const job of jobs) {
    const p = have.get(job.key);
    if (p) { post(p.r, p.ms, 'full'); continue; }
    const t0 = performance.now();
    post(bakeRaw(job.key, job.size), performance.now() - t0, 'full');
  }
};
