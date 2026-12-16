// World Build page: builds the small brief in its worker, shows every stage's picture, the checks (all pass) and the
// numbers, picks a spot, opens the 3D fly view there (ground, trees and towns stream in; numbers on screen) and comes
// back; no console errors, no browser tooltips, and the phone layout (360 x 640) has one scroller and no sideways scroll.
// Run alone (WebGL + a worker build): flock /tmp/oathwild-browser.lock npx playwright test worldbuild/tests/worldbuild.spec.js
import { test, expect } from '@playwright/test';

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

async function build(page, q = 'brief=valley-small&seed=7') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/worldbuild/?${q}`);
  await page.waitForFunction(() => window.worldbuild?.info, null, { timeout: 180_000 });
  return errors;
}

test('builds the small brief: seven stage pictures, every check passes, numbers shown', async ({ page }) => {
  const errors = await build(page);
  await expect(page.locator('.wb-pic')).toHaveCount(7);
  await expect(page.locator('#report > li.fail')).toHaveCount(0);
  expect(await page.locator('#report > li.pass').count()).toBeGreaterThanOrEqual(10);
  await expect(page.locator('#report-badge')).toHaveClass(/ok/);
  expect(await page.locator('.wb-num').count()).toBeGreaterThan(8);
  await expect(page.locator('#status')).toContainText('every check passes');
  expect(await page.locator('[title]').count(), 'no browser title tooltips').toBe(0);
  expect(errors).toEqual([]);
});

test('click a spot, see what is there, fly over it in 3D and come back', async ({ page }) => {
  const errors = await build(page);
  const box = await page.locator('#map').boundingBox();
  await page.locator('#map').click({ position: { x: box.width * 0.35, y: box.height * 0.6 } });
  await expect(page.locator('#spot dl')).toBeVisible();
  await expect(page.locator('#spot')).toContainText('Height');
  await page.locator('#spot .wb-primary').click();
  await expect(page.locator('#fly')).toBeVisible();
  await page.waitForFunction(() => { const s = window.worldbuild.fly?.stats(); return s && s.chunksDrawn > 0 && s.drawCalls > 0; }, null, { timeout: 120_000 });
  await page.waitForFunction(() => window.worldbuild.fly.stats().trees > 0, null, { timeout: 120_000 });
  await page.evaluate(() => window.worldbuild.fly.settle(90_000));
  const s = await page.evaluate(() => window.worldbuild.fly.stats());
  expect(s.triangles).toBeGreaterThan(10000);
  expect(s.bySize['256'] || 0, 'the nearest ground is the 2 m walked grid').toBeGreaterThan(0);
  await expect(page.locator('[data-fly-stats]')).toContainText('Draw calls');
  // fly forward a little: new ground streams in, the camera stays above it
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
  const s2 = await page.evaluate(() => window.worldbuild.fly.stats());
  expect(s2.height).toBeGreaterThan(1);
  await page.screenshot({ path: 'test-results/worldbuild-fly.png' });
  await page.locator('#fly-back').click();
  await expect(page.locator('#fly')).toBeHidden();
  expect(errors).toEqual([]);
});

test('phone 360 x 640: one scroller, nothing wider than the screen, the fly view has Up / Down buttons', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const errors = await build(page);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide, 'no sideways scroll').toBeLessThanOrEqual(0);
  const scrollers = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const c = getComputedStyle(e); return /(auto|scroll)/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 4 && e.offsetParent; }).map(e => e.id || e.className));
  expect(scrollers, 'only the page scrolls').toEqual([]);
  await page.screenshot({ path: 'test-results/worldbuild-phone.png', fullPage: false });
  const box = await page.locator('#map').boundingBox();
  await page.locator('#map').click({ position: { x: box.width * 0.4, y: box.height * 0.55 } });
  await page.locator('#spot .wb-primary').click();
  await expect(page.locator('.wb-climb button').first()).toBeVisible();
  await page.waitForFunction(() => window.worldbuild.fly?.stats().chunksDrawn > 0, null, { timeout: 120_000 });
  await page.screenshot({ path: 'test-results/worldbuild-phone-fly.png' });
  expect(errors).toEqual([]);
  await page.close();
});

// T5 (tools overhaul): with no brief in the address the page opens on its baked sample (worldbuild/sample/), not an empty map
test('opens on the baked sample: seven stage pictures, the checks and the numbers, a picture on the map', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/worldbuild/');
  await expect(page.locator('.wb-pic')).toHaveCount(7, { timeout: 30_000 });
  await expect(page.locator('#sample-note')).toBeVisible();
  expect(await page.locator('#report > li.pass').count()).toBeGreaterThanOrEqual(10);
  expect(await page.locator('.wb-num').count()).toBeGreaterThan(8);
  const lit = await page.evaluate(() => { const c = document.querySelector('#map'); const d = c.getContext('2d').getImageData(c.width / 2 - 20, c.height / 2 - 20, 40, 40).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); });
  expect(lit, 'the map shows a picture, not black').toBeGreaterThan(60);
  await page.locator('#map').click();
  await expect(page.locator('#spot')).toContainText('Build it live');
  expect(errors).toEqual([]);
});
