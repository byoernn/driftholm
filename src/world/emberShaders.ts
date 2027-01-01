import * as THREE from 'three/webgpu';
import { Fn, screenUV, abs, float, floor, fract, instancedBufferAttribute, length, max, min, modelWorldMatrix, select, vec2, vec4, varying, mix, mx_noise_float, normalView, positionView, positionWorld, cameraPosition, pow, sin, smoothstep, time, uniform, uv, vec3 } from 'three/tsl';
import { TUNING } from '../config/tuning';

/**
 * M9 Stufe 3 (Lead-Befunde zu den Stufe-2-Aufnahmen): Säulen als heiße Luft statt glatter Glaszylinder, Glutgrund mit Tiefe – für
 * beide Stile (Einfach und neu), nur Rechnung im Shader (kein Bild, keine Textur, kein zusätzlicher Draw-Call).
 */

/**
 * Säulen-Dunst: weicher Rand (Deckkraft fällt zur Silhouette auf 0 – keine harte Zylinderkante), aufsteigende Schlieren und
 * Flimmern (heiße Luft), oben ausfransend; nahe der Kamera ausgeblendet (Kamera in der Säule, Totale über der Schlotsäule).
 * Instanzfarbe = Helligkeit je Säule (Vorwarnung, Stoß, Klappe). detail 0 = Touch (ohne Flimmern).
 */
/** Runde 22: Figur, hinter der der Säulen-Dunst ausgedünnt wird (main setzt sie); null = aus */
export const hazeFocus: { obj: THREE.Object3D | null } = { obj: null };
const hzV = new THREE.Vector3();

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
  // Runde 22: hinter der Spielfigur ausdünnen (Bildschirm-Abstand, Seitenverhältnis berücksichtigt; Figur verdeckt → aus)
  const HC = TUNING.ember.view.hazeClear;
  const focus = uniform(new THREE.Vector3(-9, -9, 1)).onRenderUpdate(({ camera }: any, self: any) => {
    const v = self.value as THREE.Vector3;
    if (!hazeFocus.obj || !camera) return v.set(-9, -9, 1);
    hazeFocus.obj.getWorldPosition(hzV); hzV.y += 0.9; hzV.project(camera);
    if (hzV.z > 1) return v.set(-9, -9, 1);
    const asp = (camera as THREE.PerspectiveCamera).aspect ?? 1;
    return v.set((hzV.x + 1) / 2, (1 - hzV.y) / 2, asp);
  });
  const sd = vec2(screenUV.x.sub(focus.x).mul(focus.z), screenUV.y.sub(focus.y)).length();
  const clear = mix(float(HC[2]), float(1), smoothstep(float(HC[0]), float(HC[1]), sd));
  n.opacityNode = soft.mul(ends).mul(near).mul(wisps.mul(0.7).add(0.3)).mul(shimmer.mul(0.3).add(0.7)).mul(float(opacity)).mul(clear);
  n.name = 'ember:columnHaze';
  return n;
}

/** Zellrauschen (3 × 3 Nachbarn, im Shader ausgerollt): edge = F2 − F1 (0 an der Fuge), cid = Zellwert 0..1 */
function cells(p: any): { edge: any; cid: any } {
  const id = floor(p);
  let f1: any = float(9), f2: any = float(9), cid: any = float(0);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const c = id.add(vec2(i, j));
    // Zellwert: sin-Hash auf kleinen Zahlen (Zelle mod 97 – kein Genauigkeitsverlust weit vom Ursprung)
    const cm = c.sub(floor(c.div(97)).mul(97));
    const h1 = fract(sin(cm.x.mul(127.1).add(cm.y.mul(311.7))).mul(43758.5453)), h2 = fract(sin(cm.x.mul(269.5).add(cm.y.mul(183.3))).mul(43758.5453));
    const d = length(p.sub(c.add(vec2(h1, h2).mul(0.9).add(0.05))));
    f2 = min(max(f1, d), f2);
    cid = select(d.lessThan(f1), h1, cid);
    f1 = min(f1, d);
  }
  return { edge: f2.sub(f1), cid };
}

/**
 * Glutgrund als natürliche Lava-/Aschekruste (Befund Stufe 3: das Voronoi-Muster las wie gefliester Steinboden): Schollen in vielen
 * Größen aus den Null-Linien mehrskaligen, verzerrten Rauschens (keine Zellen, kein Kachelraster), entlang einer Fließrichtung
 * gestreckt und von Strömungsbändern gegliedert; zusammenhängende dunkle Kruste, nur in wenigen Bändern glühen unregelmäßige Adern.
 * Feines Muster blendet mit dem Abstand zu einer weichen Fläche aus (kein Moiré), darüber treiben Dunst und Rauch.
 * glow = Uniform 0..1 (Glutstufe). detail 0 = Touch (eine Rauschebene weniger, ohne feine Haarrisse).
 */
