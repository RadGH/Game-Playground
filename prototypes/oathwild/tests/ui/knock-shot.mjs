// Combat feel check in a real browser: monsters thrown and KNOCKED DOWN (flat on the ground), photographed mid-throw,
// lying down and getting up; plus a roll and a monster's wind-up tell. Zero console errors.
// Uses dev-only devTp / devDummy / devKnock (LAN dev server only).
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/knock-shot.mjs [--base http://localhost:8401]
// Writes test-results/oathwild-knock/*.png.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const out = fileURLToPath(new URL('../../../../test-results/oathwild-knock/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
const events = [];
await page.goto(`${base}/prototypes/oathwild/`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Knock Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 12, con: 14, int: 8, wis: 10, cha: 10 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Knock', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
  app.on('s', m => { for (const ev of m.ev || []) if (['knock', 'windup', 'dodge', 'miss'].includes(ev.t)) (window.__ev = window.__ev || []).push(ev); });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -330, z: -30 }));
await page.waitForTimeout(6000);
await page.mouse.click(640, 360);
await page.evaluate(() => window.app.play.cam.setYaw(0));
await page.waitForTimeout(600);
await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up();
await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 5 }));
await page.waitForTimeout(5000);           // the wolf bodies load
await page.screenshot({ path: `${out}0-before.png` });
const foes = () => page.evaluate(() => window.app.play.unitsState().filter(u => u.hostile).map(u => `${u.x.toFixed(1)},${u.z.toFixed(1)}`).join(' '));
console.log('before:', await foes());
// a long knockdown (8 s), so the slow software browser has time to look while they lie there
const t0 = Date.now();
// (the software browser takes seconds per screenshot: the page itself records the deepest tip of every body each frame)
await page.evaluate(() => { window.__tilt = {}; const f = () => { for (const [id, a] of window.app.actors.actors) { const t = Math.hypot(a.root.rotation.x, a.root.rotation.z); if (t > (window.__tilt[id] || 0)) window.__tilt[id] = t; } requestAnimationFrame(f); }; f(); });
await page.evaluate(() => window.app.net.send({ t: 'devKnock', push: 4, down: 8 }));
await page.waitForTimeout(330); await page.screenshot({ path: `${out}1-thrown.png` });
await page.waitForTimeout(700);
// every thrown wolf is drawn tipped flat (the whole model, ~85 degrees) while it lies there
const tilts = await page.evaluate(() => window.app.play.unitsState().filter(u => u.hostile).map(u => Math.round((window.__tilt[u.id] || 0) * 180 / Math.PI)));
console.log(`deepest tilt in degrees (${((Date.now() - t0) / 1000).toFixed(1)} s after the knock):`, tilts.join(' '));
await page.screenshot({ path: `${out}2-knocked-down.png` });
console.log('after:', await foes());
await page.waitForTimeout(9000); await page.screenshot({ path: `${out}3-up-again.png` });
// a roll
await page.keyboard.press('Space'); await page.waitForTimeout(150); await page.screenshot({ path: `${out}4-roll.png` });
await page.waitForTimeout(800);
const ev = await page.evaluate(() => window.__ev || []);
console.log('events:', ev.map(e => e.t).join(' '));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
if (!ev.some(e => e.t === 'knock') || errors.length || !tilts.some(t => t > 60)) process.exit(1);
