// Oathwild on the UI Kit (K3, 2026-12-04): the parts the other checks do not press.
//   Settings → Controls: a key button waits for a key, the key moves from its old owner, it is saved, Reset puts it back;
//   a controller button rebinds through the "press a button" box; Report a bug opens with its words box focused, sends
//   (or keeps the report on the device) and closes; on a phone the tap that opens the ☰ menu never closes it again
//   (lessons rule 86); the bag still opens on its first useful control. Desktop + phone, zero page errors.
//   node prototypes/oathwild/tests/ui/uikit-check.mjs [--phone] [--base http://localhost:8401]   (needs oathwild-dev)
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const phone = process.argv.includes('--phone');
const tag = phone ? 'phone' : 'desktop';
const OUT = fileURLToPath(new URL('../../shots/uikit/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
page.on('dialog', d => { errors.push(`browser popup: ${d.message()}`); d.dismiss(); });
await page.addInitScript(() => {
  const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; window.__padOn = false;
  navigator.getGamepads = () => (window.__padOn ? [pad] : []);
  try { localStorage.removeItem('oathwild.bindings'); } catch { /* */ }
});
let fail = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${d}`); if (!ok) fail++; };
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png` });
const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const tapSel = async s => { const b = await page.locator(s).first().boundingBox(); if (!b) throw new Error('no ' + s); await tapAt(b.x + b.width / 2, b.y + b.height / 2); };
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
  const entered = await page.evaluate(async () => {
    const app = window.app;
    const made = await app.net.request({ t: 'charNew', name: 'Kit Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 13, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Kit', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = made.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: made.made }); });
    app.go('play', { enter: e });
    return !!e;
  });
  check('entered a world', entered);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
  await page.waitForFunction(() => !document.querySelector('.ow-travelload-step'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);

  // the ☰ menu opened by a real tap stays open (the tap's own click must not land on the backdrop)
  const menuBtn = await page.evaluate(() => { const b = [...document.querySelectorAll('#hud button, #ui button')].find(x => /menu/i.test(x.getAttribute('aria-label') || '') || x.matches('[data-menu], .hud-menu')); if (!b) return null; b.dataset.kitCheck = '1'; return true; });
  if (menuBtn) {
    await tapSel('[data-kit-check]');
    await page.waitForTimeout(700);
    check('the tap that opens the menu does not close it', await page.locator('.ow-win').count() > 0, `(${await page.locator('.ow-win').count()} open)`);
    await shot('1-menu');
    await page.evaluate(() => window.app.closeAll());
  } else check('found the ☰ button', false);

  // Settings → Controls: Dodge gets V; Space stays with nobody else; saved; reset
  await page.evaluate(() => window.app.openWindow ? window.app.openWindow('settings') : null);
  await page.waitForSelector('.ow-win [data-tab="controls"]', { timeout: 5000 });
  await page.click('.ow-win [data-tab="controls"]');
  await page.waitForSelector('[data-rebind="dodge"]');
  await shot('2-controls');
  await page.click('[data-rebind="interact"]:not([data-pad])');
  check('a key button waits for a key', await page.locator('.gdlg-modal[data-pad-capture]').count() === 1);
  await page.keyboard.press('KeyR');                       // R belonged to "Call / leave your horse"
  await page.waitForTimeout(200);
  const b1 = await page.evaluate(() => ({ interact: window.app.bindings.interact.keys, mount: window.app.bindings.mount.keys, saved: JSON.parse(localStorage.getItem('oathwild.bindings') || '{}') }));
  check('the key moves to the new action', b1.interact[0] === 'KeyR', JSON.stringify(b1.interact));
  check('and leaves its old owner', !b1.mount.includes('KeyR'), JSON.stringify(b1.mount));
  check('and is saved on the device', b1.saved.interact?.keys?.[0] === 'KeyR');
  check('the table shows it', /R/.test(await page.locator('[data-rebind="interact"]:not([data-pad])').textContent()));
  // a controller button for Dodge, through the "press a button" box (desktop: the phone table has no controller column)
  if (!phone) {
  await page.click('[data-rebind="dodge"][data-pad]');
  await page.evaluate(() => { window.__padOn = true; });
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__pad.buttons[11].pressed = true; });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.__pad.buttons[11].pressed = false; window.__padOn = false; });
  const b2 = await page.evaluate(() => ({ dodge: window.app.bindings.dodge.pad, target: window.app.bindings.target.pad }));
  check('a controller button rebinds (R3 to Dodge, taken from Target)', b2.dodge[0] === 11 && !b2.target.includes(11), JSON.stringify(b2));
  }
  await shot('3-controls-changed');
  await page.click('.ow-win [data-reset]');
  const b3 = await page.evaluate(() => ({ interact: window.app.bindings.interact.keys, mount: window.app.bindings.mount.keys, dodge: window.app.bindings.dodge.pad }));
  check('Reset puts every control back', b3.interact[0] === 'KeyE' && b3.mount[0] === 'KeyR' && b3.dodge[0] === 0, JSON.stringify(b3));
  await page.evaluate(() => window.app.closeAll());

  // Report a bug: words box focused, sends (or keeps it on the device), closes
  await page.evaluate(() => window.app.openWindow('report'));
  await page.waitForSelector('.ow-rep-text');
  await page.waitForTimeout(150);
  check('the report opens on its words box', await page.evaluate(() => document.activeElement?.classList.contains('ow-rep-text')));
  await shot('4-report');
  await page.click('.ow-win [data-send]');
  check('an empty report asks for words', /few words/.test(await page.locator('.ow-rep-msg').textContent()));
  await page.fill('.ow-rep-text', 'UI Kit check: please ignore');
  await page.route('**/api/report/oathwild', r => r.fulfill({ status: 200, body: '{}' }));
  const posted = page.waitForRequest(r => /\/api\/report\/oathwild/.test(r.url()) && r.method() === 'POST');
  await page.click('.ow-win [data-send]');
  const req = await posted;
  const body = JSON.parse(req.postData());
  check('the report carries the words, the picture and the game state', body.text === 'UI Kit check: please ignore' && body.page === 'oathwild' && body.who === 'Kit Check' && 'lag' in body && 'world' in body, `(shot ${body.shot ? 'yes' : 'no'})`);
  await page.waitForTimeout(2200);
  check('the report window closes after sending', await page.locator('.ow-rep').count() === 0);

  // the bag still opens on its first useful control
  await page.evaluate(() => window.app.openWindow('bag'));
  await page.waitForTimeout(300);
  check('the bag opens on a control inside it, not on ×', await page.evaluate(() => !!document.activeElement?.closest('.ow-win') && !document.activeElement.classList.contains('ow-x')));
  await shot('5-bag');
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.log('FAIL', e.message); fail++;
  await shot('fail').catch(() => {});
}
await browser.close();
console.log(fail ? `${fail} failed` : 'the UI Kit works in Oathwild');
process.exit(fail ? 1 : 0);
