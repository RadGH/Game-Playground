// Leaderboard Kit: joining (opt-in), runs kept until joined, remove my scores, players from before the kit, and
// shared/rgs-board.js unchanged for a game that does not use the kit. Runs against the kit's in-memory server (fake.js).
//   node --test leaderboardkit/tests/kit.test.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), clear: () => mem.clear() };
const { createLeaderboard, createConsent, createFakeApi, gridColumns, KIT_PENDING, JOIN_STATES } = await import('../js/index.js');
const { createBoard, MAX_PENDING } = await import('../../shared/rgs-board.js');

// a small game: one board per stage, measures time (quicker is better) and lost (fewer is better)
const rules = { score: (board, s) => { if (!(s.time > 0)) throw new Error('That time is not possible'); return { measures: { time: [-Math.round(s.time * 10), s.lost], lost: [-s.lost, Math.round(s.time * 10)] }, detail: s }; } };
const better = (a, b) => a.time < b.time;
const make = (o = {}) => {
  const api = o.api || createFakeApi({ rules, players: 0 });
  return { api, lb: createLeaderboard({ game: 'testgame', gameName: 'Test Game', api, autoFlush: false, better, ...o }) };
};
const run = (time, lost = 0) => ({ score: { time, lost }, version: 't1' });
beforeEach(() => mem.clear());

test('consent: never answered at first; each answer is kept per game; asked once', () => {
  const c = createConsent({ game: 'a' });
  assert.equal(c.state, 'unset'); assert.equal(c.joined, false); assert.equal(c.asked, false);
  c.markAsked(); assert.equal(c.asked, true); assert.equal(c.state, 'unset');
  c.set('joined', { from: 'prompt' }); assert.equal(createConsent({ game: 'a' }).joined, true, 'kept on the device');
  assert.equal(createConsent({ game: 'b' }).state, 'unset', 'another game is asked on its own');
  assert.throws(() => c.set('maybe'));
  assert.deepEqual(JOIN_STATES, ['unset', 'joined', 'declined', 'left']);
  localStorage.setItem('rgs.board.c.join', '{broken'); assert.equal(createConsent({ game: 'c' }).state, 'unset', 'a broken value reads as never answered');
});

test('not joined: nothing is sent, the run is kept on the device, and the prompt is due once', async () => {
  const { api, lb } = make();
  const r = await lb.submit('stage-1', run(42.5, 3));
  assert.equal(r.held, true); assert.equal(r.ask, true);
  assert.equal(api.rows.length, 0, 'nothing reached the server');
  assert.equal(lb.pending().length, 1);
  lb.markAsked();
  const r2 = await lb.submit('stage-1', run(40, 3));
  assert.equal(r2.held, true); assert.equal(r2.ask, false, 'asked once only');
  assert.equal(lb.pending().length, 1, 'one per board'); assert.equal(lb.pending()[0].score.time, 40, 'the better one kept');
  await lb.submit('stage-1', run(55, 0));
  assert.equal(lb.pending()[0].score.time, 40, 'a worse one does not replace it');
  assert.equal(await lb.board.flush(), 0, 'flush sends nothing while not joined');
});

test('viewing the boards never needs joining', async () => {
  const api = createFakeApi({ rules, players: 12, boards: [['testgame', 'stage-1']], makeRun: rnd => ({ time: 30 + rnd() * 60, lost: Math.floor(rnd() * 9) }) });
  const { lb } = make({ api });
  const d = await lb.list('stage-1', { by: 'time' });
  assert.ok(d.entries.length > 5); assert.equal(d.me, null);
  for (let i = 1; i < d.entries.length; i++) assert.ok(d.entries[i - 1].score.a >= d.entries[i].score.a, 'ranked best first');
});

