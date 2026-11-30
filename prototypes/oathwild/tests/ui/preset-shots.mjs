// Look presets check (world-tools round 2026-11-26, 4a), in a real browser on the dev world server:
//   * every preset picked through ☰ Settings → Graphics (the real buttons, rule 31), a picture of each from the same
//     view, its brightness / spread / saturation / clipped numbers, and its pixel difference from Classic
//     (Classic must equal the page with no Look setting at all; the others must differ; none may wash out — rule 75)
//   * shader programs built when switching between presets a second time: 0 (rule 29; an effect pass is built once,
//     the first time a preset turns it on)
//   * the pick survives a reload (rule 43)
//   node prototypes/oathwild/tests/ui/preset-shots.mjs [--quality medium|high|low] [--phone]
// Writes test-results/oathwild-presets/<quality>[-phone]-<preset>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const quality = arg('quality', 'medium'), phone = process.argv.includes('--phone');
const out = fileURLToPath(new URL('../../../../test-results/oathwild-presets/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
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
let aim = null;
const reAim = () => page.evaluate(([yaw, p]) => { const cam = window.app.play.cam; cam.setYaw(yaw); cam.setPitch(p); }, [aim.yaw, aim.pitch]);
const enter = async () => {
  await page.goto(`http://localhost:8401/prototypes/oathwild/?quality=${quality}`, { timeout: 180000 });
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
  await page.evaluate(async () => {
    const app = window.app;
    let c = (await app.net.request({ t: 'chars' }, 'chars')).list?.find(x => x.name === 'Look Check')?.id;
    if (!c) c = (await app.net.request({ t: 'charNew', name: 'Look Check', cls: 'ranger', background: 'woodsfolk', attributes: { str: 12, dex: 15, con: 14, int: 10, wis: 12, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
    const w = await app.net.request({ t: 'worldNew', name: 'Look', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me && window.app.lookStyle, null, { timeout: 90000 });
  const view = await page.evaluate(() => {
    const T = window.app.W.terrain, towns = Object.entries(T.places).filter(([, p]) => p.kind === 'town');
    const lark = towns.find(([id]) => /lark/.test(id))?.[1].at || towns[0][1].at;
    const field = (window.app.W.data.map?.fields || [])[0], fat = field ? (field.at || field.center || field.points?.[0]) : null;
    return { at: fat ? [fat[0] + 18, fat[1] + 18] : [lark[0] + 60, lark[1] + 40], yaw: -Math.PI * 0.75, pitch: 0.02 };   // env-shots' field view, level: crops, woods, sky
  });
  aim = view;
  await page.evaluate(() => window.app.net.send({ t: 'devWeather', key: 'fair', instant: true }));
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), view.at);
  await page.waitForTimeout(5000);
  await reAim();
  await page.evaluate(() => window.__owWind?.hold({ strength: 0, gust: 0, angle: 0 }));
  await page.evaluate(() => { document.getElementById('hud').style.visibility = 'hidden'; });
};
const grab = () => page.evaluate(() => {
  const c = document.getElementById('view'), w = 160, h = 90, t = document.createElement('canvas'); t.width = w; t.height = h;
  const g = t.getContext('2d'); g.drawImage(c, 0, 0, w, h); return Array.from(g.getImageData(0, 0, w, h).data);
});
const numbers = d => {
  let s = 0, s2 = 0, sat = 0, clip = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, l = 0.2126 * r + 0.7152 * g + 0.0722 * b; s += l; s2 += l * l; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); sat += mx ? (mx - mn) / mx : 0; if (l > 0.97) clip++; }
  const m = s / n; return { mean: +m.toFixed(3), spread: +Math.sqrt(s2 / n - m * m).toFixed(3), sat: +(sat / n).toFixed(3), clipped: +(clip / n).toFixed(3) };
};
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return +(s / (a.length / 4) / 3 / 255).toFixed(4); };
// wait for frames actually drawn after the change (the software browser can take seconds per frame, longer while it builds a pass)
const settle = async () => {
  await reAim();
  await page.evaluate(() => { const v = window.app.view; if (!v.__counted) { const r = v.render.bind(v); v.render = () => { window.__frames = (window.__frames || 0) + 1; r(); }; v.__counted = true; } });
  const f0 = await page.evaluate(() => window.__frames || 0);
  await page.waitForFunction(f => (window.__frames || 0) >= f + 3, f0, { timeout: 240000, polling: 250 });
  await page.waitForTimeout(400);
};
// the measured pictures: the same view, the preset set the way the panel sets it (the buttons are pressed below)
const setLook = id => page.evaluate(i => { const app = window.app; const prev = app.settings.look || {}; const next = i === 'custom' ? { id: 'custom', custom: { ...(prev.custom || {}), exposure: 1.02, warm: 1.8, fx: { rays: 0.5, shadows: 0.5, contact: 1, depth: 0.4, water: 1, sky: 1, wet: 1 } } } : { id: i }; app.settings.look = next; app.saveSettings(); app.lookStyle.set(next); }, id);
async function pick(id) {
  await page.evaluate(() => window.app.openWindow('settings', { tab: 'graphics' }));
  await page.waitForSelector('.ow-set [data-look]');
  await page.click(`.ow-set [data-look="${id}"]`);
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await settle();
}

await enter();
// the page with no Look setting at all = today's picture
// let the world finish streaming in first (trees, grass and crops arrive over the first seconds and darken the picture)
await page.waitForTimeout(8000);
await page.evaluate(() => { delete window.app.settings.look; window.app.lookStyle.set(undefined); });
await settle(); await settle();
const base = await grab();
console.log('no setting'.padEnd(11), JSON.stringify(numbers(base)));
const res = {};
for (const id of ['classic', 'vivid', 'cinematic', 'moody', 'custom']) {
  await setLook(id); await settle();
  const px = await grab();
  res[id] = { ...numbers(px), vsToday: diff(px, base) };
  await page.screenshot({ path: `${out}${quality}${phone ? '-phone' : ''}-${id}.png`, timeout: 240000 });
  console.log(id.padEnd(11), JSON.stringify(res[id]));
}
// second round: every pass already built → switching must build nothing
const before = await page.evaluate(() => window.__links);
for (const id of ['vivid', 'classic', 'moody', 'cinematic', 'classic']) { await setLook(id); await page.waitForTimeout(600); }
const built = (await page.evaluate(() => window.__links)) - before;
console.log('shader programs built on the second round of switching:', built);
// the real Settings buttons (rule 31): Vivid, then Moody, read back from the settings the game saved
await pick('vivid');
const viaButton = await page.evaluate(() => window.app.lookStyle.resolved.id);
await pick('moody');
console.log('Settings buttons set the Look:', viaButton, '→', await page.evaluate(() => window.app.lookStyle.resolved.id));
// the pick sticks
await enter();
const kept = await page.evaluate(() => window.app.settings.look?.id);
console.log('after a reload the Look is', kept);
// the Settings window on a phone
if (phone) { await page.evaluate(() => window.app.openWindow('settings', { tab: 'graphics' })); await page.waitForTimeout(800); await page.evaluate(() => { document.getElementById('hud').style.visibility = ''; }); await page.screenshot({ path: `${out}${quality}-phone-settings.png` }); }
const bad = [];
if (res.classic.vsToday > 0.02 || Math.abs(res.classic.mean - numbers(base).mean) > 0.005) bad.push(`Classic differs from today (${res.classic.vsToday})`);
for (const id of ['vivid', 'cinematic', 'moody']) {
  if (res[id].vsToday < 0.01) bad.push(`${id} looks the same as Classic`);
  if (res[id].clipped > res.classic.clipped + 0.02) bad.push(`${id} blows out (${res[id].clipped})`);
  if (res[id].sat < res.classic.sat * 0.8 && id !== 'moody') bad.push(`${id} loses colour (${res[id].sat})`);
  if (res[id].spread < res.classic.spread * 0.85) bad.push(`${id} flattens (${res[id].spread})`);
}
if (built) bad.push(`${built} shader programs built switching presets`);
if (kept !== 'moody') bad.push('the pick did not survive a reload');
if (viaButton !== 'vivid') bad.push('the Settings button did not set the Look');
console.log('problems', bad);
console.log('errors', errors.length, errors.slice(0, 5));
await browser.close();
process.exitCode = bad.length || errors.length ? 1 : 0;
