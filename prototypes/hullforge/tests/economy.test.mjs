// Economy and stations: trading, research, insurance, the Workshop, saved blueprints, and the save round trip of
// every new field. Knob tests move a number to an odd value and check the game changes (lessons rule 32).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { put } from '../js/sim/grid.js';
import { newGame, designGrid, liveGrid, migrate, cargoUsed, repairCost, shopStock, economyDefaults } from '../js/sim/state.js';
import { computeStats } from '../js/sim/stats.js';
import { createBody } from '../js/sim/body.js';
import { generateGalaxy } from '../js/sim/galaxy.js';
import { makeItem, partStats, rollBonus, bonusText, turretDps } from '../js/sim/items.js';
import { rng } from '../js/core/math.js';
import * as E from '../js/sim/economy.js';
import * as R from '../js/sim/research.js';
import * as I from '../js/sim/insurance.js';
import * as C from '../js/sim/craft.js';
import * as B from '../js/sim/blueprints.js';

const gal = generateGalaxy(4242);
const game = () => { const G = newGame({ seed: 4242 }); G.playTime = 0; return G; };

// ------------------------------------------------------------------ trading
test('trade: buying raises the price, selling lowers it, and stock recovers over time', () => {
  const G = game(); const sys = gal.systems[2];
  let mk = E.market(G, sys, 0); const id = E.marketInfo(sys).makes[0];   // plenty in stock where it is made
  const p0 = E.prices(mk, id).buy;
  G.credits = 1e6;
  const { n } = E.buyGoods(G, mk, id, 25, 1000);
  assert.equal(n, 25); assert.equal(G.goods[id], 25);
  const p1 = E.prices(mk, id).buy;
  assert.ok(p1 > p0, `price climbs after buying (${p0} → ${p1})`);
  // play time passes: stock drifts back, price comes down again
  mk = E.market(G, sys, 3 * E.RECOVER_TIME);
  const p2 = E.prices(mk, id).buy;
  assert.ok(p2 < p1 && Math.abs(p2 - p0) <= Math.max(2, p0 * 0.06), `recovers toward ${p0}: ${p2}`);
  const s0 = E.prices(mk, id).sell; E.sellGoods(G, mk, id, 25); assert.ok(E.prices(mk, id).sell < s0, 'selling lowers the sell price');
  assert.equal(G.goods[id] || 0, 0);
});

test('trade: a round trip at one station always loses money; research edge narrows it', () => {
  const G = game(); G.credits = 1e6; const sys = gal.systems[3]; const mk = E.market(G, sys, 0);
  for (const id of E.GOOD_IDS) {
    const before = G.credits; E.buyGoods(G, mk, id, 5, 100); E.sellGoods(G, mk, id, 5);
    assert.ok(G.credits < before, `${id} round trip loses`);
  }
  const plain = E.prices(mk, 'tea'), edged = E.prices(mk, 'tea', 0.07);
  assert.ok(edged.buy < plain.buy && edged.sell > plain.sell, 'odd edge 7% moves both sides');
});

test('trade: makes = cheap, needs = dear; events push prices up or down', () => {
  const sys = gal.systems[5]; const info = E.marketInfo(sys);
  const make = info.makes[0], need = info.needs[0];
  assert.ok(info.base[make] < E.GOODS[make].base, 'made here is cheaper than the base');
  assert.ok(info.base[need] > E.GOODS[need].base, 'needed here is dearer');
  // find a window with a shortage event and check its goods are dearer than in a quiet window
  let ev = null, quiet = null;
  for (let w = 0; w < 200 && (!ev || quiet == null); w++) { const e = E.eventAt(sys, w * E.EVENT_SPAN + 1); if (e?.up && !ev) ev = { e, t: w * E.EVENT_SPAN + 1 }; if (!e && quiet == null) quiet = w * E.EVENT_SPAN + 1; }
  assert.ok(ev && quiet != null, 'events come and go');
  const G = game(); const g = ev.e.up[0];
  const hot = E.prices(E.market(G, sys, ev.t), g).sell;
  const G2 = game(); const calm = E.prices(E.market(G2, sys, quiet), g).sell;
  assert.ok(hot > calm * 1.3, `${ev.e.name} lifts ${g}: ${calm} → ${hot}`);
});

