// UI Kit unit tests: the menu navigation graph, key bindings (one owner per key, saved per game, conflicts), the bug
// report payload and its queue, the stick, the tap guard, toasts, themes, the full-screen rule.
//   node --test uikit/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickNext, createRepeater, padMenuState, nudgeRange } from '../js/nav.js';
import { createBindings, findConflicts, keyName, padName, normalizeAction } from '../js/bindings.js';
import { createReporter, MAX_SHOT } from '../js/report.js';
import { stickVector } from '../js/touch.js';
import { swallowClick } from '../js/tapguard.js';
import { planToast } from '../js/toast.js';
import { themeVars } from '../js/theme.js';
import { fillsScreen, CLASSES } from '../js/windows.js';
import { ACTIONS as OATHWILD_ACTIONS } from '../../prototypes/oathwild/js/client/input/bindings.js';

const box = (id, left, top, width = 100, height = 40) => ({ id, rect: { left, top, width, height } });
const memStore = () => { const m = new Map(); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('nav: a row is walked in order, both ways', () => {
  const row = [box('a', 0, 0), box('b', 120, 0), box('c', 240, 0), box('d', 360, 0)];
  assert.equal(pickNext(row, row[0], 1, 0).id, 'b');
  assert.equal(pickNext(row, row[1], 1, 0).id, 'c');
  assert.equal(pickNext(row, row[3], -1, 0).id, 'c');
  assert.equal(pickNext(row, row[3], 1, 0), null, 'nothing past the end');
  assert.equal(pickNext(row, row[0], 0, 1), null, 'nothing below a single row');
});

test('nav: a grid moves like a grid (down goes to the one below, not the nearest diagonal)', () => {
  // 3 × 3 grid of 100 × 40 boxes, 20 px gaps
  const g = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.push(box(`${r}${c}`, c * 120, r * 60));
  const at = id => g.find(x => x.id === id);
  assert.equal(pickNext(g, at('11'), 0, 1).id, '21');
  assert.equal(pickNext(g, at('11'), 0, -1).id, '01');
  assert.equal(pickNext(g, at('11'), 1, 0).id, '12');
  assert.equal(pickNext(g, at('11'), -1, 0).id, '10');
  assert.equal(pickNext(g, at('22'), 0, 1), null);
});

test('nav: an item in line beats a nearer one off to the side', () => {
  const cur = box('cur', 0, 0, 200, 40);
  const inLine = box('below', 50, 140, 100, 40);          // straight below, further
  const aside = box('aside', 260, 70, 100, 40);           // nearer, but off to the right
  assert.equal(pickNext([cur, inLine, aside], cur, 0, 1).id, 'below');
});

test('nav: no current item picks the first; the repeater fires once, then repeats while held', () => {
  const items = [box('a', 0, 0), box('b', 0, 60)];
  assert.equal(pickNext(items, null, 0, 1).id, 'a');
  const r = createRepeater();
  assert.equal(r.edge('d', true, 0, true), true);
  assert.equal(r.edge('d', true, 100, true), false);
  assert.equal(r.edge('d', true, 380, true), true, 'repeat after 380 ms');
  assert.equal(r.edge('d', true, 450, true), false);
  assert.equal(r.edge('d', true, 510, true), true, 'then every 130 ms');
  assert.equal(r.edge('a', true, 0, false), true);
  assert.equal(r.edge('a', true, 900, false), false, 'A never repeats');
  assert.equal(r.edge('d', false, 600, true), false);
  assert.equal(r.edge('d', true, 610, true), true, 'a new press after release');
});

test('nav: pad state reads the d-pad and the stick past 0.6', () => {
  const pad = (btns = [], axes = [0, 0]) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: btns.includes(i) })), axes });
  assert.deepEqual(padMenuState(pad([12])), { u: true, d: false, l: false, r: false, a: false, b: false });
  assert.equal(padMenuState(pad([], [0.7, 0])).r, true);
  assert.equal(padMenuState(pad([], [0.5, 0])).r, false, 'a light touch on the stick is not a move');
  assert.equal(padMenuState(pad([0, 1])).a && padMenuState(pad([0, 1])).b, true);
});

