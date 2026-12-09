// Deepmark — the one key table (lessons rule 34: every key has one owner; uikit/js/bindings.js loads, saves, rebinds).
// Pad buttons: 0 A · 1 B · 2 X · 3 Y · 4 LB · 5 RB · 6 LT · 7 RT · 8 Back · 9 Start · 10 left stick click (the place's map) · 12-15 d-pad (up draught, down bag, left skills, right character).
// The mouse: left = walk / attack what is under it (held: keep going), right = the chosen skill at the cursor.
export const PLAY_KEYS = [
  { group: 'Move', id: 'north', name: 'Up the screen', keys: ['KeyW', 'ArrowUp'], pad: [] },
  { group: 'Move', id: 'south', name: 'Down the screen', keys: ['KeyS', 'ArrowDown'], pad: [] },
  { group: 'Move', id: 'west', name: 'Left', keys: ['KeyA', 'ArrowLeft'], pad: [] },
  { group: 'Move', id: 'east', name: 'Right', keys: ['KeyD', 'ArrowRight'], pad: [] },
  { group: 'Move', id: 'dodge', name: 'Roll', keys: ['ShiftLeft', 'ShiftRight'], pad: [1] },
  { group: 'Move', id: 'stand', name: 'Hold still (attack in place)', keys: ['ControlLeft'], pad: [] },
  { group: 'Fight', id: 'attack', name: 'Attack at the cursor', keys: ['Space'], pad: [7] },
  { group: 'Fight', id: 's1', name: 'Skill 1', keys: ['Digit1'], pad: [2] },
  { group: 'Fight', id: 's2', name: 'Skill 2', keys: ['Digit2'], pad: [3] },
  { group: 'Fight', id: 's3', name: 'Skill 3', keys: ['Digit3'], pad: [5] },
  { group: 'Fight', id: 's4', name: 'Skill 4', keys: ['Digit4'], pad: [4] },
  { group: 'Fight', id: 's5', name: 'Skill 5', keys: ['Digit5'], pad: [6] },
  { group: 'Fight', id: 's6', name: 'Skill 6', keys: ['Digit6'], pad: [] },
  { group: 'Fight', id: 'potion', name: 'Healing draught', keys: ['KeyQ'], pad: [12] },
  { group: 'Loot', id: 'pickup', name: 'Pick up / talk / use', keys: ['KeyE'], pad: [0] },
  { group: 'Loot', id: 'labels', name: 'Show every item name (hold)', keys: ['AltLeft'], pad: [] },
  { group: 'Windows', id: 'bag', name: 'Bag and gear', keys: ['KeyI', 'KeyB'], pad: [13] },
  { group: 'Windows', id: 'sheet', name: 'Character', keys: ['KeyC'], pad: [15] },
  { group: 'Windows', id: 'skills', name: 'Skills', keys: ['KeyK', 'KeyT'], pad: [14] },
  { group: 'Windows', id: 'map', name: 'World map', keys: ['KeyM'], pad: [] },
  { group: 'Windows', id: 'automap', name: 'Map of this place (large / small)', keys: ['Tab'], pad: [10] },
  { group: 'Windows', id: 'quests', name: 'Quests', keys: ['KeyJ', 'KeyL'], pad: [] },
  { group: 'Windows', id: 'town', name: 'Return to Millbridge (from a dungeon or the wilds)', keys: ['KeyR'], pad: [8] },
  { group: 'Windows', id: 'menu', name: 'Menu', keys: ['Escape'], pad: [9] },
];
export const SKILL_KEYS = ['s1', 's2', 's3', 's4', 's5', 's6'];
