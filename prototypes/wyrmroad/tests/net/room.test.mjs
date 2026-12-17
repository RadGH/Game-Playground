// Online rooms through the real hub with fake sockets and a fake clock, and browser sessions running the real browser
// code (session.js + mirror.js + snap.js): make a room, join by code, bring heroes, the host's chapter, the ready check
// and the intro scene, play the first fight with one player's inputs and one client-side bot, the browser's mirror
// equal to the server, presses never dropped, drop out (a bot plays the hero), back to the same seat, join mid-chapter
// (walks in at the next fight), host tools, host moves on, a lost chapter retried from the last fight, the step cost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, playing, heroOf, chase, data, T } from './harness.mjs';
import { packInput, STEP_HZ } from '../../js/net/protocol.js';
import { createBrawl, step, spawnFoe } from '../../js/sim/brawl.js';
import { starterGear } from '../../js/sim/items.js';

const VIEW = { G: ['camX', 'phase', 'secI', 'ch', 'quakeT', 't', 'over', 'outcome'],
  hero: 'id pid name cls level xp gear preset x y z px py pz dir state anim hp max charge chargeMax lives pickup invT buffs spell counterT reviveT downClock gold'.split(' '),
  foe: 'id kind side team name boss x y z px py pz dir state anim hp max invT freezeT burnT'.split(' ') };

/** Run the room: Ann's inputs come from `inputA(i)`, Ben's from the client-side bot; both sessions tick every step. */
function drive(env, a, b, sec, inputA) {
  const evA = [], evB = [];
  env.run(sec, i => {
    const ia = inputA ? inputA(i) : {};
    evA.push(...a.session.tick(1 / STEP_HZ, { [a.session.localPids[0]]: ia }).events);
    const myB = b.starts.at(-1).heroId;
    evB.push(...b.session.tick(1 / STEP_HZ, { [b.session.localPids[0]]: chase(b.session.G, myB, i) }).events);
  });
  return { evA, evB };
}

test('a room: make, join by code, heroes, the host picks from their own chapters, ready check, intro scene, play', async () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' });
  const code = a.room.code;
  assert.match(code, /^[A-HJ-NP-Z]{4}$/);
  b.send({ t: 'join', code: code.toLowerCase() });
  assert.equal(b.room.code, code);
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann', { story: { reached: 1 } }) });
  b.send({ t: 'me', hero: heroOf('warden', 'Ben', { story: { reached: 7 } }) });
  assert.deepEqual(a.room.pickable, ['millbrook', 'thornwood'], "the host's unlocked chapters, not the guest's");
  a.send({ t: 'pick', chapter: 'saltmere' });
  assert.ok(a.errs.some(e => e.code === 'pick'), 'a chapter the host has not reached is refused');
  b.send({ t: 'pick', chapter: 'millbrook' });
  assert.equal(env.room(code).pick, 'thornwood', 'only the host picks (default: the furthest chapter)');
  a.send({ t: 'pick', chapter: 'millbrook' });
  b.send({ t: 'start' }); assert.equal(env.room(code).phase, 'lobby', 'only the host starts');
  a.send({ t: 'start' });
  assert.equal(env.room(code).phase, 'ready');
  assert.ok(a.room.left > 20 && a.room.left <= 25, 'a 25 s ready check');
  b.send({ t: 'ready', on: true });
  assert.equal(env.room(code).phase, 'intro');
  assert.equal(a.scenes.at(-1).id, 'ch1_intro'); assert.equal(b.scenes.at(-1).id, 'ch1_intro');
  a.send({ t: 'ready', on: true });
  assert.equal(env.room(code).phase, 'intro', 'waits for everyone to skip');
  env.run(61);
  assert.equal(env.room(code).phase, 'play', 'a scene ends by itself after 60 s');
  assert.equal(a.starts.length, 1); assert.equal(b.starts.length, 1);
  assert.equal(a.starts[0].roster.length, 2);
});

test('the ready check goes on without someone who never answers (25 s)', () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' }); b.send({ t: 'join', code: a.room.code });
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann') }); b.send({ t: 'me', hero: heroOf('duelist', 'Ben') });
  a.send({ t: 'start' });
  env.run(20); assert.equal(env.room(a.room.code).phase, 'ready');
  env.run(6); assert.equal(env.room(a.room.code).phase, 'intro');
});

