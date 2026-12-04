// Icon Kit — build the ability icon library: layers/abilities/<id>.svg + data/abilities.json (round 4, 2026-12-04).
//   node iconkit/tools/make-abilities.mjs
// The pictures are drawn in code (tools/abilities/library.js, motifs.js, draw.js) in the small-size style of
// docs/icon-style.md: one bold silhouette, thick dark outline, three flat bands per colour. Safe to run again.
import { writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { LIBRARY, FAMILIES } from './abilities/library.js';
import { svgFor } from './abilities/draw.js';

const ROOT = new URL('../', import.meta.url);
const OUT = new URL('layers/abilities/', ROOT);
mkdirSync(OUT, { recursive: true });
const ids = new Set();
for (const ic of LIBRARY) {
  if (ids.has(ic.id)) throw new Error(`duplicate library id ${ic.id}`);
  if (!FAMILIES[ic.family]) throw new Error(`${ic.id}: unknown family ${ic.family}`);
  ids.add(ic.id);
  writeFileSync(new URL(`${ic.id}.svg`, OUT), svgFor(ic.parts, { title: ic.name }));
}
// drop pictures of icons no longer in the library
for (const f of readdirSync(OUT)) if (f.endsWith('.svg') && !ids.has(f.slice(0, -4))) unlinkSync(new URL(f, OUT));

const maps = {};
for (const f of readdirSync(new URL('data/ability-maps/', ROOT))) if (f.endsWith('.json')) maps[f.slice(0, -5)] = `data/ability-maps/${f}`;
const data = {
  _doc: 'Icon Kit ability library (round 4, 2026-12-04): one icon per ability CONCEPT, named generically (fire bolt, frost nova, bone spear) so any game can use it. Drawn in code by tools/make-abilities.mjs in the small-size style of docs/icon-style.md (one bold silhouette, thick dark outline, flat 3-band colour). A game maps its own ability ids onto these in data/ability-maps/<game>.json and asks kit.iconFor(row, cls, { game }). Families give the colour family (and a background for games that do not use the kit plate). Generated: do not edit by hand.',
  families: FAMILIES,
  maps,
  icons: LIBRARY.map(ic => ({ id: ic.id, name: ic.name, family: ic.family, tags: ic.tags, file: `layers/abilities/${ic.id}.svg` })),
};
writeFileSync(new URL('data/abilities.json', ROOT), JSON.stringify(data, null, 1) + '\n');
console.log(`${LIBRARY.length} ability icons -> layers/abilities/, data/abilities.json (maps: ${Object.keys(maps).join(', ')})`);
if (!existsSync(new URL('docs/icon-style.md', ROOT))) console.log('note: docs/icon-style.md is missing');
