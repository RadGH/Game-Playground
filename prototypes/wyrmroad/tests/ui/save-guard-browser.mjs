// R3.8 in a real browser (desktop): (1) an old tab's empty save over the main key → the page loads the heroes from the
// keep copy and says "Restored your heroes"; (2) a save from a later version → the page shows "A newer version of
// Wyrmroad is out" with a Reload button, plays nothing and writes nothing (local or account) — even when hidden.
//   node prototypes/wyrmroad/tests/ui/save-guard-browser.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import { loadData } from '../../tools/botrun.mjs';
import { newHero, freshSave, SAVE_KEY, KEEP_KEY, SAVE_VERSION } from '../../js/save.js';

const base = (process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:8401').replace(/\/$/, '');
const data = loadData();
const save = freshSave(); save.heroes.push(newHero(data, { name: 'Wren', cls: 'warden' }), newHero(data, { name: 'Ash', cls: 'vanguard' })); save.playedAt = 1000; save.lastHero = save.heroes[0].id;
const keep = JSON.stringify(save);
const wiped = JSON.stringify({ v: 2, playedAt: Date.now(), heroes: [], lastHero: null });
const future = JSON.stringify({ v: SAVE_VERSION + 1, playedAt: 5, heroes: [{ id: 'f', name: 'Future', cls: 'warden' }] });
const b = await chromium.launch();
const fails = [];
async function run(name, seed, check) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, seed);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\//.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/prototypes/wyrmroad/`);
  try { await check(page); } catch (e) { fails.push(`${name}: ${e.message}`); }
  if (errors.length) fails.push(`${name}: ${errors.join(' | ')}`);
  console.log(`${fails.some(f => f.startsWith(name)) ? 'FAIL' : 'ok  '} ${name}`);
  await ctx.close();
}
await run('old tab wiped the main save: heroes restored', { [SAVE_KEY]: wiped, [KEEP_KEY]: keep }, async page => {
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  const st = await page.evaluate(() => window.gameEye.state());
  if (st.heroes !== 2) throw new Error(`heroes ${st.heroes}`);
  await page.waitForFunction(() => /Restored your heroes/.test(document.body.innerText), null, { timeout: 5000 });
  const main = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).heroes.length, SAVE_KEY);
  if (main !== 2) throw new Error(`main save not put back (${main})`);
});
await run('a save from a later version: read-only', { [SAVE_KEY]: future }, async page => {
  await page.waitForSelector('.wr-outdated button', { timeout: 90000 });
  const text = await page.locator('.wr-outdated').innerText();
  if (!/newer version of Wyrmroad is out/i.test(text)) throw new Error('no message');
  // hide + show the tab (the page saves when hidden) and wait: nothing may be written
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(2500);
  const now = await page.evaluate(([k, kk]) => [localStorage.getItem(k), localStorage.getItem(kk)], [SAVE_KEY, KEEP_KEY]);
  if (now[0] !== future || now[1] !== null) throw new Error('the save was written');
  if ((await page.evaluate(() => window.gameEye.state().screen)) === 'title') throw new Error('the title screen opened');
  await page.screenshot({ path: new URL('../shots/r3-r3/desktop-outdated.png', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1') });
});
await b.close();
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
console.log('save guard: all passed');
