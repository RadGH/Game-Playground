// Tree look check (lessons rule 74: LOOK at the hero beside a tree): near a giant, near an ordinary tree, and a wood
// from further off, at one graphics quality. Uses the dev-only devTp jump.
//   node prototypes/oathwild/tests/ui/tree-shots.mjs [--quality low|medium|high] [--tag after] [--phone]
// Writes test-results/oathwild-trees/<tag>-<quality>-<shot>.png
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const quality = arg('quality', 'medium'), tag = arg('tag', 'trees'), phone = process.argv.includes('--phone');
const out = new URL('../../../../test-results/oathwild-trees/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:8401/prototypes/oathwild/?quality=${quality}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Tree Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Trees', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
const pick = await page.evaluate(() => {
  const T = window.app.scattered.trees;
  const giant = T.find(t => /ancient/.test(t.art)) || T[0];
  const oak = T.find(t => /oak-a/.test(t.art) && Math.hypot(t.x - giant.x, t.z - giant.z) > 200) || T[1];
  const pine = T.find(t => /pine-a/.test(t.art)) || T[2];
  const spruce = T.find(t => /giant-spruce/.test(t.art)) || T.find(t => /pine-b/.test(t.art)) || T[3];
  return { giant, oak, pine, spruce };
});
async function shoot(name, t, dist, pitch = 0.12, side = 0.5) {
  const x = t.x + Math.sin(side) * dist, z = t.z + Math.cos(side) * dist;
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), [x, z]);
  await page.waitForTimeout(2500);
  await page.evaluate(([tx, tz, p]) => { const me = window.gameEye.state().me; const cam = window.app.play.cam; cam.setYaw(Math.atan2(tx - me.x, tz - me.z) + 0.15); cam.look(0, p); }, [t.x, t.z, pitch]);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}${tag}-${quality}${phone ? '-phone' : ''}-${name}.png` });
}
await shoot('giant-near', pick.giant, 42, -900);
await shoot('oak-near', pick.oak, 24, -700);
await shoot('pine-near', pick.pine, 26, -700);
await shoot('spruce-near', pick.spruce, 40, -900);
await shoot('wood-far', pick.oak, 70, -250, 3.8);
const stats = await page.evaluate(() => window.app.worldView?.trees?.stats || null);
console.log(quality, 'trees', JSON.stringify(stats), 'errors', errors.length, errors.slice(0, 4));
await browser.close();
