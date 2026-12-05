// Fellhost — the two key tables (one owner per key in each: lessons 34; uikit/js/bindings.js). Pad buttons:
// 0 A · 1 B · 2 X · 3 Y · 4 LB · 5 RB · 6 LT · 7 RT · 8 Back · 9 Start · 12-15 d-pad up / down / left / right.
export const BATTLE_KEYS = [
  { group: 'Move', id: 'fwd', name: 'Forward', keys: ['KeyW'], pad: [] },
  { group: 'Move', id: 'back', name: 'Back', keys: ['KeyS'], pad: [] },
  { group: 'Move', id: 'left', name: 'Step left', keys: ['KeyA'], pad: [] },
  { group: 'Move', id: 'right', name: 'Step right', keys: ['KeyD'], pad: [] },
  { group: 'Move', id: 'turnL', name: 'Look left', keys: ['ArrowLeft'], pad: [] },
  { group: 'Move', id: 'turnR', name: 'Look right', keys: ['ArrowRight'], pad: [] },
  { group: 'Move', id: 'dodge', name: 'Dodge', keys: ['ShiftLeft', 'ShiftRight'], pad: [1] },
  { group: 'Fight', id: 'attack', name: 'Attack (hold)', keys: ['Space'], pad: [0, 7] },
  { group: 'Fight', id: 'ab1', name: 'First ability', keys: ['Digit1', 'KeyQ'], pad: [2] },
  { group: 'Fight', id: 'ab2', name: 'Second ability', keys: ['Digit2', 'KeyE'], pad: [3] },
  { group: 'Fight', id: 'ab3', name: 'Third ability', keys: ['Digit3', 'KeyR'], pad: [5] },
  { group: 'Orders', id: 'follow', name: 'Follow me', keys: ['F1', 'KeyZ'], pad: [12] },
  { group: 'Orders', id: 'hold', name: 'Hold here', keys: ['F2', 'KeyX'], pad: [15] },
  { group: 'Orders', id: 'charge', name: 'Charge', keys: ['F3', 'KeyC'], pad: [13] },
  { group: 'Orders', id: 'line', name: 'Form a line', keys: ['F4', 'KeyV'], pad: [14] },
  { group: 'Orders', id: 'who', name: 'Who hears the order', keys: ['KeyT'], pad: [4] },
  { group: 'Menu', id: 'menu', name: 'Menu', keys: ['Escape'], pad: [9] },
];
export const MAP_KEYS = [
  { group: 'Ride', id: 'north', name: 'North (up the map)', keys: ['KeyW', 'ArrowUp'], pad: [] },
  { group: 'Ride', id: 'south', name: 'South', keys: ['KeyS', 'ArrowDown'], pad: [] },
  { group: 'Ride', id: 'west', name: 'West', keys: ['KeyA', 'ArrowLeft'], pad: [] },
  { group: 'Ride', id: 'east', name: 'East', keys: ['KeyD', 'ArrowRight'], pad: [] },
  { group: 'Ride', id: 'wait', name: 'Wait (time passes)', keys: ['Space'], pad: [3] },
  { group: 'Ride', id: 'zoomIn', name: 'Zoom in', keys: ['Equal', 'NumpadAdd'], pad: [] },
  { group: 'Ride', id: 'zoomOut', name: 'Zoom out', keys: ['Minus', 'NumpadSubtract'], pad: [] },
  { group: 'Company', id: 'company', name: 'Your company', keys: ['KeyP'], pad: [2] },
  { group: 'Company', id: 'fight', name: 'Fight (when a band is met)', keys: ['KeyF'], pad: [] },
  { group: 'Company', id: 'pullback', name: 'Pull back (when a band is met)', keys: ['KeyB'], pad: [] },
  { group: 'Menu', id: 'menu', name: 'Menu', keys: ['Escape'], pad: [9] },
];
