// The board's round-5 rules: new spaces (duck pond, dice duel, bumper cart), the Fair Bulletin, every Wheel of
// Whatever result, and the bonus ribbons at the end. Driven straight through createBoardMatch on a pretend clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoardMatch, BOARD, LAST_CALL } from '../js/sim/board.js';
import { makeRng } from '../js/shared/rng.js';

const def = JSON.parse(readFileSync(new URL('../data/boards/fairground.json', import.meta.url)));
const chance = JSON.parse(readFileSync(new URL('../data/chance.json', import.meta.url)));

function match(n = 3, seed = 4, ch = chance) {
  const evs = [];
  const B = createBoardMatch({ def, chance: ch, order: Array.from({ length: n }, (_, i) => i + 1), rng: makeRng(seed), names: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' }, emit: e => evs.push(e) });
  return { B, evs };
}
/** Play rounds with nobody tapping (the timers roll and answer): must always finish and keep the numbers sane. */
function playRounds(B, rounds, t0 = 0) {
  let t = t0;
  for (let r = 1; r <= rounds; r++) { B.beginRound(t, r, rounds); for (let i = 0; i < 4000 && !B.roundDone; i++) { t += 50; B.tick(t); } assert.ok(B.roundDone, `round ${r} finished`); }
  return t;
}

test('every chance event and bulletin has a known effect and fills its text', () => {
  const known = new Set(['item', 'tickets', 'all', 'steal', 'give', 'robin', 'swap', 'move', 'ribbon', 'boost', 'pinata', 'tax', 'lowest', 'tobooth', 'allmove', 'flip', 'shuffle', 'ribbonother', 'tostart', 'treat', 'swaptickets']);
  for (const e of chance.events) assert.ok(known.has(e.do), e.id);
  assert.ok(chance.events.length >= 25 && chance.bulletins.length >= 8);
  for (const e of chance.events) for (let n = 1; n <= 4; n++) {         // each effect alone, 1-4 players
    const { B, evs } = match(n, 7, { events: [e] });
    B.S.tickets[1] = 12; B.S.tickets[2] = 3;
    B.beginRound(0); B.roll(1, 0, 2); let t = 0; while (B.S.sub !== 'fx' && t < 20000) { t += 50; B.tick(t); }
    const fx = evs.filter(x => x.ev === 'fx').pop();
    if (B.byId.get(B.S.pos[1]).type !== 'chance') continue;              // (landed elsewhere: the effect never ran)
    assert.ok(fx.text && !fx.text.includes('{'), `${e.id}: ${fx.text}`);
    for (const p of B.S.order) { assert.ok(B.S.tickets[p] >= 0); assert.ok(B.byId.has(B.S.pos[p]), `${e.id} pos`); }
  }
});

test('whole matches with the timers answering: 1-4 players, many seeds, nothing breaks', () => {
  for (let n = 1; n <= 4; n++) for (let seed = 1; seed <= 25; seed++) {
    const { B, evs } = match(n, seed);
    playRounds(B, 5);
    for (const p of B.S.order) { assert.ok(Number.isInteger(B.S.tickets[p]) && B.S.tickets[p] >= 0); assert.ok(B.byId.has(B.S.pos[p])); }
    for (const e of evs) if (e.text) assert.ok(!e.text.includes('{') && !e.text.includes('undefined') && !e.text.includes('NaN'), e.text);
    const aw = B.bonus({ 1: 2 });
    assert.ok(aw.length <= 2);
    if (n === 1) assert.equal(aw.length, 0);
    for (const a of aw) assert.ok(a.pids.length >= 1 && a.pids.length < n && a.value > 0);
  }
});

test('the Moonlit Pier: whole matches, ghosts send you somewhere real on the loop', () => {
  const pier = JSON.parse(readFileSync(new URL('../data/boards/pier.json', import.meta.url)));
  for (let n = 1; n <= 4; n++) for (let seed = 1; seed <= 15; seed++) {
    const evs = [];
    const B = createBoardMatch({ def: pier, chance, order: Array.from({ length: n }, (_, i) => i + 1), rng: makeRng(seed), names: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' }, emit: e => evs.push(e) });
    playRounds(B, 5);
    for (const p of B.S.order) assert.ok(B.byId.has(B.S.pos[p]));
    for (const e of evs) if (e.text) assert.ok(!e.text.includes('{') && !e.text.includes('undefined'), e.text);
  }
  assert.ok(pier.spaces.filter(s => s.type === 'ghost').length >= 3);
});

test('the bulletin: none in round 1, one from round 2, Last Call in the last round (doubles a ticket stand)', () => {
  const { B, evs } = match(2, 3);
  B.beginRound(0, 1, 3); assert.equal(evs.filter(e => e.ev === 'bulletin').length, 0);
  let t = playRounds(B, 0); B.S.roundDone = true;
  B.beginRound(100000, 2, 3); assert.equal(evs.filter(e => e.ev === 'bulletin').length, 1); assert.equal(B.S.sub, 'bulletin');
  B.beginRound(200000, 3, 3); const last = evs.filter(e => e.ev === 'bulletin').pop(); assert.equal(last.id, LAST_CALL.id);
  B.S.sub = 'roll'; B.S.pid = 1; const pos = B.S.pos[1] = 's0', before = B.S.tickets[1];
  B.roll(1, 200000, 1); let tt = 200000; while (B.S.sub !== 'fx' && tt < 230000) { tt += 50; B.tick(tt); }
  assert.equal(B.S.tickets[1] - before, BOARD.TICKET * 2, 's1 is a ticket stand: Last Call pays double');
});

test('duck pond: three prizes, the pick pays; the timer picks the first duck', () => {
  const { B, evs } = match(2, 5);
  const duckAt = def.spaces.find(s => s.type === 'duck').id, prev = def.spaces.find(s => s.next[0] === duckAt).id;
  B.beginRound(0); B.S.pos[1] = prev; const before = B.S.tickets[1];
  B.roll(1, 0, 1); let t = 0; while (B.S.sub !== 'ask' && t < 10000) { t += 50; B.tick(t); }
  assert.equal(B.S.ask.kind, 'duck'); const prizes = B.S.ask.prizes.slice(); assert.equal(prizes.length, 3);
  B.choose(1, 2, t);
  assert.equal(B.S.tickets[1] - before, prizes[2]);
  assert.ok(evs.some(e => e.kind === 'duck' && e.pick === 2));
});

test('dice duel moves tickets from the lower roll to the higher; golden die rolls two dice', () => {
  for (let seed = 1; seed < 30; seed++) {
    const { B, evs } = match(2, seed);
    const duelAt = def.spaces.find(s => s.type === 'duel').id, prev = def.spaces.find(s => s.next[0] === duelAt).id;
    B.beginRound(0); B.S.pos[1] = prev; B.S.tickets[1] = 10; B.S.tickets[2] = 10;
    B.roll(1, 0, 1); let t = 0; while (B.S.sub !== 'fx' && t < 10000) { t += 50; B.tick(t); }
    const fx = evs.filter(e => e.ev === 'fx').pop(); assert.equal(fx.kind, 'duel');
    const [a, b] = fx.dice;
    if (a > b) assert.deepEqual([B.S.tickets[1], B.S.tickets[2]], [14, 6]); else if (a < b) assert.deepEqual([B.S.tickets[1], B.S.tickets[2]], [6, 14]); else assert.deepEqual([B.S.tickets[1], B.S.tickets[2]], [11, 11]);
  }
  const { B, evs } = match(2, 9); B.beginRound(0); B.S.boost[1] = 'gold'; B.roll(1, 0);
  const r = evs.find(e => e.ev === 'rolled'); assert.equal(r.dice.length, 2); assert.equal(r.n, r.dice[0] + r.dice[1]);
});

test('bonus ribbons: given to the leader of a stat, ties share, everyone tied = none', () => {
  const { B } = match(3, 2);
  B.S.stats[1].earned = 9; B.S.stats[2].earned = 9; B.S.stats[3].earned = 1;
  for (const k of ['walked', 'lost', 'duels', 'chance']) for (const p of [1, 2, 3]) B.S.stats[p][k] = 0;
  const aw = B.bonus({});
  assert.equal(aw.length, 1); assert.deepEqual(aw[0].pids, [1, 2]); assert.equal(B.S.ribbons[1], 1); assert.equal(B.S.ribbons[3], 0);
});

// ---- round 9: move cards (live report #16)
function cardMatch(n = 3, seed = 4) {
  const evs = [];
  const B = createBoardMatch({ def, chance, order: Array.from({ length: n }, (_, i) => i + 1), rng: makeRng(seed), names: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' }, emit: e => evs.push(e), moves: 'cards' });
  return { B, evs };
}
test('move cards: everyone holds a full hand; playing a card walks exactly that and deals a fresh one', () => {
  const { B, evs } = cardMatch(3, 9);
  for (const p of [1, 2, 3]) { assert.equal(B.S.hands[p].length, BOARD.HAND); assert.ok(B.S.hands[p].every(n => n >= 1 && n <= 6)); }
  B.beginRound(0); assert.equal(B.S.pid, 1);
  assert.equal(B.roll(1, 0), false, 'no dice in card mode');
  const want = B.S.hands[1][2];
  assert.ok(B.playCard(1, 2, 0));
  const ev = evs.find(e => e.ev === 'rolled'); assert.equal(ev.card, want); assert.equal(ev.n, want); assert.equal(B.S.hands[1].length, BOARD.HAND);
  assert.equal(B.playCard(1, 0, 0), false, 'one card a turn');
});
test('move cards: a mystery card comes out of a rival\'s hand, who draws a new one', () => {
  const { B, evs } = cardMatch(2, 3);
  B.beginRound(0); const before = B.S.hands[2].slice();
  assert.ok(B.playCard(1, -1, 0));
  const ev = evs.find(e => e.ev === 'rolled'); assert.equal(ev.from, 2); assert.ok(before.includes(ev.card)); assert.equal(B.S.hands[2].length, BOARD.HAND);
  const solo = cardMatch(1, 3).B; solo.beginRound(0); assert.equal(solo.playCard(1, -1, 0), false, 'nobody to draw from');
});
test('move cards: the timer plays your first card; whole matches finish; dice mode deals no hands', () => {
  for (let n = 1; n <= 4; n++) for (let seed = 1; seed <= 8; seed++) { const { B, evs } = cardMatch(n, seed); playRounds(B, 4); assert.ok(evs.some(e => e.ev === 'rolled' && e.card >= 1)); }
  const { B } = match(2, 1); assert.deepEqual(B.S.hands, {}); assert.equal(B.view().hands, undefined);
});

// ---- round 12: live events, prize cards, the toll and the cannon
const pier = JSON.parse(readFileSync(new URL('../data/boards/pier.json', import.meta.url)));
/** Land player 1 on the first space of `type` (walk 1 from the space before it) and run the clock until `until()`. */
function landOn(B, type, until, t = 0) {
  const at = def.spaces.find(s => s.type === type).id, prev = def.spaces.find(s => s.next[0] === at).id;
  B.S.pos[1] = prev; B.roll(1, t, 1);
  while (!until() && t < 60000) { t += 50; B.tick(t); }
  return t;
}
const run = (B, t, until, bots = []) => { while (!until() && t < 120000) { t += 50; for (const p of bots) { const c = B.botChoice(p, t); if (c?.t === 'choose') B.choose(p, c.i, t); } B.tick(t); } return t; };
const lastFx = evs => evs.filter(e => e.ev === 'fx').pop();

test('shared timing rules: striker bar, wheel pointer, shells, tap clean-up', async () => {
  const { strikePower, wheelSeg, shellAfter, cleanTapMs } = await import('../js/shared/board-rules.js');
  assert.equal(strikePower(0, 1000), 0); assert.equal(strikePower(500, 1000), 100); assert.equal(strikePower(1000, 1000), 0); assert.equal(strikePower(250, 1000), 50);
  assert.equal(wheelSeg(0, 100, 8), 0); assert.equal(wheelSeg(799, 100, 8), 7); assert.equal(wheelSeg(800, 100, 8), 0);
  assert.equal(shellAfter(0, [[0, 1], [1, 2]]), 2); assert.equal(shellAfter(2, [[0, 1]]), 2);
  assert.equal(cleanTapMs(9999, 1000, 4000), 1150, 'no tapping in the future'); assert.equal(cleanTapMs(-5, 1000, 4000), 0); assert.equal(cleanTapMs(NaN, 1, 1), null);
});

test('dice duel is live: both players tap, each die is shown as it is rolled, the higher takes the stake', () => {
  const { B, evs } = match(3, 12); B.beginRound(0);
  B.S.tickets[1] = 10; for (const p of [2, 3]) B.S.tickets[p] = 10;
  let t = landOn(B, 'duel', () => B.S.sub === 'event');
  const open = evs.find(e => e.ev === 'event'); assert.equal(open.kind, 'duel'); assert.equal(open.pids.length, 2); assert.equal(open.pids[0], 1);
  assert.equal(open.dice, undefined, 'the dice are not sent before they are rolled');
  const w = open.with;
  assert.equal(B.choose(2 === w ? 3 : 2, 0, t), false, 'a bystander cannot roll');
  assert.ok(B.choose(w, 0, t)); assert.equal(B.choose(w, 0, t), false, 'one roll each');
  assert.equal(evs.filter(e => e.ev === 'evin').length, 1); assert.equal(B.S.sub, 'event');
  B.choose(1, 0, t);
  const fx = (t = run(B, t, () => B.S.sub === 'fx'), lastFx(evs));
  assert.equal(fx.kind, 'duel'); const ins = evs.filter(e => e.ev === 'evin');
  assert.deepEqual(fx.dice, [ins.find(e => e.pid === 1).n, ins.find(e => e.pid === w).n], 'the result is the dice everyone saw');
  const [a, b] = fx.dice;
  if (a > b) assert.deepEqual([B.S.tickets[1], B.S.tickets[w]], [14, 6]); else if (a < b) assert.deepEqual([B.S.tickets[1], B.S.tickets[w]], [6, 14]); else assert.deepEqual([B.S.tickets[1], B.S.tickets[w]], [11, 11]);
});

test('High Striker: the power is the bar at the moment of the tap; the bell pays 8 and a prize card', () => {
  for (const [tap, want] of [[650, 100], [325, 50], [60, 9]]) {
    const { B, evs } = match(2, 3); B.beginRound(0); B.S.tickets[1] = 0;
    let t = landOn(B, 'striker', () => B.S.sub === 'event');
    const open = evs.find(e => e.ev === 'event' && e.kind === 'striker'); assert.equal(open.period, BOARD.STRIKE_PERIOD);
    t += 700; assert.ok(B.choose(1, tap, t));
    assert.equal(evs.find(e => e.ev === 'evin').power, want);
    t = run(B, t, () => B.S.sub === 'fx'); const fx = lastFx(evs);
    assert.equal(fx.power, want);
    const tier = chance.board.striker.find(x => want >= x.min);
    assert.equal(B.S.tickets[1], tier.n);
    if (tier.item) { assert.ok(fx.item); assert.equal(B.S.items[1].length, 1); assert.equal(B.S.stats[1].bells, 1); } else assert.equal(B.S.items[1].length, 0);
  }
  const { B } = match(2, 3); B.beginRound(0); let t = landOn(B, 'striker', () => B.S.sub === 'event');
  assert.ok(B.choose(1, 99999, t)); assert.ok(B.S.ev.inp[1] <= 25, 'a tap from the future counts as now (+ a little slack)');
});

test('Wheel of Whatever: eight segments, the tap stops it, and the segment it stopped on happens', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { B, evs } = match(3, seed); B.beginRound(0);
    let t = 0; B.roll(1, 0, 2); t = run(B, t, () => B.S.sub === 'event');
    const open = evs.find(e => e.ev === 'event'); assert.equal(open.kind, 'wheel'); assert.equal(open.segs.length, BOARD.WHEEL_SEGS);
    assert.ok(open.segs.every(s => s.label && s.label !== '?'), 'every segment has a label');
    assert.equal(new Set(open.segs.map(s => s.id)).size, BOARD.WHEEL_SEGS, 'all different');
    const ms = 500 + seed * 37; t += 1500; B.choose(1, ms, t);
    const seg = Math.floor(ms / BOARD.WHEEL_SEG_MS) % BOARD.WHEEL_SEGS;
    assert.equal(evs.find(e => e.ev === 'evin').seg, seg);
    t = run(B, t, () => B.S.sub === 'fx'); const fx = lastFx(evs);
    assert.equal(fx.kind, 'chance'); assert.equal(fx.id, open.segs[seg].id); assert.equal(fx.seg, seg);
  }
});

test('Shell Game: hide, everyone watches the shuffle, the rival guesses; right or wrong moves the stake', () => {
  for (const right of [true, false]) {
    const { B, evs } = match(2, 8); B.beginRound(0); B.S.tickets[1] = 10; B.S.tickets[2] = 10;
    let t = landOn(B, 'shell', () => B.S.sub === 'event');
    assert.equal(B.S.ev.stage, 'hide'); assert.equal(B.choose(2, 0, t), false, 'only the lander hides the pea');
    B.choose(1, 1, t);
    const sh = evs.find(e => e.ev === 'event' && e.stage === 'shuffle'); assert.equal(sh.pea, 1); assert.equal(sh.swaps.length, BOARD.SHELL_SWAPS);
    t = run(B, t, () => B.S.ev?.stage === 'guess');
    assert.equal(B.choose(1, 0, t), false, 'the hider does not guess');
    const { shellAfter } = { shellAfter: (p, sw) => { for (const [a, b] of sw) { if (p === a) p = b; else if (p === b) p = a; } return p; } };
    const end = shellAfter(1, sh.swaps);
    B.choose(2, right ? end : (end + 1) % 3, t);
    t = run(B, t, () => B.S.sub === 'fx'); const fx = lastFx(evs);
    assert.equal(fx.right, right); assert.equal(fx.pea, end);
    assert.deepEqual([B.S.tickets[1], B.S.tickets[2]], right ? [7, 13] : [13, 7]);
  }
});

test('Steal or Share: every pair of answers pays what the card says; picks stay secret until both are in', () => {
  const { pot, both } = chance.board.pact;
  for (const [a, b, ta, tb] of [[0, 0, pot / 2, pot / 2], [1, 0, pot, 0], [0, 1, 0, pot], [1, 1, both, both]]) {
    const { B, evs } = match(2, 2); B.beginRound(0); B.S.tickets[1] = 10; B.S.tickets[2] = 10;
    let t = landOn(B, 'pact', () => B.S.sub === 'event');
    B.choose(1, a, t); assert.deepEqual(Object.keys(evs.find(e => e.ev === 'evin')).sort(), ['auto', 'ev', 'kind', 'locked', 'pid'], 'no pick in the broadcast');
    B.choose(2, b, t); t = run(B, t, () => B.S.sub === 'fx');
    assert.deepEqual([B.S.tickets[1] - 10, B.S.tickets[2] - 10], [ta, tb], `${a}/${b}`);
    assert.deepEqual(lastFx(evs).picks, [a, b]);
  }
});

test('Tomato Toss: everyone votes, no voting for yourself, the most-hit goes back; nobody answering hits the leader', () => {
  const { B, evs } = match(4, 6); B.beginRound(0);
  let t = landOn(B, 'crowd', () => B.S.sub === 'event');
  const open = evs.find(e => e.ev === 'event'); assert.deepEqual(open.pids, [1, 2, 3, 4]);
  assert.equal(B.choose(3, open.options.indexOf(3), t), false, 'not yourself');
  const before = { ...B.S.pos };
  for (const p of [1, 2, 4]) B.choose(p, open.options.indexOf(3), t);
  B.choose(3, open.options.indexOf(2), t);
  t = run(B, t, () => B.S.sub === 'fx'); const fx = lastFx(evs);
  assert.deepEqual(fx.hit, [3]); assert.equal(fx.moved[3].length, BOARD.CROWD_BACK); assert.notEqual(B.S.pos[3], before[3]); assert.equal(B.S.pos[2], before[2]);
  // the timer: nobody votes -> each vote goes to the richest player who isn't them
  const m = match(3, 6); m.B.beginRound(0); m.B.S.tickets[2] = 40;
  run(m.B, landOn(m.B, 'crowd', () => m.B.S.sub === 'event'), () => m.B.S.sub === 'fx');
  assert.deepEqual(lastFx(m.evs).hit, [2]);
});

test('Fortune Teller: pick one of three; a prize card goes in your hand (two at most), tickets are paid', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const { B, evs } = match(2, seed); B.beginRound(0); B.S.items[1] = ['double', 'double']; const t0 = B.S.tickets[1];
    let t = landOn(B, 'fortune', () => B.S.sub === 'event');
    B.choose(1, seed % 3, t); t = run(B, t, () => B.S.sub === 'fx');
    const fx = lastFx(evs), card = fx.cards[seed % 3];
    assert.equal(fx.cards.length, 3);
    if (card.item) { assert.equal(B.S.items[1].length, BOARD.ITEMS); assert.equal(B.S.items[1].at(-1), card.item); }
    else assert.equal(B.S.tickets[1] - t0, card.tickets);
  }
});

test('prize cards: Double Die rolls two, a Whoopee Cushion charges the next rival who stops there, Express Pass rides to the booth', () => {
  { const { B, evs } = match(2, 4); B.beginRound(0); B.S.items[1] = ['double'];
    assert.equal(B.choose(2, 0, 0), false, 'not your turn'); assert.ok(B.choose(1, 0, 0)); assert.equal(B.choose(1, 0, 0), false, 'one card a turn');
    B.roll(1, 0); const r = evs.find(e => e.ev === 'rolled'); assert.equal(r.dice.length, 2); assert.deepEqual(B.S.items[1], []); }
  { const { B, evs } = match(2, 4); B.beginRound(0); B.S.items[1] = ['trap']; B.S.pos[1] = 's6';
    assert.ok(B.choose(1, 0, 0)); assert.equal(B.S.traps.s6, 1);
    B.S.sub = 'roll'; B.S.pid = 2; B.S.turn = 1; B.S.pos[2] = 's5'; B.S.tickets[2] = 10; const owner = B.S.tickets[1];
    B.roll(2, 0, 1); run(B, 0, () => B.S.sub === 'fx');
    const trap = evs.find(e => e.ev === 'fx' && e.kind === 'trap'); assert.ok(trap, 'the cushion went off');
    assert.equal(B.S.tickets[1] - owner, BOARD.TRAP); assert.equal(B.S.tickets[2], 10 - BOARD.TRAP + BOARD.TICKET, 'and then the ticket stand still pays'); assert.equal(B.S.traps.s6, undefined); }
  { const { B } = match(2, 4); B.beginRound(0); B.S.items[1] = ['trap']; assert.equal(B.choose(1, 0, 0), false, 'not on the gate'); }
  { const { B, evs } = match(2, 4); B.beginRound(0); B.S.items[1] = ['pass']; B.S.tickets[1] = 12;
    assert.ok(B.choose(1, 0, 0)); assert.equal(B.byId.get(B.S.pos[1]).type, 'booth'); assert.equal(B.S.ribbons[1], 1); assert.equal(B.S.tickets[1], 2);
    run(B, 0, () => B.S.pid === 2); assert.ok(evs.some(e => e.ev === 'item' && e.item === 'pass' && e.path.length)); }
});

test('the shortcut costs its toll (asked only when you can pay); booths buy by themselves; the cannon flies over the gate', () => {
  const fork = def.spaces.find(s => s.next.length > 1), toll = fork.toll[1];
  assert.ok(toll > 0);
  { const { B, evs } = match(2, 1); B.beginRound(0); B.S.pos[1] = fork.id; B.S.tickets[1] = toll - 1;
    B.roll(1, 0, 1); run(B, 0, () => B.S.sub === 'fx');
    assert.equal(evs.filter(e => e.ev === 'ask').length, 0, 'too poor for the shortcut: no question'); assert.equal(B.S.pos[1], fork.next[0]); }
  { const { B, evs } = match(2, 1); B.beginRound(0); B.S.pos[1] = fork.id; B.S.tickets[1] = 20;
    B.roll(1, 0, 1); let t = run(B, 0, () => B.S.sub === 'ask');
    const ask = evs.find(e => e.ev === 'ask'); assert.match(ask.options[1], new RegExp(`${toll} tickets`));
    B.choose(1, 1, t); assert.equal(B.S.pos[1], fork.next[1]); assert.ok(B.S.tickets[1] <= 20 - toll + BOARD.JACKPOT); }
  { const { B } = match(2, 1); B.beginRound(0, 2, 5); B.S.mods.toll = 0; B.S.sub = 'roll'; B.S.pid = 1; B.S.pos[1] = fork.id; B.S.tickets[1] = 0;
    B.roll(1, 0, 1); let t = run(B, 0, () => B.S.sub === 'ask'); assert.equal(B.S.sub, 'ask', 'a free shortcut is always offered'); }
  { const { B, evs } = match(2, 1); B.beginRound(0); const booth = def.spaces.find(s => s.type === 'booth'), prev = def.spaces.find(s => s.next[0] === booth.id).id;
    B.S.pos[1] = prev; B.S.tickets[1] = 15; B.roll(1, 0, 3); run(B, 0, () => B.S.sub === 'fx');
    assert.equal(B.S.ribbons[1], 1); assert.equal(evs.filter(e => e.ev === 'ask').length, 0); assert.ok(evs.some(e => e.kind === 'ribbon')); }
  for (const d of [def, pier]) {
    const cannon = d.spaces.find(s => s.type === 'cannon'), evs = [];
    const B = createBoardMatch({ def: d, chance, order: [1, 2], rng: makeRng(3), names: {}, emit: e => evs.push(e) });
    B.beginRound(0); B.S.pos[1] = d.spaces.find(s => s.next[0] === cannon.id).id; const t0 = B.S.tickets[1];
    B.roll(1, 0, 1); run(B, 0, () => B.S.sub === 'fx');
    assert.equal(B.S.pos[1], cannon.to); assert.equal(B.S.tickets[1] - t0, BOARD.LAP_BONUS, 'flew over the gate');
    assert.deepEqual(lastFx(evs).fly, [cannon.id, cannon.to]);
  }
});

test('every event answers itself when nobody taps, and a full 4-player match with bots tapping plays every event', () => {
  const seen = new Set();
  for (const d of [def, pier]) for (let seed = 1; seed <= 12; seed++) for (const moves of ['dice', 'cards']) {
    const evs = [];
    const B = createBoardMatch({ def: d, chance, order: [1, 2, 3, 4], rng: makeRng(seed), names: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' }, emit: e => evs.push(e), moves });
    let t = 0, longest = 0;
    for (let r = 1; r <= 5; r++) {
      B.beginRound(t, r, 5); let start = t, cur = B.S.pid;
      for (let i = 0; i < 6000 && !B.roundDone; i++) {
        t += 50;
        for (const p of B.S.order) { const c = B.botChoice(p, t); if (!c) continue; if (c.t === 'roll') B.roll(p, t); else if (c.t === 'card') B.playCard(p, c.i, t); else B.choose(p, c.i, t); }
        B.tick(t);
        if (B.S.pid !== cur) { if (cur != null) longest = Math.max(longest, t - start); cur = B.S.pid; start = t; }
      }
      assert.ok(B.roundDone);
    }
    assert.ok(longest <= 9500, `a turn with quick players took ${longest} ms`);
    for (const e of evs) { if (e.ev === 'event') seen.add(e.kind); if (e.ev === 'item') seen.add('item:' + e.item); if (e.kind === 'trap') seen.add('trap'); if (e.kind === 'cannon') seen.add('cannon'); }
    for (const e of evs) if (e.text) assert.ok(!/[{}]|undefined|NaN/.test(e.text), e.text);
    for (const p of B.S.order) { assert.ok(Number.isInteger(B.S.tickets[p]) && B.S.tickets[p] >= 0); assert.ok(B.byId.has(B.S.pos[p])); assert.ok(B.S.items[p].length <= BOARD.ITEMS); }
  }
  for (const k of ['duel', 'striker', 'wheel', 'shell', 'pact', 'crowd', 'fortune', 'item:double', 'item:trap', 'item:pass', 'trap', 'cannon']) assert.ok(seen.has(k), `never saw ${k}`);
});

test('a player leaving mid-event never stalls the board; the bulletin short line is there for every bulletin', () => {
  for (const b of chance.bulletins) assert.ok(b.short && b.short.length <= 22, b.id);
  assert.ok(LAST_CALL.short);
  for (const e of chance.events) assert.ok(e.short && e.short.length <= 10, e.id);
  const { B } = match(3, 12); B.beginRound(0);
  let t = landOn(B, 'duel', () => B.S.sub === 'event'); const w = B.S.ev.pub.with;
  B.dropPlayer(w); t = run(B, t, () => B.S.pid !== 1); assert.notEqual(B.S.pid, 1, 'the turn moved on');
  const m = match(3, 12); m.B.beginRound(0); t = landOn(m.B, 'duel', () => m.B.S.sub === 'event');
  m.B.dropPlayer(1); assert.equal(m.B.S.ev, null); m.B.tick(t + 50); assert.notEqual(m.B.S.pid, 1);
});
