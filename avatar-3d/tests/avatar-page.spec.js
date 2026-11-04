// Avatar 3D builder page layout (redesigned 2026-11-03): the grouped page menu, one place per option (no duplicate
// Race / outfit boxes), ◀ ▶ buttons on every drop-down, a collapsible Animation section that remembers its state,
// and a phone-width layout with no sideways scroll. Run on its own: npx playwright test avatar-3d/tests/avatar-page.spec.js
import { test, expect } from '@playwright/test';
test.setTimeout(120_000);
const ready = page => page.waitForFunction(() => window.avatar3d && !window.avatar3d.isBuilding() && document.querySelector('#status')?.textContent.includes('bones'), null, { timeout: 90_000 });

test('page menu, single option rows, steppers and a collapsible Animation section', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('kept')) { localStorage.clear(); sessionStorage.setItem('kept', '1'); } } catch {} });
  await page.goto('avatar-3d/?v=2.6'); await ready(page);
  // menu: five groups, the open page marked, one open at a time, Escape closes
  await expect(page.locator('.a3-nav-group')).toHaveCount(5);
  await expect(page.locator('.a3-nav [aria-current="page"]')).toHaveAttribute('href', './?v=2.6');
  await page.locator('.a3-nav-group[data-group="v25"] > summary').click();
  await expect(page.locator('.a3-nav-group[data-group="v25"] a', { hasText: 'Face sheet' })).toBeVisible();
  await page.locator('.a3-nav-group[data-group="viewers"] > summary').click();
  await expect(page.locator('.a3-nav-group[open]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.a3-nav-group[open]')).toHaveCount(0);
  // every option appears once: one Race, one Top, one Cape
  for (const label of ['Race', 'Top', 'Cape', 'Body shape']) await expect(page.locator('#left .slot-row > label', { hasText: new RegExp(`^${label}$`) })).toHaveCount(1);
  // every select in the character column has ◀ ▶ around it
  const selects = await page.locator('#left select').count();
  expect(await page.locator('#left .stepper select').count()).toBe(selects);
  const hair0 = await page.evaluate(() => window.avatar3d.avatar.hair.id);
  await page.getByRole('button', { name: 'Next hair', exact: true }).click();
  const hair1 = await page.evaluate(() => window.avatar3d.avatar.hair.id);
  expect(hair1).not.toBe(hair0);
  await page.getByRole('button', { name: 'Previous hair', exact: true }).click();
  expect(await page.evaluate(() => window.avatar3d.avatar.hair.id)).toBe(hair0);
  // Animation collapses, and stays collapsed after a reload
  const anim = page.locator('details[data-section="anim"]');
  await expect(anim.locator('.anim-chips')).toBeVisible();
  await anim.locator('summary').click();
  await expect(anim.locator('.anim-chips')).toBeHidden();
  await page.reload(); await ready(page);
  await expect(page.locator('details[data-section="anim"] .anim-chips')).toBeHidden();
  await page.locator('details[data-section="anim"] summary').click();
  await page.locator('.anim-chips .chip', { hasText: /^wave$/ }).click();
  await expect(page.locator('.anim-chips .chip[aria-pressed="true"]')).toHaveText('wave');
  // version switch keeps aria-pressed in step
  await page.locator('#chibi-version-switch .seg[data-version="2.5"]').click();
  await page.waitForFunction(() => document.querySelector('#status')?.textContent.includes('Chibi 2.5:'));
  await expect(page.locator('#chibi-version-switch .seg[data-version="2.5"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#a3-stats table')).toContainText('Chibi 2.5');
  // starting looks: arrow keys move between tabs
  await page.getByRole('tab', { name: 'Races' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Classes (all games)' })).toHaveAttribute('aria-selected', 'true');
  await page.screenshot({ path: 'test-results/avatar-page-desktop.png' });
  expect(errors).toEqual([]);
});

test('phone width: preview first, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('avatar-3d/?v=2.6'); await ready(page);
  const box = await page.locator('#viewport').boundingBox(), left = await page.locator('#left').boundingBox();
  expect(box.y).toBeLessThan(left.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: 'test-results/avatar-page-phone.png' });
});

test('the archived v2 builder still loads with no version switch and no 2.5-only fields', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('avatar-3d/chibi2-v2.html'); await ready(page);
  await expect(page.locator('#chibi-version-switch')).toHaveCount(0);
  await expect(page.locator('.c25-details').first()).toBeHidden();
  expect(errors).toEqual([]);
});
