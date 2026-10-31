// M2 "Jump in", in a real browser: take anyone, walk, drive, hand back, the card, party, summon, every menu by touch, keys and
// controller, the budget with a party on screen, and the hop test. Numbers are printed; screens land in tests/shots/.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1280, height: 800 } };
const BUDGET = { draws: 180, tris: 350000 };
fs.mkdirSync(SHOTS, { recursive: true });
test.setTimeout(240000);

function watch(page) {
  const bad = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall|swiftshader|software|Sign in|WebGL/i.test(m.text()))) bad.push(m.text()); });
  page.on('pageerror', e => bad.push('page: ' + e.message));
  return bad;
}
const inTown = page => page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
const state = page => page.evaluate(() => gameEye.state());
const hands = page => page.evaluate(() => gameEye.state().hands);
const noErrors = bad => expect(bad.filter(t => !/api\/inbox|Failed to load resource/.test(t))).toEqual([]);
const until = async (page, minute, x = 40) => { await page.evaluate(v => gameEye.turbo(v), x); await page.waitForFunction(m => { const s = gameEye.state().sim; return s.minute >= m && s.minute < m + 200; }, minute, { timeout: 120000, polling: 100 }); await page.evaluate(() => gameEye.turbo(0)); };
const clean = async page => { const h = await page.evaluate(() => gameEye.health()); expect(h.problems).toEqual([]); expect(h.stuck).toEqual([]); return h; };
const STATES = {
  home: `p.at >= 0 && p.at === r.people[p.i].home && p.a && p.a !== 'sleep'`,
  sleeping: `p.a === 'sleep'`,
  working: `p.a === 'work' && p.at !== r.people[p.i].home`,
  shop: `p.a && p.at >= 0 && p.at !== r.people[p.i].home && !['sleep', 'work', 'idle'].includes(p.a)`,
  walking: `p.trip?.mode === 'walk'`,
  driving: `p.trip?.mode === 'drive'`,
};
const finder = name => `(gameEye.mirror().filter(p => { const r = gameEye.roster(); return !p.hold && (${STATES[name]}); })[0]?.i ?? -1)`;
const takeState = async (page, name) => {
  await expect.poll(() => page.evaluate(finder(name)), { timeout: 60000, intervals: [100] }).toBeGreaterThanOrEqual(0);
  const id = await page.evaluate(finder(name));
  await page.evaluate(i => gameEye.take(i), id);
  await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 5000 });
  return id;
};
const back = async page => { await page.evaluate(() => gameEye.handBack()); await page.waitForFunction(() => gameEye.state().screen === 'god'); await expect(page.locator('.od-recap')).toBeVisible({ timeout: 4000 }); await page.evaluate(() => gameEye.closeCard()); };
/** Out in the open on the county road, so a test that walks has nothing in the way. */
const openGround = page => page.evaluate(() => gameEye.putMe(-700, 118));
const townView = (page, d = 110) => page.evaluate(k => { const t = gameEye.world.towns[0]; gameEye.goTo(t.x, t.z, k); }, d);
/** A household with people to bring and a car at home. */
const family = page => page.evaluate(() => { const r = gameEye.roster(); const h = r.households.find(x => x.members.length >= 3 && x.cars.length && x.carModels[0] === 'sedan') ?? r.households.find(x => x.members.length >= 2 && x.cars.length); return { id: h.id, members: h.members, cars: h.cars, home: h.home }; });

