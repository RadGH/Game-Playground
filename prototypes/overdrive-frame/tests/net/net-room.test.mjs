// Co-op rooms through the real hub with fake sockets and a fake clock: make a room, join by code, bring frames, pick
// a mission (story, or a contract the server rebuilds from the host's board), ready up, load, fly it with snapshots
// that keep each browser's mirror in step with the server; drop in mid-mission, drop out, come back to the same seat,
// a bot flying a missing pilot's frame, host tools (remove, vote to remove, host moves on), the whole mission to a
// result with every player's own share.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHub } from '../../server/hub.js';
import { loadData } from '../../server/data.js';
import { PROTOCOL, packInput, STEP_HZ, cleanBuild } from '../../js/net/protocol.js';
import { makeMirror, applyRoster, asItems, frameFor } from '../../js/net/mirror.js';
import { applySnap, applyMe, setPhys } from '../../js/net/snap.js';
import { stepMech } from '../../js/sim/mech.js';
import { groundAt, pushOut } from '../../js/sim/world.js';
import { starterBuild } from '../../js/sim/starters.js';
import { contractsFor } from '../../js/sim/campaign.js';
import { makeFlow, updateFlow, flowDir } from '../../js/sim/flow.js';

const data = loadData();
const build = mk => ({ ...asItems(starterBuild(data.PARTS, mk)), name: 'Test ' + mk });

function setup() {
  let t = 1e6;
  const hub = createHub({ data, now: () => t, seed: 7 });
  const clients = [];
  function client(name, token) {
    const c = { name, inbox: [], token: null, room: null, start: null, M: null, snaps: 0, bytes: 0, results: [], errs: [] };
    c.conn = hub.accept({ ip: '1.1.1.' + clients.length, send: d => { c.bytes += d.length; const m = JSON.parse(d); c.inbox.push(m); handle(c, m); } });
    c.send = obj => c.conn.message(JSON.stringify(obj));
    c.send({ t: 'hello', v: PROTOCOL, ...(token ? { token } : {}) });
    clients.push(c);
    return c;
  }
  function handle(c, m) {
    if (m.t === 'welcome') c.token = m.token;
    if (m.t === 'room') c.room = m;
    if (m.t === 'err') c.errs.push(m);
    if (m.t === 'start') { c.start = m; c.M = makeMirror(m, data, m.you); }
    if (m.t === 'roster' && c.M) applyRoster(c.M, m.roster, data);
    if (m.t === 's' && c.M) { applySnap(c.M, m); c.me = applyMe(c.M, m.me, c.M.localPid); c.snaps++; c.lastSnap = m; }
    if (m.t === 'result') c.results.push(m);
  }
  const step = (sec, each) => { for (let i = 0; i < Math.round(sec * STEP_HZ); i++) { t += 1000 / STEP_HZ; each?.(i); hub.step(); } };
  const room = code => hub.rooms.get(code);
  return { hub, client, step, room, clock: { get t() { return t; }, add(ms) { t += ms; } } };
}

function lobbyOfTwo(missionId = 'm01-drop-zone') {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' });
  const code = a.room.code;
  assert.match(code, /^[A-Z]{4}$/);
  b.send({ t: 'join', code: code.toLowerCase() });
  a.send({ t: 'me', name: 'Ann', rank: 3, build: build('brannoch') });
  b.send({ t: 'me', name: 'Ben', rank: 1, build: build('calyx') });
  a.send({ t: 'pick', story: missionId });
  b.send({ t: 'ready', on: true });
  return { ...env, a, b, code };
}

test('a room: make, join by code, frames, host picks, everyone ready, launch', () => {
  const { a, b, code, room } = lobbyOfTwo();
  assert.equal(b.room.code, code);
  assert.equal(a.room.seats.length, 2);
  assert.equal(a.room.host, a.room.you, 'the maker is host');
  assert.equal(b.room.pick.label, a.room.pick.label);
  // only the host may start
  b.send({ t: 'start' }); assert.equal(room(code).phase, 'lobby');
  a.send({ t: 'start' });
  assert.equal(room(code).phase, 'loading');
  assert.ok(a.start && b.start, 'both got the mission');
  assert.equal(a.start.roster.length, 2);
});

