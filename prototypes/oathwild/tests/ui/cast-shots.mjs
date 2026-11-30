// D3 cast bar in a real page (owner 2026-11-29: "for casters there needs to be more channeling, more cast times"):
// a new mage presses Fireball (0.8 s wind-up) with the real key / the real bar button; the cast bar over the action
// bar is photographed half-way (the page's frame loop is held for the picture, then let go), then walking stops the
// cast (the bar goes away and the server's castEnd says 'moved'). Zero console errors.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/cast-shots.mjs [--phone] [--base http://localhost:8401]
//   Pictures: prototypes/oathwild/shots/casting/<desktop|phone>-*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), phone = process.argv.includes('--phone');
const tag = phone ? 'phone' : 'desktop';
const OUT = fileURLToPath(new URL('../../shots/casting/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 120000 });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

await page.goto(`${base}/prototypes/oathwild/?quality=medium`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Cast Check', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 12, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Casting', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
  app.on('s', m => { for (const ev of m.ev || []) if (['castStart', 'castEnd', 'cast', 'channel', 'channelEnd', 'refused'].includes(ev.t)) (window.__ev = window.__ev || []).push({ ...ev, ms: Math.round(performance.now()) }); });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
await page.waitForTimeout(5000);
log('in the world');
const heroInfo = () => page.evaluate(() => { const a = window.app.actors?.get?.(window.gameEye.state().me?.id ?? window.app.play?.S?.meId); if (!a) return { none: true, me: JSON.stringify(window.gameEye.state().me).slice(0, 200) }; const p = a.root.getWorldPosition(new a.root.position.constructor()); return { vis: a.root.visible, body: !!a.body, bodyVis: a.body?.group?.visible, p: [p.x, p.y, p.z].map(v => Math.round(v * 10) / 10), clip: a.clip, formBody: !!a.formBody }; });
// a software-drawn desktop page paints its hero late: wait for the body, or the picture shows only the spell
await page.waitForFunction(() => window.app.actors?.shown?.(window.gameEye.state().me?.id ?? window.app.play?.S?.meId), null, { timeout: 180000, polling: 500 }).catch(() => errors.push('my hero never drew'));
await page.waitForTimeout(1500);
if (process.env.DEBUG) log('hero ' + JSON.stringify(await heroInfo()));

const bar = () => page.evaluate(() => { const b = document.querySelector('.hud-cast'); return b && !b.hidden ? { name: b.querySelector('span').textContent, left: b.querySelector('b').textContent, fill: b.querySelector('i').style.width, kind: b.dataset.kind } : null; });
/** Press Fireball the way a player does (key 1 on desktop, the bar button on a phone), freeze the frame half-way. */
async function pressAndFreeze() {
  await page.evaluate(() => { window.__ev = []; });
  if (phone) {
    const b = await page.$('.hud-slot[data-slot="0"]');
    const box = await b.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else {
    await page.keyboard.press('Digit1');
  }
  await page.waitForFunction(() => { const b = document.querySelector('.hud-cast'); return b && !b.hidden && parseFloat(b.querySelector('i').style.width) >= 20; }, null, { timeout: 15000, polling: 16 });
  // hold the frame loop AND the cast bar as they are (a frame already asked for still runs once and, on a slow machine,
  // can step the hero past the end of the wind-up)
  await page.evaluate(() => { const h = window.app.play.hud; window.__castBar = h.castBar; h.castBar = () => {}; window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = cb => { window.__cb = cb; return 0; }; });
  await page.waitForTimeout(400);                 // a frame already asked for still runs once: let it, then look again
  return !!(await bar());
}
/** Up to 4 tries (a slow software-drawn page can run past the wind-up before the frame is held). */
async function caught() {
  for (let i = 0; i < 4; i++) {
    const ok = await pressAndFreeze().catch(() => false);
    if (ok) { await shot('cast-bar'); if (await bar()) return true; }   // still on screen after the picture: keep it
    await unfreeze(); await page.waitForTimeout(3500);
  }
  return false;
}
var unfreeze = () => page.evaluate(() => { if (window.__castBar) { window.app.play.hud.castBar = window.__castBar; window.__castBar = null; } if (!window.__raf) return; window.requestAnimationFrame = window.__raf; window.__raf = null; if (window.__cb) window.requestAnimationFrame(window.__cb); window.__cb = null; });

if (!(await caught())) errors.push('never caught the cast bar on screen');
if (process.env.DEBUG) log('hero frozen ' + JSON.stringify(await heroInfo()));
const mid = await bar();
log(`cast bar: ${JSON.stringify(mid)} ${JSON.stringify(await page.evaluate(() => { const b = document.querySelector('.hud-cast'), r = b.getBoundingClientRect(), cs = getComputedStyle(b); return { r: [r.x, r.y, r.width, r.height], d: cs.display, v: cs.visibility, o: cs.opacity, hidden: b.hidden }; }))}`);
if (!mid || mid.name !== 'Fireball' || !/s$/.test(mid.left)) errors.push(`cast bar wrong: ${JSON.stringify(mid)}`);
// the whole bottom of the screen, close (the bar sits over the action bar, nothing covered)
const r = await page.evaluate(() => { const a = document.querySelector('.hud-bottom').getBoundingClientRect(); return { x: a.left, y: a.top, w: a.width, h: a.height }; });
await page.screenshot({ path: `${OUT}${tag}-cast-bar-close.png`, clip: { x: Math.max(0, r.x - 20), y: Math.max(0, r.y - 20), width: Math.min(r.w + 40, phone ? 360 : 1280), height: r.h + 30 }, timeout: 120000 });
const overlap = await page.evaluate(() => { const c = document.querySelector('.hud-cast').getBoundingClientRect(), s = document.querySelector('.hud-slots').getBoundingClientRect(); return c.bottom > s.top + 1; });
if (overlap) errors.push('the cast bar covers the action bar');
const fits = await page.evaluate(() => { const c = document.querySelector('.hud-cast').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth; });
if (!fits) errors.push('the cast bar runs off the screen');
await unfreeze();
await page.waitForFunction(() => (window.__ev || []).some(e => e.t === 'cast' && e.spell === 'fireball'), null, { timeout: 15000 }).catch(() => errors.push('the fireball never went off'));
await page.waitForFunction(() => document.querySelector('.hud-cast')?.hidden, null, { timeout: 10000 }).catch(() => errors.push('the cast bar stays after the cast'));
log('fireball went off, bar gone');

// walking stops the next one
await page.waitForTimeout(3000);                // the cooldown
await page.evaluate(() => { window.__ev = []; });
if (phone) { const bt = await page.$('.hud-slot[data-slot="0"]'); const bx = await bt.boundingBox(); await page.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); }
else { await page.evaluate(() => { window.__keyAt = Math.round(performance.now()); }); await page.keyboard.press('Digit1'); }
await page.waitForTimeout(200);
await page.keyboard.down('KeyD');                // walk at once (a software-drawn page is slow: 0.8 s goes quickly)
await page.waitForFunction(() => (window.__ev || []).some(e => e.t === 'castStart' || e.t === 'castEnd'), null, { timeout: 20000, polling: 100 }).catch(() => errors.push('the second cast did not start'));
await page.waitForFunction(() => (window.__ev || []).some(e => e.t === 'castEnd' && e.why === 'moved'), null, { timeout: 20000, polling: 100 }).catch(() => errors.push('walking did not stop the cast'));
await page.keyboard.up('KeyD');
if (process.env.DEBUG) console.log('events', JSON.stringify(await page.evaluate(() => ({ now: Math.round(performance.now()), ev: window.__ev, keyAt: window.__keyAt }))));
await page.waitForTimeout(400);
await shot('cast-stopped');
const after = await bar();
if (after) errors.push(`the bar stays after walking: ${JSON.stringify(after)}`);
log('walking stopped it');

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
