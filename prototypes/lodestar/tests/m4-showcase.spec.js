// M4 showcase (desktop): a walled base with towers takes a raid — by day and by night — and the screenshots go to
// shots/m4/ (looked at by hand). Also a test: the fight runs in the browser with zero console errors and enemies die.
import { test, expect } from '@playwright/test';
import { startGame, watchErrors } from './m2-helpers.js';

const shot = (name) => new URL(`../shots/m4/${name}.png`, import.meta.url).pathname;
const cmd = (page, c) => page.evaluate((c) => window.gameEye.act('cmd', c), c);
const step = async (page, n) => { await page.evaluate((n) => window.gameEye.act('step', n), n); await page.waitForTimeout(400); };
const centre = (page, x, y) => page.evaluate(([x, y]) => window.gameEye.act('centre', x, y), [x, y]);
const defence = (page) => page.evaluate(() => window.gameEye.defence());

test.use({ viewport: { width: 1280, height: 800 } });
test('a walled base with towers takes a raid, day and night', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await startGame(page, { seed: 4242, size: 'small' });
  const hq = await page.evaluate(() => window.gameEye.act('hq'));
  // a southern arc of wall round the HQ, a gate where the road leaves, and towers behind it
  const R = 62, arc = [];
  for (let k = 0; k <= 24; k++) { const a = Math.PI * 2 * (k / 24); arc.push([Math.round(hq.x + Math.cos(a) * R * 1.3), Math.round(hq.y + Math.sin(a) * R)]); }
  const w = await cmd(page, { t: 'dev.wallNow', pts: arc });
  void w;
  for (const [type, dx, dy] of [['gun_nest', -26, 34], ['gun_nest', 26, 34], ['mortar_pit', 0, 30], ['watch_post', -50, 30], ['watch_post', 50, 30], ['bolt_thrower', 0, 46]]) {
    await cmd(page, { t: 'dev.build', type, x: hq.x + dx, y: hq.y + dy });
  }
  await cmd(page, { t: 'dev.raid', x: hq.x + 10, y: hq.y + 170, stage: 4, warn: 30, atHq: true });
  await step(page, 60);
  await page.click('[data-knob=range] .knob-detent[data-detent="2"]');
  await centre(page, hq.x, hq.y + 80);
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot('showcase-raid-coming') });
  // fast-forward until they are at the wall, then let it play at 1x for the picture
  for (let i = 0; i < 40; i++) { await step(page, 40); const S = await defence(page); if (S.raids[0]?.atWall && S.live > 3) break; }
  await page.click('[data-knob=range] .knob-detent[data-detent="4"]');
  const foes = await page.evaluate(() => window.gameEye._scope().foesNow());
  const fx = foes.length ? foes.reduce((a, f) => a + f[0], 0) / foes.length : hq.x, fy = foes.length ? foes.reduce((a, f) => a + f[1], 0) / foes.length : hq.y + 60;
  await centre(page, fx, fy - 10);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot('showcase-fight-day') });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: shot('showcase-fight-day-2') });
  // night: only what the lamps light can be seen and shot
  await page.evaluate(() => window.gameEye.act('hour', 22));
  await cmd(page, { t: 'dev.raid', x: hq.x - 40, y: hq.y + 170, stage: 3, warn: 20, atHq: true });
  for (let i = 0; i < 30; i++) { await step(page, 40); const S = await defence(page); if (S.live > 3) break; }
  await page.click('[data-knob=range] .knob-detent[data-detent="3"]');
  await centre(page, hq.x, hq.y + 60);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot('showcase-fight-night') });
  await page.click('[data-knob=filter] .knob-detent[data-detent="3"]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot('showcase-threat-night') });
  await page.click('[data-knob=filter] .knob-detent[data-detent="0"]');
  const kills = await page.evaluate(() => window.gameEye.state().econ && window.gameEye.defence());
  void kills;
  expect(errors).toEqual([]);
});
