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
const ready = page => page.waitForFunction(() => window.gameEye?.state().bodiesBuilt >= 10, null, { timeout: 90000 });
const noErrors = bad => expect(bad.filter(t => !/api\/inbox|Failed to load resource/.test(t))).toEqual([]);

test.describe('phone', () => {
  test.use(PHONE);
  test('title, drive, controls in reach, nothing overlapping', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_); await ready(page);
    await expect(page.getByRole('button', { name: 'Drive' })).toBeVisible();
    await page.screenshot({ path: SHOTS + 'phone-title.png' });
    await page.getByRole('button', { name: 'Drive' }).tap();
    expect((await page.evaluate(() => gameEye.state())).tier).toBe('low');
    await page.waitForTimeout(1500);
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.od-corner, .od-gas, .od-brake, .od-horn, .od-view')].map(b => { const r = b.getBoundingClientRect(); return { n: b.className, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }));
    expect(boxes.length).toBe(6);
    for (const b of boxes) { expect(b.w).toBeGreaterThanOrEqual(44); expect(b.h).toBeGreaterThanOrEqual(44); expect(b.r).toBeLessThanOrEqual(402); expect(b.b).toBeLessThanOrEqual(780); }
    for (const a of boxes) for (const b of boxes) if (a !== b) expect(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, `${a.n} overlaps ${b.n}`).toBe(true);
    await page.screenshot({ path: SHOTS + 'phone-drive.png' });
    // GAS moves the car
    const p0 = (await page.evaluate(() => gameEye.state())).pos;
    const gas = page.locator('.od-gas'), box = await gas.boundingBox();
    await page.evaluate(([x, y]) => { const e = document.querySelector('.od-gas'); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: x, clientY: y })); }, [box.x + 20, box.y + 20]);
    await page.waitForTimeout(3000);
    await page.evaluate(() => document.querySelector('.od-gas').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })));
    const p1 = (await page.evaluate(() => gameEye.state())).pos;
    expect(Math.hypot(p1[0] - p0[0], p1[2] - p0[2])).toBeGreaterThan(0.5);
    noErrors(bad);
  });

  test('menu, settings, What\'s new, Credits and the report all open and close', async ({ page }) => {
    const bad = watch(page), posts = [];
    await page.route('**/api/inbox/oddhaven-report', r => { posts.push(r.request().postDataJSON()); r.fulfill({ status: 200, body: '{}' }); });
    await page.goto(URL_ + '?play=1'); await ready(page);
    await page.locator('.od-burger').tap();
    await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible();
    await page.screenshot({ path: SHOTS + 'phone-menu.png' });
    await page.getByRole('button', { name: 'Settings' }).tap();
    await page.getByRole('button', { name: 'Show' }).tap();
    await expect(page.locator('.od-numbers')).toBeVisible({ timeout: 3000 });
    await page.getByRole('button', { name: 'Done' }).tap();
    await page.locator('.od-burger').tap();
    await page.getByRole('button', { name: "What's new" }).tap();
    await expect(page.getByText('First drive')).toBeVisible();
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
    expect(posts[0].perf.draws).toBeGreaterThan(0);
    expect(posts[0].state.build).toBeTruthy(); expect(posts[0].size).toEqual([402, 780]);
    noErrors(bad);
  });

  test('budget on low: worst junction under 180 draws and 350k triangles', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?play=1&tier=low'); await ready(page);
    const s = await page.evaluate(() => gameEye.sweep());
    console.log('LOW junction sweep', JSON.stringify(s));
    expect(s.worstDraws.draws).toBeLessThan(BUDGET.draws); expect(s.worstTris.tris).toBeLessThan(BUDGET.tris);
    // the true worst case: all 40 cars piled round the player at the busiest crossing
    await page.evaluate(n => { gameEye.teleport(n.x, n.z, 0.5, n.y); gameEye.pile(true); }, await page.evaluate(id => gameEye.world.nodes.find(n => n.id === id), s.worstTris.node));
    await page.waitForTimeout(1500);
    const worst = await page.evaluate(() => { gameEye.frameOnce(0.3); gameEye.frameOnce(0.3); return gameEye.state(); });
    expect(worst.carsDrawn).toBe(40); expect(worst.standIns).toBe(60); expect(worst.bodies).toBe(10);
    console.log('LOW 40-car pile', JSON.stringify({ draws: worst.draws, tris: worst.tris, cars: worst.carsDrawn, near: worst.carsNear, bodies: worst.bodies, standIns: worst.standIns }));
    expect(worst.draws).toBeLessThan(BUDGET.draws); expect(worst.tris).toBeLessThan(BUDGET.tris);
    await page.screenshot({ path: SHOTS + 'phone-pile.png' });
    noErrors(bad);
  });

  test('?soak=1 drives itself and sends its numbers', async ({ page }) => {
    const bad = watch(page), posts = [];
    await page.route('**/api/inbox/oddhaven-soak', r => { posts.push(r.request().postDataJSON()); r.fulfill({ status: 200, body: '{}' }); });
    await page.goto(URL_ + '?soak=1&mins=0.25'); await page.waitForFunction(() => window.gameEye?.state().autopilot, null, { timeout: 60000 });
    const p0 = (await page.evaluate(() => gameEye.state())).pos;
    await expect.poll(() => posts.some(p => p.done), { timeout: 60000 }).toBe(true);
    const done = posts.find(p => p.done), p1 = (await page.evaluate(() => gameEye.state())).pos;
    expect(done.minutes.length).toBeGreaterThan(1);
    expect(done.summary.peakDraws).toBeGreaterThan(10);
    expect(done.tier).toBe('low'); expect(done.ua).toBeTruthy();
    expect(Math.hypot(p1[0] - p0[0], p1[2] - p0[2])).toBeGreaterThan(5);
    await expect(page.locator('.od-soak')).toContainText('done');
    await page.screenshot({ path: SHOTS + 'phone-soak.png' });
    noErrors(bad);
  });
});

