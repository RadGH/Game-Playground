// A tab left open must not save over newer progress from another device (game-standards §3, from Arcline's lost PC
// session). On waking after a while, if the account has a newer save from another device, the game stops saving and
// asks; "keep playing" saves again; asked once per tab; the same device never asks.
import { test, expect } from '@playwright/test';

const open = async page => {
  await page.goto('/prototypes/overdrive-frame/');
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
};

test('a woken tab with a newer save elsewhere stops saving, asks, and saves again on "keep playing"', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const g = window.gameEye.game; let pulled = false; window.__pulled = () => pulled;
    g.cloud = { peek: async () => ({ newer: true, at: new Date(Date.now() - 10 * 60e3).toISOString(), device: 'Windows · Chrome', sameDevice: false }), pull: async () => { pulled = true; }, saveSoon() {} };
    g.checkStale();
  });
  await expect(page.getByText('A newer save is in your account')).toBeVisible();
  await expect(page.getByText(/saved from Windows · Chrome 10 min ago/)).toBeVisible();
  expect(await page.evaluate(() => window.gameEye.state().noSave)).toBe(true);
  // while asking, nothing is written
  const before = await page.evaluate(() => localStorage.getItem('overdrive-frame:save'));
  await page.evaluate(() => { const g = window.gameEye.game; g.save.credits += 999; g.saveNow(); });
  expect(await page.evaluate(() => localStorage.getItem('overdrive-frame:save'))).toBe(before);
  await page.getByRole('button', { name: 'Keep playing this tab' }).click();
  expect(await page.evaluate(() => window.gameEye.state().noSave)).toBe(false);
  await page.evaluate(() => window.gameEye.game.checkStale());
  await page.waitForTimeout(400);
  await expect(page.getByText('A newer save is in your account')).toHaveCount(0);
});

test('the same device never asks', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const g = window.gameEye.game; g.cloud = { peek: async () => ({ newer: true, at: new Date().toISOString(), device: 'this', sameDevice: true }), pull: async () => {} }; g.checkStale(); });
  await page.waitForTimeout(500);
  await expect(page.getByText('A newer save is in your account')).toHaveCount(0);
});
