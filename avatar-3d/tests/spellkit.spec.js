// Spell Kit (avatar-3d/spellkit): the Spell Lab loads clean, a 10-caster spell storm stays inside the particle budget
// and compiles NO new shader programs after warm() (shader-recompile rule: lessons-from-games 29), the phone quality
// draws the SAME counts with smaller pools and 2 lights (Oathwild 2026-11-26: phones are not cut), dispose() leaves nothing behind, and the page fits a phone.
// The software renderer is slow, so the storm is stepped by hand at 60 steps a second: we measure counts, not fps.
import { test, expect } from '@playwright/test';

const URL_ = '/avatar-3d/spellkit/index.html?bare=1';

async function open(page, q = '') {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(() => {
    window.__links = 0;
    const link = WebGL2RenderingContext.prototype.linkProgram;
    WebGL2RenderingContext.prototype.linkProgram = function (...a) { window.__links++; return link.apply(this, a); };
  });
  await page.goto(URL_ + q);
  await page.waitForFunction(() => window.__lab?.ready || window.__lab?.errors?.length, null, { timeout: 120000 });
  return errors;
}

/** run the lab's storm for `seconds` of kit time, stepping by hand; returns the worst counts seen */
async function storm(page, seconds) {
  return page.evaluate(async (seconds) => {
    const L = window.__lab; L.manual(true);
    let done = false; L.storm(seconds, 10).then(() => { done = true; });
    const worst = { particles: 0, draws: 0, effects: 0, refused: 0, updateMs: 0 };
    for (let i = 0; i < seconds * 4 + 40 && !done; i++) {
      L.advance(0.25);
      // CPU cost of one kit frame at this load (the software renderer makes GPU timings meaningless here)
      const t0 = performance.now(); for (let k = 0; k < 5; k++) L.kit.update(0); worst.updateMs = Math.max(worst.updateMs, (performance.now() - t0) / 5);
      const s = L.kit.stats();
      worst.particles = Math.max(worst.particles, s.particles); worst.draws = Math.max(worst.draws, s.draws);
      worst.effects = Math.max(worst.effects, s.effects); worst.refused = s.refused;
      await new Promise(r => setTimeout(r, 0));
    }
    L.advance(14);  // let the last effects finish (since the 3x round, cracks and scorch marks stay up to 12 s)
    return { ...worst, done, budget: L.kit.Q.budget, after: L.kit.stats() };
  }, seconds);
}

test('Spell Lab loads with no errors and valid spell data', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page);
  const out = await page.evaluate(() => ({ errors: window.__lab.errors, problems: window.__lab.kit.problems, n: Object.keys(window.__lab.kit.visuals).length }));
  expect(out.errors).toEqual([]);
  expect(out.problems).toEqual([]);
  expect(out.n).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test('10 casters x a mixed spell storm for 10 s: inside the budget, no new shader programs after warm()', async ({ page }) => {
  test.setTimeout(420000);
  const errors = await open(page);
  // a couple of rendered frames so the page's own scene is compiled too, then the baseline
  await page.evaluate(() => { window.__lab.manual(true); window.__lab.advance(0.1); window.__lab.advance(0.1); });
  const before = await page.evaluate(() => window.__links);
  const r = await storm(page, 10);
  const compiled = await page.evaluate(() => window.__links) - before;
  console.log('storm high:', JSON.stringify(r), 'programs compiled during it:', compiled);
  expect(r.done).toBe(true);
  expect(compiled, `${compiled} shader programs compiled during the storm`).toBe(0);
  expect(r.particles).toBeGreaterThan(400);                 // it really was a storm
  expect(r.particles).toBeLessThanOrEqual(r.budget);
  expect(r.draws).toBeLessThan(260);
  expect(r.after.effects).toBe(0);                          // everything ended
  expect(r.after.stolen, "pooled objects had to be taken from running effects").toBeLessThan(5);
  expect(r.after.particles).toBe(0);
  expect(errors).toEqual([]);
});

test('phone quality: same counts, smaller pools, 2 lights, still no new programs', async ({ page }) => {
  test.setTimeout(300000);
  const errors = await open(page, '&quality=low');
  const k = await page.evaluate(() => ({ budget: window.__lab.kit.Q.budget, lights: window.__lab.kit.lights.items.length }));
  expect(k).toEqual({ budget: 6000, lights: 2 });
  await page.evaluate(() => { window.__lab.manual(true); window.__lab.advance(0.1); });
  const before = await page.evaluate(() => window.__links);
  const r = await storm(page, 5);
  console.log('storm low:', JSON.stringify(r));
  expect(await page.evaluate(() => window.__links) - before).toBe(0);
  expect(r.particles).toBeLessThanOrEqual(6000);
  expect(errors).toEqual([]);
});

