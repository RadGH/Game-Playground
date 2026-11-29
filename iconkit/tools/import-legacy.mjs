// Icon Kit — bring the OLD icon sets into the kit as glyphs (owner 2026-11-28: "keep the icons from the old icon kits
// and retro fit them with the new borders"). Every old picture is written WITHOUT its own backdrop as a glyph file, and
// listed in data/legacy.json, so the kit draws it on its own plate, inside its own frame, with its own glow:
//
//   spells  icons/ (Icon Library): 192 class spells, art = body minus the midnight disc   → glyph id  old:<id>
//   ui      icons/data/game/ui.js: button / menu pictures                                → glyph id  old-ui:<id>
//   items   icons/data/game/items-*.js: goods, materials, fish (viewBox 64)              → glyph id  item-old:<key>
//           (the kit sizes glyphs whose id starts with 'item-' as item pictures)
//
//   node iconkit/tools/import-legacy.mjs          rewrite layers/legacy/*.svg + data/legacy.json (safe to run again)
//
// The old modules stay where they are (Thousandvale and Rogueloot import them); this only copies their art.
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { icons } from '../../icons/js/catalog.js';
import { UI_ICONS, ITEM_ART } from '../../icons/js/game-icons.js';
import { disc } from '../../icons/js/draw.js';

const ROOT = new URL('../', import.meta.url);
const OUT = new URL('layers/legacy/', ROOT);
if (existsSync(OUT)) rmSync(OUT, { recursive: true });
mkdirSync(OUT, { recursive: true });

// the old spell art fills a 32 box edge to edge inside its disc; the kit's drawn glyphs are 100-box pictures whose
// art spans about the middle 80 (DRAWN_REF in js/iconkit.js was measured on those), so the old art is placed the same
const PAD = { spell: -0.02, ui: 0.02, item: 0.02 };
// the old art was gold line-work on a midnight disc; on the kit's lighter, warmer stone it melts in, so every lifted
// picture gets a dark outline (the alpha grown by ~1.2 px of 100) and a soft shadow below it
const EDGE = `<defs><filter id="lg" x="-15%" y="-15%" width="130%" height="130%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.3" result="w"/><feFlood flood-color="#120c06" flood-opacity="0.92"/><feComposite in2="w" operator="in" result="edge"/><feGaussianBlur in="w" stdDeviation="2.2" result="b"/><feOffset in="b" dy="1.6" result="bo"/><feFlood flood-color="#000" flood-opacity="0.55"/><feComposite in2="bo" operator="in" result="sh"/><feMerge><feMergeNode in="sh"/><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
const svgFile = (art, box, pad) => {
  const s = 100 * (1 - 2 * pad) / box, o = 100 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256">${EDGE}<g filter="url(#lg)"><g transform="translate(${o} ${o}) scale(${+s.toFixed(5)})">${art}</g></g></svg>\n`;
};

// an old spell's categories → the kit element whose glow it gets
const ELEMENT = [['fire', 'fire'], ['ice', 'frost'], ['lightning', 'lightning'], ['arcane', 'arcane'], ['holy', 'holy'], ['healing', 'holy'],
  ['nature', 'nature'], ['spores', 'nature'], ['beast', 'nature'], ['poison', 'poison'], ['shadow', 'shadow'], ['curse', 'shadow'], ['bone', 'shadow'], ['drain', 'shadow']];
const elementOf = cats => (ELEMENT.find(([c]) => cats.includes(c)) || [null, 'physical'])[1];

// the backdrop: the shared disc, or (the six first Starcaller icons, drawn by hand) the same circles written out
const BACKDROP = /^(\s*<circle cx="16" cy="16" r="15(\.5)?"[^>]*\/>)+/;
function liftOff(i) {
  if (i.body.startsWith(disc)) return i.body.slice(disc.length);
  const m = BACKDROP.exec(i.body);
  if (!m) throw new Error(`import-legacy: ${i.id} has no backdrop to lift the art off`);
  return i.body.slice(m[0].length);
}

const rows = [];
let spells = 0, ui = 0, items = 0;
for (const i of icons) {
  const file = `layers/legacy/spell-${i.id}.svg`;
  writeFileSync(new URL(file, ROOT), svgFile(liftOff(i), 32, PAD.spell));
  rows.push({ id: `old:${i.id}`, name: i.name, set: 'spells', file, placeholder: file, element: elementOf(i.categories), cls: i.classId, className: i.className, tintable: false, tags: i.categories, description: i.description });
  spells++;
}
for (const [id, u] of Object.entries(UI_ICONS)) {
  const file = `layers/legacy/ui-${id}.svg`;
  writeFileSync(new URL(file, ROOT), svgFile(u.art, 32, PAD.ui));
  rows.push({ id: `old-ui:${id}`, name: u.name || id, set: 'ui', file, placeholder: file, element: null, tintable: false, tags: [], description: u.description || '' });
  ui++;
}
for (const [key, a] of Object.entries(ITEM_ART)) {
  const file = `layers/legacy/item-${key}.svg`;
  writeFileSync(new URL(file, ROOT), svgFile(a.art, 64, PAD.item));
  rows.push({ id: `item-old:${key}`, name: a.name || key, set: 'items', file, placeholder: file, element: null, tintable: false, tags: [], description: a.description || '' });
  items++;
}
writeFileSync(new URL('data/legacy.json', ROOT), JSON.stringify({
  _doc: 'The old icon sets as Icon Kit glyphs (owner 2026-11-28: keep the old icons, give them the new borders). Written by tools/import-legacy.mjs from icons/ — never edit by hand. Use: kit.legacyIcon(oldId, { set, cls, frame, shape }) or a spec with glyph "old:<spell id>" / "old-ui:<id>" / "item-old:<key>". `cls` = the old icon\'s class (its plate tint); `element` = the glow its categories give.',
  counts: { spells, ui, items }, glyphs: rows,
}, null, 1) + '\n');
console.log(`import-legacy: ${spells} spell icons, ${ui} button icons, ${items} item pictures → iconkit/layers/legacy + data/legacy.json`);
