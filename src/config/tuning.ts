/**
 * Alle Spielwerte an einem Ort. Einheiten: Meter, Sekunden, Grad (wo angegeben).
 * Änderungen nach Playtests hier vornehmen – nie als Magic Numbers im Code.
 */
/**
 * Mooszahn: Seed, Radius, Plateau, Tiefe, kürzester Kante-zu-Kante-Abstand zur Heimatinsel (m), Höhe relativ zur Heimatinsel
 * (negativ = tiefer). Gemeinsam für neighborIsland und die Ankerinsel von Wegpunkt A (M5 4.5: bitgleich).
 */
const MOOSZAHN = { seed: 41, radius: 12, plateau: 1.0, depth: 14, edgeGap: 12, yOffset: -4 } as const;

export const TUNING = {
  physics: {
    fixedStep: 1 / 60,
    gravity: -24,
  },
  player: {
    /** M10: Darstellungsmaßstab des Figurmodells (Modell 1,75 m × 0,8 = 1,40 m, gleichmäßig; Füße bleiben auf dem Kapselboden) */
    modelScale: 0.8,
    /** M10: Kapsel 1,40 m (vorher 0,35 / 0,55 = 1,80 m) */
    radius: 0.28,
    halfHeight: 0.42,
    /** M10: Querung der Heimatinsel 15 s gehen / 10 s Sprint (vorher 5,2 / 8,5) */
    walkSpeed: 3.6,
    sprintSpeed: 5.6,
    /** Zeit von 0 auf Zielgeschwindigkeit am Boden */
    accelTime: 0.12,
    /** Zeit von voller Geschwindigkeit auf 0 am Boden */
    decelTime: 0.08,
    /** Anteil der Bodenkontrolle in der Luft (0..1) */
    airControl: 0.6,
    /** M10: 0,9 Figurhöhen wie bisher (vorher 1,6) */
    jumpHeight: 1.25,
    coyoteTime: 0.1,
    jumpBuffer: 0.12,
    turnSpeedDeg: 720,
    respawnDelay: 3,
    killY: -80,
    /** Startpunkt auf der Heimatinsel (x/z) und Höhe über dem Boden beim Erscheinen */
    spawnX: 0,
    spawnZ: 6,
    spawnLift: 2,
    /** Kleine Abwärtsgeschwindigkeit am Boden, damit der Charakter-Controller Bodenkontakt/Rutschen erkennt (m/s) */
    groundStick: 0.6,
    /** Rapier-Charakter-Controller */
    controller: {
      /** Hautabstand zur Geometrie */
      offset: 0.02,
      /** M10: im Verhältnis der Figur, nicht unter 0,38 (Wurzeln, Plankenkanten) */
      autostepMaxHeight: 0.38,
      autostepMinWidth: 0.25,
      snapToGround: 0.3,
      maxSlopeClimbDeg: 50,
      minSlopeSlideDeg: 55,
      /** Bewegt sich der Spieler nach oben weniger als dieser Anteil der gewünschten Strecke, gilt die Decke als getroffen */
      ceilingHitRatio: 0.5,
    },
    /** Optik: Lauf-Wippen und Vorlage */
    /** M10: Schrittweite × 0,8 (Frequenz je m ÷ 0,8, Wippen × 0,8), gleiche Sprint-Vorlage bei weniger Tempo */
    walkBobFreq: 2.75,
    walkBobHeight: 0.048,
    walkBobFullSpeed: 2.2,
    leanPerSpeed: 0.02,
    leanMax: 0.15,
  },
  jetpack: {
    /** Beschleunigung nach oben (zusätzlich zur Schwerkraft wird diese kompensiert) */
    thrust: 34,
    /** M10: ruhigeres Steigen bei gleichem Steigweg (≈ 13 m: 5 m/s × 2,67 s; vorher 6 / 0,45) */
    maxRiseSpeed: 5,
    fuelMax: 1,
    burnPerSec: 0.375,
    regenPerSec: 0.35,
    /** Verzögerung, bevor sich Treibstoff am Boden wieder auflädt */
    regenDelay: 0.4,
    /** Halten von Sprung ab dieser Zeit in der Luft aktiviert das Jetpack */
    holdThreshold: 0.15,
  },
  camera: {
    /** M10: 60° (vorher 62); im Hochformat siehe portrait */
    fovFoot: 60,
    fovTurret: 55,
    fovTurretZoom: 30,
    /** M10: weiter weg und etwas höher (Pivot 0,8 m über dem Kopf), Figur näher an der Bildmitte (vorher 5,2 / 1,6 / 0,6) */
    distance: 7.6,
    height: 1.5,
    shoulder: 0.45,
    /**
     * M10: Hochformat (Seitenverhältnis < 1): vertikales FOV = max(Basis, 2·atan(tan(minHFov/2) / Seitenverhältnis)), aber
     * höchstens maxVFov; gilt für Lauf- und Gleiterkamera (Basis fovFoot bzw. glider.fov). Abstand zu Fuß × distanceMul
     * (Spezifikation 1,0; gemessen 8,8 % Bildanteil hochkant – 0,95 bringt A3 in 9–12 % bei ≥ 6,3 m Sichtbreite).
     */
    portrait: { minHFovDeg: 46, maxVFovDeg: 85, distanceMul: 0.95 },
    /** M10: Neigung in Ruhestellung (Start, Respawn, Neubeginn, Aussteigen aus Turm und Gleiter; rad, ≈ −15°) */
    restPitch: -0.26,
    minPitchDeg: -60,
    maxPitchDeg: 70,
    /** Federhärte der Kameraverfolgung (höher = straffer) */
    followSharpness: 14,
    transitionTime: 0.35,
    mouseSensitivity: 0.0022,
    gamepadSensitivity: 2.8,
    invertY: false,
    /** Abstand zu Hindernissen beim Kamera-Raycast und Mindestabstand zur Figur */
    collisionPadding: 0.3,
    minDistance: 0.6,
    /** Kamera hinter/über dem Turm-Drehpunkt (m), normal und mit Zoom */
    turretOffsetUp: 2.0,
    turretOffsetBack: 6.0,
    turretZoomOffsetUp: 1.2,
    turretZoomOffsetBack: 2.6,
    /** Glättung der FOV-Annäherung außerhalb von Übergängen */
    fovSharpness: 10,
    /** Rückstoß-Kick (Abklingrate 1/s) und Screen Shake */
    kickDecay: 14,
    shakeDecay: 6,
    /** maximaler Zitterwinkel bei voller Shake-Stärke (rad) */
    shakeAngle: 0.03,
    shakePerShot: 0.12,
    shakePerHit: 0.2,
    /**
     * Baumkronen zwischen Kamera und Figur bzw. sehr nah an der Kamera werden durchsichtig statt die Kamera zu
     * verkürzen (kein Springen der Kamera): Krone als Kugel, verdeckt bei Abstand zur Sichtlinie < Radius + margin (m)
     * oder Abstand zur Kamera < Radius + near (m). Ausblenden auf minOpacity in fadeTime s (Echtzeit), in Stufen
     * fadeLevels (vorab erzeugte Materialien, mobilgerät-tauglich). Sichtlinien-Ziel: Figurmitte + targetHeight (m, etwa Brust).
     */
    crownFade: { margin: 0.35, near: 1.2, minOpacity: 0.22, fadeTime: 0.18, fadeLevels: [0.75, 0.5, 0.22] as readonly number[], targetHeight: 0.4 },
  },
  turret: {
    /** Horizontale Reichweite zum Besetzen, gemessen vom Sockelrand (baseRadius) */
    interactRange: 2.6,
    /** Bezugsradius des Sockels für die Reichweite */
    baseRadius: 1.4,
    /** Maximale Höhendifferenz Füße ↔ Sockelfuß zum Besetzen */
    interactMaxHeight: 2.5,
    /** Höhe des Dreh-/Kamerapunkts über dem Sockelfuß */
    pivotHeight: 2.2,
    /** Aussteigen: Abstand hinter dem Turm und Luft über dem Gelände */
    exitDistance: 2.4,
    exitClearance: 0.15,
    maxYawSpeedDeg: 110,
    maxPitchSpeedDeg: 80,
    /** Trägheit: Zeitkonstante, mit der der Turm seine Drehrate aufbaut */
    inertia: 0.06,
    /**
     * Verstärkung Winkel­fehler → Wunsch-Drehrate (1/s). Ausgelegt auf Dämpfung ζ ≈ 0,8:
     * ζ = 1 / (2·√(aimGain·inertia)) → aimGain = 1 / (4·0,8²·0,06) ≈ 6,5
     */
    aimGain: 6.5,
    minPitchDeg: -25,
    maxPitchDeg: 55,
    /** Mittlerer Schussabstand (≈ 9,1 Schuss/s); wird nicht auf 60-Hz-Schritte gerundet */
    fireInterval: 0.11,
    projectileSpeed: 140,
    projectileLife: 2.2,
    /** Sinkrate der Geschosse (m/s²) */
    projectileGravity: 2,
    /** 38 Schüsse bis Überhitzung → 37 · 0,11 s ≈ 4,07 s Dauerfeuer (A13: 4,0 ± 0,5 s) */
    heatPerShot: 0.027,
    /** Abkühlung erst, wenn so lange nicht gefeuert wurde */
    coolDelay: 0.35,
    /** 0,35 s + (1 − 0,35) / 0,65 = 1,35 s bis feuerbereit nach Überhitzung (A13: ≤ 1,5 s) */
    coolPerSec: 0.65,
    /** Unter diesem Wert ist ein überhitzter Turm wieder feuerbereit */
    overheatRecover: 0.35,
    recoilKickDeg: 0.6,
    /** Rohr-Rücklauf: Weg (m) und Rückstellrate (1/s) */
    recoilDistance: 0.25,
    recoilReturn: 6,
    aimSensitivity: 0.0018,
    /** M3: Schaden je Geschosstreffer (bemannt wie automatisch) */
    damage: 10,
    /** M3: Zielhilfe bemannt mit Gamepad/Touch – Geschosse werden in diesem Kegel zum nächsten Gegner gelenkt (Grad) */
    aimAssistDeg: 2,
  },
  targets: {
    count: 7,
    respawnTime: 4,
    radius: 1.1,
    orbitMin: 45,
    orbitMax: 110,
    /** Trefferradius = radius · hitRadiusFactor (etwas großzügiger als das Modell) */
    hitRadiusFactor: 1.25,
  },
  touch: {
    /** Radius des virtuellen Sticks in px; Auslenkung darüber hinaus wird gekappt */
    stickRadius: 62,
    /** Tote Zone des Sticks (Anteil 0..1) */
    stickDeadzone: 0.12,
    /** Ab dieser Auslenkung (0..1) wird automatisch gesprintet */
    sprintThreshold: 0.92,
    /** Blickdrehung pro Pixel Wischen (Radiant) – zu Fuß */
    lookSensitivity: 0.0058,
    /** Zielen pro Pixel Wischen (Radiant) – im Turm, feiner */
    aimSensitivity: 0.0034,
    /** Anteil der Bildschirmbreite links, der den Stick startet */
    stickZone: 0.45,
    /** M3: Stick im Gleiter – Auslenkung × Faktor (ganz ausgelenkt = volle Rate) */
    gliderSensitivity: 1,
    /**
     * M6 (Stufe 2) Knopfgröße > 100 %: Höhe der rechten Spalte + Daumenfeld = base + perScale · Größe (px, aus style.css:
     * Kontextknopf oben 58 + Abstand 8 + Sprung unten 26 + Abstand 14; Höhen 48 + 52 + 62 + 88); passt das nicht → „tight“
     */
    tight: { base: 106, perScale: 250, margin: 4 },
  },
  /**
   * M2 – Aufbau (docs/specs/M2-aufbau.md). Nur Daten; Logik liegt in den Systemen.
   * Energie in „E“, Raten in E/s, Zeiten in s, Winkel in Grad (Polarkoordinaten: atan2(z, x)).
   */
  energy: {
    /** Speicherstand bei frischem Spielstand */
    startStored: 60,
    /** Grundspeicher der Insel (ohne Generator) */
    baseCapacity: 100,
    /** Grundstrom der Insel – verhindert jede Sackgasse */
    baseIncome: 0.5,
    /** Zeitkonstante der geglätteten Bilanzanzeige (+x/s) */
    balanceSmoothing: 1.0,
    /** Unter diesem Speicherstand gilt die Insel als „leer“ (Flaute) */
    emptyEpsilon: 0.01,
    /**
     * M3.1: Vorrang im Kampf (Spezifikation M3-1 4). Drei Kreise; einer hat Vorrang, die anderen folgen in fester Reihenfolge
     * Abwehr → Schild → Wartung. Schwellen gelten nur im Kampf (warning/attack); in Ruhe ziehen alle bis 0 (M2-Verhalten).
     */
    priority: {
      /** Standard-Stellung; Reihenfolge der übrigen Kreise */
      default: 'defense' as EnergyCircle,
      order: ['defense', 'shield', 'maintenance'] as readonly EnergyCircle[],
      /** Schwelle je Rang (Anteil der Kapazität) und Gewicht für die Einnahme-Teilung */
      floors: [0, 0.15, 0.35] as readonly number[],
      weights: [3, 2, 1] as readonly number[],
      /** zweckgebundenes Guthaben je gedrosseltem Kreis (E, ≥ ein Schuss); zugleich Grenze der vorgestreckten Schild-Dämpfung (Schuld, ≥ eine Bombe bei halber Versorgung 1,5 E) */
      creditCap: 2,
      /** Vorwarnung ab Prognose (s Sim), nur bei Bilanz unter warnNet (E/s); Erholung bei Schwelle + Hysterese (Anteil der Kapazität) */
      warnEta: 10, warnNet: -0.1, warnHysteresis: 0.02,
      /** Vorwarnung erlischt erst, wenn die Prognose warnClearHold s (Sim) lang über warnEtaClear liegt oder fehlt – kein Flackern */
      warnEtaClear: 12, warnClearHold: 1.5,
      /** Prognose (Nachbesserung): erwarteter Schussbedarf der Türme mit Ziel fällt mit dieser Zeitkonstante (s Sim), steigt sofort */
      warnShotFall: 15,
      /**
       * Prognose vor dem Kontakt: Türme ohne Ziel melden ihren vollen Schussbedarf ab der geschätzten Ankunft des nächsten Gegners
       * (Abstand jenseits der Reichweite / Geschwindigkeit, mindestens warnMinApproachSpeed m/s)
       */
      warnMinApproachSpeed: 5,
      /**
       * Stufe 2 der Vorwarnung (Ticken + Anzeige „Speicher leer in“; Spezifikation 6.4.2): Prognose aus den Kampf-Mittelwerten
       * (Mittel über mindestens warnAvgMinT s Sim) und dem Dauerverbrauch (Kuppeln, Wartung). Anflug bzw. laufende Salve zählen
       * nur, wenn ein Gegner in ≤ warnArriveMax s eintrifft und die erschienenen Gegner mehr als Reserve / warnNeedMargin brauchen:
       * Bedarf = Trefferpunkte · Abnahme des Speichers je abgebautem Trefferpunkt im Kampf (Vorgabe warnNeedPerHp E/TP für die
       * ersten warnNeedPriorHp TP). Nach einer Drosselung tickt Stufe 2 desselben Kreises bis zum Wellenende nicht mehr (außer
       * nach einem Vorrang-Wechsel; Nachbesserung 2, F2).
       * Angezeigte Zahl (F1): nur aus der gemessenen Prognose, fällt höchstens 1 s je s, steigt nie; weicht die Prognose um mehr
       * als warnShowJump s ab (gemessen höher oder Salven-Prognose tiefer), wechselt die Anzeige bis zum Ende der Stufe-2-Phase auf
       * die Textform („wird knapp“).
       */
      warnAvgMinT: 10, warnArriveMax: 8, warnNeedPerHp: 0.15, warnNeedPriorHp: 200, warnNeedMargin: 0.5, warnShowJump: 5,
      /** Glättung des Kuppel-Versorgungsgrads (s): Anstieg; Abfall (Nachklingen, M3.1 Nachtrag) */
      supplySmoothing: 0.5,
      supplyFall: 1.5,
      /** Glättung von Bedarf und Zuteilung je Kreis (s) – Grundlage der Einnahme-Teilung und der Anzeige */
      demandSmoothing: 0.5,
      /** Bedarf unter diesem Wert (E/s) gilt als „kein Bedarf“ */
      demandMin: 0.02,
      /** Hinweis „[T] Zeitlupe · [V] Vorrang“: einmal je Mission, Dauer (s Echtzeit) */
      hintTime: 4,
      /** Toast beim Umschalten (s Echtzeit), Kerben-Bewegung (s Echtzeit) */
      switchToastTime: 1.2, notchMoveTime: 0.2,
      /** Drossel-Klang je Kreis höchstens alle … s (Echtzeit) */
      soundCooldown: 2,
      /** Ticken der Vorwarnung (Hz, Echtzeit) */
      tickHz: 2,
      /** Touch: Deckkraft der Weiche in Turm/Gleiter, volle Deckkraft nach Berührung (s Echtzeit); Tippziel (px) – als CSS-Variablen gesetzt */
      touchDimOpacity: 0.8, touchFullTime: 2, touchTargetPx: 40,
      /** Kuppel flackert unter diesem Versorgungsgrad */
      flickerBelow: 0.5,
    },
  },
  /** M3.1: Wartung (Spezifikation M3-1 3) */
  maintenance: {
    /** Auto-Wartung in Ruhe; Herzstein ist nie dabei (3.2, nur ausdrücklich) */
    autoInCalm: true,
    /** Herz-Erinnerung in Ruhe erst ab diesem Schaden (HP) – kein Hinweis für Rundungsreste */
    heartRemindMinDamage: 0.5,
    /** automatische Aufträge warten im Kampf, außer bei Vorrang „Wartung“ */
    holdAutoInCombat: true,
    /** Halten am Steg für ausdrücklichen Gleiter-Auftrag (s Echtzeit, wie Gebäudemenü) */
    holdTime: 0.35,
    /** Figur so nah am Herzstein (m, ab Mittelpunkt horizontal): Tippen aufs Medaillon öffnet das Menü */
    heartMedalRange: 2.6,
  },
  wind: {
    /** wind(t) = clamp(mean + slowAmp·sin(2πt/slowPeriod) + fastAmp·sin(2πt/fastPeriod + fastPhase), min, max) */
    mean: 0.7,
    slowAmp: 0.2,
    slowPeriod: 47,
    fastAmp: 0.1,
    fastPeriod: 13,
    fastPhase: 1.3,
    min: 0.4,
    max: 1.0,
    /** Richtung, AUS der der Wind weht (Grad, atan2(z, x)); alle Windräder drehen sich dorthin */
    fromDeg: 250,
  },
  build: {
    /** Sockel auf der Heimatinsel; prebuilt = fertiges Gebäude bei frischem Spielstand */
    sockets: [
      { id: 0, x: 11.0, z: -9.0, prebuilt: 'turret' },
      { id: 1, x: -12.0, z: 6.0, prebuilt: 'turret' },
      { id: 2, x: 13.52, z: 3.62, prebuilt: null },
      { id: 3, x: 5.92, z: 12.69, prebuilt: null },
      { id: 4, x: -4.79, z: 13.16, prebuilt: null },
      { id: 5, x: -13.16, z: -4.79, prebuilt: null },
      { id: 6, x: -5.92, z: -12.69, prebuilt: null },
      { id: 7, x: 3.62, z: -13.52, prebuilt: null },
    ],
    /** Steinscheibe des Sockels */
    socketRadius: 1.6,
    socketHeight: 0.3,
    /** Deko (Bäume/Felsen) hält diesen Abstand zur Sockelmitte */
    socketClearRadius: 4.5,
    /** Reichweite wie beim Turm: horizontal ab Bezugsradius, plus Höhendifferenz */
    interactRange: 2.6,
    interactBaseRadius: 1.4,
    interactMaxHeight: 2.5,
    /**
     * E / Y so lange halten → Gebäudemenü an Turm/Pylon (dort ist E-Tippen = Benutzen).
     * Bleibt gültig (Spezifikation 5.5), früher: Radialmenü.
     */
    menuHoldTime: 0.35,
    /** Glut-Abriss: zweite Bestätigung muss innerhalb dieser Zeit kommen (s, Echtzeit) */
    glutConfirmTime: 3,
    /** Abriss eines fertigen Gebäudes */
    demolishTime: 2.0,
    /** Anteil der Baukosten, der beim Abriss zurückkommt */
    demolishRefund: 0.5,
    /** Anteil der bereits verbauten Energie, der bei Bauabbruch zurückkommt */
    cancelRefund: 0.5,
    /** Kristall-Relikt kehrt nach Zerstörung nach dieser Zeit ins Inventar zurück */
    crystalReturnTime: 20,
    /** Spieler wird bei Fertigstellung so weit hinter den Gebäuderand geschoben */
    pushOutMargin: 0.5,
    /** Schwebende Sockel-Raute über leeren Sockeln bis zu dieser Entfernung */
    markerRange: 25,
    /** Gebäude-HP-Leiste in dieser Entfernung (oder wenn beschädigt) */
    hpBarRange: 8,
    /** Gerüst wächst in so vielen Stufen */
    scaffoldStages: 4,
    /** Überschwingen beim Erscheinen einer Baustufe: Skalierung 1 → popScale → 1 in popTime (s, Simulationszeit) */
    popScale: 1.08,
    popTime: 0.15,
    /** Staubring bei Fertigstellung: Dauer (s) und Endradius (m) */
    dustTime: 0.8,
    dustRadius: 3.2,
    /** Fortschrittsring über Baustellen bis zu dieser Entfernung (m) */
    progressRange: 40,
    /** Bretter-Partikel bei Zerstörung */
    debrisCount: 14,
    debrisLife: 1.4,
    /** Hammerschlag-Intervall beim Bau (± Zufall) */
    hammerInterval: 0.45,
    hammerJitter: 0.12,
    /** Draufsicht-Bauansicht (Spezifikation 5.3). Kamera-/UI-Zeiten laufen in Echtzeit (nicht mit timeScale). */
    view: {
      /** Kamera-Ziel = Heimatinselmitte; Kamera so hoch darüber (m) */
      height: 36,
      /** Neigung nach unten (90 = senkrecht); leicht schräg, damit Gebäude lesbar bleiben */
      pitchDeg: 68,
      /** Kamera-Gierwinkel bleibt der der Fußkamera beim Öffnen (Orientierung bleibt erhalten); Kamera-Ziel wird um so viel zur Figur hin verschoben (Anteil 0..1) */
      focusTowardPlayer: 0.25,
      fov: 50,
      /** Kamera-Übergang Fuß ↔ Draufsicht, ease-in-out (s, Echtzeit) */
      transitionTime: 0.6,
      /** Bauansicht nur, wenn die Figur horizontal höchstens so weit außerhalb des Heimatinsel-Rands ist (m) */
      islandMargin: 1.0,
      /** Figur blockiert einen Sockel, wenn ihr Abstand zur Sockelmitte < socketRadius + player.radius + Wert (m) */
      playerBlockMargin: 0.2,
      /** Maus: virtueller Cursor (rohe Deltas, px); gewählt wird der nächste wählbare Sockel innerhalb dieses Bildschirmradius */
      cursorSnapPx: 90,
      /** Gamepad: Stick-Auslenkung, ab der ein Sockel in Stickrichtung gewählt wird; Wiederholsperre */
      stickDeadzone: 0.55,
      stickRepeat: 0.25,
      /** Touch: Mindest-Trefferradius eines Sockels auf dem Bildschirm (px) */
      touchHitPx: 44,
      /** Deckkraft der Geister-Vorschau auf dem gewählten Sockel */
      ghostOpacity: 0.45,
      /** Alle Sockel müssen innerhalb dieses Anteils des Bildes liegen (NDC), sonst wird die Kamera angehoben; Schrittweite und Obergrenze (m) */
      fitMargin: 0.9,
      fitStep: 1,
      fitMaxHeight: 140,
      /**
       * Freier Bildbereich (NDC, y nach oben) für die Sockel – oben Energieleiste, unten Infofeld und Gürtel (Desktop),
       * oben Gürtel, unten Infofeld/Knöpfe (Touch). Das Kamera-Ziel wird dafür entlang der Blickrichtung verschoben
       * (Schritt/Grenze in m); erst wenn das nicht reicht, steigt die Kamera.
       */
      safeDesktop: { top: 0.84, bottom: -0.38, side: 0.92 },
      /**
       * Touch (B13): statt eines festen Bildfelds passt fitViewPx die Kamera an die tatsächlichen Bedienflächen an –
       * Sockel-Marker (Radius touchMarkerPx inkl. Hervorhebung, Abstand touchEdgePx zum Bildrand) dürfen kein Bedienelement
       * berühren; Gürtel/Infofeld dürfen den Inselrand überdecken.
       */
      touchMarkerPx: 20,
      touchEdgePx: 2,
      fitShiftStep: 0.5,
      fitMaxShift: 24,
      /** Touch-Einpassen: zusätzlich quer zur Blickrichtung verschieben (Schritt/Grenze in m) */
      fitSideStep: 1,
      fitMaxSide: 12,
      /** Sockel-Radius (m), der beim Einpassen ins Bild zusätzlich berücksichtigt wird */
      fitSocketPad: 1.8,
      /** Abdunklung von Wasser/Himmel am Bildrand in der Bauansicht (0..1) */
      planDarken: 0.3,
      /** Pulsieren freier Sockelringe (Hz, Echtzeit) und Höhe/Frequenz des schwebenden Pfeils */
      pulseHz: 1,
      arrowHeight: 4.2,
      arrowBobAmp: 0.3,
      arrowBobHz: 1.2,
      /** Ablehnung (Sockel/Relikt) – Wackeln des Infofelds (s, Echtzeit) */
      denyShakeTime: 0.2,
      /**
       * Zeit beim Öffnen: 'combat' = automatisch Zeitlupe nur, wenn Gegner aktiv (ab M3; in M2 nie),
       * 'always' = immer Zeitlupe, 'never' = Tempo bleibt. Beim Schließen wird ein automatisch gesetztes Tempo zurückgenommen.
       */
      autoSlow: 'combat' as 'combat' | 'always' | 'never',
      /** Nach dem Bestätigen offen bleiben (für mehrere Bauten am Stück) statt zur Fußkamera zurückzukehren */
      stayOpenAfterBuild: false,
    },
    /** Gebäudemenü an bestehenden Gebäuden (Spezifikation 5.5) */
    buildingMenu: {
      /** Zeilenhöhe (px), Touch mindestens 48 */
      rowPx: 40,
      rowPxTouch: 48,
      /** Menü schließt, wenn die Figur weiter als interactRange + Wert vom Sockel entfernt ist (m) */
      closeExtraRange: 1.0,
      openTime: 0.12,
      /** Ausgegraute Zeile wackelt so lange (s, Echtzeit) */
      denyShakeTime: 0.2,
    },
    /** Reparieren (Spezifikation 5.5) – in M2 nur nach debug damage() relevant */
    repair: {
      /** wiederhergestellte HP pro Sekunde (Simulationszeit) */
      hpPerSec: 30,
      /** Kosten = Anteil · Baukosten · (fehlende HP / max HP); Energie wird wie beim Bau laufend gezogen */
      costFraction: 0.5,
    },
    /** Glut-Varianten: Multiplikatoren auf die Kristall-Werte */
    glut: {
      outputMul: 1.5,
      turretHeatMul: 0.7,
      turretHpMul: 1.5,
      pylonRadiusMul: 1.3,
      /** M4: Glut-Truhenhaus (nur Daten) und Glut-Hagelturm */
      vaultHpMul: 1.5,
      hailHpMul: 1.5,
      /** M7 5.2: Glut-Blitzfänger × 1,5 HP (Fangradius über pylonRadiusMul, Ladungen glutCharges) */
      rodHpMul: 1.5,
      /** M9 6.2: Glut-Steigschlot (Stufe 2) */
      ventOutputMul: 1.375,
      ventHpMul: 1.5,
    },
    buildings: {
      windmill: {
        cost: 20, buildTime: 6, hp: 150,
        /** Erzeugung = output · wind(t) */
        output: 1.5,
        /** Rotor-Winkelgeschwindigkeit = rotorSpeed · wind(t) (rad/s) */
        rotorSpeed: 2.4,
        /** Kopf dreht sich zum Wind (°/s) */
        yawFollowDegPerSec: 30,
        /** Flattern der Stoff-Windfahne: Grundfrequenz (Hz) bei Wind 1 */
        bannerFlutterHz: 2.2,
        collider: { radius: 0.9, height: 6.5 },
        /** M4 7: zweiter Flügelkranz dreht gegenläufig, um diesen Faktor schneller – nur Darstellung */
        rotor2SpeedMul: 1.3,
      },
      generator: {
        cost: 45, buildTime: 10, hp: 250,
        output: 1.2,
        /** zusätzliche Speicherkapazität */
        capacity: 100,
        /** Schwungrad (rad/s, ≈ 1 U/s) und Dampfwölkchen-Intervall (s) */
        flywheelSpeed: 6.28,
        steamInterval: 0.7,
        collider: { radius: 1.3, height: 2.6 },
      },
      turret: {
        cost: 40, buildTime: 8, hp: 300,
        energyPerShot: 0.25,
        /** Notbetrieb ohne Energie: Schussabstand = fireInterval · Faktor (≈ 3,0 Schuss/s) */
        starvedIntervalMul: 3,
        collider: { radius: 1.45, height: 2.6 },
      },
      pylon: {
        cost: 50, buildTime: 10, hp: 200,
        drain: 1.0,
        /**
         * Kuppelradius um den Pylon (m). M3: 15 statt 12, damit ein Pylon auf Sockel 3/6 (14 m von der Mitte) den Herzstein deckt
         * (Spezifikation M3 5.3). Glut × 1,3 = 19,5 m.
         */
        radius: 15,
        /** Schaden an Zielen, deren Mittelpunkt in einer eingeschalteten, versorgten Kuppel liegt, wird um diesen Anteil verringert */
        absorb: 0.6,
        /** Energie je abgefangenem HP, dem nächstgelegenen deckenden Pylon belastet */
        absorbCost: 0.05,
        /**
         * M3.1 Nachtrag: Überladung bei Vorrang „Schild“ im Kampf – Dämpfung boostAbsorb statt absorb, Grundlast × boostDrainMul
         * (Spezifikation M3-1 6.4)
         */
        boostAbsorb: 0.9,
        boostDrainMul: 1.5,
        /**
         * M4 Nachbesserung B1: Überladung **ermüdet**. Dauerbetrieb zählt als Last (s, gewichtet mit dem Überladungsgrad); bis
         * fatigueHold s wirkt sie voll, danach sinkt der Überladungs-Anteil der Dämpfung in fatigueFade s auf fatigueFloor
         * (0 = normale Kuppel). Ohne Überladung (anderer Vorrang, Ruhe) erholt sie sich mit fatigueRecover s je s. Die Grundlast
         * × boostDrainMul läuft weiter – „immer Schild“ zahlt, ohne mehr zu schützen.
         */
        fatigueHold: 12,
        fatigueFade: 6,
        fatigueFloor: 0.5,
        fatigueRecover: 4,
        /** Überladung hoch-/herunterfahren (s, linear); Kuppel leuchtet dabei um diesen Anteil kräftiger */
        boostUp: 0.5,
        boostDown: 2,
        domeBoostGlow: 0.6,
        /** M3.1: Ruhebetrieb (E/s je Kuppel in calm/won), Hochfahren bei Vorwarnung (s, Dämpfung und Last linear 0 → voll) */
        calmDrain: 0,
        spinUp: 2,
        /** M3.1: Abschalten bei leerem Speicher (M2 3.3) entfällt – Teilversorgung statt Abschalten */
        autoOffWhenEmpty: false,
        /** M3.1: Deckkraft-Faktor der Kuppel im Ruhebetrieb bzw. als Untergrenze bei Teilversorgung; Flackern (Hz) */
        domeMatte: 0.35,
        domeFlickerHz: 7,
        /** Flackertiefe unter flickerBelow (Anteil der Helligkeit, der flackert) */
        domeFlickerDepth: 0.4,
        /** Kuppel: Grund-Deckkraft, Atmen (Amplitude, Hz), Kristall-Drehung (°/s) */
        domeOpacity: 0.16,
        domeBreathAmp: 0.05,
        /** M3: Aufhellen der Kuppel bei abgefangenem Schaden (Deckkraft-Zuschlag, Abklingen je s) */
        domeFlashOpacity: 0.22,
        domeFlashDecay: 4,
        domeBreathHz: 0.25,
        /** Kuppel ist ein flaches Halbellipsoid: Höhe = Radius × domeHeight (Darstellung und Durchtritt) */
        domeHeight: 0.62,
        crystalSpinDegPerSec: 50,
        /** Nur auf diesen Sockeln baubar (Kraftlinien-Sockel); null = überall */
        onlySockets: [3, 6] as readonly number[] | null,
        collider: { radius: 0.8, height: 4.2 },
      },
      /** M4 4 – Truhenhaus: Lager mit 8 Fächern, höchstens eins je Insel, verbraucht keine Energie */
      vault: {
        cost: 30, buildTime: 8, hp: 180,
        maxCount: 1,
        slots: 8,
        /** Darstellung: Glimmer je Fach dreht (rad/s) */
        glimmerSpin: 1.5,
        collider: { radius: 1.3, height: 3.0 },
        onlySockets: null as readonly number[] | null,
      },
      /** M4 5 – Hagelturm (nur Automatik); Kampfwerte in `combat.hail` */
      hailTower: {
        cost: 45, buildTime: 10, hp: 220,
        collider: { radius: 1.2, height: 3.4 },
        /** Darstellung: Bombenwache-Glimmen am Verschluss – Deckkraft Mitte ± Hub, Pulsen (rad/s Echtzeit) */
        watchGlow: { base: 0.35, amp: 0.25, speed: 6 },
        onlySockets: null as readonly number[] | null,
      },
      /**
       * M7 5 – Blitzfänger: zieht im Fangradius (horizontal ab Mast, m; Glut × glut.pylonRadiusMul) alle Gebäude-Blitze auf sich und
       * speichert Ladungen (Kristall charges, Glut glutCharges). Kampfwerte der Ladungen in `combat.rod`.
       */
      lightningRod: {
        cost: 35, buildTime: 8, hp: 200, radius: 19, charges: 1, glutCharges: 2,
        collider: { radius: 0.6, height: 9 },
        onlySockets: null as readonly number[] | null,
        /** Darstellung: Glaskugel-Glimmen (leer/geladen), Funken an den Zinken je s bei Ladung, Ladungszeichen-Höhe über dem Mast (m) */
        orbIdle: 0.25, orbCharged: 1.3, orbPulseHz: 1.6, sparkRate: 3, markLift: 1.2,
        /** Ladungszeichen in der Farbe des Vorrang-Kreises (Abwehr, Schild, Wartung) */
        markColors: { defense: '#ff9a4a', shield: '#8fd0ff', maintenance: '#e6c46a' } as Readonly<Record<EnergyCircle, string>>,
      },
      /**
       * M9 6.2 – Steigschlot: Erzeugung im Glutriff output E/s bei offener Klappe (zu × closedMul), außerhalb outsideOutput E/s ohne Säule
       * (Glut × glut.ventOutputMul). Schlotsäule über dem Schlot (Kern/Rand m, Glut × glut.pylonRadiusMul; Unter-/Oberkante relativ zum
       * Herzstein-Fuß), warme Glocke bell m (Bomben-Fall × ember.thermal.bombGravMul; Glut × pylonRadiusMul). Klappe: E tippen, Umschalten
       * toggleTime s (Säule baut sich auf bzw. fällt in sich zusammen). Höchstens maxCount je Insel. buildable: Stufe 1 = nur Relikt.
       * Darstellung: Flap-Winkel offen (Grad), Rauch-/Funkenrate.
       */
      vent: {
        cost: 40, buildTime: 9, hp: 220, output: 1.6, closedMul: 0.5, outsideOutput: 0.3, column: { core: 8, outer: 16, bottom: -20, top: 90 }, bell: 17,
        maxCount: 2, toggleTime: 1.5, collider: { radius: 1.2, height: 4.5 },
        onlySockets: null as readonly number[] | null,
        buildable: true,
        flapOpenDeg: 68,
      },
      /**
       * M9 9.1 Schwingenhalle: kostet einen Sockel, bringt nur Flugzeit – Gleiter-Nachbau rebuildCost E / rebuildTime s (Glut
       * glutRebuildCost/glutRebuildTime; ohne Halle glider.rebuildCost/rebuildTime), Flicken am Steg patchRate HP/s (Glut glutPatchRate) zu
       * patchCostPerHp E je HP im Kreis Wartung, Glut + glutGliderHp Gleiter-HP. HP Glut × glutHpMul. Höchstens maxCount. Wirkt nur fertig
       * gebaut und ohne Krampe.
       */
      hangar: {
        cost: 45, buildTime: 10, hp: 260, glutHpMul: 1.5, rebuildCost: 15, rebuildTime: 6, glutRebuildCost: 10, glutRebuildTime: 4,
        patchRate: 12, glutPatchRate: 20, patchCostPerHp: 0.1, glutGliderHp: 30, maxCount: 1, collider: { radius: 1.6, height: 3.2 },
        onlySockets: null as readonly number[] | null,
      },
    },
  },
  /** M4 4 – Truhenhaus-Verhalten: Überlauf-Funke fliegt so lange (s); Inhalt verteilt sich bei Zerstörung im Kreis (m) */
  vault: {
    flightTime: 2.0,
    spillRadius: 2.5,
    /** Funke findet keinen Platz mehr (Truhe voll/weg): abgelegt auf dem Weg Sockel → Inselmitte, bei diesem Anteil des Sockelabstands */
    spillLandShare: 0.85,
  },
  /**
   * M4 2 – Kniffe und Werkbank. Jedes Lernen gibt eine ausbaubare Stufe (learned ≤ levels), jeder Ausbau done += 1 (≤ learned).
   * Kosten/Dauer je Stufe; Ausbau zieht Energie wie ein Bau im Kreis Wartung, ruht im Kampf (holdInCombat).
   */
  progress: {
    kniffe: {
      beltSlot: { name: 'Gürtelöse', levels: 3, cost: [20, 35, 50], time: [8, 10, 12] },
      stack: { name: 'Fassung', levels: 2, cost: [30, 60], time: [10, 14] },
      reserve: { name: 'Uhrfeder', levels: 2, cost: [15, 30], time: [6, 8], perLevel: 2 },
      regen: { name: 'Schnelles Aufziehen', levels: 1, cost: [40], time: [10], perLevel: 0.1 },
      windmill: { name: 'Zweiter Flügelkranz', levels: 1, cost: [60], time: [12], mul: 1.25 },
      generator: { name: 'Druckkessel', levels: 1, cost: [60], time: [12], income: 0.6, capacity: 50 },
      /** M5 5.4: Antriebs-Bedarf × (1 − rateCut · Stufen) */
      sail: { name: 'Zugsegel', levels: 2, cost: [30, 50], time: [8, 10], rateCut: 0.2 },
    },
    jobsAtOnce: 1,
    holdInCombat: true,
    cancelRefund: 0.5,
    /** „Kniff gelernt …“ (s, Echtzeit) */
    learnToastTime: 3.5,
    workbench: {
      maxRows: 6, closeOnStart: true,
      /** Werkbock neben der Wiege (Welt-m relativ zur Inselmitte), Fortschrittsring über dem Herzstein (sichtbar bis ringRange m) */
      prop: { x: 2.3, z: -1.2, yawDeg: 35 }, ringRange: 40, ringLift: 0.9, ringRadius: 1.0, ringSegments: 24,
    },
    /**
     * Fundorte. K1 (QA-Nachbesserung 11.3.4): Felsnase in einer **Felskerbe** unter dem Heimatinselrand bei `deg`. Die Kerbe ist
     * eine senkrechte Felswand (Dicke `wallThickness`, seitlich `wallMargin` breiter als die Nase, Krone `wallTopDrop` m unter
     * der Randhöhe, damit sie von oben unter dem Gras verschwindet), deren Außenfläche genau am weitesten Punkt des Inselrands
     * liegt – darüber ragt nichts (der Felskegel ist dort bis `notchHalfDeg` beidseits auf den Rand
     * zurückgenommen). Die Scheibe (Radius `radius`, Oberseite `below` m unter Randhöhe) steckt `inset` m in der Wand; begehbar ist
     * nur der Teil außerhalb. Begründung der Maße: Lauf mit gehaltenem W über die Kante landet ≈ 3,7 m hinter der Wand, Gegensteuern
     * (S) drückt gegen die Wand und rutscht auf die Nase; „Space + W“ steigt an der Wand entlang über den Rand.
     */
    finds: [
      { id: 'K1', island: 'home', ledge: { deg: 170, below: 6, radius: 3.2, inset: 0.7, thickness: 1.4, wallThickness: 0.7, wallMargin: 0.4, wallTopDrop: 0.3, notchHalfDeg: 14 }, r: 0, deg: 170, kniff: 'beltSlot' },
      { id: 'K2', island: 'neighbor', ledge: null, r: 9, deg: 300, kniff: 'regen' },
    ] as readonly KniffFindDef[],
    /** Kniff-Rolle: Schwebehöhe, Wippen (m, Hz), Klingeln ab Entfernung (m) alle chimeInterval s */
    scroll: { floatHeight: 0.6, bobAmp: 0.1, bobFreq: 0.5, chimeRange: 12, chimeInterval: 3 },
    /** Werkbock am Herzstein: Feil-Takt (s), hörbar bis (m) */
    fileInterval: 0.55,
    fileRange: 30,
    /** Feil-Klang so hoch über dem Herzstein-Fuß (m) */
    fileSoundLift: 1,
    /** Fund-Aufbau (Welt-m): Randhöhe K1 so weit innen gemessen; Freifläche um Rolle+Moosfels (Versatz nach außen, Radius);
     *  Moosfels weiter außen (Versatz, Einsinken, Radius, Collider-Hub); Klingel-Takte je Fund versetzt (s) */
    findLayout: { rimInset: 0.6, clearOffset: 1.2, clearRadius: 3.2, rockOffset: 2.4, rockSink: 0.3, rockRadius: 1.5, rockColliderLift: 0.6, chimeStagger: 0.7 },
  },
  /** Relikt-Gürtel (Spezifikation 5.2) – ersetzt das unbegrenzte Inventar */
  belt: {
    /**
     * Plätze und Stapellimit sind Fortschritt (Laufzeitzustand, im Speicherstand): Start 5 Plätze, Stapellimit 3.
     * Gürtelerweiterungen (ab M4) erhöhen bis slotsMax bzw. über die Stufen stackSteps. Jeder Platz hält eine Relikt-Art.
     */
    slotsStart: 5,
    stackStart: 3,
    slotsMax: 8,
    stackSteps: [3, 5, 9] as readonly number[],
    /** Kantenlänge eines Platzes in der Leiste (px) */
    slotPx: 60,
    /** Touch (Nachbesserung M3): Platz 40 px (≈ 70 % Fläche von 48 px, Tippziel ≥ 40 px), direkt unter Energie-/Wellenzeile;
     *  im Turm und im Gleiter ausgeblendet; im Angriff halbtransparent, nach Berührung so lange voll (s, Echtzeit) */
    slotPxTouch: 40,
    /** M4 Nachbesserung L1: Touch in Vorwarnung/Angriff kompakt – sichtbarer Ring combatSlotPx (Tippziel bleibt slotPxTouch durch
     *  Innenabstand), Deckkraft combatOpacityTouch, solange nicht berührt (nach Berührung touchFullTime s voll) */
    combatSlotPx: 32,
    combatOpacityTouch: 0.55,
    touchFullTime: 2,
    /** Hinweis „Gürtel voll“ höchstens so oft (s, Echtzeit) */
    fullToastCooldown: 3,
    /** Abgelegtes Relikt: erst aufsammelbar, nachdem die Figur den Aufsammelradius verlassen hat und mindestens so lange vergangen ist (s) */
    dropPickupDelay: 1.5,
    /** Abgelegtes Relikt schwebt so weit vor der Figur (m) */
    dropForward: 1.2,
    /** … und so hoch über der Figurmitte (m) */
    dropHeight: 0.3,
    /** Zu Fuß nach so vielen Sekunden ohne Änderung gedimmt (Echtzeit) auf diese Deckkraft */
    dimAfter: 4,
    dimOpacity: 0.5,
    /** Gewählter Platz hebt sich (px) */
    selectedLiftPx: 4,
    /** M4 3.1: gesperrte Plätze (bis slotsMax) sichtbar mit Schloss, Deckkraft; Hinweis höchstens alle lockedHintCooldown s */
    showLocked: true,
    lockedOpacity: 0.45,
    lockedHintCooldown: 3,
    /** M4 3.4: Touch-Layout ein-/zweireihig (px) */
    touchLayout: { gapPx: 3, padPx: 5, ctxReservePx: 160, sideMarginPx: 12, cols2Row: 4, toastGapPx: 6, storeTabPx: 40, topPx: 50, toastMinTopPx: 124, rightPx: 18, prioRightPx: 198,
      /** M6 Stufe 2: Hochformat (schmal, hoch) – Gürtel unter Weiche und Energiezeile, Grenze für „schmal“ */
      topPxPortrait: 128, portraitMaxWidth: 520 },
    /** M4 Nachbesserung L1: zweireihiger Touch-Gürtel ist eingeklappt (eine Reihe: Reihe des gewählten Platzes); die Lasche rechts
     *  (Tippziel tabPx × slotPxTouch) klappt die andere Reihe für expandTime s (Echtzeit) auf; Berührung des Gürtels verlängert */
    fold: { expandTime: 4, tabPx: 40 },
  },
  /** HUD (Spezifikation 7) – alle Zeiten in Echtzeit */
  ui: {
    /** QA N3: Spielzeit Kapitel 2 in Echtzeit; ein Bild zählt höchstens so viele s (Tab im Hintergrund, Ruckler) */
    playTimeMaxDt: 0.25,
    /** Zweite Bestätigung zählt erst nach dieser Zeit (s), damit ein doppelter Tipp nichts löscht */
    confirmDelay: 1,
    toastTime: 2.5,
    /** Energieleiste: Breite (px) */
    energyBarPx: 220,
    /** Zeit-Anzeige: bei 1× nach dimAfter s auf dimOpacity gedimmt; Tastenhinweis so lange nach jedem Wechsel */
    timeDimAfter: 2,
    timeDimOpacity: 0.4,
    timeHintTime: 2,
    /** Anzeige des tatsächlichen Faktors, wenn die Schritt-Begrenzung greift (Glättung, Anteil je Frame) */
    actualFactorSmoothing: 0.2,
    /** Hinweis „Nur auf deiner Insel“ / „Platz leer“ usw. höchstens so oft (s) */
    hintCooldown: 1,
  },
  /** Prozeduraler Klang (Spezifikation 8.2/6.5) */
  audio: {
    /** M7 10: Hörweite der Sturmträger-Klänge (m) */
    carrierRange: 260,
    /**
     * M9 13.2: Steigschlot läuft (tiefes Fauchen, Pegel × Erzeugungs-Anteil, Hörweite ventRange m, Gain ventGain) und Klappe; Steigstoß
     * Vorwarnung/Stoß hörbar bis pulseRange m (nächste Säule)
     */
    ventRange: 40, ventGain: 0.09, pulseRange: 160,
    /** M3.1: Grundton der Drossel-Klänge je Kreis (Abwehr, Schild, Wartung; Hz) */
    throttleHz: [523, 440, 349] as readonly number[],
    /** Hörweite räumlicher Bau-Sounds (m) */
    hammerRange: 30,
    /** Wind-Ambiente: Gain bei Wind 0,4 … 1,0 */
    windGainMin: 0.12,
    windGainMax: 0.2,
    /** Wind-Ambiente in Zeitlupe (dB) */
    slowWindDb: -3,
    /** Glocke bei Fertigstellung: Grundton (Hz) und Ausklang (s) */
    bellHz: 880,
    bellDecay: 1.2,
    /** Windrad-Knarzen: Intervall bei Drehzahl 1 rad/s (s), nur bis zu dieser Entfernung (m) */
    creakInterval: 2.4,
    creakRange: 14,
    /** Knarz-Takt läuft mindestens mit dieser Drehzahl (rad/s), auch bei Flaute */
    creakMinSpeed: 0.1,
    /** Generator-Brummen: volle Lautstärke am Gebäude, linear leiser bis zu dieser Entfernung (m) */
    humRange: 30,
    /** Signalhorn: Stöße, Dauer je Stoß (s), Abstand (s), Frequenzen (Hz), Tiefpass (Hz), Anschwellen (s) */
    hornBlasts: 3,
    hornBlastTime: 1.2,
    hornGap: 0.35,
    hornHz: [110, 116] as readonly number[],
    hornLowpass: 900,
    hornAttack: 0.3,
    /** Kampftrommel: Tempo, Lautstärke, Akzent jede n-te Zählzeit, Ausklang nach Wellenende (s) */
    drumBpm: 96,
    drumGain: 0.12,
    drumAccentEvery: 4,
    drumFadeOut: 4,
    /** Hörweiten (m) */
    swarmerRange: 80,
    bomberRange: 150,
    boltRange: 60,
    explosionRange: 220,
    /** Gleiter: Propeller-Grundton bei 0 bzw. Boost-Geschwindigkeit (Hz), Lautstärke; Fahrtwind-Zuschlag zum Wind-Ambiente */
    propHzMin: 55,
    propHzMax: 150,
    propGain: 0.07,
    gliderWindGain: 0.22,
    /** M5 4.3: Fahrtwind – Zuschlag zum Wind-Ambiente steigt linear bis atSpeed m/s auf max */
    travelWindGain: { min: 0, max: 0.35, atSpeed: 12 },
    // ---- M6 Stufe 1 (docs/specs/M6-klang-einstellungen.md 5.1, 7.1) ----
    /** Grundpegel der Busse bei allen Reglern 100 % (Gain) */
    buses: { master: 0.6, fx: 1, ui: 0.8, music: 0.45, ambience: 0.9 },
    /** Lautstärke-Regler wirken mit dieser Rampe (s, linear, ohne Knacken) */
    volumeRamp: 0.05,
    /** Limiter vor dem Ausgang (DynamicsCompressor) */
    limiter: { thresholdDb: -6, ratio: 12, attack: 0.003, release: 0.25, knee: 0 },
    /** M6 Stufe 3: Hochpass vor dem Limiter (Hz) – entfernt Gleichanteil und Tiefstbass */
    dcCut: 28,
    /** Probe-Klang beim Verschieben eines Lautstärke-Reglers höchstens alle … s (Echtzeit) */
    previewInterval: 0.25,
    /** M6 8.1: gesperrter AudioContext – weitere Gesten versuchen resume() höchstens alle … s */
    resumeRetry: 1,
    // ---- M6 Stufe 3: Klangidentität (5.2–7.4) ----
    /** Echo in der Weite (kein Raumhall): Verzögerung (s), Rückkopplung, Tiefpass (Hz), Anteil der Echo-Sends (Explosion, Horn, Glocke) */
    echo: { delay: 0.22, feedback: 0.25, lowpass: 2500, send: 0.18 },
    /**
     * Stimmen (5.3): Klassen 0 Signal · 1 eigene Handlung · 2 nahes Gefecht · 3 Fernes/Ambiente. Gesamt max, je Klasse perClass,
     * je Art perKind; gleiche Art innerhalb mergeWindow s → +mergeDbStep dB auf die laufende Stimme (höchstens mergeDbMax);
     * Verdrängen mit cullFade s Ausblendung; Explosionen ab nearDist m sind „fern“ (Klasse 3). pool = Stimmplätze inkl. Ausklingende.
     */
    voices: { max: 24, perClass: [Infinity, 8, 10, 8] as readonly number[], nearDist: 60, mergeWindow: 0.03, mergeDbStep: 2, mergeDbMax: 4,
      perKind: { boom: 4, boomRing: 1, autoShot: 3, shield: 2 } as Readonly<Record<string, number>>, cullFade: 0.02, pool: 32, log: 32 },
    /** Varianten: Zufall auf Tonhöhe (±Anteil) und Pegel (±dB) je Auslösung */
    variation: { pitch: 0.03, gainDb: 1.5 },
    /** Klang-Bäckerei: Abtastrate, Grenze gebackene Gesamtlänge (s), Häppchen (ms Hauptthread), fertig spätestens (s, Ziel) */
    /** M7 10: gebackene Länge M6 24 s + bakeBudgetM7 (Einschlag, Fänger, Kettenblitz, Kuppel); Donner und Blitzmal-Knistern live */
    bake: { rate: 44100, maxSeconds: 24 + 3, bakeBudgetM7: 3, sliceMs: 8, deadline: 3, seed: 6211 },
    /**
     * Wind in drei Schichten (6.4): Lee (immer), Kante (< edgeDist m zum Inselrand, Bandpass edgeBand Hz, Q edgeQ, wandert),
     * Höhe (0 bei 0 m, voll bei heightFull m über dem Boden; Fallen zählt mit fallFull m/s). Böen alle gustEvery s für gustLen s,
     * +gustDb und heller (gustBright Hz); steigt wind(t) um gustRise je s, kommt die nächste Böe sofort.
     */
    wind: { edgeDist: 6, edgeBand: [1100, 1600] as readonly number[], edgeQ: 8, edgeGain: 0.07, heightFull: 25, heightGain: 0.1, fallFull: 30,
      gustEvery: [6, 14] as readonly number[], gustLen: [1.5, 3] as readonly number[], gustDb: 3, /** M7 4.2: Sturm-Böe (Vorwarnung + Böe) lauter */ stormGustDb: 7, gustBright: 300, gustRise: 0.02, flightShare: 0.5,
      /** Lee-Schicht: Startpegel, Bandpass-Mitte (Hz) = leeHz + leeHzWind · Wind + leeHzFlight · Fahrtwind; Höhen-Schicht Hochpass (Hz) */
      leeStart: 0.16, leeHz: 360, leeHzWind: 200, leeHzFlight: 700, heightHp: 1800 },
    /** Streuklänge (Taue, Segel, Vogel, Windspiel): je every s einer, nie derselbe zweimal; im Kampf aus */
    scatter: { every: [8, 20] as readonly number[], gain: 0.5 },
    /** Ducking (7.2): dB, Anstieg in / Rückkehr out (s). impact: Herzstein-Treffer, Explosion näher als dist m */
    duck: { attack: { ambDb: -4, musicDb: -3, in: 1.5, out: 3 }, horn: { musicDb: -8, ambDb: -6, in: 0.15, out: 1 },
      impact: { musicDb: -4, in: 0.03, out: 0.6, dist: 25, hold: 0.08 }, panel: { fxDb: -10, in: 0.2, out: 0.3 } },
    /** Pause: Musik und Ambiente −pauseDb; nach suspendAfterPause s ohne Eingabe hält der Ton an */
    pauseDb: -6,
    suspendAfterPause: 30,
    /** Zeitlupe: Musik-Tiefpass (Hz) und Pegel (dB) – Tempo bleibt */
    slowMusic: { lowpass: 1400, db: -3 },
    /** ferne Explosion: Verzögerung nach Schallgeschwindigkeit (m/s), höchstens maxDelay s, dumpfer (Tonhöhe × rate), leiser (dB) */
    farExplosion: { soundSpeed: 340, maxDelay: 0.4, rate: 0.7, db: -4 },
    /** Schritte: je stepLen m am Boden; Landung „hart“ ab landHardSpeed m/s Fallgeschwindigkeit, „weich“ ab landMinSpeed */
    footsteps: { stepLen: 1.1, landHardSpeed: 7, landMinSpeed: 2.5, woodAbove: 0.25, rockEdge: 2.5, gain: 0.35 },
    /** Jetpack: Warnung unter lowFuel (Anteil) alle lowEvery s; „leer“-Stottern höchstens alle emptyEvery s; Blasebalg-Puls (Hz) */
    jetpack: { lowFuel: 0.2, lowEvery: 0.45, emptyEvery: 0.6, pulseHz: 7, pulseDepth: 0.35 },
    /** Kuppel fällt, wenn ihre Versorgung unter domeDown sinkt; wieder scharf ab domeUp */
    domeDown: 0.5, domeUp: 0.95,
    /** Absturz: unter dieser Höhe (m, Welt) beginnt der Fallwind-Klang (einmal je Sturz) */
    fallBelowY: -12,
    /** Energie: Flaute ab wind(t) ≤ lullWind (einmal je Flaute, Rückkehr über lullWind + lullHyst) */
    lullWind: 0.42, lullHyst: 0.05,
    /** Turm ohne Energie: trockenes Klicken höchstens so oft je s */
    starvedClickRate: 3,
    /** Schleifen unter quietDb werden nach quietAfter s abgetrennt (Akku) */
    quietDb: -60, quietAfter: 0.5,
    /** Pegel der Gegner-Schleifen je zweiter Stimme und Schwarm-Teppich je weiterem Gegner (Anteil, höchstens carpetMax) */
    enemyLoops: { second: 0.7, carpetPer: 0.08, carpetMax: 0.5, swarmGain: 0.05, bomberGain: 0.16 },
    /** Schleifen-Pegel: Jetpack-Düse, Generator-Summen (× Nähe); Sprung-Klang ab dieser Steiggeschwindigkeit (m/s) beim Abheben */
    jetGain: 0.35, humGain: 0.05, jumpVy: 0.5,
  },
  /**
   * M6 6 (Stufe 3): Musik – prozedural aus gebackenen Instrumenten. Grundton D (root Hz = D4), Drift D-Dorisch, Sturm D-Äolisch;
   * 96 BPM (Achtel-Raster), Ruhe im halben Zeitgefühl. motif = eigenes Kernmotiv „Heimkehr“ (Tonstufen ab Grundton, Dauer in Achteln).
   */
  /**
   * M7 9: Abschluss der ersten Kampagne. Epilog-Tafel epilogDelay s nach dem Sieg in Mission 5 (Absturz des Sturmträgers), fünf
   * Zeilen eigener Text, danach Stille silenceAfter s; Ausblick teaser auf Blatt 2 (Randknoten ohne Ziel, Lage teaserMap).
   */
  campaign: {
    epilogDelay: 4,
    title: 'Das Auge schließt sich',
    lines: [
      'Der Sturm, der die Räuber trug, fiel in sich zusammen.',
      'Über Driftholm riss der Himmel auf.',
      'Die Laterne am Laternenfels brennt weiter, für alle, die nach euch kommen.',
      'Die Insel ist euer Zuhause – und sie hat gelernt zu reisen.',
      'Hinter dem Sturmgürtel glimmt der Horizont rot …',
    ] as readonly string[],
    silenceAfter: 20,
    teaser: 'Glutriff',
    /** nach dem Epilog: Sonne/klarer Himmel an H (s Überblendung) */
    clearTime: 6,
    /**
     * M9 2: Kapitel 2 „Glutriff“. Epilog-Zusatzzeile (letzte Zeile glimmt in glowTime s zu glowColor), Kapitel-Tafel titleTime s
     * Echtzeit bei der ersten Abfahrt H → I, Toast nach der Migration (unlockToast s), Randknoten I pulsiert teaserPulseHz für
     * teaserPulseTime s (einmal), Fernsäule an H (farBeam). Epilog 2 und Statistik folgen in Stufe 5.
     */
    chapter2: {
      titleTime: 3.5, epilogDelay: 6, silenceAfter: 20, unlockToast: 6, teaserPulseHz: 1.2, teaserPulseTime: 6,
      glowTime: 2, glowColor: '#ff8a3c',
      epilogNew: 'Neu auf der Himmelskarte: Glutriff',
      unlockText: 'Hinter dem Sturmauge glimmt ein Weg – Himmelskarte',
      chapterTitle: 'Kapitel 2 · Glutriff',
      chapterLine: 'Unter dem Riff glüht der Grund. Wo die Hitze steigt, steigen auch die Räuber.',
      farBeam: { radius: 14, height: 360, color: '#ff8a3c' },
      /**
       * M9 11: Epilog 2 epilogDelay s nach dem Erkalten (Sinken + Aufklaren), Titel und fünf eigene Zeilen; danach Stille silenceAfter s.
       * Wiederholung: an J/L/M/N (Mission 6–10) nach dem Kapitelende „<Name> erneut“ – ab dem jetzigen Inselstand, ohne Einfluss auf den
       * Kampagnenstand; Mission 8 legt dafür an L ab.
       */
      title: 'Die Esse erkaltet',
      lines: [
        'Tief im Riff ist die kalte Glut erloschen.',
        'Keine neuen Räuberschwingen steigen mehr aus der Asche.',
        'Die Kerne aus dem Basaltwald wärmen jetzt euren Herzstein.',
        'Wo die Glut warm bleibt, trägt sie euch hinauf, nicht hinab.',
        'Driftholm treibt weiter – wohin ihr wollt.',
      ] as readonly string[],
      replaySuffix: 'erneut',
      replayLine: 'ab dem jetzigen Inselstand, der Kampagnenstand bleibt',
      /** Korrekturrunde (Lead): Wiederholungen geben keine Relikte, Kniffe oder Wellen-Energie – nur diese feste Energie je Sieg */
      replayReward: 25,
      replayAbort: 'Wiederholung abbrechen',
      replayAbortToast: 'Wiederholung abgebrochen – die Insel ist wie vorher',
    },
  },
  music: {
    bpm: 96, rootHz: 293.66,
    dorian: [0, 2, 3, 5, 7, 9, 10] as readonly number[], aeolian: [0, 2, 3, 5, 7, 8, 10] as readonly number[],
    motif: [0, 4, 5, 3, 4] as readonly number[], motifLen: [3, 1, 2, 2, 4] as readonly number[],
    /** Zweitakt-Bausteine (Tonstufen der Akkordgrundtöne) */
    blocks: [[0, 3], [0, 6], [0, 4], [3, 0], [6, 3], [2, 6], [5, 3], [0, 2]] as readonly (readonly number[])[],
    /** Zupf-Rhythmen der Ruhe (8 Achtel je Bit) */
    pluckMasks: [0b10001000, 0b10100010, 0b10010100, 0b10001010, 0b11000100] as readonly number[],
    /** Sturm-Ostinato (Halbtöne über dem Akkordgrundton, je Achtel) */
    ostinato: [0, 0, 7, 0, 12, 0, 7, 10] as readonly number[],
    maxVoices: 10, lookahead: 0.25,
    phrase: [45, 90] as readonly number[], silence: [25, 60] as readonly number[],
    stormBarsIn: 2, calmLeadRest: 8, victoryTime: 4, defeatBellHz: 110,
    /** Pegel je Instrument (Gain vor dem Musik-Bus) */
    gain: { pluck: 0.38, flute: 0.24, drum: 0.9, block: 0.35, shaker: 0.22, chime: 0.2, bell: 0.5, pad: 0.055, glass: 0.3, pulse: 0.8, reed: 0.3 },
    /** Teppich: Tiefpass Ruhe/Sturm (Hz), Anschwellen (s), Verstimmung (Cent) */
    pad: { calmLp: 1200, stormLp: 800, swell: 2, detune: 7, release: 3 },
    /** Wahrscheinlichkeiten je Takt/Achtel: Windspiel, Holzblock, Lead-Gruppe spielt */
    chimeChance: 0.04, blockChance: 0.6, leadChance: 0.75,
    /**
     * M7 10: Lead je Region (flute = Flöte, glass = Glas-Lead: Sinus-Teiltöne 1 : 2 : 3,01, langsames Anschwellen glassSwell s);
     * Sturm-Puls auf den Zählzeiten stormPulse.beats (1-basiert, Rahmentrommel tiefer, Stärke gain) im Sturm-Zustand der Region
     * Sturm; Phase 3 von Mission 5 (boss): Ostinato in Sechzehnteln im letzten Takt jeder 4-Takt-Phrase. Epilog: Heimkehr-Motiv
     * voll mit Zupf, Glocke und Glas-Lead.
     */
    regionLead: { cloud: 'flute', storm: 'glass', ember: 'reed' } as Record<string, 'flute' | 'glass' | 'reed'>,
    /**
     * M9 13.1: Rohrblatt-Lead (eigene Synthese): Pulswelle duty, Tiefpass lp Hz mit Anschlag attack s auf lpPeak und Abfall decay s,
     * Atemrauschen (Bandpass 1,2 kHz, breathDb), Vibrato vibHz ± vibCent nach vibDelay s, eine Oktave unter der Flöte (octave)
     */
    reed: { duty: 0.28, lp: 900, lpPeak: 1600, attack: 0.06, decay: 0.4, breathDb: -24, breathHz: 1200, vibHz: 4.5, vibCent: 8, vibDelay: 0.5, octave: -1 },
    glassSwell: 0.12,
    stormPulse: { beats: [1, 3] as readonly number[], gain: 0.75 },
  },
  /** Zeitsteuerung (Spezifikation 6) */
  time: {
    /** Stufen: Zeitlupe, Normal, Schnell */
    slow: 0.3,
    normal: 1,
    fast: 3,
    /** Übergang zwischen Stufen: exponentielle Annäherung mit dieser Zeitkonstante (s, Echtzeit) */
    rampTime: 0.12,
    /** Höchstens so viele Physikschritte pro Bild; reicht das nicht, läuft das Spiel langsamer statt zu stocken */
    maxStepsPerFrame: 12,
    /** Zeitlupe: Tiefpass auf Effekt-Sounds (Hz) und Tonhöhenfaktor neu ausgelöster Effekt-Sounds */
    slowLowpassHz: 2200,
    slowPitch: 0.8,
    /** Schnell: Mindestabstand gleichartiger Effekt-Sounds pro Quelle (s, Echtzeit), damit Hammerschläge nicht rattern */
    fastSoundMinInterval: 0.15,
    /** Zeitlupe: Vignette/Entsättigung des Bildes (0..1) */
    slowVignette: 0.25,
    slowDesaturate: 0.2,
    /** M3: Schnell nur ohne aktive Gegner; beginnt eine Welle, fällt Schnell auf Normal zurück */
    fastOnlyWithoutEnemies: true,
    /**
     * Zeitreserve (Spezifikation 6.6): Zeitlupe verbraucht 1 s Reserve je Sekunde Echtzeit. Kapazität max (s), Start voll;
     * Aufladen nur außerhalb der Zeitlupe (nicht bei Schnell) nach regenDelay mit regenPerSec; Aktivieren ab minToActivate.
     * Kapazität und Aufladerate sind Fortschritt (Laufzeitwerte im Speicherstand).
     */
    reserve: {
      max: 6,
      regenDelay: 1.5,
      regenPerSec: 0.2,
      minToActivate: 1,
      /** Anzeige blinkt unter diesem Wert (s) */
      lowWarn: 1,
      /** Obergrenzen für Fortschritt/Speicherstand (Review R2): Kapazität höchstens maxCap s, Aufladerate höchstens regenCap s/s */
      maxCap: 30,
      regenCap: 2,
      /** M3: Abschuss-Bonus auf die Reserve (s), gedeckelt durch die Kapazität */
      killBonus: { swarmer: 0.25, bomber: 1.0, /** M7 8.3: Abschuss eines Sturmträger-Teils */ carrier: 2, /** M9 7.2 */ soarer: 0.5, /** M9 8.2 */ clamp: 0.25, /** M9 10.2: Balg bzw. Kaltherd der Glutesse */ forge: 2 },
    },
    /** M3: Hinweis „Im Kampf kein Schnellvorlauf“ höchstens so oft (s, Echtzeit) */
    fastDeniedHintCooldown: 3,
  },
  relics: {
    /** Aufsammeln: horizontal bzw. vertikal zur Spielermitte */
    pickupRadius: 1.2,
    pickupHeight: 2.0,
    /** Schwebehöhe über dem Boden, Wippen, Drehung */
    floatHeight: 1.0,
    bobAmp: 0.25,
    bobFreq: 0.6,
    spinDegPerSec: 40,
    /** Lichtsäule über nicht gefundenen Relikten sichtbar bis */
    beamRange: 60,
    /** … und erst ab dieser Kameraentfernung (aus der Nähe überstrahlt sie das Bild) */
    beamMinRange: 9,
    beamHeight: 14,
    /** Aufsammeln: Relikt fliegt so lange zur Figur; Gürtel voll: Relikt federt so lange weg */
    pickupFlyTime: 0.3,
    bounceTime: 0.3,
    /** Rückkehr eines Kristall-Relikts nach Zerstörung: fliegt so lange (s) ab dieser Höhe über dem Sockel (m) zur Figur */
    returnFlyTime: 0.8,
    returnFlyHeight: 1.5,
    bounceDistance: 0.6,
    /** Gürtel bei frischem Spielstand (Platz 1): Schlüssel = "<gebäude>:<variante>" */
    startInventory: { 'windmill:crystal': 1 },
    /** Fundorte; island 'home' relativ zur Heimatinselmitte, 'neighbor' relativ zur Nachbarinselmitte */
    spawns: [
      { id: 'H1', island: 'home', r: 21, angleDeg: 40, building: 'generator', variant: 'crystal' },
      { id: 'H2', island: 'home', r: 19, angleDeg: 230, building: 'turret', variant: 'crystal' },
      { id: 'H3', island: 'home', r: 7, angleDeg: 300, building: 'windmill', variant: 'glut' },
      { id: 'N1', island: 'neighbor', r: 3, angleDeg: 0, building: 'pylon', variant: 'crystal' },
      { id: 'N2', island: 'neighbor', r: 6, angleDeg: 120, building: 'turret', variant: 'glut' },
      { id: 'N3', island: 'neighbor', r: 7, angleDeg: 240, building: 'windmill', variant: 'crystal' },
      // M5 10: Rast-Relikte auf den Ankerinseln von Lichtbank (B) und Gratwacht (C) – relativ zur jeweiligen Inselmitte
      { id: 'B1', island: 'B', r: 3, angleDeg: 40, building: 'windmill', variant: 'crystal' },
      { id: 'C1', island: 'C', r: 4, angleDeg: 200, building: 'generator', variant: 'crystal' },
      // M7 3.3: Rast-Relikt F1 auf dem Funkenriff
      { id: 'F1', island: 'F', r: 3, angleDeg: 150, building: 'hailTower', variant: 'crystal' },
      // M7 Stufe 2: E1 – Blitzfänger (Kristall) im Fels der Stillen Bucht (erreichbar erst nach Sieg M3: Ankunft an E = Sieg)
      { id: 'E1', island: 'E', r: 4, angleDeg: 60, building: 'lightningRod', variant: 'crystal' },
      // M9 3.2: Aschhafen (I) – Steigschlot-Relikt auf dem Plateau; Hochfunde I2/K1 auf Basaltnadeln (height m über dem Plateau,
      // nur mit Aufwind erreichbar). Die Nadel steht auf der Ankerinsel bei (r, angleDeg) und trägt eine Riffsäule (ember.thermal.riff)
      { id: 'I1', island: 'I', r: 4, angleDeg: 200, building: 'vent', variant: 'crystal' },
      { id: 'I2', island: 'I', r: 5, angleDeg: 120, building: 'hailTower', variant: 'glut', height: 22 },
      { id: 'K1', island: 'K', r: 4, angleDeg: 150, building: 'vent', variant: 'glut', height: 30 },
    ] as readonly RelicSpawnDef[],
  },
  /** Mooszahn (M2 4.1) – seit M5 die Ankerinsel von Wegpunkt A (travel.nodes[0].anchor, dieselben Werte) */
  neighborIsland: {
    ...MOOSZAHN,
    /** Richtung von der Heimatinselmitte (Grad, atan2(z, x)) – zugleich der Ankerplatz (travel.dock.angleDeg) */
    angleDeg: 135,
  },
  /**
   * M5 – Reisen (docs/specs/M5-reisen.md). Himmelskarte, Fahrt, Ankerplatz. Strecken m, Zeiten s Simulationszeit, Winkel Grad
   * (atan2(z, x)). Die Heimatinsel bleibt im Ursprung; bewegt wird die Welt (nur Darstellung) und die Ankerinsel.
   */
  travel: {
    /** Karte (3.2–3.5): Tafelmaße Desktop, Kartenanteil, Nieten (px), Tippfelder, Rundung der Schätzung (E, s) */
    map: {
      widthMax: 960, heightMax: 560, widthShare: 0.8, mapShare: 0.7, nodePx: 18, nodePxTouch: 22, nodeHitPx: 44, minNodeGapPx: 56,
      confirmHeightPx: 48, closePx: 40, edgePx: 8, infoMinPx: 210, gapPx: 8, roundEnergy: 5, roundTime: 5,
      /** Kartenkoordinaten der Wegpunkte (travel.nodes[].map) laufen über 0..spanX × 0..spanY; Innenrand der Kartenfläche (px) */
      spanX: 100, spanY: 60, padPx: 26,
      /** L1: bei offener Karte zurückgehaltene Toasts (höchstens so viele, älteste fallen weg); Hinweisband im Infofeld (s) */
      heldToasts: 4, alertTime: 6,
      /** Hochformat (Höhe > Breite, ohne Desktop-Tafel): Karte oben über die volle Breite, Infofeld darunter.
       *  Kartenhöhe = Breite × portraitAspect, höchstens so hoch, dass dem Infofeld portraitInfoMinPx bleiben */
      portraitAspect: 1.2, portraitInfoMinPx: 240,
      /** Beschriftungen der Wegpunkte: Mindestabstand zum Kartenrand und zueinander (px) */
      labelEdgePx: 3, labelGapPx: 2,
      /** M7 3.2: Reiter der Kartenblätter (Tippfeld mindestens tabPx × tabH px, Abstand zum Kartenrand tabInsetPx); Randknoten-Niete */
      tabPx: 44, tabH: 40, tabInsetPx: 6,
    },
    /**
     * M7 3.1/3.2: Kartenblätter – je Region ein eigenes 0..spanX × 0..spanY-Raster. edge: Wegpunkt des Nachbarblatts als Randknoten
     * (1. Tipp wählt, 2. Tipp blättert). unlock: Blatt erst nach dem Sieg in dieser Mission (vorher Reiter gesperrt).
     */
    sheets: [
      { id: 'cloud', label: 'Wolkenmeer', nodes: ['A', 'B', 'C', 'D', 'E'], edge: [{ node: 'F', x: 96, y: 12 }] },
      { id: 'storm', label: 'Sturmgürtel', nodes: ['F', 'G', 'H'], edge: [{ node: 'E', x: 6, y: 40 }, { node: 'I', x: 97, y: 6 }], unlock: 'm3' },
      // M9 3.1: Glutriff (Blatt 3), frei nach dem Sieg in Mission 5
      { id: 'ember', label: 'Glutriff', nodes: ['I', 'J', 'K', 'L', 'M', 'N'], edge: [{ node: 'H', x: 6, y: 30 }], unlock: 'm5' },
    ] as readonly TravelSheetDef[],
    /** Wegpunkte (Tabelle 10). anchor: Ankerinsel (Seed, Radius, Plateau, Tiefe, Kantenabstand, Höhe); A = bisherige Nachbarinsel */
    nodes: [
      { id: 'A', name: 'Mooszahn', kind: 'mission', mission: 'm1', map: { x: 10, y: 30 }, anchor: MOOSZAHN },
      { id: 'B', name: 'Lichtbank', kind: 'rest', map: { x: 32, y: 14 }, anchor: { seed: 57, radius: 8, plateau: 1.0, depth: 10, edgeGap: 12, yOffset: -3 } },
      { id: 'C', name: 'Gratwacht', kind: 'rest', map: { x: 32, y: 46 }, anchor: { seed: 63, radius: 9, plateau: 1.0, depth: 12, edgeGap: 12, yOffset: -5 } },
      { id: 'D', name: 'Sturmkante', kind: 'mission', mission: 'm2', map: { x: 56, y: 30 }, anchor: { seed: 71, radius: 10, plateau: 1.2, depth: 24, edgeGap: 14, yOffset: -2 } },
      { id: 'E', name: 'Stille Bucht', kind: 'rest', map: { x: 82, y: 30 }, anchor: { seed: 83, radius: 11, plateau: 0.8, depth: 14, edgeGap: 12, yOffset: -4 } },
      // M7 3.3: Sturmgürtel (Blatt 'storm'). Stufe 1: G ohne Laterne/Mission 4, H ohne Mission 5 (teaser im Infofeld)
      { id: 'F', name: 'Funkenriff', kind: 'rest', sheet: 'storm', map: { x: 30, y: 16 }, anchor: { seed: 91, radius: 9, plateau: 0.8, depth: 16, edgeGap: 12, yOffset: -3 } },
      // M7 Stufe 3: G trägt Mission 4 „Gewitterwacht“ (Sturmlaterne); Stufe 4: H trägt Mission 5 „Auge des Sturms“
      { id: 'G', name: 'Laternenfels', kind: 'mission', mission: 'm4', sheet: 'storm', map: { x: 58, y: 40 }, anchor: { seed: 97, radius: 10, plateau: 1.0, depth: 22, edgeGap: 14, yOffset: -2 } },
      { id: 'H', name: 'Sturmauge', kind: 'mission', mission: 'm5', sheet: 'storm', map: { x: 88, y: 24 }, anchor: { seed: 103, radius: 7, plateau: 0.6, depth: 10, edgeGap: 16, yOffset: -6 } },
      // M9 3.2: Glutriff (Blatt 'ember'), Ankerinseln aus Glutfels (glut). Stufe 1: J/L/M/N noch Rastplätze („Mission – folgt“)
      { id: 'I', name: 'Aschhafen', kind: 'rest', sheet: 'ember', glut: true, map: { x: 24, y: 16 }, anchor: { seed: 109, radius: 9, plateau: 0.9, depth: 14, edgeGap: 12, yOffset: -3 } },
      { id: 'J', name: 'Kesselgrund', kind: 'mission', mission: 'm6', sheet: 'ember', glut: true, map: { x: 26, y: 44 }, anchor: { seed: 113, radius: 10, plateau: 1.0, depth: 20, edgeGap: 14, yOffset: -2 } },
      { id: 'K', name: 'Glimmhang', kind: 'rest', sheet: 'ember', glut: true, station: true, map: { x: 46, y: 30 }, anchor: { seed: 127, radius: 8, plateau: 0.7, depth: 12, edgeGap: 12, yOffset: -5 } },
      { id: 'L', name: 'Basaltwald', kind: 'mission', mission: 'm7', sheet: 'ember', glut: true, map: { x: 64, y: 14 }, anchor: { seed: 131, radius: 11, plateau: 1.1, depth: 24, edgeGap: 14, yOffset: -1 } },
      { id: 'M', name: 'Siegelriff', kind: 'mission', mission: 'm9', sheet: 'ember', glut: true, map: { x: 76, y: 44 }, anchor: { seed: 137, radius: 9, plateau: 0.9, depth: 18, edgeGap: 14, yOffset: -3 } },
      { id: 'N', name: 'Essengrund', kind: 'mission', mission: 'm10', sheet: 'ember', glut: true, map: { x: 92, y: 26 }, anchor: { seed: 139, radius: 6, plateau: 0.5, depth: 8, edgeGap: 18, yOffset: -6 } },
    ] as readonly TravelNodeDef[],
    /** Teilstücke (5.1): Länge m, Kurs (nur Darstellung), Gegend; mission = Passage (ohne umgesetzte Mission: „folgt“) */
    legs: [
      { id: 'A-B', a: 'A', b: 'B', length: 640, heading: 20, region: 'cloudbank', pool: { wreck: 3, calm: 1 } },
      { id: 'A-C', a: 'A', b: 'C', length: 720, heading: 340, region: 'ridge', pool: { trader: 2, ambush: 2 } },
      { id: 'B-C', a: 'B', b: 'C', length: 480, heading: 270, region: 'crosswind', pool: { wreck: 1, trader: 1, ambush: 1 } },
      { id: 'B-D', a: 'B', b: 'D', length: 800, heading: 350, region: 'ridgeRaiders', pool: { ambush: 2, trader: 1, wreck: 1 } },
      { id: 'C-D', a: 'C', b: 'D', length: 600, heading: 30, region: 'cloudbankDrift', pool: { wreck: 2, trader: 1 } },
      { id: 'D-E', a: 'D', b: 'E', length: 1100, heading: 0, region: 'passage', mission: 'm3' },
      // M7 3.4: Sturm-Teilstücke (eigener Plan-Strom, 3.4). storm: Sturmstufe auf der Fahrt, gustMul, Gewitterzelle (Anteil der Strecke)
      { id: 'E-F', a: 'E', b: 'F', length: 700, heading: 30, region: 'stormfront', sheet: 'storm', unlock: 'm3', pool: { cargo: 3, trader: 1 }, storm: { level: 1, cell: [0.55, 0.8], cellDamageMul: 0.5, firstGround: 2 } },
      { id: 'F-G', a: 'F', b: 'G', length: 640, heading: 330, region: 'thundercell', sheet: 'storm', unlock: 'm3', pool: { ambush: 2, cargo: 1, trader: 1 }, storm: { level: 1, cell: [0.3, 0.7] } },
      { id: 'E-G', a: 'E', b: 'G', length: 1000, heading: 10, region: 'gustlane', sheet: 'storm', unlock: 'm3', pool: { cargo: 2, ambush: 1, trader: 1 }, storm: { level: 1, gustMul: 1.5 } },
      { id: 'G-H', a: 'G', b: 'H', length: 500, heading: 20, region: 'eyewall', sheet: 'storm', unlock: 'm4', storm: { level: 2 } },
      // M9 3.3: Glutriff (eigener Plan-Strom). ember: Glutstufe auf der Fahrt, columnMul = Säulendichte (Schlotgasse × 1,5).
      // L–M ist die Passage von Mission 8 (Stufe 4a)
      { id: 'H-I', a: 'H', b: 'I', length: 650, heading: 60, region: 'glowfringe', sheet: 'ember', unlock: 'm5', pool: { updraft: 2, trader: 1 }, ember: { level: 1 } },
      { id: 'I-J', a: 'I', b: 'J', length: 520, heading: 170, region: 'ashbank', sheet: 'ember', unlock: 'm5', pool: { updraft: 1, ambush: 1, wreck: 1 }, ember: { level: 1 } },
      { id: 'J-K', a: 'J', b: 'K', length: 600, heading: 40, region: 'ventlane', sheet: 'ember', unlock: 'm6', pool: { updraft: 1, ambush: 1, trader: 1 }, ember: { level: 1, columnMul: 1.5 } },
      { id: 'I-K', a: 'I', b: 'K', length: 700, heading: 80, region: 'sparkfield', sheet: 'ember', unlock: 'm6', pool: { updraft: 2, wreck: 1 }, ember: { level: 1 } },
      { id: 'K-L', a: 'K', b: 'L', length: 560, heading: 20, region: 'risewall', sheet: 'ember', unlock: 'm6', pool: { ambush: 2, updraft: 1 }, ember: { level: 1 } },
      // M9 8.3: Aschestrom – Riffsäulen alle 120 m dicht an der Strecke (40–60 m)
      { id: 'L-M', a: 'L', b: 'M', length: 900, heading: 140, region: 'ashstream', sheet: 'ember', unlock: 'm7', mission: 'm8', ember: { level: 2, every: [120, 120], side: [40, 60] } },
      { id: 'K-M', a: 'K', b: 'M', length: 850, heading: 110, region: 'ashstreamEdge', sheet: 'ember', unlock: 'm8', pool: { updraft: 1, trader: 1 }, ember: { level: 1 } },
      { id: 'M-N', a: 'M', b: 'N', length: 480, heading: 30, region: 'maw', sheet: 'ember', unlock: 'm9', ember: { level: 2 } },
    ] as readonly TravelLegDef[],
    /** Gegend-Texte (Kartenzeichen: feather = Treibgut-Feder, lantern = Laterne + Bolzen, wind, arch, lock) */
    regions: {
      cloudbank: { label: 'Wolkenbank', hint: 'ruhige Luft, Treibgut gesichtet', icon: 'feather' },
      cloudbankDrift: { label: 'Wolkenbank', hint: 'Treibgut gesichtet', icon: 'feather' },
      ridge: { label: 'Grat', hint: 'Handelsroute, Räuber gesichtet', icon: 'lantern' },
      ridgeRaiders: { label: 'Grat', hint: 'Räuber gesichtet', icon: 'lantern' },
      crosswind: { label: 'Querwind', hint: 'wechselhaft', icon: 'wind' },
      passage: { label: 'Passage', hint: 'Mission 3 · Fahrt unter Beschuss', icon: 'arch' },
      /** QA F9: Gegend `<region>Done` gilt nach dem Sieg in der Mission des Teilstücks */
      passageDone: { label: 'Passage', hint: 'befahren · ruhige Fahrt', icon: 'arch' },
      locked: { label: 'Gesperrt', hint: 'folgt', icon: 'lock' },
      // M7 3.4: Gegenden des Sturmgürtels (Zeichen: wind = Böen, bolt = Blitzfeder, eye = Spirale)
      stormfront: { label: 'Sturmfront', hint: 'Böen, Wetterleuchten, kurze Gewitterzelle', icon: 'wind' },
      thundercell: { label: 'Gewitterzelle', hint: 'Blitze, Räuber gesichtet', icon: 'bolt' },
      gustlane: { label: 'Böenschneise', hint: 'starke Böen, viel Treibgut', icon: 'wind' },
      eyewall: { label: 'Augenwand', hint: 'nur mit Laternenlicht', icon: 'eye' },
      eyewallDone: { label: 'Augenwand', hint: 'befahren', icon: 'eye' },
      stormLocked: { label: 'Glutriff', hint: 'folgt', icon: 'lock' },
      // M9 3.3: Gegenden des Glutriffs (Zeichen: spiral = Aufwind, lantern = Räuber, ember = Glut, arch = Passage, bell = Esse)
      glowfringe: { label: 'Glutsaum', hint: 'Flaute, erste Aufwinde', icon: 'spiral' },
      ashbank: { label: 'Aschebank', hint: 'Steigfund, Räuber gesichtet', icon: 'lantern' },
      ventlane: { label: 'Schlotgasse', hint: 'viele Aufwinde', icon: 'spiral' },
      sparkfield: { label: 'Funkenflur', hint: 'lange Fahrt, ruhig', icon: 'spiral' },
      risewall: { label: 'Steigwand', hint: 'Räuber reiten die Thermik', icon: 'lantern' },
      ashstream: { label: 'Aschestrom', hint: 'Mission 8 · Fahrt durch die Asche', icon: 'arch' },
      ashstreamDone: { label: 'Aschestrom', hint: 'befahren', icon: 'arch' },
      ashstreamEdge: { label: 'Aschestrom-Rand', hint: 'erst nach Mission 8', icon: 'spiral' },
      maw: { label: 'Schlund', hint: 'nur mit kalten Siegeln', icon: 'bell' },
      emberLocked: { label: 'Glutriff', hint: 'folgt', icon: 'lock' },
    } as Record<string, { label: string; hint: string; icon: string }>,
    /**
     * Fahrplan (5.2): je Teilstück Los nach `legs[].pool`, eventAt gleichverteilt, Seed im Testmodus testSeed. Regeln je einfachem
     * Weg A→D (`paths`): ≥ minWreckPerPath Wracks, ≤ maxAmbushPerPath Hinterhalte; jede Art ≥ 1× im Plan. Verletzt → neu ziehen
     * (höchstens maxTries), danach `fallback`.
     */
    plan: {
      eventAtMin: 0.35, eventAtMax: 0.65, testSeed: 1, maxTries: 128, maxAmbushPerPath: 1, minWreckPerPath: 1,
      fallback: { 'A-B': 'wreck', 'A-C': 'trader', 'B-C': 'ambush', 'B-D': 'wreck', 'C-D': 'wreck' } as Partial<Record<LegId, TravelEventKind>>,
      paths: [['A-B', 'B-D'], ['A-C', 'C-D'], ['A-B', 'B-C', 'C-D'], ['A-C', 'B-C', 'B-D']] as readonly (readonly LegId[])[],
      /**
       * M7 3.4: Plan des Sturmblatts – eigener Zufallsstrom mulberry32(seed ^ hash(stream)), damit das Wolkenmeer bitgleich bleibt.
       * Je einfachem Weg E→G ≥ minCargoPerPath Sturmgut, ≤ maxAmbushPerPath Hinterhalte; Arten in require je ≥ 1×.
       */
      storm: {
        stream: 'storm', paths: [['E-F', 'F-G'], ['E-G']] as readonly (readonly LegId[])[], minCargoPerPath: 1, maxAmbushPerPath: 1,
        require: ['cargo', 'trader'] as readonly TravelEventKind[],
        fallback: { 'E-F': 'cargo', 'F-G': 'trader', 'E-G': 'cargo' } as Partial<Record<LegId, TravelEventKind>>,
      },
      /**
       * M9 3.3: Plan des Glutblatts – eigener Strom mulberry32(seed ^ hash('ember')). Je einfachem Weg I→L ≥ minUpdraftPerPath
       * Steigfund; ≤ maxAmbushPerLeg Hinterhalt je Teilstück (die Lose geben höchstens einen); Arten in require je ≥ 1×.
       */
      ember: {
        stream: 'ember', paths: [['I-J', 'J-K', 'K-L'], ['I-K', 'K-L']] as readonly (readonly LegId[])[], minUpdraftPerPath: 1, maxAmbushPerLeg: 1,
        require: ['updraft', 'trader'] as readonly TravelEventKind[],
        fallback: { 'H-I': 'updraft', 'I-J': 'wreck', 'J-K': 'trader', 'I-K': 'updraft', 'K-L': 'updraft', 'K-M': 'trader' } as Partial<Record<LegId, TravelEventKind>>,
      },
      /**
       * Beidrehen (5.3): Bremsen s; Toast-Texte je Art. Darstellung: Besucher (Wrack/Floß) fährt aus approach m heran (in dockTime),
       * zweiter Glockenschlag nach bellGap s; Plünderungs-Funkenstrom plunderFx s mit plunderFxRate Durchläufen je s
       */
      heaveTime: 6, approach: 120, bellGap: 0.7, plunderFx: 1.5, plunderFxRate: 2.3,
      heaveToast: { wreck: 'Insel dreht bei – ein Wrack treibt heran', trader: 'Insel dreht bei – ein Krämerfloß legt an', ambush: 'Insel dreht bei – Hinterhalt!' } as Record<string, string>,
    },
    /**
     * Wrack (6.2): Insel (Seed aus dem Ereignis), Kantenabstand/Höhe wie Ankerinseln; Deck-Kisten (Abstand von der Wrackmitte m,
     * Winkel-Streuung), Treibgut (Lage relativ zur Heimatinselmitte, Höhe relativ zur Inselkante); erstes Wrack: Kniff-Rolle.
     * leaveTime: Wrack treibt nach dem Weiterfahren so lange ab (s, nur Darstellung).
     */
    /**
     * M7 6 Sturmgut: count Bündel ruhen in der Welt, spawnAhead m vor der Insel (entlang der Fahrt), je spacing m hintereinander,
     * seitlich lateral m (abwechselnd links/rechts), Höhe height m zur Inselkante; verwehen despawnBehind m hinter der Insel. Liegt
     * das letzte Bündel näher als endMargin m am Ziel, rücken alle nach vorn (nie näher als minAhead m beim Erscheinen). Böen
     * versetzen um gustShift m quer (weich, gustShiftTime s). Inhalt: erstes Sturmgut firstKey + Rest aus pool, jedes Bündel anders.
     */
    cargo: {
      count: 3, spawnAhead: 260, spacing: 60, lateral: [40, 80] as readonly number[], height: [-5, 25] as readonly number[], despawnBehind: 260,
      endMargin: 40, minAhead: 60, gustShift: 8, gustShiftTime: 1.5, beamRange: 220, firstKey: 'lightningRod:crystal',
      pool: ['lightningRod:glut', 'hailTower:glut', 'vault:glut', 'turret:glut', 'pylon:glut', 'windmill:glut', 'generator:glut'] as readonly string[],
      toast: 'Sturmgut voraus – 3 Bündel', bobAmp: 0.4, bobFreq: 0.3,
    },
    /**
     * M9 5.1 Steigfund: Riffsäule ahead m voraus (entlang der Fahrt, weltfest), seitlich lateral m; das Bündel startet start m
     * (relativ zum Herzstein-Fuß) und steigt rise m/s, weg bei top m. Inhalt items Relikte verschiedener Arten aus pool; der erste
     * Steigfund eines Spielstands enthält firstKey, falls I1 noch nicht gefunden.
     */
    /** M10: Bündel startet tiefer (−55 statt −40): der langsamere Gleiter kreist sonst ohne Säule auf Starthöhe, bis es vorbeisteigt (V21) */
    updraft: {
      ahead: 220, lateral: [50, 80] as readonly number[], start: -55, rise: 2.5, top: 120, beamRange: 220, items: 2, firstKey: 'vent:crystal',
      pool: ['vent:glut', 'hangar:glut', 'generator:glut', 'pylon:glut', 'hailTower:glut', 'turret:glut', 'lightningRod:glut'] as readonly string[],
      toast: 'Steigfund voraus – ein Bündel steigt in der Glut', bobAmp: 0.3, bobFreq: 0.4,
    },
    wreck: {
      radius: 6, plateau: 0.6, depth: 6, edgeGap: 10, yOffset: -3,
      deckCount: 2, deckPool: ['windmill:glut', 'generator:glut', 'turret:glut', 'pylon:glut'] as readonly string[], deckR: 2.6,
      driftCount: 2, driftDist: [40, 75] as readonly number[], driftHeight: [-8, 22] as readonly number[], driftSectorDeg: 70,
      driftMinGap: 15, padClearDeg: 20, beamRange: 220, firstWreckKniff: 'sail' as KniffId, firstWreckGlut: 1,
      driftPool: ['windmill:glut', 'generator:glut', 'turret:glut', 'pylon:glut'] as readonly string[],
      leaveTime: 10, bobAmp: 0.25, bobFreq: 0.35,
    },
    /**
     * Händler (7): Planke dockGap m an der Kante, Reichweite des Kontextknopfs (m vom Planken-Ende), Preise (E), Grenzen je Besuch.
     * Das Floß ist eine kleine Plattform (Radius raftRadius m), Planke plankLength m lang.
     */
    trader: {
      dockGap: 0.6, interactRange: 3, sellCrystal: 20, sellGlut: 35, sellMax: 3,
      buyPool: ['turret:glut', 'pylon:glut', 'generator:glut', 'windmill:glut'] as readonly string[], buyGlut: 60, partPrice: 1,
      /** M7 6.3: Kauf-Angebot im Sturmgürtel */
      buyPoolStorm: ['lightningRod:glut', 'turret:glut', 'pylon:glut', 'hailTower:glut'] as readonly string[],
      /** M9 5.3: Kauf-Angebot im Glutriff; Ankauf zusätzlich der Blitzfänger (Platz schaffen) */
      buyPoolEmber: ['vent:glut', 'hangar:glut', 'turret:glut', 'pylon:glut'] as readonly string[],
      sellExtra: ['lightningRod:crystal', 'lightningRod:glut'] as readonly string[], sellExtraPrice: 35,
      /**
       * M9 5.3 (Teilkapitel L–M, Lead-Entscheidung Q4): fester Händler am Glimmhang (Wegpunkte mit station: true). Liegt, solange die
       * Insel dort ankert und kein Kampf läuft, als Floß an der Kante (Richtung = Ankerplatz + dirDeg). Glutriff-Angebot (buyPoolEmber,
       * je Besuch eines aus dem Besuchs-Seed) und „Glut-Ankauf“: höchstens sellMax Verkäufe je Besuch (statt sellMax), Glut-Relikte zu
       * sellGlut E. Kein „Weiterfahren“ – man legt über die Himmelskarte ab. Zähler gelten je Besuch (neu beim Ankern).
       */
      station: { dirDeg: 55, sellMax: 5, sellGlut: 40, name: 'Glutkrämer' },
      noLoopFactor: 1.6, maxRows: 6, raftRadius: 3.2, plankLength: 2.2, yOffset: -0.9,
    },
    /**
     * Hinterhalt (8): Vorwarnung/Angriff (s), Gruppen (Richtung relativ, + dirOffset aus dem Ereignis-Seed), Belohnung, Plünderung
     * (Herz-Anteil, Speicher-Anteil), Weiterfahrt nach resumeDelay s. wave: Wellen-Kennung der Nebenwelle im Kampf-Modul.
     */
    ambush: {
      warningTime: 10, attackTimeout: 120,
      // Etappe 3 (Leitentscheidung V4/V5, Designer-Freigabe): Hauptgruppe 8 S + 4 B aus der schwächsten Richtung, nach 15 s 6 S + 3 B
      // 40° daneben; Härte 1,2 (+0,05 je befahrenem Teilstück, höchstens 3) – vorher 6 S / 4 S + 1 B, Härte 1, Drehung per Los
      groups: [{ t: 0, dir: 0, swarmers: 8, bombers: 4 }, { t: 15, dir: 40, swarmers: 6, bombers: 3 }] as readonly WaveGroupDef[],
      dirOffsets: [0, 45, 90, 135, 180, 225, 270, 315] as readonly number[], hpMul: 1.2,
      /** M9 7.2: Hinterhalt auf K–L ab Sieg in Mission 7 – dazu soarersKL Aschesegler, soarerAt s nach Angriffsbeginn von unten */
      soarersKL: 4, soarerAt: 6,
      /**
       * Etappe 3 (Leitentscheidung V4/V5): Anflug aus der am schwächsten verteidigten Richtung (Abwehr-Gewicht je Bauart, cos-gewichtet;
       * mainDir = Gruppen-Richtung, die dorthin zeigt), Gleichstand ± tie → näher am Heck. Härte steigt je befahrenem Teilstück.
       */
      weakSide: { mainDir: 0, tie: 0.05, glutMul: 1.5, weights: { turret: 1, pylon: 0.5 } as Record<string, number> },
      hpPerLeg: 0.05, hpLegs: 3,
      rewards: [{ kind: 'energy', amount: 30 }] as readonly WaveReward[],
      rewardPool: ['turret:glut', 'pylon:glut', 'windmill:glut'] as readonly string[],
      plunderAt: 0.2, plunderShare: 0.4, resumeDelay: 5, wave: 100,
      /**
       * QA-Nachbesserung F2: plunderShare bezieht sich auf den Speicher bei Angriffsbeginn. Fehlen beim Plündern mehr als
       * plunderRestMin E, nehmen die Räuber ersatzweise ein Relikt (Truhe vor Gürtel, die häufigste Art; bei Gleichstand die billigere).
       */
      plunderRestMin: 1,
      /** Belohnungs-Relikt neben dem Herzstein: Winkel (Grad) */
      rewardAngleDeg: 200,
    },
    /** M5 3.1/5.4: Steuerpult an der Herzstein-Wiege (lokal zur Wiege, vor Skalierung) – Mast trägt das Zugsegel */
    helm: { x: -1.9, z: 1.0, yawDeg: 30, mastHeight: 3.2, wheelSpin: 0.6 },
    /** Antrieb (4.2): Stufen (Geschwindigkeit voll versorgt m/s, Bedarf E/s), Beschleunigen/Bremsen (s), Kreis */
    drive: {
      drift: { speed: 4, rate: 0 }, cruise: { speed: 8, rate: 1.0 }, full: { speed: 12, rate: 3 },
      default: 'cruise' as DriveStage, accelTime: 6, decelTime: 6, unlockMission: 'm3', circle: 'maintenance' as EnergyCircle,
      /**
       * M5 9.4 Fahrthebel: Namen der Stufen, Toast nach dem Umschalten (s, Echtzeit), HUD-Maße (Desktop-Symbol, Touch-Tippfeld px);
       * Touch-Lage unter dem Pause-Knopf links neben der Weiche (left/top px, ≥ gapPx zur Weiche).
       */
      names: { drift: 'Treiben', cruise: 'Fahrt', full: 'Volle Fahrt' } as Record<DriveStage, string>,
      toastTime: 1.2, deskPx: 28, touchPx: 44, touchLeftPx: 14, touchTopPx: 64, gapPx: 6,
      /** QA-Nachbesserung F3: Ankunfts-/Tor-Schätzung rechnet mit mindestens dieser Geschwindigkeit (m/s; Schutz gegen 0) */
      etaMinSpeed: 1,
    },
    /**
     * Ankerplatz (4.5): Ablegen/Anlegen (s), Collider ab Kantenabstand colliderDrop m, Ankerinsel sichtbar bis spawnDistance m,
     * Richtung angleDeg. approachMaxDeg: Anfahrt/Abfahrt der Ankerinsel weicht höchstens so weit von der radialen Richtung des
     * Ankerplatzes ab – so kreuzt keine Ankerinsel die Heimatinsel (Umsetzungsnotiz).
     */
    dock: { undockTime: 8, dockTime: 8, colliderDrop: 40, spawnDistance: 400, angleDeg: 135, approachMaxDeg: 75 },
    /**
     * Darstellung (4.3). cloudWrap: Umlaufkasten der Wolkenbänke und fernen Inseln (m; 1800 statt 1200: alle heutigen Wolkenbänke
     * liegen ≤ 740 m weit und damit außerhalb der Randzone – beim ersten Verschieben springt und schrumpft nichts; Umsetzungsnotiz),
     * wrapFade: Ein-/Ausblenden am Kastenrand (m, über die Größe). Ferne Inseln: die vorhandenen aus sky.ts ziehen mit (keine neuen
     * Formen, keine Collider). streaks: Windlinien (eine InstancedMesh), sichtbar ab minSpeed m/s.
     */
    visual: {
      cloudScrollMul: 1.0, cloudWrap: 1800, wrapFade: 150,
      streaks: { count: 40, countTouch: 20, minSpeed: 6, length: 7, area: 70, height: [-6, 22] as readonly number[] },
      apparentWindMix: 0.5,
      /** M5 3.4/9.6: Passage-Kulisse – Felsnadeln unter der Insel (Spitzen ≤ tipMax relativ zur Kante, seitlich side m) und Torfelsen */
      passage: {
        needles: 36, needlesTouch: 20, seed: 4242, span: 420, side: [90, 160] as readonly number[], tipMax: -22, tipSpread: 14,
        height: [40, 90] as readonly number[], thickness: 0.14, color: '#6d6474',
        gateColor: '#a08c7c', gateWidth: 9, gateBottom: -70, gateTop: 30, gateSide: 70, gateOpenDist: 40, gateOpenTime: 4,
      },
      /** M5 9.6: Wasserfall der Stillen Bucht (Winkel relativ zur Richtung Heimatinsel, Grad) */
      waterfall: { node: 'E' as NodeId, offsetDeg: 25, width: 3.2, drop: 30, color: '#cfeaf6' },
    },
  },
  /**
   * M7 4 – Sturm (docs/specs/M7-sturmguertel.md). Wirkt nur im Sturmgürtel (Wegpunkte/Teilstücke des Blatts 'storm'; Ankerplatz E
   * bleibt Stufe 0). Beschleunigungen m/s², Zeiten s Simulationszeit, Winkel Grad (atan2(z, x)). fromDeg: Richtung, AUS der es weht.
   */
  storm: {
    fromDeg: 250, windMean: 0.9, windMin: 0.6, windMax: 1.2, blendTime: 4,
    /** je Stufe: Böen-Abstand (Beginn zu Beginn, gleichverteilt), Querbeschleunigung Gleiter/Geschosse, Figur in der Luft, Windräder */
    levels: {
      1: { gustEvery: [10, 16], gustAccel: 4, airAccel: 1.5, millMul: 1.5, strikeEvery: null },
      2: { gustEvery: [9, 14], gustAccel: 6, airAccel: 2, millMul: 1.6, strikeEvery: [12, 18] },
      3: { gustEvery: [8, 12], gustAccel: 7, airAccel: 2.5, millMul: 1.7, strikeEvery: [6, 10] },
    } as Record<1 | 2 | 3, StormLevelDef>,
    /** Randglanz der Gegner ab Stufe 1 (Stufe 2 der Umsetzung), Richtungsmarker ab dieser Entfernung (m) */
    enemyRim: 0.35, markerFrom: 120,
    /**
     * Böe (4.2): Vorwarnung warn s → Böe duration s (Anstieg/Abfall je ramp s). Richtung fromDeg ± spreadDeg. Gleiter-Rollimpuls
     * (Grad), Faktor Geschosse, Bomben; Schlierenwand aus streakWall Windlinien (sichtbar während der Vorwarnung, läuft quer über die
     * Insel: Start wallStart m in Luv, Ende wallEnd m in Lee, Breite wallSpan m). Wimpel-Puls: pulses × in der Vorwarnung.
     */
    gust: {
      warn: 2.5, duration: 3, ramp: 0.5, spreadDeg: 50, gliderRollDeg: 8, projectileMul: 1, bombMul: 0.6, streakWall: 12,
      /**
       * M7 Stufe 2 (Lead-Entscheidung V2): Faktor nur für die Geschosse der eigenen Türme (bemannt und Automatik) zusätzlich zu
       * projectileMul – leichte Turmkugeln treiben stärker als Feindbolzen, Bomben oder Hagel. Die Automatik hält nicht vor; wer
       * bemannt, sieht den Wimpel und hält vor. Gemessen mit der Harness (V2, Kap. 25).
       */
      turretShotMul: 7,
      wallStart: 60, wallEnd: -40, wallSpan: 70, wallHeight: [-2, 14] as readonly number[], pulses: 2,
      /** erste Böe nach Betreten der Region frühestens nach firstMin s (gleichverteilt bis zum ersten gustEvery-Wert) */
      firstMin: 4,
      /** Gleiter: Böen-Versatz klingt nach der Böe mit dieser Zeitkonstante ab (s) */
      gliderDriftTau: 1.2,
      /**
       * M7 Stufe 3 – Funkenflug (V3, Kap. 26): Platzt eine Bombe am Boden in einer Böe (Hüllkurve ≥ minEnv), trägt der Sturm count
       * Glutstücke nach Lee: Fächer ± spreadDeg (je Bombe ± jitterDeg versetzt), Weite dist m × Hüllkurve, Flugzeit flight s. Landet
       * eines höchstens radius m neben einem Gebäude-Collider: damage Schaden (Kuppeln dämpfen). Pool je Kampf.
       */
      embers: { count: 3, spreadDeg: 30, jitterDeg: 6, dist: [6, 13] as readonly number[], flight: 0.9, radius: 2.0, damage: 14, minEnv: 0.3, pool: 36 },
    },
    /** Sicht (4.4): Nebel near/far (m), Farbe, Sonnenlicht-Faktor und Farbtemperatur-Verschiebung (kälter, 0..1 Richtung Blau) */
    fog: {
      1: { near: 120, far: 620, color: '#6f7f96', sun: 0.75, cool: 0.35 },
      2: { near: 90, far: 460, color: '#56627a', sun: 0.6, cool: 0.45 },
      3: { near: 90, far: 460, color: '#56627a', sun: 0.6, cool: 0.45 },
    } as Record<1 | 2 | 3, { near: number; far: number; color: string; sun: number; cool: number }>,
    /**
     * M7 4.3 Blitze (Stufe 2): Blitzmal warn s vor dem Einschlag am Endziel; groundShare freier Boden (≥ groundClear m von Figur,
     * Herzstein und Sockeln; Ring groundR[0]..groundR[1] m um die Mitte), sonst ein Gebäude gewichtet mit seiner Höhe; Schaden damage ×
     * Härte der Welle (× cellDamageMul des Teilstücks). Figur näher als nudgeRadius m: Schubs nudge m, kein Schaden. Licht: Einschlag
     * +flashLight für flashTime s („Blitze dämpfen“ flashDim), Wetterleuchten +sheetLight für sheetTime s alle sheetEvery s (Stufe ≥ 1;
     * gedämpft sheetDim); höchstens maxFlashesPerSec Aufhellungen je s Echtzeit. Brandfleck scorchTime s (Pool scorchPool).
     * Donner nach Abstand / sound s. Strahl boltTime s. Erster Blitz frühestens firstMin s nach Beginn. Zellen: Abstand cellEvery, erste
     * firstGround Einschläge auf Boden (Teilstück mit firstGround).
     */
    strike: {
      warn: 2.0, groundShare: 0.25, groundClear: 4, groundR: [5, 20] as readonly number[], damage: 60, nudgeRadius: 2.5, nudge: 1.5,
      flashLight: 0.35, flashTime: 0.12, flashDim: 0.12, sheetLight: 0.15, sheetTime: 0.2, sheetDim: 0.05, sheetEvery: [6, 20] as readonly number[],
      maxFlashesPerSec: 3, scorchTime: 6, scorchPool: 6, sound: 340, boltTime: 0.15, firstMin: 3,
      /** Gewitterzellen auf Fahrt: Abstand der Blitze (s, gleichverteilt) – V4 (Schaden je Zelle 120–260 HP) */
      cellEvery: [8, 12] as readonly number[],
      /** Darstellung: Blitzmal-Radius (m), Funken je Einschlag (× Effektdichte), Vorleuchten-Säule (Höhe m), Kamerawackeln/Vibration */
      markRadius: 1.6, sparks: 12, glowHeight: 60, shake: 0.15, shakeRange: 30, nearSound: 40,
      /** M7 Stufe 3 (V5): Fangradius bis zur Gebäudekante (Collider-Radius) statt bis zur Mitte – robuster gegen die Aufstellung */
      rodEdge: true,
      /**
       * M7 Stufe 3 Lesbarkeit (auch vor hellem Himmel): dunkle Kontrastkante um Strahl/Bögen (Breite × edgeWidth, Deckkraft edgeOpacity)
       * und unter dem Blitzmal (markEdge); Himmel dunkelt gloomLead s vor dem Einschlag um bis zu gloom ab (keine Aufhellung, V17
       * unberührt; „Blitze dämpfen“ halbiert); Leuchtring am Boden (ringRadius m, ringTime s)
       */
      read: { edgeWidth: 2.6, edgeOpacity: 0.55, markEdge: 0.5, gloom: 0.28, gloomLead: 0.6, ringRadius: 4.5, ringTime: 0.6 },
    },
    /** Regen-Streifen je Stufe 0..3 (Windlinien-Pool), schräg nach fromDeg; Fallgeschwindigkeit m/s, Länge m */
    rain: { count: [0, 20, 36, 36] as readonly number[], countTouch: [0, 12, 18, 18] as readonly number[], slantDeg: 20, fallSpeed: 22, length: 3.2 },
  },
  /**
   * M9 4 – Glut (docs/specs/M9-glutriff.md). Wirkt nur im Glutriff (Wegpunkte/Teilstücke des Blatts 'ember'); außerhalb Stufe 0 und
   * bitgleich. Höhen relativ zum Herzstein-Fuß (≈ Inselkante, y 0), Radien m, Zeiten s Simulationszeit.
   */
  ember: {
    blendTime: 4, windMean: 0.45, windMin: 0.3, windMax: 0.65, levelMul: [0, 1, 1.1, 1.2] as readonly number[],
    enemyRim: 0.35, markerFrom: 120, boundsMinY: -150, ashTint: 0.12,
    /** Flaute-Hinweis beim ersten Ankern an I; Hochfund-Hinweis beim ersten Stehen unter einer Säule auf einem Ankerfels (5.2) */
    calmHint: 'Flaute – die Windräder drehen träge', calmHintTime: 5,
    liftHint: 'Spring in den Aufwind – die Glut trägt dich', liftHintTime: 5,
    /**
     * 4.2 Thermik: Riffsäulen (Kern/Rand-Radius, Unter-/Oberkante, je Wegpunkt perNode Säulen in dist m von der Heimatinsel-Mitte, nie
     * im Sektor ± dockClearDeg um den Ankerplatz; auf Teilstücken alle legEvery m eine, seitlich legSide m). lift(r) = liftMax ×
     * clamp((outer − r) / (outer − core), 0, 1), oben über topFade m auslaufend. Gleiter: Steigen nähert sich lift (τ tau s), Boost
     * lädt × boostRegenMul, höchstens maxClimb m/s. Figur in der Luft: Ziel lift (τ), Jetpack-Verbrauch × jetBurnMul im Kern.
     * Bomben: Fallbeschleunigung × bombGravMul innerhalb des Rands.
     */
    thermal: {
      riff: { core: 12, outer: 24, bottom: -140, top: 120, perNode: [3, 5] as readonly number[], dist: [45, 110] as readonly number[], dockClearDeg: 35, legEvery: [120, 200] as readonly number[], legSide: [40, 90] as readonly number[],
        /** R4: Streuung je Säule (Anteil des Abstands), erste Teilstück-Säule nach legFirst · Abstand, Inselkante der Nadelsäulen itopAbove m über yOffset, Heimatkante für die Ankerplatz-Schätzung (Harness) */
        spread: 0.7, legFirst: 0.5, itopAbove: 2, homeEdgeEst: 30 },
      /** R4: Säule bzw. Glocke wirkt (Bombenfall, Segler) erst ab dieser Stärke (Klappe halb offen) */
      minStr: 0.5,
      /** tau gilt für Segler (Gegner). M10: playerTau 2 für den Spieler-Gleiter (vorher wie tau 0,8) – der langsamere Gleiter (Reise
       *  16 m/s) ist beim Durchflug länger im Kern; die trägere Antwort hält den Höhengewinn bei ≈ 13 m (V2 wie vorher), Kreisen 7–8 m/s */
      glider: { lift: 9, tau: 0.8, playerTau: 2, boostRegenMul: 3, maxClimb: 22 },
      /** M10: lift 5 (vorher 4) – Jetpack-Steigen in der Säule bleibt bei 10 m/s (maxRiseSpeed 5 + 5), obwohl das Jetpack ruhiger steigt */
      figure: { lift: 5, tau: 0.5, jetBurnMul: 0.35, topFade: 5 },
      bombGravMul: 0.45,
    },
    /** 4.3 Steigstoß (Stufe 2 der Umsetzung) – Werte schon hier, wirkt erst mit Stufe 2 */
    pulse: { warn: 2, duration: 2, rampIn: 0.3, rampOut: 0.5, every: { 2: [16, 24], 3: [10, 16] } as Record<2 | 3, readonly number[]>, mul: 2.2, bombKick: 8, maxVisible: 2, ceilingDamp: 15, soarerTumble: 2, tumbleHitMul: 1.3 },
    /** 4.4 Sicht: Nebel near/far, Nebelfarbe, Sonne, Himmel oben, Unterlicht (Halbkugel-Boden in Glutfarbe underColor) */
    fog: {
      1: { near: 150, far: 800, color: '#9a7468', sun: 0.7, sky: '#4b4f7a', under: 0.35 },
      2: { near: 120, far: 600, color: '#7a5550', sun: 0.6, sky: '#3c3e66', under: 0.45 },
      3: { near: 120, far: 600, color: '#7a5550', sun: 0.6, sky: '#3c3e66', under: 0.45, underPulse: [0.2, 0.05] as readonly number[] },
    } as Record<1 | 2 | 3, { near: number; far: number; color: string; sun: number; sky: string; under: number; underPulse?: readonly number[] }>,
    underColor: '#ff8a3c', sunWarm: '#ffc98e',
    /** Aschepartikel je Stufe 0..3 (Windlinien-Pool, steigend) */
    ash: { count: [0, 24, 40, 40] as readonly number[], countTouch: [0, 14, 20, 20] as readonly number[], rise: 3, length: 0.6 },
    /**
     * 12.2/12.6 Darstellung: Glutgrund (groundDepth m unter der Insel), untere Wolkenbänke im Glutriff × cloudsBelowMul (Spar-Hebel),
     * Basaltnadel (Sechskant-Stapel, Spitze r needleTop m, Fuß needleBase m), Säulen-Zylinder (Deckkraft), Flocken je Säule.
     * Befund Stufe 1: Glut-Leuchten der Adern und Risse je Glutstufe 0..3 (Stufe 3 pulsiert ± glowPulse mit glowPulseHz) – Stufe 1 dunkler,
     * damit die Risse durch den Nebel nicht sandfarben lesen; Wolken im Glutriff warm getönt (cloudTint, Anteil cloudTintMix; Fassung
     * „Einfach“) und um Säulen ausgedünnt: Puffs innerhalb cloudClear[0] × Rand verschwinden, bis cloudClear[1] × Rand laufen sie auf.
     */
    view: {
      groundDepth: 300, groundSize: 7000, cloudsBelowMul: 0.6, needleTop: 2.5, needleBase: 3.6, columnOpacity: 0.16, flakesPerColumn: 40, flakesTouch: 16,
      glow: [0, 0.3, 0.55, 0.8] as readonly number[], glowPulse: 0.12, glowPulseHz: 0.5,
      /**
       * Q5: Glut-Funken/Ascheflocken – Weltgröße size m (× 0,7…1,3 je Flocke, Vorwarnung/Stoß größer), minPx … maxPx (Touch maxPxTouch)
       * Bildschirmpixel, nah ausgeblendet near [unsichtbar, voll] m. Hitze je Flocke kühlt beim Steigen um cool je Steighöhe ab; ashShare der
       * Flocken sind von Beginn an Asche. Farbe: Kern core → Glut ember → Asche ash (Schwellen ashBelow/glowAbove), Asche-Deckkraft ashAlpha.
       */
      flake: {
        size: 0.34, minPx: 1.6, maxPx: 7, maxPxTouch: 6, near: [6, 18] as readonly number[], cool: 0.8, ashShare: 0.25,
        // Grafik-Runde 15: Kern wärmer (vorher [1, 0.74, 0.38] × 1,35 – lief im Bild fast weiß aus)
        core: [1.0, 0.56, 0.2] as [number, number, number], ember: [0.95, 0.34, 0.08] as [number, number, number], ash: [0.16, 0.13, 0.12] as [number, number, number],
        coreGain: 0.15, ashBelow: 0.12, glowAbove: 0.45, ashAlpha: 0.55,
      },
      cloudTint: '#ffb48a', cloudTintMix: 0.45, cloudClear: [1.1, 1.9] as readonly number[], /** R5: Lichtungen alle clearRefresh s (Spielzeit) nachführen */ clearRefresh: 2,
      /**
       * M9 I–L (Grafik-Runde 13): neue Wolken im Glutriff – multiplikative Tönung cloudTintArt, Anteil cloudTintArtMix (× Glut-Gewicht),
       * Nah-Ausblenden verlängert auf cloudNearFade [unsichtbar, voll] m (Standard 14–42 m): nahe Bänke vor Nadeln/Kernen verdecken
       * sonst das Motiv.
       */
      cloudTintArt: '#d9826a', cloudTintArtMix: 0.7, cloudNearFade: [45, 120] as readonly number[],
      /**
       * Runde 22 (Lesbarkeit): Säulen-Dunst hinter der Spielfigur abschwächen – Abstand zur Figur auf dem Bildschirm (Anteil der
       * Bildhöhe) innen/außen und Restdeckkraft innen. Die Figur hebt sich so auch vor der hellsten Lichtbahn ab.
       */
      hazeClear: [0.06, 0.2, 0.15] as readonly number[],
      /**
       * Glutgrund (Shader, beide Stile; m bzw. Farben linear 0..1): Fließrichtung flowAngle (rad), Drift flowSpeed m/s, Streckung längs
       * stretch; Verzerrung warp m auf warpScale m; Schollen als Zellen plateBig m, verzerrt um cellWarp m durch Rauschen auf plateMid m (Fugenbreite
       * crackWidth in Zelleinheiten), dort zerfallend in Bruchstücke plateSmall m (nicht Touch); Strömungsbänder alle bandSpacing m, glühend nur oberhalb hotBand;
       * feines Muster blendet von fadeFine[0] bis [1] m Abstand aus, grobes von fadeBig[0] bis [1] (danach weiche Fläche); Rauch auf
       * smokeScale m, Deckung smoke[nah, fern]; eigener Nebel mit Nebelfarbe × fogDark (dunkler unter dem Dunst).
       */
      ground: {
        flowAngle: 0.6, flowSpeed: 0.35, stretch: 2.2, warp: 60, warpScale: 420,
        plateBig: 70, plateMid: 120, cellWarp: 45, plateSmall: 22, crackWidth: 0.07, bandSpacing: 520, hotBand: [0.78, 1.05] as readonly number[],
        fadeFine: [520, 1000] as readonly number[], fadeBig: [1100, 2600] as readonly number[],
        smokeScale: 380, smoke: [0.2, 0.5] as readonly number[], fogDark: 0.55,
        crust: [0.07, 0.048, 0.045] as const, halo: [0.75, 0.22, 0.05] as const, vein: [1.0, 0.6, 0.26] as const, smokeColor: [0.21, 0.155, 0.145] as const,
      },
    },
  },
  save: {
    /**
     * Schlüssel bleibt. Format-Version 3 (M3: Mission, Herzstein, Turm-Automatik, Gleiter, Wellen-Checkpoint);
     * Version 2 (Gürtel, abgelegte Relikte, Reparatur) und 1 werden migriert.
     */
    key: 'driftholm.save.v1',
    /** Kennung des Fensters, das speichern darf (systems/windowGuard.ts) */
    ownerKey: 'driftholm.window',
    /** sessionStorage: Hinweis nach dem Neuladen zeigen */
    noticeKey: 'driftholm.otherWindow',
    otherWindow: 'Ein anderes Fenster hat weitergespielt. Das ist sein Stand.',
    /** M5 11: Version 5 = Version 4 + Reise (voyage); v4 wird migriert. M7 13: Version 6 = v5 + Sturmblatt, Kampagne; v5 migriert */
    version: 7,
    /** Migration v1: überzählige Relikt-Arten werden im Kreis mit diesem Radius um den Spawnpunkt abgelegt (m) */
    migrateDropRadius: 3,
    /**
     * Härtung gegen manipulierte/fremde Stände (QA F1, Review R1): höchstens so viele abgelegte Relikte insgesamt
     * (gespeicherte + Überlauf beim Laden/Migration). = belt.slotsMax × max(belt.stackSteps) = 8 × 9; Rest verfällt.
     */
    maxDropped: 144,
    /** Härtung: Missionsstatistik (Abschüsse, entkommen, verloren) höchstens so groß */
    maxStat: 1e6,
    /** zusätzlich zu ereignisbasiertem Speichern */
    autosaveInterval: 10,
  },
  /** M3 – Kampf (docs/specs/M3-kampf.md). Herzstein in der Inselmitte (Spezifikation 2). */
  heart: {
    hp: 800,
    /** Außerhalb einer Welle (calm/won) sinkt der Herzstein nie unter diese HP (keine Niederlage ohne Welle) */
    minHpOutsideWave: 1,
    /** Collider-Zylinder ab Boden (m) */
    radius: 1.4,
    height: 3.2,
    /** Deko hält diesen Abstand zur Mitte */
    clearRadius: 4,
    /** Reparatur: HP/s und Energie je HP (voll von 0: 40 E in 32 s) */
    repairHpPerSec: 25,
    repairCostPerHp: 0.05,
    /** Risse erscheinen unter diesen Anteilen (Stufe 1..3) */
    crackStages: [0.66, 0.33, 0.15] as readonly number[],
    /** Unter diesem Anteil: Knarzen der Insel, Mini-Shake, HUD-Rahmen pulsiert */
    lowWarn: 0.25,
    lowCreakInterval: 4,
    lowShake: 0.05,
    /** dumpfer Doppelschlag unter lowWarn (s) */
    lowThumpInterval: 1.5,
    /** Stein schwebt über der Wiege (m), Drehung (°/s), Puls bei vollen HP / bei 0 HP (Hz) */
    floatHeight: 0.4,
    spinDegPerSec: 12,
    pulseHzFull: 0.5,
    pulseHzEmpty: 1.6,
    colorFull: '#ffc84a',
    colorMid: '#ff8a3c',
    colorLow: '#c8452f',
    /** weißer Lichtblitz bei Treffer (s) */
    hitFlash: 0.1,
    /** Blitz des Herz-Medaillons im HUD (s, Echtzeit) */
    medalFlash: 0.2,
  },
  /** Himmelsräuber (Spezifikation 3). Winkel in Grad, Zeiten in s (Simulationszeit). */
  enemies: {
    swarmer: {
      /** Trefferkugel 1,1 m = Rumpf + Flügelansatz (Spezifikation 9.5) */
      hp: 30, speed: 16, turnDeg: 140, hitRadius: 1.1,
      boltInterval: 1.5, boltDamage: 6, fireRange: 30, fireConeDeg: 20,
      /** Formation: Abstand (m); Kreisen beginnt so weit vor dem Ziel (m, horizontal) */
      formation: 4, circleStart: 60,
      /** Kreisbahn um das Ziel: Radius und Höhe über Zieloberkante (m); Bahn wird innen gewählt, damit Schwenks im Band bleiben */
      circleMin: 14, circleMax: 22, circleUpMin: 4, circleUpMax: 10,
      /** Bahnradius wird so weit innerhalb des Bands gewählt (m) */
      circleInset: 2,
      /** Radialkorrektur: Kurs neigt sich um atan(gain · Abweichung) zur Bahn */
      circleGain: 0.6,
      /** Kursschwenks (Ausweichen) */
      jinkInterval: 1.2, jinkJitter: 0.4, jinkDeg: 25,
      /** Schwenks nur, solange die Bahnabweichung kleiner ist (m) */
      jinkBand: 2,
      /** Anflug-Weben: Kurs pendelt sinusförmig um den Formationskurs (± Grad), Periode je Schwärmer zufällig (s) */
      weaveDeg: 25, weavePeriodMin: 1.6, weavePeriodMax: 2.6,
      /** Ausweichen unter Feuer: Spielergeschoss näher als threatRadius (m) → Bedrohung threatMemory s; Reaktion sofort,
       *  danach Sperre evadeInterval ± evadeJitter s (Anflug: Webrichtung umkehren; Kreisen: neuer Schwenk + neue Bahnhöhe) */
      threatRadius: 6, threatMemory: 0.5, evadeInterval: 0.9, evadeJitter: 0.3,
      /** Gleiter-Aggro: Reichweite (m), Wahrscheinlichkeit je Prüfung, Prüfabstand (s) */
      gliderAggroRange: 40, gliderAggroChance: 0.3, gliderAggroCheck: 3,
      /** Bolzen auf den Gleiter (Nachbesserung M3): Anteil des vollen Vorhalts, Zielfehler (Kegel, Grad) –
       *  6 Verfolger zerstören einen geradeaus fliegenden Gleiter in ≈ 25–40 s, mit vollem Schub deutlich später.
       *  M10: eigener Feuertakt auf den Gleiter (s; sonst boltInterval). Der Gleiter fliegt in Reise (16 m/s) so schnell wie die
       *  Schwärmer und schüttelt sie nicht mehr ab; mit 1,5 s fiel er in ≈ 15 s. 5 s hält 25–40 s, mit vollem Schub ≫ 60 s (Messung m3gliderBolts). */
      gliderLead: { leadFactor: 0.7, scatterDeg: 4, interval: 5 },
      loot: 2,
      length: 2.2,
    },
    bomber: {
      /** M7 4.2: Bomber gleichen eine beim Abwurf schon wehende Böe zu diesem Anteil aus */
      gustLead: 0.7,
      /** HP 480 und Bombe 50 aus der Balance-Messung (Spezifikation 9.5): passiv mit 2 Türmen ≈ ein Überflug je Bomber */
      hp: 480, speed: 6, turnDeg: 25, hitRadius: 2.5,
      /** Flughöhe über Herzstein-Oberkante (m) */
      altitude: 28,
      /** Abwurf, wenn der vorhergesagte Aufschlagpunkt so nah am Herzstein liegt (m, horizontal) */
      dropWindow: 3,
      bombsPerPass: 3, bombsTotal: 6, bombSpacing: 0.35,
      /** Bombenschacht glüht nach einem Abwurf bombSpacing × bayGlowFactor s */
      bayGlowFactor: 1.5,
      /** nach dem Überflug so weit weiterfliegen, dann wenden (m) */
      overshoot: 60,
      /** Kreisen der Anflugphase beginnt in dieser Entfernung (m, horizontal) – ab dann Bombenlauf */
      runStart: 90,
      /** verschwindet beim Abflug in dieser Entfernung (m) und zählt als entkommen */
      escapeRange: 260,
      loot: 10,
      length: 7,
    },
    /**
     * M9 7.2: Aschesegler – antriebsloser Gleiter, reitet die Thermik. Gleitflug glide m/s mit Sinken sink m/s außerhalb von Säulen; in
     * einer Säule Kreisen (Radius circleR m, circleSpeed m/s waagrecht, Steigen = lift(r) wie der Gleiter, × Stufe und Stoß); Säulenwahl:
     * kürzeste Zeit bis zur Kipphöhe (Herzstein-Oberkante + tipAbove ± tipJitter m) unter den Säulen ≤ seekRange m. Sturz dive m/s auf das
     * Ziel (targetOrder, sonst nächstes Gebäude; nie Herzstein/Figur/Gleiter), Glutpfeil dropAt m über dem Ziel (dartDamage × Gegner-
     * Schaden, Splitter dartSplash m, Flugzeit dartTime s), dann Abfangen (pullUp m/s Steigen, pullTime s) und Gleiten zur nächsten Säule.
     * Steigstoß im Kern: Taumeln ember.pulse.soarerTumble s (kein Steigen, Rollen, Trefferkugel × tumbleHitMul). giveUp s ohne
     * erreichbare Säule ⇒ Abflug (entkommen). Erscheinen von unten: spawnBelow m unter der Inselkante in spawnR m Abstand. M7: Kernraub
     * (coreCarry s mit coreCarrySink m/s Sinken, Abflug mit carryAway m/s). hitRadius: Trefferkugel der offenen Schwinge.
     */
    soarer: {
      hp: 45, glide: 13, sink: 2.5, circleR: 10, circleSpeed: 7, tipAbove: 40, tipJitter: 6, dive: 32, dropAt: 10, dartDamage: 40, dartSplash: 2.5,
      dartTime: 0.45, pullUp: 8, pullTime: 1.6, seekRange: 150, giveUp: 25, hitRadius: 2.2, spawnBelow: [60, 90] as readonly number[], spawnR: [30, 46] as readonly number[],
      poolSlots: 1, killBonus: 0.5, guardShare: 0.4, coreCarry: 12, coreCarrySink: 1, carryAway: 11, coreGrab: 2.5,
      /** Einfang in die Säule (m um den Kreisradius) und Kurvenrate beim Gleiten (°/s) */
      captureBand: 4, turnDeg: 70, escapeRange: 260,
      /**
       * Stufe 3 (V10): Sturz in Pfeilform – Trefferkugel × diveHitMul (angelegte Schwinge) und Schraube um die Sturzlinie (Radius
       * diveSpiral m, diveSpin °/s): eine gerade Sturzlinie auf den Schlot neben den Türmen wäre für die Vorhalte-Automatik der
       * leichteste Schuss. hitRadius gilt für die offene Schwinge (Spannweite 7 m, 12.4).
       */
      diveHitMul: 0.45, diveSpiral: 2.5, diveSpin: 360,
      /**
       * R4 (Review): Säulenwahl – Säule wirkt ab Stärke ember.thermal.minStr, Steigen ab minClimb m/s, Ankunft ≥ topMargin m unter der Oberkante und
       * ≥ minClearance + clearExtra über dem Gelände; neue Wahl alle repick s. Kreisen: Kurvenrate × circleTurnMul, Einzug atan(circleInward
       * · Abweichung); Taumel-Sperre Stoßdauer + tumbleLockExtra s; Nase beim Tragen carryPitch rad.
       */
      minClimb: 0.5, topMargin: 5, clearExtra: 2, repick: 0.5, circleTurnMul: 1.5, circleInward: 0.5, tumbleLockExtra: 0.1, carryPitch: -0.1,
      /** R4: Erscheinen – Fächer der Segler einer Gruppe (rad je Segler); an den Nadeln (früh/reif) needleR m um die Nadel, früh earlyAbove m über der Inselkante, reif bis ripeJitter m tiefer */
      spawnFan: 0.35, needleR: [14, 22] as readonly number[], earlyAbove: [4, 10] as readonly number[], ripeJitter: 6,
      targetOrder: ['vent', 'generator', 'windmill'] as readonly string[],
      loot: 4, length: 3.2,
      /** M9 9.2 Wächter: kreist r m um die Ringmitte, auf und ab ± bob m (bobHz), Höhenregelung gain 1/s bis climb m/s; erscheint spawnBelow m unter dem Ring, spawnR m daneben */
      guard: { r: 3.5, bob: 1.2, bobHz: 0.15, gain: 0.8, climb: 4, spawnBelow: 25, spawnR: 18 },
    },
    /**
     * M7 8.2: Sturmträger – Endgegner aus vier Trefferteilen (je ein Platz im Gegner-Pool, poolSlots). Kreisbahn um den Herzstein
     * (radius m, Höhe altitude über der Herzstein-Oberkante; Phase 3 altitudeP3, Sinkrate sinkRate m/s), speed m/s, Kurvenrate
     * turnDeg °/s; Anflug aus appearDist m (Richtung appearDir °) mit approachSpeed m/s. Teile: hp (× missions.m5.hpMul),
     * Trefferkugel r m, Lage am Rumpf (fwd/side/up m). hullMul: Schaden am Kiel, solange ein Segelwerk steht. Je zerstörtem
     * Segelwerk Tempo × (1 − podSlow), Blitzruf + podStrikeDelay s, + podRewardE E, + podReserve s Zeitreserve (time.reserve.
     * killBonus.carrier). Luke: alle hatchEvery s für hatchOpen s offen, setzt hatchSwarmers Schwärmer aus (im Abstand
     * hatchSpawnGap s); zerstört ⇒ hatchClosed s zu, dann neu. Teppich: alle carpetEvery s (Phase 3 carpetEveryP3) Überflug über den
     * Herzstein, carpetBombs Bomben im Abstand carpetSpacing s, Bodenkreise carpetWarn s vorher. Blitzruf: alle callEvery s
     * (+ podStrikeDelay je fehlendem Segelwerk, ohne Segelwerk keiner) callStrikes Blitzmale auf verschiedene Gebäude (Warnzeit
     * callWarn s), Segel leuchten callGlow s vorher. Absturz crashTime s. loot/hp/hitRadius: Pool-Werte (Beute über die Regeln).
     */
    /**
     * M9 8.2: Krampe – kleine Klammer, fliegt in Trauben zu cluster (Abstand spacing m, Pendeln sway m mit swayHz) mit speed m/s auf ihr
     * Ziel (targetOrder; Lead-Entscheidung Stufe 4a: Schlot, bemannter Turm, Pylon – Kuppel fällt aus –, Generator, Turm, Windrad;
     * je schon festgekrallter/anfliegender Krampe rückt ein Ziel spread Ränge nach hinten; nie Herzstein, nie Gleiter), in cruise m über der Herzstein-
     * Oberkante; ab descendAt m (waagrecht) sinkt sie aufs Dach und krallt sich fest (≤ latchRange m vom Haltepunkt). Festgekrallt:
     * Gebäude blockiert (keine Erzeugung, kein Feuer, keine Kuppel, keine Ladung), dps HP/s Schaden (in Stücken je tick s, Kuppeln
     * dämpfen), höchstens maxAttached zugleich (weitere kreisen hoverR m über dem Ziel). Lösen: Figur ≤ freeRange m, E halten freeHold s.
     * Überladene Kuppel (boostEff ≥ repelBoost über dem Ziel): sie gleitet ab (kein Krallen) und sucht ein Ziel außerhalb; findet sie
     * keins, kreist sie. Korrekturrunde 4c (V13): repelBoost 0,6 – nur eine frische Überladung lässt abgleiten; ermüdet sie (M4 B1, Rest
     * 0,5) halten Krampen wieder; maxAttached 8 (statt 4: mit 4 „sättigt“ Ignorieren den Pool und schützt Pylon/Generator). Gelöst/abgefallen: fällt fallTime s in die Wolken (nur Bild). spawnDist m Anflug (Messreihe V11: 110 statt 170 – sonst landet kaum eine Krampe), Höhe cruise.
     */
    clamp: {
      /** M10: freeHold 0,5 / freeRange 3,5 (vorher 0,8 / 2,6) – gleicht die längeren Laufwege bei Gehen 3,6 m/s aus (M8 V11 Treiben sonst 1/10) */
      hp: 50, speed: 10, cluster: 3, spacing: 3, hitRadius: 1.0, dps: 3, tick: 0.5, maxAttached: 8, freeHold: 0.5, freeRange: 3.5,
      repelBoost: 0.6, repelRange: 14, cruise: 16, descendAt: 22, descendRate: 6, latchRange: 1.4, hoverR: 7, hoverUp: 9, recheck: 1,
      sway: 0.8, swayHz: 0.6, turnDeg: 120, spawnDist: 110, gatherDist: 30, fallTime: 3, fallSpeed: 9,
      targetOrder: ['vent', 'mannedTurret', 'pylon', 'generator', 'turret', 'windmill'] as readonly string[],
      spread: 1.5,
      /**
       * Korrekturrunde 4c (Lead, V11/V12): Schaden je Krallung dps × min(rampMax, 1 + rampPerSec × (Haltedauer − rampDelay)⁺) × (1 + stackMul × weitere
       * Krampen am selben Gebäude) – gelöst nach ≈ 5 s kaum mehr als 3 HP/s, sitzen gelassen zerstört sie ihr Gebäude.
       */
      rampDelay: 25, rampPerSec: 0.6, rampMax: 8, stackMul: 0.25,
      /** Krampe, die ihr Gebäude zerstört hat, fliegt das nächste Ziel an – höchstens hopMax-mal (danach fällt sie ab wie bisher) */
      hopMax: 1,
      loot: 2, length: 1.4,
    },
    /**
     * M9 10.2/10.3 – Glutesse (Mission 10): stehende Räuber-Schmiede tief unter der Insel. Mittelpunkt dist m waagrecht von der
     * Heimatmitte (Richtung aus dem Seed, ± dockClearDeg um den Steg ausgespart), Oberkante top m unter dem Herzstein-Fuß; Phase 3 steigt sie in
     * riseTime s auf riseDist m / Oberkante riseTop. Teile (Trefferkugel r, Lage: Ring ring m um die Mitte, up m unter der Oberkante):
     * vier Blasebälge (nur im Atemfenster offen, sonst Panzer) und der Kaltherd (erst in Phase 3). Zyklus cycleBars Takte (glowBars Glühen,
     * Rest Atmen), Vorwarnung warnBars Takte vor dem Atmen; Takt = 60/bpm × beatsPerBar s. Schlackenbogen alle slag.every s (Phase 3
     * slag.everyP3) mit count Brocken (je zerstörtem Balg −1, mindestens 1), Mal warn s vor dem Einschlag, Flugzeit flight s, Schaden damage ×
     * Gegner-Schaden, Splitter splash m; groundShare Anteil auf freien Boden; nie ≤ figureClear m an der Figur. Sog im Atmen: radius m, accel
     * m/s². Ermüdung: ab tireFrom Atemfenstern je Zyklus + tireRise m bis Oberkante tireMax. Erkalten coolTime s, Sinken crashTime s.
     * Rumpf (Gleiter-Kollision, Schüsse prallen ab): Glocke mit Radius hullTop oben bis hullBottom unten, height m hoch.
     */
    forge: {
      poolSlots: 6, dist: 70, dockClearDeg: 50, top: -75, height: 38, hullTop: 23, hullBottom: 7,
      riseDist: 80, riseTop: 5, riseTime: 12,
      bpm: 96, beatsPerBar: 4, cycleBars: 16, glowBars: 11, warnBars: 2,
      parts: {
        /** Korrekturrunde (trefferbasierter Bot): wieder 700 wie in der Spec – Atemfenster bis Phase 3 Ø 8,3 */
        bN: { hp: 700, r: 3.5, deg: 90, ring: 21, up: -9 },
        bE: { hp: 700, r: 3.5, deg: 0, ring: 21, up: -9 },
        bS: { hp: 700, r: 3.5, deg: 270, ring: 21, up: -9 },
        bW: { hp: 700, r: 3.5, deg: 180, ring: 21, up: -9 },
        /** Korrekturrunde B1: am Schalengrund (−0,62 × 38 ≈ −23,6 m) statt im Rumpf (−30) */
        core: { hp: 3200, r: 5, deg: 0, ring: 0, up: -19 },
      },
      /** Phase 3: der Kaltherd steigt im Aufstieg in die Mündung (m über der Oberkante) – in Sicht der Inseltürme und des Gleiters */
      coreOpenUp: 3,
      /** Glühen je zerstörtem Balg ganze Takte kürzer (eingefroren je Zyklus, Taktraster hat Vorrang vor „−3 s“) */
      bellowsGlowCutBars: 1, bellowsReward: 30, bellowsReserve: 2,
      /** Hüllen-Proben (m) für Schüsse, Gleiter und Sichtlinie */
      castStep: 1,
      /** Balance Stufe 5 (V22): Schaden 32 statt 45 – ohne Hagelturm-Wache 1,6 × Schlackenschaden statt 2,5 × */
      slag: { every: 9, everyP3: 7, count: 3, warn: 3, flight: 4, /** Korrekturrunde: 80 statt 32 – Druck gleichmäßig auf alle Seeds (V16) */ damage: 80, splash: 3, hitRadius: 1.2, groundShare: 0.25, figureClear: 4, groundR: [6, 24] as readonly number[], first: 4 },
      /** Balance Stufe 5 (V16): 1 Segler je Glühen statt 2 */
      soarersPerGlow: 1, soarersP3: [3, 20] as readonly number[], clampEveryOther: true, clampEveryP3: 30, firstClampP3: 10,
      suck: { radius: 30, accel: 2 },
      tireFrom: 6, tireRise: 6, tireMax: -45,
      crashTime: 6, coolTime: 3,
      /** Schlote (Krone, lokal zur Oberkante): Lage der Mündungen (Ring m, Höhe m) – Schlacke und Segler steigen dort aus */
      chimneyRing: 8, chimneyUp: 6, /** oben offene Schale: Wandstärke (m) und Tiefe (Anteil der Höhe) */ bowlWall: 2.2, bowlDepth: 0.62,
      hp: 1, hitRadius: 3, loot: 0,
    },
    carrier: {
      length: 32, poolSlots: 4, radius: [55, 65] as readonly number[], altitude: 32, altitudeP3: 22, sinkRate: 2,
      speed: 7, turnDeg: 12, approachSpeed: 22, appearDist: 300, appearDir: 20, appearCam: 2,
      parts: {
        podL: { hp: 1100, r: 2.8, fwd: -3, side: -6.5, up: 3.2 },
        podR: { hp: 1100, r: 2.8, fwd: -3, side: 6.5, up: 3.2 },
        hatch: { hp: 300, r: 2.0, fwd: 1, side: 0, up: -3.2 },
        core: { hp: 3000, r: 3.5, fwd: 13, side: 0, up: 0 },
      },
      hullMul: 0.3, podSlow: 0.35, podStrikeDelay: 10, podRewardE: 40, podReserve: 2,
      hatchEvery: 25, hatchOpen: 5, hatchSwarmers: 4, hatchSpawnGap: 1, hatchClosed: 40,
      carpetEvery: 45, carpetEveryP3: 30, carpetBombs: 8, /** Teppich-Bombe × Bombenschaden (Messung V10, Kap. 27; Korrekturrunde 2 → 2,1) */ carpetBombMul: 2.1, carpetSpacing: 0.3, carpetWarn: 1.5, /** Frist bis zum Abbruch eines Anflugs (s bei vollem Tempo; langsamer Träger entsprechend länger) */ carpetGiveUp: 60, carpetEntryR: 100, carpetEntryDeg: 40, carpetEntryReach: 35,
      callEvery: 30, callStrikes: 3, callWarn: 2.5, callGlow: 2,
      crashTime: 4, crashFall: 9,
      /** Bahnregler (rad je m Abweichung), Teppich nur bei seitlichem Versatz ≤ carpetLateral m, erste Luke/Teppich/Ruf nach
       *  diesem Anteil des Abstands; Anflug: doppelte Kurvenrate, bremst ab approachBrake m vor der Bahn */
      orbitGain: 0.08, carpetLateral: 12, firstHatch: 0.6, firstCarpet: 0.7, firstCall: 0.5, approachBrake: 60, /** Dröhnen: Puls alle humEvery s */ humEvery: 1.2,
      /**
       * Anflug: Zielpunkt auf der Bahn approachLead rad voraus (links herum), Kreisbahn ab radius[1] + approachReach m, Tempo
       * mindestens approachMinFrac × approachSpeed; Kurvenrate × approachTurnMul. Luke: erster Ausstieg hatchFirstGap s nach dem
       * Öffnen, voller Pool ⇒ neuer Versuch nach hatchRetry s. Teppich-Warnung fällt in ein Fenster von carpetWarnWindow s.
       */
      approachLead: 0.5, approachReach: 4, approachMinFrac: 0.25, approachTurnMul: 2, hatchFirstGap: 0.3, hatchRetry: 1, carpetWarnWindow: 0.3,
      hp: 1, hitRadius: 3, loot: 0,
    },
    bomb: {
      radius: 0.6, damage: 50,
      /** Abwurf so weit unter der Bombermitte (m) */
      dropOffset: 1.2,
      /** voller Schaden bis fullRadius Abstand zur Collider-Oberfläche, linear auf falloffMin bei falloffRadius, darüber 0 */
      fullRadius: 1.5, falloffRadius: 4.0, falloffMin: 0.3,
      gravity: 24,
      /** Bomben unter dieser Höhe verfallen (ins Nichts gefallen) */
      killY: -120,
    },
    /** Feindbolzen; muzzle = Abstand der Mündung vor der Nase (m) */
    bolt: { speed: 45, life: 3, muzzle: 1.2 },
    /** Aufblitzen bei Treffer (s) */
    hitFlash: 0.08,
    /** Höhenregler zielt so weit über die Mindesthöhe (m); Abflug steigt so weit über die Bomber-Flughöhe (m) */
    groundMargin: 0.5,
    leaveClimb: 10,
    /** höchste Steig-/Sinkrate (m/s) und Höhenregler (1/s) */
    climbRate: 6,
    climbGain: 1.5,
    /** Mindestabstand über Gelände (m); Bodenstrahl voraus mit dieser Frequenz (Hz), Vorausschau (s) */
    minClearance: 3,
    groundProbeHz: 4,
    groundLookahead: 0.6,
    /** Gegner außerhalb dieser Entfernung (m) werden entfernt (Sicherheitsnetz) */
    despawnRange: 600,
  },
  /** Wellen der Mission „Erste Wacht“ (Spezifikation 4). Richtung = Polarwinkel, AUS dem die Gruppe kommt. */
  waves: {
    calmFirst: 150,
    calmBetween: 90,
    warningTime: 15,
    attackTimeout: 180,
    spawnDistance: 220,
    spawnMinHeight: 18,
    spawnMaxHeight: 45,
    /** Gruppenhöhe wird so weit innen gewählt, dass die Formation in [min, max] bleibt (m) */
    spawnHeightJitter: 2,
    list: [
      { groups: [{ t: 0, dir: 200, swarmers: 4, bombers: 0 }], rewards: [{ kind: 'energy', amount: 30 }, { kind: 'kniff', id: 'beltSlot' }] },
      { groups: [{ t: 0, dir: 60, swarmers: 6, bombers: 0 }, { t: 8, dir: 60, swarmers: 0, bombers: 1 }], rewards: [{ kind: 'relic', key: 'generator:glut' }] },
      {
        groups: [{ t: 0, dir: 300, swarmers: 4, bombers: 0 }, { t: 0, dir: 120, swarmers: 4, bombers: 0 }, { t: 10, dir: 300, swarmers: 0, bombers: 1 }, { t: 10, dir: 120, swarmers: 0, bombers: 1 }],
        /** M4 8.1: statt „+2 s“ der Kniff Uhrfeder (Ausbau an der Werkbank) */
        rewards: [{ kind: 'kniff', id: 'reserve' }],
      },
      {
        groups: [{ t: 0, dir: 20, swarmers: 5, bombers: 1 }, { t: 20, dir: 200, swarmers: 5, bombers: 2 }],
        rewards: [{ kind: 'relic', key: 'turret:crystal' }, { kind: 'kniff', id: 'stack' }],
      },
      {
        groups: [{ t: 0, dir: 90, swarmers: 6, bombers: 1 }, { t: 15, dir: 250, swarmers: 6, bombers: 2 }, { t: 35, dir: 160, swarmers: 2, bombers: 1 }],
        rewards: [{ kind: 'relic', key: 'pylon:glut' }, { kind: 'relic', key: 'vault:crystal' }],
      },
    ] as readonly WaveDef[],
  },
  mission: {
    id: 'm1',
    /** seedbarer RNG (Kursschwenks, Höhe, Aggro, Streuung) */
    seed: 1,
    /** Schwierigkeit nur als Multiplikatoren (Menü ab M4); Vorschlag „leicht“: 0,7 / 0,7 / 1,3 */
    difficulty: { enemyHp: 1.0, enemyDamage: 1.0, calmMul: 1.0 },
    /** Relikt-Belohnungen schweben so weit neben dem Herzstein (m), Winkel je Welle = wave · step + offset (Grad) */
    rewardDistance: 2.5,
    rewardAngleStepDeg: 72,
    rewardAngleOffsetDeg: 15,
    /** Niederlage-Sequenz: Dauer (s, Echtzeit), Zeitfaktor, Kamerafahrt (s), Shake */
    defeatTime: 2.5,
    defeatScale: 0.3,
    defeatCamTime: 0.6,
    defeatShake: 0.4,
    /** Totale des Herzsteins: Abstand und Höhe der Kamera (m) */
    defeatCamDistance: 20,
    defeatCamHeight: 11,
  },
  /**
   * M4 8 – Missionsfolge. m1 nutzt `waves` (Ruhezeiten, Liste); m2 „Sturmkante“ eigene Liste, Vorwarnung/Timeout wie `waves`.
   */
  missions: {
    order: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10'] as readonly MissionId[],
    m1: { name: 'Erste Wacht', victoryTitle: 'Die Insel hält stand' },
    m2: {
      name: 'Sturmkante',
      victoryTitle: 'Die Sturmkante hält',
      /** M4 Nachbesserung B1: einmaliger Vorrang-Hinweis zu Beginn der ersten Vorwarnung (s Anzeige, hinter dem Vorwarnungs-Toast) */
      prioHintTime: 5,
      calmFirst: 150,
      calmBetween: 90,
      list: [
        // Nachmessung 11.3: W1–W3 gestaffelt (längere Wellen, Zeitlupe-Anteil ≤ 15 %), Kniff `generator` schon nach W3 (Erzeuger-Ausbau
        // wirkt in W4–W6), W4–W6 bomberlastig mit Sturm-Härte hpMul 1,3 (Nachbesserung B1: vorher 1,45 – die Überladung ermüdet jetzt) – Energie wird knapp, Vorrang und Hagelturm tragen
        { groups: [{ t: 0, dir: 100, swarmers: 6, bombers: 0 }, { t: 15, dir: 140, swarmers: 6, bombers: 0 }, { t: 30, dir: 120, swarmers: 4, bombers: 0 }], rewards: [{ kind: 'relic', key: 'hailTower:crystal' }] },
        { groups: [{ t: 0, dir: 250, swarmers: 8, bombers: 1 }, { t: 32, dir: 290, swarmers: 8, bombers: 0 }], rewards: [{ kind: 'kniff', id: 'windmill' }] },
        {
          groups: [{ t: 0, dir: 30, swarmers: 10, bombers: 0 }, { t: 10, dir: 30, swarmers: 0, bombers: 2 }, { t: 40, dir: 210, swarmers: 8, bombers: 0 }],
          rewards: [{ kind: 'kniff', id: 'generator' }],
        },
        {
          groups: [{ t: 0, dir: 160, swarmers: 8, bombers: 2 }, { t: 0, dir: 340, swarmers: 8, bombers: 2 }, { t: 20, dir: 70, swarmers: 6, bombers: 2 }, { t: 40, dir: 250, swarmers: 8, bombers: 0 }],
          rewards: [{ kind: 'kniff', id: 'reserve' }], hpMul: 1.3,
        },
        {
          groups: [{ t: 0, dir: 200, swarmers: 10, bombers: 0 }, { t: 12, dir: 200, swarmers: 0, bombers: 3 }, { t: 25, dir: 20, swarmers: 8, bombers: 2 }, { t: 40, dir: 110, swarmers: 8, bombers: 0 }, { t: 55, dir: 290, swarmers: 6, bombers: 0 }],
          rewards: [{ kind: 'kniff', id: 'beltSlot' }], hpMul: 1.3,
        },
        {
          groups: [{ t: 0, dir: 90, swarmers: 6, bombers: 4 }, { t: 15, dir: 270, swarmers: 6, bombers: 4 }, { t: 35, dir: 180, swarmers: 6, bombers: 4 }, { t: 55, dir: 0, swarmers: 4, bombers: 4 }],
          rewards: [{ kind: 'kniff', id: 'stack' }, { kind: 'relic', key: 'hailTower:glut' }], hpMul: 1.3,
        },
      ] as readonly WaveDef[],
    },
    /**
     * M5 9 – Mission 3 „Schleierpass“: Passage D–E, Fahrt unter Beschuss. Wellen nach Fahrzeit (`at`, s seit dem Ablegen; Vorwarnung
     * warningTime s vorher), fällige Welle wartet bis Wellenende + minGap; Tor bei gateAt m (Insel bremst gateBrake s, noch nicht
     * begonnene Wellen entfallen), dann Torwelle `gate`, danach die letzten Meter bis E. Antriebs-Bedarf in der Passage × passWindMul.
     * Richtungen relativ zum Kurs (0° = von vorn, 180° = von hinten). driveHintTime: einmaliger Hebel-Hinweis (s, Echtzeit).
     * Balance Fahrthebel (M5 25): Strecke 1100 m, Tor bei 950 m, Wellen 35/120/160/200 s (W5 entfällt, QA-Nachbesserung); drehen in der Passage alle Übrigen einer
     * Welle schon ab, ist sie vorbei. Die Torwache wächst mit der Fahrzeit (gateGrow).
     */
    m3: {
      name: 'Schleierpass',
      victoryTitle: 'Durch den Schleier',
      length: 1100, gateAt: 950, passWindMul: 5, minGap: 10, warningTime: 15, attackTimeout: 180, gateBrake: 6, driveHintTime: 5,
      list: [
        { at: 35, groups: [{ t: 0, dir: 180, swarmers: 8, bombers: 0 }], rewards: [{ kind: 'energy', amount: 20 }] },
        { at: 120, groups: [{ t: 0, dir: 150, swarmers: 6, bombers: 0 }, { t: 10, dir: 210, swarmers: 4, bombers: 0 }], rewards: [{ kind: 'energy', amount: 20 }] },
        { at: 160, groups: [{ t: 0, dir: 120, swarmers: 8, bombers: 1 }, { t: 15, dir: 240, swarmers: 6, bombers: 1 }], rewards: [{ kind: 'relic', key: 'turret:glut' }] },
        // QA-Nachbesserung (Abschnitt 26): Welle 5 entfällt – auch „Treiben“ kämpft W4 bis ans Tor (W4 endet bei Ankunft am Tor,
        // 10/10); ihre Belohnung, der Glut-Schildpylon, kommt mit Welle 4, der letzten regelmäßig erreichten Welle
        { at: 200, groups: [{ t: 0, dir: 90, swarmers: 8, bombers: 2 }, { t: 15, dir: 270, swarmers: 8, bombers: 2 }], rewards: [{ kind: 'energy', amount: 30 }, { kind: 'relic', key: 'pylon:glut' }], hpMul: 1.15 },
      ] as readonly WaveDef[],
      gate: {
        // M5 25: Torwache lauert an den Torfelsen (Anflug 130 m statt 220 m), Grundbesetzung 18 – mit den Verfolgern höchstens 24
        groups: [{ t: 0, dir: 0, swarmers: 4, bombers: 6, dist: 130 }, { t: 5, dir: 330, swarmers: 2, bombers: 6, dist: 130 }],
        rewards: [{ kind: 'kniff', id: 'sail' }, { kind: 'relic', key: 'generator:glut' }], hpMul: 1.5,
      } as WaveDef,
      /**
       * Leitentscheidung „Verfolger holen auf“ (13.6, 25): Die Torwache wächst mit der Fahrzeit bis zum Tor. Ab `from` s je `every` s
       * eine Stufe (höchstens `max`); je Stufe kommen `swarmers`/`bombers` in einer Verfolger-Gruppe (Richtung `dir`, `t` s nach
       * Beginn der Torwelle) dazu, Härte + `hpPer`. Grundbesetzung + max Stufen ≤ combat.maxEnemies (nie mehr als 24 zugleich).
       */
      gateGrow: { from: 95, every: 12, max: 6, dir: 180, t: 10, dist: 130, swarmers: 0, bombers: 1, hpPer: 0.04 },
    },
    /**
     * M7 7 – Mission 4 „Gewitterwacht“ am Laternenfels (G). Die Sturmlaterne braucht lanternNeed Funken: jede Ladung, die bei Vorrang
     * Wartung abgegeben wird, ist ein Funke; jede überstandene Welle (außer der Schlusswelle) gibt autoSpark. Laterne voll ⇒ nach der
     * laufenden Welle finalDelay s Ruhe, dann die Schlusswelle (Sturmstufe 3); voll in der Ruhe ⇒ Schlusswelle nach dieser Ruhe.
     * Nach W5 wiederholt sich `repeat` (Härte + repeatHpStep je Wiederholung). Vorwarnung/Timeout wie `waves`. hintTime: einmaliger
     * Hinweis (s, Echtzeit). lanternAngleDeg: Lage der Laterne auf der Ankerinsel (Richtung der Schlusswelle „von der Laterne her“).
     */
    m4: {
      name: 'Gewitterwacht',
      victoryTitle: 'Das Licht hält',
      calmFirst: 75, calmBetween: 35, lanternNeed: 6, autoSpark: 1, repeatHpStep: 0.05, hintTime: 5,
      /**
       * Kap. 26.1 Nachtrag (V9): Pause vor der Schlusswelle (s). 11,5 s liegt mitten in der ruhigen Lage 10–12,25 s (lanternFirst
       * 11–14 von 20 Seeds); ab ≈ 12,4 s springt lanternFirst auf 17–20/20 (Messung im Nachtrag).
       */
      finalDelay: 11.5,
      /**
       * Kap. 26.1 Nachtrag (V6): Energie-Hinweis vor der Schlusswelle. Ab `from` Funken (oder Laterne voll, bis zum Angriff der
       * Schlusswelle) prüft die Mission die Energiebilanz: Speicher-Kapazität + Erzeugung × horizon s < need E ⇒ einmaliger Hinweis
       * (toastTime s Echtzeit), der keine Lösung nennt. Er erlischt erst über need × (1 + hysteresis) und kann dann erneut kommen.
       */
      energyHint: { from: 3, horizon: 60, need: 550, hysteresis: 0.05, toastTime: 6 },
      /**
       * Lead-Entscheidung Kap. 26 (a) „Ladungsbindung“: gibt ein Mast im Kampf (Vorwarnung/Angriff) bei Vorrang Wartung einen Funken
       * in die Laterne, hält der Vorrang chargeBind s auf Wartung fest (Umschalten wird abgewiesen; jeder weitere Funke erneuert sie).
       * In der Ruhe bindet nichts.
       */
      chargeBind: 12,
      /**
       * Lead-Entscheidung Kap. 26 (b): Die Schlusswelle wächst mit der Zahl der überstandenen Wellen w vor ihr – ab `from` je Welle
       * werden bomberPer Schwärmer zu Bombern (Gesamtzahl bleibt 24, Pool), Härte + hpPer, Belohnung + energyPer E (höchstens `max`
       * Stufen).
       */
      finalGrow: { from: 4, bomberPer: 1, hpPer: 0, energyPer: 10, max: 6 },
      /**
       * Lead-Entscheidung Kap. 26 (V8): steht in Mission 4 kein fertiger Blitzfänger, treffen Blitze im Kampf Gebäude nur mit diesem
       * Anteil (Sackgassen-Schutz ohne Mast). Mit Mast unverändert.
       */
      noRodStrikeMul: 0.75,
      list: [
        { groups: [{ t: 0, dir: 220, swarmers: 8, bombers: 0 }, { t: 12, dir: 250, swarmers: 6, bombers: 1 }], rewards: [{ kind: 'energy', amount: 30 }], hpMul: 1.43, strikeMul: 1.3 },
        { groups: [{ t: 0, dir: 40, swarmers: 8, bombers: 4 }, { t: 20, dir: 200, swarmers: 8, bombers: 0 }], rewards: [{ kind: 'relic', key: 'lightningRod:glut' }], hpMul: 1.43, strikeMul: 1.3 },
        { groups: [{ t: 0, dir: 120, swarmers: 10, bombers: 2 }, { t: 15, dir: 300, swarmers: 6, bombers: 2 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 1.49, strikeMul: 1.35 },
        { groups: [{ t: 0, dir: 250, swarmers: 8, bombers: 3 }, { t: 20, dir: 70, swarmers: 8, bombers: 2 }, { t: 35, dir: 160, swarmers: 4, bombers: 0 }], rewards: [{ kind: 'relic', key: 'pylon:glut' }], hpMul: 1.54, strikeMul: 1.4 },
        { groups: [{ t: 0, dir: 0, swarmers: 10, bombers: 3 }, { t: 15, dir: 180, swarmers: 8, bombers: 3 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 1.6, strikeMul: 1.45 },
      ] as readonly WaveDef[],
      /**
       * Stufe 3 (Messung V7, Kap. 26): Gegner-Härte (hpMul) W1–W5 × 1,1 gegenüber Spec 7.4, Blitzschaden (strikeMul) wie Spec;
       * W6+: wie W5, Härte 1,65 (+ repeatHpStep je weitere Wiederholung), Blitz 1,5, Belohnung +20 E
       */
      repeat: { groups: [{ t: 0, dir: 0, swarmers: 10, bombers: 3 }, { t: 15, dir: 180, swarmers: 8, bombers: 3 }], rewards: [{ kind: 'energy', amount: 20 }], hpMul: 1.65, strikeMul: 1.5 } as WaveDef,
      /** Schlusswelle „Lichtlöscher“: genau 24 Räuber; Bomber zielen weiter auf den Herzstein. Härte 3,2 / Blitz 0,6 (Kap. 26) */
      final: {
        groups: [{ t: 0, dir: 135, swarmers: 3, bombers: 6, dist: 160 }, { t: 10, dir: 315, swarmers: 3, bombers: 6 }, { t: 25, dir: 45, swarmers: 4, bombers: 2 }],
        rewards: [{ kind: 'relic', key: 'turret:glut' }], hpMul: 3.0, strikeMul: 0.6,
      } as WaveDef,
      lanternAngleDeg: 135,
      /** Darstellung der Sturmlaterne: Höhe (m), Kammern, Lichtbogen Mast → Laterne (s), Lichtsäule nach dem Sieg (Höhe m) */
      lantern: {
        height: 7, arcTime: 0.4, beamHeight: 160, edgeInset: 2.5,
        /**
         * Kap. 26 Nachtrag (7.5): Fernlicht – nach dem Sieg ist die Lichtsäule auch vom Funkenriff (F) und auf F–G zu sehen: eine
         * nebelfreie Säule in Kursrichtung F → G, Abstand = Weg bis G (mindestens minDist m), Fuß base m, Höhe height m, Radius
         * radius m, Deckkraft opacity (1 Draw Call; aus, sobald die Ankerinsel G selbst zu sehen ist).
         */
        far: { minDist: 260, base: -60, height: 360, radius: 14, opacity: 0.4 },
      },
    },
    /**
     * M7 8 – Mission 5 „Auge des Sturms“. Ruhe calmFirst s, Phase 1 Vorhut (Welle 1), carrierDelay s nach ihrem Ende greift der
     * Sturmträger an (Welle 2: Begleitung + Sturmträger, ohne Zeitgrenze, endet mit dem Kiel); Phase 3 „Sturmruf“, sobald der Kiel
     * unter phase3At × max fällt. hpMul = Härte des Sturmträgers (Teil-HP ×). Zeit zwischen den Phasen: carrierDelay =
     * Ruhe (carrierDelay − waves.warningTime) + Vorwarnung.
     */
    m5: {
      name: 'Auge des Sturms',
      victoryTitle: 'Das Auge schließt sich',
      calmFirst: 120,
      carrierDelay: 20,
      phase3At: 0.35,
      /** Lead-Entscheidung (Korrekturrunde): Phase-3-Checkpoint hebt den Herzstein beim Laden auf mindestens diesen Anteil (nie senken) */
      checkpointHeartFloor: 0.4,
      /** Härte des Sturmträgers (Messung V10/V11/V15, Kap. 27): 3,0 – Spec-Lage 1,0 endete mit dem aktiven Bot nach ≈ 2 min */
      hpMul: 3.0,
      list: [
        { groups: [{ t: 0, dir: 0, swarmers: 10, bombers: 2 }, { t: 15, dir: 180, swarmers: 8, bombers: 2 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 1.4 },
        { groups: [{ t: 2, dir: 20, swarmers: 6, bombers: 0, dist: 180 }], rewards: [{ kind: 'relic', key: 'lightningRod:glut' }], hpMul: 1.4 },
      ] as readonly WaveDef[],
    },
    /**
     * M9 6.4 – Mission 6 „Schlotfeuer“ am Kesselgrund (J). Ruhe calmFirst s, Wellen W1–W4 mit calmBetween s Ruhe; die Flaute wird je
     * Welle tiefer (windByWave = ember.windMean in Ruhe vor und während Welle i). W1–W3 Glutstufe 2 (Riffsäulen stoßen, die Schlotsäule
     * nicht), W4 Stufe 3 (finalWave, 0-basiert). hintTime: Einmal-Hinweis bei der Ankunft (s Echtzeit) – mit bzw. ohne Schlot-Relikt.
     */
    m6: {
      name: 'Schlotfeuer',
      victoryTitle: 'Das Feuer hält',
      calmFirst: 90,
      calmBetween: 40,
      windByWave: [0.45, 0.4, 0.35, 0.3] as readonly number[],
      finalWave: 3,
      hintTime: 5,
      hintVent: 'Flaute – baue einen Steigschlot auf einen Sockel',
      hintNoVent: 'Flaute – spar Energie für die Wellen',
      /**
       * Wellen nach Spezifikation 6.4 (Richtungen, Zeiten, Belohnungen), Bomber und Härte nach Messung V6/V7 (Stufe 2): mit der Tabelle
       * (1/3/4/6 Bomber, Härte 1,55–1,7) hielt die M6-Insel + Schlot 94 % Herz und ohne Schlot 10/10 – Bomber × 2, Härte × 1,45.
       */
      list: [
        { groups: [{ t: 0, dir: 200, swarmers: 8, bombers: 2 }, { t: 12, dir: 240, swarmers: 4, bombers: 0 }], rewards: [{ kind: 'energy', amount: 30 }], hpMul: 2.25 },
        { groups: [{ t: 0, dir: 30, swarmers: 8, bombers: 4 }, { t: 18, dir: 330, swarmers: 6, bombers: 2 }], rewards: [{ kind: 'relic', key: 'vent:glut' }], hpMul: 2.3 },
        { groups: [{ t: 0, dir: 120, swarmers: 10, bombers: 4 }, { t: 15, dir: 300, swarmers: 6, bombers: 4 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 2.4 },
        {
          groups: [{ t: 0, dir: 250, swarmers: 8, bombers: 6 }, { t: 15, dir: 70, swarmers: 8, bombers: 6 }, { t: 30, dir: 160, swarmers: 4, bombers: 0 }],
          rewards: [{ kind: 'relic', key: 'pylon:glut' }], hpMul: 2.45,
        },
      ] as readonly WaveDef[],
    },
    /**
     * M9 7.3 – Mission 7 „Hohe Kerne“ am Basaltwald (L). Vier Basaltnadeln (cores: Winkel deg, Abstand r m von der Ankerinsel-Mitte,
     * Höhe h m über dem Plateau) mit je einem Glutkern und einer eigenen Säule (Kern/Rand column m). Ziel: need Kerne bergen (Figur:
     * sofort; Fanghaken: bei der Landung). Geraubter Kern: coreCarry s am Segler; abgeschossen ⇒ am Schirm fallend (fall m/s, bis
     * fallBottom m unter dem Herzstein-Fuß bergbar); sonst wächst er nach regrow s nach. Je Kern coreEnergy E und + coreReserveCap s
     * Zeitreserve-Kapazität (nur in M7). Wellen W1–W3, danach Wiederholungen von W3 (Härte + repeatHpStep), bis need Kerne geborgen
     * sind; dann finalDelay s Ruhe und die Schlusswelle (Glutstufe 3). maxWaves: Länge der Wellenliste (Sicherheitsnetz).
     * Ruhe: calmFirst, dazwischen calmBetween; in der Ruhe geborgene Kerne holen die Segler der nächsten Welle mit der Vorwarnung an
     * die Nadeln (earlySoarers).
     * Messung V8/V9/V10 (tests/sim/m9m7.test.ts, Seeds 1–10): Härte je Welle ≈ Spec × 1,45 und Bomber × 2 – wie M6, weil die Wellen
     * mit den Spec-Werten (1,6–1,75) gegen die ausgebaute Insel (Kniffe, Hagelturm) zu leicht waren (Herz > 85 %).
     * Lead-Entscheidung V8 (Dauer 7–10 min, Herz 45–70 %): Kerne reifen der Reihe nach (cores[i].ripe = nach Welle k; 0 = von Beginn),
     * ripeDelay s nach Beginn der Ruhe; bis dahin „schlummern“ sie (Nachwachsen mit dormant s, zählt nicht herunter). Mit dem Aufglühen
     * steigen ripeSoarers Segler an der Nadel auf (Spawn −ripeSoarerDepth m unter der Plateau-Oberkante, negativ = darüber) – Wettlauf
     * in der Ruhe. calmBetween 50 (vorher 25). W3 Härte 2,3 (vorher 2,45; nur nach einem Raub nötig). Ergebnis mixed (Seeds 1–10):
     * Sieg 10/10, Herz Ø 55,5 %, Dauer Ø 8,6 min, geraubt Ø 1,3; Seeds 11–20: 10/10, 68,8 %, 7,7 min, 0,5.
     */
    m7: {
      name: 'Hohe Kerne',
      victoryTitle: 'Die Kerne glühen in Driftholm',
      calmFirst: 90,
      /** M10: 55 (vorher 50) – Bergungsgänge dauern mit Gehen 3,6 m/s länger (V8 sonst 8/10, Herz Ø 39 %) */
      calmBetween: 55,
      need: 3,
      cores: [{ id: 'c1', h: 20, deg: 20, r: 6, ripe: 0 }, { id: 'c2', h: 26, deg: 110, r: 6.5, ripe: 1 }, { id: 'c3', h: 32, deg: 200, r: 6, ripe: 2 }, { id: 'c4', h: 38, deg: 290, r: 6.5, ripe: 3 }] as readonly { id: string; h: number; deg: number; r: number; ripe: number }[],
      dormant: 100000, ripeDelay: 15, ripeSoarers: 2, ripeSoarerDepth: -32,
      column: { core: 10, outer: 20 },
      /** R4: Lage des Kerns – getragen carryHang m unter dem Segler, am Haken hookHang[0] + k · hookHang[1] m unter dem Gleiter, am Boden groundLift m darüber */
      carryHang: 0.9, hookHang: [2.2, 0.8] as readonly number[], groundLift: 0.6,
      regrow: 90, fall: 1.5, fallBottom: -140, coreEnergy: 40, coreReserveCap: 1, finalDelay: 12, repeatHpStep: 0.05, maxWaves: 16,
      earlySoarers: true,
      hint: 'Hohe Kerne – berge 3 Glutkerne von den Basaltnadeln',
      hintTime: 5,
      list: [
        { groups: [{ t: 0, dir: 300, swarmers: 0, bombers: 0, soarers: 4 }, { t: 10, dir: 220, swarmers: 8, bombers: 0 }], rewards: [{ kind: 'energy', amount: 30 }], hpMul: 2.3 },
        { groups: [{ t: 0, dir: 60, swarmers: 0, bombers: 0, soarers: 6 }, { t: 15, dir: 40, swarmers: 8, bombers: 4 }], rewards: [{ kind: 'energy', amount: 30 }], hpMul: 2.4 },
        { groups: [{ t: 0, dir: 120, swarmers: 8, bombers: 4 }, { t: 10, dir: 180, swarmers: 0, bombers: 0, soarers: 6 }, { t: 25, dir: 300, swarmers: 6, bombers: 2 }], rewards: [{ kind: 'energy', amount: 30 }], hpMul: 2.3 },
      ] as readonly WaveDef[],
      final: { groups: [{ t: 0, dir: 0, swarmers: 0, bombers: 0, soarers: 8 }, { t: 10, dir: 180, swarmers: 8, bombers: 6 }, { t: 20, dir: 90, swarmers: 0, bombers: 0, soarers: 4 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 2.55 } as WaveDef,
    },
    /**
     * M9 8 – Mission 8 „Aschestrom“: Passage L–M (900 m), Fahrt unter Beschuss mit Krampen. Wellen an festen Streckenmarken (`at` in m
     * seit dem Ablegen): Vorwarnung warningTime s ab der Marke, frühestens minGap s nach dem Ende der vorigen Welle. Am Tor (gateAt m)
     * ist die Insel durch – noch nicht begonnene Wellen entfallen, die laufende endet mit der Ankunft an M (Sieg). Kein Halt am Tor, keine
     * Torwelle, Fahrkosten wie M5 (passWindMul 1). Richtungen relativ zum Kurs (0° = von vorn). clusters = Krampen-Trauben (je 3).
     * Sieg: victoryRewards, dazu ventRelic, falls kein Steigschlot im Besitz (gebaut, Gürtel, Truhe).
     * Messreihe Stufe 4a (V11–V13, tests/sim/m9m8.test.ts): Härte 1,9–2,2 statt 1,6–1,75 (M7 läuft mit 2,3–2,55 – mit 1,6 bleibt die
     * M8-Insel unberührt), Anflug dist 150 m, Vorwarnung 6 s, Pause 4 s, Wellen-Timeout 32 s – sonst sieht Fahrt nur 2 der 5 Wellen
     * (Wellen laufen nacheinander). Lead-Entscheidung 4a: Herz soll bei Fahrt leiden – W1–W3 dichter (W3 = letzte Welle bei Fahrt: 5 Bomber
     * sofort, Härte 2,2), W4/W5 (nur bei Treiben) leichter mit Energie-Belohnung (Krampen-Druck statt Energieentzug).
     */
    m8: {
      name: 'Aschestrom',
      victoryTitle: 'Aus der Asche',
      length: 900, gateAt: 780, warningTime: 6, minGap: 4, attackTimeout: 32, passWindMul: 1, driveHintTime: 5,
      hint: 'Krampen legen Gebäude still – aussteigen und mit E halten lösen', hintTime: 6,
      list: [
        { at: 40, groups: [{ t: 0, dir: 30, swarmers: 8, bombers: 2, dist: 150 }, { t: 8, dir: 0, swarmers: 0, bombers: 0, clusters: 1 }], rewards: [{ kind: 'energy', amount: 20 }], hpMul: 2.0 },
        { at: 200, groups: [{ t: 0, dir: 300, swarmers: 10, bombers: 3, dist: 150 }, { t: 6, dir: 90, swarmers: 0, bombers: 0, clusters: 1 }, { t: 6, dir: 270, swarmers: 0, bombers: 0, clusters: 1 }, { t: 14, dir: 180, swarmers: 0, bombers: 0, clusters: 1 }], rewards: [{ kind: 'relic', key: 'turret:glut' }], hpMul: 2.0 },
        { at: 380, groups: [{ t: 0, dir: 180, swarmers: 0, bombers: 0, soarers: 4 }, { t: 0, dir: 200, swarmers: 8, bombers: 5, dist: 150 }, { t: 4, dir: 60, swarmers: 0, bombers: 0, clusters: 1 }, { t: 4, dir: 300, swarmers: 0, bombers: 0, clusters: 1 }], rewards: [{ kind: 'energy', amount: 50 }], hpMul: 2.2 },
        { at: 560, groups: [{ t: 0, dir: 120, swarmers: 8, bombers: 1, dist: 150 }, { t: 0, dir: 30, swarmers: 0, bombers: 0, clusters: 1 }, { t: 12, dir: 330, swarmers: 0, bombers: 0, clusters: 1 }, { t: 24, dir: 180, swarmers: 0, bombers: 0, clusters: 1 }], rewards: [{ kind: 'energy', amount: 50 }, { kind: 'relic', key: 'generator:glut' }], hpMul: 1.9 },
        { at: 700, groups: [{ t: 0, dir: 0, swarmers: 6, bombers: 1, dist: 150 }, { t: 5, dir: 90, swarmers: 0, bombers: 0, clusters: 1 }, { t: 5, dir: 270, swarmers: 0, bombers: 0, clusters: 1 }], rewards: [{ kind: 'energy', amount: 20 }], hpMul: 1.9 },
      ] as readonly WaveDef[],
      victoryRewards: [{ kind: 'energy', amount: 60 }] as readonly WaveReward[],
      ventRelic: 'vent:crystal',
    },
    /**
     * M9 9.2 – Mission 9 „Kalte Siegel“ am Siegelriff (M): drei Siegelringe (Innenradius ringR m) in eigenen Glutsäulen, Lage vom
     * Heimat-Mittelpunkt (dist m, deg °, Ringhöhe h m über dem Herzstein-Fuß); Säule Kern/Rand core/outer m, Unterkante bottom, Oberkante
     * h + topAbove (pulseOnly: ohne Steigstoß endet sie pulseShort m unter dem Ring). Ein Siegel schließt beim Durchflug des Gleiters von
     * unten nach oben (waagrecht innerhalb ringR, Steigen ≥ minVy m/s); ein Wächter ≤ ringR + guardBlock m vom Ring sperrt. Jedes
     * Siegel schwächt die folgenden Wellen (− sealEase.swarmers Schwärmer je Gruppe mit Schwärmern, Härte − sealEase.hp). Ruhe calmFirst /
     * calmBetween s; ohne alle Siegel kehrt die letzte Welle wieder (Härte + repeatHpStep je Wiederholung); alle drei zu ⇒ nach der
     * laufenden Welle finalDelay s, dann Schlusswelle, dann Sieg. guards = Wächter unter den Seglern (höchstens guardMax je Ring).
     * W2: hangarRelic, falls keine Halle im Besitz, sonst hangarFallback.
     */
    m9: {
      name: 'Kalte Siegel',
      victoryTitle: 'Die Glut weicht',
      /** M10: calmBetween 50 (vorher 30) – Siegelflüge dauern mit Reise 16 m/s ≈ 1,3 × so lange; sonst passt kein Flug mehr in die Ruhe (V14 1/10) */
      calmFirst: 90, calmBetween: 50, finalDelay: 12, repeatHpStep: 0.05,
      /**
       * Korrekturrunde 4c (Abweichung, Lead entscheidet): In M9 ist die Figur bauartbedingt lange im Gleiter unterwegs – hier kein
       * Schadensanstieg und kein Sprung der Krampe (fester Grundschaden wie Stufe 4b), sonst V14 5–6/10 statt 10/10 (M9-Härte bleibt)
       */
      clampRamp: false,
      hint: 'Drei Siegel: mit dem Gleiter von unten durch den Ring – die Glut trägt dich', hintTime: 7,
      seals: [
        { id: 'east', dist: 70, deg: 80, h: 10, core: 12, outer: 24, pulseOnly: false },
        { id: 'south', dist: 95, deg: 200, h: -40, core: 12, outer: 24, pulseOnly: false },
        { id: 'north', dist: 110, deg: 330, h: 55, core: 10, outer: 20, pulseOnly: true },
      ] as readonly { id: 'east' | 'south' | 'north'; dist: number; deg: number; h: number; core: number; outer: number; pulseOnly: boolean }[],
      ringR: 6, minVy: 0.5, /** Korrekturrunde 4c (Review 6): Mindest-Steigwinkel des Durchflugs (°) */ minClimbDeg: 15, guardBlock: 2, guardMax: 2, column: { bottom: -140, topAbove: 14, pulseShort: 8 },
      sealEase: { swarmers: 2, hp: 0.05 },
      list: [
        { groups: [{ t: 0, dir: 60, swarmers: 10, bombers: 2 }, { t: 6, dir: 200, swarmers: 0, bombers: 0, soarers: 4, guards: 2 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 1.6 },
        { groups: [{ t: 0, dir: 150, swarmers: 12, bombers: 2 }, { t: 6, dir: 330, swarmers: 0, bombers: 0, clusters: 1 }, { t: 8, dir: 40, swarmers: 0, bombers: 0, soarers: 4, guards: 2 }], rewards: [{ kind: 'relic', key: 'hangar:crystal' }], hpMul: 1.65 },
        { groups: [{ t: 0, dir: 250, swarmers: 12, bombers: 2 }, { t: 5, dir: 90, swarmers: 0, bombers: 0, clusters: 1 }, { t: 12, dir: 300, swarmers: 0, bombers: 0, clusters: 1 }, { t: 8, dir: 160, swarmers: 0, bombers: 0, soarers: 6, guards: 2 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 1.7 },
        { groups: [{ t: 0, dir: 20, swarmers: 12, bombers: 2 }, { t: 6, dir: 200, swarmers: 0, bombers: 0, clusters: 1 }, { t: 14, dir: 110, swarmers: 0, bombers: 0, clusters: 1 }, { t: 8, dir: 280, swarmers: 0, bombers: 0, soarers: 6, guards: 3 }], rewards: [{ kind: 'energy', amount: 20 }], hpMul: 1.75 },
      ] as readonly WaveDef[],
      final: { groups: [{ t: 0, dir: 0, swarmers: 10, bombers: 2 }, { t: 10, dir: 120, swarmers: 0, bombers: 0, clusters: 1 }, { t: 4, dir: 180, swarmers: 0, bombers: 0, soarers: 6 }], rewards: [{ kind: 'relic', key: 'generator:glut' }], hpMul: 1.75 } as WaveDef,
      hangarRelic: 'hangar:crystal', hangarFallback: 'vent:glut',
    },
    /**
     * M9 10 – Mission 10 „Die kalte Esse“ am Essengrund (N). Ruhe calmFirst s ⇒ Phase 1 Vorhut (Welle 1, Glutstufe 2) ⇒ phase2Delay s nach
     * deren Ende Phase 2 „Glutatem“ (Welle 2 = Esse + Begleitung je Zyklus) ⇒ Phase 3 „Aufstieg“, sobald alle Bälge zerstört sind
     * (Glutstufe 3) ⇒ Sieg mit dem Kaltherd. Härte der Esse hpMul; Begleitung je Zyklus escort (Schwärmer, ab Zyklus bomberFrom
     * + bombers Bomber, Härte escortHp); Phase-3-Checkpoint hebt den Herzstein beim Laden auf checkpointHeartFloor. hint: Ruhe-Hinweis.
     */
    m10: {
      name: 'Die kalte Esse',
      victoryTitle: 'Die Esse erkaltet',
      calmFirst: 120, phase2Delay: 20, hpMul: 1.0, checkpointHeartFloor: 0.4,
      hint: 'Die Esse atmet – im Atem ist sie verwundbar. Nur der Gleiter kommt hinab.', hintTime: 7,
      /** Begleitung je Zyklus (Balance Stufe 5, V16: 3 Schwärmer statt 4, Härte 1,5 statt 1,7 – der Turm ist im Esse-Kampf meist unbemannt; Korrekturrunde: Bomber ab Zyklus 1) */
      escort: { swarmers: 3, bombers: 1, bomberFrom: 1, hpMul: 1.5, dist: 200 },
      p3: { soarerHp: 1.75, clampHp: 1.75 },
      list: [
        /** Korrekturrunde (V16, trefferbasierter Bot): Vorwelle hpMul 1,4 statt 1,7 – sonst startet die Esse auf leerem Speicher (Einbruch Seed 4) */
        { groups: [{ t: 0, dir: 40, swarmers: 10, bombers: 2 }, { t: 6, dir: 200, swarmers: 0, bombers: 0, soarers: 6 }, { t: 12, dir: 300, swarmers: 0, bombers: 0, clusters: 1 }], rewards: [{ kind: 'energy', amount: 40 }], hpMul: 1.4 },
        { groups: [], rewards: [{ kind: 'relic', key: 'turret:glut' }, { kind: 'relic', key: 'hailTower:glut' }], hpMul: 1.7 },
      ] as readonly WaveDef[],
    },
  },
  /** Kampf: Grenzen, Automatik-Türme, Rückmeldung (Spezifikation 5, 8, 12) */
  combat: {
    /**
     * M7 5.3 Blitzfänger-Ladungen: voll ⇒ overflowE E; Vorrang-Wechsel wirkt nach switchDelay s; Wartung (und außerhalb des Kampfs)
     * maintenanceE E. Kettenblitz: damage am nächsten Gegner ≤ range m um den Mast, bis zu hops Sprünge ≤ hopRange m, je × falloff.
     * Funkenkuppel: alle Kuppeln time s mit absorb, ohne Grundlast und ohne Ermüdung.
     */
    rod: {
      overflowE: 10, switchDelay: 0.5, maintenanceE: 30,
      chain: { range: 45, damage: 150, hops: 3, hopRange: 15, falloff: 0.7, carrierMul: 2, arcTime: 0.35, arcSegments: 7, jitter: 1.2 },
      shieldBurst: { time: 8, absorb: 0.9 },
    },
    maxEnemies: 24,
    maxEnemyShots: 64,
    maxBombs: 24,
    maxPlayerShots: 200,
    maxParticles: 300,
    maxParticlesTouch: 150,
    /** Baustellen haben HP = Fortschritt × max HP, mindestens so viel (M3 3.4) */
    minSiteHp: 20,
    autoTurret: {
      range: 75,
      /** Zielwahl-Takt (s) – je Turm versetzt */
      retarget: 0.25,
      /** Vorrang Bomber, sobald ein Bomber so nah am Herzstein ist (m, horizontal) */
      bomberPriorityRange: 45,
      /** gleichverteilte Streuung (Kegel, Grad) */
      spreadDeg: 1.2,
      /** Feuerfreigabe bei Zielfehler unter (Grad) */
      fireErrorDeg: 3,
      /** Vorsteuerung: Anteil der geschätzten Winkelrate des Zielpunkts, der der Drehung aufgeschaltet wird (0 = aus, 1 = voll) */
      feedForward: 1,
      /** Schussabstand = turret.fireInterval × intervalMul */
      intervalMul: 2,
      /**
       * M3.1 Nachtrag (Spezifikation M3-1 6.4): Vollbetrieb kostet 1,25 E je Schuss (vorher 0,25) – Energie verdoppelt die
       * Feuerrate der Automatik; ohne Energie läuft sie im Notbetrieb weiter.
       */
      energyPerShot: 1.25,
      /**
       * Notbetrieb: darf der Kreis Abwehr den Schuss nicht zahlen, feuert die Automatik kostenlos mit Abstand × Faktor
       * (½ Rate); gemischt mit bezahlten Schüssen ist die Rate ≈ ½ + ½ · Versorgung – nie stumm.
       */
      starvedIntervalMul: 2,
    },
    /**
     * M4 5 – Hagelturm: Splittersalven mit Zeitzünder (Reichweite Drehpunkt → Zielpunkt, m). Schaden voll bis fullRadius,
     * linear auf falloffMin bei burstRadius; Bomben im Radius werden abgefangen. Energie je Salve aus Kreis Abwehr, sonst
     * Notbetrieb mit Abstand × starvedIntervalMul. Zielwahl retargetHz; Bombenwache, solange ein Bomber ≤ bombWatchRange
     * (horizontal) vom Herzstein ist. Nachmessung M4 11.3: Bombenfänger – reload 1,6 → 1,4 (Glut 1,2 → 1,05), damage 14 → 12,
     * energyPerBurst 4 → 5.
     */
    hail: {
      rangeMin: 8, rangeMax: 45,
      reload: 1.4, glutReload: 1.05,
      shellSpeed: 55, aimTime: 0.2,
      burstRadius: 4.5, fullRadius: 2.0, falloffMin: 0.5,
      damage: 12, bomberMul: 0.5,
      energyPerBurst: 5, starvedIntervalMul: 2,
      bombThreatRadius: 6, bombWatchRange: 45,
      groupMin: 2, retargetHz: 4,
      /** Darstellung: höchstens so viele Geschosse gleichzeitig (Pool), Funken je Salve, Mündung über dem Sockel (m) */
      maxShells: 16,
      burstParticles: 10,
      muzzleHeight: 3.2,
      /** Richtgeschwindigkeit des Rohrbündels (rad/s) – nur Darstellung */
      turnSpeed: 5,
      /** Bombenwache: Bündel zielt so hoch über die Herzstein-Oberkante (m) – nur Darstellung */
      watchAimHeight: 18,
    },
    /** Hit-Stop bei Bomber-Abschuss (s, Echtzeit) */
    hitStop: 0.04,
    /** Treffermarker (s, Echtzeit), Abschuss-Marker */
    hitMarkTime: 0.15,
    killMarkTime: 0.35,
    /** Gebäude-HP-Leiste nach Treffer so lange sichtbar (s, Echtzeit) */
    hpBarAfterHit: 3,
    /** Richtungs-Marker: höchstens so viele, Abstand zum Bildrand (px), Touch-Abstand zu Bedienelementen (px) */
    markers: 8,
    markerMargin: 44,
    markerTouchClear: 56,
    /** Gegner-HP-Leiste über Bombern bis zu dieser Entfernung (m) */
    enemyHpRange: 120,
    /** Explosion: Partikel je Schwärmer / Bomber / Bombe, Lebensdauer (s) */
    burstSwarmer: 14,
    burstBomber: 34,
    burstBomb: 12,
    particleLife: 0.9,
    /** Kamera-Shake bei Bombeneinschlag in der Nähe; fällt bis shakeBombRange (Bombe) bzw. shakeBomberRange (Bomber-Abschuss) m auf 0 */
    shakeBomb: 0.25,
    shakeBombRange: 60,
    shakeBomberRange: 120,
    /** Partikel je Ereignis (Anzahl, Geschwindigkeit m/s) */
    fx: {
      hit: { n: 4, speed: 6 }, boltImpact: { n: 3, speed: 5 },
      killFire: { swarmerSpeed: 9, bomberSpeed: 14 }, killCold: { swarmer: 4, bomber: 8, speed: 6 },
      bombFire: { speed: 10 }, bombWood: { n: 6, speed: 7 }, buildingWood: { n: 14, speed: 8, up: 1.5 },
      /** M5 QA F1: verpuffende Bombe/Bolzen nach der Plünderung (Rauch-Teilchen je Bombe/Bolzen, Funken, Tempo) */
      fizzle: { bomb: 5, bolt: 2, sparks: 3, speed: 2.5 },
    },
    /** Gruppen-Pfeil der Vorwarnung zielt auf diese Höhe (m); Bedienelemente (Touch) für Marker so oft neu vermessen (s, Echtzeit) */
    groupMarkerHeight: 30,
    /** Korrekturrunde 4c (QA M3): Siegel-Marker mit Höhenpfeil ▲/▼, wenn der Ring mehr als sealArrowDy m über/unter der Kamera liegt */
    sealArrowDy: 4,
    markerBlockerInterval: 0.5,
    /** HP-Leiste so hoch über dem Bomber (m) */
    enemyBarLift: 3.2,
    /** Durchtritt eines Bolzens/einer Bombe durch eine Kuppel (M3 5.3): warmer Ring (s, Echtzeit), Durchmesser (m), Pool */
    domeRingTime: 0.3,
    domeRingSize: 2.4,
    domeRings: 16,
    /** Lichtstreifen am Horizont in der Vorwarnung: Entfernung (m) */
    warnStreakDistance: 260,
  },
  /** Gleiter (Spezifikation 6). Winkel in Grad, Zeiten in s (Simulationszeit, Kamera in Echtzeit). */
  glider: {
    hp: 120,
    /** Trefferkugel gegen Feindbolzen (m) */
    hitRadius: 1.5,
    /** Startsteg: Richtung (Grad), Fußpunkt edge − inset (m), Länge, Breite, Deko-Abstand */
    padAngleDeg: 345,
    padInset: 2.5,
    padLength: 6,
    padWidth: 1.2,
    padClearRadius: 5,
    /** M5 6.2 Fanghaken: Treibgut hängt sich an, wenn die Gleitermitte näher als radius m kommt; höchstens max; Rückkehr s */
    snag: { radius: 3.5, max: 2, returnTime: 4, ropeDrop: 2.2, ropeGap: 1.1, returnArc: 3 },
    /** Liegeplatz: Gleitermitte so weit vom Fußpunkt entlang des Stegs (m), Höhe der Gleitermitte über den Planken (m) */
    dockOffset: 1.8,
    rideHeight: 0.7,
    /** Besteigen: Abstand Figur ↔ Gleiter (m, horizontal) und Höhenunterschied */
    boardRange: 3.0,
    boardMaxHeight: 2.0,
    /** Startlauf: wartet den Kamerawechsel ab (s), dauert launchTime s, hebt mit launchPitchDeg ab (Steigrate des Nickens °/s) */
    boardCamTime: 0.35,
    launchTime: 1.5,
    launchPitchDeg: 10,
    launchPitchRateDeg: 40,
    /** Geschwindigkeiten (m/s) */
    /** M10: × ≈ 0,67 (vorher 14 / 24 / 34 / 46): Heimat → Mooszahn 3,3 s, Rand der Flugzone 20 s */
    speedMin: 10,
    speedCruise: 16,
    speedMax: 23,
    speedBoost: 31,
    /** Zielgeschwindigkeit ändert sich mit throttle × throttleAccel (m/s²); v folgt mit speedFollow (m/s²), im Boost mit boostFollow */
    /** M10: gleiche Zeitkonstanten relativ zum Tempo (vorher 10 / 8 / 16 / 3) */
    throttleAccel: 7,
    speedFollow: 5.5,
    /** Ergänzung: Übergeschwindigkeit (nach Boost, Sturzflug über dem Ziel) baut sich nur mit speedDrag ab – sonst hebt
     *  speedFollow den Schwerkraft-Tausch fast auf und der Sturzflug beschleunigt kaum (m/s²) */
    speedDrag: 2,
    /** Ergänzung: Boost zieht schneller an, damit er sich wie ein Schub anfühlt (Spezifikation nennt nur 8 m/s² allgemein) */
    boostFollow: 11,
    /** Schwerkraft-Tausch v += −gravityExchange · sin(pitch) · h */
    /** M10: 6 (vorher 9) – Sturzflug gewinnt relativ gleich viel Tempo */
    gravityExchange: 6,
    /** Nickrate bei voller Auslenkung, Nickgrenze; Kurvenlage-Ziel, Gierrate bei voller Lage; Zeitkonstante der Kurvenlage */
    pitchRateDeg: 75,
    pitchMaxDeg: 70,
    bankMaxDeg: 50,
    /** M10: 60 (vorher 70) – Wenderadius bei Reise 15,3 m */
    yawRateDeg: 60,
    bankTau: 0.15,
    /** Auto-Level ohne Eingabe: 'normal' | 'strong' | 'off'; Zeitkonstanten (s); bei 'off' geht nur die Lage mit offBankTau zurück */
    autoLevel: 'normal' as AutoLevel,
    autoLevelTau: { normal: 0.6, strong: 0.25 },
    autoLevelOffBankTau: 2,
    /** Eingaben darunter gelten als „keine Eingabe“ (Auto-Level greift) */
    steerDeadzone: 0.05,
    /** Nicken umkehren (Flugsimulator-Gewohnheit); im Pausemenü umschaltbar */
    /** M3.1 Kapitel 8: Flugzeug-Logik als Standard (Stick hoch = Nase runter); gespeicherte Wahl des Spielers hat Vorrang */
    invertPitch: true,
    /** M3.1 8: Erst-Hinweis zur Nick-Richtung beim ersten Gleiterstart je Gerät (s Echtzeit) */
    pitchHintTime: 4,
    /** Boost: Vorrat (s), Aufladen (s je s) nach rechargeDelay s ohne Boost */
    boostTime: 3,
    boostRegen: 1 / 3,
    boostRegenDelay: 1,
    /** unter diesem HP-Anteil raucht der Gleiter; Rauch-Takt (s) */
    smokeBelow: 0.3,
    smokeInterval: 0.12,
    /** Kollision: Kugel r, Schaden, Nase hoch, Steuerung gedämpft (s, Faktor), Mindestabstand zweier Aufprall-Schäden (s) */
    collisionRadius: 1.2,
    collisionDamage: 15,
    collisionNoseUpDeg: 15,
    collisionDampTime: 0.4,
    collisionDampFactor: 0.25,
    collisionCooldown: 0.4,
    /** Flugraum um die Heimatinsel: Radius (m), Höhe relativ zum Herzstein-Fuß; Warnwind dreht mit boundsTurnDeg °/s zurück */
    boundsRadius: 320,
    boundsMinY: -60,
    boundsMaxY: 140,
    boundsTurnDeg: 60,
    /** Nickwinkel, auf den der Warnwind an Ober-/Untergrenze drückt (Grad); harte Grenze so weit außerhalb (m) */
    boundsPitchDeg: 15,
    boundsHardMargin: 4,
    /** Warnwind legt den Gleiter mit diesem Anteil der vollen Kurvenlage in die Rückkehrkurve */
    boundsBankFactor: 0.6,
    /** Aufprall: Abstand vor der Oberfläche (m), Herausschieben bei Start im Hindernis (m) */
    collisionBackoff: 0.02,
    collisionPushOut: 0.05,
    /** Verfolgerkamera: hinter/über dem Gleiter, Blickpunkt voraus (m), Federschärfe (Echtzeit), FOV, Boost-FOV, Nachziehen je m/s (s) */
    camBack: 9,
    camUp: 2.6,
    camLookAhead: 20,
    camSharpness: 6,
    camSpeedLag: 0.05,
    /** Kamera rollt so stark mit der Kurvenlage mit (Anteil) */
    camRoll: 0.25,
    fov: 68,
    boostFovDeg: 8,
    /** Windlinien ab dieser Geschwindigkeit (m/s), Anzahl */
    windLinesFrom: 20,
    windLines: 36,
    shakePerHit: 0.15,
    /** Bord-MG (Spezifikation 6.3) */
    gun: {
      interval: 0.09,
      damage: 6,
      speed: 180,
      life: 1.6,
      /** Läufe treffen sich so weit voraus (m) */
      convergence: 60,
      heatPerShot: 0.025,
      coolDelay: 0.3,
      coolPerSec: 0.8,
      overheatRecover: 0.35,
      /** Zielhilfe-Kegel (Grad): Gamepad/Touch, Maus */
      aimAssistDeg: 4,
      aimAssistDegMouse: 1.5,
      /** Lage der Läufe relativ zur Gleitermitte (m): seitlich, voraus, unten */
      barrelSide: 0.55,
      barrelForward: 1.3,
      barrelDown: 0.25,
    },
    /** Autopilot (Spezifikation 6.4): Tor vor dem Steg (Abstand vom Stegende, Höhe über den Planken), Torradius, Vorausschau, Lenkverstärkung */
    autopilot: {
      cancelInput: 0.5,
      gateDistance: 45,
      gateHeight: 6,
      gateRadius: 18,
      lookahead: 14,
      steerGain: 2.5,
      /** Abbremsen im Endanflug (m/s²); Ausrollen auf der Schiene (s); Wendung am Liegeplatz (s) */
      finalDecel: 8,
      rolloutTime: 2,
      turnTime: 1,
      /** Aufsetzen nur bei so kleiner Abweichung von der Stegachse (m), sonst Durchstarten */
      snapLateral: 3,
      snapVertical: 3,
      /** Kollisionen sind im Endanflug ab so nah am Stegende aus (m) */
      noCollideNear: 10,
      /** Endanflug abbrechen und neu anfliegen, wenn weiter als Tor + reapproachGateRadii × Torradius entfernt */
      reapproachGateRadii: 3,
      /** Aussteigen: Figur so weit seitlich der Stegachse, so weit vom Fußpunkt nach außen (m) */
      exitSide: 1.8,
      exitAlong: 0.5,
    },
    /** Abspringen: höchstens so hoch über Grund (m); Figur erscheint so weit unter dem Gleiter mit diesem Anteil seiner Geschwindigkeit */
    bailMaxHeight: 20,
    bailDrop: 1.5,
    bailSpeedFactor: 0.5,
    /** Zerstörung: Figur wird mit dieser Aufwärtsgeschwindigkeit ausgeworfen (m/s) */
    ejectUpSpeed: 6,
    /** Nachbau am Steg: Energie und Dauer bei vollem Speicher (wie Bau, M2 3.3 Schritt 4) */
    rebuildCost: 30,
    rebuildTime: 20,
    /** Beschädigter Gleiter am Steg repariert sich selbst (Nachbesserung M3): HP/s, Energie je HP (Reparatur-Energieregel, ohne Energie Pause) */
    dockRepairHpPerSec: 6,
    dockRepairCostPerHp: 0.1,
    /** Hinweis „wird nachgebaut“ bis boardRange + padHintExtra vom Gleiter (m) */
    padHintExtra: 2,
    /** Rückmeldung: Aufprall (Holzsplitter), Zerstörung (Feuer, Holz, Shake; Explosionsklang höchstens so fern wie destroySoundDist m) */
    fx: {
      bump: { n: 8, speed: 6 }, destroyFire: { speed: 12 }, destroyWood: { n: 14, speed: 9 }, destroyShake: 0.6, destroySoundDist: 10,
      smoke: { n: 1, speed: 1.5, up: 0.2 },
    },
    /** Startsteg: Lampe blinkt beim Start (Wechsel je s), Windsack pendelt (rad/s, Ausschlag rad bei vollem Wind) */
    padLampToggles: 6,
    sockSwayRate: 2.3,
    sockSwayAmp: 0.12,
    /** Lenkpunkt der Maus im HUD: volle Auslenkung = so viele px */
    steerDotPx: 60,
    /** Maus als virtueller Stick: so viele px = volle Auslenkung, Zentrieren mit Zeitkonstante (s) */
    mouseStickPx: 160,
    mouseStickTau: 0.35,
  },
  /** M6 Stufe 1: Einstellungen (docs/specs/M6-klang-einstellungen.md 9–11), getrennt vom Spielstand gespeichert */
  settings: {
    key: 'driftholm.settings', version: 1, legacyInvertKey: 'driftholm.opt.invertPitch', saveDelay: 0.5, maxBytes: 4096,
    /** Einmal-Hinweise (Komfort → „Hinweise zurücksetzen“ löscht alle Schlüssel mit diesem Präfix) */
    hintPrefix: 'driftholm.hint.',
    defaults: {
      master: 80, fx: 100, music: 70, ambience: 90, bgAudio: false,
      sensMouse: 1, sensPad: 1, sensTouch: 1, turretAim: 100, invertMouse: false, invertTouch: false, invertPad: false,
      touchScale: 100, touchOpacity: 85, leftHanded: false, stickZone: 45, touchVibrate: 'light' as 'off' | 'light' | 'strong',
      padDeadInner: 15, padCurve: 'standard' as 'linear' | 'standard' | 'fine', padVibrate: 60, padGlyphs: 'auto' as 'auto' | 'xbox' | 'ps' | 'neutral', swapSticks: false,
      quality: 'auto' as 'auto' | 'low' | 'mid' | 'high' | 'custom', shake: 100, reduceMotion: false, dimFlashes: false, hitStop: true, showFps: false,
    },
    /** Empfindlichkeit: 13 Stufen, annähernd logarithmisch, 1,0 und 2,0 liegen genau auf dem Raster */
    sensSteps: [0.25, 0.35, 0.5, 0.6, 0.7, 0.85, 1, 1.2, 1.4, 1.7, 2, 2.5, 3] as readonly number[],
    /** Sichtfeld zu Fuß (Grad) */
    fovRange: [55, 80] as readonly number[],
    /** Menü: Wiederholung beim Halten (s), Ziehen über die Zeile (px je Schritt), Stick-Schwelle für Menü-Richtungen */
    repeatDelay: 0.35, repeatRate: 0.08, dragPx: 28, stickThreshold: 0.5,
    /** Bedienmaße (px): Zeilenhöhe, Tippfeld, Reiter einzeilig ab dieser Breite */
    rowHeight: 48, minTap: 44, narrowTabs: 700,
    /** M6 11.1 (Stufe 2): nie belegbare Codes (Pointer-Lock, Pause, Home, Funktionstasten, Systemtasten) */
    reservedCodes: ['Escape', 'Pad9', 'Pad16', 'MetaLeft', 'MetaRight', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'] as readonly string[],
    /** Belegen: so viele s ohne Eingabe → abgebrochen; Rückmeldung „gesperrt“ so lange sichtbar (s) */
    rebindTimeout: 5, rebindNoteTime: 1.2,
  },
  /** M6 13 (Stufe 2): Gamepad – radiale Totzone (innen aus den Einstellungen, außen fest), Blickkurven, Turm-Feinzone, Trigger-Schwelle */
  pad: {
    deadOuter: 0.95,
    /** Blick-Stick: Auslenkung^Exponent (Bewegungs-Stick immer linear) */
    curves: { linear: 1, standard: 1.6, fine: 2.2 },
    /** Turm: unter below Auslenkung × mul (präzises Nachführen), darüber stetig zur Kurve zurück */
    turretFine: { below: 0.4, mul: 0.6 },
    /** fire/aim (Pad6/Pad7) gelten ab button.value ≥ trigger; losgelassen erst unter triggerRelease (Hysterese, Review R11) */
    trigger: 0.3, triggerRelease: 0.2, triggerButtons: [6, 7] as readonly number[],
  },
  /** M6 10.4: Grafikstufen. scale = Anteil von maxPixelRatio(Touch), shadow = Kantenlänge der Schattenkarte (0 = aus), fx = Effektdichte */
  /** M8 Runde 10 – Grafikstil: Standard „neu“ (Product Owner, 25.12.2026) und Rückfall auf „einfach“ bei zu langsamem Start */
  art: {
    /** Standard für Einstellung „Grafikstil = Standard“ (nicht ausdrücklich gewählt): 'neu' oder 'einfach' */
    defaultStyle: 'neu' as 'neu' | 'einfach',
    /** Rückfall auf „Einfach“, wenn der Start mit neuem Stil (Paket laden, Texturen backen, Welt bauen; artInfo().worldMs) länger dauert (ms) */
    fallbackMs: 15000,
  },
  graphics: {
    presets: { low: { scale: 0.6, shadow: 0, fx: 0.5 }, mid: { scale: 0.8, shadow: 1024, fx: 0.75 }, high: { scale: 1, shadow: 2048, fx: 1 } },
    autoStart: { touch: 'mid', webgpu: 'high', webgl: 'mid' } as const,
    /** Auto: geglättete Bildrate lowFor s unter lowFps (bei Begrenzung 30: lowFps30) → −step bis minScale; highFor s über highFps → +step (nie im Kampf) */
    adapt: { lowFps: 50, lowFps30: 27, lowFor: 4, highFps: 58, highFor: 10, step: 0.1, minScale: 0.6 },
    /** Bildratenbegrenzung: Standard auf Touch-Geräten (0 = aus); ein Bild wird übersprungen, wenn es um mehr als capSlackMs zu früh käme */
    fpsCapTouch: 60,
    capSlackMs: 2,
    /** Auflösung im Menü 50–100 %, Schritt 10 */
    scaleRange: [50, 100] as readonly number[],
    /** FPS-Anzeige: Textwechsel höchstens alle … s */
    fpsLabelInterval: 0.25,
  },
  /** M6 12 (Stufe 1): Kamerawackeln mit Obergrenze, Bewegungsreduktion, Blitze dämpfen */
  feedback: {
    /**
     * M7 8.2/8.3 Sturmträger (nur Bild): Fracht-/Beuteschirme (Anzahl, Schwebezeit s, Sinkrate m/s), Teppich-Bodenkreise bleiben
     * carpetWarn + carpetRingExtra s, Schwachstellen-Ring = Trefferkugel × markScale + Abstand × markGrow; Kamerafahrt beim Auftauchen
     * camTime s (entfällt bei „Bewegung reduzieren“); Bedrohungs-Leiste Desktop/Touch (px)
     */
    /**
     * M9 10/12.4 – Glutesse (Darstellung): Beuteschirme chutes (Dauer chuteTime s), Schwachstellen-Ringe wie beim Sturmträger,
     * Balg-Atem breathAmp (Aufblähen im Atmen, Hub der Skala), Vorwarnung warnAmp; Schlackenmal Radius = slag.splash, pulsiert pulseHz
     * (mit „Blitze dämpfen“ pulseHzDim; höchstens 3 Aufhellungen/s, V24); Erkalten: Glut erlischt über coolFade s. Rückmeldung Balg:
     * Blitz × bellowsFlash (Bomber), Rauch bellowsSmoke [Anzahl, Tempo]; Erkalten: Dampf coolSteam [Anzahl, Tempo], Wackeln coolShake;
     * Kamerafahrt beim Auftauchen camTime s.
     */
    forge: { chutes: 8, chuteTime: 10, markScale: 1.2, markGrow: 0.006, breathAmp: 0.18, warnAmp: 0.08, pulseHz: 2.5, pulseHzDim: 1, coolFade: 3,
      bellowsFlash: 1.6, bellowsSmoke: [24, 5] as readonly number[], coolSteam: [60, 7] as readonly number[], coolShake: 0.5, camTime: 2, deflectSparks: 5 },
    carrier: { chutes: 6, chuteTime: 9, chuteSink: 3.2, carpetRingExtra: 2.2, markScale: 1.25, markGrow: 0.006, camTime: 2, bar: { w: 360, h: 14, wTouch: 240, hTouch: 10 },
      /**
       * Rückmeldung: Phase 3 – Horn (1 Stoß, Tonhöhe phaseHornPitch), Wackeln phaseShake; Segelwerk fällt – Blitz × podFlash (Bomber),
       * Trümmer × podDebris, Rauch podSmoke [Anzahl, Tempo]; Absturz – downBlasts Explosionen im Abstand downSpacing m längs des
       * Rumpfs, Blitz × downFlash, Rauch downSmoke, Wackeln downShake
       */
      /**
       * Blitzruf-Flackern der Segel und Nähte (weich, Sinus hz Hz, Hub amp, Spitze peak; ein-/ausgeblendet über fade s). „Blitze
       * dämpfen“: hzDim, ampDim, peakDim – langsames, schwaches Glimmen statt Flackern.
       */
      flicker: { hz: 2.9, amp: 1, peak: 1, hzDim: 0.7, ampDim: 0.3, peakDim: 0.5, fade: 0.25 },
      fx: { phaseHornPitch: 0.8, phaseShake: 0.25, podFlash: 1.6, podDebris: 2, podSmoke: [12, 3] as readonly number[], downBlasts: 4, downSpacing: 7, downFlash: 1.4, downSmoke: [20, 4] as readonly number[], downShake: 0.4 } },
    /** Summe der Stöße je windowSec ≤ maxSum (1 = camera.shakeAngle), Überschuss verfällt; Schuss-Wackeln nach sustainAfter s Dauerfeuer × sustainMul; Zeitlupe × slowMul */
    shake: { windowSec: 0.5, maxSum: 0.6, sustainAfter: 1, sustainMul: 0.5, sustainGap: 0.3, slowMul: 0.5, ring: 64 },
    /** Bewegung reduzieren: Rückstoß-Kick, Boost-FOV, Kamerarollen im Gleiter, Windlinien (Faktoren) */
    reduceMotion: { kickMul: 0.3, boostFov: 0, camRoll: 0, windLinesMul: 0.5 },
    /** Blitze dämpfen: Aufhellung (Herzstein-Treffer, Kuppel) höchstens dieser Anteil */
    dimFlash: 0.4,
    /**
     * M6 12.2 (Stufe 2): Vibration am Handy (Android, navigator.vibrate) – Muster in ms (Vibration, Pause, Vibration …) für „Leicht“,
     * „Stark“ = Vibrationsdauern × strongMul; höchstens eine je touchGap s. Gamepad-Rumble [schwach, stark (0..1), Dauer ms] ×
     * Gamepad-Vibration %, höchstens eins je padGap s. Protokoll (Debug) hält die letzten logSize Aufrufe.
     */
    vibrate: { touchGap: 0.25, padGap: 0.1, strongMul: 1.6, logSize: 32,
      patterns: { bomberKill: [30], heartHit: [50], buildingLost: [25, 40, 25], gliderBump: [20], built: [12], strikeNear: [20], /** M9 13.2: Krampe landet auf dem Gebäude, in dem man sitzt */ clampLand: [30] } as Readonly<Record<string, readonly number[]>> },
    rumble: { bomberKill: [0.2, 0.6, 120], heartHit: [0.3, 0.8, 180], buildingLost: [0.2, 0.5, 150], gliderBump: [0.4, 0.2, 80], built: [0.15, 0, 60], shot: [0.08, 0, 30], strikeNear: [0.3, 0.1, 90], /** M9 13.2: Steigstoß im Gleiter (nur Gamepad, weich) */ pulse: [0.15, 0.05, 300], clampLand: [0.4, 0.2, 120] } as Readonly<Record<string, readonly number[]>>,
    /** M7 10: Vibration bei Einschlägen näher als strikeNearRange m */
    strikeNearRange: 20,
    /**
     * M6 12.3 (Stufe 4): Effekte – rein Darstellung, ohne Einfluss auf die Simulation. Partikel-Budget = combat.maxParticles(Touch)
     * × Effektdichte; bei Überschuss verfallen zuerst Rauch (Klasse 0), dann Funken (1), nie Feuer/Trümmer (2) und nie Warnzeichen
     * (eigene Pools). Partikel und Blitze näher als nearCull m an der Kamera werden nicht gezeichnet. Farben als RGB 0..1.
     */
    fx: {
      /** Gegner leuchtet die ersten hitFlash s nach einem Treffer türkis-weiß (statt der ganzen enemies.hitFlash) */
      hitFlash: 0.06, hitFlashColor: '#c8fff6',
      nearCull: 2,
      /** Trefferfunken je Waffe: Turm Messing-Gelb, Gleiter Weiß-Gold; Feind-Einschläge kalt */
      sparkTurret: [1, 0.78, 0.3] as readonly number[], sparkGlider: [1, 0.95, 0.78] as readonly number[], sparkCold: [0.6, 1, 0.94] as readonly number[],
      /**
       * Explosion Schicht 1: Lichtblitz (zur Kamera gedrehte Scheibe, additiv, ohne Tonemapping), time s, Größe m je Ursache, Pool.
       * QA M6 F4 (Nachbesserung): länger, größer, heller (QA-Vorschlag). Helligkeit = min(1, k · gain) × „Blitze dämpfen“ (k = Restanteil);
       * Radius = Größe × (radius[0] − radius[1] · k) – wächst beim Verblassen; Randverlauf der Textur: Deckkraft (1 − r)^edge.
       */
      flash: { time: 0.14, pool: 8, color: '#ffbf6a', gain: 2.4, swarmer: 4.5, bomber: 7, bomb: 5.5, air: 3.5, radius: [1, 0.3] as readonly number[], edge: 1,
        /**
         * deckender Feuerkern (normal gemischt, gesättigt – hebt sich auch vor hellem Himmel ab): Radius = Größe × core × √k,
         * Deckkraft coreOpacity (× „Blitze dämpfen“), weicher Rand coreSoft (Anteil des Radius), Farbe Anfang → Ende
         */
        core: 0.5, coreOpacity: 0.9, coreSoft: 0.45, coreColor: '#ff8f1f', coreColorEnd: '#b8361a' },
      /**
       * Schicht 2: Feuerball – Partikel `fire` ohne Tonemapping (Orange bleibt Orange), Größe m = size[0] + Zufall · size[1] (F4: × 2).
       * Farbe linear = color + Zufall · colorVar (ohne Tonemapping ergibt das Orange bis Gelb-Orange statt Creme)
       */
      fire: { size: [1.8, 1.8] as readonly number[], color: [1, 0.25, 0.03] as readonly number[], colorVar: [0, 0.4, 0.07] as readonly number[] },
      /**
       * Schicht 3: langsamer Rauch (n je Explosion, Leben s, Steigen m/s, Größe m, Farbe). F4: dunkel statt himmelsgrau (hebt sich vom
       * Himmel ab), größer, länger. drag = Abbremsen seitlich (1/s); Größe über die Lebenszeit grow[0] + grow[1] · (1 − k)
       */
      smoke: { n: 8, life: 2.4, rise: 1.6, speed: 1.5, size: 2.6, color: [0.2, 0.19, 0.2] as readonly number[], drag: 1.2, grow: [0.5, 0.8] as readonly number[] },
      /** kalt-schiefe Trümmer (Feindfarben) je Abschuss; Farben (zwei Töne) */
      debris: { swarmer: 3, bomber: 6, speed: 9, colorA: [0.23, 0.29, 0.36] as readonly number[], colorB: [0.37, 0.44, 0.53] as readonly number[] },
      /** Schild: Sechseck-Raster flackert lokal (s, Größe m, Flacker-Hz, Pool) */
      shieldHex: { time: 0.25, size: 1.5, hz: 24, pool: 6, color: '#ffe2a0' },
      /** „Kuppel fällt“: Scherben je Kuppel, s, Größe m, Tempo m/s, Pool */
      shards: { n: 12, time: 0.6, size: 1.3, speed: 3.5, pool: 24, color: '#ffe7b8', gravityMul: 0.3 },
      /** Bau: Staub-Puff am Sockelrand (spread m) bei Baubeginn (Erdfarben), Messing-Funken + Ring am Boden bei Fertigstellung */
      buildDust: { n: 8, speed: 3, up: 0.2, size: 2.2, spread: 1.6, color: [0.5, 0.4, 0.28] as readonly number[], colorVar: [0.12, 0.1, 0.08] as readonly number[] },
      /** ringLift: Messing-Ring so weit über der Sockel-Oberkante (m) */
      buildDone: { sparks: 10, speed: 5, up: 1.2, ringTime: 0.5, ringSize: 6, color: '#e6b84a', ringLift: 0.08 },
      /** Schild-Treffer: Zielpunkt auf der Kuppelhülle – Anhebung der Richtung (Anteil der Kuppelhöhe), damit Ring/Raster oben sitzen */
      shieldAim: 0.6,
      /** Bomben-Bodenkreis: ab lead s vor dem Einschlag, Radius = enemies.bomb.falloffRadius (Schadensbereich), Puls-Hz, Anhebung über Boden m */
      bombWarn: { lead: 1.5, pulseHz: 5, lift: 0.15, color: '#c8452f', bright: '#ee5a3c', opacity: 0.85 },
    },
  },
  render: {
    /** M9 12.5: Pools der Glut-Effekte (Glutpfeile) */
    ember: {
      dartPool: 8, /** M9 8.2: gelöste Krampen fallen (nur Bild) */ clampFall: 8,
      /**
       * Korrekturrunde 4c – Siegelring als Steinruine: segments Steinsegmente (Fugen joint m, Höhe h, Tiefe d), Glut nur in den Fugen;
       * Aufleuchten flashTime s mit flashBoost (bei „Blitze dämpfen“ calmBoost, ohne weißen Blitz); Glimmen pulse ± je s.
       */
      seal: { segments: 12, joint: 0.14, h: 1.0, d: 1.3, sag: 0.28, flashTime: 0.9, flashBoost: 1.5, calmBoost: 0.4, glow: 1.3, pulse: 0.3 },
      /** Korrekturrunde 4c: festgekrallte Krampe steht auf Gelenkbeinen (Körper lift m über dem Dach, Beine reach m weit gespreizt) */
      clampLegs: { lift: 0.6, reach: 0.85, knee: 0.5 },
    },
    maxPixelRatio: 2,
    /** Smartphones: niedrigere Auflösung und Schattenkarte für flüssige Bildrate */
    maxPixelRatioTouch: 1.5,
    shadowMapSize: 2048,
    shadowMapSizeTouch: 1024,
    /** M5 3.1: bei offener Himmelskarte zeichnet die Szene auf Touch-Geräten nur jedes n-te Bild */
    mapFrameSkip: 2,
    /** M8 Runde 14 (Startzeit): ferne Inseln werden nach dem ersten Bild einzeln gebaut (eine je Bild) und steigen dabei
     * kurz aus der Tiefe auf (m unter der Ruhelage, Anfangsmaßstab, Dauer s) – kein Aufploppen */
    farRise: { drop: 40, scale0: 0.7, time: 1.6 },
  },
  debug: {
    /** Glättung der FPS-Anzeige (Anteil pro Frame) */
    fpsSmoothing: 0.05,
  },
  /**
   * Diagnosemodus (docs/specs/diagnose.md). Feste Grenzen des TrueGames-Standards (24 h, 400 KB, 64 KB/200 Einträge,
   * 10 Nachrichten/s an die App, 50 Sendungen/h an den Server) stehen in src/systems/diag.ts, nicht hier.
   */
  diag: {
    /** Messfenster der FPS-Metrik (s): ein Eintrag perf.fps je Fenster */
    fpsWindow: 60,
    /** so oft gehen neue Einträge an die TrueGames-App und an /api/v1/diag und wird der Ablauf (24 h) geprüft (s) */
    flushInterval: 10,
    /** Versand: erste Wartezeit nach Netz-/Serverfehler (s), verdoppelt sich bis sendRetryMax */
    sendRetryBase: 10,
    sendRetryMax: 300,
    /** Versand: Wartezeit nach 429 (Begrenzung des Collectors) (s) */
    sendLimitWait: 600,
    /** Speichern in localStorage gebündelt nach dieser Zeit (s); Fehler (ERROR/FATAL) sofort */
    saveDelay: 2,
    /** Rückmeldung im Band nach „Datei speichern“ (s) */
    noteTime: 3,
  },
} as const;

export type Tuning = typeof TUNING;

/** M3.1: Energie-Kreise (Spezifikation M3-1 2) */
export type EnergyCircle = 'defense' | 'shield' | 'maintenance';

/** Auto-Level des Gleiters (Spezifikation M3 6.2) */
export type AutoLevel = 'normal' | 'strong' | 'off';

/** Welle der Mission (Spezifikation M3 4.2): Gruppen mit Zeitversatz (s nach Angriffsbeginn), Richtung (Grad) und Inhalt. */
/** dist (M5 25): Anflug-Entfernung dieser Gruppe (m; Standard waves.spawnDistance) – die Torwache lauert näher an den Torfelsen */
export interface WaveGroupDef { t: number; dir: number; swarmers: number; bombers: number; dist?: number; /** M9 7.3: Aschesegler der Gruppe (erscheinen von unten) */ soarers?: number; /** M9 8.2: Krampen-Trauben der Gruppe (je enemies.clamp.cluster Krampen) */ clusters?: number; /** M9 9.2: davon Wächter (kreisen in den Siegelringen) */ guards?: number }
/** M4: Kniff-IDs (Spezifikation M4 2.2) */
export type KniffId = 'beltSlot' | 'stack' | 'reserve' | 'regen' | 'windmill' | 'generator' | 'sail';
export type MissionId = 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'm6' | 'm7' | 'm8' | 'm9' | 'm10';
/** M7 8.2: Trefferteile des Sturmträgers (Stufe 4); Stufe 3 bereitet den Kettenblitz-Bonus vor */
export type CarrierPart = 'podL' | 'podR' | 'hatch' | 'core';
/** M9 10.2: Trefferteile der Glutesse (vier Blasebälge, Kaltherd) */
export type ForgePart = 'bN' | 'bE' | 'bS' | 'bW' | 'core';
/** M5: Wegpunkte, Teilstücke, Fahrtstufen, Ereignisarten */
export type NodeId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N';
export type LegId = 'A-B' | 'A-C' | 'B-C' | 'B-D' | 'C-D' | 'D-E' | 'E-F' | 'F-G' | 'E-G' | 'G-H'
  | 'H-I' | 'I-J' | 'J-K' | 'I-K' | 'K-L' | 'L-M' | 'K-M' | 'M-N';
export type DriveStage = 'drift' | 'cruise' | 'full';
/** M7: 'cargo' = Sturmgut (Ereignis folgt in Stufe 2; bis dahin ohne Wirkung auf der Fahrt) */
export type TravelEventKind = 'wreck' | 'trader' | 'ambush' | 'calm' | 'cargo' | 'updraft';
/** M7: Kartenblätter und Sturmstufen; M9: Glutriff */
export type SheetId = 'cloud' | 'storm' | 'ember';
/** M9 4.1: Glutstufen */
export type EmberLevel = 0 | 1 | 2 | 3;
export type StormLevel = 0 | 1 | 2 | 3;
export interface StormLevelDef { gustEvery: readonly number[]; gustAccel: number; airAccel: number; millMul: number; strikeEvery: readonly number[] | null }
export interface TravelSheetDef { id: SheetId; label: string; nodes: readonly NodeId[]; edge: readonly { node: NodeId; x: number; y: number }[]; unlock?: string }
export interface AnchorDef { seed: number; radius: number; plateau: number; depth: number; edgeGap: number; yOffset: number }
export interface TravelNodeDef { id: NodeId; name: string; kind: 'mission' | 'rest' | 'locked'; mission?: string; map: { x: number; y: number }; anchor: AnchorDef | null; sheet?: SheetId; teaser?: string; /** M9: Ankerinsel aus Glutfels */ glut?: boolean; /** M9 5.3: fester Händler am Ankerplatz (travel.station) */ station?: boolean }
/** M7: sheet (Standard 'cloud'), unlock = Mission, nach deren Sieg das Teilstück befahrbar ist; storm = Sturm auf der Fahrt (3.4) */
export interface TravelLegDef {
  id: LegId; a: NodeId; b: NodeId; length: number; heading: number; region: string; mission?: string; locked?: boolean; pool?: Partial<Record<TravelEventKind, number>>;
  sheet?: SheetId; unlock?: string; storm?: { level: 1 | 2 | 3; gustMul?: number; cell?: readonly number[]; cellDamageMul?: number; firstGround?: number };
  /** M9 3.3: Glut auf der Fahrt (Stufe, Säulendichte) */
  ember?: { level: 1 | 2 | 3; columnMul?: number; /** M9 8.3: eigene Säulen-Abstände (statt riff.legEvery/legSide) */ every?: readonly number[]; side?: readonly number[] };
}
/** Relikt-Fundort: island 'home' = Heimatinsel, 'neighbor' = Mooszahn (Ankerinsel von A), sonst Ankerinsel des Wegpunkts */
export interface RelicSpawnDef { id: string; island: 'home' | 'neighbor' | NodeId; r: number; angleDeg: number; building: string; variant: string; /** M9 5.2: Hochfund auf einer Basaltnadel (m über dem Plateau) */ height?: number }
export interface KniffFindDef {
  id: string; island: 'home' | 'neighbor';
  ledge: { deg: number; below: number; radius: number; inset: number; thickness: number; wallThickness: number; wallMargin: number; wallTopDrop: number; notchHalfDeg: number } | null;
  r: number; deg: number; kniff: KniffId;
}
export type WaveReward =
  | { kind: 'energy'; amount: number }
  | { kind: 'relic'; key: string }
  | { kind: 'reserve'; amount: number }
  | { kind: 'kniff'; id: KniffId };
/** hpMul (M4 Nachmessung): Trefferpunkte aller Gegner dieser Welle × hpMul (Standard 1) – „Sturm-Härte“ der Sturmkante */
/** at (M5 9.3): Passagen-Welle beginnt (Angriff) at s nach dem Ablegen */
export interface WaveDef {
  groups: readonly WaveGroupDef[]; rewards: readonly WaveReward[]; hpMul?: number; at?: number;
  /** M7 Stufe 3: Blitzschaden-Faktor der Welle (fehlt = hpMul; Härte der Gegner und der Blitze getrennt stellbar) */
  strikeMul?: number;
}
