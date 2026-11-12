// Play-test 2026-11-12 (second batch), helper B's reports: one test per rule.
//   #44 drones are tiny block-built ships   #53 choose which drones fly   #54 mining drones mine at a useful rate
//   #55 crew pickups just say "+N crew"      #58 drones keep up with boost / cruise
//   #60 an empty booster locks until 30%     #62 the rarity reel is weighted by the real odds
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gridFromRows, createGrid, place } from '../js/sim/grid.js';
import { makeBody } from '../js/sim/ship.js';
import { createWorld, step, fly, launchDrone, crewText, BOOST_RELOCK } from '../js/sim/world.js';
import { fitDrone, unfitDrone, swapDrone, fittedDrones } from '../js/sim/state.js';
import { DRONES, droneNumbers } from '../js/data/drones.js';
import { BLOCKS } from '../js/data/blocks.js';
import { WEAPONS } from '../js/data/weapons.js';
import { RARITY } from '../js/data/types.js';
import { DRONE_LAYOUTS, droneGrid, blockForLetter } from '../js/render/drone-art.js';
import { reelStrip } from '../js/sim/reel.js';
import { craftOdds, cacheOdds } from '../js/sim/craft.js';
import { rng } from '../js/core/math.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = () => ({ credits: 0, cargo: {}, goods: {}, parts: [], rep: { guild: 10, navy: 5, redfang: -60 }, stats: {}, settings: { noRock: false } });
const playerAt = (w, x = 0, y = 0) => {
  const P = makeBody('ship', gridFromRows([' SLS ', 'EBYmS', ' SLS ']).grid, { cls: 'skiff', team: 'player', faction: 'player' });
  P.x = x; P.y = y; w.bodies.push(P); w.player = P; return P;
};

test('#60 boost: once empty it stays off until refilled to 30%, then works again', () => {
  const s = makeBody('ship', gridFromRows([' SLS ', 'EBYmS', ' SLS ']).grid, { cls: 'skiff', team: 'player', faction: 'player' });
  const inp = { mx: 1, my: 0, boost: true };
  let n = 0; while ((s.boostFuel ?? 1) > 0 && n++ < 2000) fly(s, inp, 1 / 60);
  assert.equal(s.boostFuel, 0, 'drained'); assert.ok(s.boostLocked, 'locked at empty');
  // holding boost the whole time: never flickers back on below 30%
  let flicks = 0;
  while (s.boostFuel < BOOST_RELOCK - 0.01) { fly(s, inp, 1 / 60); if (s.boosting) flicks++; }
  assert.equal(flicks, 0, 'no boost while recharging to 30%');
  for (let i = 0; i < 10; i++) fly(s, inp, 1 / 60);
  assert.ok(s.boosting && !s.boostLocked, 'boost comes back at 30%');
  assert.equal(BOOST_RELOCK, 0.3);
});

test('#55 crew: one line, "+N crew" — the rescue / drop-off wording never comes back', () => {
  assert.equal(crewText(3), '+3 crew'); assert.equal(crewText(1), '+1 crew'); assert.equal(crewText(0), 'Crew full');
  // a pod into a ship with room: the note carries just the number that came aboard
  const w = createWorld({ seed: 1, game: game() }); const P = playerAt(w);
  P.crew = 0; w.pickups.push({ id: 999, kind: 'pod', n: 2, x: P.x, y: P.y, vx: 0, vy: 0, age: 9, life: 60 });
  for (let i = 0; i < 30 && !w.notes.some(n => n.t === 'crew'); i++) step(w, 1 / 60, { mx: 0, my: 0, ax: 0, ay: 0 });
  const note = w.notes.find(n => n.t === 'crew');
  if (note) { assert.ok(note.n > 0); assert.equal(note.full, undefined, 'no "dropped off" count'); }
  // every player-facing string in the game's code
  const bad = /rescued|dropped off|drop(ped)? them off/i; const literal = /(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;
  const files = [];
  const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
  walk(join(ROOT, 'js')); files.push(join(ROOT, 'index.html'));
  for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (line.trim().startsWith('//')) return;
    for (const [, , text] of line.matchAll(literal)) assert.ok(!bad.test(text), `${f.slice(ROOT.length)}:${i + 1} talks about rescuing / dropping off crew: "${text}"`);
  });
});

test('#53 choosing drones: fly into a free port, refuse when full, swap one in, store one', () => {
  const G = { ship: { drones: [] }, droneItems: [{ uid: 1, kind: 'dart' }, { uid: 2, kind: 'miner' }, { uid: 3, kind: 'mender' }] };
  assert.ok(!fitDrone(G, 1, 0).ok, 'no ports, no drones');
  assert.ok(fitDrone(G, 1, 2).ok); assert.ok(fitDrone(G, 2, 2).ok);
  const full = fitDrone(G, 3, 2); assert.ok(!full.ok); assert.match(full.why, /swap/i);
  assert.ok(!fitDrone(G, 1, 2).ok, 'already flying');
  assert.ok(swapDrone(G, 1, 3).ok); assert.deepEqual(G.ship.drones, [3, 2], 'the new drone takes the old one\'s place');
  assert.deepEqual(fittedDrones(G, 2).map(d => d.kind), ['mender', 'miner']);
  assert.ok(!swapDrone(G, 1, 2).ok, 'cannot swap out a drone that is not flying');
  assert.ok(unfitDrone(G, 2).ok); assert.deepEqual(G.ship.drones, [3]);
  assert.ok(fitDrone(G, 1, 2).ok, 'a freed port takes a drone again');
});

