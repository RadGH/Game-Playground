// City Kit in a real browser: the page loads clean, every recipe builds and bakes, nothing sticks out of its lot,
// the anchor sits on the model, night adds light, and the page fits a phone.
import { test, expect } from '@playwright/test';
import { screenTextProblems } from '../../shared/test/screen-text.js';

test.setTimeout(240000);

test('every recipe builds inside its lot and bakes a picture with lights', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const report = await page.evaluate(async () => {
    const THREE = await import('three');
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const out = [];
    for (const [id, r] of Object.entries(RECIPES)) {
      const g = build(id, {});
      const box = new THREE.Box3().setFromObject(g, true);   // precise: rotated cylinders would otherwise inflate the box
      const [w, d] = r.size || [1, 1];
      const outside = r.size && (box.min.x < -w / 2 - 0.02 || box.max.x > w / 2 + 0.02 || box.min.z < -d / 2 - 0.02 || box.max.z > d / 2 + 0.02);
      const pair = window.citykit.pairFor(id, { ...Object.fromEntries((r.params || []).map(k => [k.key, k.def])), style: 'chrome', seed: 1 }, 0, r.anims ? Object.keys(r.anims)[0] : null, 0, 2);
      // the anchor is on (or just under) something drawn: look for opaque pixels in a small box above it
      const c = pair.day.getContext('2d');
      const y0 = Math.max(0, pair.ay - 40), h = Math.min(40, pair.ay);
      const px = c.getImageData(Math.max(0, pair.ax - 6), y0, 12, Math.max(1, h)).data;
      let solid = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) solid++;
      const lights = pair.lights.getContext('2d').getImageData(0, 0, pair.w, pair.h).data;
      let glow = 0; for (let i = 0; i < lights.length; i += 4) if (lights[i] + lights[i + 1] + lights[i + 2] > 120) glow++;
      out.push({ id, outside: !!outside, box: [box.min.x, box.max.x, box.min.z, box.max.z].map(v => +v.toFixed(2)), solid, glow, w: pair.w, h: pair.h });
    }
    return out;
  });
  const bad = report.filter(r => r.outside);
  expect(bad, 'pieces outside their lot: ' + JSON.stringify(bad)).toEqual([]);
  for (const r of report) {
    expect(r.w * r.h, `${r.id} baked an empty picture`).toBeGreaterThan(100);
    expect(r.solid, `${r.id}: nothing drawn above its anchor`).toBeGreaterThan(0);
    expect(r.glow, `${r.id}: nothing lights up at night`).toBeGreaterThan(0);
  }
  expect(errs).toEqual([]);
});

for (const view of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }]) {
  test(`review page works on ${view.name}`, async ({ page }) => {
    await page.setViewportSize(view);
    await page.goto('/citykit/');
    await page.waitForFunction(() => window.citykit?.state.id, null, { timeout: 60000 });
    if (view.name === 'phone') await page.selectOption('#pick', 'com-hotel');
    else await page.getByRole('button', { name: /^Hotel/ }).click();
    await expect(page.locator('#title')).toHaveText('Hotel');
    const slider = page.getByLabel('Storeys');
    await slider.fill('12');
    await expect(page.locator('.ck-param').filter({ hasText: 'Storeys' }).locator('b')).toHaveText('12');
    expect(await page.evaluate(() => window.citykit.state.params.floors)).toBe(12);
    await page.click('#rot-r');
    expect(await page.evaluate(() => window.citykit.state.rot)).toBe(1);
    await page.getByRole('tab', { name: 'Variants' }).click();
    await page.waitForTimeout(800);
    expect(await page.evaluate(screenTextProblems)).toEqual([]);
    await page.screenshot({ path: `test-results/citykit-${view.name}.png` });
  });
}
