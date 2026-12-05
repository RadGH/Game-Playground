// Townsfolk dress by their job (Tabard's town & trades wardrobe, O6 2026-12-04): every job and resident role of the kit's
// data has outfits, and a whole roster on a House Kit town is dressed (same person, same clothes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planSettlement } from '../../housekit/js/settlement.js';
import { createTown, townFromSettlement, makeRoster } from '../../shared/schedule.js';
import DATA from '../../shared/schedule-data.js';
import { dressFor } from '../../avatar-3d/tabard/js/trades.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const W = J('../../avatar-3d/tabard/data/trades.json'), I = J('../../avatar-3d/tabard/data/items.json');
const STYLES = J('../../housekit/data/styles.json'), PRESETS = J('../../housekit/data/settlements.json');

test('every Schedule Kit job and resident role has outfits of its own', () => {
  for (const j of DATA.jobs) assert.ok(W.dress.jobs[j.id]?.length, `job ${j.id}`);
  for (const [r] of DATA.residents) assert.ok(W.dress.roles[r]?.length, `role ${r}`);
});

test('a market town roster is dressed by job, the same way every time', () => {
  const P = planSettlement('market-town', STYLES, PRESETS, { seed: 3 });
  const town = createTown(townFromSettlement(P));
  const roster = makeRoster(town, DATA, { seed: 3, count: 100 });
  const seen = new Map();
  for (const npc of roster) {
    const d = dressFor(npc, W, I, { sex: npc.seed % 2 ? 'male' : 'female' });
    assert.ok(d.outfit, `${npc.id} (${npc.label}) dressed`);
    assert.deepEqual(dressFor(npc, W, I, { sex: npc.seed % 2 ? 'male' : 'female' }), d);
    if (npc.job) seen.set(npc.job, d.outfit);
    for (const x of d.items) assert.ok(I.items[x], `${npc.id}: ${x}`);
  }
  if (seen.has('smith')) assert.equal(seen.get('smith'), 'trade_smith');
  if (seen.has('guard')) assert.equal(seen.get('guard'), 'trade_guard');
  const outfits = new Set(roster.map(n => dressFor(n, W, I).outfit));
  assert.ok(outfits.size >= 8, `${outfits.size} different outfits among ${roster.length} people`);
});
