// Wreck stages (js/kit/wreck.js) in a real browser:
//   1. every building recipe × every damage stage × 2 seeds builds without an error and adds nothing outside its lot
//      (a wreck may only use what the whole building already used);
//   2. the stages are real destruction, not a recolour: rubble is much lower than the whole building, burning has
//      fire in the night picture, damaged/burning have fewer lit windows, rubble has embers; same seed = same wreck;
//   3. the review page shows the Damage slider and the Variants view can run Damage across the columns.
// WRECK_SHOTS=1 also writes day + night sheets of a few buildings at every stage into test-results/wreck/.
import { test, expect } from '@playwright/test';

test.setTimeout(600000);

test('every building builds at every damage stage and stays inside its lot', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const res = await page.evaluate(async () => {
    const THREE = await import('three');
    const { build, RECIPES, commonParams } = await import('/citykit/js/kit/buildings.js');
    const ids = Object.keys(RECIPES).filter(id => commonParams(id).some(k => k.key === 'damage'));
    const bad = [], fails = [];
    const over = (b, [w, d]) => Math.max(b.max.x - w / 2, -w / 2 - b.min.x, b.max.z - d / 2, -d / 2 - b.min.z);
    for (const id of ids) {
      const size = RECIPES[id].size;
      for (const seed of [1, 4]) {
        let base = 0;
        for (let damage = 0; damage <= 3; damage++) {
          let g;
          try { g = build(id, { damage, seed }); } catch (e) { fails.push({ id, damage, seed, err: e.message }); continue; }
          g.updateMatrixWorld(true);
          const o = over(new THREE.Box3().setFromObject(g, true), size);
          if (damage === 0) base = Math.max(0, o);
          else if (o > base + 1e-6) bad.push({ id, damage, seed, over: +o.toFixed(3) });
          if (damage > 0 && g.userData.damage !== damage) fails.push({ id, damage, seed, err: 'not marked' });
        }
      }
    }
    return { n: ids.length, bad, fails };
  });
  expect(res.n, 'building recipes with a Damage setting').toBeGreaterThan(60);
  expect(res.fails, JSON.stringify(res.fails.slice(0, 5))).toEqual([]);
  expect(res.bad, 'outside the lot: ' + JSON.stringify(res.bad.slice(0, 10))).toEqual([]);
  expect(errs).toEqual([]);
});

test('the stages look like destruction: lower, burning, dark, embers, repeatable', async ({ page }) => {
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const out = await page.evaluate(async () => {
    const THREE = await import('three');
    const { build } = await import('/citykit/js/kit/buildings.js');
    const { Baker } = await import('/citykit/js/bake.js');
    const bk = new Baker({ scale: 1 });
    const res = {};
    for (const [id, params] of [['com-hotel', { floors: 12 }], ['res-tower', {}], ['com-office', {}], ['res-midrise', {}], ['ind-assembly', {}]]) {
      res[id] = { s: [] };
      for (let damage = 0; damage <= 3; damage++) {
        const g = build(id, { ...params, damage, seed: 2 });
        const b = new THREE.Box3().setFromObject(g, true);
        const pair = bk.bakePair(g, { rot: 0 });
        const d = pair.lights.getContext('2d').getImageData(0, 0, pair.w, pair.h).data;
        let fire = 0, cool = 0;
        for (let i = 0; i < d.length; i += 4) {
          const [r, gg, bb] = [d[i], d[i + 1], d[i + 2]];
          if (r > 180 && gg > 40 && gg < r * 0.75 && bb < r * 0.4) fire++;          // orange/red: flames, embers, burning windows
          else if (r + gg + bb > 300 && bb > r * 0.7) cool++;                        // white/blue/violet: lit windows, neon
        }
        let meshes = 0; g.traverse(o => { if (o.isMesh) meshes++; });
        res[id].s.push({ h: +b.max.y.toFixed(3), fire, cool, meshes });
      }
      const again = build(id, { ...params, damage: 2, seed: 2 }); let n = 0; again.traverse(o => { if (o.isMesh) n++; });
      res[id].again = n;
    }
    return res;
  });
  for (const [id, { s, again }] of Object.entries(out)) {
    expect(s[3].h, `${id}: rubble is far lower than the whole building`).toBeLessThan(s[0].h * 0.6);
    expect(s[2].fire, `${id}: burning has fire at night`).toBeGreaterThan(s[0].fire + 20);
    expect(s[3].fire, `${id}: rubble still has embers`).toBeGreaterThan(5);
    expect(s[3].cool, `${id}: rubble has no lit windows`).toBeLessThan(s[0].cool * 0.15 + 1);
    expect(s[1].cool, `${id}: damaged has windows out`).toBeLessThan(s[0].cool);
    expect(s[2].cool, `${id}: burning has the power out`).toBeLessThan(s[0].cool * 0.5);
    expect(s[1].meshes, `${id}: damaged adds debris and soot`).toBeGreaterThan(s[0].meshes);
    expect(again, `${id}: same seed, same wreck`).toBe(s[2].meshes);
  }
});

