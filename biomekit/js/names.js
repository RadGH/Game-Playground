// Display words for a biome's "Came from" line (lessons rule 2: never a code name on screen). Pure, no three.js.
// biomes.json keeps its sources as developer notes ("Tree Kit temperate_deciduous; World Forge temperateForest; …");
// sourceLine() turns them into "Tree Kit: Broadleaf wood · World Forge: Temperate forest · …".
//   sourceLine(text, treeLabels)   treeLabels = { temperate_deciduous: 'Broadleaf wood (oak, beech)', … } (Tree Kit biomes)
const KITS = ['Tree Kit', 'World Forge', 'World Build', 'Oathwild', 'Star Forge'];

/** a code id → plain words: temperateForest / temperate_deciduous / ash-land → "temperate forest" */
export function plainWords(id) {
  return String(id).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
// a note in brackets that is for developers, not players ("renamed: …", "parked")
const devNote = n => /:|renamed|parked|for now/i.test(n);

function onePart(part, treeLabels) {
  let p = part.trim();
  if (!p) return '';
  if (/^new\b/i.test(p)) {   // "new (fantasy): a lost city's bones in the sand"
    const rest = p.replace(/^new\s*(\([^)]*\))?\s*:?\s*/i, '').replace(/\s*\([^)]*\)/g, '').replace(/,\s*on the ground for now/i, '').trim();
    return rest ? `New: ${rest}` : 'New to the Biome Kit';
  }
  const kit = KITS.find(k => p.startsWith(k + ' '));
  if (!kit) return cap(p.replace(/\s*\(([^)]*)\)/g, (m, n) => devNote(n) ? '' : ` (${n})`).trim());
  p = p.slice(kit.length + 1);
  // a display name in brackets wins: "hallowed (Hallowed Glade)" → "Hallowed Glade"
  const named = p.match(/^\S+\s+\(([A-Z][^)]*)\)\s*$/);
  if (named) return `${kit}: ${named[1]}`;
  const notes = [];
  p = p.replace(/\s*\(([^)]*)\)/g, (m, n) => { if (!devNote(n)) notes.push(n); return ''; }).trim();
  let words;
  if (kit === 'Tree Kit' && treeLabels?.[p]) words = treeLabels[p].replace(/\s*\(.*\)\s*$/, '');
  else if (/ worlds?\b/.test(p)) words = p.replace(/'s\b/, '');            // "ice worlds", "jungle worlds' damp lowlands"
  else words = p.split(/\s*\+\s*/).map(plainWords).join(' and ');
  return `${kit}: ${cap(words)}${notes.length ? ` (${notes.join(', ')})` : ''}`;
}

/** biomes.json `sources` → one line in player words, parts joined with " · " */
export function sourceLine(sources, treeLabels = {}) {
  return String(sources || '').split(';').map(p => onePart(p, treeLabels)).filter(Boolean).join(' · ');
}