test('playing: inputs move your hero on the server, the browser mirror equals the server, the first fight is won', async () => {
  const env = setup();
  const { a, b, R } = await playing(env);
  const hA = R.G.heroes.find(h => h.pid === a.starts[0].you), x0 = hA.x;
  const { evA } = drive(env, a, b, 1.5, () => ({ mx: 1 }));
  assert.ok(hA.x > x0 + 4, `walked ${hA.x - x0}`);
  // own hero drawn where the server has it (prediction folded in), others ~100 ms behind
  const mine = a.session.G.heroes.find(h => h.id === hA.id);
  assert.ok(Math.abs(mine.x - hA.x) < 0.5, `own hero drawn at ${mine.x} vs server ${hA.x}`);
  // play on to the end of the first fight: Ann attacks what's in front, Ben is a client-side bot
  let cleared = false;
  const ev = [];
  for (let n = 0; n < 40 && !cleared; n++) {
    const r = drive(env, a, b, 2, i => chase(a.session.G, hA.id, i));
    ev.push(...r.evA);
    cleared = ev.some(e => e.type === 'sectionClear' && e.section === 0);
  }
  assert.ok(evA.length + ev.length > 0);
  assert.ok(ev.some(e => e.type === 'fight'), 'the fight started');
  assert.ok(ev.some(e => e.type === 'kill'), 'foes fell');
  assert.ok(cleared, 'the first fight was won');
  assert.ok(ev.some(e => e.type === 'move' && e.id === hA.id), "Ann's own swings came back as move events");
  // loot is private: Ann never sees Ben's
  const pidB = b.starts[0].you;
  assert.ok(!a.inbox.some(m => m.t === 'e' && m.ev.some(e => e.type === 'loot' && e.pid === pidB)), "Ann never gets Ben's loot");
  // the mirror: every hero and foe in the same place with the same health and state as the server (right after a snapshot)
  while (R.stats.steps % 3 !== 0) env.run(1 / 60);
  for (const c of [a, b]) {
    const L = c.session.mirror.latest;
    assert.equal(L.heroes.size, R.G.heroes.length);
    for (const h of R.G.heroes) { const m = L.heroes.get(h.id); assert.ok(Math.abs(m.x - h.x) < 0.01 && Math.abs(m.z - h.z) < 0.01, 'hero position'); assert.equal(m.hp, Math.round(h.hp)); assert.equal(m.state, h.state); assert.equal(m.level, h.level); assert.equal(m.lives, h.lives); }
    // R10: the heroes the view draws are heroes (side 'hero' — the renderer picks the Tabard body by it), on every device
    for (const h of c.session.G.heroes) { assert.equal(h.side, 'hero', 'a mirrored hero is drawn as a hero'); assert.equal(h.team, 0); }
    assert.equal(L.foes.size, R.G.foes.length, 'foe count');
    for (const f of R.G.foes) { const m = L.foes.get(f.id); assert.ok(m, 'foe ' + f.id); assert.ok(Math.abs(m.x - f.x) < 0.01 && Math.abs(m.z - f.z) < 0.01 && Math.abs(m.y - f.y) < 0.01, 'foe position'); assert.equal(m.hp, Math.round(f.hp)); assert.equal(m.state, f.state); assert.equal(m.anim, f.anim); }
    assert.equal(L.props.size, R.G.props.length, 'props');
    assert.ok(Math.abs(L.camX - R.G.camX) < 0.01); assert.equal(L.phase, R.G.phase); assert.equal(L.secI, R.G.secI);
    // the view state has every field the renderer and HUD read (docs/ARCH.md)
    const G = c.session.G;
    for (const k of VIEW.G) assert.ok(k in G, 'G.' + k);
    for (const h of G.heroes) for (const k of VIEW.hero) assert.ok(k in h, 'hero.' + k);
    for (const f of G.foes) for (const k of VIEW.foe) assert.ok(k in f, 'foe.' + k);
  }
  const perSec = a.bytes / (R.stats.steps / 60);
  console.log(`   ~${(perSec / 1024).toFixed(1)} KB/s per player before compression; ${a.session.netStats.corrections} corrections of the own hero`);
  assert.ok(perSec < 40 * 1024);
});

