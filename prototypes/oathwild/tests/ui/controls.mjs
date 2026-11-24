// Controls change the game, pressed for real in a browser (lessons rules 26, 27, 31, 73):
//   keyboard W walks the hero the way the camera faces; the mouse (pointer lock) turns the camera; the left button
//   swings (the server sends the swing back); 1 casts the first spell (its cooldown starts); B opens the bag, Esc closes;
//   a mocked controller: the left stick walks, Start opens the menu, the d-pad moves the highlight, B closes it.
//   node prototypes/oathwild/tests/ui/controls.mjs [--base http://localhost:8401]   (needs oathwild-dev)
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
// a controller the page can read (navigator.getGamepads), driven from the test
await page.addInitScript(() => {
  const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; window.__padOn = false;
  navigator.getGamepads = () => (window.__padOn ? [pad] : []);
});
const pad = (fn, arg) => page.evaluate(fn, arg);
const results = [];
const check = (name, ok, detail = '') => { results.push([ok, name, detail]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); };
const me = () => page.evaluate(() => window.gameEye.state().me);
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
  const enter = await page.evaluate(async () => {
    const app = window.app;
    const made = await app.net.request({ t: 'charNew', name: 'Keys', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 13, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Controls', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = made.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: made.made }); });
    app.go('play', { enter: e });
    return !!e;
  });
  check('entered a world', enter);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  // W walks along the camera's forward
  const a = await me();
  const f = await page.evaluate(() => { const c = window.app.view.camera; const v = { x: 0, y: 0, z: 0 }; const d = c.getWorldDirection(new c.position.constructor()); return { x: d.x, z: d.z }; });
  await page.mouse.click(550, 350);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW'); await page.waitForTimeout(400);
  const b = await me();
  const along = ((b.x - a.x) * f.x + (b.z - a.z) * f.z) / Math.max(1e-6, Math.hypot(f.x, f.z));
  check('W walks the hero the way the camera faces', along > 2, `(${along.toFixed(2)} m forward)`);
  // the mouse turns the camera (pointer lock may be refused headless: then the move is fed as movement events)
  const yaw0 = await page.evaluate(() => window.app.view.camera.rotation.y);
  await page.evaluate(() => { const I = window.app.input; I.locked = true; });
  await page.evaluate(() => { for (let i = 0; i < 10; i++) document.dispatchEvent(new MouseEvent('mousemove', { movementX: 30, movementY: 0, bubbles: true })); });
  await page.waitForTimeout(400);
  const yaw1 = await page.evaluate(() => window.app.view.camera.rotation.y);
  check('the mouse turns the camera', Math.abs(yaw1 - yaw0) > 0.05, `(${(yaw1 - yaw0).toFixed(2)} rad)`);
  // left click swings: the server answers with a miss/hit by me
  await page.evaluate(() => { window.__ev = []; window.app.on('s', m => { for (const e of m.ev || []) window.__ev.push(e); }); });
  await page.mouse.down(); await page.waitForTimeout(900); await page.mouse.up(); await page.waitForTimeout(500);
  const swung = await page.evaluate(() => { const id = window.gameEye.state().me.id; return window.__ev.some(e => (e.t === 'miss' || e.t === 'hit') && (e.who === id || e.from === id)); });
  check('the left button swings (the server saw it)', swung);
  // 1 casts the first spell
  await page.keyboard.press('Digit1'); await page.waitForTimeout(150); await page.keyboard.press('Digit1'); await page.waitForTimeout(900);
  const cast = await page.evaluate(() => { const id = window.gameEye.state().me.id; return window.__ev.some(e => e.t === 'cast' && e.who === id); });
  check('1 casts the first spell', cast);
  // B opens the bag, Esc closes it
  await page.keyboard.press('KeyB'); await page.waitForSelector('.win-bag', { timeout: 10000 }).catch(() => {});
  check('B opens the bag', await page.evaluate(() => !!document.querySelector('.win-bag')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc closes it', await page.evaluate(() => !document.querySelector('.win-bag')));
  // the controller: left stick walks
  await pad(() => { window.__padOn = true; });
  const c = await me();
  await pad(() => { window.__pad.axes[1] = -1; }); await page.waitForTimeout(1200); await pad(() => { window.__pad.axes[1] = 0; }); await page.waitForTimeout(400);
  const d = await me();
  check('the left stick walks', Math.hypot(d.x - c.x, d.z - c.z) > 2, `(${Math.hypot(d.x - c.x, d.z - c.z).toFixed(2)} m)`);
  // Start opens the menu; the d-pad moves the highlight; A presses; B backs out
  const press = async i => { await pad(i2 => { window.__pad.buttons[i2].pressed = true; window.__pad.buttons[i2].value = 1; }, i); await page.waitForTimeout(120); await pad(i2 => { window.__pad.buttons[i2].pressed = false; window.__pad.buttons[i2].value = 0; }, i); await page.waitForTimeout(250); };
  await page.evaluate(() => { window.__press = async () => {}; });
  await pad(() => { window.__pad.buttons[9].pressed = true; }); await page.waitForTimeout(150); await pad(() => { window.__pad.buttons[9].pressed = false; }); await page.waitForTimeout(600);
  check('Start opens the menu', await page.evaluate(() => !!document.querySelector('.ow-menu')));
  for (const i of [13, 13]) { await pad(j => { window.__pad.buttons[j].pressed = true; }, i); await page.waitForTimeout(120); await pad(j => { window.__pad.buttons[j].pressed = false; }, i); await page.waitForTimeout(200); }
  check('the d-pad highlights a menu button', await page.evaluate(() => !!document.querySelector('.ow-menu .pad-focus')));
  await pad(() => { window.__pad.buttons[1].pressed = true; }); await page.waitForTimeout(150); await pad(() => { window.__pad.buttons[1].pressed = false; }); await page.waitForTimeout(500);
  check('B closes the menu', await page.evaluate(() => !document.querySelector('.ow-menu')));
  // and the world takes the pad again (rule 73): the stick walks after the menu closed
  const e1 = await me();
  await pad(() => { window.__pad.axes[0] = 1; }); await page.waitForTimeout(1000); await pad(() => { window.__pad.axes[0] = 0; }); await page.waitForTimeout(400);
  const e2 = await me();
  check('after the menu, the stick walks again', Math.hypot(e2.x - e1.x, e2.z - e1.z) > 1.5);
} catch (e) { check('ran to the end', false, e.message); }
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const bad = results.filter(r => !r[0]).length;
console.log(bad ? `${bad} FAILED` : 'all controls work');
process.exit(bad ? 1 : 0);
