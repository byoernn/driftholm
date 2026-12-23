/// <reference lib="webworker" />
import { bakeRaw, type TexKey } from './bakeCore';

/** M8: backt Materialtexturen außerhalb des Hauptthreads und schickt die Puffer zurück (übertragen, nicht kopiert). */
self.onmessage = (e: MessageEvent<{ key: TexKey; size: number }[]>) => {
  for (const job of e.data) {
    const t0 = performance.now();
    const r = bakeRaw(job.key, job.size);
    (self as unknown as Worker).postMessage({ ...r, ms: performance.now() - t0 }, [r.alb.buffer, r.nrm.buffer, r.orm.buffer]);
  }
};
