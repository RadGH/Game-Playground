// Deepmark round D6 — co-op: the room server through real sockets (join / leave, the leader, sync, reconnect) and the room
// itself (party scaling, personal loot, shared XP, the same place as the page builds).
//   node --test prototypes/deepmark/tests/net.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import WebSocket from 'ws';
import { startServer } from '../server/main.mjs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero } from '../js/rules/hero.js';
import { ensureTrip } from '../js/rules/journey.js';
import { createRoom, cleanChar } from '../js/net/room.js';
import { partyScale, simDungeon, simTown } from '../js/rules/sim-place.js';
import { parseFrame, inputOf } from '../js/net/protocol.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { die } from '../../oathwild/js/rules/combat.js';
import { depthScale } from '../js/rules/deep.js';

const J = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const { rules, D } = await bootDeepmark({ seed: 7 });
const data = { purposes: J('../../../dungeonkit/data/purposes.json'), fields: J('../data/fields.json'), styles: J('../../../housekit/data/styles.json'), TOWN: J('../data/town.json') };
const hero = (cls, name, seed = 1) => { const c = createHero(rules, D, { cls, name }, makeRng(seed)); c.dm.worldSeed = 4242; ensureTrip(c, data.TOWN); return c; };
const seeded = s => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

/** A room with every message kept per member. */
function roomOf(seed = 9) {
  const box = new Map();
  const R = createRoom({ rules, D, data, code: 'TEST', worldSeed: 4242, rand: seeded(seed), send: (id, m) => { if (!box.has(id)) box.set(id, []); box.get(id).push(m); } });
  return { R, box, of: (id, t) => (box.get(id) || []).filter(m => m.t === t) };
}

test('party scaling is data: a party of n gives monsters 1 + 0.7(n-1) health and 1 + 0.15(n-1) damage; one hero is exactly x1', () => {
  assert.deepEqual(partyScale(D, 1), { hp: 1, dmg: 1 });
  const p2 = partyScale(D, 2), p4 = partyScale(D, 4), p9 = partyScale(D, 9);
  assert.equal(p2.hp, 1 + D.world.party.hpPerPlayer); assert.equal(p4.dmg, 1 + 3 * D.world.party.dmgPerPlayer);
  assert.deepEqual(p9, p4, 'capped at the party size');
  // the same dungeon (same seed) filled for one hero and for three: every monster stronger by the share
  const solo = roomOf(5), trio = roomOf(5);
  solo.R.add({ char: hero('warrior', 'Solo') });
  for (const [c, n] of [['warrior', 'A'], ['mage', 'B'], ['cleric', 'C']]) trio.R.add({ char: hero(c, n) });
  solo.R.go(solo.R.leader(), { kind: 'dungeon', zone: 'millbridge' }); trio.R.go(trio.R.leader(), { kind: 'dungeon', zone: 'millbridge' });
  assert.equal(solo.R.place().spec.seed, trio.R.place().spec.seed, 'same seed (same rand)');
  const hp = R => [...R.place().world.units.values()].filter(u => u.kind === 'monster').map(u => u.maxHp);
  const a = hp(solo.R), b = hp(trio.R);
  assert.equal(a.length, b.length); assert.ok(a.length > 5);
  const k = partyScale(D, 3).hp;
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(b[i] - a[i] * k) <= k + 1, `monster ${i}: ${a[i]} → ${b[i]}`);
});

test('the server builds the same dungeon the page builds from the place message (same tiles, same way in)', () => {
  const { R, of } = roomOf(3);
  const a = R.add({ char: hero('rogue', 'Ash') });
  R.go(a, { kind: 'dungeon', zone: 'millbridge' });
  const pm = of(a, 'place').at(-1);
  const page = simDungeon(D, data.purposes, { zone: pm.spec.zone, n: 0, seed: pm.spec.seed });
  const S = R.place().S;
  assert.equal(page.Dg.plan.name, S.Dg.plan.name);
  assert.deepEqual([page.arrive.x, page.arrive.z], [S.arrive.x, S.arrive.z]);
  assert.equal(JSON.stringify(page.Dg.plan.grid?.cells ?? page.Dg.walk.cols), JSON.stringify(S.Dg.plan.grid?.cells ?? S.Dg.walk.cols));
});

