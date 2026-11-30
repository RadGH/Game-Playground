// Environment look check (owner 2026-11-24: "visually verify the effect looks good and not washed out … too much bloom"):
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
const pitchOver = arg('pitch', null);   // one tilt for every view (e.g. -0.45 to look up at the sun)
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
  const W = window.app.W, T = W.terrain, P = W.data.placements;
  const towns = Object.entries(T.places).filter(([, p]) => p.kind === 'town');
  const lark = towns.find(([id]) => /lark/.test(id))?.[1].at || towns[0][1].at;
  const trees = window.app.scattered.trees;
  // a forest edge: a tree with open ground 25 m to one side
  const edge = trees.find(t => trees.filter(u => Math.hypot(u.x - t.x, u.z - t.z) < 25).length > 6 && trees.filter(u => Math.hypot(u.x - (t.x + 30), u.z - t.z) < 12).length === 0) || trees[0];
  const field = (W.data.map?.fields || [])[0];
  const fat = field ? (field.at || field.center || field.points?.[0]) : null;
  const sun = window.app.view.sunDir;
  return [
    { id: 'town', at: [lark[0] + 8, lark[1] + 10], yaw: Math.PI * 0.8, pitch: 0.06 },
    { id: 'field', at: fat ? [fat[0] + 18, fat[1] + 18] : [lark[0] + 60, lark[1] + 40], yaw: -Math.PI * 0.75, pitch: 0.1 },
    { id: 'forest-edge', at: [edge.x + 30, edge.z], yaw: -Math.PI / 2, pitch: -0.08 },
    { id: 'valley', at: [lark[0] - 40, lark[1] - 60], yaw: Math.PI * 0.25, pitch: 0.08 },
    { id: 'overlook', at: [lark[0] + 120, lark[1] + 120], yaw: Math.PI * 1.25, pitch: 0.14 },
    { id: 'into-sun', at: [edge.x - Math.sign(sun.x) * 20, edge.z - Math.sign(sun.z) * 20], yaw: Math.atan2(sun.x, sun.z), pitch: -0.12 },
  ];
});
for (const v of views) {
  if (only && !only.includes(v.id)) continue;
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), v.at);
  await page.waitForTimeout(4500);
  await page.evaluate(([yaw, p]) => { const cam = window.app.play.cam; cam.setYaw(yaw); cam.setPitch(p); }, [v.yaw, pitchOver != null ? Number(pitchOver) : v.pitch]);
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
}
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
