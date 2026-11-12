// Encounters + space outposts (PLAN §E1 E6, E7): sector picks stay fixed by the seed, each kind builds and plays
// out, finished ones are remembered in the save, and the sim really reads the knobs (ion cloud, wanted bounty).
// Run: node --test prototypes/voidwright/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, hitBlock } from '../js/sim/world.js';
import { generateGalaxy, populate } from '../js/sim/galaxy.js';
import { generateShip } from '../js/sim/shipgen.js';
import { sectorInfo, streamSectors, SECTOR_KINDS, SEC } from '../js/sim/sectors.js';
import { newGame, playerShip, sysMem } from '../js/sim/state.js';
import { ENCOUNTER_SECTORS, spawnEncounter, encounterTick, encounterInteract, onKillNote, merchantStock, encState } from '../js/sim/encounters.js';
import { RARITY_BY_ID } from '../js/data/types.js';

const gal = generateGalaxy(77);
const sys = gal.systems.find(s => s.tier >= 4 && s.station === 'trade') || gal.systems.find(s => s.tier >= 3);
function world(seed = 1) {
  const G = newGame({ seed: 77 }); G.system = sys.id;
  const w = createWorld({ seed, game: G }); populate(w, sys, sysMem(G, sys.id), {});
  const P = playerShip(G); P.x = -9000; P.y = -9000; w.bodies.push(P); w.player = P; P.grace = 0;
  return { G, w, P };
}
const run = (w, G, secs, inp = {}) => { for (let i = 0; i < secs * 60; i++) { if (i % 6 === 0) encounterTick(w, G, gal, 0.1); step(w, 1 / 60, { mx: 0, my: 0, ...inp }); } };

test('encounters: sector contents come from the star seed alone (same every time, map and world agree)', () => {
  const g2 = generateGalaxy(77); const s2 = g2.systems[sys.id];
  const grid = s => { const out = []; for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) out.push(JSON.stringify(sectorInfo(s, x, y))); return out; };
  assert.deepEqual(grid(sys), grid(s2));
  // across the galaxy every new kind turns up somewhere, and each has a name and colour for the maps
  const seen = new Set();
  for (const s of gal.systems) for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const i = sectorInfo(s, x, y); if (i?.enc) seen.add(i.kind); }
  for (const k of Object.keys(ENCOUNTER_SECTORS)) { assert.ok(seen.has(k), `${k} appears`); assert.ok(SECTOR_KINDS[k]?.name && SECTOR_KINDS[k].color, k); }
  // the older kinds keep their squares: an encounter only ever fills a square the old table left empty
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const i = sectorInfo(sys, x, y); if (i?.enc) assert.ok(i.x > x * SEC && i.x < (x + 1) * SEC); }
});

test('encounters: a vault is cracked once its guns are silent, and stays cracked for good', () => {
  const { G, w, P } = world(2);
  let info = null;
  for (const s of gal.systems) { for (let y = -9; y <= 9 && !info; y++) for (let x = -9; x <= 9 && !info; x++) { const i = sectorInfo(s, x, y, null); if (i?.kind === 'vault') info = { s, i }; } if (info) break; }
  w.system = info.s; G.system = info.s.id;
  w.sectors = { loaded: new Set(), mem: {} }; w.stations = [];
  P.x = info.i.x + 1000; P.y = info.i.y + 1000;
  for (let k = 0; k < 9; k++) streamSectors(w, P.x, P.y);
  const e = encState(w).list.find(x => x.kind === 'vault'); assert.ok(e, 'vault loaded with the sector');
  const st = e.ships[0];
  for (const t of st.turrets) if (t.w.mode !== 'tool') hitBlock(w, st, t.b, 1e9, 'kinetic', 'l', P);
  st.dirty = false; for (const s of e.st.guards) s.dead = true;
  run(w, G, 0.3);
  assert.ok(e.open, 'its guns are silent');
  P.x = st.x + st.r + 120; P.y = st.y;
  const it = encounterInteract(w, P); assert.equal(it?.kind, 'enc'); assert.match(it.label, /vault/i);
  const n0 = w.pickups.length; it.run();
  assert.ok(w.pickups.some(p => p.kind === 'cache'), 'a sealed cache'); assert.ok(w.pickups.filter(p => p.kind === 'item').length >= 3);
  assert.ok(w.pickups.length > n0);
  assert.ok(sysMem(G, info.s.id).enc[e.key].done, 'remembered in the save');
  // a fresh visit: the vault is not rebuilt
  const w2 = createWorld({ seed: 3, game: G }); w2.system = info.s; w2.sectors = { loaded: new Set(), mem: {} }; w2.stations = [];
  for (let k = 0; k < 9; k++) streamSectors(w2, P.x, P.y);
  assert.ok(!(w2.enc?.list || []).some(x => x.kind === 'vault'));
});

test('encounters: helping a raided convoy pays and gives a part; robbing it costs standing', () => {
  { const { G, w, P } = world(4);
    const e = spawnEncounter(w, 'raid', P.x + 400, P.y, { timed: true });
    const cr = G.credits;
    for (const s of e.st.raiders) { s.lastAttacker = P; s.dead = true; }
    run(w, G, 0.2);
    assert.ok(G.credits > cr, 'paid'); assert.ok(w.pickups.some(p => p.kind === 'item' && RARITY_BY_ID[p.rarity].index >= 1), 'thank-you part');
    assert.ok((w.encMsgs || []).some(m => m.title === 'Convoy saved')); }
  { const { G, w, P } = world(5);
    const e = spawnEncounter(w, 'raid', P.x + 400, P.y, { timed: true });
    const rep = G.rep[e.owner];
    e.ships[0].lastAttacker = P;
    run(w, G, 0.2);
    assert.ok(G.rep[e.owner] < rep, 'standing dropped'); assert.ok(e.ships.every(s => s.angry), 'the convoy fights back'); }
});