test('a press is never dropped: a tap sent while the line is bunched up still swings', async () => {
  const env = setup();
  const { a, b, R } = await playing(env);
  const pid = a.starts[0].you, h = R.G.heroes.find(x => x.pid === pid);
  env.run(0.5);
  // ten steps' worth of inputs arrive at once, the tap in the oldest one
  const batch = []; for (let i = 0; i < 10; i++) batch.push(packInput(i === 0 ? { attack: true } : {}));
  for (let i = 0; i < 5; i++) a.send({ t: 'in', s: 1000 + i * 2, i: batch.slice(i * 2, i * 2 + 2) });
  const moves = [];
  env.run(0.2, () => { for (const m of a.inbox.splice(0)) if (m.t === 'e') moves.push(...m.ev.filter(e => e.type === 'move' && e.id === h.id)); });
  assert.ok(moves.length >= 1, 'the tap became a swing');
  void b;
});

test('drop out: a bot plays your hero; back with the same token: same seat, same hero', async () => {
  const env = setup();
  const { a, b, R } = await playing(env);
  drive(env, a, b, 1, () => ({ mx: 1 }));
  const pidB = b.starts[0].you, hB = R.G.heroes.find(h => h.pid === pidB);
  b.drop();
  assert.equal(hB.ctrl, 'bot', 'a bot plays the hero while they are gone');
  assert.ok(a.room.seats.find(s => s.pid === pidB).away, 'the seat shows Away');
  env.run(30, () => a.session.tick(1 / 60, {}));
  assert.ok(R.seats.some(s => s.pid === pidB), 'the seat is kept (90 s)');
  b.rejoin();
  assert.equal(b.room.you, pidB, 'same seat');
  assert.equal(b.starts.at(-1).heroId, hB.id, 'same hero');
  await b.load();
  env.run(0.1);
  assert.equal(hB.ctrl, 'player', 'the bot hands the hero back');
  assert.ok(b.session.mirror.latest.foes.size === R.G.foes.length, 'a full picture first');
});

test('away too long: after 90 s the hero leaves and the seat frees', async () => {
  const env = setup();
  const { a, b, R } = await playing(env);
  const pidB = b.starts[0].you, hB = R.G.heroes.find(h => h.pid === pidB);
  b.drop();
  env.run(92);
  assert.ok(!R.seats.some(s => s.pid === pidB));
  assert.equal(hB.state, 'gone');
  assert.ok(a.inbox.some(m => m.t === 'e' && m.ev.some(e => e.type === 'gone' && e.pid === pidB && e.left)), 'everyone is told');
});

test('join mid-chapter: you watch, and your hero walks in when the next fight starts', async () => {
  const env = setup();
  const { a, b, code, R } = await playing(env);
  const c = env.client('Cal');
  c.send({ t: 'join', code });
  c.send({ t: 'me', hero: heroOf('duelist', 'Cal') });
  assert.equal(c.starts.at(-1).dropIn, true, 'gets the chapter to watch');
  const s = await c.load();
  assert.equal(R.G.heroes.length, 2);
  // walk everyone on to the first fight
  let joined = null;
  c.net.on('joined', m => { joined = m; });
  for (let n = 0; n < 20 && !joined; n++) { drive(env, a, b, 1, () => ({ mx: 1 })); }
  assert.ok(joined, 'told when the hero is in');
  assert.equal(R.G.heroes.length, 3);
  assert.equal(R.G.phase, 'fight');
  env.run(0.2, () => s.tick(1 / 60, {}));
  assert.ok(!s.waiting, 'the session has its hero now');
  assert.ok(s.G.heroes.some(h => h.id === joined.heroId));
});

