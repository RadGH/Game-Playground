// Render screenshots for looking at by eye (ONE browser, closed at the end):
//   node prototypes/wyrmroad/tests/render-shots.mjs [--base http://192.168.1.34:8401] [--only desktop|phone] [--ch millbrook]
// Every chapter mid-fight on a desktop (1280×720) and a phone (402×780), a story-scene pan, low quality, the hero
// preview with portraits, and a frame-time measurement with 4 heroes + 12 foes. Pictures land in tests/shots/render/.
// Exits 1 on any console error.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://192.168.1.34:8401'), only = flag('--only'), onlyCh = flag('--ch');
const OUT = new URL('./shots/render/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const DEMO = `${BASE}/prototypes/wyrmroad/tests/render-demo.html`;
// how far into each chapter (seconds simulated before drawing) to land in its first fights
const CHAPTERS = [['millbrook', 9, 2], ['thornwood', 9, 3], ['saltmere', 9, 2], ['greyspire', 9, 3], ['spine', 9, 2], ['crownhollow', 9, 4]];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [], report = { shots: [], frame: null };

async function open(ctx, url) {
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${url}: ${e.message}`));
  await page.goto(url);
  return page;
}
async function demo(ctx, name, query, wait = 2500) {
  const page = await open(ctx, `${DEMO}?${query}`);
  await page.waitForFunction(() => window.demo?.ready, null, { timeout: 120000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${OUT}${name}.png` });
  const info = await page.evaluate(() => ({ text: document.getElementById('info').textContent, stats: window.demo.view.stats(), stamp: window.demo.stamp }));
  report.shots.push({ name, ...info });
  console.log(name.padEnd(26), info.text);
  return page;
}

const views = [{ id: 'desktop', w: 1280, h: 720 }, { id: 'phone', w: 402, h: 780, mobile: true }].filter(v => !only || v.id === only);
for (const v of views) {
  const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, isMobile: !!v.mobile, hasTouch: !!v.mobile, deviceScaleFactor: 1 });
  for (const [ch, skip, n] of CHAPTERS) {
    if (onlyCh && onlyCh !== ch) continue;
    const page = await demo(ctx, `${v.id}-${ch}`, `ch=${ch}&n=${n}&skip=${skip}`);
    await page.close();
  }
  if (!onlyCh) {
    (await demo(ctx, `${v.id}-scenic-crownhollow`, 'ch=crownhollow&scenic=1', 2500)).close();
    const pv = await open(ctx, `${BASE}/prototypes/wyrmroad/tests/render/preview.html?cls=${v.mobile ? 'duelist' : 'warden'}`);
    await pv.waitForFunction(() => window.previewReady, null, { timeout: 180000 });
    await pv.waitForTimeout(800);
    await pv.screenshot({ path: `${OUT}${v.id}-preview-portraits.png`, fullPage: true });
    await pv.close();
    console.log(`${v.id}-preview-portraits`);
  }
  await ctx.close();
}
if (!only || only === 'desktop') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  if (!onlyCh) (await demo(ctx, 'desktop-low-quality-saltmere', 'ch=saltmere&n=2&skip=9&q=low')).close();
  // frame time: 4 heroes + 12 extra foes, measured over a few seconds of play
  const page = await demo(ctx, 'desktop-stress-4h-12f', `ch=${onlyCh || 'thornwood'}&n=4&skip=8&foes=12`, 6000);
  const samples = [];
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(1100); samples.push(await page.evaluate(() => ({ ...window.demo.stamp, ...window.demo.view.stats(), foes: window.demo.G.foes.length }))); }
  report.frame = samples;
  const avg = k => samples.reduce((a, s) => a + s[k], 0) / samples.length;
  const tm = k => samples.reduce((a, s) => a + s.timing[k], 0) / samples.length;
  console.log(`frame (4 heroes + ${samples.at(-1).foes} foes, software GPU): ${avg('fps').toFixed(1)} fps, whole frame ${avg('cpuMs').toFixed(1)} ms; sync ${tm('actors').toFixed(2)} ms, world+fx ${tm('world').toFixed(2)} ms, render submit ${tm('render').toFixed(2)} ms; ${Math.round(avg('calls'))} draw calls, ${Math.round(avg('triangles') / 1000)}k triangles`);
  await page.screenshot({ path: `${OUT}desktop-stress-4h-12f-later.png` });
  await page.close(); await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}report.json`, JSON.stringify({ errors, ...report }, null, 1));
if (errors.length) { console.log('CONSOLE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no console errors');