test('the host cannot launch until everyone is ready', () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' }); b.send({ t: 'join', code: a.room.code });
  a.send({ t: 'me', name: 'Ann', rank: 1, build: build('brannoch') }); b.send({ t: 'me', name: 'Ben', rank: 1, build: build('calyx') });
  a.send({ t: 'pick', story: 'm01-drop-zone' }); a.send({ t: 'start' });
  assert.equal(env.room(a.room.code).phase, 'lobby');
  assert.ok(a.errs.some(e => e.code === 'ready'));
});

test('flying it: inputs move your frame on the server, and each browser mirror matches the server', () => {
  const { a, b, code, step, room } = lobbyOfTwo();
  a.send({ t: 'start' });
  a.send({ t: 'loaded' });
  step(0.5); assert.equal(room(code).phase, 'loading', 'waits for every device');
  b.send({ t: 'loaded' });
  step(0.2); assert.equal(room(code).phase, 'mission');
  const S = room(code).S, mine = S.mechs.find(m => m.pid === a.start.you);
  let seq = 0;
  step(4);                                           // the drop
  const x0 = mine.x;
  step(2, () => a.send({ t: 'in', s: ++seq, i: packInput({ mx: 1, mz: 0, ax: mine.x + 3, az: mine.z }) }));
  assert.ok(mine.x > x0 + 1, `moved ${mine.x - x0}`);
  assert.ok(a.me.ack > 40, 'the server says which input it used');
  step(25);
  assert.ok(a.snaps > 300 && b.snaps > 300, `snapshots ${a.snaps} ${b.snaps}`);
  // the mirror: same enemies in the same places, same buildings, same objectives
  const live = S.enemies.filter(e => !e.dead);
  for (const c of [a, b]) {
    const ml = c.M.enemies.filter(e => !e.dead);
    assert.equal(ml.length, live.length, 'enemy count');
    for (const e of live) { const m = c.M.byId.get(e.id); assert.ok(m, e.id); assert.ok(Math.abs(m.x - e.x) < 0.02 && Math.abs(m.z - e.z) < 0.02, `${e.id} at ${m.x},${m.z} vs ${e.x},${e.z}`); assert.equal(m.hp, Math.round(e.hp)); }
    for (const l of S.world.lots) assert.equal(c.M.world.lots[l.i].stage, l.stage);
    assert.deepEqual(c.M.objectives.map(o => o.progress), S.objectives.map(o => o.progress));
    for (const m of S.mechs) { const mm = c.M.byId.get(m.id); assert.ok(Math.abs(mm.x - m.x) < 0.02, 'mechs line up'); }
  }
  // what it costs: bytes per second per player (before the socket's compression)
  const perSec = a.bytes / 31;
  console.log(`   ~${Math.round(perSec / 1024)} KB/s per player before compression, ${a.snaps} snapshots`);
  assert.ok(perSec < 120 * 1024, `${Math.round(perSec / 1024)} KB/s`);
});

test('drop in mid-mission: the new frame lands beside the team, and gets the whole picture first', () => {
  const { a, b, code, step, room, client } = lobbyOfTwo();
  a.send({ t: 'start' }); a.send({ t: 'loaded' }); b.send({ t: 'loaded' });
  step(8);
  const c = client('Cat');
  c.send({ t: 'join', code });
  assert.equal(c.room.phase, 'mission');
  c.send({ t: 'me', name: 'Cat', rank: 2, build: build('patchwork') });
  assert.ok(c.start, 'the mission comes to the newcomer once their frame is known');
  c.send({ t: 'loaded' });
  step(0.2);
  const S = room(code).S;
  assert.equal(S.players.length, 3);
  const cm = S.mechs.find(m => m.pid === c.start.you), am = S.mechs.find(m => m.pid === a.start.you);
  assert.ok(Math.hypot(cm.x - am.x, cm.z - am.z) < 4, 'lands next to a teammate');
  assert.ok(c.inbox.find(m => m.t === 's').full, 'first snapshot is the full one');
  assert.ok(a.M.byId.has(cm.id) && b.M.byId.has(cm.id), 'the others build the newcomer\'s frame from the roster');
  assert.ok(a.inbox.some(m => m.t === 's' && m.ev.some(e => e.type === 'joined')), 'a "joined" event for the team');
  step(5);
  assert.equal(c.M.enemies.filter(e => !e.dead).length, S.enemies.filter(e => !e.dead).length);
});

