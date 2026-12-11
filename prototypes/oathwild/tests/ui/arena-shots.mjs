// The arena in a real browser, the way a player gets there (since #296 the arena stands in Larkford): title → a new hero →
// worlds → New world → the Arena Court →
// the Bracket Board (tap / E) → Start Novice → the gates open, the wave panel and the edge markers → (dev: the wave
// falls) → … → Victory → a ? over the Arena Master → his gold "hand in" answer → the reward window (item icons; pick →
// card → Take; Take all — owner 2026-11-28, reports #139/#140); the Champions tab. Pictures + zero console errors.
//   node prototypes/oathwild/tests/ui/arena-shots.mjs [--phone] [--base http://localhost:8401]   (needs oathwild-dev)
// Pictures: prototypes/oathwild/shots/arena/<desktop|phone>-*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const phone = process.argv.includes('--phone');
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/arena/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const tag = phone ? 'phone' : 'desktop';
// 90 s: software drawing on the VM is slow under load (tools/walk-screens.mjs allows the same)
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 90000 });
const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const arena = () => page.evaluate(() => window.app.arena);
const send = m => page.evaluate(x => window.app.net.send(x), m);
const offScreen = () => page.evaluate(() => [...document.querySelectorAll('#hud .arena-panel, .ow-win')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1); }).map(e => e.className));
try {
  await page.goto(`${base}/prototypes/oathwild/?lite`);
  await screen('title'); await tap('[data-act="play"]'); await screen('chars');
  await tap('[data-act="new"]'); await screen('creator');
  await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
  await page.fill('#scr-creator-name-in', 'Arena' + Math.floor(Math.random() * 900));
  await tap('[data-go="attributes"]'); await page.waitForTimeout(400); await tap('[data-act="next"]'); await screen('worlds'); log('worlds');
  await page.waitForTimeout(600); await shot('1-worlds');
  await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await page.waitForTimeout(300); await shot('2-new-world'); await tap('[data-make]');
  await screen('play'); log('play');
  await page.waitForFunction(() => window.gameEye.state().me && window.app.worldView?.arena, null, { timeout: 90000 });
  await page.evaluate(() => { const b = window.app.W.arena.board; window.app.net.send({ t: 'devTp', x: b[0] - 4, z: b[1] - 6 }); });
  await page.waitForTimeout(5000); await shot('3-court');
  // the board stands by the gate: walk there by tapping/using it (the play screen's own path), else E near it
  await page.evaluate(() => { const b = window.app.arenaUi.spots()[0]; window.app.net.send({ t: 'devTp', x: b.x - 2, z: b.z + 2 }); });
  // wait for the hop to land (software drawing here can take seconds a frame), not a fixed time: the hero starts at the
  // shrine, so checking too early reads the shrine (2026-11-27)
  await page.waitForFunction(() => { const b = window.app.arenaUi.spots()[0], m = window.gameEye.state().me; return m && Math.hypot(m.x - b.x, m.z - b.z) < 4; }, null, { timeout: 30000 });
  await page.waitForTimeout(600);
  const it = await page.evaluate(() => window.app.play.S.interact?.kind);
  if (it !== 'arena') errors.push(`the board is not the thing to use next to it (${it})`);
  if (phone) await tap('.hud-prompt'); else { await page.mouse.click(640, 400); await page.keyboard.press('KeyE'); }
  await page.waitForSelector('.win-arena', { timeout: 10000 }); log('board'); await page.waitForTimeout(600); await shot('4-board');
  await tap('.win-arena [data-tab="champions"]'); await page.waitForSelector('.ar-rank'); await page.waitForTimeout(800); await shot('5-ladder');
  await tap('.win-arena [data-tab="brackets"]'); await page.waitForSelector('.ar-card');
  await tap('.ar-card[data-pick="b1"]'); await tap('.win-arena [data-act="start"]'); log('start');
  await page.waitForFunction(() => window.app.arena?.state === 'gather', null, { timeout: 10000 }); await page.waitForTimeout(1500); await shot('6-gather');
  await page.waitForFunction(() => window.app.arena?.state === 'wave' && window.app.arena.foes?.length, null, { timeout: 30000 }); await page.waitForTimeout(2500); await shot('7-wave');
  for (let w = 0; w < 5; w++) {
    for (let k = 0; k < 12 && (await arena())?.state === 'wave'; k++) { await send({ t: 'devArena', clear: true }); await page.waitForTimeout(1200); }
    const s = (await arena())?.state; log(`wave ${w + 1} → ${s}`);
    if (s === 'breather' && w === 0) await shot('8-breather');
    if (s === 'won' || s === 'idle') break;
    await page.waitForFunction(() => window.app.arena?.state === 'wave', null, { timeout: 30000 }).catch(() => {});
  }
  await page.waitForTimeout(800); await shot('9-won');
  // the reward is handed in at the Arena Master (owner 2026-11-28): a ? over his head, a gold answer, one window
  await page.waitForFunction(() => (window.app.arena?.rewards || []).length, null, { timeout: 20000 }); log('reward waits');
  await page.evaluate(() => { const m = window.app.arena.master; window.app.net.send({ t: 'devTp', x: m[0] + 1.5, z: m[1] + 1.5 }); });
  await page.waitForTimeout(1500);
  const mark = await page.evaluate(() => window.app.play?.S?.npcs?.find(n => n.id === 'arena_master')?.mark || '');
  if (mark !== '?') errors.push(`the Arena Master shows "${mark}" over his head, not ?`);
  if (await page.evaluate(() => { const c = window.app.W.arena.centre, v = new window.app.view.camera.position.constructor(); return (window.app.worldView?.root?.getObjectsByProperty?.('name', 'chest-epic') || []).filter(o => { o.getWorldPosition(v); return Math.hypot(v.x - c[0], v.z - c[1]) < 90; }).length; })) errors.push('a chest is still drawn in the court');
  await page.evaluate(() => window.app.act('talk', { npc: 'arena_master' }));
  await page.waitForSelector('.ow-talk [data-opt="arena-claim"]', { timeout: 10000 }); await page.waitForTimeout(500); await shot('10-hand-in');
  await tap('.ow-talk [data-opt="arena-claim"]');
  await page.waitForSelector('.win-arena-reward .ow-wcell[data-pick]', { timeout: 10000 }); await page.waitForTimeout(800); await shot('11-reward');
  const bag0 = await page.evaluate(() => window.app.me.char.bag.length);
  // pick an item → its card in the pane → Take (owner: icons you click for the description, not a wall of text)
  await tap('.win-arena-reward .ow-wcell[data-pick]'); await page.waitForTimeout(700);
  if (!await page.$('.win-arena-reward .ow-pick-card')) errors.push('picking an item did not show its card');
  await shot('12-picked');
  await tap('.win-arena-reward [data-commit]'); await page.waitForTimeout(1200);
  const bagT = await page.evaluate(() => window.app.me.char.bag.length);
  if (bagT !== bag0 + 1) errors.push(`Take put ${bagT - bag0} items in the bag, not 1`);
  await tap('.win-arena-reward [data-act="all"]'); await page.waitForTimeout(1500);
  const bag1 = await page.evaluate(() => window.app.me.char.bag.length);
  if (bag1 <= bagT) errors.push(`Take all put nothing in the bag (${bagT} → ${bag1})`);
  await page.waitForTimeout(800);
  if ((await page.evaluate(() => window.app.arena?.rewards || [])).length) errors.push('a reward still waits after Take all');
  const off = await offScreen(); if (off.length) errors.push('off screen: ' + off.join(', '));
  log('done');
} catch (e) { console.log('FAILED', e.message); errors.push('FAILED ' + e.message); await shot('fail').catch(() => {}); }
console.log('console errors:', errors.length); for (const e of errors.slice(0, 15)) console.log('  ', e.slice(0, 300));
await browser.close();
process.exit(errors.length ? 1 : 0);
