// Crownmarch — the one key table (lessons rule 34: every key has one owner; uikit/js/bindings.js loads, saves and
// rebinds it, the Controls screen shows it). Pad buttons: 0 A · 1 B · 2 X · 3 Y · 4 LB · 5 RB · 6 LT · 7 RT · 8 Back · 9 Start.
// The pad's sticks are fixed: left pans, right turns (up / down zooms). The mouse: left picks / drags a box, right
// orders, wheel zooms, middle drag turns, the screen edges pan.
export const KEYS = [
  { group: 'Camera', id: 'panN', name: 'Pan up the screen', keys: ['KeyW', 'ArrowUp'], pad: [] },
  { group: 'Camera', id: 'panS', name: 'Pan down the screen', keys: ['KeyS', 'ArrowDown'], pad: [] },
  { group: 'Camera', id: 'panW', name: 'Pan left', keys: ['KeyA', 'ArrowLeft'], pad: [] },
  { group: 'Camera', id: 'panE', name: 'Pan right', keys: ['KeyD', 'ArrowRight'], pad: [] },
  { group: 'Camera', id: 'turnL', name: 'Turn left', keys: ['KeyQ'], pad: [] },
  { group: 'Camera', id: 'turnR', name: 'Turn right', keys: ['KeyE'], pad: [] },
  { group: 'Camera', id: 'zoomIn', name: 'Zoom in', keys: ['KeyR', 'Equal'], pad: [7] },
  { group: 'Camera', id: 'zoomOut', name: 'Zoom out', keys: ['KeyF', 'Minus'], pad: [6] },
  { group: 'Camera', id: 'centre', name: 'Centre on the chosen units', keys: ['Space'], pad: [] },
  { group: 'Units', id: 'all', name: 'Choose every unit on screen', keys: ['KeyV'], pad: [] },
  { group: 'Units', id: 'stop', name: 'Stop', keys: ['KeyX'], pad: [2] },
  { group: 'Units', id: 'clear', name: 'Let go of the chosen units', keys: ['Backspace'], pad: [1] },
  { group: 'Units', id: 'amove', name: 'Attack-move (then the ground)', keys: ['KeyZ'], pad: [8] },
  { group: 'Units', id: 'hold', name: 'Hold where they stand', keys: ['KeyH'], pad: [] },
  { group: 'Units', id: 'patrol', name: 'Patrol (then the ground)', keys: ['KeyP'], pad: [] },
  { group: 'Hero', id: 'hero', name: 'Choose your Warrior', keys: ['KeyY'], pad: [4] },
  { group: 'Hero', id: 'skills', name: "The Warrior's skills", keys: ['KeyN'], pad: [] },
  { group: 'Hero', id: 'taunt', name: 'Taunt', keys: ['KeyJ'], pad: [] },
  { group: 'Hero', id: 'camp', name: 'Camp (rest to full life)', keys: ['KeyK'], pad: [] },
  { group: 'Town', id: 'build', name: 'Build (workers chosen)', keys: ['KeyB'], pad: [3] },
  { group: 'Town', id: 'chop', name: 'Chop wood (workers chosen)', keys: ['KeyC'], pad: [] },
  { group: 'Town', id: 'unpack', name: 'Unpack the wagon', keys: ['KeyU'], pad: [] },
  { group: 'Town', id: 'town', name: 'Town panel', keys: ['KeyT'], pad: [5] },
  { group: 'Town', id: 'research', name: 'Research (the science lab)', keys: ['KeyL'], pad: [] },
  { group: 'Map', id: 'grid', name: 'Show the build grid', keys: ['KeyG'], pad: [] },
  { group: 'Map', id: 'menu', name: 'Menu', keys: ['Escape'], pad: [9] },
];
