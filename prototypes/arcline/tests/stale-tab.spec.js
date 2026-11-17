// A tab left open on a city must not save over newer work from another device (owner 2026-11-17: an old phone tab
// woke, autosaved its older city and overwrote the PC's). On waking after a while, if the account has a newer save
// from another device, the game pauses, stops autosaving and asks.
import { test, expect } from '@playwright/test';

test('a woken city tab with a newer save elsewhere pauses, asks, and resumes on "keep playing"', async ({ page }) => {
  await page.goto('/prototypes/arcline/?dev&noopt');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
  await page.evaluate(() => {
    window.app.setSpeed(1);
    let pulled = false; window.__pulled = () => pulled;
    window.app.cloud = { peek: async () => ({ newer: true, at: new Date(Date.now() - 10 * 60e3).toISOString(), device: 'Windows · Chrome', sameDevice: false }), pull: async () => { pulled = true; } };
    window.app.hiddenAt = Date.now() - 2 * 60e3;
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  await expect(page.getByText('A newer save is in your account')).toBeVisible();
  await expect(page.getByText(/saved from Windows · Chrome 10 min ago/)).toBeVisible();
  expect(await page.evaluate(() => [window.app.speed, window.app.noAutosave])).toEqual([0, true]);
  await page.getByRole('button', { name: 'Keep playing this tab' }).click();
  expect(await page.evaluate(() => [window.app.speed, window.app.noAutosave])).toEqual([1, false]);
  // asked once per tab: waking again does not nag
  await page.evaluate(() => { window.app.hiddenAt = Date.now() - 2 * 60e3; document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
  await page.waitForTimeout(400);
  await expect(page.getByText('A newer save is in your account')).toHaveCount(0);
});

test('the same device, or nothing newer, never asks', async ({ page }) => {
  await page.goto('/prototypes/arcline/?dev&noopt');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
  await page.evaluate(() => {
    window.app.cloud = { peek: async () => ({ newer: true, at: new Date().toISOString(), device: 'this', sameDevice: true }), pull: async () => {} };
    window.app.hiddenAt = Date.now() - 2 * 60e3; document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  await page.waitForTimeout(500);
  await expect(page.getByText('A newer save is in your account')).toHaveCount(0);
});
