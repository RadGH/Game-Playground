// Tabard fal rebuild (2026-12-03, WORKFLOW §2g): point the fal catalog's held items at their rebuilt Tabard models.
//   node avatar-3d/tabard/tools/held-switch.mjs [id …]      (default: every held_<id> prop whose model is baked)
// Per item: avatar-3d/fal/data/gear.json items.<id>.rebuilt = ../tabard/models/props/held_<id>.glb, then the fal catalog
// is regenerated (avatar-3d/fal/tools/build-catalog.mjs): its row keeps the id and grip, `file` is the new model, the
// fal model stays on disk as `falFile` (reference), gripShift 0 (the rebuilt handle is where the fist is). In
// data/items.json the item's shrinkAbove goes (the rebuild is already the right size). Same ids everywhere, so games and
// foes pick the new model up. Safe to run more than once.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const T = join(dirname(fileURLToPath(import.meta.url)), '..'), FAL = join(T, '..', 'fal');
const GEARF = join(FAL, 'data', 'gear.json'), ITEMSF = join(T, 'data', 'items.json');
const props = JSON.parse(readFileSync(join(T, 'data', 'props.json'), 'utf8')).props;
const gear = JSON.parse(readFileSync(GEARF, 'utf8')), items = JSON.parse(readFileSync(ITEMSF, 'utf8'));
const want = process.argv.slice(2);
const done = [], missing = [];
for (const [id, g] of Object.entries(gear.items)) {
  if (g.kind !== 'held') continue;
  const pid = 'held_' + id; if (!props[pid] || (want.length && !want.includes(id))) continue;
  if (!existsSync(join(T, 'models', 'props', pid + '.glb'))) { missing.push(id); continue; }
  g.rebuilt = `../tabard/models/props/${pid}.glb`;
  for (const [iid, x] of Object.entries(items.items)) if ((x.fal === id || iid === 'fal:' + id) && x.shrinkAbove) { delete x.shrinkAbove; delete x._shrinkDoc; }
  done.push(id);
}
writeFileSync(GEARF, JSON.stringify(gear, null, 1) + '\n');
writeFileSync(ITEMSF, JSON.stringify(items, null, 1) + '\n');
execFileSync(process.execPath, [join(FAL, 'tools', 'build-catalog.mjs')], { stdio: 'inherit' });
console.log(`switched ${done.length}: ${done.join(' ')}${missing.length ? `\nnot baked yet: ${missing.join(' ')}` : ''}`);
