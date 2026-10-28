// M2 ↔ M1 (since M3: always): the desk runs the real sim in its worker on M1's WebGL scope through
// js/console/world-link.js. The old ?world=m1 switch is ignored — there is no other world any more.
import { test, expect } from '@playwright/test';
import { watchErrors, eye } from './m2-helpers.js';

test.use({ viewport: { width: 1280, height: 800 } });
test('the desk drives M1\'s world: picture, range, pan and pause go through the same machines', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.goto('/prototypes/lodestar/?world=m1');
  await page.click('[data-act=new]');
  await page.click('[data-knob=ng-size] .knob-detent[data-detent="0"]');
  await page.click('[data-act=start]');
  await page.waitForFunction(() => window.gameEye?.state().screen === 'game' && window.gameEye.state().tick > 20, null, { timeout: 60000 });
  const s = await eye(page);
  expect(s.world).toBe('sim'); expect(s.renderer).toBe('webgl');
  await page.click('[data-knob=range] .knob-detent[data-detent="4"]');
  expect((await eye(page)).range.ppc).toBe(4);
  await page.keyboard.down('w'); await page.waitForTimeout(250); await page.keyboard.up('w');
  expect((await eye(page)).view.cy).toBeLessThan(s.view.cy);
  await page.click('[data-knob=time] .knob-detent[data-detent="0"]');
  await page.waitForTimeout(300);
  const t0 = (await eye(page)).tick; await page.waitForTimeout(500);
  expect((await eye(page)).tick).toBe(t0);
  const hq = await page.evaluate(() => window.gameEye.act('hq'));
  await page.evaluate(([x, y]) => window.gameEye.act('centre', x, y), [hq.x, hq.y]);
  await page.waitForTimeout(200);
  const p = await page.evaluate(([x, y]) => window.gameEye.act('probe', x, y), [hq.x, hq.y]);
  expect(p.fog).toBe(2); expect(p.px[3]).toBe(255);
  await page.screenshot({ path: new URL('../shots/m2/desktop-m1-world.png', import.meta.url).pathname });
  expect(errors).toEqual([]);
});
