// Phone action bar check (owner 2026-11-25: "On mobile i can no longer press my first action ability … Tested as warrior
// and mage"). For each class: a phone (390×664, touch) enters the world, and for every ability on the bar the probe
// asks what the page has at the slot's centre (nothing may sit on top of it) and taps it with a real touch: the slot
// must react (a cast goes to the server, or a ground spell starts aiming).
//   node prototypes/oathwild/tests/ui/phone-slots.mjs [--base http://localhost:8401] [--cls warrior,mage]
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), classes = arg('cls', 'warrior,mage').split(',');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
for (const cls of classes) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('page error', e.message));
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async cls => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Slot ' + cls, cls, background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Slots', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
    // count what the bar sends
    window.__sent = []; const send = app.net.send.bind(app.net); app.net.send = m => { window.__sent.push(m); return send(m); };
  }, cls);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
  await page.waitForTimeout(3000);
  const slots = await page.evaluate(() => [...document.querySelectorAll('.hud-slot:not(.empty)')].filter(b => b.offsetParent).map(b => {
    const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y);
    return { slot: b.dataset.slot, x, y, w: r.width, top: top === b || b.contains(top) ? 'the slot' : (top?.className || top?.tagName) };
  }));
  console.log(cls, 'slots', JSON.stringify(slots));
  if (!slots.length) fails.push(`${cls}: no ability on the bar`);
  for (const s of slots) {
    if (s.top !== 'the slot') fails.push(`${cls}: slot ${s.slot} is covered by "${s.top}"`);
    await page.evaluate(() => { window.__sent.length = 0; });
    await page.touchscreen.tap(s.x, s.y);
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => ({ sent: window.__sent.map(m => m.t + (m.b ? ':' + m.b : '')).filter(t => !/^in/.test(t) || /:/.test(t)), aiming: window.app.play?.S.aimingSlot ?? null, inputs: window.__sent.filter(m => m.t === 'in' || m.t === 'input').length }));
    console.log(`  tap slot ${s.slot}: ${JSON.stringify(r)}`);
    // a press is carried by the next input step as `c` = the slot (screens/play.js); a ground spell starts aiming instead
    const cast = await page.evaluate(slot => window.__sent.some(m => m.c === slot), +s.slot);
    if (!cast && r.aiming == null) fails.push(`${cls}: tapping slot ${s.slot} did nothing`);
    await page.evaluate(() => { const S = window.app.play?.S; if (S) S.aimingSlot = null; });
  }
  await page.screenshot({ path: fileURLToPath(new URL(`../../../../test-results/oathwild-phone-slots-${cls}.png`, import.meta.url)) });
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'ok: every ability on the phone bar is uncovered and reacts to a tap');
process.exit(fails.length ? 1 : 0);