test("round D7: the moor's and the pass's dungeons sync like the rest — the room builds the page's plan, its designed boss fight runs, and the party climbs out by the zone's door", () => {
  for (const [zone, tpl, boss] of [['bleakmoor', 'mirehold', 'mire_lord'], ['cragpass', 'cragdeep', 'quarry_king']]) {
    const { R, of } = roomOf(7);
    const a = R.add({ char: hero('ranger', 'Ash') }), b = R.add({ char: hero('cleric', 'Bea') });
    assert.ok(R.go(a, { kind: 'dungeon', zone }).ok, `${zone}: the leader takes the party down`);
    const pa = of(a, 'place').at(-1), pb = of(b, 'place').at(-1);
    assert.deepEqual(pa.spec, pb.spec, `${zone}: both pages are told the same place`);
    const page = simDungeon(D, data.purposes, { zone: pa.spec.zone, n: 0, seed: pa.spec.seed });
    const P = R.place(), S = P.S;
    assert.equal(page.row.template, tpl); assert.equal(S.row.template, tpl);
    assert.equal(page.Dg.plan.name, S.Dg.plan.name);
    assert.deepEqual([page.arrive.x, page.arrive.z], [S.arrive.x, S.arrive.z]);
    assert.equal(JSON.stringify(page.Dg.plan.grid?.cells ?? page.Dg.walk.cols), JSON.stringify(S.Dg.plan.grid?.cells ?? S.Dg.walk.cols));
    const bossU = [...P.world.units.values()].find(u => u.rank === 'boss');
    assert.equal(bossU?.defId, boss, `${zone}: the designed boss stands in the room's world`);
    assert.ok(P.fight, `${zone}: the room runs his designed fight`);
    // and out again: the zone, at its dungeon's door
    assert.ok(R.go(a, { kind: 'fields', zone, arrive: 'barrow' }).ok);
    assert.equal(of(b, 'place').at(-1).spec.zone, zone);
  }
});

test("round D9: act 2 syncs — the leader takes the party to Stonecross (the room builds the page's town), out onto the Duskwater's zones and down into their dungeons with their designed bosses", () => {
  const { R, of } = roomOf(11);
  const a = R.add({ char: hero('warrior', 'Ash') }), b = R.add({ char: hero('mage', 'Bea') });
  assert.ok(R.go(a, { kind: 'town', zone: 'stonecross', arrive: 'west' }).ok, 'to Stonecross');
  const pm = of(b, 'place').at(-1);
  assert.equal(pm.spec.zone, 'stonecross'); assert.equal(pm.spec.arrive, 'west');
  const page = simTown(data.TOWN, data.styles, { worldSeed: 4242, arrive: pm.spec.arrive, town: pm.spec.zone });
  const S = R.place().S;
  assert.equal(S.town, 'stonecross'); assert.equal(S.plan.name, 'Stonecross');
  assert.deepEqual([page.arrive.x, page.arrive.z], [S.arrive.x, S.arrive.z], 'the same spot on the same town');
  assert.equal(page.plan.layout.houses.length, S.plan.layout.houses.length);
  // a stranger town id falls back to Millbridge (the room never builds a place that does not exist)
  assert.ok(R.go(a, { kind: 'town', zone: 'nowhere' }).ok); assert.equal(R.place().S.town, 'millbridge');
  for (const [zone, tpl, boss] of [['reedwater', 'sunkenchapel', 'bog_mother'], ['mirewood', 'rothollow', 'rot_troll'], ['greymere', 'drownedabbey', 'drowned_abbot'], ['saltreach', 'saltcaves', 'wreck_captain'], ['duskmouth', 'wyrmdeep', 'dusk_wyrm']]) {   // (round D10: the second half)
    assert.ok(R.go(a, { kind: 'fields', zone, arrive: 'town' }).ok, `${zone}: out to the zone`);
    assert.equal(R.place().S.zone, zone);
    assert.ok(R.go(a, { kind: 'dungeon', zone }).ok, `${zone}: down`);
    const P = R.place(), pg = simDungeon(D, data.purposes, { zone, n: 0, seed: P.spec.seed });
    assert.equal(P.S.row.template, tpl); assert.equal(pg.Dg.plan.name, P.S.Dg.plan.name);
    assert.equal([...P.world.units.values()].find(u => u.rank === 'boss')?.defId, boss, `${zone}: its boss`);
    assert.ok(P.fight, `${zone}: his designed fight runs in the room`);
  }
});