const TABLE = [
  { group: 'Move', id: 'jump', name: 'Jump', keys: ['Space'], pad: [0] },
  { group: 'Move', id: 'dodge', name: 'Dodge', keys: ['KeyQ'], pad: [1] },
  ['Fight', 'attack', 'Attack', ['Mouse0', 'KeyJ'], [2], 'hold'],
  { group: 'Menus', id: 'menu', name: 'Menu', keys: ['Escape'], pad: [9] },
];

test('nav: a highlighted slider takes left / right as its value, inside its range (tool pages: ranges: true)', () => {
  assert.equal(nudgeRange({ value: '5', min: '0', max: '10', step: '1' }, 1), 6);
  assert.equal(nudgeRange({ value: '10', min: '0', max: '10', step: '1' }, 1), 10, 'stops at the top');
  assert.equal(nudgeRange({ value: '0.3', min: '0', max: '1', step: '0.1' }, -1), 0.2, 'no float crumbs');
  assert.equal(nudgeRange({ value: '50', min: '', max: '', step: 'any' }, -1), 49, 'browser defaults: 0-100, step 1');
});

test('bindings: defaults, saved per game (only the changes), loaded back', () => {
  const storage = memStore();
  const B = createBindings({ game: 'testgame', actions: TABLE, storage });
  assert.equal(B.key, 'testgame.bindings');
  const b = B.load();
  assert.deepEqual(b.attack, { keys: ['Mouse0', 'KeyJ'], pad: [2] }, 'tuples work as rows');
  B.rebind(b, 'jump', 'KeyV');
  const diff = B.save(b);
  assert.deepEqual(Object.keys(diff), ['jump'], 'only what changed is stored');
  assert.deepEqual(createBindings({ game: 'testgame', actions: TABLE, storage }).load().jump.keys, ['KeyV', 'Space']);
  assert.equal(createBindings({ game: 'other', actions: TABLE, storage }).load().jump.keys[0], 'Space', 'another game keeps its own');
  assert.deepEqual(B.reset().jump.keys, ['Space']);
  assert.equal(storage.getItem('testgame.bindings'), null);
});

test('bindings: a rebind moves the key from its old owner (one owner per key) and keeps at most two', () => {
  const B = createBindings({ game: 't2', actions: TABLE, storage: memStore() });
  const b = B.load();
  assert.deepEqual(B.wouldTake(b, 'dodge', 'Space'), ['jump']);
  B.rebind(b, 'dodge', 'Space');
  assert.deepEqual(b.jump.keys, []);
  assert.deepEqual(b.dodge.keys, ['Space', 'KeyQ']);
  B.rebind(b, 'dodge', 'KeyE');
  assert.deepEqual(b.dodge.keys, ['KeyE', 'Space'], 'the oldest falls off');
  B.rebind(b, 'menu', 1, { pad: true });
  assert.deepEqual(b.dodge.pad, [], 'pad buttons move too');
  assert.deepEqual(findConflicts(b), []);
});

test('bindings: conflicts are found, and allowed pairs are not reported', () => {
  const b = { a: { keys: ['KeyE'], pad: [0] }, b: { keys: ['KeyE'], pad: [] }, c: { keys: [], pad: [0] }, d: { keys: ['Escape'], pad: [] }, e: { keys: ['Escape'], pad: [] } };
  const c = findConflicts(b, { allow: [['d', 'e']] });
  assert.deepEqual(c.map(x => [x.code, x.pad, x.actions]), [['KeyE', false, ['a', 'b']], [0, true, ['a', 'c']]]);
  assert.equal(findConflicts(b).length, 3);
});

