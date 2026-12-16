// Sound Lab scenes (tools overhaul T5): a few seconds of a place, mixed from catalog ids at their levelled loudness —
// the way a game would layer them — to hear that nothing jumps out or drops away. Pure data + helpers (node tested).
//   SCENES = [{ id, label, about, length (s), beds: [ids that loop under it], hits: [[time s, id, pan?], …] }]
//   peaksOf(samples, n) → { min: Float32Array(n), max: Float32Array(n) } for a small waveform picture
export const SCENES = [
  {
    id: 'forest-walk', label: 'A walk in the woods', about: 'Birds and leaves under footsteps; a wolf far off; a sword drawn and swung.',
    length: 7, beds: ['ambience.forest'],
    hits: [[0.3, 'travel.step', -0.2], [0.8, 'travel.step', 0.2], [1.3, 'travel.step', -0.2], [1.8, 'travel.step', 0.2], [2.3, 'wolf.howl', 0.7],
      [3.6, 'travel.step', -0.2], [4.1, 'melee.swing', 0], [4.35, 'melee.hit', 0.1], [4.9, 'melee.crit', 0.1], [5.6, 'death.beast', 0.2], [6.3, 'loot.uncommon', 0]],
  },
  {
    id: 'cave-fight', label: 'A fight in a cave', about: 'A fire spell cast, flying and landing; the burn it leaves; a heal; the loot.',
    length: 7, beds: ['ambience.cave'],
    hits: [[0.3, 'cast.start', 0], [1.0, 'spell.fire.launch', -0.1], [1.25, 'spell.fire.travel', 0.2], [1.8, 'spell.fire.impact', 0.4], [2.1, 'status.burn.apply', 0.4],
      [2.9, 'status.burn.tick', 0.4], [3.2, 'arrow.shot', -0.3], [3.55, 'arrow.hit.armor', 0.3], [4.2, 'heal', 0], [5.0, 'death.humanoid', 0.4], [5.8, 'loot.rare', 0], [6.3, 'coin', 0]],
  },
  {
    id: 'town-rain', label: 'A town in the rain', about: 'Rain over the market; a bell, a door, a hen, soft steps and a menu click.',
    length: 7, beds: ['ambience.town', 'ambience.rain.light'],
    hits: [[0.5, 'bell.toll', -0.5], [1.6, 'travel.step.soft', 0], [2.0, 'travel.step.soft', 0], [2.4, 'door.grind', 0.3], [3.3, 'animal.hen.cluck', -0.6],
      [4.2, 'rain.tick.metal', 0.5], [4.9, 'ui.open', 0], [5.3, 'ui.click', 0], [5.8, 'equip', 0], [6.2, 'ui.close', 0]],
  },
];

/** min / max of each of n slices of a clip: a waveform at any width */
export function peaksOf(samples, n = 120) {
  const min = new Float32Array(n), max = new Float32Array(n);
  const len = samples?.length || 0;
  if (!len) return { min, max };
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * len / n), b = Math.max(a + 1, Math.floor((i + 1) * len / n));
    let lo = 1, hi = -1;
    for (let j = a; j < b && j < len; j++) { const v = samples[j]; if (v < lo) lo = v; if (v > hi) hi = v; }
    min[i] = Math.max(-1, Math.min(0, lo)); max[i] = Math.min(1, Math.max(0, hi));
  }
  return { min, max };
}

/** what a source tag says on screen (never the code word) */
export const SOURCE_WORDS = { library: 'Recording', synth: 'Synth', retro: 'Retro', procedural: 'Synth', zzfx: 'Retro' };
export const sourceWord = s => SOURCE_WORDS[s] || (s ? s[0].toUpperCase() + s.slice(1) : 'Synth');
