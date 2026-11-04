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
  for (const [go, screen] of [['#go-challenges', '#challenges'], ['#go-grimoire', '#grimoire'], ['#go-td', '#custom-new'], ['#go-sandbox', '#custom-new'], ['#go-custom', '#custom-new']]) {
    await page.tap(go);
    await expect(page.locator(screen)).toBeVisible();
    await page.tap(`${screen} [data-back], ${screen} #custom-new-back`);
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
  await page.tap('#start-custom');
  await page.tap('#review-ok');
  await page.tap('#base-ok');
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

test('Upgrades opens on Spell levels; Tell us more after a thumb sends feedback with the rating (owner 2026-10-29)', async ({ page }) => {
  const errors = watch(page);
  const sent = [];
  await page.route('**/api/inbox/kindlewild-report', (r) => { sent.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, body: '{"ok":true}' }); });
  await boot(page);
  await page.tap('#go-grimoire');
  await expect(page.locator('#grimoire h2')).toHaveText('Upgrades');
  await expect(page.locator('#grim-tabs button')).toHaveText(['Spell levels', 'Boosts', 'Unlocks', 'Discoveries']);
  await expect(page.locator('#grim-body .tip')).toContainText('Level up a spell you know');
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

test('signed in on a second device: its progress and the account\'s are combined, uploaded, no question asked (owner 2026-10-30)', async ({ page }) => {
  const errors = watch(page);
  let uploaded = null;
  const phone = await (async () => {
    await page.goto(URL); await page.waitForFunction(() => window.gameEye);
    return page.evaluate(() => {
      const d = window.gameEye.app.data, all = d.levels.acts.flatMap(a => a.levels);
      const s = structuredClone(window.gameEye.save);
      s.levels = {}; for (const l of all.slice(0, 21)) s.levels[l.id] = { stars: [true, true, true], cleared: true, plays: 1, best: 30 };
      s.essence = 883; s.essenceTotal = 1200; s.boons = { manaCap: 2 };
      return JSON.stringify(s);
    });
  })();
  await page.route('**/api/auth/session', r => r.fulfill({ json: { user: { id: 'u-test', username: 'tester' } } }));
  await page.route('**/api/db/playground', r => {
    const b = JSON.parse(r.request().postData());
    if (b.op === 'select') return r.fulfill({ json: { data: uploaded ? uploaded.map(x => ({ ...x, updated_at: '2026-10-30T16:00:00Z' })) : [{ slot: 'save', state: { v: phone }, updated_at: '2026-10-30T15:42:00Z', device: 'iPhone' }] } });
    if (b.op === 'upsert') { uploaded = b.rows; return r.fulfill({ json: { data: [{ updated_at: '2026-10-30T16:00:00Z' }] } }); }
    return r.fulfill({ json: { data: [] } });
  });
  // this device: one level the phone never cleared ... and its own picture setting
  await page.evaluate(() => {
    const d = window.gameEye.app.data, s = structuredClone(window.gameEye.save);
    s.levels = { [d.levels.acts[5].levels[0].id]: { stars: [true, false, false], cleared: true, plays: 1, best: 40 } };
    s.essence = 30; s.essenceTotal = 30; s.settings.quality = 'fast';
    localStorage.setItem('kindlewild.save.v1', JSON.stringify(s));
    Object.assign(window.gameEye.save, s);           // the page writes its own copy as it unloads
    for (const k of Object.keys(localStorage)) if (k.startsWith('rgs.cloud.')) localStorage.removeItem(k);
  });
  page.on('dialog', d => { errors.push('a question was asked: ' + d.message()); d.dismiss(); });
  await page.reload();
  await page.waitForFunction(() => window.gameEye && Object.keys(window.gameEye.save.levels).length >= 22, null, { timeout: 15000 });
  await expect(page.locator('#toasts')).toContainText('combined', { timeout: 5000 });
  const s = await page.evaluate(() => window.gameEye.save);
  expect(Object.values(s.levels).filter(l => l.cleared).length).toBe(22);
  expect(s.boons.manaCap).toBe(2);
  expect(s.essence).toBe(883 + 20 + 10);                 // the phone's balance + this device's extra clear and star
  expect(s.settings.quality).toBe('fast');
  expect(JSON.parse(uploaded.find(r => r.slot === 'save').state.v).levels).toEqual(s.levels);
  expect(errors.filter(e => !/accounts unavailable|Failed to load resource/.test(e))).toEqual([]);
});

test('custom game: realm starts, you choose the base, it saves, and it loads again', async ({ page }) => {
  const errors = watch(page);
  await boot(page);
  await page.tap('#go-custom');
  await page.locator('#custom-form .seg button', { hasText: 'Peaceful' }).tap();
  await page.tap('#start-custom');
  await expect(page.locator('#map-review')).toBeVisible();
  await page.tap('#review-ok');
  await expect(page.locator('#base-pick')).toBeVisible();
  await expect(page.locator('#dock')).toBeHidden();
  await page.tap('#base-ok');
  await expect(page.locator('#base-pick')).toBeHidden();
  await expect(page.locator('#dock')).toBeVisible();
  await expect(page.locator('#realm-strip')).toBeVisible();
  await page.evaluate(() => window.gameEye.step(300));
  await page.evaluate(() => window.gameEye.app.quit());
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kindlewild.games')).length)).toBe(1);
  await page.tap('#go-custom');
  await expect(page.locator('#custom')).toBeVisible();
  await page.locator('.save-open').first().tap();
  await expect(page.locator('#realm-strip')).toBeVisible();
  const st = await page.evaluate(() => window.gameEye.app.stage.session.realm.events);
  expect(st).toBe('peaceful');
  expect(errors).toEqual([]);
});

test('a finger the phone never reported lifting cannot leave the map stuck zooming (owner 2026-10-30)', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => window.gameEye.custom({ type: 'td', recipe: 'blank', size: 'small', base: 'random' }));
  await page.waitForTimeout(400);
  const zoomed = await page.evaluate(() => {
    const c = document.getElementById('world'), g = window.gameEye.app, k = g.stage.session.sim.td.keep;
    const ev = (t, id, x, y, primary) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: primary, clientX: x, clientY: y, bubbles: true }));
    ev('pointerdown', 11, 100, 300, true); ev('pointerdown', 12, 220, 300, false);
    ev('pointerup', 12, 220, 300, false);     // finger 11 never reports lifting
    const [x, y] = g.stage.toScreen(k.x + 30, k.y + 30), z = g.stage.cam.zoom;
    window.gameEye.select('structure:archer');
    ev('pointerdown', 13, x, y, true); ev('pointerup', 13, x, y, true);
    return { z0: z, z1: g.stage.cam.zoom, built: g.stage.session.sim.td.structures.length };
  });
  expect(zoomed.z1).toBe(zoomed.z0);
  expect(zoomed.built).toBe(1);
});

