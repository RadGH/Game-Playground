// Workshop props (js/kit/workshop.js) and the category filter, in a real browser:
//   1. the props are true to scale (prototypes/overdrive-frame/docs/ARCH.md: 1 unit = 16 m, a mech 0.75 units,
//      semi truck ~1.0 × 0.16 × 0.25, forklift ~0.2 tall, crew ~0.11): measured off each model's bounding box;
//   2. things that face a way turn with face(), and every prop shows something at night;
//   3. the category chips filter the list (mouse and keyboard), several can be on, and the choice is remembered.
import { test, expect } from '@playwright/test';

test.setTimeout(240000);

test('workshop props are their stated real size', async ({ page }) => {
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const m = await page.evaluate(async () => {
    const THREE = await import('three');
    const { build, RECIPES, genreOf } = await import('/citykit/js/kit/buildings.js');
    const size = (id, p = {}, heading = null) => {
      const g = build(id, p); if (heading != null) g.userData.face(heading);
      g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g, true);
      return { x: b.max.x - b.min.x, y: b.max.y, z: b.max.z - b.min.z };
    };
    const ids = Object.keys(RECIPES).filter(id => RECIPES[id].group === 'workshop');
    return {
      ids, genres: ids.map(id => genreOf(id)),
      semi: [0, 1, 2].map(t => size('ws-semi', { trailer: t })), semiTurned: size('ws-semi', {}, Math.PI / 2),
      forkUp: size('ws-forklift', { forks: 1 }), forkDown: size('ws-forklift', { forks: 0 }),
      crew: [0, 1, 2, 3].map(pose => size('ws-crew', { pose })),
      cradle: size('ws-cradle'), gantry: size('ws-gantry', { span: 30 }), container: size('ws-stack', { kind: 1, count: 1 }),
      scaffold: [1, 4].map(levels => size('ws-scaffold', { levels })), jack: size('ws-palletjack'), drums: size('ws-drums', { count: 1 }),
    };
  });
  const M = 1 / 16;
  const near = (v, metres, tol, what) => expect(Math.abs(v - metres * M), `${what}: ${(v / M).toFixed(2)} m, want ${metres} m`).toBeLessThan(tol * M);
  expect(m.ids.length).toBeGreaterThanOrEqual(14);
  for (const g of m.genres) expect(g).toContain('industrial');
  for (const s of m.semi) { near(s.x, 16, 1, 'semi length'); near(s.z, 2.55, 0.3, 'semi width'); near(s.y, 4, 0.35, 'semi height'); }
  near(m.semiTurned.z, 16, 1, 'semi turned a quarter: its length runs along z');
  near(m.forkUp.y, 3.4, 0.4, 'forklift with forks up (ARCH ~0.2 units)');
  expect(m.forkDown.y).toBeLessThan(m.forkUp.y);
  near(m.forkDown.z, 1.2, 0.25, 'forklift width');
  for (const c of m.crew.slice(0, 2)) near(c.y, 1.8, 0.15, 'crew member standing');
  expect(m.crew[2].y, 'a crouching welder is lower').toBeLessThan(m.crew[0].y);
  expect(m.cradle.y, 'the cradle is taller than a 12 m mech').toBeGreaterThan(0.75 + 0.05);
  expect(m.gantry.y, 'a mech fits under the gantry').toBeGreaterThan(0.95);
  near(m.gantry.x, 31, 1.2, 'gantry at its widest span');
  near(m.container.x, 12.2, 0.7, 'shipping container length');
  near(m.scaffold[1].y - m.scaffold[0].y, 6, 0.2, 'three more scaffold levels');
  near(m.jack.x, 1.85, 0.4, 'pallet jack length with handle');
  near(m.drums.y, 1.03, 0.1, 'a drum on its pallet');
});

test('workshop props face where they are told and light up at night', async ({ page }) => {
  await page.goto('/citykit/');
  await page.waitForFunction(() => window.citykit, null, { timeout: 60000 });
  const out = await page.evaluate(async () => {
    const { RECIPES } = await import('/citykit/js/kit/buildings.js');
    const res = {};
    for (const id of Object.keys(RECIPES).filter(i => RECIPES[i].group === 'workshop')) {
      const r = RECIPES[id];
      const pair = window.citykit.pairFor(id, { ...Object.fromEntries((r.params || []).map(k => [k.key, k.def])), style: 'chrome', seed: 1 }, 0, null, 0, 3);
      const d = pair.lights.getContext('2d').getImageData(0, 0, pair.w, pair.h).data;
      let glow = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) glow++;
      // facing: two directions give different pictures
      const a = window.citykit.pairFor(id, { seed: 1 }, 0, null, 0, 0), b = window.citykit.pairFor(id, { seed: 1 }, 0, null, 0, 2);
      res[id] = { glow, dirs: !!r.dirs, turns: a.w !== b.w || a.h !== b.h || a.day.toDataURL() !== b.day.toDataURL(), scale: pair.scale };
    }
    return res;
  });
  for (const [id, r] of Object.entries(out)) {
    expect(r.glow, `${id}: something shows at night`).toBeGreaterThan(0);
    expect(r.scale, `${id}: tiny props bake sharper`).toBeGreaterThanOrEqual(4);
    if (r.dirs) expect(r.turns, `${id}: turns with its facing`).toBe(true);
  }
});

test('category chips filter the catalog and are remembered', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('/citykit/');
  await page.evaluate(() => { try { localStorage.removeItem('citykit:genres'); } catch { /* */ } });
  await page.reload();
  await page.waitForFunction(() => window.citykit?.state.id, null, { timeout: 60000 });
  const list = page.locator('#groups');
  await expect(page.locator('.ck-chip[data-cat="all"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(list.getByRole('button', { name: /^Hotel/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Forklift/ })).toBeVisible();
  // industrial only: the hotel goes, the forklift stays
  await page.locator('.ck-chip[data-cat="industrial"]').click();
  await expect(page.locator('.ck-chip[data-cat="industrial"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.ck-chip[data-cat="all"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(list.getByRole('button', { name: /^Hotel/ })).toHaveCount(0);
  await expect(list.getByRole('button', { name: /^Forklift/ })).toBeVisible();
  expect(await page.locator('#pick option').allTextContents()).not.toContain('Hotel');
  // add neon by keyboard: both show
  await page.locator('.ck-chip[data-cat="neon"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.ck-chip[data-cat="neon"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(list.getByRole('button', { name: /^Hotel/ })).toBeVisible();
  await expect(page.locator('.ck-chip[data-cat="neon"]')).toBeFocused();
  // remembered after a reload
  await page.locator('.ck-chip[data-cat="neon"]').click();
  await page.reload();
  await page.waitForFunction(() => window.citykit?.state.id, null, { timeout: 60000 });
  await expect(page.locator('.ck-chip[data-cat="industrial"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(list.getByRole('button', { name: /^Hotel/ })).toHaveCount(0);
  // All brings everything back
  await page.locator('.ck-chip[data-cat="all"]').click();
  await expect(list.getByRole('button', { name: /^Hotel/ })).toBeVisible();
  // phone: the chips are there above the pick list and filter it
  await page.setViewportSize({ width: 360, height: 740 });
  await page.locator('.ck-chip[data-cat="industrial"]').click();
  expect(await page.locator('#pick option').allTextContents()).toContain('Forklift');
  expect(await page.locator('#pick option').allTextContents()).not.toContain('Hotel');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(360);
  await page.locator('.ck-chip[data-cat="all"]').click();
  expect(errs).toEqual([]);
});