test('drop out: a lost connection keeps the seat while a bot flies the frame; coming back gets it back', () => {
  const { a, b, code, step, room, client } = lobbyOfTwo('m01-drop-zone');
  a.send({ t: 'start' }); a.send({ t: 'loaded' }); b.send({ t: 'loaded' });
  step(5);
  const S = room(code).S, bm = S.mechs.find(m => m.pid === b.start.you);
  b.conn.close();
  assert.ok(a.room.seats.find(s => s.pid === b.start.you).away, 'shown as away');
  const before = { x: bm.x, z: bm.z, dealt: bm.dealt };
  step(20);
  assert.ok(S.players.some(p => p.id === b.start.you), 'still in the mission');
  assert.ok(Math.hypot(bm.x - before.x, bm.z - before.z) > 0.5 || bm.dealt > before.dealt, 'a bot is flying it');
  const b2 = client('Ben again', b.token);
  b2.send({ t: 'join', code });
  assert.equal(b2.room.you, b.start.you, 'same seat');
  assert.ok(b2.start, 'mission sent again');
  b2.send({ t: 'loaded' }); step(0.2);
  assert.ok(b2.inbox.find(m => m.t === 's')?.full);
  // leaving for good takes the frame out
  b2.send({ t: 'leave' }); step(0.1);
  assert.ok(!S.players.some(p => p.id === b.start.you));
  assert.equal(a.room.seats.length, 1);
});

test('a seat left empty too long is given up', () => {
  const { a, b, code, step, room, clock } = lobbyOfTwo();
  a.send({ t: 'start' }); a.send({ t: 'loaded' }); b.send({ t: 'loaded' }); step(1);
  b.conn.close(); clock.add(91000); step(0.1);
  assert.equal(room(code).seats.length, 1);
  assert.equal(room(code).S.players.length, 1);
});

test('host tools: remove someone (they stay out), vote to remove, host moves on when the host leaves', () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben'), c = env.client('Cat');
  a.send({ t: 'create' }); const code = a.room.code;
  b.send({ t: 'join', code }); c.send({ t: 'join', code });
  b.send({ t: 'kick', pid: c.room.you });
  assert.equal(a.room.seats.length, 3, 'only the host removes');
  a.send({ t: 'kick', pid: c.room.you });
  assert.equal(a.room.seats.length, 2);
  assert.ok(c.inbox.some(m => m.t === 'kicked'));
  const c2 = env.client('Cat', c.token); c2.send({ t: 'join', code });
  assert.ok(c2.errs.some(e => e.code === 'kicked'), 'stays out');
  // vote: with three in the room, two votes remove the host's pick
  const d = env.client('Dee'); d.send({ t: 'join', code });
  b.send({ t: 'vote', pid: d.room.you });
  assert.equal(a.room.seats.length, 3);
  a.send({ t: 'vote', pid: d.room.you });
  assert.equal(a.room.seats.length, 2, 'majority of the others');
  // host leaves
  a.send({ t: 'leave' });
  assert.equal(b.room.host, b.room.you);
});

test('a contract is rebuilt on the server from the host\'s board, exactly as the host sees it', () => {
  const env = setup();
  const a = env.client('Ann'); a.send({ t: 'create' });
  const save = { played: 4, grades: { 'm01-drop-zone': 'A', 'm02-fuel-line': 'B' } };
  const board = contractsFor(save, data.CAMP, data.MAKERS);
  a.send({ t: 'pick', contract: 2, played: save.played, grades: save.grades });
  assert.equal(a.room.pick.label, board[2].name);
  a.send({ t: 'pick', story: 'nope' });
  assert.ok(a.errs.some(e => e.code === 'pick'));
});

