// The 24 zoned recipes in js/kit/zoned.js (every zone in 1×1, 2×1 and 2×2 lots at every level), in a real browser:
//   1. at every storey count × 4 styles × 2 seeds × the 4 model turns, nothing sticks out of the lot (turned 90° the
//      lot is d×w), and the front faces +z;
//   2. more storeys make a taller building, and something lights up at night.
// ZONED_SHOTS=1 also bakes review pictures (day + night, min + max storeys, turns 0 + 1, and a contact sheet of all 24
// at game scale) into test-results/zoned-kit/.
import { test, expect } from '@playwright/test';

test.setTimeout(300000);

const IDS = ['res-court', 'res-duplex', 'res-townhouse', 'res-walkup', 'res-slim', 'res-midrise', 'res-needle', 'res-twin',
  'com-kiosks', 'com-mart', 'com-corner', 'com-gallery', 'com-studio', 'com-capsule', 'com-spire', 'com-exchange',
  'ind-shed', 'ind-yard', 'ind-printworks', 'ind-chemworks', 'ind-freight', 'ind-cleanlab', 'ind-assembly', 'ind-robotics'];

test('every zoned recipe stays inside its lot at every storey count, style, seed and turn', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const res = await page.evaluate(async (ids) => {
    const THREE = await import('three');
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const { modelTurn } = await import('/citykit/js/iso.js');
    const MARGIN = 0.005, bad = [], heights = {}, missing = ids.filter(id => !RECIPES[id]);
    for (const id of ids.filter(i => RECIPES[i])) {
      const r = RECIPES[id], f = r.params[0], [w, d] = r.size;
      heights[id] = [];
      for (let v = f.min; v <= f.max; v += f.step) for (const style of ['chrome', 'pearl', 'copper', 'concrete']) for (const seed of [1, 4]) {
        const model = build(id, { [f.key]: v, style, seed });
        for (let rot = 0; rot < 4; rot++) {
          const [lw, ld] = rot % 2 ? [d, w] : [w, d];
          const turn = new THREE.Group(); turn.rotation.y = modelTurn(rot); turn.add(model); turn.updateMatrixWorld(true);
          const b = new THREE.Box3().setFromObject(turn, true); turn.remove(model);
          const over = Math.max(b.max.x - (lw / 2 - MARGIN), -(lw / 2 - MARGIN) - b.min.x, b.max.z - (ld / 2 - MARGIN), -(ld / 2 - MARGIN) - b.min.z);
          if (over > 1e-6) bad.push({ id, [f.key]: v, style, seed, rot, over: +over.toFixed(3) });
          if (rot === 0 && style === 'chrome' && seed === 1) heights[id].push(+b.max.y.toFixed(3));
        }
      }
    }
    return { bad, heights, missing, meta: ids.map(id => RECIPES[id] && { id, group: RECIPES[id].group, zone: RECIPES[id].zone, size: RECIPES[id].size, blurb: !!RECIPES[id].blurb }) };
  }, IDS);
  expect(res.missing).toEqual([]);
  expect(res.bad, 'outside the lot: ' + JSON.stringify(res.bad.slice(0, 10))).toEqual([]);
  for (const [id, hs] of Object.entries(res.heights)) {
    expect(hs[hs.length - 1], `${id}: the most storeys is taller than the fewest`).toBeGreaterThan(hs[0] + 0.1);
    for (let i = 1; i < hs.length; i++) expect(hs[i], `${id}: height never drops as storeys rise`).toBeGreaterThanOrEqual(hs[i - 1] - 0.01);
  }
  for (const m of res.meta) expect(m.blurb, `${m.id} has a blurb`).toBe(true);
  expect(errs).toEqual([]);
});

test('every zoned recipe lights up at night', async ({ page }) => {
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const glow = await page.evaluate(async (ids) => {
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const { Baker } = await import('/citykit/js/bake.js');
    const bk = new Baker({ scale: 1 }), out = {};
    for (const id of ids) {
      const pair = bk.bakePair(build(id, { [RECIPES[id].params[0].key]: RECIPES[id].params[0].min }), { rot: 0 });
      const d = pair.lights.getContext('2d').getImageData(0, 0, pair.w, pair.h).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) n++;
      out[id] = n;
    }
    return out;
  }, IDS);
  for (const id of IDS) expect(glow[id], `${id}: nothing lights up at night`).toBeGreaterThan(20);
});

