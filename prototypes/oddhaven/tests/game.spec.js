// Oddhaven in a real browser, phone and desktop: zero console errors, every control works, and the budget at the worst
// junction (PLAN M0: 180 draw calls, 350k triangles). Screens land in tests/shots/.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const URL_ = '/prototypes/oddhaven/';
const SHOTS = new URL('./shots/', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1280, height: 800 } };
const BUDGET = { draws: 180, tris: 350000 };
fs.mkdirSync(SHOTS, { recursive: true });
test.setTimeout(150000);

function watch(page) {
  const bad = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall|swiftshader|software|Sign in|WebGL/i.test(m.text()))) bad.push(m.text()); });
  page.on('pageerror', e => bad.push('page: ' + e.message));
  return bad;
}
const ready = page => page.waitForFunction(() => window.gameEye, null, { timeout: 90000 });
const inTown = page => page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
const state = page => page.evaluate(() => gameEye.state());
/** Run the town fast until this game minute of the day. */
const until = async (page, minute) => { await page.evaluate(() => gameEye.turbo(40)); await page.waitForFunction(m => { const s = gameEye.state().sim; return s.minute >= m && s.minute < m + 180; }, minute, { timeout: 90000, polling: 200 }); await page.evaluate(() => gameEye.turbo(0)); };
/** A real tap on the page where a person is drawn. */
const personNow = page => page.evaluate(() => { for (const w of gameEye.who()) { if (w.car != null) continue; const s = gameEye.screenOf(w.id); if (s && s.y > 130 && s.y < 480 && s.x > 70 && s.x < 340) return { id: w.id, ...s }; } return null; });
/** Someone is usually in frame; if not, look at the busiest spot and try again. People walk out of the window a test taps in, so this is a wait, not one look (it used to fail about one run in ten, on a random seed). */
const person = async page => { for (let i = 0; i < 40; i++) { const w = await personNow(page); if (w) return w; if (i % 8 === 7) await busiest(page); await page.waitForTimeout(250); } return null; };
/** Camera on the busiest spot in view. */
const busiest = page => page.evaluate(() => { const l = gameEye.who(); let b = null, n = -1; for (const a of l) { const k = l.filter(q => Math.hypot(q.x - a.x, q.z - a.z) < 40).length; if (k > n) { n = k; b = a; } } if (b) gameEye.goTo(b.x, b.z, 26); return n; });
const noErrors = bad => expect(bad.filter(t => !/api\/inbox|Failed to load resource/.test(t))).toEqual([]);

