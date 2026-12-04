// Bake an Oathwild Dungeon Kit dungeon (K1, 2026-12-04): data/dungeons/<id>.json names the kit theme, the seed and the
// game's level band; this builds the kit plan once, checks it (dungeonkit validateDungeon: route, boss reachable,
// anchors, the level curve…) and writes the compact plan the server and the page load.
//   node prototypes/oathwild/tools/bake-dungeon.mjs glowroot [--seed N]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDungeon, compactPlan } from '../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../dungeonkit/js/validate.js';

const OW = join(dirname(fileURLToPath(import.meta.url)), '..'), KIT = join(OW, '..', '..', 'dungeonkit');
/** The kit brief with the game's levels laid over it (pure; the tests use it too). */
export function briefFor(spec, brief) {
  const b = structuredClone(brief);
  b.id = spec.id; b.name = spec.name;
  (spec.levels || []).forEach((lv, i) => { if (b.levels[i]) b.levels[i].monsterLevel = lv; });
  for (const L of b.levels) for (const r of L.rooms || []) if (r.boss && spec.bossLevel) r.boss.level = spec.bossLevel;
  return b;
}
export function bake(id, seedOverride = null) {
  const spec = JSON.parse(readFileSync(join(OW, 'data', 'dungeons', id + '.json'), 'utf8'));
  const brief = briefFor(spec, JSON.parse(readFileSync(join(KIT, 'data', 'themes', spec.kit + '.json'), 'utf8')));
  const purposes = JSON.parse(readFileSync(join(KIT, 'data', 'purposes.json'), 'utf8'));
  const plan = buildDungeon(brief, purposes, seedOverride ?? spec.seed);
  const v = validateDungeon(plan);
  return { spec, plan, v };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const id = process.argv[2] || 'glowroot';
  const si = process.argv.indexOf('--seed');
  const { spec, plan, v } = bake(id, si > 0 ? +process.argv[si + 1] : null);
  for (const c of v.checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}: ${c.detail}${c.problems.length ? ' — ' + c.problems.slice(0, 4).join('; ') : ''}`);
  if (!v.ok) process.exit(1);
  const json = compactPlan(plan);
  writeFileSync(join(OW, spec.plan), JSON.stringify(json));
  const n = plan.encounters.reduce((a, e) => a + e.members.length, 0);
  console.log(`${spec.plan}: ${plan.grid.cols}x${plan.grid.rows} tiles, ${plan.grid.rooms.length} rooms, ${plan.encounters.length} packs (${n} monsters), ${plan.loot.length} loot, ${plan.hazards.length} hazards, ${JSON.stringify(JSON.stringify(json).length / 1024 | 0)} KB`);
}
