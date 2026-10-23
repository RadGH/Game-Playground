// Knockabout client: the whole couch flow in a real browser — title, joining with gamepads (faked through
// navigator.getGamepads) and both keyboard halves, the piece-by-piece builder, the setup screen's arena pictures, a match
// on the REAL sim, results with the rating reasons, the per-player vote, and the phone layout.
// Run: npx playwright test prototypes/knockabout/tests/knockabout.spec.js   (KA_BASE=http://127.0.0.1:8474/ to use another server)
import { test, expect } from '@playwright/test';

const BASE = process.env.KA_BASE || '';
const URL = BASE + 'prototypes/knockabout/index.html';
test.use({ launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

/** Fake gamepads: window.__pad(i, { buttons: {0: true}, axes: [x, y] }) sets one; getGamepads() returns them. */
const PADS = () => {
  const pads = [];
  const mk = i => ({ index: i, id: 'Test pad ' + i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  window.__pad = (i, { buttons = {}, axes = [0, 0] } = {}) => {
    pads[i] = pads[i] || mk(i);
    pads[i].buttons.forEach((b, n) => { b.pressed = !!buttons[n]; b.value = buttons[n] ? 1 : 0; });
    pads[i].axes = [axes[0] || 0, axes[1] || 0, 0, 0];
  };
  navigator.getGamepads = () => pads.map(p => p || null);
};
const frames = (page, n = 3) => page.evaluate(n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
/** Press and release a pad button over a few frames (the game reads presses once a frame). */
async function tap(page, i, button) {
  await page.evaluate(([i, b]) => window.__pad(i, { buttons: { [b]: true } }), [i, button]); await frames(page, 3);
  await page.evaluate(i => window.__pad(i, {}), i); await frames(page, 3);
}
async function boot(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(PADS);
  await page.goto(URL);
  await page.waitForFunction(() => window.knockabout?.screen === 'title', null, { timeout: 90_000 });
  return errors;
}

test('boots on the real sim, joins with two gamepads and both keyboard halves, menus move with the d-pad', async ({ page }) => {
  const errors = await boot(page);
  expect(await page.evaluate(() => document.body.dataset.sim)).toBe('real');
  await page.evaluate(() => { window.__pad(0, {}); window.__pad(1, {}); });
  await tap(page, 0, 0);                                         // A on pad 1: to the lobby, and pad 1 joins
  await expect.poll(() => page.evaluate(() => window.knockabout.screen)).toBe('lobby');
  await tap(page, 1, 0);                                         // pad 2 joins
  await page.keyboard.press('KeyQ'); await frames(page);          // left half of the keyboard joins
  await page.keyboard.press('Numpad7'); await frames(page);       // right half joins
  const devs = await page.evaluate(() => window.knockabout.players.map(p => p.dev));
  expect(devs).toEqual(['pad0', 'pad1', 'kb1', 'kb2']);
  await expect(page.locator('.card:not(.empty)')).toHaveCount(4);
  // B leaves (pad 2), A readies
  await tap(page, 1, 1);
  await expect(page.locator('.card:not(.empty)')).toHaveCount(3);
  await tap(page, 0, 0);
  await expect(page.locator('.card.ready')).toHaveCount(1);
  // ready everyone -> setup; the d-pad moves the focus ring and A presses
  await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await frames(page, 4);
  await expect.poll(() => page.evaluate(() => window.knockabout.screen), { timeout: 5000 }).toBe('setup');
  const before = await page.evaluate(() => document.querySelector('.nav-focus')?.textContent);
  await tap(page, 0, 13);                                        // d-pad down
  const after = await page.evaluate(() => document.querySelector('.nav-focus')?.textContent);
  expect(after).not.toBe(before);
  // every arena card shows a picture drawn from its data
  const pics = await page.$$eval('.arena img', imgs => imgs.map(i => i.src.slice(0, 30)));
  expect(pics.length).toBeGreaterThanOrEqual(7);
  for (const p of pics) expect(p).toMatch(/^data:image\/jpeg/);
  expect(errors).toEqual([]);
});

test('builder: a whole-costume preset fills every slot, then one piece changes on its own, and the look is saved', async ({ page }) => {
  const errors = await boot(page);
  await page.goto(URL + '?screen=lobby'); await page.waitForFunction(() => window.knockabout?.screen === 'lobby', null, { timeout: 90_000 });
  await page.keyboard.press('KeyQ'); await frames(page);
  await page.click('[data-look="0"]');
  await expect(page.locator('.bsheet')).toBeVisible();
  await page.click('[data-preset][data-d="1"]'); await page.click('[data-preset][data-d="1"]');   // the second costume
  await page.waitForTimeout(500);                                 // the look is handed back a moment after each change
  const wear1 = await page.evaluate(() => JSON.stringify(window.knockabout.players[0].look.wear));
  const look1 = await page.evaluate(() => window.knockabout.players[0].look);
  for (const slot of ['hat', 'top', 'bottom', 'shoes', 'cape', 'accessory', 'extras', 'ears', 'decor']) expect(look1.wear[slot]?.id, slot).toBeTruthy();
  expect(look1.preset).toBeTruthy();
  // change only the hat, then its colour
  await page.click('[data-wear="hat"][data-d="1"]');
  await page.waitForTimeout(400);
  const look2 = await page.evaluate(() => window.knockabout.players[0].look);
  expect(look2.wear.hat.id).not.toBe(look1.wear.hat.id);
  expect(look2.wear.top).toEqual(look1.wear.top);
  if (look2.wear.hat.id !== 'none') { await page.click('[data-wearc="hat"][data-c="#3d8bff"]'); await page.waitForTimeout(400); expect((await page.evaluate(() => window.knockabout.players[0].look)).wear.hat.color).toBe('#3d8bff'); }
  // the character is in the scene while editing
  await expect.poll(() => page.evaluate(() => { let n = 0; window.knockabout.view.world.traverse(o => { if (o.isSkinnedMesh) n++; }); return n; }), { timeout: 30_000 }).toBeGreaterThan(0);
  await page.click('[data-done]');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('knockabout.slot.0')));
  expect(saved.look.wear.hat.id).toBe(look2.wear.hat.id);
  expect(wear1).not.toBe('{}');
  expect(errors).toEqual([]);
});

test('a match on the real sim: fighters drawn, HUD, ring-out, results with ratings, per-player vote, next match', async ({ page }) => {
  const errors = await boot(page);
  await page.goto(URL + '?screen=lobby'); await page.waitForFunction(() => window.knockabout?.screen === 'lobby', null, { timeout: 90_000 });
  await page.evaluate(() => window.__pad(0, {}));
  await tap(page, 0, 0);                                        // pad joins
  await page.click('[data-addcpu="1"]');
  await page.click('[data-next]');
  await page.click('[data-arena="the-ring"]'); await page.click('[data-rounds="1"]');
  await page.click('[data-fight]');
  await page.waitForFunction(() => window.knockabout.session && window.knockabout.view.puppets.size >= 2, null, { timeout: 90_000 });
  await expect(page.locator('.hud.on .hud-round')).toContainText('Round 1');
  await expect(page.locator('#tags .tag')).toHaveCount(2);
  const eye = await page.evaluate(() => window.gameEye.state());
  expect(eye.screen).toBe('match'); expect(eye.match.fighters.length).toBe(2); expect(eye.players[0].device).toBe('pad0');
  expect(JSON.stringify(eye).length).toBeLessThan(4000);
  // the pad's held stick reaches the sim: walk right for a moment
  const x0 = await page.evaluate(() => window.knockabout.session.frame().b.fighters.find(f => f.pid === 1).torso[0]);
  await page.waitForFunction(() => window.knockabout.session.frame().b.phase === 'fight', null, { timeout: 30_000 });
  await page.evaluate(() => window.__pad(0, { axes: [1, 0] })); await page.waitForTimeout(1200); await page.evaluate(() => window.__pad(0, {}));
  const x1 = await page.evaluate(() => window.knockabout.session.frame().b.fighters.find(f => f.pid === 1).torso[0]);
  expect(Math.abs(x1 - x0)).toBeGreaterThan(0.3);
  // pause with Start, resume with B
  await tap(page, 0, 9); await expect(page.locator('.modal.pause')).toBeVisible();
  await tap(page, 0, 1); await expect(page.locator('.modal.pause')).toHaveCount(0);
  // ring the player out (drop them below the arena) -> the CPU takes the only round -> results
  await page.evaluate(() => { const f = window.knockabout.session.match.fighters.find(x => x.pid === 1); for (const b of [f.torso, f.head]) { b.position.y = -30; b.velocity.set(0, 0, 0); } });
  await page.waitForFunction(() => window.knockabout.screen === 'results', null, { timeout: 30_000 });
  await expect(page.locator('.standings .srow')).toHaveCount(2);
  // rating: Buggy and Unfair are offered on BOTH thumbs
  await page.click('.thumb[data-v="1"]');
  await expect(page.locator('[data-why="buggy"]')).toHaveCount(1); await expect(page.locator('[data-why="unfair"]')).toHaveCount(1); await expect(page.locator('[data-why="fun"]')).toHaveCount(1);
  await page.click('.thumb[data-v="-1"]');
  for (const id of ['boring', 'confusing', 'hard', 'laggy', 'unplayable', 'buggy', 'unfair']) await expect(page.locator(`[data-why="${id}"]`)).toHaveCount(1);
  await page.click('[data-why="hard"]'); await page.click('[data-send]');
  await expect(page.locator('.rated')).toContainText('Thanks');
  // vote: the pad moves its own marker and locks with A; with every local player locked the next match starts
  await page.click('[data-vote]');
  await expect(page.locator('.vcard')).toHaveCount(3);
  await tap(page, 0, 15); await tap(page, 0, 0);
  await page.waitForFunction(() => window.knockabout.screen === 'match' && window.knockabout.session, null, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('phone: touch join, the builder keeps the character visible, touch controls in the match', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await boot(page);
  await page.goto(URL + '?screen=lobby'); await page.waitForFunction(() => window.knockabout?.screen === 'lobby', null, { timeout: 90_000 });
  await page.tap('[data-touchjoin]');
  expect(await page.evaluate(() => window.knockabout.players[0].dev)).toBe('touch');
  await page.tap('[data-look="0"]');
  const box = await page.locator('.builder').boundingBox();
  expect(box.y).toBeGreaterThan(852 * 0.3);                       // a bottom sheet: the top of the screen is the character's
  await page.tap('[data-done]');
  await page.tap('[data-addcpu="1"]'); await page.tap('[data-next]'); await page.tap('[data-fight]');
  await page.waitForFunction(() => window.knockabout.session && window.knockabout.view.puppets.size >= 2, null, { timeout: 90_000 });
  await expect(page.locator('.touchpad.on')).toBeVisible();
  for (const b of ['jump', 'grabL', 'grabR', 'raiseL', 'raiseR']) await expect(page.locator(`.tp-${b}`)).toBeVisible();
  // holding a touch button reaches the sim as a held state
  await page.waitForFunction(() => window.knockabout.session.frame().b.phase === 'fight', null, { timeout: 30_000 });
  const held = await page.evaluate(() => new Promise(r => { const el = document.querySelector('.tp-raiseL'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })); requestAnimationFrame(() => requestAnimationFrame(() => r(true))); }));
  expect(held).toBe(true);
  await page.waitForTimeout(600);
  const raise = await page.evaluate(() => window.knockabout.session.frame().b.fighters.find(f => f.pid === 1).raise[0]);
  expect(raise).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
  await ctx.close();
});

// ---- online (js/client/online-ui.js + server/): needs a Knockabout server — the dev unit on 8471 by default,
// KA_ONLINE=http://127.0.0.1:8475/ for an agent's own. Skipped (not failed) when none answers.
const ONLINE = process.env.KA_ONLINE || 'http://127.0.0.1:8471/';
test('online: a host makes a room, a phone joins by the invite link, a match starts and both see the same fighters move', async ({ browser }) => {
  const up = await fetch(ONLINE + 'status').then(r => r.json()).then(j => j.server === 'knockabout').catch(() => false);
  test.skip(!up, 'no Knockabout server at ' + ONLINE);
  const OURL = ONLINE + 'prototypes/knockabout/';
  const hostCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const host = await hostCtx.newPage();
  const errors = [];
  host.on('pageerror', e => errors.push('host ' + e.message));
  await host.addInitScript(PADS);
  await host.goto(OURL);
  await host.locator('[data-host]').click({ timeout: 90_000 });
  await expect(host.locator('.room-wrap .code').first()).toHaveText(/^[A-Z]{4}$/);
  const code = await host.evaluate(() => window.knockabout.online.code);
  await expect(host.locator('.invite .qr svg')).toBeVisible();
  // two local players on the host's device: a pad and the left keyboard half
  await tap(host, 0, 0);
  await host.keyboard.press('KeyQ'); await frames(host, 3);
  await expect.poll(() => host.evaluate(() => window.knockabout.players.filter(p => p.mine).length)).toBe(2);
  // the phone opens the invite link: straight into the room as one touch player
  const phoneCtx = await browser.newContext({ viewport: { width: 393, height: 851 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const phone = await phoneCtx.newPage();
  phone.on('pageerror', e => errors.push('phone ' + e.message));
  await phone.goto(OURL + '?code=' + code);
  await expect.poll(() => phone.evaluate(() => window.knockabout?.players?.length || 0), { timeout: 90_000 }).toBe(3);
  expect(await phone.evaluate(() => window.knockabout.players.filter(p => p.mine).map(p => p.dev))).toEqual(['touch']);
  await expect.poll(() => host.evaluate(() => window.knockabout.players.length)).toBe(3);
  await expect(phone.locator('[data-fight]')).toHaveCount(0);           // only the host starts
  await host.locator('[data-addcpu]').first().click();
  await expect.poll(() => phone.evaluate(() => window.knockabout.players.filter(p => p.cpu).length)).toBe(1);
  await host.locator('[data-fight]').click();
  await host.waitForFunction(() => window.gameEye.state().match?.phase === 'fight', null, { timeout: 60_000 });
  await phone.waitForFunction(() => window.gameEye.state().match?.phase === 'fight', null, { timeout: 60_000 });
  await expect(phone.locator('.touchpad.on')).toBeVisible();
  // the host's keyboard player walks right; both screens see it move, and agree where everyone is
  const x0 = await host.evaluate(() => window.gameEye.state().match.fighters.find(f => f.pid === 2).pos[0]);
  await host.keyboard.down('KeyD'); await host.waitForTimeout(1200); await host.keyboard.up('KeyD'); await host.waitForTimeout(600);
  const hs = await host.evaluate(() => window.gameEye.state()), ps = await phone.evaluate(() => window.gameEye.state());
  const hx = hs.match.fighters.find(f => f.pid === 2).pos[0];
  expect(hx - x0).toBeGreaterThan(1);
  for (const f of hs.match.fighters) {
    const g = ps.match.fighters.find(x => x.pid === f.pid);
    expect(Math.hypot(f.pos[0] - g.pos[0], f.pos[2] - g.pos[2])).toBeLessThan(0.6);
  }
  expect(hs.online.net.snapsPerSec).toBeGreaterThan(20);
  expect(errors).toEqual([]);
  await hostCtx.close(); await phoneCtx.close();
});

test('offline: on a plain file server there is no online button and nothing breaks', async ({ page }) => {
  const errors = await boot(page);
  await page.waitForTimeout(3500);           // the server check gives up after 3 s at most
  await expect(page.locator('[data-host]')).toHaveCount(0);
  expect(errors).toEqual([]);   // no /status request at all: the page has no Knockabout mark
});
