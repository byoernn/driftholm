/// <reference lib="webworker" />
import { bakeRaw, upscaleRaw, type TexKey } from './bakeCore';

/**
 * M8: backt Materialtexturen außerhalb des Hauptthreads und schickt die Puffer zurück (übertragen, nicht kopiert).
 * Runde 14: mit `preview` zuerst alle Texturen in einem Viertel der Kantenlänge (1/16 der Rechenzeit, auf volle Größe
 * hochgerechnet) – damit steht beim allerersten Start das erste Bild früher –, danach in voller Auflösung.
 */
self.onmessage = (e: MessageEvent<{ jobs: { key: TexKey; size: number }[]; preview: number }>) => {
  const { jobs, preview } = e.data;
  if (preview > 1) for (const job of jobs) {
    const t0 = performance.now();
    const r = upscaleRaw(bakeRaw(job.key, Math.max(16, job.size / preview)), job.size);
    (self as unknown as Worker).postMessage({ ...r, ms: performance.now() - t0, stage: 'preview' }, [r.alb.buffer, r.nrm.buffer, r.orm.buffer]);
  }
  for (const job of jobs) {
    const t0 = performance.now();
    const r = bakeRaw(job.key, job.size);
    (self as unknown as Worker).postMessage({ ...r, ms: performance.now() - t0, stage: 'full' }, [r.alb.buffer, r.nrm.buffer, r.orm.buffer]);
  }
};
