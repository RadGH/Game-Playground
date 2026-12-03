// Emotes (2026-12-03, Tabard animation round in the games): what a hero can do from the ☰ menu's Emotes window (or G).
// Pure data, read by the server (which emotes it relays) and the client (the picker and the clip each plays). The clip
// is a Tabard extra clip (avatar-3d/tabard/js/anims-catalog.js EXTRA). `hold`: it keeps going until the hero moves
// (sitting, kneeling, a dance); otherwise it plays once.
export const EMOTES = [
  { id: 'wave', label: 'Wave', clip: 'wave' },
  { id: 'bow', label: 'Bow', clip: 'bowGreet' },
  { id: 'cheer', label: 'Cheer', clip: 'cheer' },
  { id: 'clap', label: 'Clap', clip: 'clap' },
  { id: 'laugh', label: 'Laugh', clip: 'laugh' },
  { id: 'point', label: 'Point', clip: 'point' },
  { id: 'nod', label: 'Nod', clip: 'nod' },
  { id: 'no', label: 'Shake head', clip: 'headShake' },
  { id: 'shrug', label: 'Shrug', clip: 'shrug' },
  { id: 'salute', label: 'Salute', clip: 'salute' },
  { id: 'kneel', label: 'Kneel', clip: 'kneel', hold: true },
  { id: 'sit', label: 'Sit down', clip: 'sitGround', hold: true },
  { id: 'pray', label: 'Pray', clip: 'pray', hold: true },
  { id: 'dance', label: 'Dance', clip: 'dance2', hold: true },
  { id: 'sleep', label: 'Lie down', clip: 'sleep', hold: true },
];
export const EMOTE = Object.fromEntries(EMOTES.map(e => [e.id, e]));