test('bindings: Oathwild\'s real table has no key owned twice', () => {
  const B = createBindings({ game: 'oathwild', actions: OATHWILD_ACTIONS, storage: memStore() });
  assert.deepEqual(B.conflicts(B.load()), []);
  assert.equal(B.rows.length, OATHWILD_ACTIONS.length);
});

test('bindings: names on screen and hints follow the device', () => {
  assert.equal(keyName('KeyE'), 'E'); assert.equal(keyName('Digit3'), '3'); assert.equal(keyName('ShiftLeft'), 'Shift');
  assert.equal(keyName('Mouse2'), 'Right click'); assert.equal(keyName('Numpad5'), '5'); assert.equal(keyName(''), '');
  assert.equal(padName(0), 'A'); assert.equal(padName(15), 'D-pad right'); assert.equal(padName(20), 'Button 20');
  const B = createBindings({ game: 't3', actions: TABLE, storage: memStore(), padHint: id => (id === 'menu' ? 'Start (hold)' : null) });
  const b = B.load();
  assert.equal(B.hint(b, 'jump', 'keys'), 'Space');
  assert.equal(B.hint(b, 'jump', 'pad'), 'A');
  assert.equal(B.hint(b, 'jump', 'touch'), '', 'no letters on a phone');
  assert.equal(B.hint(b, 'menu', 'pad'), 'Start (hold)');
  assert.equal(normalizeAction({ id: 'x' }).mode, 'press');
});

test('bindings: a broken save falls back to the defaults', () => {
  const storage = memStore(); storage.setItem('t4.bindings', '{not json');
  assert.deepEqual(createBindings({ game: 't4', actions: TABLE, storage }).load().jump.keys, ['Space']);
  const throwing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  const B = createBindings({ game: 't5', actions: TABLE, storage: throwing });
  assert.deepEqual(B.load().jump.keys, ['Space']);
  assert.doesNotThrow(() => B.save(B.load()));
});

test('report: the payload carries the words, the picture, the device and the game\'s state', () => {
  const R = createReporter({ game: 'testgame', storage: memStore(), context: () => ({ build: 'b42', world: 'W1', who: 'Ana' }) });
  const p = R.payload('  It froze at the bridge  ', { shot: 'data:image/jpeg;base64,xx' });
  assert.equal(p.kind, 'bug');
  assert.equal(p.text, 'It froze at the bridge');
  assert.equal(p.page, 'testgame');
  assert.equal(p.shot, 'data:image/jpeg;base64,xx');
  assert.equal(p.build, 'b42'); assert.equal(p.world, 'W1'); assert.equal(p.who, 'Ana');
  assert.ok(!Number.isNaN(Date.parse(p.at)));
  assert.ok(Array.isArray(p.size));
  assert.deepEqual(R.routes, ['/api/report/testgame', '/api/inbox/testgame-report']);
  assert.equal(R.payload('x'.repeat(5000)).text.length, 4000, 'words capped at 4000');
  assert.equal(R.payload('x', { shot: 'y'.repeat(MAX_SHOT + 1) }).shot, null, 'an oversized picture is left out');
  assert.equal(R.payload('x', { kind: 'rating', rating: { up: true } }).rating.up, true);
  const bad = createReporter({ game: 'g', storage: memStore(), context: () => { throw new Error('no world'); } });
  assert.equal(bad.payload('x').contextError, 'no world', 'a broken context never stops a report');
});

