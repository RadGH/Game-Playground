// Render screenshots for looking at by eye (ONE browser, two pages at a time, closed at the end):
//   node prototypes/wyrmroad/tests/render-shots.mjs [--base http://192.168.1.34:8401] [--only desktop|phone] [--ch millbrook] [--jobs 2]
// Every chapter mid-fight on a desktop (1280×720) and a phone (402×780), three bosses, a hero down being revived with a
// ground weapon in hand, a story-scene pan, low quality, the hero preview with portraits, and a frame-time measurement
// with 4 heroes + 12 foes (run alone at the end so nothing else shares the machine's time). Pictures land in
// tests/shots/render/. Exits 1 on any console error.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://192.168.1.34:8401'), only = flag('--only'), onlyCh = flag('--ch'), JOBS = +flag('--jobs', 2);
const OUT = new URL('./shots/render/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const DEMO = `${BASE}/prototypes/wyrmroad/tests/render-demo.html`;
// [chapter, seconds simulated before drawing (lands in the first fights), heroes]
const CHAPTERS = [['millbrook', 9, 2], ['thornwood', 9, 3], ['saltmere', 9, 2], ['greyspire', 9, 3], ['spine', 9, 2], ['crownhollow', 9, 4]];
const SPECIAL = [['boss-grell', 'ch=millbrook&n=2&sec=4&skip=5'], ['boss-golem', 'ch=greyspire&n=3&sec=4&skip=13'], ['boss-lamplord', 'ch=crownhollow&n=4&sec=4&skip=7'],
  ['revive-and-pitchfork', 'ch=millbrook&n=3&skip=8&out=1&pickup=pitchfork&pause=1'], ['scenic-crownhollow', 'ch=crownhollow&scenic=1']];
const VIEWS = { desktop: { width: 1280, height: 720 }, phone: { width: 402, height: 780, mobile: true } };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const contexts = {};
for (const [id, v] of Object.entries(VIEWS)) if (!only || only === id) contexts[id] = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: !!v.mobile, hasTouch: !!v.mobile, deviceScaleFactor: 1 });
const errors = [], report = { shots: [], frame: null };

async function open(view, url) {
  const page = await contexts[view].newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${url}: ${e.message}`));
  await page.goto(url);
  return page;
}
async function demo(view, name, query, wait = 2500) {
  const page = await open(view, `${DEMO}?${query}`);
  await page.waitForFunction(() => window.demo?.ready, null, { timeout: 180000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${OUT}${view}-${name}.png` });
  const info = await page.evaluate(() => ({ text: document.getElementById('info').textContent, stats: window.demo.view.stats() }));
  report.shots.push({ name: `${view}-${name}`, ...info });
  console.log(`${view}-${name}`.padEnd(32), info.text);
  return page;
}
async function preview(view) {
  const page = await open(view, `${BASE}/prototypes/wyrmroad/tests/render/preview.html?cls=${view === 'phone' ? 'duelist' : 'warden'}`);
  await page.waitForFunction(() => window.previewReady, null, { timeout: 240000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}${view}-preview-portraits.png`, fullPage: true });
  console.log(`${view}-preview-portraits`);
  await page.close();
}

const jobs = [];
for (const view of Object.keys(contexts)) {
  for (const [ch, skip, n] of CHAPTERS) if (!onlyCh || onlyCh === ch) jobs.push(async () => (await demo(view, ch, `ch=${ch}&n=${n}&skip=${skip}`)).close());
  if (!onlyCh) {
    for (const [name, query] of SPECIAL) jobs.push(async () => (await demo(view, name, query, 4000)).close());
    jobs.push(() => preview(view));
  }
}
if (contexts.desktop && !onlyCh) jobs.push(async () => (await demo('desktop', 'low-quality-saltmere', 'ch=saltmere&n=2&skip=9&q=low')).close());
let next = 0;
await Promise.all(Array.from({ length: Math.max(1, JOBS) }, async () => { while (next < jobs.length) { const j = jobs[next++]; try { await j(); } catch (e) { errors.push(String(e)); console.log('FAILED', e.message); } } }));

// frame time: 4 heroes + 12 extra foes, measured alone over a few seconds of play
if (contexts.desktop) {
  const page = await demo('desktop', 'stress-4h-12f', `ch=${onlyCh || 'thornwood'}&n=4&skip=8&foes=12`, 6000);
  const samples = [];
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(1100); samples.push(await page.evaluate(() => ({ ...window.demo.stamp, ...window.demo.view.stats(), foes: window.demo.G.foes.filter(f => f.state !== 'dead').length }))); }
  report.frame = samples;
  const avg = k => samples.reduce((a, s) => a + s[k], 0) / samples.length, tm = k => samples.reduce((a, s) => a + s.timing[k], 0) / samples.length;
  console.log(`frame (4 heroes + ${samples.at(-1).foes} foes, software GPU): ${avg('fps').toFixed(1)} fps, whole frame ${avg('cpuMs').toFixed(1)} ms; sync ${tm('actors').toFixed(2)} ms, world+fx ${tm('world').toFixed(2)} ms, render submit ${tm('render').toFixed(2)} ms; ${Math.round(avg('calls'))} draw calls, ${Math.round(avg('triangles') / 1000)}k triangles`);
  await page.screenshot({ path: `${OUT}desktop-stress-4h-12f-later.png` });
  await page.close();
}
await browser.close();
writeFileSync(`${OUT}report.json`, JSON.stringify({ errors, ...report }, null, 1));
if (errors.length) { console.log('CONSOLE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no console errors');
