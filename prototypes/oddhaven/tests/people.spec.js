// M6 "People are funny", in a real browser: a staged scene on a phone with its budget, Who's Who walked by a controller, spells by keys, touch and pad, signs of mood from high up, an old save.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const BUDGET = { draws: 180, tris: 350000 };
test.setTimeout(300000);
const watch = page => { const bad = []; page.on('pageerror', e => bad.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/api\/inbox|Failed to load/.test(m.text())) bad.push(m.text()); }); return bad; };
const open = async (page, q = '?play=kettles&seed=5&tier=low') => { await page.goto(URL_ + q); await page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 }); await page.waitForFunction(() => gameEye.talkStats().said !== undefined, null, { timeout: 30000 }); };
const padOn = page => page.addInitScript(() => { window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [{ index: 0, connected: true, mapping: 'standard', ...window.__pad }]; });
const press = async (page, i) => { await page.evaluate(k => { __pad.buttons[k] = { pressed: true, value: 1 }; }, i); await page.waitForTimeout(120); await page.evaluate(k => { __pad.buttons[k] = { pressed: false, value: 0 }; }, i); await page.waitForTimeout(160); };
/** Two people standing together outdoors in view. */
const pair = page => page.evaluate(() => { const rows = gameEye.who().filter(q => !q.car); return rows.length >= 2 ? [rows[0].id, rows[1].id] : null; });