test('report: saved before sending; tries each route; what failed waits for next time', async () => {
  const storage = memStore();
  const calls = [];
  let online = false;
  const fetch = async (url, opts) => { calls.push(url); assert.ok(opts.signal, 'every try has a time limit'); if (!online) throw new Error('offline'); return { ok: url.includes('/api/report/') }; };
  const R = createReporter({ game: 'tg', storage, fetch, base: 'https://games.example' });
  const ok1 = await R.send(R.payload('first'));
  assert.equal(ok1, false);
  assert.deepEqual(calls, ['https://games.example/api/report/tg', 'https://games.example/api/inbox/tg-report']);
  assert.equal(R.pending().length, 1, 'kept on the device');
  online = true; calls.length = 0;
  const ok2 = await R.send(R.payload('second'));
  assert.equal(ok2, true);
  assert.equal(calls.length, 2, 'the old one and the new one both went (first route answered)');
  assert.equal(R.pending().length, 0);
  assert.equal(storage.getItem('tg.reports'), null);
});

test('report: a hanging server gives up (time limit) instead of "Sending…" forever', async () => {
  // (AbortSignal.timeout does not hold Node open on its own: a plain timer keeps the test alive until it fires)
  const fetch = (url, { signal }) => new Promise((_, rej) => { const keep = setTimeout(() => {}, 1000); signal.addEventListener('abort', () => { clearTimeout(keep); rej(new Error('timeout')); }); });
  const R = createReporter({ game: 'th', storage: memStore(), fetch, timeoutMs: 50, base: 'http://x' });
  const t0 = Date.now();
  assert.equal(await R.send(R.payload('slow')), false);
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(R.pending().length, 1);
});

test('report: the server refusing says why; two sends at once never post a report twice', async () => {
  const posted = [];
  let refuse = true;
  const fetch = async (url, o) => {
    await new Promise(r => setTimeout(r, 5));
    if (refuse) return { ok: false, status: 404, json: async () => ({ error: { message: 'No such game' } }) };
    posted.push(JSON.parse(o.body).text); return { ok: true };
  };
  const R = createReporter({ game: 'tr', storage: memStore(), fetch, routes: ['/api/report/tr'], base: 'http://x' });
  assert.equal(await R.send(R.payload('a')), false);
  assert.match(R.lastError, /No such game/);
  assert.match(reportOutcome(false, { why: R.lastError }).msg, /No such game/, 'the window shows the reason');
  refuse = false;
  const [x, y] = await Promise.all([R.send(R.payload('b')), R.send(null)]);
  assert.ok(x && y);
  assert.deepEqual(posted.sort(), ['a', 'b'], 'each report once');
  assert.equal(R.lastError, '');
});

test('report: at most ten wait on the device', async () => {
  const R = createReporter({ game: 'tq', storage: memStore(), fetch: async () => { throw new Error('offline'); }, base: 'http://x' });
  for (let i = 0; i < 13; i++) await R.send(R.payload(`r${i}`));
  const left = R.pending();
  assert.equal(left.length, 10);
  assert.equal(left[9].text, 'r12');
});

test('touch: the stick clamps to its ring, scales to -1..1 and has a dead zone', () => {
  assert.deepEqual(stickVector(28, 0, 56).x, 0.5);
  const far = stickVector(300, 400, 50);
  assert.ok(Math.abs(Math.hypot(far.x, far.y) - 1) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...far.knob) - 50) < 1e-9);
  assert.equal(stickVector(5, 40, 56, [0.18, 0.22]).x, 0, 'inside the dead zone sideways');
  assert.ok(stickVector(5, 40, 56, [0.18, 0.22]).y > 0.7, 'down the screen is +y');
});

test('tap guard: the opening tap\'s click is dropped; a new press and keys are not', () => {
  assert.equal(swallowClick({ now: 1100, openedAt: 1000, lastDownAt: 950 }), true, 'the tap that opened it');
  assert.equal(swallowClick({ now: 2400, openedAt: 1000, lastDownAt: 950 }), true, 'the same tap, lifted late (a slow finger, a slow frame)');
  assert.equal(swallowClick({ now: 1100, openedAt: 1000, lastDownAt: 1050 }), false, 'a press made after opening');
  assert.equal(swallowClick({ now: 1100, openedAt: 10000, lastDownAt: 100, pointer: false }), false, 'keyboard / controller: no recent press');
});

