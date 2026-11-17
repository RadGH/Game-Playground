// The cloud-save question (shared/rgs-cloudsave.js chooseCopy): both copies side by side with when each was last
// played, where, and the game's own lines; the newer one marked; picks resolve; Esc = decide later; fits a phone.
// Owner 2026-11-16: lost a day of Voidwright to a bare "OK / Cancel" browser box.
import { test, expect } from '@playwright/test';
import { screenTextProblems } from '../shared/test/screen-text.js';
import { screenLookProblems } from '../shared/test/screen-look.js';

for (const view of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 360, height: 640 }]) {
  test(`save choice shows both copies with stats on ${view.name}`, async ({ page }) => {
    await page.setViewportSize(view);
    await page.goto('/shared/tune-demo.html');
    const q = { device: { at: Date.now() - 3600e3, device: 'Windows · Chrome', lines: ['Slot 1: Sparrow, 12,400 credits', 'Chapter 3 · 5 h played'] },
      account: { at: Date.now() - 2 * 86400e3, device: 'iPhone · Safari', lines: ['Slot 1: Sparrow, 3,100 credits', 'Chapter 1 · 1 h played'] } };
    const pick = page.evaluate(async q => { const m = await import('/shared/rgs-cloudsave.js'); window.__p = m.chooseCopy(q); return true; }, q);
    await pick;
    await expect(page.locator('.rcs-box')).toBeVisible();
    await expect(page.locator('.rcs-card').first()).toContainText('12,400 credits');
    await expect(page.locator('.rcs-card.rcs-newer')).toContainText('This device');
    await expect(page.locator('.rcs-card').nth(1)).toContainText('iPhone · Safari');
    expect(await page.evaluate(screenTextProblems)).toEqual([]);
    expect(await page.evaluate(screenLookProblems)).toEqual([]);
    await page.screenshot({ path: `test-results/cloudsave-${view.name}.png` });
    await page.getByRole('button', { name: "Use my account's saves" }).click();
    expect(await page.evaluate(() => window.__p)).toBe('cloud');
    // Esc = decide later
    await page.evaluate(async q => { const m = await import('/shared/rgs-cloudsave.js'); window.__p2 = m.chooseCopy(q); }, q);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.__p2)).toBe('later');
    expect(await page.evaluate(async () => (await import('/shared/rgs-cloudsave.js')).deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'))).toBe('iPhone · Safari');
  });
}

// owner 2026-11-17: the phone said "just now" for saves untouched in days. An unknown time must say so and never be
// marked Newer.
test('an unknown last-played time says so and is never marked Newer', async ({ page }) => {
  await page.goto('/shared/tune-demo.html');
  await page.evaluate(async () => { const m = await import('/shared/rgs-cloudsave.js');
    window.__p = m.chooseCopy({ device: { at: 0, device: 'iPhone · Safari', lines: [] }, account: { at: Date.now() - 3600e3, device: 'Windows · Chrome', lines: ['Paxessa: 2 cities'] } }); });
  await expect(page.locator('.rcs-card').first()).toContainText('not recorded on this device');
  await expect(page.locator('.rcs-newer')).toHaveCount(0);
  await page.keyboard.press('Escape');
});