test('host tools: remove (stays out), vote to remove, pass host, host leaves → the next person is host', () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben'), c = env.client('Cal'), d = env.client('Dee');
  a.send({ t: 'create' }); const code = a.room.code;
  for (const x of [b, c, d]) x.send({ t: 'join', code });
  const e = env.client('Eve'); e.send({ t: 'join', code });
  assert.ok(e.errs.some(m => m.code === 'full'), 'four seats');
  const pid = x => x.room.you;
  // only the host removes; a guest asking to is ignored
  b.send({ t: 'kick', pid: pid(c) }); assert.equal(env.room(code).seats.length, 4);
  a.send({ t: 'kick', pid: pid(d) });
  assert.equal(env.room(code).seats.length, 3);
  assert.ok(d.inbox.some(m => m.t === 'kicked'));
  d.connect(); d.send({ t: 'join', code });
  assert.ok(d.errs.some(m => m.code === 'kicked'), 'a removed player stays out');
  // vote: most of the others must agree
  b.send({ t: 'vote', pid: pid(c) }); assert.equal(env.room(code).seats.length, 3, 'one vote of two is not enough');
  a.send({ t: 'vote', pid: pid(c) }); assert.equal(env.room(code).seats.length, 2);
  // pass host, then the host leaves
  a.send({ t: 'host', pid: pid(b) }); assert.equal(b.room.host, pid(b));
  b.send({ t: 'leave' }); assert.equal(a.room.host, pid(a), 'host moves on to the next person');
});

test('the host leaves mid-chapter: the next person is host and the chapter goes on', async () => {
  const env = setup();
  const { a, b, R } = await playing(env);
  a.send({ t: 'leave' });
  assert.equal(b.room.host, b.room.you);
  assert.equal(R.phase, 'play');
  drive(env, { session: { tick: () => ({ events: [] }), localPids: ['x'] } }, b, 1);
  assert.equal(R.G.heroes.find(h => h.pid === a.starts[0].you).state, 'gone');
});

test('a lost chapter: the host retries from the last fight (or takes everyone back to the room)', async () => {
  const env = setup();
  const { a, b, R } = await playing(env);
  drive(env, a, b, 0.5, () => ({ mx: 1 }));
  for (const h of R.G.heroes) { h.lives = 0; h.state = 'gone'; }
  env.run(0.1);
  assert.equal(R.phase, 'lost');
  assert.deepEqual(a.overs.at(-1), { t: 'over', outcome: 'lost' });
  b.send({ t: 'retry', on: true }); assert.equal(R.phase, 'lost', 'only the host decides');
  a.send({ t: 'retry', on: true });
  assert.equal(R.phase, 'play');
  assert.equal(a.starts.at(-1).section, a.room.lost?.section ?? 0);
  for (const h of R.G.heroes) { h.lives = 0; h.state = 'gone'; }
  env.run(0.1);
  a.send({ t: 'retry', on: false });
  assert.equal(R.phase, 'results');
  assert.equal(a.results.at(-1).result.outcome, 'lost');
  a.send({ t: 'back' }); assert.equal(R.phase, 'lobby');
});

test('a won chapter: the closing scene, then results with each player\'s share, then the room', async () => {
  const env = setup();
  const { a, b, R } = await playing(env);
  R.G.over = true; R.G.outcome = 'won';
  env.run(1 / 60);
  assert.equal(R.phase, 'outro');
  assert.equal(a.scenes.at(-1).id, 'ch1_outro');
  a.send({ t: 'ready', on: true }); b.send({ t: 'ready', on: true });
  assert.equal(R.phase, 'results');
  const res = a.results.at(-1).result;
  assert.equal(res.outcome, 'won'); assert.equal(res.next, 'thornwood'); assert.equal(res.players.length, 2);
  env.run(46); assert.equal(R.phase, 'lobby', 'results close by themselves');
});

