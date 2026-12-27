// Dig and Haul: staged scenes for the look pass (game-standards 16.1), on a desktop and a phone: a working rig in the
// Loam with a transfer between two lifts, gravel coming down in the Gravel Beds, decks and chutes over wet clay, a
// tube line through the Hot Rock, a cavern in the Hollows, and HQ at its last stage. The scenes are set up through the
// simulation (the same pieces and rules as play), then left to run a few seconds before the picture.
//   node prototypes/dighaul/tests/showcase.mjs [--only desktop|phone] [--scene loam,gravel,clay,hot,hollows,hq] [--out r0]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', arg('--out', 'r0')); mkdirSync(OUT, { recursive: true });
const want = arg('--scene', 'loam,gravel,clay,hot,hollows,hq').split(',');
const errors = [];

/** Runs in the page: build one scene. */
function stage(name) {
  const A = window.gameEye.app, sim = A.sim, S = sim.S, D = sim.D, W = 44, G = 8;
  const c = (x, y) => y * W + x, R = k => D.rockId[k], L = k => D.lumpId[k];
  Object.assign(S.hq.up, { breaker: 1, cutter: 1, sorter: 1, splitter: 1, tube: 1, heavy: 1, thrust: 2, plough: 1, charges: 1, lamp: 1, scanner: 2, aerial: 2, relay: 2, liftlen: 0 }); S.hq.credits = 99999; S.sig.fill(1);
  const carve = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { S.tile[c(x, y)] = 0; S.ore[c(x, y)] = 0; sim.rig.refresh(c(x, y)); } };
  const fill = (x0, y0, x1, y1, rock, ore, n = 4) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { S.tile[c(x, y)] = R(rock); S.base[c(x, y)] = R(rock); S.ore[c(x, y)] = ore ? L(ore) : 0; S.rich[c(x, y)] = ore ? n : 0; sim.rig.refresh(c(x, y)); } };
  const put = (key, x, y, dir = 1) => { const ok = sim.act('place', key, c(x, y), dir); S.sig.fill(1); return ok; };
  const drop = (x, y, kind, n = 1) => { for (let k = 0; k < n; k++) sim.spawn((y * 3 + ((k / 3) | 0) % 3) * 132 + x * 3 + (k % 3), L(kind)); };
  const at = (x, y, head = 0, dx = 1) => { const m = S.m; m.x = m.fx = x; m.y = m.fy = y; m.p = 1; m.mode = 'idle'; m.head = head; m.dx = dx; m.heat = 0; };
  const see = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) S.seen[c(x, y)] = 1; };
  if (name === 'loam') {
    // a seam on the left, a belt under it, a hopper feeding a lift, a transfer to a second lift, a belt home; a chute catches a spill
    see(8, G, 24, G + 14); carve(10, G + 9, 18, G + 9); carve(19, G + 4, 19, G + 9); carve(20, G - 1, 20, G + 4); carve(10, G + 8, 13, G + 8); carve(14, G + 6, 17, G + 8);
    for (let x = 10; x <= 18; x++) put('belt', x, G + 9, 1);
    for (let y = G + 9; y >= G + 4; y--) { put('lift', 19, y, 1); }
    for (let y = G + 4; y >= G - 1; y--) put('lift', 20, y, 1);
    put('hopper', 15, G + 7); put('chute', 14, G + 8, 1); put('lamp', 12, G + 8); put('lamp', 17, G + 6); put('rail', 18, G + 9); put('rail', 18, G + 8); put('relay', 16, G + 6);
    fill(11, G + 7, 13, G + 7, 'soil', 'copper', 5); fill(14, G + 5, 16, G + 5, 'soil', 'coal', 5);
    drop(15, G + 6, 'coal', 9); drop(14, G + 6, 'copper', 6); drop(11, G + 8, 'copper', 6); drop(12, G + 8, 'copper', 5); drop(16, G + 6, 'coal', 6);
    at(10, G + 8, 0, 1); S.hq.level = 3; A.advance(7);
  } else if (name === 'gravel') {
    const y = G + 34; see(6, y - 8, 28, y + 6); fill(8, y - 6, 26, y + 4, 'shale'); fill(12, y - 6, 15, y - 1, 'gravel'); fill(20, y - 4, 23, y - 2, 'shale', 'iron', 5); fill(9, y - 3, 10, y - 1, 'stone'); fill(17, y - 6, 18, y - 5, 'shale', 'quartz', 4);
    carve(9, y, 25, y); carve(16, y - 1, 25, y - 1); carve(24, y - 6, 25, y - 1);
    for (let x = 9; x <= 23; x++) put(x === 19 ? 'sorter' : 'belt', x, y, 1);
    for (let yy = y; yy >= y - 5; yy--) put('lift', 24, yy, 1);
    carve(19, y + 1, 19, y + 3); put('lamp', 17, y - 1); put('lamp', 22, y - 1); put('relay', 25, y - 3);
    drop(21, y - 1, 'iron', 7); drop(22, y - 1, 'iron', 5); drop(20, y - 1, 'quartz', 4);
    at(11, y, 1, 1); A.advance(0.2); carve(12, y, 15, y); for (let x = 12; x <= 15; x++) put('belt', x, y, 1);
    for (let x = 12; x <= 15; x++) S.falls.push({ c: c(x, y - 1), at: S.tick + 2 + (x - 12) * 6 });
    A.advance(2.6);
  } else if (name === 'clay') {
    const y = G + 62; see(6, y - 8, 30, y + 7); fill(7, y - 7, 29, y + 6, 'clay'); fill(9, y - 6, 12, y - 4, 'bluestone'); fill(14, y - 5, 18, y - 3, 'clay', 'silver', 5); fill(24, y + 2, 27, y + 4, 'bluestone'); fill(21, y - 6, 23, y - 5, 'clay', 'quartz', 4);
    carve(10, y - 2, 22, y); carve(23, y - 6, 24, y); carve(13, y + 1, 16, y + 3);
    for (let x = 14; x <= 18; x++) put('deck', x, y - 2);
    put('chute', 19, y - 2, 1); put('chute', 20, y - 1, 1); for (let x = 21; x <= 22; x++) put('belt', x, y, 1);
    for (let yy = y; yy >= y - 5; yy--) put('lift', 23, yy, 1); put('hopper', 21, y - 1); put('lamp', 12, y - 2); put('lamp', 22, y - 2); put('relay', 24, y - 2);
    drop(15, y - 3, 'silver', 6); drop(16, y - 3, 'silver', 5); drop(17, y - 3, 'silver', 6); drop(18, y - 3, 'silver', 3); drop(11, y, 'silver', 5); drop(12, y, 'quartz', 4); drop(10, y, 'iron', 3);
    for (let i = 0; i < S.lrest.length; i++) if (S.lk[i] && ((i / 132) | 0) >= (y * 3)) S.lrest[i] = 60 + (i % 5) * 16;
    at(13, y - 2 + 2, 0, 1); A.advance(1.4);
  } else if (name === 'hot') {
    const y = G + 90; see(6, y - 8, 30, y + 7); fill(7, y - 7, 29, y + 6, 'basalt'); fill(10, y - 5, 13, y - 3, 'hotrock'); fill(17, y + 1, 21, y + 3, 'hotrock'); fill(15, y - 6, 19, y - 4, 'basalt', 'gold', 5); fill(22, y - 3, 24, y - 2, 'basalt', 'ruby', 4); fill(8, y + 1, 10, y + 2, 'basalt', 'lodestone', 4);
    for (let yy = y - 7; yy <= y + 6; yy++) for (let x = 7; x <= 29; x++) { let hot = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) <= 3 && S.tile[c(x + dx, yy + dy)] === R('hotrock')) hot = 1; S.hot[c(x, yy)] = hot; }
    carve(9, y - 2, 25, y); carve(26, y - 7, 26, y);
    for (let x = 10; x <= 14; x++) put('belt', x, y, 1);
    for (let x = 15; x <= 25; x++) put('tube', x, y, 0); for (let yy = y; yy >= y - 6; yy--) put('tube', 26, yy, 3);
    put('lamp', 23, y - 2); put('relay', 24, y - 1); put('deck', 15, y - 2); put('deck', 16, y - 2);
    S.objs.get(c(12, y)).burnt = true; S.objs.get(c(13, y)).wear = 20;
    drop(10, y - 1, 'gold', 6); drop(11, y - 1, 'lodestone', 4); drop(14, y - 1, 'gold', 5); drop(17, y - 1, 'gold', 6); drop(18, y - 1, 'ruby', 3); drop(22, y - 1, 'ruby', 4);
    at(20, y - 1, 2, -1); S.m.heat = 62; A.advance(2.5);
  } else if (name === 'hollows') {
    const y = G + 124; see(4, y - 10, 34, y + 8); fill(5, y - 9, 33, y + 7, 'crystal');
    for (let yy = y - 7; yy <= y + 4; yy++) for (let x = 8; x <= 30; x++) { const dx = (x - 19) / 11, dy = (yy - (y - 1.5)) / 6; if (dx * dx + dy * dy < 1 + Math.sin(x * 1.7 + yy) * 0.12) carve(x, yy, x, yy); }
    fill(12, y - 8, 16, y - 7, 'crystal', 'starglass', 5); fill(22, y - 8, 25, y - 8, 'crystal', 'starglass', 4); fill(27, y - 2, 29, y, 'crystal', 'ruby', 4); fill(9, y + 1, 11, y + 3, 'crystal', 'gold', 5); fill(17, y + 4, 21, y + 5, 'crystal', 'starglass', 5);
    for (let x = 11; x <= 20; x++) put('deck', x, y - 3); put('chute', 21, y - 3, 1); put('chute', 22, y - 2, 1); put('hopper', 23, y); for (let x = 24; x <= 26; x++) put('belt', x, y + 1, 1);
    for (let yy = y + 1; yy >= y - 6; yy--) put('tube', 27, yy, 3); for (let yy = y - 3; yy >= y - 7; yy--) put('rail', 11, yy);
    put('lamp', 14, y - 4); put('lamp', 24, y - 1); put('relay', 18, y - 4);
    drop(13, y - 4, 'starglass', 6); drop(15, y - 4, 'starglass', 5); drop(19, y - 4, 'starglass', 4); drop(22, y - 3, 'starglass', 2); drop(16, y + 3, 'ruby', 5); drop(14, y + 3, 'gold', 6); drop(20, y + 3, 'starglass', 4);
    at(16, y - 5, 2, 1); S.m.fuel = 5; A.advance(1.2); A.sim.setInput(0, -1); A.advance(0.25);
  } else if (name === 'hq') {
    S.hq.level = 6; for (let x = 15; x <= 20; x++) put('belt', x, G - 1, 1); drop(15, G - 2, 'gold', 5); drop(17, G - 2, 'starglass', 4); drop(19, G - 2, 'ruby', 3); at(22, G - 3, 2, -1); A.advance(1.5);   // (the machine is parked up on the cabin roof so the picture frames HQ)
  }
  S.sig.fill(1); A.view.setSim(sim); A.view.follow(); A.hud.sig = '';
}

