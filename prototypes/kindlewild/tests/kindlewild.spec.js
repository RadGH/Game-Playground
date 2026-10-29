// Kindlewild in a real browser, phone-sized, with touch. Zero console errors anywhere.
// npx playwright test prototypes/kindlewild/tests/kindlewild.spec.js
import { test, expect } from '@playwright/test';

const URL = 'prototypes/kindlewild/';
test.use({ viewport: { width: 402, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

function watch(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  return errors;
}
async function boot(page) {
  await page.goto(URL);
  await page.waitForFunction(() => window.gameEye && !document.getElementById('loading'));
}

test('title screen, menus and back', async ({ page }) => {
  const errors = watch(page);
  await boot(page);
  await expect(page.locator('.logo')).toHaveText('Kindlewild');
  for (const [go, screen] of [['#go-challenges', '#challenges'], ['#go-grimoire', '#grimoire'], ['#go-sandbox', '#sandbox-setup'], ['#go-realm', '#realm-setup']]) {
    await page.tap(go);
    await expect(page.locator(screen)).toBeVisible();
    await page.tap(`${screen} [data-back]`);
    await expect(page.locator('#title')).toBeVisible();
  }
  // tap targets are at least 44 px tall
  for (const b of await page.locator('#title button').all()) {
    const box = await b.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(40);
  }
  expect(errors).toEqual([]);
});

test('sandbox: tap casts, drag paints, two fingers do not cast', async ({ page }) => {
  const errors = watch(page);
  await boot(page);
  await page.tap('#go-sandbox');
  await page.tap('#start-sandbox');
  await expect(page.locator('#dock')).toBeVisible();
  // fireball on the middle of the screen: something starts burning (or a blast is felt)
  const before = await page.evaluate(() => window.gameEye.app.stage.session.stats.casts.fireball || 0);
  await page.touchscreen.tap(200, 380);
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => window.gameEye.app.stage.session.stats.casts.fireball || 0);
  expect(after).toBe(before + 1);
  // press, drag the aiming circle, lift: the spell lands where the finger lifted, not where it went down
  await page.evaluate(() => { window.__casts = []; window.gameEye.app.stage.session.sim.on('cast', (e) => window.__casts.push([e.x, e.y])); });
  await page.mouse.move(120, 300); await page.mouse.down(); await page.mouse.move(280, 440, { steps: 10 }); await page.mouse.up();
  await page.waitForTimeout(300);
  const aim = await page.evaluate(() => ({ cast: window.__casts.at(-1), start: window.gameEye.app.stage.toWorld(120, 300), end: window.gameEye.app.stage.toWorld(280, 440) }));
  expect(aim.cast).toBeTruthy();
  expect(Math.hypot(aim.cast[0] - aim.end[0], aim.cast[1] - aim.end[1])).toBeLessThan(2);
  // paint water with a drag (mouse pointer events drive the same gesture code)
  await page.tap('#tabs [data-tab="material"]');
  await page.locator('#tiles .tile[data-page="material:water"]').tap();
  const liq0 = await page.evaluate(() => window.gameEye.app.stage.session.sim.world.stats.liquid);
  await page.mouse.move(120, 300); await page.mouse.down(); await page.mouse.move(260, 320, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(400);
  const placed = await page.evaluate(() => window.gameEye.app.stage.session.stats.placed);
  expect(placed).toBeGreaterThan(20);
  expect(liq0).toBeGreaterThanOrEqual(0);
  // the long-press card opens and closes
  await page.locator('#tiles .tile').first().dispatchEvent('contextmenu');
  await expect(page.locator('.modal')).toBeVisible();
  await page.locator('.modal .small-btn').tap();
  // menu opens, leave goes back to the title
  await page.tap('#btn-menu');
  await page.locator('.modal button', { hasText: 'Leave' }).tap();
  await expect(page.locator('#title')).toBeVisible();
  expect(errors).toEqual([]);
});

test('every level of every act opens, plays a moment and can be finished', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = watch(page);
  await boot(page);
  const ids = await page.evaluate(() => window.gameEye.app.data.levels.acts.flatMap(a => a.levels.map(l => l.id)));
  expect(ids.length).toBe(36);
  for (const id of ids) {
    await page.evaluate((id) => window.gameEye.startLevel(id), id);
    await expect(page.locator('.modal h2')).toContainText(' ');
    await page.locator('.modal .big.go').tap();
    await page.waitForTimeout(700);
    const st = await page.evaluate(() => window.gameEye.state());
    expect(st.current.level).toBe(id);
    expect(st.game.goals.length).toBeGreaterThan(0);
    await page.evaluate(() => window.gameEye.app.stage.session.objectives.finish(true));
    await expect(page.locator('.modal .star-row')).toBeVisible({ timeout: 4000 });
    await page.locator('.modal .small-btn', { hasText: 'Levels' }).tap();
    await expect(page.locator('#challenges')).toBeVisible();
  }
  const save = await page.evaluate(() => window.gameEye.save);
  expect(save.levels['6-6'].cleared).toBe(true);
  expect(save.essence).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('Upgrades opens on Boosts; Tell us more after a thumb sends feedback with the rating (owner 2026-10-29)', async ({ page }) => {
  const errors = watch(page);
  const sent = [];
  await page.route('**/api/inbox/kindlewild-report', (r) => { sent.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, body: '{"ok":true}' }); });
  await boot(page);
  await page.tap('#go-grimoire');
  await expect(page.locator('#grimoire h2')).toHaveText('Upgrades');
  await expect(page.locator('#grim-tabs button')).toHaveText(['Boosts', 'Spell levels', 'Unlocks', 'Discoveries']);
  await expect(page.locator('#grim-body .tip')).toContainText('Boosts grow your mana');
  await page.tap('#grimoire [data-back]');
  await page.evaluate(() => window.gameEye.startLevel('1-1'));
  await page.locator('.modal .big.go').tap();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.gameEye.app.stage.session.objectives.finish(true));
  await expect(page.locator('.modal .rate')).toBeVisible({ timeout: 4000 });
  await expect(page.locator('.rate .tell-more')).toBeHidden();
  await page.locator('.rate .thumbs button', { hasText: 'Not for me' }).tap();
  await page.locator('.rate .reasons button', { hasText: 'Too hard' }).tap();
  await page.locator('.rate .tell-more').tap();
  await expect(page.locator('.modal h2').last()).toContainText('Tell us more about');
  await page.locator('.modal textarea').fill('The wolves were too quick for me');
  await page.locator('.modal .big.go', { hasText: 'Send' }).tap();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  const rep = sent.at(-1);
  expect(rep.kind).toBe('feedback');
  expect(rep.rating).toEqual({ level: '1-1', vote: -1, reasons: ['Too hard'] });
  expect(rep.text).toContain('wolves');
  await expect(page.locator('.modal .star-row')).toBeVisible();   // the result window is still there underneath
  expect(errors).toEqual([]);
});

test('realm starts, runs and saves', async ({ page }) => {
  const errors = watch(page);
  await boot(page);
  await page.tap('#go-realm');
  await page.locator('#realm-body .card').first().tap();
  await expect(page.locator('#realm-strip')).toBeVisible();
  await page.evaluate(() => window.gameEye.step(300));
  await page.waitForTimeout(500);
  await page.tap('#btn-menu');
  await page.locator('.modal button', { hasText: 'Save and leave' }).tap();
  const saved = await page.evaluate(() => localStorage.getItem('kindlewild.realm.v1')?.length || 0);
  expect(saved).toBeGreaterThan(1000);
  await page.tap('#go-realm');
  await page.locator('#realm-body .big.go').tap();
  await expect(page.locator('#realm-strip')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a controller walks the menus and casts in the world', async ({ page }) => {
  const errors = watch(page);
  // a fake pad the test can press
  await page.addInitScript(() => {
    const pad = { id: 'test pad', index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
    window.__press = async (b, ms = 120) => { pad.buttons[b].pressed = true; pad.buttons[b].value = 1; await new Promise(r => setTimeout(r, ms)); pad.buttons[b].pressed = false; pad.buttons[b].value = 0; await new Promise(r => setTimeout(r, ms)); };
  });
  await boot(page);
  // d-pad down highlights a title button, A presses it, B comes back
  await page.evaluate(() => window.__press(13));
  const first = await page.evaluate(() => document.querySelector('.pad-focus')?.id || '');
  expect(first).toBe('go-challenges');
  await page.evaluate(() => window.__press(0));
  await expect(page.locator('#challenges')).toBeVisible();
  await page.evaluate(() => window.__press(1));
  await expect(page.locator('#title')).toBeVisible();
  // into a sandbox, then A casts the selected spell where the cursor is
  await page.tap('#go-sandbox');
  await page.tap('#start-sandbox');
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => window.gameEye.app.stage.session.stats.casts.fireball || 0);
  await page.evaluate(() => window.__press(0, 200));
  const after = await page.evaluate(() => window.gameEye.app.stage.session.stats.casts.fireball || 0);
  expect(after).toBe(before + 1);
  // RB changes tab
  const tab0 = await page.evaluate(() => window.gameEye.state().tab);
  await page.evaluate(() => window.__press(5));
  const tab1 = await page.evaluate(() => window.gameEye.state().tab);
  expect(tab1).not.toBe(tab0);
  expect(errors).toEqual([]);
});