test('toasts: two at most, the same text never twice', () => {
  assert.deepEqual(planToast([], 'a'), { action: 'add', drop: [] });
  assert.deepEqual(planToast(['a'], 'a'), { action: 'extend', drop: [] });
  assert.deepEqual(planToast(['a', 'b'], 'c'), { action: 'add', drop: ['a'] });
  assert.deepEqual(planToast(['a', 'b', 'c'], 'd', 2), { action: 'add', drop: ['a', 'b'] });
  assert.equal(planToast([], '').action, 'none');
});

test('themes: every theme row becomes CSS variables; unknown keys are ignored', async () => {
  const { readFile } = await import('node:fs/promises');
  const themes = JSON.parse(await readFile(new URL('../data/themes.json', import.meta.url), 'utf8'));
  for (const [id, t] of Object.entries(themes)) {
    if (id.startsWith('_')) continue;
    const v = themeVars(t);
    assert.ok(v['--uk-panel'] && v['--uk-ink'] && v['--uk-accent'], `${id} has the basics`);
    assert.ok(!('--uk-name' in v));
  }
  assert.equal(themeVars({ accentInk: '#000' })['--uk-accent-ink'], '#000');
});

test('windows: the 90 % full-screen rule and the class sets', () => {
  assert.equal(fillsScreen(380, 700, 390, 760), true);
  assert.equal(fillsScreen(340, 700, 390, 760), false);
  assert.equal(fillsScreen(1000, 400, 1280, 800), false);
  for (const set of Object.values(CLASSES)) for (const k of ['shade', 'win', 'head', 'x', 'body', 'foot']) assert.ok(set[k], k);
});

test('bindings: keyName works inside list.map (no second argument taken)', () => {
  assert.deepEqual(['ShiftLeft', 'KeyE', 'Digit2'].map(keyName), ['Shift', 'E', '2']);
  assert.deepEqual([0, 12].map(padName), ['A', 'D-pad up']);
});

test('bindings: Wyrmroad\'s keyboard layouts have one owner per key, also with two players on one keyboard', async () => {
  const { SCHEMES } = await import('../../prototypes/wyrmroad/js/input/bindings.js');
  const asBindings = ids => {
    const out = {};
    for (const id of ids) for (const [a, codes] of [...Object.entries(SCHEMES[id].move || {}), ...Object.entries(SCHEMES[id].keys || {})]) out[`${id}.${a}`] = { keys: codes, pad: [] };
    return out;
  };
  // Esc pauses on every layout (the same menu): allowed to share
  const allow = []; for (const a of ['kbm', 'kb', 'kbL', 'kbR']) for (const b of ['kbm', 'kb', 'kbL', 'kbR']) allow.push([`${a}.pause`, `${b}.pause`]);
  for (const ids of [['kbm'], ['kb'], ['kbm', 'kbR'], ['kbL', 'kbR']]) assert.deepEqual(findConflicts(asBindings(ids), { allow }), [], ids.join(' + '));
});