test('bad frames are dropped: unknown parts, made-up numbers, junk messages', () => {
  const b = build('brannoch');
  const bad = { ...b, core: { id: 'not-a-part' } };
  assert.equal(cleanBuild(bad, data.P, data.CHIPS, data.SLOTS), null);
  const sneaky = { ...b, head: { id: b.head.id, rarity: 'godly', rolls: [{ stat: 'hp', value: 1e9 }] } };
  const c = cleanBuild(sneaky, data.P, data.CHIPS, data.SLOTS);
  assert.equal(c.head.rarity, 'common'); assert.equal(c.head.rolls.length, 0);
  const env = setup();
  const a = env.client('Ann');
  a.conn.message('{"t":"create","evil":1}'); a.conn.message('not json'); a.conn.message(JSON.stringify({ t: 'in', s: 1, i: 'x' }));
  assert.equal(env.hub.status().bad, 3);
});

test('bots fill seats, and the whole mission runs to a result with each player\'s own share', () => {
  const env = setup();
  const a = env.client('Ann'); a.send({ t: 'create' }); const code = a.room.code;
  a.send({ t: 'me', name: 'Ann', rank: 1, build: build('brannoch') });
  a.send({ t: 'opt', key: 'bots', value: 3 });
  a.send({ t: 'pick', story: 'm01-drop-zone' }); a.send({ t: 'start' }); a.send({ t: 'loaded' });
  const S = env.room(code).S;
  assert.equal(S.players.length, 4); assert.equal(S.players.filter(p => p.bot).length, 3);
  const me = S.mechs.find(m => m.pid === a.start.you); me.hp = me.hpMax = 1e7;
  let seq = 0; const F = makeFlow(S.world);
  env.step(600, () => {
    if (!env.room(code).S) return;
    // like a player: once the waves are in, hunt down the stragglers; then walk to the extraction
    const go = S.phase === 'extract', foe = S.time > 100 && S.enemies.filter(e => !e.dead && e.state !== 'warn').sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0];
    const tgt = go ? S.def.extract : foe;
    let dx = tgt ? tgt.x - me.x : 0, dz = tgt ? tgt.z - me.z : 0; const l = Math.hypot(dx, dz) || 1, far = l > 3;
    if (tgt && (far || go)) { if (!(seq % 15)) updateFlow(F, S.world, [tgt]); const d = flowDir(F, me.x, me.z); if (d && l > 1) { dx = d[0] ?? d.x; dz = d[1] ?? d.z; } }   // walk the streets, like a player
    a.send({ t: 'in', s: ++seq, i: packInput(tgt ? { mx: far || go ? dx / (Math.hypot(dx, dz) || 1) : 0, mz: far || go ? dz / (Math.hypot(dx, dz) || 1) : 0, ax: tgt.x, az: tgt.z, fire: go ? [] : [true, true, true, false] } : {}) });
  });
  assert.equal(a.results.length, 1, `result arrived (phase ${S.phase}, kills ${S.stats.kills})`);
  const r = a.results[0];
  assert.ok(r.result.won, 'won with bots');
  assert.ok(r.result.perPlayer.some(p => p.id === a.start.you));
  assert.equal(env.room(code).phase, 'lobby', 'back to the room');
});

