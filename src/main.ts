import * as THREE from 'three/webgpu';
import { createNavigation } from 'truegames-core/navigation';
import RAPIER from '@dimforge/rapier3d-compat';
import { TUNING, type CarrierPart, type ForgePart, type EnergyCircle, type MissionId, type LegId, type NodeId, type SheetId, type WaveReward } from './config/tuning';
import { isTouchDevice, TOUCH_CODES, type TouchContext } from './input/touch';
import { BELT_ACTIONS, Input, requestPointerLockSafe, type Action } from './input/input';
import { FOOT_QUERY_GROUPS, ROCK_GROUPS } from './core/physicsGroups';
import { ISLAND_RIM_Y, createIsland, decorateIsland, type IslandData } from './world/island';
import { createSky } from './world/sky';
import { Player } from './player/player';
import type { Turret } from './turret/turret';
import { dirFromAngles } from './turret/turretLogic';
import { newAutoRuns, newAutoShot, stepAutoTurret, stepMannedTurret, type AutoTurretCtx, type AutoTurretRun } from './turret/autoTurret';
import { hailPivot, newHailRuns, newHailShot, stepHail, type HailRun } from './turret/hailTower';
import { CameraRig, portraitFov } from './camera/cameraRig';
import { angleDelta, DEG, Rng } from './core/math';
import { Sig } from './core/sig';
import { Targets } from './world/targets';
import { HeartView } from './world/heartView';
import { ClampView } from './world/clampView';
import { CombatView, type BurstKind } from './world/combatView';
import { LanternFarBeam, LanternView } from './world/lanternView';
import { StormView } from './world/stormView';
import { CarrierView } from './world/carrierView';
import { FlashLimiter, newStrikeTarget } from './systems/storm';
import { createLaunchPad } from './world/launchPad';
import { GliderView } from './world/gliderView';
import { GliderSim, forwardOf, type CastHit, type GliderInput } from './systems/glider';
import { CombatSim, type CombatEvent } from './systems/combat';
import { CARRIER_WAVE, FORGE_WAVE, isForgeMission, finalEnergyForecast, gateGrowth, gateNextGrowth, gateSize, isCarrierMission, isCoreMission, isLanternMission, isMissionId, isPassageMission, isVentMission, Mission, missionCalm, missionName, missionWaves, nextMission, type MissionEvent } from './systems/mission';
import type { CarrierEvent } from './systems/carrier';
import type { ForgeEvent } from './systems/forge';
import { ForgeView } from './world/forgeView';
import { kniffLevels } from './systems/progress';
import { isKniffId, KNIFF_IDS, kniffCost, kniffName, kniffTime } from './systems/progress';
import { crackStage, heartPercent, mss } from './systems/heart';
import { CIRCLE_NAMES, Hud, newWorldLabel, type DriveHud, type EdgeMarker, type EnemyBar, type HudState, type PrioHud, type WorldLabel } from './ui/hud';
import { Sfx } from './audio/audio';
import { render as renderAudio } from './audio/debug';
import { BaseSim, CIRCLES, type SimEvent, type SpawnPoint } from './systems/base';
import { BaseView } from './world/baseView';
import { RelicsView } from './world/relicsView';
import { CrownFade } from './world/crownFade';
import { KniffFindsView } from './world/kniffFinds';
import { AnchorPlace, PassageScenery, TravelStreaks, type StreakStorm, apparentWindDeg, clampDir, tripHeading } from './world/voyageView';
import { EventView } from './world/eventView';
import { ambushSetup, plunderText, relicLabel, sellPay, sellPrice, traderOffer, traderRows, cheapestPart, WreckState, CargoState, cargoParts, UpdraftState, updraftPart, updraftTopTime, type TraderRow } from './systems/travelEvents';
import { EmberView, basaltMaterial, needleGeometry } from './world/emberView';
import { CORE_NODE, coreSpots, needleSpots } from './systems/ember';
import { CoreView } from './world/coreView';
import { SealView } from './world/sealView';
import { isSealMission, SEAL_IDS, sealsClosed, sealSpot, type SealId } from './systems/seals';
import { carriesCore, soarerPhase } from './systems/soarer';
import { clampPhase } from './systems/clamp';
import { SkyMap, type MapInfo, type MapModel } from './ui/skyMap';
import { SettingsMenu, TABS, type TabId } from './ui/settingsMenu';
import { TEXT } from './ui/texts';
import { SettingsStore, artDefaultStyle, peekArtStyle, resolvePreset, type SettingsEnv } from './systems/settings';
import { Haptics, ShakeLimiter, type HapticEvent } from './systems/feedback';
import { KeyLabels } from './ui/keyLabels';
import { padFamilyFromId, setKeyboardLayout, setKeyboardLocale } from './input/glyphs';
import { BIND_GROUPS, bindGroupsFor, mapSheetStep, type Device } from './input/bindings';
import { AutoScaler, FrameCap } from './systems/graphics';
import { artHooks } from './art/hooks';
import { applyMood, heartPos, installGrade, moodFigure } from './art/mood';
import { hazeFocus } from './world/emberShaders';
import { TimeControl, fixedSteps, type TimeStep } from './systems/time';
import {
  BuildViewState, clockwiseOrder, cursorPick, fitView, fitViewPx, initialSelection, markReason, marksSignature, nearestPoint,
  projectView, socketMarks, stepSelection, viewCameraPosition, type Mark, type P2, type PxRect, type V3,
} from './systems/buildView';
import {
  BuildingMenuState, heartMenuHeader, heartMenuRows, menuHeader, menuRows, rateText, workbenchHeader, workbenchRows, type HeartMenuInput, type MenuRow,
} from './systems/buildingMenu';
import { InteractHold, interactKind } from './systems/interact';
import { edgeGap, neighborPlacement, onHomeIsland, pushOut, socketReach } from './systems/geometry';
import { diagStored, loadDiag, type DiagBootInfo, type DiagRuntime } from './diag/gate';
import { applyCheckpointHeartFloor, applySave, freshVoyageSeed, loadFrom, saveTo, snapshot } from './systems/save';
import { WindowGuard } from './systems/windowGuard';
import { DRIVE_STAGES, EVENT_KINDS, departBlock, legBetween, legOpen, legSheet, legUnlocked, missionSheet, newTripEvent, nodeDef, nodeName, nodeSheet, NODE_IDS, sheetUnlocked, voyagePlan as computePlan, voyageRegion } from './systems/voyage';
import {
  allowedOnSocket, BUILDING_NAMES, BUILDING_TYPES, VARIANTS, buildingStats, ventFullOutput, fmt, isBuildingType, isVariant, parseRelicKey, relicKey,
  VARIANT_NAMES, rodMaxCharges, rodRadius, type BuildingType, type Variant,
} from './systems/types';

type Mode = 'foot' | 'turret' | 'glider';
const ZERO = { x: 0, y: 0 };
/** Menü-Kennung des Herzsteins (kein Sockel) */
const HEART_MENU = -1;
/** Menü-Kennung der Werkbank (Tafel am Herzstein, M4 2.4) */
const WORKBENCH = -2;
/** Menü-Kennung der Tausch-Tafel (Krämerfloß, M5 7.2) */
const TRADER = -3;
type Panel = 'none' | 'victory' | 'defeat' | 'epilog' | 'epilog2';

async function boot() {
  const params = new URLSearchParams(location.search);
  const testMode = params.has('test');
  // M7 11: Startbildschirm sofort kennzeichnen (vor dem Aufbau des HUD); ?test überspringt ihn – die Klasse bleibt dann nie stehen
  document.body.classList.toggle('at-start', !testMode);
  // Titelbild nur für den Startbildschirm: ?test überspringt ihn, das Bild wird gar nicht erst geladen
  if (testMode) document.getElementById('title-art')?.remove();
  const startVer = document.getElementById('start-ver');
  if (startVer) startVer.textContent = ` · Version ${(typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev').split(' · ')[0]}`;
  const saveEnabled = !testMode || params.has('save');
  // M8 Grafik-Neubau: ?art=neu lädt den neuen Stil nach (eigenes Paket) und backt seine Texturen in Workern, während Physik
  // und Renderer starten; eingehängt wird er vor dem Bau der Welt
  const artT0 = performance.now();
  /** M8 Runde 11: Start-Etappen (ms seit artT0) – artInfo().boot */
  const bootMarks: Record<string, number> = {};
  const mark = (n: string) => { bootMarks[n] = Math.round(performance.now() - artT0); };
  /** Runde 14: Abstand Seitenaufruf → Start von boot() (Laden und Auswerten des Hauptpakets) */
  bootMarks.seite = Math.round(artT0);
  // M8 Runde 10: Stil aus ?art=…, sonst aus der Einstellung „Grafikstil“ (vor dem Laden der Einstellungen gelesen)
  const artPick = peekArtStyle((() => { try { return window.localStorage; } catch { return null; } })(), location.search, testMode);
  const artLoad = artPick.style === 'neu' ? import('./art/install').then(async (m) => { await m.prebakeArt(); return m; }) : null;
  // Diagnose (docs/specs/diagnose.md): Modul nur laden, wenn ein Lauf aus einem früheren Aufruf noch läuft; sonst bleibt alles null
  const diagStorage = (() => { try { return window.localStorage; } catch { return null; } })();
  const diagOpts = { version: (typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev').replace(' · ', '+'), storage: diagStorage };
  /** gesetzt, solange die Diagnose läuft (Spielpfad prüft nur auf null) */
  let diag: DiagRuntime | null = null;
  /** geladenes Modul (bleibt nach „Beenden“ geladen, ist dann aber nicht mehr im Spielpfad) */
  let diagRt: DiagRuntime | null = null;
  let diagBoot: DiagBootInfo | null = null;
  /** ?diag=1: einmal nachfragen (Einstellungen › Info, Zeile „Diagnose“), Kap. 5.2 */
  let diagAsk = params.get('diag') === '1' && !diagStored(diagStorage);
  const bindDiag = (rt: DiagRuntime) => {
    if (diagRt) return;
    diagRt = rt;
    diag = rt.active ? rt : null;
    rt.on((on) => {
      diag = on ? rt : null;
      try { settingsMenu.diagChanged(); settingsMenu.refresh(); } catch { /* Auto-Aus während des Starts: Menü noch nicht gebaut */ }
    });
    if (diagBoot) rt.boot(diagBoot);
  };
  if (diagStored(diagStorage)) void loadDiag(diagOpts).then(bindDiag);
  const rapierT0 = performance.now();
  await RAPIER.init();
  mark('rapier');
  const rapierMs = performance.now() - rapierT0;

  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.has('webgl') });
  const touchDevice = isTouchDevice();
  renderer.setPixelRatio(Math.min(devicePixelRatio, touchDevice ? TUNING.render.maxPixelRatioTouch : TUNING.render.maxPixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  /** zuletzt angewandte Fenstergröße (CSS-px), syncViewport */
  let sizedW = innerWidth, sizedH = innerHeight;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.getElementById('app')!.appendChild(renderer.domElement);
  await renderer.init();
  mark('renderer');
  // M8 Runde 14 (Startzeit): ?probe misst Knotenbau und Shader-Übersetzung je Material (Debug probe())
  const PROBE: Record<string, { n: number; ms: number }> = {};
  const PROBE_T: number[] = [];
  if (params.has('probe')) {
    const add = (k: string, ms: number) => { const e = (PROBE[k] ??= { n: 0, ms: 0 }); e.n++; e.ms += ms; };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const keyOf = (ro: any) => `${ro.material.name || ro.material.type + (params.has('probe2') ? '<' + (ro.object.name || '') + '/' + (ro.object.parent?.name || ro.object.parent?.type || '?') + '/' + (ro.object.parent?.parent?.name || ro.object.parent?.parent?.type || '') + ' ' + ro.geometry.type + ' ' + (ro.material.color ? '#' + ro.material.color.getHexString() : '') + (ro.material.transparent ? ' T' : '') + (ro.material.side === 2 ? ' DS' : '') : '')}|${ro.object.isInstancedMesh ? 'inst' : ro.object.isSprite ? 'sprite' : 'mesh'}|${ro.camera.isOrthographicCamera ? 'schatten' : 'bild'}`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = renderer as any, nodes = r._nodes, be = r.backend;
    const gf = nodes.getForRender.bind(nodes);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    nodes.getForRender = (ro: any) => { const t = performance.now(); const x = gf(ro); const dt = performance.now() - t; if (dt > 0.5) add('knoten ' + keyOf(ro), dt); return x; };
    const rd = r.render.bind(r);
    let nr = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.render = (...a: any[]) => { const t = performance.now(); const x = rd(...a); if (PROBE_T.length < 400) PROBE_T.push(Math.round(t), Math.round(performance.now() - t)); if (nr < 4) add(`render #${nr++}`, performance.now() - t); return x; };
    const cp = be.createRenderPipeline.bind(be);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    be.createRenderPipeline = (ro: any, pr: any) => { const t = performance.now(); const x = cp(ro, pr); add('pipeline ' + keyOf(ro), performance.now() - t); return x; };
  }
  const backendName = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';

  // ---------- M6 Stufe 1: Einstellungen (getrennt vom Spielstand, docs/specs/M6-klang-einstellungen.md 11.2) ----------
  const settingsEnv: SettingsEnv = {
    touch: touchDevice, webgpu: backendName === 'WebGPU',
    reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    // Menü „Grafikstil (Standard)“ zeigt denselben Standard wie peekArtStyle (Testmodus: Einfach)
    artDefault: artDefaultStyle(testMode),
  };
  const settings = new SettingsStore((() => { try { return window.localStorage; } catch { return null; } })(), settingsEnv, (m) => console.warn(m));
  settings.load();
  const SG = settings.s.graphics;
  /** wirksame Schattenkarte (wechselt erst beim Schließen des Menüs) */
  let shadowApplied = SG.shadow;

  const art = artLoad ? await artLoad : null;
  art?.installArt();
  mark('stilpaket');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(settings.s.camera.fovFoot, innerWidth / innerHeight, 0.1, 4000);
  const sky = createSky(scene, shadowApplied || (touchDevice ? TUNING.render.shadowMapSizeTouch : TUNING.render.shadowMapSize));
  sky.sun.castShadow = shadowApplied > 0;
  if (art) { art.tuneArtScene(scene, sky.sun); art.shareShadowNodes(renderer); }
  // Stimmung (art/mood.ts) in beiden Stilen: Standard `tag` (Runde 23), `?mood=nass` = Runde 22, `?mood=alt` = vor Runde 19
  installGrade(renderer);
  const mood = applyMood(params.get('mood'), sky, renderer);
  sky.rebase();

  // Physik
  const world = new RAPIER.World({ x: 0, y: TUNING.physics.gravity, z: 0 });

  // Heimatinsel
  // M4 K1 (QA-Nachbesserung): Felskerbe über der Felsnase – dort ragt der Felskegel nicht über den Rand
  const island = createIsland(3, 30, { plateau: 1.6, depth: 34, notches: TUNING.progress.finds.flatMap((f) => (f.ledge && f.island === 'home' ? [{ deg: f.ledge.deg, halfDeg: f.ledge.notchHalfDeg }] : [])) });
  scene.add(island.group);
  const islandCollider = world.createCollider(RAPIER.ColliderDesc.trimesh(island.colliderVertices, island.colliderIndices));
  // Felskegel: nur für den Gleiter fest (M3 6.4)
  world.createCollider(RAPIER.ColliderDesc.trimesh(island.rockVertices, island.rockIndices).setCollisionGroups(ROCK_GROUPS));
  // Herzstein (M3 2): Zylinder-Collider in der Inselmitte
  const HT = TUNING.heart;
  const heartBase = island.heightAt(0, 0);
  world.createCollider(RAPIER.ColliderDesc.cylinder(HT.height / 2, HT.radius).setTranslation(0, heartBase + HT.height / 2, 0));
  // Startsteg (Platzhalter für den Gleiter, M3 6.1)
  const GL = TUNING.glider;
  const padA = GL.padAngleDeg * DEG;
  const padFoot = { x: Math.cos(padA) * (island.edge(padA) - GL.padInset), z: Math.sin(padA) * (island.edge(padA) - GL.padInset) };

  // Nachbarinsel „Mooszahn“ (begehbar, Spezifikation 4.1)
  const NI = TUNING.neighborIsland;
  mark('heimatinsel');
  const nb = createIsland(NI.seed, NI.radius, { plateau: NI.plateau, depth: NI.depth });
  const place = neighborPlacement(island.edge, nb.edge, NI.angleDeg, NI.edgeGap);
  const nbPos = new THREE.Vector3(place.x, NI.yOffset, place.z);
  nb.group.position.copy(nbPos);
  scene.add(nb.group);
  // M5 4.5: Mooszahn ist die Ankerinsel von Wegpunkt A (gleiche Werte, gleiche Collider-Lagen); die übrigen Ankerinseln werden vorab
  // gebaut und versteckt (kein Ruckeln beim Anlegen), ihre Collider wandern mit und sind abseits des Ankerplatzes abgeschaltet
  const anchors = new AnchorPlace(island.edge);
  const anchorA = anchors.add('A', nb, nbPos, NI.edgeGap);
  anchors.collider(anchorA, world.createCollider(RAPIER.ColliderDesc.trimesh(nb.colliderVertices, nb.colliderIndices).setTranslation(nbPos.x, nbPos.y, nbPos.z)), 0, 0, 0);
  anchors.collider(anchorA, world.createCollider(RAPIER.ColliderDesc.trimesh(nb.rockVertices, nb.rockIndices).setTranslation(nbPos.x, nbPos.y, nbPos.z).setCollisionGroups(ROCK_GROUPS)), 0, 0, 0);
  const nbHeightAt = (x: number, z: number) => nb.heightAt(x - nbPos.x, z - nbPos.z) + nbPos.y;
  const anchorCrowns: THREE.Mesh[] = [];
  /** M5 9.6: Wasserfall der Stillen Bucht – Wasserband über die Kante zur Heimatinsel hin, Gischtwolke unten (eigene Form) */
  const addWaterfall = (d: ReturnType<typeof createIsland>, pos: THREE.Vector3) => {
    const WF = TUNING.travel.visual.waterfall;
    const a = Math.atan2(-pos.z, -pos.x) + WF.offsetDeg * DEG;
    const e = d.edge(a);
    const rx = Math.cos(a) * (e - 1.2), rz = Math.sin(a) * (e - 1.2);
    const top = d.heightAt(rx, rz);
    const artWf = artHooks.waterfall?.(WF, a, e, top) as THREE.Object3D[] | undefined;
    if (artWf) { d.group.add(...artWf); return; }
    const mat = new THREE.MeshBasicMaterial({ color: WF.color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
    const band = new THREE.Mesh(new THREE.PlaneGeometry(WF.width, WF.drop, 1, 6), mat);
    const bp = band.geometry.attributes.position as THREE.BufferAttribute;
    // nach außen fallender Bogen
    for (let i = 0; i < bp.count; i++) { const t = (WF.drop / 2 - bp.getY(i)) / WF.drop; bp.setZ(i, 2.5 * t * t + 0.4); }
    band.geometry.computeVertexNormals();
    band.position.set(Math.cos(a) * e, top - WF.drop / 2 + 0.3, Math.sin(a) * e);
    band.rotation.y = Math.PI / 2 - a;
    const mist = new THREE.Mesh(new THREE.SphereGeometry(WF.width * 1.1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }));
    mist.scale.set(1.3, 0.55, 1.3);
    mist.position.set(Math.cos(a) * (e + 2.9), top - WF.drop, Math.sin(a) * (e + 2.9));
    d.group.add(band, mist);
  };
  /** M7 7.2: Sturmlaterne (Ankerinsel der Gewitterwacht) und Lichtbogen vom Mast zur Laterne */
  const lanternView = new LanternView();
  const lanternTop = { x: 0, y: 0, z: 0 };
  const lanternArc = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  /** Kap. 26 Nachtrag (7.5): Fernlicht der Laterne vom Funkenriff F und auf F–G */
  const lanternFar = new LanternFarBeam();
  scene.add(lanternFar.mesh);
  const lanternFarLeg = legBetween('F', 'G');
  /** M9: Ankerplätze der Glutfels-Inseln (Säulen der Hochfund-Nadeln) – an sim.ember, sobald die Simulation steht */
  const glutDocks: { id: NodeId; x: number; z: number }[] = [];
  /** M9 7.3: Spitzen der Glutkern-Nadeln am Basaltwald (Weltlage, wandern mit der Ankerinsel) */
  const corePoints: { x: number; y: number; z: number }[] = [];
  for (const nd of TUNING.travel.nodes) {
    const A = nd.anchor;
    if (!A || nd.id === 'A') continue;
    // M9 12.2: Ankerinseln des Glutriffs aus Glutfels (Asche oben, Basalt mit Glutadern)
    const glutIsland = !!nd.glut;
    const d = createIsland(A.seed, A.radius, { plateau: A.plateau, depth: A.depth, glut: glutIsland });
    const pl = neighborPlacement(island.edge, d.edge, TUNING.travel.dock.angleDeg, A.edgeGap);
    if (glutIsland) glutDocks.push({ id: nd.id, x: pl.x, z: pl.z });
    const pos = new THREE.Vector3(pl.x, A.yOffset, pl.z);
    d.group.position.copy(pos);
    scene.add(d.group);
    const an = anchors.add(nd.id, d, pos, A.edgeGap);
    anchors.collider(an, world.createCollider(RAPIER.ColliderDesc.trimesh(d.colliderVertices, d.colliderIndices).setTranslation(pos.x, pos.y, pos.z)), 0, 0, 0);
    anchors.collider(an, world.createCollider(RAPIER.ColliderDesc.trimesh(d.rockVertices, d.rockIndices).setTranslation(pos.x, pos.y, pos.z).setCollisionGroups(ROCK_GROUPS)), 0, 0, 0);
    // M7 7.2: Sturmlaterne am Rand zur Heimatinsel (Ankerinsel der Mission 4) – Platz frei von Bäumen
    const keep = TUNING.relics.spawns.filter((r) => r.island === nd.id).map((r) => ({ x: Math.cos(r.angleDeg * DEG) * r.r, z: Math.sin(r.angleDeg * DEG) * r.r, r: 2 }));
    if (nd.kind === 'mission' && nd.mission === 'm4') {
      const la = Math.atan2(-pos.z, -pos.x), lr = Math.max(0, d.edge(la) - TUNING.missions.m4.lantern.edgeInset);
      const lx = Math.cos(la) * lr, lz = Math.sin(la) * lr;
      lanternView.group.position.set(lx, d.heightAt(lx, lz) - 0.15, lz);
      lanternView.group.rotation.y = -la;
      d.group.add(lanternView.group);
      keep.push({ x: lx, z: lz, r: 4 });
    }
    // Glutfels: keine Bäume und Wurzeln (kahle Asche); stattdessen Basaltnadeln für die Hochfunde (5.2)
    if (!glutIsland) decorateIsland(d, A.seed + 5, keep, { count: Math.round(A.radius * 0.7), roots: 10, crowns: anchorCrowns });
    d.group.children.forEach((c, i) => {
      if (i === 0 || c.position.y < -1) return;
      anchors.collider(an, world.createCollider(RAPIER.ColliderDesc.cylinder(1.0, 0.35 * c.scale.x + 0.15).setTranslation(c.position.x + pos.x, c.position.y + pos.y + 1, c.position.z + pos.z)), c.position.x, c.position.y + 1, c.position.z);
    });
    if (glutIsland) {
      for (const nn of needleSpots(nd.id)) {
        const gy = d.heightAt(nn.lx, nn.lz);
        const nm = new THREE.Mesh(needleGeometry(nn.height), basaltMaterial());
        nm.position.set(nn.lx, gy, nn.lz);
        nm.castShadow = true; nm.receiveShadow = true;
        nm.name = `ember:needle ${nn.id}`;
        d.group.add(nm);
        // Collider: Sechskant als Zylinder (Spitze begehbar, Radius needleTop); Kante zum Festhalten wie jede Kante
        const hh = (nn.height + 2) / 2, rr = TUNING.ember.view.needleTop;
        anchors.collider(an, world.createCollider(RAPIER.ColliderDesc.cylinder(hh, rr).setTranslation(nn.lx + pos.x, gy - 2 + hh + pos.y, nn.lz + pos.z)), nn.lx, gy - 2 + hh, nn.lz);
      }
      // M9 7.3: vier Basaltnadeln mit Glutkern (Mission 7) – Spitze begehbar, Kern sitzt obenauf
      for (const nn of coreSpots(nd.id)) {
        const gy = d.heightAt(nn.lx, nn.lz);
        const nm = new THREE.Mesh(needleGeometry(nn.height), basaltMaterial());
        nm.position.set(nn.lx, gy, nn.lz);
        nm.castShadow = true; nm.receiveShadow = true;
        nm.name = `ember:coreNeedle ${nn.id}`;
        d.group.add(nm);
        const hh = (nn.height + 2) / 2, rr = TUNING.ember.view.needleTop;
        anchors.collider(an, world.createCollider(RAPIER.ColliderDesc.cylinder(hh, rr).setTranslation(nn.lx + pos.x, gy - 2 + hh + pos.y, nn.lz + pos.z)), nn.lx, gy - 2 + hh, nn.lz);
        const cp = { x: nn.lx + pos.x, y: gy + nn.height + 0.95 + pos.y, z: nn.lz + pos.z };
        corePoints.push(cp);
        anchors.attach(an, cp);
      }
    }
    if (nd.id === TUNING.travel.visual.waterfall.node) addWaterfall(d, pos);
  }
  /** Ankerinsel eines Fundorts ('neighbor' = Mooszahn) */
  const anchorOf = (isl: string) => anchors.anchors.get((isl === 'neighbor' ? 'A' : isl) as NodeId)!;

  // Fundorte (Polar relativ zur jeweiligen Inselmitte, y = Boden + floatHeight)
  const spawnPoints: SpawnPoint[] = TUNING.relics.spawns.map((r) => {
    const a = r.angleDeg * DEG;
    const home = r.island === 'home';
    const lx = Math.cos(a) * r.r, lz = Math.sin(a) * r.r;
    if (!home && r.island !== 'neighbor') {
      // M5: Rastplatz-Relikte (B1, C1) auf ihrer Ankerinsel
      const an = anchorOf(r.island);
      const x = lx + an.dock.x, z = lz + an.dock.z;
      // M9 5.2: Hochfund auf der Nadelspitze (height m über dem Plateau)
      return { id: r.id, x, y: an.data.heightAt(lx, lz) + an.dock.y + (r.height ?? 0) + TUNING.relics.floatHeight, z, type: r.building as BuildingType, variant: r.variant as Variant };
    }
    const x = home ? lx : lx + nbPos.x, z = home ? lz : lz + nbPos.z;
    const ground = home ? island.heightAt(x, z) : nbHeightAt(x, z);
    return { id: r.id, x, y: ground + TUNING.relics.floatHeight, z, type: r.building as BuildingType, variant: r.variant as Variant };
  });
  TUNING.relics.spawns.forEach((r, i) => { if (r.island !== 'home') anchors.attach(anchorOf(r.island), spawnPoints[i]); });
  /** M9 5.2: Hochfunde (Fundorte mit Höhe über dem Plateau) – Fanghaken */
  const highSpawns = spawnPoints.filter((_, i) => ((TUNING.relics.spawns[i] as { height?: number }).height ?? 0) > 0);

  // M4 2.5: Kniff-Funde – K1 auf einer Felsnase unter dem Inselrand, K2 im Schatten eines Moosfelsens auf Mooszahn
  const PF = TUNING.progress;
  const findLedges: { x: number; top: number; z: number; radius: number; thickness: number; wall: { x: number; z: number; yaw: number; hx: number; hy: number; hz: number; y: number } }[] = [];
  const findPoints = PF.finds.map((f) => {
    const a = f.deg * DEG;
    if (f.ledge) {
      // QA-Nachbesserung 11.3.4: Wand (Außenfläche am weitesten Randpunkt) + Scheibe, die inset m in der Wand steckt
      const L = f.ledge, la = L.deg * DEG;
      const e = island.edge(la);
      const ri = e - PF.findLayout.rimInset;
      const rim = island.heightAt(Math.cos(la) * ri, Math.sin(la) * ri);
      const halfW = L.radius + L.wallMargin;
      const face = island.rimReach(la, halfW);
      const rc = face + L.radius - L.inset;
      const x = Math.cos(la) * rc, z = Math.sin(la) * rc, top = rim - L.below;
      const bottom = top - L.thickness, wr = face - L.wallThickness / 2;
      const wallTop = ISLAND_RIM_Y - L.wallTopDrop;
      const wall = { x: Math.cos(la) * wr, z: Math.sin(la) * wr, yaw: -la, hx: L.wallThickness / 2, hy: (wallTop - bottom) / 2, hz: halfW, y: (wallTop + bottom) / 2 };
      findLedges.push({ x, top, z, radius: L.radius, thickness: L.thickness, wall });
      return { id: f.id, x, y: top + PF.scroll.floatHeight, z, kniff: f.kniff };
    }
    const home = f.island === 'home';
    const lx = Math.cos(a) * f.r, lz = Math.sin(a) * f.r;
    const x = home ? lx : lx + nbPos.x, z = home ? lz : lz + nbPos.z;
    const ground = home ? island.heightAt(x, z) : nbHeightAt(x, z);
    return { id: f.id, x, y: ground + PF.scroll.floatHeight, z, kniff: f.kniff };
  });
  PF.finds.forEach((f, i) => { if (f.island !== 'home' && !f.ledge) anchors.attach(anchorA, findPoints[i]); });
  for (const L of findLedges) {
    world.createCollider(RAPIER.ColliderDesc.cylinder(L.thickness / 2, L.radius).setTranslation(L.x, L.top - L.thickness / 2, L.z));
    const W = L.wall;
    world.createCollider(RAPIER.ColliderDesc.cuboid(W.hx, W.hy, W.hz).setTranslation(W.x, W.y, W.z).setRotation({ x: 0, y: Math.sin(W.yaw / 2), z: 0, w: Math.cos(W.yaw / 2) }));
  }

  const sim = new BaseSim();
  for (const g of glutDocks) sim.ember.setDock(g.id, g.x, g.z);
  sim.groundAt = island.heightAt;
  sim.spawns = spawnPoints;
  sim.findPoints = findPoints;

  const P = TUNING.player;
  const spawn = new THREE.Vector3(P.spawnX, island.heightAt(P.spawnX, P.spawnZ) + P.spawnLift, P.spawnZ);
  const crowns: THREE.Mesh[] = [];
  const homeDecor = decorateIsland(island, 11, [
    ...TUNING.build.sockets.map((s) => ({ x: s.x, z: s.z, r: 4.5 })),
    ...spawnPoints.filter((s) => TUNING.relics.spawns.find((r) => r.id === s.id)!.island === 'home').map((s) => ({ x: s.x, z: s.z, r: 2 })),
    { x: spawn.x, z: spawn.z, r: 4 },
    { x: 0, z: 0, r: HT.clearRadius },
    { x: padFoot.x, z: padFoot.z, r: GL.padClearRadius },
  ], { crowns });
  const nbFinds = PF.finds.filter((f) => f.island === 'neighbor' && !f.ledge);
  const FL = PF.findLayout;
  const nbDecor = decorateIsland(nb, NI.seed + 5, [
    ...TUNING.relics.spawns.filter((r) => r.island === 'neighbor').map((r) => ({ x: Math.cos(r.angleDeg * DEG) * r.r, z: Math.sin(r.angleDeg * DEG) * r.r, r: 2 })),
    // M4 2.5: Platz für die Rolle und ihren Moosfels
    ...nbFinds.map((f) => ({ x: Math.cos(f.deg * DEG) * (f.r + FL.clearOffset), z: Math.sin(f.deg * DEG) * (f.r + FL.clearOffset), r: FL.clearRadius })),
  ], { count: 9, roots: 12, crowns });
  const findsView = new KniffFindsView(scene, findPoints);
  for (const L of findLedges) { findsView.addLedge(L.x, L.top, L.z, L.radius, L.thickness); findsView.addWall(L.wall); }
  for (const f of nbFinds) {
    // Moosfels weiter außen, die Rolle liegt in seinem Schatten (Sonne kommt von außen); Collider = Darstellung (ein Radius)
    const a = f.deg * DEG, rx = nbPos.x + Math.cos(a) * (f.r + FL.rockOffset), rz = nbPos.z + Math.sin(a) * (f.r + FL.rockOffset);
    // M5: Moosfels gehört zur Ankerinsel (lokal in ihrer Gruppe, Collider wandert mit)
    findsView.addMossRock(rx - nbPos.x, nbHeightAt(rx, rz) - FL.rockSink - nbPos.y, rz - nbPos.z, FL.rockRadius, nb.group);
    const ry = nbHeightAt(rx, rz) + FL.rockColliderLift;
    anchors.collider(anchorA, world.createCollider(RAPIER.ColliderDesc.ball(FL.rockRadius).setTranslation(rx, ry, rz)), rx - nbPos.x, ry - nbPos.y, rz - nbPos.z);
  }
  /** Klingeln der Rollen (Echtzeit-Takt je Fund) */
  const chimeTimers = findPoints.map((_, i) => i * FL.chimeStagger);
  const crownFade = new CrownFade();
  crownFade.add(crowns);
  crownFade.add(anchorCrowns);
  // Bäume/Felsen bekommen einfache Collider
  const decorColliders = (data: IslandData, off: THREE.Vector3) => {
    data.group.children.forEach((c, i) => {
      if (i === 0 || c.position.y < -1 || c.userData.noCollider) return;
      const col = world.createCollider(RAPIER.ColliderDesc.cylinder(1.0, 0.35 * c.scale.x + 0.15).setTranslation(c.position.x + off.x, c.position.y + off.y + 1, c.position.z + off.z));
      if (data === nb) anchors.collider(anchorA, col, c.position.x, c.position.y + 1, c.position.z);
    });
  };
  decorColliders(island, new THREE.Vector3());
  decorColliders(nb, nbPos);

  mark('inseln');
  const baseView = new BaseView(scene, RAPIER, world, island.heightAt);
  const relicsView = new RelicsView(scene, spawnPoints);
  const heartView = new HeartView(scene, heartBase);
  heartPos.value.copy(heartView.group.position);
  const launchPad = createLaunchPad(scene, RAPIER, world, island.edge, island.heightAt);

  // ---------- Kampf (M3) ----------
  const insideEdge = (x: number, z: number, edge: (a: number) => number) => Math.hypot(x, z) <= edge(Math.atan2(z, x));
  const combat = new CombatSim(sim, {
    groundAt: (x, z) => insideEdge(x, z, island.edge) ? island.heightAt(x, z) : anchors.groundAt(x, z),
    heartBase,
    socketBase: (id) => baseView.sockets[id].bottom.y,
  });
  const mission = new Mission(sim, combat);

  // ---------- Gleiter (M3 6) ----------
  const padU = { x: Math.cos(launchPad.angle), z: Math.sin(launchPad.angle) };
  const castBall = new RAPIER.Ball(GL.collisionRadius);
  const castPos = { x: 0, y: 0, z: 0 }, castVel = { x: 0, y: 0, z: 0 }, castRot = { x: 0, y: 0, z: 0, w: 1 };
  const forgeN = { nx: 0, ny: 1, nz: 0 }, suckOut = { x: 0, y: 0, z: 0 }, pushTmp = { x: 0, y: 0, z: 0 }, losN = { nx: 0, ny: 1, nz: 0 };
  /** Spielfigur-Collider, sobald erzeugt (aus dem Shape-Cast ausgenommen) */
  let castExclude: RAPIER.Collider | undefined;
  const glider = new GliderSim(() => sim.glider, {
    fx: launchPad.foot.x, fz: launchPad.foot.z, deckY: launchPad.deckY, ux: padU.x, uz: padU.z, length: GL.padLength,
  }, {
    cast: (x, y, z, dx, dy, dz, _r, out: CastHit) => {
      castPos.x = x; castPos.y = y; castPos.z = z;
      castVel.x = dx; castVel.y = dy; castVel.z = dz;
      const hit = world.castShape(castPos, castRot, castVel, castBall, 0, 1, true, undefined, undefined, castExclude);
      // M9 10.3: Hülle der Glutesse (analytisch; Kollision wie Gelände, 15 Schaden)
      const ft = mission.forge.active ? mission.forge.castHull(x, y, z, x + dx, y + dy, z + dz, _r, forgeN) : -1;
      if (ft >= 0 && (!hit || ft < hit.time_of_impact)) { out.toi = ft; out.nx = forgeN.nx; out.ny = forgeN.ny; out.nz = forgeN.nz; return true; }
      if (!hit) return false;
      out.toi = hit.time_of_impact; out.nx = hit.normal1.x; out.ny = hit.normal1.y; out.nz = hit.normal1.z;
      return true;
    },
    groundAt: (x, z) => insideEdge(x, z, island.edge) ? island.heightAt(x, z) : anchors.groundAt(x, z),
    onHome: (x, z) => onHomeIsland(x, z, island.edge),
    heartBase,
  });
  combat.glider = glider;
  const gliderView = new GliderView(scene);
  /** Debug: Gleiter-Eingabe überschreiben (gliderInput) */
  let gliderOverride: GliderInput | null = null;
  // M3.1 8: gespeicherte Wahl des Spielers gilt; fehlt sie, der Standard aus tuning.ts (Flugzeug-Logik)
  // M6: jetzt in den Einstellungen (Migration des alten Schlüssels in SettingsStore.load)
  glider.invertPitch = settings.s.controls.gliderInvert;
  glider.autoLevel = settings.s.controls.autoLevel;
  // ?test: Mission angehalten, damit M1/M2-Tests unverändert laufen (M3 14)
  mission.paused = testMode;
  // M3.1 3.2: Auto-Wartung und Ruhebetrieb der Kuppeln – im Testmodus aus (M2-Verhalten), per Debug schaltbar
  sim.autoMaintenance = !testMode && TUNING.maintenance.autoInCalm;
  sim.calmRules = !testMode;
  mark('bauten');
  const combatView = new CombatView(scene, touchDevice);
  // M9 8.2: Krampen (fliegend, festgekrallt, fallend)
  const clampView = new ClampView(scene, combatView.bodyMaterial);
  /** Nit 2: Unterkante je Sockel für die Funkenkette der Krampen (einmal angelegt, keine Closure je Bild) */
  const clampBase = (id: number) => baseView.sockets[id].bottom.y;
  combatView.extraHulls.push(clampView.body);
  /** M7 8: Sturmträger (Darstellung; Logik in systems/carrier.ts) */
  const carrierView = new CarrierView(scene);
  /** M9 10: Glutesse (Darstellung; Logik in systems/forge.ts) */
  const forgeView = new ForgeView(scene, touchDevice);
  const threatHud = { podL: 1, core: 1, podR: 1, shell: true, hatch: false, phase3: false };
  const forgeHud = { bN: 1, bE: 1, bS: 1, bW: 1, core: 1, open: false, warn: false, fill: 0, phase3: false };
  // M7 Stufe 2: Blitzmal, Blitzstrahl, Kettenblitz, Brandflecken
  const stormView = new StormView(scene);

  const player = new Player(RAPIER, world, spawn);
  scene.add(player.mesh);
  moodFigure(mood, player.mesh);
  hazeFocus.obj = player.mesh;
  castExclude = player.collider;

  const input = new Input(renderer.domElement);
  // M6 Stufe 2: Beschriftungen aus der Belegung (Hinweise, Toasts, HUD), Tastatur-Lage des Geräts, wo bekannt
  const KL = new KeyLabels(input, () => settings.s.controls.padGlyphs);
  {
    setKeyboardLocale(navigator.language);
    const kbApi = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<{ get(code: string): string | undefined }> } }).keyboard;
    kbApi?.getLayoutMap?.().then((m) => { setKeyboardLayout(m); input.bindingVersion++; }, () => { /* ohne Lage */ });
  }
  /** `<kbd>` mit der Taste der Aktion für das gerade benutzte Gerät */
  const kh = (a: Action) => `<kbd>${KL.any(a, input.usingGamepad)}</kbd>`;
  /** Text-Taste (Toasts) */
  const kt = (a: Action) => KL.any(a, input.usingGamepad, false);
  /** QA M6 F3: Start-/Pausen-Hilfe aus der aktuellen Belegung (neu nur bei geänderten Beschriftungen) */
  const startKeysEl = document.getElementById('start-keys');
  let startKeysVer = -1;
  const refreshStartKeys = () => {
    if (!startKeysEl || KL.version === startKeysVer) return;
    startKeysVer = KL.version;
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const k = (a: Action) => esc(KL.kb(a));
    startKeysEl.innerHTML = `${k('beltSlot1')}–${k('beltSlot5')} / ${k('buildView')} Bauen · ${k('interact')} Benutzen (halten: Gebäude) · ${k('timeSlow')} Zeitlupe · `
      + `${k('timeFast')} Schnell · ${k('priorityNext')} Energie-Vorrang<br>Gamepad: Start oder ${esc(KL.pad('confirm', false).split('/')[0])} · Esc gibt die Maus frei · ${k('pause')} / Start pausiert`;
  };
  refreshStartKeys();
  // M6 12.2: Vibration am Handy (Android) und Gamepad-Rumble
  const inForeignFrame = (() => { try { return window.top !== window.self; } catch { return true; } })();
  const canVibrate = touchDevice && typeof navigator.vibrate === 'function' && !inForeignFrame;
  const haptics = new Haptics(
    canVibrate ? (ms) => { if (document.visibilityState === 'visible') { try { navigator.vibrate(ms as number[]); } catch { /* egal */ } } } : null,
    (weak, strong, ms) => {
      const act = (input.activePad as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null)?.vibrationActuator;
      act?.playEffect?.('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: Math.min(1, weak), strongMagnitude: Math.min(1, strong) })?.catch?.(() => { /* egal */ });
    },
  );
  /** Rückmeldung an Hand/Gamepad – nicht in Pause und bei Tafeln (12.2) */
  const haptic = (ev: HapticEvent) => {
    if (paused || panel !== 'none' || settingsMenu.isOpen) return;
    haptics.touchOn = canVibrate && input.usingTouch;
    haptics.padOn = input.usingGamepad;
    haptics.emit(ev, realClock);
  };
  input.onNonStandardPad = () => hud.toast(TEXT.settings.padNonStandard);
  const rig = new CameraRig(camera);
  /** Debug (Grafik-Abnahme M8): feste Fotokamera [x, y, z, zielX, zielY, zielZ] statt der Spielkamera; null = aus */
  let photoCam: number[] | null = null;
  // M6 12.1: alle Kamerastöße über die Obergrenze (× Kamerawackeln-%, Zeitlupe × 0,5, Dauerfeuer × 0,5)
  const shakeLimiter = new ShakeLimiter();
  const shake = (a: number, shot = false) => { const v = shakeLimiter.add(a, realClock, shot, timeCtl.step === 'slow'); if (v > 0) rig.addShake(v); };
  rig.yaw = 0;
  const targets = new Targets(scene);
  const hud = new Hud();
  hud.labels = KL;
  hud.setBackend(backendName, params.has('debug'));
  const sfx = new Sfx();
  // M6 9: Einstellungen-Tafel (Hooks greifen auf Funktionen weiter unten zu – erst nach dem Start aufgerufen)
  const settingsMenu = new SettingsMenu(settings, {
    onClose: (resumeGame) => onSettingsClosed(resumeGame),
    onAction: (id) => {
      if (id === 'hintsReset') resetHints();
      else if (id === 'touchPreview') openTouchPreview();
      else if (id === 'styleReload') reloadForStyle();
      else if (id === 'diag') toggleDiag();
      else if (id === 'diagSave') void diagRt?.save();
    },
    diagActive: () => diag !== null,
    diagAsk: () => diagAsk,
    artStyle: () => ({ running: art ? 'neu' : 'einfach', url: artPick.source === 'url' }),
    onSound: (path) => {
      if (path.startsWith('audio.') && path !== 'audio.bgAudio') sfx.probe(path.slice(6) as 'master' | 'fx' | 'music' | 'ambience');
      else sfx.click();
    },
    version: typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev',
    // M6 10.2: Bereiche der Steuerung je nach Gerät; Beschriftungen aus der Belegung
    devices: () => ({ keyboard: !touchDevice || input.keyboardSeen, pad: input.padSeen, touch: touchDevice || input.usingTouch, vibrate: canVibrate }),
    labels: KL,
    input,
  });
  // M6 10.2: Vorschau „Layout ansehen“ – Tafel weg, Touch-Ebene halbtransparent über der Szene, Tippen schließt
  const touchPreviewEl = document.createElement('div');
  touchPreviewEl.id = 'touch-preview';
  touchPreviewEl.innerHTML = `<span>${TEXT.settings.previewClose}</span>`;
  document.body.appendChild(touchPreviewEl);
  const closeTouchPreview = () => {
    if (!touchPreviewEl.classList.contains('open')) return;
    touchPreviewEl.classList.remove('open');
    input.touch.preview(false);
    settingsMenu.root.classList.remove('previewing');
    document.body.classList.remove('touch-previewing');
  };
  function openTouchPreview() {
    input.touch.previewLabel = TEXT.settings.previewInteract;
    input.touch.preview(true);
    settingsMenu.root.classList.add('previewing');
    document.body.classList.add('touch-previewing');
    touchPreviewEl.classList.add('open');
  }
  touchPreviewEl.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); closeTouchPreview(); });
  const timeCtl = new TimeControl();
  const view = new BuildViewState();
  const menu = new BuildingMenuState();
  const hold = new InteractHold();

  // ---------- Speichern / Laden ----------
  const rawStore = (() => { try { return window.localStorage; } catch { return null; } })();
  /** Kommt dieses Fenster gerade aus dem Neuladen, weil ein anderes weitergespielt hat? */
  const otherWindow = (() => { try { const k = TUNING.save.noticeKey, v = sessionStorage.getItem(k); sessionStorage.removeItem(k); return v !== null; } catch { return false; } })();
  const guard = rawStore && new WindowGuard(rawStore, TUNING.save.ownerKey, `${Date.now()}-${Math.random()}`, saveEnabled, {
    focused: () => document.visibilityState === 'visible' && document.hasFocus(),
    reload: () => { try { sessionStorage.setItem(TUNING.save.noticeKey, '1'); } catch { /* ohne Hinweis */ } location.reload(); },
  });
  const store = guard;
  for (const ev of ['focus', 'visibilitychange', 'pageshow', 'pointerdown', 'keydown'] as const) addEventListener(ev, () => { guard?.back(); }, true);
  const doSave = (force = false) => {
    if (!store || (!saveEnabled && !force)) return false;
    // M3 10: gespeichert wird in calm/won; in warning/attack gilt der Checkpoint (beim Vorwarnungsbeginn geschrieben)
    if (!force && sim.mission.phase !== 'calm' && sim.mission.phase !== 'won') return false;
    return saveTo(store, sim, Date.now());
  };
  /** Im Kampf: Speicher = Checkpoint (wie beim Vorwarnungsbeginn geschrieben), z. B. nach einem Vorrang-Wechsel (F3). */
  const saveCheckpoint = () => {
    const cp = sim.checkpoint;
    if (!store || !cp) return false;
    // Review R1: Missions-Startstand mitschreiben (sonst setzt „Mission neu beginnen“ nach Neuladen im Kampf auf Mission 1 zurück)
    try { store.setItem(TUNING.save.key, JSON.stringify({ ...cp, checkpoint: cp, missionStart: sim.missionStart ?? null })); return true; } catch { return false; }
  };
  /** Korrekturrunde 4c: geschlossenes Siegel in den Checkpoint nachtragen (Schlusswelle fällig, sobald alle drei zu sind) */
  const sealToCheckpoint = (id: SealId) => {
    const m = (sim.checkpoint as { mission?: { seals?: Record<string, unknown> } } | null)?.mission;
    const d = m?.seals;
    if (!d || typeof d !== 'object') return;
    d[id] = true;
    if (SEAL_IDS.every((k) => d[k] === true) && d.final !== true) d.finalDue = true;
  };
  const doLoad = () => {
    if (!store) return 'none';
    const r = loadFrom(store, sim, (m) => console.warn(m));
    if (r === 'migrated') doSave(true);
    // Review R4: unlesbarer Stand → neues Spiel (sim.reset setzt den Test-Seed) mit eigenem Fahrplan-Seed
    if (r === 'invalid' && !testMode) sim.voyage.setSeed(freshVoyageSeed());
    return r;
  };
  // M5 5.2: neues Spiel zieht einen Fahrplan-Seed (Testmodus: testSeed); ein geladener Stand bringt seinen eigenen mit
  if (!testMode) sim.voyage.setSeed(freshVoyageSeed());
  if (saveEnabled && (otherWindow || !params.has('fresh'))) doLoad();
  else if (saveEnabled) doSave();
  glider.sync();
  timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen, true);
  /** Frischer Missionsbeginn: Hinweis beim ersten Spielstart (M3 4.3) */
  const START_TOAST = `Räuber sind unterwegs – erste Welle in ${mss(TUNING.waves.calmFirst * TUNING.mission.difficulty.calmMul)}. Bau deine Verteidigung!`;
  let pendingToast = !testMode && sim.mission.phase === 'calm' && sim.mission.wavesDone === 0 && sim.mission.timer >= mission.calmTime(0) - 1 ? START_TOAST : '';
  // Neuladen während einer Welle: Checkpoint ist geladen → Vorwarnung dieser Welle beginnt erneut (M3 10, C56)
  // (Hinterhalt-Checkpoint: die Nebenwelle beginnt in restoreEvent erneut ab der Vorwarnung, M5 8.3)
  if ((sim.mission.phase === 'warning' || sim.mission.phase === 'attack') && !sim.mission.side) {
    mission.startWarning(sim.mission.wavesDone + 1);
    pendingToast = `Welle ${sim.mission.wavesDone + 1} beginnt erneut`;
    if (testMode) hud.toast(pendingToast);
  }
  if (otherWindow) pendingToast = TUNING.save.otherWindow;
  if (otherWindow && testMode) hud.toast(pendingToast);
  let saveTimer = 0;
  let saveDirty = false;
  addEventListener('visibilitychange', () => {
    // M6 8.2: Ton im Hintergrund anhalten (außer Einstellung „Ton im Hintergrund“), zurück nur, wenn das Spiel läuft
    sfx.setHidden(document.visibilityState === 'hidden', !paused);
    if (document.visibilityState !== 'hidden') return;
    settings.flush();
    doSave();
    // Touch (Nachbesserung M3): App im Hintergrund → Pause, sonst läuft der Kampf beim Zurückkehren einfach weiter
    if (input.usingTouch && !paused && panel === 'none') showPause();
  });
  addEventListener('pagehide', () => { settings.flush(); doSave(); guard?.release(); });
  // M6 8.1: gesperrter AudioContext (iOS-Unterbrechung) – jede weitere Geste versucht resume()
  // Touch: Chrome wertet erst pointerup/touchend eines Fingers als Nutzergeste (pointerdown nur bei der Maus) – daher alle vier
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const) addEventListener(ev, () => sfx.unlock(), { capture: true, passive: true });
  // Zustand der Tafeln (Sieg/Niederlage) und der Niederlage-Sequenz
  let panel: Panel = 'none';
  let panelSel = 0;
  let panelArmed = false;
  /** Echtzeit der ersten Bestätigung (ms) */
  let panelArmedAt = -Infinity;
  /** Echtzeit seit Beginn der Niederlage-Sequenz, < 0 = keine */
  let defeatTimer = -1;

  let mode: Mode = 'foot';
  /** bemannter Turm wurde zerstört (Toast „Turm zerstört!“ statt des allgemeinen) */
  let mannedLost = -1;
  let activeTurret = -1;
  let activeTurretObj: Turret | null = null;
  let paused = !testMode;
  /** M6-Einstellungen „Blitze dämpfen“, „Bewegung reduzieren“ (M7: Gewitter) */
  let dimFlashes = false, reduceMotion = false;
  const overlay = document.getElementById('start')!;
  const canvas = renderer.domElement;
  let mouseStartPending = false;

  const closeOverlays = () => {
    if (view.open) closeBuildView();
    if (menu.open) closeMenu();
    hold.cancel();
  };
  const showPause = () => {
    paused = true;
    pauseSel = 0; pauseNav = false; refreshReplayAbort(); showPauseFocus();
    mouseStartPending = false;
    input.lockOnClick = false;
    overlay.classList.remove('hidden');
    refreshStartKeys();
    sfx.setJetpack(false);
    sfx.setGlider(false, 0);
    // Gegner-Schleifen stumm (enemyAudio läuft in der Pause nicht; nach dem Fortsetzen stellt es die Pegel wieder her)
    sfx.setEnemyLoops(0, 0, 0, 0);
    // Pause schließt Bauansicht und Gebäudemenü wie Abbrechen
    closeOverlays();
  };
  const resume = () => {
    if (settingsMenu.isOpen) settingsMenu.close(false);
    paused = false;
    mouseStartPending = false;
    input.lockOnClick = !input.usingTouch && panel === 'none';
    overlay.classList.add('hidden');
    // M7 11: der erste Spielstart beendet den Startbildschirm (die Pause zeigt das HUD wieder dahinter)
    document.body.classList.remove('at-start');
    sfx.start();
    if (pendingToast) { hud.toast(pendingToast); pendingToast = ''; }
  };
  // M6 9.1: Pause als Liste „Weiter“ (vorgewählt) / „Einstellungen“; der Schalter „Gleiter-Nicken“ wohnt jetzt im Menü (Steuerung)
  const replayAbortBtn = document.getElementById('opt-replay-abort')!;
  replayAbortBtn.textContent = TUNING.campaign.chapter2.replayAbort;
  const pauseItems = [document.getElementById('start-go')!, document.getElementById('opt-settings')!, replayAbortBtn];
  /** sichtbare Einträge (Wiederholung abbrechen nur in einer laufenden Wiederholung) */
  const pauseCount = () => (replayAbortBtn.hidden ? 2 : 3);
  function refreshReplayAbort() { replayAbortBtn.hidden = !(sim.mission.replay && sim.mission.phase !== 'won' && sim.mission.phase !== 'lost'); }
  /** gewählter Eintrag; Fokus erst nach Tastatur-/Gamepad-Navigation sichtbar */
  let pauseSel = 0;
  let pauseNav = false;
  function showPauseFocus() { pauseItems.forEach((b, i) => b.classList.toggle('kfocus', pauseNav && i === pauseSel)); }
  const openSettings = (tab?: TabId) => {
    if (!paused) showPause();
    if (document.pointerLockElement) document.exitPointerLock();
    hold.cancel();
    settingsMenu.open(tab);
  };
  pauseItems[1].addEventListener('click', (e) => { e.stopPropagation(); sfx.start(); openSettings(); });
  pauseItems[1].addEventListener('pointerdown', (e) => e.stopPropagation());
  const pauseAbortReplay = () => { sfx.click(); if (abortReplay()) resume(); };
  replayAbortBtn.addEventListener('click', (e) => { e.stopPropagation(); pauseAbortReplay(); });
  replayAbortBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  /**
   * Playtest (Touch): der Tipp auf ❚❚ öffnete die Pause schon beim pointerdown; der Klick desselben Tipps landete danach auf der
   * Pause-Tafel darüber und setzte das Spiel sofort fort (mehrfach tippen nötig). Fortsetzen per Klick daher nur, wenn der Tipp
   * auch auf der Tafel begann (Tastatur-Klick ohne Zeiger, detail 0, bleibt erlaubt).
   */
  let overlayDown = false;
  overlay.addEventListener('pointerdown', () => { overlayDown = paused; });
  overlay.addEventListener('click', (e) => {
    const fromHere = overlayDown || e.detail === 0;
    overlayDown = false;
    if (!paused || mouseStartPending || !fromHere) return;
    sfx.start();
    if (input.usingTouch) { enterFullscreenLandscape(); resume(); return; }
    mouseStartPending = true;
    void requestPointerLockSafe(canvas).then(() => { if (mouseStartPending) resume(); });
  });
  if (testMode) overlay.classList.add('hidden');
  else input.lockOnClick = false;
  document.addEventListener('pointerlockchange', () => {
    // Tafel offen: Maus wird für die Knöpfe freigegeben, das ist keine Pause
    if (!document.pointerLockElement && !testMode && !paused && panel === 'none' && !skyMap.isOpen && defeatTimer < 0) showPause();
  });
  const handlePause = (dt: number): boolean => {
    if (settingsMenu.isOpen) { settingsMenu.update(dt, input); return true; }
    if (paused) {
      if (input.pressed('pause')) { resume(); return true; }
      const down = input.pressed('menuDown'), up = input.pressed('menuUp');
      if (down !== up) { const n = pauseCount(); pauseNav = true; pauseSel = (pauseSel + (down ? 1 : n - 1)) % n; showPauseFocus(); sfx.click(); }
      if (input.pressed('confirm')) {
        if (pauseSel === 1) { sfx.start(); openSettings(); } else if (pauseSel === 2) pauseAbortReplay(); else resume();
        return true;
      }
    } else if (input.pressed('pause')) {
      showPause();
      if (document.pointerLockElement) document.exitPointerLock();
      return true;
    }
    return false;
  };

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  const castDistance = (o: THREE.Vector3, d: THREE.Vector3, max: number) => {
    ray.origin = { x: o.x, y: o.y, z: o.z };
    ray.dir = { x: d.x, y: d.y, z: d.z };
    // zu Fuß ohne Felskegel (Verhalten wie M1/M2), im Gleiter mit
    const hit = world.castRay(ray, max, true, undefined, mode === 'glider' ? undefined : FOOT_QUERY_GROUPS, player.collider);
    return hit ? hit.timeOfImpact : max;
  };

  // ---------- Hilfen ----------
  const feet = new THREE.Vector3();
  const footOffset = P.halfHeight + P.radius;
  const updateFeet = () => { player.getPosition(feet); feet.y -= footOffset; return feet; };
  const nearestSocket = (anyMode = false): number => {
    if (player.dead || (mode !== 'foot' && !anyMode)) return -1;
    updateFeet();
    let best = -1, bestD = Infinity;
    for (const sv of baseView.sockets) {
      const d = socketReach(feet.x, feet.y, feet.z, sv.bottom.x, sv.bottom.y, sv.bottom.z);
      if (d >= 0 && d < bestD) { best = sv.id; bestD = d; }
    }
    return best;
  };
  const isReadyTurret = (id: number) => { const s = sim.sockets[id]; return !!s && s.state === 'ready' && s.type === 'turret'; };
  const readyTurrets = () => sim.sockets.filter((s) => s.state === 'ready' && s.type === 'turret').map((s) => s.id);
  const onHome = () => onHomeIsland(player.position.x, player.position.z, island.edge);
  const relicName = (type: BuildingType, variant: Variant) => `${VARIANT_NAMES[variant]}-${BUILDING_NAMES[type]}`;

  const hintTimes = new Map<string, number>();
  let realClock = 0;
  /** Kurzer Hinweis als Toast, höchstens einmal je cooldown (Echtzeit). */
  const hint = (text: string, cooldown: number = TUNING.ui.hintCooldown) => {
    const last = hintTimes.get(text);
    if (last !== undefined && realClock - last < cooldown) return;
    hintTimes.set(text, realClock);
    hud.toast(text);
  };

  // ---------- Turm ----------
  const enterTurret = (id: number) => {
    const t = baseView.turret(id);
    if (!t || !isReadyTurret(id)) return;
    closeOverlays();
    rig.startTransition();
    mode = 'turret';
    activeTurret = id;
    activeTurretObj = t;
    player.mesh.visible = false;
    turretHot = t.isOverheated;
    sfx.mount();
  };
  const exitTurret = () => {
    const t = activeTurretObj;
    rig.startTransition();
    mode = 'foot';
    if (t) {
      player.setPosition(t.exitPoint(island.heightAt));
      rig.yaw = t.state.aimYaw;
    }
    rig.pitch = TUNING.camera.restPitch;
    player.mesh.visible = true;
    sfx.mount();
  };

  // ---------- Gleiter ----------
  /** Figur nah genug am Gleiter am Steg (M3 6.1: ≤ boardRange horizontal, ≤ boardMaxHeight Höhenunterschied) */
  const nearGlider = (): boolean => {
    if (player.dead || mode !== 'foot' || glider.state !== 'docked') return false;
    updateFeet();
    const f = glider.f;
    return Math.hypot(feet.x - f.x, feet.z - f.z) <= GL.boardRange + 1e-6 && Math.abs(feet.y - (f.y - GL.rideHeight)) <= GL.boardMaxHeight;
  };
  /** Steg-Bereich (Hinweis beim Nachbau) */
  const nearPad = (): boolean => {
    if (player.dead || mode !== 'foot') return false;
    const p = player.position;
    return Math.hypot(p.x - glider.f.x, p.z - glider.f.z) <= GL.boardRange + GL.padHintExtra;
  };
  let nearGliderNow = false;
  /** M3.1 5: Halten von E/Y am Steg (≥ 0 = läuft, Echtzeit) */
  let gliderHoldT = -1;
  /** M9 8.2: Krampe lösen – Gebäude in Reichweite mit festgekrallter Krampe (−1 = keins), Halten von E (≥ 0 = läuft, Echtzeit) */
  let clampNear = -1;
  let clampHoldT = -1;
  let clampStutterT = 0;
  const nearClamped = (): number => {
    if (player.dead || mode !== 'foot' || combat.latchCount() === 0) return -1;
    updateFeet();
    const C = TUNING.enemies.clamp;
    let best = -1, bestD = Infinity;
    for (const sv of baseView.sockets) {
      const s = sim.sockets[sv.id];
      if (s.clamps <= 0 || s.state !== 'ready' || !s.type) continue;
      // Korrekturrunde 4c (QA L1): Abstand im Raum zum Gebäude-Zylinder – auch vom Dach, aus der Luft (Jetpack) und am Schlot
      const col = TUNING.build.buildings[s.type].collider;
      const dh = Math.max(0, Math.hypot(feet.x - sv.bottom.x, feet.z - sv.bottom.z) - buildingStats(s.type, s.variant!).collider.radius);
      const y0 = sv.bottom.y, y1 = y0 + TUNING.build.socketHeight + col.height;
      const dv = feet.y < y0 ? y0 - feet.y : feet.y > y1 ? feet.y - y1 : 0;
      const d = Math.hypot(dh, dv);
      if (d <= C.freeRange && d < bestD) { bestD = d; best = sv.id; }
    }
    return best;
  };
  const orderGlider = () => {
    const rebuild = sim.glider.state === 'rebuilding';
    if (!sim.orderGlider()) return false;
    sfx.woodClick();
    hud.toast(rebuild ? `Nachbau läuft · ${sim.gliderShop().rebuildCost} E` : 'Gleiter wird repariert');
    return true;
  };
  /** M3.1 8: Erst-Hinweis zur Nick-Richtung beim ersten Gleiterstart je Gerät */
  const PITCH_HINT_KEY = 'driftholm.hint.gliderPitch';
  /**
   * Nachbesserung 2 (F5): sofort beim Einsteigen (vor der Warteschlange; ein gerade sichtbarer Toast kommt danach), nur solange
   * man im Gleiter sitzt (beim Aussteigen ausgeblendet, aus der Warteschlange verworfen); der Gerät-Schlüssel wird erst beim
   * tatsächlichen Anzeigen gesetzt.
   */
  let pitchHintText = '';
  const gliderPitchHint = () => {
    try { if (localStorage.getItem(PITCH_HINT_KEY)) return; } catch { return; }
    const stick = input.usingTouch || input.usingGamepad ? 'Stick' : 'Maus';
    pitchHintText = `${stick} hoch = Nase ${glider.invertPitch ? 'runter' : 'hoch'} · umstellbar im Pausemenü`;
    toastNow({ text: pitchHintText, time: GL.pitchHintTime, when: () => mode === 'glider', onShow: () => { try { localStorage.setItem(PITCH_HINT_KEY, '1'); } catch { /* ohne Speicher */ } } });
  };
  const enterGlider = (): boolean => {
    if (!glider.board()) return false;
    gliderPitchHint();
    closeOverlays();
    rig.startTransition(GL.boardCamTime);
    rig.resetGlider();
    mode = 'glider';
    player.mesh.visible = false;
    input.mouseStick.x = input.mouseStick.y = 0;
    sfx.click();
    return true;
  };
  /** Figur verlässt den Gleiter: an einer Stelle (Abspringen/Auswurf) oder neben dem Steg (Landung, Niederlage). */
  const leaveGlider = (at: { x: number; y: number; z: number } | null, vel: { x: number; y: number; z: number } | null) => {
    glider.dismount();
    mode = 'foot';
    // Gleiter-Hinweis gilt nur im Gleiter (F5)
    if (pitchHintText && hud.toastText === pitchHintText) hud.hideToast();
    for (let i = toastQueue.length - 1; i >= 0; i--) if (toastQueue[i].when && !toastQueue[i].when!()) toastQueue.splice(i, 1);
    rig.startTransition();
    player.mesh.visible = true;
    const A = GL.autopilot;
    let x: number, y: number, z: number;
    if (at) { x = at.x; y = at.y; z = at.z; }
    else {
      const side = { x: -padU.z, z: padU.x };
      x = launchPad.foot.x + padU.x * A.exitAlong + side.x * A.exitSide;
      z = launchPad.foot.z + padU.z * A.exitAlong + side.z * A.exitSide;
      y = island.heightAt(x, z) + footOffset + 0.05;
    }
    const g = glider.world.groundAt(x, z);
    if (g !== null) y = Math.max(y, g + footOffset + 0.1);
    player.setPosition({ x, y, z });
    if (vel) { player.state.vx = vel.x; player.state.vy = vel.y; player.state.vz = vel.z; }
    player.state.fuel = TUNING.jetpack.fuelMax;
    rig.yaw = at ? glider.f.yaw : glider.yawIn;
    rig.pitch = TUNING.camera.restPitch;
    sfx.setGlider(false, 0);
  };
  /** Sofort aussteigen und Gleiter an den Steg (Niederlage, Neustart, Laden, Debug). */
  const forceDockGlider = () => {
    if (mode === 'glider') leaveGlider(null, null);
    glider.sync();
  };
  const gliderBail = () => {
    if (!glider.canBail()) { hint('Zum Abspringen tief über die Insel fliegen'); sfx.deny(); return false; }
    const f = glider.f;
    const at = { x: f.x, y: f.y - GL.bailDrop, z: f.z };
    const k = GL.bailSpeedFactor;
    const vel = { x: glider.vx * k, y: glider.vy * k, z: glider.vz * k };
    glider.bail();
    leaveGlider(at, vel);
    hint('Gleiter fliegt allein zum Steg');
    return true;
  };
  let spareGliderEvents: typeof glider.events = [];
  let smokeTimer = 0;
  const gliderFwd = { x: 0, y: 0, z: 0 };
  const gliderVel = { x: 0, y: 0, z: 0 };
  const handleGliderEvents = () => {
    if (!glider.events.length) return;
    const evs = glider.events;
    glider.events = spareGliderEvents;
    spareGliderEvents = evs;
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      switch (e.kind) {
        case 'collision':
          if (mode === 'glider') { sfx.gliderBump(); shake(GL.shakePerHit * 2); haptic('gliderBump'); }
          burstAt('wood', e.x, e.y, e.z, GL.fx.bump.n, GL.fx.bump.speed);
          break;
        case 'launched': sfx.launch(); break;
        case 'landed':
          if (e.pilot && mode === 'glider') { leaveGlider(null, null); sfx.gliderLand(); }
          deliverHooked();
          saveDirty = true;
          break;
        case 'docked': deliverHooked(); saveDirty = true; break;
        case 'autopilotCancelled': hint('Autopilot aus'); break;
        case 'destroyed': {
          const sp = spatial(e.x, e.y, e.z);
          sfx.explosion(Math.min(sp.dist, GL.fx.destroySoundDist), sp.pan, true);
          burstAt('fire', e.x, e.y, e.z, C.burstBomber, GL.fx.destroyFire.speed);
          burstAt('wood', e.x, e.y, e.z, GL.fx.destroyWood.n, GL.fx.destroyWood.speed);
          if (e.pilot && mode === 'glider') {
            leaveGlider({ x: e.x, y: e.y, z: e.z }, { x: e.vx * GL.bailSpeedFactor, y: GL.ejectUpSpeed, z: e.vz * GL.bailSpeedFactor });
            shake(GL.fx.destroyShake);
          }
          // endStep hat den Nachbau dieses Schritts schon eingeordnet: wartet er (Kampf, kein Auftrag), folgt er nach der Welle
          hud.toast(sim.glider.held ? 'Gleiter zerstört – Nachbau nach der Welle' : `Gleiter zerstört – Nachbau am Steg (${sim.gliderShop().rebuildCost} E)`);
          // M5 6.2: Treibgut am Haken segelt an seinen Platz zurück
          wreck.release(); cargo.release(); updraft.release();
          // M9 7.3: Glutkerne am Haken sinken am Schirm ab
          mission.cores.hookLost(e.x, e.y, e.z);
          saveDirty = true;
          break;
        }
        default: break;
      }
    }
    evs.length = 0;
  };

  // ---------- Bauansicht ----------
  const V = TUNING.build.view;
  const socketTops: V3[] = baseView.sockets.map((sv) => ({ x: sv.bottom.x, y: sv.top, z: sv.bottom.z }));
  const viewFocus = { x: 0, y: 0, z: 0 };
  let viewYaw = 0;
  let viewHeight: number = V.height;
  let viewCam: V3 = { x: 0, y: 0, z: 0 };
  const points: P2[] = socketTops.map(() => ({ x: -1e4, y: -1e4 }));
  const center: P2 = { x: 0, y: 0 };
  let marks: Mark[] = sim.sockets.map(() => 'free' as Mark);
  let selectable: boolean[] = marks.map(() => false);
  let order: number[] = [];

  const toPx = (q: { x: number; y: number } | null, out: P2) => {
    if (!q) { out.x = out.y = -1e4; return out; }
    out.x = (q.x + 1) / 2 * innerWidth;
    out.y = (1 - q.y) / 2 * innerHeight;
    return out;
  };
  /** Kamera-Ziel vor dem Einpassen (Inselmitte, zur Figur hin verschoben) */
  const viewBaseFocus = { x: 0, y: 0, z: 0 };
  /** Touch-Bedienflächen der Bauansicht (CSS-px), die keinen Sockel-Marker verdecken dürfen (B13). */
  // #toast: Toast-Band der Bauansicht (style.css body.touch-mode #hud.view #toast, feste Breite, min. eine Zeile hoch, auch
  // unsichtbar vermessen) – seit die Energie-Weiche oben links Platz belegt, dürfen Sockel nicht unter den Toast rücken
  const TOUCH_BLOCKERS = ['#belt', '.store-tab', '#energy', '.time-switch', '.tbtn-pause', '.tbtn-cancel', '.tbtn-confirm', '.tbtn-drop', '#view-info', '#prio', '#toast'];
  const touchBlockers = (): PxRect[] => {
    const out: PxRect[] = [];
    for (const sel of TOUCH_BLOCKERS) {
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) continue;
      const b = el.getBoundingClientRect();
      if (b.width > 0 && b.height > 0 && getComputedStyle(el).display !== 'none') out.push({ x: b.x, y: b.y, w: b.width, h: b.height });
    }
    return out;
  };
  const computeViewPoints = () => {
    const aspect = innerWidth / innerHeight;
    const fit = input.usingTouch
      ? fitViewPx(viewBaseFocus, viewYaw, innerWidth, innerHeight, socketTops, touchBlockers())
      : fitView(viewBaseFocus, viewYaw, aspect, socketTops, V.safeDesktop);
    viewHeight = fit.height;
    viewFocus.x = fit.focus.x; viewFocus.y = fit.focus.y; viewFocus.z = fit.focus.z;
    viewCam = viewCameraPosition(viewFocus, viewYaw, viewHeight);
    socketTops.forEach((pt, i) => toPx(projectView(pt, viewCam, viewYaw, V.pitchDeg, V.fov, aspect), points[i]));
    toPx(projectView({ x: 0, y: viewBaseFocus.y, z: 0 }, viewCam, viewYaw, V.pitchDeg, V.fov, aspect), center);
  };
  /** M4 4.2: Leiste der Bauansicht – Gürtel oder Truhe (nur mit fertigem Truhenhaus) */
  let viewStore: 'belt' | 'vault' = 'belt';
  const viewSlots = () => (viewStore === 'vault' ? sim.vault.slots : sim.belt.slots);
  const viewKey = () => viewSlots()[view.relicSlot]?.key ?? null;
  /** M4 3.2: gesperrter Gürtelplatz → Hinweis (mit Sperrfrist), Doppelklopfen */
  const lockedHint = (i: number) => {
    hint(`Platz ${i + 1} gesperrt – Kniff „${kniffName('beltSlot')}“ an der Werkbank`, TUNING.belt.lockedHintCooldown);
    sfx.deny();
  };
  /** Bauansicht: Leiste Gürtel ↔ Truhe umschalten */
  const toggleViewStore = () => {
    if (viewStore === 'belt' && sim.vaultSocket() < 0) { hint('Kein Truhenhaus'); sfx.deny(); return; }
    viewStore = viewStore === 'belt' ? 'vault' : 'belt';
    const sl = viewSlots();
    const first = sl.findIndex((x) => !!x);
    view.relicSlot = first >= 0 ? first : 0;
    if (viewStore === 'belt') sim.belt.selected = view.relicSlot;
    refreshMarks(true);
    sfx.woodClick();
  };
  /** Signatur der Markierungen (Relikt-Art + Zustand je Sockel) – Neuberechnung nur bei Zustandswechsel (Review R7). */
  let marksSig = -1, marksKey: string | null = null;
  const refreshMarks = (force = false) => {
    const p = player.position;
    const key = viewKey();
    const sig = marksSignature(sim, key, p.x, p.z);
    if (!force && sig === marksSig && key === marksKey) return;
    marksSig = sig; marksKey = key;
    marks = socketMarks(sim, key, { x: p.x, z: p.z });
    selectable = marks.map((m) => m === 'free');
    order = clockwiseOrder(points, center, selectable);
    if (view.socket >= 0 && !selectable[view.socket]) view.socket = -1;
    if (view.socket < 0 && order.length > 0) view.socket = initialSelection(sim, marks, { x: p.x, z: p.z });
  };

  /** Bauansicht öffnen (Spezifikation 5.3). preferred = vorgewählter Sockel (E am leeren Sockel). */
  const openBuildView = (slot: number, preferred = -1): boolean => {
    if (mode !== 'foot' || player.dead || view.open) return false;
    if (!onHome()) { hint('Nur auf deiner Insel'); sfx.deny(); return false; }
    if (menu.open) closeMenu();
    hold.cancel();
    sim.belt.selected = slot;
    viewYaw = rig.yaw;
    const p = player.position;
    const k = V.focusTowardPlayer;
    viewBaseFocus.x = p.x * k; viewBaseFocus.z = p.z * k;
    viewBaseFocus.y = socketTops.reduce((a, s) => a + s.y, 0) / socketTops.length;
    view.openWith(slot, -1, { x: innerWidth / 2, y: innerHeight / 2 });
    // Touch: Bedienflächen der Bauansicht sofort einblenden, damit die Kamera sich an ihre tatsächliche Lage anpasst
    if (input.usingTouch) updateHud(0, null);
    computeViewPoints();
    const pk = viewKey();
    marks = socketMarks(sim, pk, { x: p.x, z: p.z });
    view.socket = initialSelection(sim, marks, { x: p.x, z: p.z }, preferred);
    refreshMarks(true);
    if (view.socket >= 0) view.cursor = { x: points[view.socket].x, y: points[view.socket].y };
    rig.startTransition(V.transitionTime);
    const auto = V.autoSlow as string;
    if ((auto === 'always' || (auto === 'combat' && enemiesActive())) && timeCtl.step !== 'slow') {
      // nur, wenn die Zeitlupe tatsächlich angeht (Zeitreserve, 6.6)
      if (timeCtl.set('slow')) {
        sfx.setTimeStep('slow');
        view.autoSlowed = true;
      }
    }
    sfx.woodClick();
    return true;
  };
  const closeBuildView = () => {
    if (!view.open) return;
    view.close();
    viewStore = 'belt';
    rig.startTransition(V.transitionTime);
    if (view.autoSlowed && !view.userChangedTime) { timeCtl.set('normal'); sfx.setTimeStep('normal'); }
    view.autoSlowed = false;
  };
  /** M2: keine Gegner. */
  const enemiesActive = () => mission.enemiesActive;

  // ---------- M3.1: Energie-Vorrang ----------
  const PRI = TUNING.energy.priority;
  /** Hinweis „[T] Zeitlupe · [V] Vorrang“ schon gezeigt (einmal je Mission) */
  let prioHintShown = false;
  /** Hinweis wartet in der Toast-Warteschlange (noch nicht gezeigt) – Markierung des Eintrags */
  const PRIO_HINT_TAG = 'prioHint';
  const prioHintQueued = () => toastQueue.some((q) => q.tag === PRIO_HINT_TAG);
  let prioHintText = '';
  let prioHintUntil = -1;
  /** M4 Nachbesserung B1: Sturmkante-Hinweis zum Vorrang (einmal je Missionsbeginn) und „Überladung ermüdet“ (einmal je Mission) */
  let stormHintShown = false;
  let fatigueToasted = false;
  /** Drossel-Toast je Kreis und Welle, Klang-Sperre je Kreis (Echtzeit) */
  const prioToasted = [false, false, false];
  const prioSoundAt = [-1e9, -1e9, -1e9];
  let warnTickTimer = 0;
  /** Herzstein-Erinnerung in dieser Ruhephase schon gezeigt */
  let heartReminded = false;
  /** M4 2.4: „Werkbank: n Kniffe bereit“ in dieser Ruhe schon gezeigt bzw. ausgelassen (erste Ruhe nach „Kniff gelernt“) */
  let benchToasted = false;
  let benchSkipCalm = false;
  /** Echtzeit des letzten „Gürtel voll – Relikt zur Truhe“ (Fund-Toast im selben Schritt entfällt) */
  let vaultHintAt = -1;
  /** Werkbank-Feilen (Echtzeit-Takt, Simulationszeit) */
  let benchFileTimer = 0;
  /** Kap. 26 (a): laufende Ladungsbindung schon angesagt (zurück, sobald sie endet) */
  let bindAnnounced = false;
  const prioKey = () => (input.usingTouch ? '' : ` [${kt('priorityNext')}]`);
  /**
   * Rückmeldung zum Umschalten: Klang und sofort ein kurzer Toast. Ein gerade sichtbarer anderer Toast geht dabei nicht verloren:
   * er rückt an den Anfang der Warteschlange und kommt danach noch einmal (früher überschrieben).
   */
  const announcePriority = () => {
    sfx.leverClack();
    const text = `Vorrang: ${CIRCLE_NAMES[sim.priority]}`;
    for (let i = toastQueue.length - 1; i >= 0; i--) if (toastQueue[i].text.startsWith('Vorrang: ')) toastQueue.splice(i, 1);
    toastNow({ text, time: PRI.switchToastTime }, (cur) => !cur.startsWith('Vorrang: '));
    saveDirty = true;
    // im Kampf gilt im Speicher der Checkpoint (doSave schreibt dort nicht): Stellung dort nachtragen (F3, Neuladen im Kampf)
    if (store && saveEnabled && sim.checkpoint && sim.mission.phase !== 'calm' && sim.mission.phase !== 'won') saveCheckpoint();
  };
  /**
   * Kap. 26 (a) Ladungsbindung: Umschalten abgewiesen – Klang und Toast mit der Restzeit (Vorrang bleibt Wartung, bis der Funke
   * „gebunden“ ist).
   */
  const announceBound = () => {
    sfx.deny();
    const text = `Ladungsbindung – Wartung hält noch ${Math.max(1, Math.ceil(sim.chargeBind))} s`;
    for (let i = toastQueue.length - 1; i >= 0; i--) if (toastQueue[i].text.startsWith('Ladungsbindung')) toastQueue.splice(i, 1);
    toastNow({ text, time: PRI.switchToastTime }, (cur) => !cur.startsWith('Ladungsbindung') && !cur.startsWith('Vorrang: '));
  };
  const setPriority = (c: EnergyCircle): boolean => {
    if (c !== sim.priority && !sim.setPriority(c)) { announceBound(); return false; }
    sim.setPriority(c); announcePriority(); return true;
  };
  /** V / View weiterschalten, Symbol antippen/anklicken wählt direkt – in allen Modi, nicht in Pause/Tafeln (Aufrufer). */
  const handlePriority = () => {
    if (input.pressed('priorityNext')) { const p0 = sim.priority; sim.cyclePriority(); if (sim.priority === p0 && sim.chargeBind > 0) announceBound(); else announcePriority(); }
    if (input.pressed('priorityDefense')) setPriority('defense');
    if (input.pressed('priorityShield')) setPriority('shield');
    if (input.pressed('priorityMaintenance')) setPriority('maintenance');
  };
  /** M5 9.4: Fahrthebel – C / R3 / Hebel-Knopf: Treiben → Fahrt → Volle Fahrt → Treiben (alle Modi; nicht in Pause/Tafeln) */
  const handleDrive = () => {
    if (!input.pressed('driveNext')) return;
    if (!voyage.driveUnlocked) return;
    const i = DRIVE_STAGES.indexOf(voyage.drive);
    sim.setDrive(DRIVE_STAGES[(i + 1) % DRIVE_STAGES.length]);
    sfx.leverClack();
    hud.toast(`Fahrthebel: ${TUNING.travel.drive.names[voyage.drive]}`, TUNING.travel.drive.toastTime);
    saveDirty = true;
    // Review R5: im Kampf gilt im Speicher der Checkpoint – Stellung dort nachtragen (wie der Vorrang, F3)
    if (store && saveEnabled && sim.checkpoint && sim.mission.phase !== 'calm' && sim.mission.phase !== 'won') saveCheckpoint();
  };
  hud.onDrivePress = (down) => {
    if (down && !input.usingTouch && input.pointerLocked) return;
    input.simulate(TOUCH_CODES.drive, down);
  };
  const PRIO_CODES: Record<EnergyCircle, string> = { defense: TOUCH_CODES.prioDefense, shield: TOUCH_CODES.prioShield, maintenance: TOUCH_CODES.prioMaint };
  hud.onPrioPress = (c, down) => {
    // Maus: nur bei freiem Zeiger (gesperrter Zeiger klickt ins Spiel); Touch immer
    if (down && !input.usingTouch && input.pointerLocked) return;
    input.simulate(PRIO_CODES[c], down);
  };
  hud.onHeartTap = () => {
    if (paused || panel !== 'none' || mode !== 'foot' || player.dead) return;
    updateFeet();
    if (Math.hypot(feet.x, feet.z) - HT.radius <= TUNING.maintenance.heartMedalRange) openHeartMenu();
    else hint('Herzstein: zur Inselmitte gehen');
  };
  const throttleText = (c: EnergyCircle, rank: number) => rank === 1 ? `${CIRCLE_NAMES[c]} gedrosselt – Speicher leer` : `${CIRCLE_NAMES[c]} gedrosselt – unter ${Math.round(PRI.floors[rank - 1] * 100)} %`;
  const onCircleEvent = (e: SimEvent) => {
    if (e.kind !== 'circleThrottled' && e.kind !== 'circleRecovered') return;
    const i = CIRCLES.indexOf(e.circle);
    if (realClock - prioSoundAt[i] >= PRI.soundCooldown) { prioSoundAt[i] = realClock; sfx.throttle(i, e.kind === 'circleThrottled'); }
    if (e.kind !== 'circleThrottled') return;
    if (!prioToasted[i]) { prioToasted[i] = true; queueToast(throttleText(e.circle, e.rank)); }
    if (!prioHintShown && !prioHintQueued()) {
      // „einmal je Mission“ gilt erst als verbraucht, wenn der Hinweis tatsächlich zu sehen war (F4)
      const text = input.usingTouch ? 'Zeitlupe · Symbol antippen' : `[${kt('timeSlow')}] Zeitlupe · [${kt('priorityNext')}] Vorrang wechseln`;
      queueToast(text, PRI.hintTime, false, { tag: PRIO_HINT_TAG, when: () => sim.inCombat, onShow: () => { prioHintShown = true; prioHintText = text; prioHintUntil = realClock + PRI.hintTime; } });
    }
  };

  const selectViewSocket = (id: number) => {
    if (id < 0 || id === view.socket) return;
    view.socket = id;
    view.touched = -1;
    sfx.tick();
  };
  const setViewRelic = (slot: number) => {
    if (slot < 0 || slot === view.relicSlot) return;
    view.relicSlot = slot;
    if (viewStore === 'belt') sim.belt.selected = slot;
    refreshMarks();
    sfx.woodClick();
  };
  const viewDeny = () => { view.denyTimer = V.denyShakeTime; sfx.deny(); };
  const viewConfirm = () => {
    if (!view.canConfirm) return;
    const slot = viewSlots()[view.relicSlot];
    if (!slot || view.socket < 0) { viewDeny(); return; }
    const k = parseRelicKey(slot.key)!;
    const p = player.position;
    if (!sim.build(view.socket, k.type, k.variant, { player: { x: p.x, z: p.z }, fromVault: viewStore === 'vault' })) { viewDeny(); return; }
    sfx.thunk();
    if (!V.stayOpenAfterBuild) closeBuildView();
    else refreshMarks();
  };
  const viewDrop = () => {
    const slot = view.relicSlot;
    // M4 4.2: mit Truhenhaus heißt „Ablegen“ Einlagern bzw. (Truhen-Leiste) Auslagern
    if (viewStore === 'vault') {
      const r = sim.unstoreRelic(slot);
      if (r === 'ok') { sfx.plop(); refreshMarks(true); return; }
      if (r === 'full') hint('Gürtel voll');
      viewDeny(); return;
    }
    if (!sim.belt.slots[slot]) { viewDeny(); return; }
    if (sim.vaultSocket() >= 0) {
      const r = sim.storeRelic(slot);
      if (r === 'ok') { sfx.plop(); refreshMarks(true); return; }
      // Truhe voll: Doppelklopfen + Grund, dann wie bisher auf den Boden
      if (r === 'full') { hint('Truhe voll'); sfx.deny(); }
    }
    if (!player.state.grounded || !onHome()) { hint('Nur stehend auf deiner Insel ablegen'); viewDeny(); return; }
    const p = player.position, f = player.facingYaw, d = TUNING.belt.dropForward;
    sim.drop(slot, p.x - Math.sin(f) * d, p.y + TUNING.belt.dropHeight, p.z - Math.cos(f) * d);
    refreshMarks();
  };

  // ---------- Gebäudemenü ----------
  let menuRowsCache: MenuRow[] = [];
  /** Zeilen nur bei Zustandswechsel neu bauen (Review R7): Sockel, Zustand, an/aus, Reparatur, gerundete HP/Kosten. */
  const menuSigParts: (string | number | boolean | null)[] = [];
  const refreshMenuRows = (s: (typeof sim.sockets)[number], force = false) => {
    const P = menuSigParts;
    P.length = 0;
    P.push(s.id, s.state, s.type, s.variant, s.on, s.repairing, Math.round(s.hp), Math.round(s.drawn), s.auto, s.held);
    let same = !force && P.length === menuLast.length;
    for (let i = 0; same && i < P.length; i++) if (P[i] !== menuLast[i]) same = false;
    if (same) return;
    menuLast.length = 0; menuLast.push(...P);
    menuRowsCache = menuRows(s, sim, false);
  };
  const menuLast: (string | number | boolean | null)[] = [];
  const openMenu = (socket: number, byHold: boolean) => {
    const s = sim.sockets[socket];
    if (!s || s.state === 'empty' || s.state === 'demolishing') return;
    menu.openAt(socket, byHold);
    refreshMenuRows(s, true);
    sfx.paper();
  };
  const closeMenu = () => { if (menu.open) { menu.close(); sfx.woodClick(); } };
  /** Herzstein-Menü (M3 2): Zeilen nur bei Änderung neu bauen */
  const heartRowsSig = new Sig();
  const heartInput: HeartMenuInput = { heartHp: 0, heartRepairing: false, heartRepairCost: () => sim.heartRepairCost(), progress: sim.progress, inCombat: false };
  /** Auftrag in die Änderungsprüfung (ohne Zeichenketten – Review R4) */
  const addJobSig = (sg: Sig) => {
    const j = sim.progress.job;
    sg.add(j ? j.id : '').add(j ? j.level : 0).add(j ? Math.round(j.progress * 100) : 0).add(j ? j.held : false).add(j ? Math.round(j.drawn) : 0);
  };
  const refreshHeartRows = (force = false) => {
    const hi = heartInput;
    const sg = heartRowsSig.begin().add(Math.round(sim.heartHp)).add(sim.heartRepairing).add(Math.round(sim.heartRepairCost()));
    addJobSig(sg);
    const ev = sim.voyage.trip?.event;
    const contShown = !!ev && sim.voyage.trip!.status === 'event' && (ev.kind === 'wreck' || ev.kind === 'trader');
    const contWhy = contShown ? continueReason() : '';
    sg.add(contShown).add(contWhy).add(heartConfirm).add(contShown && ev!.kind === 'wreck' ? wreck.outside() : 0);
    if (!sg.add(sim.progress.readyMask()).add(sim.inCombat).add(sim.mission.phase).add(mission.id).add(sim.voyage.trip ? Math.round(sim.voyage.trip.dist / sim.voyage.trip.length * 100) : -1).end() && !force) return;
    const nOut = contShown && ev!.kind === 'wreck' ? wreck.outside() : 0;
    hi.cont = contShown ? { reason: contWhy, sub: nOut > 0 ? `${nOut} Bergegut draußen` : '' } : null;
    hi.confirm = heartConfirm && contShown ? `Noch ${nOut} ${nOut === 1 ? 'Bergegut' : 'Bergegüter'} draußen` : null;
    hi.heartHp = sim.heartHp; hi.heartRepairing = sim.heartRepairing; hi.progress = sim.progress; hi.inCombat = sim.inCombat;
    hi.phase = sim.mission.phase;
    // M5 3.1: „Himmelskarte“ bzw. unterwegs „Fahrt: Lichtbank · 62 %“
    const tr = sim.voyage.trip;
    hi.mapLabel = tr ? `Fahrt: ${nodeName(tr.to)} · ${Math.round(Math.max(0, Math.min(1, tr.dist / tr.length)) * 100)} %` : 'Himmelskarte';
    hi.mapSub = tr ? 'Karte ansehen' : '';
    menuRowsCache = heartMenuRows(hi);
  };
  const openHeartMenu = () => {
    heartConfirm = false;
    menu.openAt(HEART_MENU, false);
    refreshHeartRows(true);
    sfx.paper();
  };
  /** Werkbank-Tafel (M4 2.4): gleiche Bedienung wie das Gebäudemenü, Kennung WORKBENCH */
  let benchPage = 0;
  const benchSig = new Sig();
  const refreshBenchRows = (force = false) => {
    const sg = benchSig.begin();
    addJobSig(sg);
    if (!sg.add(sim.progress.readyMask()).add(sim.inCombat).add(benchPage).end() && !force) return;
    menuRowsCache = workbenchRows(sim.progress, sim.inCombat, benchPage);
    if (menu.hovered >= menuRowsCache.length) menu.hovered = menuRowsCache.length - 1;
  };
  const openWorkbench = () => {
    if (sim.inCombat && TUNING.progress.holdInCombat) { hint('Werkbank ruht im Kampf'); sfx.deny(); return false; }
    if (view.open) closeBuildView();
    menu.openAt(WORKBENCH, false);
    benchPage = 0;
    refreshBenchRows(true);
    sfx.paper();
    return true;
  };
  const refreshAnyMenu = () => {
    if (menu.socket === WORKBENCH) refreshBenchRows();
    else if (menu.socket === HEART_MENU) refreshHeartRows();
    else if (menu.socket === TRADER) refreshTraderRows();
    else refreshMenuRows(sim.sockets[menu.socket]);
  };
  const execMenuRow = (index: number) => {
    const rows = menuRowsCache;
    const a = menu.confirm(rows, index);
    const id = menu.socket;
    if (a.kind === 'deny') { sfx.deny(); return; }
    if (a.kind === 'arm') { sfx.deny(); return; }
    if (a.kind !== 'exec') return;
    if (id === TRADER) { execTrader(a.id, rows[index]); return; }
    switch (a.id) {
      case 'workbench': openWorkbench(); break;
      case 'continue': doContinue(); break;
      case 'confirmGo': doContinue(true); break;
      case 'back': heartConfirm = false; menu.hovered = 0; refreshHeartRows(true); sfx.woodClick(); break;
      case 'kniff': {
        const k = rows[index]?.kniff;
        if (k && sim.startKniff(k)) { sfx.woodClick(); if (TUNING.progress.workbench.closeOnStart) closeMenu(); else refreshBenchRows(true); }
        else sfx.deny();
        break;
      }
      case 'jobCancel': sim.cancelKniff(); sfx.woodClick(); refreshBenchRows(true); break;
      case 'more': benchPage++; menu.hovered = 0; refreshBenchRows(true); sfx.paper(); break;
      case 'map': closeMenu(); openMap(); break;
      case 'enter': closeMenu(); enterTurret(id); break;
      case 'toggle': if (sim.sockets[id]?.type === 'vent') sim.toggleVent(id); else { sim.togglePylon(id); sfx.woodClick(); } break;
      case 'repair': if (id === HEART_MENU) sim.repairHeart(); else sim.repair(id); sfx.woodClick(); break;
      case 'auto': sim.setTurretAuto(id, !sim.sockets[id].auto); sfx.woodClick(); saveDirty = true; break;
      case 'demolish': case 'cancel': sim.demolish(id); closeMenu(); break;
      case 'close': closeMenu(); break;
    }
  };
  hud.onMenuRow = (i) => { if (menu.open && !paused) execMenuRow(i); };
  // Übungsballons: Schüsse treffen sie über die Kampf-Simulation (nur in calm/won sichtbar, M3 4.1)
  const segA = new THREE.Vector3(), segB = new THREE.Vector3();
  combat.extraHit = (ax, ay, az, bx, by, bz) => {
    // M9 10.3: Treffer auf die geschlossene Glocke prallen ab – Funkenspritzer als Rückmeldung
    const F = mission.forge;
    if (F.alive) {
      const t = F.castHull(ax, ay, az, bx, by, bz, 0, forgeN);
      if (t >= 0) {
        F.deflects++;
        burstAt('spark', ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, TUNING.feedback.forge.deflectSparks, 4);
        return true;
      }
    }
    if (!targets.enabled) return false;
    const hit = targets.hitTest(segA.set(ax, ay, az), segB.set(bx, by, bz));
    if (hit) { hud.showHit(); sfx.hit(); shake(TUNING.camera.shakePerHit); return true; }
    return false;
  };

  // Gleiter: Treffer (Bolzen, Bomben) und Bord-MG über die Kampf-Simulation (M3 6.3)
  combat.onGliderHit = (amount) => {
    glider.damage(amount);
    if (mode === 'glider') { shake(GL.shakePerHit); sfx.hit(); }
  };
  const gunDir = { x: 0, y: 0, z: 0 };
  glider.onShot = (ox, oy, oz, dx, dy, dz) => {
    const W = GL.gun;
    gunDir.x = dx; gunDir.y = dy; gunDir.z = dz;
    combat.aimAssist(ox, oy, oz, gunDir, input.usingGamepad || input.usingTouch ? W.aimAssistDeg : W.aimAssistDegMouse, W.speed);
    combat.fireShot(ox, oy, oz, gunDir.x, gunDir.y, gunDir.z, { source: 'glider', damage: W.damage, speed: W.speed, life: W.life, gravity: 0 });
    shotsFired++;
    sfx.gliderGun();
  };

  // Touch: Gürtelplätze antippen
  for (let i = 0; i < TUNING.belt.slotsMax; i++) {
    const el = hud.slotElement(i);
    const code = TOUCH_CODES.belt + (i + 1);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input.simulate(code, true); });
    const up = () => input.simulate(code, false);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  // M4 4.3: Reiter „Truhe/Gürtel“ an der Leiste (Touch und Maus) → Aktion viewStoreToggle
  {
    const el = hud.storeTab;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input.simulate(TOUCH_CODES.storeToggle, true); });
    const up = () => input.simulate(TOUCH_CODES.storeToggle, false);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  // ---------- Zeit ----------
  const anyPressed = (a: Action, skipPad: boolean) => input.keys[a].some((c) => input.pressedCode(c) && !(skipPad && c.startsWith('Pad')));
  let timeDenied = false;
  const setTime = (step: TimeStep) => {
    if (step === timeCtl.step) return;
    // tot / Respawn: keine Zeitlupe (sie würde nur Reserve verbrauchen)
    if (step === 'slow' && player.dead) { sfx.deny(); timeDenied = true; return; }
    if (!timeCtl.set(step, { enemiesActive: enemiesActive() })) {
      // zu wenig Zeitreserve (6.6) bzw. Schnell im Kampf (M3): Doppelklopfen, Anzeige wackelt
      sfx.deny(); timeDenied = true;
      if (step === 'slow') hint('Zeitreserve zu gering');
      else if (step === 'fast' && enemiesActive()) hint('Im Kampf kein Schnellvorlauf', TUNING.time.fastDeniedHintCooldown);
      return;
    }
    sfx.setTimeStep(step);
    sfx.timeChange(step);
    if (view.open) view.userChangedTime = true;
  };
  const handleTime = () => {
    // Gamepad im Gebäudemenü: Steuerkreuz ↑/↓ navigiert statt Zeitwechsel
    const skipPad = menu.open || skyMap.isOpen;
    if (anyPressed('timeSlow', skipPad)) setTime(timeCtl.step === 'slow' ? 'normal' : 'slow');
    if (anyPressed('timeFast', skipPad)) setTime(timeCtl.step === 'fast' ? 'normal' : 'fast');
    if (input.pressed('timeSetSlow')) setTime('slow');
    if (input.pressed('timeSetNormal')) setTime('normal');
    if (input.pressed('timeSetFast')) setTime('fast');
  };

  // ---------- Ereignisse ----------
  const tmpV = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  /** Entfernung und Stereo-Lage einer Weltposition relativ zur Kamera. */
  /** Ergebnis wird wiederverwendet (keine Allokation je Aufruf) – sofort auslesen. */
  const spatialOut = { dist: 0, pan: 0 };
  const spatial = (x: number, y: number, z: number) => {
    tmpV.set(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    const dist = tmpV.length();
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    spatialOut.pan = dist > 1e-3 ? Math.max(-1, Math.min(1, tmpV.dot(camRight) / dist)) : 0;
    spatialOut.dist = Math.max(0, Math.hypot(x - player.position.x, z - player.position.z));
    return spatialOut;
  };
  const socketPos = (id: number) => baseView.socketBottom(id);
  const handleEvent = (e: SimEvent) => {
    baseView.onEvent(e);
    relicsView.onEvent(e, player.renderPosition, socketPos);
    switch (e.kind) {
      case 'buildStart': {
        const b = socketPos(e.socket); const s = spatial(b.x, b.y, b.z); sfx.buildStart(s.dist, s.pan);
        burstAt('dust', b.x, baseView.socketTop(e.socket) + FXT.buildDust.up, b.z, FXT.buildDust.n, FXT.buildDust.speed);
        break;
      }
      case 'buildDone': {
        sfx.bell();
        haptic('built');
        {
          // M6 12.3: Messing-Funken + Ring am Boden
          const b = socketPos(e.socket), top = baseView.socketTop(e.socket);
          burstAt('brass', b.x, top + FXT.buildDone.up, b.z, FXT.buildDone.sparks, FXT.buildDone.speed);
          combatView.buildRing(b.x, top + TUNING.feedback.fx.buildDone.ringLift, b.z);
        }
        hud.toast(`Bau fertig: ${BUILDING_NAMES[e.type]}`);
        // Sicherheitsnetz: Figur aus dem Gebäude-Collider schieben
        const s = sim.sockets[e.socket];
        const col = TUNING.build.buildings[e.type].collider;
        const p = player.position;
        const out = pushOut(p.x, p.z, s.x, s.z, col.radius + P.radius, TUNING.build.pushOutMargin);
        if (out && mode === 'foot') player.setPosition({ x: out.x, y: Math.max(p.y, island.heightAt(out.x, out.z) + footOffset + 0.05), z: out.z });
        saveDirty = true;
        break;
      }
      case 'ventFlap': {
        // M9 6.3/13.2: Messing-Klack + Kettenrasseln; gespeichert mit dem nächsten Autosave (15.2)
        const b = socketPos(e.socket); const s = spatial(b.x, b.y, b.z); sfx.ventFlap(e.open, s.dist, s.pan);
        saveDirty = true;
        break;
      }
      case 'demolishStart': { const b = socketPos(e.socket); const s = spatial(b.x, b.y, b.z); sfx.demolish(s.dist, s.pan); saveDirty = true; break; }
      case 'destroyed': {
        const b = socketPos(e.socket); const s = spatial(b.x, b.y, b.z); sfx.destroyed(s.dist, s.pan);
        haptic('buildingLost');
        if (menu.open && menu.socket === e.socket) closeMenu();
        if (sim.mission.phase !== 'lost') sim.mission.stats.lost++; // Statistik ab Niederlage eingefroren
        burstAt('wood', b.x, b.y + C.fx.buildingWood.up, b.z, C.fx.buildingWood.n, C.fx.buildingWood.speed);
        if ((mode === 'turret' && e.socket === activeTurret) || e.socket === mannedLost) {
          mannedLost = -1;
          hud.toast('Turm zerstört!');
          if (mode === 'turret') exitTurret();
        }
        else hud.toast(`${BUILDING_NAMES[e.type]} zerstört`);
        saveDirty = true; break;
      }
      case 'siteDestroyed': {
        const b = socketPos(e.socket); const s = spatial(b.x, b.y, b.z); sfx.destroyed(s.dist, s.pan);
        if (menu.open && menu.socket === e.socket) closeMenu();
        hud.toast(`Baustelle zerstört: ${BUILDING_NAMES[e.type]}`);
        saveDirty = true; break;
      }
      case 'collected': {
        const k = parseRelicKey(e.key)!;
        sfx.relic(k.variant === 'glut');
        // Überlauf zur Truhe: der Hinweis „Gürtel voll – Relikt zur Truhe“ aus demselben Schritt bleibt stehen
        if (vaultHintAt !== realClock) hud.toast(`Relikt gefunden: ${relicName(k.type, k.variant)}`);
        hud.pulseBeltSlot(sim.belt.slotOf(e.key));
        saveDirty = true; break;
      }
      case 'pickedUp': sfx.plop(); hud.pulseBeltSlot(sim.belt.slotOf(e.key)); saveDirty = true; break;
      case 'relicReturned': {
        const k = parseRelicKey(e.key)!;
        sfx.relic(k.variant === 'glut');
        hud.toast(`Relikt zurück: ${relicName(k.type, k.variant)}`);
        saveDirty = true; break;
      }
      case 'relicOverflow': hint('Gürtel voll – Relikt am Sockel abgelegt', 0); saveDirty = true; break;
      case 'beltFull':
        // QA F7c: steht ein Truhenhaus, ist auch die Truhe voll (sonst wäre das Relikt als Funke hingeflogen)
        hint(`${e.reason === 'stack' ? 'Stapel voll' : 'Gürtel voll'}${e.vaultFull ? ' und Truhe voll' : ''} – Relikt verbauen oder ablegen`, TUNING.belt.fullToastCooldown);
        break;
      case 'dropped': sfx.plop(); saveDirty = true; break;
      case 'pylonAutoOff': sfx.domeFall(); hint('Schild abgeschaltet – keine Energie', 0); saveDirty = true; break;
      case 'gliderRebuilt': sfx.bell(); hud.toast('Gleiter nachgebaut – bereit am Steg'); saveDirty = true; break;
      case 'circleWarn': break;
      // ----- M4 -----
      case 'kniffLearned':
        // Fund: eigener Toast; der Werkbank-Hinweis dieser Ruhe entfällt (wie nach „Kniff gelernt“)
        if (e.source === 'find') { sfx.kniffFound(); toastNow({ text: `Kniff gefunden: ${kniffName(e.id)}`, time: TUNING.progress.learnToastTime, calm: true }); if (!benchToasted) benchSkipCalm = true; }
        else if (e.source === 'wave') { benchSkipCalm = true; sfx.kniffLearned(); } // Toast kommt mit dem Wellenende
        else if (e.source === 'debug') queueToast(`Kniff gelernt: ${kniffName(e.id)} – an der Werkbank ausbauen`, TUNING.progress.learnToastTime, true);
        saveDirty = true;
        // QA F6 / 12 „Speichern bei Kniff gefunden“: im Kampf schreibt doSave nicht – der Fund steht schon im Checkpoint
        // (BaseSim.collectFind), also den Checkpoint sofort speichern (Insel, Energie, Welle bleiben die vom Vorwarnungsbeginn)
        if (e.source === 'find' && store && saveEnabled && sim.checkpoint && sim.mission.phase !== 'calm' && sim.mission.phase !== 'won') saveCheckpoint();
        break;
      case 'kniffDone': {
        sfx.bell();
        queueToast(`Ausbau fertig: ${kniffName(e.id)} – ${sim.progress.resultText(e.id)}`, TUNING.ui.toastTime, true);
        if (e.id === 'beltSlot') hud.pulseBeltSlot(sim.belt.slotCount - 1);
        if (e.id === 'reserve' || e.id === 'regen') timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen);
        saveDirty = true; break;
      }
      case 'jobStart': saveDirty = true; break;
      case 'jobCancel': hint(`Ausbau abgebrochen · +${Math.round(e.refund)} E`, 0); saveDirty = true; break;
      case 'toVault': vaultHintAt = realClock; hud.toast('Gürtel voll – Relikt zur Truhe'); burstAt('spark', e.x, e.y, e.z, 6, 2); saveDirty = true; break;
      case 'vaultLanded': if (e.ok) { const b = socketPos(sim.vaultSocket() >= 0 ? sim.vaultSocket() : 0); const sp = spatial(b.x, b.y, b.z); if (sp.dist <= TUNING.audio.hammerRange) sfx.plop(); } saveDirty = true; break;
      case 'vaultSpilled': hud.toast(`Truhe ausgeschüttet – ${e.n} Relikte liegen am Sockel ${e.socket + 1}`); saveDirty = true; break;
      case 'stored': case 'unstored': saveDirty = true; break;
      case 'circleThrottled': case 'circleRecovered': onCircleEvent(e); break;
      case 'energyShort': queueToast('Energie war knapp – mehr Erzeuger bauen', TUNING.ui.toastTime, true); break;
      case 'maintenanceStart':
        queueToast(`Wartung läuft: ${[e.buildings > 0 ? `${e.buildings} ${e.buildings === 1 ? 'Gebäude' : 'Gebäude'}` : '', e.glider ? 'Gleiter' : ''].filter(Boolean).join(', ')} · ≈ ${Math.round(e.cost)} E`, TUNING.ui.toastTime, true);
        saveDirty = true; break;
      default: saveDirty = true;
    }
  };

  // ---------- Kampf (M3) ----------
  const C = TUNING.combat;
  /** Echtzeit-Einfrieren der Simulation nach Bomber-Abschuss (M3 5.2) */
  let hitStop = 0;
  let heartFlash = 0;
  let heartLowTimer = 0;
  let heartThumpTimer = 0;
  /** HP-Leiste je Sockel nach Treffer sichtbar (Echtzeit) */
  const hpShow: number[] = sim.sockets.map(() => 0);
  /** Zweiter Toast nach dem ersten (Wellenende → Belohnung) */
  /** calm: gehört zur beginnenden Ruhe (überlebt das Wellenende); sonst Kampf-Hinweis, der mit dem Wellenende veraltet */
  /**
   * Eintrag der Toast-Warteschlange. when: nur zeigen, solange wahr (sonst beim Drankommen verworfen); onShow: läuft erst beim
   * tatsächlichen Anzeigen („einmal je Mission/Gerät“ gilt erst dann als verbraucht – Nachbesserung 2, F4/F5).
   */
  type QueuedToast = { text: string; time: number; calm?: boolean; tag?: string; when?: () => boolean; onShow?: () => void };
  const toastQueue: QueuedToast[] = [];
  /** zuletzt aus der Warteschlange bzw. von queueToast gezeigter Toast (Echtzeit) – das Wellenende stellt ihn hinten an, statt ihn zu überschreiben */
  const toastShown: { text: string; time: number; at: number; calm: boolean; entry: QueuedToast | null } = { text: '', time: 0, at: -1, calm: false, entry: null };
  const showToast = (q: QueuedToast) => {
    hud.toast(q.text, q.time);
    toastShown.text = q.text; toastShown.time = q.time; toastShown.at = realClock; toastShown.calm = !!q.calm; toastShown.entry = q;
    q.onShow?.();
  };
  /** front: vor die übrigen wartenden Toasts (Vorwarnung mit Vorrang, F6) */
  const queueToast = (t: string, time: number = TUNING.ui.toastTime, calm = false, opt: { front?: boolean; tag?: string; when?: () => boolean; onShow?: () => void } = {}) => {
    const q: QueuedToast = { text: t, time, calm, tag: opt.tag, when: opt.when, onShow: opt.onShow };
    if (!hud.toastVisible && toastQueue.length === 0) showToast(q);
    else if (opt.front) toastQueue.unshift(q);
    else toastQueue.push(q);
  };
  /** Nächsten gültigen Toast zeigen, sobald keiner sichtbar ist. */
  const pumpToasts = () => {
    while (!hud.toastVisible && toastQueue.length) {
      const q = toastQueue.shift()!;
      if (q.when && !q.when()) continue;
      showToast(q);
    }
  };
  /**
   * Sofort zeigen; ein gerade sichtbarer anderer Toast geht nicht verloren, sondern rückt an den Anfang der Warteschlange
   * (mit seinen Bedingungen) und kommt danach noch einmal.
   */
  const toastNow = (q: QueuedToast, keepIf: (cur: string) => boolean = () => true) => {
    const cur = hud.toastText;
    if (cur && keepIf(cur)) {
      const e = toastShown.entry && toastShown.entry.text === cur ? toastShown.entry : { text: cur, time: TUNING.ui.toastTime, calm: false };
      toastQueue.unshift({ text: e.text, time: TUNING.ui.toastTime, calm: e.calm, when: e.when });
    }
    showToast(q);
  };
  /** Kampf-Hinweise der Warteschlange verwerfen (Wellenende, Niederlage/„Welle wiederholen“, F4) – nur Ruhe-Hinweise bleiben. */
  const dropCombatToasts = () => {
    const keep = toastQueue.splice(0).filter((q) => q.calm);
    toastQueue.push(...keep);
  };
  const autoRuns: AutoTurretRun[] = newAutoRuns(sim.sockets.length);
  const spreadRng = new Rng(TUNING.mission.seed + 101);
  const spreadRnd = () => spreadRng.next();
  const shotDir = { x: 0, y: 0, z: 0 };
  const pivotTmp = new THREE.Vector3();
  const losRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  /** Sichtlinie Turm → Gegner gegen den Insel-Collider (≤ 1 Strahl je Zielwahl) */
  const losFrom = (x: number, y: number, z: number) => {
    const o = pivotTmp;
    const dx = x - o.x, dy = y - o.y, dz = z - o.z, d = Math.hypot(dx, dy, dz);
    if (d < 1e-3) return true;
    losRay.origin.x = o.x; losRay.origin.y = o.y; losRay.origin.z = o.z;
    losRay.dir.x = dx / d; losRay.dir.y = dy / d; losRay.dir.z = dz / d;
    if (islandCollider.castRay(losRay, d, true) >= 0) return false;
    // M9 Korrekturrunde B1: auch die Hülle der Glutesse verdeckt (offene Teile sind ausgespart)
    return !(mission.forge.active && mission.forge.castHull(o.x, o.y, o.z, x, y, z, 0, losN) >= 0);
  };
  const autoCtx: AutoTurretCtx = { combat, sim, los: losFrom, rnd: spreadRnd, pivot: pivotTmp };
  const autoShot = newAutoShot();
  /** M4 5: Hagelturm-Laufzustand je Sockel (gemeinsames Modul mit dem Harness) */
  const hailRuns: HailRun[] = newHailRuns(sim.sockets.length);
  const hailShot = newHailShot();

  const burstAt = (kind: BurstKind, x: number, y: number, z: number, n: number, speed?: number) => combatView.burst(kind, x, y, z, n, speed);
  const FXT = TUNING.feedback.fx;
  /** M6 12.3: Explosion in drei Schichten – Blitz (hier), Feuerball (Aufrufer), langsamer Rauch */
  const explosionFx = (x: number, y: number, z: number, size: number) => {
    combatView.flash(x, y, z, size);
    burstAt('plume', x, y, z, FXT.smoke.n, FXT.smoke.speed);
  };
  /** Kuppel einer Kraftsäule: Mitte (Sockelboden) und Radien */
  const domeOf = (pylon: number) => {
    const s = sim.sockets[pylon], R = buildingStats('pylon', s.variant ?? 'crystal').domeRadius;
    return { b: baseView.socketBottom(pylon), R, Ry: R * TUNING.build.buildings.pylon.domeHeight };
  };
  /** abgefangener Treffer: Ring + Sechseck-Raster auf der Kuppelhülle über dem getroffenen Ziel (nicht in der Mitte) */
  const shieldFx = (pylon: number, x: number, y: number, z: number) => {
    const { b, R, Ry } = domeOf(pylon);
    const ux = (x - b.x) / R, uy = (y - b.y) / Ry + FXT.shieldAim, uz = (z - b.z) / R, l = Math.hypot(ux, uy, uz) || 1;
    const px = b.x + (ux / l) * R, py = b.y + (uy / l) * Ry, pz = b.z + (uz / l) * R;
    const nx = (px - b.x) / (R * R), ny = (py - b.y) / (Ry * Ry), nz = (pz - b.z) / (R * R);
    combatView.domeRing(px, py, pz, nx, ny, nz);
    combatView.shieldHit(px, py, pz, nx, ny, nz);
  };
  /** Treffer je Quelle und Gegnertyp (Debug-API, Balance-Messung) */
  /** Kuppel-Durchtritte gesamt (Debug-API) */
  let domePasses = 0;
  /** M7: letzte Einschläge (Debug state().storm.strike.log) */
  const strikeLog: { t: number; kind: string; socket: number; from: number; damage: number; nudge: boolean }[] = [];
  const combatPlayer = { x: 0, y: 0, z: 0 };
  let strikeHintShown = false;
  const hitStats = { auto: { swarmer: 0, bomber: 0, carrier: 0, soarer: 0, clamp: 0, forge: 0 }, manned: { swarmer: 0, bomber: 0, carrier: 0, soarer: 0, clamp: 0, forge: 0 }, glider: { swarmer: 0, bomber: 0, carrier: 0, soarer: 0, clamp: 0, forge: 0 } };
  const handleCombatEvent = (e: CombatEvent) => {
    switch (e.kind) {
      case 'hailFired': burstAt('smoke', e.x, e.y + 0.3, e.z, 3, 1.5); break;
      // ---------- M7 Gewitter ----------
      case 'strikeWarn': {
        stormView.warn(e.x, e.y, e.z, e.warn);
        // 4.3: einmal je Sitzung erklärt – der Herzstein ist nie Ziel
        if (!strikeHintShown) { strikeHintShown = true; queueToast('Blitzmal! Der Herzstein leitet Blitze in den Fels – Gebäude ziehen sie an', TUNING.ui.toastTime, false); }
        const sp = spatial(e.x, e.y, e.z); sfx.strikeWarn(sp.dist, sp.pan);
        break;
      }
      case 'strike': {
        const S = TUNING.storm.strike;
        stormView.strike(e.x, e.y, e.z, e.top, e.target === 'ground', Math.random);
        skyFlash(false);
        const sp = spatial(e.x, e.top, e.z);
        sfx.strike(sp.dist, sp.pan);
        burstAt('coldSpark', e.x, e.top, e.z, S.sparks, 7);
        if (e.target === 'ground') burstAt('dust', e.x, e.y + 0.2, e.z, 6, 2.5);
        if (!reduceMotion && sp.dist < S.shakeRange) shake(S.shake * (1 - sp.dist / S.shakeRange));
        if (sp.dist < TUNING.feedback.strikeNearRange) haptic('strikeNear');
        if (e.nudge && mode === 'foot') player.nudge(e.nx, e.nz, S.nudge);
        if (e.target === 'building' && e.socket >= 0) hpShow[e.socket] = C.hpBarAfterHit;
        strikeLog.push({ t: gameTime, kind: e.target, socket: e.socket, from: e.from, damage: e.damage, nudge: e.nudge });
        if (strikeLog.length > 32) strikeLog.shift();
        break;
      }
      case 'rodCharge': {
        const sp = spatial(e.x, e.y, e.z); sfx.rodCatch(sp.dist, sp.pan);
        burstAt('coldSpark', e.x, e.y, e.z, 10, 4);
        if (e.overflow) queueToast(`Blitzfänger voll – +${e.energy} E`, TUNING.ui.toastTime, true);
        break;
      }
      case 'chain': {
        stormView.chain(e.pts, Math.random);
        for (let i = 1; i < e.pts.length / 3; i++) {
          const x = e.pts[i * 3], y = e.pts[i * 3 + 1], z = e.pts[i * 3 + 2];
          burstAt('coldSpark', x, y, z, 6, 6);
          const sp = spatial(x, y, z); sfx.chain(sp.dist, sp.pan, i - 1);
        }
        break;
      }
      case 'sparkDome': sfx.sparkDome(); baseView.domeFlash = 1; queueToast('Funkenkuppel – Kuppeln verstärkt', TUNING.ui.toastTime, false); break;
      case 'rodEnergy': burstAt('brass', e.x, e.y, e.z, 6, 3); break;
      case 'lanternSpark': {
        // M7 7.2: Lichtbogen vom Mast zur Laterne (arcTime s)
        lanternView.top(lanternTop);
        lanternArc[0] = e.x; lanternArc[1] = e.y; lanternArc[2] = e.z;
        lanternArc[3] = (e.x + lanternTop.x) / 2; lanternArc[4] = Math.max(e.y, lanternTop.y) + 4; lanternArc[5] = (e.z + lanternTop.z) / 2;
        lanternArc[6] = lanternTop.x; lanternArc[7] = lanternTop.y; lanternArc[8] = lanternTop.z;
        stormView.chain(lanternArc, Math.random, TUNING.missions.m4.lantern.arcTime);
        burstAt('coldSpark', lanternTop.x, lanternTop.y, lanternTop.z, 8, 4);
        // Kap. 26 (a): Funke im Kampf bindet den Vorrang – einmal je Bindung ansagen
        if (sim.chargeBind > 0 && !bindAnnounced) { bindAnnounced = true; queueToast(`Ladung gebunden – Vorrang Wartung für ${Math.round(TUNING.missions.m4.chargeBind)} s`, TUNING.ui.toastTime, false); }
        break;
      }
      case 'emberThrown': stormView.ember(e.x, e.y, e.z, e.tx, e.ty, e.tz, e.time); break;
      case 'emberLand': burstAt(e.hit ? 'fire' : 'warm', e.x, e.y + 0.2, e.z, e.hit ? 8 : 4, 3); break;
      // M9 7.2: Aschesegler – Sturz (Pfeifen), Glutpfeil (Einschlag), Taumeln (Funken)
      case 'soarerDive': { const sp = spatial(e.x, e.y, e.z); sfx.soarerDive(sp.dist, sp.pan); break; }
      case 'clampLand': {
        // M9 8.2: Krampe krallt sich fest – Klack, kalte Funken; Vibration, wenn die Figur im Gebäude sitzt bzw. davor steht
        const sp = spatial(e.x, e.y, e.z); sfx.clampLand(sp.dist, sp.pan);
        burstAt('cold', e.x, e.y + 0.3, e.z, 8, 3);
        if ((mode === 'turret' && activeTurret === e.socket) || clampNear === e.socket) haptic('clampLand');
        const s = sim.sockets[e.socket];
        if (s?.type) {
          const blocked = combat.latchedAt(e.socket) === 1;
          if (blocked) hint(mode === 'turret' && activeTurret === e.socket ? `Krampe auf dem Turm – aussteigen und lösen` : `Krampe auf ${BUILDING_NAMES[s.type]} – ${input.usingTouch ? '„Lösen“ halten' : `${kt('interact')} halten`} zum Lösen`, 4);
        }
        break;
      }
      case 'clampFreed': {
        const sp = spatial(e.x, e.y, e.z); sfx.clampFree(sp.dist, sp.pan);
        burstAt('cold', e.x, e.y + 0.3, e.z, e.by === 'player' ? 10 : 5, 4);
        break;
      }
      case 'clampRepelled': burstAt('cold', e.x, e.y, e.z, 6, 5); break;
      case 'dartDropped': burstAt('warm', e.x, e.y, e.z, 3, 2); break;
      case 'dartImpact': {
        const sp = spatial(e.x, e.y, e.z); sfx.dartImpact(sp.dist, sp.pan);
        burstAt(e.hit ? 'fire' : 'warm', e.x, e.y + 0.2, e.z, e.hit ? 10 : 5, 4);
        break;
      }
      case 'soarerTumble': burstAt('spark', e.x, e.y, e.z, 6, 4); break;
      case 'coreGrabbed': burstAt('warm', e.x, e.y, e.z, 8, 3); break;
      case 'hailBurst': {
        burstAt('brass', e.x, e.y, e.z, C.hail.burstParticles, 6);
        const sp = spatial(e.x, e.y, e.z); sfx.hailBurst(sp.dist, sp.pan);
        break;
      }
      case 'bombIntercepted': { burstAt('warm', e.x, e.y, e.z, 6, 4); const sp = spatial(e.x, e.y, e.z); sfx.bombIntercept(sp.dist, sp.pan); break; }
      case 'enemyHit':
        if (e.source === 'auto' || e.source === 'manned' || e.source === 'glider') hitStats[e.source][e.type]++;
        if (!e.kill && (e.source === 'manned' || e.source === 'glider')) { hud.showHit(); sfx.hit(); }
        burstAt(e.source === 'glider' ? 'hitGlider' : e.source === 'manned' || e.source === 'auto' ? 'hitTurret' : 'spark', e.x, e.y, e.z, C.fx.hit.n, C.fx.hit.speed);
        break;
      case 'kill': {
        mission.countKill(e.wave);
        // Abschuss-Bonus Zeitreserve (M3 7.1), gedeckelt
        timeCtl.reserve = Math.min(timeCtl.reserveMax, timeCtl.reserve + TUNING.time.reserve.killBonus[e.type]);
        // M7 9: Abschüsse über die ganze Kampagne (Epilog-Statistik)
        sim.campaign.stats.kills = Math.min(TUNING.save.maxStat, sim.campaign.stats.kills + 1);
        // M9 11: Abschüsse Kapitel 2 (davon Segler) – ab der Kapitel-Tafel bis zum Kapitelende, ohne Teile der Esse; Wiederholungen zählen nicht
        { const c2 = sim.campaign.chapter2; if (c2.titleSeen && !c2.done && e.type !== 'forge') { c2.stats.kills = Math.min(TUNING.save.maxStat, c2.stats.kills + 1); if (e.type === 'soarer') c2.stats.soarers = Math.min(TUNING.save.maxStat, c2.stats.soarers + 1); } }
        const big = e.type !== 'swarmer';
        const sp = spatial(e.x, e.y, e.z);
        if (sp.dist <= TUNING.audio.explosionRange) sfx.explosion(sp.dist, sp.pan, big);
        if (e.source === 'manned' || e.source === 'glider') { hud.showHit(true); sfx.kill(); if (big) haptic('bomberKill'); }
        explosionFx(e.x, e.y, e.z, big ? FXT.flash.bomber : FXT.flash.swarmer);
        burstAt('fire', e.x, e.y, e.z, big ? C.burstBomber : C.burstSwarmer, big ? C.fx.killFire.bomberSpeed : C.fx.killFire.swarmerSpeed);
        burstAt('cold', e.x, e.y, e.z, big ? C.fx.killCold.bomber : C.fx.killCold.swarmer, C.fx.killCold.speed);
        burstAt('debris', e.x, e.y, e.z, big ? FXT.debris.bomber : FXT.debris.swarmer, FXT.debris.speed);
        // Hit-Stop nur bei eigenen Treffern (bemannt, Gleiter, Debug-Treffer), nicht bei Automatik oder Ablauf-Abschüssen
        if (big && settings.s.comfort.hitStop && (e.source === 'manned' || e.source === 'glider' || e.source === 'debug')) hitStop = C.hitStop;
        if (big) shake(C.shakeBomb * Math.max(0, 1 - sp.dist / C.shakeBomberRange));
        break;
      }
      case 'escaped': mission.countEscaped(1, e.wave); break;
      case 'boltFired': {
        const sp = spatial(e.x, e.y, e.z);
        if (sp.dist <= TUNING.audio.boltRange) sfx.bolt(sp.dist, sp.pan);
        break;
      }
      case 'bombDropped': {
        const sp = spatial(e.x, e.y, e.z);
        if (sp.dist <= TUNING.audio.explosionRange) sfx.bombWhistle(e.fallTime, sp.dist, sp.pan);
        break;
      }
      case 'bombExploded': {
        const sp = spatial(e.x, e.y, e.z);
        if (sp.dist <= TUNING.audio.explosionRange) sfx.explosion(sp.dist, sp.pan, false);
        explosionFx(e.x, e.y, e.z, e.air ? FXT.flash.air : FXT.flash.bomb);
        burstAt('fire', e.x, e.y, e.z, C.burstBomb, C.fx.bombFire.speed);
        if (!e.air) { burstAt('wood', e.x, e.y, e.z, C.fx.bombWood.n, C.fx.bombWood.speed); shake(C.shakeBomb * Math.max(0, 1 - sp.dist / C.shakeBombRange)); }
        break;
      }
      case 'boltImpact': burstAt('coldSpark', e.x, e.y, e.z, C.fx.boltImpact.n, C.fx.boltImpact.speed); break;
      // M5 QA F1: Geschosse der plündernden Räuber verpuffen (kleiner Rauch-/Funkenhauch, kein Schaden, kein Knall)
      case 'fizzle': burstAt('smoke', e.x, e.y, e.z, e.bomb ? C.fx.fizzle.bomb : C.fx.fizzle.bolt, C.fx.fizzle.speed); burstAt('coldSpark', e.x, e.y, e.z, C.fx.fizzle.sparks, C.fx.fizzle.speed); break;
      case 'domePass': {
        // warmer Ring an der Durchtrittsstelle, Normale der Halbellipsoid-Hülle (M3 5.3)
        const b = baseView.socketBottom(e.pylon), s = sim.sockets[e.pylon];
        const R = buildingStats('pylon', s.variant ?? 'crystal').domeRadius, Ry = R * TUNING.build.buildings.pylon.domeHeight;
        combatView.domeRing(e.x, e.y, e.z, (e.x - b.x) / (R * R), (e.y - b.y) / (Ry * Ry), (e.z - b.z) / (R * R));
        combatView.shieldHit(e.x, e.y, e.z, (e.x - b.x) / (R * R), (e.y - b.y) / (Ry * Ry), (e.z - b.z) / (R * R));
        const sp = spatial(e.x, e.y, e.z);
        if (sp.dist <= TUNING.audio.explosionRange) sfx.shieldPlop(sp.dist, sp.pan);
        domePasses++;
        break;
      }
      case 'damage': {
        if (e.target.kind === 'heart') { heartFlash = TUNING.heart.medalFlash; heartView.hit(); sfx.heartHit(spatial(0, heartBase, 0).pan); haptic('heartHit'); }
        else if (e.target.kind === 'glider' && mode === 'glider') haptic('gliderBump');
        else if (e.target.kind === 'socket') hpShow[e.target.id] = C.hpBarAfterHit;
        if (e.absorbed > 0) { const sp = spatial(e.x, e.y, e.z); sfx.shieldPlop(sp.dist, sp.pan); baseView.domeFlash = 1; if (e.pylon >= 0) shieldFx(e.pylon, e.x, e.y, e.z); }
        break;
      }
      default: break;
    }
  };

  /** Belohnungstext ohne Kniffe (die bekommen eigene Toasts „Kniff gelernt …“) */
  const rewardText = (rs: readonly WaveReward[]) => rs.map((r) => {
    if (r.kind === 'energy') return `+${r.amount} Energie`;
    if (r.kind === 'reserve' || r.kind === 'kniff') return '';
    const k = parseRelicKey(r.key);
    return k ? `${relicName(k.type, k.variant)} – am Herzstein` : '';
  }).filter((t) => t).join(' · ');
  let spareSimEvents: SimEvent[] = [];
  let spareCombatEvents: CombatEvent[] = [];
  let spareMissionEvents: MissionEvent[] = [];
  /** M5 8.2: Funkenstrom der Plünderung (s, Simulationszeit) */
  let plunderStream = 0;
  // ---------- M7 8/9: Sturmträger und Kampagnen-Ende ----------
  /** Einmal-Hinweise je Missionsdurchlauf */
  const carrierHints = { hatch: false, carpet: false, call: false };
  /** Kamerafahrt beim Auftauchen (s, Echtzeit) */
  let carrierCam = 0;
  /** Dröhnen (s bis zum nächsten Puls) */
  let carrierHumT = 0;
  /** Epilog: s bis zur Tafel (−1 = keiner) */
  let epilogT = -1;
  /** QA M7: Epilog noch nicht gesehen (Spiel vor dem Öffnen der Tafel beendet) ⇒ nach dem Laden nachholen */
  const resumeEpilog = () => { if (sim.campaign.done && !sim.campaign.epilogSeen && epilogT < 0) epilogT = TUNING.campaign.epilogDelay; };
  resumeEpilog();
  const carrierPos = { x: 0, y: 0, z: 0 };
  const handleCarrierEvent = (c: CarrierEvent) => {
    const K = mission.carrier, CFX = TUNING.feedback.carrier.fx;
    switch (c.kind) {
      case 'carrierAppear': {
        dropCombatToasts();
        queueToast('Der Sturmträger taucht auf! Segelwerke, Luke und Kiel sind Ziele', TUNING.ui.toastTime, false, { front: true });
        mapAlert('Der Sturmträger taucht auf!');
        sfx.carrierCall();
        // 8.3: Kamerafahrt 2 s – nur ohne „Bewegung reduzieren“ und zu Fuß
        if (!reduceMotion && mode === 'foot') carrierCam = TUNING.feedback.carrier.camTime;
        carrierHints.hatch = carrierHints.carpet = carrierHints.call = false;
        break;
      }
      case 'carrierPhase': {
        // 8.3: Checkpoint am Beginn von Phase 3 (Stand beim Unterschreiten, Wiederholung beginnt mit der Vorwarnung)
        const cp = snapshot(sim, Date.now()) as unknown as Record<string, unknown> & { mission: { phase: string } };
        cp.mission.phase = 'warning';
        sim.checkpoint = cp;
        if (store && saveEnabled) saveTo(store, sim, Date.now());
        queueToast('Sturmruf! Der Sturmträger sinkt tiefer – Teppiche und Blitze kommen öfter', TUNING.ui.toastTime, false, { front: true });
        sfx.carrierCall(); sfx.hornBlast(1, false, CFX.phaseHornPitch);
        if (!reduceMotion) shake(CFX.phaseShake);
        break;
      }
      case 'podDown': {
        const sp = spatial(c.x, c.y, c.z);
        sfx.podDown(sp.dist, sp.pan);
        haptic('bomberKill');
        explosionFx(c.x, c.y, c.z, FXT.flash.bomber * CFX.podFlash);
        burstAt('debris', c.x, c.y, c.z, FXT.debris.bomber * CFX.podDebris, FXT.debris.speed);
        burstAt('smoke', c.x, c.y, c.z, CFX.podSmoke[0], CFX.podSmoke[1]);
        queueToast(`Segelwerk zerstört${c.energy > 0 ? ` · +${Math.round(c.energy)} E` : ''} · Sturmträger langsamer${K.podsUp === 0 ? ' · Kiel ohne Sturmhülle!' : ''}`, TUNING.ui.toastTime, false, { front: true });
        saveDirty = true;
        break;
      }
      case 'hatchOpen': {
        K.partPos('hatch', carrierPos);
        const sp = spatial(carrierPos.x, carrierPos.y, carrierPos.z);
        sfx.hatchOpen(sp.dist, sp.pan);
        if (!carrierHints.hatch) { carrierHints.hatch = true; queueToast('Die Luke ist offen – nur jetzt verwundbar', TUNING.ui.toastTime); }
        break;
      }
      case 'hatchClose': if (c.destroyed) queueToast(`Luke zerstört – ${TUNING.enemies.carrier.hatchClosed} s keine Schwärmer`, TUNING.ui.toastTime); break;
      case 'carpetWarn': {
        carrierView.carpetWarn(c.pts, c.n);
        if (!carrierHints.carpet) { carrierHints.carpet = true; queueToast('Bombenteppich! Die Kreise am Boden zeigen die Linie – die Kuppel hilft', TUNING.ui.toastTime, false, { front: true }); }
        break;
      }
      case 'callGlow': {
        carrierView.callGlow();
        if (!carrierHints.call) { carrierHints.call = true; queueToast('Die Segel leuchten – der Sturmträger ruft Blitze (Segelwerke treffen!)', TUNING.ui.toastTime); }
        break;
      }
      case 'carrierDown': {
        const sp = spatial(c.x, c.y, c.z);
        sfx.podDown(sp.dist, sp.pan, true);
        haptic('bomberKill');
        for (let i = 0; i < CFX.downBlasts; i++) {
          const f = (i - (CFX.downBlasts - 1) / 2) * CFX.downSpacing, hx = Math.cos(K.yaw), hz = Math.sin(K.yaw);
          explosionFx(c.x + hx * f, c.y, c.z + hz * f, FXT.flash.bomber * CFX.downFlash);
          burstAt('fire', c.x + hx * f, c.y, c.z + hz * f, C.burstBomber, C.fx.killFire.bomberSpeed);
        }
        burstAt('smoke', c.x, c.y, c.z, CFX.downSmoke[0], CFX.downSmoke[1]);
        carrierView.dropChutes(c.x, c.y, c.z, Math.random);
        dropCombatToasts();
        hud.toast('Der Sturmträger stürzt in die Wolken!');
        if (!reduceMotion) shake(CFX.downShake);
        break;
      }
      default: break;
    }
  };
  // ---------- M9 10/11: Glutesse und Abschluss Kapitel 2 ----------
  const forgeHints = { breathe: false, slag: false, deep: false };
  let forgeCam = 0;
  /** Epilog 2: s bis zur Tafel (−1 = keiner) */
  let epilog2T = -1;
  const forgePos = { x: 0, y: 0, z: 0 };
  const handleForgeEvent = (f: ForgeEvent) => {
    const F = mission.forge, FX = TUNING.feedback.forge;
    switch (f.kind) {
      case 'forgeAppear': {
        if (F.phase === 3) break;
        dropCombatToasts();
        queueToast('Die Esse glüht tief unter der Insel – im Atem öffnen sich die Bälge', TUNING.ui.toastTime, false, { front: true });
        mapAlert('Die kalte Esse erwacht!');
        if (!reduceMotion && mode === 'foot') forgeCam = FX.camTime;
        forgeHints.breathe = forgeHints.slag = forgeHints.deep = false;
        sfx.forgeRhythm(false, timeCtl.step === 'normal');
        break;
      }
      case 'glow': sfx.forgeRhythm(false, timeCtl.step === 'normal'); break;
      case 'breathWarn': {
        // 10.3: Vorwarnung 2 Takte vor dem Atmen – die Musik nimmt die Trommeln heraus („einatmen“)
        sfx.forgeRhythm(true, false);
        if (!forgeHints.deep) { forgeHints.deep = true; queueToast('Die Bälge blähen sich – gleich atmet die Esse. Mit dem Gleiter hinab!', TUNING.ui.toastTime, false, { front: true }); }
        break;
      }
      case 'breathe': {
        sfx.forgeRhythm(true, false);
        const sp = spatial(F.x, F.top, F.z);
        sfx.forgeBreath(Math.hypot(sp.dist, F.top - player.position.y), sp.pan);
        if (f.n === 1) sfx.forgeCall();
        if (!forgeHints.breathe) { forgeHints.breathe = true; queueToast('Die Esse atmet – die Bälge sind offen!', TUNING.ui.toastTime, false, { front: true }); }
        break;
      }
      case 'bellowsDown': {
        const sp = spatial(f.x, f.y, f.z);
        sfx.podDown(sp.dist, sp.pan);
        haptic('bomberKill');
        // Review 9: mit „Blitze dämpfen“ höchstens so hell wie ein Bomber-Abschuss
        explosionFx(f.x, f.y, f.z, FXT.flash.bomber * (dimFlashes ? Math.min(1, FX.bellowsFlash) : FX.bellowsFlash));
        burstAt('smoke', f.x, f.y, f.z, FX.bellowsSmoke[0], FX.bellowsSmoke[1]);
        queueToast(`Blasebalg zerstört${f.energy > 0 ? ` · +${Math.round(f.energy)} E` : ''} · ${F.bellowsUp > 0 ? `noch ${F.bellowsUp}` : 'die Esse steigt!'}`, TUNING.ui.toastTime, false, { front: true });
        saveDirty = true;
        break;
      }
      case 'forgePhase': {
        // 10.5: Checkpoint am Beginn von Phase 3 (alle Bälge 0; Wiederholung beginnt mit der Vorwarnung, die Esse gleich oben)
        const cp = snapshot(sim, Date.now()) as unknown as Record<string, unknown> & { mission: { phase: string } };
        cp.mission.phase = 'warning';
        sim.checkpoint = cp;
        if (store && saveEnabled) saveTo(store, sim, Date.now());
        queueToast('Aufstieg! Die Esse steigt neben die Insel – der Kaltherd liegt offen', TUNING.ui.toastTime, false, { front: true });
        sfx.forgeCall(); sfx.hornBlast(1, false, TUNING.feedback.carrier.fx.phaseHornPitch * 0.8);
        if (!reduceMotion) shake(TUNING.feedback.carrier.fx.phaseShake);
        sfx.forgeRhythm(false, false);
        break;
      }
      case 'slagWarn': {
        // Schlackenmal erscheint warn s vor dem Einschlag (Flugzeit − warn nach dem Wurf)
        const S = TUNING.enemies.forge.slag;
        forgeView.slagMark(f.x, f.y, f.z, Math.max(0, S.flight - S.warn));
        if (f.i === 0) { const sp = spatial(f.x, f.y, f.z); sfx.slagTick(sp.dist, sp.pan); }
        break;
      }
      case 'slagThrow': {
        F.chimneyPos(0, forgePos);
        const sp = spatial(forgePos.x, forgePos.y, forgePos.z);
        sfx.slagThrow(Math.hypot(sp.dist, forgePos.y - player.position.y), sp.pan);
        if (!forgeHints.slag) { forgeHints.slag = true; queueToast('Schlacke! Die Male am Boden zeigen den Einschlag – Hageltürme fangen sie ab', TUNING.ui.toastTime); }
        break;
      }
      case 'tire': if (f.rise === TUNING.enemies.forge.tireRise) queueToast('Die Esse ermüdet und steigt ein Stück', TUNING.ui.toastTime, true); break;
      case 'forgeDown': {
        const sp = spatial(f.x, f.y, f.z);
        sfx.forgeCool(sp.dist, sp.pan);
        sfx.forgeRhythm(false, false);
        haptic('bomberKill');
        burstAt('smoke', f.x, f.y + 2, f.z, FX.coolSteam[0], FX.coolSteam[1]);
        forgeView.dropChutes(f.x, f.y, f.z, Math.random);
        dropCombatToasts();
        hud.toast('Die Esse erkaltet!');
        if (!reduceMotion) shake(FX.coolShake);
        break;
      }
      default: break;
    }
  };
  /**
   * M9 11: Kapitel 2 abgeschlossen (Sieg in Mission 10) – Stand setzen (doneAt nur beim ersten Mal), Epilog 2 nach epilogDelay s.
   * Wiederholung (schon done): Tafel erneut, Kampagnenstand unverändert.
   */
  const finishChapter2 = () => {
    const c2 = sim.campaign.chapter2;
    if (!c2.done) { c2.done = true; c2.doneAt = Date.now(); }
    c2.epilogSeen = false;
    if (c2.stats.forgeTime <= 0) c2.stats.forgeTime = Math.round(mission.forgeTime);
    epilog2T = TUNING.campaign.chapter2.epilogDelay;
    sfx.setDrums(false);
    saveDirty = true;
    if (store && saveEnabled) saveTo(store, sim, Date.now());
  };
  const resumeEpilog2 = () => { const c2 = sim.campaign.chapter2; if (c2.done && !c2.epilogSeen && epilog2T < 0) epilog2T = TUNING.campaign.chapter2.epilogDelay; };
  resumeEpilog2();
  /** Epilog 2: fünf Zeilen, Statistik (Spielzeit Kapitel 2, Missionen, Relikte, Abschüsse/Segler, Krampen, Esse-Zeit) */
  const relicKinds = new Set<string>();
  const epilog2Rows = (): string[] => {
    // QA N3 (Spec 11): Relikte als Arten – jede Gebäude-Variante, die die Insel besitzt (gebaut, im Gürtel, in der Truhe), von 18
    const C2 = TUNING.campaign.chapter2, c2 = sim.campaign.chapter2, total = BUILDING_TYPES.length * VARIANTS.length;
    relicKinds.clear();
    for (const so of sim.sockets) if (so.type && so.variant) relicKinds.add(relicKey(so.type, so.variant));
    for (const sl of sim.belt.slots) if (sl) relicKinds.add(sl.key);
    for (const sl of sim.vault.slots) if (sl) relicKinds.add(sl.key);
    const ft = c2.stats.forgeTime, play = c2.stats.playTime > 0 ? c2.stats.playTime : -1;
    return [
      ...C2.lines,
      `${play >= 0 ? `Spielzeit Kapitel 2 <b>${mss(Math.round(play))}</b> · ` : ''}Missionen <b>${Math.min(TUNING.missions.order.length, sim.missionsWon.length)}/${TUNING.missions.order.length}</b> · Relikte <b>${Math.min(total, relicKinds.size)}/${total}</b>`,
      `Abschüsse <b>${c2.stats.kills}</b> (davon Segler <b>${c2.stats.soarers}</b>) · Krampen gelöst <b>${c2.stats.clampsFreed}</b>${ft > 0 ? ` · Esse <b>${mss(ft)}</b>` : ''}`,
    ];
  };
  /** M7 9: Kampagne abgeschlossen – Stand setzen, Aufklaren, Epilog nach epilogDelay s */
  const finishCampaign = () => {
    const first = !sim.campaign.done;
    sim.campaign.done = true;
    sim.campaign.epilogSeen = false;
    if (first) sim.campaign.doneAt = Date.now();
    sim.campaign.stats.relics = sim.collected.size;
    // M9 2.1: Kapitel 2 frei (Randknoten I pulsiert beim nächsten Öffnen der Karte einmal)
    if (!sim.campaign.chapter2.unlocked) { sim.campaign.chapter2.unlocked = true; sim.campaign.chapter2.pulseSeen = false; }
    epilogT = TUNING.campaign.epilogDelay;
    sfx.setDrums(false);
    saveDirty = true;
    if (store && saveEnabled) saveTo(store, sim, Date.now());
  };
  const epilogRows = (): string[] => {
    const C9 = TUNING.campaign, total = TUNING.relics.spawns.length;
    let kn = 0, knMax = 0;
    for (const id of KNIFF_IDS) { kn += sim.progress.done[id]; knMax += kniffLevels(id); }
    const ct = mission.carrierTime;
    const rt = rewardText(missionWaves('m5')[CARRIER_WAVE]?.rewards ?? []);
    return [
      ...C9.lines,
      // M9 2.2: Glutriff frei – Zusatzzeile unter der glimmenden letzten Märchenzeile
      ...(sim.campaign.chapter2.unlocked ? [C9.chapter2.epilogNew] : []),
      ...(rt ? [`Belohnung: <b>${rt}</b>`] : []),
      `Spielzeit <b>${mss(Math.round(sim.time))}</b> · Missionen <b>${sim.missionsWon.filter((m) => (TUNING.missions.order as readonly string[]).indexOf(m) <= TUNING.missions.order.indexOf('m5')).length}/${TUNING.missions.order.indexOf('m5') + 1}</b> · Relikte <b>${Math.min(total, sim.collected.size)}/${total}</b>`,
      `Kniff-Stufen <b>${kn}/${knMax}</b> · Abschüsse <b>${sim.campaign.stats.kills}</b>${ct > 0 ? ` · Sturmträger <b>${mss(ct)}</b>` : ''}`,
    ];
  };
  const handleMissionEvent = (e: MissionEvent) => {
    if (diag !== null && e.kind !== 'spawn') diag.mission(mission.id, e.kind, 'wave' in e ? e.wave : 0);
    switch (e.kind) {
      case 'warning': {
        // Checkpoint vom Beginn der Vorwarnung (M3 10) – sofort gespeichert
        sim.checkpoint = snapshot(sim, Date.now()) as unknown as Record<string, unknown>;
        if (store && saveEnabled) saveTo(store, sim, Date.now());
        if (timeCtl.enemiesStarted()) {
          sfx.setTimeStep('normal'); sfx.timeChange('normal');
          hud.toast('Angriff naht! Zeit normal');
        }
        // M3.1 4.6: Vorrang im Vorwarnungs-Toast (niemand geht mit vergessenem „Wartung vor“ in die Welle)
        // vor allen anderen wartenden Toasts (F6)
        queueToast(`Räuber im Anflug · Vorrang: ${CIRCLE_NAMES[sim.priority]}${prioKey()}`, TUNING.ui.toastTime, false, { front: true });
        mapAlert(`Räuber im Anflug · Vorrang: ${CIRCLE_NAMES[sim.priority]}`);
        // B1: Sturmkante setzt den Vorrang voraus – einmal zu Beginn der ersten Vorwarnung erklären (hinter dem Vorwarnungs-Toast)
        if (mission.id === 'm2' && e.wave === 1 && !stormHintShown) {
          stormHintShown = true;
          const key = input.usingTouch ? 'Schild antippen' : `Schild vor${prioKey()}`;
          toastQueue.splice(1, 0, { text: `Bomber über der Insel: ${key} – die Überladung ermüdet, dazwischen Abwehr vor`, time: TUNING.missions.m2.prioHintTime, calm: false });
        }
        prioToasted.fill(false);
        heartReminded = false;
        benchToasted = false;
        sfx.hornBlast();
        sfx.setDrums(true);
        targets.setEnabled(false);
        const w = mission.def(e.wave - 1), off = mission.dirOffset();
        combatView.setWarning(w ? w.groups.map((g) => g.dir + off) : []);
        break;
      }
      case 'attack': case 'sideAttack': combatView.setWarning([]); targets.setEnabled(false); sfx.setDrums(true); break;
      case 'sideWarning': {
        // M5 8.1/8.3: Hinterhalt – Checkpoint vom Beginn der Vorwarnung, sofort gespeichert; Vorrang im Toast
        sim.checkpoint = snapshot(sim, Date.now()) as unknown as Record<string, unknown>;
        if (store && saveEnabled) saveTo(store, sim, Date.now());
        if (timeCtl.enemiesStarted()) { sfx.setTimeStep('normal'); sfx.timeChange('normal'); }
        dropCombatToasts();
        toastNow({ text: `Hinterhalt! · Vorrang: ${CIRCLE_NAMES[sim.priority]}${prioKey()}`, time: TUNING.ui.toastTime, calm: false }, () => false);
        mapAlert(`Hinterhalt! · Vorrang: ${CIRCLE_NAMES[sim.priority]}`);
        prioToasted.fill(false);
        heartReminded = false;
        benchToasted = false;
        sfx.hornBlast();
        sfx.setDrums(true);
        targets.setEnabled(false);
        combatView.setWarning(e.dirs);
        if (menu.open && (menu.socket === TRADER || menu.socket === WORKBENCH)) closeMenu();
        break;
      }
      case 'sideEnd': {
        sim.checkpoint = null;
        dropCombatToasts();
        if (e.outcome === 'won') {
          hud.toast('Hinterhalt abgewehrt');
          const rt = rewardText(e.rewards);
          if (rt) toastQueue.push({ text: `Belohnung: ${rt}`, time: TUNING.ui.toastTime });
        } else if (e.outcome === 'plundered') {
          hud.toast(plunderText(e.plunderE, e.plunderRelic));
          // sichtbarer Energie-Funkenstrom vom Herzstein zu den abdrehenden Räubern
          for (const en of combat.enemies) if (en.alive) burstAt('spark', en.x, en.y, en.z, 6, 4);
          burstAt('spark', 0, heartBase + HT.height, 0, 24, 9);
          plunderStream = TUNING.travel.plan.plunderFx;
          sfx.plunder();
        } else hud.toast('Die Räuber drehen ab');
        voyage.ambushEnded(e.outcome);
        sfx.hornBlast(1, true);
        sfx.setDrums(false);
        targets.setEnabled(true);
        combatView.setWarning([]);
        saveDirty = true;
        break;
      }
      case 'waveEnd': {
        sim.checkpoint = null;
        // „überstanden“ und Belohnung zuerst; Hinweise der beginnenden Ruhe, die in diesem Bild schon angestoßen wurden (Wartung
        // läuft, Energie war knapp – bei mehreren Schritten je Bild kommen sie vor dem Wellenende an), bleiben dahinter;
        // wartende Kampf-Hinweise (Drosselung, Zeitlupe) sind mit dem Wellenende veraltet
        const pending = toastQueue.splice(0).filter((q) => q.calm);
        if (hud.toastVisible && toastShown.at === realClock && toastShown.calm) pending.unshift({ text: toastShown.text, time: toastShown.time, calm: true });
        // QA M7: Ende der Sturmträger-Welle = Absturz des Sturmträgers (eigener Text statt „Welle 2 überstanden“)
        const carrierEnd = (isCarrierMission(mission.id) && e.wave === CARRIER_WAVE + 1) || (isForgeMission(mission.id) && e.wave === FORGE_WAVE + 1);
        hud.toast(carrierEnd ? (isForgeMission(mission.id) ? 'Die Esse ist erkaltet' : 'Sturmträger besiegt') : mission.lantern?.final || (isCoreMission(mission.id) && sim.mission.cores?.final) || (isSealMission(mission.id) && sim.mission.seals?.final) ? 'Schlusswelle überstanden' : `Welle ${e.wave} überstanden`);
        const rt = rewardText(e.rewards);
        // QA M7: Belohnung der Sturmträger-Welle steht in der Epilog-Tafel (Toast wäre dort verdeckt bzw. gedrängt)
        if (rt && !carrierEnd) toastQueue.push({ text: `Belohnung: ${rt}`, time: TUNING.ui.toastTime });
        // M4 2.3: Wellen-Kniffe sind schon gelernt – je Kniff ein Toast hinter „Welle n überstanden“
        // QA F7e: nur Kniffe, die wirklich eine Stufe gaben (nicht bei schon voller Stufe)
        for (const id of e.learned) toastQueue.push({ text: `Kniff gelernt: ${kniffName(id)} – an der Werkbank ausbauen`, time: TUNING.progress.learnToastTime });
        toastQueue.push(...pending);
        sfx.hornBlast(1, true);
        sfx.setDrums(false);
        targets.setEnabled(true);
        combatView.setWarning([]);
        saveDirty = true;
        break;
      }
      case 'gate': {
        // M9 8.3: Aschestrom – am Tor ist die Insel durch; noch nicht begonnene Wellen entfallen
        if (mission.id === 'm8') { queueToast(e.skipped.length ? `Durch den Aschestrom – ${e.skipped.length === 1 ? '1 Welle entfällt' : `${e.skipped.length} Wellen entfallen`}` : 'Durch den Aschestrom – Kurs Siegelriff', TUNING.ui.toastTime); break; }
        // M5 9.2: Tor – ausstehende Wellen entfallen, die Torwelle beginnt (Vorwarnung kam im selben Schritt)
        if (e.skipped.length) queueToast(`Die Verfolger fallen zurück – ${e.skipped.length === 1 ? '1 Welle' : `${e.skipped.length} Wellen`} entfallen`, TUNING.ui.toastTime);
        queueToast(`Torwache: ${e.size} Räuber`, TUNING.ui.toastTime);
        break;
      }
      case 'gateGrow': {
        // M5 25: Torwache wächst mit der Fahrzeit – beim ersten Mal erklärt, danach kurz
        sfx.gateHorn();
        queueToast(e.grown === 1 ? `Die Verfolger holen auf – Torwache wächst auf ${e.size} Räuber` : `Torwache wächst: ${e.size} Räuber`, TUNING.ui.toastTime);
        break;
      }
      case 'spark': {
        // M7 7.2: Kammer leuchtet, Glockenton n von 6; Selbst-Funke mit eigenem Hinweis
        lanternView.setSparks(e.sparks, gameTime);
        sfx.lanternBell(e.sparks);
        if (e.auto) queueToast('Das Gewitter streift die Laterne', TUNING.ui.toastTime, true);
        saveDirty = true;
        if (store && saveEnabled) saveTo(store, sim, Date.now());
        break;
      }
      case 'lanternFull':
        queueToast('Die Laterne brennt – die Räuber kommen, um sie zu löschen!', TUNING.ui.toastTime, true, { front: true });
        break;
      case 'energyHint':
        // Kap. 26.1 Nachtrag: Energiebilanz reicht absehbar nicht – nennt das Problem, keine Lösung
        queueToast('Für die Schlusswelle reicht die Energie absehbar nicht', TUNING.missions.m4.energyHint.toastTime, true, { tag: 'energyHint', when: () => mission.energyHint });
        break;
      case 'carrier': handleCarrierEvent(e.e); break;
      case 'forge': handleForgeEvent(e.e); break;
      // M9 9.2: Siegel – geschlossen (Ring verlöscht, Glocke), gesperrt (Wächter), falsch herum
      case 'seal': {
        const left = 3 - e.closed;
        sfx.lanternBell(Math.min(6, e.closed * 2));
        sealView.flash(e.seal, 'closed', gameTime);
        queueToast(left > 0 ? `Siegel geschlossen – die Glut weicht ein Stück (noch ${left})` : 'Alle Siegel kalt!', TUNING.ui.toastTime, true, { front: true });
        saveDirty = true;
        // Korrekturrunde 4c (QA M4/Review 4): ein geschlossenes Siegel bleibt – im Kampf in den Checkpoint nachtragen (Neuladen und
        // „Welle wiederholen“ behalten es), in der Ruhe normal speichern
        sealToCheckpoint(e.seal);
        if (store && saveEnabled) { if (sim.checkpoint && sim.mission.phase !== 'calm' && sim.mission.phase !== 'won') saveCheckpoint(); else doSave(); }
        break;
      }
      case 'sealsAll':
        queueToast(sim.mission.phase === 'calm' ? 'Die Räuber sammeln sich zur Schlusswelle' : 'Nach dieser Welle: die Schlusswelle', TUNING.ui.toastTime, true);
        break;
      case 'sealBlocked':
        sealView.flash(e.seal, 'blocked', gameTime);
        queueToast('Ein Wächter sitzt im Ring – erst abschießen', TUNING.ui.toastTime, false, { tag: 'sealHint' });
        break;
      case 'sealWrong':
        sealView.flash(e.seal, 'wrong', gameTime);
        queueToast('Steil von unten, mit der Glut', TUNING.ui.toastTime, false, { tag: 'sealHint' });
        break;
      case 'core': {
        // M9 7.3: Glutkerne – geborgen (Glasglocke, +40 E, Reserve), geraubt (Marker), abgeschossen (Schirm), verloren, nachgewachsen
        const M7 = TUNING.missions.m7, c = e.e;
        if (c.kind === 'coreGot') {
          sfx.coreChime(true);
          timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen);
          queueToast(`Glutkern geborgen · Kerne ${c.got}/${M7.need} · +${M7.coreEnergy} E`, TUNING.ui.toastTime, true, { front: true });
          const q = mission.cores.list[c.core];
          burstAt('warm', q.x, q.y, q.z, 14, 5);
          saveDirty = true;
          if (store && saveEnabled) saveTo(store, sim, Date.now());
        } else if (c.kind === 'coreHooked') { sfx.snagClack(); hud.toast(`Glutkern am Haken – landen zum Abliefern`); }
        else if (c.kind === 'coreStolen') { sfx.coreChime(false); queueToast('Ein Segler raubt einen Glutkern!', TUNING.ui.toastTime, false, { front: true }); }
        else if (c.kind === 'coreDropped') queueToast('Der Glutkern sinkt am Schirm – hol ihn!', TUNING.ui.toastTime, false);
        else if (c.kind === 'coreLost') queueToast('Glutkern verloren – das Riff glüht nach', TUNING.ui.toastTime, true);
        else if (c.kind === 'coreRegrown') queueToast('Ein Glutkern ist nachgewachsen', TUNING.ui.toastTime, true);
        else if (c.kind === 'coresFull') queueToast('Drei Kerne! Die Räuber sammeln sich zur Schlusswelle', TUNING.ui.toastTime, true, { front: true });
        break;
      }
      case 'won':
        refreshReplayAbort();
        // Korrekturrunde: Wiederholung gewonnen – Siegtafel statt Epilog, nur die feste Energie
        if (e.replayE !== undefined) { openPanel('victory'); sfx.victory(); queueToast(`${replayLabel(mission.id as MissionId)} gewonnen · +${Math.round(e.replayE)} E`, TUNING.ui.toastTime, true); saveDirty = true; break; }
        // M7 9: Sieg in Mission 5 – Absturz und Aufklaren, nach epilogDelay s die Epilog-Tafel
        if (isCarrierMission(mission.id)) { finishCampaign(); break; }
        // M9 11: Sieg in Mission 10 – Erkalten und Sinken, nach epilogDelay s Epilog 2
        if (isForgeMission(mission.id)) { finishChapter2(); break; }
        openPanel('victory'); sfx.victory(); saveDirty = true; break;
      case 'lost': startDefeat(); break;
      default: break;
    }
  };

  // ----- Sieg / Niederlage (M3 4.4, 4.5) -----
  const openPanel = (p: Panel) => {
    panel = p; panelSel = 0; panelArmed = false;
    closeMap();
    closeOverlays();
    hold.cancel();
    input.lockOnClick = false;
    if (document.pointerLockElement) document.exitPointerLock();
  };
  /** KI-Zustand vor der Niederlage-Sequenz (Debug setEnemyAI bleibt erhalten) */
  let aiBeforeDefeat = true;
  const startDefeat = () => {
    if (defeatTimer >= 0) return;
    defeatTimer = 0;
    // wartende Kampf-Hinweise der verlorenen Welle sind veraltet (F4)
    dropCombatToasts();
    // Gegner schweben nur noch und feuern nicht (Nachbesserung M3); Statistik ist ab 'lost' eingefroren
    aiBeforeDefeat = combat.aiEnabled;
    combat.aiEnabled = false;
    closeOverlays();
    if (mode === 'turret') exitTurret();
    forceDockGlider();
    timeCtl.set('normal', { instant: true });
    sfx.setTimeStep('normal');
    sfx.defeat();
    rig.startTransition(TUNING.mission.defeatCamTime);
    shake(TUNING.mission.defeatShake);
  };
  const endDefeat = () => {
    defeatTimer = -1;
    combat.clearAll();
    carrierView.clear();
    forgeView.clear();
    // Review 5: nach der Niederlage im Atem bleibt die Musik nicht ohne Trommeln
    sfx.forgeRhythm(false, false);
    combat.aiEnabled = aiBeforeDefeat;
    combatView.clearParticles();
    combatView.setWarning([]);
    rig.startTransition();
    openPanel('defeat');
  };
  /** Checkpoint laden (Retry): Stand vom Beginn der Vorwarnung, Vorwarnung beginnt neu. */
  const loadCheckpoint = (): boolean => {
    const cp = sim.checkpoint;
    const wave = Math.min(mission.wavesTotal, sim.mission.wavesDone + 1);
    combat.clearAll();
    combatView.clearParticles();
    // „Welle wiederholen“: veraltete Kampf-Toasts verwerfen (F4)
    dropCombatToasts();
    let ok = false;
    if (cp && applySave(sim, cp, true)) { sim.checkpoint = cp; ok = true; applyCheckpointHeartFloor(sim); }
    else {
      // ohne Checkpoint (Debug): nur Herzstein voll
      sim.heartHp = TUNING.heart.hp;
      sim.heartRepairing = false;
    }
    if (sim.heartHp <= 0) sim.heartHp = TUNING.heart.hp;
    forceDockGlider();
    timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen, true);
    mission.startWarning(ok ? sim.mission.wavesDone + 1 : wave);
    if (menu.open) closeMenu();
    return ok;
  };
  /** gemeinsame Aufräumarbeit beim Missionsbeginn bzw. Neubeginn */
  const resetRunState = () => {
    combat.clearAll();
    carrierView.clear(); carrierCam = 0; epilogT = -1;
    forgeView.clear(); forgeCam = 0; epilog2T = -1;
    sfx.forgeRhythm(false, false);
    combatView.clearParticles();
    combatView.setWarning([]);
    sim.checkpoint = null;
    targets.setEnabled(true);
    sfx.stopDrums();
    prioHintShown = false; prioToasted.fill(false); heartReminded = false;
    benchToasted = false; benchSkipCalm = false;
    stormHintShown = false; fatigueToasted = false;
    toastQueue.length = 0;
    if (menu.open) closeMenu();
  };
  /** M4 8.3: Mission beginnen (Ruhe vor Welle 1); Insel, Gürtel, Truhe, Kniffe, Energie bleiben. Schreibt missionStart. */
  const startMission = (id: MissionId) => {
    resetRunState();
    mission.begin(id);
    sim.missionStart = snapshot(sim, Date.now()) as unknown as Record<string, unknown>;
    if (store && saveEnabled) saveTo(store, sim, Date.now());
    hud.toast(`${missionName(id)} – erste Welle in ${mss(sim.mission.timer)}`);
    // M7 7.3: einmaliger Hinweis zur Laterne (hinter dem Start-Toast)
    if (isLanternMission(id)) queueToast('Ladungen folgen dem Vorrang – Wartung füllt die Laterne', TUNING.missions.m4.hintTime, true);
    // M9 9.2: Kalte Siegel – Einmal-Hinweis zum Ziel
    if (isSealMission(id)) queueToast(TUNING.missions.m9.hint, TUNING.missions.m9.hintTime, true);
    if (isForgeMission(id)) queueToast(TUNING.missions.m10.hint, TUNING.missions.m10.hintTime, true);
    saveDirty = true;
  };
  /**
   * M9 9.2: Die nächste Mission liegt an dem Wegpunkt, an dem die Insel schon angelegt hat (Mission 8 endet am Siegelriff, wo Mission 9
   * beginnt): nach dem Sieg „Weiter“ bzw. auf der Karte „Mission beginnen“ am eigenen Wegpunkt.
   */
  const nextHere = (): MissionId | null => {
    if (voyage.trip || sim.mission.phase !== 'won') return null;
    const nx = nextMission(mission.id), d = nodeDef(voyage.node);
    return nx && d.kind === 'mission' && d.mission === nx && !sim.missionsWon.includes(nx) ? nx : null;
  };
  /**
   * Mission neu beginnen: Mission 1 frischer Stand wie ?fresh (Bauten gehen verloren), sonst Stand beim Missionsbeginn.
   * Review R1: Fehlt der Startstand in einer späteren Mission (alter Stand, Debug), beginnt **dieselbe** Mission mit der jetzigen
   * Insel neu (Herzstein voll) – nie Rückfall auf Mission 1.
   */
  const restartMission = () => {
    // Korrekturrunde: in einer Wiederholung = abbrechen und dieselbe Wiederholung neu (Stand vor dem Start bleibt der Ausgang)
    const rp = sim.mission.replay;
    if (rp && sim.missionStart) {
      const id = sim.mission.id as MissionId, pre = sim.missionStart;
      if (abortReplay()) { startReplay(id, rp.to as NodeId | null, pre); return; }
    }
    const ms = sim.missionStart;
    if (mission.id !== TUNING.missions.order[0]) {
      const id = sim.mission.id as MissionId;
      // M7 9: „Auge des Sturms erneut“ – der Kampagnenstand (Ende, Statistik, Sieg in Mission 5) bleibt
      const keepCampaign = sim.campaign.done ? { ...sim.campaign, stats: { ...sim.campaign.stats } } : null;
      resetRunState();
      if (!(ms && applySave(sim, ms, false, true))) {
        sim.heartHp = TUNING.heart.hp;
        sim.heartRepairing = false;
        mission.begin(id);
      }
      // M5 R40: Passage – angelegt an D (missionStart), sofort wieder ablegen
      if (isPassageMission(id) && !voyage.trip) {
        const l = TUNING.travel.legs.find((q) => q.mission === id && (q.a === voyage.node || q.b === voyage.node));
        if (l) { voyage.driveUnlocked = true; voyage.depart(l.a === voyage.node ? l.b : l.a, undefined, true); }
        anchors.update(voyage, null, carry);
      }
      sim.missionStart = ms ?? snapshot(sim, Date.now()) as unknown as Record<string, unknown>;
      if (keepCampaign) { sim.campaign = keepCampaign; if (!sim.missionsWon.includes('m5')) sim.missionsWon.push('m5'); }
      sim.checkpoint = null;
      mission.paused = false;
      timeCtl.set('normal', { instant: true });
      timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen, true);
      if (mode === 'turret') exitTurret();
      forceDockGlider();
      player.setPosition(spawn);
      rig.yaw = 0; rig.pitch = TUNING.camera.restPitch;
      for (let i = 0; i < hpShow.length; i++) hpShow[i] = 0;
      if (store && saveEnabled) saveTo(store, sim, Date.now());
      hud.toast(`${missionName(mission.id)} – neu begonnen`);
      return;
    }
    combat.clearAll();
    combatView.clearParticles();
    combatView.setWarning([]);
    // QA F6: Funde sind dauerhafte Erkundungsfunde – auch der frische Neubeginn behält sie (Stufe gelernt, nicht ausgebaut)
    const keptFinds = [...sim.progress.found];
    // M5: Neubeginn behält den Fahrplan-Seed (gleiche Reise)
    const keptSeed = sim.voyage.seed;
    sim.reset();
    sim.voyage.setSeed(keptSeed);
    sim.keepFinds(keptFinds);
    mission.reset();
    mission.paused = false;
    targets.setEnabled(true);
    sfx.stopDrums();
    timeCtl.set('normal', { instant: true });
    timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen, true);
    if (mode === 'turret') exitTurret();
    forceDockGlider();
    player.setPosition(spawn);
    rig.yaw = 0; rig.pitch = TUNING.camera.restPitch;
    for (let i = 0; i < hpShow.length; i++) hpShow[i] = 0;
    prioHintShown = false; prioToasted.fill(false); heartReminded = false;
    benchToasted = false; benchSkipCalm = false;
    // QA F5: ein Neubeginn ist ein neuer Missionsdurchlauf – die Hinweise „einmal je Mission“ kommen wieder
    stormHintShown = false; fatigueToasted = false;
    toastQueue.length = 0;
    if (store && saveEnabled) saveTo(store, sim, Date.now());
    hud.toast(START_TOAST);
  };
  /** M5 3.1: Sieg-Tafel jeder Mission: „Zur Himmelskarte“ (vorausgewählt), „Weiter bauen“, „Mission neu beginnen“ */
  const panelButtons = (): string[] => {
    // Mission 1 beginnt frisch (Bauten weg); spätere Missionen kehren zum Stand beim Missionsbeginn zurück
    const armed = mission.id === TUNING.missions.order[0] ? 'Wirklich? Bauten gehen verloren' : 'Wirklich? Zurück zum Missionsbeginn';
    const restart = panelArmed ? armed : 'Mission neu beginnen';
    if (panel === 'epilog' || panel === 'epilog2') return ['Weiter frei spielen', 'Zur Himmelskarte'];
    if (panel === 'defeat') return [`Welle ${Math.min(mission.wavesTotal, sim.mission.wavesDone + 1)} wiederholen`, restart];
    // M9 9.2: liegt die nächste Mission am eigenen Wegpunkt, beginnt sie mit dem ersten Knopf
    const nh = nextHere();
    return [nh ? `${missionName(nh)} beginnen` : 'Zur Himmelskarte', 'Weiter bauen', restart];
  };
  const panelCount = () => (panel === 'victory' ? 3 : 2);
  /** Tafel-Knopf ausführen; Neubeginn (letzter Knopf) braucht eine Bestätigung. */
  const panelChoose = (i: number) => {
    if (panel === 'none') return;
    // M7 9: Epilog – keine Bestätigung, kein Neubeginn (M9 11: Epilog 2 ebenso)
    if (panel === 'epilog' || panel === 'epilog2') {
      panel = 'none'; panelArmed = false;
      input.lockOnClick = !input.usingTouch && !testMode;
      sfx.woodClick();
      if (i === 1) openMap();
      return;
    }
    const last = panelCount() - 1;
    if (i === last && !panelArmed) { panelArmed = true; panelArmedAt = performance.now(); panelSel = last; sfx.deny(); return; }
    if (i === last && performance.now() - panelArmedAt < TUNING.ui.confirmDelay * 1000) return; // ein doppelter Tipp bestätigt nicht
    const was = panel;
    panel = 'none'; panelArmed = false;
    input.lockOnClick = !input.usingTouch && !testMode;
    sfx.woodClick();
    if (i === last) restartMission();
    else if (was === 'defeat') loadCheckpoint();
    else if (i === 0 && was === 'victory' && nextHere()) startMission(nextHere()!);
    else if (i === 0) openMap();
    // Sieg „Weiter bauen“: freies Spiel, Mission bleibt 'won'
  };
  hud.onPanelButton = (i) => { if (panel !== 'none') { panelSel = i; panelChoose(i); } };

  // ---------- M5 Reise: Himmelskarte (3), Fahrt (4), Ankerplatz (4.5) ----------
  const voyage = sim.voyage;
  const streaks = new TravelStreaks(scene, isTouchDevice());
  const passageScenery = new PassageScenery(scene, isTouchDevice());
  /** Verschiebung der vorbeiziehenden Welt (m) – nur Darstellung */
  let travelOx = 0, travelOz = 0;
  const carry = new THREE.Vector3();
  let anchorsDirty = false;
  let mapUiTimer = 0, mapFrame = 0, renderCount = 0, farPending = true, revealT = 0;
  const onHomeNow = () => mode !== 'glider' && !player.dead && onHomeIsland(player.position.x, player.position.z, island.edge);
  const blockReason = () => departBlock({ phase: sim.mission.phase, onHome: onHomeNow(), trip: !!voyage.trip });
  let driveHintShown = false;
  const tripFrac = () => { const tr = voyage.trip; return tr ? Math.max(0, Math.min(1, tr.dist / tr.length)) : 0; };
  /** offene (nicht geborgene) Relikte je Wegpunkt */
  const openRelics = (id: NodeId) => {
    let n = 0;
    TUNING.relics.spawns.forEach((r) => { if ((r.island === 'neighbor' ? 'A' : r.island) === id && !sim.collected.has(r.id)) n++; });
    return n;
  };
  const round5 = (v: number) => Math.round(v / 5) * 5;
  // Q2: Missionen außerhalb von missions.order (z. B. m8, noch nicht gebaut) gelten als nicht gewonnen
  const missionWon = (m: string | undefined) => {
    if (!m) return false;
    const i = TUNING.missions.order.indexOf(m as MissionId);
    return i >= 0 && (i < TUNING.missions.order.indexOf(mission.id as MissionId) || (m === mission.id && sim.mission.phase === 'won'));
  };
  const nodeKind = (id: NodeId) => {
    const d = nodeDef(id);
    if (d.kind === 'locked') return 'gesperrt';
    if (d.kind === 'mission') return `Mission ${TUNING.missions.order.indexOf(d.mission as MissionId) + 1}`;
    return 'Rast';
  };
  const regionIcon = (l: (typeof TUNING.travel.legs)[number]) => TUNING.travel.regions[l.region]?.icon ?? 'calm';
  const mapLegs = TUNING.travel.legs.map((l) => ({ id: l.id, a: l.a, b: l.b, done: false, open: legOpen(l) && legUnlocked(l, sim.missionsWon), icon: regionIcon(l), ev: false }));
  /**
   * Passage noch zu (Nachlauf M5): Ein Teilstück mit Mission öffnet erst, wenn die Mission davor gewonnen ist – vorher zeigt die Karte
   * es gesperrt mit Grund (z. B. an der Sturmkante während Mission 2). '' = offen.
   */
  /** Q2: Mission außerhalb von missions.order ⇒ „Mission N – folgt“, sonst '' */
  const missionLater = (m: string): string => {
    if ((TUNING.missions.order as readonly string[]).includes(m)) return '';
    const n = /^m(\d+)$/.exec(m);
    return n ? `Mission ${n[1]} – folgt` : '';
  };
  const passageGate = (to: NodeId): string => {
    const l = legBetween(voyage.node, to);
    const m = l?.mission;
    if (!m || missionWon(m) || passageMission(to)) return '';
    const i = TUNING.missions.order.indexOf(m as MissionId);
    // Q2: Mission noch nicht gebaut (nicht in missions.order) ⇒ „Mission 8 – folgt“
    if (i < 0) return missionLater(m) || 'Passage noch gesperrt';
    return i > 0 ? `Öffnet nach dem Sieg in Mission ${i}` : 'Passage noch gesperrt';
  };
  /** Erreichbare Nachbarn für Karte und Auswahl: offene Teilstücke ohne gesperrte Passage */
  const mapReachable = (): NodeId[] => voyage.reachable().filter((id) => !passageGate(id));
  const mapModel: MapModel = { node: 'A', visited: [], reachable: [], legs: mapLegs, relics: {}, won: {}, trip: null, sheetsOpen: {} };
  const buildMapModel = (): MapModel => {
    const m = mapModel;
    m.node = voyage.node; m.visited = voyage.visited; m.reachable = mapReachable();
    // R6: befahrene Teilstücke tragen das Symbol ihres Ereignisses (aus dem Fahrplan; Stille: Strich)
    for (const l of mapLegs) {
      l.done = voyage.legDone(l.id as LegId);
      // Passage vor dem Sieg in der Mission davor: gestrichelt-blass wie gesperrt (vom aktuellen Wegpunkt aus mit Grund im Infofeld)
      const def = TUNING.travel.legs.find((q) => q.id === l.id)!;
      const here = voyage.node === def.a ? def.b : voyage.node === def.b ? def.a : null;
      const gated = !!def.mission && !missionWon(def.mission) && !(here && passageMission(here));
      l.open = legOpen(def) && legUnlocked(def, sim.missionsWon) && !gated;
      const pe = voyage.plan[l.id as LegId];
      l.ev = l.done && !!pe;
      l.icon = l.ev ? pe!.kind : regionIcon(TUNING.travel.legs.find((q) => q.id === l.id)!);
    }
    m.relics = {}; m.won = {};
    for (const id of NODE_IDS) { const n = openRelics(id); if (n) m.relics[id] = n; if (missionWon(nodeDef(id).mission)) m.won[id] = true; }
    const tr = voyage.trip;
    m.trip = tr ? { from: tr.from, to: tr.to, frac: Math.round(tripFrac() * 50) / 50 } : null;
    m.sheetsOpen = {};
    for (const sh of TUNING.travel.sheets) m.sheetsOpen[sh.id] = sheetUnlocked(sh.id, sim.missionsWon);
    // M9 2.2: Randknoten I pulsiert einmal (teaserPulseTime s) nach der Freischaltung
    m.pulse = sim.campaign.chapter2.unlocked && !sim.campaign.chapter2.pulseSeen ? 'I' : null;
    return m;
  };
  /** M7 9: „Auge des Sturms erneut“ – Kampagne beendet, Insel an H, Mission 5 nicht im Kampf */
  const canReplayEye = () => sim.campaign.done && !voyage.trip && nodeDef(voyage.node).mission === 'm5' && isCarrierMission(mission.id) && (sim.mission.phase === 'won' || sim.mission.phase === 'calm') && !!sim.missionStart;
  /**
   * M9 11: nach dem Kapitelende „<Name> erneut“ an J, L, M, N (Mission 6, 7, 9, 10) – ab dem jetzigen Inselstand, der Kampagnenstand
   * bleibt. Nur angelegt, nicht im Kampf (nach einem Sieg bzw. in der Ruhe derselben Mission).
   */
  const replayHere = (): MissionId | null => {
    if (!sim.campaign.chapter2.done || voyage.trip) return null;
    const d = nodeDef(voyage.node), id = d.mission as MissionId | undefined;
    const order = TUNING.missions.order;
    if (d.kind !== 'mission' || !id || order.indexOf(id) < order.indexOf('m6') || isPassageMission(id) || !sim.missionsWon.includes(id)) return null;
    const ph = sim.mission.phase;
    return ph === 'won' || (ph === 'calm' && mission.id === id) ? id : null;
  };
  /** M9 11: Mission 8 erneut – legt an L nach M ab (Passage), sonst wie replayHere */
  const replayPassage = (to: NodeId): MissionId | null => {
    if (!sim.campaign.chapter2.done || voyage.trip || sim.mission.phase !== 'won') return null;
    const l = legBetween(voyage.node, to), id = l?.mission as MissionId | undefined;
    return l && id && l.a === voyage.node && isPassageMission(id) && TUNING.missions.order.indexOf(id) >= TUNING.missions.order.indexOf('m6') && sim.missionsWon.includes(id) ? id : null;
  };
  /** Korrekturrunde: Wiederholungen geben keine Relikte, Kniffe oder Wellen-Energie */
  const REPLAY_REWARD_LINE = `Ohne Relikte und Kniffe · Sieg +${TUNING.campaign.chapter2.replayReward} E`;
  const replayLabel = (id: MissionId) => `${missionName(id)} ${TUNING.campaign.chapter2.replaySuffix}`;
  /**
   * Wiederholung beginnen: Mission bzw. Passage neu, danach Kampagnenstand (Kapitel, Statistik, gewonnene Missionen) zurück.
   * Korrekturrunde: Flag mission.replay (keine Wellenbelohnungen, Sieg +replayReward E); missionStart = Stand vor dem Start, damit
   * „Wiederholung abbrechen“ und „Mission neu beginnen“ ihn ohne Strafe wiederherstellen.
   */
  const startReplay = (id: MissionId, to: NodeId | null, pre?: Record<string, unknown>) => {
    const before = pre ?? snapshot(sim, Date.now()) as unknown as Record<string, unknown>;
    const c = sim.campaign;
    const keep: typeof c = { ...c, stats: { ...c.stats }, chapter2: { ...c.chapter2, stats: { ...c.chapter2.stats } } };
    const won = [...sim.missionsWon];
    closeMap();
    if (to) departPassage(to, id); else startMission(id);
    sim.campaign = keep;
    sim.missionsWon.length = 0;
    for (const m of won) sim.missionsWon.push(m);
    sim.mission.replay = { to };
    sim.missionStart = before;
    if (store && saveEnabled) saveTo(store, sim, Date.now());
    hud.toast(`${replayLabel(id)} – Räuber in ${mss(sim.mission.timer)}`);
    saveDirty = true;
    refreshReplayAbort();
  };
  /** Korrekturrunde: Wiederholung abbrechen – Stand vor dem Start (Insel, Energie, Wegpunkt) ohne Strafe; false = keine Wiederholung */
  const abortReplay = (): boolean => {
    const pre = sim.missionStart;
    if (!sim.mission.replay || !pre) return false;
    resetRunState();
    if (!applySave(sim, pre, false, true)) return false;
    sim.missionStart = null;
    sim.checkpoint = null;
    mission.paused = false;
    timeCtl.set('normal', { instant: true });
    timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen, true);
    if (mode === 'turret') exitTurret();
    forceDockGlider();
    anchors.update(voyage, null, carry);
    player.setPosition(spawn);
    if (store && saveEnabled) saveTo(store, sim, Date.now());
    hud.toast(TUNING.campaign.chapter2.replayAbortToast);
    refreshReplayAbort();
    return true;
  };
  /** M9 5.3: Infozeile des festen Händlers */
  const STATION_LINE = `${TUNING.travel.trader.station.name} am Ankerplatz – Glut-Ankauf ${TUNING.travel.trader.station.sellGlut} E`;
  const mapInfo = (sel: NodeId | null): MapInfo | null => {
    if (!sel) return null;
    const d = nodeDef(sel);
    const n = openRelics(sel);
    // L2: Name in Zeile 1, Art und Relikte klein darunter
    const title = d.name;
    const sub = `${nodeKind(sel)}${n ? ` · ${n === 1 ? '1 Relikt' : `${n} Relikte`}` : ''}`;
    const tr = voyage.trip;
    if (tr) {
      const ev = tr.event;
      const held = tr.status === 'event' && ev ? (ev.kind === 'wreck' ? 'Beigedreht · Wrack' : ev.kind === 'trader' ? 'Beigedreht · Krämerfloß' : 'Beigedreht · Hinterhalt') : '';
      const lines = sel === tr.to ? [held || `Fahrt · ${Math.round(tripFrac() * 100)} %`, `noch ≈ ${Math.max(0, Math.round(tr.length - tr.dist))} m`] : ['Erst nach der Ankunft wählbar'];
      return { title, sub, lines, warn: '', button: 'Ablegen', blocked: 'Unterwegs', canGo: false };
    }
    if (sel === voyage.node) {
      // M7 9: nach dem Kampagnenende lässt sich Mission 5 an H erneut beginnen (ab missionStart, Kampagnenstand bleibt)
      if (canReplayEye()) return { title, sub, lines: ['Hier liegt die Insel', 'Auge des Sturms erneut – ab dem Missionsbeginn, der Kampagnenstand bleibt'], warn: '', button: 'Auge des Sturms erneut', blocked: '', canGo: true };
      const rp = replayHere();
      if (rp) return { title, sub, lines: ['Hier liegt die Insel', `${replayLabel(rp)} – ${TUNING.campaign.chapter2.replayLine}`, REPLAY_REWARD_LINE], warn: '', button: replayLabel(rp), blocked: '', canGo: true };
      const nh = nextHere();
      if (nh) return { title, sub, lines: ['Hier liegt die Insel', `${missionName(nh)} · ${missionWaves(nh).length} Wellen · Ruhe ${mss(missionCalm(nh, 0))}`], warn: '', button: 'Mission beginnen', blocked: '', canGo: true };
      return { title, sub, lines: ['Hier liegt die Insel', ...(d.station ? [STATION_LINE] : [])], warn: '', button: '', blocked: '', canGo: false };
    }
    const l = legBetween(voyage.node, sel);
    if (d.kind === 'locked') return { title, sub, lines: ['Sturmgürtel – folgt'], warn: '', button: '', blocked: '', canGo: false };
    // M7 3.2: Wegpunkt eines gesperrten Blatts bzw. gesperrtes Teilstück (Sturmgürtel erst nach dem Sieg in Mission 3)
    const sheetLock = TUNING.travel.sheets.find((q) => q.id === nodeSheet(sel) && !sheetUnlocked(q.id, sim.missionsWon));
    if (sheetLock) return { title, sub, lines: [`${sheetLock.label} – öffnet nach dem Sieg in Mission ${TUNING.missions.order.indexOf(sheetLock.unlock as MissionId) + 1}`], warn: '', button: '', blocked: '', canGo: false };
    if (!l) return { title, sub, lines: ['Nicht direkt erreichbar', ...(d.teaser ? [d.teaser] : [])], warn: '', button: '', blocked: '', canGo: false };
    if (l.unlock && !legUnlocked(l, sim.missionsWon)) {
      const reg0 = TUNING.travel.regions[l.region];
      return { title, sub, lines: [`${l.length} m`, `${reg0?.label ?? ''}: ${reg0?.hint ?? ''}`, ...(d.teaser ? [d.teaser] : [])], warn: '', button: 'Ablegen', blocked: 'Gesperrt – folgt', canGo: false };
    }
    // QA F9: nach dem Sieg ist die Passage eine gewöhnliche Fahrt („Passage: befahren · ruhige Fahrt“, ohne „Mission 3“)
    const reg = TUNING.travel.regions[l.mission && missionWon(l.mission) && TUNING.travel.regions[`${l.region}Done`] ? `${l.region}Done` : l.region];
    if (!legOpen(l)) {
      // Q2: Passage einer noch nicht gebauten Mission (z. B. L–M, Mission 8) ⇒ „Mission 8 – folgt“
      const later = l.mission ? missionLater(l.mission) : '';
      return { title, sub, lines: [`${reg?.label ?? ''}: ${reg?.hint ?? ''}`, later || 'Passage folgt'], warn: '', button: '', blocked: later, canGo: false };
    }
    const gate = passageGate(sel);
    if (gate) return { title, sub, lines: [`${l.length} m`, `${reg?.label ?? ''}: ${reg?.hint ?? ''}`], warn: '', button: 'Ablegen', blocked: gate.endsWith('folgt') ? gate : `Gesperrt – ${gate}`, canGo: false };
    const rpm = replayPassage(sel);
    if (rpm) {
      const blocked = blockReason();
      return { title, sub: `${missionName(rpm)} · ${TUNING.missions.m8.list.length} Wellen · Krampen`, lines: [`${l.length} m`, `${replayLabel(rpm)} – ${TUNING.campaign.chapter2.replayLine}`, REPLAY_REWARD_LINE, 'Die Mission beginnt mit dem Ablegen', ...(TUNING.travel.legs.some((q) => q.mission !== rpm && ((q.a === sel && q.b !== voyage.node) || (q.b === sel && q.a !== voyage.node))) ? ['Ruhige Fahrt: über einen anderen Weg'] : [])], warn: '', button: replayLabel(rpm), blocked, canGo: !blocked };
    }
    const pm = passageMission(sel);
    if (pm) {
      // M5 9.1: Passage – die Mission beginnt mit dem Ablegen
      const pe = voyage.estimateTo(sel, sim.storedNet, Math.max(0, sim.income - sim.drain), true)!;
      const blocked = blockReason();
      return {
        title, sub: pm === 'm8' ? `${missionName(pm)} · ${TUNING.missions.m8.list.length} Wellen · Krampen` : `${missionName(pm)} · ${TUNING.missions.m3.list.length} Wellen + Tor`,
        lines: [`${l.length} m · ≈ ${mss(round5(pe.time))} · ≈ ${round5(pe.cost)} E`, `Speicher ${Math.floor(sim.storedNet)} E`, 'Die Mission beginnt mit dem Ablegen'],
        warn: '', button: 'Mission beginnen', blocked, canGo: !blocked,
      };
    }
    const est = voyage.estimateTo(sel, sim.storedNet, Math.max(0, sim.income - sim.drain))!;
    const lines = [`${l.length} m · ≈ ${mss(round5(est.time))} · ≈ ${round5(est.cost)} E`, `Speicher ${Math.floor(sim.storedNet)} E`];
    if (reg) lines.push(`${reg.label}: ${reg.hint}`);
    // M7 3.4: Sturm auf der Fahrt (Böen; Gewitterzelle mit Lage auf der Strecke)
    if (l.storm) {
      const c = l.storm.cell;
      // M7 Stufe 2 (Lead-Punkt 4): Text folgt dem Verhalten – Blitze in der Zelle erst nach dem Blitzfänger-Fund, E–F halber Schaden
      const live = sim.collected.has('E1') || voyage.cargoSeen > 0;
      const cellText = c ? ` · Gewitterzelle bei ${Math.round(c[0] * l.length)}–${Math.round(c[1] * l.length)} m${live ? ` – Blitze treffen Gebäude${(l.storm.cellDamageMul ?? 1) < 1 ? ' (halber Schaden)' : ''}` : ' – noch ohne Blitze'}` : '';
      lines.push(`Sturm: Böen${l.storm.gustMul ? ` ×${String(l.storm.gustMul).replace('.', ',')}` : ''}${cellText}`);
    }
    if (d.teaser) lines.push(d.teaser);
    if (d.station) lines.push(STATION_LINE);
    if (d.kind === 'mission' && !missionWon(d.mission) && d.mission === nextMission(mission.id)) {
      const mc = TUNING.missions[d.mission as MissionId] as { waves?: readonly unknown[] } | undefined;
      const waves = mc?.waves?.length;
      if (isLanternMission(d.mission as MissionId)) lines.push(`${missionName(d.mission as MissionId)} · Laterne braucht ${TUNING.missions.m4.lanternNeed} Funken · Ankunft beginnt die Ruhe (${mss(missionCalm(d.mission as MissionId, 0))})`);
      else lines.push(`${missionName(d.mission as MissionId)}${waves ? ` · ${waves} Wellen` : ''} · Ankunft beginnt die Ruhe (${mss(TUNING.waves.calmFirst * TUNING.mission.difficulty.calmMul)})`);
    }
    const warn = est.drift ? `Speicher reicht für ≈ ${Math.round(est.coverage * 100)} % – danach Grundfahrt (langsamer, ≈ ${mss(round5(est.time))})` : '';
    const blocked = blockReason();
    return { title, sub, lines, warn, button: 'Ablegen', blocked, canGo: !blocked };
  };
  const skyMap = new SkyMap(document.body);
  /** L1: Hinweisband im Infofeld (Restzeit s, Echtzeit) */
  let mapAlertT = 0;
  /** M9 2.2: Sekunden, die der Randknoten I schon pulsiert hat */
  let mapPulseT = 0;
  const mapAlert = (text: string) => { if (!skyMap.isOpen) return; skyMap.setAlert(text); mapAlertT = TUNING.travel.map.alertTime; };
  /** Wählbare Wegpunkte (Tastatur/Gamepad): erreichbare Nachbarn; unterwegs nur das Ziel */
  const mapCycle = (): NodeId[] => voyage.trip ? [voyage.trip.to] : mapReachable();
  const mapSelect = (id: NodeId) => {
    if (skyMap.selected !== id) { skyMap.selected = id; sfx.tick(); }
    // M7 3.2: Wegpunkt auf einem anderen Blatt (Tastatur/Gamepad) – dorthin blättern
    if (skyMap.isOpen && !skyMap.shows(id)) mapSetSheet(nodeSheet(id), false);
    mapUiTimer = 0;
  };
  /** M7 3.2: Blatt wechseln; gesperrt → Absage mit Hinweisband. sound: Papier-Geräusch beim Umblättern */
  const mapSetSheet = (id: SheetId, sound = true): boolean => {
    if (!sheetUnlocked(id, sim.missionsWon)) {
      const sh = TUNING.travel.sheets.find((q) => q.id === id)!;
      sfx.deny();
      skyMap.setAlert(`${sh.label} – öffnet nach dem Sieg in Mission ${TUNING.missions.order.indexOf(sh.unlock as MissionId) + 1}`); mapAlertT = TUNING.travel.map.alertTime;
      return false;
    }
    if (skyMap.sheet !== id) {
      skyMap.setSheet(id);
      if (sound) sfx.paper();
      // Auswahl folgt dem Blatt: steht der gewählte Wegpunkt nicht darauf, der erste erreichbare des Blatts (sonst keiner)
      if (skyMap.selected && !skyMap.shows(skyMap.selected)) skyMap.selected = mapCycle().find((n) => skyMap.shows(n)) ?? null;
    }
    mapUiTimer = 0;
    return true;
  };
  /** M7 3.2: Randknoten – 1. Tipp wählt (Infofeld, „Ablegen“), 2. Tipp blättert zum Blatt des Wegpunkts */
  const mapEdge = (id: NodeId) => {
    if (skyMap.selected !== id) { mapSelect(id); return; }
    mapSetSheet(nodeSheet(id));
  };
  const openMap = () => {
    if (menu.open) closeMenu();
    if (view.open) closeBuildView();
    const c = mapCycle();
    skyMap.selected = c[0] ?? null;
    // M7 3.2: Blatt des aktuellen Wegpunkts (unterwegs: Blatt des Teilstücks)
    skyMap.sheet = voyage.trip ? legSheet(legBetween(voyage.trip.from, voyage.trip.to)!) : nodeSheet(voyage.node);
    if (skyMap.selected && !skyMap.shows(skyMap.selected)) skyMap.sheet = nodeSheet(skyMap.selected);
    skyMap.open();
    hud.root.classList.add('map');
    document.body.classList.add('map-open');
    hud.holdToasts = true;
    mapAlertT = 0;
    input.lockOnClick = false;
    if (document.pointerLockElement) document.exitPointerLock();
    skyMap.update(buildMapModel(), mapInfo(skyMap.selected));
    sfx.paper();
  };
  const closeMap = () => {
    if (!skyMap.isOpen) return;
    skyMap.close();
    hud.root.classList.remove('map');
    document.body.classList.remove('map-open');
    // L1: zurückgehaltene Toasts nachholen
    hud.holdToasts = false;
    for (const q of hud.takeHeld()) queueToast(q.text, q.time);
    input.lockOnClick = !input.usingTouch && !testMode;
    sfx.woodClick();
  };
  /** Ablegen zum gewählten Wegpunkt (Knopf, E/Enter, A) */
  const departTo = (to: NodeId): string => {
    const gate = passageGate(to);
    const why = gate ? `Gesperrt – ${gate}` : blockReason();
    if (why) { sfx.deny(); hint(why); return why; }
    const pm = passageMission(to);
    if (pm) return departPassage(to, pm);
    if (!voyage.depart(to)) { sfx.deny(); return 'Nicht direkt erreichbar'; }
    closeMap();
    hud.toast(`Ablegen – Kurs ${nodeName(to)}`);
    saveDirty = true;
    return '';
  };
  /**
   * M5 9.1: Passage-Mission beginnt mit dem Ablegen. Fahrthebel wird freigeschaltet; missionStart ist der Stand angelegt an D mit
   * begonnener Mission (R33); „Mission neu beginnen“ lädt ihn und legt sofort wieder ab (R40).
   */
  const departPassage = (to: NodeId, id: MissionId): string => {
    resetRunState();
    mission.begin(id);
    voyage.driveUnlocked = true;
    // R33: missionStart = angelegt an D (Mission 3 begonnen, noch nicht abgelegt); dann Ablegen
    sim.missionStart = snapshot(sim, Date.now()) as unknown as Record<string, unknown>;
    if (!voyage.depart(to, undefined, true)) { sfx.deny(); return 'Nicht direkt erreichbar'; }
    closeMap();
    if (store && saveEnabled) saveTo(store, sim, Date.now());
    hud.toast(`${missionName(id)} – Ablegen, Räuber in ${mss(sim.mission.timer)}`);
    // M9 8: Krampen-Hinweis (einmal je Missionsbeginn)
    if (id === 'm8') queueToast(TUNING.missions.m8.hint, TUNING.missions.m8.hintTime, true);
    else if (!driveHintShown) {
      driveHintShown = true;
      const key = input.usingTouch ? 'Hebel antippen' : `[${kt('driveNext')}]`;
      queueToast(`Fahrthebel ${key}: Treiben spart, Volle Fahrt eilt – Wartung vor gibt dem Antrieb Vorrang`, TUNING.missions.m3.driveHintTime, true);
      // M5 25: „Verfolger holen auf“ – die Torwache wächst ab gateGrow.from s Fahrzeit
      queueToast(`Die Verfolger holen auf: ab ${mss(TUNING.missions.m3.gateGrow.from)} wächst die Torwache – wer trödelt, trifft am Tor auf mehr`, TUNING.missions.m3.driveHintTime, true);
    }
    saveDirty = true;
    return '';
  };
  /** Mission der Passage zum Ziel (nur wenn sie die nächste Mission ist und die jetzige gewonnen) */
  const passageMission = (to: NodeId): MissionId | null => {
    const l = legBetween(voyage.node, to);
    const m = l?.mission;
    return m && isPassageMission(m) && sim.mission.phase === 'won' && nextMission(mission.id) === m && !sim.missionsWon.includes(m as MissionId) ? m as MissionId : null;
  };
  const mapGo = () => {
    const s = skyMap.selected;
    if (s && s === voyage.node && canReplayEye()) { closeMap(); restartMission(); return; }
    if (s && s === voyage.node && replayHere()) { startReplay(replayHere()!, null); return; }
    if (s && s !== voyage.node && replayPassage(s)) { if (blockReason()) { sfx.deny(); return; } startReplay(replayPassage(s)!, s); return; }
    if (s && s === voyage.node && nextHere()) { closeMap(); startMission(nextHere()!); return; }
    if (s) departTo(s); else sfx.deny();
  };
  skyMap.onSelect = (id) => mapSelect(id);
  skyMap.onEdge = (id) => mapEdge(id);
  skyMap.onTab = (id) => mapSetSheet(id);
  skyMap.onGo = () => mapGo();
  skyMap.onClose = () => closeMap();
  const handleMap = () => {
    const c = mapCycle();
    const step = (d: number) => {
      if (c.length === 0) return;
      const i = skyMap.selected ? c.indexOf(skyMap.selected) : -1;
      mapSelect(c[i < 0 ? 0 : (i + d + c.length) % c.length]);
    };
    if (input.pressed('viewNext') || input.pressed('menuDown')) step(1);
    else if (input.pressed('viewPrev') || input.pressed('menuUp')) step(-1);
    // M7 3.2: Blatt wechseln – tabPrev/tabNext ohne die Codes, die auf der Karte „Ablegen“ (confirm) gehören (E bleibt Ablegen)
    const sheetStep = mapSheetStep(input.keys, (c) => input.pressedCode(c));
    if (sheetStep !== 0) {
      const sh = TUNING.travel.sheets, i = sh.findIndex((q) => q.id === skyMap.sheet);
      mapSetSheet(sh[(i + sheetStep + sh.length) % sh.length].id);
    }
    const st = menu.stick(input.stick.y);
    if (st !== 0) step(st);
    input.touch.takeTaps();
    if (input.pressed('cancel')) closeMap();
    // Linksklick gehört der Tafel (Knopf), nicht der Aktion „bestätigen“
    else if (input.keys.confirm.some((k) => k !== 'Mouse0' && input.pressedCode(k))) mapGo();
  };
  /** Fester Schritt: Ankerinseln setzen, Figur mitnehmen, Welt verschieben (nach sim.endStep, vor world.step). */
  const stepAnchors = (h: number) => {
    const tr = voyage.trip;
    if (tr) {
      const a = tripHeading(voyage) * DEG, d = tr.speed * h * TUNING.travel.visual.cloudScrollMul;
      travelOx -= Math.cos(a) * d; travelOz -= Math.sin(a) * d;
    }
    anchors.update(voyage, mode === 'foot' && !player.dead ? player.position : null, carry);
    if (anchors.moved) anchorsDirty = true;
    if (carry.x !== 0 || carry.y !== 0 || carry.z !== 0) player.shift(carry.x, carry.y, carry.z);
  };
  anchors.update(voyage, null, carry);
  // ---------- M5 Etappe 2: Ereignisse (5.3 Beidrehen, 6 Wrack, 7 Händler, 8 Hinterhalt) ----------
  const eventView = new EventView(scene, world, RAPIER, island.edge, island.heightAt);
  const wreck = new WreckState();
  /** M7 6: Sturmgut (Bündel ruhen in der Welt, die Insel fährt vorbei) */
  const cargo = new CargoState();
  const cargoGust = { ux: 0, uz: 0, env: 0 };
  /** M9 5.1: Steigfund (Bündel steigt in einer Riffsäule neben der Strecke) */
  const updraft = new UpdraftState();
  const ensureUpdraft = () => {
    const tr = voyage.trip, ev = tr?.event;
    if (!tr || !ev || ev.kind !== 'updraft' || ev.phase !== 'active') return;
    if (updraft.seed !== ev.seed || updraft.taken !== ev.taken) {
      // Startpunkt: Strecke beim Auslösen (eventAt bzw. Debug: jetzige Strecke − schon gestiegene Zeit × Fahrt ist nicht nötig – die Säule liegt weltfest bei at·Länge + ahead)
      updraft.setup(ev.seed, updraftPart(ev.seed, ev.first, ev.at * tr.length, !sim.collected.has('I1')), ev.taken, ev.hooked, ev.gone);
    }
  };
  /** Sturmgut-Zustand an das Ereignis binden (Sturmgut voraus, Laden) */
  const ensureCargo = () => {
    const tr = voyage.trip, ev = tr?.event;
    if (!tr || !ev || ev.kind !== 'cargo' || ev.phase !== 'active') return;
    if (cargo.seed !== ev.seed || cargo.taken !== ev.taken) cargo.setup(ev.seed, cargoParts(ev.seed, ev.first, ev.at, tr.length), ev.taken, ev.hooked, ev.gone);
  };
  /** Tausch-Tafel: zweiter Schritt („… geben“) und Seite */
  let traderGiving: 'part' | 'scroll' | null = null;
  let traderPage = 0;
  /** Wrack-Rückfrage im Herzstein-Menü (6.3) */
  let heartConfirm = false;
  /** tr.away beim Weiterfahren – Besucher treibt um die seitdem gefahrene Strecke ab */
  let visitorAway0 = 0;
  /** zweiter Glockenschlag beim Beidrehen (s, Echtzeit; < 0 = keiner) */
  let bellAgain = -1;
  let nearTraderNow = false;
  const tripEvent = () => voyage.trip?.event ?? null;
  /** laufendes Ereignis einer Art (angelegt bzw. aktiv) */
  const activeEvent = (kind: string) => { const ev = tripEvent(); return ev && ev.kind === kind && voyage.trip!.status === 'event' && ev.phase === 'active' ? ev : null; };
  /**
   * M9 5.3: fester Händler am Glimmhang – liegt an, solange die Insel dort ankert und kein Kampf läuft. Zähler je Besuch (neu beim
   * Ankern; Laufzeit, nicht gespeichert). Teilt Tafel und Floß mit dem Händler-Ereignis der Fahrt.
   */
  const stationEv = newTripEvent('trader', 0, 0);
  stationEv.phase = 'active';
  let stationNode: NodeId | null = null;
  const stationOn = () => !voyage.trip && !!nodeDef(voyage.node).station && !sim.inCombat && sim.mission.phase !== 'warning' && sim.mission.phase !== 'attack' && sim.mission.phase !== 'lost';
  const stationVisit = () => {
    const vs = voyage.station;
    if (!stationOn()) {
      if (voyage.trip) { stationNode = null; if (vs.node) { vs.node = ''; vs.sold = 0; vs.bought = false; vs.part = false; } }
      return null;
    }
    if (stationNode !== voyage.node) {
      stationNode = voyage.node;
      // Korrekturrunde 4c (QA L4): gespeicherter Besuch am selben Wegpunkt behält seine Zähler
      const same = vs.node === voyage.node;
      stationEv.sold = same ? vs.sold : 0; stationEv.bought = same && vs.bought; stationEv.part = same && vs.part;
      stationEv.seed = (voyage.seed ^ Math.imul(voyage.legsDone.length + 1, 0x9e3779b1)) >>> 0;
    }
    // Zähler in den Reisestand spiegeln (gespeichert mit dem nächsten Speichern)
    vs.node = voyage.node; vs.sold = stationEv.sold; vs.bought = stationEv.bought; vs.part = stationEv.part;
    return stationEv;
  };
  /** Händler, an dem gerade gehandelt werden kann: Ereignis der Fahrt bzw. fester Händler */
  const traderEv = () => activeEvent('trader') ?? stationVisit();
  const traderIsStation = () => !activeEvent('trader') && !!stationVisit();
  /** Lage des Besuchers: Abstand vom Ankerplatz (−1 = nicht da) und Richtung (rad) */
  const visitor = { off: -1, dir: 0 };
  const computeVisitor = () => {
    const tr = voyage.trip, ev = tr?.event;
    visitor.off = -1;
    if (!tr || !ev || (ev.kind !== 'wreck' && ev.kind !== 'trader')) return;
    if (ev.phase === 'arrive') {
      const u = Math.min(1, ev.t / TUNING.travel.dock.dockTime), e = u * u * (3 - 2 * u);
      visitor.off = TUNING.travel.plan.approach * (1 - e); visitor.dir = clampDir(tripHeading(voyage)) * DEG;
    } else if (ev.phase === 'active') visitor.off = 0;
    else if (ev.phase === 'done') {
      const off = tr.away - visitorAway0;
      if (Number.isFinite(off) && off >= 0 && off < TUNING.travel.dock.spawnDistance) { visitor.off = off; visitor.dir = clampDir(tripHeading(voyage) + 180) * DEG; }
    }
  };
  /** Wrack-Zustand an das Ereignis binden (Beidrehen, Laden) */
  const ensureWreck = () => {
    const ev = tripEvent();
    if (!ev || ev.kind !== 'wreck') return;
    if (wreck.seed !== ev.seed || wreck.taken !== ev.taken) wreck.setup(ev.seed, ev.first, ev.taken, ev.hooked);
    eventView.showWreck(ev.seed);
  };
  /** Steg-Ablage für Treibgut, wenn Gürtel und Truhe voll sind */
  const padDrop = (key: string) => {
    const a = GL.padAngleDeg * DEG, r = island.edge(a) - GL.padInset - 1.5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const k = parseRelicKey(key);
    if (k) sim.pushDropped({ key: relicKey(k.type, k.variant), x, y: island.heightAt(x, z) + TUNING.relics.floatHeight, z, age: TUNING.belt.dropPickupDelay, left: true });
  };
  /** Inhalt eines geborgenen Teils verteilen (Kniff-Rolle lernen, Relikt in Gürtel/Truhe bzw. ablegen). fromPad: Treibgut am Steg */
  const giveContent = (key: string, x: number, y: number, z: number, fromPad: boolean): boolean => {
    if (key.startsWith('kniff:')) {
      const id = key.slice(6);
      if (isKniffId(id)) {
        sim.learnKniff(id, 1, 'event');
        sfx.kniffFound();
      }
      return true;
    }
    const k = parseRelicKey(key);
    if (!k) return true;
    const r = sim.giveSalvage(relicKey(k.type, k.variant), x, y, z);
    if (r === 'full') { if (fromPad) { padDrop(key); hint('Gürtel und Truhe voll – am Steg abgelegt'); return true; } return false; }
    sfx.relic(k.variant === 'glut');
    queueToast(`Bergegut: ${relicLabel(key)}${r === 'vault' ? ' – in die Truhe' : ''}`, TUNING.ui.toastTime, true);
    return true;
  };
  /** M9 8.2: Figur löst eine Krampe (Halten fertig) – Statistik, Rückmeldung */
  const freeClampAt = (socket: number) => {
    if (socket < 0 || !combat.freeClamp(socket)) return;
    // M9 11: Statistik nur bis zum Kapitelende (Wiederholungen ändern den Kampagnenstand nicht)
    const c2 = sim.campaign.chapter2, st = c2.stats;
    if (!c2.done) st.clampsFreed = Math.min(TUNING.save.maxStat, st.clampsFreed + 1);
    if (input.usingGamepad) haptic('built');
    saveDirty = true;
  };
  /** Treibgut vom Haken abliefern (Landung am Steg) */
  const deliverHooked = () => {
    // M9 7.3: Glutkerne am Haken
    if (mission.cores.hooked > 0) mission.deliverCores();
    // M9 5.1: Steigfund-Bündel am Haken – beide Relikte wie Treibgut (Gürtel ⇒ Truhe ⇒ Steg)
    if (updraft.active && updraft.hooked.length > 0) {
      const keys = updraft.deliver(), q = updraft.pos;
      for (const k of keys) giveContent(k, q.x, q.y, q.z, true);
      if (keys.length) { hud.toast('Steigfund abgeliefert'); doSave(); }
    }
    // M7 6.2: Sturmgut-Bündel am Haken – Inhalt wie Treibgut (Gürtel ⇒ Truhe ⇒ Steg)
    if (cargo.active && cargo.hooked.length > 0) {
      const ids = cargo.deliver();
      for (const id of ids) {
        const i = cargo.index(id);
        if (i < 0) continue;
        const q = cargo.pos[i];
        giveContent(cargo.parts[i].key, q.x, q.y, q.z, true);
      }
      if (ids.length) { hud.toast(ids.length === 1 ? 'Sturmgut abgeliefert' : `${ids.length} Sturmgut-Bündel abgeliefert`); doSave(); }
    }
    if (!wreck.active || wreck.hooked.length === 0) return;
    const ids = wreck.deliver();
    for (const id of ids) {
      const i = wreck.index(id);
      if (i < 0) continue;
      const q = wreck.pos[i];
      giveContent(wreck.parts[i].key, q.x, q.y, q.z, true);
    }
    if (ids.length) { hud.toast(ids.length === 1 ? 'Treibgut abgeliefert' : `${ids.length} Treibgut abgeliefert`); doSave(); }
  };
  /** Fester Schritt: Besucher-Lage, Wrack-Teile, Deck-Kisten, Fanghaken (nach stepAnchors) */
  /** Debug/Aufnahmen (eventShow): Besucher fest zeigen, Ereignis-Schritt ruht */
  let eventDebug = '';
  const stepEvents = (h: number) => {
    if (eventDebug) return;
    computeVisitor();
    const ev = tripEvent();
    const wreckOn = !!ev && ev.kind === 'wreck' && visitor.off >= 0;
    if (wreckOn) {
      ensureWreck();
      eventView.placeWreck(visitor.off, visitor.dir);
      const wd = eventView.wreck!;
      wreck.place(eventView.wreckPos.x, eventView.wreckPos.y, eventView.wreckPos.z, wd.heightAt, ISLAND_RIM_Y, TUNING.relics.floatHeight);
    } else if (eventView.wreck && wreck.hooked.length === 0) { eventView.hideWreck(); if (!ev || ev.kind !== 'wreck' || ev.phase === 'done') wreck.clear(); }
    // M9 5.3: fester Händler am Glimmhang liegt an der Kante (Richtung = Ankerplatz + station.dirDeg)
    const station = !!stationVisit();
    eventView.showRaft((!!ev && ev.kind === 'trader' && visitor.off >= 0) || station);
    if (eventView.raft.visible) eventView.placeRaft(station ? 0 : visitor.off, station ? (TUNING.travel.dock.angleDeg + TUNING.travel.trader.station.dirDeg) * DEG : visitor.dir, gameTime);
    // M7 6: Sturmgut – Bündel ziehen vorbei, verwehen hinter der Insel; Fanghaken wie beim Treibgut
    if (ev && ev.kind === 'cargo' && ev.phase === 'active') ensureCargo();
    if (cargo.active) {
      const tr = voyage.trip;
      if (tr && ev && ev.kind === 'cargo') {
        const st = sim.storm;
        cargoGust.ux = st.ux; cargoGust.uz = st.uz; cargoGust.env = st.env;
        const lost = cargo.step(h, tr.dist, tripHeading(voyage), ISLAND_RIM_Y, cargoGust, gameTime * TUNING.travel.cargo.bobFreq * Math.PI * 2);
        if (lost > 0) { saveDirty = true; if (cargo.drifting() === 0 && cargo.hooked.length === 0 && cargo.taken.length < cargo.parts.length) queueToast('Sturmgut vom Sturm verweht', TUNING.ui.toastTime, true); }
        if (glider.airborne) {
          const id = cargo.snag(glider.x, glider.y, glider.z);
          if (id) { sfx.snagClack(); hud.toast(`Sturmgut am Haken (${cargo.hooked.length}/${GL.snag.max})`); }
        }
      } else if (cargo.hooked.length === 0) cargo.clear();
      if (glider.airborne) cargo.carry(glider.x, glider.y, glider.z, wreck.hooked.length);
    }
    // M9 5.1: Steigfund – Säule weltfest voraus, Bündel steigt; oben angekommen ist es weg
    if (ev && ev.kind === 'updraft' && ev.phase === 'active') ensureUpdraft();
    {
      const ex = sim.emberCtx.extra!;
      ex.on = false;
      if (updraft.active) {
        const tr = voyage.trip;
        if (tr && ev && ev.kind === 'updraft') {
          const gone = updraft.step(h, tr.dist, tripHeading(voyage), Math.min(ev.t, updraftTopTime()), gameTime * TUNING.travel.updraft.bobFreq * Math.PI * 2);
          ex.on = true; ex.x = updraft.col.x; ex.z = updraft.col.z;
          // Lage relativ zum Herzstein-Fuß → Welt
          if (gone) { saveDirty = true; queueToast('Der Steigfund ist über das Riff gestiegen', TUNING.ui.toastTime, true); }
          if (glider.airborne && updraft.snag(glider.x, glider.y - heartBase, glider.z, wreck.hooked.length + cargo.hooked.length)) { sfx.snagClack(); hud.toast('Steigfund am Haken'); }
        } else if (updraft.hooked.length === 0) updraft.clear();
        if (glider.airborne) updraft.carry(glider.x, glider.y - heartBase, glider.z, wreck.hooked.length + cargo.hooked.length);
      }
    }
    // M9 5.2: Hochfunde auf Nadelspitzen auch mit dem Fanghaken (Radius wie Treibgut) – direkt in Gürtel/Truhe
    if (glider.airborne && sim.ember.level > 0) {
      for (const sp of highSpawns) {
        if (sp.hidden || sim.collected.has(sp.id)) continue;
        const dx = glider.x - sp.x, dy = glider.y - sp.y, dz = glider.z - sp.z;
        if (dx * dx + dy * dy + dz * dz > GL.snag.radius * GL.snag.radius) continue;
        if (sim.collect(sp.id, sp.type, sp.variant) === 'ok') { sfx.snagClack(); saveDirty = true; }
      }
    }
    if (!wreck.active) return;
    wreck.step(h);
    const live = !!activeEvent('wreck');
    // Deck-Kisten: aufsammeln wie Relikte (Gürtel, sonst Truhe, sonst bleibt die Kiste liegen)
    if (live && mode === 'foot' && !player.dead) {
      const p = player.position;
      for (let i = 0; i < wreck.parts.length; i++) {
        const part = wreck.parts[i];
        if (part.kind !== 'deck' || !wreck.open(i)) continue;
        const q = wreck.pos[i];
        const near = Math.hypot(p.x - q.x, p.z - q.z) <= TUNING.relics.pickupRadius && Math.abs(p.y - q.y) <= TUNING.relics.pickupHeight;
        if (!near) { wreck.blocked[i] = false; continue; }
        if (wreck.blocked[i]) continue;
        if (giveContent(part.key, q.x, q.y, q.z, false)) { wreck.taken.push(part.id); saveDirty = true; doSave(); }
        else wreck.blocked[i] = true;
      }
    }
    // Fanghaken (nur fliegend, nur solange das Wrack anliegt)
    if (glider.airborne) {
      if (live) {
        const id = wreck.snag(glider.x, glider.y, glider.z);
        if (id) { sfx.snagClack(); hud.toast(`Treibgut am Haken (${wreck.hooked.length}/${GL.snag.max})`); }
      }
      wreck.carry(glider.x, glider.y, glider.z);
    }
  };
  /**
   * M9 7.3: Glutkerne bergen – Figur berührt den Kern (sofort geborgen, fliegt in die Wiege), Gleiter-Fanghaken (abgeliefert bei der
   * Landung). Kerne am Haken folgen dem Gleiter.
   */
  const stepCores = () => {
    const d = mission.coreData;
    if (!d || sim.mission.phase === 'won' || sim.mission.phase === 'lost') return;
    const L = mission.cores.list, R = TUNING.relics;
    if (mode === 'foot' && !player.dead) {
      const p = player.position;
      for (let i = 0; i < L.length; i++) {
        if (!mission.cores.open(i)) continue;
        const q = L[i];
        if (Math.hypot(p.x - q.x, p.z - q.z) <= R.pickupRadius && Math.abs(p.y + 0.9 - q.y) <= R.pickupHeight + 0.9) mission.takeCore(i, 'figure');
      }
    }
    if (glider.airborne) {
      for (let i = 0; i < L.length; i++) {
        if (!mission.cores.open(i)) continue;
        const q = L[i], dx = glider.x - q.x, dy = glider.y - q.y, dz = glider.z - q.z;
        if (dx * dx + dy * dy + dz * dz <= GL.snag.radius * GL.snag.radius) mission.takeCore(i, 'hook');
      }
      mission.cores.carryHooked(glider.x, glider.y, glider.z);
    }
  };
  /** Figur steht nicht auf der eigenen Insel (z. B. auf dem Wrack) */
  const offHome = () => mode === 'foot' && !player.dead && !onHomeIsland(player.position.x, player.position.z, island.edge);
  /** Grund, warum „Weiterfahren“ grau ist ('' = darf) */
  const continueReason = () => {
    const why = voyage.continueBlock();
    if (why) return why;
    if (offHome()) return 'Erst auf die eigene Insel zurück';
    return '';
  };
  /** Weiterfahren (Herzstein-Zeile, Händler, Debug): Rückfrage bei offenem Bergegut (6.3). confirmed: Rückfrage bestätigt */
  const doContinue = (confirmed = false): string => {
    const why = continueReason();
    if (why) { sfx.deny(); hint(why); return why; }
    const ev = tripEvent()!;
    if (ev.kind === 'wreck' && !confirmed && wreck.outside() > 0) {
      heartConfirm = true;
      if (menu.open && menu.socket === HEART_MENU) { refreshHeartRows(true); menu.hovered = 0; }
      return 'confirm';
    }
    heartConfirm = false;
    if (!voyage.continueTrip()) { sfx.deny(); return 'Keine Fahrt'; }
    if (menu.open && (menu.socket === HEART_MENU || menu.socket === TRADER)) closeMenu();
    return '';
  };
  // ----- Tausch-Tafel (7.2) -----
  const traderSig = new Sig();
  let traderRowsCache: TraderRow[] = [];
  const traderRelics = (): { key: string; n: number }[] => {
    const out: { key: string; n: number }[] = [];
    const add = (key: string, n: number) => { const e = out.find((q) => q.key === key); if (e) e.n += n; else out.push({ key, n }); };
    for (const s of sim.belt.slots) if (s) add(s.key, s.n);
    for (const s of sim.vault.slots) if (s) add(s.key, s.n);
    return out;
  };
  const refreshTraderRows = (force = false) => {
    const ev = traderEv();
    if (!ev) return;
    const sg = traderSig.begin().add(Math.floor(sim.stored)).add(Math.floor(sim.capacity)).add(ev.sold).add(ev.bought).add(ev.part).add(traderGiving ?? '').add(traderPage);
    for (const s of sim.belt.slots) sg.add(s ? s.key : '').add(s ? s.n : 0);
    for (const s of sim.vault.slots) sg.add(s ? s.key : '').add(s ? s.n : 0);
    const leave = continueReason();
    sg.add(sim.progress.readyMask()).add(sim.progress.learned.sail).add(leave);
    if (!sg.end() && !force) return;
    traderRowsCache = traderRows({
      stored: sim.stored, capacity: sim.capacity, relics: traderRelics(), canStore: (k) => { const p = parseRelicKey(k); return !!p && sim.canStore(relicKey(p.type, p.variant)); },
      sold: ev.sold, bought: ev.bought, part: ev.part, buyKey: traderOffer(ev.seed, voyageRegion(voyage)), learned: sim.progress.learned, done: sim.progress.done,
      giving: traderGiving, page: traderPage, leaveBlock: leave, station: traderIsStation(), ember: voyageRegion(voyage) === 'ember',
    });
    menuRowsCache = traderRowsCache.map((r) => ({ id: r.kind === 'close' ? 'close' : r.kind, label: r.label, sub: r.sub, enabled: r.enabled, reason: r.reason, glutLoss: false, key: r.key }));
    if (menu.hovered >= menuRowsCache.length) menu.hovered = menuRowsCache.length - 1;
  };
  const openTrader = (): boolean => {
    if (!traderEv()) return false;
    if (view.open) closeBuildView();
    menu.openAt(TRADER, false);
    traderGiving = null; traderPage = 0;
    refreshTraderRows(true);
    sfx.paper();
    return true;
  };
  /** Zeile der Tausch-Tafel ausführen (nach menu.confirm) – jeder Handel speichert sofort */
  const execTrader = (id: string, row: MenuRow | undefined) => {
    const ev = traderEv();
    if (!ev) { closeMenu(); return; }
    const T = TUNING.travel.trader, station = traderIsStation(), sellMax = station ? T.station.sellMax : T.sellMax;
    const key = row?.key;
    const k = key ? parseRelicKey(key) : null;
    switch (id) {
      case 'sell': {
        if (!k || ev.sold >= sellMax) { sfx.deny(); return; }
        const rk = relicKey(k.type, k.variant);
        // QA F8: ausgezahlt wird bis zur Speichergrenze; ohne Platz kein Verkauf (der Zähler sold bleibt über Neuladen erhalten)
        const pay = sellPay(sellPrice(rk, station, voyageRegion(voyage) === 'ember'), sim.stored, sim.capacity);
        if (pay <= 0 || !sim.takeRelic(rk)) { sfx.deny(); return; }
        sim.credit(pay);
        ev.sold++;
        sfx.tradeClink();
        hint(`${relicLabel(rk)} verkauft · +${pay} E`);
        break;
      }
      case 'buy': {
        if (!k || ev.bought) { sfx.deny(); return; }
        const rk = relicKey(k.type, k.variant);
        if (sim.stored < T.buyGlut - 1e-9 || !sim.canStore(rk)) { sfx.deny(); return; }
        sim.setEnergy(sim.stored - T.buyGlut);
        const p = eventView.raftPos;
        sim.giveSalvage(rk, p.x, p.y + 1, p.z);
        ev.bought = true;
        sfx.tradeClink();
        hint(`${relicLabel(rk)} gekauft · −${T.buyGlut} E`);
        break;
      }
      case 'part': case 'scroll': traderGiving = id; traderPage = 0; menu.hovered = 0; sfx.paper(); break;
      case 'give': {
        if (!k || ev.part || !traderGiving) { sfx.deny(); return; }
        const rk = relicKey(k.type, k.variant);
        const what = traderGiving;
        const part = cheapestPart(sim.progress.learned, sim.progress.done);
        if (what === 'part' && !part) { sfx.deny(); traderGiving = null; break; }
        if (what === 'scroll' && sim.progress.learned.sail > 0) { sfx.deny(); traderGiving = null; break; }
        if (!sim.takeRelic(rk)) { sfx.deny(); return; }
        if (what === 'part' && part) {
          const refund = sim.finishKniffNow(part);
          hud.toast(`Fertigteil: ${kniffName(part)} ${sim.progress.done[part]}/${TUNING.progress.kniffe[part].levels} fertig${refund > 0 ? ` · +${Math.round(refund)} E zurück` : ''}`);
        } else sim.learnKniff('sail', 1, 'event');
        ev.part = true;
        traderGiving = null;
        sfx.tradeClink();
        break;
      }
      case 'back': traderGiving = null; menu.hovered = 0; sfx.woodClick(); break;
      case 'more': traderPage++; menu.hovered = 0; sfx.paper(); break;
      case 'continue': doContinue(); return;
      case 'close': closeMenu(); return;
      default: return;
    }
    refreshTraderRows(true);
    // Korrekturrunde 4c (QA L4): Zähler des festen Händlers vor dem Speichern in den Reisestand
    if (ev === stationEv) stationVisit();
    saveDirty = true;
    doSave();
  };
  /** Kontextknopf „Handeln“: Figur ≤ interactRange vom Planken-Ende (horizontal), auf Kantenhöhe */
  const nearTrader = (): boolean => {
    if (mode !== 'foot' || player.dead || !traderEv()) return false;
    updateFeet();
    const p = eventView.plankEnd;
    return Math.hypot(feet.x - p.x, feet.z - p.z) <= TUNING.travel.trader.interactRange && Math.abs(feet.y - p.y) <= TUNING.turret.interactMaxHeight;
  };
  /** Hinterhalt: Nebenwelle beginnen (Beidrehen bzw. Laden) */
  const startAmbush = () => {
    const ev = tripEvent();
    if (!ev || ev.kind !== 'ambush' || ev.outcome) return;
    const tr = voyage.trip;
    const a = ambushSetup(ev.seed, { sockets: sim.sockets, headingDeg: tr ? tripHeading(voyage) : 0, legsDone: voyage.legsDone.length });
    // M9 7.2: auf K–L ab Sieg in Mission 7 mit Aschesegler-Gruppe
    const soar = tr && tr.leg === 'K-L' && sim.missionsWon.includes('m7') ? TUNING.travel.ambush.soarersKL : 0;
    mission.startSide(a.dirOffset, a.reward, a.hpMul, soar || undefined);
  };
  /** Nach dem Laden: Ereignis-Zustand herstellen (Wrack anlegen, Hinterhalt ab der Vorwarnung) */
  const restoreEvent = () => {
    wreck.clear();
    cargo.clear();
    updraft.clear();
    eventView.hideWreck();
    heartConfirm = false;
    const ev = tripEvent();
    if (!ev) return;
    // Review R3: nach dem Weiterfahren gespeichertes Treibgut am Haken gilt als angekommen – beim Laden abliefern
    if (ev.kind === 'wreck' && ev.phase === 'done' && ev.hooked.length > 0) {
      wreck.setup(ev.seed, ev.first, ev.taken, ev.hooked);
      deliverHooked();
      wreck.clear();
    }
    if (ev.kind === 'wreck' && voyage.trip!.status === 'event') ensureWreck();
    // M7 A26: Sturmgut-Bündel am Haken gelten nach dem Laden als abgeliefert (der Gleiter steht am Steg)
    if (ev.kind === 'cargo' && ev.phase === 'active') {
      ensureCargo();
      if (cargo.hooked.length > 0) deliverHooked();
    }
    // M9: Steigfund am Haken gilt nach dem Laden als abgeliefert
    if (ev.kind === 'updraft' && ev.phase === 'active') {
      ensureUpdraft();
      if (updraft.hooked.length > 0) deliverHooked();
    }
    if (ev.kind === 'ambush' && voyage.trip!.status === 'event' && !ev.outcome) {
      const sd = sim.mission.side;
      if (sd) mission.startSide(sd.dirOffset, sd.reward, sd.hpMul, sd.soarers); else startAmbush();
    }
  };
  // geladener Stand: Ereignis herstellen (Wrack liegt an, Hinterhalt beginnt ab der Vorwarnung)
  restoreEvent();
  // M9 2.2.5: alter Stand mit beendeter Kampagne – einmal Hinweis auf das Glutriff
  if (sim.campaign.chapter2.notice) {
    sim.campaign.chapter2.notice = false;
    queueToast(TUNING.campaign.chapter2.unlockText, TUNING.campaign.chapter2.unlockToast, true);
    saveDirty = true;
  }
  /** M9 2.2.4: Kapitel-Tafel (Restzeit s Echtzeit, −1 = zu) */
  let chapterT = -1;
  const showChapter = () => {
    const C = TUNING.campaign.chapter2;
    sim.campaign.chapter2.titleSeen = true;
    saveDirty = true;
    chapterT = C.titleTime;
    hud.chapter(C.chapterTitle, C.chapterLine);
  };
  const closeChapter = () => { if (chapterT < 0) return; chapterT = -1; hud.chapter(null); };
  hud.onChapterClick(closeChapter);
  /** M9: einmalige Hinweise (Flaute bei der ersten Ankunft an I, Aufwind unter einer Säule auf dem Ankerfels) – je Sitzung */
  let calmHintShown = false, liftHintShown = false;
  /** Reise-Ereignisse (Ton, Toast, Speichern, Ankunft an einem Missions-Wegpunkt) */
  const handleVoyageEvents = () => {
    if (voyage.events.length === 0) return;
    for (const e of voyage.events) {
      if (e.kind === 'undock' || e.kind === 'docking') {
        sfx.ropeCreak();
        // M9 2.2.4: erste Abfahrt H → I – Kapitel-Tafel
        if (e.kind === 'undock' && voyage.trip && voyage.trip.from === 'H' && voyage.trip.to === 'I' && !sim.campaign.chapter2.titleSeen) showChapter();
      }
      else if (e.kind === 'heave') {
        // 5.3 Beidrehen: Glocke ×2, Toast mit Ereignisart, Speichern; der Hinterhalt beginnt sofort mit der Vorwarnung
        sfx.bell(); bellAgain = TUNING.travel.plan.bellGap;
        heartConfirm = false;
        if (e.event === 'ambush') startAmbush();
        else {
          toastNow({ text: TUNING.travel.plan.heaveToast[e.event] ?? 'Insel dreht bei', time: TUNING.ui.toastTime, calm: true });
          if (e.event === 'wreck') ensureWreck();
          saveDirty = true; doSave();
        }
      } else if (e.kind === 'cargo') {
        // M7 6.2: Sturmgut voraus – kein Beidrehen
        sfx.bell();
        toastNow({ text: TUNING.travel.cargo.toast, time: TUNING.ui.toastTime, calm: true });
        ensureCargo();
        saveDirty = true; doSave();
      } else if (e.kind === 'updraft') {
        // M9 5.1: Steigfund voraus – kein Beidrehen
        sfx.bell();
        toastNow({ text: TUNING.travel.updraft.toast, time: TUNING.ui.toastTime, calm: true });
        ensureUpdraft();
        saveDirty = true; doSave();
      } else if (e.kind === 'eventReady') {
        sfx.ropeCreak();
        queueToast(e.event === 'wreck' ? 'Wrack liegt an – Kisten an Deck, Treibgut per Gleiter' : 'Krämerfloß liegt an – an der Kante handeln', TUNING.ui.toastTime, true);
      } else if (e.kind === 'resume') {
        visitorAway0 = voyage.trip ? voyage.trip.away : 0;
        heartConfirm = false;
        if (menu.open && menu.socket === TRADER) closeMenu();
        queueToast('Weiterfahrt', TUNING.ui.toastTime, true);
        saveDirty = true; doSave();
      } else if (e.kind === 'gate') {
        // M5 9.2: Tor – die Insel bremst und hält, bis die Torwelle vorbei ist
        sfx.bell(); bellAgain = TUNING.travel.plan.bellGap;
        queueToast('Das Tor – die Insel hält, bis die Torwelle vorbei ist', TUNING.ui.toastTime, false, { front: true });
      } else if (e.kind === 'gatePassed') {
        sfx.ropeCreak();
        queueToast(`Tor frei – Kurs ${nodeName(voyage.trip ? voyage.trip.to : voyage.node)}`, TUNING.ui.toastTime, true);
        saveDirty = true;
      } else if (e.kind === 'arrived') {
        // Treibgut, das noch am Haken hängt, wird spätestens jetzt abgeliefert
        deliverHooked();
        wreck.clear(); cargo.clear(); updraft.clear(); eventView.hideWreck(); eventView.showRaft(false);
        // M6 6.5: Ankunft spielt das Heimkehr-Motiv (mit Glocke)
        sfx.homecoming();
        saveDirty = true;
        const d = nodeDef(e.node);
        // M9 11: nach einer Wiederholung beginnt die Ankunft keine schon gewonnene Mission
        if (d.kind === 'mission' && d.mission && sim.mission.phase === 'won' && nextMission(mission.id) === d.mission && !sim.missionsWon.includes(d.mission)) {
          startMission(d.mission as MissionId);
          hud.toast(`${d.name} erreicht – Räuber in ${mss(sim.mission.timer)}`);
          // M9 6.4: Schlotfeuer – Einmal-Hinweis zur Flaute (mit Schlot-Relikt im Gürtel/in der Truhe: Bauhinweis)
          if (isVentMission(d.mission)) {
            const has = (['vent:crystal', 'vent:glut'] as const).some((k) => sim.belt.count(k) > 0 || sim.vault.count(k) > 0);
            const M6 = TUNING.missions.m6;
            queueToast(has ? M6.hintVent : M6.hintNoVent, M6.hintTime, true);
          }
          // M9 7.3: Hohe Kerne – Einmal-Hinweis zum Ziel
          if (isCoreMission(d.mission)) queueToast(TUNING.missions.m7.hint, TUNING.missions.m7.hintTime, true);
        } else hud.toast(`${d.name} erreicht`);
        // M9 4.5: Flaute – Hinweis bei der Ankunft an I (Q1: nach „… erreicht“, nicht davon überschrieben)
        if (e.node === 'I' && !calmHintShown) { calmHintShown = true; queueToast(TUNING.ember.calmHint, TUNING.ember.calmHintTime, true); }
      }
    }
    voyage.events.length = 0;
  };
  const handlePanel = () => {
    const last = panelCount() - 1;
    if (input.pressed('menuUp') || input.pressed('timeSlow')) { panelSel = Math.max(0, panelSel - 1); panelArmed = false; sfx.tick(); }
    if (input.pressed('menuDown') || input.pressed('timeFast')) { panelSel = Math.min(last, panelSel + 1); if (panelSel !== last) panelArmed = false; sfx.tick(); }
    const st = menu.stick(input.stick.y);
    if (st !== 0) { panelSel = Math.max(0, Math.min(last, panelSel + st)); if (panelSel !== last) panelArmed = false; sfx.tick(); }
    if (input.pressed('cancel') && panelArmed) { panelArmed = false; sfx.woodClick(); }
    else if (input.pressed('confirm')) panelChoose(panelSel);
  };

  // ----- Richtungs-Marker, Bomber-HP-Leisten (M3 8.1) -----
  const markers: EdgeMarker[] = Array.from({ length: C.markers }, () => ({ visible: false, x: 0, y: 0, angle: 0, kind: 'swarm' as const }));
  const enemyBars: EnemyBar[] = Array.from({ length: C.maxEnemies }, () => ({ visible: false, x: 0, y: 0, ratio: 1 }));
  const markerCand: { d: number; x: number; y: number; z: number; kind: EdgeMarker['kind'] }[] = Array.from({ length: C.maxEnemies + 8 }, () => ({ d: 0, x: 0, y: 0, z: 0, kind: 'swarm' as const }));
  const markerOrder: number[] = [];
  /** Gruppen-Pfeile zuerst, sonst nach Entfernung (Vergleich ohne Allokation je Bild) */
  const byMarkerDistance = (a: number, b: number) => (markerCand[a].kind === 'group' ? -1 : markerCand[a].d) - (markerCand[b].kind === 'group' ? -1 : markerCand[b].d);
  const camSpace = new THREE.Vector3();
  let blockerRects: PxRect[] = [];
  let blockerTimer = 0;
  /** Maus/Tastatur: unterste Marker-Lage (px; Oberkante der Gürtelleiste), Infinity = frei */
  let markerBottom = Infinity;
  /** Touch: freie Randpunkte (Abstand ≥ markerTouchClear zu allen Bedienelementen), bei jeder Neuvermessung berechnet */
  const freeEdge: number[] = [];
  const EDGE_STEP = 8;
  const rebuildFreeEdge = (W: number, H: number, mg: number) => {
    freeEdge.length = 0;
    const r = C.markerTouchClear;
    const clear = (x: number, y: number) => {
      for (const b of blockerRects) if (x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r) return false;
      return true;
    };
    const push = (x: number, y: number) => { if (clear(x, y)) freeEdge.push(x, y); };
    for (let x = mg; x <= W - mg; x += EDGE_STEP) { push(x, mg); push(x, H - mg); }
    for (let y = mg; y <= H - mg; y += EDGE_STEP) { push(mg, y); push(W - mg, y); }
  };
  const TOUCH_CONTROLS = ['.tbtn', '.time-switch', '#belt', '#energy', '#heart-medal', '#prio .pc', '#drive'];
  let markersShown = 0;
  const updateMarkers = (dt: number) => {
    let n = 0;
    const ph = sim.mission.phase;
    if (ph === 'warning') {
      const w = mission.waveDef();
      if (w) {
        for (const g of w.groups) {
          if (n >= markerCand.length) break;
          const a = g.dir * DEG, c = markerCand[n++];
          c.x = Math.cos(a) * TUNING.waves.spawnDistance; c.z = Math.sin(a) * TUNING.waves.spawnDistance; c.y = C.groupMarkerHeight; c.d = TUNING.waves.spawnDistance; c.kind = 'group';
        }
      }
    }
    if (panel === 'none' && defeatTimer < 0) {
      for (const e of combat.enemies) {
        if (!e.alive || n >= markerCand.length) continue;
        // M7 8.3: Sturmträger – ein Marker am Kiel, bei offener Luke ein Richtungsmarker an der Luke
        if (e.type === 'carrier' && e.carrierPart !== 'core' && e.carrierPart !== 'hatch') continue;
        const c = markerCand[n++];
        c.x = e.x; c.y = e.y; c.z = e.z; c.kind = e.type === 'forge' ? (e.forgePart === 'core' ? 'carrier' : 'hatch') : e.type === 'carrier' ? (e.carrierPart === 'hatch' ? 'hatch' : 'carrier') : e.type === 'bomber' ? 'bomber' : e.type === 'soarer' ? (carriesCore(e) ? 'core' : 'soarer') : 'swarm';
        c.d = Math.hypot(e.x - camera.position.x, e.y - camera.position.y, e.z - camera.position.z);
      }
      // M9 10.3: die Esse selbst (geschlossen) als Randmarker
      const F = mission.forge;
      if (F.alive && F.phase === 2 && F.breath !== 'breathe' && n < markerCand.length) {
        const c = markerCand[n++];
        c.x = F.x; c.y = F.top; c.z = F.z; c.kind = 'carrier';
        c.d = Math.hypot(F.x - camera.position.x, F.top - camera.position.y, F.z - camera.position.z);
      }
    }
    // M9 9.2: offene Siegel als Randmarker (vorrangig, wie Kern-Marker)
    const SD = mission.sealData;
    if (SD && panel === 'none' && defeatTimer < 0 && sim.mission.phase !== 'won' && voyage.node === 'M' && !voyage.trip) {
      for (let i = 0; i < SEAL_IDS.length && n < markerCand.length; i++) {
        if (SD[SEAL_IDS[i]]) continue;
        const c = markerCand[n++];
        sealSpot(i, c); c.y += heartBase; c.d = 0;
        // QA M3: Höhenpfeil – Ring deutlich über (▲) bzw. unter (▼) der Kamera
        const dy = c.y - camera.position.y;
        c.kind = dy > C.sealArrowDy ? 'seal up' : dy < -C.sealArrowDy ? 'seal down' : 'seal';
      }
    }
    // Bedienelemente (Touch) zwischenspeichern
    blockerTimer -= dt;
    // M9 Q7: Maus/Tastatur – Randmarker nur über der Gürtelleiste (Segler kommen von unten; Pfeile lagen auf dem Gürtel)
    if (!input.usingTouch && blockerTimer <= 0 && n > 0) {
      blockerTimer = C.markerBlockerInterval;
      const be = document.getElementById('belt');
      const b = be && be.offsetParent !== null ? be.getBoundingClientRect() : null;
      markerBottom = b && b.height > 0 ? b.y - C.markerMargin * 0.5 : Infinity;
    }
    if (input.usingTouch && blockerTimer <= 0 && n > 0) {
      blockerTimer = C.markerBlockerInterval;
      blockerRects = [];
      for (const sel of TOUCH_CONTROLS) document.querySelectorAll(sel).forEach((el) => {
        const b = (el as HTMLElement).getBoundingClientRect();
        if (b.width > 0 && b.height > 0 && getComputedStyle(el as HTMLElement).display !== 'none' && getComputedStyle(el as HTMLElement).visibility !== 'hidden') blockerRects.push({ x: b.x, y: b.y, w: b.width, h: b.height });
      });
      rebuildFreeEdge(innerWidth, innerHeight, C.markerMargin);
    }
    markerOrder.length = 0;
    for (let i = 0; i < n; i++) markerOrder.push(i);
    markerOrder.sort(byMarkerDistance);
    const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2;
    const mg = C.markerMargin;
    let m = 0;
    for (const i of markerOrder) {
      if (m >= markers.length) break;
      const c = markerCand[i];
      camSpace.set(c.x, c.y, c.z).applyMatrix4(camera.matrixWorldInverse);
      const front = camSpace.z < 0;
      if (front) {
        tmpV.set(c.x, c.y, c.z).project(camera);
        // im Bild – M7 4.4: im Sturm bekommen Gegner hinter dem Nebel (ab storm.markerFrom m) trotzdem einen Marker
        if (Math.abs(tmpV.x) <= 1 && Math.abs(tmpV.y) <= 1 && c.kind !== 'group' && !(sim.storm.level > 0 && c.d >= TUNING.storm.markerFrom)) continue;
      }
      // Bildschirmrichtung (y nach unten); hinter der Kamera: Seite bleibt, Mitte unten
      let sx = camSpace.x, sy = -camSpace.y;
      if (!front && Math.hypot(sx, sy) < 1e-3) sy = 1;
      const len = Math.hypot(sx, sy) || 1;
      sx /= len; sy /= len;
      // nach unten höchstens bis über die Gürtelleiste (Maus/Tastatur; Touch: freie Randpunkte unten)
      const yDown = input.usingTouch ? H - mg : Math.max(cy + mg, Math.min(H - mg, markerBottom));
      const kx = sx !== 0 ? (cx - mg) / Math.abs(sx) : Infinity, ky = sy > 0 ? (yDown - cy) / sy : sy < 0 ? (cy - mg) / -sy : Infinity;
      const k = Math.min(kx, ky);
      let px = cx + sx * k, py = cy + sy * k;
      // Touch: Abstand zu Bedienelementen – nächster freier Randpunkt (der Pfeil zeigt weiter in die echte Richtung)
      if (input.usingTouch && freeEdge.length > 0) {
        let bi = -1, bd = Infinity;
        for (let q = 0; q < freeEdge.length; q += 2) {
          const d = (freeEdge[q] - px) ** 2 + (freeEdge[q + 1] - py) ** 2;
          if (d < bd) { bd = d; bi = q; }
        }
        px = freeEdge[bi]; py = freeEdge[bi + 1];
      }
      const mk = markers[m++];
      mk.visible = true; mk.x = px; mk.y = py; mk.angle = Math.atan2(sy, sx); mk.kind = c.kind;
    }
    for (let i = m; i < markers.length; i++) markers[i].visible = false;
    markersShown = hud.setMarkers(markers);
    // Bomber-HP
    let b = 0;
    for (const e of combat.enemies) {
      if (b >= enemyBars.length) break;
      if (!e.alive || e.type !== 'bomber' || e.hp >= e.maxHp - 1e-6 || panel !== 'none') continue;
      const d = Math.hypot(e.x - camera.position.x, e.y - camera.position.y, e.z - camera.position.z);
      if (d > C.enemyHpRange) continue;
      tmpV.set(e.x, e.y + C.enemyBarLift, e.z).project(camera);
      if (tmpV.z >= 1 || Math.abs(tmpV.x) > 1 || Math.abs(tmpV.y) > 1) continue;
      const bar = enemyBars[b++];
      bar.visible = true; bar.x = (tmpV.x + 1) / 2 * W; bar.y = (1 - tmpV.y) / 2 * H; bar.ratio = e.hp / e.maxHp;
    }
    for (let i = b; i < enemyBars.length; i++) enemyBars[i].visible = false;
    hud.setEnemyBars(enemyBars);
  };
  const markerSnapshot = () => markers.filter((mk) => mk.visible).map((mk) => ({ x: mk.x, y: mk.y, kind: mk.kind, angle: mk.angle }));

  /** Herzstein in Reichweite (wie Sockel: interactRange ab Bezugsradius) */
  const nearHeart = (): boolean => {
    if (player.dead || mode !== 'foot') return false;
    updateFeet();
    const B = TUNING.build;
    const d = Math.hypot(feet.x, feet.z) - HT.radius;
    return d <= B.interactRange && Math.abs(feet.y - heartBase) <= TUNING.turret.interactMaxHeight;
  };
  let nearHeartNow = false;

  /** Gegner-Geräusche: je Typ die zwei nächsten (Pegel nach Nähe, Stereo-Lage), weitere als Schwarm-Teppich; „Angriff läuft“ fürs Ducking. */
  const enemyAudio = () => {
    let ds = Infinity, ds2 = Infinity, db = Infinity, db2 = Infinity, ps = 0, ps2 = 0, pb = 0, pb2 = 0, n = 0;
    for (const e of combat.enemies) {
      if (!e.alive || e.type === 'carrier' || e.type === 'forge') continue;
      n++;
      const sp = spatial(e.x, e.y, e.z);
      const d = Math.hypot(sp.dist, e.y - player.position.y);
      if (e.type === 'swarmer') {
        if (d < ds) { ds2 = ds; ps2 = ps; ds = d; ps = sp.pan; } else if (d < ds2) { ds2 = d; ps2 = sp.pan; }
      } else if (d < db) { db2 = db; pb2 = pb; db = d; pb = sp.pan; } else if (d < db2) { db2 = d; pb2 = sp.pan; }
    }
    const A = TUNING.audio, k = (d: number, r: number) => Math.max(0, 1 - d / r);
    sfx.setEnemyLoops(k(ds, A.swarmerRange), ps, k(db, A.bomberRange), pb, k(ds2, A.swarmerRange), ps2, k(db2, A.bomberRange), pb2, Math.max(0, n - 4));
    sfx.setAttack(n > 0 && sim.mission.phase !== 'lost');
    sfx.setHeartLow(sim.heartHp / TUNING.heart.hp < TUNING.heart.lowWarn);
  };

  // M6 3: Körperklänge der Figur (Schritte nach Untergrund, Sprung, Landung, Absturz, Wiedereinstieg), Wind-Schichten nach Lage
  let stepAcc = 0, wasGrounded = true, wasDead = false, fallVy = 0, fallen = false, turretHot = false, wasEmpty = true, wasLull = true, domeWeak = false;
  const bodyAudio = (dt: number) => {
    const FS = TUNING.audio.footsteps, s = player.state, p = player.position;
    const home = insideEdge(p.x, p.z, island.edge);
    const ground = home ? island.heightAt(p.x, p.z) : ISLAND_RIM_Y;
    const feetY = p.y - footOffset;
    const edgeDist = home ? island.edge(Math.atan2(p.z, p.x)) - Math.hypot(p.x, p.z) : 99;
    sfx.setWindPos(edgeDist, feetY - ground, mode === 'foot' && !s.grounded ? -s.vy : 0);
    if (player.dead !== wasDead) { if (!player.dead) { sfx.reentry(); fallen = false; rig.pitch = TUNING.camera.restPitch; } wasDead = player.dead; }
    if (mode === 'turret' && activeTurretObj) {
      const hot = activeTurretObj.isOverheated;
      if (hot !== turretHot) { if (hot) sfx.overheat(); else sfx.turretReady(); turretHot = hot; }
    }
    if (mode !== 'foot' || player.dead) { wasGrounded = true; stepAcc = 0; return; }
    if (!fallen && p.y < TUNING.audio.fallBelowY && !s.grounded) { fallen = true; sfx.fall(); }
    if (s.grounded && !wasGrounded) {
      if (fallVy >= FS.landMinSpeed) sfx.land(fallVy >= FS.landHardSpeed);
      stepAcc = 0;
    } else if (!s.grounded && wasGrounded && s.vy > TUNING.audio.jumpVy) sfx.jump();
    if (!s.grounded) fallVy = Math.max(0, -s.vy);
    wasGrounded = s.grounded;
    if (s.grounded) {
      stepAcc += Math.hypot(s.vx, s.vz) * dt;
      if (stepAcc >= FS.stepLen) {
        stepAcc -= FS.stepLen;
        sfx.step(feetY - ground > FS.woodAbove || !home ? 1 : edgeDist < FS.rockEdge ? 2 : 0);
      }
    }
    // Jetpack leer: Sprung gehalten in der Luft
    if (!s.grounded && s.fuel <= 0 && input.held('jump')) sfx.jetEmpty();
  };

  // ---------- Schleife ----------
  let acc = 0;
  let gameTime = 0;
  let avgDt = 1 / 60;
  let last = performance.now();
  let jumpEdge = false;
  let lastSteps = 0;
  /** abgegebene Schüsse gesamt (Debug-API, B40) */
  let shotsFired = 0;
  let creakTimer = 0;
  const repairTimers = new Map<number, number>();
  const barrelDir = new THREE.Vector3();
  const sunDir = new THREE.Vector3(-0.55, 0.42, -0.72).normalize().multiplyScalar(120);
  const labels: WorldLabel[] = sim.sockets.map(() => newWorldLabel());
  const anchor = new THREE.Vector3();
  let nearSocketNow = -1;
  const releaseNext: string[] = [];

  /** M6 10.4: Bildratenbegrenzung (Review R1: Zeitpunkt aufsummiert, nicht am vsync eingerastet) */
  const frameCap = new FrameCap();
  const frame = (now: number) => {
    if (!frameCap.shouldDraw(now, settings.s.graphics.fpsCap)) return;
    if (diag !== null) diag.frame(now);
    const raw = Math.max(0, (now - last) / 1000);
    last = now;
    if (raw > 0) avgDt += (raw - avgDt) * TUNING.debug.fpsSmoothing;
    tick(Math.min(0.1, raw));
  };

  const stepTurrets = (h: number) => {
    const firing = mode === 'turret' && input.held('fire');
    const assist = input.usingGamepad || input.usingTouch;
    combat.manned = mode === 'turret' ? activeTurret : -1;
    for (const s of sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'turret') continue;
      const t = baseView.turret(s.id);
      if (!t) continue;
      const active = mode === 'turret' && s.id === activeTurret;
      if (!active) {
        // Automatikbetrieb (M3 5.1) – gemeinsames Modul mit dem Balance-Harness
        // M9 8.2: festgekrallte Krampe ⇒ kein Feuer
        if (stepAutoTurret(autoRuns[s.id], t, s.variant!, s.auto && s.clamps === 0, h, autoCtx, autoShot).fired) {
          shotsFired++;
          const sp = spatial(autoShot.x, autoShot.y, autoShot.z);
          sfx.autoShot(sp.dist, sp.pan);
        }
        continue;
      }
      // bemannt: volle Feuerrate, Notbetrieb ohne Energie (M2), Zielhilfe für Gamepad/Touch (M3 5.2)
      autoRuns[s.id].target = -1; autoRuns[s.id].firing = false;
      // M3.1 4.3: darf der Kreis Abwehr nicht zahlen → Notbetrieb (kostenlos, langsamer); gemeinsamer Schritt mit dem Harness
      const { shot, starved } = stepMannedTurret(t, s.variant!, h, firing && s.clamps === 0, sim);
      sim.turretStarved = starved;
      // M6 3: ohne Energie trockenes Klicken zwischen den (langsameren) Notbetrieb-Schüssen
      if (starved && firing && !shot) sfx.starved();
      if (shot) {
        shotsFired++;
        autoRuns[s.id].shotsFired++;
        shotDir.x = shot.dir.x; shotDir.y = shot.dir.y; shotDir.z = shot.dir.z;
        if (assist) combat.aimAssist(shot.origin.x, shot.origin.y, shot.origin.z, shotDir, TUNING.turret.aimAssistDeg);
        combat.fireShot(shot.origin.x, shot.origin.y, shot.origin.z, shotDir.x, shotDir.y, shotDir.z, { source: 'manned' });
        rig.addKick(TUNING.turret.recoilKickDeg * DEG);
        shake(TUNING.camera.shakePerShot, true);
        sfx.shot();
        if (input.usingGamepad) haptic('shot');
      }
    }
    if (mode !== 'turret') sim.turretStarved = false;
    // M4 5: Hageltürme (nur Automatik)
    for (const s of sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'hailTower') continue;
      const run = hailRuns[s.id];
      if (stepHail(run, s, h, combat, sim, hailShot).fired) {
        const sp = spatial(hailShot.x, hailShot.y, hailShot.z);
        sfx.hailFire(sp.dist, sp.pan);
      }
    }
  };

  // Zurück-Taste (truegames-core docs/architektur.md 8.12): Spiel, Himmelskarte und Einstellungen liegen als Stapel über der Pause.
  // „Zurück“ schließt das oberste, im Spiel öffnet es die Pause. Dort ist der Stapel leer, das nächste „Zurück“ verlässt das Spiel.
  const nav = createNavigation({ home: '', links: null });
  const backChecks = [
    nav.watch(overlay, { isOpen: () => !paused && !testMode, onBack: () => { showPause(); if (document.pointerLockElement) document.exitPointerLock(); } }),
    nav.watch(overlay, { isOpen: () => skyMap.isOpen && !testMode, onBack: () => closeMap() }),
    nav.watch(overlay, { isOpen: () => settingsMenu.isOpen && !testMode, onBack: () => settingsMenu.close(false) }),
  ];
  const tick = (dt: number, draw = true) => {
    realClock += dt;
    syncViewport();
    settings.update(dt);
    updateGraphics(dt);
    const sens = mode === 'turret' ? TUNING.turret.aimSensitivity : TUNING.camera.mouseSensitivity;
    // M6 10.3: Empfindlichkeit je Gerät × „Zielen im Turm“ (Faktoren 1 = Verhalten wie M1–M5)
    const SC = settings.s.camera, turretK = mode === 'turret' ? SC.turretAim / 100 : 1, lo = input.lookOpts;
    lo.mouse = SC.sensMouse * turretK; lo.pad = settings.s.camera.sensPad * turretK; lo.touch = SC.sensTouch * turretK;
    input.padOpts.turret = mode === 'turret';
    input.poll(dt, sens, mode === 'turret' ? TUNING.touch.aimSensitivity : TUNING.touch.lookSensitivity);
    // Review R4 / QA-Risiko: Gamepad-Eingaben zählen als Eingabe (30-s-Aussetzen in der Pause) und versuchen das Freischalten
    if (input.padActive) sfx.unlock();
    if (paused) refreshStartKeys();
    const toggled = handlePause(dt);
    for (const check of backChecks) check();
    if (paused || toggled) jumpEdge = false;
    // Kontext zu Beginn des Bilds: Eingaben eines frisch geöffneten Kontexts erst ab dem nächsten Bild
    const viewWasOpen = view.open, menuWasOpen = menu.open, mapWasOpen = skyMap.isOpen;
    let contextChanged = false;
    let simDt = 0;
    if (!paused && !toggled && panel !== 'none') {
      // Sieg-/Niederlage-Tafel: Eingaben nur für die Tafel, Simulation ruht
      handlePanel();
      jumpEdge = false;
    } else if (!paused && !toggled) {
      const live = defeatTimer < 0;
      if (live) { handleTime(); handlePriority(); handleDrive(); }
      nearSocketNow = live ? nearestSocket() : -1;
      nearHeartNow = live && nearSocketNow < 0 && nearHeart();
      nearGliderNow = live && nearSocketNow < 0 && !nearHeartNow && nearGlider();
      nearTraderNow = live && nearSocketNow < 0 && !nearHeartNow && !nearGliderNow && nearTrader();
      clampNear = live ? nearClamped() : -1;
      if (bellAgain >= 0) { bellAgain -= dt; if (bellAgain < 0) sfx.bell(); }
      if (live) {

      if (mapWasOpen) {
        // ----- Himmelskarte (M5 3.3): Simulation läuft weiter, Eingaben gehören der Karte -----
        handleMap();
        if (!skyMap.isOpen) contextChanged = true;
      } else if (mode === 'turret') {
        if (activeTurret >= 0 && !isReadyTurret(activeTurret)) { mannedLost = activeTurret; exitTurret(); }
        else if (input.pressed('interact')) { exitTurret(); contextChanged = true; }
        else if (input.pressed('nextTurret')) {
          const list = readyTurrets();
          if (list.length > 1) {
            const i = list.indexOf(activeTurret);
            const next = list[(i + 1) % list.length];
            rig.startTransition();
            activeTurret = next;
            activeTurretObj = baseView.turret(next);
            turretHot = !!activeTurretObj?.isOverheated;
            sfx.mount();
          }
        }
      } else if (mode === 'glider') {
        // ----- Gleiter (M3 6.5): Kontext schließt Fuß-, Turm- und Bau-Aktionen aus -----
        if (glider.piloted && glider.state !== 'launching') {
          if (input.pressed('interact')) { if (gliderBail()) contextChanged = true; }
          else if (input.pressed('glideHome')) {
            if (glider.home()) { hint('Autopilot: zurück zum Steg'); sfx.click(); }
          }
        }
        if (!glider.inBounds && glider.piloted) hint('Zu weit draußen');
      } else if (viewWasOpen) {
        // ----- Bauansicht -----
        if (viewStore === 'vault' && sim.vaultSocket() < 0) { viewStore = 'belt'; view.relicSlot = Math.max(0, sim.belt.firstOccupied()); refreshMarks(true); }
        if (input.pressed('viewStoreToggle')) toggleViewStore();
        const store = viewStore === 'vault' ? sim.vault : sim.belt;
        BELT_ACTIONS.forEach((a, i) => {
          if (!input.pressed(a)) return;
          if (i < store.slotCount) setViewRelic(i);
          else if (viewStore === 'belt') lockedHint(i);
        });
        if (input.pressed('viewRelicNext')) setViewRelic(store.nextOccupied(view.relicSlot, 1));
        if (input.pressed('viewRelicPrev')) setViewRelic(store.nextOccupied(view.relicSlot, -1));
        refreshMarks();
        if (input.pressed('viewNext')) selectViewSocket(stepSelection(view.socket, order, 1));
        if (input.pressed('viewPrev')) selectViewSocket(stepSelection(view.socket, order, -1));
        if (view.moveCursor(input.mouseRaw.x, input.mouseRaw.y, innerWidth, innerHeight)) {
          const pick = cursorPick(view.cursor, points, selectable);
          if (pick >= 0) selectViewSocket(pick);
          const any = nearestPoint(view.cursor, points, V.cursorSnapPx);
          view.touched = any >= 0 && !selectable[any] && pick < 0 ? any : -1;
        }
        selectViewSocket(view.stick(input.stick.x, input.stick.y, points, selectable));
        for (const t of input.touch.takeTaps()) {
          const i = nearestPoint(t, points, V.touchHitPx);
          if (i < 0) continue;
          if (selectable[i]) selectViewSocket(i); else { view.touched = i; sfx.deny(); }
        }
        if (input.pressed('cancel')) { closeBuildView(); contextChanged = true; }
        else if (input.pressed('drop')) viewDrop();
        else if (input.pressed('confirm')) { viewConfirm(); contextChanged = !view.open; }
        if (view.open && (player.dead || !onHome())) closeBuildView();
      } else if (menuWasOpen) {
        // ----- Gebäudemenü (Sockel oder Herzstein) -----
        const heartMenu = menu.socket < 0;
        const s = heartMenu ? null : sim.sockets[menu.socket];
        if (!heartMenu && (!s || s.state === 'empty' || s.state === 'demolishing')) closeMenu();
        else if (menu.socket === WORKBENCH && sim.inCombat && TUNING.progress.holdInCombat) { closeMenu(); hint('Werkbank ruht im Kampf'); }
        else {
          refreshAnyMenu();
          const n = menuRowsCache.length;
          if (anyPressed('menuUp', false)) { menu.move(-1, n); sfx.tick(); }
          if (anyPressed('menuDown', false)) { menu.move(1, n); sfx.tick(); }
          const st = menu.stick(input.stick.y);
          if (st !== 0) { menu.move(st, n); sfx.tick(); }
          const taps = input.touch.takeTaps();
          if (input.pressed('cancel') || taps.length > 0) closeMenu();
          else if (input.pressed('confirm')) execMenuRow(menu.hovered);
          // automatisch schließen: zu weit weg
          updateFeet();
          const B = TUNING.build;
          const trader = menu.socket === TRADER;
          const mx = s ? baseView.sockets[menu.socket].bottom.x : trader ? eventView.plankEnd.x : 0, mz = s ? baseView.sockets[menu.socket].bottom.z : trader ? eventView.plankEnd.z : 0;
          const r0 = s ? B.interactBaseRadius : trader ? TUNING.travel.trader.interactRange - B.interactRange : HT.radius;
          if (trader && !traderEv()) closeMenu();
          if (menu.open && Math.hypot(feet.x - mx, feet.z - mz) > r0 + B.interactRange + B.buildingMenu.closeExtraRange) closeMenu();
        }
        if (!menu.open) contextChanged = true;
      } else if (!player.dead) {
        // ----- zu Fuß -----
        const near = nearSocketNow;
        if (input.pressed('interact') && clampNear >= 0) {
          // M9 8.2: Krampe lösen – E (Gamepad Y, Touch „Lösen“) halten
          clampHoldT = 0;
          if (hold.active) hold.cancel();
        } else if (input.pressed('interact') && near >= 0) {
          const s = sim.sockets[near];
          const k = interactKind(s);
          if (k === 'buildView') {
            const sel = sim.belt.slots[sim.belt.selected];
            let slot = sel && allowedOnSocket(parseRelicKey(sel.key)!.type, near) ? sim.belt.selected : -1;
            if (slot < 0) slot = sim.belt.slots.findIndex((b) => !!b && allowedOnSocket(parseRelicKey(b.key)!.type, near));
            if (slot < 0) slot = sim.belt.selected;
            contextChanged = openBuildView(slot, near);
          } else if (k === 'menu') { openMenu(near, false); contextChanged = true; }
          else if (k === 'hold') hold.press(near);
          else hint('Wird abgerissen');
        } else if (input.pressed('buildingMenu') && near >= 0) {
          openMenu(near, false); contextChanged = menu.open;
        } else if ((input.pressed('interact') || input.pressed('buildingMenu')) && nearHeartNow) {
          openHeartMenu(); contextChanged = true;
        } else if (input.pressed('interact') && nearTraderNow) {
          contextChanged = openTrader();
        } else if (input.pressed('interact') && nearGliderNow) {
          // M3.1 5: beschädigt im Kampf – Tippen = fliegen, Halten = Reparatur jetzt (ausdrücklicher Auftrag)
          if (sim.glider.held) gliderHoldT = 0;
          else contextChanged = enterGlider();
        } else if (input.pressed('interact') && sim.glider.state === 'rebuilding' && sim.glider.held && nearPad()) {
          // Nachbau jetzt: Halten (Touch: der Kontextknopf „Nachbau jetzt“ ist selbst die Bestätigung)
          if (input.usingTouch) orderGlider(); else gliderHoldT = 0;
        } else {
          let opened = false;
          BELT_ACTIONS.forEach((a, i) => {
            if (opened || !input.pressed(a)) return;
            if (i >= sim.belt.slotCount) { lockedHint(i); opened = true; return; }
            sim.belt.selected = i;
            if (!sim.belt.slots[i]) { hint('Platz leer'); sfx.woodClick(); opened = true; return; }
            opened = true;
            contextChanged = openBuildView(i);
          });
          if (!opened && input.pressed('buildView')) {
            const slot = sim.belt.slots[sim.belt.selected] ? sim.belt.selected : sim.belt.firstOccupied();
            if (slot < 0) hint('Kein Relikt im Gürtel');
            else contextChanged = openBuildView(slot);
          }
          const nSlots = sim.belt.slotCount;
          if (input.pressed('beltPrev')) { sim.belt.selected = (sim.belt.selected + nSlots - 1) % nSlots; sfx.woodClick(); }
          if (input.pressed('beltNext')) { sim.belt.selected = (sim.belt.selected + 1) % nSlots; sfx.woodClick(); }
        }
      }
      // Halten an Turm/Pylon (Tippen = Benutzen beim Loslassen, Halten = Gebäudemenü)
      if (hold.active) {
        const sock = hold.socket;
        const r = hold.frame(input.held('interact'), false, dt);
        if (r === 'use') {
          const s = sim.sockets[sock];
          if (s.state === 'ready' && s.type === 'turret') { enterTurret(sock); contextChanged = true; }
          else if (s.state === 'ready' && s.type === 'pylon') { sim.togglePylon(sock); sfx.woodClick(); }
          else if (s.state === 'ready' && s.type === 'vent') sim.toggleVent(sock);
        } else if (r === 'openMenu') { openMenu(sock, true); contextChanged = true; }
        if (hold.active && (nearSocketNow !== hold.socket || mode !== 'foot')) hold.cancel();
      }
      if (player.dead && view.open) closeBuildView();
      // M9 8.2: Halten zum Lösen einer Krampe (freeHold s); weiter halten löst die nächste
      if (clampHoldT >= 0) {
        if (mode !== 'foot' || player.dead || clampNear < 0 || !input.held('interact')) clampHoldT = -1;
        else {
          // Korrekturrunde 4c (Review 2): Halten in Spielzeit (Zeitlupe/3× wirken wie auf die Krampen)
          clampHoldT += dt * timeCtl.current;
          if (clampHoldT >= TUNING.enemies.clamp.freeHold) { freeClampAt(clampNear); clampHoldT = clampNear >= 0 && sim.sockets[clampNear].clamps > 0 ? 0 : -1; }
        }
      }
      // M3.1 5: Halten von E/Y am Steg
      if (gliderHoldT >= 0) {
        if (mode !== 'foot' || player.dead || !sim.glider.held) gliderHoldT = -1;
        else if (input.held('interact')) {
          gliderHoldT += dt;
          if (gliderHoldT >= TUNING.maintenance.holdTime) { gliderHoldT = -1; orderGlider(); }
        } else {
          gliderHoldT = -1;
          if (nearGliderNow) contextChanged = enterGlider();
        }
      }

      // Blick / Zielen (Echtzeit)
      if (mode === 'foot' && !view.open && !menu.open && !mapWasOpen) rig.look(input.look.x, input.look.y);
      else if (mode === 'turret' && activeTurretObj) activeTurretObj.aim(input.look.x, input.look.y);
      }

      // ----- Simulation (Zeitfaktor) -----
      const footControl = live && mode === 'foot' && !view.open && !menu.open && !skyMap.isOpen && !mapWasOpen && !contextChanged;
      // Gleiter-Eingabe (Aktionen bzw. Debug-Überschreibung); im Startlauf wirkungslos (glider.ts)
      const gi = glider.input;
      if (gliderOverride) Object.assign(gi, gliderOverride);
      else if (live && mode === 'glider' && !contextChanged) {
        gi.steerX = input.glide.steerX; gi.steerY = input.glide.steerY; gi.throttle = input.glide.throttle;
        gi.boost = input.held('glideBoost'); gi.brake = input.held('glideBrake'); gi.fire = input.held('fire');
      } else { gi.steerX = gi.steerY = gi.throttle = 0; gi.boost = gi.brake = gi.fire = false; }
      const wasBoosting = glider.f.boosting;
      if (footControl) { if (input.pressed('jump')) jumpEdge = true; } else jumpEdge = false;
      // Tod: Zeit springt auf Normal (Respawn-Warten soll keine Reserve fressen)
      if (player.dead && timeCtl.step === 'slow') {
        timeCtl.set('normal');
        sfx.setTimeStep('normal');
        sfx.timeChange('normal');
      }
      // Zeitreserve (Echtzeit; auch im Gebäudemenü, nicht in der Pause – dann wird dies nicht aufgerufen – und nicht im Tod).
      // Hit-Stop und Niederlage-Sequenz verbrauchen keine Reserve (M3 7.1).
      const frozen = hitStop > 0;
      if (live && !frozen) timeCtl.updateReserve(dt, !player.dead);
      if (timeCtl.emptied) {
        timeCtl.emptied = false;
        sfx.setTimeStep('normal');
        sfx.timeChange('normal');
        sfx.tick();
        hint('Zeitreserve leer – Zeit normal');
      }
      let scale = timeCtl.update(dt);
      if (!live) scale = TUNING.mission.defeatScale;
      if (frozen) { hitStop = Math.max(0, hitStop - dt); scale = 0; }
      simDt = dt * scale;
      acc += simDt;
      const h = TUNING.physics.fixedStep;
      const fs = fixedSteps(acc, h);
      acc = fs.acc;
      simDt -= fs.discarded;
      lastSteps = fs.steps;
      timeCtl.report(dt, simDt, fs.discarded > 0);
      gameTime += simDt;
      for (let i = 0; i < fs.steps; i++) {
        // M7 4.2: Böe des letzten Schritts auf Figur (nur in der Luft) und Gleiter
        { const st = sim.storm, a = st.airAccel; player.gustX = a > 0 ? st.ux * a : 0; player.gustZ = a > 0 ? st.uz * a : 0; glider.followStorm(st); }
        // M9 4.2: Thermik der Riffsäulen (Höhen relativ zum Herzstein-Fuß) – Figur nur in der Luft, Gleiter nur im Flug
        {
          const em = sim.ember;
          if (em.level > 0) {
            const pp = player.position;
            player.liftFrac = mode === 'foot' && !player.dead ? em.frac(pp.x, pp.y - heartBase, pp.z) : 0;
            player.liftMul = em.mul;
            glider.liftTarget = glider.airborne ? em.gliderLift(glider.x, glider.y - heartBase, glider.z) : 0;
          } else { player.liftFrac = 0; glider.liftTarget = 0; }
          // M9 10.3: Sog der atmenden Esse (waagrecht als Drift, wie eine Böe)
          if (glider.airborne && mission.forge.suck(glider.x, glider.y, glider.z, suckOut) > 0) { glider.gustAx += suckOut.x; glider.gustAz += suckOut.z; }
          // M9 14.3: Flugraum nach unten – am Essengrund (N) und am Siegelriff (M, Südsiegel) bis ember.boundsMinY
          glider.minY = !voyage.trip && (voyage.node === 'N' || (voyage.node === 'M' && isSealMission(sim.mission.id))) ? TUNING.ember.boundsMinY : null;
        }
        if (mode === 'foot') {
          if (footControl) player.fixedStep(h, input.move, rig.yaw, input.held('sprint'), jumpEdge, input.held('jump'));
          else player.fixedStep(h, ZERO, rig.yaw, false, false, false);
          jumpEdge = false;
        }
        // M3: Erzeugung/Pylone → Türme → Kampf → Mission → Bau/Reparatur (Herzstein gleichrangig)
        sim.gliderAtPad = glider.state === 'docked';
        sim.beginStep(h);
        stepTurrets(h);
        const gx0 = glider.x, gy0 = glider.y, gz0 = glider.z, gAir = glider.airborne;
        glider.step(h);
        // Review 7: hebt die Esse unter dem Gleiter an, schiebt ihre Wand ihn heraus (kein Feststecken in der Hülle)
        if (glider.airborne && mission.forge.active && mission.forge.pushOut(glider.x, glider.y, glider.z, GL.collisionRadius, pushTmp)) glider.displace(pushTmp.x, pushTmp.y, pushTmp.z);
        // M9 9.2: Siegel – Gleiter-Strecke dieses Schritts durch die Ringe
        if (gAir && glider.airborne && mission.sealData) mission.gliderPass(gx0, gy0, gz0, glider.x, glider.y, glider.z, glider.vy);
        // M7 4.3: Blitze kennen die Figur (nie Ziel, Schubs bei Nähe)
        if (mode === 'foot' && !player.dead) { combatPlayer.x = player.position.x; combatPlayer.y = player.position.y; combatPlayer.z = player.position.z; combat.player = combatPlayer; }
        else combat.player = null;
        // M9 7.3: Glutkern-Nadeln wandern mit der Ankerinsel
        for (let k = 0; k < corePoints.length; k++) mission.cores.setSpot(k, corePoints[k].x, corePoints[k].y, corePoints[k].z);
        combat.step(h);
        mission.step(h);
        mission.reportThreat();
        sim.endStep(h);
        stepAnchors(h);
        stepEvents(h);
        stepCores();
        player.beforePhysics();
        world.step();
        player.afterPhysics();
      }
      handleVoyageEvents();
      // Turm-Ausrichtung: bemannt in Echtzeit, Automatik dreht im Simulationsschritt (M3 5.1)
      for (const s of sim.sockets) {
        if (s.state !== 'ready' || s.type !== 'turret') continue;
        const t = baseView.turret(s.id);
        if (!t) continue;
        if (mode === 'turret' && s.id === activeTurret) t.rotate(dt);
        t.sync();
      }

      // Gleiter: Figur reist (unsichtbar) mit, damit Hörposition und Abstände stimmen
      if (mode === 'glider') player.setPosition(glider.f);
      if (mode === 'glider' && glider.f.boosting && !wasBoosting) sfx.gliderBoost();
      handleGliderEvents();
      if (glider.present && sim.glider.hp < sim.gliderShop().maxHp * GL.smokeBelow && glider.state !== 'docked') {
        smokeTimer -= simDt;
        if (smokeTimer <= 0) { smokeTimer = GL.smokeInterval; burstAt('smoke', glider.f.x, glider.f.y + GL.fx.smoke.up, glider.f.z, GL.fx.smoke.n, GL.fx.smoke.speed); }
      }
      player.update(simDt, acc / h);
      if (!player.dead && mode === 'foot') sim.pickupAt(player.position.x, player.position.y, player.position.z);
      targets.update(simDt, gameTime);

      // Ereignisse der Simulation
      // Ereignislisten tauschen statt neu anlegen (keine Allokation pro Frame; Handler dürfen neue Ereignisse erzeugen)
      if (sim.events.length) spareSimEvents = drainEvents(sim, spareSimEvents, handleEvent);
      if (combat.events.length) spareCombatEvents = drainEvents(combat, spareCombatEvents, handleCombatEvent);
      if (mission.events.length) spareMissionEvents = drainEvents(mission, spareMissionEvents, handleMissionEvent);
      if (menu.open && menu.socket >= 0 && sim.sockets[menu.socket].state === 'empty') closeMenu();
      // M5 8.2: Funkenstrom der Plünderung – Funken wandern vom Herzstein zu den abdrehenden Räubern
      if (plunderStream > 0 && simDt > 0) {
        plunderStream -= simDt;
        const u = (realClock * TUNING.travel.plan.plunderFxRate) % 1;
        for (const en of combat.enemies) {
          if (!en.alive) continue;
          burstAt('spark', en.x * u, heartBase + HT.height + (en.y - heartBase - HT.height) * u, en.z * u, 1, 1.5);
        }
      }
      // Niederlage-Sequenz (Echtzeit), danach Tafel
      if (defeatTimer >= 0) { defeatTimer += dt; if (defeatTimer >= TUNING.mission.defeatTime - 1e-9) endDefeat(); }
      pumpToasts();
      heartWarnings(dt);
      if (live) energyCues(dt);

      // Speichern
      saveTimer += dt;
      if (saveDirty || saveTimer >= TUNING.save.autosaveInterval) { doSave(); saveDirty = false; saveTimer = 0; }
    }
    view.update(dt);
    menu.update(dt);
    // Kampf-Darstellung
    targets.setEnabled(!mission.enemiesActive && sim.mission.phase !== 'lost');
    const hr = Math.max(0, sim.heartHp / HT.hp);
    heartFlash = Math.max(0, heartFlash - dt);
    heartView.update(hr, crackStage(hr), simDt, paused ? 0 : dt, defeatTimer >= 0 ? Math.min(1, defeatTimer / TUNING.mission.defeatTime) : 0);
    heartView.setHelm(sim.progress.done.sail, voyage.driveActive, simDt);
    // M4 2.4: Werkbock + Fortschrittsring, Feilen im Takt (räumlich, nur solange der Auftrag läuft)
    {
      const j = sim.progress.job, WB = TUNING.progress.workbench;
      const dh = Math.hypot(player.position.x, player.position.z);
      heartView.setWorkbench(j ? j.progress : -1, dh <= WB.ringRange);
      if (j && !j.held && simDt > 0) {
        benchFileTimer -= simDt;
        if (benchFileTimer <= 0) {
          benchFileTimer = TUNING.progress.fileInterval;
          const sp = spatial(WB.prop.x, heartBase + PF.fileSoundLift, WB.prop.z);
          if (sp.dist <= TUNING.progress.fileRange) sfx.file(-1, sp.dist, sp.pan);
        }
      }
    }
    combatView.sync(combat, simDt, paused ? 0 : dt, camera);
    clampView.calmFlicker = dimFlashes;
    clampView.sync(combat, sim.sockets, clampBase, gameTime);
    // M9 8.2: blockiertes Gebäude in der Nähe stottert (alle stutterEvery s)
    if (combat.latchCount() > 0 && !paused) {
      clampStutterT -= dt;
      if (clampStutterT <= 0) {
        clampStutterT = 1.4;
        for (const l of combat.latches) if (l.alive) { const q = sim.sockets[l.socket]; const sp = spatial(q.x, baseView.sockets[l.socket].bottom.y + 2, q.z); sfx.clampStutter(sp.dist, sp.pan); break; }
      }
    }
    // M7 8: Sturmträger (Bild, Dröhnen, Kamerafahrt) und Epilog-Verzögerung
    {
      const K = mission.carrier;
      carrierView.sync(K, simDt, paused ? 0 : dt, realClock, camera, combat.heartTop, dimFlashes);
      if (K.alive && !paused) {
        carrierHumT -= simDt;
        if (carrierHumT <= 0) { carrierHumT = TUNING.enemies.carrier.humEvery; const sp = spatial(K.x, K.y, K.z); sfx.carrierHum(Math.hypot(sp.dist, K.y - player.position.y), sp.pan); }
      }
      if (carrierCam > 0 && !paused) {
        carrierCam -= dt;
        if (mode === 'foot' && K.active) {
          const want = Math.atan2(-(K.x - camera.position.x), -(K.z - camera.position.z));
          rig.yaw += angleDelta(rig.yaw, want) * Math.min(1, dt * TUNING.enemies.carrier.appearCam);
        } else carrierCam = 0;
      }
      // M9 10: Glutesse (Bild, Kamerafahrt beim Auftauchen) und Epilog 2
      forgeView.sync(mission.forge, simDt, realClock, camera, combat.heartTop, dimFlashes);
      { const c2 = sim.campaign.chapter2; if (c2.titleSeen && !c2.done && !paused && dt > 0) c2.stats.playTime = Math.min(TUNING.save.maxStat, c2.stats.playTime + Math.min(dt, TUNING.ui.playTimeMaxDt)); }
      if (forgeCam > 0 && !paused) {
        forgeCam -= dt;
        const F = mission.forge;
        if (mode === 'foot' && F.active) {
          const want = Math.atan2(-(F.x - camera.position.x), -(F.z - camera.position.z));
          rig.yaw += angleDelta(rig.yaw, want) * Math.min(1, dt * TUNING.enemies.carrier.appearCam);
        } else forgeCam = 0;
      }
      if (epilog2T >= 0 && !paused && panel === 'none') {
        epilog2T -= dt;
        if (epilog2T < 0) { openPanel('epilog2'); sfx.epilog(true); sim.campaign.chapter2.epilogSeen = true; saveDirty = true; }
      }
      // M9 2.2.4: Kapitel-Tafel – 3,5 s Echtzeit, jede Aktion überspringt (nach kurzer Schonfrist gegen den Ablege-Druck)
      if (chapterT >= 0) {
        const skip = TUNING.campaign.chapter2.titleTime - chapterT > 0.3 && input.pressedCodes().size > 0;
        if (chapterT - dt < 0 || skip) closeChapter(); else chapterT -= dt;
      }
      if (epilogT >= 0 && !paused && panel === 'none') {
        epilogT -= dt;
        if (epilogT < 0) { openPanel('epilog'); sfx.epilog(); sim.campaign.epilogSeen = true; saveDirty = true; }
      }
      // M9 13.1: im Glutriff Rohrblatt-Lead (nach der Kapitel-Tafel)
      sfx.setMusicRegion(sim.ember.region === 'ember' && chapterT < 0 ? 'ember' : sim.storm.region === 'storm' ? 'storm' : 'cloud', (K.alive && K.phase === 3) || (mission.forge.alive && mission.forge.phase === 3));
    }
    gliderView.sync(glider, paused ? 0 : dt, simDt, sim.glider.state === 'rebuilding' ? 1 - sim.glider.rebuildLeft / sim.gliderShop().rebuildTime : -1, camera);
    launchPad.lamp.visible = glider.state !== 'launching' || Math.floor(realClock * GL.padLampToggles) % 2 === 0;
    launchPad.sock.rotation.y = launchPad.angle - (baseView.windFromDeg + 180) * DEG + Math.sin(realClock * GL.sockSwayRate) * GL.sockSwayAmp * sim.wind;
    if (!paused) sfx.setGlider(mode === 'glider' && glider.state !== 'docked', glider.f.speed / GL.speedBoost);
    sfx.setPaused(paused, settingsMenu.isOpen || panel !== 'none');
    sfx.update(dt);
    if (!paused) { enemyAudio(); bodyAudio(dt); }
    for (let i = 0; i < hpShow.length; i++) hpShow[i] = Math.max(0, hpShow[i] - dt);
    sfx.setJetpack(!paused && mode === 'foot' && !player.dead && player.state.jetpackActive, player.state.fuel / TUNING.jetpack.fuelMax);
    // M5 4.3: vorbeiziehende Welt, Fahrtwind, scheinbarer Wind (nur Darstellung)
    {
      const tr = voyage.trip;
      const spd = tr ? tr.speed : 0, hd = tr ? tripHeading(voyage) : 0;
      sky.setTravelOffset(travelOx, travelOz);
      stormVisuals(simDt, paused ? 0 : dt);
      streaks.update(spd, hd, simDt, paused ? 0 : dt, streakStorm);
      passageScenery.update(voyage, simDt);
      // M5 6: Kisten, Treibgut (Lichtsäulen) und Haken-Seile
      if (wreck.active) eventView.syncParts(wreck, !!eventView.wreck, gameTime, glider.x, glider.y, glider.z);
      eventView.syncCargo(cargo.active ? cargo : null, gameTime, glider.x, glider.y, glider.z, camera.position);
      baseView.windFromDeg = apparentWindDeg(spd, hd);
      if (!paused) sfx.setTravelWind(spd);
      sfx.setTravel(!!tr);
      if (anchorsDirty) { anchorsDirty = false; crownFade.recenter(); }
      if (skyMap.isOpen) {
        // M9 2.2: Puls läuft, solange das Sturmgürtel-Blatt offen ist; danach gilt er als gesehen
        const c2 = sim.campaign.chapter2;
        if (c2.unlocked && !c2.pulseSeen && skyMap.sheet === 'storm') {
          mapPulseT += dt;
          if (mapPulseT >= TUNING.campaign.chapter2.teaserPulseTime) { c2.pulseSeen = true; saveDirty = true; mapUiTimer = 0; }
        }
        if (mapAlertT > 0) { mapAlertT -= dt; if (mapAlertT <= 0) skyMap.setAlert(''); }
        mapUiTimer -= dt;
        if (mapUiTimer <= 0) { mapUiTimer = 0.2; skyMap.update(buildMapModel(), mapInfo(skyMap.selected)); }
      }
    }
    sky.update(gameTime);

    // Darstellung von Sockeln, Gebäuden, Relikten
    updateFeet();
    for (const s of sim.sockets) {
      const r = hailRuns[s.id];
      if (s.state === 'ready' && s.type === 'hailTower' && (r.kind !== null || r.watch)) {
        hailPivot(combat, s.id, pivotTmp);
        baseView.hailYaw[s.id] = Math.atan2(pivotTmp.x - r.aimX, pivotTmp.z - r.aimZ); // Rohre neigen sich nach lokal −z
      } else baseView.hailYaw[s.id] = NaN;
      baseView.hailWatch[s.id] = r.watch;
    }
    baseView.sync(sim, simDt, paused ? 0 : dt, feet, nearSocketNow);
    for (const id of baseView.hammerHits) {
      const b = socketPos(id); const s = spatial(b.x, b.y, b.z);
      if (s.dist <= TUNING.audio.hammerRange) sfx.hammer(id, s.dist, s.pan);
    }
    baseView.hammerHits.length = 0;
    relicsView.sync(sim, simDt, paused ? 0 : dt, camera.position, player.renderPosition);
    findsView.update(simDt, sim.progress.found);
    // M4 2.5: ab chimeRange leises Klingeln alle chimeInterval s (nur zu Fuß/Gleiter, nicht in der Pause)
    if (!paused && simDt > 0) {
      const SC = PF.scroll;
      for (let i = 0; i < findPoints.length; i++) {
        const f = findPoints[i];
        if (sim.progress.found.includes(f.id)) continue;
        const d = Math.hypot(f.x - player.position.x, f.y - player.position.y, f.z - player.position.z);
        if (d > SC.chimeRange) { chimeTimers[i] = 0; continue; }
        chimeTimers[i] -= dt;
        if (chimeTimers[i] <= 0) { chimeTimers[i] = SC.chimeInterval; const sp = spatial(f.x, f.y, f.z); sfx.scrollChime(d, sp.pan); }
      }
    }
    playAmbient(simDt);
    const viewKeyNow = view.open ? viewKey() : null;
    baseView.setMarks(view.open ? marks : null, view.socket, view.touched, viewKeyNow, dt);

    // Kamera (Echtzeit)
    let barrel: { x: number; y: number } | null = null;
    if (defeatTimer >= 0 || panel === 'defeat') {
      // Niederlage: Totale des Herzsteins (M3 4.5)
      const M = TUNING.mission;
      const cyaw = rig.yaw;
      defeatCam.x = Math.sin(cyaw) * M.defeatCamDistance; defeatCam.z = Math.cos(cyaw) * M.defeatCamDistance; defeatCam.y = heartBase + M.defeatCamHeight;
      const pitch = Math.atan2(defeatCam.y - heartView.center.y, M.defeatCamDistance) / DEG;
      rig.apply(rig.viewPose(defeatCam, cyaw, pitch, portraitFov(TUNING.camera.fovFoot, camera.aspect)), dt);
    } else if (view.open) {
      rig.apply(rig.viewPose(viewCam, viewYaw, V.pitchDeg, V.fov), dt);
    } else if (mode === 'glider') {
      const f = glider.f;
      forwardOf(f.yaw, f.pitch, gliderFwd);
      gliderVel.x = glider.vx; gliderVel.y = glider.vy; gliderVel.z = glider.vz;
      const boost01 = (f.speed - GL.speedMax) / (GL.speedBoost - GL.speedMax);
      rig.apply(rig.gliderPose(f, gliderFwd, f.bank, gliderVel, boost01, dt), dt);
    } else if (mode === 'foot') {
      rig.apply(rig.footPose(player.renderPosition, castDistance, dt), dt);
    } else if (activeTurretObj) {
      const t = activeTurretObj;
      const zoom = input.held('aim');
      rig.apply(rig.turretPose(t.getPivot(), t.state.aimYaw, t.state.aimPitch, zoom), dt);
      const [x, y, z] = dirFromAngles(t.state.yaw, t.state.pitch);
      tmpV.copy(t.getPivot()).add(barrelDir.set(x, y, z).multiplyScalar(150)).project(camera);
      barrel = { x: tmpV.x * innerWidth / 2, y: -tmpV.y * innerHeight / 2 };
    }
    if (photoCam) { camera.position.set(photoCam[0], photoCam[1], photoCam[2]); camera.lookAt(photoCam[3], photoCam[4], photoCam[5]); }
    camera.updateMatrixWorld();
    // Baumkronen vor der Fußkamera ausblenden (statt die Kamera zu verkürzen)
    crownFade.update(camera.position, player.renderPosition, dt, mode === 'foot' && !view.open);

    const focus = view.open ? tmpV.set(viewFocus.x, viewFocus.y, viewFocus.z) : mode === 'glider' ? tmpV.set(glider.f.x, glider.f.y, glider.f.z) : mode === 'foot' || !activeTurretObj ? player.renderPosition : activeTurretObj.group.position;
    sky.sun.target.position.copy(focus);
    sky.sun.position.copy(focus).add(sunDir);

    updateHud(dt, barrel);

    // M5 3.1: offene Karte auf Touch-Geräten – 3D-Szene nur jedes mapFrameSkip-te Bild
    // M6 9.1: ebenso bei offenen Einstellungen
    mapFrame = (skyMap.isOpen || settingsMenu.isOpen) && input.usingTouch ? (mapFrame + 1) % TUNING.render.mapFrameSkip : 0;
    if (draw && mapFrame === 0) {
      renderer.render(scene, camera); renderCount++;
      // M8 Runde 11 (Startzeit): ferne Inseln erst nach dem ersten Bild bauen (Bild steht früher)
      if (renderCount === 1) mark('erstesBild');
    }
    // Runde 14: nach dem ersten Bild je Schritt eine Gruppe einblenden, danach je Schritt eine ferne Insel (statt aller auf einmal);
    // Übergänge laufen in Spielzeit (auch bei advance ohne Zeichnen)
    if (renderCount >= 1) {
      if (reveal?.busy) { revealT += dt; reveal.step(revealT); if (!reveal.busy) mark('eingeblendet'); }
      else if (farPending && renderCount >= 2) { const t = performance.now(); farPending = sky.buildFarNext(); bootMarks.fernMs = (bootMarks.fernMs ?? 0) + Math.round(performance.now() - t); if (!farPending) mark('fern'); }
    }
    input.endFrame();
    for (const c of releaseNext.splice(0)) input.simulate(c, false);
  };

  const defeatCam = { x: 0, y: 0, z: 0 };
  const driveHud: DriveHud = { visible: false, stage: 'cruise', throttled: false, touch: false, dim: false, sailing: false, line: '' };
  const driveLine = (tr: NonNullable<typeof voyage.trip>) => {
    const gate = tr.passage && tr.gate === 0 ? (mission.id === 'm8' ? ` · Tor in ${mss(etaTo(TUNING.missions.m8.gateAt))}` : ` · Tor in ${mss(etaTo(TUNING.missions.m3.gateAt))}${gateGrowText()}`) : '';
    // QA F5: in „Treiben“ (kein Bedarf) und beigedreht steht die Stufe statt der Versorgung – die Zeile bleibt in allen Stufen
    const head = voyage.driveActive ? `${Math.round(tr.supply * 100)} %` : TUNING.travel.drive.names[voyage.drive];
    return `Antrieb: ${head} · ${tr.speed.toFixed(1).replace('.', ',')} m/s${gate}`;
  };
  const prioHud: PrioHud = {
    visible: true, priority: 'defense', expanded: false, touch: false, dim: false, combat: false,
    circles: CIRCLES.map((c) => ({ circle: c, rank: 1, state: 'full' as const, warn: false, pre: false, held: 0, pct: 100, eta: -1 })),
    notch: { defense: 0, shield: 0, maintenance: 0 }, flow: null, sparks: -1, sparkLine: '',
  };
  /** M7 5.3: Ziel der Ladungen nach Vorrang (Zeitlupe-Zeile) */
  const SPARK_TARGET: Record<EnergyCircle, string> = { defense: 'Kettenblitz', shield: 'Funkenkuppel', maintenance: `+${TUNING.combat.rod.maintenanceE} E` };
  /** M3.1 3.2: Herzstein beschädigt in Ruhe (Auto-Wartung an, keine Reparatur läuft) */
  const heartReminderOn = () => sim.autoMaintenance && !sim.inCombat && sim.mission.phase !== 'lost' && sim.heartHp < HT.hp - TUNING.maintenance.heartRemindMinDamage && !sim.heartRepairing;
  /** M4 2.4: Messing-Hammer am Herz-Medaillon – in Ruhe ein lernbarer Kniff und kein Auftrag */
  const benchHammerOn = () => !sim.inCombat && sim.mission.phase !== 'lost' && !sim.progress.job && sim.progress.ready > 0;
  /** Herz-Erinnerung (Toast einmal je Ruhephase) und Ticken der Vorwarnung (Echtzeit) */
  const energyCues = (dt: number) => {
    // M6 3: Speicher leer / Flaute – absinkender Messington, einmal je Ereignis
    const A = TUNING.audio;
    const emptyNow = sim.stored <= TUNING.energy.emptyEpsilon;
    if (emptyNow && !wasEmpty) sfx.energyEmpty(false);
    wasEmpty = emptyNow;
    const lullNow = sim.wind <= A.lullWind || (wasLull && sim.wind < A.lullWind + A.lullHyst);
    if (lullNow && !wasLull) sfx.energyEmpty(true);
    wasLull = lullNow;
    // Kuppel fällt: eine eingeschaltete Kuppel verliert ihre Versorgung (Hysterese domeDown/domeUp)
    let domeMin = 1;
    for (const k of sim.sockets) if (k.state === 'ready' && k.type === 'pylon' && k.on && k.spin > 0) domeMin = Math.min(domeMin, k.supply);
    if (!domeWeak && domeMin < A.domeDown) {
      domeWeak = true; sfx.domeFall();
      // M6 12.3: jede eingeschaltete Kuppel unter der Schwelle zerfällt in Scherben
      for (const k of sim.sockets) if (k.state === 'ready' && k.type === 'pylon' && k.on && k.spin > 0 && k.supply < A.domeDown) { const d = domeOf(k.id); combatView.domeShatter(d.b.x, d.b.y, d.b.z, d.R, d.Ry); }
    }
    else if (domeWeak && domeMin >= A.domeUp) domeWeak = false;
    // M4 Nachbesserung B1: erste Ermüdung der Überladung je Mission erklären (Kuppel-Leuchten sinkt gleichzeitig)
    if (!fatigueToasted && sim.inCombat && sim.boostStamina < 1 && sim.hasActiveDome()) {
      fatigueToasted = true;
      // QA F7d: Touch nennt die Bedienung (Vorrang-Symbol oben links), Desktop/Gamepad die Taste
      queueToast(input.usingTouch
        ? 'Überladung ermüdet – Vorrang-Symbol oben links tippen: kurz Abwehr vor, dann ist sie wieder frisch'
        : `Überladung ermüdet – kurz Abwehr vor${prioKey()}, dann ist sie wieder frisch`);
    }
    // M4 2.4: einmal je Ruhephase „Werkbank: n Kniffe bereit“ (nicht in der ersten Ruhe nach „Kniff gelernt“)
    if (benchHammerOn() && !benchToasted && sim.mission.phase !== 'warning') {
      benchToasted = true;
      if (benchSkipCalm) benchSkipCalm = false;
      else { const n = sim.progress.ready; queueToast(`Werkbank: ${n} ${n === 1 ? 'Kniff' : 'Kniffe'} bereit`, TUNING.ui.toastTime, true); }
    }
    if (heartReminderOn() && !heartReminded) {
      heartReminded = true;
      queueToast(`Herzstein beschädigt – reparieren ≈ ${Math.round(sim.heartRepairCost())} E`, TUNING.ui.toastTime, true);
    }
    let warn = false;
    for (const k of sim.circles) if (k.warn) warn = true;
    if (!warn) { warnTickTimer = 0; return; }
    warnTickTimer -= dt;
    if (warnTickTimer <= 0) { warnTickTimer = 1 / PRI.tickHz; sfx.warnTick(); }
  };
  /** Herzstein unter lowWarn: Insel knarzt alle 4 s + Mini-Shake (zu Fuß/Turm), dumpfer Doppelschlag alle 1,5 s (Echtzeit). */
  const heartWarnings = (dt: number) => {
    const H = TUNING.heart;
    if (sim.heartHp / H.hp >= H.lowWarn || sim.heartHp <= 0 || defeatTimer >= 0) { heartLowTimer = 0; heartThumpTimer = 0; return; }
    heartLowTimer -= dt;
    if (heartLowTimer <= 0) { heartLowTimer = H.lowCreakInterval; sfx.islandCreak(); if (!view.open) shake(H.lowShake); }
    heartThumpTimer -= dt;
    if (heartThumpTimer <= 0) { heartThumpTimer = H.lowThumpInterval; sfx.heartLow(); }
  };

  /** Wind, Generator-Summen, Windrad-Knarzen, Feilen bei Reparatur. */
  const playAmbient = (simDt: number) => {
    sfx.setWind(sim.wind);
    let hum = 0, ventHum = 0, nearestMill = Infinity, millPos: THREE.Vector3 | null = null;
    for (const s of sim.sockets) {
      if (s.state !== 'ready') continue;
      const b = baseView.socketBottom(s.id);
      const d = Math.hypot(b.x - player.position.x, b.z - player.position.z);
      if (s.type === 'generator') hum = Math.max(hum, 1 - d / TUNING.audio.humRange);
      // M9 13.2: Steigschlot faucht nach Erzeugung (offen im Glutriff voll, zu halb, außerhalb leise)
      if (s.type === 'vent') ventHum = Math.max(ventHum, (1 - d / TUNING.audio.ventRange) * sim.ventOutput(s) / ventFullOutput(s.variant!));
      if (s.type === 'windmill' && d < nearestMill) { nearestMill = d; millPos = b; }
      if (s.repairing && !s.held) {
        const t = (repairTimers.get(s.id) ?? 0) - simDt;
        if (t <= 0) {
          const sp = spatial(b.x, b.y, b.z);
          if (sp.dist <= TUNING.audio.hammerRange) sfx.file(s.id, sp.dist, sp.pan);
          repairTimers.set(s.id, TUNING.build.hammerInterval);
        } else repairTimers.set(s.id, t);
      }
    }
    sfx.setHum(Math.max(0, hum));
    sfx.setVent(Math.max(0, ventHum));
    creakTimer += simDt * Math.max(TUNING.audio.creakMinSpeed, TUNING.build.buildings.windmill.rotorSpeed * sim.wind);
    if (creakTimer >= TUNING.audio.creakInterval) {
      creakTimer = 0;
      if (millPos && nearestMill <= TUNING.audio.creakRange) { const sp = spatial(millPos.x, millPos.y, millPos.z); sfx.creak(sp.dist, sp.pan); }
    }
  };

  const touchCtx: TouchContext = { mode: 'foot', paused: false, interactLabel: '', gear: false, timeStep: 'normal', reserve: 1, reserveLow: false, timeDenied: false, canConfirm: false };
  const hudCtx: HudState = {
    mode: 'foot', fuel: 1, heat: 0, overheated: false, turretStarved: false, starveReason: null, score: 0, scoreLabel: 'Treffer', attack: false, combat: false, barrel: null, gamepad: false, touch: false,
    energy: { stored: 0, capacity: 0, netSmoothed: 0, starved: false, wind: 0 },
    time: { step: 'normal', display: 1, sinceChange: 0, reserve: 0, reserveMax: 0, denied: false },
    belt: { slots: [], selected: 0, stackLimit: 0 },
    viewOpen: false, menuOpen: false, tradeOpen: false,
    gust: { level: 0, phase: 'idle', screenDeg: 0 },
  };
  /** M7 4.2: Sturm-Anteil der Windlinien (Regen, Schlierenwand) – ein Objekt, je Bild gefüllt */
  const streakStorm: StreakStorm = { rain: 0, fromDeg: TUNING.storm.fromDeg, wall: -1, ux: 0, uz: 0 };
  let stormWarnsSeen = 0;
  /**
   * M7 4.5: Aufhellung (Einschlag +35 % 120 ms, Wetterleuchten +15 % 200 ms; „Blitze dämpfen“ 12 % / 5 %); höchstens
   * maxFlashesPerSec je Sekunde Echtzeit (FlashLimiter) – überzählige fallen weg, der Klang bleibt.
   */
  const flashLimiter = new FlashLimiter();
  const rodSparkAcc = sim.sockets.map(() => 0);
  const rodTip = new THREE.Vector3();
  const flashState = { amp: 0, t: 0, time: 1, sheetNext: 8, sheets: 0, strikes: 0 };
  const skyFlash = (sheet: boolean): boolean => {
    const S = TUNING.storm.strike;
    if (!flashLimiter.allow(realClock)) return false;
    flashState.amp = sheet ? (dimFlashes ? S.sheetDim : S.sheetLight) : (dimFlashes ? S.flashDim : S.flashLight);
    flashState.time = sheet ? S.sheetTime : S.flashTime;
    flashState.t = flashState.time;
    if (sheet) flashState.sheets++; else flashState.strikes++;
    return true;
  };
  const camDir = new THREE.Vector3();
  /** M9 12.2: Glutriff-Darstellung je Bild – Säulen, Flocken, Glutgrund, Wolken-Spar-Hebel, Fernsäule an H, Steigfund-Bündel */
  const emberView = new EmberView(input.usingTouch || touchDevice);
  emberView.fogSrc = scene.fog instanceof THREE.Fog ? scene.fog : null;
  scene.add(emberView.group);
  /** M9 7.3: Glutkerne und Glutpfeile */
  const coreView = new CoreView();
  scene.add(coreView.group);
  /** M9 9.2: Siegelringe am Siegelriff */
  const sealView = new SealView();
  scene.add(sealView.group);
  const carriedLeft = (i: number) => {
    for (const e of combat.enemies) if (e.alive && e.type === 'soarer' && e.core === i && carriesCore(e)) return e.state === 'carry' ? Math.max(0, 1 - e.st / TUNING.enemies.soarer.coreCarry) : 0;
    return 1;
  };
  let sailT = 0;
  const hiLeg = legBetween('H', 'I');
  /** M9 4.3: Stoß-Phase je Säule im letzten Bild (Klang beim Wechsel) */
  const pulsePrev = new Uint8Array(64);
  const clearX = new Float32Array(16), clearZ = new Float32Array(16), clearR = new Float32Array(16);
  const emberVisuals = (_simDt: number, _realDt: number) => {
    const em = sim.ember;
    // Steigstoß: Vorwarnung (Fauchen) und Stoß (Wummern) hörbar an der Säule; im Gleiter weiche Vibration (Gamepad)
    for (let i = 0; i < em.count && i < pulsePrev.length; i++) {
      const c = em.columns[i], st = c.on ? (c.pulse === 'warn' ? 1 : c.pulse === 'blow' ? 2 : 0) : 0;
      if (st !== pulsePrev[i] && st > 0) {
        const sp = spatial(c.x, heartBase + Math.min(c.top, Math.max(c.bottom, camera.position.y - heartBase)), c.z);
        sfx.emberPulse(st === 2, sp.dist, sp.pan);
        if (st === 2 && mode === 'glider' && glider.airborne && em.frac(glider.x, glider.y - heartBase, glider.z) > 0) haptic('pulse');
      }
      pulsePrev[i] = st;
    }
    emberView.setView(camera.fov, innerHeight);
    emberView.update(em, camera.position.x, camera.position.z, heartBase, realClock, true, dimFlashes);
    // 4.4: Unterlicht pulsiert in Stufe 3 (fog[3].underPulse = [Hz, ±]); „Blitze dämpfen“ ⇒ ruhig
    {
      const up = em.level >= 3 ? TUNING.ember.fog[3].underPulse : undefined;
      sky.setUnderPulse(up && !dimFlashes ? up[1] * Math.sin(realClock * Math.PI * 2 * up[0]) : 0);
    }
    sky.setCloudsThin(em.level > 0);
    // Befund Stufe 1: nahe Wolken in/an Säulen verdeckten das halbe Bild – Lichtungen um die Säulen
    let cn = 0;
    for (let i = 0; i < em.count && cn < clearX.length; i++) {
      const c = em.columns[i];
      if (!c.on) continue;
      clearX[cn] = c.x; clearZ[cn] = c.z; clearR[cn] = c.outer; cn++;
    }
    sky.setClearings(clearX, clearZ, clearR, em.level > 0 ? cn : 0);
    // Fernsäule an H in Kursrichtung H → I (nach der Freischaltung, bis I besucht ist)
    const c2 = sim.campaign.chapter2;
    let beamDist = -1;
    if (c2.unlocked && hiLeg && !voyage.visited.includes('I')) {
      const tr = voyage.trip;
      if (!tr) beamDist = voyage.node === 'H' ? hiLeg.length : -1;
      else if (tr.leg === hiLeg.id) beamDist = tr.to === 'I' ? tr.length - tr.dist : -1;
    }
    emberView.setBeam(beamDist >= 0, hiLeg ? hiLeg.heading : 0, beamDist, heartBase, realClock);
    coreView.update(mission.coreData ? mission.cores : null, carriedLeft, combat.darts, realClock, camera.quaternion, dimFlashes);
    sealView.calmFlash = dimFlashes;
    // Nit 4: nach dem Sieg in Mission 9 bleiben alle Ringe kalt
    sealView.update(voyage.node === 'M' && !voyage.trip, mission.sealData, heartBase, gameTime, sim.missionsWon.includes('m9'));
    // M9 7.2: Segelflattern des nächsten kreisenden Seglers (höchstens alle 1,6 s)
    sailT -= _realDt;
    if (sailT <= 0) {
      sailT = 1.6;
      let best = -1, bd = Infinity;
      for (const e of combat.enemies) {
        if (!e.alive || e.type !== 'soarer' || e.state !== 'circle') continue;
        const dd = Math.hypot(e.x - camera.position.x, e.y - camera.position.y, e.z - camera.position.z);
        if (dd < bd) { bd = dd; best = e.id; }
      }
      if (best >= 0) { const e = combat.get(best)!; const sp = spatial(e.x, e.y, e.z); sfx.soarerSail(sp.dist, sp.pan); }
    }
    // Steigfund-Bündel (Lage relativ zum Herzstein-Fuß)
    const show = updraft.active && (updraft.open || updraft.hooked.length > 0 || updraft.back.t >= 0);
    emberView.setBundle(show, updraft.pos.x, updraft.pos.y + heartBase, updraft.pos.z, updraft.open);
    // Hinweis: erstes Mal zu Fuß unter einer Säule auf einem Ankerfels
    if (!liftHintShown && em.level > 0 && mode === 'foot' && !player.dead && player.state.grounded) {
      const pp = player.position;
      if (!onHomeIsland(pp.x, pp.z, island.edge) && em.columnAt(pp.x, pp.z, pp.y - heartBase) >= 0) {
        liftHintShown = true;
        queueToast(TUNING.ember.liftHint, TUNING.ember.liftHintTime, true);
      }
    }
  };
  /** M7 4.2/4.4: Sturm-Darstellung je Bild – Sicht, Regen, Schlierenwand, Wimpel, Ton (nur lesen, keine Allokation) */
  const stormVisuals = (simDt: number, realDt: number) => {
    const st = sim.storm;
    // M7 4.5: Wetterleuchten ab Stufe 1 alle sheetEvery s (Simulationszeit), fernes Grollen
    const SS = TUNING.storm.strike;
    if (st.level >= 1 && simDt > 0) {
      flashState.sheetNext -= simDt;
      if (flashState.sheetNext <= 0) {
        flashState.sheetNext = SS.sheetEvery[0] + (SS.sheetEvery[1] - SS.sheetEvery[0]) * Math.random();
        if (skyFlash(true)) sfx.sheetThunder(Math.random() * 1.6 - 0.8, 0.6 + Math.random() * 2);
      }
    }
    flashState.t = Math.max(0, flashState.t - realDt);
    sky.setFlash(flashState.t > 0 ? flashState.amp * (flashState.t / flashState.time) : 0);
    // Stufe 3 Lesbarkeit: kurz dunklerer Himmel vor dem Einschlag („Blitze dämpfen“: halb so stark)
    sky.setGloom(stormView.gloom * SS.read.gloom * (dimFlashes ? 0.5 : 1));
    stormView.update(simDt, realClock, dimFlashes);
    // M7 7.2/7.5: Laterne zeigt den Funkenstand; nach dem Sieg Lichtsäule
    {
      const Lm = isLanternMission(sim.mission.id) ? sim.mission.lantern : null;
      const won4 = sim.missionsWon.includes('m4');
      lanternView.setSparks(won4 ? TUNING.missions.m4.lanternNeed : Lm?.sparks ?? 0);
      lanternView.setBurning(won4);
      if (lanternView.group.parent?.visible) lanternView.update(realDt, realClock);
      // Fernlicht: Laternenfels liegt von jedem Punkt auf F–G in Kursrichtung F → G; Abstand = Weg bis G
      const tr = voyage.trip;
      let farDist = -1;
      if (won4 && lanternFarLeg && !lanternView.group.parent?.visible) {
        if (!tr) farDist = voyage.node === 'F' ? lanternFarLeg.length : -1;
        else if (tr.leg === lanternFarLeg.id) farDist = tr.to === 'G' ? tr.length - tr.dist : tr.dist;
      }
      const farHeading = lanternFarLeg ? (lanternFarLeg.a === 'F' ? lanternFarLeg.heading : lanternFarLeg.heading + 180) : 0;
      lanternFar.set(farDist >= 0, farHeading, farDist, realClock);
    }
    // M7 5.4: bei Ladung kriechen Funken die Zinken hinauf (× Effektdichte)
    if (simDt > 0) {
      const rate = TUNING.build.buildings.lightningRod.sparkRate * stormView.fx;
      for (const q of sim.sockets) {
        if (q.state !== 'ready' || q.type !== 'lightningRod' || q.charges <= 0) { rodSparkAcc[q.id] = 0; continue; }
        rodSparkAcc[q.id] += simDt * rate * q.charges;
        while (rodSparkAcc[q.id] >= 1) {
          rodSparkAcc[q.id] -= 1;
          if (baseView.rodPoint(q.id, Math.floor(Math.random() * 5), rodTip)) burstAt('coldSpark', rodTip.x, rodTip.y, rodTip.z, 1, 1.2);
        }
      }
    }
    sky.setStorm(st.level, simDt, sim.ember.level);
    // M9 4.4: Gegner behalten im Glutriff den kalten Randglanz (Lesbarkeit)
    combatView.setStormRim(st.level > 0 || sim.ember.level > 0);
    combatView.setChalk(sim.ember.level > 0);
    emberVisuals(simDt, realDt);
    const R = TUNING.storm.rain;
    streakStorm.rain = (input.usingTouch ? R.countTouch : R.count)[st.level];
    streakStorm.fromDeg = TUNING.storm.fromDeg;
    streakStorm.wall = st.phase === 'warn' ? st.t / TUNING.storm.gust.warn : -1;
    streakStorm.ux = st.ux; streakStorm.uz = st.uz;
    if (st.warns !== stormWarnsSeen) {
      stormWarnsSeen = st.warns;
      if (st.level > 0 || st.phase !== 'idle') sfx.stormGust(TUNING.storm.gust.warn + TUNING.storm.gust.duration);
    }
    const g = hudCtx.gust!;
    g.level = st.level > 0 || st.phase !== 'idle' ? Math.max(1, st.level) : 0;
    g.phase = st.phase;
    if (st.phase !== 'idle') {
      // Schubrichtung im Bild: rechts = x, vorn (Blickrichtung) = oben
      camera.getWorldDirection(camDir);
      const fl = Math.hypot(camDir.x, camDir.z) || 1, fx = camDir.x / fl, fz = camDir.z / fl;
      const sx = st.ux * -fz + st.uz * fx, sy = st.ux * fx + st.uz * fz;
      g.screenDeg = Math.atan2(sy, sx) / DEG;
    }
  };
  /** Gleiter-HUD: Werte, Fadenkreuz in Konvergenzentfernung (warm über Gegnern im Zielhilfe-Kegel), Lenkpunkt der Maus */
  const ghState = { speed: 0, speedMax: GL.speedBoost, boosting: false, boost: 1, heat: 0, overheated: false, hp: 1, reticle: null as { x: number; y: number } | null, warm: false, steer: null as { x: number; y: number } | null };
  const ghReticle = { x: 0, y: 0 }, ghSteer = { x: 0, y: 0 };
  const gliderHud = () => {
    const f = glider.f, g = ghState;
    g.speed = f.speed; g.boosting = f.boosting; g.boost = f.boost / GL.boostTime;
    g.heat = glider.gun.heat; g.overheated = glider.gun.overheated; g.hp = sim.glider.hp / sim.gliderShop().maxHp;
    forwardOf(f.yaw, f.pitch, gliderFwd);
    const W = GL.gun;
    tmpV.set(f.x + gliderFwd.x * W.convergence, f.y + gliderFwd.y * W.convergence, f.z + gliderFwd.z * W.convergence).project(camera);
    if (tmpV.z < 1 && glider.state !== 'launching') { ghReticle.x = (tmpV.x + 1) / 2 * innerWidth; ghReticle.y = (1 - tmpV.y) / 2 * innerHeight; g.reticle = ghReticle; }
    else g.reticle = null;
    const cosMax = Math.cos((input.usingGamepad || input.usingTouch ? W.aimAssistDeg : W.aimAssistDegMouse) * DEG);
    g.warm = false;
    for (const e of combat.enemies) {
      if (!e.alive) continue;
      const dx = e.x - f.x, dy = e.y - f.y, dz = e.z - f.z, d = Math.hypot(dx, dy, dz);
      if (d > 1e-3 && d < W.speed * W.life && (dx * gliderFwd.x + dy * gliderFwd.y + dz * gliderFwd.z) / d >= cosMax) { g.warm = true; break; }
    }
    if (!input.usingTouch && !input.usingGamepad && glider.state === 'flying') { ghSteer.x = input.mouseStick.x * GL.steerDotPx; ghSteer.y = -input.mouseStick.y * GL.steerDotPx; g.steer = ghSteer; }
    else g.steer = null;
    return g;
  };
  const keyHint = (k: string, p: string) => `<kbd>${input.usingGamepad ? p : k}</kbd>`;
  const viewInfoHtml = (): { html: string; amber: boolean } => {
    const slot = viewSlots()[view.relicSlot];
    if (!slot) return { html: viewStore === 'vault' ? '<b>Fach leer</b> – anderes Relikt wählen' : '<b>Platz leer</b> – anderes Relikt wählen', amber: false };
    const k = parseRelicKey(slot.key)!;
    const st = buildingStats(k.type, k.variant);
    let sock: string;
    if (view.touched >= 0 && !selectable[view.touched]) {
      const o = sim.sockets[view.touched];
      sock = `Sockel ${view.touched + 1}: ${markReason(marks[view.touched], o.type ? BUILDING_NAMES[o.type] : '', k.type)}`;
    } else if (view.socket >= 0) sock = `Sockel ${view.socket + 1}`;
    else sock = '<em>Kein freier Sockel für dieses Relikt</em>';
    const amber = sim.stored < st.cost;
    const head = `${viewStore === 'vault' ? 'Truhe: ' : ''}<b>${relicName(k.type, k.variant)}</b>${slot.n > 1 ? ` ×${slot.n}` : ''}`;
    const vals = `${fmt(st.cost, 0)} E · ${fmt(st.buildTime, 0)} s · ${rateText(k.type, k.variant, sim.wind)}`;
    const hasVault = sim.vaultSocket() >= 0;
    const dropWord = hasVault ? (viewStore === 'vault' ? 'Auslagern' : 'Einlagern') : 'Ablegen';
    const storeKey = hasVault ? ` · ${kh('viewStoreToggle')} ${viewStore === 'vault' ? 'Gürtel' : 'Truhe'}` : '';
    const gp = input.usingGamepad;
    const keys = input.usingTouch ? '' : `<div class="vi-keys"><kbd>${KL.pair('viewPrev', 'viewNext', gp)}</kbd> Sockel · ${kh('confirm')} Bauen · ${keyHint(KL.kb('viewRelicNext'), `${KL.pad('viewRelicPrev')}/${KL.pad('viewRelicNext')}`)} Relikt · ${kh('drop')} ${dropWord}${storeKey} · ${kh('cancel')} Zurück</div>`;
    const warn = amber ? ' · <span class="amber">Speicher reicht nicht – Bau dauert länger</span>' : '';
    // Touch: eine Zeile, Sockel vorn (wird bei Platzmangel nicht abgeschnitten) – hält die Kopfleiste flach (QA F2)
    if (input.usingTouch) return { html: `<div>${sock}</div><div>${head} · ${vals}${warn}</div>`, amber };
    return { html: `<div>${head} · ${vals}</div><div>${sock}${warn}</div>${keys}`, amber };
  };

  const heartCol = new THREE.Color(), heartColFull = new THREE.Color(TUNING.heart.colorFull), heartColMid = new THREE.Color(TUNING.heart.colorMid);
  const waveOut: [string, '' | 'warn' | 'won'] = ['', ''];
  /** M5 9.5 / QA F3: Restzeit bis Strecke m mit der Geschwindigkeit der Hebelstufe (Anfahr-Rampe eingerechnet; dock: + Anlegen) */
  const etaTo = (m: number, dock = false) => voyage.etaTo(m, dock);
  /**
   * M5 25 / QA F4, F7: Torwache bei jetziger Fahrzeit in der Wellenzeile. Desktop vor dem ersten Wachsen „Torwache 18 · wächst in
   * 1:12“, danach „Torwache 19“; Touch kurz „Wache 18“ (die Wellenzeile steht dort zwischen Energieleiste und Medaillon – die Frist
   * steht in der Zeitlupe-Zeile).
   */
  const gateWord = () => {
    const t = sim.mission.passage?.time ?? 0, n = gateGrowth(t);
    if (input.usingTouch) return `Wache ${gateSize(n)}`;
    return n === 0 ? `Torwache ${gateSize(0)} · wächst in ${mss(gateNextGrowth(t) - t)}` : `Torwache ${gateSize(n)}`;
  };
  /**
   * Zeitlupe: „ · Torwache 19 · +1 in 0:08“ (bis die Höchststufe erreicht ist); vor dem Wachsen „ · Torwache 18 · wächst in 1:12“
   * (Touch „ · Wache wächst in 1:12“, danach „ · Wache 19“).
   */
  const gateGrowText = () => {
    const t = sim.mission.passage?.time ?? 0, n = gateGrowth(t), nx = gateNextGrowth(t);
    if (n === 0) return input.usingTouch ? ` · Wache wächst in ${mss(nx - t)}` : ` · Torwache ${gateSize(0)} · wächst in ${mss(nx - t)}`;
    if (input.usingTouch) return ` · Wache ${gateSize(n)}`;
    return ` · Torwache ${gateSize(n)}${Number.isFinite(nx) ? ` · +1 in ${mss(nx - t)}` : ''}`;
  };
  const waveLine = (): [string, '' | 'warn' | 'won'] => {
    const d = sim.mission, n = mission.wavesTotal;
    // M4 8.3: Missionsname in Ruhe (ab Mission 2; Touch ohne Namen)
    const named = mission.id !== TUNING.missions.order[0] && !input.usingTouch ? `${mission.name} · ` : '';
    const tr = sim.voyage.trip, pass = d.passage && tr?.passage ? d.passage : null;
    if (pass && tr && mission.id === 'm8' && (d.phase === 'calm' || d.phase === 'warning' || d.phase === 'attack')) {
      // M9 8.3: Aschestrom – Strecke, Welle, festgekrallte Krampen
      const way = `${Math.floor(Math.min(tr.dist, tr.length))}/${tr.length} m`;
      const lc = combat.latchCount(), kl = lc > 0 ? ` · Krampen ${lc}` : '';
      if (d.phase === 'calm') waveOut[0] = d.wavesDone >= n ? `${named}${way} · Ankunft in ${mss(etaTo(tr.length, true))}${kl}` : `${named}${way} · Welle ${d.wavesDone + 1} in ${mss(d.timer)}${kl}`;
      else if (d.phase === 'warning') waveOut[0] = `Räuber im Anflug · ${mss(d.timer)} · ${way}`;
      else waveOut[0] = `${input.usingTouch ? `W${d.wavesDone + 1}` : `Welle ${d.wavesDone + 1}/${n}`} · ${mission.enemiesLeft} Räuber${kl} · ${way}`;
      waveOut[1] = d.phase === 'warning' ? 'warn' : '';
      return waveOut;
    }
    if (pass && tr && (d.phase === 'calm' || d.phase === 'warning' || d.phase === 'attack')) {
      // M5 9.5: Passage – Strecke immer sichtbar; Torwelle eigens benannt
      const way = `${Math.floor(Math.min(tr.dist, tr.length))}/${tr.length} m`;
      const gateWave = d.wavesDone + 1 >= n;
      if (d.phase === 'calm') {
        waveOut[0] = d.wavesDone >= n ? `${named}${way} · Ankunft in ${mss(etaTo(tr.length, true))}`
          : d.wavesDone >= n - 1 ? `${named}${way} · Tor in ${mss(etaTo(TUNING.missions.m3.gateAt))} · ${gateWord()}`
            : `${named}${way} · Welle ${d.wavesDone + 1} in ${mss(d.timer)} · ${gateWord()}`;
        waveOut[1] = '';
      } else if (d.phase === 'warning') { waveOut[0] = `${gateWave ? 'Torwelle' : 'Räuber im Anflug'} · ${mss(d.timer)}`; waveOut[1] = 'warn'; }
      else { const k = mission.enemiesLeft; waveOut[0] = `${gateWave ? 'Torwelle' : `Welle ${d.wavesDone + 1}/${n}`} · ${k} Räuber · ${way}`; waveOut[1] = ''; }
      return waveOut;
    }
    const L = d.lantern && isLanternMission(mission.id) && d.phase !== 'won' && d.phase !== 'lost' && !d.side ? d.lantern : null;
    if (L) {
      // M7 7.2: Gewitterwacht – Laterne statt Wellenzahl („/7“ gibt es nicht: die Zahl der Wellen hängt von den Funken ab)
      const lan = `Laterne ${L.sparks}/${TUNING.missions.m4.lanternNeed}`;
      const fin = L.final || L.finalDue;
      if (d.phase === 'calm') {
        const next = fin ? 'Schlusswelle' : input.usingTouch ? `W${d.wavesDone + 1}` : `Welle ${d.wavesDone + 1}`;
        waveOut[0] = `${named}${lan} · ${next}${input.usingTouch ? ' · ' : ' in '}${mss(d.timer)}`;
        waveOut[1] = '';
      } else if (d.phase === 'warning') { waveOut[0] = `${L.final ? 'Schlusswelle' : 'Räuber im Anflug'} · ${mss(d.timer)} · ${lan}`; waveOut[1] = 'warn'; }
      else { const k = mission.enemiesLeft; waveOut[0] = `${L.final ? 'Schlusswelle' : `Welle ${d.wavesDone + 1}`} · ${k} Räuber · ${lan}`; waveOut[1] = ''; }
      return waveOut;
    }
    const CD = mission.coreData;
    if (CD && !d.side && (d.phase === 'calm' || d.phase === 'warning' || d.phase === 'attack')) {
      // M9 7.3: Hohe Kerne – „Hohe Kerne · Kerne 1/3 · Welle 2 in 0:30“ (Touch, QA L7: „Kerne 1/3 · W2 · 0:30“)
      const kr = `Kerne ${CD.got.length}/${TUNING.missions.m7.need}`;
      const fin = CD.final || CD.finalDue;
      if (d.phase === 'calm') {
        const next = fin ? 'Schlusswelle' : input.usingTouch ? `W${d.wavesDone + 1}` : `Welle ${d.wavesDone + 1}`;
        waveOut[0] = `${named}${kr} · ${next}${input.usingTouch ? ' · ' : ' in '}${mss(d.timer)}`;
        waveOut[1] = '';
      } else if (d.phase === 'warning') { waveOut[0] = `${CD.final ? 'Schlusswelle' : 'Räuber im Anflug'} · ${mss(d.timer)} · ${kr}`; waveOut[1] = 'warn'; }
      else { const k = mission.enemiesLeft; waveOut[0] = `${CD.final ? 'Schlusswelle' : input.usingTouch ? `W${d.wavesDone + 1}` : `Welle ${d.wavesDone + 1}`} · ${k} Räuber · ${kr}`; waveOut[1] = ''; }
      return waveOut;
    }
    const SL = mission.sealData;
    if (SL && !d.side && (d.phase === 'calm' || d.phase === 'warning' || d.phase === 'attack')) {
      // M9 9.2: Kalte Siegel – „Kalte Siegel · Siegel 1/3 · Welle 2 in 0:25“ (Touch, QA L7: „Siegel 1/3 · W2 · 0:25“)
      const kr = `Siegel ${sealsClosed(SL)}/3`;
      const fin = SL.final || SL.finalDue;
      const wn = (k: number) => (input.usingTouch ? `W${k}` : `Welle ${k}`) + (SL.repeats > 0 && k >= TUNING.missions.m9.list.length ? '+' : '');
      if (d.phase === 'calm') { waveOut[0] = `${named}${kr} · ${fin ? 'Schlusswelle' : wn(d.wavesDone + 1)}${input.usingTouch ? ' · ' : ' in '}${mss(d.timer)}`; waveOut[1] = ''; }
      else if (d.phase === 'warning') { waveOut[0] = `${SL.final ? 'Schlusswelle' : 'Räuber im Anflug'} · ${mss(d.timer)} · ${kr}`; waveOut[1] = 'warn'; }
      else { waveOut[0] = `${SL.final ? 'Schlusswelle' : wn(d.wavesDone + 1)} · ${mission.enemiesLeft} Räuber · ${kr}`; waveOut[1] = ''; }
      return waveOut;
    }
    if (isCarrierMission(mission.id) && !d.side && (d.phase === 'calm' || d.phase === 'warning' || d.phase === 'attack')) {
      // M7 8.3: Auge des Sturms – Vorhut (Phase 1), dann der Sturmträger (Phase 2/3)
      const boss = d.wavesDone + 1 >= n, K = mission.carrier;
      if (d.phase === 'calm') waveOut[0] = `${named}${boss ? 'Sturmträger' : 'Vorhut'} in ${mss(d.timer)}`;
      else if (d.phase === 'warning') waveOut[0] = `${boss ? 'Sturmträger naht' : 'Räuber im Anflug'} · ${mss(d.timer)}`;
      else if (!boss) waveOut[0] = `Phase 1/3 · Vorhut · ${mission.enemiesLeft} Räuber`;
      else waveOut[0] = K.state === 'crash' || K.state === 'gone' ? 'Der Sturmträger stürzt' : `Phase ${K.phase === 3 ? '3/3 · Sturmruf' : '2/3 · Sturmträger'}`;
      waveOut[1] = d.phase === 'warning' ? 'warn' : '';
      return waveOut;
    }
    // QA N3: nach dem Sieg in Mission 10 bleibt die Zeile beim Erkalten (nicht „Mission gewonnen“ vor dem Epilog)
    if (isForgeMission(mission.id) && d.phase === 'won' && !d.side && !sim.voyage.trip) { waveOut[0] = TUNING.missions.m10.victoryTitle; waveOut[1] = 'won'; return waveOut; }
    if (isForgeMission(mission.id) && !d.side && (d.phase === 'calm' || d.phase === 'warning' || d.phase === 'attack')) {
      // M9 10.5: Die kalte Esse – Vorhut (Phase 1), dann die Esse (Phase 2: Atem, Phase 3: Aufstieg)
      const boss = d.wavesDone + 1 >= n, F = mission.forge, T = input.usingTouch;
      if (d.phase === 'calm') waveOut[0] = `${named}${boss ? 'Esse' : 'Vorhut'} in ${mss(d.timer)}`;
      else if (d.phase === 'warning') waveOut[0] = `${boss ? 'Die Esse erwacht' : 'Räuber im Anflug'} · ${mss(d.timer)}`;
      else if (!boss) waveOut[0] = `Phase 1/3 · Vorhut · ${mission.enemiesLeft} Räuber`;
      else if (F.state === 'cool' || F.state === 'gone') waveOut[0] = 'Die Esse erkaltet';
      else if (F.phase === 3) waveOut[0] = F.state === 'rising' ? 'Phase 3/3 · Aufstieg' : `Phase 3/3 · Kaltherd${T ? '' : ' offen'}`;
      else waveOut[0] = `Phase 2/3 · ${F.breath === 'breathe' ? 'Atem – Bälge offen' : F.breath === 'warn' ? 'Bälge blähen sich' : 'Glühen'} · Bälge ${F.bellowsUp}/4`;
      waveOut[1] = d.phase === 'warning' || (F.alive && F.phase === 2 && F.breath !== 'glow') ? 'warn' : '';
      return waveOut;
    }
    if (d.phase === 'calm') { waveOut[0] = `${named}Welle ${Math.min(n, d.wavesDone + 1)}/${n} in ${mss(d.timer)}`; waveOut[1] = ''; }
    else if (d.side && d.phase === 'warning') { waveOut[0] = `Hinterhalt · ${mss(d.timer)}`; waveOut[1] = 'warn'; }
    else if (d.side && d.phase === 'attack') { const k = mission.enemiesLeft; waveOut[0] = `Hinterhalt · ${k} Räuber`; waveOut[1] = ''; }
    else if (d.phase === 'warning') { waveOut[0] = `Räuber im Anflug · ${mss(d.timer)}`; waveOut[1] = 'warn'; }
    else if (d.phase === 'attack') { const k = mission.enemiesLeft; waveOut[0] = `Welle ${d.wavesDone + 1}/${n} · ${k} ${k === 1 ? 'Räuber' : 'Räuber'}`; waveOut[1] = ''; }
    else if (d.phase === 'won' && sim.voyage.trip?.status === 'event') { const ev = sim.voyage.trip.event!; waveOut[0] = ev.kind === 'wreck' ? 'Beigedreht · Wrack' : ev.kind === 'trader' ? 'Beigedreht · Krämerfloß' : ev.resume >= 0 ? `Weiterfahrt in ${Math.ceil(ev.resume)} s` : 'Beigedreht'; waveOut[1] = ''; }
    else if (d.phase === 'won' && sim.voyage.trip) { const tr = sim.voyage.trip; waveOut[0] = `Fahrt: ${nodeName(tr.to)} · ${Math.round(Math.min(1, tr.dist / tr.length) * 100)} %`; waveOut[1] = ''; }
    // M9 (Befund Stufe 1): im Glutriff nicht „Auge des Sturms gehalten“ – die Region nennen, solange dort keine Mission gewonnen ist
    else if (d.phase === 'won' && voyageRegion(sim.voyage) === 'ember' && missionSheet(mission.id) !== 'ember') { waveOut[0] = `Glutriff · ${nodeName(sim.voyage.node)}`; waveOut[1] = ''; }
    else if (d.phase === 'won') { waveOut[0] = mission.id === TUNING.missions.order[0] ? 'Insel gehalten' : isPassageMission(mission.id) ? `${mission.name} durchquert` : `${mission.name} gehalten`; waveOut[1] = 'won'; }
    else { waveOut[0] = 'Herzstein zerbrochen'; waveOut[1] = 'warn'; }
    return waveOut;
  };
  const panelStats = () => {
    const st = sim.mission.stats;
    return `Räuber besiegt: <b>${st.kills}</b> · entkommen: <b>${st.escaped}</b><br>Gebäude verloren: <b>${st.lost}</b> · Herzstein: <b>${Math.round(Math.max(0, sim.heartHp))} HP</b><br>Spielzeit: <b>${mss(st.time)}</b>`;
  };
  const updateHud = (dt: number, barrel: { x: number; y: number } | null) => {
    const pad = input.usingGamepad;
    const near = nearSocketNow;
    const ns = near >= 0 ? sim.sockets[near] : null;
    // Kontextknopf (Touch) und Hinweise
    let touchLabel = '';
    if (mode === 'turret') touchLabel = 'Aussteigen';
    else if (mode === 'glider') touchLabel = glider.piloted && glider.state !== 'launching' ? 'Abspringen' : '';
    else if (clampNear >= 0 && !view.open && !menu.open) touchLabel = 'Lösen';
    else if (nearGliderNow && !view.open && !menu.open) touchLabel = 'Gleiter fliegen';
    else if (mode === 'foot' && sim.glider.state === 'rebuilding' && sim.glider.held && !view.open && !menu.open && nearPad()) touchLabel = 'Nachbau jetzt';
    else if (ns && !player.dead && !view.open && !menu.open) {
      if (ns.state === 'empty') touchLabel = 'Bauen';
      else if (ns.state === 'building') touchLabel = '⚙ Baustelle';
      else if (ns.state === 'ready') touchLabel = ns.type === 'turret' ? 'Turm besetzen' : ns.type === 'pylon' ? 'Schild an/aus' : ns.type === 'vent' ? 'Klappe' : '⚙ Gebäude';
    } else if (nearHeartNow && mode === 'foot' && !view.open && !menu.open) touchLabel = '⚙ Herzstein';
    else if (nearTraderNow && !view.open && !menu.open) touchLabel = 'Handeln';
    if (panel !== 'none' || defeatTimer >= 0) touchLabel = '';
    const gear = !!ns && mode === 'foot' && !view.open && !menu.open && ns.state === 'ready' && (ns.type === 'turret' || ns.type === 'pylon' || ns.type === 'vent');
    // Kontextobjekte werden wiederverwendet (keine Speicheranlage je Bild, Review R7)
    const tc = touchCtx;
    tc.mode = view.open ? 'view' : menu.open || panel !== 'none' || skyMap.isOpen ? 'menu' : mode; tc.paused = paused; tc.interactLabel = touchLabel; tc.gear = gear;
    tc.timeStep = timeCtl.step; tc.reserve = timeCtl.reserveMax > 0 ? timeCtl.reserve / timeCtl.reserveMax : 0;
    tc.reserveLow = timeCtl.reserve < TUNING.time.reserve.lowWarn; tc.timeDenied = timeDenied;
    tc.canConfirm = view.canConfirm && view.socket >= 0 && !!viewSlots()[view.relicSlot];
    tc.dropLabel = view.open && sim.vaultSocket() >= 0 ? (viewStore === 'vault' ? 'Auslagern' : 'Einlagern') : 'Ablegen';
    input.touch.update(tc);
    const lockHint = !testMode && !paused && !pad && !input.usingTouch && !input.pointerLocked && !view.open && !menu.open ? `<kbd>Klick</kbd> Klicken für Mausblick<br>` : '';
    const E = kh('interact');
    if (input.usingTouch || view.open || panel !== 'none' || defeatTimer >= 0) hud.setHint('');
    else if (menu.open) hud.setHint(`<kbd>${KL.pair('menuUp', 'menuDown', pad)}</kbd> Auswahl · ${keyHint('E', KL.pad('confirm'))} Bestätigen · ${kh('cancel')} Schließen`);
    else if (mode === 'foot') {
      let h = '';
      // M9 14.1: an einem Gebäude mit Krampe „E halten Lösen“
      if (clampNear >= 0) h = `<span class="holdkey">${E}<i></i></span> halten: Krampe lösen (${sim.sockets[clampNear].clamps})`;
      else if (ns && ns.state === 'empty') h = `${E} Bauen`;
      else if (ns && ns.state === 'building') h = `${E} Baustelle`;
      else if (ns && ns.state === 'demolishing') h = 'Wird abgerissen';
      else if (ns && ns.type === 'turret') h = `${E} Turm besetzen · <span class="holdkey">${E}<i></i></span> halten: Gebäude`;
      else if (ns && ns.type === 'pylon') h = `${E} Schild an/aus · <span class="holdkey">${E}<i></i></span> halten: Gebäude`;
      // M9 14.1: am Schlot „E Klappe · E halten Menü“
      else if (ns && ns.type === 'vent') h = `${E} Klappe · <span class="holdkey">${E}<i></i></span> halten: Menü`;
      else if (ns) h = `${E} Gebäude`;
      else if (nearHeartNow) h = `${E} Herzstein`;
      else if (nearTraderNow) h = `${E} Handeln`;
      else if (nearGliderNow && sim.glider.held) h = `${E} fliegen · <span class="holdkey">${E}<i></i></span> halten: reparieren · ≈ ${Math.max(1, Math.round((sim.gliderShop().maxHp - sim.glider.hp) * sim.gliderShop().patchCostPerHp))} E`;
      else if (nearGliderNow) h = `${E} Gleiter fliegen`;
      else if (sim.glider.state === 'rebuilding' && sim.glider.held && nearPad()) h = `Nachbau nach der Welle · <span class="holdkey">${E}<i></i></span> halten: Nachbau jetzt · ${Math.round(sim.glider.rebuildLeft * sim.gliderShop().rebuildCost / sim.gliderShop().rebuildTime)} E`;
      else if (sim.glider.state === 'rebuilding' && nearPad()) h = `Gleiter wird nachgebaut · ${Math.ceil(sim.glider.rebuildLeft)} s`;
      else h = `${keyHint(KL.move(), 'L')} Laufen · ${kh('jump')} Springen (halten: Jetpack) · ${kh('sprint')} Sprinten · ${keyHint(`${KL.kb('beltSlot1')}–${KL.kb(BELT_ACTIONS[sim.belt.slotCount - 1])}`, KL.pad('buildView'))} Bauen`;
      hud.setHint(lockHint + h);
    } else if (mode === 'glider') {
      const R = kh('glideHome');
      const thrPad = KL.pad('moveForward') !== '–' ? `${KL.pad('moveForward')}/${KL.pad('moveBack')}` : 'R↕';
      hud.setHint(glider.state === 'launching' ? '' : glider.state === 'autopilot'
        ? `Autopilot · ${keyHint('Maus', 'L')} Lenken bricht ab · ${E} Abspringen`
        : lockHint + `${keyHint('Maus', 'L')} Lenken · <kbd>${KL.pair('moveLeft', 'moveRight', pad)}</kbd> Kurve · ${keyHint(`${KL.kb('moveForward')}/${KL.kb('moveBack')}`, thrPad)} Schub · ${kh('glideBoost')} Boost · ${kh('fire')} MG<br>${R} heim · ${E} abspringen`);
    } else if (activeTurret >= 0 && sim.sockets[activeTurret]?.clamps > 0) {
      // M9 8.2: aus dem bemannten Turm lässt sich keine Krampe lösen – erst aussteigen
      hud.setHint(lockHint + `Krampe auf dem Turm – ${E} Aussteigen und lösen`);
    } else {
      hud.setHint(lockHint + `${keyHint('Maus', 'R')} Zielen · ${kh('fire')} Feuer · ${kh('aim')} Zoom · ${kh('nextTurret')} Nächster Turm · ${E} Aussteigen`);
    }
    hud.setHold(clampHoldT >= 0 ? Math.min(1, clampHoldT / TUNING.enemies.clamp.freeHold) : hold.active ? Math.min(1, hold.t / TUNING.build.menuHoldTime) : gliderHoldT >= 0 ? Math.min(1, gliderHoldT / TUNING.maintenance.holdTime) : -1);

    const t = activeTurretObj;
    const e = sim.energySnapshot();
    const hs = hudCtx;
    hs.mode = mode; hs.fuel = player.state.fuel; hs.heat = t ? t.heatRatio : 0; hs.overheated = t ? t.isOverheated : false;
    hs.turretStarved = mode === 'turret' && sim.turretStarved;
    hs.starveReason = sim.starveReason();
    // Zähler oben rechts: in der laufenden Mission Abschüsse, sonst (?test angehalten) Übungsballon-Treffer wie in M1
    const missionLive = !mission.paused;
    hs.score = missionLive ? sim.mission.stats.kills : targets.score;
    hs.scoreLabel = missionLive ? 'Räuber besiegt:' : 'Treffer';
    hs.attack = sim.mission.phase === 'attack';
    hs.combat = sim.inCombat;
    hs.barrel = barrel; hs.gamepad = pad; hs.touch = input.usingTouch;
    hs.energy.stored = e.stored; hs.energy.capacity = e.capacity; hs.energy.netSmoothed = e.netSmoothed; hs.energy.starved = e.starved; hs.energy.wind = e.wind;
    const ht = hs.time;
    ht.step = timeCtl.step; ht.display = timeCtl.displayFactor; ht.sinceChange = timeCtl.sinceChange; ht.reserve = timeCtl.reserve; ht.reserveMax = timeCtl.reserveMax; ht.denied = timeDenied;
    const vaultView = view.open && viewStore === 'vault';
    hs.belt.slots = vaultView ? sim.vault.slots : sim.belt.slots; hs.belt.selected = view.open ? view.relicSlot : sim.belt.selected;
    hs.belt.stackLimit = vaultView ? sim.vault.stackLimit : sim.belt.stackLimit;
    hs.belt.store = vaultView ? 'vault' : 'belt'; hs.belt.vaultTab = view.open && sim.vaultSocket() >= 0;
    hs.viewOpen = view.open; hs.menuOpen = menu.open; hs.tradeOpen = menu.open && menu.socket === TRADER;
    hud.update(dt, hs);
    hud.setGlider(mode === 'glider' ? gliderHud() : null);
    // M3.1 4.7: Energie-Weiche
    const ph = prioHud;
    ph.visible = panel === 'none' && defeatTimer < 0;
    ph.priority = sim.priority; ph.touch = input.usingTouch; ph.combat = sim.inCombat;
    ph.expanded = timeCtl.step === 'slow' && ph.visible;
    ph.dim = input.usingTouch && (mode === 'turret' || mode === 'glider');
    let anyActive = false;
    for (let i = 0; i < 3; i++) {
      const k = sim.circles[i], c = ph.circles[i];
      c.rank = k.rank;
      c.state = k.demand <= PRI.demandMin ? 'idle' : k.throttled ? 'throttled' : 'full';
      c.warn = k.warn; c.pre = k.pre; c.held = k.held;
      c.pct = Math.round(k.supply * 100);
      // angezeigte Zahl nur aus der gemessenen, geglätteten Prognose (F1); sonst „wird knapp“ (Stufe 1 oder Stufe 2 ohne Zahl, F7)
      c.eta = k.warn && k.shown !== null ? k.shown : -1;
      // Kerbe nur für Kreise mit Verbrauchern (L4: ohne Verbraucher zählt ein Kreis bei den Schwellen nicht)
      ph.notch[k.circle] = k.rank > 1 && k.users ? PRI.floors[k.rank - 1] : 0;
      if (k.active) anyActive = true;
    }
    // stärkster Verbraucher vor der Bilanz, solange ein Kreis gedrosselt ist
    let strongest = -1, sGot = 0;
    for (let i = 0; i < 3; i++) if (sim.circles[i].got > sGot) { sGot = sim.circles[i].got; strongest = i; }
    ph.flow = anyActive && strongest >= 0 ? CIRCLES[strongest] : null;
    ph.sparks = sim.hasRod() ? sim.rodCharges : -1;
    {
      // M7 7.2: in der Gewitterwacht folgt die Ladung auch in der Ruhe dem Vorrang; Wartung füllt die Laterne
      const lan = mission.lanternOpen;
      const pr = sim.inCombat || lan ? sim.priority : 'maintenance';
      ph.sparkLine = ph.sparks >= 0 ? `Ladung → ${pr === 'maintenance' && lan ? 'Laterne' : SPARK_TARGET[pr]}` : '';
    }
    if (sim.chargeBind <= 0) bindAnnounced = false;
    hud.setPriority(ph, dt);
    // M5 9.4: Fahrthebel und Antriebs-Zeile
    const dh = driveHud, tr = voyage.trip;
    dh.visible = ph.visible && voyage.driveUnlocked;
    dh.stage = voyage.drive; dh.touch = ph.touch; dh.dim = ph.dim;
    dh.sailing = !!tr && voyage.driveActive;
    dh.throttled = dh.sailing && tr!.demand > 0 && tr!.supply < 1 - 1e-3;
    // QA F5: Antriebs-Zeile in der Zeitlupe in jeder Hebelstufe (auch Treiben), solange die Insel unterwegs ist
    dh.line = ph.expanded && !!tr && voyage.driveUnlocked ? driveLine(tr) : '';
    hud.setDrive(dh);
    // Rang-1-Vorwarnung: „Speicher leer in 0:08“ (Rang 1 nach Verbrauchern, L4); ohne gemessene Prognose nur „Abwehr wird knapp“ (F1)
    let r1 = sim.circles[0];
    for (const k of sim.circles) if (k.rank === 1) r1 = k;
    hud.setPrioEta(r1.warn && !ph.expanded ? (r1.shown !== null ? `Speicher leer in ${mss(r1.shown)}` : `${CIRCLE_NAMES[r1.circle]} wird knapp`) : '');
    hud.setHeartWrench(heartReminderOn());
    hud.setHeartHammer(benchHammerOn());
    if (view.open) {
      const info = viewInfoHtml();
      hud.setViewInfo(info.html, view.denyTimer > 0, info.amber);
      hud.setViewCursor(view.cursor.x, view.cursor.y, view.cursorVisible && !input.usingTouch);
    }
    if (menu.open || menu.anim > 0) {
      if (menu.socket === WORKBENCH) {
        hud.setMenu(workbenchHeader(sim.progress), menuRowsCache, menu.hovered, menu.glutArmed, menu.shakeRow, menu.anim, input.usingTouch);
      } else if (menu.socket === TRADER) {
        hud.setMenu({ title: traderIsStation() ? TUNING.travel.trader.station.name : 'Krämerfloß', variant: '', socket: -2, hp: 0, maxHp: 0, rate: traderGiving ? 'Welches Relikt gibst du?' : '', progress: null, paused: false, pylon: '', sub: `Speicher ${Math.floor(sim.storedNet)} E` }, menuRowsCache, menu.hovered, menu.glutArmed, menu.shakeRow, menu.anim, input.usingTouch);
      } else if (menu.socket === HEART_MENU) {
        const wave = sim.mission.phase === 'won' || sim.mission.side ? mission.wavesTotal : Math.min(mission.wavesTotal, sim.mission.wavesDone + 1);
        hud.setMenu(heartMenuHeader(sim.heartHp, wave, mission.wavesTotal, sim.storm.region === 'storm'), menuRowsCache, menu.hovered, menu.glutArmed, menu.shakeRow, menu.anim, input.usingTouch);
      } else {
        const s = sim.sockets[menu.socket];
        if (s && s.type) hud.setMenu(menuHeader(s, sim.wind, s.type === 'vault' ? { used: sim.vault.slots.filter((x) => !!x).length, slots: sim.vault.slotCount, stack: sim.vault.stackLimit } : undefined), menuRowsCache, menu.hovered, menu.glutArmed, menu.shakeRow, menu.anim, input.usingTouch);
      }
    }
    // Herz-Medaillon, Wellen-Zeile, Marker, Tafel (M3 8.1)
    const H = TUNING.heart;
    const hr = Math.max(0, sim.heartHp / H.hp);
    if (hr > 0.5) heartCol.set(H.colorMid).lerp(heartColFull, (hr - 0.5) / 0.5);
    else heartCol.set(H.colorLow).lerp(heartColMid, hr / 0.5);
    hud.setHeart(hr, heartPercent(sim.heartHp), '#' + heartCol.getHexString(), heartFlash > 0, hr < H.lowWarn);
    hud.setWave(...waveLine());
    {
      // M7 8.3: Bedrohungs-Leiste, solange der Sturmträger kämpft
      const K = mission.carrier;
      if (K.alive && panel === 'none') {
        // wiederverwendetes Objekt – keine Allokation je Bild
        const T = threatHud;
        T.podL = K.down.podL ? 0 : K.hp.podL / K.max.podL; T.core = K.hp.core / K.max.core; T.podR = K.down.podR ? 0 : K.hp.podR / K.max.podR;
        T.shell = K.podsUp > 0; T.hatch = K.hatchIsOpen; T.phase3 = K.phase === 3;
        hud.setThreat(T);
      } else if (mission.forge.alive && panel === 'none') {
        // M9 10.3: Glutesse – vier Bälge, Herd, Atem-Bogen
        const F = mission.forge, T = forgeHud;
        T.bN = F.down.bN ? 0 : F.hp.bN / F.max.bN; T.bE = F.down.bE ? 0 : F.hp.bE / F.max.bE; T.bS = F.down.bS ? 0 : F.hp.bS / F.max.bS; T.bW = F.down.bW ? 0 : F.hp.bW / F.max.bW;
        T.core = F.hp.core / F.max.core; T.open = F.phase === 2 && F.breath === 'breathe'; T.warn = F.phase === 2 && F.breath === 'warn';
        T.fill = F.phase === 2 ? F.breathFill : 0; T.phase3 = F.phase === 3;
        hud.setForgeThreat(T);
      } else hud.setThreat(null);
    }
    updateMarkers(dt);
    hud.setPanel(panel === 'none' ? null : {
      title: panel === 'epilog' ? TUNING.campaign.title : panel === 'epilog2' ? TUNING.campaign.chapter2.title : panel === 'victory' ? (TUNING.missions[mission.id as MissionId]?.victoryTitle ?? 'Die Insel hält stand') : 'Der Herzstein ist zerbrochen',
      stats: panel === 'epilog' ? epilogRows().map((r, i) => {
        const L = TUNING.campaign.lines.length, glow = sim.campaign.chapter2.unlocked;
        const cls = i < L ? (glow && i === L - 1 ? 'ep-line ep-glow' : 'ep-line') : glow && i === L ? 'ep-new' : 'ep-stat';
        return `<span class="${cls}">${r}</span>`;
      }).join('') : panel === 'epilog2' ? epilog2Rows().map((r, i) => `<span class="${i < TUNING.campaign.chapter2.lines.length ? 'ep-line' : 'ep-stat'}">${r}</span>`).join('') : panelStats(),
      cls: panel === 'epilog' || panel === 'epilog2' ? 'epilog' : '',
      buttons: panelButtons(), selected: panelSel, armed: panelArmed,
      keys: `${keyHint('↑/↓', `${KL.pad('menuUp')}/${KL.pad('menuDown')}`)} Auswahl · ${keyHint('Enter', KL.pad('confirm'))} Bestätigen`,
    });

    // Beschriftungen über Sockeln/Gebäuden
    const B = TUNING.build;
    for (const s of sim.sockets) {
      const l = labels[s.id];
      baseView.anchor(s.id, anchor);
      const d = Math.hypot(anchor.x - player.position.x, anchor.z - player.position.z);
      l.mark = view.open ? marks[s.id] : null;
      l.selected = view.open && view.socket === s.id;
      l.touched = view.open && view.touched === s.id;
      l.occupiedType = s.type;
      l.progress = s.state === 'building' && (view.open || d <= B.progressRange) ? s.progress : -1;
      l.paused = s.state === 'building' && s.stalled;
      const maxHp = s.type ? buildingStats(s.type, s.variant!).hp : 1;
      l.hp = s.state === 'ready' && (s.hp < maxHp - 1e-6 || s.repairing || d <= B.hpBarRange || hpShow[s.id] > 0) && !view.open ? s.hp / maxHp : -1;
      l.autoOff = s.state === 'ready' && (s.type === 'turret' || s.type === 'hailTower') && !s.auto && !view.open;
      l.repairing = s.repairing && !s.held;
      // Ruhebetrieb (spin 0) ist kein Stromausfall – „kein Strom“ nur für eine hochgefahrene Kuppel ohne Versorgung
      l.noPower = s.state === 'ready' && s.type === 'pylon' && s.on && s.spin > 0 && !s.powered;
      const vis = l.mark !== null || l.progress >= 0 || l.hp >= 0 || l.noPower || l.autoOff;
      if (view.open) anchor.set(socketTops[s.id].x, socketTops[s.id].y + 0.2, socketTops[s.id].z);
      tmpV.copy(anchor).project(camera);
      l.visible = vis && tmpV.z < 1 && mode === 'foot';
      l.x = (tmpV.x + 1) / 2 * innerWidth;
      l.y = (1 - tmpV.y) / 2 * innerHeight;
    }
    hud.setWorldLabels(labels);
    timeDenied = false;
  };

  // ---------- M6 Stufe 1: Einstellungen anwenden, Grafikstufen, FPS-Anzeige ----------
  const fpsEl = document.getElementById('fps')!;
  let fpsLabelT = 0;
  /** Debug: simulierte Bildrate für die Auto-Anpassung (null = gemessen) */
  let simFps: number | null = null;
  /** Auto-Anpassung der Auflösung; im Testmodus aus (Bildrate unter SwiftShader), per Debug schaltbar */
  let adaptEnabled = !testMode;
  const autoScaler = new AutoScaler();
  autoScaler.reset(SG.scale / 100);
  const effScale = () => (settings.s.graphics.quality === 'auto' ? autoScaler.scale : settings.s.graphics.scale / 100);
  const pixelRatio = () => Math.min(devicePixelRatio, effScale() * (touchDevice ? TUNING.render.maxPixelRatioTouch : TUNING.render.maxPixelRatio));
  const applyPixelRatio = () => { const pr = pixelRatio(); if (Math.abs(pr - renderer.getPixelRatio()) > 1e-6) renderer.setPixelRatio(pr); };
  /** Grafik anwenden; full = auch die Schattenkarte (nur bei geschlossenem Menü, 9.3) */
  const applyGraphics = (full: boolean) => {
    applyPixelRatio();
    const sh = settings.s.graphics.shadow;
    if (full && sh !== shadowApplied) {
      // Review R16: WebGPURenderer (auch mit WebGL2-Backend) setzt die Schattenkarte vor jedem Schattenbild auf mapSize
      // (ShadowNode.renderShadow → shadowMap.setSize); dabei wird die alte Textur freigegeben. Kein dispose() hier – die Karte gehört
      // dem ShadowNode. Wirksame Größe: Debug state().graphics.shadowMapTex.
      if (sh > 0) sky.sun.shadow.mapSize.set(sh, sh);
      sky.sun.castShadow = sh > 0;
      shadowApplied = sh;
    }
  };
  const updateGraphics = (dt: number) => {
    const g = settings.s.graphics;
    if (g.quality === 'auto' && adaptEnabled && !paused) {
      const combat = sim.mission.phase === 'warning' || sim.mission.phase === 'attack';
      if (autoScaler.update(dt, simFps ?? 1 / avgDt, g.scale / 100, g.fpsCap, combat)) applyPixelRatio();
    }
    if (settings.s.comfort.showFps) {
      fpsLabelT -= dt;
      if (fpsLabelT <= 0) { fpsLabelT = TUNING.graphics.fpsLabelInterval; fpsEl.textContent = `${Math.round(1 / avgDt)} FPS`; }
    }
  };
  const applySettings = (path: string) => {
    const s = settings.s, all = path === '*';
    if (all || path.startsWith('audio.')) { sfx.setVolumes(s.audio.master, s.audio.fx, s.audio.music, s.audio.ambience); sfx.bgAudio = s.audio.bgAudio; }
    if (all || path === 'controls.gliderInvert') glider.invertPitch = s.controls.gliderInvert;
    if (all || path === 'controls.autoLevel') glider.autoLevel = s.controls.autoLevel;
    const lo = input.lookOpts;
    lo.invertMouse = s.camera.invertMouse; lo.invertTouch = s.camera.invertTouch; lo.invertPad = s.controls.invertPad;
    // M6 Stufe 2: Belegungen, Gamepad-Feinschliff, Touch-Layout, Vibration
    if (all || path === 'controls.bindings') input.applyBindings(s.controls);
    const po = input.padOpts;
    po.deadInner = s.controls.padDeadInner / 100; po.curveExp = TUNING.pad.curves[s.controls.padCurve]; po.swapSticks = s.controls.swapSticks;
    if (all || path.startsWith('touch.')) input.touch.configure(s.touch.scale / 100, s.touch.opacity / 100, s.touch.leftHanded, s.touch.stickZone / 100);
    haptics.touchMode = s.touch.vibrate; haptics.padScale = s.controls.padVibrate / 100;
    rig.fovFoot = s.camera.fovFoot;
    const rm = s.comfort.reduceMotion, R = TUNING.feedback.reduceMotion;
    shakeLimiter.scale = rm ? 0 : s.comfort.shake / 100;
    rig.kickMul = rm ? R.kickMul : 1; rig.rollMul = rm ? R.camRoll : 1; rig.boostFovMul = rm ? R.boostFov : 1;
    streaks.opacityMul = rm ? R.windLinesMul : 1;
    const fm = s.comfort.dimFlashes ? TUNING.feedback.dimFlash : 1;
    heartView.flashMax = fm; baseView.flashMax = fm; combatView.flashMax = fm;
    // M6 12.3 (Stufe 4): Effektdichte wirkt sofort auf Partikel-Budget, Partikel je Ausbruch und Windlinien
    combatView.fx = s.graphics.fx; streaks.density = s.graphics.fx; stormView.fx = s.graphics.fx;
    dimFlashes = s.comfort.dimFlashes; reduceMotion = rm;
    document.body.classList.toggle('reduce-motion', rm);
    fpsEl.classList.toggle('on', s.comfort.showFps);
    if (s.comfort.showFps && !all && path === 'comfort.showFps') fpsLabelT = 0;
    if (all || path.startsWith('graphics.')) {
      if (all || path === 'graphics.quality' || path === 'graphics.scale') autoScaler.reset(s.graphics.scale / 100);
      applyGraphics(!settingsMenu.isOpen);
    }
    if (settingsMenu.isOpen) settingsMenu.refresh();
  };
  settings.onChange = applySettings;
  applySettings('*');
  function onSettingsClosed(resumeGame: boolean) {
    applyGraphics(true);
    settings.flush();
    if (resumeGame) { resume(); return; }
    pauseSel = 1; pauseNav = input.usingGamepad || !input.usingTouch; showPauseFocus();
  }
  function resetHints() {
    if (!rawStore) return;
    try {
      const keys: string[] = [];
      for (let i = 0; i < rawStore.length; i++) { const k = rawStore.key(i); if (k && k.startsWith(TUNING.settings.hintPrefix)) keys.push(k); }
      for (const k of keys) rawStore.removeItem(k);
    } catch { /* ohne Speicher */ }
    hud.toast(TEXT.settings.hintsResetDone);
  }

  /** Schalter „Diagnose“ (Einstellungen › Info): Modul erst jetzt nachladen */
  function toggleDiag() {
    diagAsk = false;
    if (diag) { diag.stop(); return; }
    void loadDiag(diagOpts).then((rt) => { bindDiag(rt); rt.start(); });
  }

  // Runde 14: Texturen/Wolken-Atlas backten parallel zum Weltbau – vor dem ersten Bild müssen sie da sein
  if (art) { await art.artBakeDone(); mark('texturen'); }
  // Runde 14: Wolken, Gras und Trümmer erst nach dem ersten Bild zeigen (je Bild eine Gruppe, weich) – ?reveal=0 schaltet ab
  const reveal = art && params.get('reveal') !== '0' ? art.createReveal(scene) : null;
  renderer.setAnimationLoop(frame);

  /**
   * Bildgröße an das Fenster anpassen. Playtest (Android, Hoch → Quer mit Vollbild/Ausrichtungssperre): das letzte resize-Ereignis
   * kam teils noch mit der alten Fenstergröße – die Leinwand blieb hochkant (3D nur links, rechts Hintergrund). Darum prüft jedes
   * Bild die Größe nach; dazu resize, orientationchange, fullscreenchange und visualViewport als schnelle Auslöser.
   */
  function syncViewport(): boolean {
    const w = innerWidth, h = innerHeight;
    if (w <= 0 || h <= 0) return false;
    if (w === sizedW && h === sizedH) return false;
    sizedW = w; sizedH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (view.open) { computeViewPoints(); refreshMarks(true); }
    return true;
  }
  for (const ev of ['resize', 'orientationchange'] as const) addEventListener(ev, () => { syncViewport(); });
  document.addEventListener('fullscreenchange', () => { syncViewport(); });
  window.visualViewport?.addEventListener('resize', () => { syncViewport(); });

  // ---------- Debug-API für QA (Playwright) ----------
  const sockState = () => sim.sockets.map((s) => {
    const b = baseView.socketBottom(s.id);
    return { id: s.id, x: s.x, y: baseView.socketTop(s.id), z: s.z, bottom: b.y, state: s.state, type: s.type, variant: s.variant, progress: s.progress, hp: s.hp, on: s.on, powered: s.powered, repairing: s.repairing, waiting: s.waiting, stalled: s.stalled, repairAuto: s.repairAuto, held: s.held, supply: s.supply, spin: s.spin,
      label: { noPower: labels[s.id].noPower, paused: labels[s.id].paused } };
  });
  const firstTurret = () => (activeTurret >= 0 && isReadyTurret(activeTurret) ? activeTurret : readyTurrets()[0] ?? -1);
  const worldMs = performance.now() - artT0;
  mark('welt');
  // M8 Runde 10: Rückfall – Standard-Stil „Neu“ startete zu langsam → künftig „Einfach“ (wirkt beim nächsten Start), einmal Hinweis
  if (art && artPick.source === 'default' && worldMs > TUNING.art.fallbackMs && !settings.s.graphics.styleFallback) {
    settings.set('graphics.styleFallback', true);
    settings.flush();
    hud.toast(TEXT.settings.styleFallbackToast);
  }
  /** Grafikstil wechseln: Einstellungen und Spielstand sichern, Adress-Vorrang (?art=…) entfernen, neu laden */
  function reloadForStyle() {
    settings.flush();
    doSave();
    const u = new URL(location.href);
    u.searchParams.delete('art');
    location.replace(u.toString());
  }
  diagBoot = { backend: backendName, rapierMs, bakeMs: art ? art.artInfo().bakeMs : null, worldMs };
  (diagRt as DiagRuntime | null)?.boot(diagBoot); // per bindDiag asynchron gesetzt
  if (diagAsk) { openSettings('info'); settingsMenu.focusId('diag'); }
  // Runde 24e: Debug – hochgeladene Texturen mitschreiben (für texMem; nur Buchführung, keine Wirkung auf das Bild)
  const texTracked = new Set<THREE.Texture>();
  {
    const inf = renderer.info as unknown as { createTexture: (t: THREE.Texture) => void; destroyTexture: (t: THREE.Texture) => void };
    const c0 = inf.createTexture.bind(inf), d0 = inf.destroyTexture.bind(inf);
    inf.createTexture = (t) => { texTracked.add(t); c0(t); };
    inf.destroyTexture = (t) => { texTracked.delete(t); d0(t); };
  }
  (window as unknown as { __driftholm: unknown }).__driftholm = {
    backend: backendName,
    state: () => {
      const p = player.position;
      const ti = mode === 'turret' ? activeTurret : firstTurret();
      const t = ti >= 0 ? baseView.turret(ti) : null;
      const e = sim.energySnapshot();
      const near = nearestSocket(true);
      const tr = voyage.trip;
      const an = anchors.anchors.get(tr ? tr.to : voyage.node);
      const est = skyMap.selected && !tr ? voyage.estimateTo(skyMap.selected, sim.storedNet, Math.max(0, sim.income - sim.drain)) : null;
      const info = skyMap.isOpen ? mapInfo(skyMap.selected) : null;
      const rc = skyMap.isOpen ? skyMap.rects() : null;
      return {
        mode, fps: Math.round(1 / avgDt), time: gameTime, paused,
        // M6 17 (Stufe 1)
        settings: JSON.parse(JSON.stringify(settings.s)),
        // M6 17 (Stufe 2): wirksame Belegung, Glyphen-Familie, Gamepad-Optionen, Touch-Layout
        controls: {
          keys: JSON.parse(JSON.stringify(input.keys)), family: KL.family, padId: input.padIdOverride ?? input.padId, padSeen: input.padSeen,
          keyboardSeen: input.keyboardSeen, padDown: input.padButtons(), padActive: input.padActive, pad: { ...input.padOpts }, move: { ...input.move }, look: { ...input.look }, glide: { ...input.glide },
          hint: hud.hintText, timeHint: hud.timeHintHtml, moveLabel: KL.move(), jumpLabel: KL.any('jump', input.usingGamepad, false), touch: { ...input.touch.opts, previewing: input.touch.previewing, tight: input.touch.root.classList.contains('tight') },
        },
        haptics: { vibrateLog: haptics.log('vibrate'), rumbleLog: haptics.log('rumble'), vibrateCount: haptics.vibrateCount, rumbleCount: haptics.rumbleCount, canVibrate, touchMode: haptics.touchMode, padScale: haptics.padScale },
        settingsMenu: { open: settingsMenu.isOpen, tab: settingsMenu.tab, focus: settingsMenu.focus, ask: settingsMenu.ask, pauseSel, pauseNav },
        graphics: { quality: settings.s.graphics.quality, preset: resolvePreset(settings.s.graphics.quality, settingsEnv), scale: effScale(), shadow: shadowApplied, shadowSetting: settings.s.graphics.shadow, castShadow: sky.sun.castShadow, shadowMapSize: sky.sun.shadow.mapSize.x, shadowMapTex: (sky.sun.shadow.map as { width?: number } | null)?.width ?? null, fx: settings.s.graphics.fx, fpsCap: settings.s.graphics.fpsCap, adapted: autoScaler.adapted, adaptEnabled, pixelRatio: renderer.getPixelRatio() },
        feedback: { shakeSum: shakeLimiter.sum(realClock), shake: rig.shakeLevel, shakeScale: shakeLimiter.scale, kickMul: rig.kickMul, rollMul: rig.rollMul, boostFovMul: rig.boostFovMul, heartFlash: heartView.flashLevel, domeFlash: baseView.domeFlashLevel, flashMax: heartView.flashMax, fpsVisible: fpsEl.classList.contains('on'), fpsText: fpsEl.textContent, fov: camera.fov },
        // M5 14
        voyage: {
          seed: voyage.seed, node: voyage.node, visited: [...voyage.visited], legsDone: [...voyage.legsDone], plan: voyage.plan, drive: voyage.drive, driveUnlocked: voyage.driveUnlocked,
          trip: tr ? { leg: tr.leg, dir: tr.dir, from: tr.from, to: tr.to, dist: tr.dist, length: tr.length, speed: tr.speed, supply: tr.supply, demand: tr.demand, status: tr.status, drawn: tr.drawn, event: tr.event, passage: tr.passage, gate: tr.gate } : null,
          driveActive: voyage.driveActive, driveVisible: hud.driveVisible,
          anchor: an ? { node: an.id, x: an.pos.x, z: an.pos.z, colliders: an.collidersOn, present: an.present } : null,
        },
        wreck: wreck.active ? {
          parts: wreck.parts.map((q, i) => ({ id: q.id, kind: q.kind, x: wreck.pos[i].x, y: wreck.pos[i].y, z: wreck.pos[i].z, key: q.key, taken: wreck.taken.includes(q.id), hooked: wreck.hooked.includes(q.id), returning: wreck.returning(i), homeX: wreck.home[i].x, homeY: wreck.home[i].y, homeZ: wreck.home[i].z })),
          gap: eventView.wreck ? edgeGap(eventView.wreckPos.x, eventView.wreckPos.z, island.edge, eventView.wreck.edge) : -1,
          x: eventView.wreckPos.x, y: eventView.wreckPos.y, z: eventView.wreckPos.z, visitorOff: visitor.off, outside: wreck.outside(), confirm: heartConfirm,
        } : null,
        station: stationVisit() ? { near: nearTraderNow, open: menu.open && menu.socket === TRADER, sold: stationEv.sold, bought: stationEv.bought, offer: traderOffer(stationEv.seed, 'ember'), rows: menu.open && menu.socket === TRADER ? traderRowsCache.map((r) => ({ kind: r.kind, key: r.key ?? null, label: r.label, enabled: r.enabled, reason: r.reason, sub: r.sub })) : [], plank: { x: eventView.plankEnd.x, y: eventView.plankEnd.y, z: eventView.plankEnd.z }, raft: { x: eventView.raftPos.x, y: eventView.raftPos.y, z: eventView.raftPos.z, visible: eventView.raft.visible } } : null,
        trader: tripEvent()?.kind === 'trader' ? {
          open: menu.open && menu.socket === TRADER, near: nearTraderNow, giving: traderGiving,
          rows: menu.open && menu.socket === TRADER ? traderRowsCache.map((r) => ({ kind: r.kind, key: r.key ?? null, label: r.label, enabled: r.enabled, reason: r.reason })) : [],
          sold: tripEvent()!.sold, bought: tripEvent()!.bought, part: tripEvent()!.part, offer: traderOffer(tripEvent()!.seed, voyageRegion(voyage)),
          gap: eventView.raftGap, plank: { x: eventView.plankEnd.x, y: eventView.plankEnd.y, z: eventView.plankEnd.z }, raft: { x: eventView.raftPos.x, y: eventView.raftPos.y, z: eventView.raftPos.z, visible: eventView.raft.visible },
        } : null,
        map: {
          open: skyMap.isOpen, selected: skyMap.selected, reachable: voyage.reachable(), sheet: skyMap.sheet,
          sheets: TUNING.travel.sheets.map((q) => ({ id: q.id, open: sheetUnlocked(q.id, sim.missionsWon) })),
          teaser: skyMap.teaserShown, pulse: skyMap.pulsing,
          nodes: rc ? Object.entries(rc.nodes).map(([id, r]) => ({ id, ...r })) : [],
          confirm: rc && info ? { ...rc.go, enabled: info.canGo, reason: info.blocked, label: info.button } : null,
          estimate: est ? { length: est.length, time: est.time, cost: est.cost, coverage: est.coverage } : null,
          info,
        },
        ember: (() => {
          const em = sim.ember, gl = glider.airborne ? em.frac(glider.x, glider.y - heartBase, glider.z) : 0;
          return {
            level: em.level, region: em.region, forced: em.forced, wind: sim.wind, mul: em.mul,
            columns: em.columns.slice(0, em.count).map((c) => ({ id: c.id, kind: c.kind, x: c.x, z: c.z, core: c.core, outer: c.outer, bottom: c.bottom + heartBase, top: c.top + heartBase, on: c.on, pulse: c.pulse, next: c.next, pt: c.pt, mul: c.pmul, str: c.str })),
            pulses: em.pulses, bombKicks: combat.bombKicks,
            glider: { lift: glider.liftV, target: glider.liftTarget, inColumn: gl > 0, frac: gl },
            figure: { lift: player.state.lift, frac: player.liftFrac },
            bell: { active: em.bells.some((b) => b.on), radius: em.bells.reduce((m, b) => (b.on ? Math.max(m, b.r) : m), 0), bells: em.bells.filter((b) => b.on).map((b) => ({ ...b })) },
            view: { ...emberView.shown, beam: emberView.beam.visible, bundle: emberView.bundle.visible, clouds: sky.cloudCount, chalk: combatView.chalkShown },
            updraft: updraft.active ? { keys: updraft.part!.keys, x: updraft.pos.x, y: updraft.pos.y + heartBase, z: updraft.pos.z, col: { ...updraft.col }, open: updraft.open, hooked: updraft.hooked.length > 0, gone: updraft.gone.length > 0, taken: updraft.taken.length > 0 } : null,
            chapter: { open: chapterT >= 0, left: chapterT, shown: hud.chapterOpen },
            campaign: { ...sim.campaign.chapter2, stats: { ...sim.campaign.chapter2.stats } },
          };
        })(),
        storm: {
          level: sim.storm.level, region: sim.storm.region, forced: sim.storm.forced,
          gust: { phase: sim.storm.phase, t: sim.storm.t, dir: sim.storm.dir, ux: sim.storm.ux, uz: sim.storm.uz, accel: sim.storm.gliderAccel, air: sim.storm.airAccel, env: sim.storm.env, next: sim.storm.phase === 'idle' ? sim.storm.next : 0, level: sim.storm.gustLevel, count: sim.storm.gusts },
          fog: { near: sky.fogState.near, far: sky.fogState.far, sun: sky.fogState.sun },
          rain: streaks.rainShown, wall: streaks.wallShown, wind: sim.wind, millMul: sim.storm.millMul,
          enemyRim: (() => {
            // Glanz wirkt (level) und färbt nur die Gegner-Rümpfe (andere Netze mit demselben Material zählen)
            const r = combatView.stormRimInfo();
            let others = 0;
            const otherNames: string[] = [];
            scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === r.material && !r.hulls.includes(o)) { others++; otherNames.push(o.name || o.parent?.name || '?'); } });
            return { level: r.level, others, otherNames, art: !!art };
          })(),
          pennant: { phase: hudCtx.gust!.phase, screenDeg: hudCtx.gust!.screenDeg },
          glider: { driftX: glider.driftX, driftZ: glider.driftZ, gustAx: glider.gustAx, gustAz: glider.gustAz },
          player: { gust: player.state.gustAccel },
          // M7 Stufe 2: Blitze (Zeitplan, Ziel, Zähler), Aufhellungen (Begrenzer), Darstellung
          strike: {
            live: sim.storm.strikeLive, phase: sim.storm.strikePhase, t: sim.storm.strikeT, next: sim.storm.strikeNext, warns: sim.storm.strikeWarns, count: sim.storm.strikes,
            target: { ...sim.storm.target }, last: { ...sim.storm.last }, damageMul: sim.storm.damageMul, stats: { ...combat.strikeStats }, log: strikeLog.map((q) => ({ ...q })),
            marks: stormView.marksShown, bolts: stormView.boltsShown,
          },
          flashes: { shown: flashLimiter.shown, dropped: flashLimiter.dropped, times: flashLimiter.times(), sheets: flashState.sheets, strikes: flashState.strikes, level: sky.flash, dim: dimFlashes },
          gloom: sky.gloom,
        },
        rods: {
          list: sim.sockets.filter((q) => q.state === 'ready' && q.type === 'lightningRod').map((q) => ({ socket: q.id, variant: q.variant, charges: q.charges, max: rodMaxCharges(q.variant!), radius: rodRadius(q.variant!), x: q.x, z: q.z, view: baseView.rodView(q.id) })),
          total: sim.rodCharges, sparkDome: sim.sparkDome, hold: sim.rodHold, bind: sim.chargeBind, hud: hud.sparkText,
        },
        cargo: cargo.active ? {
          parts: cargo.parts.map((q, i) => ({ id: q.id, key: q.key, x: cargo.pos[i].x, y: cargo.pos[i].y, z: cargo.pos[i].z, s: q.s, lat: q.lat, taken: cargo.taken.includes(q.id), hooked: cargo.hooked.includes(q.id), gone: cargo.gone.includes(q.id), returning: cargo.returning(i) })),
          drifting: cargo.drifting(), shift: { x: cargo.shiftX, z: cargo.shiftZ },
        } : null,
        player: { x: p.x, y: p.y, z: p.z, vx: player.state.vx, vy: player.state.vy, vz: player.state.vz, grounded: player.state.grounded, fuel: player.state.fuel, jetpack: player.state.jetpackActive, dead: player.dead, facing: player.facingYaw },
        turret: t
          ? { index: ti, yaw: t.state.yaw, pitch: t.state.pitch, aimYaw: t.state.aimYaw, aimPitch: t.state.aimPitch, heat: t.state.heat, overheated: t.state.overheated, starved: mode === 'turret' && sim.turretStarved }
          : { index: -1, yaw: 0, pitch: 0, aimYaw: 0, aimPitch: 0, heat: 0, overheated: false, starved: false },
        camera: {
          fov: camera.fov, transitioning: rig.transitioning, crownsOccluding: crownFade.occluding, crownsFaded: crownFade.faded, progress: rig.progress, yaw: rig.yaw, pitch: rig.pitch,
          position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          quaternion: { x: camera.quaternion.x, y: camera.quaternion.y, z: camera.quaternion.z, w: camera.quaternion.w },
        },
        score: targets.score, shots: combat.shotCount, shotsFired,
        nearTurret: near >= 0 && isReadyTurret(near) ? near : -1,
        nearSocket: near,
        // M9 18: Steigschlote (Klappe, Stellung, Erzeugung jetzt)
        vents: sim.sockets.filter((q) => q.state === 'ready' && q.type === 'vent').map((q) => ({ socket: q.id, variant: q.variant, open: q.open, flap: q.flap, output: sim.ventOutput(q), x: q.x, z: q.z })),
        energy: {
          stored: e.stored, capacity: e.capacity, income: e.income, drain: e.drain, net: e.net, netSmoothed: e.netSmoothed, wind: e.wind, starved: e.starved,
          // M3.1 10
          priority: sim.priority, free: sim.freeStored, autoMaintenance: sim.autoMaintenance, calmRules: sim.calmRules,
          circles: Object.fromEntries(sim.circles.map((k) => [k.circle, {
            rank: k.rank, floor: k.floor, demand: k.demand, got: k.got, supply: k.supply, throttled: k.throttled, active: k.active, warn: k.warn, eta: k.eta, pre: k.pre, etaPre: k.etaPre, credit: k.credit, held: k.held,
            users: k.users, shown: k.shown, etaMeasured: k.etaMeasured, rearm: k.rearm,
          }])),
          pylons: sim.sockets.filter((q) => q.state === 'ready' && q.type === 'pylon').map((q) => ({ socket: q.id, on: q.on, supply: q.supply, spin: q.spin, absorbEff: sim.absorbEff(q) })),
          shieldBoost: sim.boost, boostEff: sim.boostEff, boostStamina: sim.boostStamina, boostStrain: sim.boostStrain,
        },
        belt: (() => {
          const b = sim.belt.snapshot() as unknown as Record<string, unknown>;
          return { ...b, slotCount: sim.belt.slotCount, stackLimit: sim.belt.stackLimit, locked: TUNING.belt.slotsMax - sim.belt.slotCount, layout: { ...hud.beltLayout }, view: { ...hud.beltView }, rects: hud.beltRects(sim.belt.slotCount) };
        })(),
        // ----- M4 13 -----
        progress: { learned: { ...sim.progress.learned }, done: { ...sim.progress.done }, job: sim.progress.job ? { ...sim.progress.job } : null, found: [...sim.progress.found], ready: sim.progress.ready },
        vault: { socket: sim.vaultSocket(), slots: sim.vault.slots.map((x) => (x ? { key: x.key, n: x.n } : null)), open: view.open && viewStore === 'vault', flights: sim.vault.flights.length, stackLimit: sim.vault.stackLimit },
        workbench: {
          open: menu.open && menu.socket === WORKBENCH,
          rows: menu.open && menu.socket === WORKBENCH ? menuRowsCache.map((r) => {
            // QA F7b: Stufe der Zeile wie in workbenchRows (läuft ein Auftrag desselben Kniffs, ist es die Stufe danach)
            const j = sim.progress.job;
            const lvl = r.kniff ? sim.progress.done[r.kniff] + 1 + (r.id === 'kniff' && j && j.id === r.kniff ? 1 : 0) : 0;
            return { id: r.kniff ?? r.id, row: r.id, level: lvl, cost: r.kniff && r.id === 'kniff' ? kniffCost(r.kniff, lvl) : 0, time: r.kniff && r.id === 'kniff' ? kniffTime(r.kniff, lvl) : 0, disabled: !r.enabled, reason: r.reason, label: r.label };
          }) : [],
          hovered: menu.hovered, hammer: benchHammerOn(),
        },
        inventory: sim.belt.totals(),
        buildView: {
          open: view.open, transition: view.transition, closing: view.closing, relicSlot: view.relicSlot, socket: view.socket,
          marks: view.open ? [...marks] : [], autoSlowed: view.autoSlowed, touched: view.touched, canConfirm: view.canConfirm,
          points: points.map((q) => ({ x: q.x, y: q.y })), cursor: { ...view.cursor }, cursorVisible: view.cursorVisible,
          focus: { ...viewFocus }, height: viewHeight, yaw: viewYaw, camera: { ...viewCam },
        },
        buildingMenu: {
          open: menu.open, socket: menu.open ? menu.socket : -1, rows: menu.open ? menuRowsCache.map((r) => r.id) : [],
          enabled: menu.open ? menuRowsCache.map((r) => r.enabled) : [],
          hovered: menu.hovered, openedByHold: menu.openedByHold, glutArmed: menu.glutArmed,
        },
        timeScale: {
          step: timeCtl.step, target: timeCtl.target, current: timeCtl.current, actual: timeCtl.actual, display: timeCtl.displayFactor, limited: timeCtl.limited, steps: lastSteps,
          reserve: { value: timeCtl.reserve, max: sim.reserveMax, regen: sim.reserveRegen }, reserveMax: timeCtl.reserveMax, regenPerSec: timeCtl.regenPerSec,
          enemiesActive: enemiesActive(), denied: timeCtl.denied,
        },
        mission: {
          phase: sim.mission.phase, wave: mission.wave, wavesTotal: mission.wavesTotal, wavesDone: sim.mission.wavesDone,
          timer: sim.mission.timer, enemiesLeft: mission.enemiesLeft, spawnedPending: mission.pending.length,
          kills: sim.mission.stats.kills, escaped: sim.mission.stats.escaped, lost: sim.mission.stats.lost, time: sim.mission.stats.time,
          paused: mission.paused, checkpoint: !!sim.checkpoint, attackTime: mission.attackTime,
          id: mission.id, name: mission.name, missionStart: !!sim.missionStart, missionsWon: [...sim.missionsWon],
          side: sim.mission.side ? { ...sim.mission.side } : null,
          passage: sim.mission.passage ? { ...sim.mission.passage, skipped: [...sim.mission.passage.skipped] } : null,
          lantern: mission.lantern ? { ...mission.lantern, need: TUNING.missions.m4.lanternNeed, open: mission.lanternOpen, energyHint: mission.energyHint, forecast: finalEnergyForecast(sim) } : null,
          // M9 7.3: Glutkerne (gespeichert + Laufzeit je Kern)
          cores: mission.coreData ? {
            got: [...mission.coreData.got], regrow: { ...mission.coreData.regrow }, finalDue: mission.coreData.finalDue, final: mission.coreData.final, need: TUNING.missions.m7.need,
            list: mission.cores.list.map((q) => ({ id: q.id, st: q.st, x: q.x, y: q.y, z: q.z, by: q.by, t: q.t })), stats: { ...mission.cores.stats },
          } : null,
          // M9 9.2: Siegel (gespeichert) und Wächter je Ring
          seals: mission.sealData ? { ...mission.sealData, closed: sealsClosed(mission.sealData), guards: SEAL_IDS.map((_, i) => combat.guardsAt(i)), inRing: SEAL_IDS.map((_, i) => mission.guardInRing(i)) } : null,
        },
        // M9 7.2: Aschesegler (Phase, Säule, Kipphöhe, Kern), Glutpfeile und Zähler
        soarers: combat.enemies.filter((q) => q.alive && q.type === 'soarer').map((q) => ({
          id: q.id, guard: q.guard, phase: soarerPhase(q), x: q.x, y: q.y, z: q.z, hp: q.hp, maxHp: q.maxHp, col: q.col >= 0 ? sim.ember.columns[q.col].id : null, tipY: q.tipY, core: q.core, target: q.target, tumble: q.tumble,
        })),
        darts: { alive: combat.darts.filter((q) => q.alive).length, ...combat.soarerStats, spawned: combat.soarerSpawned },
        // M9 8.2: Krampen – fliegend (Phase, Ziel), festgekrallt (Gebäude, Rest-HP des Gebäudes), Zähler, Lösen-Halten
        clamps: {
          fly: combat.enemies.filter((q) => q.alive && q.type === 'clamp').map((q) => ({ id: q.id, phase: clampPhase(q), x: q.x, y: q.y, z: q.z, hp: q.hp, maxHp: q.maxHp, target: q.target })),
          attached: combat.latches.filter((l) => l.alive).map((l) => ({ id: l.id, building: l.socket, type: sim.sockets[l.socket].type, age: l.age, remaining: sim.sockets[l.socket].hp, x: sim.sockets[l.socket].x + l.ox, y: l.y, z: sim.sockets[l.socket].z + l.oz })),
          falling: combat.clampFalls.filter((f) => f.alive).length,
          blocked: sim.sockets.filter((q) => q.clamps > 0).map((q) => q.id),
          near: clampNear, hold: clampHoldT, stats: { ...combat.clampStats }, drawn: { ...clampView.drawn },
        },
        // M7 16: Sturmträger, Kampagne, Epilog
        carrier: (() => {
          const K = mission.carrier;
          if (!K.active) return null;
          const part = (p: CarrierPart) => ({ hp: K.ids[p] >= 0 ? combat.get(K.ids[p])?.hp ?? K.hp[p] : K.hp[p], max: K.max[p], down: K.down[p], id: K.ids[p], ...(p === 'hatch' ? { open: K.hatchIsOpen } : {}), pos: { ...K.partPos(p, { x: 0, y: 0, z: 0 }) } });
          return {
            phase: K.phase, state: K.state, x: K.x, y: K.y, z: K.z, yaw: K.yaw, speed: K.v, podsUp: K.podsUp,
            parts: { podL: part('podL'), podR: part('podR'), hatch: part('hatch'), core: part('core') },
            nextCarpet: K.nextCarpet, nextCall: K.nextCall, nextHatch: K.hatchIsOpen ? 0 : Math.max(K.nextHatch, K.hatchDownT),
            carpets: K.carpets, calls: K.calls, hatches: K.hatches, partsOrder: [...K.partsOrder], reserve: combat.reserve,
            marks: carrierView.marksShown, drawCalls: carrierView.drawCalls, time: mission.carrierTime,
          };
        })(),
        // M9 18: Glutesse
        forge: (() => {
          const F = mission.forge;
          if (!F.active) return null;
          const part = (p: ForgePart) => ({ hp: F.ids[p] >= 0 ? combat.get(F.ids[p])?.hp ?? F.hp[p] : F.hp[p], max: F.max[p], down: F.down[p], open: F.isOpen(p), id: F.ids[p], pos: { ...F.partPos(p, { x: 0, y: 0, z: 0 }) } });
          return {
            phase: F.phase, state: F.state, breath: F.breath, bar: F.bar, cycle: F.cycle, ct: F.ct, fill: F.breathFill, x: F.x, z: F.z, top: F.top, dir: F.dir,
            parts: { bN: part('bN'), bE: part('bE'), bS: part('bS'), bW: part('bW'), core: part('core') }, bellowsUp: F.bellowsUp,
            breaths: F.breaths, rise: F.rise, breathStarts: [...F.breathStarts], bellowsOrder: [...F.bellowsOrder], slagThrown: F.slagThrown, soarersOut: F.soarersOut,
            slag: { ...combat.slagStats }, deflects: F.deflects, reserve: combat.reserve, marks: forgeView.marksShown, slagMarks: forgeView.slagShown, drawCalls: forgeView.drawCalls,
            time: mission.forgeTime, gliderMinY: glider.minY, musicBreath: sfx.musicBreath,
          };
        })(),
        threat: hud.threatOn,
        campaign: { done: sim.campaign.done, doneAt: sim.campaign.doneAt, epilogSeen: sim.campaign.epilogSeen, stats: { ...sim.campaign.stats } },
        epilog: { open: panel === 'epilog', due: epilogT, rows: panel === 'epilog' ? epilogRows().map((r) => r.replace(/<[^>]+>/g, '')) : [] },
        epilog2: { open: panel === 'epilog2', due: epilog2T, title: TUNING.campaign.chapter2.title, rows: panel === 'epilog2' ? epilog2Rows().map((r) => r.replace(/<[^>]+>/g, '')) : [] },
        lantern: (() => { lanternView.top(lanternTop); return { x: lanternTop.x, y: lanternTop.y, z: lanternTop.z, visible: !!lanternView.group.parent?.visible }; })(),
        lanternFar: { visible: lanternFar.visible, x: lanternFar.mesh.position.x, z: lanternFar.mesh.position.z },
        heart: (() => {
          const hr = Math.max(0, sim.heartHp / HT.hp);
          return { hp: sim.heartHp, max: HT.hp, ratio: hr, crackStage: crackStage(hr), shielded: combat.coveringPylon(0, 0) >= 0, repairing: sim.heartRepairing, x: 0, y: heartBase, z: 0, near: nearHeartNow };
        })(),
        enemies: combat.enemies.filter((q) => q.alive).map((q) => ({
          id: q.id, type: q.type, x: q.x, y: q.y, z: q.z, yaw: q.yaw, vx: q.vx, vy: q.vy, vz: q.vz, hp: q.hp, maxHp: q.maxHp, state: q.state, target: q.target, wave: q.wave,
          bombsLeft: q.bombsLeft, countedOut: q.countedOut,
        })),
        combat: {
          enemyShots: combat.boltCount, bombs: combat.bombCount, playerShots: combat.shotCount, particles: combatView.particleCount,
          hitStop, absorbed: combat.absorbedEnergy, domePasses, hits: hitStats, shotsTotal: combat.shotsFired, lastDamage: combat.lastDamage, defeatTimer, aiEnabled: combat.aiEnabled,
        },
        turrets: sim.sockets.filter((q) => q.state === 'ready' && q.type === 'turret').map((q) => {
          const tt = baseView.turret(q.id);
          return {
            socket: q.id, auto: q.auto, manned: mode === 'turret' && activeTurret === q.id, target: autoRuns[q.id].target, firing: autoRuns[q.id].firing,
            shotsFired: autoRuns[q.id].shotsFired, yaw: tt?.state.yaw ?? 0, pitch: tt?.state.pitch ?? 0, heat: tt?.state.heat ?? 0,
            pivot: tt ? { x: tt.getPivot(pivotTmp).x, y: pivotTmp.y, z: pivotTmp.z } : null,
          };
        }),
        hail: sim.sockets.filter((q) => q.state === 'ready' && q.type === 'hailTower').map((q) => {
          const r = hailRuns[q.id];
          return { socket: q.id, auto: q.auto, reload: r.reload, target: r.kind, watch: r.watch, bursts: r.bursts, bombsDowned: combat.hailBombs[q.id], hits: combat.hailHits[q.id], starved: r.starved, aiming: r.aim >= 0 };
        }),
        glider: (() => {
          const f = glider.f, D = 1 / DEG;
          const ground = glider.world.groundAt(f.x, f.z);
          return {
            state: glider.state, x: f.x, y: f.y, z: f.z, vx: glider.vx, vy: glider.vy, vz: glider.vz,
            speed: f.speed, targetSpeed: f.targetSpeed, yaw: f.yaw, pitch: f.pitch, bank: f.bank,
            yawDeg: f.yaw * D, pitchDeg: f.pitch * D, bankDeg: f.bank * D,
            hp: sim.glider.hp, maxHp: sim.gliderShop().maxHp, boost: f.boost, boosting: f.boosting, heat: glider.gun.heat, overheated: glider.gun.overheated,
            shots: glider.gun.shots, rebuildLeft: sim.glider.rebuildLeft, saved: sim.glider.state, inBounds: glider.inBounds,
            pilot: glider.pilot, autopilotPhase: glider.state === 'autopilot' || glider.state === 'returning' ? glider.phase : null,
            launchT: glider.launchT, autoLevel: glider.autoLevel, invertPitch: glider.invertPitch, damp: f.damp,
            near: nearGliderNow, canBail: glider.canBail(), heightAboveGround: ground === null ? null : f.y - ground,
            distHome: Math.hypot(f.x, f.z), distPad: Math.hypot(f.x - launchPad.tip.x, f.z - launchPad.tip.z),
            input: { ...glider.input }, override: !!gliderOverride, held: !!sim.glider.held, ordered: sim.gliderOrdered,
          };
        })(),
        launchPad: {
          foot: { x: launchPad.foot.x, y: launchPad.foot.y, z: launchPad.foot.z }, tip: { x: launchPad.tip.x, y: launchPad.tip.y, z: launchPad.tip.z },
          angle: launchPad.angle, angleDeg: (((launchPad.angle / DEG) % 360) + 360) % 360, deckY: launchPad.deckY, length: GL.padLength, width: GL.padWidth,
          edge: island.edge(launchPad.angle), dock: { x: launchPad.foot.x + padU.x * GL.dockOffset, z: launchPad.foot.z + padU.z * GL.dockOffset },
        },
        reserve: { value: timeCtl.reserve, max: timeCtl.reserveMax, regenPerSec: timeCtl.regenPerSec, sinceSlow: timeCtl.sinceSlow },
        audio: { lowpass: sfx.fxLowpass, drums: sfx.drums, horn: sfx.horn, voices: sfx.voiceCount, chimes: sfx.chimes, ...sfx.busState() },
        hud: {
          toast: hud.toastText, slowmo: document.body.classList.contains('slowmo'), heldToasts: hud.heldToasts, mapAlert: skyMap.alert,
          scoreText: document.getElementById('score-box')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
          waveText: hud.waveText, heartText: hud.heartTextValue, markers: markerSnapshot(), markersShown,
          overlay: panel === 'none' ? 'none' : panel, map: skyMap.isOpen, panelSel, panelArmed, panelButtons: panel === 'none' ? [] : panelButtons(),
          priority: {
            visible: hud.prioVisible, expanded: hud.prioExpanded, notches: hud.notchPositions(), bar: hud.energyBarRect(),
            hint: realClock < prioHintUntil ? prioHintText : '', eta: hud.prioEtaText, heartWrench: heartReminderOn(),
          },
          heat: document.querySelector('#heat span')?.textContent ?? '',
        },
        hold: hold.active ? hold.t : -1,
        // M7 16: Startbildschirm (11)
        startScreen: { visible: document.body.classList.contains('at-start'), hudHidden: getComputedStyle(hud.root).visibility === 'hidden' },
      };
    },
    press: (code: string) => input.simulate(code, true),
    release: (code: string) => input.simulate(code, false),
    look: (dx: number, dy: number) => input.simulateLook(dx, dy),
    /** M9 Tests: Blickrichtung (rad) setzen – vorwärts = (−sin, −cos) */
    setYaw: (y: number) => { rig.yaw = y; return rig.yaw; },
    /** Simuliert n Frames mit festem Echtzeit-dt; rendert nur den letzten. */
    advance: (frames: number, dt = 1 / 60) => { for (let i = 0; i < frames; i++) tick(dt, i === frames - 1); },
    /** wie advance, aber ohne Zeichnen (schnelle Mess-Schleifen in Tests) */
    advanceQuiet: (frames: number, dt = 1 / 60) => { for (let i = 0; i < frames; i++) tick(dt, false); },
    /**
     * M7 V18: Leistungslauf – frames Bilder ohne Zeichnen (Tick Ø/max ms je Bild inkl. Simulation, Kampf, Sturmträger, HUD), dann
     * draw Bilder mit Zeichnen (Bildzeit Ø ms, Draw Calls des letzten Bilds laut Renderer, davon Sturmträger)
     */
    perfRun: (frames: number, draw = 0, dt = 1 / 60) => {
      let sum = 0, max = 0;
      for (let i = 0; i < frames; i++) { const a = performance.now(); tick(dt, false); const d = performance.now() - a; sum += d; if (d > max) max = d; }
      const info = (renderer as unknown as { info?: { render?: { drawCalls?: number; calls?: number } } }).info?.render;
      const c0 = info?.drawCalls ?? info?.calls ?? 0, b = performance.now();
      for (let i = 0; i < draw; i++) tick(dt, true);
      const c1 = info?.drawCalls ?? info?.calls ?? 0;
      // Renderer-Zähler: je Bild bzw. aufsummiert (je nach Renderer) – beide Lesarten
      return { tickAvg: sum / Math.max(1, frames), tickMax: max, frameAvg: draw ? (performance.now() - b) / draw : 0, drawCallsLast: c1, drawCallsPerFrame: draw && c1 > c0 ? (c1 - c0) / draw : c1, carrierCalls: carrierView.drawCalls, enemies: combat.enemies.filter((q) => q.alive).length };
    },
    // ---- M6 17 (Stufe 1): Einstellungen ----
    setSetting: (path: string, value: unknown) => settings.set(path, value),
    resetSettings: (tab?: string) => settings.reset(tab),
    diag: () => ({ loaded: diagRt !== null, active: diag !== null, run: diagRt?.run ?? null, remote: diagRt?.remote ?? null }),
    settingsOpen: (tab?: TabId) => { openSettings(tab && TABS.includes(tab) ? tab : undefined); return settingsMenu.isOpen; },
    settingsClose: () => { settingsMenu.close(false); return settingsMenu.isOpen; },
    settingsRects: () => settingsMenu.rects(),
    settingsFocusRow: (row: number) => settingsMenu.focusRowAt(row),
    settingsStored: () => { try { return localStorage.getItem(TUNING.settings.key); } catch { return null; } },
    // ---- M6 17 (Stufe 2): Belegen, Glyphen, Rückmeldung ----
    /** wie Belegen im Menü inkl. Konfliktprüfung; Gerät aus dem Code (PadN → Gamepad); swap = „Tauschen“ */
    rebind: (action: Action, slot: number, code: string, swap = false, dev?: Device) => {
      const r = settings.rebind(dev ?? (code.startsWith('Pad') ? 'pad' : 'kb'), action, slot, code, swap);
      return r.ok ? { ok: true, swapped: r.swapped ?? null, swappedAll: r.swappedAll ?? [] }
        : { ok: false, reason: r.reason, conflict: r.conflict ? { action: r.conflict.action, context: r.conflict.context, fixed: r.conflict.fixed } : null,
          conflicts: (r.conflicts ?? []).map((c) => ({ action: c.action, context: c.context, fixed: c.fixed })) };
    },
    /** gamepad.id simulieren → Glyphen-Familie (null = zurück zum echten Gerät) */
    padProfile: (id: string | null) => { input.padIdOverride = id; if (id !== null) input.padSeen = true; return id === null ? null : padFamilyFromId(id); },
    hapticTest: (ev: HapticEvent) => { haptic(ev); return haptics.log('vibrate').length + haptics.log('rumble').length; },
    touchRects: () => input.touch.rects(),
    touchPreview: (on: boolean) => { if (on) openTouchPreview(); else closeTouchPreview(); return input.touch.previewing; },
    bindGroups: (dev?: Device) => (dev ? bindGroupsFor(dev) : BIND_GROUPS),
    addShake: (a: number, shot = false) => shake(a, shot),
    flashTest: () => { heartView.hit(); baseView.domeFlash = 1; },
    // ---- M6 17 (Stufe 4): Effekte ----
    /** Effekt-Pools: Dichte, Budget, Partikel, verdrängte Partikel, hellster Blitz seit dem letzten Aufruf, Bodenkreise … */
    fxState: () => combatView.fxState(),
    fxBurst: (kind: BurstKind, x: number, y: number, z: number, n: number, speed?: number) => burstAt(kind, x, y, z, n, speed),
    /** Effekt an (x, y, z) auslösen (Screenshots, Tests): 'explosion' (Bomber), 'shield' (Kuppel von Sockel x), 'shatter' (Kuppel von Sockel x) */
    fxTest: (kind: string, x = 0, y = 0, z = 0) => {
      if (kind === 'explosion') { explosionFx(x, y, z, FXT.flash.bomber); burstAt('fire', x, y, z, C.burstBomber, C.fx.killFire.bomberSpeed); burstAt('debris', x, y, z, FXT.debris.bomber, FXT.debris.speed); }
      else if (kind === 'shield' || kind === 'shatter') {
        const s = sim.sockets[x];
        if (!s || s.type !== 'pylon') return false;
        const d = domeOf(x);
        if (kind === 'shatter') combatView.domeShatter(d.b.x, d.b.y, d.b.z, d.R, d.Ry); else shieldFx(x, d.b.x + y, d.b.y + d.Ry * FXT.shieldAim, d.b.z + z);
      } else return false;
      return true;
    },
    simulateFps: (v: number | null) => { simFps = v; },
    graphicsAdapt: (on: boolean) => { adaptEnabled = on; },
    audioStart: () => sfx.start(),
    /** M6 17 (Stufe 3): einzelnen Klang auslösen; Hörproben/Messung als WAV (Base64): Rezept roh bzw. ganze Mischung offline */
    playSound: (id: string, variant = -1, gain = 1, pan = 0) => sfx.play(id, gain, pan, 0, 1, -1, variant),
    renderSound: async (id: string, variant = 0, rate = 1) => renderAudio('sound', sfx, id, variant, rate),
    renderMix: async (seconds: number, dt: number, script?: (t: number, o: Sfx) => void) => renderAudio('mix', sfx, seconds, dt, script),
    audioSfx: () => sfx,
    stopLoop: () => renderer.setAnimationLoop(null),
    startLoop: () => { last = performance.now(); renderer.setAnimationLoop(frame); },
    teleport: (x: number, y: number, z: number) => player.setPosition(new THREE.Vector3(x, y, z)),
    targets: () => targets.snapshot(),
    /** fertige Türme in Sockelreihenfolge (M1-kompatibel) */
    turretPositions: () => readyTurrets().map((id) => { const t = baseView.turret(id)!; return { x: t.group.position.x, y: t.group.position.y, z: t.group.position.z }; }),
    sockets: sockState,
    relics: () => spawnPoints.map((s) => ({ id: s.id, island: TUNING.relics.spawns.find((r) => r.id === s.id)!.island, x: s.x, y: s.y, z: s.z, building: s.type, variant: s.variant, collected: sim.collected.has(s.id), hidden: !!s.hidden })),
    dropped: () => sim.dropped.map((d) => ({ key: d.key, x: d.x, y: d.y, z: d.z, pickable: sim.droppedPickable(d) })),
    neighborIsland: () => ({ x: nbPos.x, y: nbPos.y, z: nbPos.z, edgeGap: edgeGap(nbPos.x, nbPos.z, island.edge, nb.edge), groundY: nbHeightAt(nbPos.x, nbPos.z), homeGroundY: island.heightAt(0, 0) }),
    decor: () => ({ home: homeDecor, neighbor: nbDecor.map((d) => ({ x: d.x + nbPos.x, z: d.z + nbPos.z })) }),
    homeEdge: (a: number) => island.edge(a),
    /** M8: Bodenhöhe der Heimatinsel (lokal = Welt) */
    homeGround: (x: number, z: number) => island.heightAt(x, z),
    /** M9: Bodenhöhe Heimat- oder Ankerinsel (null = Leere) */
    groundAt: (x: number, z: number) => insideEdge(x, z, island.edge) ? island.heightAt(x, z) : anchors.groundAt(x, z),
    build: (socket: number, type: string, variant = 'crystal', opts: { instant?: boolean; free?: boolean } = {}) => {
      if (!isBuildingType(type) || !isVariant(variant)) return false;
      const p = player.position;
      return sim.build(socket, type, variant, { instant: !!opts.instant, free: !!opts.free, player: { x: p.x, z: p.z } });
    },
    demolish: (socket: number, opts: { instant?: boolean } = {}) => sim.demolish(socket, opts),
    repair: (socket: number, opts: { auto?: boolean } = {}) => sim.repair(socket, opts),
    // ----- M3.1 -----
    setPriority: (c: EnergyCircle) => { if (!CIRCLES.includes(c)) return false; return setPriority(c); },
    setAutoMaintenance: (on: boolean) => { sim.autoMaintenance = on; },
    setCalmRules: (on: boolean) => { sim.calmRules = on; },
    gliderDestroy: () => { if (!glider.present) return false; if (mode === 'glider') leaveGlider(null, null); glider.destroy(); handleGliderEvents(); return true; },
    gliderOrder: () => sim.orderGlider(),
    giveRelic: (type: string, variant = 'crystal', n = 1) => (isBuildingType(type) && isVariant(variant) ? sim.addRelic(relicKey(type, variant), n) : 0),
    setEnergy: (n: number) => sim.setEnergy(n),
    setWind: (v: number | null) => { sim.windOverride = v; },
    damage: (socket: number, hp: number) => sim.damage(socket, hp),
    togglePylon: (socket: number) => sim.togglePylon(socket),
    setTimeScale: (step: TimeStep | number, opts: { instant?: boolean } = {}) => {
      const T = TUNING.time;
      // Zahl → nächste Stufe (Grenzen in der Mitte zwischen den Faktoren)
      const s: TimeStep = typeof step === 'number' ? (step < (T.slow + T.normal) / 2 ? 'slow' : step > (T.normal + T.fast) / 2 ? 'fast' : 'normal') : step;
      const ok = timeCtl.set(s, { instant: !!opts.instant, enemiesActive: enemiesActive() });
      if (ok) sfx.setTimeStep(timeCtl.step);
      if (ok && view.open) view.userChangedTime = true;
      return ok;
    },
    /** Zeitreserve setzen (Wert in s; optional Kapazität/Aufladerate als Fortschritt) */
    setReserve: (value: number, opts: { max?: number; regenPerSec?: number } = {}) => {
      if (opts.max !== undefined || opts.regenPerSec !== undefined) {
        // nur die angegebenen Werte festsetzen – der andere folgt weiter den Kniffen
        if (opts.max !== undefined) sim.reserveMax = opts.max;
        if (opts.regenPerSec !== undefined) sim.reserveRegen = opts.regenPerSec;
        timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen);
      }
      timeCtl.reserve = Math.max(0, Math.min(timeCtl.reserveMax, value));
    },
    /** Gürtel-Fortschritt: Platzzahl und Stapellimit; Überzähliges wird bei der Figur abgelegt. Gibt die Zahl abgelegter Relikte zurück. */
    setBelt: (slots: number, stackLimit: number) => {
      const p = player.position;
      return sim.setBelt(slots, stackLimit, p.x, p.z);
    },
    viewTap: (socket: number) => { const q = points[socket]; if (q) input.touch.pushTap(q.x, q.y); },
    viewConfirm: () => { input.simulate(TOUCH_CODES.confirm, true); releaseNext.push(TOUCH_CODES.confirm); },
    beltTap: (slot: number) => { const c = TOUCH_CODES.belt + (slot + 1); input.simulate(c, true); releaseNext.push(c); },
    setCameraYaw: (yaw: number) => { rig.yaw = yaw; },
    setCameraPitch: (pitch: number) => { rig.pitch = pitch; },
    /** M8: feste Fotokamera (Position, Ziel); ohne Werte wieder Spielkamera */
    photoCam: (...v: number[]) => { photoCam = v.length >= 6 ? v.slice(0, 6) : null; },
    /** M8 Runde 15: Weltlagen der Szenenobjekte, deren Name mit `prefix` beginnt (Aufnahmen) */
    /** Stilproben: Spielfigur bzw. Kampf-Darstellung (Gegner, Effekte) ein-/ausblenden – Kontrastmessung über Bilddifferenz */
    /** Runde 22: Bildschirm-Rechteck der Spielfigur (Anteile 0..1, oben links 0,0) – Maske für die Kontrastmessung */
    playerBox: () => {
      const bb = new THREE.Box3().setFromObject(player.mesh), v = new THREE.Vector3();
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).project(camera);
        const x = (v.x + 1) / 2, y = (1 - v.y) / 2;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      return { x0, x1, y0, y1 };
    },
    setVisibleFor: (kind: 'player' | 'combat', on: boolean) => { (kind === 'player' ? player.mesh : combatView.group).visible = on; renderer.render(scene, camera); },
    objPos: (prefix: string) => { const out: { name: string; x: number; y: number; z: number }[] = []; const v = new THREE.Vector3(); scene.traverse((o) => { if (o.name.startsWith(prefix)) { o.getWorldPosition(v); out.push({ name: o.name, x: v.x, y: v.y, z: v.z }); } }); return out; },
    /** M8: Zeichenaufrufe und Dreiecke des letzten Bilds */
    /** M8: Stil-Info (art = neu|alt, Backzeit der Texturen, Zeit für Stil + Welt bis zur Debug-API in ms) */
    artInfo: () => ({ art: art ? 'neu' : 'alt', boot: { ...bootMarks }, styleSource: artPick.source, styleFallback: settings.s.graphics.styleFallback, ...(art ? art.artInfo() : {}), worldMs: Math.round(worldMs) }),
    /** M8: Dreiecke je Material/Name der sichtbaren Meshes im Blickfeld (Schatten-Werfer extra), größte zuerst */
    farIslands: () => { sky.buildFar(); return sky.farIslands(); },
    /** Runde 14: alles Nachgeladene sofort zeigen (Aufnahmen): eingeblendete Gruppen, ferne Inseln */
    revealAll: async () => { reveal?.finish(); sky.buildFar(); farPending = false; if (art) await art.artBakeFull(); return true; },
    /** M8 Runde 13 (Aufnahmen): Weltlage des Wolken-Puffs i (Umlauf der Wolkenschicht eingerechnet) */
    cloudPuff: (i: number) => { const p = sky.puffAt(i); if (!p) return null; const c = Math.cos(p.rot), s = Math.sin(p.rot); return { x: c * p.x + s * p.z, y: p.y, z: -s * p.x + c * p.z, s: p.s }; },
    cloudTint: (color: string, k: number) => { sky.setCloudTint(color, k); return true; },
    triBreakdown: () => {
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const out: Record<string, number> = {};
      scene.updateMatrixWorld(true);
      scene.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        if (m.frustumCulled && !fr.intersectsObject(m)) return;
        const g = m.geometry, n = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
        const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        const k = `${m.name || mat?.name || m.parent?.name || '?'}${m.castShadow ? ' [S]' : ''}`;
        out[k] = (out[k] ?? 0) + Math.round(n * inst);
      });
      return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 40);
    },
    /** M8 Runde 13 (Startzeit): Materialien der Szene (sichtbar), gruppiert nach Typ/Name/Objektart – Shader-Varianten zählen */
    materialList: () => {
      const m = new Map<string, number>();
      scene.traverseVisible((o) => {
        const mm = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!mm) return;
        for (const q of Array.isArray(mm) ? mm : [mm]) {
          const kind = (o as THREE.InstancedMesh).isInstancedMesh ? 'inst' : (o as THREE.SkinnedMesh).isSkinnedMesh ? 'skin' : (o as THREE.Points).isPoints ? 'pts' : (o as THREE.Line).isLine ? 'line' : (o as THREE.Sprite).isSprite ? 'sprite' : 'mesh';
          const k = `${q.type}|${q.name || '-'}|${kind}|${q.uuid.slice(0, 4)}`;
          m.set(k, (m.get(k) ?? 0) + 1);
        }
      });
      return [...m.entries()].sort().map(([k, n]) => `${k} ×${n}`);
    },
    probeFrames: () => PROBE_T.slice(),
    probe: () => Object.entries(PROBE).sort((a, b) => b[1].ms - a[1].ms).map(([k, v]) => `${Math.round(v.ms)} ms ×${v.n} ${k}`),
    /** Runde 24e: Texturspeicher gemessen (three.js-Buchführung der hochgeladenen Texturen, Byte); art = Werkstoff-Texturen und Texturen an Materialien der Szene */
    texMem: () => {
      const inf = renderer.info as unknown as { memory: { texturesSize: number; textures: number; total: number }; memoryMap: WeakMap<object, number> };
      const seen = new Set<THREE.Texture>(), per: Record<string, number> = {};
      scene.traverse((o) => {
        const ms = (o as THREE.Mesh).material; if (!ms) return;
        for (const m of Array.isArray(ms) ? ms : [ms]) for (const v of Object.values(m)) if (v instanceof THREE.Texture) seen.add(v);
      });
      for (const t of artHooks.texList?.() ?? []) seen.add(t as THREE.Texture);
      let art = 0;
      for (const t of seen) { const b = inf.memoryMap.get(t) ?? 0; art += b; const k = t.name || 'ohne Name'; per[k] = (per[k] ?? 0) + b; }
      const all: Record<string, number> = {};
      for (const t of texTracked) {
        const im = t.image as { width?: number; height?: number } | null, rt = (t as { isRenderTargetTexture?: boolean }).isRenderTargetTexture;
        const k = `${t.name || 'ohne Name'}${rt ? ' (Renderziel)' : ''} ${im?.width ?? '?'}x${im?.height ?? '?'}`;
        all[k] = (all[k] ?? 0) + (inf.memoryMap.get(t) ?? 0);
      }
      return { texturesSize: inf.memory.texturesSize, textures: inf.memory.textures, total: inf.memory.total, art, artCount: seen.size, per, all };
    },
    renderInfo: () => { renderer.info.reset(); renderer.render(scene, camera); const r = renderer.info.render; return { calls: r.drawCalls, triangles: r.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: (renderer.info.memory as { programs?: number }).programs ?? 0, pipelines: ((renderer as unknown as { _pipelines?: { caches?: Map<unknown, unknown> } })._pipelines?.caches?.size) ?? 0 }; },
    setStick: (x: number, y: number) => { input.stickOverride = { x, y }; },
    clearStick: () => { input.stickOverride = null; },
    save: () => doSave(true),
    load: () => {
      const r = doLoad(); timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen, true); forceDockGlider();
      resumeEpilog();
      if (sim.mission.side) combat.clearAll();
      restoreEvent(); anchors.update(voyage, null, carry);
      return r;
    },
    clearSave: () => { try { store?.removeItem(TUNING.save.key); } catch { /* egal */ } },
    hudRects: () => {
      const r = (sel: string) => { const el = document.querySelector(sel) as HTMLElement | null; if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, visible: getComputedStyle(el).display !== 'none' && b.width > 0 }; };
      return {
        belt: r('#belt'), energy: r('#energy'), confirm: r('.tbtn-confirm'), cancel: r('.tbtn-cancel'), drop: r('.tbtn-drop'),
        gear: r('.tbtn-gear'), interact: r('.tbtn-interact'), jump: r('.tbtn-jump'), pause: r('.tbtn-pause'), timeSwitch: r('.time-switch'),
        menu: r('#bmenu'), viewInfo: r('#view-info'), time: r('#time-display'),
        fire: r('.tbtn-fire'), boost: r('.tbtn-boost'), brake: r('.tbtn-brake'), home: r('.tbtn-home'), gliderHud: r('#glider-hud'), heartMedal: r('#heart-medal'),
        prio: r('#prio'), prioDefense: r('#prio .pc[data-c="defense"]'), prioShield: r('#prio .pc[data-c="shield"]'), prioMaint: r('#prio .pc[data-c="maintenance"]'),
        drive: r('#drive'),
      };
    },
    // ----- M3 -----
    spawnEnemy: (type: string, opts: { x?: number; y?: number; z?: number; target?: 'heart' | 'glider' | number; yaw?: number } = {}) => {
      if (type !== 'swarmer' && type !== 'bomber') return -1;
      const W = TUNING.waves;
      const x = opts.x ?? W.spawnDistance, z = opts.z ?? 0;
      const y = opts.y ?? (type === 'bomber' ? combat.heartTop + TUNING.enemies.bomber.altitude : 30);
      // im Angriff zählen Debug-Gegner zur laufenden Welle (sonst endet sie sofort)
      return combat.spawn(type, x, y, z, { target: opts.target, yaw: opts.yaw, wave: sim.mission.phase === 'attack' ? mission.wave : 0 });
    },
    /**
     * M9 T6: n Aschesegler erscheinen lassen – an einer Säule (Säulen-ID; Standard: unter der Inselkante wie in den Wellen) bzw. auf
     * Höhe y; phase 'circle' setzt sie gleich ins Kreisen (Aufnahmen), 'dive' in den Sturz auf das Ziel. Rückgabe: IDs.
     */
    spawnSoarers: (n: number, opts: { column?: string; y?: number; phase?: 'glide' | 'circle' | 'dive'; tipY?: number } = {}) => {
      const out: number[] = [];
      const em = sim.ember, ci = opts.column ? em.columns.findIndex((c, i) => i < em.count && c.id === opts.column) : -1;
      const Q = TUNING.enemies.soarer;
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n)) * Math.PI * 2;
        const cx = ci >= 0 ? em.columns[ci].x : 0, cz = ci >= 0 ? em.columns[ci].z : 0;
        const r = ci >= 0 ? Q.circleR : Q.spawnR[0] + (Q.spawnR[1] - Q.spawnR[0]) * (i / Math.max(1, n));
        const y = opts.y ?? (ci >= 0 ? heartBase + 10 : heartBase - Q.spawnBelow[0]);
        const id = combat.spawn('soarer', cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, { yaw: a + Math.PI / 2, wave: sim.mission.phase === 'attack' ? mission.wave : 0 });
        if (id < 0) continue;
        const e = combat.get(id)!;
        if (opts.tipY !== undefined) e.tipY = opts.tipY;
        if (ci >= 0 && opts.phase === 'circle') { e.state = 'circle'; e.col = ci; }
        if (opts.phase === 'dive') { e.y = e.tipY; e.state = 'circle'; e.col = ci >= 0 ? ci : e.col; }
        out.push(id);
      }
      return out;
    },
    /**
     * M9 8.2 Debug: eine Traube Krampen (cluster Stück) erscheinen lassen – socket ≥ 0: gleich über dem Gebäude (Sinkflug, krallt in
     * wenigen Schritten); null: in spawnDist m aus Richtung dir (Grad, Standard 0). Rückgabe: IDs.
     */
    spawnClamps: (socket: number | null = null, opts: { n?: number; dir?: number } = {}) => {
      const K = TUNING.enemies.clamp, out: number[] = [];
      const n = opts.n ?? K.cluster;
      const a = (opts.dir ?? 0) * DEG, ux = Math.cos(a), uz = Math.sin(a);
      for (let i = 0; i < n; i++) {
        const lat = (i - (n - 1) / 2) * K.spacing;
        let x = ux * K.spawnDist - uz * lat, z = uz * K.spawnDist + ux * lat, y = combat.heartTop + K.cruise;
        if (socket !== null && socket >= 0 && sim.sockets[socket]) { const q = sim.sockets[socket]; x = q.x + Math.cos(i * 2.1) * 4; z = q.z + Math.sin(i * 2.1) * 4; y = baseView.sockets[socket].bottom.y + 9; }
        const id = combat.spawn('clamp', x, y, z, { wave: sim.mission.phase === 'attack' ? mission.wave : 0, lateral: lat, ...(socket !== null && socket >= 0 ? { target: socket } : {}) });
        if (id >= 0) out.push(id);
      }
      return out;
    },
    /** M9 8.2 Debug: eine Krampe an diesem Gebäude lösen (wie das Halten der Figur) */
    freeClamp: (socket: number) => { const before = combat.latchedAt(socket); freeClampAt(socket); return before > combat.latchedAt(socket); },
    /** M9 T6: n Glutkerne als geborgen setzen (Mission 7) */
    setCores: (n: number) => { const ok = mission.setCores(n); if (ok) timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen); return ok; },
    /** M9 T6: Kern i bergen ('figure' sofort, 'hook' bei der Landung) */
    takeCore: (i: number, how: 'figure' | 'hook' = 'figure') => mission.takeCore(i, how),
    // M9 9.2: Siegel schließen (0 Ost, 1 Süd, 2 Nord bzw. 'east'/'south'/'north'); Ringmitte (Welt)
    closeSeal: (i: number | string) => mission.closeSeal(typeof i === 'string' ? SEAL_IDS.indexOf(i as (typeof SEAL_IDS)[number]) : i),
    sealPos: (i: number) => { const p = { x: 0, y: 0, z: 0 }; sealSpot(i, p); p.y += heartBase; return p; },
    /** M9 (Aufnahmen): Segler id packt Kern i (wie nach dem Sturz) */
    stealCore: (id: number, i: number) => {
      const e = combat.get(id);
      if (!e || e.type !== 'soarer' || !mission.cores.grab(i, id)) return false;
      e.state = 'carry'; e.core = i; e.st = 0;
      return true;
    },
    killEnemy: (id: number) => combat.killEnemy(id),
    killAllEnemies: () => combat.killAll(),
    damageEnemy: (id: number, n: number) => combat.damageEnemy(id, n, 'debug'),
    startWave: (n: number, opts: { skipWarning?: boolean; skipCalm?: boolean } = {}) => { mission.startWave(n, { skipWarning: !!opts.skipWarning, skipCalm: opts.skipCalm ?? true }); },
    setMissionPhase: (phase: 'calm' | 'warning' | 'attack' | 'won' | 'lost', timer?: number) => {
      if (phase === 'lost') { sim.heartHp = 0; mission.checkLoss(true); return; }
      mission.setPhase(phase, timer);
    },
    resumeMission: () => { mission.paused = false; },
    pauseMission: () => { mission.paused = true; },
    setHeartHp: (n: number) => { sim.heartHp = Math.max(0, Math.min(HT.hp, n)); mission.checkLoss(true); },
    damageHeart: (n: number) => { const r = combat.applyDamage({ kind: 'heart' }, n); mission.checkLoss(true); return r; },
    setEnemyAI: (on: boolean) => { combat.aiEnabled = on; },
    /** RNG der Mission + Streuung; Zielwahl-Takt der Türme neu versetzt (reproduzierbare Läufe nach Seiten-Neuladen) */
    setSeed: (n: number) => {
      combat.rng.seed(n); spreadRng.seed(n + 101);
      autoRuns.forEach((r, i) => { r.target = -1; r.timer = (i / autoRuns.length) * C.autoTurret.retarget; });
    },
    setTurretAuto: (socket: number, on: boolean) => sim.setTurretAuto(socket, on),
    // ----- M3 Gleiter -----
    /** Gleiter besteigen ohne Abstandsprüfung (Startlauf beginnt); false, wenn nicht am Steg bereit */
    gliderBoard: () => (mode === 'foot' ? enterGlider() : false),
    enterGlider: () => (mode === 'foot' ? enterGlider() : false),
    /** sofort aussteigen (neben dem Steg), Gleiter zurück an den Steg */
    gliderExit: () => { forceDockGlider(); return true; },
    gliderPose: (o: { x?: number; y?: number; z?: number; yaw?: number; pitch?: number; bank?: number; speed?: number; targetSpeed?: number }) => {
      const f = glider.f;
      if (glider.state === 'launching') { glider.state = 'flying'; f.targetSpeed = GL.speedCruise; }
      if (o.x !== undefined) f.x = o.x;
      if (o.y !== undefined) f.y = o.y;
      if (o.z !== undefined) f.z = o.z;
      if (o.yaw !== undefined) f.yaw = o.yaw;
      if (o.pitch !== undefined) f.pitch = o.pitch;
      if (o.bank !== undefined) f.bank = o.bank;
      if (o.speed !== undefined) f.speed = o.speed;
      if (o.targetSpeed !== undefined) f.targetSpeed = o.targetSpeed;
      rig.resetGlider();
      return true;
    },
    gliderInput: (o: Partial<GliderInput> | null) => {
      gliderOverride = o ? { steerX: 0, steerY: 0, throttle: 0, boost: false, brake: false, fire: false, ...o } : null;
    },
    gliderHome: () => glider.home(),
    gliderBail: () => (mode === 'glider' ? gliderBail() : false),
    gliderDamage: (n: number) => { const r = combat.applyDamage({ kind: 'glider' }, n); return r.applied; },
    gliderAutoLevel: (m: 'normal' | 'strong' | 'off') => { glider.autoLevel = m; },
    gliderInvertPitch: (on: boolean) => { settings.set('controls.gliderInvert', on); glider.invertPitch = on; },
    /** Abstand der Gleitermitte zur nächsten Collider-Oberfläche (m; Figur ausgenommen) – Kollisionstests C40 */
    gliderClearance: () => {
      const f = glider.f;
      const pr = world.projectPoint({ x: f.x, y: f.y, z: f.z }, true, undefined, undefined, player.collider);
      if (!pr) return Infinity;
      return pr.isInside ? 0 : Math.hypot(pr.point.x - f.x, pr.point.y - f.y, pr.point.z - f.z);
    },
    gliderSetBoost: (n: number) => { glider.f.boost = Math.max(0, Math.min(GL.boostTime, n)); },
    checkpointSave: () => { sim.checkpoint = snapshot(sim, Date.now()) as unknown as Record<string, unknown>; return true; },
    checkpointLoad: () => loadCheckpoint(),
    defeatChoice: (c: 'retry' | 'restart') => {
      if (panel !== 'defeat') return false;
      if (c === 'restart') { panelArmed = true; panelArmedAt = -Infinity; panelChoose(1); } else panelChoose(0);
      return true;
    },
    /** M5: 'next'/'map' = „Zur Himmelskarte“ (öffnet die Karte) */
    victoryChoice: (c: 'continue' | 'restart' | 'next' | 'map') => {
      if (panel !== 'victory') return false;
      const n = panelCount();
      if (c === 'restart') { panelArmed = true; panelArmedAt = -Infinity; panelChoose(n - 1); } else panelChoose(c === 'next' || c === 'map' ? 0 : n - 2);
      return true;
    },
    // ----- M5 Reise -----
    openMap: () => { if (panel !== 'none') return false; openMap(); return skyMap.isOpen; },
    closeMap: () => { closeMap(); return !skyMap.isOpen; },
    mapOpen: () => { if (panel !== 'none') return false; openMap(); return skyMap.isOpen; },
    mapClose: () => { closeMap(); return !skyMap.isOpen; },
    mapState: () => ({
      open: skyMap.isOpen, selected: skyMap.selected, layout: { ...skyMap.layout }, rects: skyMap.isOpen ? skyMap.rects() : null,
      info: mapInfo(skyMap.selected), reachable: mapReachable(), block: blockReason(), hudHidden: hud.root.classList.contains('map'),
    }),
    mapTap: (id: string) => { if (!skyMap.isOpen || !NODE_IDS.includes(id as NodeId)) return false; mapSelect(id as NodeId); return true; },
    /** M7 16: Blatt wechseln wie der Reiter (false = gesperrt/unbekannt/Karte zu) */
    mapSheet: (id: string) => { if (!skyMap.isOpen || !TUNING.travel.sheets.some((q) => q.id === id)) return false; return mapSetSheet(id as SheetId); },
    /** M7: Tipp auf einen Randknoten (1. wählt, 2. blättert) */
    mapEdgeTap: (id: string) => { if (!skyMap.isOpen || !skyMap.isEdge(id as NodeId)) return false; mapEdge(id as NodeId); return true; },
    mapNodeCenter: (id: string) => skyMap.nodeCenter(id as NodeId),
    /** „Ablegen“ wie der Knopf; Rückgabe: Sperrgrund ('' = abgelegt) */
    mapConfirm: () => { const s = skyMap.selected; if (s && ((s === voyage.node && (nextHere() || replayHere())) || (s !== voyage.node && replayPassage(s)))) { mapGo(); return ''; } return s ? departTo(s) : 'nichts gewählt'; },
    /** Fahrt starten (ohne Karte). instant: sofort ankommen (auch zu nicht benachbarten Wegpunkten – Tests); force: Sperre übergehen */
    travelTo: (id: string, opts: { instant?: boolean; force?: boolean; event?: string } = {}) => {
      if (!NODE_IDS.includes(id as NodeId) || nodeDef(id as NodeId).kind === 'locked') return 'unbekannt';
      const to = id as NodeId;
      if (opts.instant) {
        if (voyage.trip) voyage.arrive();
        if (voyage.node !== to) {
          const first = !voyage.visited.includes(to);
          const l = legBetween(voyage.node, to);
          voyage.node = to;
          if (first) voyage.visited.push(to);
          if (l && !voyage.legsDone.includes(l.id)) voyage.legsDone.push(l.id);
          voyage.events.push({ kind: 'arrived', leg: (l?.id ?? 'A-B') as LegId, node: to, first });
        }
        anchors.update(voyage, null, carry);
        handleVoyageEvents();
        return '';
      }
      if (!opts.force) { const why = blockReason(); if (why) return why; }
      const pm = passageMission(to);
      if (pm && !opts.event) return departPassage(to, pm);
      const ev = EVENT_KINDS.find((k) => k === opts.event);
      return voyage.depart(to, ev) ? (closeMap(), saveDirty = true, '') : 'Nicht direkt erreichbar';
    },
    travelState: () => {
      const tr = voyage.trip;
      return {
        node: voyage.node, visited: [...voyage.visited], legsDone: [...voyage.legsDone], seed: voyage.seed, drive: voyage.drive,
        trip: tr ? { ...tr, event: tr.event ? { ...tr.event } : null } : null, remaining: voyage.remaining(), driveActive: voyage.driveActive,
        anchors: [...anchors.anchors.values()].map((a) => ({ id: a.id, present: a.present, colliders: a.collidersOn, x: a.pos.x, y: a.pos.y, z: a.pos.z, dockX: a.dock.x, dockZ: a.dock.z, gap: edgeGap(a.pos.x, a.pos.z, island.edge, a.data.edge) })),
        offset: { x: travelOx, z: travelOz }, windFromDeg: baseView.windFromDeg, streaks: streaks.visible, hidden: sim.spawns.filter((p) => p.hidden).map((p) => p.id),
        block: blockReason(),
      };
    },
    /** Laufende Fahrt sofort beenden (Ankunft) */
    skipTravel: () => { if (!voyage.trip) return false; voyage.arrive(); anchors.update(voyage, null, carry); handleVoyageEvents(); return true; },
    /** Strecke vorrücken (m, nur in der Fahrt) */
    advanceTrip: (m: number) => { voyage.advance(m); return voyage.trip ? voyage.trip.dist : -1; },
    /** gezeichnete Bilder seit dem Start (M5 R7: Karte auf Touch nur jedes 2. Bild) */
    renderCount: () => renderCount,
    setVoyageSeed: (seed: number) => { voyage.setSeed(seed); return voyage.seed; },
    /** Plan des Spielstands bzw. (mit Seed) Plan berechnen ohne Wirkung (M5 14) */
    voyagePlan: (seed?: number) => JSON.parse(JSON.stringify(seed === undefined ? voyage.plan : computePlan(seed >>> 0))),
    /** M7 16: Sturmstufe erzwingen (0–3) bzw. null = wieder aus der Region */
    setStorm: (level: number | null) => {
      if (level === null) { sim.storm.forced = null; return true; }
      if (![0, 1, 2, 3].includes(level)) return false;
      sim.storm.forced = level as 0 | 1 | 2 | 3;
      return true;
    },
    /** M7 16: Böe jetzt (Vorwarnung läuft normal); dir = Grad, AUS der sie weht; level = Stärke */
    forceGust: (dir?: number, level?: number) => {
      const lv = level === 1 || level === 2 || level === 3 ? level : undefined;
      sim.storm.force(dir, lv);
      return true;
    },
    /**
     * M7 16: Blitz jetzt – ohne Ziel über die Zielwahl, mit { socket } auf ein Gebäude (umgelenkt wie im Spiel), mit { x, z } auf
     * freien Boden. Blitzmal läuft normal (2 s).
     */
    forceStrike: (t?: { socket?: number; x?: number; z?: number }) => {
      const st = sim.storm;
      if (!t) return st.forceStrike();
      const g = newStrikeTarget();
      if (typeof t.socket === 'number') {
        const q = sim.sockets[t.socket];
        if (!q || (q.state !== 'ready' && q.state !== 'building')) return false;
        let rod = -1, best = Infinity;
        for (const r of sim.sockets) {
          if (r.state !== 'ready' || r.type !== 'lightningRod') continue;
          const d = Math.hypot(r.x - q.x, r.z - q.z);
          if (d <= rodRadius(r.variant!) && d < best) { best = d; rod = r.id; }
        }
        const id = rod >= 0 ? rod : q.id;
        g.kind = rod >= 0 ? 'rod' : 'building'; g.socket = id; g.from = q.id;
        g.x = sim.sockets[id].x; g.z = sim.sockets[id].z; g.y = baseView.socketTop(id);
      } else {
        g.kind = 'ground'; g.x = t.x ?? 8; g.z = t.z ?? 8; g.y = island.heightAt(g.x, g.z);
      }
      if (!st.forceStrike(g)) return false;
      combat.events.push({ kind: 'strikeWarn', target: g.kind, socket: g.socket, from: g.from, x: g.x, y: g.y, z: g.z });
      return true;
    },
    /** M7 16: Ladungen eines Blitzfängers setzen (geklemmt) */
    setCharges: (socket: number, n: number) => {
      const q = sim.sockets[socket];
      if (!q || q.state !== 'ready' || q.type !== 'lightningRod') return false;
      q.charges = Math.max(0, Math.min(rodMaxCharges(q.variant!), Math.floor(n)));
      return true;
    },
    /** M7 16: Sturmträger steuern – Phase 3 erzwingen (Kiel auf die Schwelle) */
    carrierPhase: (n: number) => {
      const K = mission.carrier;
      if (!K.alive || n !== 3) return false;
      K.forcePhase3();
      return true;
    },
    /** Teil um hp beschädigen (Quelle 'debug'; Sturmhülle gilt) */
    damageCarrier: (part: CarrierPart, hp: number) => {
      const K = mission.carrier, e = K.part(part);
      if (!e) return false;
      combat.damageEnemy(e.id, hp, 'debug');
      return true;
    },
    openHatch: () => { const K = mission.carrier; if (!K.alive) return false; K.forceHatch(); return true; },
    /** Sieg in Mission 5 erzwingen → Absturz → Epilog */
    campaignEnd: () => {
      if (!isCarrierMission(mission.id)) return false;
      const K = mission.carrier;
      if (K.alive) { const e = K.part('core'); if (e) { e.dmgMul = 1; combat.damageEnemy(e.id, e.hp + 1, 'debug'); } return true; }
      if (sim.mission.phase === 'won') { finishCampaign(); return true; }
      return false;
    },
    /** M9 18: Esse – Phase 3 erzwingen (alle Bälge 0), Teil beschädigen, Atem jetzt, Sieg erzwingen (→ Erkalten → Epilog 2) */
    forgePhase: (n: number) => { const F = mission.forge; if (!F.alive || n !== 3) return false; F.forcePhase3(); return true; },
    damageForge: (part: ForgePart, hp: number) => mission.forge.damagePart(part, hp),
    forgeBreathe: () => { const F = mission.forge; if (!F.alive || F.phase !== 2) return false; F.forceBreathe(); return true; },
    chapter2End: () => {
      if (!isForgeMission(mission.id)) return false;
      const F = mission.forge;
      if (F.alive) { if (F.phase !== 3) F.forcePhase3(); F.damagePart('core', F.hp.core + 1); return true; }
      if (sim.mission.phase === 'won') { finishChapter2(); return true; }
      return false;
    },
    /** M7 16: Funken der Sturmlaterne setzen (0…lanternNeed; voll ⇒ Schlusswelle nach der laufenden Welle bzw. Ruhe) */
    setLantern: (n: number) => {
      const L0 = mission.lantern;
      if (!L0 || L0.final) return false;
      const was = L0.sparks;
      mission.setLantern(n);
      if (L0.sparks >= TUNING.missions.m4.lanternNeed && was < TUNING.missions.m4.lanternNeed) handleMissionEvent({ kind: 'lanternFull' });
      saveDirty = true;
      return true;
    },
    /** M9 18: Glutstufe erzwingen (0–3) bzw. null = wieder aus der Region */
    setEmber: (level: number | null) => {
      if (level === null) { sim.ember.forced = null; return true; }
      if (![0, 1, 2, 3].includes(level)) return false;
      sim.ember.forced = level as 0 | 1 | 2 | 3;
      return true;
    },
    /** M9 18: Steigschlot-Klappe setzen (true = offen); false = kein fertiger Schlot */
    setVent: (socket: number, open: boolean) => sim.toggleVent(socket, open),
    /** M9 18: Steigstoß jetzt (Vorwarnung läuft) an Säule id bzw. der ersten ruhenden; Rückgabe = Säulen-ID ('' = keine) */
    forcePulse: (id?: string) => sim.ember.forcePulse(id),
    /** M9 18: Steigfund jetzt (laufende Fahrt) */
    spawnUpdraft: () => {
      if (!voyage.forceEvent('updraft')) return false;
      handleVoyageEvents();
      return true;
    },
    /** M9 18: Steigfund-Bündel an den Haken (ohne Flug) */
    hookUpdraft: () => {
      ensureUpdraft();
      if (!updraft.active || !updraft.open) return false;
      updraft.hooked.push(updraft.part!.id);
      return true;
    },
    /** M9: Musik – aktuelle Lead-Stimme */
    musicLead: () => sfx.musicLead,
    /** M7 16: Sturmgut jetzt (laufende Fahrt) */
    spawnCargo: () => {
      if (!voyage.forceEvent('cargo')) return false;
      handleVoyageEvents();
      return true;
    },
    /** M7 16: Bündel i an den Haken (ohne Flug) */
    hookCargo: (i: number) => {
      ensureCargo();
      const q = cargo.parts[i];
      if (!cargo.active || !q || !cargo.open(i) || cargo.hooked.length >= GL.snag.max) return false;
      cargo.hooked.push(q.id);
      return true;
    },
    /** M5 14: Ereignis auf dem laufenden Teilstück jetzt */
    forceEvent: (kind: string) => {
      const k = EVENT_KINDS.find((q) => q === kind);
      if (!k || !voyage.forceEvent(k)) return false;
      handleVoyageEvents();
      return true;
    },
    /** M5 14: Fahrthebel (Stufe; freigeschaltet ab Mission 3 – Debug setzt ihn unabhängig davon) */
    setDrive: (stage: string) => { const st = DRIVE_STAGES.find((q) => q === stage); if (!st) return false; voyage.drive = st; return true; },
    /** M5 14: Treibgut i an den Haken (ohne Flug) */
    snagDrift: (i: number) => {
      if (!activeEvent('wreck')) return false;
      ensureWreck();
      const d = wreck.parts.filter((p) => p.kind === 'drift')[i];
      if (!d || !wreck.open(wreck.index(d.id)) || wreck.hooked.length >= GL.snag.max) return false;
      wreck.hooked.push(d.id);
      return true;
    },
    /** M5 14: Tausch-Tafel öffnen (wie „Handeln“) bzw. Zeile antippen */
    traderOpen: () => openTrader(),
    traderTap: (row: number) => { if (!menu.open || menu.socket !== TRADER) return false; menu.hovered = row; execMenuRow(row); return true; },
    /** M5 14: wie „Weiterfahren“ (Rückfrage: 'confirm'; zweiter Aufruf mit confirm: true bestätigt) */
    continueTrip: (opts: { confirm?: boolean } = {}) => doContinue(!!opts.confirm),
    /** Herzstein-Menü öffnen (Debug, ohne Weg) */
    heartMenuOpen: () => { openHeartMenu(); return menuRowsCache.map((r) => r.id); },
    heartTap: (row: number) => { if (!menu.open || menu.socket !== HEART_MENU) return false; menu.hovered = row; execMenuRow(row); return true; },
    // ----- M4 -----
    learnKniff: (id: string, n = 1) => (isKniffId(id) ? sim.learnKniff(id, n, 'debug') : 0),
    completeKniff: (id: string, n = 1) => {
      if (!isKniffId(id)) return 0;
      if (sim.progress.learned[id] < sim.progress.done[id] + n) sim.progress.learn(id, sim.progress.done[id] + n - sim.progress.learned[id]);
      const p = player.position;
      const got = sim.completeKniff(id, n);
      sim.applyProgress(p.x, p.z);
      timeCtl.configureReserve(sim.reserveMax, sim.reserveRegen);
      return got;
    },
    startKniff: (id: string) => (isKniffId(id) ? sim.startKniff(id) : false),
    cancelKniff: () => sim.cancelKniff(),
    kniffIds: () => [...KNIFF_IDS],
    workbenchOpen: () => {
      if (mode !== 'foot' || player.dead) return false;
      if (menu.open) closeMenu();
      return openWorkbench();
    },
    workbenchTap: (row: number) => { if (!menu.open || menu.socket !== WORKBENCH) return false; menu.hovered = row; execMenuRow(row); return true; },
    vaultGive: (key: string, n = 1) => {
      const k = parseRelicKey(key);
      if (!k) return 0;
      return sim.vault.add(relicKey(k.type, k.variant), n);
    },
    viewStoreToggle: () => { input.simulate(TOUCH_CODES.storeToggle, true); releaseNext.push(TOUCH_CODES.storeToggle); },
    vaultTap: (slot: number) => { const c = TOUCH_CODES.belt + (slot + 1); input.simulate(c, true); releaseNext.push(c); },
    findKniff: (id: string) => { const f = PF.finds.find((q) => q.id === id || q.kniff === id); return f ? sim.collectFind(f.id) : false; },
    finds: () => findPoints.map((f) => ({ ...f, found: sim.progress.found.includes(f.id) })),
    startMission: (id: string) => {
      if (!isMissionId(id)) return false;
      // R2: wie im Spiel beginnt eine Mission erst nach dem Sieg in den Missionen davor (sonst fällt der Speicherstand beim Laden zurück)
      const order = TUNING.missions.order, k = order.indexOf(id as MissionId);
      for (let i = 0; i < k; i++) if (!sim.missionsWon.includes(order[i])) sim.missionsWon.push(order[i]);
      startMission(id);
      return true;
    },
    /**
     * M7 (Tests T2/TT1): Mission per Debug gewonnen – alle Missionen bis id in missionsWon, Mission id im Zustand „gewonnen“, Insel liegt am
     * Ziel-Wegpunkt der Mission (m3: Stille Bucht), besucht; Fahrthebel ab Mission 3. Keine Fahrt.
     */
    winMission: (id: string) => {
      if (!isMissionId(id)) return false;
      const order = TUNING.missions.order, k = order.indexOf(id);
      if (voyage.trip) voyage.arrive();
      voyage.events.length = 0;
      mission.begin(id);
      mission.setPhase('won');
      for (const m of order.slice(0, k + 1)) if (!sim.missionsWon.includes(m)) sim.missionsWon.push(m);
      const leg = TUNING.travel.legs.find((q) => q.mission === id);
      const node = (leg ? leg.b : TUNING.travel.nodes.find((n) => n.mission === id)!.id) as NodeId;
      const path: NodeId[] = id === 'm1' ? ['A'] : id === 'm2' ? ['A', 'B', 'D'] : id === 'm6' ? ['A', 'B', 'D', 'E', 'G', 'H', 'I', 'J'] : id === 'm7' ? ['A', 'B', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L'] : id === 'm8' || id === 'm9' ? ['A', 'B', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L', 'M'] : id === 'm10' ? ['A', 'B', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'] : ['A', 'B', 'D', 'E'];
      // M9 2.1: Sieg in Mission 5 schaltet Kapitel 2 frei
      if (sim.missionsWon.includes('m5') && !sim.campaign.chapter2.unlocked) { sim.campaign.chapter2.unlocked = true; sim.campaign.chapter2.pulseSeen = false; }
      for (const n of path) if (!voyage.visited.includes(n)) voyage.visited.push(n);
      voyage.node = node;
      if (k >= order.indexOf('m3')) voyage.driveUnlocked = true;
      anchors.update(voyage, null, carry);
      saveDirty = true;
      return true;
    },
    /** M5 Etappe 3: Hebel-Stufe und Passage-Zustand (Tor, Fahrzeit, entfallene Wellen) */
    passageState: () => {
      const tr = voyage.trip, p = sim.mission.passage;
      return { drive: voyage.drive, unlocked: voyage.driveUnlocked, dist: tr?.dist ?? -1, gate: tr?.gate ?? -1, passage: !!tr?.passage, speed: tr?.speed ?? 0, supply: tr?.supply ?? 1, demand: tr?.demand ?? 0, time: p?.time ?? -1, skipped: p ? [...p.skipped] : [], scenery: passageScenery.visible, sails: sim.progress.done.sail,
        /** M5 25: Torwache – Stufe und Räuber bei jetziger Fahrzeit bzw. am Tor (gateT) */
        guard: { grown: gateGrowth(p?.gateT ?? p?.time ?? 0), size: gateSize(gateGrowth(p?.gateT ?? p?.time ?? 0)), gateT: p?.gateT ?? -1 } };
    },
    combatShots: () => combat.shots.filter((q) => q.alive).map((q) => ({ x: q.x, y: q.y, z: q.z, source: q.source })),
    bombs: () => combat.bombs.filter((q) => q.alive).map((q) => ({ x: q.x, y: q.y, z: q.z, vx: q.vx, vy: q.vy, vz: q.vz })),
    /** M4: Bombe ohne Bomber (Hagelturm-Tests); y Standard: Bomber-Flughöhe über dem Herzstein */
    dropBomb: (o: { x: number; z: number; y?: number; vx?: number; vz?: number }) => combat.dropBombAt(o.x, o.y ?? combat.heartTop + TUNING.enemies.bomber.altitude, o.z, o.vx ?? 0, o.vz ?? 0, sim.mission.phase === 'attack' ? mission.wave : 0),
    /** M8 Runde 11 (Aufnahmen): Fracht-Schirme an (x, y, z) abwerfen */
    chuteTest: (x: number, y: number, z: number) => { carrierView.dropChutes(x, y, z, () => 0.5); return true; },
    /** M8 Runde 12 (Aufnahmen): Wrack ('wreck') bzw. Krämerfloß ('trader') am Ankerplatz fest zeigen, '' = zurück; Rückgabe Lage */
    eventShow: (kind: '' | 'wreck' | 'trader', seed = 4242) => {
      eventDebug = kind;
      eventView.hideWreck(); eventView.showRaft(false);
      if (kind === 'wreck') { eventView.showWreck(seed); eventView.placeWreck(0, 0); const p = eventView.wreckPos; return [p.x, p.y, p.z]; }
      if (kind === 'trader') { eventView.showRaft(true); eventView.placeRaft(0, 0, 0); const p = eventView.raftPos; return [p.x, p.y, p.z]; }
      return null;
    },
    hailShells: () => combat.hailShells.filter((q) => q.alive).map((q) => ({ x: q.x, y: q.y, z: q.z, fuse: q.fuse, socket: q.socket })),
    tuning: TUNING,
  };
}

/** Auf dem Smartphone: Vollbild und Querformat (wo der Browser es erlaubt). */
/** Hängt die volle Ereignisliste gegen die leere Ersatzliste aus, verarbeitet sie und gibt sie geleert als neue Ersatzliste zurück. */
function drainEvents<T>(src: { events: T[] }, spare: T[], fn: (e: T) => void): T[] {
  const evs = src.events;
  src.events = spare;
  for (let i = 0; i < evs.length; i++) fn(evs[i]);
  evs.length = 0;
  return evs;
}

function enterFullscreenLandscape() {
  const el = document.documentElement;
  const req = el.requestFullscreen?.bind(el);
  if (!req || document.fullscreenElement) return;
  req({ navigationUI: 'hide' })
    .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => { /* iOS/Desktop: kein Vollbild/Lock – egal */ });
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('error');
  if (el) { el.textContent = 'Fehler beim Start: ' + (e?.message ?? e); el.style.display = 'block'; }
});