test('joining sends the kept runs under the picked name; later runs go straight up', async () => {
  const { api, lb } = make();
  await lb.submit('stage-1', run(42.5, 3)); await lb.submit('stage-2', run(80, 1));
  let j = await lb.join();                                   // no name, no screen to ask one: not joined
  assert.equal(j.ok, false); assert.equal(lb.joined, false);
  j = await lb.join({ name: 'fuckface' }); assert.equal(j.ok, false); assert.equal(j.reason, 'rude');
  j = await lb.join({ name: '  Belt   Boss ', from: 'prompt' });
  assert.equal(j.ok, true); assert.equal(j.sent, 2); assert.equal(lb.joined, true); assert.equal(lb.name, 'Belt Boss'); assert.equal(lb.consent.from, 'prompt');
  assert.equal(lb.pending().length, 0);
  assert.ok(api.rows.every(r => r.name === 'Belt Boss')); assert.equal(api.rows.length, 4, 'two runs, two measures each');
  const r = await lb.submit('stage-1', run(39, 3));
  assert.equal(r.ok, true); assert.equal(r.improved.time, true); assert.equal(r.improved.lost, true, 'as few lost, but quicker');
  const d = await lb.list('stage-1', { by: 'time' }); assert.equal(d.me.name, 'Belt Boss'); assert.equal(d.me.detail.time, 39);
});

test('signed in: joining needs no name; the account name and the verified mark go up', async () => {
  const { api, lb } = make();
  api.signIn('CraneQueen');
  await lb.submit('stage-1', run(50, 2));
  const j = await lb.join(); assert.equal(j.ok, true); assert.equal(j.sent, 1);
  assert.equal(api.rows[0].name, 'CraneQueen'); assert.equal(api.rows[0].verified, true);
});

test('a joined player with no name is asked for one by the screen, then the run goes up', async () => {
  const { api, lb } = make();
  lb.consent.set('joined');
  let asked = 0; lb.ui = { askName: async () => { asked++; lb.board.setName('Ore Nora'); return 'Ore Nora'; } };
  const r = await lb.submit('stage-1', run(44, 0));
  assert.equal(asked, 1); assert.equal(r.ok, true); assert.equal(api.rows[0].name, 'Ore Nora');
});

test('Not now: never asked again, nothing sent; join later from Settings sends what was kept', async () => {
  const { api, lb } = make();
  let prompts = 0; lb.ui = { ask: () => { prompts++; lb.markAsked(); } };
  await lb.submit('stage-1', run(60, 0)); assert.equal(prompts, 1);
  lb.decline(); assert.equal(lb.state, 'declined');
  await lb.submit('stage-1', run(58, 0)); await lb.submit('stage-3', run(70, 0)); assert.equal(prompts, 1, 'not asked again');
  assert.equal(api.rows.length, 0);
  lb.board.setName('Pit Pony');
  const j = await lb.join({ from: 'settings' }); assert.equal(j.sent, 2);
});

test('leave: new runs stay on the device; remove my scores takes this game\'s entries off and leaves', async () => {
  const api = createFakeApi({ rules, players: 0 });
  const { lb } = make({ api });
  const other = createLeaderboard({ game: 'othergame', api, autoFlush: false });
  lb.board.setName('Lode Lou'); await lb.join(); await other.join();
  await lb.submit('stage-1', run(40, 0)); await other.submit('x', run(10, 0));
  assert.equal(api.rows.length, 4);
  lb.leave(); assert.equal(lb.state, 'left');
  const r = await lb.submit('stage-1', run(30, 0)); assert.equal(r.held, true); assert.equal(r.ask, false, 'a player who left is not prompted');
  const f = await lb.forget();
  assert.equal(f.removed, 2); assert.deepEqual(f.games, ['testgame']);
  assert.equal(api.rows.length, 2, 'the other game keeps its entries'); assert.ok(api.rows.every(x => x.game === 'othergame'));
  assert.equal(lb.pending().length, 0, 'the kept runs are forgotten too'); assert.equal(lb.state, 'left');
  const g = await lb.board.forget({ everywhere: true }); assert.equal(g.removed, 2); assert.equal(api.rows.length, 0);
});