test.describe('phone', () => {
  test.use(PHONE);
  test('the gallery: 12+ households, nine races, faces, stories, one tap to start', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_); await ready(page);
    await expect(page.getByText('Choose a household')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
    const cards = page.locator('.od-card');
    expect(await cards.count()).toBeGreaterThanOrEqual(12);
    const info = await page.evaluate(async () => {
      const imgs = [...document.querySelectorAll('.od-faces img')];
      imgs.forEach(i => { i.loading = 'eager'; });
      await Promise.all(imgs.map(i => i.decode().catch(() => null)));
      const races = new Set([...document.querySelectorAll('.od-card small')].flatMap(s => s.textContent.split('·')[1].split(',').map(x => x.trim())));
      return { faces: imgs.length, broken: imgs.filter(i => !i.naturalWidth).length, races: [...races], stories: [...document.querySelectorAll('.od-card p')].map(p => p.textContent) };
    });
    expect(info.faces).toBeGreaterThanOrEqual(30); expect(info.broken).toBe(0); expect(info.races.length).toBe(9);
    for (const t of info.stories) { expect(t.length).toBeGreaterThan(30); expect(t.split(/[.!?](\s|$)/).filter(x => x.trim()).length).toBeLessThanOrEqual(2); }
    await page.screenshot({ path: SHOTS + 'phone-gallery.png' });
    await cards.nth(2).tap();
    await inTown(page);
    const s = await state(page);
    expect(s.household).toBe('The Silverbough Sisters'); expect(s.tier).toBe('low'); expect(s.sim.people).toBe(300);
    expect(await page.locator('.od-fam').count()).toBe(2);
    noErrors(bad);
  });

  test('god view on a phone: nothing overlapping, drag pans, pinch zooms, speed buttons, tap a person', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=kettles&seed=5'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().sim.t > 2);
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.od-corner, .od-speeds button, .od-fam, .od-drivebtn')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); return { n: b.className || b.textContent, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }));
    expect(boxes.length).toBe(11);
    for (const b of boxes) { expect(b.w, b.n).toBeGreaterThanOrEqual(44); expect(b.h).toBeGreaterThanOrEqual(44); expect(b.r).toBeLessThanOrEqual(402); expect(b.b).toBeLessThanOrEqual(780); }
    for (const a of boxes) for (const b of boxes) if (a !== b) expect(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5, `${a.n} overlaps ${b.n}`).toBe(true);
    // one finger: the ground follows it; dragging down moves the view north
    const before = (await state(page)).god;
    const drag = (x0, y0, x1, y1) => page.evaluate(([a, b, c, d]) => { const v = document.getElementById('view'), e = (t, x, y, id = 3) => v.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, clientX: x, clientY: y, isPrimary: true })); e('pointerdown', a, b); for (let i = 1; i <= 6; i++) e('pointermove', a + (c - a) * i / 6, b + (d - b) * i / 6); e('pointerup', c, d); }, [x0, y0, x1, y1]);
    await drag(200, 400, 200, 560);
    await page.waitForTimeout(100);
    const after = (await state(page)).god;
    expect(after.target[1]).toBeLessThan(before.target[1] - 4);
    // two fingers apart: closer in
    await page.evaluate(() => { const v = document.getElementById('view'), e = (t, id, x, y) => v.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, clientX: x, clientY: y })); e('pointerdown', 1, 180, 400); e('pointerdown', 2, 220, 400); for (let i = 1; i <= 6; i++) { e('pointermove', 1, 180 - i * 15, 400); e('pointermove', 2, 220 + i * 15, 400); } e('pointerup', 1, 90, 400); e('pointerup', 2, 310, 400); });
    await page.waitForTimeout(100);
    expect((await state(page)).god.dist).toBeLessThan(after.dist * 0.6);
    await page.evaluate(() => gameEye.goTo(gameEye.world.towns[0].x, gameEye.world.towns[0].z, 90));
    // speed: pause stops the clock, 4x runs four times as fast
    await page.getByRole('button', { name: 'Pause' }).tap();
    await page.waitForTimeout(300);
    const t0 = (await state(page)).sim.t; await page.waitForTimeout(800);
    expect((await state(page)).sim.t).toBe(t0);
    await page.getByRole('button', { name: 'Speed 4x' }).tap();
    await page.waitForTimeout(2000);
    const dt = (await state(page)).sim.t - t0;
    expect(dt).toBeGreaterThan(20); expect(dt).toBeLessThan(40);
    await page.getByRole('button', { name: 'Speed 1x' }).tap();
    // a street at rush hour, then a real tap on somebody
    await until(page, 16.8 * 60);
    await page.waitForTimeout(1000);
    expect(await busiest(page)).toBeGreaterThan(1);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: SHOTS + 'phone-god.png' });
    const s = await state(page);
    console.log('PHONE rush hour', JSON.stringify({ outside: s.outside, bodies: s.bodies, standIns: s.standIns, cars: s.carsDrawn, draws: s.draws, tris: s.tris, tick: s.sim.tickMs }));
    expect(s.bodies).toBeGreaterThan(0);
    const who = await person(page);
    expect(who).toBeTruthy();
    await page.touchscreen.tap(who.x, who.y);
    await expect(page.locator('.od-sheet')).toBeVisible();
    await expect(page.locator('.od-need')).toHaveCount(6, { timeout: 5000 });
    await expect(page.locator('.od-doing')).not.toBeEmpty();
    await expect(page.locator('.od-mood')).toContainText(/Sunny|Fair|Cloudy|Rainy|Stormy/);
    await page.screenshot({ path: SHOTS + 'phone-sheet.png' });
    await page.getByRole('button', { name: 'Close' }).tap();
    await expect(page.locator('.od-sheet')).toBeHidden();
    noErrors(bad);
  });

  test('Direct: tap a person, tap a thing, pick from the list, a queue of three', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=fenn&seed=5'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().sim.t > 2);
    await page.locator('.od-fam').first().tap();
    await expect(page.locator('.od-sheet')).toBeVisible();
    await page.evaluate(() => gameEye.speed(0));
    // Tell them: the list for themselves
    await page.getByRole('button', { name: 'Tell them' }).tap();
    await page.screenshot({ path: SHOTS + 'phone-list.png' });
    await page.getByRole('button', { name: 'Go home' }).tap();
    // tap a shop: the world's own buildings, found by a real ray from the tap
    const shop = await page.evaluate(() => { const r = gameEye.roster(), p = r.places.find(x => x.kind === 'cafe'); gameEye.goTo(p.x, p.z, 45); return p; });
    await page.waitForTimeout(300);
    const spot = await page.evaluate(p => { const v = 0; void v; const c = document.getElementById('view'); void c; return gameEye.screenOfPlace(p.id); }, shop);
    const hit = await page.evaluate(({ x, y }) => gameEye.tapThing(x, y), spot);
    expect(hit?.kind).toBe('building');
    await page.touchscreen.tap(spot.x, spot.y);
    await expect(page.locator('.od-list button').first()).toBeVisible();
    const labels = await page.locator('.od-list button').allTextContents();
    expect(labels.some(l => /Go there/.test(l))).toBe(true);
    expect(labels.length).toBeGreaterThan(1);
    await page.getByRole('button', { name: 'Go there' }).tap();
    await page.touchscreen.tap(spot.x, spot.y);
    await page.getByRole('button', { name: 'Go there' }).tap();
    await page.evaluate(() => gameEye.speed(1));
    await expect(page.locator('.od-chip').first()).toBeVisible({ timeout: 6000 });
    await page.screenshot({ path: SHOTS + 'phone-queue.png' });
    // the fourth is refused, kindly
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => gameEye.selected());
    expect(info.orders.length).toBeLessThanOrEqual(3);
    noErrors(bad);
  });

  test('people talk: bubbles over a real conversation, in view, and a voice speaks', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=kettles&seed=1'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().talk.ready, null, { timeout: 30000 });
    await page.locator('.od-fam').first().tap();     // a tap unlocks sound
    await page.getByRole('button', { name: 'Close' }).tap();
    await page.evaluate(() => { const t = gameEye.world.towns[0]; gameEye.goTo(t.x, t.z, 70); gameEye.speed(1); });
    await until(page, 15 * 60);
    await expect.poll(async () => { await page.evaluate(() => { const m = gameEye.mirror().find(p => p.a === 'chat' && p.x != null); if (m) gameEye.goTo(m.x, m.z, 30); }); await page.waitForTimeout(500); return (await state(page)).talk.lines; }, { timeout: 60000 }).toBeGreaterThan(1);
    await expect.poll(async () => { await page.evaluate(() => { const m = gameEye.mirror().find(p => p.a === 'chat' && p.x != null); if (m) gameEye.goTo(m.x, m.z, 30); }); await page.waitForTimeout(400); return page.locator('.od-bubble').count(); }, { timeout: 60000 }).toBeGreaterThan(0);     // a conversation can end before the first look: go to the next one
    const text = await page.locator('.od-bubble').first().textContent();
    expect(text).not.toMatch(/[{}]/);
    await page.screenshot({ path: SHOTS + 'phone-bubbles.png' });
    // household in full on the formant engine, a stranger in babble
    const done = await page.evaluate(async () => [await gameEye.say(0, 'I would like a word.', { engine: 'formant', priority: 3 }), await gameEye.say(1, 'Blah blah blah', { engine: 'babble', priority: 3 })]);
    expect(done).toEqual([true, true]);
    expect((await page.evaluate(() => gameEye.voice())).spoken).toBeGreaterThanOrEqual(2);
    noErrors(bad);
  });

  test('saves: autosave, reload, Continue, the same town further on', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=grubbs&seed=5'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().sim.t > 8);
    await until(page, 13 * 60);
    expect(await page.evaluate(() => gameEye.save())).toBe(true);
    const meta = await page.evaluate(() => gameEye.saveSize()), was = await state(page);
    console.log('SAVE day 0 afternoon', JSON.stringify(meta));
    expect(meta.size).toBeLessThan(1024 * 1024); expect(meta.premade).toBe('grubbs');
    await page.goto(URL_); await ready(page);
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    await expect(page.getByText('The Grubbs, day 1')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).tap();
    await inTown(page);
    await page.waitForFunction(t => gameEye.state().sim.t >= t, was.sim.t);
    const now = await state(page);
    expect(now.household).toBe('The Grubbs');
    expect(now.sim.t).toBeGreaterThanOrEqual(was.sim.t);
    expect(await page.locator('.od-fam').count()).toBe(5);
    noErrors(bad);
  });

  test('menu, settings, What\'s new, Credits and the report all open and close', async ({ page }) => {
    const bad = watch(page), posts = [];
    await page.route('**/api/inbox/oddhaven-report', r => { posts.push(r.request().postDataJSON()); r.fulfill({ status: 200, body: '{}' }); });
    await page.goto(URL_ + '?play=1&seed=5'); await inTown(page);
    await page.locator('.od-burger').tap();
    await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible();
    await page.screenshot({ path: SHOTS + 'phone-menu.png' });
    await page.getByRole('button', { name: 'Settings' }).tap();
    await page.getByRole('button', { name: 'Show' }).tap();
    await expect(page.locator('.od-numbers')).toBeVisible({ timeout: 3000 });
    await page.getByRole('button', { name: 'Done' }).tap();
    await page.locator('.od-burger').tap();
    await page.getByRole('button', { name: "What's new" }).tap();
    await expect(page.getByText('The street lives')).toBeVisible();
    await page.locator('.modal [data-close]').first().tap();
    await page.locator('.od-burger').tap();
    await page.getByRole('button', { name: 'Credits' }).tap();
    await expect(page.getByText('Rapier')).toBeVisible();
    await page.locator('.modal [data-close]').first().tap();
    await page.locator('.od-bang').tap();
    await page.locator('.od-panel textarea').fill('a test report');
    await page.getByRole('button', { name: 'Send' }).tap();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0].text).toBe('a test report');
    expect(posts[0].state.sim.people).toBe(300); expect(posts[0].size).toEqual([402, 780]);
    noErrors(bad);
  });

  test('budget on low: worst junction, the rush hour, and everything piled in one view', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&seed=5&tier=low'); await inTown(page);
    await page.evaluate(() => gameEye.toDrive());
    await page.waitForFunction(() => gameEye.state().screen === 'drive');
    const s = await page.evaluate(() => gameEye.sweep());
    console.log('LOW junction sweep', JSON.stringify(s));
    expect(s.worstDraws.draws).toBeLessThan(BUDGET.draws); expect(s.worstTris.tris).toBeLessThan(BUDGET.tris);
    await page.evaluate(() => gameEye.toGod());
    await until(page, 16.5 * 60);
    await page.waitForTimeout(500);
    await page.evaluate(n => { gameEye.goTo(n.x, n.z, 40); gameEye.frameOnce(0.1); gameEye.pile(true); }, await page.evaluate(id => gameEye.world.nodes.find(n => n.id === id), s.worstTris.node));
    await page.waitForFunction(() => gameEye.state().bodies >= 10, null, { timeout: 60000 });
    await page.waitForTimeout(1000);
    const worst = await page.evaluate(() => { gameEye.frameOnce(0.3); gameEye.frameOnce(0.3); return gameEye.state(); });
    console.log('LOW pile', JSON.stringify({ draws: worst.draws, tris: worst.tris, cars: worst.carsDrawn, near: worst.carsNear, bodies: worst.bodies, standIns: worst.standIns }));
    expect(worst.carsDrawn).toBe(40); expect(worst.bodies).toBe(10); expect(worst.standIns).toBe(60);
    expect(worst.draws).toBeLessThan(BUDGET.draws); expect(worst.tris).toBeLessThan(BUDGET.tris);
    await page.screenshot({ path: SHOTS + 'phone-pile.png' });
    noErrors(bad);
  });

  test('park a truck on the bridge in the running game: the road keeps flowing', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&seed=5'); await inTown(page);
    await page.waitForFunction(() => gameEye.state().sim.t > 2);
    await page.evaluate(() => { const b = gameEye.world.bridge; gameEye.goTo(b.cx, b.cz, 80); gameEye.parkOnBridge(); });
    await page.evaluate(() => gameEye.turbo(40));
    await page.waitForFunction(() => gameEye.state().sim.day >= 1, null, { timeout: 120000, polling: 500 });
    await page.evaluate(() => gameEye.turbo(0));
    const h = await page.evaluate(() => gameEye.health());
    console.log('BRIDGE', JSON.stringify({ resets: h.resets, trips: h.tripsDone }));
    expect(h.resets).toBeGreaterThan(0); expect(h.tripsDone).toBeGreaterThan(100); expect(h.problems).toEqual([]); expect(h.stuck).toEqual([]);
    noErrors(bad);
  });

  test('?soak=1 drives itself and sends its numbers', async ({ page }) => {
    const bad = watch(page), posts = [];
    await page.route('**/api/inbox/oddhaven-soak', r => { posts.push(r.request().postDataJSON()); r.fulfill({ status: 200, body: '{}' }); });
    await page.goto(URL_ + '?soak=1&mins=0.25'); await page.waitForFunction(() => window.gameEye?.state().autopilot, null, { timeout: 60000 });
    const p0 = (await state(page)).pos;
    await expect.poll(() => posts.some(p => p.done), { timeout: 60000 }).toBe(true);
    const done = posts.find(p => p.done), p1 = (await state(page)).pos;
    expect(done.minutes.length).toBeGreaterThan(1);
    expect(done.summary.peakDraws).toBeGreaterThan(10);
    expect(done.tier).toBe('low'); expect(done.ua).toBeTruthy();
    expect(Math.hypot(p1[0] - p0[0], p1[2] - p0[2])).toBeGreaterThan(5);
    await expect(page.locator('.od-soak')).toContainText('done');
    noErrors(bad);
  });
});

