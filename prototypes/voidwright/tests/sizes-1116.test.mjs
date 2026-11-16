// Play-test reports 2026-11-16: #67/#68 part sizes in the fabricator and the shops, #69 safe arrival.
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS, SIZE_FAMILIES, SIZE_OUTPUT } from '../js/data/blocks.js';
import { ALL_WEAPONS, dps, WEAPON_SIZE_UP } from '../js/data/weapons.js';
import { MATERIALS } from '../js/data/types.js';
import { FACTIONS } from '../js/data/factions.js';
import { recipe, craft, partMatTier, craftable } from '../js/sim/craft.js';
import { partStat, weaponStat } from '../js/sim/partstats.js';
import { family, fabCan, fabSizeCap, fitInfo, upsizeOdds, upsizeForShop, sizeTierOf } from '../js/sim/sizes.js';
import { generateShip } from '../js/sim/shipgen.js';
import { createWorld, step, hostile } from '../js/sim/world.js';
import { generateGalaxy, populate, arrivalSpot, secureArrival, ARRIVAL_RADIUS, ARRIVAL_GRACE } from '../js/sim/galaxy.js';
import { streamSectors } from '../js/sim/sectors.js';
import { newGame, playerShip, sysMem } from '../js/sim/state.js';
import { rng } from '../js/core/math.js';

const OUT = { engine: 'thrust', gyro: 'turn', power: 'powerOut', cargo: 'cargo', crew: 'crewCap', shield: 'shield', cpu: 'cpuCap' };
const oreTier = id => Math.max(...Object.keys(recipe(id).mats).map(m => MATERIALS[m].tier));

test('#67 every size family runs 1×1 → 2×2 → 4×4, Tier 1/2/3, and a bigger size is a higher part tier', () => {
  assert.ok(Object.keys(SIZE_FAMILIES).length >= 30, 'thrusters, power, shields, computing, crew, cargo, utility, drones and the guns');
  for (const [base, ids] of Object.entries(SIZE_FAMILIES)) {
    assert.equal(ids[0], base); assert.equal(BLOCKS[base].size || 1, 1, `${base} family starts at 1×1`);
    assert.ok(ids.length >= 2, `${base} has a bigger size`);
    for (let i = 1; i < ids.length; i++) {
      const a = BLOCKS[ids[i - 1]], b = BLOCKS[ids[i]];
      assert.ok(b.size > a.size, `${b.id} is bigger than ${a.id}`);
      assert.ok(b.tier > a.tier, `${b.id} tier ${b.tier} above ${a.id} tier ${a.tier}`);
      assert.equal(b.cat, a.cat); assert.equal(b.fam, base);
      assert.ok(craftable(b), `${b.id} can be crafted`);
    }
    for (const id of ids) assert.equal(sizeTierOf(BLOCKS[id]), { 1: 1, 2: 2, 4: 3 }[BLOCKS[id].size || 1]);
    assert.deepEqual(family(ids[ids.length - 1]), ids, 'any size finds its family');
  }
  // the categories that got sizes
  const cats = new Set(Object.keys(SIZE_FAMILIES).map(id => BLOCKS[id].cat));
  for (const c of ['engine', 'gyro', 'power', 'cpu', 'shield', 'utility', 'crew', 'cargo', 'drone', 'weapon']) assert.ok(cats.has(c), c);
  // and the ones that did not: structure is built in three sizes in Build mode; bridges are sized by hull; tools
  for (const id of ['frame', 'steel', 'bridge_2', 'scanner', 'jump_drive', 'cloak', 'mining_laser', 'harpoon']) assert.ok(!SIZE_FAMILIES[id], id);
  assert.ok(BLOCKS.steel_2 && BLOCKS.steel_4, 'structure keeps its own 2×2 / 4×4 blocks');
});

