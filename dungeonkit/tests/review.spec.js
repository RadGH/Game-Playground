import { expect, test } from '@playwright/test';

test('complete Blackpine without jumping and review the Catacombs on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('dungeonkit/?seed=42');
  const press = name => page.getByRole('button', { name, exact: true }).click();
  const move = async (label, mode) => {
    await press(`${label} (${mode})`);
    await expect(page.locator('#place')).toHaveText(label, { timeout: 15_000 });
  };
  await expect(page.getByLabel('Allow jump routes')).not.toBeChecked();
  await expect(page.getByRole('button', { name: /Stockade Yard.*Take the stockade key/ })).toBeDisabled();
  await move('Scout Post', 'walk');
  await press('Take the stockade key');
  await move('Woodland Trail', 'walk');
  await move('Stockade Yard', 'walk');
  await expect(page.getByRole('button', { name: /Release the lift brake/ })).toBeDisabled();
  await move('Sluice Works', 'bridge');
  await press('Divert the millstream');
  await move('Stockade Yard', 'bridge');
  await press('Release the lift brake');
  await move('Sluice Works', 'bridge');
  await page.getByLabel('Camera').selectOption('follow');
  await move('Upper Winch', 'lift');
  await move('Captain’s Lookout', 'walk');
  await press('Challenge the bandit captain');
  for (let i = 0; i < 3; i++) {
    await press('Guard');
    await press('Strike');
  }
  await move('Ridge Escape', 'moving platform');
  await press('Finish route');
  await expect(page.getByRole('status')).toHaveText('Route complete.');
  const download = page.waitForEvent('download');
  await press('Export plan');
  expect((await download).suggestedFilename()).toBe('bandit-camp-42.json');
  await page.getByLabel('Site', { exact: true }).selectOption('catacombs');
  await expect(page.locator('#place')).toHaveText('Crypt Gate');
  await page.getByLabel('Camera').selectOption('map');
  await page.getByLabel('Floor').selectOption('3');
  await expect(page.getByLabel('Floor')).toHaveValue('3');
  expect(await page.locator('body').evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