test('trade: goods share the hold with ore; profit per unit uses the best price seen elsewhere', () => {
  const G = game(); G.cargo = { iron: 10 }; G.goods = { water: 7 };
  assert.equal(cargoUsed(G), 17);
  const here = gal.systems[1], there = gal.systems[4];
  const a = E.market(G, here, 0), b = E.market(G, there, 0);
  E.remember(G, b); E.remember(G, a);
  for (const id of E.GOOD_IDS) {
    const pr = E.profitPerUnit(G, a, id);
    assert.equal(pr.profit, G.priceSeen[there.id].p[id][1] - E.prices(a, id).buy);
    assert.equal(pr.where.sysId, there.id);
  }
  // you can't buy more than fits
  G.credits = 1e6; const room = 5; const got = E.buyGoods(G, a, 'rations', 50, room);
  assert.equal(got.n, 5);
  assert.equal(E.maxBuy(G, a, 'rations', 0), 0);
});

// ------------------------------------------------------------------ research
test('research: every ship bonus changes the computed stats (odd-value knobs)', () => {
  const G = game();
  // the starter has no shield: add one (stats only — it need not be joined) so every number has something to scale
  const ship = () => { const g = designGrid(G); put(g, { x: 40, y: 40, z: 40, t: 'shield', item: makeItem('shield') }); return g; };
  const st0 = computeStats(ship());
  assert.ok(st0.shield > 0 && st0.regen > 0);
  // move each knob to an odd value through a temporary node and ask the real stat code
  const knobs = { thrust: 0.37, turn: 0.21, shield: 0.43, regen: 0.29, power: 0.17, cargo: 0.33, turretTurn: 0.41 };
  for (const [k, v] of Object.entries(knobs)) {
    const node = { id: 'knob_' + k, branch: 'drive', tier: 1, name: 'Knob', bonus: { [k]: v } };
    R.NODES.push(node); R.NODE_BY_ID[node.id] = node;
    G.research.done = [node.id];
    const st = computeStats(ship());
    if (k === 'thrust') assert.ok(Math.abs(st.thrust[4] / st0.thrust[4] - 1.37) < 1e-9);
    if (k === 'turn') assert.ok(Math.abs(st.turn / st0.turn - 1.21) < 1e-9);
    if (k === 'shield') assert.ok(Math.abs(st.shield / st0.shield - 1.43) < 1e-9);
    if (k === 'regen') assert.ok(Math.abs(st.regen / st0.regen - 1.29) < 1e-9);
    if (k === 'power') assert.ok(Math.abs(st.powerMade / st0.powerMade - 1.17) < 1e-9);
    if (k === 'cargo') assert.equal(st.cargo, Math.round(st0.cargo * 1.33));
    if (k === 'turretTurn') {
      const body = createBody(liveGrid(G), { kind: 'ship', team: 'player' });
      const plain = createBody(liveGrid({ ...G, research: { done: [] } }), { kind: 'ship', team: 'player' });
      assert.ok(Math.abs(body.turrets[0].s.turn / plain.turrets[0].s.turn - 1.41) < 1e-9, 'turret turn rate read by body.js');
    }
    R.NODES.pop(); delete R.NODE_BY_ID[node.id];
  }
  // the bonus survives a recompute after damage (it rides on the grid)
  G.research.done = ['thrust1'];
  const body = createBody(liveGrid(G), { kind: 'ship', team: 'player' });
  assert.ok(Math.abs(body.stats.thrust[4] / st0.thrust[4] - 1.08) < 1e-9);
});

