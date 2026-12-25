// R0 browser check: the real page on a desktop and a phone, played the way a person would — start a settlement, drag a
// Dig box and confirm it, paint a room with Paint and furnish, tap a settler, open the lists, answer a story — with zero
// console errors; pictures in shots/r0/. Then the card picture (shots/r0/card-1280x800.png): a lively town.
//   node prototypes/cairnhollow/tests/r0-look.mjs [--only desktop|phone|card]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '..', 'shots', 'r0'); mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:8401', only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const cardTown = readFileSync(join(HERE, 'card-town.js'), 'utf8');
const results = [];
const check = (name, ok, more = '') => { results.push([name, ok, more]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? ' — ' + more : ''}`); };
const browser = await chromium.launch();

async function session(kind) {
  const phone = kind === 'phone', W = phone ? 390 : 1280, H = phone ? 844 : 800;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|fonts\.g/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGE ' + String(e.stack || e).slice(0, 500)));
  await page.goto(`${BASE}/prototypes/cairnhollow/`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  const state = () => page.evaluate(() => window.gameEye.state());
  // a story card that arrived on its own is answered (its first choice) so it does not cover the next step
  const clearStories = () => page.evaluate(async () => { const a = window.gameEye.app; for (const c of a.mirror.cards.slice()) await a.host.command({ type: 'choose', card: c.id, choice: c.choices.find(x => x.ok).id }); a.windows.closeAll(); a.settings.autopause = false; await new Promise(r => setTimeout(r, 300)); a.windows.closeAll(); });
  const shot = async (n) => page.screenshot({ path: join(OUT, `${kind}-${n}.png`) });
  const press = async (sel) => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); await page.waitForTimeout(350); };
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 90000 });
  await page.waitForTimeout(1500); await shot('01-title');
  // a new settlement, the way a player starts one
  await press('[data-t="new"]'); await page.waitForTimeout(1800); await shot('02-new');
  check(`${kind}: all three peoples can be chosen`, await page.locator('.ch-race:disabled').count() === 0 && await page.locator('.ch-race').count() === 3);
  await page.locator('[data-setname]').fill('Ironvale');
  await press('[data-start]');
  await page.waitForFunction(() => window.gameEye.state().mode === 'play' && !window.gameEye.state().loading, null, { timeout: 60000 });
  await page.waitForTimeout(2500); await shot('03-play');
  check(`${kind}: a new settlement starts with seven settlers`, (await state()).people === 7);
  // dig: open the drawer, pick Dig, go to the ground level, mark a box over the mountain face
  await press('[data-bar="dig"]'); await shot('04-dig-drawer');
  await press('[data-tool="dig"]');
  await page.evaluate(ph => { const a = window.gameEye.app, w = a.mirror.g.spots.wagon; a.setLevel(5); const r = a.view.rig; r.tx = (w % 40) * 2 + 1; r.tz = (Math.floor(w / 40) % 40) * 2 - 12; r.dist = ph ? 40 : 34; r.yaw = 0; r.pitch = 1.1; a.view.place(); }, phone);
  await page.waitForTimeout(800);
  // the screen point of a cell (so the drag lands on the mountain whatever the valley looks like)
  const screenOf = (dx, dz, h = 1.7) => page.evaluate(([dx, dz, h]) => { const a = window.gameEye.app, M = a.mirror, w = M.g.spots.wagon, W = 40, D = 40, G = 5; const wx = w % W; let z = Math.floor(w / W) % D; while (z > 0 && !M.g.mat[(G * D + z) * W + wx]) z--; window.__faceZ ??= z; z = window.__faceZ; const v = new a.THREE.Vector3((wx + dx) * 2 + 1, G * 3 + h, (z - dz) * 2 + 1).project(a.view.camera); const r = a.view.renderer.domElement.getBoundingClientRect(); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height]; }, [dx, dz, h]);
  const [ax, ay] = await screenOf(phone ? -2 : -3, 0), [bx, by] = await screenOf(phone ? 2 : 3, phone ? 3 : 4);
  console.log('   dig drag', Math.round(ax), Math.round(ay), '→', Math.round(bx), Math.round(by));
  if (phone) { await page.touchscreen.tap(ax, ay); await page.waitForTimeout(300); await page.touchscreen.tap(bx, by); }
  else { await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 8 }); await page.mouse.up(); }
  await page.waitForTimeout(500); await shot('05-dig-box');
  const confirm = await page.locator('[data-cok]').isVisible();
  check(`${kind}: marking a box shows the confirm bar`, confirm);
  if (confirm) await press('[data-cok]');
  await page.waitForTimeout(400);
  const orders = await page.evaluate(() => window.gameEye.app.mirror.orders.filter(o => o.type === 'dig').length);
  check(`${kind}: the box became dig orders`, orders >= 12, `${orders} tiles`);
  await page.evaluate(() => window.gameEye.app.tools.set(null));
  // let them dig (fast), then paint a dormitory with Paint and furnish
  for (let i = 0; i < 25; i++) await page.evaluate(() => window.gameEye.app.host.step(150));
  const dug = await page.evaluate(() => window.gameEye.app.mirror.orders.filter(o => o.type === 'dig').length);
  check(`${kind}: the settlers dug it out`, dug < orders, `${orders - dug} of ${orders} dug`);
  await clearStories(); await press('[data-bar="rooms"]'); await shot('06-rooms-drawer'); await press('[data-closedrawer]');
  await clearStories(); await press('[data-bar="rooms"]').catch(() => {}); if (!(await page.locator('[data-tool="room:dormitory"]').isVisible())) await press('[data-bar="rooms"]'); await press('[data-tool="room:dormitory"]');
  const [cx, cy] = await screenOf(-2, 1, 0.05), [dx2, dy2] = await screenOf(1, 3, 0.05);
  console.log('   room drag', Math.round(cx), Math.round(cy), '→', Math.round(dx2), Math.round(dy2), JSON.stringify(await page.evaluate(async ([x, y]) => { const a = window.gameEye.app; const { pickCell } = await import('./js/client/controls.js'); const p = pickCell(a.view, a.mirror, x, y, a.level, a.terrain.cutY(), a.view.renderer.domElement); return { p, tool: a.tools.current()?.id, lvl: a.level, below: p && p.open >= 0 ? a.mirror.g.mat[p.open - 1600] : null, mat: p && a.mirror.g.mat[p.open] }; }, [cx, cy])));
  if (phone) { await page.touchscreen.tap(cx, cy); await page.waitForTimeout(300); await page.touchscreen.tap(dx2, dy2); }
  else { await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(dx2, dy2, { steps: 8 }); await page.mouse.up(); }
  await page.waitForTimeout(400); await shot('07-room-box');
  if (await page.locator('[data-cok]').isEnabled().catch(() => false)) await press('[data-cok]');
  await page.waitForTimeout(500);
  const rooms = await page.evaluate(() => window.gameEye.app.mirror.rooms.map(r => r.kind));
  check(`${kind}: a dormitory was painted`, rooms.includes('dormitory'), rooms.join(','));
  await page.evaluate(() => window.gameEye.app.tools.set(null));
  for (let i = 0; i < 12; i++) await page.evaluate(() => window.gameEye.app.host.step(150));
  await page.waitForTimeout(1500); await shot('08-dormitory');
  await clearStories();
  // tap a settler (where they are drawn on screen)
  await page.evaluate(() => { const a = window.gameEye.app, p = a.mirror.citizens().find(q => !q.sleeping) || a.mirror.citizens()[0], pos = a.people.posOf(p.id); if (pos) { a.view.rig.tx = pos[0]; a.view.rig.tz = pos[2]; a.view.place(); } });
  await page.waitForTimeout(600);
  const at = await page.evaluate(() => { const a = window.gameEye.app; for (const p of a.mirror.citizens()) { const pos = a.people.posOf(p.id); if (!pos) continue; const v = new a.THREE.Vector3(pos[0], pos[1] + 0.9, pos[2]).project(a.view.camera); const r = a.view.renderer.domElement.getBoundingClientRect(); const x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height; if (x > 40 && x < r.width - 90 && y > 160 && y < r.height - 140) return [x, y]; } return null; });
  if (at) { if (phone) await page.touchscreen.tap(at[0], at[1]); else await page.mouse.click(at[0], at[1]); }
  await page.waitForTimeout(2500);
  const card = await page.locator('.ch-inspect:not([hidden]) .ch-card-head h2').textContent().catch(() => null);
  check(`${kind}: tapping a settler opens their card`, !!card, card || 'no card');
  await shot('09-person');
  await page.evaluate(() => window.gameEye.app.inspect.close());
  await clearStories();
  for (const [bar, n] of [['people', '10-people'], ['defend', '11-defend'], ['town', '12-town']]) { await press(`[data-bar="${bar}"]`); await page.waitForTimeout(700); await shot(n); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  await page.evaluate(() => { window.gameEye.app.settings.autopause = true; });
  // a story arrives and is answered
  await page.evaluate(() => window.gameEye.app.host.command({ type: 'story', ev: 'migrants' }));
  await page.waitForSelector('.ch-story', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(900); await shot('13-story');
  const hadStory = await page.locator('[data-choice="all"]').count();
  if (hadStory) await press('[data-choice="all"]');
  await page.waitForTimeout(800);
  check(`${kind}: the newcomers story is answered and they arrive`, hadStory && (await state()).people >= 10, `${(await state()).people} people`);
  // the menu: Report a bug + Send a lag report are both there
  await press('[data-menu]'); await shot('14-menu');
  check(`${kind}: the ☰ menu has Report a bug and Send a lag report`, (await page.locator('[data-m="report"]').count()) === 1 && (await page.locator('[data-m="lag"]').count()) === 1);
  await page.keyboard.press('Escape');
  // the deep: look at a lower level
  await page.evaluate(() => { const a = window.gameEye.app; a.setLevel(3); });
  await page.waitForTimeout(1200); await shot('15-deep');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  check(`${kind}: no sideways scroll`, !wide);
  check(`${kind}: zero console errors`, errors.length === 0, errors.slice(0, 4).join(' | '));
  await ctx.close();
}

async function cardPicture() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/prototypes/cairnhollow/`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 90000 });
  await page.evaluate(async () => { const A = window.gameEye.app; await A.newValley({ seed: 4242, name: 'Cairnhollow' }); A.play(); A.settings.autopause = false; });
  await page.evaluate(cardTown);
  await page.waitForFunction(() => window.__cardReady, null, { timeout: 120000 });
  await page.evaluate(() => { window.gameEye.app.windows.closeAll(); document.getElementById('ui').style.visibility = 'hidden'; });
  await page.waitForTimeout(7000);
  await page.evaluate(() => window.gameEye.app.windows.closeAll());
  await page.screenshot({ path: join(OUT, 'card-1280x800.png') });
  check('card picture taken', true, 'shots/r0/card-1280x800.png');
  await ctx.close();
}

if (!only || only === 'desktop') await session('desktop');
if (!only || only === 'phone') await session('phone');
if (!only || only === 'card') await cardPicture();
await browser.close();
const bad = results.filter(r => !r[1]);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`);
process.exit(bad.length ? 1 : 0);
