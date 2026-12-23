import * as THREE from 'three/webgpu';
import { abs, float, floor, fract, length, max, min, select, vec2, mix, normalView, positionView, positionWorld, cameraPosition, pow, sin, smoothstep, time, uniform, uv, vec3 } from 'three/tsl';

/**
 * M9 Stufe 3 (Lead-Befunde zu den Stufe-2-Aufnahmen): Säulen als heiße Luft statt glatter Glaszylinder, Glutgrund mit Tiefe – für
 * beide Stile (Einfach und neu), nur Rechnung im Shader (kein Bild, keine Textur, kein zusätzlicher Draw-Call).
 */

/**
 * Säulen-Dunst: weicher Rand (Deckkraft fällt zur Silhouette auf 0 – keine harte Zylinderkante), aufsteigende Schlieren und
 * Flimmern (heiße Luft), oben ausfransend; nahe der Kamera ausgeblendet (Kamera in der Säule, Totale über der Schlotsäule).
 * Instanzfarbe = Helligkeit je Säule (Vorwarnung, Stoß, Klappe). detail 0 = Touch (ohne Flimmern).
 */
export function columnHazeMaterial(opacity: number, detail: 0 | 1 = 1): THREE.Material {
  const n = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const u = uv(), t = time;
  const TAU = 6.2832;
  // weicher Rand: Blick senkrecht auf den Mantel = voll, streifend (Silhouette) = 0
  const ndv = abs(normalView.dot(positionView.normalize()));
  const soft = pow(ndv, float(1.4));
  // Schlieren: zwei verzerrte Sinusfelder, steigen mit der Zeit
  const n1 = sin(u.x.mul(TAU * 4).add(sin(u.y.mul(11).sub(t.mul(1.7)).add(u.x.mul(TAU * 2))).mul(1.8)).sub(t.mul(0.3)));
  const n2 = sin(u.x.mul(TAU * 7).sub(u.y.mul(23)).add(t.mul(2.3)).add(sin(u.y.mul(5).add(t)).mul(2.0)));
  const wisps = smoothstep(float(-0.3), float(1), n1.mul(0.6).add(n2.mul(0.4)));
  // Flimmern (Heat-Haze): feine, schnell steigende Bänder
  const shimmer = detail ? sin(u.y.mul(140).sub(t.mul(9)).add(u.x.mul(TAU * 6))).mul(0.5).add(0.5) : float(0.5);
  // oben ausfransend: Oberkante wandert je Umfangswinkel
  const top = float(0.6).add(sin(u.x.mul(TAU * 5).add(t.mul(0.6))).mul(0.09)).add(n2.mul(0.05));
  const ends = smoothstep(float(0), float(0.35), u.y).mul(smoothstep(top.add(0.16), top.sub(0.12), u.y));
  // nahe der Kamera aus (10 m) bis voll (70 m)
  const near = smoothstep(float(10), float(70), length(positionView));
  n.colorNode = mix(vec3(1.0, 0.42, 0.16), vec3(1.0, 0.78, 0.5), wisps);
  n.opacityNode = soft.mul(ends).mul(near).mul(wisps.mul(0.7).add(0.3)).mul(shimmer.mul(0.3).add(0.7)).mul(float(opacity));
  n.name = 'ember:columnHaze';
  return n;
}

/**
 * Glutgrund mit Tiefe: dunkle Ascheschollen (Schattierung je Scholle, heller Aschesaum), glimmende Spalten mit breitem, weichem
 * Lichthof (Bloom-artig) und hellem Kern, in der Ferne treibende Rauchschwaden. glow = Uniform 0..1 (Glutstufe).
 */
export function glutGroundMaterial(glow: { value: number } | null): { material: THREE.Material; glow: { value: number } } {
  const g = ((glow as unknown) ?? uniform(0.5)) as ReturnType<typeof float>;
  const n = new THREE.MeshBasicNodeMaterial({ fog: true, vertexColors: true, transparent: true, depthWrite: false });
  const t = time;
  // Ascheschollen: Voronoi-Zellen (3 × 3 Nachbarn, im Shader ausgerollt) – F1/F2 ergeben die Spalten zwischen den Schollen
  const p0 = positionWorld.xz.mul(0.022);
  const p = p0.add(vec2(sin(p0.y.mul(1.7)), sin(p0.x.mul(1.5))).mul(0.18));
  const id = floor(p);
  let f1: any = float(9), f2: any = float(9), cid: any = float(0);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const c = id.add(vec2(i, j));
    // Zellwert: klassischer sin-Hash auf kleinen Zahlen (Zelle mod 97 – kein Genauigkeitsverlust weit vom Ursprung)
    const cm = c.sub(floor(c.div(97)).mul(97));
    const h1 = fract(sin(cm.x.mul(127.1).add(cm.y.mul(311.7))).mul(43758.5453)), h2 = fract(sin(cm.x.mul(269.5).add(cm.y.mul(183.3))).mul(43758.5453));
    const d = length(p.sub(c.add(vec2(h1, h2).mul(0.8).add(0.1))));
    f2 = min(max(f1, d), f2);
    cid = select(d.lessThan(f1), h1.add(h2.mul(0.37)), cid);
    f1 = min(f1, d);
  }
  const edge = f2.sub(f1);
  // je Scholle: Helligkeit, Neigung (Licht von einer Seite), ob ihre Ränder glimmen (etwa die Hälfte; langsam wechselnd)
  const shade = fract(cid.mul(7.13)).mul(0.5).add(0.55).add(f1.mul(-0.25));
  const hot = smoothstep(float(0.2), float(0.55), fract(cid.mul(3.7)).add(sin(t.mul(0.15).add(cid.mul(20))).mul(0.15)));
  const core = smoothstep(float(0.07), float(0.0), edge).mul(hot);
  const halo = pow(smoothstep(float(0.4), float(0), edge), float(2)).mul(hot).mul(0.75);
  const crust = smoothstep(float(0.14), float(0.05), edge).mul(0.35).mul(float(1).sub(hot));
  // feine Haarrisse auf den Schollen
  const hair = smoothstep(float(0.03), float(0), abs(sin(p0.x.mul(9.1).add(sin(p0.y.mul(7.3)).mul(1.3))).mul(sin(p0.y.mul(8.7).add(sin(p0.x.mul(6.1)).mul(1.2)))))).mul(0.3);
  const ash = vec3(0.13, 0.08, 0.072).mul(shade).add(vec3(0.17, 0.12, 0.1).mul(crust)).mul(float(1).sub(smoothstep(float(0.04), float(0), edge).mul(float(1).sub(hot)).mul(0.7)));
  const gl = g.mul(0.7).add(0.3);
  const lit = ash.add(vec3(0.85, 0.26, 0.06).mul(halo.add(hair.mul(hot)).mul(gl))).add(vec3(1.0, 0.66, 0.3).mul(core.mul(gl)));
  // Rauchschwaden in der Ferne (treiben langsam)
  const r = length(positionWorld.xz.sub(cameraPosition.xz));
  const far = smoothstep(float(450), float(1800), r);
  const smoke = sin(p0.x.mul(0.6).add(t.mul(0.03)).add(sin(p0.y.mul(0.9).sub(t.mul(0.02))).mul(2))).mul(0.5).add(0.5);
  n.colorNode = mix(lit, vec3(0.34, 0.24, 0.22), far.mul(smoke.mul(0.55).add(0.25)));
  n.name = 'ember:glutGround';
  return { material: n, glow: g as unknown as { value: number } };
}