test('research: repair discount, Outfitter Mk, costs paid, prerequisites', () => {
  const G = game(); G.hp = { [Object.keys(Object.fromEntries(designGrid(G).cells))[2]]: 0 };
  const c0 = repairCost(G);
  G.research.done = ['repair1']; const c1 = repairCost(G);
  assert.ok(Math.abs(c1 - c0 * 0.85) <= 1, `15% off: ${c0} → ${c1}`);
  // shop tier: odd knob — two extra Mk at a danger-1 station
  const sys = gal.systems[0];
  const base = Math.max(...shopStock(sys, 1).filter(s => s.kind !== 'bridge').map(s => s.tier));
  const up = Math.max(...shopStock(sys, 1, 2).filter(s => s.kind !== 'bridge').map(s => s.tier));
  assert.ok(up >= base + 1 && up <= 4, `Outfitter tier rises (${base} → ${up})`);
  // cost and prerequisites
  const H = game(); H.credits = 10000; H.cargo = { iron: 40, copper: 40 };
  assert.match(R.nodeBlock(H, R.NODE_BY_ID.turn1), /Needs Cleaner burn/);
  assert.equal(R.doResearch(H, 'thrust1'), true);
  assert.equal(H.credits, 10000 - R.TIER_COST[0].cr); assert.equal(H.cargo.iron, 40 - R.TIER_COST[0].ore.iron);
  assert.equal(R.doResearch(H, 'thrust1'), false, 'not twice');
  assert.equal(R.nodeBlock(H, R.NODE_BY_ID.turn1), '');
  H.credits = 5; assert.match(R.nodeBlock(H, R.NODE_BY_ID.turn1), /Short of/);
  assert.equal(R.researchUnlocked(H, 'blocks2x2'), false);
  H.research.done.push('big1'); assert.equal(R.researchUnlocked(H, 'blocks2x2'), true);
  // every node has words for every bonus it gives
  for (const n of R.NODES) assert.ok(R.nodeLines(n).length >= 1, n.id);
});

// ------------------------------------------------------------------ insurance
test('insurance: the death bill is cut by the plan, cargo kept on full cover, the policy is used up', () => {
  const G = game(); G.credits = 100000; G.cargo = { iron: 9 }; G.goods = { tea: 3 };
  const none = I.deathBill(G);
  assert.equal(none.bill, none.before); assert.ok(none.before > 0);
  assert.ok(I.buyPlan(G, 'basic'));
  assert.equal(I.deathBill(G).bill, Math.round(none.before * 0.5));
  // upgrade costs the difference
  const up = I.premium(G, 'full'); assert.ok(up < I.premium({ ...G, insurance: null }, 'full'));
  assert.ok(I.buyPlan(G, 'full'));
  const d = I.deathBill(G); assert.equal(d.bill, Math.round(none.before * 0.1)); assert.equal(d.keepCargo, true);
  const credits = G.credits; I.settleDeath(G);
  assert.equal(G.credits, credits - d.bill); assert.deepEqual(G.cargo, { iron: 9 }); assert.deepEqual(G.goods, { tea: 3 });
  assert.equal(G.insurance, null, 'one claim per policy');
  // uninsured: cargo lost, bill in full (only what you have)
  G.credits = 10; const d2 = I.settleDeath(G);
  assert.equal(d2.pay, 10); assert.equal(G.credits, 0); assert.deepEqual(G.cargo, {}); assert.deepEqual(G.goods, {});
  // odd knob: the plan's cut is what the bill reads
  const keep = I.PLANS.basic.cut; I.PLANS.basic.cut = 0.27; G.insurance = { plan: 'basic', paid: 1 };
  assert.equal(I.deathBill(G).bill, Math.round(I.deathBill(G).before * 0.73)); I.PLANS.basic.cut = keep;
});