test('#67 a bigger size costs more and needs more advanced ore: 1×1 tier I, 2×2 tier II, 4×4 tier III (thruster)', () => {
  assert.deepEqual(SIZE_FAMILIES.thruster.map(oreTier), [1, 2, 3]);
  assert.deepEqual(SIZE_FAMILIES.battery.map(oreTier), [1, 2, 3]);
  assert.deepEqual(SIZE_FAMILIES.pulse_laser.map(oreTier), [1, 2, 3]);
  assert.deepEqual(SIZE_FAMILIES.railgun.map(oreTier), [3, 4, 5], 'a railgun (tier III ore) steps up from there');
  for (const ids of Object.values(SIZE_FAMILIES)) {
    for (let i = 1; i < ids.length; i++) {
      assert.ok(oreTier(ids[i]) > oreTier(ids[i - 1]), `${ids[i]} needs better ore than ${ids[i - 1]}`);
      const val = id => Object.entries(recipe(id).mats).reduce((s, [m, n]) => s + n * MATERIALS[m].price, 0) + recipe(id).cr;
      assert.ok(val(ids[i]) > val(ids[i - 1]) * 2, `${ids[i]} costs more`);
    }
  }
  // the ore really gates it: a pile of tier I ore cannot make the 2×2; tier II ore can (stand-ins pay up, never down)
  const G = newGame({ seed: 5 }); G.credits = 1e6;
  for (const m of ['ferrite', 'carbon', 'quartz']) G.cargo[m] = 9999;
  const no = craft(G, rng(1), 'thruster_2');
  assert.equal(no.ok, false); assert.ok(no.miss.some(([m]) => MATERIALS[m]?.tier === 2), 'short of tier II ore');
  for (const m of ['titanium', 'cobalt', 'diamond']) G.cargo[m] = 9999;
  const yes = craft(G, rng(1), 'thruster_2');
  assert.equal(yes.ok, true); assert.equal(yes.item.block, 'thruster_2');
  assert.equal(recipe('thruster_4').tier, 3); assert.ok(recipe('thruster_4').mats.iridium, 'the 4×4 asks for Iridium');
});

test('#67/#68 stats scale with size, and rarity still lifts through partstats (legendary ≥ 1.4× rare)', () => {
  for (const ids of Object.values(SIZE_FAMILIES)) {
    const d1 = BLOCKS[ids[0]]; const key = OUT[d1.cat];
    for (let i = 1; i < ids.length; i++) {
      const a = BLOCKS[ids[i - 1]], b = BLOCKS[ids[i]];
      assert.ok(b.hp > a.hp * 3, `${b.id} health`);
      if (key && partStat(a, null, key)) assert.ok(partStat(b, null, key) >= partStat(a, null, key) * 2, `${b.id} ${key} ${partStat(b, null, key)} vs ${partStat(a, null, key)}`);
      if (b.weapon) assert.ok(dps(ALL_WEAPONS[b.weapon]) >= dps(ALL_WEAPONS[a.weapon]) * 3, `${b.id} damage`);
    }
  }
  // the made-from-1×1 sizes follow one rule each (SIZE_OUTPUT for modules, WEAPON_SIZE_UP for guns)
  assert.equal(BLOCKS.afterburner_2.thrust, Math.round(BLOCKS.afterburner.thrust * SIZE_OUTPUT[2]));
  assert.equal(BLOCKS.cargo_pod_4.cargo, Math.round(BLOCKS.cargo_pod.cargo * SIZE_OUTPUT[4]));
  const g1 = ALL_WEAPONS.gatling, g2 = ALL_WEAPONS.gatling_2, g4 = ALL_WEAPONS.gatling_4;
  assert.ok(Math.abs(dps(g2) / 4 / dps(g1) - WEAPON_SIZE_UP[2].dmg) < 0.05, 'a 2×2 gun does 1.3× the damage per cell');
  assert.ok(Math.abs(dps(g4) / 16 / dps(g1) - WEAPON_SIZE_UP[4].dmg) < 0.05, 'a 4×4 gun does 1.55× the damage per cell');
  assert.ok(g4.range > g2.range && g2.range > g1.range, 'reach grows'); assert.equal(g2.size, 'm'); assert.equal(g4.size, 'l');
  const rare = weaponStat(g2, { rarity: 'rare', mods: {} }, 'dmg'), leg = weaponStat(g2, { rarity: 'legendary', mods: {} }, 'dmg');
  assert.ok(leg >= rare * 1.4, `legendary ${leg} vs rare ${rare}`);
  const t2 = BLOCKS.thruster_2; assert.ok(partStat(t2, { rarity: 'legendary', mods: {} }, 'thrust') > partStat(t2, { rarity: 'rare', mods: {} }, 'thrust'));
  // the sentence on a made part is built from its real numbers
  assert.ok(BLOCKS.battery_2.blurb.includes(String(BLOCKS.battery_2.power)));
  assert.ok(BLOCKS.hab_4.blurb.includes(String(BLOCKS.hab_4.crewCap)));
});