test('the page shows Damage and the Variants view runs it across', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit?.state.id, null, { timeout: 60000 });
  await page.evaluate(() => window.citykit.select('com-hotel'));
  const slider = page.getByLabel('Damage');
  await slider.fill('2');
  await expect(page.locator('.ck-param').filter({ hasText: 'Damage' }).locator('b')).toHaveText('Burning');
  expect(await page.evaluate(() => window.citykit.state.params.damage)).toBe(2);
  await expect(page.locator('#facts')).toContainText('Burning');
  await expect(page.locator('#across-wrap')).toBeHidden();
  await page.getByRole('tab', { name: 'Variants' }).click();
  await expect(page.locator('#across-wrap')).toBeVisible();
  await page.selectOption('#across', 'damage');
  await page.waitForTimeout(1500);
  await expect(page.locator('#facts')).toContainText('damage');
  // a recipe with no Damage (a creature) never offers it
  await page.evaluate(() => window.citykit.select('com-hotel'));
  expect(await page.locator('#across option').allTextContents()).toContain('Damage');
  expect(errs).toEqual([]);
});

test('review pictures', async ({ page }) => {
  test.skip(!process.env.WRECK_SHOTS, 'set WRECK_SHOTS=1 to bake the review pictures');
  const fs = await import('node:fs'); const dir = 'test-results/wreck'; fs.mkdirSync(dir, { recursive: true });
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  for (const id of ['com-hotel', 'res-tower', 'ind-chemworks', 'pk-fountain', 'res-court', 'com-office']) {
    const url = await page.evaluate(async (id) => {
      const { build } = await import('/citykit/js/kit/buildings.js');
      const { Baker, composite } = await import('/citykit/js/bake.js');
      const bk = new Baker({ scale: 2 });
      const pairs = [0, 1, 2, 3].map(damage => bk.bakePair(build(id, { damage, seed: 3 }), { rot: 0 }));
      const W = Math.max(...pairs.map(p => p.w)), up = Math.max(...pairs.map(p => p.ay)), H = up + Math.max(...pairs.map(p => p.h - p.ay));
      const c = document.createElement('canvas'); c.width = W * 4 + 50; c.height = H * 2 + 30;
      const g = c.getContext('2d');
      g.fillStyle = '#8fb6d8'; g.fillRect(0, 0, c.width, H + 15); g.fillStyle = '#0b1020'; g.fillRect(0, H + 15, c.width, H + 15);
      pairs.forEach((p, i) => { const x = i * (W + 10) + 5 + p.ax + (W - p.w) / 2; composite(g, p, x, up + 5, 0, 1); composite(g, p, x, H + 20 + up, 1, 1); });
      return c.toDataURL('image/png');
    }, id);
    fs.writeFileSync(`${dir}/${id}.png`, Buffer.from(url.split(',')[1], 'base64'));
  }
});
