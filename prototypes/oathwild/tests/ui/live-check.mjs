// After a publish: the LIVE game on games.radgh.com in a real browser, desktop and phone. Makes a private world and a
// hero, enters, walks, opens the bag, then leaves and deletes both, so nothing is left in real players' world list.
//   node prototypes/oathwild/tests/ui/live-check.mjs [--phone] [--base https://games.radgh.com/playground]
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'https://games.radgh.com/playground');
const out = fileURLToPath(new URL('../../../../test-results/oathwild-live/', import.meta.url)); mkdirSync(out, { recursive: true });
const tag = phone ? 'phone' : 'desktop';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
let made = null;
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
  await page.screenshot({ path: `${out}${tag}-title.png` });
  made = await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Live Check', cls: 'mage', background: 'farmhand', attributes: { str: 10, dex: 14, con: 13, int: 15, wis: 12, cha: 8 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Live check', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
    return { char: c.made, world: w.made };
  });
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  const a = await page.evaluate(() => window.gameEye.state().me);
  if (phone) await page.evaluate(() => { window.app.input.touch.move.y = 1; });
  else { await page.mouse.click(640, 360); await page.keyboard.down('KeyW'); }
  // 3 s: the software renderer runs a few frames a second and drops sim time on slow frames (README: known issue)
  await page.waitForTimeout(3000);
  if (phone) await page.evaluate(() => { window.app.input.touch.move.y = 0; }); else await page.keyboard.up('KeyW');
  await page.waitForTimeout(500);
  const b = await page.evaluate(() => window.gameEye.state().me);
  const moved = Math.hypot(b.x - a.x, b.z - a.z);
  console.log(`${tag}: entered world ${made.world}, walked ${moved.toFixed(1)} m`);
  if (moved < 1) errors.push('the hero did not walk');
  await page.screenshot({ path: `${out}${tag}-play.png` });
  await page.evaluate(() => window.app.openWindow('bag')); await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}${tag}-bag.png` });
} catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: `${out}${tag}-fail.png` }).catch(() => {}); }
// clean up: leave, then remove the private world and the hero
if (made) {
  const gone = await page.evaluate(async m => {
    const app = window.app;
    app.net.send({ t: 'leave' }); await new Promise(r => setTimeout(r, 1500));
    const w = await app.net.request({ t: 'worldDel', code: m.world }, 'worlds').catch(e => ({ err: e.message }));
    const c = await app.net.request({ t: 'charDel', id: m.char }, 'chars').catch(e => ({ err: e.message }));
    return { world: w.err || (w.list.some(x => x.code === m.world) ? 'still listed' : 'deleted'), char: c.err || (c.list.some(x => x.id === m.char) ? 'still listed' : 'deleted') };
  }, made).catch(e => ({ err: e.message }));
  console.log(`${tag}: clean-up`, JSON.stringify(gone));
}
console.log(`${tag}: console errors ${errors.length}`); for (const e of errors.slice(0, 10)) console.log('  ', e.slice(0, 300));
await browser.close();
process.exit(errors.length ? 1 : 0);
