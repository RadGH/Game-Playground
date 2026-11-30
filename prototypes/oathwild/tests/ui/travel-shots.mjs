// Real travel between regions in a real page (owner 2026-11-27: "regions, separated by travel points and loading
// screens"; docs/BRAINSTORM-2026-11-27-regions.md §1): a new hero walks (dev teleport) to the Vale's road out, uses
// the prompt (key / the phone's round Use button), confirms in the travel window, watches the loading screen, and
// arrives in Ashfield — then the Crypt Gate into the Catacombs, the stair up, and the East Road home. Every leg checks
// the server's place, the page's place, the HUD, and that the page threw nothing; pictures of each arrival.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/travel-shots.mjs [--phone] [--quality medium]
//   Pictures: prototypes/oathwild/shots/travel/<desktop|phone>-<quality>-<n>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), quality = arg('quality', 'medium'), phone = process.argv.includes('--phone');
const tag = `${phone ? 'phone' : 'desktop'}-${quality}`;
const OUT = fileURLToPath(new URL('../../shots/travel/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [], fails = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const fail = s => { fails.push(s); console.log('  FAIL', s); };
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 120000 });

/** Walk up to travel point `id` (dev teleport next to it), use the prompt, confirm, wait for the new place. */
async function travel(id, expect, n) {
  const at = await page.evaluate(pid => { const p = window.app.play.S.points.find(x => x.id === pid); return p && p.at; }, id);
  if (!at) { fail(`${id}: no such travel point here (${await page.evaluate(() => window.app.play.S.points.map(p => p.id).join(','))})`); return false; }
  // a level-1 hero by the Crypt Gate of a level 3-8 region can fall (that is the game working): get up at the shrine first
  if (await page.evaluate(() => window.app.play.meState()?.downed)) {
    await page.evaluate(() => window.app.act('respawn'));
    await page.waitForFunction(() => window.app.play.meState() && !window.app.play.meState().downed, null, { timeout: 30000 }).catch(() => {});
    log('  (got up at the shrine first)');
  }
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
  const ok = await page.waitForFunction(pid => window.app.play.S.interact?.kind === 'gate' && window.app.play.S.interact.id === pid, id, { timeout: 30000 }).then(() => true).catch(() => false);
  if (!ok) { fail(`${id}: no travel prompt next to it — ${await page.evaluate(() => JSON.stringify({ me: window.app.play.meState(), it: window.app.play.S.interact && { k: window.app.play.S.interact.kind, id: window.app.play.S.interact.id }, pts: window.app.play.S.points.map(p => [p.id, p.at, p.radius]) }))}`); return false; }
  const prompt = page.locator('.hud-prompt');
  if (phone) await page.waitForFunction(() => document.querySelector('.hud-prompt')?.textContent.trim(), null, { timeout: 20000 }).catch(() => {});
  const word = (await prompt.textContent())?.trim();
  if (phone && word !== 'Travel') fail(`${id}: the phone button says "${word}", not Travel`);
  if (phone) await prompt.tap({ timeout: 90000 }); else await prompt.click({ timeout: 90000 });
  await page.waitForSelector('.gdlg-ok', { timeout: 120000 });   // (the phone page draws at 2x in a software browser: a frame can take seconds)
  const title = await page.locator('.gdlg-title').textContent();
  await page.waitForTimeout(600);                                   // a person reads it first (shared/dialog.js ignores clicks in its first 350 ms)
  await page.evaluate(() => document.querySelector('.gdlg-ok').click());   // (a slow software browser times a real click out in the forest)
  let sawLoading = false;
  const t = Date.now();
  while (Date.now() - t < 120000) {
    const st = await page.evaluate(() => ({ place: window.app.place || 'world', loading: !!document.querySelector('.ow-travelload'), me: !!window.gameEye?.state().me }));
    if (st.loading) sawLoading = true;
    if (st.place === expect && st.me && !st.loading) break;
    await page.waitForTimeout(250);
  }
  const place = await page.evaluate(() => window.app.place || 'world');
  if (place !== expect) { fail(`${id}: the page is in "${place}", wanted "${expect}"`); return false; }
  if (!sawLoading) fail(`${id}: no loading screen seen`);
  await page.waitForTimeout(2500);
  await shot(n);
  log(`${id} → ${expect} ("${title}") in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  return true;
}

try {
  await page.goto(`${base}/prototypes/oathwild/?quality=${quality}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Road Walker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Travels', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me && window.app.ws, null, { timeout: 180000 });
  log(`${tag}: in the Vale`);
  if (await travel('vale-east-road', 'ashfield', '1-ashfield')) {
    const hud = await page.evaluate(() => ({ place: document.querySelector('.hud-mini-place')?.textContent, fog: !!window.app.worldView?.graveyard }));
    if (!hud.fog) fail('Ashfield: no graveyard drawn');
    log(`  minimap says "${hud.place}"`);
    if (await travel('crypt_gate', 'catacombs', '2-catacombs')) {
      const d = await page.evaluate(() => ({ dungeon: !!window.app.W.dungeon, sky: !!window.app.view.sky?.visible, wvDungeon: typeof window.app.worldView?.ready === 'function', wvKeys: Object.keys(window.app.worldView || {}).slice(0, 12).join(','), kids: window.app.view.scene.children.length, names: window.app.view.scene.children.map(o => o.name || o.type).slice(0, 40).join(',') }));
      log(`  probe: ${JSON.stringify(d)}`);
      if (!d.dungeon) fail('the Catacombs: no dungeon place');
      if (await travel('catacombs-main', 'ashfield', '3-back-up')) await travel('east_road', 'world', '4-home');
    }
  }
} catch (e) { fail(`crashed: ${e.message.split('\n')[0]}`); await shot('fail').catch(() => {}); }
if (errors.length) fail(`page errors: ${errors.slice(0, 5).join(' | ')}`);
writeFileSync(`${OUT}${tag}-report.json`, JSON.stringify({ fails, errors }, null, 1));
console.log(fails.length ? `${tag}: ${fails.length} problem(s)` : `${tag}: all good`);
await browser.close();
process.exit(fails.length ? 1 : 0);
