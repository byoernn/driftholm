/**
 * Alle Spielwerte an einem Ort. Einheiten: Meter, Sekunden, Grad (wo angegeben).
 * Änderungen nach Playtests hier vornehmen – nie als Magic Numbers im Code.
 */
export const TUNING = {
  physics: {
    fixedStep: 1 / 60,
    gravity: -24,
  },
  player: {
    radius: 0.35,
    halfHeight: 0.55,
    walkSpeed: 5.2,
    sprintSpeed: 8.5,
    /** Zeit von 0 auf Zielgeschwindigkeit am Boden */
    accelTime: 0.12,
    /** Zeit von voller Geschwindigkeit auf 0 am Boden */
    decelTime: 0.08,
    /** Anteil der Bodenkontrolle in der Luft (0..1) */
    airControl: 0.6,
    jumpHeight: 1.6,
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
      autostepMaxHeight: 0.45,
      autostepMinWidth: 0.25,
      snapToGround: 0.35,
      maxSlopeClimbDeg: 50,
      minSlopeSlideDeg: 55,
      /** Bewegt sich der Spieler nach oben weniger als dieser Anteil der gewünschten Strecke, gilt die Decke als getroffen */
      ceilingHitRatio: 0.5,
    },
    /** Optik: Lauf-Wippen und Vorlage */
    walkBobFreq: 2.2,
    walkBobHeight: 0.06,
    walkBobFullSpeed: 3,
    leanPerSpeed: 0.015,
    leanMax: 0.15,
  },
  jetpack: {
    /** Beschleunigung nach oben (zusätzlich zur Schwerkraft wird diese kompensiert) */
    thrust: 34,
    maxRiseSpeed: 6,
    fuelMax: 1,
    burnPerSec: 0.45,
    regenPerSec: 0.35,
    /** Verzögerung, bevor sich Treibstoff am Boden wieder auflädt */
    regenDelay: 0.4,
    /** Halten von Sprung ab dieser Zeit in der Luft aktiviert das Jetpack */
    holdThreshold: 0.15,
  },
  camera: {
    fovFoot: 62,
    fovTurret: 55,
    fovTurretZoom: 30,
    distance: 5.2,
    height: 1.6,
    shoulder: 0.6,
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
    /** Kamera-Neigung nach dem Aussteigen aus einem Turm (rad) */
    exitPitch: -0.15,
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
    crownFade: { margin: 0.35, near: 1.2, minOpacity: 0.22, fadeTime: 0.18, fadeLevels: [0.75, 0.5, 0.22] as readonly number[], targetHeight: 0.5 },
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
        /** Kuppelradius um den Pylon (m); Wirkung gegen Schaden ab M3 */
        radius: 12,
        /** Schaden, den die Kuppel in M3 abfängt (Anteil) – nur vorgemerkt */
        absorb: 0.6,
        /** Kuppel: Grund-Deckkraft, Atmen (Amplitude, Hz), Kristall-Drehung (°/s) */
        domeOpacity: 0.16,
        domeBreathAmp: 0.05,
        domeBreathHz: 0.25,
        crystalSpinDegPerSec: 50,
        /** Nur auf diesen Sockeln baubar (Kraftlinien-Sockel); null = überall */
        onlySockets: [3, 6] as readonly number[] | null,
        collider: { radius: 0.8, height: 4.2 },
      },
    },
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
    slotPxTouch: 48,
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
  },
  /** HUD (Spezifikation 7) – alle Zeiten in Echtzeit */
  ui: {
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
    },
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
    ],
  },
  neighborIsland: {
    seed: 41,
    radius: 12,
    plateau: 1.0,
    depth: 14,
    /** Richtung von der Heimatinselmitte (Grad, atan2(z, x)) */
    angleDeg: 135,
    /** kürzester Kante-zu-Kante-Abstand entlang der Verbindungslinie */
    edgeGap: 12,
    /** Höhe relativ zur Heimatinsel (negativ = tiefer) */
    yOffset: -4,
  },
  save: {
    /** Spezifikation 9: Schlüssel bleibt, Format-Version 2 (Gürtel, abgelegte Relikte, Reparatur); Version 1 wird migriert */
    key: 'driftholm.save.v1',
    version: 2,
    /** Migration v1: überzählige Relikt-Arten werden im Kreis mit diesem Radius um den Spawnpunkt abgelegt (m) */
    migrateDropRadius: 3,
    /**
     * Härtung gegen manipulierte/fremde Stände (QA F1, Review R1): höchstens so viele abgelegte Relikte insgesamt
     * (gespeicherte + Überlauf beim Laden/Migration). = belt.slotsMax × max(belt.stackSteps) = 8 × 9; Rest verfällt.
     */
    maxDropped: 72,
    /** zusätzlich zu ereignisbasiertem Speichern */
    autosaveInterval: 10,
  },
  render: {
    maxPixelRatio: 2,
    /** Smartphones: niedrigere Auflösung und Schattenkarte für flüssige Bildrate */
    maxPixelRatioTouch: 1.5,
    shadowMapSize: 2048,
    shadowMapSizeTouch: 1024,
  },
  debug: {
    /** Glättung der FPS-Anzeige (Anteil pro Frame) */
    fpsSmoothing: 0.05,
  },
} as const;

export type Tuning = typeof TUNING;