// ------------------------------------------------------------------ workshop
test('craft: recipes cost ore of the Mk band; better ore raises rarity odds', () => {
  const G = game();
  const rec = C.recipe('autocannon', 1); assert.ok(rec.ore.iron > 0 && rec.ore.copper > 0 && rec.cr > 0);
  assert.ok(C.recipe('autocannon', 4).ore.sunstone > 0);
  const p0 = C.craftOdds(G, 2, 0), p3 = C.craftOdds(G, 2, 3);
  const rareUp = o => o.filter(x => x.i >= 2).reduce((a, x) => a + x.p, 0);
  assert.ok(rareUp(p3) > rareUp(p0) * 2, `boost lifts rare+ odds ${rareUp(p0).toFixed(3)} → ${rareUp(p3).toFixed(3)}`);
  assert.ok(Math.abs(p0.reduce((a, x) => a + x.p, 0) - 1) < 1e-9);
  // research luck shifts odds too
  G.research.done = ['craft1']; assert.ok(rareUp(C.craftOdds(G, 2, 0)) > rareUp(p0));
  // a real craft: pays, adds a part with a bonus; many crafts at boost 3 average a higher rarity than at boost 0
  const mean = boost => { const H = game(); H.credits = 1e9; H.cargo = { iron: 1e6, copper: 1e6, cobalt: 1e6 }; const r = rng(7); let s = 0; for (let i = 0; i < 400; i++) s += C.craft(H, r, 'gatling', 1, boost).item.rarity; return s / 400; };
  assert.ok(mean(3) > mean(0) + 0.5);
  const H = game(); H.credits = 1e6; H.cargo = { iron: 500, copper: 500 }; const n0 = H.items.length;
  const out = C.craft(H, rng(3), 'thruster', 1, 0);
  assert.ok(out.ok); assert.equal(H.items.length, n0 + 1); assert.ok(out.item.bonus);
  assert.equal(H.cargo.iron, 500 - C.recipe('thruster', 1).ore.iron);
  const poor = game(); poor.cargo = {}; assert.equal(C.craft(poor, rng(1), 'thruster', 1).ok, false);
});

test('craft: a bonus is applied in partStats and shown on the card text; re-roll changes it; upgrade only goes up', () => {
  const it = makeItem('autocannon', 2, 1); const base = partStats(it).dmg;
  it.bonus = { stat: 'dmg', amount: 0.137 };
  assert.ok(Math.abs(partStats(it).dmg / base - 1.137) < 1e-9);
  assert.match(bonusText(it), /\+13\.7% damage/);
  it.bonus = { stat: 'hp', amount: 0.21 }; assert.ok(Math.abs(partStats(it).hpMul / partStats(makeItem('autocannon', 2, 1)).hpMul - 1.21) < 1e-9);
  const sh = makeItem('shield', 1, 0); const pw = partStats(sh).power; sh.bonus = { stat: 'powerLess', amount: 0.25 }; assert.ok(Math.abs(partStats(sh).power - pw / 1.25) < 1e-9);
  // bigger rarity → bigger bonus on average
  const avg = rar => { const r = rng(11); let s = 0; for (let i = 0; i < 300; i++) s += rollBonus(r, { kind: 'laser', rarity: rar }).amount; return s / 300; };
  assert.ok(avg(4) > avg(0) * 1.8);
  const G = game(); G.credits = 1e6; G.cargo = { cobalt: 500, iridium: 500, copper: 500 };
  const part = makeItem('railgun', 2, 0); part.bonus = { stat: 'range', amount: 0.05 }; G.items.push(part);
  const res = C.rerollBonus(G, rng(5), part); assert.ok(res.ok); assert.ok(part.bonus && (part.bonus.stat !== 'range' || part.bonus.amount !== 0.05));
  for (let i = 0; i < 30; i++) { const was = part.rarity; const u = C.upgradeRarity(G, rng(100 + i), part); if (!u.ok) break; assert.ok(part.rarity >= was); if (u.upgraded) assert.equal(part.rarity, u.rolled); }
  assert.ok(C.upgradeChance(G, makeItem('railgun', 2, 0)) > C.upgradeChance(G, makeItem('railgun', 2, 3)));
  // the reel's landing row always holds the real result
  const s = C.reelStrip(C.oddsFor(0.5), 4, rng(9)); assert.equal(s.strip[s.land], 4);
});

