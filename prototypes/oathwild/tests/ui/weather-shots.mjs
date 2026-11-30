// Weather check (world-tools round 2026-11-26): the same views under every weather the server can force, in a real
// browser against the dev world server (lessons rule 35: the storm is forced through the server, not injected):
//   * a picture per weather (+ a lightning strike held lit) and its brightness / spread / saturation / clipped numbers
//     (rule 75: a storm is darker, never a white wash; the strike lights the ground without blowing the picture out)
//   * shader programs built while the weather changes and lightning strikes: must be 0 (rule 29 — counted on
//     gl.linkProgram from page start)
//   * frame time with rain falling vs clear (the cost of the rain on this machine's software renderer)
//   node prototypes/oathwild/tests/ui/weather-shots.mjs [--quality low|medium|high] [--phone] [--only rain,storm]
// Needs the dev world server (tools/game-servers.sh start oathwild-dev) and the 8401 page server.
// Writes test-results/oathwild-weather/<quality>[-phone]-<weather>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const quality = arg('quality', 'medium'), phone = process.argv.includes('--phone');
const only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-weather/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
// count every shader program the page links (three.js builds one per material kind it has not seen)
await ctx.addInitScript(() => {
  window.__links = 0;
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const orig = C.prototype.linkProgram;
    C.prototype.linkProgram = function (p) { window.__links++; return orig.call(this, p); };
  }
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://localhost:8401/prototypes/oathwild/?quality=${quality}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Rain Check', cls: 'ranger', background: 'woodsfolk', attributes: { str: 12, dex: 15, con: 14, int: 10, wis: 12, cha: 8 }, look: { body: 'female' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Weather', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me && window.app.weather, null, { timeout: 90000 });
await page.evaluate(() => { document.getElementById('hud').style.visibility = 'hidden'; });
// an open view over Larkford's fields towards the hills (sky, ground, trees and a town edge in one picture)
const view = await page.evaluate(() => {
  const T = window.app.W.terrain, towns = Object.entries(T.places).filter(([, p]) => p.kind === 'town');
  const lark = towns.find(([id]) => /lark/.test(id))?.[1].at || towns[0][1].at;
  return { at: [lark[0] + 8, lark[1] + 10], yaw: Math.PI * 0.8, pitch: -0.04 };   // env-shots' town view, tilted up for more sky: streets (puddles), houses, trees
});
await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), view.at);
await page.waitForTimeout(5000);
await page.evaluate(([yaw, p]) => { const cam = window.app.play.cam; cam.setYaw(yaw); cam.setPitch(p); }, [view.yaw, view.pitch]);

const stats = () => page.evaluate(() => {
  const c = document.getElementById('view'), w = 160, h = 90, t = document.createElement('canvas'); t.width = w; t.height = h;
  const g = t.getContext('2d'); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
  let s = 0, s2 = 0, sat = 0, clip = 0, low = 0; const n = w * h;
  for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, l = 0.2126 * r + 0.7152 * gg + 0.0722 * b; s += l; s2 += l * l; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); sat += mx ? (mx - mn) / mx : 0; if (l > 0.97) clip++; if (h > 0 && i / 4 / w > h * 0.6) low += l; }
  const m = s / n; return { mean: +m.toFixed(3), spread: +Math.sqrt(s2 / n - m * m).toFixed(3), sat: +(sat / n).toFixed(3), clipped: +(clip / n).toFixed(3), ground: +(low / (n * 0.4)).toFixed(3) };
});
const frameMs = () => page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { if (++n >= 6) res(+((performance.now() - t0) / n).toFixed(1)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
const force = (key) => page.evaluate(k => window.app.net.send({ t: 'devWeather', key: k, instant: true }), key);
const shot = async (name) => { const f = `${out}${quality}${phone ? '-phone' : ''}-${name}.png`; await page.screenshot({ path: f, timeout: 240000 }); return f; };

const result = {};
await force('clear'); await page.waitForTimeout(3500);
const linksStart = await page.evaluate(() => window.__links);
const progs = () => page.evaluate(() => (window.app.view.renderer.info.programs || []).map(p => p.name + ':' + String(p.cacheKey).slice(0, 60)));
const progStart = await progs();
result.clear = { ...(await stats()), ms: await frameMs() };
console.log('clear'.padEnd(9), JSON.stringify(result.clear));
if (!only || only.includes('clear')) await shot('clear');
for (const key of ['fair', 'cloudy', 'overcast', 'rain', 'fog', 'storm']) {
  if (only && !only.includes(key)) continue;
  await force(key);
  await page.waitForTimeout(4000);
  if (key === 'rain' || key === 'storm') await page.evaluate(() => { window.app.weather.state.wet = 1; });   // as after a while of rain: puddles out
  await page.waitForTimeout(key === 'rain' || key === 'storm' ? 1500 : 0);
  const wx = await page.evaluate(() => window.app.weather.stats());
  result[key] = { ...(await stats()), ms: await frameMs(), drawn: wx.weather, rain: wx.rainDrops, puddles: wx.puddles };
  console.log(key.padEnd(9), JSON.stringify(result[key]));
  await shot(key);
}
if (!only || only.includes('storm') || only.includes('strike')) {
  await force('storm'); await page.waitForTimeout(1500);
  // a strike ahead of the camera, held lit for the picture
  await page.evaluate(() => { const cam = window.app.view.camera, d = cam.getWorldDirection(new window.app.view.sun.position.constructor()); window.app.weather.strike({ angle: Math.atan2(d.z, d.x) + 0.25, dist: 380, restrike: 0, seed: 1234 }, { hold: 6 }); });
  await page.waitForTimeout(300);
  result.strike = { ...(await stats()), flash: await page.evaluate(() => +window.app.weather.state.flash.toFixed(2)), light: await page.evaluate(() => +window.app.weather.flashLight.intensity.toFixed(2)) };
  await shot('strike');
}
await page.waitForTimeout(800);
const linksEnd = await page.evaluate(() => window.__links);
const progNew = (await progs()).filter(p => !progStart.includes(p));
await force('clear');
console.log(`quality ${quality}${phone ? ' phone' : ''}`);
console.log('strike'.padEnd(9), JSON.stringify(result.strike || null));
console.log('shader programs built while the weather changed:', linksEnd - linksStart, `(of ${linksEnd} since the page opened)`, progNew);
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
process.exitCode = errors.length || linksEnd - linksStart ? 1 : 0;