export function glutGroundMaterial(glow: { value: number } | null, detail: 0 | 1 = 1): {
  material: THREE.Material; glow: { value: number }; fog: { near: { value: number }; far: { value: number }; color: { value: THREE.Color } };
} {
  const G = TUNING.ember.view.ground;
  const g = ((glow as unknown) ?? uniform(0.5)) as ReturnType<typeof float>;
  // eigener Nebel (Werte je Bild aus scene.fog): gleiche Strecke, Farbe aber dunkler – der Grund liegt im Dunst, nicht im hellen Schleier
  const fogNear = uniform(150), fogFar = uniform(800), fogColor = uniform(new THREE.Color(0.4, 0.3, 0.28));
  const n = new THREE.MeshBasicNodeMaterial({ fog: false, vertexColors: true, transparent: true, depthWrite: false });
  const t = time;
  // Fließrichtung: Koordinaten drehen (x entlang der Strömung) und quer stauchen – Schollen und Bänder werden längs gezogen
  const fx = Math.cos(G.flowAngle), fz = Math.sin(G.flowAngle);
  const w = positionWorld.xz;
  const along = w.x.mul(fx).add(w.y.mul(fz)).sub(t.mul(G.flowSpeed)), across = w.y.mul(fx).sub(w.x.mul(fz));
  const q = vec2(along.mul(1 / G.stretch), across);
  // großräumige Verzerrung (Domain-Warp) – keine zwei Schollen gleich, Bänder mäandern
  const warp = mx_noise_float(q.mul(1 / G.warpScale));
  const qw = q.add(vec2(warp.mul(G.warp), warp.mul(G.warp * -0.6)));
  // Abstand zur Kamera: feines Muster aus, Grobes bleibt länger (keine Kachel-/Aliasing-Muster am Horizont)
  const r = length(w.sub(cameraPosition.xz));
  const fadeFine = smoothstep(float(G.fadeFine[1]), float(G.fadeFine[0]), r);
  const fadeBig = smoothstep(float(G.fadeBig[1]), float(G.fadeBig[0]), r);
  // Mittelskaliges Rauschen: verzerrt die Zellen (Schollen in vielen Größen), gliedert heiße Bänder, bricht Adern
  const nMid = mx_noise_float(qw.mul(1 / G.plateMid).add(vec2(17.3, 5.1)));
  // Schollen: verzerrte Zellen (Voronoi auf stark verbogenen Koordinaten) – große Platten; wo nMid hoch ist, zerfallen sie in kleine
  const big = cells(qw.add(vec2(nMid.mul(G.cellWarp), nMid.mul(-G.cellWarp * 0.7))).mul(1 / G.plateBig));
  const crackBig = smoothstep(float(G.crackWidth), float(0), big.edge).mul(fadeBig);
  let small: any = float(0), grain: any = float(0);
  const breakUp = smoothstep(float(0.05), float(0.45), nMid);
  if (detail) {
    const sm = cells(qw.add(vec2(nMid.mul(G.cellWarp * 0.5), 0)).mul(1 / G.plateSmall).add(vec2(41.7, 13.9)));
    small = smoothstep(float(G.crackWidth * 0.8), float(0), sm.edge).mul(fadeFine).mul(breakUp.mul(0.8).add(0.2));
    grain = sm.cid.sub(0.5);
  }
  // Strömungsbänder: quer zur Fließrichtung wenige heiße Streifen, vom Warp verbogen und mit Lücken – nur dort glühen Adern
  const band = sin(across.mul(6.2832 / G.bandSpacing).add(warp.mul(3.2))).mul(0.5).add(0.5);
  const hotMask = smoothstep(float(G.hotBand[0]), float(G.hotBand[1]), band.add(nMid.mul(0.45)).add(warp.mul(0.25)));
  // Krustenton je Scholle (Zellwert), zum Rand dunkler (Kissen), großräumig wolkig; kleine Bruchstücke eigener Ton
  const pillow = smoothstep(float(0), float(G.crackWidth * 5), big.edge);
  const tone = big.cid.mul(0.35).add(pillow.mul(0.35)).add(0.55).add(grain.mul(0.25).mul(fadeFine)).add(warp.mul(0.12));
  const crust = vec3(...G.crust).mul(tone);
  const dark = crust.mul(float(1).sub(crackBig.mul(0.65)).sub(small.mul(0.4)));
  // Glutadern nur in heißen Bändern und nur an einem Teil der Zellränder (Zellwert) – unregelmäßig, nie als ganzes Netz
  const gl = g.mul(0.75).add(0.25);
  const hot = hotMask.mul(smoothstep(float(0.35), float(0.6), fract(big.cid.mul(5.31))));
  const veinCore = smoothstep(float(G.crackWidth * 0.45), float(0), big.edge).mul(fadeBig).mul(hot);
  const veinHalo = pow(smoothstep(float(G.crackWidth * 6), float(0), big.edge), float(2)).mul(hot).mul(0.8).add(small.mul(hot).mul(0.3));
  const lit = dark.add(vec3(...G.halo).mul(veinHalo.mul(gl))).add(vec3(...G.vein).mul(veinCore.mul(gl)));
  // ferne weiche Fläche: Mittelwert aus Kruste und gedämpftem Glimmen (statt Muster)
  const flat = vec3(...G.crust).mul(0.85).add(vec3(...G.halo).mul(hotMask.mul(gl).mul(0.08)));
  const near = mix(flat, lit, fadeBig);
  // Dunst und Rauch: treibende, großflächige Schwaden (in der Nähe dünn, zur Ferne dichter)
  const smokeN = mx_noise_float(vec2(w.x.mul(1 / G.smokeScale).add(t.mul(0.012)), w.y.mul(1 / G.smokeScale).sub(t.mul(0.008)))).mul(0.5).add(0.5);
  const smokeK = smoothstep(float(0.35), float(0.85), smokeN).mul(mix(float(G.smoke[0]), float(G.smoke[1]), smoothstep(float(G.fadeFine[0]), float(G.fadeBig[1]), r)));
  const fogK = smoothstep(fogNear, fogFar, length(positionView));
  n.colorNode = mix(mix(near, vec3(...G.smokeColor), smokeK), (fogColor as any).mul(G.fogDark), fogK);
  n.name = 'ember:glutGround';
  return { material: n, glow: g as unknown as { value: number }, fog: { near: fogNear, far: fogFar, color: fogColor as unknown as { value: THREE.Color } } };
}