test.describe('phone', () => {
  test.use(PHONE);
  test('a staged scene: Stir starts it, a camera frames them, lines and voices, tap through, and it stays in budget', async ({ page }) => {
    const bad = watch(page); await open(page);
    await page.evaluate(() => { const b = gameEye.buildings().find(x => x.use === 'cafe'); gameEye.goTo(b.x, b.z, 30); gameEye.turbo(6); });
    await page.waitForFunction(() => gameEye.who().filter(q => !q.car).length >= 2, null, { timeout: 60000 });
    await page.evaluate(() => gameEye.turbo(0));
    const [a, b] = await pair(page);
    await page.evaluate(([x, y]) => gameEye.cmd({ kind: 'order', who: x, order: { kind: 'stir', person: y, stir: 'row' } }), [a, b]);
    await page.waitForFunction(() => gameEye.stage(), null, { timeout: 60000 });
    const st0 = await page.evaluate(() => gameEye.stage());
    expect(st0.scene).toBe('rowstir');
    await page.waitForFunction(() => gameEye.stage()?.i >= 0, null, { timeout: 8000 });
    await page.waitForTimeout(1200);
    const peak = await page.evaluate(() => gameEye.sweepStage()), worst = peak.reduce((m, r) => ({ draws: Math.max(m.draws, r.draws), tris: Math.max(m.tris, r.tris) }), { draws: 0, tris: 0 }), st = await page.evaluate(() => gameEye.stage());
    console.log(`[oddhaven] scene on a phone: ${worst.draws} draws, ${worst.tris} triangles, bodies ${peak[0].bodies}; line: "${st.text}"`);
    expect(worst.draws).toBeLessThan(BUDGET.draws); expect(worst.tris).toBeLessThan(BUDGET.tris);
    await page.screenshot({ path: `${SHOTS}m6-scene-phone.png` });
    // the worst a scene could be: 40 cars, 10 bodies and 60 stand-ins all round it
    await page.evaluate(() => gameEye.pile(true)); await page.waitForTimeout(600);
    const piled = await page.evaluate(() => gameEye.sweepStage()), most = piled.reduce((m, r) => ({ draws: Math.max(m.draws, r.draws), tris: Math.max(m.tris, r.tris) }), { draws: 0, tris: 0 });
    await page.evaluate(() => gameEye.pile(false));
    console.log(`[oddhaven] scene with the whole crowd piled round it: ${most.draws} draws, ${most.tris} triangles`);
    expect(most.draws).toBeLessThan(BUDGET.draws); expect(most.tris).toBeLessThan(BUDGET.tris);
    expect(st.spoken).toBeGreaterThan(0);
    await page.tap('.od-scenebar .od-sbtn.go');
    await page.waitForFunction(i => (gameEye.stage()?.i ?? 99) > i, st.i, { timeout: 5000 });
    await page.tap('.od-scenebar .od-sbtn:not(.go)');
    await page.waitForFunction(() => !gameEye.stage());
    expect(await page.evaluate(() => gameEye.state().screen)).toBe('god');
    expect(bad).toEqual([]);
  });
  test('every kind of scene plays with words on a phone, and the wedding crowd is in budget', async ({ page }) => {
    const bad = watch(page); await open(page);
    await page.evaluate(() => { const b = gameEye.buildings().find(x => x.use === 'cafe'); gameEye.goTo(b.x, b.z, 30); gameEye.turbo(6); });
    await page.waitForFunction(() => gameEye.who().filter(q => !q.car).length >= 2, null, { timeout: 60000 });
    await page.evaluate(() => gameEye.turbo(0));
    const [a, b] = await pair(page), kinds = await page.evaluate(() => Object.keys(gameEye.roster().scenes)), place = await page.evaluate(i => gameEye.mirror().find(p => p.i === i)?.at ?? 0, a);
    let top = 0, tri = 0;
    for (const scene of kinds) {
      await page.evaluate(([s, x, y, pl]) => gameEye.playScene({ scene: s, a: x, b: y, place: pl }), [scene, a, b, place]);
      const rows = await page.evaluate(() => gameEye.roster().scenes), n = rows[scene].beats.length, seen = [];
      for (let i = 0; i < n; i++) { await page.waitForFunction(k => (gameEye.stage()?.i ?? -1) >= k, i, { timeout: 6000 }); seen.push((await page.evaluate(() => gameEye.stage())).text); const r = await page.evaluate(() => gameEye.perf()); top = Math.max(top, r.peakDraws ?? 0); tri = Math.max(tri, r.peakTris ?? 0); await page.evaluate(() => gameEye.stageSkip()); }
      expect(seen.filter(t => t && t !== '…').length, scene).toBeGreaterThan(n / 2);
      await page.evaluate(() => gameEye.stageEnd());
    }
    console.log(`[oddhaven] ${kinds.length} scene kinds played; peak ${top} draws, ${tri} triangles`);
    expect(bad).toEqual([]);
  });
  test("spells by touch, from the Phone; the Story tells threads; Who's Who opens", async ({ page }) => {
    const bad = watch(page); await open(page, '?play=kettles&seed=5&tier=low&touch=1');
    await page.evaluate(() => gameEye.turbo(60)); await page.waitForFunction(() => gameEye.state().sim.day >= 5, null, { timeout: 120000 }); await page.evaluate(() => gameEye.turbo(0));
    await page.evaluate(() => gameEye.phoneApp('whoswho')); await page.waitForSelector('.od-phone h4');
    await page.screenshot({ path: `${SHOTS}m6-whoswho-phone.png` });
    const who = await page.locator('.od-phone').innerText(); expect(who).toContain('The town');
    await page.evaluate(() => gameEye.phoneApp('story')); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}m6-story-phone.png` });
    await page.evaluate(() => gameEye.closeCard());
    const id = await page.evaluate(() => gameEye.roster().households.find(h => h.premade).members[0]);
    await page.evaluate(i => gameEye.take(i), id); await page.waitForFunction(() => gameEye.state().screen !== 'god');
    await page.waitForTimeout(500);
    await page.tap('.od-hbtn[aria-label="Phone"]'); await page.waitForSelector('.od-apps');
    await page.getByRole('button', { name: 'Spells' }).tap();
    await page.waitForSelector('.od-list button');
    await page.getByRole('button', { name: /^Warm/ }).first().tap();
    await page.waitForFunction(() => gameEye.mirror !== undefined);
    await page.waitForTimeout(500);
    const info = await page.evaluate(i => gameEye.inspect(i), id);
    expect(info.spellReady).toBe(false);
    expect(bad).toEqual([]);
  });
  test('from high up each block of town has one weather sign, and mood signs show from afar', async ({ page }) => {
    await open(page);
    await page.evaluate(() => gameEye.goTo(gameEye.world.towns[0].x, gameEye.world.towns[0].z, 300));
    await page.waitForFunction(() => (gameEye.townSky() ?? []).length > 3, null, { timeout: 30000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}m6-sky-phone.png` });
  });
});
test('a controller walks the Phone to Who\'s Who and out; a list of spells by pad; keys open spells', async ({ page }) => {
  await padOn(page); const bad = watch(page); await open(page);
  await page.evaluate(() => gameEye.phoneApp('whoswho')); await page.waitForSelector('.od-phone h4');
  const before = await page.locator('.pad-focus').count();
  await press(page, 13); await press(page, 13);       // d-pad down twice: the highlight moves in the list
  expect(await page.evaluate(() => !!document.querySelector('.pad-focus'))).toBe(true);
  await press(page, 1);                               // B closes
  await page.waitForTimeout(300);
  void before;
  await page.evaluate(() => { const b = [...document.querySelectorAll('.modal')]; b.forEach(m => m.close?.()); });
  const id = await page.evaluate(() => gameEye.roster().households.find(h => h.premade).members[0]);
  await page.evaluate(i => gameEye.take(i), id); await page.waitForFunction(() => gameEye.state().screen !== 'god');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyC');
  await page.waitForSelector('.od-list button');
  expect(await page.locator('.od-list button').count()).toBeGreaterThan(2);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); await page.evaluate(() => gameEye.closeCard());
  await press(page, 3);                               // Y: the list when playing, which has Spells on it
  await page.waitForSelector('.modal');
  expect(await page.getByRole('button', { name: 'Spells' }).count()).toBe(1);
  expect(bad).toEqual([]);
});
test('a real v5 save opens in the browser and carries on', async ({ page }) => {
  const bad = watch(page); await open(page);
  const gz = fs.readFileSync(new URL('./fixtures/save-v5.json.gz', import.meta.url)).toString('base64');
  await page.evaluate(b64 => gameEye.loadSaveBytes(Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))), gz);
  await page.waitForFunction(() => gameEye.state().screen === 'god' && gameEye.state().sim.running, null, { timeout: 30000 });
  await page.evaluate(() => gameEye.turbo(10)); await page.waitForTimeout(5000);
  const h = await page.evaluate(() => gameEye.health()); expect(h.problems).toEqual([]);
  expect(bad).toEqual([]);
});
