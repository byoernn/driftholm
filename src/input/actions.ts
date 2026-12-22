import { TOUCH_CODES } from './touch';

/** Aktionen statt Tasten: Maus/Tastatur, Gamepad (Codes „PadN“, Standard-Mapping) und Touch gleichwertig. */
export type Action =
  | 'jump' | 'sprint' | 'fire' | 'aim' | 'interact' | 'nextTurret' | 'pause'
  | 'beltSlot1' | 'beltSlot2' | 'beltSlot3' | 'beltSlot4' | 'beltSlot5' | 'beltSlot6' | 'beltSlot7' | 'beltSlot8' | 'beltPrev' | 'beltNext' | 'buildView'
  | 'viewPrev' | 'viewNext' | 'viewRelicNext' | 'viewRelicPrev' | 'confirm' | 'cancel' | 'drop'
  | 'menuUp' | 'menuDown' | 'timeSlow' | 'timeFast' | 'timeSetSlow' | 'timeSetNormal' | 'timeSetFast' | 'buildingMenu'
  | 'glideBoost' | 'glideBrake' | 'glideHome'
  | 'priorityNext' | 'priorityDefense' | 'priorityShield' | 'priorityMaintenance'
  | 'viewStoreToggle'
  | 'driveNext'
  | 'menuLeft' | 'menuRight' | 'tabPrev' | 'tabNext'
  | 'moveForward' | 'moveBack' | 'moveLeft' | 'moveRight';

/** Gürtelplätze 1–8 (Start 5 Plätze; 6–8 erst mit Gürtelerweiterungen ab M4) */
export const BELT_ACTIONS = ['beltSlot1', 'beltSlot2', 'beltSlot3', 'beltSlot4', 'beltSlot5', 'beltSlot6', 'beltSlot7', 'beltSlot8'] as const;

/** Mausrad: eine Raste = ein „gedrückter“ Code in diesem Frame. */
export const WHEEL_UP = 'WheelUp';
export const WHEEL_DOWN = 'WheelDown';

const T = TOUCH_CODES;
export const DEFAULT_KEYS: Record<Action, string[]> = {
  jump: ['Space', T.jump, 'Pad0'],
  sprint: ['ShiftLeft', 'ShiftRight', T.sprint, 'Pad10'],
  fire: ['Mouse0', T.fire, 'Pad7'],
  aim: ['Mouse2', T.aim, 'Pad6'],
  interact: ['KeyE', T.interact, 'Pad3'],
  nextTurret: ['KeyQ', 'Tab', T.nextTurret, 'Pad4', 'Pad5'],
  // Esc gibt im Browser den Pointer-Lock frei (→ Pause über pointerlockchange); P pausiert/setzt fort
  pause: ['KeyP', T.pause, 'Pad9'],
  beltSlot1: ['Digit1', 'Numpad1', T.belt + '1'],
  beltSlot2: ['Digit2', 'Numpad2', T.belt + '2'],
  beltSlot3: ['Digit3', 'Numpad3', T.belt + '3'],
  beltSlot4: ['Digit4', 'Numpad4', T.belt + '4'],
  beltSlot5: ['Digit5', 'Numpad5', T.belt + '5'],
  beltSlot6: ['Digit6', 'Numpad6', T.belt + '6'],
  beltSlot7: ['Digit7', 'Numpad7', T.belt + '7'],
  beltSlot8: ['Digit8', 'Numpad8', T.belt + '8'],
  beltPrev: ['Pad14'],
  beltNext: ['Pad15'],
  buildView: ['KeyB', 'Pad2'],
  viewPrev: ['KeyA', 'ArrowLeft', WHEEL_UP, 'Pad14'],
  viewNext: ['KeyD', 'ArrowRight', WHEEL_DOWN, 'Pad15'],
  viewRelicNext: ['KeyR', 'Pad5'],
  viewRelicPrev: ['Pad4'],
  confirm: ['Mouse0', 'KeyE', 'Enter', 'NumpadEnter', 'Space', 'Pad0', T.confirm],
  cancel: ['Mouse2', 'Backspace', 'Escape', 'Pad1', T.cancel],
  drop: ['KeyX', 'Pad3', T.drop],
  menuUp: ['KeyW', 'ArrowUp', WHEEL_UP, 'Pad12'],
  menuDown: ['KeyS', 'ArrowDown', WHEEL_DOWN, 'Pad13'],
  timeSlow: ['KeyT', 'Pad12'],
  timeFast: ['KeyG', 'Pad13'],
  timeSetSlow: [T.timeSlow],
  timeSetNormal: [T.timeNormal],
  timeSetFast: [T.timeFast],
  buildingMenu: [T.buildingMenu],
  // M3 Gleiter (Kontext 'glider' schließt Fuß-, Turm- und Bau-Aktionen aus)
  glideBoost: ['ShiftLeft', 'Pad10', T.boost],
  glideBrake: [T.brake],
  glideHome: ['KeyR', 'Pad1', T.home],
  // M3.1 Vorrang (Spezifikation M3-1 4.6): V / View weiterschalten; Kreis-Symbol antippen (Touch) bzw. anklicken (freie Maus)
  priorityNext: ['KeyV', 'Pad8'],
  priorityDefense: [T.prioDefense],
  priorityShield: [T.prioShield],
  priorityMaintenance: [T.prioMaint],
  // M4 4.3: Bauansicht – Leiste Gürtel ↔ Truhe (nur Kontext Bauansicht; zu Fuß bleibt X = Bauansicht öffnen)
  viewStoreToggle: ['KeyF', 'Pad2', T.storeToggle],
  // M5 9.4 Fahrthebel: C / R3 (Pad11) / Hebel-Knopf – Treiben → Fahrt → Volle Fahrt → Treiben, in allen Modi (nicht in Pause/Tafeln)
  driveNext: ['KeyC', 'Pad11', T.drive],
  // M6 9.3: Menü-Aktionen (fest, nicht umbelegbar): Wert ändern, Reiter wechseln (Umschalt+Tab = 'ShiftTab')
  menuLeft: ['KeyA', 'ArrowLeft', 'Pad14'],
  menuRight: ['KeyD', 'ArrowRight', 'Pad15'],
  tabPrev: ['KeyQ', 'ShiftTab', 'Pad4'],
  tabNext: ['KeyE', 'Tab', 'Pad5'],
  // M6 11.1 (Stufe 2): Bewegung als Aktionen. Zu Fuß zählen nur Tastatur-Codes (der Stick bleibt Achse); im Gleiter rollen
  // moveLeft/moveRight auch über ihre Gamepad-Codes (LB/RB), moveForward/moveBack geben Schub
  moveForward: ['KeyW', 'ArrowUp'],
  moveBack: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft', 'Pad4'],
  moveRight: ['KeyD', 'ArrowRight', 'Pad5'],
};
