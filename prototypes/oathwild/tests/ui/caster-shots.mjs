// Caster check: every wand / tome / staff style and the sceptre FIRING in a real browser, photographed mid-attack so
// each can be judged by eye (a cone of frost, a beam, a lobbed blast, a forking bolt, a tome's rune on the ground…).
// Uses the dev-only `devTp` jump and `devGear` (hold a styled magic weapon) — LAN dev server only.
//   node prototypes/oathwild/tests/ui/caster-shots.mjs [--base http://localhost:8401] [--only fan,tome_rune]
// Writes test-results/oathwild-casters/<style>-<n>.png. Run browsers one at a time:
//   flock /tmp/oathwild-browser.lock systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 node …
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-casters/', import.meta.url)); mkdirSync(out, { recursive: true });

const SHOTS = [
  ['wand', 'bolt', 'fire'], ['wand', 'burst', 'ice'], ['wand', 'fan', 'arcane'], ['wand', 'chain', 'lightning'],
  ['wand', 'seeking', 'poison'], ['wand', 'heavy', 'fire'], ['wand', 'cone', 'ice'], ['wand', 'beam', 'lightning'],
  ['wand', 'nova', 'shadow'], ['wand', 'lob', 'fire'], ['wand', 'fork', 'lightning'], ['wand', 'ward', 'arcane'], ['wand', 'pool', 'poison'],
  ['tome', 'tome_rune', 'arcane'], ['tome', 'tome_column', 'shadow'], ['tome', 'tome_gale', 'ice'], ['tome', 'tome_brand', 'fire'],
  ['staff', 'beam', 'lightning'], ['staff', 'ward', 'arcane'], ['staff', 'cone', 'fire'], ['staff', 'nova', 'ice'],
  ['staff', 'wave', 'fire'], ['staff', 'arc', 'lightning'], ['staff', 'ground', 'poison'], ['staff', 'lob', 'poison'],
  ['scepter', '', 'lightning'],
];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
await page.goto(`${base}/prototypes/oathwild/?quality=high`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Wand Check', cls: 'mage', background: 'farmhand', attributes: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 }, look: { body: 'female' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Casters', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
// an open meadow, still unkillable targets in a fan ahead (dev-only devDummy), the camera high enough to see the
// whole length of a beam or a cone
await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -330, z: -30 }));
await page.waitForTimeout(6000);
await page.mouse.click(640, 360);
await page.evaluate(() => { window.app.play.cam.setYaw(0); });
await page.waitForTimeout(800);
await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up();      // face the camera's way
await page.waitForTimeout(400);
await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 6 }));
await page.waitForTimeout(3000);
const seen = [];
for (const [b, style, el] of SHOTS) {
  const key = `${b}-${style || 'swing'}`;
  if (only && !only.some(o => key.includes(o))) continue;
  await page.evaluate(([base, style, el]) => window.app.net.send({ t: 'devGear', base, style, el, slot: 'weapon' }), [b, style, el]);
  await page.waitForTimeout(900);
  // face the nearest goblin, camera a little high so the ground effects show
  await page.evaluate(() => {
    const p = window.app.play, me = p.meState();
    const foes = p.unitsState().filter(u => u.hostile).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    if (foes[0]) p.cam.setYaw(Math.atan2(foes[0].x - me.x, foes[0].z - me.z));
    p.cam.state.pitch = 0.5; p.cam.state.wantDist = 8;
  });
  const events = [];
  await page.evaluate(() => { window.__atk = []; window.__off?.(); window.__off = window.app.on('s', m => { for (const e of m.ev || []) if (['attack', 'hop', 'hit', 'barrier'].includes(e.t)) window.__atk.push(e.t + ':' + (e.shape || e.vis || '')); }); });
  await page.mouse.down();
  await page.waitForTimeout(260); await page.screenshot({ path: `${out}${key}-1.png` });
  await page.waitForTimeout(260); await page.screenshot({ path: `${out}${key}-2.png` });
  await page.waitForTimeout(700); await page.screenshot({ path: `${out}${key}-3.png` });
  await page.mouse.up();
  events.push(...await page.evaluate(() => window.__atk.slice(0, 12)));
  const name = await page.evaluate(() => window.app.me?.char?.gear?.weapon?.name);
  console.log(key.padEnd(20), (name || '').padEnd(30), events.join(' '));
  seen.push([key, events.some(e => e.startsWith('attack'))]);
  await page.waitForTimeout(500);
}
console.log('styles that fired:', seen.filter(s => s[1]).length, '/', seen.length, errors.length ? `errors: ${errors.slice(0, 5).join(' | ')}` : 'no page errors');
await browser.close();