/** Cut rock for `secs` with one drone of `kind`/`rarity` fitted; returns block health removed. */
function droneCut(kind, rarity = 'common', secs = 4) {
  const w = createWorld({ seed: 7, game: game() }); const P = playerAt(w);
  const g = createGrid(8, 8); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) place(g, 'rock', x, y);
  const rock = makeBody('rock', g, {}); rock.x = 200; rock.y = 0; rock.static = true; w.bodies.push(rock);
  launchDrone(w, P, kind, 0, { uid: 1, kind, rarity });
  const hp0 = rock.grid.blocks.reduce((s, b) => s + Math.max(0, b.hp), 0);
  for (let i = 0; i < secs * 60; i++) step(w, 1 / 60, { mx: 0, my: 0, ax: 400, ay: 0 });
  return hp0 - rock.grid.blocks.reduce((s, b) => s + Math.max(0, b.alive ? b.hp : 0), 0);
}

test('#54 mining drones: a common Prospector cuts about half a Mining Laser I; tier and rarity raise it (as numbers)', () => {
  const laser = WEAPONS.mining_laser.dmg * WEAPONS.mining_laser.mineMult;   // 98 a second against rock
  assert.ok(droneNumbers('miner').mine >= laser * 0.5, 'common Prospector: at least half a Mining Laser I on paper');
  assert.ok(droneNumbers('excavator').mine > droneNumbers('miner').mine * 1.8, 'tier 2 roughly doubles it');
  assert.ok(droneNumbers('quarrier').mine > droneNumbers('excavator').mine * 1.8, 'tier 3 doubles again');
  assert.ok(droneNumbers('miner', 'legendary').mine > droneNumbers('miner', 'rare').mine, 'rarity raises it');
  for (const k of ['miner', 'excavator', 'quarrier']) assert.equal(DRONES[k].tier, { miner: 1, excavator: 2, quarrier: 3 }[k]);
  // and in a real sim the rock really loses that much (the old drone lost 3/4 of each tiny cut to rock armour)
  const cut = droneCut('miner') / 4;   // per second, minus the time to fly over
  assert.ok(cut > 30, `Prospector cut ${cut.toFixed(1)}/s in the sim — the old one managed about 6`);
  assert.ok(droneCut('excavator') > droneCut('miner') * 1.6, 'an Excavator out-cuts a Prospector in the sim');
});

test('#58 drones keep up while you boost through cruise', () => {
  const w = createWorld({ seed: 3, game: game() }); const P = playerAt(w);
  for (const k of ['dart', 'miner', 'bulwark']) launchDrone(w, P, k, w.drones.length, { uid: w.drones.length + 1, kind: k, rarity: 'common' });
  let top = 0;
  for (let i = 0; i < 8 * 60; i++) { step(w, 1 / 60, { mx: 1, my: 0, ax: P.x + 500, ay: P.y, boost: (i % 240) < 120, cruise: true }); top = Math.max(top, Math.hypot(P.vx, P.vy)); }
  assert.ok(top > 500, `the ship really went fast (${top.toFixed(0)})`);
  for (const d of w.drones) assert.ok(Math.hypot(d.x - P.x, d.y - P.y) < 450, `${d.kind} stayed with the ship (${Math.hypot(d.x - P.x, d.y - P.y).toFixed(0)} away)`);
});

test('#44 drone art: every drone kind is a tiny ship of real blocks (2-4 cells long, a core, an engine)', () => {
  for (const kind of Object.keys(DRONES)) {
    const rows = DRONE_LAYOUTS[kind]; assert.ok(rows, `${kind} has a layout`);
    for (const ch of rows.join('').replace(/ /g, '')) assert.ok(BLOCKS[blockForLetter(ch)], `${kind}: "${ch}" is a real block`);
    const g = droneGrid(kind);
    assert.ok(g.w >= 2 && g.w <= 4 && g.h <= 4, `${kind} is small`);
    assert.equal(g.blocks.length, rows.join('').replace(/ /g, '').length, `${kind}: every letter placed`);
    assert.ok(g.blocks.some(b => b.def.core) && g.blocks.some(b => b.def.cat === 'engine'), `${kind} has a core and an engine`);
  }
});

test('#62 the reel: rows drawn from the real odds (a 1% rarity is ~1% of rows), and it lands on the result', () => {
  const odds = [{ id: 'common', p: 0.6 }, { id: 'rare', p: 0.39 }, { id: 'legendary', p: 0.01 }];
  const r = rng(42); const { strip, land } = reelStrip(odds, 'legendary', r, { length: 60000, land: 59990 });
  assert.equal(strip[land], 'legendary', 'lands on the real result');
  const share = id => strip.filter((x, i) => i !== land && x === id).length / (strip.length - 1);
  for (const o of odds) assert.ok(Math.abs(share(o.id) - o.p) < Math.max(0.004, o.p * 0.15), `${o.id}: ${(share(o.id) * 100).toFixed(2)}% of rows for ${(o.p * 100).toFixed(2)}% odds`);
  // the odds the game feeds it are real distributions
  for (const od of [craftOdds(1, 0), craftOdds(5, 3, 0.4), cacheOdds(1), cacheOdds(4)]) assert.ok(Math.abs(od.reduce((s, o) => s + o.p, 0) - 1) < 1e-9);
  assert.ok(!cacheOdds(2).some(o => o.id === 'common' || o.id === 'uncommon'), 'a sealed cache never shows commons — it never holds one');
  assert.ok(cacheOdds(2).some(o => o.id === 'unique'), 'named uniques get their own rows');
  assert.ok(!craftOdds(1, 0).some(o => o.id === 'relic') && RARITY.some(x => x.id === 'relic'), 'crafting folds relic into legendary, as craft() does');
  // a short real strip (what the player sees) never holds a rarity that cannot come out of this roll
  const s2 = reelStrip(cacheOdds(1), 'rare', rng(5)).strip; assert.ok(s2.every(id => cacheOdds(1).some(o => o.id === id)));
});