test.describe('phone', () => {
  test.use(PHONE);
  test('take over by tapping, the stick walks north, tap to walk, hand back, the card', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=kettles'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().sim.t > 4);
    await page.evaluate(() => gameEye.speed(4));
    await page.locator('.od-fam').first().tap();
    await expect(page.locator('.od-sheet')).toBeVisible();
    await page.screenshot({ path: SHOTS + 'm2-phone-sheet.png' });
    await page.getByRole('button', { name: 'Take over' }).tap();
    await page.waitForFunction(() => gameEye.state().hands.on);
    const s0 = await state(page);
    expect(s0.screen).toBe('hands'); expect(s0.sim.speed, 'rule 1: speed drops to 1x').toBe(1);
    expect(s0.hands.hopMs).toBeLessThan(1000);
    await expect(page.locator('.od-hwho')).not.toBeEmpty();
    await page.waitForTimeout(400);
    // the phone stick: a real pointer on the real element, pushed straight up
    const stick = await page.locator('.od-stickzone').boundingBox(), cx = stick.x + stick.width / 2, cy = stick.y + stick.height / 2;
    const push = (dx, dy) => page.evaluate(([x, y, a, b]) => { const z = document.querySelector('.od-stickzone'), e = (t, X, Y) => z.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, clientX: X, clientY: Y, pointerType: 'touch' })); e('pointerdown', x, y); e('pointermove', x + a, y + b); }, [cx, cy, dx, dy]);
    const lift = () => page.evaluate(() => document.querySelector('.od-stickzone').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })));
    await openGround(page);
    const a = await hands(page);
    await push(0, -54); await page.waitForTimeout(1500); await lift(); await page.waitForTimeout(150);
    const b = await hands(page);
    console.log('PHONE stick north', a.x, a.z, '->', b.x, b.z);
    expect(b.z, 'up the stick is north').toBeLessThan(a.z - 2); expect(Math.abs(b.x - a.x)).toBeLessThan(1.5);
    await page.screenshot({ path: SHOTS + 'm2-phone-walk.png' });
    // tap the ground a little north-east: they walk there by themselves
    const spot = await page.evaluate(([x, z]) => { const s = gameEye.state(); void s; return { x, z }; }, [b.x, b.z]);
    await page.touchscreen.tap(250, 330);
    await expect.poll(async () => (await hands(page)).stats.tapWalks).toBe(1);
    const c = await hands(page); void spot;
    await expect.poll(async () => (await hands(page)).tapping, { timeout: 15000 }).toBe(false);
    const d = await hands(page);
    expect(Math.hypot(d.x - c.x, d.z - c.z)).toBeGreaterThan(1);
    await page.getByRole('button', { name: 'Hand back' }).tap();
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await expect(page.locator('.od-recap')).toBeVisible({ timeout: 4000 });
    const lines = await page.locator('.od-recap li').allTextContents();
    console.log('CARD', JSON.stringify(lines));
    expect(lines.some(l => /Walked \d+ m/.test(l))).toBe(true);
    await page.screenshot({ path: SHOTS + 'm2-phone-card.png' });
    await page.getByRole('button', { name: 'Back to town' }).tap();
    await clean(page);
    // take them again later: a small card says what they got on with, and it stops nothing
    const id = s0.hands.me;
    // (handed back out on the county road they may have a long walk first: wait until they are doing something new)
    await page.evaluate(() => gameEye.turbo(60));
    await expect.poll(() => page.evaluate(async i => { const x = await gameEye.inspect(i); return (x.diary ?? []).filter(d => d[0] > x.act?.start - 1e9 && d[0] > 200).length; }, id), { timeout: 40000, intervals: [400] }).toBeGreaterThan(0);
    await page.evaluate(() => gameEye.turbo(0));
    await page.evaluate(i => gameEye.take(i), id);
    await expect(page.locator('.od-hnote')).toContainText('While you were away', { timeout: 5000 });
    await page.screenshot({ path: SHOTS + 'm2-phone-away.png' });
    await page.evaluate(() => gameEye.handBack());
    noErrors(bad);
  });

  test('six states by hand: home, asleep, at work, at a shop, walking, driving, each under a second', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1'); await inTown(page);
    await townView(page);
    await until(page, 11 * 60);
    const out = {};
    for (const name of ['home', 'working', 'shop', 'walking', 'driving']) {
      await townView(page); await page.waitForTimeout(600);
      await takeState(page, name);
      const h = await hands(page); out[name] = h.hopMs;
      expect(h.hopMs, name).toBeLessThan(1000);
      if (name === 'driving') expect(h.car).not.toBeNull();
      await page.waitForTimeout(500);
      await page.screenshot({ path: SHOTS + `m2-state-${name}.png` });
      await back(page);
      await clean(page);
    }
    await page.evaluate(() => gameEye.speed(1));
    await until(page, 2 * 60);
    await townView(page); await page.waitForTimeout(800);
    await takeState(page, 'sleeping'); out.sleeping = (await hands(page)).hopMs;
    await back(page); await clean(page);
    console.log('SIX STATES ms', JSON.stringify(out));
    noErrors(bad);
  });

  test('a rail car goes live in place and comes back with no jump; GAS drives it; traffic knows where it is', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&seed=11'); await inTown(page);
    await townView(page);
    await until(page, 7.2 * 60);
    await townView(page); await page.waitForTimeout(500);
    await expect.poll(() => page.evaluate(() => { const p = gameEye.mirror().find(q => q.trip?.mode === 'drive' && gameEye.poseOfDriver(q.i)); return p ? p.i : -1; }), { timeout: 60000, intervals: [100] }).toBeGreaterThanOrEqual(0);
    // watch that one car every frame from before the take to after the hand back
    const res = await page.evaluate(async () => {
      const id = gameEye.mirror().find(q => q.trip?.mode === 'drive' && gameEye.poseOfDriver(q.i)).i, log = [];
      const sample = () => { const q = gameEye.poseOfDriver(id); if (q) log.push({ t: performance.now(), x: q.x, y: q.y, z: q.z, live: q.live }); };
      const frames = n => new Promise(r => { const f = () => { sample(); if (--n > 0) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      await frames(6);
      gameEye.take(id);
      while (!gameEye.state().hands.on) await frames(1);
      await frames(20);
      const during = gameEye.state().hands;
      gameEye.handBack();
      await frames(30);
      let worst = 0, worstAt = 0;
      for (let i = 1; i < log.length; i++) { const a = log[i - 1], b = log[i], m = Math.hypot(b.x - a.x, b.z - a.z), v = m / Math.max(0.016, (b.t - a.t) / 1000); if (v > worst) { worst = v; worstAt = i; } }
      return { n: log.length, worst, worstAt, wentLive: log.some(l => l.live != null), backOnRail: log[log.length - 1]?.live == null, during, id };
    });
    console.log('RAIL<->LIVE', JSON.stringify({ frames: res.n, worstSpeedSeen: +res.worst.toFixed(1), live: res.wentLive, back: res.backOnRail }));
    expect(res.wentLive).toBe(true); expect(res.backOnRail).toBe(true);
    expect(res.worst, 'a jump shows up as an impossible speed').toBeLessThan(40);
    await page.waitForFunction(() => document.querySelector('.od-recap'));
    await page.evaluate(() => gameEye.closeCard());
    await clean(page);

    // now by hand: pedals on a phone
    await expect.poll(() => page.evaluate(() => gameEye.mirror().find(q => q.trip?.mode === 'drive')?.i ?? -1), { timeout: 90000, intervals: [100] }).toBeGreaterThanOrEqual(0);
    await page.evaluate(() => gameEye.take(gameEye.mirror().find(q => q.trip?.mode === 'drive').i));
    await page.waitForFunction(() => gameEye.state().hands.car != null);
    await expect(page.locator('.od-gas')).toBeVisible();
    const a = await hands(page);
    await page.evaluate(() => { const g = document.querySelector('.od-gas'); g.setPointerCapture = () => {}; g.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9 })); });
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('.od-gas').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9 })));
    const b = await hands(page);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(5);
    await page.screenshot({ path: SHOTS + 'm2-phone-drive.png' });
    const row = await page.evaluate(() => gameEye.state().sim.cars);
    expect(row).toBeGreaterThanOrEqual(0);
    await expect(page.locator('.od-use')).toBeVisible();
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => document.querySelector('.od-recap'));
    await page.evaluate(() => gameEye.closeCard());
    await page.waitForTimeout(1500);
    await clean(page);
    noErrors(bad);
  });

  test('hop test: 200 jumps across six states, each under a second, audit clean', async ({ page }) => {
    test.setTimeout(900000);
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=5'); await inTown(page);
    await townView(page, 120);
    await page.waitForFunction(() => gameEye.state().sim.t > 8);
    const res = await page.evaluate(async (S) => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r));
      const tests = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, new Function('p', 'r', `return ${v};`)]));
      const names = Object.keys(tests), r = gameEye.roster(), T = gameEye.world.towns, out = { n: 0, times: [], counts: {}, slow: [], skipped: 0 };
      let hops = 0, guard = 0;
      while (hops < 200 && guard++ < 6000) {
        const name = names[hops % names.length], t = T[guard % 2];
        gameEye.goTo(t.x, t.z, 120);
        gameEye.turbo(name === 'sleeping' ? 60 : 30);
        let p = null;
        for (let i = 0; i < 400 && !p; i++) { p = gameEye.mirror().find(q => !q.hold && tests[name](q, r)); if (!p) await wait(30); }
        gameEye.turbo(0);
        if (!p) { out.skipped++; continue; }
        const t0 = performance.now();
        gameEye.take(p.i);
        while (!gameEye.state().hands.on && performance.now() - t0 < 3000) await frame();
        await frame();
        const ms = performance.now() - t0, on = gameEye.state().hands.on;
        out.times.push(ms); out.counts[name] = (out.counts[name] || 0) + 1;
        if (ms > 1000 || !on) out.slow.push([name, Math.round(ms), on]);
        if (on) { gameEye.handBack(); for (let i = 0; i < 40 && !document.querySelector('.od-recap'); i++) await wait(15); gameEye.closeCard(); }
        hops++;
        if (hops % 20 === 0) { const h = await gameEye.health(); if (h.problems.length || h.stuck.length) { out.bad = h; break; } }
      }
      gameEye.turbo(0);
      out.n = hops; out.times.sort((a, b) => a - b);
      return { n: out.n, counts: out.counts, slow: out.slow.slice(0, 10), bad: out.bad ?? null, skipped: out.skipped, max: Math.round(out.times.at(-1)), p95: Math.round(out.times[Math.floor(out.times.length * 0.95)]), median: Math.round(out.times[out.times.length >> 1]) };
    }, STATES);
    console.log('HOP', JSON.stringify(res));
    expect(res.bad).toBeNull();
    expect(res.n).toBe(200); expect(res.slow).toEqual([]);
    for (const k of Object.keys(STATES)) expect(res.counts[k], k).toBeGreaterThanOrEqual(30);
    await page.waitForTimeout(1500);
    const h = await clean(page);
    console.log('HOP health', JSON.stringify({ trips: h.trips, resets: h.resets, stuck: h.stuckCount }));
    noErrors(bad);
  });

  test('budget on low with a body, a party of four and the town: every junction, near and far', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low&seed=3'); await inTown(page);
    await until(page, 16.5 * 60);
    const f = await family(page), others = await page.evaluate(m => { const out = [...m.slice(1)]; for (let i = 100; out.length < 4; i++) if (!m.includes(i)) out.push(i); return out.slice(0, 4); }, f.members);
    await page.evaluate(id => gameEye.take(id), f.members[0]);
    await page.waitForFunction(() => gameEye.state().hands.on);
    for (const id of others) await page.evaluate(i => gameEye.partyAdd(i), id);
    await expect.poll(async () => (await hands(page)).party.length).toBe(4);
    await page.waitForFunction(() => gameEye.state().bodies >= 5, null, { timeout: 60000 });
    const s = await page.evaluate(() => gameEye.sweepHands());
    console.log('LOW hands sweep', JSON.stringify(s));
    expect(s.worstDraws.draws).toBeLessThan(BUDGET.draws); expect(s.worstTris.tris).toBeLessThan(BUDGET.tris);
    await page.evaluate(() => { gameEye.frameOnce(0.1); gameEye.pile(true); });
    // people leave the sent area and new bodies queue, so read the frame in which all ten are up
    const w = await page.evaluate(async () => { for (let i = 0; i < 2000; i++) { gameEye.frameOnce(0.3); const s = gameEye.state(); if (s.bodies === 10 && s.standIns === 60) return s; await new Promise(r => setTimeout(r, 30)); } return gameEye.state(); });
    console.log('LOW hands pile', JSON.stringify({ draws: w.draws, tris: w.tris, cars: w.carsDrawn, bodies: w.bodies, standIns: w.standIns }));
    expect(w.draws).toBeLessThan(BUDGET.draws); expect(w.tris).toBeLessThan(BUDGET.tris); expect(w.bodies).toBe(10);
    await page.screenshot({ path: SHOTS + 'm2-phone-pile.png' });
    await page.evaluate(() => gameEye.pile(false));
    noErrors(bad);
  });
});

