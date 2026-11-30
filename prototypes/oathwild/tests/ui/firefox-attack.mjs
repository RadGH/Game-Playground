// Firefox attack check (reports #159/#160, owner 2026-11-27: "Shooting the druid's starting staff causes some effect to
// cover the entire screen … everything attacking … Might be a firefox only thing"). A druid with the starting
// quarterstaff attacks in Firefox, then in wolf shape; every frame mid-attack is photographed and its brightness
// measured — a screen washed over by one effect fails (the middle of the frame and its corners turn the same flat
// colour). LAN dev server only (devTp / devDummy).
//   flock /tmp/oathwild-browser.lock xvfb-run -a node prototypes/oathwild/tests/ui/firefox-attack.mjs [--base http://localhost:8401] [--chromium]
// (Firefox has no WebGL headless on this VM: it runs headed inside xvfb-run, on llvmpipe)
import { fileURLToPath } from 'node:url';
import { firefox, chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const useChromium = process.argv.includes('--chromium');
const out = fileURLToPath(new URL('../../../../test-results/oathwild-firefox/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = useChromium
  ? await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  : await firefox.launch({ headless: false, firefoxUserPrefs: { 'webgl.force-enabled': true, 'gfx.webrender.software': true } });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|:8600|games\.radgh/.test(m.text())) { errors.push(m.text()); console.log('console', m.text().slice(0, 200)); } });
await page.goto(`${base}/prototypes/oathwild/?quality=${arg('quality', 'low')}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Fox Check', cls: 'druid', background: 'farmhand', attributes: { str: 10, dex: 12, con: 13, int: 12, wis: 15, cha: 10 }, look: { body: 'female' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Fox', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -330, z: -30 }));
await page.waitForTimeout(6000);
await page.mouse.click(640, 360);
await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 4 }));
await page.waitForTimeout(3000);
await page.evaluate(() => {
  const p = window.app.play, me = p.meState();
  const foes = p.unitsState().filter(u => u.hostile).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
  if (foes[0]) p.cam.setYaw(Math.atan2(foes[0].x - me.x, foes[0].z - me.z));
});
// --strip safe,gtao,rays,bloom: take those after-effect passes out first (to find which one breaks the frame)
const strip = arg('strip', '') ? arg('strip').split(',') : [];
if (strip.length) console.log('stripped:', await page.evaluate(strip => {
  const c = window.app.view.post?.composer; if (!c) return 'no post chain';
  const is = (p, k) => (k === 'safe' && p.uniforms && 'uMax' in p.uniforms) || (k === 'gtao' && p.constructor.name === 'GTAOPass') || (k === 'bloom' && p.constructor.name === 'UnrealBloomPass') || (k === 'rays' && p.uniforms && 'uFace' in p.uniforms);
  const before = c.passes.length;
  c.passes = c.passes.filter(p => !strip.some(k => is(p, k)));
  return `${before - c.passes.length} passes`;
}, strip));
// how flat a frame is: the spread of brightness over a 6x4 grid of samples (a washed-out screen has almost none)
const flatness = () => page.evaluate(() => {
  const c = document.querySelector('canvas'); if (!c) return null;
  const g = document.createElement('canvas'); g.width = 64; g.height = 36; const x = g.getContext('2d');
  x.drawImage(c, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data;
  const vals = []; for (let i = 0; i < d.length; i += 4) vals.push((d[i] + d[i + 1] + d[i + 2]) / 3);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length; const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
  return { mean: Math.round(mean), sd: Math.round(sd) };
});
const results = [];
async function burst(tag) {
  await page.mouse.down();
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(150); const f = await flatness(); results.push([tag, i, f]); if (i % 2 === 0) await page.screenshot({ path: `${out}${tag}-${i}.png` }); }
  await page.mouse.up();
  await page.waitForTimeout(600);
}
results.push(['idle', 0, await flatness()]); await page.screenshot({ path: `${out}idle.png` });
await burst('staff');
await page.keyboard.press('Digit2'); await page.waitForTimeout(1500);   // (slot 2: wolf shape, if on the bar)
await burst('slot2');
for (const r of results) console.log(r[0].padEnd(6), r[1], JSON.stringify(r[2]));
const base0 = results[0][2];
const washed = results.filter(r => r[2] && base0 && r[2].sd < Math.max(6, base0.sd * 0.35));
console.log(washed.length ? `WASHED-OUT frames: ${washed.length}` : 'no washed-out frames', errors.length ? `errors: ${errors.slice(0, 3).join(' | ')}` : 'no page errors');
await browser.close();
process.exit(washed.length ? 1 : 0);