test('your own frame: the browser\'s prediction agrees with the server even when inputs arrive late and in bursts', () => {
  const { a, b, step, room, code } = lobbyOfTwo();
  a.send({ t: 'start' }); a.send({ t: 'loaded' }); b.send({ t: 'loaded' });
  step(0.2);
  const S = room(code).S, M = a.M, me = frameFor(data, a.start.you, a.start.roster.find(r => r.pid === a.start.you).build, 'me');   // the predicted frame (NetPlay keeps the mirror's own mech out of the shared list)
  const W = { groundAt: (x, z) => groundAt(M.world, x, z), pushOut: (bb, r) => pushOut(M.world, bb, r) };
  let seq = 0, pending = [], held = [], fixes = 0, snaps = 0, worst = 0;
  // the browser's side of NetPlay: predict at once, correct on each snapshot
  const onSnap = snap => {
    if (!snap.me) return;
    pending = pending.filter(p => p.s > snap.me.ack);
    if (snap.ph === 'drop') { setPhys(me, snap.me.phys); return; }
    snaps++;
    const was = { x: me.x, z: me.z };
    setPhys(me, snap.me.phys);
    for (const p of pending) stepMech(me, p.inp, 1 / 30, M.T, W, []);
    const err = Math.hypot(me.x - was.x, me.z - was.z); worst = Math.max(worst, err); if (err > 0.05) fixes++;
  };
  a.inbox.length = 0;
  const angle = i => Math.floor(i / 60) * 1.3;              // turn every two seconds, like someone steering round a block
  step(16, i => {
    const inp = { mx: Math.cos(angle(i)), mz: Math.sin(angle(i)), boost: i % 90 < 30 };
    const s = ++seq; pending.push({ s, inp }); if (M.phase !== 'drop') stepMech(me, inp, 1 / 30, M.T, W, []);
    held.push({ t: 'in', s, i: packInput(inp) });
    // a jittery line: sometimes nothing for a few steps, then a burst
    if (i % 7 !== 3 && i % 11 !== 5) { for (const m of held) a.send(m); held = []; }
    for (const m of a.inbox.splice(0)) if (m.t === 's') onSnap(m);
  });
  console.log(`   ${snaps} snapshots, ${fixes} visible corrections, worst ${worst.toFixed(3)} tiles`);
  assert.ok(snaps > 150);
  assert.ok(fixes <= snaps * 0.05, `${fixes} corrections in ${snaps} snapshots`);
});

test('a long mission lost in co-op: the host launches it again from the checkpoint, and every mirror builds the same', () => {
  const { a, b, code, step, room } = lobbyOfTwo('m12-long-night');
  a.send({ t: 'start' }); a.send({ t: 'loaded' }); b.send({ t: 'loaded' });
  step(6);
  let S = room(code).S;
  const lot = S.world.lots.find(l => l.recipe && l.solid); lot.hp = 1; lot.stage = 2;
  for (const o of S.objectives) if (!o.optional) o.done = true;
  step(0.5);
  assert.equal(S.stage, 1);
  for (const m of S.mechs) { m.hp = 0; m.down = true; m.downT = 0; }
  step(3);
  assert.equal(a.results.length, 1); assert.ok(!a.results[0].result.won);
  assert.equal(a.room.pick.checkpoint.label, 'Break the siege guns');
  b.send({ t: 'ready', on: true });
  a.send({ t: 'start', fromCheckpoint: true });
  S = room(code).S;
  assert.equal(S.stage, 1, 'starts at the second part');
  assert.equal(S.world.lots[lot.i].stage, 2, 'with the city as it was');
  for (const c of [a, b]) { assert.equal(c.M.stage, 1); assert.deepEqual(c.M.world.lots.map(l => l.stage), S.world.lots.map(l => l.stage)); }
  // picking another mission forgets the checkpoint
  a.send({ t: 'end' }); a.send({ t: 'pick', story: 'm01-drop-zone' });
  assert.equal(a.room.pick.checkpoint, null);
});

test('versus in a room: both browsers see the same sides, and the score reaches them', () => {
  const { a, b, code, step, room } = lobbyOfTwo('v01-crossfire');
  a.send({ t: 'start' }); a.send({ t: 'loaded' }); b.send({ t: 'loaded' });
  step(4);
  const S = room(code).S;
  assert.deepEqual(S.mechs.map(m => m.team), ['red', 'blue']);
  for (const c of [a, b]) assert.deepEqual(c.M.mechs.map(m => m.team), ['red', 'blue']);
  const blue = S.mechs[1]; blue.hp = 0; blue.down = true; blue.downT = 0;
  step(0.5);
  for (const c of [a, b]) assert.equal(c.M.versus.score.red, 1);
});