test('the last chapter: the host chooses the ending and everyone sees it', async () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' }); b.send({ t: 'join', code: a.room.code });
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann', { level: 10, xp: data.classes.levels[9], story: { reached: 7 } }) });
  b.send({ t: 'me', hero: heroOf('arcanist', 'Ben') });
  a.send({ t: 'pick', chapter: 'crownhollow' }); a.send({ t: 'start' }); b.send({ t: 'ready', on: true });
  a.send({ t: 'ready', on: true }); b.send({ t: 'ready', on: true });
  const R = env.room(a.room.code);
  a.send({ t: 'loaded' }); b.send({ t: 'loaded' });
  R.G.over = true; R.G.outcome = 'won'; env.run(1 / 60);
  assert.equal(R.phase, 'outro'); assert.ok(a.room.scene.choice, 'a choice');
  b.send({ t: 'ending', id: 'hold' }); assert.equal(a.room.scene.id, 'ch6_outro', 'only the host chooses');
  a.send({ t: 'ending', id: 'free' });
  assert.equal(b.scenes.at(-1).id, 'end_free');
  a.send({ t: 'ready', on: true }); b.send({ t: 'ready', on: true });
  assert.equal(a.results.at(-1).result.ending, 'free');
});

test('rate limits and junk: floods are cut, bad frames are dropped and counted', () => {
  const env = setup();
  const a = env.client('Ann');
  for (let i = 0; i < 50; i++) a.send({ t: 'rooms' });
  assert.ok(env.hub.status().limited > 40);
  const before = env.hub.status().bad;
  a.conn.message('not json'); a.conn.message(JSON.stringify({ t: 'create', public: true, evil: 1 })); a.conn.message(JSON.stringify({ t: 'nope' }));
  a.conn.message(JSON.stringify({ t: 'in', s: 1, i: new Array(20).fill([0, 0, 0]) })); a.conn.message('x'.repeat(20000));
  assert.equal(env.hub.status().bad - before, 5);
  assert.equal(env.hub.rooms.size, 0);
});

test('public rooms are listed (players + chapter), invite-only ones are not', () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben'), c = env.client('Cal');
  a.send({ t: 'create', public: true }); a.send({ t: 'me', hero: heroOf('vanguard', 'Ann') });
  b.send({ t: 'create' });
  c.send({ t: 'rooms' });
  const list = c.inbox.filter(m => m.t === 'rooms').at(-1).list;
  assert.equal(list.length, 1);
  assert.equal(list[0].code, a.room.code); assert.equal(list[0].host, 'Ann'); assert.equal(list[0].players, 1); assert.equal(list[0].chapter, data.chapters.chapters.find(c => c.id === data.acts.routes.act1[2]).name, "the host's furthest chapter until they pick");
});

test('the step cost: 4 heroes and 14 foes', () => {
  const cls = ['vanguard', 'duelist', 'arcanist', 'warden'];
  const G = createBrawl({ data, T, chapter: 'saltmere', seed: 3, heroes: cls.map((c, i) => ({ pid: 'p' + i, cls: c, level: 6, gear: starterGear(data.items, c), ctrl: 'bot' })) });
  const kinds = Object.keys(data.enemies.foes);
  for (let i = 0; i < 14; i++) spawnFoe(G, kinds[i % kinds.length], G.camX + 2 + (i % 7), -2 + (i % 5));
  for (let i = 0; i < 120; i++) step(G, {});
  const n = 1800, t0 = performance.now();
  for (let i = 0; i < n; i++) { step(G, {}); if (G.foes.filter(f => f.team === 1 && f.state !== 'dead').length < 10) spawnFoe(G, kinds[i % kinds.length], G.camX + 5, 0); }
  const ms = (performance.now() - t0) / n;
  console.log(`   one step with 4 heroes + ~14 foes: ${ms.toFixed(3)} ms (budget at 60 steps/s: 16.7 ms)`);
  assert.ok(ms < 2, `${ms} ms`);
});

test('a guest who said Ready in the room stays ready: the host\'s Start goes straight on (repro: the room never started)', () => {
  const env = setup();
  const a = env.client('Ann'), b = env.client('Ben');
  a.send({ t: 'create' }); b.send({ t: 'join', code: a.room.code });
  assert.equal(a.room.seats.length, 2, "the host's list shows the guest at once");
  a.send({ t: 'me', hero: heroOf('vanguard', 'Ann') }); b.send({ t: 'me', hero: heroOf('arcanist', 'Ben') });
  b.send({ t: 'ready', on: true });
  assert.ok(a.room.seats.find(s => s.name === 'Ben').ready, 'the host sees Ben ready');
  a.send({ t: 'start' });
  assert.equal(env.room(a.room.code).phase, 'intro', 'no second ready check when everyone is ready');
});