test('#67 fitting stays gated by hull class, and the card says what to do', () => {
  assert.equal(fitInfo('corvette', BLOCKS.thruster).ok, true);
  const f = fitInfo('corvette', BLOCKS.thruster_2);
  assert.equal(f.ok, false); assert.match(f.text, /Frigate/); assert.match(f.text, /Grow hull/);
  assert.equal(fitInfo('frigate', BLOCKS.thruster_2).ok, true);
  assert.equal(fitInfo('destroyer', BLOCKS.thruster_4).ok, false);
  assert.match(fitInfo('destroyer', BLOCKS.thruster_4).text, /Cruiser/);
  assert.equal(fitInfo('cruiser', BLOCKS.gatling_4).ok, true);
});

test('#67 which workshop makes which size: Fabricator up to 2×2, Forge bay and stations 4×4 (reason on the card)', () => {
  const basic = { tierCap: 2, sizeCap: fabSizeCap({ fab: 2 }), station: false };
  const forge = { tierCap: 6, sizeCap: fabSizeCap({ fab: 5 }), station: false };
  const station = { tierCap: 3, sizeCap: fabSizeCap({ station: true }), station: true };
  assert.equal(fabCan(BLOCKS.thruster, basic).ok, true);
  assert.equal(fabCan(BLOCKS.thruster_2, basic).ok, true, 'a 2×2 of a tier I part from the on-board Fabricator');
  const no = fabCan(BLOCKS.thruster_4, basic); assert.equal(no.ok, false); assert.match(no.why, /Forge bay/);
  assert.equal(fabCan(BLOCKS.thruster_4, forge).ok, true);
  assert.equal(fabCan(BLOCKS.thruster_4, station).ok, true);
  assert.equal(fabCan(BLOCKS.railgun_2, basic).ok, false, 'a tier 3 gun is still beyond the small fabricator');
});

test('#68 shops: no bigger sizes near home, 2×2 from danger 2, 4×4 from danger 4, more further out', () => {
  assert.deepEqual(upsizeOdds(1), { 2: 0, 4: 0 });
  assert.ok(upsizeOdds(2)[2] > 0 && upsizeOdds(3)[4] === 0);
  assert.ok(upsizeOdds(4)[4] > 0 && upsizeOdds(8)[4] > upsizeOdds(4)[4] && upsizeOdds(8)[2] > upsizeOdds(2)[2]);
  const share = (danger, id = 'thruster') => {
    const r = rng(danger * 7); const c = { 1: 0, 2: 0, 4: 0 };
    for (let i = 0; i < 4000; i++) { const got = upsizeForShop(r, id, danger); const d = BLOCKS[got]; c[d.size || 1]++; assert.ok(d.tier <= danger + 1, `${got} at danger ${danger}`); assert.equal(d.fam, 'thruster'); }
    return { 2: c[2] / 4000, 4: c[4] / 4000 };
  };
  assert.deepEqual(share(1), { 2: 0, 4: 0 });
  const s3 = share(3), s6 = share(6), s9 = share(9);
  assert.ok(Math.abs(s3[2] - upsizeOdds(3)[2]) < 0.03 && s3[4] === 0, JSON.stringify(s3));
  assert.ok(s6[4] > 0.08 && s6[2] > 0.15, JSON.stringify(s6));
  assert.ok(s9[4] > s6[4], 'more 4×4 further out');
  assert.equal(upsizeForShop(rng(1), 'scanner', 9), 'scanner', 'a part with no sizes stays as it is');
  // move the knob: a part whose 2×2 is a tier too high for the shop is never offered
  const r = rng(3); for (let i = 0; i < 500; i++) assert.notEqual(upsizeForShop(r, 'railgun', 2), 'railgun_2');
});