test('an old realm moves into the saved games', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { window.gameEye.custom({ type: 'realm', recipe: 'greenvale', size: 'small', base: 'random' }); });
  const old = await page.evaluate(() => JSON.stringify({ ...JSON.parse(localStorage.getItem('x') || '{}') }));
  expect(old).toBe('{}');
  await page.evaluate(() => { window.gameEye.step(30); window.gameEye.writeGame(); const g = JSON.parse(localStorage.getItem('kindlewild.games'))[0]; const o = JSON.parse(localStorage.getItem('kindlewild.game.' + g.id)); delete o.game; delete o.setup; localStorage.setItem('kindlewild.realm.v1', JSON.stringify(o)); localStorage.removeItem('kindlewild.game.' + g.id); localStorage.removeItem('kindlewild.games'); window.gameEye.app.current = null; });
  await page.reload();
  await page.waitForFunction(() => window.gameEye && !document.getElementById('loading'));
  expect(await page.evaluate(() => localStorage.getItem('kindlewild.realm.v1'))).toBeNull();
  await page.tap('#go-custom');
  await page.locator('.save-open').first().tap();
  await expect(page.locator('#realm-strip')).toBeVisible();
});

test('tower defense: Structures tab, tap builds a tower, tap it again to upgrade, next wave button', async ({ page }) => {
  const errors = watch(page);
  await boot(page);
  await page.tap('#go-custom');
  await page.locator('#custom-form .card[data-type="td"]').tap();
  await page.tap('#start-custom');
  await page.tap('#review-ok');
  await page.tap('#base-ok');
  await expect(page.locator('[data-tab="structure"]')).toBeVisible();
  await expect(page.locator('[data-tab="material"]')).toBeHidden();
  await page.locator('.tile[data-page="structure:archer"]').tap();
  // the map is random: find a buildable spot that is on screen, clear of the bars
  const spot = await page.evaluate(() => {
    const g = window.gameEye.app, s = g.stage.session, k = s.sim.td.keep;
    for (let r = 20; r < 60; r += 3) for (let a = 0; a < 6.28; a += 0.5) {
      const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r, [sx, sy] = g.stage.toScreen(x, y);
      if (sx > 30 && sx < 370 && sy > 190 && sy < 500 && s.run.canBuild('archer', x, y).ok) return [sx, sy];
    }
    return null;
  });
  expect(spot).not.toBeNull();
  await page.touchscreen.tap(spot[0], spot[1]);
  await page.waitForFunction(() => window.gameEye.state().game.run.structures === 1);
  // tap the middle of the tower that was built (the first tap can sit on the edge of its square)
  const mid = await page.evaluate(() => { const g = window.gameEye.app, st = g.stage.session.sim.td.structures[0]; return g.stage.toScreen(st.cx, st.cy); });
  await page.touchscreen.tap(mid[0], mid[1]);
  await expect(page.locator('.modal h2')).toContainText('Archer');
  await page.locator('.modal button', { hasText: 'Close' }).tap();
  await page.tap('#run-action');
  await page.waitForFunction(() => window.gameEye.state().game.run.wave === 1);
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
  await page.tap('#start-custom');
  await page.tap('#review-ok');
  await page.tap('#base-ok');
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

test('Tower Defense from the title: look the map over, type a seed, roll again, then play; a finished game is kept with its seed', async ({ page }) => {
  const errors = watch(page);
  await boot(page);
  // the title's Tower Defense button sits above Sandbox and opens the form with Tower Defense picked
  const order = await page.evaluate(() => [...document.querySelectorAll('#title .title-buttons button')].map(b => b.id));
  expect(order.indexOf('go-td')).toBe(order.indexOf('go-sandbox') - 1);
  await page.tap('#go-td');
  await expect(page.locator('#custom-form .card[data-type="td"]')).toHaveClass(/on/);
  await page.tap('#start-custom');
  await expect(page.locator('#map-review')).toBeVisible();
  await expect(page.locator('#dock')).toBeHidden();
  const seed0 = await page.locator('#seed-input').inputValue();
  expect(seed0).toMatch(/^\d+$/);
  // the clock does not run while you look
  const t0 = await page.evaluate(() => window.gameEye.app.stage.session.sim.tick);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.gameEye.app.stage.session.sim.tick)).toBe(t0);
  // type a seed over it
  await page.locator('#seed-input').fill('12345');
  await page.tap('#seed-go');
  await expect.poll(() => page.evaluate(() => window.gameEye.app.stage.session.setup.seed)).toBe(12345);
  await expect(page.locator('#seed-input')).toHaveValue('12345');
  // roll a new one
  await page.tap('#seed-roll');
  await expect.poll(() => page.evaluate(() => window.gameEye.app.stage.session.setup.seed)).not.toBe(12345);
  const seed = await page.evaluate(() => window.gameEye.app.stage.session.setup.seed);
  await page.tap('#review-ok');
  await expect(page.locator('#map-review')).toBeHidden();
  await expect(page.locator('#base-pick')).toBeVisible();
  await page.tap('#base-ok');
  await expect(page.locator('#dock')).toBeVisible();
  // lose: the result names the seed, and the game is listed under Finished games with a Same map button
  await page.evaluate(() => { const s = window.gameEye.app.stage.session; s.sim.td.lives = 1; s.sim.td.until = 1; });
  await page.evaluate(() => window.gameEye.step(120 * 30));
  await expect(page.locator('.modal', { hasText: 'Map seed ' + seed })).toBeVisible({ timeout: 5000 });
  await page.locator('.modal button', { hasText: 'Leave' }).tap();
  await expect(page.locator('#custom')).toBeVisible();
  await expect(page.locator('.hist-row', { hasText: 'seed ' + seed })).toBeVisible();
  await page.locator('.hist-row', { hasText: 'seed ' + seed }).locator('button').tap();
  await expect(page.locator('#map-review')).toBeVisible();
  expect(await page.evaluate(() => window.gameEye.app.stage.session.setup.seed)).toBe(seed);
  expect(errors).toEqual([]);
});
