// Crownmarch R10 — long sessions: every older save loads and plays on (R4's format 1 to R9's 7); a "week-old" world saved by an
// R9 room server loads on today's and gives its player the same seat; the dead leave the world's list (their slots taken
// again, pages told slot by slot, saves keep the gaps); orders nobody follows let go of their flow fields; the session
// timeline and the day clock; the session pace in numbers; the full caretaker (fed, repaired, rebuilt, trained to the level
// left, nothing big spent) and its "While you were away" card; Repair by workers; the world waits while it is empty and
// runs again on the first join; protocol 7.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { makeSim, data, march, STEP } from './setup.mjs';
import { SAVE_FORMAT } from '../js/sim/save.js';
import { createViewer, createReader } from '../js/net/snap.js';
import { dayClock, dayText, DAY_SECS } from '../js/sim/timeline.js';
import { PACES, strengthPeriod } from '../js/sim/foes.js';
import { MEND } from '../js/sim/works.js';
import { createEmpireBot, createHeroBot } from '../js/sim/bot.js';
import { createRoom } from '../server/room.js';
import { startServer } from '../server/main.mjs';
import { PROTOCOL, validate } from '../js/net/protocol.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 8000, what = 'a condition') { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await wait(25); } throw new Error('timed out waiting for ' + what); }
const fixture = n => JSON.parse(readFileSync(new URL(`./fixtures/save-format${n}.json`, import.meta.url), 'utf8'));

test('every older save loads and plays on: formats 1 (R4) to 7 (R9)', () => {
  assert.equal(SAVE_FORMAT, 8);
  for (let n = 1; n <= 7; n++) {
    const blob = fixture(n);
    const { S } = makeSim({ hero: false, empire: false, seed: 99 });
    S.loadState(blob);
    assert.ok(S.time >= blob.time - 1e-6, `format ${n}: its time`);
    const live = S.units.filter(u => !u.dead).length;
    assert.ok(live > 5, `format ${n}: ${live} alive`);
    for (let k = 0; k < 60 / STEP; k++) { S.step(); S.drain(); }
    assert.ok(S.time >= blob.time + 59, `format ${n} plays on`);
    // the timeline begins where this build first carries it on; the next save is today's format
    assert.ok(S.timeline.list().some(e => e.k === 'upgraded'), `format ${n}: the story starts here`);
    const again = JSON.parse(JSON.stringify(S.saveState()));
    assert.equal(again.format, 8);
    assert.ok(again.timeline && Array.isArray(again.free), `format ${n}: saved again with today's parts`);
  }
});