test('players from before the kit count as joined (legacy), and are never prompted', async () => {
  const { api, lb } = make({ legacy: ({ name }) => !!name });
  await lb.ready; assert.equal(lb.state, 'unset', 'no name: not on any board before');
  lb.board.setName('Old Timer');
  const { lb: lb2 } = make({ api, legacy: async ({ name }) => !!name });
  await lb2.ready; assert.equal(lb2.joined, true); assert.equal(lb2.consent.from, 'before');
  const r = await lb2.submit('stage-1', run(33, 0)); assert.equal(r.ok, true, 'sent at once');
  // an answer already given wins over legacy
  lb2.leave(); const { lb: lb3 } = make({ api, legacy: () => true }); await lb3.ready; assert.equal(lb3.state, 'left');
  // a legacy check that throws is "no"
  mem.clear(); const { lb: lb4 } = make({ legacy: () => { throw new Error('save broken'); } }); await lb4.ready; assert.equal(lb4.state, 'unset');
});

test('offline: joined runs wait and go up later; the kit keeps up to 40 boards', async () => {
  const { api, lb } = make();
  lb.board.setName('Cart Carl'); await lb.join();
  api.offline = true;
  for (let i = 0; i < 45; i++) assert.equal((await lb.submit(`stage-${i}`, run(50 + i, 0))).queued, true);
  assert.equal(lb.pending().length, KIT_PENDING);
  api.offline = false;
  assert.equal(await lb.board.flush(), KIT_PENDING);
  assert.equal(lb.pending().length, 0);
});

test('shared/rgs-board.js without the kit sends at once, as before (Girderfall R5 behaviour)', async () => {
  const api = createFakeApi({ rules, players: 0 });
  const b = createBoard({ game: 'plain', api, autoFlush: false });
  b.setName('Rocky Ro');
  const r = await b.submit('stage-1', run(20, 1)); assert.equal(r.sent, true); assert.equal(api.rows.length, 2);
  assert.equal(MAX_PENDING, 8);
  // and with no name it still asks for one, keeping the run
  localStorage.removeItem('rgs.board.name');
  const r2 = await b.submit('stage-2', run(21, 1)); assert.equal(r2.needName, true); assert.equal(b.pending().length, 1);
});

test('board columns: rank, name, the game\'s columns, the date; a phone leaves out the narrow ones', () => {
  const cols = [{ width: '70px' }, { width: '54px', narrow: true }];
  assert.equal(gridColumns(cols), '40px minmax(0, 1fr) 70px 54px 64px');
  assert.equal(gridColumns(cols, { narrow: true }), '40px minmax(0, 1fr) 70px');
  assert.equal(gridColumns([{ width: '70px', sub: true }, { width: '60px' }], { narrow: true }), '40px minmax(0, 1fr) 60px', 'a sub column moves under the name');
});