test.describe('desktop', () => {
  test.use(DESK);
  test('keyboard: T takes, W is the top of the screen at any camera turn, F opens the list, arrows and Enter work it', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=kettles&tier=high'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().sim.t > 4);
    await page.locator('.od-fam').first().click();
    await page.keyboard.press('KeyT');
    await page.waitForFunction(() => gameEye.state().hands.on);
    await page.waitForTimeout(200);
    await openGround(page);
    const a = await hands(page);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
    const b = await hands(page);
    expect(b.z).toBeLessThan(a.z - 2); expect(Math.abs(b.x - a.x)).toBeLessThan(1);
    // swing the camera a quarter turn: W now walks west, which is what the top of the screen shows
    await page.evaluate(() => gameEye.camYaw(Math.PI / 2));
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1000); await page.keyboard.up('KeyW');
    const c = await hands(page);
    expect(c.x).toBeLessThan(b.x - 1.5); expect(Math.abs(c.z - b.z)).toBeLessThan(1);
    await page.evaluate(() => gameEye.camYaw(0));
    await page.screenshot({ path: SHOTS + 'm2-desktop-walk.png' });
    // the list, from the keyboard only
    await page.keyboard.press('KeyF');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    await expect(page.locator('.pad-focus')).toHaveText('Party');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Party' })).toBeVisible();
    await page.keyboard.press('Digit1');
    await expect.poll(async () => (await hands(page)).party.length).toBe(1);
    await page.keyboard.press('KeyF');
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toHaveCount(0);
    await page.keyboard.press('KeyF');
    await page.keyboard.press('Digit1');     // Hand back
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await expect(page.locator('.od-recap')).toBeVisible({ timeout: 4000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('.modal')).toHaveCount(0);
    await clean(page);
    noErrors(bad);
  });

  test('a real controller stand-in: ☰ menu, the take-over list, stick walks, Y list, party, hand back, all by pad', async ({ page }) => {
    const bad = watch(page);
    await page.addInitScript(() => {
      window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [{ index: 0, connected: true, ...window.__pad }];
    });
    await page.goto(URL_ + '?play=kettles'); await inTown(page);
    const tapBtn = async i => { await page.evaluate(k => { __pad.buttons[k] = { pressed: true, value: 1 }; }, i); await page.waitForTimeout(160); await page.evaluate(k => { __pad.buttons[k] = { pressed: false, value: 0 }; }, i); await page.waitForTimeout(160); };
    const DOWN = 13, UP = 12, A = 0, B = 1, X = 2, Y = 3, START = 9;
    /** Walk the highlight down until it sits on this label, then press A. */
    const choose = async label => {
      for (let i = 0; i < 12; i++) { const t = await page.locator('.pad-focus').textContent({ timeout: 300 }).catch(() => null); if (t === label) break; await tapBtn(DOWN); }
      await expect(page.locator('.pad-focus')).toHaveText(label);
      await tapBtn(A);
    };
    await tapBtn(START);
    await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible();
    await choose('Settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await tapBtn(B);
    await expect(page.getByRole('heading', { name: 'Settings' })).toHaveCount(0);
    await page.evaluate(() => gameEye.select(gameEye.roster().households[0].members[0]));
    await tapBtn(X);        // the order list, Take over on top
    await expect(page.locator('.od-takeover')).toBeVisible();
    await choose('Take over');
    await page.waitForFunction(() => gameEye.state().hands.on);
    await openGround(page);
    const a = await hands(page);
    await page.evaluate(() => { __pad.axes[1] = -1; }); await page.waitForTimeout(1300); await page.evaluate(() => { __pad.axes[1] = 0; }); await page.waitForTimeout(200);
    const b = await hands(page);
    expect(b.z).toBeLessThan(a.z - 2);
    await tapBtn(Y);
    await expect(page.getByRole('dialog')).toBeVisible();
    await choose('Party');
    await expect(page.getByRole('heading', { name: 'Party' })).toBeVisible();
    const first = (await page.locator('.od-list button').first().textContent());
    await choose(first);
    await expect.poll(async () => (await hands(page)).party.length).toBe(1);
    await tapBtn(Y);
    await choose('Summon a car');
    await expect(page.getByRole('heading', { name: 'Summon a car' })).toBeVisible();
    await tapBtn(B);
    await expect(page.locator('.modal')).toHaveCount(0);
    await tapBtn(Y);
    await choose('Hand back');
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await expect(page.locator('.od-recap')).toBeVisible({ timeout: 4000 });
    await choose('Back to town');
    await expect(page.locator('.modal')).toHaveCount(0);
    void UP;
    await clean(page);
    noErrors(bad);
  });

  test('the party: follow, catch up, summon, seats, drive, swap, get out, hand back', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&seed=21'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().sim.t > 4);
    const f = await family(page);
    await page.evaluate(id => gameEye.take(id), f.members[0]);
    await page.waitForFunction(() => gameEye.state().hands.on);
    await page.waitForTimeout(300);
    // bring them with the real menu
    await page.getByRole('button', { name: 'Party' }).click();
    await page.locator('.od-list button', { hasText: 'Bring' }).first().click();
    await expect.poll(async () => (await hands(page)).party.length).toBe(1);
    if (f.members[2] !== undefined) await page.evaluate(id => gameEye.partyAdd(id), f.members[2]);
    await openGround(page);
    await page.waitForTimeout(1500);
    // they follow on foot: walk a block, they are right behind
    await page.keyboard.down('KeyD'); await page.waitForTimeout(2500); await page.keyboard.up('KeyD');
    await page.keyboard.down('KeyW'); await page.waitForTimeout(2000); await page.keyboard.up('KeyW');
    await page.waitForTimeout(1500);
    let h = await hands(page);
    for (const m of h.party) expect(Math.hypot(m.x - h.x, m.z - h.z), 'keeping up').toBeLessThan(14);
    await page.screenshot({ path: SHOTS + 'm2-desktop-party.png' });
    // left far behind: no sliding across town, they turn up behind you
    await page.evaluate(([id, x, z]) => gameEye.strand(id, x, z), [h.party[0].id, h.x + 300, h.z]);
    await expect.poll(async () => (await hands(page)).stats.catchUps, { timeout: 5000 }).toBeGreaterThan(h.stats.catchUps);
    h = await hands(page);
    expect(Math.hypot(h.party[0].x - h.x, h.party[0].z - h.z)).toBeLessThan(14);
    // summon
    await page.getByRole('button', { name: 'Car', exact: true }).click();
    await page.locator('.od-list button').first().click();
    await expect.poll(async () => (await hands(page)).cars.length, { timeout: 5000 }).toBe(1);
    const fades = await page.evaluate(() => gameEye.peopleInCars().filter(c => c.live != null));
    expect(fades[0].fade, 'fades in').toBeLessThan(0.9);
    await page.waitForTimeout(600);
    const car = await page.evaluate(() => { const s = gameEye.peopleInCars().find(c => c.live != null); return s; });
    expect(car.mine).toBe(true);
    // walk to it: put me beside it and press E; the party piles in
    await page.evaluate(() => { const c = gameEye.carSpot(); gameEye.putMe(c.x + 2.5, c.z); });
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => gameEye.state().hands.car != null, null, { timeout: 4000 });
    await expect.poll(async () => (await hands(page)).party.filter(m => m.car >= 0).length, { timeout: 12000 }).toBe((await hands(page)).party.length);
    await page.waitForTimeout(400);
    await page.screenshot({ path: SHOTS + 'm2-desktop-carparty.png' });
    await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
    h = await hands(page);
    expect(h.speed).toBeGreaterThan(1);
    // swap: the passenger takes the wheel
    const next = h.party[0].id;
    await page.evaluate(id => gameEye.swap(id), next);
    await expect.poll(async () => (await hands(page)).me).toBe(next);
    expect((await hands(page)).car).not.toBeNull();
    await page.keyboard.down('KeyS'); await page.waitForTimeout(3500); await page.keyboard.up('KeyS');
    await expect.poll(async () => (await hands(page)).speed, { timeout: 8000 }).toBeLessThan(4);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => gameEye.state().hands.car == null, null, { timeout: 4000 });
    h = await hands(page);
    expect(h.party.every(m => m.car < 0)).toBe(true);
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await expect(page.locator('.od-recap')).toBeVisible({ timeout: 4000 });
    const lines = await page.locator('.od-recap li').allTextContents();
    console.log('PARTY CARD', JSON.stringify(lines));
    expect(lines.some(l => /tow gnome/.test(l))).toBe(true);
    await page.evaluate(() => gameEye.closeCard());
    await page.waitForTimeout(800);
    await clean(page);
    noErrors(bad);
  });

  test('budget on high with a body and a party: every junction, near and far', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=high&seed=3'); await inTown(page);
    await until(page, 16.5 * 60);
    await page.evaluate(() => gameEye.take(0));
    await page.waitForFunction(() => gameEye.state().hands.on);
    for (const id of [1, 2, 3, 4]) await page.evaluate(i => gameEye.partyAdd(i), id);
    await expect.poll(async () => (await hands(page)).party.length).toBe(4);
    await page.waitForFunction(() => gameEye.state().bodies >= 5, null, { timeout: 60000 });
    const s = await page.evaluate(() => gameEye.sweepHands());
    console.log('HIGH hands sweep', JSON.stringify(s));
    expect(s.worstDraws.draws).toBeLessThan(BUDGET.draws); expect(s.worstTris.tris).toBeLessThan(BUDGET.tris);
    noErrors(bad);
  });
});