test("round D11: act 3 syncs — the leader takes the party up to Highmere (the room builds the page's town), out onto the High Barrens and down to their bosses; recoloured variants are the same monsters on every side", () => {
  const { R, of } = roomOf(12);
  const a = R.add({ char: hero('warrior', 'Ash') }), b = R.add({ char: hero('mage', 'Bea') });
  assert.ok(R.go(a, { kind: 'town', zone: 'highmere', arrive: 'west' }).ok, 'to Highmere');
  const pm = of(b, 'place').at(-1);
  assert.equal(pm.spec.zone, 'highmere');
  const page = simTown(data.TOWN, data.styles, { worldSeed: 4242, arrive: pm.spec.arrive, town: pm.spec.zone });
  const S = R.place().S;
  assert.equal(S.town, 'highmere'); assert.equal(S.plan.name, 'Highmere');
  assert.deepEqual([page.arrive.x, page.arrive.z], [S.arrive.x, S.arrive.z], 'the same spot on the same town');
  for (const [zone, tpl, boss] of [['windscour', 'dusttombs', 'dust_king'], ['rimewood', 'rimehalls', 'rime_king'], ['glassbarrens', 'glassvault', 'glass_colossus']]) {
    assert.ok(R.go(a, { kind: 'fields', zone, arrive: 'town' }).ok, `${zone}: out to the zone`);
    const F = R.place();
    assert.equal(F.S.zone, zone);
    const variants = [...F.world.units.values()].filter(u => u.kind === 'monster' && rules.data.monsters.monsters[u.defId]?.recolour);
    assert.ok(variants.length > 0, `${zone}: its recoloured monsters stand in the room (the page draws them by def id)`);
    assert.ok(R.go(a, { kind: 'dungeon', zone }).ok, `${zone}: down`);
    const P = R.place(), pg = simDungeon(D, data.purposes, { zone, n: 0, seed: P.spec.seed });
    assert.equal(P.S.row.template, tpl); assert.equal(pg.Dg.plan.name, P.S.Dg.plan.name);
    assert.equal([...P.world.units.values()].find(u => u.rank === 'boss')?.defId, boss, `${zone}: its boss`);
    assert.ok(P.fight, `${zone}: his designed fight runs in the room`);
  }
});

