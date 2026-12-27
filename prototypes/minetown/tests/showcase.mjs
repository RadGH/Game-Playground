// Mine Town: staged scenes for the look pass (not a test of rules): a steam-era line with every haulage piece running,
// the hot deep with its machines, and the whole town by day and by night. Desktop and phone pictures in shots/<tag>/.
//   node prototypes/minetown/tests/showcase.mjs [--base http://localhost:8401] [--only phone|desktop] [--out r0]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', arg('--out', 'r0')); mkdirSync(OUT, { recursive: true });
const errors = [];
/** Runs in the page: builds the scenes straight into the simulation. */
function stage() {
  const A = window.gameEye.app, sim = A.sim, S = sim.S, K = sim.K, D = sim.D, W = 144, G = 16, at = (x, y) => y * W + x;
  const t = S.town; t.coins = 1e6; for (const k of Object.keys(t.stock)) t.stock[k] = 300; for (const p of D.town.projects) t.built[p.key] = 1; t.upg = { pick: 4, bag: 3, lamp: 2, boots: 2, canary: 1, vest: 1 };
  const fill = (x0, y0, x1, y1, rock) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = at(x, y); S.tile[c] = rock; S.rock0[c] = rock; S.ore[c] = 0; S.fluid[c] = 0; S.ftype[c] = 0; S.gas[c] = 0; S.struct[c] = 0; S.back[c] = 0; S.seen[c] = 1; } };
  const open = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { S.tile[at(x, y)] = 0; S.seen[at(x, y)] = 1; } };
  const put = (k, x, y, d = 1) => sim.act('place', k, at(x, y), d), ore = (x, y, g) => { S.ore[at(x, y)] = D.good[g].id + 1; }, lump = (g, x, y, n = 1) => { for (let i = 0; i < n; i++) K.spawn(D.good[g].id, at(x, y)); };
  // ---- scene A: a steam line under the yard (rows 28-40)
  fill(54, 17, 90, 44, 6); for (let x = 54; x <= 90; x++) for (let y = 17; y <= 24; y++) { S.tile[at(x, y)] = S.rock0[at(x, y)] = y < 21 ? 1 : 4; } for (let x = 54; x <= 90; x++) for (let y = 39; y <= 41; y++) S.tile[at(x, y)] = S.rock0[at(x, y)] = 5;
  for (const [x, y, g] of [[56, 30, 'copper'], [57, 30, 'copper'], [56, 31, 'copper'], [58, 36, 'coal'], [59, 36, 'coal'], [60, 36, 'coal'], [86, 33, 'iron'], [87, 33, 'iron'], [87, 34, 'iron'], [85, 28, 'copper'], [62, 26, 'coal'], [63, 26, 'coal'], [80, 43, 'iron'], [81, 43, 'iron']]) ore(x, y, g);
  const sx = 70; open(sx, G, sx, 37);                                    // the hoist shaft beside the depot
  put('engine', sx - 1, G - 1); put('hoist', sx, G - 1, 1); for (let y = G; y <= 37; y++) put('wire', sx, y);
  open(sx - 2, G, sx - 2, 36); for (let y = G; y <= 36; y++) put('ladder', sx - 2, y);   // the ladder way
  open(58, 36, 84, 37); open(58, 35, 66, 35);                            // the main level, two high
  for (let x = 71; x <= 79; x++) put('belt', x, 37, -1);                  // a belt bringing lumps to the shaft foot
  put('hopper', 80, 36); sim.act('remove', at(75, 37)); put('sorter', 75, 37, -1); put('belt', 80, 37, -1);
  open(80, 30, 84, 35); for (let i = 0; i < 4; i++) put('chute', 84 - i, 31 + i, -1);     // a stope with a chute down to the hopper
  open(75, 38, 75, 38); open(72, 39, 78, 39); put('engine', 75, 39); for (const x of [74, 76]) put('wire', x, 39); put('wire', 75, 38);   // an engine fed by the sorter
  for (let x = 60; x <= 65; x++) put('rail', x, 37); put('tip', 66, 37, 1); put('cart', 61, 37); open(67, 37, 69, 37);
  for (const x of [60, 64, 74, 78, 82]) put('lantern', x, 36); put('torch', 82, 31); for (const x of [61, 66]) put('prop', x, 35);
  open(58, 38, 59, 39); for (const c of [at(58, 39), at(59, 39), at(58, 38)]) { S.fluid[c] = 8; S.ftype[c] = 1; S.wact.add(c); } sim.act('remove', at(59, 37)); put('pump', 59, 37); for (let y = 30; y <= 36; y++) { open(57, y, 57, y); put('pipe', 57, y); } put('pipe', 58, 36); put('pipe', 59, 36); put('pipe', 60, 36); put('wire', 61, 36); put('wire', 62, 36); put('fan', 68, 35); open(68, 35, 68, 35);
  for (let x = 62; x <= 69; x++) put('wire', x, 36);
  lump('copper', 83, 30, 6); lump('coal', 82, 30, 5); lump('iron', 81, 30, 5); lump('coal', 75, 39, 2); lump('iron', 60, 37, 5); lump('stone', 62, 36, 3); lump('copper', 72, 36, 3);
  S.stats.dug = 400; S.stats.delivered = 300; t.filled = 9; S.miner.x = 73.5; S.miner.y = 37; S.miner.bag = [D.good.copper.id, D.good.coal.id, D.good.coal.id]; S.miner.bagW = 3;
  // ---- scene B: the hot deep (rows 190-200)
  const by = 16 + 176; fill(50, by - 6, 92, by + 8, 9); for (let x = 50; x <= 92; x++) for (let y = by + 5; y <= by + 8; y++) S.tile[at(x, y)] = S.rock0[at(x, y)] = 10;
  open(56, by, 84, by + 1); for (const [x, y, g] of [[58, by - 1, 'gold'], [59, by - 1, 'gold'], [63, by - 2, 'ruby'], [64, by - 1, 'ruby'], [70, by - 1, 'quartz'], [71, by - 1, 'quartz'], [71, by - 2, 'quartz'], [77, by + 2, 'heartstone'], [78, by + 2, 'heartstone'], [82, by - 1, 'silver'], [83, by - 1, 'silver']]) ore(x, y, g);
  open(86, by - 2, 90, by + 1); for (let y = by - 1; y <= by + 1; y++) for (let x = 87; x <= 90; x++) { S.fluid[at(x, y)] = 8; S.ftype[at(x, y)] = 2; } S.tile[at(86, by)] = S.tile[at(86, by + 1)] = 9; S.tile[at(85, by)] = 9; S.tile[at(85, by + 1)] = 9; S.tile[at(86, by - 1)] = 9; S.tile[at(86, by - 2)] = 9;
  put('generator', 57, by + 1); lump('coal', 57, by + 1, 6); put('wire', 57, by); for (let x = 58; x <= 80; x++) put('wire', x, by);
  put('cooler', 66, by + 1); put('tube', 60, by + 1); put('rig', 74, by + 1, 1); put('borer', 80, by + 1, 1); for (const x of [62, 68, 72, 78]) put('elamp', x, by);
  put('beltlift', 64, by + 1, 1); put('beltlift', 64, by, 1); for (let x = 61; x <= 63; x++) put('belt', x, by + 1, -1);
  lump('gold', 63, by + 1, 3); lump('ruby', 62, by + 1, 2); lump('quartz', 70, by + 1, 4); lump('heartstone', 76, by + 1, 2);
  A.view.setSim(sim); A.hud.sig = ''; A.advance(6);
}
for (const tag of (arg('--only') ? [arg('--only')] : ['desktop', 'phone'])) {
  const phone = tag === 'phone', browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 }); ctx.setDefaultTimeout(150000);
    const page = await ctx.newPage(), shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.jpg`), type: 'jpeg', quality: 86 });
    page.on('pageerror', e => errors.push(`${tag}: ${String(e.stack || e).slice(0, 600)}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|rgs|api|fonts/i.test(m.text())) errors.push(`${tag}: ${m.text().slice(0, 400)}`); });
    await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.removeItem('minetown.game'); localStorage.setItem('minetown.settings', JSON.stringify({ sound: 'off', quality: 'high', told: { creak: 1, cavein: 1, knock: 1, wreck: 1, bagfull: 1, gasblast: 1, shatter: 1, ladders: 1, gasnear: 1, waternear: 1, lavanear: 1 } })); });
    await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/minetown/`, { timeout: 120000, waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 });
    await page.evaluate(() => window.gameEye.app.act('newgame')); await page.waitForFunction(() => window.gameEye.state().mode === 'play');
    await page.evaluate(stage); await page.waitForTimeout(1500);
    const look = async (x, y, zoom, name, wait = 900) => { await page.evaluate(([x, y, z]) => { const v = window.gameEye.app.view; v.cam.free = true; v.cam.x = x; v.cam.y = y; v.cam.zoom = z; }, [x, y, zoom]); await page.waitForTimeout(wait); await shot(name); };
    await look(phone ? 74 : 71, phone ? 35 : 33, phone ? 40 : 44, 'show-steam-line', 2500);
    await look(phone ? 63 : 64, 36, phone ? 44 : 60, 'show-rail-pump');
    // every kind of piece answers a tap with its card (and none of them throws)
    const cards = await page.evaluate(() => { const A = window.gameEye.app, S = A.sim.S, out = []; const seenKinds = new Set(); for (let c = 0; c < S.struct.length; c++) { const k = S.struct[c] || (S.back[c] ? 100 + S.back[c] : 0); if (!k || seenKinds.has(k)) continue; seenKinds.add(k); A.hud.inspect(c); out.push(document.querySelector('[data-card] b')?.textContent || '?'); } const k = S.carts[0]; if (k) { A.hud.inspect(k.y * 144 + Math.floor(k.x)); out.push(document.querySelector('[data-card] b')?.textContent); } A.hud.inspect(70 + 144 * 15); return out; });
    console.log(tag, 'cards:', cards.join(', ')); await page.waitForTimeout(300); await shot('show-card-hoist'); await page.evaluate(() => window.gameEye.app.hud.inspect(-1));
    const ms = await page.evaluate(() => { const f = [...window.gameEye.app.frames].slice(-240).sort((a, b) => a - b); return [f[f.length >> 1], f[Math.floor(f.length * 0.95)]].map(v => Math.round(v * 10) / 10); }); console.log(tag, 'frame ms (usual, slow) in the steam line:', ms.join(', '));
    await look(phone ? 68 : 71, 192, phone ? 40 : 50, 'show-deep', 2000);
    await look(phone ? 86 : 84, 192, phone ? 44 : 56, 'show-lava');
    await look(phone ? 72 : 72, 12, phone ? 30 : 34, 'show-town-day', 1500);
    await look(40, 11, phone ? 30 : 34, 'show-town-left'); await look(104, 11, phone ? 30 : 34, 'show-town-right');
    await page.evaluate(() => { const A = window.gameEye.app; A.sim.S.time += A.tuning.dayLength * 0.62; }); await look(72, 12, phone ? 30 : 34, 'show-town-night', 1500);
    await look(104, 11, phone ? 30 : 34, 'show-town-night-right'); await look(70, 22, phone ? 34 : 40, 'show-yard-night');
  } finally { await browser.close(); }
}
console.log(errors.length ? `ERRORS (${errors.length}):\n${errors.slice(0, 6).join('\n')}` : 'no page errors', '->', OUT);
process.exit(errors.length ? 1 : 0);
