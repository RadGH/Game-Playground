// Tuning panel in a real browser (shared/tune-demo.html): opens, a slider changes the live value, Save gives the block,
// a reload keeps the tune, Reset all clears it; fits a phone.
import { test, expect } from '@playwright/test';
import { screenTextProblems } from '../shared/test/screen-text.js';
import { screenLookProblems } from '../shared/test/screen-look.js';

for (const view of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }]) {
  test(`tuning panel works on ${view.name}`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.setViewportSize(view);
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('/shared/tune-demo.html');
    await page.evaluate(() => localStorage.removeItem('tune:tune-demo'));
    await page.reload();
    await page.click('.tune-open');
    await expect(page.locator('.tune-panel')).toBeVisible();
    const slider = page.locator('.tune-row').filter({ hasText: 'Ball speed' }).locator('input');
    await slider.fill('300');
    expect(await page.evaluate(() => window.tuning.ballSpeed)).toBe(300);
    await expect(page.locator('.tune-count')).toHaveText('1 tuned');
    expect(await page.evaluate(screenTextProblems)).toEqual([]);
    expect(await page.evaluate(screenLookProblems)).toEqual([]);
    await page.screenshot({ path: `test-results/tune-${view.name}.png` });
    await page.click('.tune-save');
    await expect(page.locator('.tune-out textarea')).toHaveValue('Tuned in the panel: tune-demo\nballSpeed 220 → 300');
    await page.reload();
    expect(await page.evaluate(() => window.tuning.ballSpeed)).toBe(300);
    await page.keyboard.press('Backquote');
    await page.click('.tune-reset-all');
    expect(await page.evaluate(() => window.tuning.ballSpeed)).toBe(220);
    expect(errs).toEqual([]);
  });
}
