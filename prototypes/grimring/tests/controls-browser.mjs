// Real keys and taps in a real browser (lessons rules 26, 31): W moves the fighter UP the screen, D to the right,
// Space hits a foe in front, the Special and Dodge buttons work by touch, Esc opens the menu and pauses.
//   node prototypes/grimring/tests/controls-browser.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const args = process.argv.slice(2), BASE = (args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0;
const check = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { fails++; console.log('FAIL', name, '—', e.message); } };

async function duel(ctx) {
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)/.test(m.text())) errs.push(m.text()); });
  await page.goto(`${BASE}/prototypes/grimring/`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 60000 });
  await page.getByRole('button', { name: /Duel/ }).click();
  await page.locator('.card[data-model="bandit"]').click();
  await page.locator('.slot').nth(1).click(); await page.locator('.card[data-model="zombie"]').click();
  await page.locator('#pick-go').click();
  await page.waitForFunction(() => window.gameEye.state().phase === 'fight', null, { timeout: 60000 });
  await page.evaluate(() => { const foe = app.F.fighters[1]; foe.ctrl = 'idle'; foe.x = foe.px = 0; foe.z = foe.pz = -8; });
  return { page, errs };
}

for (const v of [{ id: 'desktop', w: 1280, h: 800 }, { id: 'phone', w: 390, h: 844, touch: true }]) {
  const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: !!v.touch, isMobile: !!v.touch });
  const { page, errs } = await duel(ctx);
  const scr = () => page.evaluate(() => window.gameEye.screenOf(app.F.fighters[0].id));
  await check(`${v.id}: W moves up the screen`, async () => {
    const a = await scr(); await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW'); await page.waitForTimeout(300);
    const b = await scr(); assert.ok(b.y < a.y - 20, `screen y ${a.y} → ${b.y}`); assert.ok(Math.abs(b.x - a.x) < 25, `drifted sideways ${a.x} → ${b.x}`);
  });
  await check(`${v.id}: D moves right on the screen`, async () => {
    const a = await scr(); await page.keyboard.down('KeyD'); await page.waitForTimeout(600); await page.keyboard.up('KeyD'); await page.waitForTimeout(300);
    const b = await scr(); assert.ok(b.x > a.x + 20, `screen x ${a.x} → ${b.x}`);
  });
  await check(`${v.id}: Space hits a foe in front`, async () => {
    await page.evaluate(() => { const [me, foe] = app.F.fighters; foe.x = foe.px = me.x; foe.z = foe.pz = me.z - 1.2; });
    const hp0 = await page.evaluate(() => app.F.fighters[1].hp);
    await page.keyboard.down('Space'); await page.waitForTimeout(1200); await page.keyboard.up('Space');
    const hp1 = await page.evaluate(() => app.F.fighters[1].hp); assert.ok(hp1 < hp0, `${hp0} → ${hp1}`);
    const clip = await page.evaluate(() => window.gameEye.state().fight.fighters[0].clip);
    assert.ok(clip, 'the body plays a clip');
  });
  if (v.touch) {
    await check('phone: Special and Dodge buttons work by touch', async () => {
      await page.waitForFunction(() => ['idle', 'move'].includes(app.F.fighters[0].state));
      await page.evaluate(() => { app.F.fighters[0].cd.sp = 0; app.F.fighters[0].cd.dodge = 0; });
      await page.locator('#act-special').tap(); await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => app.F.fighters[0].state), 'special');
      await page.waitForTimeout(1600);
      await page.locator('#act-dodge').tap(); await page.waitForTimeout(80);
      assert.ok(await page.evaluate(() => app.F.fighters[0].cd.dodge > 0), 'dodged');
    });
  }
  await check(`${v.id}: Esc opens the menu and pauses`, async () => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const t0 = await page.evaluate(() => app.F.t); await page.waitForTimeout(500); const t1 = await page.evaluate(() => app.F.t);
    assert.ok(await page.locator('.gr-modal').isVisible()); assert.equal(t0, t1, 'time stood still');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => app.F.t) > t1, 'and runs again after');
  });
  await check(`${v.id}: no console errors`, async () => assert.deepEqual(errs, []));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all pass');
process.exit(fails ? 1 : 0);
