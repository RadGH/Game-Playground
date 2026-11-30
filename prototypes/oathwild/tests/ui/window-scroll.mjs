// Windows keep their place (lessons rule 12): a window that re-renders while open — the server refreshes my character
// every 2 s, and anything I do changes it — keeps every scroller where the player left it, sideways too (the class tree).
//   node prototypes/oathwild/tests/ui/window-scroll.mjs [--base http://localhost:8401]   (needs oathwild-dev)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const tag = arg('tag', 'look');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-look/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
let fail = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${d}`); if (!ok) fail++; };
await page.goto(`${base}/prototypes/oathwild/`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
const made = await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Scroll Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Scroll', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e }); return { c: c.made, w: w.made };
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
await page.waitForTimeout(2000);
for (const [name, open, sel] of [['class tree', () => window.app.openWindow('classes', { cls: 'warrior' }), '.cls-tree'], ['bag', () => window.app.openWindow('bag'), null], ['talents', () => window.app.openWindow('talents'), null]]) {
  await page.evaluate(open); await page.waitForTimeout(1500);
  const set = await page.evaluate(s => { const w = [...document.querySelectorAll('.ow-win')].pop(); const body = w.querySelector('.ow-win-body'); const inner = s ? w.querySelector(s) : null;
    body.scrollTop = 140; if (inner) inner.scrollLeft = 160; return { body: body.scrollTop, inner: inner ? inner.scrollLeft : null, canBody: body.scrollHeight > body.clientHeight, canInner: inner ? inner.scrollWidth > inner.clientWidth : null }; }, sel);
  await page.waitForTimeout(4500);                                     // two server refreshes
  await page.evaluate(() => window.app.emit('me', { ...window.app.me, _test: Math.random() }));   // a real change: the window re-renders
  await page.waitForTimeout(600);
  const got = await page.evaluate(s => { const w = [...document.querySelectorAll('.ow-win')].pop(); return { body: w.querySelector('.ow-win-body').scrollTop, inner: s ? w.querySelector(s)?.scrollLeft : null }; }, sel);
  if (set.canBody) check(`${name}: stays scrolled down after re-renders`, Math.abs(got.body - set.body) <= 2, `(${set.body} → ${got.body})`);
  if (sel && set.canInner) check(`${name}: stays scrolled sideways`, Math.abs(got.inner - set.inner) <= 2, `(${set.inner} → ${got.inner})`);
  if (!set.canBody && !(sel && set.canInner)) console.log(`     ${name}: nothing to scroll at this size`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
}
await page.evaluate(async m => { const app = window.app; app.net.send({ t: 'leave' }); await new Promise(r => setTimeout(r, 1200)); await app.net.request({ t: 'worldDel', code: m.w }, 'worlds').catch(() => {}); await app.net.request({ t: 'charDel', id: m.c }, 'chars').catch(() => {}); }, made);
await browser.close();
console.log(fail ? `${fail} FAILED` : 'windows keep their place');
process.exit(fail ? 1 : 0);
