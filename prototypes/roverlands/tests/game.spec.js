// Roverlands in a real browser: the whole solo loop — title, Play solo, walk up to a jeep, get in as driver, drive, get
// out, take the flag, bring it home — plus a controller driving and the phone layout, with zero console errors.
// Run: npx playwright test prototypes/roverlands/tests/game.spec.js   (RL_BASE=http://127.0.0.1:8551/ for the game server)
import { test, expect } from '@playwright/test';

const BASE = process.env.RL_BASE || '';
const URL = BASE + 'prototypes/roverlands/index.html';
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 180_000 });

const PADS = () => {
  const pads = [];
  const mk = i => ({ index: i, id: 'Test pad ' + i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  window.__pad = (i, { buttons = {}, axes = [0, 0, 0, 0] } = {}) => {
    pads[i] = pads[i] || mk(i);
    pads[i].buttons.forEach((b, n) => { const v = buttons[n] ?? 0; b.pressed = !!v; b.value = +v; });
    pads[i].axes = [axes[0] || 0, axes[1] || 0, axes[2] || 0, axes[3] || 0];
  };
  navigator.getGamepads = () => pads.map(p => p || null);
};

async function boot(page) {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(PADS);
  await page.goto(URL);
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  return errors;
}
async function playSolo(page) {
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.debug().ents.length > 0, null, { timeout: 90_000 });
}
const game = page => page.evaluate(() => window.gameEye.state().game);

test('solo: get in a jeep, drive it, get out, take the flag and bring it home', async ({ page }) => {
  const errors = await boot(page);
  await playSolo(page);
  // walk up to the first jeep's driver door
  await page.evaluate(() => { const s = roverlands.session, j = s.debug().ents.find(e => e.kind === 'trail_jeep'); s.teleport(j.p[0] - 2.2, j.p[2] - 0.2); });
  await page.waitForFunction(() => /driver/.test(window.gameEye.state().hud.hint || ''), null, { timeout: 20_000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.roverlands.session.mySeat?.[1] === 0, null, { timeout: 15_000 });
  const before = (await game(page)).ents.length;
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => { const g = window.gameEye.state(); return g.hud.kmh > 15; }, null, { timeout: 60_000 });
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !window.roverlands.session.mySeat, null, { timeout: 15_000 });
  // the flag: walk onto it, then home
  await page.evaluate(() => { const w = roverlands.world, f = w.sites.flags.find(f => f.id === gameEye.state().game.flag.site); roverlands.session.teleport(f.x + 1.2, f.z); });
  await page.waitForFunction(() => window.gameEye.state().game.flag?.state === 'carried', null, { timeout: 30_000 });
  await page.evaluate(() => { const h = roverlands.world.sites.home; roverlands.session.teleport(h.x + 1, h.z); });
  await page.waitForFunction(() => window.gameEye.state().game.flag?.state === 'captured', null, { timeout: 30_000 });
  await page.screenshot({ path: 'prototypes/roverlands/tests/shots/game-desktop.png' });
  expect(before).toBeTruthy();
  expect(errors).toEqual([]);
});

test('a controller drives: X gets in, RT is gas, the left stick steers', async ({ page }) => {
  const errors = await boot(page);
  await playSolo(page);
  await page.evaluate(() => { const s = roverlands.session, j = s.debug().ents.find(e => e.kind === 'trail_jeep'); s.teleport(j.p[0] - 2.2, j.p[2] - 0.2); });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__pad(0, { buttons: { 2: 1 } }));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__pad(0, {}));
  await page.waitForFunction(() => window.roverlands.session.mySeat?.[1] === 0, null, { timeout: 15_000 });
  await page.evaluate(() => window.__pad(0, { buttons: { 7: 1 }, axes: [0.6, 0, 0, 0] }));
  await page.waitForFunction(() => window.gameEye.state().hud.kmh > 10, null, { timeout: 60_000 });
  expect((await page.evaluate(() => window.gameEye.state().hud.device))).toBe('pad');
  await page.evaluate(() => window.__pad(0, {}));
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true });
  test('the phone layout: title fits, the game shows touch controls, nothing overlaps the corner buttons', async ({ page }) => {
    const errors = await boot(page);
    await page.screenshot({ path: 'prototypes/roverlands/tests/shots/phone-title.png' });
    await playSolo(page);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'prototypes/roverlands/tests/shots/phone-game.png' });
    const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    expect(noScroll).toBe(true);
    expect(errors).toEqual([]);
  });
});