test('encounters: an ion cloud stops shields recharging (world.js reads s.ionized)', () => {
  const { G, w, P } = world(6);
  let ship = null; for (let k = 1; k < 80 && !ship; k++) { const s = generateShip({ cls: 'frigate', faction: 'navy', tier: 5, seed: k }); if (s.shields.length) ship = s; }
  ship.team = 'friendly'; ship.x = P.x + 2600; ship.y = P.y; /* you stay outside, so no lightning lands on it */ ship.ai = { t: 0, orbit: 1, home: { x: ship.x, y: ship.y }, target: null, look: 99 }; w.bodies.push(ship);
  const e = spawnEncounter(w, 'ion', ship.x, ship.y, { timed: true });
  for (const b of w.bodies) if (b.kind === 'rock') b.dead = true;   // the cloud's rocks would bump it (a bump resets the shield delay)
  for (const sh of ship.shields) sh.cur = 0; ship.lastHit = -99;
  run(w, G, 1);
  assert.ok(ship.ionized, 'inside the cloud');
  assert.equal(ship.shields.reduce((a, s) => a + s.cur, 0), 0, 'no recharge inside');
  e.radius = 1; run(w, G, 6);
  assert.ok(!ship.ionized); assert.ok(ship.shields.reduce((a, s) => a + s.cur, 0) > 0, 'recharges outside');
});

test('encounters: a wanted captain shows a bounty, is tougher, and pays on the kill', () => {
  const { G, w, P } = world(7);
  const e = spawnEncounter(w, 'elite', P.x + 900, P.y, { timed: true });
  const s = e.ships[0];
  assert.ok(s.elite && s.wanted && s.wantedReward > 0); assert.match(s.name, /^Captain /);
  assert.ok(e.pois[0].label.includes(s.name), 'marked on screen');
  const plain = generateShip({ cls: s.cls, faction: s.faction, tier: e.tier, seed: 1 });
  assert.ok(s.stats.maxHp > plain.stats.maxHp * 1.2, 'tougher than an ordinary ship');
  const cr = G.credits;
  onKillNote(w, G, { t: 'kill', id: s.id, faction: s.faction, kind: 'ship' });
  assert.equal(G.credits, cr + s.wantedReward);
  assert.ok(w.pickups.some(p => p.kind === 'cache'));
});

test('encounters: outposts dock, ruins are searched section by section, the derelict station opens its cache', () => {
  const { G, w, P } = world(8);
  const o = spawnEncounter(w, 'outpost', P.x + 1500, P.y, { key: '9,9', type: 'mercs' });
  const st = o.ships[0];
  assert.ok(st.dockable && st.services.includes('missions') && st.services.includes('mercs'));
  assert.ok(st.services.length >= 2 && st.services.length <= 4, 'one to three services plus the board');
  P.x = st.x + st.r + 100; P.y = st.y;
  const d = encounterInteract(w, P); assert.equal(d.kind, 'dock'); assert.equal(d.s, st);
  const r = spawnEncounter(w, 'ruin', P.x - 6000, P.y, { key: '8,8' });
  const q = r.sections[0]; P.x = q.x; P.y = q.y;
  const it = encounterInteract(w, P); assert.match(it.label, /Search section 1/); it.run();
  assert.ok(q.done); assert.deepEqual(sysMem(G, sys.id).enc['8,8'].searched, [0]);
  const h = spawnEncounter(w, 'hulk', P.x - 6000, P.y, { key: '7,7' });
  P.x = h.cache.x; P.y = h.cache.y;
  const c = encounterInteract(w, P); assert.match(c.label, /cache/i); c.run();
  assert.ok(w.pickups.some(p => p.kind === 'cache'));
});

test('encounters: an alien nest sends swarms until it is broken', () => {
  const { G, w, P } = world(9);
  const e = spawnEncounter(w, 'nest', P.x + 1500, P.y, { timed: true });
  run(w, G, 8);
  assert.ok(e.st.broods.length > 0, 'a swarm came out');
  const s = e.ships[0]; s.lastAttacker = P;
  for (const b of s.grid.blocks) if (b.alive && !b.def.core) b.hp = 1;
  hitBlock(w, s, s.stats.core, 1e9, 'kinetic', 'l', P);
  run(w, G, 0.3);
  assert.ok(e.over && e.cleared, 'the nest is destroyed');
});

test('encounters: the wandering merchant sells only rare-and-better parts, the same list each look', () => {
  const { w, P } = world(10);
  const e = spawnEncounter(w, 'merchant', P.x + 300, P.y, { timed: true });
  const a = merchantStock(e), b = merchantStock(e);
  assert.deepEqual(a.map(x => x.block + x.rarity), b.map(x => x.block + x.rarity));
  for (const it of a) assert.ok(RARITY_BY_ID[it.rarity].index >= 2, it.rarity);
  P.x = e.ships[0].x + e.ships[0].r + 100; P.y = e.ships[0].y;
  const it = encounterInteract(w, P); assert.match(it.label, /Trade with/); it.run();
  assert.ok(w.encMsgs.some(m => m.t === 'merchant'));
});

test('encounters: every kind builds with sane positions', () => {
  const { w, P } = world(11);
  for (const k of [...Object.keys(ENCOUNTER_SECTORS), 'camp']) {
    const e = spawnEncounter(w, k, P.x + 3000, P.y + 3000, { timed: true });
    for (const s of e.ships) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && s.stats.blocks > 0, k);
    for (const p of e.pois) assert.ok(p.label && p.color && !/undefined/.test(p.label), k);
  }
});
