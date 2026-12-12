// Farhaul — the one key table (one owner per key: lessons 34; uikit/js/bindings.js). Pad buttons:
// 0 A · 1 B · 2 X · 3 Y · 4 LB · 5 RB · 6 LT · 7 RT · 8 Back · 9 Start · 10 L3 · 11 R3 · 12-15 d-pad up / down / left / right.
// The left stick walks and the right stick turns the camera (not rebindable).
export const KEYS = [
  { group: 'On foot', id: 'fwd', name: 'Forward', keys: ['KeyW', 'ArrowUp'], pad: [] },
  { group: 'On foot', id: 'back', name: 'Back', keys: ['KeyS', 'ArrowDown'], pad: [] },
  { group: 'On foot', id: 'left', name: 'Left', keys: ['KeyA', 'ArrowLeft'], pad: [] },
  { group: 'On foot', id: 'right', name: 'Right', keys: ['KeyD', 'ArrowRight'], pad: [] },
  { group: 'On foot', id: 'walk', name: 'Walk (hold)', keys: ['ShiftLeft', 'ShiftRight'], pad: [6] },
  { group: 'On foot', id: 'jump', name: 'Jump', keys: ['Space'], pad: [0] },
  { group: 'On foot', id: 'use', name: 'Use: chop, mine, open, place, get in', keys: ['KeyF', 'KeyE'], pad: [7] },
  { group: 'Tools', id: 'belt1', name: 'Axe', keys: ['Digit1'], pad: [] },
  { group: 'Tools', id: 'belt2', name: 'Pick', keys: ['Digit2'], pad: [] },
  { group: 'Tools', id: 'belt3', name: 'Scanner', keys: ['Digit3'], pad: [] },
  { group: 'Tools', id: 'belt4', name: 'Builder', keys: ['Digit4'], pad: [] },
  { group: 'Tools', id: 'belt5', name: 'Repair kit', keys: ['Digit5'], pad: [] },
  { group: 'Tools', id: 'beltPrev', name: 'Previous tool', keys: ['KeyQ'], pad: [4] },
  { group: 'Tools', id: 'beltNext', name: 'Next tool', keys: ['KeyV'], pad: [5] },
  // H8 (design §6.4: hold R · controller X · the touch button for 3 s beside a vehicle); Next tool moved from R to V
  { group: 'Vehicles', id: 'repair', name: 'Repair a vehicle (hold)', keys: ['KeyR'], pad: [2] },
  { group: 'Building', id: 'buildRemove', name: 'Take down', keys: ['KeyX'], pad: [13] },
  { group: 'Building', id: 'buildTurn', name: 'Turn the piece', keys: ['KeyT'], pad: [11] },
  { group: 'Building', id: 'buildPrev', name: 'Previous piece', keys: ['KeyZ'], pad: [14] },
  { group: 'Building', id: 'buildNext', name: 'Next piece', keys: ['KeyC'], pad: [15] },
  { group: 'Screens', id: 'bag', name: 'Bag', keys: ['KeyI', 'Tab'], pad: [3] },
  { group: 'Screens', id: 'map', name: 'Map', keys: ['KeyM'], pad: [12] },
  { group: 'Screens', id: 'blueprints', name: 'Blueprints (levels)', keys: ['KeyB'], pad: [10] },
  { group: 'Screens', id: 'home', name: 'Return home', keys: ['KeyH'], pad: [8] },
  { group: 'Screens', id: 'menu', name: 'Menu', keys: ['Escape'], pad: [9] },
];

/** The tool-belt slots in hotbar order (the sim's belt keys). */
export const BELT = ['axe', 'pick', 'scanner', 'builder', 'repair'];