test.describe('desktop', () => {
  test.use(DESK);
  test('keyboard drives; top-down W is north; budget on high', async ({ page }) => {
    const bad = watch(page);
    await page.goto(URL_ + '?tier=high'); await ready(page);
    await page.getByRole('button', { name: 'Drive' }).click();
    await page.waitForTimeout(800);
    const before = (await page.evaluate(() => gameEye.state())).pos;
    await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await page.keyboard.up('KeyW');
    const after = (await page.evaluate(() => gameEye.state())).pos;
    expect(Math.hypot(after[0] - before[0], after[2] - before[2])).toBeGreaterThan(0.5);
    await page.screenshot({ path: SHOTS + 'desktop-drive.png' });
    // north: on an open road pointing east, hold W in the top view and the car must end up heading north
    await page.evaluate(() => { gameEye.teleport(-700, 900, Math.PI / 2); gameEye.view('top'); });
    await page.keyboard.down('KeyW'); await page.waitForTimeout(9000); await page.keyboard.up('KeyW');
    const yaw = (await page.evaluate(() => gameEye.state())).yaw, off = Math.abs(Math.atan2(Math.sin(yaw - Math.PI), Math.cos(yaw - Math.PI)));
    expect(off, `yaw ${yaw}`).toBeLessThan(1.2);
    await page.screenshot({ path: SHOTS + 'desktop-top.png' });
    await page.evaluate(() => gameEye.view('chase'));
    const s = await page.evaluate(() => gameEye.sweep());
    console.log('HIGH junction sweep', JSON.stringify(s));
    expect(s.worstDraws.draws).toBeLessThan(BUDGET.draws); expect(s.worstTris.tris).toBeLessThan(BUDGET.tris);
    noErrors(bad);
  });

  test('a controller steers (a stand-in gamepad)', async ({ page }) => {
    const bad = watch(page);
    await page.addInitScript(() => {
      const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 7, value: i === 7 ? 1 : 0 }));
      navigator.getGamepads = () => [{ index: 0, axes: [0, 0, 0, 0], buttons }];
    });
    await page.goto(URL_ + '?play=1'); await ready(page);
    const a = (await page.evaluate(() => gameEye.state())).pos; await page.waitForTimeout(3000);
    const b = (await page.evaluate(() => gameEye.state())).pos;
    expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeGreaterThan(0.5);
    noErrors(bad);
  });
});