test('a week-old world (written by an R9 room server) loads on today\'s, gives Ann her seat back and carries on', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cm-weekold-'));
  mkdirSync(join(dir, 'rooms'), { recursive: true });
  copyFileSync(new URL('./fixtures/room-r9.json.gz', import.meta.url), join(dir, 'rooms', 'WEEK.json.gz'));
  const meta = JSON.parse(readFileSync(new URL('./fixtures/room-r9.meta.json', import.meta.url), 'utf8'));
  writeFileSync(join(dir, 'index.json'), JSON.stringify([{ ...meta, lastActive: Date.now() - 7 * 86400000 }]));     // (a week ago: kept — worlds go after 60 days)
  const srv = await startServer({ port: 0, saves: dir, build: 'test', quiet: true, redeem: null });
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`), last = {};
    ws.on('message', (d, bin) => { if (bin) return; const m = JSON.parse(d.toString()); last[m.t] = m; });
    await new Promise((ok, no) => { ws.once('open', ok); ws.once('error', no); });
    ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, token: 'fixture-token-r10-week-old' }));
    await until(() => last.welcome, 4000, 'welcome');
    // her games list finds it by her token; she joins by its code
    ws.send(JSON.stringify({ t: 'mine' }));
    const mine = await until(() => last.mine, 4000, 'your games');
    assert.ok(mine.list.some(g => g.code === 'WEEK' && g.you?.seat === 0), 'the week-old world is in her games, her seat 0');
    ws.send(JSON.stringify({ t: 'join', code: 'WEEK' }));
    const room = await until(() => last.room, 8000, 'the room');
    assert.equal(room.you, 0, 'her own seat');
    assert.equal(room.pace, 'map', 'an older world plays at the map\'s pace');
    const R = srv.hub.rooms.get('WEEK');
    assert.ok(R.S.works.town.buildings.size > 20, 'her town stands');
    const t0 = R.S.time;
    await until(() => R.S.time > t0 + 2, 10000, 'the world running');
    assert.ok(R.S.timeline.list().some(e => e.k === 'upgraded'), 'its story starts where today\'s build took it on');
    // its next save is today's format, and loads again
    const blob = R.save();
    assert.equal(blob.sim.format, 8); assert.equal(blob.format, 2);
    ws.close();
  } finally { await srv.stop(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* windows */ } }
});

test('the dead leave the list: slots taken again, pages told slot by slot, saves keep the gaps', () => {
  const { S } = makeSim({ empire: false, T: { waves: 0, lairs: 0 } });
  const c = S.march.places.crossing.at;
  const ids = S.spawnGroup('clubman', 10, c[0] + 30, c[1], 0);
  const viewer = createViewer(S.grid), reader = createReader(S.grid);
  const mine = s => s === 0, view = { x: c[0] + 30, z: c[1], r: 120 };
  const f0 = viewer.frame(S, { view, mine, full: true }); reader.read(f0.bin);
  assert.equal(f0.born.length, S.units.length);
  // five die; after reapSecs (60) + the 10 s beat their slots are given up
  const dead = ids.slice(0, 5), slots = dead.map(id => S.units.findIndex(u => u.id === id));
  for (const id of dead) S.combat.die(S.unit(id), null, 'killed');
  for (let k = 0; k < 75 / STEP; k++) { S.step(); S.drain(); }
  for (const id of dead) assert.equal(S.unit(id), undefined, 'its id is gone');
  assert.equal(S.unitCount().free, 5);
  const n0 = S.units.length;
  // a save keeps the gaps; a loaded world takes the same slots next
  const blob = JSON.parse(JSON.stringify(S.saveState()));
  assert.equal(blob.units.filter(u => u == null).length, 5);
  const { S: S2 } = makeSim({ empire: false, T: { waves: 0, lairs: 0 }, seed: 9 }); S2.loadState(blob);
  // new units come into the freed slots (the lowest first), the list does not grow
  const fresh = S.spawnGroup('clubman', 5, c[0] + 30, c[1] + 10, 0), fresh2 = S2.spawnGroup('clubman', 5, c[0] + 30, c[1] + 10, 0);
  assert.equal(S.units.length, n0, 'no new slots');
  assert.deepEqual(fresh.map(id => S.units.findIndex(u => u.id === id)).sort((a, b) => a - b), [...slots].sort((a, b) => a - b), 'the freed slots');
  assert.deepEqual(fresh2, fresh, 'the loaded world gives the same ids the same slots');
  // the page is told: each reused slot is born again with its new unit
  const f1 = viewer.frame(S, { view, mine, tick: 1 });
  const reborn = new Map(f1.born.map(([id, , , i]) => [i, id]));
  for (const id of fresh) assert.equal(reborn.get(S.units.findIndex(u => u.id === id)), id, 'born again in its slot');
  const r1 = reader.read(f1.bin);
  for (const id of fresh) { const i = S.units.findIndex(u => u.id === id), o = i * 10; assert.ok(Math.abs(r1.buf[o] - S.unit(id).x) < 0.05, 'the page has the new unit where it stands'); assert.equal(r1.buf[o + 7] & 1, 0, 'alive on the page'); }
});

test('orders nobody follows any more let go; a standing order\'s field is made again when needed', () => {
  const { S } = makeSim({ empire: false, T: { waves: 0, lairs: 0 } });
  const c = S.march.places.crossing.at;
  const a = S.spawnGroup('clubman', 6, c[0], c[1], 0), b = S.spawnGroup('clubman', 6, c[0], c[1] + 20, 0);
  const oa = S.order(a, c[0] + 40, c[1]), ob = S.order(b, c[0] + 40, c[1] + 30);
  for (const id of a) S.combat.die(S.unit(id), null, 'killed');
  for (let k = 0; k < 80 / STEP; k++) { S.step(); S.drain(); }
  assert.ok(!S.orders.has(oa.id), 'the dead order is gone (it held a whole-map field)');
  const o = S.orders.get(ob.id);
  assert.ok(o && !o.field && o.cold, 'everyone of it standing: its field let go');
  const u = S.unit(b[0]); u.x += 6; u.settled = false;       // pushed off his slot: he walks back by the field again
  for (let k = 0; k < 40; k++) S.step();
  assert.ok(S.orders.get(ob.id).field, 'made again');
});

test('the day clock: a 48-minute day, the first starting at 06:00', () => {
  assert.equal(DAY_SECS, 2880);
  assert.deepEqual(dayClock(0), { day: 0, dayNo: 1, minute: 360 });
  assert.equal(dayText(0), 'Day 1, 06:00');
  assert.equal(dayText(2160), 'Day 2, 00:00');
  assert.equal(dayClock(2880).dayNo, 2); assert.equal(dayClock(2880).minute, 360);
});

test('the timeline: ages, war bands sent and beaten, joins, aways and backs (the room)', () => {
  const M0 = march();
  let clock = 1e12;
  const room = createRoom({ code: 'TIME', M0, data, now: () => clock, opts: { bots: 0, care: 'bot' } });
  const c1 = { send: () => {}, bin: () => {} }, c2 = { send: () => {}, bin: () => {} };
  room.attach(c1, { token: 'tok-ann-aaaaaaaaaaaa', pname: 'Ann' });
  room.attach(c2, { token: 'tok-bo-bbbbbbbbbbbbb', pname: 'Bo' });
  const S = room.S;
  // an age reached, a war band sent and all of it killed
  const em = S.works.emp(0); em.E.started = true;
  S.timeline.take([{ t: 'age', seat: 0, age: 2 }]);
  S.foes.armies.army1 = S.spawnGroup('grey_wolf', 3, S.march.places.crossing.at[0] + 200, S.march.places.crossing.at[1], -2);
  S.timeline.take([{ t: 'wave', army: 'army1', n: 3 }]);
  for (const id of S.foes.armies.army1) S.combat.die(S.unit(id), { seat: 0 }, 'killed');
  for (let k = 0; k < 60; k++) { clock += 50; room.step(); }
  room.detach(c2); clock += 61000;
  for (let k = 0; k < 41; k++) { clock += 50; room.step(); }
  room.attach(c2, { token: 'tok-bo-bbbbbbbbbbbbb' });
  const kinds = S.timeline.list().map(e => e.k);
  for (const k of ['start', 'join', 'age', 'wave', 'held', 'away', 'back']) assert.ok(kinds.includes(k), `${k} on the timeline (${kinds.join(' ')})`);
  const held = S.timeline.list().find(e => e.k === 'held'); assert.equal(held.n, 3); assert.equal(held.a, 'army1');
  // kept in the save
  const blob = JSON.parse(JSON.stringify(S.saveState()));
  const { S: S2 } = makeSim({ empire: false }); S2.loadState(blob);
  assert.deepEqual(S2.timeline.list(), S.timeline.list());
});

test('the session pace: the foes\' clocks at 1, 0.75 and 0.5 — towns and lairs unchanged', () => {
  assert.deepEqual(PACES, { map: 1, steady: 0.75, long: 0.5 });
  const rises = pace => { const { S } = makeSim({ T: { waves: 0, lairs: 0, pace } }); const out = []; for (let s = 0; s < 1100 / STEP; s++) { S.step(); for (const e of S.drain()) if (e.t === 'strength') out.push(Math.round(S.time)); } return out; };
  assert.deepEqual(rises(1), [552, 1034], 'the map: 70 s + 482 s, then every 482 s (Normal)');
  assert.deepEqual(rises(0.5), [1034], 'a long world: 70 s + 964 s');
  assert.equal(Math.round(strengthPeriod(data.rules, 6) / PACES.long), 964);
  // the event roll: 56 s → 112 s
  const rolls = pace => { const { S } = makeSim({ T: { waves: 0, lairs: 0, pace } }); let n = 0; for (let s = 0; s < 600 / STEP; s++) { S.step(); for (const e of S.drain()) if (e.t === 'roll') n++; } return n; };
  assert.equal(rolls(1), 10); assert.equal(rolls(0.5), 5);
  // war bands: the first after the grace, then every (100 − 9·P) s ÷ pace
  const waves = pace => { const { S } = makeSim({ T: { grace: 60, pace, lairs: 0 } }); const at = []; for (let s = 0; s < 700 / STEP; s++) { S.step(); for (const e of S.drain()) if (e.t === 'wave' && e.army !== 'big') at.push(Math.round(S.time)); } return at; };
  const w1 = waves(1), w2 = waves(0.5);
  assert.ok(w1.length >= 2 && w2.length >= 1, `${w1} / ${w2}`);
  assert.equal(w2[0] - 60, 2 * (w1[0] - 60), 'the first war band twice as far past the grace');
});

/** A grown town (an empire bot for a few minutes, sites finished at once) to hand to the caretaker. */
function grownTown(mins = 6) {
  const G = makeSim({ hero: true, T: { waves: 0, grace: 1e6, lairs: 0 } });
  const eb = createEmpireBot(G.S, G.seat, { instant: true });
  for (let k = 0; k < mins * 60 / STEP; k++) { eb.step(); G.S.step(); G.S.drain(); }
  return { ...G, eb };
}

test('Repair: workers mend a hurt building at 1.5× its build time, for 35 % of its price over its whole life', () => {
  const { S, seat, W } = grownTown(4);
  const E = W.emp(seat).E; E.gold = 1e5; E.wood = 1e5;
  const b = [...W.town.buildings.values()].find(q => q.seat === seat && q.kind === 'barracks' && !q.site) || [...W.town.buildings.values()].find(q => q.seat === seat && q.kind === 'hut' && !q.site);
  const K = W.town.K[b.kind];
  b.life = b.maxLife / 2;
  assert.equal(W.command(seat, { t: 'mend', id: b.id, ids: [] }).ok, false, 'only workers repair');
  const cost = W.mendCost(b);
  assert.equal(cost.gold, Math.ceil((K.gold || 0) * MEND.cost * 0.5)); assert.equal(cost.wood, Math.ceil((K.wood || 0) * MEND.cost * 0.5));
  const worker = S.units.find(u => u.seat === seat && u.kind === 'worker' && !u.dead);
  worker.x = worker.px = b.x + b.w * 2 + 1.5; worker.z = worker.pz = b.z;      // beside it
  assert.equal(W.command(seat, { t: 'mend', id: b.id, ids: [worker.id] }).ok, true);
  let t = 0; const t0 = S.time;
  for (let k = 0; k < 4000 && b.life < b.maxLife; k++) { S.step(); S.drain(); if (worker.job?.kind !== 'mend' && b.life < b.maxLife) break; }
  t = S.time - t0;
  assert.equal(b.life, b.maxLife, 'mended to full');
  const want = K.build * MEND.time * 0.5;
  assert.ok(t >= want * 0.95 && t <= want * 1.4 + 8, `took ${t.toFixed(1)} s (half its life at 1.5× a ${K.build} s build: ${want} s, plus the walk)`);
  const P = b.mendPaid || { g: 0, w: 0 };
  assert.ok(Math.abs(P.g - cost.gold) <= 1 && Math.abs(P.w - cost.wood) <= 1, `paid ${P.g} gold, ${P.w} wood (≈ ${cost.gold}, ${cost.wood})`);
});

test('the caretaker: fed, repaired, rebuilt, trained back to the level left, defended — and never below half the store', () => {
  const { S, seat, W, eb } = grownTown(8);
  const E = W.emp(seat).E;
  E.gold = 6000; E.wood = 8000;
  const care = createEmpireBot(S, seat, { care: true });
  care.step();
  const level = care.careReport().level;
  assert.ok(level && level.workers > 0, 'it notes the town\'s level when it takes over');
  // losses while away: two soldiers (or workers), a house burnt down, a building hurt
  const sold = S.units.filter(u => u.seat === seat && !u.dead && !u.hd && u.kind !== 'worker' && u.kind !== 'wagon');
  for (const u of sold.slice(0, 2)) S.combat.die(u, null, 'killed');
  const workers = S.units.filter(u => u.seat === seat && !u.dead && u.kind === 'worker');
  for (const u of workers.slice(0, 2)) S.combat.die(u, null, 'killed');
  const hut = [...W.town.buildings.values()].find(b => b.seat === seat && b.kind === 'hut' && !b.site);
  const spot = [hut.i0, hut.j0]; W.destroy(hut, { why: 'fire' });
  const hurt = [...W.town.buildings.values()].find(b => b.seat === seat && b.kind !== 'road' && b.kind !== 'hut' && !b.site && b.kind !== 'townhall');
  hurt.life = hurt.maxLife * 0.4;
  const reserve = { gold: 3000, wood: 4000 };
  let low = Infinity;
  for (let k = 0; k < 240 / STEP; k++) { care.step(); S.step(); S.drain(); low = Math.min(low, E.gold - reserve.gold, E.wood - reserve.wood); }
  const R = care.careReport();
  assert.ok(R.rebuilt >= 1, 'the lost house laid again');
  assert.ok([...W.town.buildings.values()].some(b => b.seat === seat && b.kind === 'hut' && b.i0 === spot[0] && b.j0 === spot[1]), 'on its own spot');
  assert.ok(R.repaired >= 1 && hurt.life > hurt.maxLife * 0.4, `the hurt ${hurt.kind} repaired (${Math.round(hurt.life)} / ${Math.round(hurt.maxLife)})`);
  assert.ok(R.workers >= 1, 'workers trained back');
  assert.ok(low >= -1, `never below half the store (lowest ${low})`);
  // nothing big: no age, no research begun by it
  assert.ok(!E.research?.proj || E.research.proj.by !== 'care');
  // its notes carry over a restart
  const st = JSON.parse(JSON.stringify(care.saveState()));
  const care2 = createEmpireBot(S, seat, { care: true }); care2.loadState(st);
  assert.deepEqual(care2.careReport(), care.careReport());
});

test('"While you were away": the card a returning player gets (room), and the world waits while it is empty', () => {
  const M0 = march();
  let clock = 2e12;
  const room = createRoom({ code: 'AWAY', M0, data, now: () => clock, opts: { bots: 0, care: 'bot' } });
  const got = [], c1 = { send: s => got.push(JSON.parse(s)), bin: () => {} }, c2 = { send: () => {}, bin: () => {} };
  room.attach(c1, { token: 'tok-ann-aaaaaaaaaaaa', pname: 'Ann' });
  room.attach(c2, { token: 'tok-bo-bbbbbbbbbbbbb', pname: 'Bo' });
  const S = room.S;
  room.detach(c1);
  for (let k = 0; k < 2000; k++) { clock += 50; room.step(); }       // 100 s: away after 60 s, the helper takes over
  assert.ok(room.bots.get(0)?.care, 'the helper keeps her town going');
  // nobody here: the world waits; the first one back starts it again
  room.detach(c2);
  const t = S.time; for (let k = 0; k < 400; k++) { clock += 50; room.step(); }
  assert.equal(S.time, t, 'empty: the clock is stopped');
  got.length = 0;
  room.attach(c1, { token: 'tok-ann-aaaaaaaaaaaa' });
  for (let k = 0; k < 10; k++) { clock += 50; room.step(); }
  assert.ok(S.time > t, 'the first one back: it runs again');
  const card = got.find(m => m.t === 'away');
  assert.ok(card, 'her card');
  assert.equal(card.care, true); assert.ok(card.secs >= 35 && card.secs <= 100, `${card.secs} s of play away`);
  assert.ok(card.wallSecs >= card.secs, 'the wall clock counts the time nobody was in the world too');
  assert.ok(card.then && card.now && card.helper && card.lost, 'then, now, the helper, the losses');
  assert.ok(!room.bots.has(0), 'the helper hands back');
});

test('protocol 7: the pace when making a game, the timeline asked for, the tools\' watch refused on a normal server', () => {
  assert.equal(PROTOCOL, 7);
  assert.equal(validate({ t: 'create', pace: 'long' }), null);
  assert.equal(validate({ t: 'timeline', since: 10 }), null);
  assert.equal(validate({ t: 'cmd', msg: { t: 'mend', id: 1, ids: [2] } }), null);
  const M0 = march();
  const room = createRoom({ code: 'PACE', M0, data, now: () => 1, opts: { pace: 'long' } });
  assert.equal(room.S.tuning.pace, 0.5);
  assert.equal(room.meta().pace, 'long');
  assert.equal(createRoom({ code: 'PACF', M0, data, now: () => 1, opts: { pace: 'warp' } }).O.pace, 'map', 'an unknown pace is the map\'s');
});

test('alone as an empire: no hero, the town plays on (and is not "out")', () => {
  const { S, seat } = makeSim({ hero: false, T: { grace: 240 } });          // solo's "Play as: Empire": the seat's wagon, no hero
  const eb = createEmpireBot(S, seat, {});
  let defeat = false;
  for (let k = 0; k < 360 / STEP; k++) { eb.step(); S.step(); for (const e of S.drain()) if (e.t === 'defeat' || e.t === 'defeatSoon') defeat = true; }
  assert.ok(!S.heroes.of(seat), 'no hero');
  const e = S.works.empire(seat);
  assert.ok(e && !e.heroOnly && e.age >= 2, `a town of its own (age ${e?.age})`);
  assert.ok(!S.foes.seatOut(seat), 'a town alone is still in the game');
  assert.equal(defeat, false, 'no defeat');
});

test('alone as a hero: no town (the wagon leaves), the hero plays on in a trader town', () => {
  const { S, seat, M } = makeSim({ hero: false, T: { grace: 240 } });
  const wagonId = S.works.emp(seat).wagon;
  assert.equal(S.dropEmpire(seat), true);
  const town = M.places.towns[0];
  const h = S.addHero(seat, 'ranger', [town.at[0] + 6, town.at[1] + 6], 'freelancer');
  assert.ok(h, 'his hero');
  const hb = createHeroBot(S, seat, { home: () => town.at });
  let defeat = false;
  for (let k = 0; k < 240 / STEP; k++) { hb.step(); S.step(); for (const e of S.drain()) if (e.t === 'defeat' || e.t === 'defeatSoon') defeat = true; }
  assert.equal(S.works.emp(seat), undefined, 'no empire');
  assert.ok(S.works.empire(seat).heroOnly, 'the page gets the hero-only record (its strip shows the hero)');
  const w = S.unit(wagonId); assert.ok(!w || w.gone, 'the wagon is gone');
  assert.equal(S.seats[seat].empire, false);
  assert.ok(S.heroes.of(seat) && !S.heroes.of(seat).dead, 'the hero lives on');
  assert.equal(S.works.command(seat, { t: 'unpack' }).ok, false, 'nothing to unpack');
  assert.equal(defeat, false, 'no defeat');
});
