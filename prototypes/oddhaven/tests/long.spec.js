// The M1 pass test: ten days of the town in a real browser, the sim in its Worker, the page drawing all the while. Nobody
// stuck, no console errors, the budget held. Set ODDHAVEN_SPEED=4 for the honest top speed a player can pick (40 minutes);
// the default is 40x, a test-only speed. Run on its own: npx playwright test prototypes/oddhaven/tests/long.spec.js
import { test, expect } from '@playwright/test';

const SPEED = Number(process.env.ODDHAVEN_SPEED) || 40, DAYS = Number(process.env.ODDHAVEN_DAYS) || 10;
test.setTimeout((DAYS * 16 * 60 / SPEED + 180) * 1000);
test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

test(`${DAYS} days at ${SPEED}x in a real browser`, async ({ page }) => {
  const bad = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall|swiftshader|software|Sign in|WebGL/i.test(m.text()))) bad.push(m.text()); });
  page.on('pageerror', e => bad.push('page: ' + e.message));
  await page.goto('/prototypes/oddhaven/?play=kettles&seed=5&tier=low');
  await page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
  await page.evaluate(x => { const t = gameEye.world.towns[0]; gameEye.goTo(t.x, t.z, 90); if (x === 4) gameEye.speed(4); else gameEye.turbo(x); }, SPEED);
  const peak = { draws: 0, tris: 0, tick: 0, bodies: 0, standIns: 0, outside: 0, cars: 0 };
  const started = Date.now();
  for (;;) {
    await page.waitForTimeout(5000);
    const s = await page.evaluate(() => { const v = gameEye.state(); return { day: v.sim.day, draws: v.draws, tris: v.tris, tick: v.sim.tickMax, bodies: v.bodies, standIns: v.standIns, outside: v.outside, cars: v.carsDrawn }; });
    for (const k of Object.keys(peak)) peak[k] = Math.max(peak[k], s[k]);
    expect(bad).toEqual([]);
    if (s.day >= DAYS) break;
  }
  const h = await page.evaluate(() => gameEye.health());
  console.log(`LONG ${DAYS} days at ${SPEED}x took ${Math.round((Date.now() - started) / 1000)} s`, JSON.stringify(peak), JSON.stringify({ problems: h.problems, stuck: h.stuckCount, trips: h.tripsDone, resets: h.resets, bills: h.billsRun, poorest: h.poorest, t: h.t }));
  expect(h.problems).toEqual([]);
  expect(h.stuck).toEqual([]);
  expect(h.billsRun).toBeGreaterThanOrEqual(3);
  expect(peak.draws).toBeLessThan(180); expect(peak.tris).toBeLessThan(350000);
  await page.screenshot({ path: new URL('./shots/phone-day10.png', import.meta.url).pathname });
});
