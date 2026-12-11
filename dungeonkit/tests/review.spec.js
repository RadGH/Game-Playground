// Dungeon Kit review page: every theme builds and shows in 3D and plan, on a desktop and a phone, with zero errors.
// Screenshots: test-results/dungeonkit/*.png (look at them after a change to the view).
import { expect, test } from '@playwright/test';

const SHOTS = 'test-results/dungeonkit';
function watch(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  return errors;
}
const built = page => page.waitForFunction(() => window.dungeonKit?.plan && document.getElementById('busy').hidden, null, { timeout: 90_000 });

for (const [name, viewport] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) for (const site of ['sunken-keep', 'glowroot-caverns', 'ashfang-lair', 'hoarfrost-barrow', 'catacombs']) {
  test(`${site} builds, passes its checks and shows its rooms in 3D and plan (${name})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(viewport);
    const errors = watch(page);
    await page.goto(`dungeonkit/?site=${site}&seed=42`);
    {
      await built(page);
      await expect.poll(() => page.evaluate(() => window.dungeonKit.plan.id), { timeout: 30_000 }).toBe(site);
      await expect.poll(() => page.evaluate(() => window.dungeonKit.stats?.triangles ?? 0), { timeout: 60_000 }).toBeGreaterThan(10_000);
      await expect(page.locator('#checks li.fail')).toHaveCount(0);
      await expect(page.locator('#checks li.pass')).toHaveCount(8);
      // pick the boss room from the list: its card shows who lives there
      const boss = await page.evaluate(() => window.dungeonKit.plan.objectives.find(o => o.kind === 'boss').area);
      await page.locator(`.room-btn[data-room="${boss}"]`).click();
      await expect(page.locator('#room-card')).toBeVisible();
      await expect(page.locator('#room-card .role').first()).toHaveText('Boss');
      await page.waitForTimeout(1500);
      await page.locator('.stage').screenshot({ path: `${SHOTS}/${site}-3d-${name}.png` });
      await page.getByRole('tab', { name: 'Plan' }).click();
      await expect(page.locator('#plan')).toBeVisible();
      await page.getByRole('button', { name: 'Whole floor' }).click();
      await page.locator('.stage').screenshot({ path: `${SHOTS}/${site}-plan-${name}.png` });
      await page.getByRole('tab', { name: '3D view' }).click();
      expect(await page.locator('body').evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    expect(errors).toEqual([]);
  });
}

test('legend layers, floor picker, a tap on the plan and the export', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  await page.goto('dungeonkit/?site=ashfang-lair&seed=7&view=plan');
  await built(page);
  const lights = page.locator('.chip', { hasText: 'Lights' });
  await expect(lights).toHaveAttribute('aria-pressed', 'false');
  await lights.click();
  await expect(lights).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Floor').selectOption('3');
  await page.screenshot({ path: `${SHOTS}/lair-floor3-plan-desktop.png` });
  // tap the arena's heart on the plan
  const [x, y] = await page.evaluate(() => { const room = window.dungeonKit.plan.grid.rooms.find(r => r.purpose === 'arena'); return window.dungeonKit.planPoint(room.heart[0], room.heart[1]); });
  await page.locator('#plan').click({ position: { x, y } });
  await expect(page.locator('#room-card')).toBeVisible();
  await expect(page.locator('#room-meta')).toContainText('Lair arena');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export plan' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('ashfang-lair-7.json');
  const json = JSON.parse(await (await import('node:fs')).promises.readFile(await file.path(), 'utf8'));
  expect(json.format).toBe('dungeonkit/1');
  expect(json.grid.format).toBe('dungeon-plan-1');
  expect(json.encounters.length).toBeGreaterThan(10);
  expect(errors).toEqual([]);
});

test('Blackpine still walks end to end without jumping on a phone', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = watch(page);
  await page.goto('dungeonkit/?site=bandit-camp&seed=42');
  await built(page);
  const press = name => page.getByRole('button', { name, exact: true }).click();
  const move = async (label, mode) => {
    await press(`${label} (${mode})`);
    await expect(page.locator('#place')).toHaveText(label, { timeout: 15_000 });
  };
  await expect(page.getByLabel('Allow jump routes')).not.toBeChecked();
  await move('Scout Post', 'walk');
  await press('Take the stockade key');
  await move('Woodland Trail', 'walk');
  await move('Stockade Yard', 'walk');
  await move('Sluice Works', 'bridge');
  await press('Divert the millstream');
  await move('Stockade Yard', 'bridge');
  await press('Release the lift brake');
  await move('Sluice Works', 'bridge');
  await move('Upper Winch', 'lift');
  await move('Captain’s Lookout', 'walk');
  await press('Challenge the bandit captain');
  for (let i = 0; i < 3; i++) { await press('Guard'); await press('Strike'); }
  await move('Ridge Escape', 'moving platform');
  await press('Finish route');
  await expect(page.getByRole('status')).toHaveText('Route complete.');
  expect(await page.locator('body').evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