test("round D12: act 3's second half syncs — the room builds the Stonewood and the Cinderscar with their recoloured variants, both dungeons with their bosses, and runs the act boss's four phases for the whole party", () => {
  const { R, of } = roomOf(14);
  const a = R.add({ char: hero('warrior', 'Ash') }), b = R.add({ char: hero('mage', 'Bea') });
  for (const [zone, tpl, boss] of [['stonewood', 'stoneroot', 'ash_chief'], ['cinderscar', 'crownfire', 'star_king']]) {
    assert.ok(R.go(a, { kind: 'fields', zone, arrive: 'town' }).ok, `${zone}: out to the zone`);
    const F = R.place();
    assert.equal(F.S.zone, zone); assert.equal(of(b, 'place').at(-1).spec.zone, zone, 'the other page is told the same place');
    const variants = [...F.world.units.values()].filter(u => u.kind === 'monster' && rules.data.monsters.monsters[u.defId]?.recolour);
    assert.ok(variants.length > 0, `${zone}: its recoloured monsters stand in the room (the page draws them by def id)`);
    assert.ok(R.go(a, { kind: 'dungeon', zone }).ok, `${zone}: down`);
    const P = R.place(), pg = simDungeon(D, data.purposes, { zone, n: 0, seed: P.spec.seed });
    assert.equal(P.S.row.template, tpl); assert.equal(pg.Dg.plan.name, P.S.Dg.plan.name);
    assert.deepEqual([pg.made.plan.grid.cols, pg.made.plan.grid.rows, pg.made.plan.encounters.length], [P.S.made.plan.grid.cols, P.S.made.plan.grid.rows, P.S.made.plan.encounters.length], 'the same layout as the page builds');
    const bossU = [...P.world.units.values()].find(u => u.rank === 'boss');
    assert.equal(bossU?.defId, boss, `${zone}: its boss`);
    assert.ok(P.fight, `${zone}: his designed fight runs in the room`);
    if (boss !== 'star_king') continue;
    // the act boss: two heroes' share of health on him; worn down, the room walks him through his four phases and tells every page
    assert.equal(bossU.level, 32);
    const solo = roomOf(14), s1 = solo.R.add({ char: hero('warrior', 'Solo') }); assert.ok(solo.R.go(s1, { kind: 'dungeon', zone }).ok);
    const soloBoss = [...solo.R.place().world.units.values()].find(u => u.rank === 'boss');
    assert.ok(bossU.maxHp / soloBoss.maxHp > partyScale(D, 2).hp * 0.85 && bossU.maxHp / soloBoss.maxHp < partyScale(D, 2).hp * 1.15, `the party's share of health on the king (${bossU.maxHp} / ${soloBoss.maxHp})`);
    const seen = new Set([P.fight.state().phase]);
    for (const share of [0.69, 0.39, 0.14]) { bossU.hp = Math.round(bossU.maxHp * share); for (let i = 0; i < 4; i++) P.fight.tick(); seen.add(P.fight.state().phase); }
    assert.deepEqual([...seen], [1, 2, 3, 4], 'four phases in order');
    const adds = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive && ['burned_guard', 'slag_golem', 'cinder_drake', 'star_cultist'].includes(u.defId));
    assert.ok(adds.length >= 5, `his court and the star's beasts called in (${adds.length})`);
  }
});

test('only the leader chooses where the party goes; the next in line leads when the leader leaves; a full party says so', () => {
  const { R, of } = roomOf();
  const a = R.add({ char: hero('warrior', 'A') }), b = R.add({ char: hero('mage', 'B') });
  assert.equal(R.leader(), a);
  assert.deepEqual(R.go(b, { kind: 'dungeon', zone: 'millbridge' }), { err: 'leader' });
  assert.equal(R.place().spec.kind, 'town');
  assert.deepEqual(R.go(a, { kind: 'dungeon', zone: 'nowhere' }), { err: 'zone' });
  assert.ok(R.go(a, { kind: 'fields', zone: 'mill-fields', arrive: 'town' }).ok);
  assert.equal(of(b, 'place').at(-1).spec.zone, 'mill-fields', 'everyone is told');
  R.remove(a);
  assert.equal(R.leader(), b);
  R.add({ char: hero('druid', 'C') }); R.add({ char: hero('bard', 'D') }); R.add({ char: hero('shaman', 'E') });
  assert.deepEqual(R.add({ char: hero('ranger', 'F') }), { err: 'full' });
  assert.equal(cleanChar(rules, D, { name: 'x' }), null, 'a hero with no class is refused');
});

