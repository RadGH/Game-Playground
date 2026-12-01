// The camera tuner in a real browser (owner 2026-11-26: "create camera edit mode so i can fine tune the knobs"): make a
// hero, open ☰ → Tune camera, check only the Camera group shows, move Look-ahead and the side offset and check the view
// really moves (rule 32: every knob has a reader), Send to Claude answers, Reset all puts it back.
//   node prototypes/oathwild/tests/ui/camera-tune.mjs [--phone] [--base http://localhost:8401]   (needs oathwild-dev)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/camera/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
let code = 0;
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await screen('title'); log('title'); await tap('[data-act="play"]'); await screen('chars'); log('chars');
  await tap('[data-act="new"]'); await screen('creator');
  await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
  await page.fill('#scr-creator-name-in', 'Cam' + Math.floor(Math.random() * 900));
  await tap('[data-go="attributes"]'); await page.waitForTimeout(500); await tap('[data-act="next"]'); await screen('worlds'); log('worlds');
  await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
  await screen('play'); log('play'); await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 }); log('in world');
  await page.waitForTimeout(4000);
  // #221: the tuner lives in Settings → Developer, shown only once Developer mode is on (the ☰ menu has no row for it)
  await page.evaluate(() => window.app.openWindow('menu', { where: 'play' }));
  await page.waitForSelector('.ow-menu [data-m="settings"]');
  if (await page.locator('.ow-menu [data-m="camera"]').count()) throw new Error('the ☰ menu should not offer Tune camera (#221)');
  await tap('.ow-menu [data-m="settings"]'); await page.waitForSelector('.ow-set [data-bool="devMode"]');
  if (await page.locator('.ow-set [data-tab="dev"]').count()) throw new Error('the Developer tab should wait for Developer mode');
  if (!(await page.locator('.ow-set [data-dev="lag"]').count())) throw new Error('the lag report should stay on the main settings screen');
  await page.locator('.ow-set [data-bool="devMode"]').evaluate(el => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForSelector('.ow-set [data-tab="dev"]'); await tap('.ow-set [data-tab="dev"]');
  await page.waitForSelector('.ow-set [data-dev="camera"]'); await page.screenshot({ path: `${OUT}${phone ? 'phone' : 'desktop'}-developer.png` });
  await tap('.ow-set [data-dev="camera"]');
  await page.waitForSelector('.tune-root:not([hidden]) .tune-panel[aria-label="Camera"]'); await page.waitForTimeout(300);
  const groups = await page.locator('.tune-root:not([hidden]) .tune-group h3').allTextContents();
  console.log('groups', groups);
  if (groups.length !== 1 || !/camera/i.test(groups[0])) throw new Error('the camera tuner should show only the Camera group: ' + groups);
  await page.screenshot({ path: `${OUT}${phone ? 'phone' : 'desktop'}-tuner.png` });
  const camAt = () => page.evaluate(() => { const c = window.app.view.camera, d = new window.app.view.camera.position.constructor(); c.getWorldDirection(d); return { x: c.position.x, y: c.position.y, z: c.position.z, dy: d.y }; });
  // wait until the camera has really redrawn (the software test browser can take ~1 s a frame)
const settle = async prev => { for (let i = 0; i < 20; i++) { await page.waitForTimeout(400); const n = await camAt(); if (Math.abs(n.dy - prev.dy) > 0.004 || Math.hypot(n.x - prev.x, n.z - prev.z) > 0.05) { await page.waitForTimeout(1200); return camAt(); } } return camAt(); };
const setKnob = async (label, v) => { const row = page.locator('.tune-root:not([hidden]) .tune-row', { hasText: label }).first(); await row.locator('input').evaluate((el, val) => { el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); }, String(v)); };
  await page.evaluate(() => window.app.play?.cam?.setPitch?.(0.5));
  const a = await camAt();
  await setKnob('Over-the-shoulder offset', 1.8);
  const b = await settle(a);
  await setKnob('Look-ahead', 3);
  const c = await settle(b);
  console.log('side moved', Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), 'm; look-ahead tilt', a.dy.toFixed(3), '->', c.dy.toFixed(3));
  if (Math.hypot(b.x - a.x, b.z - a.z) < 0.5) throw new Error('the side offset did not move the camera');
  if (Math.abs(c.dy - b.dy) < 0.01) throw new Error('look-ahead did not change where the camera aims');
  await page.screenshot({ path: `${OUT}${phone ? 'phone' : 'desktop'}-tuned.png` });
  await tap('.tune-root:not([hidden]) .tune-send');
  await page.waitForFunction(() => /Sent|later/.test(document.querySelector('.tune-root:not([hidden]) .tune-send')?.textContent || ''), null, { timeout: 20000 });
  console.log('send:', await page.locator('.tune-root:not([hidden]) .tune-send').textContent());
  await tap('.tune-root:not([hidden]) .tune-reset-all'); await page.waitForTimeout(300);
  const tuned = await page.evaluate(() => window.app.tuning.cameraSide);
  if (tuned !== 0.5) throw new Error('Reset all did not put the side offset back: ' + tuned);
  if (errors.length) throw new Error('console errors: ' + errors.join(' | '));
  console.log('OK');
} catch (e) { console.error('FAIL', e.message, '| errors:', errors.join(' | ').slice(0, 1500), '| state:', JSON.stringify(await page.evaluate(() => window.gameEye?.state?.()).catch(() => null)).slice(0, 400)); code = 1; await page.screenshot({ path: `${OUT}fail.png` }).catch(() => {}); }
await browser.close(); process.exit(code);
