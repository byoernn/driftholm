/// <reference lib="webworker" />
import { bakeCloudAtlas } from './cloudBake';

/** M8 Runde 13: Wolken-Atlas außerhalb des Hauptthreads backen (Puffer übertragen) */
self.onmessage = () => {
  const t0 = performance.now();
  const data = bakeCloudAtlas();
  (self as unknown as Worker).postMessage({ data, ms: performance.now() - t0 }, [data.buffer]);
};