test('dispose() leaves nothing behind', async ({ page }) => {
  test.setTimeout(300000);
  const errors = await open(page);
  const out = await page.evaluate(async () => {
    const L = window.__lab, R = L.renderer; L.manual(true);
    const mem = () => ({ ...R.info.memory });
    L.kit.dispose(); L.advance(0.05);
    const m1 = mem();
    const leftover1 = L.scene.getObjectByName('spellkit');
    const { createSpellKit } = await import('/avatar-3d/spellkit/js/spellkit.js');
    const data = await fetch('/prototypes/oathwild/data/spell-visuals.json').then(r => r.json());
    for (let round = 0; round < 2; round++) {
      const kit = await createSpellKit({ THREE: L.THREE, scene: L.scene, camera: L.camera, renderer: R, visuals: data, heightAt: L.heightAt });
      kit.warm();
      for (const id of ['fire_bolt', 'ring_of_dawn', 'chain_lightning', 'poison_cloud', 'frost_nova']) kit.cast(id, { target: L.dummies[0], at: L.dummies[0].position, chain: L.dummies });
      for (let i = 0; i < 40; i++) { kit.update(0.05); R.render(L.scene, L.camera); await new Promise(r => setTimeout(r, 0)); }
      kit.dispose(); R.render(L.scene, L.camera);
    }
    return { m1, m2: mem(), leftover1: !!leftover1, leftover2: !!L.scene.getObjectByName('spellkit') };
  });
  console.log('memory after first dispose', JSON.stringify(out.m1), 'after two more kits', JSON.stringify(out.m2));
  expect(out.leftover1).toBe(false);
  expect(out.leftover2).toBe(false);
  expect(out.m2.geometries).toBeLessThanOrEqual(out.m1.geometries);
  expect(out.m2.textures).toBeLessThanOrEqual(out.m1.textures);
  expect(errors).toEqual([]);
});

test('the Spell Lab fits a 360 px phone and casts from a tap', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 360, height: 640 });
  const errors = await open(page);
  const lay = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, stage: document.getElementById('stage').getBoundingClientRect().height }));
  expect(lay.scroll).toBeLessThanOrEqual(360);
  expect(lay.stage).toBeGreaterThan(280);
  await page.locator('.sl-chip[data-id="ring_of_dawn"]').click();
  await page.locator('#play-all').click();
  await page.waitForFunction(() => window.__lab.events.some(e => e.phase === 'linger'), null, { timeout: 60000 });
  expect(errors).toEqual([]);
});

test('area spells and emitters (2026-11-30): each casts clean, stays in budget, compiles nothing new and ends', async ({ page }) => {
  test.setTimeout(240000);
  const errors = await open(page);
  const before = await page.evaluate(() => window.__links);
  const r = await page.evaluate(async () => {
    const L = window.__lab; L.manual(true);
    const ids = ['hailstorm', 'fire_pillar', 'meteor_shower', 'toxic_fog', 'sacred_circle', 'thunderstorm', 'ground_fissures', 'frost_orb', 'fire_wheel', 'storm_totem', 'arcane_pulse'];
    const out = {};
    for (const id of ids) {
      L.kit.clear(); L.begin(id);
      const seen = new Set(); let peak = 0, children = 0;
      for (let k = 0; k < 9 * 4; k++) {
        await new Promise(r => setTimeout(r, 0));
        L.advance(0.25);   // 15 kit steps, one picture (the software renderer is slow)
        for (const fx of L.kit.effects) if (!seen.has(fx)) { seen.add(fx); if (fx.phase === 'travel' || fx.phase === 'beam') children++; }
        peak = Math.max(peak, L.kit.liveParticles());
      }
      L.advance(14);
      out[id] = { peak, children, left: L.kit.stats().effects, particles: L.kit.stats().particles };
    }
    return { out, budget: L.kit.Q.budget, stolen: L.kit.stats().stolen };
  });
  console.log('area / emitter peaks', JSON.stringify(r.out));
  for (const [id, o] of Object.entries(r.out)) {
    expect(o.peak, id).toBeLessThan(r.budget / 4);
    expect(o.left, `${id} ended`).toBe(0);
    expect(o.particles, `${id} left particles`).toBe(0);
  }
  for (const id of ['hailstorm', 'meteor_shower', 'thunderstorm', 'ground_fissures']) expect(r.out[id].children, `${id} drops pieces`).toBeGreaterThan(8);
  for (const id of ['frost_orb', 'fire_wheel', 'storm_totem', 'arcane_pulse']) expect(r.out[id].children, `${id} shoots children`).toBeGreaterThan(8);
  expect(r.stolen).toBeLessThan(5);
  expect(await page.evaluate(() => window.__links) - before, 'shader programs compiled').toBe(0);
  expect(errors).toEqual([]);
});
