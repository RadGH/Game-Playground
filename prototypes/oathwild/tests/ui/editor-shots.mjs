// Map editor pictures (desktop + phone) and a live check: opens the editor, flies to a few spots, opens each tool,
// and (with --live) sends one edit through tools/map-edit.mjs's line to see it arrive in the open page, then undoes it.
//   node prototypes/oathwild/tests/ui/editor-shots.mjs [--phone] [--tag editor] [--quality medium] [--live]
// Needs the dev world server (tools/game-servers.sh start oathwild-dev). Writes test-results/oathwild-editor/.
// One browser at a time: flock /tmp/oathwild-browser.lock systemd-run --user --scope -q -p MemoryMax=4G node …
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone'), live = process.argv.includes('--live');
const base = arg('base', 'http://localhost:8401'), tag = arg('tag', 'editor'), quality = arg('quality', 'medium');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-editor/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
page.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
await page.goto(`${base}/prototypes/oathwild/editor/?quality=${quality}`);
await page.waitForFunction(() => window.gameEye?.state().view === 'ready' && window.gameEye.state().connected === 'open', null, { timeout: 240000 });
const shot = async name => { const f = `${out}${tag}-${phone ? 'phone' : 'desktop'}-${name}.png`; await page.screenshot({ path: f, timeout: 180000 }); console.log('shot', f); };
const go = (x, z, o = {}) => page.evaluate(([x, z, o]) => window.editor.fly.jump(x, z, o), [x, z, o]);
const tool = id => page.evaluate(t => document.querySelector(`[data-tool="${t}"]`)?.click(), id);
const views = [
  ['larkford', async () => { await go(-240, 0, { height: 30, back: 60, yaw: 0.6, pitch: -0.42 }); await tool('look'); }],
  ['bridge', async () => { await tool('bridges'); await page.evaluate(() => document.querySelector('[data-act="bridge"][data-id="troll_bridge"]')?.click()); }],
  ['effects', async () => { await tool('effects'); await page.evaluate(() => document.querySelector('[data-act="zone"][data-id="z2"]')?.click()); }],
  ['mire', async () => { await tool('effects'); await page.evaluate(() => document.querySelector('[data-act="zone"][data-id="z1"]')?.click()); }],
  ['trees', async () => { await tool('trees'); await page.evaluate(() => { const l = document.querySelector('[data-layer="ids"]'); if (l && !l.checked) l.click(); }); await go(-120, -190, { height: 14, back: 22, pitch: -0.4 }); }],
  ['roads', async () => { await page.evaluate(() => { const l = document.querySelector('[data-layer="ids"]'); if (l?.checked) l.click(); }); await tool('lines'); await page.evaluate(() => document.querySelector('[data-act="line"][data-id="lark_road"]')?.click()); await go(-180, 0, { height: 60, back: 80, pitch: -0.75 }); }],
  ['looks', async () => { await tool('looks'); await go(300, -60, { height: 25, back: 50 }); }],
  ['notes', async () => { await tool('notes'); }],
  ['map', async () => { await page.evaluate(() => document.querySelector('[data-act="map"]')?.click()); }],
];
for (const [name, fn] of views) {
  if (only && !only.includes(name)) continue;
  await fn();
  await page.waitForTimeout(name === 'map' ? 1500 : 6000);
  await shot(name);
  if (name === 'map') await page.keyboard.press('Escape');
}
if (live) {
  // an edit from outside (the map-edit line) shows up in this page: a tree planted in front of the camera, then undone
  const { spawnSync } = await import('node:child_process');
  await go(-150, 60, { height: 12, back: 22, pitch: -0.3 });
  await page.waitForTimeout(3000);
  const before = await page.evaluate(() => window.editor.app.scattered.trees.length);
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL('../../tools/map-edit.mjs', import.meta.url)), ...a], { encoding: 'utf8' });
  console.log(run('tree', 'add', 'ancient-oak', '-150', '60', '1.2').stdout.trim());
  await page.waitForFunction(n => window.editor.app.scattered.trees.length === n + 1 && !window.editor.busy, before, { timeout: 120000 });
  await page.waitForTimeout(4000);
  await shot('live-tree');
  console.log('live: the tree arrived in the open editor');
  console.log(run('undo').stdout.trim());
  await page.waitForFunction(n => window.editor.app.scattered.trees.length === n && !window.editor.busy, before, { timeout: 120000 });
  console.log('live: undo arrived too');
}
console.log(errors.length ? `${errors.length} page errors` : 'no page errors');
await browser.close();