for (const tag of (arg('--only') ? [arg('--only')] : ['desktop', 'phone'])) {
  const phone = tag === 'phone', browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${tag}: ${String(e.stack || e).slice(0, 400)}`));
    await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('dighaul.settings', JSON.stringify({ sound: 'off', quality: 'high', told: new Proxy({}, { get: () => 1 }) })); });
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/dighaul/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
    for (const name of want) {
      await page.evaluate(() => { localStorage.removeItem('dighaul.game'); const A = window.gameEye.app; A.settings.told = new Proxy({}, { get: () => 1, set: () => true }); A.act('newgame', { seed: 5 }); });
      await page.waitForFunction(() => window.gameEye.state().mode === 'play'); await page.waitForTimeout(300);
      await page.evaluate(stage, name); await page.waitForTimeout(1800);
      await page.screenshot({ path: join(OUT, `scene-${tag}-${name}.jpg`), type: 'jpeg', quality: 88 }); console.log('shot', tag, name);
      await page.evaluate(() => window.gameEye.app.act('title')); await page.waitForTimeout(200);
    }
  } catch (e) { errors.push(`${tag}: ${String(e.stack || e).slice(0, 500)}`); }
  finally { await browser.close(); }
}
for (const e of errors) console.log('ERROR', e);
process.exit(errors.length ? 1 : 0);
