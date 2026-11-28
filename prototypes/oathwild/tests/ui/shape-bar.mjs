// Shape abilities on the bar (report #162): a level-1 druid learns Wolf Shape, puts it on button 2, takes the shape, and
// the action bar's first buttons become Rend and Howl (button 2 stays Wolf Shape); leaving the shape gives the bar back.
// Pressing button 1 in shape casts Rend. Desktop + phone.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/shape-bar.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) failed++; };
for (const [tag, vp, touch] of [['desktop', { width: 1280, height: 720 }, false], ['phone', { width: 390, height: 844 }, true]]) {
  const page = await (await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/prototypes/oathwild/?quality=low`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Shape Check', cls: 'druid', background: 'farmhand', attributes: { str: 10, dex: 12, con: 13, int: 12, wis: 15, cha: 10 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Shapes', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
  await page.evaluate(() => { window.app.net.send({ t: 'act', a: 'node', cls: 'druid', node: 'wolf_shape' }); });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.app.net.send({ t: 'act', a: 'bar', slot: 1, spell: 'wolf_shape' }));
  await page.waitForTimeout(1200);
  const slots = () => page.evaluate(() => [...document.querySelectorAll('.hud-slot')].slice(0, 3).map(b => b.dataset.spell || null));
  const before = await slots();
  ok(before[0] === 'thorn_blast' && before[1] === 'wolf_shape', `${tag}: bar before ${JSON.stringify(before)}`);
  await page.evaluate(() => window.app.play.slotDown(1, 'keys'));
  await page.waitForFunction(() => document.querySelector('.hud-slot')?.dataset.spell === 'wolf_rend', null, { timeout: 8000 }).catch(() => {});
  const shaped = await slots();
  ok(shaped[0] === 'wolf_rend' && shaped[1] === 'wolf_shape' && shaped[2] === 'wolf_howl', `${tag}: in wolf shape ${JSON.stringify(shaped)}`);
  await page.screenshot({ path: new URL(`../../../../test-results/oathwild-shape-bar-${tag}.png`, import.meta.url).pathname });
  const cast = await page.evaluate(async () => {
    const seen = []; const off = window.app.on('s', m => { for (const e of m.ev || []) if (e.t === 'cast' || e.t === 'refused') seen.push(e.t + ':' + (e.spell || '') + ':' + (e.why || '')); });
    window.app.play.slotDown(0, 'keys'); window.app.play.slotUp(0);
    await new Promise(r => setTimeout(r, 1200)); off(); return seen;
  });
  ok(cast.some(e => e.startsWith('cast:wolf_rend')), `${tag}: button 1 casts Rend (${cast.join(' ')})`);
  await page.waitForTimeout(1700);
  await page.evaluate(() => window.app.play.slotDown(1, 'keys'));
  await page.waitForFunction(() => document.querySelector('.hud-slot')?.dataset.spell === 'thorn_blast', null, { timeout: 8000 }).catch(() => {});
  const after = await slots();
  ok(after[0] === 'thorn_blast', `${tag}: shape left, bar back ${JSON.stringify(after)}`);
  ok(!errors.length, `${tag}: no page errors ${errors.slice(0, 2).join(' | ')}`);
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