test('#67/#68 enemies and random drops never carry the made-up sizes (balance sims stay as they were)', () => {
  for (const F of Object.values(FACTIONS)) for (const k of ['s', 'm', 'l']) for (const w of F.style.weapons[k]) assert.ok(!ALL_WEAPONS[w].sizeOf, w);
  for (let i = 0; i < 40; i++) {
    const s = generateShip({ cls: ['corvette', 'frigate', 'cruiser', 'battleship'][i % 4], faction: Object.keys(FACTIONS)[i % 7], tier: 1 + (i % 9), seed: i * 31 });
    for (const b of s.grid.blocks) assert.ok(!b.def.sized, `${b.def.id} on an enemy`);
  }
});

// ------------------------------------------------------------------ #69 safe arrival
const gal = generateGalaxy(1116);
const sum = P => P.grid.blocks.reduce((s, b) => s + (b.alive ? b.hp : 0), 0);
function arrive(sys, angle, seed) {
  const G = newGame({ seed }); G.system = sys.id;
  const w = createWorld({ seed, game: G }); populate(w, sys, sysMem(G, sys.id), {});
  const P = playerShip(G); const spot = arrivalSpot(w, angle, 7000);
  P.x = spot.x; P.y = spot.y; P.a = spot.a + Math.PI;
  const before = w.bodies.filter(b => b.kind === 'ship' && b.team === 'hostile' && !b.dead && Math.hypot(b.x - P.x, b.y - P.y) < ARRIVAL_RADIUS).length;
  w.bodies.push(P); w.player = P;
  secureArrival(w, P.x, P.y); P.grace = w.t + ARRIVAL_GRACE; P.graceKind = 'arrive';
  for (let i = 0; i < 9; i++) streamSectors(w, P.x, P.y);
  return { w, P, before };
}
const near = (w, P, R) => w.bodies.filter(b => b.kind === 'ship' && b.team === 'hostile' && !b.dead && Math.hypot(b.x - P.x, b.y - P.y) < R);

test('#69 arriving in a dangerous system: no enemy within the safe radius, ever (danger 3-4, many arrivals)', () => {
  const hard = gal.systems.filter(s => s.tier >= 3 && s.tier <= 4);
  assert.ok(hard.length >= 3);
  let arrivals = 0, wouldHaveBeen = 0;
  for (const sys of hard) for (let k = 0; k < 8; k++) {
    const { w, P, before } = arrive(sys, k * Math.PI / 4 + 0.3, 900 + k);
    arrivals++; if (before) wouldHaveBeen++;
    assert.equal(near(w, P, ARRIVAL_RADIUS).length, 0, `${sys.name} arrival ${k}: hostile inside ${ARRIVAL_RADIUS}`);
    assert.ok(!w.shots.some(s => s.team !== 'player' && !s.dead), 'no enemy fire in the air');
  }
  assert.ok(arrivals >= 24 && wouldHaveBeen > 0, `the old arrival had enemies at the door in ${wouldHaveBeen} of ${arrivals}`);
});

test('#69 the arrival grace: no damage and no targeting for the whole window, shown as Safe arrival', () => {
  const hard = gal.systems.filter(s => s.tier >= 3).slice(0, 6);
  for (const sys of hard) for (let k = 0; k < 3; k++) {
    const { w, P } = arrive(sys, k * 2.1, 40 + k);
    const hp = sum(P); const sh = P.shield?.hp ?? null;
    assert.equal(P.graceKind, 'arrive');
    for (let i = 0; i < ARRIVAL_GRACE * 60 - 2; i++) {
      step(w, 1 / 60, { mx: 0, my: 0 });
      if (i % 60 === 0) {
        assert.equal(sum(P), hp, `${sys.name}: hull hit during the grace`);
        for (const b of w.bodies) if (b.ai?.target === P) assert.fail(`${b.name} targeted you during the grace`);
        assert.equal(hostile(w, near(w, P, 1e9)[0] || P, P), false);
      }
    }
    assert.equal(sum(P), hp, `${sys.name}: no damage in the whole grace`);
    if (sh != null) assert.ok((P.shield?.hp ?? sh) >= sh - 1e-6);
    // when the grace ends you have room: nobody is on top of you
    assert.equal(near(w, P, 1500).length, 0, `${sys.name}: an enemy is on top of you when the grace ends`);
  }
});
