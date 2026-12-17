// Play Wyrmroad the way a player does, in one browser, and keep a picture of every screen (tests/shots/ui/<view>-NN-name.png):
// title → new hero (every creator tab) → map → Peddler → bag → spells → intro scene → the first chapter (real keys or
// taps) → pause menu, settings, controls → the whole chapter (a bot plays the hero for speed, real inputs at the start)
// → results + rating → closing scene → map; then local co-op join. Fails on any console error.
//   node prototypes/wyrmroad/tests/ui/tour.mjs [desktop|phone] [--base http://localhost:8401] [--full] [--out <folder under tests/shots>]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const view = args.find(a => a === 'desktop' || a === 'phone') || 'desktop';
const BASE = (args[args.indexOf('--base') + 1] && args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401').replace(/\/$/, '');
const FULL = args.includes('--full');
const OUT = join(HERE, '..', 'shots', args.includes('--out') ? args[args.indexOf('--out') + 1] : 'ui'); mkdirSync(OUT, { recursive: true });
const phone = view === 'phone';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: phone ? { width: 402, height: 780 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });

const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('page: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
page.on('dialog', d => { errors.push('POPUP ' + d.message()); d.dismiss(); });
let n = 0;
const shot = async (name, wait = 500) => { await page.waitForTimeout(wait); const f = join(OUT, `${view}-${String(++n).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
const st = () => page.evaluate(() => window.gameEye.state());
const tap = sel => (phone ? page.locator(sel).first().tap() : page.locator(sel).first().click());
const closeSheet = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(250); };

await page.goto(`${BASE}/prototypes/wyrmroad/`);
await page.evaluate(() => { try { localStorage.clear(); } catch { /* fine */ } });
await page.reload();
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
await shot('title', 3500);

await tap('[data-act="new"]');
await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
await shot('creator-class', 3000);
for (const t of ['body', 'face', 'hair']) { await tap(`[data-tab="${t}"]`); await shot(`creator-${t}`, t === 'body' ? 1500 : 2800); }   // Face / Hair: the camera glides in
await tap('[data-tab="class"]'); await tap('[data-cls="duelist"]'); await shot('creator-duelist', 2000);
await tap('[data-act="create"]');
await page.waitForFunction(() => window.gameEye.state().screen === 'map');
await shot('map', 2500);
await tap('.wr-map-foot [data-act="peddler"]'); await shot('peddler', 800);
await tap('.wr-shop [data-from="shop"]'); await shot('peddler-item', 500);
await closeSheet();
await tap('.wr-map-foot [data-act="bag"]'); await shot('bag', 2500);
await tap('.wr-inv [data-slot="weapon"]'); await shot('bag-weapon', 600);
await closeSheet();
await tap('[data-act="start"]');
await page.waitForFunction(() => window.gameEye.state().screen === 'story');
await shot('story', 2500);
await page.keyboard.press('Space'); await page.keyboard.press('Space'); await shot('story-2', 1500);
await tap('[data-act="skip"]');
await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().players.length > 0, null, { timeout: 60000 });
await shot('play-start', 3500);
// real inputs: walk right and swing
const x0 = (await st()).players[0].x;
if (phone) {
  const box = await page.locator('.wr-stick').boundingBox();
  await page.evaluate(() => { const r = window.app.session && window.gameEye.app; void r; });
  const t = page.locator('.wr-stick');
  await t.dispatchEvent('pointerdown', { pointerId: 7, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, isPrimary: true, pointerType: 'touch' });
  await t.dispatchEvent('pointermove', { pointerId: 7, clientX: box.x + box.width, clientY: box.y + box.height / 2, isPrimary: true, pointerType: 'touch' });
  await page.waitForTimeout(900);
  await t.dispatchEvent('pointerup', { pointerId: 7, clientX: box.x + box.width, clientY: box.y + box.height / 2, isPrimary: true, pointerType: 'touch' });
  await tap('.wr-tb-attack');
} else {
  await page.keyboard.down('KeyD'); await page.waitForTimeout(900); await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyJ');
}
const x1 = (await st()).players[0].x;
console.log('walked', x0, '→', x1);
if (!(x1 > x0 + 0.5)) errors.push(`the hero did not walk right (${x0} → ${x1})`);
await shot('play-moved', 300);
// pause menu + sheets
if (phone) await tap('.wr-pause-btn'); else await page.keyboard.press('Escape');
await page.waitForSelector('.wr-menu'); await shot('pause', 300);
await tap('.wr-menu [data-act="settings"]'); await shot('settings', 400); await closeSheet();
await tap('.wr-menu [data-act="controls"]'); await shot('controls', 400); await closeSheet();
await tap('.wr-menu [data-act="bag"]'); await shot('play-bag', 2000); await closeSheet();
await tap('.wr-menu [data-act="report"]'); await shot('report', 400); await closeSheet();
await tap('.wr-menu [data-act="resume"]');
await page.waitForTimeout(300);
// the chapter: a bot plays this hero (the real session, the real HUD), speeding the clock in big steps
await page.evaluate(() => { const G = window.app.session.G; G.heroes[0].ctrl = 'bot'; window.app.speed = 4; });
let shotFight = false, shotBoss = false;
for (let i = 0; i < 200 && !shotFight; i++) { const s = await st(); if (s.phase === 'fight' && s.foes >= 2) { shotFight = true; await shot('play-fight', 800); } else await page.waitForTimeout(250); }
if (!FULL) await page.evaluate(() => window.gameEye.test.boss());
for (let i = 0; i < 240 && !shotBoss; i++) { if (await page.evaluate(() => !!document.querySelector('.wr-bosses:not([hidden]) .wr-bossbar'))) { shotBoss = true; await shot('play-boss', 1500); } else await page.waitForTimeout(250); }
if (!FULL) await page.evaluate(() => window.gameEye.test.win());
await page.waitForFunction(() => window.gameEye.state().screen === 'results', null, { timeout: 60000 });
await shot('results', 2500);
await page.evaluate(() => { document.getElementById('ui').scrollTop = 99999; }); await shot('results-end', 300);   // R9: no rating any more
await tap('.wr-results-foot [data-act="next"]');
await page.waitForFunction(() => window.gameEye.state().screen === 'story');
await shot('outro', 2500);
// R7: the closing scene asks its choices with a price — skip to each card and take the first option, until the map
for (let k = 0; k < 8 && (await st()).screen !== 'map'; k++) {
  if (await page.locator('.wr-cx .wr-cx-opt').count()) await page.locator('.wr-cx .wr-cx-opt').first().click();
  else if (await page.locator('[data-act="skip"]').count()) await tap('[data-act="skip"]');
  await page.waitForTimeout(700);
}
await page.waitForFunction(() => window.gameEye.state().screen === 'map');
await shot('map-after', 1500);
// local co-op join
await page.evaluate(() => window.app.go('join'));
await page.waitForFunction(() => window.gameEye.state().screen === 'join');
if (!phone) { await page.keyboard.press('KeyF'); await page.keyboard.press('KeyK'); }
else await tap('[data-join="touch"]');
await shot('join', 1500);
await page.evaluate(() => window.app.go('heroes')); await shot('heroes', 2000);
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors');
await b.close();
process.exit(errors.length ? 1 : 0);