// R6 (owner 2026-12-11: "Saved on this device…" and the window closed before he could read it)
import { openReport, reportOutcome, SENT_READ_MS } from '../js/report.js';
test('report window: a failed send stays open with Close + Try again; a sent one stays readable', async () => {
  assert.equal(reportOutcome(false).autoClose, null, 'never closes by itself when it could not go');
  assert.deepEqual(reportOutcome(false).buttons, ['close', 'retry']);
  assert.ok(reportOutcome(true).autoClose >= SENT_READ_MS && SENT_READ_MS >= 2500);
  assert.ok(reportOutcome(true, { closeAfter: 500 }).autoClose >= 2500, 'an old short closeAfter is raised to readable');
  // a tiny stand-in for the window: elements found by the attribute / class in the last innerHTML
  const el = html => { const kids = new Map(); const node = { _html: html || '', dataset: {}, textContent: '', value: '', disabled: false, focus() {},
    set innerHTML(h) { this._html = h; kids.clear(); }, get innerHTML() { return this._html; },
    querySelector(sel) { const key = sel.replace(/[[\].]/g, ''); if (!this._html.includes(key)) return null; if (!kids.has(sel)) kids.set(sel, el()); return kids.get(sel); } }; return node; };
  const run = async online => {
    let closed = 0; const win = { body: el(), open: true, close() { closed++; this.open = false; } }, f = el();
    const R = createReporter({ game: 'tw', storage: memStore(), fetch: async () => { if (!online) throw new Error('offline'); return { ok: true }; }, base: 'http://x' });
    R.screenshot = () => null;
    openReport({ reporter: R, open: o => { o.render(win.body); o.foot(f, win); return win; } });
    win.body.querySelector('textarea').value = 'Feet stick out';
    await f.querySelector('[data-send]').onclick({ currentTarget: {} });
    return { win, f, closed: () => closed, msg: win.body.querySelector('.uk-rep-msg') };
  };
  const off = await run(false);
  assert.equal(off.msg.dataset.state, 'saved'); assert.match(off.msg.textContent, /Saved on this device/);
  assert.ok(off.f.querySelector('[data-done]') && off.f.querySelector('[data-retry]'), 'Close and Try again shown');
  await new Promise(r => setTimeout(r, 50));
  assert.equal(off.closed(), 0, 'still open');
  off.f.querySelector('[data-done]').onclick(); assert.equal(off.closed(), 1);
  const on = await run(true);
  assert.equal(on.msg.dataset.state, 'sent'); assert.ok(on.f.querySelector('[data-done]') && !on.f.querySelector('[data-retry]'));
  on.f.querySelector('[data-done]').onclick(); assert.equal(on.closed(), 1, 'Close closes at once');
});

// Girderfall #332/#333 (2026-12-26): report pictures arrived all black — a WebGL canvas read between frames is cleared.
// A game can draw its own picture (capture), a blank canvas is skipped, and shoot() tries the next frames.
test('report picture: the game\'s capture first, a blank canvas skipped, retried on the next frames', async () => {
  const { looksBlank, screenshot } = await import('../js/report.js');
  const pic = 'data:image/jpeg;base64,' + 'A'.repeat(200);
  assert.equal(createReporter({ game: 'tw', storage: memStore(), capture: () => pic }).screenshot(), pic, 'the capture is used');
  const noDoc = createReporter({ game: 'tw', storage: memStore(), capture: () => 'not a picture' });
  assert.equal(noDoc.screenshot(), null, 'a bad capture falls back to the canvas (none here)');
  assert.equal(createReporter({ game: 'tw', storage: memStore(), capture: () => 'data:image/jpeg;base64,' + 'A'.repeat(MAX_SHOT) }).screenshot(), null, 'an oversized capture is left out');
  // a fake document: one canvas whose pixels are black (cleared) or lit
  const fakeDoc = lit => { const big = { width: 400, height: 300, getBoundingClientRect: () => ({ width: 400 }), toDataURL: () => pic };
    return { querySelectorAll: () => [big], createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(16 * 16 * 4).map((_, i) => (i % 4 === 3 ? 255 : lit ? 90 : 0)) }) }) }), big }; };
  const dark = fakeDoc(false), lit = fakeDoc(true);
  assert.equal(looksBlank(dark.big, dark), true); assert.equal(looksBlank(lit.big, lit), false);
  assert.equal(screenshot({ doc: dark }), null, 'an all-black canvas is not sent as the picture');
  assert.equal(screenshot({ doc: lit }), pic);
  let n = 0; const R = createReporter({ game: 'tw', storage: memStore() }); R.screenshot = () => (++n >= 3 ? pic : null);
  assert.equal(await R.shoot(), pic, 'shoot() tries again on the next frames'); assert.equal(n, 3);
});