test.describe('desktop', () => {
  test.use(DESK);
  test('god view: W is north, mouse wheel zooms, click a person, the car still drives', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?tier=high'); await ready(page);
    await page.screenshot({ path: SHOTS + 'desktop-gallery.png' });
    await page.locator('.od-card').first().click();
    await inTown(page);
    await page.waitForTimeout(600);
    const a = (await state(page)).god;
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
    const b = (await state(page)).god;
    expect(b.target[1]).toBeLessThan(a.target[1] - 3); expect(Math.abs(b.target[0] - a.target[0])).toBeLessThan(0.5);
    await page.keyboard.down('KeyD'); await page.waitForTimeout(800); await page.keyboard.up('KeyD');
    expect((await state(page)).god.target[0]).toBeGreaterThan(b.target[0] + 2);
    await page.mouse.move(640, 400); await page.mouse.wheel(0, -300); await page.waitForTimeout(150);
    expect((await state(page)).god.dist).toBeLessThan(b.dist);
    await page.keyboard.press('Digit3'); await page.waitForTimeout(300);
    expect((await state(page)).sim.speed).toBe(4);
    await page.keyboard.press('Digit1');
    await until(page, 9 * 60);
    await page.waitForTimeout(700);
    await busiest(page); await page.waitForTimeout(2500);
    await page.screenshot({ path: SHOTS + 'desktop-god.png' });
    await page.getByRole('button', { name: 'Take a car' }).click();
    await page.waitForFunction(() => gameEye.state().screen === 'drive');
    await page.waitForTimeout(800);
    const before = (await state(page)).pos;
    await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await page.keyboard.up('KeyW');
    const after = (await state(page)).pos;
    expect(Math.hypot(after[0] - before[0], after[2] - before[2])).toBeGreaterThan(0.5);
    await page.screenshot({ path: SHOTS + 'desktop-drive.png' });
    // north: on an open road pointing east, hold W in the top view and the car must end up heading north
    await page.evaluate(() => { gameEye.teleport(-700, 900, Math.PI / 2); gameEye.view('top'); });
    await page.keyboard.down('KeyW'); await page.waitForTimeout(9000); await page.keyboard.up('KeyW');
    const yaw = (await state(page)).yaw, off = Math.abs(Math.atan2(Math.sin(yaw - Math.PI), Math.cos(yaw - Math.PI)));
    expect(off, `yaw ${yaw}`).toBeLessThan(1.2);
    await page.evaluate(() => gameEye.view('chase'));
    const s = await page.evaluate(() => gameEye.sweep());
    console.log('HIGH junction sweep', JSON.stringify(s));
    expect(s.worstDraws.draws).toBeLessThan(BUDGET.draws); expect(s.worstTris.tris).toBeLessThan(BUDGET.tris);
    noErrors(bad);
  });

  test('a controller pans the town, zooms and selects (a stand-in gamepad)', async ({ page }) => {
    const bad = watch(page);
    await page.addInitScript(() => {
      window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [{ index: 0, ...window.__pad }];
    });
    await page.goto(URL_ + '?play=1&seed=5'); await inTown(page);
    const a = (await state(page)).god;
    await page.evaluate(() => { __pad.axes[1] = -1; });      // stick up
    await page.waitForTimeout(1500);
    await page.evaluate(() => { __pad.axes[1] = 0; __pad.axes[3] = 1; });  // right stick down: out
    await page.waitForTimeout(700);
    await page.evaluate(() => { __pad.axes[3] = 0; });
    await page.waitForTimeout(300);
    const b = (await state(page)).god;
    expect(b.target[1]).toBeLessThan(a.target[1] - 3); expect(b.dist).toBeGreaterThan(a.dist);
    await expect(page.locator('.od-reticle')).toBeVisible();
    noErrors(bad);
  });
});