test('personal loot: each hero who helped gets their own drops (sent only to them), the gold of one roll split; XP goes to everyone near', () => {
  const { R, box, of } = roomOf(11);
  const a = R.add({ char: hero('warrior', 'A', 1) }), b = R.add({ char: hero('mage', 'B', 2) });
  R.go(a, { kind: 'dungeon', zone: 'millbridge' });
  const p = R.place();
  R.ready(a, p.no); R.ready(b, p.no);
  assert.ok(p.started, 'the sim starts when both pages have built the place');
  const W = p.world, ha = W.units.get(a), hb = W.units.get(b);
  let gotA = 0, gotB = 0, kills = 0;
  for (const m of [...W.units.values()].filter(u => u.kind === 'monster').slice(0, 12)) {
    // both heroes stand by it, only A hits it
    ha.x = m.x + 1; ha.z = m.z; hb.x = m.x - 1.5; hb.z = m.z;
    m.tappers.add(a);
    R.step();                                   // (a step of the fight: the room adds everyone near to its helpers)
    if (!m.alive) continue;
    ha.x = m.x + 1; ha.z = m.z; hb.x = m.x - 1.5; hb.z = m.z;
    box.get(a).length = 0; box.get(b).length = 0;
    die(W, m, ha); kills++;
    R.step();
    const da = of(a, 'drops'), db = of(b, 'drops');
    if (da.length) gotA++;
    if (db.length) gotB++;
    if (da.length && db.length) {
      assert.equal(da[0].gold, db[0].gold, 'the gold is split evenly');
      const ia = da[0].items.map(i => i.id), ib = db[0].items.map(i => i.id);
      assert.ok(!ia.some(id => ib.includes(id)), 'nobody gets the other hero\'s items');
    }
    assert.ok(of(b, 'ev').some(e => e.e.some(x => x.t === 'xp' && x.who === b)), `B (never hit it) shares the XP of kill ${kills}`);
    assert.ok(!of(b, 'ev').some(e => e.e.some(x => x.t === 'xp' && x.who === a)), 'A\'s XP is told to A only');
    assert.ok(!of(a, 'ev').some(e => e.e.some(x => x.t === 'loot')), 'no shared corpse window');
  }
  assert.ok(gotA >= 3 && gotB >= 3, `both heroes find loot (${gotA}, ${gotB} of ${kills})`);
});

test('the protocol refuses strange frames and keeps inputs bounded', () => {
  assert.ok(parseFrame('{"t":"in","q":1,"mx":1,"evil":2}').bad);
  assert.ok(parseFrame('{"t":"go","kind":"town","zone":"' + 'x'.repeat(50) + '"}').bad);
  assert.ok(parseFrame('nope').bad);
  const i = inputOf({ mx: 3, mz: 4, ax: 0, az: 2, atk: true, cs: 1, cat: [1, 0, 2] });
  assert.deepEqual(i.move, { x: 0.6, z: 0.8 }); assert.deepEqual(i.aim.dir, [0, 0, 1]); assert.equal(i.cast.slot, 1);
});

// ------------------------------------------------------------------ through a real server
function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const msgs = [], waiters = [];
  ws.on('message', d => { const m = JSON.parse(d.toString()); msgs.push(m); for (const w of [...waiters]) if (w.f(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } });
  const C = {
    ws, msgs,
    open: () => new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); }),
    send: m => ws.send(JSON.stringify(m)),
    wait: (f, ms = 8000) => { const hit = msgs.find(f); if (hit) return Promise.resolve(hit); return new Promise((res, rej) => { const w = { f, res }; waiters.push(w); setTimeout(() => rej(new Error('timed out waiting')), ms); }); },
    next: (f, ms = 8000) => new Promise((res, rej) => { const w = { f, res }; waiters.push(w); setTimeout(() => rej(new Error('timed out waiting')), ms); }),
    close: () => new Promise(res => { ws.once('close', res); ws.close(); }),
  };
  return C;
}

