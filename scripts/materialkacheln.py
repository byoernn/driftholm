#!/usr/bin/env python3
"""
M8 Runde 24 – Gemalte Materialkacheln für den Stil „neu“ vorbereiten (Build-Vorstufe, einmal je neuer Kachelfassung).

Quelle: die 1024er Master aus ki-bruecke (Auftrag 014, Branch auftrag/007-driftholm-materialkacheln, Commit 177cc0a, zweite
Lieferung dbdee10: gras-nah, laub, stein-einzel),
`bilder/driftholm/material/<name>.png`. Die Master liegen nicht im Repo (9,4 MB); ins Repo kommen nur die verkleinerten Dateien.

- Verkleinern kachelnd (die Kachel wird vor dem Filtern ringsum um 8 px fortgesetzt, damit die Ränder nahtlos bleiben):
  Gras, Fels und Gras-nah auf 512², Holz, Stein, Messing, Tuch, Laub und Einzelstein auf 256² (Lanczos, linear gerechnet, danach zurück nach sRGB).
- Format je Datei: WebP (Qualität 92) oder PNG, was kleiner ist, solange WebP keine sichtbaren Fehler hat (PSNR ≥ 38 dB gegen PNG).
- Ausgabe: src/art/material/<key>.<webp|png> und manifest.json (Dateien, Größen, Format, PSNR, Quell-Prüfsummen).

Aufruf: python3 scripts/materialkacheln.py /pfad/zu/ki-bruecke/bilder/driftholm/material
"""
import hashlib, io, json, math, os, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '../ki-bruecke/bilder/driftholm/material'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'art', 'material')
# Kachelname → (Schlüssel im Spiel, Kantenlänge)
TILES = {'gras': ('grass', 512), 'fels': ('rock', 512), 'holz': ('wood', 256), 'stein': ('stone', 256), 'messing': ('brass', 256), 'tuch': ('canvas', 256),
         # Runde 24c – zweite Lieferung (Commit dbdee10): Nahbereichs-Gras, Laub, Einzelstein
         'gras-nah': ('grassNear', 512), 'laub': ('leaves', 256), 'stein-einzel': ('block', 256)}
PAD = 8

def to_lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def to_srgb(a): return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.clip(a, 0, 1), 1 / 2.4) - 0.055)

def shrink(im: Image.Image, size: int) -> Image.Image:
    a = np.asarray(im.convert('RGB')).astype(np.float64) / 255
    lin = to_lin(a)
    n = a.shape[0]
    pad = PAD * n // size
    t = np.pad(lin, ((pad, pad), (pad, pad), (0, 0)), mode='wrap')
    chans = [Image.fromarray(t[..., c].astype(np.float32), 'F').resize((size + 2 * PAD, size + 2 * PAD), Image.LANCZOS) for c in range(3)]
    r = np.stack([np.asarray(c) for c in chans], -1)[PAD:PAD + size, PAD:PAD + size]
    return Image.fromarray((np.clip(to_srgb(np.clip(r, 0, 1)), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')

def psnr(a, b):
    d = np.asarray(a).astype(float) - np.asarray(b).astype(float)
    m = (d ** 2).mean()
    return 99.0 if m == 0 else 10 * math.log10(255 ** 2 / m)

os.makedirs(OUT, exist_ok=True)
man = {'quelle': 'ki-bruecke bilder/driftholm/material (Auftrag 014)', 'kacheln': {}}
for name, (key, size) in TILES.items():
    p = os.path.join(SRC, name + '.png')
    raw = open(p, 'rb').read()
    small = shrink(Image.open(io.BytesIO(raw)), size)
    png = io.BytesIO(); small.save(png, 'PNG', optimize=True)
    webp = io.BytesIO(); small.save(webp, 'WEBP', quality=92, method=6)
    q = psnr(small, Image.open(io.BytesIO(webp.getvalue())).convert('RGB'))
    use_webp = webp.tell() < png.tell() and q >= 38
    data, ext = (webp.getvalue(), 'webp') if use_webp else (png.getvalue(), 'png')
    for e in ('webp', 'png'):
        f = os.path.join(OUT, f'{key}.{e}')
        if os.path.exists(f): os.remove(f)
    open(os.path.join(OUT, f'{key}.{ext}'), 'wb').write(data)
    man['kacheln'][key] = {'datei': f'{key}.{ext}', 'quelle': name + '.png', 'sha256': hashlib.sha256(raw).hexdigest()[:16], 'px': size,
                           'bytes': len(data), 'png': png.tell(), 'webp': webp.tell(), 'psnr': round(q, 1),
                           # Runde 24c: mittlere Albedo linear (Bezug der Nahbereichs-Modulation, ART.painted.near.mean)
                           'mittelLinear': [round(float(v), 4) for v in to_lin(np.asarray(small).astype(np.float64) / 255).reshape(-1, 3).mean(0)]}
    print(key, size, ext, len(data), 'png', png.tell(), 'webp', webp.tell(), 'psnr', round(q, 1))
man['summe'] = sum(v['bytes'] for v in man['kacheln'].values())
json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
print('Summe', man['summe'])
