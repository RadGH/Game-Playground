// M1 Playwright: the bench page on a phone with zero console errors, and drawn == measured — the
// cliff and the deep water the scope DRAWS sit exactly on the cells the sim BLOCKS.
//
// Run (one browser at a time on this VM):
//   flock /tmp/claude-1000/farhold-pw.lock npx playwright test prototypes/lodestar/tests/m1-bench.spec.js
import { test, expect } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.setTimeout(180_000);

const URL = 'prototypes/lodestar/bench.html';

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return errors;
}

async function open(page, query) {
  await page.goto(`${URL}?${query}`);
  await page.waitForFunction(() => window.lodestarBench && window.lodestarBench.meta, null, { timeout: 90_000 });
  await page.evaluate(() => window.lodestarBench.ready);
}

test.describe('phone', () => {
  test.use({ viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test('bench page on a phone: builds the map, ticks, draws fire / blasts / frost / lightning with zero console errors', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, 'seed=7&size=small');
    const s0 = await page.evaluate(() => window.lodestarBench.state());
    await page.evaluate(() => {
      const b = window.lodestarBench, h = b.meta.hq, f = b.meta.fords[0];
      b.cmd({ t: 'dev.paint', x: h.x + 12, y: h.y, r: 10, mat: 'tree' });
      b.cmd({ t: 'dev.ignite', x: h.x + 12, y: h.y, r: 3 });
      b.cmd({ t: 'dev.blast', x: h.x - 20, y: h.y + 10, r: 14, power: 2 });
      b.cmd({ t: 'dev.frost', x: f.x, y: f.y, r: 10 });
      b.cmd({ t: 'dev.lightning', x: f.x + 20, y: f.y });
      b.cmd({ t: 'dev.rain', x: h.x, y: h.y - 40, r: 30, ticks: 200 });
    });
    await page.waitForTimeout(2500);
    const s1 = await page.evaluate(() => window.lodestarBench.state());
    expect(s1.tick).toBeGreaterThan(s0.tick + 5);
    expect(s1.stats).toBeTruthy();
    expect(s1.held).toBeGreaterThan(10);
    // the picture is not blank: pixels across the scope differ
    const px = await page.evaluate(() => {
      const b = window.lodestarBench, h = b.meta.hq;
      const pts = [];
      for (let k = 0; k < 9; k++) pts.push([h.x - 60 + k * 15, h.y - 40 + k * 9]);
      return b.probe(pts);
    });
    const lum = px.map((p) => p[0] + p[1] + p[2]);
    expect(Math.max(...lum) - Math.min(...lum)).toBeGreaterThan(30);
    // phone layout: nothing wider than the screen, every button a real tap target
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll('button')].filter((b) => b.offsetParent && (b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44)).map((b) => b.textContent),
    }));
    expect(layout.overflow).toBeLessThanOrEqual(0);
    expect(layout.small).toEqual([]);
    await page.screenshot({ path: 'prototypes/lodestar/shots/m1/phone.png' });
    expect(errors).toEqual([]);
  });
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });

  // Classify a drawn pixel. The palette makes these unambiguous in a plain (CRT off, bloom off) noon render:
  // cliff = dark cold slate (blue a little above red and green; no ground material is that hue);
  // deep water = dark and strongly blue.
  const isCliffPx = ([r, g, b]) => Math.max(r, g, b) < 130 && b >= r * 1.08 && b <= r * 1.7 && b >= g * 1.04 && g <= r * 1.25;
  const isDeepPx = ([r, g, b]) => b > r * 1.6 && b > g * 1.28;

  test('drawn == measured: the drawn cliff edge and deep channel sit on the cells the sim blocks', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, 'seed=7&size=normal&crt=0&q=low');
    const result = await page.evaluate(async () => {
      const b = window.lodestarBench;
      b.setRate(0);
      b.set({ time: 0.5, crt: false, bloom: false });
      const EDGE = 1 << 30;
      const out = { cliff: [], ford: [] };
      // a cliff: the middle point of each rim polyline
      for (const line of b.meta.cliffs.slice(0, 2)) {
        const at = line.pts[line.pts.length >> 1];
        b.setView(at[0] + 0.5, at[1] + 0.5, 4);
        await b.settle();
        const cells = [];
        for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) cells.push([at[0] + dx, at[1] + dy]);
        const px = b.probe(cells);
        cells.forEach((c, i) => out.cliff.push({ c, edge: (b.cellAt(c[0], c[1]) & EDGE) !== 0, px: px[i] }));
      }
      // a ford: deep cells (walk 0) vs everything else
      const deepId = b.matId('deep');
      for (const f of b.meta.fords.slice(0, 2)) {
        b.setView(f.x + 0.5, f.y + 0.5, 4);
        await b.settle();
        const cells = [];
        for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) cells.push([f.x + dx, f.y + dy]);
        const px = b.probe(cells);
        const crossing = new Set();
        for (let s = -f.half; s <= f.half; s++) crossing.add(Math.round(f.x + f.nx * s) + ',' + Math.round(f.y + f.ny * s));
        cells.forEach((c, i) => out.ford.push({ c, deep: (b.cellAt(c[0], c[1]) & 255) === deepId, crossing: crossing.has(c.join(',')), px: px[i] }));
      }
      return out;
    });
    expect(result.cliff.filter((r) => r.edge).length).toBeGreaterThan(20);
    const cliffWrong = result.cliff.filter((r) => r.edge !== isCliffPx(r.px));
    expect(cliffWrong.map((r) => `${r.c} sim ${r.edge ? 'cliff' : 'open'} drawn ${r.px.slice(0, 3)}`)).toEqual([]);
    expect(result.ford.filter((r) => r.deep).length).toBeGreaterThan(20);
    const deepWrong = result.ford.filter((r) => r.deep !== isDeepPx(r.px));
    expect(deepWrong.map((r) => `${r.c} sim ${r.deep ? 'deep' : 'not deep'} drawn ${r.px.slice(0, 3)}`)).toEqual([]);
    // and the ford's crossing line is drawn as wadeable all the way over
    expect(result.ford.filter((r) => r.crossing && isDeepPx(r.px))).toEqual([]);
    expect(errors).toEqual([]);
  });
});