test('real server: create, join by code, both in Millbridge, inputs move the hero for both, leave, reconnect with the same hero', async () => {
  const srv = await startServer({ port: 0, quiet: true, redeem: null });
  try {
    const A = client(srv.port); await A.open();
    A.send({ t: 'hello', v: 1 });
    const wa = await A.wait(m => m.t === 'welcome');
    A.send({ t: 'create', char: hero('warrior', 'Aldric') });
    const ra = await A.wait(m => m.t === 'room');
    const pa = await A.wait(m => m.t === 'place');
    assert.equal(pa.spec.kind, 'town'); assert.match(ra.code, /^[A-Z]{4}$/);
    const B = client(srv.port); await B.open();
    B.send({ t: 'hello', v: 1 }); await B.wait(m => m.t === 'welcome');
    B.send({ t: 'join', code: ra.code.toLowerCase(), char: hero('mage', 'Brenna', 2) });
    const pb = await B.wait(m => m.t === 'place');
    assert.equal(pb.no, pa.no, 'the same place');
    await A.wait(m => m.t === 'room' && m.members.length === 2);
    A.send({ t: 'ready', no: pa.no }); B.send({ t: 'ready', no: pb.no });
    const s0 = await A.next(m => m.t === 's' && m.run === 1);
    const me0 = s0.u.find(r => r[0] === pa.you);
    for (let q = 1; q <= 20; q++) A.send({ t: 'in', q, mx: 1, mz: 0, ax: 1, az: 0 });
    await new Promise(r => setTimeout(r, 700));
    const sB = await B.next(m => m.t === 's' && m.ack >= 0);
    const seenByB = sB.u.find(r => r[0] === pa.you);
    assert.ok(seenByB, 'B sees A');
    assert.ok(Math.hypot(seenByB[1] - me0[1], seenByB[2] - me0[2]) > 0.5, `A moved and B saw it (${me0[1]} → ${seenByB[1]})`);
    const sA = await A.next(m => m.t === 's');
    assert.equal(sA.ack, 20, 'A\'s inputs acknowledged');
    assert.ok(sA.i == null || !sA.i[pa.you] || sA.i[pa.you].k === 'player');
    // A's line drops; A comes back with the same token and takes the same hero back
    await A.close();
    await B.wait(m => m.t === 'room' && m.members.some(x => x.away));
    const A2 = client(srv.port); await A2.open();
    A2.send({ t: 'hello', v: 1, token: wa.token });
    const w2 = await A2.wait(m => m.t === 'welcome');
    assert.equal(w2.back, ra.code, 'the server says which party still holds my seat');
    A2.send({ t: 'join', code: w2.back, char: hero('warrior', 'Aldric') });
    const p2 = await A2.wait(m => m.t === 'place');
    assert.equal(p2.you, pa.you, 'the same hero');
    await B.wait(m => m.t === 'room' && m.members.length === 2 && !m.members.some(x => x.away));
    // B leaves: A is alone and still leads
    B.send({ t: 'leave' });
    await B.wait(m => m.t === 'left');
    const r3 = await A2.wait(m => m.t === 'room' && m.members.length === 1);
    assert.equal(r3.leader, pa.you);
    // a wrong code is said plainly
    B.send({ t: 'join', code: 'ZZZZ', char: hero('mage', 'Brenna', 2) });
    const e = await B.wait(m => m.t === 'err');
    assert.match(e.msg, /No party with the code ZZZZ/);
    await A2.close(); await B.close();
  } finally { await srv.stop(); }
});

