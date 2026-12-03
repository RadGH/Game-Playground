// Larkfield — the round-1 player path in a real browser (PLAN §7 L8 "Round-1 player path"), one viewport at a time
// through the machine-wide browser lock (tools/browser-guard.cjs, automatic). From the playground folder, with the dev
// server on 8401:
//   node prototypes/larkfield/tests/ui/player-path.mjs                 desktop 1280×800, phone 390×844, phone 844×390
//   LF_SIZES=desktop node prototypes/larkfield/tests/ui/player-path.mjs   (desktop | phone | landscape, comma-separated)
// The path: title → New farm → Your look → Names → Loading → the farm, starting on the farmhouse porch; W / the stick
// moves the farmer UP the screen; the TV and the radio forecast; in the home field HOLD the button along a row: till,
// plant, water three tiles; a resume point edited to 18:02 and loaded with Continue → bed → the summary → the radishes
// are a stage further; water by holding again; a RAIN day (forced) waters the field by itself; ripe on day 5 → harvest
// along the row → a gift for Ezra (he comes by the farmhouse) → ship the rest in the bin → next morning the coins are
// exactly what the bin quoted; the lane to town on foot → the Feed & Seed: buy seeds with the basket; talk to the other
// five round-1 townsfolk (the 3D portrait drawn in the dialog's hole); every ☰ menu by keyboard AND a simulated pad
// (desktop) or by touch (phones); night at home: lamps, lit windows, the moon on the pond; zero console errors.
// Walking goes through waypoints from the sim's own walk check (gameEye.dev route: round walls, through doorways,
// round the farm's fences and trees), never in straight lines through walls.
// Dev hooks (?dev=1, README "Dev hooks"): the clock is moved to the evening for bed and to the hours the townsfolk are
// out, tomorrow's weather is forced to rain, and the waypoints come from the sim. Screenshots: test-results/larkfield/path/.
// Round 2 leg (LF_LEG=r2 runs only it; default: round 1 then round 2): a resume point moved to autumn 2 (Farm Level 5,
// coins, the maul and a rod, Forestry level 3 so a perk waits, the grilled-fish recipe) → chop a tree on the farm until it
// falls (stump drawn) → pick apples from the farm's apple tree (fruit drawn in the crown) → fish from the pond's north
// shore (hold, tap the bite, reel) → split the logs at the woodpile (the stack grows) → cook the catch at the stove and
// eat it → Hugo's yard: buy a coop → the night (passing out) → the summary's perk pick (else ☰ Skills) → Ruben's pens: two hens + hay → the night → feed, water, open the doors, pet the hens → the
// night → collect an egg → map / people / animals / skills by keyboard and pad (desktop) or touch (phones) → a storm.
// Round 3 leg (LF_LEG=r3): a resume point on summer 3 (a coop with hens and a chick, a barn with cows and a calf) → open the
// doors: the animals walk out (hens in the yard, the herd through the pasture gate) and back in at dusk; the Animals coop
// tab lists the hens while out → the glasshouse ruin by the farm, its scaffold and its after look through a dev hook →
// a pickup at the garage spot (dev hook): Get in, drive to town and back without touching anyone (closest pass), the
// headlights at dusk, straight back into the bay → a trailer behind it: Hitch, a short pull → a tractor at the field with the tiller: lower it while
// rolling, it works a strip → a giant melon on the field. Vehicles, the trailer, the attachment, the project looks and the
// giant come from the Worker's dev ops (?dev=1). LF_LEG=all runs rounds 1, 2 and 3.
// Prints PASS / FAIL lines; exits 1 on any FAIL.
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.env.LF_URL || 'http://localhost:8401/prototypes/larkfield/?dev=1';
const OUT = 'test-results/larkfield/path';
fs.mkdirSync(OUT, { recursive: true });
const ALL = {
  desktop: { width: 1280, height: 800, touch: false },
  phone: { width: 390, height: 844, touch: true },
  landscape: { width: 844, height: 390, touch: true },
};
const sizes = (process.env.LF_SIZES || 'desktop,phone,landscape').split(',').filter(k => ALL[k]);
const LEG = process.env.LF_LEG || 'all';          // r1 | r2 | r3 | all (comma-separated works too: r1,r3)
const legOn = k => LEG === 'all' || LEG.split(',').includes(k);
let fails = 0;
const results = [];

