// Dig and Haul: what each Graphics switch costs (game-standards 16.4). Same place, same camera; one switch off at a
// time, each case measured twice; the game's frame cap lifted and the browser's sync off (lessons rule 117).
//   node prototypes/dighaul/tests/perf.mjs [--engine chromium|webkit] [--cpu 4]
import { chromium, webkit, devices } from 'playwright';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const wk = arg('--engine', 'chromium') === 'webkit', cpu = Number(arg('--cpu', '4'));
const browser = await (wk ? webkit : chromium).launch(wk ? {} : { args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const ctx = await browser.newContext(wk ? { ...devices['iPhone 13'] } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
const page = await ctx.newPage();
await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('dighaul.settings', JSON.stringify({ sound: 'off', quality: 'high', fps: 0, told: {} })); });
await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/dighaul/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
await page.evaluate(() => { localStorage.removeItem('dighaul.game'); const A = window.gameEye.app; A.act('newgame', { seed: 3 }); });
await page.waitForFunction(() => window.gameEye.state().mode === 'play');
// a busy place: a line running, lumps about, lamps
await page.evaluate(() => { const A = window.gameEye.app, sim = A.sim, S = sim.S, W = 44, m = S.m; S.hq.credits = 5000; const hold = (ix, iy, until) => { for (let n = 0; n < 900 && !until(); n++) A.advance(1 / 30, ix, iy); }; hold(0, 1, () => m.y >= 11 && m.mode === 'idle'); hold(-1, 0, () => m.x <= 13 && m.mode === 'idle'); for (let x = 13; x < 19; x++) sim.act('place', 'belt', 11 * W + x, 1); for (let y = 11; y >= 7; y--) { sim.act('place', 'lift', y * W + 19, 1); sim.act('place', 'rail', y * W + 19); } sim.act('place', 'belt', 7 * W + 20, 1); for (const x of [14, 17]) sim.act('place', 'lamp', 11 * W + x); A.advance(3); });
if (!wk && cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu }); }
const measure = async g => page.evaluate(async g => { const A = window.gameEye.app; A.settings.gfx = { base: 'high', ...g }; A.setSetting('quality', g.preset || 'custom'); await new Promise(r => setTimeout(r, 600)); A.frames.length = 0; await new Promise(r => setTimeout(r, 2500)); const f = [...A.frames].sort((a, b) => a - b); return [f[f.length >> 1], f[Math.floor(f.length * 0.95)], f.length]; }, g);
const cases = [['all on (High)', {}], ['light plain', { light: 'plain' }], ['glow off', { glow: false }], ['few chips', { particles: 'few' }], ['sky off', { sky: false }], ['bands off', { detail: false }], ['scale 75%', { scale: 0.75 }], ['scale 50%', { scale: 0.5 }], ['Medium', { preset: 'medium' }], ['Low', { preset: 'low' }]];
console.log(`${wk ? 'WebKit iPhone 13' : `Chromium 390x844 @3, CPU ${cpu}x slower`}: median / slow frame in ms (two runs)`);
for (const [name, g] of cases) { const a = await measure(g), b = await measure(g); console.log(`${name.padEnd(16)} ${a[0].toFixed(1)} / ${a[1].toFixed(1)}   ${b[0].toFixed(1)} / ${b[1].toFixed(1)}`); }
await browser.close();