test('review pictures', async ({ page }) => {
  test.skip(!process.env.ZONED_SHOTS, 'set ZONED_SHOTS=1 to bake the review pictures');
  const fs = await import('node:fs'); const dir = 'test-results/zoned-kit'; fs.mkdirSync(dir, { recursive: true });
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const shots = await page.evaluate(async (ids) => {
    const { build, RECIPES } = await import('/citykit/js/kit/buildings.js');
    const { Baker, composite } = await import('/citykit/js/bake.js');
    const bk = new Baker({ scale: 2 }), out = [];
    // one sheet per recipe: rows = min/max storeys, cols = day turn 0, day turn 1, night turn 0, night turn 1
    const sheet = (pairs) => {
      const W = Math.max(...pairs.flat().map(p => p.w)), H = Math.max(...pairs.map(row => Math.max(...row.map(p => p.h))));
      const c = document.createElement('canvas'); c.width = W * 4 + 50; c.height = H * pairs.length + 10 * pairs.length;
      const g = c.getContext('2d'); g.fillStyle = '#2f3540'; g.fillRect(0, 0, c.width, c.height);
      pairs.forEach((row, r) => row.forEach((p, k) => {
        const x = k * (W + 10) + (W - p.w) / 2 + p.ax, y = r * (H + 10) + (H - p.h) + p.ay;
        g.fillStyle = k >= 2 ? '#0b0f1c' : '#3c4350'; g.fillRect(k * (W + 10), r * (H + 10), W, H);
        composite(g, p, x, y, k >= 2 ? 1 : 0, 1);
      }));
      return c.toDataURL('image/png');
    };
    for (const id of ids) {
      const f = RECIPES[id].params[0], rows = [];
      for (const v of [f.min, f.max]) { const m = () => build(id, { [f.key]: v, seed: 2 }); rows.push([0, 1, 0, 1].map(rot => bk.bakePair(m(), { rot }))); }
      out.push({ name: id, url: sheet(rows) });
    }
    // contact sheet: all 24 at game scale (1×), defaults, turn 0, day on top half and night below
    const bk1 = new Baker({ scale: 1 }), pairs = ids.map(id => bk1.bakePair(build(id, {}), { rot: 0 }));
    const cols = 8, rowsN = 3, cellW = Math.max(150, ...pairs.map(p => p.w + 6)), rowH = r => Math.max(...pairs.slice(r * cols, r * cols + cols).map(p => p.h)) + 8;
    const rowTop = r => { let t = 0; for (let k = 0; k < r; k++) t += rowH(k); return t; }, half = rowTop(rowsN);
    const c = document.createElement('canvas'); c.width = cellW * cols; c.height = half * 2;
    const g = c.getContext('2d'); g.fillStyle = '#3c4350'; g.fillRect(0, 0, c.width, half); g.fillStyle = '#0b0f1c'; g.fillRect(0, half, c.width, half);
    pairs.forEach((p, i) => {
      const r = Math.floor(i / cols), x = (i % cols) * cellW + (cellW - p.w) / 2 + p.ax, y = rowTop(r) + rowH(r) - 4 - p.h + p.ay;
      composite(g, p, x, y, 0, 1); composite(g, p, x, y + half, 1, 1);
    });
    out.unshift({ name: 'contact-sheet', url: c.toDataURL('image/png') });
    return out;
  }, IDS);
  for (const s of shots) fs.writeFileSync(`${dir}/${s.name}.png`, Buffer.from(s.url.split(',')[1], 'base64'));
  // the review page itself on desktop and phone, showing one of the new recipes
  for (const [name, view, id] of [['page-desktop', { width: 1280, height: 800 }, 'com-gallery'], ['page-phone', { width: 390, height: 844 }, 'res-walkup']]) {
    await page.setViewportSize(view);
    await page.goto('/citykit/');
    await page.waitForFunction(() => window.citykit?.state.id, null, { timeout: 60000 });
    await page.evaluate(i => window.citykit.select(i), id);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${dir}/${name}.png` });
  }
});
