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

test('a 100-person town is varied: no outfit, hat or outfit + colour takes too big a share (P3e)', () => {
  for (const preset of ['market-town', 'farming-village', 'farmstead', 'frontier-outpost']) for (const seed of [1, 2, 3]) {
    const town = createTown(townFromSettlement(planSettlement(preset, STYLES, PRESETS, { seed })));
    const roster = makeRoster(town, DATA, { seed, count: 100 });
    const outfit = {}, hat = {}, pair = {}, bump = (m, k) => (m[k] = (m[k] || 0) + 1);
    for (const npc of roster) {
      const d = dressFor(npc, W, I, { sex: npc.seed % 2 ? 'male' : 'female' });
      bump(outfit, d.outfit); bump(pair, d.outfit + ' ' + d.colour);
      const h = d.items.find(x => I.items[x]?.slot === 'head'); if (h) bump(hat, h);
    }
    const n = roster.length, top = m => Object.entries(m).sort((a, b) => b[1] - a[1])[0];
    const [o, on] = top(outfit), [h, hn] = top(hat), [p, pn] = top(pair);
    assert.ok(on / n <= 0.15, `${preset} #${seed}: ${o} on ${on} of ${n}`);
    assert.ok(hn / n <= 0.15, `${preset} #${seed}: ${h} on ${hn} of ${n}`);
    assert.ok(pn / n <= 0.08, `${preset} #${seed}: ${p} on ${pn} of ${n}`);
    assert.ok((hat.hat_town_coif || 0) / n <= 0.1, `${preset} #${seed}: linen coif on ${hat.hat_town_coif} of ${n}`);
    assert.ok(Object.keys(outfit).length >= 12, `${preset} #${seed}: only ${Object.keys(outfit).length} outfits`);
  }
});