// ------------------------------------------------------------------ blueprints
test('blueprints: save → load rebuilds from owned parts, lists missing ones, charges structure', () => {
  const G = game(); const grid = designGrid(G);
  B.saveBlueprint(G, grid, 'Mine');
  assert.equal(G.blueprints[0].name, 'Mine'); assert.equal(G.blueprints[0].rows.length, grid.cells.size);
  // same parts → same ship, net cost 0
  const plan = B.planBlueprint(G.blueprints[0], G.items, grid);
  assert.equal(plan.placed, grid.cells.size); assert.equal(plan.missing.length, 0); assert.equal(plan.net, 0);
  // lose a turret: it is listed as missing and left out
  const fittedTurret = [...grid.cells.values()].find(b => b.item && partStats(b.item).dmg);
  const fewer = G.items.filter(i => i !== fittedTurret.item);
  const p2 = B.planBlueprint(G.blueprints[0], fewer, grid);
  assert.equal(p2.missing.reduce((a, m) => a + m.n, 0), 1); assert.ok(p2.placed < grid.cells.size);
  // from an empty yard the whole hull is charged
  const empty = { cells: new Map() }; const p3 = B.planBlueprint(G.blueprints[0], G.items, empty);
  assert.equal(p3.refund, 0); assert.ok(p3.net > 0 && p3.net === p3.cost);
  // overwrite by name, delete
  B.saveBlueprint(G, grid, 'mine'); assert.equal(G.blueprints.length, 1);
  B.deleteBlueprint(G, 'mine'); assert.equal(G.blueprints.length, 0);
});

// ------------------------------------------------------------------ saves
test('save → load keeps every new field; old saves get the defaults', () => {
  const G = game(); G.credits = 1e6; G.cargo = { iron: 50, copper: 50, cobalt: 50 };
  const mk = E.market(G, gal.systems[1], 10); E.buyGoods(G, mk, 'fuel', 4, 50); E.remember(G, mk);
  R.doResearch(G, 'cargo1'); I.buyPlan(G, 'basic'); B.saveBlueprint(G, designGrid(G), 'Keep');
  const crafted = C.craft(G, rng(2), 'laser', 1, 1).item;
  const back = migrate(JSON.parse(JSON.stringify(G)));
  for (const k of Object.keys(economyDefaults())) assert.deepEqual(back[k], G[k], k);
  assert.deepEqual(back.items.find(i => i.uid === crafted.uid).bonus, crafted.bonus);
  assert.equal(computeStats(designGrid(back)).cargo, computeStats(designGrid(G)).cargo);
  // a save from before the economy
  const old = JSON.parse(JSON.stringify(G)); for (const k of Object.keys(economyDefaults())) delete old[k];
  const m = migrate(old);
  for (const [k, v] of Object.entries(economyDefaults())) assert.deepEqual(m[k], v, k);
  assert.equal(cargoUsed(m), Object.values(m.cargo).reduce((a, b) => a + b, 0), 'no goods in an old save');
  assert.equal(cargoUsed(back), cargoUsed(G), 'goods still count after a reload');
  void turretDps;
});

test('outpost research points pay part of a research node, and are spent', async () => {
  const R = await import('../js/sim/research.js');
  const { newGame } = await import('../js/sim/state.js');
  const G = newGame({ starter: 'wasp' }); G.credits = 10000; G.cargo.iron = 50; G.researchPoints = 8;
  const n = R.NODES.find(x => x.tier === 1);
  const c = R.nodeCost(n, G); assert.equal(c.rp, 8); assert.equal(c.cr, c.crFull - 8 * R.RP_VALUE);
  const before = G.credits; assert.ok(R.doResearch(G, n.id));
  assert.equal(before - G.credits, c.cr); assert.equal(G.researchPoints, 0);
});
