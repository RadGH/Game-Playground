// Larkfield renderer looks (Lead L1–L4): screenshots of dev/render.html at the times and weathers PLAN §7 L3 asks for,
// on desktop, phone portrait and phone landscape, plus the budget numbers from R.stats(). One browser, through the
// machine-wide lock (tools/browser-guard.cjs, patched into Playwright). Run from the playground folder:
//   node prototypes/larkfield/dev/shots.mjs [set]        set = all | quick | <name>   → test-results/larkfield/render/
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const OUT = process.env.LF_OUT || 'test-results/larkfield/render';
const BASE = process.env.LF_BASE || 'http://localhost:8401/prototypes/larkfield/dev/render.html';
const want = process.argv[2] || 'quick';
// positions: the baked valley by default (spawn = Lark Hollow [-350, 58]; town square ~[150, 60]; farm pond [-440, 118]);
// LF_QUERY='?world=test' for the old stand-in corner (its looks are the *-test ones)
const LOOKS = {
  noon: { hour: 13 }, dawn: { hour: 6.4 }, dusk: { hour: 19.3 }, night: { hour: 23.5, x: 14, z: -16 },
  'night-pond': { hour: 0.5, x: 20, z: -20 }, rain: { hour: 11, weather: 'rain' }, snow: { hour: 12, weather: 'snow', season: 'winter' },
  fog: { hour: 8, weather: 'fog' }, storm: { hour: 16, weather: 'storm' }, cloudy: { hour: 14, weather: 'cloudy' },
  'night-town': { hour: 22, x: 15, z: 26 }, talk: { hour: 10, x: -1.5, z: 1.5 }, folk: { hour: 16, x: -2, z: 1 }, town: { hour: 10.5, x: 12, z: 30 }, farmhouse: { hour: 16, x: -12, z: -20 }, far: { hour: 15, zoom: 'far' }, near: { hour: 10, zoom: 'near' },
};
// the same looks in the baked valley (the default world)
if (!(process.env.LF_QUERY || '').includes('world=test')) Object.assign(LOOKS, {
  noon: { hour: 13, x: -350, z: 58 }, dawn: { hour: 6.4, x: -350, z: 58 }, dusk: { hour: 19.3, x: -350, z: 58 }, night: { hour: 23.5, x: -352, z: 70 },
  'night-pond': { hour: 0.5, x: -440, z: 126 }, rain: { hour: 11, weather: 'rain', x: -350, z: 58 }, snow: { hour: 12, weather: 'snow', season: 'winter', x: -350, z: 58 },
  fog: { hour: 8, weather: 'fog', x: -350, z: 58 }, storm: { hour: 16, weather: 'storm', x: -350, z: 58 }, cloudy: { hour: 14, weather: 'cloudy', x: -350, z: 58 },
  'night-town': { hour: 21, x: 150, z: 48, zoom: 'far' }, town: { hour: 10.5, x: 150, z: 48, zoom: 'far' }, farmhouse: { hour: 16, x: -360, z: 64 }, talk: { hour: 10, x: -344, z: 61 }, folk: { hour: 16, x: -344, z: 61 },
  far: { hour: 15, zoom: 'far', x: -350, z: 58 }, near: { hour: 10, zoom: 'near', x: -350, z: 58 }, river: { hour: 17, x: 60, z: 140 },
});
// LF_LOOKS='{"name":{hour,x,z,…}}' adds / replaces looks for one run (R2 looks)
if (process.env.LF_LOOKS) Object.assign(LOOKS, JSON.parse(process.env.LF_LOOKS));
const SIZES = { desktop: { width: 1366, height: 768, deviceScaleFactor: 1 }, d1280: { width: 1280, height: 800, deviceScaleFactor: 1 }, phone: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, portrait: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, landscape: { width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
const names = want === 'all' ? Object.keys(LOOKS) : want === 'quick' ? ['noon', 'dusk', 'night-pond', 'rain'] : want.split(',');
const sizes = process.env.LF_SIZES ? process.env.LF_SIZES.split(',') : Object.keys(SIZES);

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const report = {};
try {
  for (const size of sizes) {
    const ctx = await browser.newContext({ viewport: { width: SIZES[size].width, height: SIZES[size].height }, deviceScaleFactor: SIZES[size].deviceScaleFactor, isMobile: !!SIZES[size].isMobile, hasTouch: !!SIZES[size].hasTouch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); else if (process.env.LF_WARN && m.type() === 'warning') console.log('warn:', m.text()); });
    await page.goto(BASE + (process.env.LF_QUERY || ''));
    await page.waitForFunction(() => window.lfDev?.ready, null, { timeout: 120000 });
    for (const name of names) {
      const L = LOOKS[name];
      await page.evaluate(L => { window.lfDev.set(L); window.lfDev.settle(L.weather ? 900 : 0); }, L);
      if (L.js) await page.evaluate(L.js);                 // a look may run a line of page script first (probes)
      await page.waitForTimeout(+(process.env.LF_WAIT || 1600));
      const stats = await page.evaluate(() => window.lfDev.stats());
      await page.screenshot({ path: `${OUT}/${name}-${size}.png` });
      report[`${name}-${size}`] = stats;
      console.log(name, size, JSON.stringify({ calls: stats.calls, tris: stats.triangles, ms: stats.ms, programs: stats.programs, newPrograms: stats.newPrograms, low: stats.low, pix: stats.pix }));
    }
    if (errors.length) console.log('ERRORS', size, errors.slice(0, 8));
    report[`errors-${size}`] = errors;
    await ctx.close();
  }
} finally {
  await browser.close();
  await writeFile(`${OUT}/report.json`, JSON.stringify(report, null, 1));
}