test("round D8: the Endless Deep syncs — the leader's sigils decide the depth, the room builds the page's depth, kills fill one bar for the party, the guardian rises with its fight, everyone gets their own reward and the time", () => {
  const { R, box, of } = roomOf(21);
  const ca = hero('warrior', 'Lead', 1), cb = hero('cleric', 'Friend', 2);
  const a = R.add({ char: ca }), b = R.add({ char: cb });
  // not open before Lord Hadric falls for the leader, and never past their best + 1
  assert.equal(R.go(a, { kind: 'deep', depth: 1 }).err, 'zone');
  ca.dm.trip.cleared = { 'broken-keep': true }; ca.dm.deep = { best: 2, runs: 2, times: {} }; ca.level = 14;
  R.setChar(a, ca);
  assert.equal(R.go(a, { kind: 'deep', depth: 4 }).err, 'zone', 'best 2 → depth 3 at most');
  assert.equal(R.go(b, { kind: 'deep', depth: 1 }).err, 'leader');
  assert.ok(R.go(a, { kind: 'deep', depth: 3 }).ok);
  const pm = of(a, 'place').at(-1);
  assert.equal(pm.spec.kind, 'deep'); assert.equal(pm.spec.depth, 3);
  assert.ok(pm.deep && pm.deep.phase === 'hunt' && pm.deep.goal > 0, 'the bar comes with the place');
  // the page builds the same depth from the place message
  const page = simDungeon(D, data.purposes, { depth: pm.spec.depth, seed: pm.spec.seed });
  const p = R.place();
  assert.equal(JSON.stringify(page.made.plan.grid.cells), JSON.stringify(p.S.made.plan.grid.cells));
  assert.deepEqual([page.arrive.x, page.arrive.z], [p.S.arrive.x, p.S.arrive.z]);
  assert.deepEqual(page.mods, p.S.mods);
  assert.equal(p.bossId, null, 'no boss waits in the plan');
  // monsters at the depth's levels, the party's shares on top
  const lv = depthScale(D, 3);
  assert.ok([...p.world.units.values()].filter(u => u.kind === 'monster').every(u => u.level >= lv.level && u.level <= lv.top + 1));
  R.ready(a, p.no); R.ready(b, p.no);
  const W = p.world, ha = W.units.get(a), hb = W.units.get(b);
  ha.safeUntil = hb.safeUntil = 1e9;
  let guardian = null, kills = 0;
  for (const m of [...W.units.values()].filter(u => u.kind === 'monster')) {
    if (guardian) break;
    if (!m.alive) continue;
    ha.x = m.x + 1; ha.z = m.z; hb.x = m.x - 1.2; hb.z = m.z;
    m.tappers.add(a); R.step(); if (!m.alive) continue;
    die(W, m, ha); kills++; R.step();
    const g = [...of(a, 'deep'), ...of(b, 'deep')].find(x => x.k === 'guardian');
    if (g) guardian = g;
  }
  assert.ok(guardian, `the guardian rose after ${kills} kills`);
  assert.ok(of(b, 'deep').some(x => x.k === 'bar' && x.st.have > 0), "B sees the bar fill from A's kills");
  assert.ok(of(b, 'deep').some(x => x.k === 'guardian' && x.name === guardian.name), 'both are told');
  const gu = W.units.get(R.place().bossId);
  assert.ok(gu && gu.dmGuardian && gu.name === guardian.name);
  assert.ok(R.place().fight, 'its designed fight runs in the room');
  for (let i = 0; i < 3; i++) R.step();
  assert.ok(R.place().bar || of(a, 's').some(s => s.bb), 'its bar is sent');
  box.get(a).length = 0; box.get(b).length = 0;
  ha.x = gu.x + 1; ha.z = gu.z;
  die(W, gu, ha); R.step();
  const da = of(a, 'drops').find(d => d.boss), db = of(b, 'drops').find(d => d.boss);
  assert.ok(da && db, 'each hero gets their own reward');
  assert.ok(da.items.length >= 1 && db.items.length >= 1);
  assert.ok(!da.items.some(x => db.items.some(y => y.id === x.id)));
  assert.ok(da.items.every(it => !it.ilvl || it.ilvl >= lv.ilvl - 2), "at the depth's item level");
  const done = of(b, 'deep').find(x => x.k === 'done');
  assert.ok(done && Number.isFinite(done.seconds) && typeof done.swift === 'boolean', 'the time and swift to every page');
  assert.equal(done.st.phase, 'done');
});