/**
 * M9 Q5: Glut-Funken und Ascheflocken (statt additiver Oktaeder, die nah an der Kamera zu großen beigen Rauten wurden). Je Flocke ein
 * zur Kamera gedrehtes Viereck mit weichem, rundem Rand (ein Draw-Call wie bisher, beide Stile, kein Bild/keine Textur):
 * - Lage und Weltgröße aus der Instanzmatrix (Spalte 3, Länge von Spalte 0), Hitze und Deckkraft je Instanz (Attribut `ember`),
 * - Größe in Bildschirmpixeln begrenzt (minPx … maxPx; pxWorld = Weltmaß je Pixel und Meter Abstand, vom Spiel je Bild gesetzt),
 * - nahe der Kamera ausgeblendet (near[0] unsichtbar … near[1] voll),
 * - Farbe: glühender Kern (heiß, hell) → Glut → dunkle Asche beim Abkühlen; Asche mit etwas härterem Rand, Glut weich.
 */
export function flakeMaterial(heat: THREE.InstancedBufferAttribute, touch: boolean): { material: THREE.Material; pxWorld: { value: number } } {
  const F = TUNING.ember.view.flake;
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const colCache = new WeakMap<object, any[]>();
  const col = (b: any, k: number) => {
    const im = b.object.instanceMatrix as THREE.InstancedBufferAttribute;
    let c = colCache.get(im);
    if (!c) { c = [0, 12].map((o) => instancedBufferAttribute(new THREE.InterleavedBufferAttribute(im as any, 4, o) as any)); colCache.set(im, c); }
    return c[k];
  };
  const hv = instancedBufferAttribute(heat as any) as any;
  const pxWorld = uniform(0.002);
  m.positionNode = Fn((_: unknown, b: any) => col(b, 1).xyz)();
  const dist: any = varying(Fn((_: unknown, b: any) => modelWorldMatrix.mul(vec4(col(b, 1).xyz, 1)).xyz.sub(cameraPosition).length())());
  const maxPx = touch ? F.maxPxTouch : F.maxPx;
  m.scaleNode = Fn((_: unknown, b: any) => { const px = (dist as any).mul(pxWorld); const s = min(max(col(b, 0).xyz.length(), px.mul(F.minPx)), px.mul(maxPx)); return vec2(s, s); })();
  const h: any = varying(hv.x), a: any = varying(hv.y);
  const r: any = length(uv().sub(0.5)).mul(2);
  // Glut weich (Lichthof), Asche etwas härter (Flocke)
  const hot: any = smoothstep(float(F.ashBelow), float(F.glowAbove), h);
  const shape = mix(smoothstep(float(1), float(0.45), r), pow(max(float(1).sub(r), 0), float(1.6)), hot);
  const glow: any = mix(vec3(...F.ember), vec3(...F.core), h.mul(h).mul(h)).mul(float(1).add(h.mul(F.coreGain)));
  // heller Kern in der Mitte der Glut
  const center: any = smoothstep(float(0.5), float(0), r).mul(hot).mul(h);
  m.colorNode = mix(vec3(...F.ash), glow, hot).add(vec3(...F.core).mul(center).mul(F.coreGain));
  m.opacityNode = shape.mul(a).mul(smoothstep(float(F.near[0]), float(F.near[1]), dist as any)).mul(mix(float(F.ashAlpha), float(1), hot));
  m.name = 'ember:flakes';
  return { material: m, pxWorld: pxWorld as unknown as { value: number } };
}