// ---------------------------------------------------------------- the join card is counted as asked only once SEEN
// (2026-12-28, owner: signed in to Girderfall in a new browser, never saw the card, never joined. Causes: the card was
// marked asked before it was on screen — a run starting took it away, or a window covered it — and it was offered only
// on a held best run.) A tiny stand-in page: elements, a shade for open windows, a hit test, timers run by hand.
function fakePage() {
  let now = 0; const timers = [];
  const page = { shade: false, cover: false };
  const mk = tag => {
    const el = { tagName: tag, children: [], parentNode: null, dataset: {}, attrs: {}, listeners: {}, _cls: new Set(),
      classList: { add: c => el._cls.add(c), remove: c => el._cls.delete(c), contains: c => el._cls.has(c) },
      set className(v) { el._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }, get className() { return [...el._cls].join(' '); },
      set innerHTML(v) { el._html = v; }, get innerHTML() { return el._html || ''; },
      setAttribute(k, v) { el.attrs[k] = v; }, addEventListener(t, f) { el.listeners[t] = f; },
      append(c) { c.parentNode = el; el.children.push(c); }, remove() { if (el.parentNode) { el.parentNode.children = el.parentNode.children.filter(x => x !== el); el.parentNode = null; } },
      get isConnected() { let o = el; while (o.parentNode) o = o.parentNode; return o === body; },
      contains: o => o === el, querySelector: () => null, querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 100, top: 100, width: 240, height: 120, right: 340, bottom: 220 }),
    };
    return el;
  };
  const body = mk('body');
  globalThis.document = { body, createElement: mk, querySelector: sel => (page.shade && /uk-shade|uk-win/.test(sel) ? {} : null),
    elementFromPoint: () => (page.cover ? body : body.children.find(c => c.tagName === 'aside') || body), head: { append() {} } };
  globalThis.requestAnimationFrame = f => { f(); return 0; };
  globalThis.setTimeout = (f, ms = 0) => { timers.push({ at: now + ms, f, every: 0 }); return timers.length; };
  globalThis.setInterval = (f, ms) => { const t = { at: now + ms, f, every: ms }; timers.push(t); return t; };
  globalThis.clearInterval = t => { if (t) t.dead = true; };
  page.run = ms => { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers.find(x => !x.dead && x.at <= end); if (!t) break; now = t.at; if (t.every) t.at += t.every; else t.dead = true; t.f(); } now = end; };
  page.card = () => body.children.find(c => c.tagName === 'aside') || null;
  return page;
}
const realTimers = { setTimeout: globalThis.setTimeout, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
const restore = () => { Object.assign(globalThis, realTimers); delete globalThis.document; delete globalThis.requestAnimationFrame; };
const { attachUi, SEEN_MS } = await import('../js/ui.js');
const uiFor = (lb, o = {}) => attachUi(lb, { windows: { count: () => 0, open: () => null, find: () => null }, promptDelay: 900, ...o });

test('join card: taken away before it was really seen, it is not counted as asked (it asks again)', async () => {
  const { lb } = make(); const P = fakePage();
  try {
    const ui = uiFor(lb);
    ui.ask(); P.run(900 + 1000);
    assert.ok(P.card(), 'on screen'); assert.equal(lb.shouldAsk(), true, 'one second is not seen');
    ui.hidePrompt(); P.run(400);
    assert.equal(lb.shouldAsk(), true, 'hidden early: still to ask');
    ui.ask(); P.run(900 + SEEN_MS + 300);
    assert.equal(lb.shouldAsk(), false, 'seen for the full time: asked');
  } finally { restore(); }
});

test('join card: covered by a window it is not counted; it waits while a window is open before it shows', async () => {
  const { lb } = make(); const P = fakePage();
  try {
    const ui = uiFor(lb);
    P.shade = true; ui.ask(); P.run(5000);
    assert.equal(P.card(), null, 'never shown over an open window');
    P.shade = false; P.run(900);
    assert.ok(P.card(), 'shown once the window closed');
    P.shade = true; P.run(SEEN_MS * 2);
    assert.equal(lb.shouldAsk(), true, 'a window over it: not seen');
    P.shade = false; P.cover = true; P.run(SEEN_MS * 2);
    assert.equal(lb.shouldAsk(), true, 'something else drawn over it: not seen');
    P.cover = false; P.run(SEEN_MS + 300);
    assert.equal(lb.shouldAsk(), false, 'uncovered long enough: asked');
  } finally { restore(); }
});

test('join card: a signed-in player on a fresh device is offered it on start, at a calm moment, without a best run', async () => {
  const { api, lb } = make(); const P = fakePage();
  try {
    api.signIn('CraneQueen');
    const ui = uiFor(lb);
    let calm = false;
    const offered = ui.offer({ calm: () => calm, delay: 2000 });
    await lb.ready; await Promise.resolve();
    P.run(6000); assert.equal(P.card(), null, 'not while the game is busy');
    calm = true; P.run(1200);
    await offered;
    P.run(900); assert.ok(P.card(), 'offered at the first calm moment');
    P.run(SEEN_MS + 300); assert.equal(lb.shouldAsk(), false);
    assert.equal(lb.joined, false, 'offering never joins anyone');
  } finally { restore(); }
});
