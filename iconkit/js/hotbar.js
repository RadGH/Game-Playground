// Icon Kit — the Ability pictures tab's pure parts (tools overhaul T5): grouping + search of the painted ability
// pictures and the hotbar preview's slots. No DOM (node tested: tests/hotbar.test.js).
export const HOTBAR_SLOTS = 10;
// backdrops: real in-game pictures (lessons rule 98) — Oathwild's region pictures, paths from js/review.js
export const BACKDROPS = [
  { id: 'vale', short: 'Vale', name: 'Oathwild · Brightwater Vale', file: '../../prototypes/oathwild/img/regions/vale.webp' },
  { id: 'glowroot', short: 'Caverns', name: 'Oathwild · Glowroot Caverns', file: '../../prototypes/oathwild/img/regions/glowroot.webp' },
  { id: 'catacombs', short: 'Catacombs', name: 'Oathwild · the Catacombs', file: '../../prototypes/oathwild/img/regions/catacombs.webp' },
  { id: 'ashfield', short: 'Ash fields', name: 'Oathwild · the Ash Fields', file: '../../prototypes/oathwild/img/regions/ashfield.webp' },
];

/** families in data order, each with its pictures that match the search (name, id, tags, family name) */
export function abilityGroups(data, { q = '', family = '' } = {}) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (const [id, f] of Object.entries(data.families)) {
    if (family && family !== id) continue;
    const icons = data.icons.filter(i => i.family === id && words.every(w => `${i.name} ${i.id} ${i.tags.join(' ')} ${f.name}`.toLowerCase().includes(w)));
    if (icons.length) out.push({ id, name: f.name, ring: f.ring, icons });
  }
  return out;
}

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** a kept bar (unknown ids emptied) or, with none, a bar of ten different pictures, round the families */
export function fillHotbar(bar, icons, seed = 7) {
  const ids = new Set(icons.map(i => i.id));
  if (Array.isArray(bar) && bar.length === HOTBAR_SLOTS) return bar.map(id => (id && ids.has(id) ? id : ''));
  const r = rng(seed), byFam = new Map();
  for (const i of icons) { if (!byFam.has(i.family)) byFam.set(i.family, []); byFam.get(i.family).push(i.id); }
  const fams = [...byFam.keys()].sort(() => r() - 0.5), out = [];
  for (let k = 0; out.length < HOTBAR_SLOTS && k < HOTBAR_SLOTS * 4; k++) {
    const list = byFam.get(fams[k % fams.length]); const id = list[Math.floor(r() * list.length)];
    if (!out.includes(id)) out.push(id);
  }
  while (out.length < HOTBAR_SLOTS) out.push('');
  return out;
}