test("round D16: a dungeon's lever is pulled by a hero walking up to it — the room opens the boss's gate, tells every page, a page that joins late is told too, and the page's own copy opens the same way", async () => {
  const { stepGates, applyGate, barred, openList } = await import('../js/rules/gates.js');
  const { R, of } = roomOf(3);
  const a = R.add({ char: hero('warrior', 'Ash') }), b = R.add({ char: hero('mage', 'Bel', 2) });
  R.go(a, { kind: 'dungeon', zone: 'millbridge' });
  const pm = of(a, 'place').at(-1);
  assert.deepEqual(pm.gates, [], 'nothing open at first');
  const P = R.place(), Dg = P.S.Dg, bar = barred(Dg);
  assert.ok(bar, 'the boss room is behind a shut gate');
  const boss = P.world.units.get(P.bossId), cost = () => Dg.pather.cost(P.S.arrive, { x: boss.x, z: boss.z });
  assert.equal(cost(), Infinity, 'no way to the boss while it is shut');
  assert.ok(Dg.pather.cost(P.S.arrive, bar.lever) < Infinity, 'the lever can be walked to');
  for (const id of [a, b]) R.ready?.(id, P.no);
  for (let i = 0; i < 80 && !P.started; i++) R.step();
  assert.equal(of(a, 'gate').length, 0);
  const u = P.world.units.get(a); u.x = bar.lever.x + 1; u.z = bar.lever.z + 1;
  for (let i = 0; i < 200 && !of(a, 'gate').length; i++) R.step();
  const g = of(a, 'gate').at(-1);
  assert.ok(g && g.k === 'lever' && g.gate === 'gate-boss-room' && g.no === P.no, 'the room says so');
  assert.equal(of(b, 'gate').length, 1, 'to everyone, once');
  assert.ok(cost() < Infinity && !barred(Dg), 'the way to the boss is open');
  // the page: its own copy of the dungeon opens on the room's word (and twice does no harm)
  const page = simDungeon(D, data.purposes, { zone: pm.spec.zone, n: 0, seed: pm.spec.seed });
  assert.ok(barred(page.Dg)); assert.equal(applyGate(page.Dg, g), true); assert.equal(applyGate(page.Dg, g), false); assert.equal(barred(page.Dg), null);
  // a third hero joins now: the place message lists what is open
  const c = R.add({ char: hero('cleric', 'Cyn', 3) });
  assert.deepEqual(of(c, 'place').at(-1).gates, openList(Dg));
  assert.equal(of(c, 'place').at(-1).gates[0].gate, 'gate-boss-room');
  // alone (no room): the same rule on the page's dungeon — a bar from its own side, a cracked wall
  const solo = simDungeon(D, data.purposes, { zone: 'millbridge', n: 0, seed: 46887 });
  const far = stepGates(solo.Dg, [{ x: solo.arrive.x, z: solo.arrive.z }]);
  assert.deepEqual(far, [], 'nothing opens from the way in');
  const kinds = new Set();
  for (const f of solo.Dg.plan.features) if (f.kind === 'lever' || f.kind === 'secret') for (const ev of stepGates(solo.Dg, [{ x: (f.searchAt || f.at)[0] + 1, z: (f.searchAt || f.at)[1] }])) kinds.add(ev.k);
  assert.deepEqual([...kinds].sort(), ['bar', 'lever', 'secret']);
  assert.deepEqual(stepGates(solo.Dg, [{ x: 0, z: 0, downed: true }]), []);
});
