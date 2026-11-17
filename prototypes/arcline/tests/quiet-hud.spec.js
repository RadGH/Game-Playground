// Less on screen while playing (owner 2026-11-17): no popup or card per passing ship (the Comms count says it), no
// giant "Swarm incoming" text — a small alert for a few seconds that moves the camera to the attack when tapped.
import { test, expect } from '@playwright/test';

test('an attack alert is small, brief and tapping it looks at the attack; ships add no cards', async ({ page }) => {
  await page.goto('/prototypes/arcline/?dev&noopt');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'city', null, { timeout: 60000 });
  await page.evaluate(() => { const a = window.app; a.alert = { text: 'Attack incoming from the north · tap to look', until: performance.now() + 5000, x: 5, z: 7 }; });
  const alert = page.locator('#h-alert');
  await expect(alert).toHaveText('Attack incoming from the north · tap to look');
  await expect(page.locator('#banner:not(.hidden)')).toHaveCount(0);
  await alert.click();
  expect(await page.evaluate(() => [window.gameEye.state().cam.x, window.gameEye.state().cam.z])).toEqual([5.5, 7.5]);
  // gone after its few seconds
  await page.evaluate(() => { window.app.alert.until = performance.now() + 200; });
  await expect(page.locator('.ac-alert.go')).toHaveCount(0, { timeout: 3000 });
  // no ship cards on the map
  await expect(page.locator('#h-sky .ac-ship')).toHaveCount(0);
});