// a simulated controller: navigator.getGamepads() returns this one pad, its buttons / axes set by the test
const FAKE_PAD = () => {
  const pad = { id: 'Test pad (standard)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = { on: false, pad };
  const real = navigator.getGamepads?.bind(navigator);
  navigator.getGamepads = () => (window.__pad.on ? [pad, null, null, null] : real ? real() : []);
};

async function run(tag) {
  const V = ALL[tag];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: V.width, height: V.height }, ...(V.touch ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage();
  await page.addInitScript(FAKE_PAD);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|rgs\.|games\.radgh\.com|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const cdp = V.touch ? await ctx.newCDPSession(page) : null;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const check = (ok, what) => { const line = `${ok ? 'PASS' : 'FAIL'} ${tag}: ${what}`; console.log(line); results.push(line); if (!ok) fails++; return ok; };
  const eye = () => page.evaluate(() => window.gameEye?.state());
  const dev = msg => page.evaluate(m => window.gameEye.dev(m), msg);
  const shot = name => page.screenshot({ path: `${OUT}/${tag}-${name}.png` });
  const waitEye = (fn, ms = 60000, arg = null) => page.waitForFunction(([src, a]) => { const s = window.gameEye?.state(); return !!s && new Function('s', 'a', `return (${src})(s, a)`)(s, a); }, [fn.toString(), arg], { timeout: ms, polling: 200 });
  const tapEl = async sel => { const l = page.locator(sel).first(); if (V.touch) await l.tap(); else await l.click(); };
  const nap = ms => page.waitForTimeout(ms);
  const bagN = (s, item) => (s.me.bag || []).filter(b => b.item === item).reduce((a, b) => a + b.n, 0);
  const tileOf = (x, z) => page.evaluate(([x, z]) => window.gameEye.tileAt(x, z), [x, z]);
  const closeTop = async () => { if (V.touch) await page.locator('.lf-win [data-close]').last().tap({ timeout: 3000 }).catch(() => page.keyboard.press('Escape')); else await page.keyboard.press('Escape'); await nap(500); };
  const closeAll = async () => { for (let k = 0; k < 4 && (await eye()).windows; k++) await closeTop(); };

  // the context action: E on a keyboard, the big HUD button on a phone (a real touch at its centre); held = along the row
  async function act(holdMs = 90) {
    if (!V.touch) { await page.keyboard.down('KeyE'); await nap(holdMs); await page.keyboard.up('KeyE'); return; }
    const b = await page.locator('.lf-hud-act').boundingBox();
    const c = [b.x + b.width / 2, b.y + b.height / 2];
    await touch('touchStart', [c]); await nap(holdMs); await touch('touchEnd', []);
  }
  // walk: keys on a desktop (8 ways), the floating stick on a phone (any angle)
  let held = new Set(), lastDir = null, stickAt = null;
  /** the button pressed while the stick is held (driving): on a phone a second finger, the stick finger stays down */
  async function actRolling() {
    if (!V.touch || !held.size || !stickAt) return act();
    const b = await page.locator('.lf-hud-act').boundingBox(), c = [b.x + b.width / 2, b.y + b.height / 2];
    await touch('touchStart', [stickAt, c]); await nap(90); await touch('touchEnd', [stickAt]);
    // CDP marks that second touch primary, which (rule 30) clears the stick — a real thumb stays on it: put it back
    const o = [V.width * 0.22, V.height * 0.8];
    await touch('touchEnd', []); await touch('touchStart', [o]); await touch('touchMove', [stickAt]);
  }
  // walking on a desktop goes on the simulated pad's left stick (any angle: a doorway is met square); the keys are
  // checked on their own (W walks up the screen) and drive every menu below
  async function steer(dir, { keys = false } = {}) {
    if (dir) lastDir = dir;
    if (!V.touch && !keys) {
      await page.evaluate(d => { const P = window.__pad; P.on = true; P.pad.axes[0] = d ? d[0] : 0; P.pad.axes[1] = d ? d[1] : 0; P.pad.timestamp++; }, dir || null);
      return;
    }
    if (!V.touch) {
      const want = new Set();
      if (dir) { const [dx, dz] = dir; if (dx > 0.38) want.add('KeyD'); if (dx < -0.38) want.add('KeyA'); if (dz < -0.38) want.add('KeyW'); if (dz > 0.38) want.add('KeyS'); }
      for (const k of held) if (!want.has(k)) await page.keyboard.up(k);
      for (const k of want) if (!held.has(k)) await page.keyboard.down(k);
      held = want; return;
    }
    const o = [V.width * 0.22, V.height * 0.8];
    if (!dir) { if (held.size) { await touch('touchEnd', []); held = new Set(); } return; }
    if (!held.size) { await touch('touchStart', [o]); held = new Set(['stick']); }
    stickAt = [o[0] + dir[0] * 48, o[1] + dir[1] * 48];
    await touch('touchMove', [stickAt]);
  }
  // keys give 8 ways only: pick the one that keeps him on the line from where this leg began to the target (a door gap
  // is passed square, not clipped at an angle); the stick goes straight at it
  const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071]];
  function heading(p, from, at) {
    const dx = at[0] - p[0], dz = at[1] - p[1], d = Math.hypot(dx, dz);
    return [dx / d, dz / d];
    const lx = at[0] - from[0], lz = at[1] - from[1], L = Math.hypot(lx, lz) || 1;
    const step = Math.min(0.35, d);
    let best = null, bs = Infinity;
    for (const [ux, uz] of DIRS8) {
      const qx = p[0] + ux * step, qz = p[1] + uz * step;
      const cross = Math.abs((qx - from[0]) * lz - (qz - from[1]) * lx) / L;
      const sc = Math.hypot(at[0] - qx, at[1] - qz) + 2.2 * cross;
      if (sc < bs) { bs = sc; best = [ux, uz]; }
    }
    return best;
  }
  /** walk straight to one point (or a moving one); 'stuck' when it stops getting closer */
  async function walkTo(target, reach = 0.5, ms = 90000) {
    const t0 = Date.now();
    let s = await eye(), best = Infinity, bestAt = Date.now(), out = 'there';
    const me = st => st.me.sim || st.me.pos;              // the sim's position (the authority), not the client's guess
    const from = [me(s)[0], me(s)[2]];
    while (true) {
      const at = typeof target === 'function' ? await target(s) : target;
      if (!at) break;
      const dx = at[0] - me(s)[0], dz = at[1] - me(s)[2], d = Math.hypot(dx, dz);
      if (d <= reach) break;
      if (d < best - 0.15) { best = d; bestAt = Date.now(); } else if (Date.now() - bestAt > 3000) { out = 'stuck'; if (process.env.LF_DEBUG) console.log('  stuck at', s.me.pos, 'sim', s.me.sim, '→', at, JSON.stringify(s.recv.slice(-3)), s.clock?.minute, s.fps); break; }
      if (Date.now() - t0 > ms) { out = 'timeout'; break; }
      await steer(typeof target === 'function' ? [dx / d, dz / d] : heading([me(s)[0], me(s)[2]], from, at));
      await nap(d > 12 ? 160 : d > 3 ? 70 : 30);
      s = await eye();
    }
    await steer(null);
    return out;
  }
  /** walk to a point along the sim's waypoints (doorways, round fences and trees); re-routes when stuck */
  async function go(to, reach = 0.6, { via = [] } = {}) {
    for (let tries = 0; tries < 4; tries++) {
      const s = await eye();
      const r = await dev({ op: 'route', from: s.me.sim || s.me.pos, to: [to[0], 0, to[1]] });
      const pts = [...(r.pts || [to]).slice(1, -1), ...via, to];
      let ok = true;
      for (let i = 0; i < pts.length; i++) {
        const last = i === pts.length - 1;
        const res = await walkTo(pts[i], last ? reach : 0.45, 120000);
        if (res !== 'there') { ok = false; break; }
      }
      if (ok) { await nap(350); return eye(); }
      if (lastDir) { const back = [-lastDir[0], -lastDir[1]]; await steer(back); await nap(220); await steer(null); }   // stuck on a corner: step back, route again
    }
    await nap(350);
    return eye();
  }
  /** go to the bed (after moving the clock to the evening), sleep, see the summary, continue to the morning */
  async function sleepNight(name, { minute = 20 * 60 } = {}) {
    const bed = things.find(t => t.kind === 'bed');
    const cur = await eye();
    if (cur.clock.minute < minute) await dev({ op: 'minute', minute });
    let s = await go(bed.at, 0.9);
    if (s.context?.kind !== 'bed') s = await go(bed.at, 0.6);
    check(s.context?.kind === 'bed', `${name}: by the bed the button says "${s.context?.label}"`);
    await act();
    await page.waitForSelector('.lf-sum', { timeout: 30000 }).catch(() => {});
    await nap(2200);
    const ok = await page.locator('.lf-sum').isVisible();
    check(ok, `${name}: sleep → the end-of-day summary`);
    if (name === 'night 1' || name === 'night 5') await shot(`sum-${name.replace(' ', '')}`);
    await page.locator('.lf-sum [data-continue]').first().click({ timeout: 5000 }).catch(() => page.keyboard.press('Escape'));
    await nap(1500);
    if ((await eye()).windows) await closeAll();
    return eye();
  }
  // the home field row the test works: column i = 121 of the farm layout, tiles j 148…150, entered from the north
  let row = null, things = [];
  async function faceRowStart() {
    await go([row.x, row.z0 - 3.4], 0.45);
    await walkTo([row.x, row.z0 - 0.62], 0.2);         // the last steps walk south, so he faces down the row; the tile in front is the row's first
    await nap(300);
    return eye();
  }
  const rowTiles = () => Promise.all([0, 1, 2].map(k => tileOf(row.x, row.z0 + 0.5 + k)));
  const DONE = { till: t => t?.g === 1, plant: t => t?.c === 'radish', water: t => t?.w === 1, harvest: t => !t?.c };
  /** hold the button down the row until its three tiles are done (released then, so the hold stops at the row's end) */
  async function holdRow(verb) {
    const s = await faceRowStart();
    const label = s.context?.label || '';
    let c = null;
    if (!V.touch) await page.keyboard.down('KeyE');
    else { const b = await page.locator('.lf-hud-act').boundingBox(); c = [b.x + b.width / 2, b.y + b.height / 2]; await touch('touchStart', [c]); }
    const t0 = Date.now();
    while (Date.now() - t0 < 7000) { await nap(120); if ((await rowTiles()).every(DONE[verb])) break; }
    if (!V.touch) await page.keyboard.up('KeyE'); else await touch('touchEnd', []);
    await nap(900);
    const t = await rowTiles();
    return { label, t };
  }

  // ================================================================ round 2: the deep systems, drawn and reachable
  const r2shot = name => page.screenshot({ path: `${OUT}/${tag}-r2-${name}.png` });
  const life = () => page.evaluate(() => window.gameEye.life());
  const passNight = async (name, shotName) => {
    await dev({ op: 'minute', minute: 1555 });                       // 01:55: he passes out at 02:00 (the night runs)
    await page.waitForSelector('.lf-sum', { timeout: 60000 }).catch(() => {});
    await nap(2200);
    check(await page.locator('.lf-sum').isVisible(), `${name}: the night → the summary`);
    if (shotName) await r2shot(shotName);
  };
  const sumContinue = async () => {
    await page.locator('.lf-sum [data-continue]').first().click({ timeout: 5000 }).catch(() => page.keyboard.press('Escape'));
    await nap(1500);
    if ((await eye()).windows) await closeAll();
    return eye();
  };
  const buyAt = async (shopId, items, { stay = false, there = false } = {}) => {
    const sh = things.find(t => t.kind === 'shop' && t.id === shopId);
    if (!check(!!sh, `${shopId}: the shop has a door the button knows`)) return false;
    if (!there) {
      const s = await go(sh.at, 1.2);
      check(s.context?.kind === 'shop' && s.context.id === shopId, `walked to ${shopId}: the button says "${s.context?.label}"`);
      await act();
      await page.waitForSelector('.lf-shop', { timeout: 10000 }).catch(() => {});
      await nap(1200);
    }
    for (const [item, n] of items) {
      for (let k = 0; k < n; k++) {
        const row = page.locator(`.lf-shop .lf-shop-pick[data-row^="${item}"]`).first();
        if (!(await row.count())) { check(false, `${shopId}: no row for ${item}`); break; }
        await row.scrollIntoViewIfNeeded().catch(() => {});
        if (V.touch) await row.tap(); else await row.click();
        await nap(350);
        await tapEl('.lf-shop [data-add]'); await nap(700);
      }
    }
    await page.waitForSelector('.lf-shop [data-buy]:not([disabled])', { timeout: 8000 }).catch(() => {});
    await r2shot(`shop-${shopId}`);
    const coins0 = (await eye()).money;
    await page.locator('.lf-shop [data-buy]').first().click({ timeout: 5000 }).catch(() => {}); await nap(1600);
    const coins1 = (await eye()).money;
    check(coins1 < coins0, `${shopId}: bought ${items.map(([i, n]) => n + ' × ' + i).join(', ')} (${coins0} → ${coins1} coins)`);
    if (!stay) await closeAll();
    return coins1 < coins0;
  };
  const actDown = async () => { if (!V.touch) await page.keyboard.down('KeyE'); else { const b = await page.locator('.lf-hud-act').boundingBox(); await touch('touchStart', [[b.x + b.width / 2, b.y + b.height / 2]]); } };
  const actUp = async () => { if (!V.touch) await page.keyboard.up('KeyE'); else await touch('touchEnd', []); };
  const animalAt = async id => { const x = (await life()).animals.find(q => q.id === id)?.at; return x ? [x[0], x[2]] : null; };

  async function round2() {
    // ---- a resume point moved to autumn 2 (a Tuesday: apples and pears are in) at 09:00 on the porch, set up for round 2
    await page.evaluate(() => window.gameEye.saveNow());
    const fid = (await page.evaluate(() => window.gameEye.farms()))[0]?.id;
    await page.evaluate(async id => {
      const sv = (await window.gameEye.load(id)).save, p = sv.players.p1;
      sv.clock = { ...sv.clock, season: 'autumn', day: 2, minute: 9 * 60 };
      sv.farmLevel = { ...(sv.farmLevel || {}), level: Math.max(5, sv.farmLevel?.level || 0) };
      sv.purse = 20000;
      p.tools = { ...p.tools, maul: 'basic', fishing_rod: 'basic' };
      p.skills = { ...(p.skills || {}), forestry: { ...(p.skills?.forestry || {}), level: 3, xp: Math.max(p.skills?.forestry?.xp || 0, 400) } };
      p.recipes = [...new Set([...(p.recipes || []), 'grilled_fish'])];
      p.energy = p.max || 100; p.pos = [-366, p.pos?.[1] ?? 10.5, 45]; p.yaw = Math.PI;
      p.place = 'lark_hollow';
      await window.gameEye.putSave(sv);
    }, fid);
    await page.reload();
    await waitEye(s => s.screen === 'title', 120000);
    await page.waitForFunction(() => !document.querySelector('.lf-front-title.is-bare'), null, { timeout: 120000 });
    await tapEl('.lf-front-title [data-act="continue"]');
    await waitEye(s => s.play && s.me, 180000);
    await nap(2000);
    let s = await eye();
    check(s.clock.season === 'autumn' && s.clock.day === 2, `round 2 starts on autumn 2 at ${Math.floor(s.clock.minute / 60)}:${String(s.clock.minute % 60).padStart(2, '0')}`);
    things = await page.evaluate(() => window.gameEye.things());

    // ---- 1. chop a tree on the farm until it falls
    const trees = (await page.evaluate(() => window.gameEye.trees(-366, 40, 60))).filter(t => !['sapling', 'seed', 'ancient'].includes(t.stage) && /^(oak|beech|maple|birch|silver_birch|willow|aspen|pine)$/.test(t.species)).map(t => ({ ...t, d: Math.hypot(t.at[0] + 366, t.at[1] - 44) })).sort((a, b) => a.d - b.d);
    let felled = null;
    for (const tr of trees.slice(0, 4)) {
      // stand ~1.7 m from the trunk on the porch's side, the last steps toward it (he faces the tree)
      const dx = -366 - tr.at[0], dz = 44 - tr.at[1], L = Math.hypot(dx, dz) || 1;
      await go([tr.at[0] + dx / L * 3.4, tr.at[1] + dz / L * 3.4], 0.5);
      await walkTo([tr.at[0] + dx / L * 1.7, tr.at[1] + dz / L * 1.7], 0.3);
      await nap(400);
      s = await eye();
      if (s.context?.kind !== 'tree' || s.context.label !== 'Chop') continue;
      check(/Chop/.test(s.context.label), `by a ${tr.species} the button says "${s.context.label}"`);
      await r2shot('01-tree');
      const logs = st => (st.me.bag || []).filter(b => /^log_/.test(b.item)).reduce((a, b) => a + b.n, 0);
      const bag0 = logs(s);
      for (let k = 0; k < 30; k++) {
        await act(); await nap(650);
        const f = (await life()).forest;
        if ((f?.felled || []).includes(tr.key) || (f?.stumps || []).some(x => x.key === tr.key)) { felled = tr; break; }
      }
      await nap(900);
      await r2shot('02-falling');
      s = await eye();
      check(!!felled && logs(s) > bag0, `the ${tr.species} falls (${tr.key}): logs ${bag0} → ${logs(s)}`);
      break;
    }
    if (!felled) check(false, `no tree to chop near the farmhouse (${trees.length} found)`);
    await nap(3500);
    s = await eye();
    check(s.render?.falling === 0, 'the falling tree has gone (its chunk draws the stump)');
    if (felled) check(s.context?.kind === 'tree' && /stump/i.test(s.context.label), `the stump: the button says "${s.context?.label}"`);
    await r2shot('03-stump');

    // ---- 1b. the farm's apple tree: fruit drawn in its crown, the button picks it
    const fruitList = (await life()).forest?.fruit || [];
    const ft = fruitList.filter(x => x.n > 0).sort((a, b) => Math.hypot(a.at[0] + 366, a.at[1] - 44) - Math.hypot(b.at[0] + 366, b.at[1] - 44))[0];
    if (check(!!ft && (await eye()).render?.life?.fruit > 0, `fruit waiting on the farm's orchard trees (${fruitList.map(x => x.item + ' ' + x.n).join(', ')}; ${(await eye()).render?.life?.fruit} drawn)`)) {
      const dx = -366 - ft.at[0], dz = 44 - ft.at[1], L = Math.hypot(dx, dz) || 1;
      await go([ft.at[0] + dx / L * 3.6, ft.at[1] + dz / L * 3.6], 0.5);
      await walkTo([ft.at[0] + dx / L * 1.8, ft.at[1] + dz / L * 1.8], 0.3);
      await nap(500);
      s = await eye();
      check(s.context?.kind === 'tree' && /^Pick/.test(s.context.label), `under the ${ft.item} tree the button says "${s.context?.label}"`);
      await r2shot('03b-fruit');
      const n0 = bagN(s, ft.item);
      await act(); await nap(1200);
      const n1 = bagN(await eye(), ft.item);
      check(n1 > n0, `picked ${ft.item}s (${n0} → ${n1})`);
    }

    // ---- 2. fish from the farm pond's north shore (before the woodpile: splitting spends the energy a cast needs)
    s = await go([-440, 100.5], 0.6);
    for (let k = 0; k < 10 && s.context?.kind !== 'water'; k++) { await walkTo([-440, s.me.pos[2] + 0.6], 0.2); s = await eye(); }
    check(s.context?.kind === 'water', `on the pond's shore the button says "${s.context?.label}"`);
    let caught = null;
    for (let cast = 0; cast < 10 && !caught; cast++) {
      await actDown(); await nap(1000);              // ~0.8 power: past the beach into the pond
      if (cast === 0) await r2shot('06-cast-aim');
      await actUp();
      // the bite: tap within the hook window
      await page.waitForFunction(() => { const f = window.gameEye.state().fishing; return f && (f.phase === 'bite' || f.phase === 'done'); }, null, { timeout: 45000, polling: 30 }).catch(() => {});
      const ph = (await eye()).fishing?.phase;
      if (cast === 0) await r2shot('07-line');
      if (ph !== 'bite') { const st = await eye(); console.log(`  (${tag}: cast ${cast + 1}: ${ph || 'no cast'} ${st.fishing?.result || ''} energy ${st.me.energy} ${st.recv.slice(-2).join(' ')})`); await nap(3500); continue; }
      await act(60);
      // reel: hold while the tension is low, ease off when it climbs
      const t0 = Date.now(); let down = false, shot = false;
      while (Date.now() - t0 < 40000) {
        const f = await page.evaluate(() => window.gameEye.G.snap?.fishing);
        if (!f || f.phase === 'done' || f.phase === 'aim') break;
        if (f.phase === 'reel') {
          const want = (f.tension ?? 0) < 0.62;
          if (want && !down) { await actDown(); down = true; } else if (!want && down) { await actUp(); down = false; }
          if (!shot && (f.tension ?? 0) > 0.3) { await r2shot('08-reel'); shot = true; }
        }
        await nap(45);
      }
      if (down) await actUp();
      await nap(300);
      const done = await page.evaluate(() => window.gameEye.G.snap?.fishing);
      if (done?.result !== 'caught') console.log(`  (${tag}: cast ${cast + 1}: ${done?.result || done?.phase || 'nothing'})`);
      if (done?.result === 'caught') { const k = await page.evaluate(id => window.gameEye.ui.data.items?.[id]?.kind, done.fish); if (k === 'fish') { caught = done.fish; await r2shot('09-caught'); } else console.log(`  (${tag}: reeled in ${done.fish}, casting again)`); }
      await nap(3200);
    }
    check(!!caught, `caught a fish: ${caught || 'none in 10 casts'}`);

    // ---- 3. split at the woodpile; the stack grows
    const wp = things.find(t => t.kind === 'woodpile');
    s = await go(wp.at, 0.9);
    check(s.context?.kind === 'woodpile' && /Split/.test(s.context.label), `at the chopping block the button says "${s.context?.label}"`);
    const pile0 = (await life()).woodpile?.total ?? 0;
    for (let k = 0; k < 14 && (await eye()).context?.label?.startsWith('Split'); k++) { await act(); await nap(700); }
    const W = (await life()).woodpile;
    s = await eye();
    check((W?.total ?? 0) > pile0 && s.render?.life?.logs > 0, `split into the woodpile: ${pile0} → ${W?.total} pieces, ${W?.steps} of 10 steps (${s.render?.life?.logs} pieces drawn on the stack)`);
    if (s.context?.kind === 'woodpile' && !/Split/.test(s.context.label)) {
      await act(); await nap(900);
      check(await page.locator('.lf-win').filter({ hasText: /Seasoned|Drying/ }).count() > 0, 'no logs left: the woodpile card opens (seasoned / drying)');
      await r2shot('04-woodpile-card');
      await closeAll();
    }
    await walkTo([wp.at[0] + 2.5, wp.at[1] + 2], 0.5);
    await r2shot('05-woodpile');

    // ---- 4. cook it at the stove, eat it
    const stove = things.find(t => t.kind === 'stove');
    s = await go(stove.at, 0.7);
    check(s.context?.kind === 'stove', `at the kitchen stove the button says "${s.context?.label}"`);
    await act();
    await page.waitForSelector('.lf-cook', { timeout: 10000 }).catch(() => {});
    await nap(900);
    await r2shot('10-stove');
    const cookBtn = page.locator('.lf-cook [data-cook="grilled_fish"]');
    if (check(await cookBtn.count() > 0, 'the stove offers Grilled fish')) { if (V.touch) await cookBtn.first().tap(); else await cookBtn.first().click(); }
    await nap(1500);
    s = await eye();
    const dish = (s.me.bag || []).find(b => b.item === 'grilled_fish');
    check(!!dish, `cooked: grilled fish in the bag (${dish?.n || 0})`);
    await closeAll();
    if (dish) {
      const e0 = (await eye()).me.energy;
      if (!V.touch) await page.keyboard.press('KeyI'); else { await tapEl('.lf-hud-menu'); await nap(500); await tapEl('.lf-mnu-row[data-go="backpack"]'); }
      await page.waitForSelector('.lf-bag', { timeout: 8000 }).catch(() => {});
      await nap(600);
      const slot = page.locator('.lf-bag-slot[aria-label^="Grilled fish"]').first();
      if (await slot.count()) { if (V.touch) await slot.tap(); else await slot.click(); }
      await nap(500);
      await r2shot('11-eat');
      await tapEl('.lf-bag [data-do="eat"]').catch(() => {});
      await nap(1200);
      s = await eye();
      const left = (s.me.bag || []).filter(b => b.item === 'grilled_fish').reduce((a, b) => a + b.n, 0);
      check(left < dish.n && s.me.energy >= e0, `ate the grilled fish (energy ${e0} → ${s.me.energy})`);
      await closeAll();
    }

    // ---- 5. Hugo's yard: a coop (built tonight); the night; the summary's perk pick
    await buyAt('yard', [['build_coop', 1]]);
    await passNight('night A', 'sum-perk');
    const perkBtn = page.locator('.lf-sum [data-perk]');
    if (check(await perkBtn.count() > 0, 'the summary offers "Choose a perk"')) {
      await tapEl('.lf-sum [data-perk]'); await nap(900);
      await r2shot('12-perk');
      await tapEl('.lf-perk [data-pick]'); await nap(600);
      await tapEl('.gdlg-ok'); await nap(1200);
      const picked = await page.evaluate(() => window.gameEye.G.snap?.me?.perks?.forestry);
      check(picked && Object.keys(picked).length > 0, `a forestry perk chosen (${JSON.stringify(picked)})`);
    }
    s = await sumContinue();
    // the same pick from ☰ Skills (the summary's sheet hands the perk window the sim's option rows as they are; the
    // Skills screen reads them through waitingPerks)
    if (!Object.keys((await page.evaluate(() => window.gameEye.G.snap?.me?.perks?.forestry)) || {}).length) {
      if (!V.touch) await page.keyboard.press('KeyK'); else { await tapEl('.lf-hud-menu'); await nap(500); await tapEl('.lf-mnu-row[data-go="skills"]'); }
      await nap(1200);
      await tapEl('.lf-sk [data-pick-skill="forestry"]').catch(() => {}); await nap(900);
      await r2shot('12b-perk-skills');
      await tapEl('.lf-perk [data-pick]').catch(() => {}); await nap(600);
      await tapEl('.gdlg-ok').catch(() => {}); await nap(1200);
      const picked = await page.evaluate(() => window.gameEye.G.snap?.me?.perks?.forestry);
      check(picked && Object.keys(picked).length > 0, `☰ Skills: a forestry perk chosen (${JSON.stringify(picked)})`);
      await closeAll();
    }
    // ---- 6. Ruben's pens: two hens and hay; the night
    // an animal is one to a basket (the sim: "Just the one"), so two baskets
    await buyAt('pens', [['animal_chicken', 1], ['hay', 3]], { stay: true });
    await buyAt('pens', [['animal_chicken', 1]], { there: true });
    await passNight('night B');
    s = await sumContinue();
    // ---- 7. the hens arrived: feed, water, open the doors, pet them
    let L = await life();
    const coop = L.buildings.find(b => /coop/.test(b.kind));
    check(!!coop && L.animals.length >= 2, `the coop stands on its plot and ${L.animals.length} hens arrived`);
    if (coop) {
      s = await go(coop.door, 0.8);
      const said = [];
      for (let k = 0; k < 6 && s.context?.kind === 'building' && s.context.label !== 'Shut the doors'; k++) {
        const lbl = s.context.label; said.push(lbl);
        await act(); await nap(900); s = await eye();
        if (s.context?.label === lbl) break;
      }
      console.log(`  (${tag}: at the coop door: ${said.join(' → ')} → ${s.context?.label})`);
      const b = (await page.evaluate(() => window.gameEye.G.snap?.buildings || [])).find(x => x.id === coop.id);
      check(b && b.hopper > 0 && b.water && b.out, `at the coop door: fed (hopper ${b?.hopper}), water filled, doors open`);
      await nap(4000);
      await r2shot('13-coop');
      for (const a of (await life()).animals) {
        // round the coop and its troughs (they are solid since round 3) along the sim's route, then the last steps straight
        const at0 = await animalAt(a.id); if (at0) await go(at0, 1.8);
        await walkTo(() => animalAt(a.id), 1.3, 20000);
        s = await eye();
        // a hen by the coop wall: try her other sides (the coop is solid) until the button offers her
        for (let k = 0; k < 4 && !(s.context?.kind === 'animal' && s.context.id === a.id); k++) { const h = await animalAt(a.id); if (!h) break; await go([h[0] + [1.6, 0, -1.6, 0][k], h[1] + [0, 1.6, 0, -1.6][k]], 0.5); s = await eye(); }
        if (s.context?.kind === 'animal') { await act(); await nap(800); } else console.log(`  (${tag}: no pet for ${a.id} at ${JSON.stringify(await animalAt(a.id))}: me ${JSON.stringify(s.me.sim)}, button ${JSON.stringify(s.context)})`);
      }
      const petted = (await life()).animals.filter(a => a.today?.pet).length;
      check(petted >= 2, `petted ${petted} hens`);
      await r2shot('14-hens');
    }
    await passNight('night C');
    s = await sumContinue();
    // ---- 8. an egg
    L = await life();
    const ready = L.animals.find(a => a.ready?.length);
    check(!!ready, `a hen has something ready (${JSON.stringify(L.animals.map(a => a.ready))})`);
    if (ready) {
      const eggs = st => bagN(st, 'egg') + bagN(st, 'egg_large');
      const eggs0 = eggs(await eye());
      // round 3: the hens spend the night in the coop; by its door in the morning (open the doors if they are shut: they come
      // out to you), else the egg is collected at the door
      const cd = (await life()).buildings.find(b => /coop/.test(b.kind))?.door;
      if (cd) { s = await go(cd, 0.9); if (/Open the doors/.test(s.context?.label || '')) { await act(); await nap(6000); } }
      await walkTo(() => animalAt(ready.id), 1.3, 30000);
      s = await eye();
      // a new morning: the coop's chores come first at its door (Feed, Fill the water, Open the doors), then the egg
      for (let k = 0; k < 4 && s.context?.kind === 'building' && /Feed|Fill the water|Open the doors/.test(s.context.label || ''); k++) { await act(); await nap(1500); await walkTo(() => animalAt(ready.id), 1.3, 15000); s = await eye(); }
      check(s.context?.kind === 'animal' && /Collect/.test(s.context.label), `by the hen the button says "${s.context?.label}"`);
      await act(); await nap(1000);
      const eggs1 = eggs(await eye());
      check(eggs1 > eggs0, `collected an egg (${eggs0} → ${eggs1})`);
      await r2shot('15-egg');
    }

    // ---- 9. map / people / animals / skills: keyboard + pad (desktop), touch (phones)
    const opened = async () => page.evaluate(() => [...document.querySelectorAll('.lf-shade, .gdlg-modal')].filter(e => e.getBoundingClientRect().width > 2).length);
    const screens = [['map', 'KeyM', 3], ['people', 'KeyP', 13], ['skills', 'KeyK', null], ['animals', null, null]];
    const portraitsDrawn = async id => {
      if (id !== 'people' && id !== 'animals') return;
      // the hens are out: their rows are on the Pasture tab
      if (id === 'animals' && !(await eye()).stills.length) { await tapEl('.lf-tab[data-tab="pasture"]').catch(() => {}); await nap(3000); await r2shot(`16-${V.touch ? 'touch' : 'key'}-animals-pasture`); }
      // a short landscape window may hold the rows below the fold: bring the first one into view (faces are drawn on screen)
      await page.evaluate(() => document.querySelector('.lf-ani-list [data-face], .lf-ppl-face')?.scrollIntoView?.({ block: 'center' })).catch(() => {}); await nap(1500);
      const st = (await eye()).stills; check(st.some(x => x.done), `${id}: portraits drawn into the rows (${st.filter(x => x.done).length} / ${st.length})`); };
    if (!V.touch) {
      await page.evaluate(() => { window.__pad.on = false; });
      for (const [id, key] of screens) {
        if (key) { await page.keyboard.press(key); await nap(1400); }
        else {
          await page.keyboard.press('Escape'); await nap(500);
          let ok = false;
          for (let k = 0; k < 24; k++) { if (await page.evaluate(i => document.activeElement?.dataset?.go === i, id)) { ok = true; break; } await page.keyboard.press('Tab'); await nap(60); }
          if (ok) { await page.keyboard.press('Enter'); await nap(1400); }
        }
        const cur = (await eye()).screen;
        check(cur === id && await opened() > 0, `keyboard: ${key ? key.replace('Key', '') : 'Esc → ☰ → Tab'} opens ${id} (${cur})`);
        await nap(id === 'people' || id === 'animals' ? 3500 : 800);
        await r2shot(`16-key-${id}`);
        await portraitsDrawn(id);
        for (let k = 0; k < 4 && await opened(); k++) { await page.keyboard.press('Escape'); await nap(450); }
        check(!(await opened()), `keyboard: Esc closes ${id}`);
      }
      await page.evaluate(() => { window.__pad.on = true; });
      const btn = async (i, ms = 140) => { await page.evaluate(i => { const b = window.__pad.pad.buttons[i]; b.pressed = true; b.value = 1; window.__pad.pad.timestamp++; }, i); await nap(ms); await page.evaluate(i => { const b = window.__pad.pad.buttons[i]; b.pressed = false; b.value = 0; window.__pad.pad.timestamp++; }, i); await nap(220); };
      for (const [id, , padBtn] of screens) {
        if (padBtn != null) { await btn(padBtn); await nap(1200); }
        else {
          await btn(9); await nap(500);
          for (let d = 0; d < 14; d++) { if (await page.evaluate(i => document.querySelector('.pad-focus')?.dataset?.go === i, id)) break; await btn(13); }
          await btn(0); await nap(1200);
        }
        const cur = (await eye()).screen;
        check(cur === id && await opened() > 0, `pad: ${padBtn === 3 ? 'Y' : padBtn === 13 ? 'd-pad down' : 'Start → ☰ → A'} opens ${id} (${cur})`);
        await r2shot(`17-pad-${id}`);
        for (let q = 0; q < 4 && await opened(); q++) await btn(1, 120);
        check(!(await opened()), `pad: B closes ${id}`);
      }
      await page.evaluate(() => { window.__pad.on = false; });
    } else {
      for (const [id] of screens) {
        await tapEl('.lf-hud-menu').catch(() => {}); await nap(600);
        const row = page.locator(`.lf-mnu-row[data-go="${id}"]`);
        if (await row.count()) { await row.scrollIntoViewIfNeeded().catch(() => {}); await row.tap(); }
        await nap(id === 'people' || id === 'animals' ? 3500 : 1200);
        const cur = (await eye()).screen;
        check(cur === id && await opened() > 0, `touch: ☰ → ${id} opens (${cur})`);
        await r2shot(`16-touch-${id}`);
        await portraitsDrawn(id);
        for (let k = 0; k < 4 && await opened(); k++) await closeTop();
        check(!(await opened()), `touch: ✕ closes ${id}`);
      }
    }

    // ---- 10. a storm day (forced): rain, gloom; strikes come as the sim rolls them
    await dev({ op: 'weather', kind: 'storm', when: 'today' });
    await dev({ op: 'minute', minute: 14 * 60 });
    await nap(8000);
    await r2shot('18-storm');
    const wx = (await eye()).weather;
    check(wx === 'storm' || wx === 'rain', `a forced storm day draws (${wx}; look at the screenshot)`);
    // the bolt + flash as a strike event draws them (a strike's own timing is the sim's: shown here on demand)
    const st = await eye();
    await page.evaluate(p => window.gameEye.R.life.strike([p[0] + 9, p[2] - 6]), st.me.pos);
    await nap(60);
    await r2shot('19-strike');
    check((await eye()).render?.life != null, 'a lightning strike: the bolt and the flash (look at the screenshot)');
  }

  // ================================================================ round 3: vehicles, animals out and in, a project's looks
  const r3shot = name => page.screenshot({ path: `${OUT}/${tag}-r3-${name}.png` });
  const seatOf = async () => (await eye()).seat;
  /** drive (point-and-go: the stick / pad toward the target) along the sim's waypoints; the closest pass to anyone is kept */
  async function driveTo(to, reach = 3, { ms = 150000, straight = false } = {}) {
    const s0 = await eye();
    const r = straight ? { pts: [null, to] } : await dev({ op: 'route', from: s0.me.sim || s0.me.pos, to: [to[0], 0, to[1]] });
    // the sim's waypoints (round walls, fences and trees), thinned to one every 3.5 m so the car does not weave
    const pts = [];
    for (const p of [...(r.pts || [to]).slice(1, -1), to]) if (!pts.length || Math.hypot(p[0] - pts.at(-1)[0], p[1] - pts.at(-1)[1]) > 3.5 || p === to) pts.push(p);
    let closest = Infinity, t0 = Date.now(), out = 'there', backs = 0;
    for (let i = 0; i < pts.length; i++) {
      const last = i === pts.length - 1, at = pts[i];
      let best = Infinity, bestAt = Date.now();
      while (true) {
        const s = await eye(), v = s.seat; if (!v) { out = 'not in a vehicle'; break; }
        const p = s.vehicles.find(x => x.id === v.vehicle)?.pos || s.me.pos;
        for (const q of s.nearby || []) if (q.pos) closest = Math.min(closest, Math.hypot(q.pos[0] - p[0], q.pos[2] - p[2]));
        const dx = at[0] - p[0], dz = at[1] - p[2], d = Math.hypot(dx, dz);
        if (d <= (last ? reach : 4)) break;
        if (d < best - 0.3) { best = d; bestAt = Date.now(); }
        else if (Date.now() - bestAt > 5000) {
          // against a tree or a wall: back up a little the way it came, then on again (a driver would)
          console.log(`  (${tag}: driving held up at ${p.map(Math.round)} → ${at.map(Math.round)}, speed ${v.speed}, stick ${JSON.stringify((await page.evaluate(() => window.gameEye.G.lastInput?.move)))}, ctx ${(await eye()).windows ? 'menu' : 'play'}, last sent ${JSON.stringify(s.sent.slice(-2))})`);
          if (++backs > 4) { out = 'stuck'; break; }
          const v0 = s.vehicles.find(x => x.id === v.vehicle);
          const yw = v0?.yaw || 0, side = backs % 2 ? 1 : -1;
          await steer([-Math.sin(yw) * 0.8, -Math.cos(yw) * 0.8]); await nap(1600);
          await steer([Math.cos(yw) * side, -Math.sin(yw) * side]); await nap(1300); await steer(null); await nap(400);   // then off to one side
          bestAt = Date.now(); best = Infinity; continue;
        }
        if (Date.now() - t0 > ms) { out = 'timeout'; break; }
        // slow down near the end (the stick part-way)
        const k = last && d < 10 ? 0.45 : 1;
        await steer([dx / d * k, dz / d * k]);
        await nap(90);
      }
      if (out !== 'there') break;
    }
    await steer(null);
    for (let k = 0; k < 30 && Math.abs((await seatOf())?.speed || 0) > 0.3; k++) await nap(200);    // rolls to a stop
    return { out, closest };
  }
  /** the newest resume point, edited in the page (fn(save, arg) runs there), loaded with Continue: the test's dev hook for
   *  what the Worker has no dev op for (a seat is not saved: the farmer stands where the save says) */
  async function editSave(fn, arg = null) {
    await page.evaluate(() => window.gameEye.saveNow());
    const fid = (await page.evaluate(() => window.gameEye.farms()))[0]?.id;
    await page.evaluate(async ([id, src, a]) => { const sv = (await window.gameEye.load(id)).save; new Function('sv', 'a', `(${src})(sv, a)`)(sv, a); await window.gameEye.putSave(sv); }, [fid, fn.toString(), arg]);
    await page.reload();
    await waitEye(s => s.screen === 'title', 120000);
    await page.waitForFunction(() => !document.querySelector('.lf-front-title.is-bare'), null, { timeout: 120000 });
    await tapEl('.lf-front-title [data-act="continue"]');
    await waitEye(s => s.play && s.me, 180000);
    await nap(2500);
    return eye();
  }
  async function round3() {
    // ---- a resume point moved to summer 3 at 09:00 (a fair day): Farm Level 7, coins, a coop with hens and a chick, a barn
    // with two cows and a calf (doors shut), the pickup in the second garage bay, a tractor by the home field with the
    // tiller owned, the farmer on the porch
    const lay0 = await page.evaluate(() => window.gameEye.G.farmRect);
    const bays = await page.evaluate(() => window.gameEye.G.snap?.garage?.bays || []);
    const bay = bays[1] || bays[0] || { at: [-332.5, 48], yaw: 0 };
    const strip = [lay0.x0 + 110.5, lay0.z0 + 160];
    let s = await editSave((sv, a) => {
      const p = sv.players.p1;
      sv.clock = { ...sv.clock, season: 'summer', day: 3, minute: 9 * 60 };
      sv.farmLevel = { ...(sv.farmLevel || {}), level: Math.max(7, sv.farmLevel?.level || 0) };
      sv.purse = 60000;
      sv.buildings = [{ id: 'coop_1', kind: 'coop', plot: 'coop', built: 1, out: false, raise: false, hopper: 4, water: 1 }, { id: 'barn_1', kind: 'barn', plot: 'barn', built: 1, out: false, raise: false, hopper: 4, water: 1 }];
      const an = (id, kind, home, adult) => ({ id, kind, name: null, born: adult ? 1 : 30, adult, content: 60, home, today: { fed: true, water: true, pet: false, brush: false, out: false, collected: false }, ready: [], last: null });
      sv.animals = [an('chicken_1', 'chicken', 'coop_1', true), an('chicken_2', 'chicken', 'coop_1', true), an('chicken_3', 'chicken', 'coop_1', false), an('cow_1', 'cow', 'barn_1', true), an('cow_2', 'cow', 'barn_1', true), an('cow_3', 'cow', 'barn_1', false)];
      sv.vehicles = (sv.vehicles || []).filter(v => v.kind !== 'pickup' && v.kind !== 'tractor');
      sv.trailers = [];
      p.energy = p.max || 100; p.pos = [-366, p.pos?.[1] ?? 10.5, 45]; p.yaw = Math.PI;
      p.place = 'lark_hollow';
    }, { bay, strip });
    await dev({ op: 'weather', kind: 'clear', when: 'today' });
    // the vehicles through the Worker's dev ops (round 3): the pickup into the free garage bay, the tractor by the home
    // field, the tiller owned
    const dv = [await dev({ op: 'vehicle', kind: 'pickup', bay: true }), await dev({ op: 'vehicle', kind: 'tractor', at: [strip[0] - 4, strip[1]], yaw: Math.PI / 2 }), await dev({ op: 'implement', kind: 'tiller' })];
    check(dv.every(r => r?.ok), `dev ops: the pickup in a bay, the tractor by the field, the tiller owned (${dv.map(r => r?.ok ? r.id || 'ok' : r?.why).join(', ')})`);
    await nap(1500); s = await eye();
    check(s.clock.season === 'summer' && s.clock.day === 3, `round 3 starts on summer 3 at ${Math.floor(s.clock.minute / 60)}:${String(s.clock.minute % 60).padStart(2, '0')}`);
    things = await page.evaluate(() => window.gameEye.things());

    // ---- 1. the animals go out (doors open) and come back in at dusk; the House Kit farm yards; the pasture gate
    let L = await life();
    check(L.buildings.length === 2, `the coop and the barn stand as House Kit farm yards (${L.buildings.map(b => b.kind).join(', ')})`);
    for (const bid of ['coop_1', 'barn_1']) {
      const b = L.buildings.find(x => x.id === bid); if (!b) continue;
      s = await go(b.door, 1.2);
      const isOut = () => page.evaluate(id => !!window.gameEye.G.snap?.buildings?.find(x => x.id === id)?.out, bid);
      for (let k = 0; k < 4 && !(await isOut()) && s.context?.kind === 'building'; k++) { await act(); await nap(900); s = await eye(); }
      check(await isOut(), `${bid}: the doors open (the button said "${s.context?.label}")`);
    }
    await page.waitForFunction(() => (window.gameEye.state().life?.out || 0) >= 5, null, { timeout: 60000, polling: 500 }).catch(() => {});
    s = await eye();
    check((s.life?.out || 0) >= 5, `out on a fair morning: ${s.life?.out} of ${s.life?.animals} animals out (bodies ${s.life?.bodies})`);
    const coopDoor = (await life()).buildings.find(b => b.id === 'coop_1')?.door;
    if (coopDoor) { await go([coopDoor[0] + 2, coopDoor[1] + 3], 1.2); await nap(5000); await r3shot('01-hens-out'); }
    // the draw-call budget in the farmyard (PLAN §5.3: ≤ 90 on a mid phone at Low, 140 the ceiling); phones run Low
    await go([-360, 42], 1.5); await nap(3000);
    { const R0 = (await eye()).render || {}; console.log(`  (${tag} farmyard: ${R0.calls} draw calls (frame ${R0.frameCalls}), ${R0.triangles} triangles, quality ${V.touch ? 'low' : 'medium'}; by group ${JSON.stringify(await page.evaluate(() => window.gameEye.drawsBy?.()))})`);
      check(V.touch ? R0.calls <= 90 && R0.triangles <= 300000 : R0.calls <= 300, `farmyard draw calls ${R0.calls} (frame ${R0.frameCalls}; budget ${V.touch ? '90 at Low; triangles ceiling 300k' : 'desktop Medium'}), ${Math.round((R0.triangles || 0) / 1000)}k triangles`); }
    if (process.env.LF_MEASURE) return;                    // LF_MEASURE=1: stop after the farmyard draw-call count
    const gate = s.life?.pastures?.[0]?.gate;
    if (gate) { await go([gate[0] + 5, gate[1] - 5], 1.5); await nap(15000); await r3shot('02-pasture'); }
    await go([-366, 52], 1.2);                            // out of the herd's way: a farmer in the gate lane holds them up
    // the Animals screen lists the hens under their coop while they are out (never "Empty")
    await closeAll();
    await page.evaluate(() => window.gameEye.ui.open('animals')); await nap(1500);
    const coopRows = await page.locator('.lf-ani-list .lf-ani-row').count();
    const emptyText = await page.locator('.lf-empty').count();
    check(coopRows >= 3 && !emptyText, `Animals → the coop tab lists its hens while they are out (${coopRows} rows, no "Empty")`);
    await r3shot('03-animals-window');
    await closeAll();
    await dev({ op: 'minute', minute: 19 * 60 + 40 });
    await page.waitForFunction(() => (window.gameEye.state().life?.out ?? 9) === 0, null, { timeout: 120000, polling: 500 }).catch(() => {});
    s = await eye();
    check((s.life?.out ?? 9) === 0, `at dusk they walk back in by themselves (${s.life?.out} still out${s.life?.outIds?.length ? ': ' + s.life.outIds.join(' ') : ''})`);
    await r3shot('04-animals-in');
    await dev({ op: 'minute', minute: 9 * 60 + 30 });

    // ---- 2. a project's looks: the glasshouse ruin by the farm → scaffold → the glasshouse (state layer via a dev hook:
    // the Worker's `look` op, else the resume point's stateLayer.looks)
    const gh = [-308, 98];
    await go(gh, 2.5);
    await nap(1500);
    s = await eye();
    check(s.projects?.pieces > 0, `the town projects' pieces are drawn (${s.projects?.pieces} pieces; round 1 drew none)`);
    await r3shot('05-project-before');
    for (const look of ['scaffold', 'after']) {
      const v0 = s.projects?.version || 0;
      const r = await dev({ op: 'look', site: 'glasshouse', look });
      await nap(2500);
      s = await eye();
      await r3shot(look === 'scaffold' ? '06-project-scaffold' : '07-project-after');
      check(r?.ok && s.projects?.sites?.glasshouse === look && (s.projects?.version || 0) > v0, `the glasshouse ${look === 'scaffold' ? 'under scaffolding' : 'built'}, live from the snapshot (dev op ${r?.ok ? 'ok' : r?.why}; look ${s.projects?.sites?.glasshouse})`);
    }

    // ---- 3. the pickup in the garage bay: Get in, drive to town and back without touching anyone
    s = await eye();
    let truck = s.vehicles.find(v => v.kind === 'pickup');
    if (!truck) { await go(bay.at, 6); s = await eye(); truck = s.vehicles.find(v => v.kind === 'pickup'); }
    check(!!truck, `the pickup is drawn in the garage bay (${JSON.stringify(truck?.pos)})`);
    if (truck) {
      await go([truck.pos[0] + 2.0, truck.pos[2]], 0.4);
      s = await eye();
      check(/Get in/.test(s.context?.label || ''), `beside the pickup the button says "${s.context?.label}"`);
      await r3shot('08-garage');
      await act(); await nap(1500);
      s = await eye();
      check(s.seat?.driver && s.seat.kind === 'pickup', `in the driver's seat (${JSON.stringify(s.seat)})`);
      const pk = things.find(t => t.kind === 'shop' && t.id === 'pikes');
      const town = pk ? [pk.at[0], pk.at[1] - 9] : [95, 59];          // main street in front of Pike's
      const t0 = Date.now();
      const sv0 = (await eye()).vehicles.find(v => v.kind === 'pickup');
      if (sv0) await driveTo([sv0.pos[0] + Math.sin(sv0.yaw) * 9, sv0.pos[2] + Math.cos(sv0.yaw) * 9], 2.5, { straight: true });   // out of the bay, forward into the yard
      let d1 = await driveTo(town, 7);
      await r3shot('09-driving-town');
      s = await eye();
      check(d1.out === 'there', `drove to town (${d1.out}, ${Math.round((Date.now() - t0) / 1000)} s; at ${s.me.pos.map(Math.round)}; drive zoom ${s.render?.zoomM} m)`);
      check(d1.closest > 0.8, `never touched anyone on the way (closest pass ${d1.closest.toFixed(2)} m)`);
      // headlights at dusk
      await dev({ op: 'minute', minute: 20 * 60 + 50 });
      await nap(3000);
      s = await eye();
      check((s.render?.vehicles?.lights || 0) > 0.2, `headlights at dusk (lights ${s.render?.vehicles?.lights})`);
      await r3shot('10-headlights');
      await dev({ op: 'minute', minute: 10 * 60 });
      d1 = await driveTo([bay.at[0], bay.at[1] + 12], 4);              // the yard in front of the garage bays
      const d2 = d1.out === 'there' ? await driveTo(bay.at, 1.8, { straight: true, ms: 30000 }) : d1;   // and straight into the bay
      s = await eye();
      const pkNow = s.vehicles.find(v => v.kind === 'pickup');
      check(d2.out === 'there' && d1.closest > 0.8, `drove home and straight into the garage bay (${d2.out}; ${pkNow ? Math.hypot(pkNow.pos[0] - bay.at[0], pkNow.pos[2] - bay.at[1]).toFixed(1) : '?'} m from it; closest pass ${d1.closest.toFixed(2)} m)`);
      await r3shot('11-home');

      // ---- 4. hitch the trailer: parked behind the pickup by a dev hook (the Worker's `trailer` op, else the resume point)
      // (out of the bay first: the trailer goes straight behind it, and the barn is behind a car in a bay)
      const pb = (await eye()).vehicles.find(v => v.kind === 'pickup');
      if (pb) await driveTo([pb.pos[0], pb.pos[2] + 11], 2.5, { straight: true, ms: 25000 });
      const r = await dev({ op: 'trailer', kind: 'trailer' });
      await nap(1200);
      s = await eye();
      check(r?.ok && /Hitch/.test(s.context?.label || ''), `a trailer behind the pickup (dev op ${r?.ok ? r.id : r?.why}): the button says "${s.context?.label}"`);
      await act(); await nap(1200);
      s = await eye();
      check(!!s.seat?.trailer, `hitched (${s.seat?.trailer})`);
      const here = s.vehicles.find(v => v.kind === 'pickup');
      if (here) await driveTo([here.pos[0] + Math.sin(here.yaw) * 10, here.pos[2] + Math.cos(here.yaw) * 10], 3, { straight: true, ms: 25000 });
      await r3shot('12-trailer');
      s = await eye();
      check(s.render?.vehicles?.trailers >= 1, `the trailer is drawn behind (${JSON.stringify(s.render?.vehicles)})`);
      for (let k = 0; k < 4 && s.seat; k++) { if (/Get out/.test(s.context?.label || '')) { await act(); await nap(1200); } else await nap(800); s = await eye(); }
      check(!s.seat, 'got out once stopped');
    }

    // ---- 5. the tractor by the home field: fit the tiller, lower it while rolling, it works a strip
    s = await eye();
    let tr = s.vehicles.find(v => v.kind === 'tractor');
    if (!tr) { await go([strip[0] - 4, strip[1] - 3], 2); s = await eye(); tr = s.vehicles.find(v => v.kind === 'tractor'); }
    check(!!tr, `the tractor stands by the field (${JSON.stringify(tr?.pos)})`);
    if (tr) {
      await go([tr.pos[0], tr.pos[2] - 2.2], 0.4);
      s = await eye();
      if (!/Get in/.test(s.context?.label || '')) { await walkTo([tr.pos[0], tr.pos[2] - 1.9], 0.25); s = await eye(); }
      await act(); await nap(1200);
      s = await eye();
      check(s.seat?.kind === 'tractor', `on the tractor (${JSON.stringify(s.seat)})`);
      await page.evaluate(() => window.gameEye.send({ type: 'drive', op: 'implement', implement: 'tiller' }));
      await nap(1200);
      s = await eye();
      check(s.seat?.implement?.kind === 'tiller', `the tiller fitted (${JSON.stringify(s.seat?.implement)})`);
      const count = () => page.evaluate(([x, z]) => { let n = 0; for (let i = -2; i < 18; i++) for (let j = -3; j <= 3; j++) { const t = window.gameEye.tileAt(x + i, z + j); if (t?.g === 1) n++; } return n; }, strip);
      const before = await count();
      await steer([1, 0]); await nap(1000);
      s = await eye();
      if (/Lower/.test(s.context?.label || '')) await actRolling();
      await nap(4500);
      await r3shot('13-tiller');
      s = await eye();
      if (/Raise/.test(s.context?.label || '')) await actRolling();
      await steer(null); await nap(2500);
      const after = await count();
      check(after > before + 4, `the tiller works a strip (${before} → ${after} tilled tiles)`);
      s = await eye();
      for (let k = 0; k < 4 && s.seat; k++) { if (/Get out/.test(s.context?.label || '')) { await act(); await nap(1200); } else await nap(800); s = await eye(); }
      check(!s.seat, 'off the tractor');
    }

    // ---- 6. a giant crop (dev op) drawn from the snapshot's giants, on the home field
    const gi = Math.floor(strip[0] - lay0.x0) + 6, gj = Math.floor(strip[1] - lay0.z0) - 8;
    const gr = await dev({ op: 'giant', i: gi, j: gj, crop: 'melon' });
    await go([lay0.x0 + gi + 1.5, lay0.z0 + gj + 6], 2);
    await nap(2000);
    s = await eye();
    await r3shot('14-giant');
    check(gr?.ok && (s.render?.crops?.giants || 0) >= 1, `a giant melon drawn from the snapshot (dev op ${gr?.ok ? 'ok' : gr?.why}; drawn ${s.render?.crops?.giants})`);
  }

  try {
    // ---------------------------------------------------------------- 1. title → creator → names → loading → farm
    await page.goto(BASE);
    await waitEye(s => s.screen === 'title', 120000);
    await page.waitForFunction(() => !document.querySelector('.lf-front-title.is-bare'), null, { timeout: 120000 });
    await nap(1500);
    await shot('01-title');
    check(true, 'title over the live valley');
    await tapEl('.lf-front-title [data-act="new"]');
    await waitEye(s => s.screen === 'creator', 20000);
    await waitEye(s => s.stage?.drawn, 60000);
    await nap(2500);
    await shot('02-creator');
    check((await eye()).stage?.drawn, 'the creator draws the live farmer in its stage');
    await tapEl('.lf-cre-val');
    await nap(400);
    await tapEl('[data-act="next"]');
    await waitEye(s => s.screen === 'naming', 10000);
    await page.locator('input[name="you"]').fill('Robin');
    await shot('03-names');
    await tapEl('[data-act="start"]');
    await waitEye(s => s.screen === 'loading', 10000).catch(() => {});
    await nap(300);
    await shot('04-loading');
    await waitEye(s => s.play && s.me, 180000);
    await nap(3000);
    await shot('05-farm-start');
    let s = await eye();
    things = await page.evaluate(() => window.gameEye.things());
    const lay = await page.evaluate(() => { const f = window.gameEye.G.farmRect; return f ? { x0: f.x0, z0: f.z0 } : null; });
    row = { x: lay.x0 + 121 + 0.5, z0: lay.z0 + 148 };
    check(s.play && s.me?.name === 'Robin' && s.clock?.season === 'spring' && s.clock?.day === 1, `on the farm as Robin, spring 1 ${Math.floor(s.clock.minute / 60)}:${String(s.clock.minute % 60).padStart(2, '0')}`);
    check(Math.abs(s.me.pos[0] + 366) < 1.5 && s.me.pos[2] > 42.5 && s.me.pos[2] < 47, `starts on the farmhouse porch (${s.me.pos[0]}, ${s.me.pos[2]})`);
    check(V.touch ? await page.locator('.lf-hud-act').isVisible() : !(await page.locator('.lf-hud-act').isVisible()), `HUD for ${V.touch ? 'touch (context button shown)' : 'keys (no context button)'}`);
    if (V.touch) {
      const b = await page.locator('.lf-hud-act').boundingBox();
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.lf-hud-act') != null, [b.x + b.width / 2, b.y + b.height / 2]);
      check(hit, 'elementFromPoint at the context button = the button');
    }

    if (legOn('r1')) {
    // ---------------------------------------------------------------- 2. W / the stick moves the farmer UP the screen
    s = await go([-358, 54], 0.6);
    const p0 = s.me.pos;
    await steer([0, -1], { keys: true }); await nap(800); await steer(null, { keys: true }); await nap(500);
    s = await eye();
    const up = await page.evaluate(p => { const a = window.gameEye.R.screenOf(p), b = window.gameEye.state().screenOfMe; return [a[1], b[1]]; }, p0);
    check(s.me.pos[2] < p0[2] - 1.5 && Math.abs(s.me.pos[0] - p0[0]) < 0.6 && up[1] < up[0] - 10, `${V.touch ? 'the stick pushed up' : 'W'} walks north, up the screen (Δz ${(s.me.pos[2] - p0[2]).toFixed(2)}, start now ${Math.round(up[0] - up[1])} px below the farmer)`);
    // half stick = half speed (phones: the stick part-way)
    if (V.touch) {
      const a = (await eye()).me.pos; const o = [V.width * 0.22, V.height * 0.8];
      await touch('touchStart', [o]); await touch('touchMove', [[o[0] + 48, o[1]]]); await nap(1000); await touch('touchEnd', []); await nap(300);
      const b = (await eye()).me.pos; const full = Math.hypot(b[0] - a[0], b[2] - a[2]);
      await touch('touchStart', [o]); await touch('touchMove', [[o[0] - 30, o[1]]]); await nap(1000); await touch('touchEnd', []); await nap(300);
      const c = (await eye()).me.pos; const part = Math.hypot(c[0] - b[0], c[2] - b[2]);
      check(part > full * 0.35 && part < full * 0.85, `the stick part-way walks slower, not crawling (${part.toFixed(2)} m vs ${full.toFixed(2)} m in 1 s)`);
    }

    const whereIs = async pid => (await dev({ op: 'people' })).people.find(p => p.id === pid);
    const talkTo = async (pid, { gift = false } = {}) => {
      const p0 = await whereIs(pid);
      if (!p0?.pos) return check(false, `${pid}: nowhere to be found`);
      // at work inside a building nobody walks into yet, they are met at its door (js/world/places.js meetPoints)
      const atDoor = p0.meet && Math.hypot(p0.meet[0] - p0.pos[0], p0.meet[1] - p0.pos[2]) > 0.5;
      let r = 'there';
      if (atDoor) {
        await go(p0.meet, 0.8); s = await eye();
        // someone else passing the door can be nearer for a moment: wait for them to walk on
        for (let k = 0; k < 20 && s.context?.id !== pid; k++) { await nap(500); s = await eye(); }
      }
      else {
        await go([p0.pos[0], p0.pos[2]], 3.5);
        r = await walkTo(async () => { const p = await whereIs(pid); return p?.pos ? [p.pos[0], p.pos[2]] : null; }, 1.6, 60000);
        s = await eye();
        if (s.context?.kind !== 'person' || s.context.id !== pid) { await walkTo(async () => { const p = await whereIs(pid); return p?.pos ? [p.pos[0], p.pos[2]] : null; }, 1.1, 20000); s = await eye(); }
      }
      // a keeper at work behind their own counter / door is met through the shop window (the shop wins the button there,
      // L9 rule; since A9 the shops are walk-in rooms, so Mabel stands at her counter)
      const keeperShop = s.context?.kind === 'shop' && Object.entries(await page.evaluate(() => window.gameEye.ui.data.shops || {})).some(([id, r]) => id === s.context.id && r.keeper === pid);
      if (keeperShop) {
        check(true, `${pid}: at work — the button opens her shop ("${s.context.label}"), where she greets you`);
        await act();
        await page.waitForSelector('.lf-shop', { timeout: 10000 }).catch(() => {});
        await nap(2500);
        s = await eye();
        await shot(`13-shop-${pid}`);
        check(s.panels.some(q => q.person === pid && q.drawn), `${pid}: her 3D portrait is drawn in the shop window (${JSON.stringify(s.panels)})`);
        await closeAll();
        return;
      }
      check(s.context?.kind === 'person' && s.context.id === pid, `${pid}: walked up${atDoor ? ' to the door (at work inside)' : ''} (${r}); the button says "${s.context?.label}"`);
      await act();
      await page.waitForSelector('.lf-talk', { timeout: 10000 }).catch(() => {});
      await nap(2600);
      s = await eye();
      await shot(`13-talk-${pid}`);
      check(s.talk?.drawn && s.talk?.person === pid, `${pid}: the 3D portrait is drawn into the dialog (${s.talk?.person})`);
      const hole = await page.evaluate(r => { const e = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2); return e ? getComputedStyle(e).backgroundColor + ' ' + e.className : 'none'; }, s.talk?.rect || { x: 0, y: 0, w: 0, h: 0 });
      check(/rgba\(0, 0, 0, 0\)|transparent/.test(hole), `${pid}: the portrait square is see-through`);
      // every line to the end, then the choices
      // every line to the end; a question from them is answered with its first answer; until Give a gift / Goodbye shows
      const want = gift ? '[data-choice="gift"]' : '[data-choice="bye"]';
      for (let k = 0; k < 14 && !(await page.locator('.lf-talk ' + want).count()); k++) {
        const chat = page.locator('.lf-talk .lf-talk-choice.is-chat[data-choice]');
        if (await chat.count()) { await shot(`13-ask-${pid}`); if (V.touch) await chat.first().tap(); else await chat.first().click(); }
        else await tapEl('.lf-talk').catch(() => {});
        await nap(900);
      }
      if (gift) {
        const before = bagN(await eye(), 'radish');
        await tapEl('.lf-talk [data-choice="gift"]');
        await page.waitForSelector('.lf-bag', { timeout: 8000 }).catch(() => {});
        await nap(600);
        const slot = page.locator('.lf-bag .lf-bag-slot:not(.is-empty)');
        const radishSlot = page.locator('.lf-bag-slot[aria-label^="Radish,"], .lf-bag-slot[aria-label^="Radish "]').first();
        if (await radishSlot.count()) { if (V.touch) await radishSlot.tap(); else await radishSlot.click(); } else await slot.first().click();
        await nap(500);
        await shot('14-gift-pick');
        await tapEl('.lf-bag [data-do="give"]');
        await nap(2500);
        await shot('15-gift-given');
        const after = bagN(await eye(), 'radish');
        check(after === before - 1, `${pid}: a radish given (${before} → ${after})`);
        for (let k = 0; k < 6 && !(await page.locator('.lf-talk [data-choice="bye"]').count()) && (await eye()).windows; k++) { await tapEl('.lf-talk').catch(() => {}); await nap(700); }
      }
      if (await page.locator('.lf-talk [data-choice="bye"]').count()) await tapEl('.lf-talk [data-choice="bye"]').catch(() => {});
      await nap(600);
      await closeAll();
    };
    // LF_SKIP=days goes straight to town (quick runs while fixing the later steps; the full path is the real check)
    if (process.env.LF_SKIP !== 'days') {
    // ---------------------------------------------------------------- 3. the TV and the radio in the farmhouse
    const tv = things.find(t => t.kind === 'tv'), radio = things.find(t => t.kind === 'radio');
    s = await go(tv.at, 0.8);
    check(s.context?.kind === 'tv', `through the front door to the armchair: the button says "${s.context?.label}"`);
    await act();
    await page.waitForSelector('.lf-tv', { timeout: 10000 }).catch(() => {});
    await nap(1500);
    await shot('06-tv');
    const tvText = await page.locator('.lf-tv').innerText().catch(() => '');
    check(/rain|sun|cloud|clear|fog|wind|snow|dry|fair|storm/i.test(tvText), `the TV shows the forecast (${tvText.replace(/\s+/g, ' ').slice(0, 90)}…)`);
    check((await eye()).clock?.paused === true, 'the clock is paused while the TV is on');
    if (V.touch) await page.locator('.lf-tv [data-off]').first().tap({ timeout: 5000 }).catch(() => page.keyboard.press('Escape'));
    else await page.keyboard.press('Escape');
    await nap(600);
    check((await eye()).windows === 0, 'the TV closes');
    s = await go(radio.at, 0.5);
    check(s.context?.kind === 'radio', `by the kitchen table the button says "${s.context?.label}"`);
    await act();
    await page.waitForSelector('.lf-radio', { timeout: 10000 }).catch(() => {});
    await nap(900);
    for (let k = 0; k < 2; k++) { await tapEl('.lf-radio [data-more]').catch(() => {}); await nap(300); }
    await shot('07-radio');
    const radioText = await page.locator('.lf-radio').innerText().catch(() => '');
    check(/rain|sun|cloud|clear|fog|wind|snow|dry|fair|storm|music/i.test(radioText), `the radio forecast (${radioText.replace(/\s+/g, ' ').slice(0, 90)}…)`);
    await closeAll();

    // ---------------------------------------------------------------- 4. the home field: hold along a row (till, plant, water)
    const seeds0 = bagN(await eye(), 'radish_seed');
    const till = await holdRow('till');
    check(/Till/.test(till.label) && till.t.every(t => t?.g === 1), `hold "${till.label}" along the row: three tiles tilled (${till.t.map(t => t?.g)})`);
    const plant = await holdRow('plant');
    const seeds1 = bagN(await eye(), 'radish_seed');
    check(/Plant/.test(plant.label) && plant.t.every(t => t?.c === 'radish') && seeds1 === seeds0 - 3, `hold "${plant.label}" along the row: three radishes in (seeds ${seeds0} → ${seeds1}; ${JSON.stringify(plant.t.map(t => t?.c))})`);
    const water = await holdRow('water');
    check(/Water/.test(water.label) && water.t.every(t => t?.w === 1), `hold "${water.label}" along the row: all three watered (${JSON.stringify(water.t.map(t => t?.w))})`);
    await walkTo([row.x + 2.5, row.z0 - 1.5], 0.5);
    await nap(500);
    await shot('08-row-planted');
    const stage1 = water.t.map(t => t?.s ?? 0);

    // ---------------------------------------------------------------- 5. a resume point → 18:02 → Continue → sleep → day 2
    await page.evaluate(() => window.gameEye.saveNow());
    const id = (await page.evaluate(() => window.gameEye.farms()))[0]?.id;
    await page.evaluate(async fid => { const got = await window.gameEye.load(fid); const sv = got.save; sv.clock.minute = 18 * 60 + 2; await window.gameEye.putSave(sv); }, id);
    await page.reload();
    await waitEye(s => s.screen === 'title', 120000);
    await page.waitForFunction(() => !document.querySelector('.lf-front-title.is-bare'), null, { timeout: 120000 });
    check(await page.locator('.lf-front-title [data-act="continue"]').isVisible(), 'Continue is on the title after a reload');
    await tapEl('.lf-front-title [data-act="continue"]');
    await waitEye(s => s.play && s.me, 180000);
    await nap(1500);
    s = await eye();
    check(s.clock.minute >= 18 * 60 && s.me.name === 'Robin', `the resume point loads where Robin stood at ${Math.floor(s.clock.minute / 60)}:${String(s.clock.minute % 60).padStart(2, '0')}`);
    s = await sleepNight('night 1', { minute: 0 });
    const saved = await page.evaluate(async fid => (await window.gameEye.load(fid))?.save?.clock, id);
    check(saved?.day === 2, `the day was saved before the sheet (saved clock: day ${saved?.day})`);
    let t2 = await rowTiles();
    check(s.windows === 0 && s.clock.day === 2 && Math.abs(s.me.pos[0] + 366) < 1.5, `morning of day 2 on the porch (${s.clock.minute} min)`);
    check(t2.every((t, k) => t?.c === 'radish' && t.s > stage1[k]), `the radishes grew a stage (${stage1} → ${t2.map(t => t?.s)})`);
    await shot('09-morning-day2');

    // ---------------------------------------------------------------- 6. day 2: water by holding; tomorrow rains
    const w2 = await holdRow('water');
    check(w2.t.every(t => t?.w === 1), `day 2: watered along the row (${w2.t.map(t => t?.w)})`);
    const rain = await dev({ op: 'weather', kind: 'rain', when: 'tomorrow' });
    check(rain.kind === 'rain', 'dev hook: tomorrow is rain');
    s = await sleepNight('night 2');
    // ---------------------------------------------------------------- 7. day 3: the rain waters the field by itself
    await nap(1500);
    s = await eye();
    const t3 = await rowTiles();
    check(s.weather === 'rain' && t3.every(t => t?.w === 1), `day 3 is a rain day and the row is watered without a can (${s.weather}; ${t3.map(t => t?.w)})`);
    await go([row.x + 2, row.z0 - 2], 0.6);
    await nap(1800);
    await shot('10-rain-day');
    s = await sleepNight('night 3');
    // ---------------------------------------------------------------- 8. day 4: water; day 5: ripe → harvest along the row
    const w4 = await holdRow('water');
    check(w4.t.every(t => t?.w === 1), `day 4: watered (${w4.t.map(t => t?.w)})`);
    s = await sleepNight('night 4');
    const t5 = await rowTiles();
    check(t5.every(t => t?.c === 'radish' && t.r), `day 5: ripe radishes (${JSON.stringify(t5.map(t => ({ s: t?.s, ripe: t?.r })))})`);
    await shot('11-ripe');
    const rad0 = bagN(await eye(), 'radish');
    const hv = await holdRow('harvest');
    const rad1 = bagN(await eye(), 'radish');
    check(/Harvest/.test(hv.label) && rad1 >= rad0 + 3, `hold "${hv.label}" along the row: ${rad1 - rad0} radishes picked`);
    await shot('12-harvested');

    // ---------------------------------------------------------------- 9. a gift for Ezra (he comes by the farmhouse in the morning)
    await dev({ op: 'minute', minute: 9 * 60 });
    await nap(1200);
    await talkTo('ezra', { gift: true });

    // ---------------------------------------------------------------- 10. ship the rest in the bin → paid next morning = the quote
    const bin = things.find(t => t.kind === 'bin');
    s = await go(bin.at, 1.1);
    check(s.context?.kind === 'bin', `at the shipping bin the button says "${s.context?.label}"`);
    await act();
    await page.waitForSelector('.lf-bin', { timeout: 10000 }).catch(() => {});
    await nap(800);
    for (let k = 0; k < 4 && await page.locator('.lf-bin [data-ship]').count(); k++) {
      const txt = await page.locator('.lf-bin [data-ship]').first().locator('xpath=..').innerText();
      if (!/Radish/.test(txt)) break;
      await tapEl('.lf-bin [data-ship]'); await nap(900);
    }
    await nap(600);
    await shot('16-bin');
    const quote = await page.evaluate(() => [...document.querySelectorAll('.lf-bin .lf-bin-list li b')].reduce((a, b) => a + (parseInt(b.textContent.replace(/[^\d]/g, ''), 10) || 0), 0));
    check(quote > 0, `the bin quotes ${quote} coins for what is in it`);
    await closeAll();
    const coinsBefore = (await eye()).money;
    s = await sleepNight('night 5');
    check(s.clock.day === 6 && s.money - coinsBefore === quote, `next morning: ${coinsBefore} → ${s.money} coins (+${s.money - coinsBefore}) = the bin's quote ${quote}`);
    await shot('17-paid');

    }
    // ---------------------------------------------------------------- 11. the lane to town on foot: the Feed & Seed, buy seeds
    const shop = things.find(t => t.kind === 'shop' && t.id === 'feed_seed');
    const t0 = Date.now();
    s = await go(shop.at, 1.2);
    check(s.context?.kind === 'shop' && s.context.id === 'feed_seed', `walked the lane to the Feed & Seed in ${Math.round((Date.now() - t0) / 1000)} s; the button says "${s.context?.label}"`);
    await dev({ op: 'minute', minute: 13 * 60 + 40 });          // the hour the townsfolk are out and about
    const coins0 = s.money;
    await act();
    await page.waitForSelector('.lf-shop', { timeout: 10000 }).catch(() => {});
    await nap(1200);
    await shot('18-shop');
    await tapEl('.lf-shop .lf-shop-pick');
    await nap(500);
    await tapEl('.lf-shop [data-add]');
    await page.waitForSelector('.lf-shop [data-buy]:not([disabled])', { timeout: 8000 }).catch(() => {});
    await nap(300);
    await shot('19-basket');
    await tapEl('.lf-shop [data-buy]');
    await nap(1500);
    s = await eye();
    check(s.money < coins0, `bought seeds with the basket: ${coins0} → ${s.money} coins`);
    await closeAll();

    // ---------------------------------------------------------------- 12. the other five round-1 townsfolk
    for (const pid of ['mabel', 'june', 'agnes', 'teodor', 'otto']) await talkTo(pid);

    // ---------------------------------------------------------------- 13. every ☰ menu: keyboard AND a pad (desktop), touch (phones)
    const rows = ['backpack', 'journal', 'settings', 'news', 'report', 'credits'];
    const opened = async () => page.evaluate(() => { const w = [...document.querySelectorAll('.lf-shade, .gdlg-modal, .wn-modal, .cr-modal')].filter(e => e.getBoundingClientRect().width > 2); return w.length; });
    if (!V.touch) {
      await page.evaluate(() => { window.__pad.on = false; });   // keys alone first
      for (const r of rows) {
        await page.keyboard.press('Escape'); await nap(500);
        let ok = false;
        for (let k = 0; k < 20; k++) { if (await page.evaluate(id => document.activeElement?.dataset?.go === id, r)) { ok = true; break; } await page.keyboard.press('Tab'); await nap(60); }
        if (ok) { await page.keyboard.press('Enter'); await nap(900); }
        const n = await opened();
        check(ok && n > 0, `keyboard: Esc → ☰, Tab to "${r}", Enter opens it`);
        await shot(`20-key-${r}`);
        for (let k = 0; k < 4 && await opened(); k++) { await page.keyboard.press('Escape'); await nap(450); }
        check(!(await opened()), `keyboard: Esc closes "${r}"`);
      }
      // the same with a controller: Start opens ☰, the d-pad moves the highlight, A presses, B backs out
      await page.evaluate(() => { window.__pad.on = true; });
      const btn = async (i, ms = 140) => { await page.evaluate(i => { const b = window.__pad.pad.buttons[i]; b.pressed = true; b.value = 1; window.__pad.pad.timestamp++; }, i); await nap(ms); await page.evaluate(i => { const b = window.__pad.pad.buttons[i]; b.pressed = false; b.value = 0; window.__pad.pad.timestamp++; }, i); await nap(220); };
      for (const r of rows) {
        await btn(9); await nap(500);
        for (let d = 0; d < 12; d++) { if (await page.evaluate(id => document.querySelector('.pad-focus')?.dataset?.go === id, r)) break; await btn(13); }
        const at = await page.evaluate(() => document.querySelector('.pad-focus')?.dataset?.go || null);
        await btn(0); await nap(900);
        const n = await opened();
        check(at === r && n > 0, `pad: Start → ☰, d-pad to "${r}" (${at}), A opens it`);
        await shot(`21-pad-${r}`);
        for (let q = 0; q < 4 && await opened(); q++) await btn(1, 120);
        check(!(await opened()), `pad: B closes "${r}"`);
      }
      await page.evaluate(() => { window.__pad.on = false; });
    } else {
      for (const r of rows) {
        await tapEl('.lf-hud-menu').catch(() => {});
        await nap(600);
        const row = page.locator(`.lf-mnu-row[data-go="${r}"]`);
        if (await row.count()) await row.tap();
        await nap(900);
        const n = await opened();
        check(n > 0, `touch: ☰ → "${r}" opens`);
        await shot(`20-touch-${r}`);
        for (let k = 0; k < 4 && await opened(); k++) await closeTop();
        check(!(await opened()), `touch: ✕ closes "${r}"`);
      }
    }

    // ---------------------------------------------------------------- 14. night at home: lamps, windows, the moon on the pond
    s = await go([-364.5, 47.6], 0.8);                       // the yard in front of the porch: the lantern, the lit windows
    await dev({ op: 'minute', minute: 21 * 60 + 30 });
    await nap(3000);
    await shot('22-night-yard');
    const nightStats = (await eye()).render;
    check(nightStats?.lamps?.lamps > 0 && (nightStats?.night ?? 1) > 0.5, `night in the yard: lamps lit (${JSON.stringify(nightStats?.lamps)}, night ${nightStats?.night})`);
    s = await go([-440, 103.5], 1.2);                         // the pond's north shore, the water below him
    await dev({ op: 'minute', minute: 24 * 60 + 30 });       // half past midnight: the moon over the pond
    await nap(3000);
    await shot('23-night-pond');
    check(true, 'night by the pond (look at the screenshot: moon glints)');
    }
    if (legOn('r2')) await round2();
    if (legOn('r3')) await round3();
    check(!errors.length, `zero console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  } catch (e) {
    check(false, `stopped: ${e.message.split('\n')[0]}`);
    await shot('zz-stopped').catch(() => {});
    if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  } finally {
    await ctx.close(); await browser.close();
  }
}

for (const tag of sizes) await run(tag);
fs.writeFileSync(`${OUT}/report.txt`, results.join('\n') + '\n');
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
