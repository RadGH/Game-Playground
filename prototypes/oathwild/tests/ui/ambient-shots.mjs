// Ambient check: chimney smoke, contact shade at a building's base, leaves under a tree (env-shots.mjs's frame). Was: Environment look check (owner 2026-11-24: "visually verify the effect looks good and not washed out … too much bloom"):
// the same six views every time — Larkford's square, a planted field, a forest edge, a river valley, a hill overlook and
// a view into the sun — so a lighting / fog / grade change is judged before and after on identical pictures.
//   node prototypes/oathwild/tests/ui/env-shots.mjs [--quality low|medium|high] [--tag before] [--phone] [--extra "tone=agx"]
// Writes test-results/oathwild-env/<tag>-<quality>[-phone]-<view>.png and prints a brightness / contrast / saturation
// summary per picture (a washed-out picture has a high mean, low spread and low saturation).
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const quality = arg('quality', 'high'), tag = arg('tag', 'env'), phone = process.argv.includes('--phone'), extra = arg('extra', '');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-env/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:8401/prototypes/oathwild/?quality=${quality}${extra ? '&' + extra : ''}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Env Check', cls: 'ranger', background: 'woodsfolk', attributes: { str: 12, dex: 15, con: 14, int: 10, wis: 12, cha: 8 }, look: { body: 'female' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Env', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
await page.evaluate(() => { document.getElementById('hud').style.visibility = 'hidden'; });   // judge the world, not the HUD
const views = await page.evaluate(() => {
  const ch = window.app.worldView.chimneys, me = window.gameEye.state().me;
  const c = [...ch].sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
  const B = window.app.W.data.placements.buildings[0];
  const tr = window.app.scattered.trees.find(t => /oak-a/.test(t.art));
  const out = [];
  if (c) out.push({ id: 'smoke', at: [c.x + 16, c.z + 10], look: [c.x, c.z], pitch: -0.15 });
  out.push({ id: 'building-base', at: [B.at[0] + 9, B.at[1] + 7], look: B.at, pitch: 0.12 });
  if (tr) out.push({ id: 'under-tree', at: [tr.x + 5, tr.z + 4], look: [tr.x, tr.z], pitch: -0.05 });
  return out.map(v => ({ ...v, yaw: Math.atan2(v.look[0] - v.at[0], v.look[1] - v.at[1]) }));
});
console.log('chimneys', JSON.stringify(await page.evaluate(() => window.app.worldView.chimneys.map(c => [c.x, c.y, c.z].map(Math.round)))));
console.log('ambient', JSON.stringify(await page.evaluate(() => ({ ...window.app.play.ambient.stats, chimneysFound: window.app.worldView.chimneys.length }))));
for (const v of views) {
  if (only && !only.includes(v.id)) continue;
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), v.at);
  await page.waitForTimeout(4500);
  await page.evaluate(([yaw, p]) => { const cam = window.app.play.cam; cam.setYaw(yaw); cam.setPitch(p); }, [v.yaw, v.pitch]);
  await page.waitForTimeout(2200);
  const f = `${out}${tag}-${quality}${phone ? '-phone' : ''}-${v.id}.png`;
  await page.screenshot({ path: f, timeout: 240000 });
  // brightness / spread / saturation of the drawn picture (the 3D canvas only)
  const st = await page.evaluate(() => {
    const c = document.getElementById('view'), w = 160, h = 90, t = document.createElement('canvas'); t.width = w; t.height = h;
    const g = t.getContext('2d'); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
    let s = 0, s2 = 0, sat = 0, clip = 0; const n = w * h;
    for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, l = 0.2126 * r + 0.7152 * gg + 0.0722 * b; s += l; s2 += l * l; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); sat += mx ? (mx - mn) / mx : 0; if (l > 0.97) clip++; }
    const m = s / n; return { mean: +m.toFixed(3), spread: +Math.sqrt(s2 / n - m * m).toFixed(3), sat: +(sat / n).toFixed(3), clipped: +(clip / n).toFixed(3) };
  });
  console.log(v.id.padEnd(12), JSON.stringify(st));
  if (v.id === 'smoke') console.log('smoke state', JSON.stringify(await page.evaluate(() => { const sc = window.app.view.scene; const m = sc.getObjectByName('ambient smoke'); if (!m) return 'no mesh'; const f = m.geometry.attributes.aFade.array; const p = new (m.matrixWorld.constructor)(); m.getMatrixAt(0, p); return { count: m.count, visible: m.visible, fadeSum: f.reduce((a, b) => a + b, 0).toFixed(2), first: p.elements.slice(12, 15).map(Math.round), me: window.gameEye.state().me && [window.gameEye.state().me.x, window.gameEye.state().me.z].map(Math.round) }; })));
}
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
