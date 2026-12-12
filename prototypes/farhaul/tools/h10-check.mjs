// Farhaul H10 — towns and quotas in the browser (desktop 1366 × 860, or --phone 390 × 664): a new debug world (seed
// 4242); the Landing is the frontier town at tier 1 (a picture of it); walk to its board (in town, at the office's notice
// spot) and open it with Use; hand in the first ask from the bag (granted goods); four building sites start, three at
// once — the stage clock sped up in THIS TEST ONLY (town.stageSeconds 8 instead of 45, set through the tuning link like
// the tuning panel); a picture of the workshop site at every stage 1-5; two sites finish (watched), then the tier;
// the banners for the tier and each service; the Landing after tier 2 (the same spot as before); the workshop's window
// (vehicles, parts for sale) and a motorbike bought there; the trading post's Sell tab; the phone leftovers from H8 (a
// toast never covers an open window's title; the map's Go home sits clear of the map's bottom bar); no sideways scroll;
// 0 console errors.
//   node prototypes/farhaul/tools/h10-check.mjs [--phone] [--seed 4242] [--fresh]
// → prototypes/farhaul/shots/h10/<device>-*.png + h10-<device>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farhaul/shots/h10';
const seed = opt('seed') || '4242';
mkdirSync(out, { recursive: true });
const results = [], errors = [], numbers = {};
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const profile = `test-results/farhaul/profile-h10-${tag}`;
if (has('fresh')) rmSync(profile, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(profile, phone
  ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1366, height: 860 } });
const page = ctx.pages()[0] || await ctx.newPage();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const S = () => page.evaluate(() => window.gameEye.state());
const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const send = (type, fields = {}) => page.evaluate(([t, f]) => window.gameEye.app.link.send(t, f), [type, fields]);
const wait = ms => page.waitForTimeout(ms);
const settle = async (ms = 1200) => {
  for (let k = 0; k < 160; k++) { if (await page.evaluate(() => { const w = window.gameEye.app.world; return w.settled && !w.editLayer?.busy && w.ground.settled && w.trees.settled; })) break; await wait(250); }
  await wait(ms);
};
/** The settler at (x, z) facing (fx, fz) (the camera behind it). */
const stand = (x, z, f, pitch = null, dist = null) => page.evaluate(async ([x, z, f, pitch, dist]) => {
  const app = window.gameEye.app, w = app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], { face: f });
  if (pitch != null) w.ctl.walker.camPitch = pitch; if (dist != null) w.ctl.walker.camDist = dist;
  await app.link.send('move', { at: [x, w.realm.groundAt(x, z), z] });
}, [x, z, f, pitch, dist]);
const use = async () => { if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyF'); };
const closeWin = async () => { await page.keyboard.press('Escape'); await wait(300); if (await page.locator('.fa-town-win').count()) { await tap('.fa-town-win .uk-x'); await wait(300); } };
const landing = () => page.evaluate(() => window.gameEye.app.link.view.towns.landing);

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await wait(500);
  await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
  await page.locator('.fa-new input').fill(seed);
  await tap('[data-act=start]');
  await wait(800);
  if (await page.locator('.gdlg-ok').count()) await page.locator('.gdlg-ok').first().click();
  for (let k = 0; k < 200 && (await S()).mode !== 'play'; k++) await wait(2500);
  for (let k = 0; k < 40 && !(await S()).settled; k++) await wait(500);
  await wait(1500);
  log('playing');
  const st0 = await S();
  const P = st0.places, L = P?.landing;
  check('the realm\'s towns are places in the sim: the Landing, two villages, the frontier camp', L && Object.values(P).map(p => p.kind).sort().join() === 'landing,outpost,village,village', JSON.stringify(Object.values(P || {}).map(p => [p.kind, p.name])));
  check('the Landing is tier 1, its first list 100 logs · 60 stone · 20 iron ore', st0.towns.landing.tier === 1, JSON.stringify(st0.towns.landing));
  const T = await page.evaluate(() => { const t = window.gameEye.app.world.realm.startTown(); return { x: t.x, z: t.z, yaw: t.yaw, preset: t.preset, R: t.R, level: t.level }; });
  check('the Landing is House Kit\'s frontier town', T.preset === 'frontier-town', T.preset);
  numbers.landing = T;

  // ---------------------------------------------------------------- the Landing at tier 1: one view from outside the town
  /** A point of the town's own frame (the House Kit preset's x / z) in the world (Realm Kit townToWorld). */
  const townPt = (lx, lz) => { const c = Math.cos(T.yaw), s = Math.sin(T.yaw); return [T.x + lx * c + lz * s, T.z - lx * s + lz * c]; };
  const view = townPt(30, 5), look = townPt(-26, -10);
  numbers.view = view;
  const overview = async name => {
    await stand(view[0], view[1], look, -0.5, phone ? 34 : 28);
    await settle(2500);
    await page.evaluate(() => window.gameEye.app.world.towns.update(window.gameEye.app.world.camera));
    await wait(2500);
    await shot(name);
  };
  await overview('landing-tier1');

  // ---------------------------------------------------------------- the board: walk up, Use opens it
  const b = L.board, B = await page.evaluate(() => window.gameEye.app.board);
  const fx = -Math.sin(B.yaw), fz = -Math.cos(B.yaw);                     // the board's front (−z turned by its yaw)
  await stand(b[0] + fx * 2.6, b[2] + fz * 2.6, [b[0], b[2]], -0.22, 6);
  await settle(1500);
  const tg = (await S()).target;
  check('at the board, Use is on the town board', tg?.kind === 'thing' && /board/.test(tg?.id || ''), JSON.stringify(tg));
  await use();
  await page.waitForSelector('.fa-town-win', { timeout: 5000 }).catch(() => {});
  const boardText = await page.evaluate(() => document.querySelector('.fa-town-win')?.innerText || '');
  check('the board opens: tier 1, the next list in one line with counts', /Tier 1 of 5/.test(boardText) && /Logs 0 \/ 100/.test(boardText) && /Stone 0 \/ 60/.test(boardText) && /Iron Ore 0 \/ 20/.test(boardText), boardText.slice(0, 200));
  await shot('board');
  await closeWin();

  // ---------------------------------------------------------------- deliver the first ask (granted goods: a debug world)
  for (const [item, n] of [['log', 100], ['stone', 60], ['iron_ore', 20]]) await send('grant', { item, n });
  await page.evaluate(() => { const a = window.gameEye.app; a.T['town.stageSeconds'] = 8; a.link.tune('town.stageSeconds', 8); });   // (this test only: 8 s a stage)
  await use(); await page.waitForSelector('.fa-town-win', { timeout: 5000 }).catch(() => {});
  const handBtn = await page.locator('.fa-town-win [data-give=bag]').first().innerText().catch(() => '');
  check('the board offers "Hand in from your bag" with the count it takes', /Hand in from your bag: 180/.test(handBtn), handBtn);
  await tap('.fa-town-win [data-give=bag]');
  await wait(900);
  let L1 = await landing();
  check('the full list starts the Camp\'s building sites: 3 at once, the fourth waits', L1.build?.tier === 2 && Object.keys(L1.build.sites).length === 3 && L1.build.queue.length === 1, JSON.stringify(L1.build));
  const bagAfter = (await S()).bag.filter(Boolean).filter(s => ['log', 'stone', 'iron_ore'].includes(s.item)).length;
  check('the list took the goods from the bag', bagAfter === 0);
  await wait(400);
  await shot('board-building');
  await closeWin();

  // ---------------------------------------------------------------- the workshop's site at every stage
  const site = await page.evaluate(() => {
    const w = window.gameEye.app.world, p = window.gameEye.app.link.view.world.places.landing, s = w.towns.towns.find(o => o.t.id === p.realmId), H = s?.siteHouses.get('workshop');
    if (!H) return null;
    return { at: H.at, w: H.w, d: H.d };
  });
  check('the workshop\'s site is drawn by Realm Kit (a House Kit building site)', !!site, JSON.stringify(site));
  if (site) {
    // from the main street, beside it (the camera stays over the street, out of the houses)
    const [vx, vz] = townPt(site.at[0] + 17, 1), at = townPt(site.at[0], site.at[1]);
    await stand(vx, vz, at, -0.34, phone ? 10 : 9);
    const seen = new Set();
    for (let k = 0; k < 140 && seen.size < 5; k++) {
      const s = (await landing()).build?.sites?.workshop;
      const n = s ? (s.done ? 5 : s.stage) : (await landing()).tier >= 2 ? 5 : 0;
      if (n >= 1 && !seen.has(n)) { seen.add(n); await wait(phone ? 900 : 600); await shot(`site-stage${n}`); log('stage', n); }
      await wait(250);
    }
    check('the workshop went through stages 1-5, a picture of each', seen.size === 5, [...seen].join(','));
  }
  // ---------------------------------------------------------------- two sites finish, then the tier; the banners
  let finished = 0, banner = '';
  for (let k = 0; k < 200; k++) {
    const t = await landing();
    finished = t.build ? Object.values(t.build.sites).filter(s => s.done).length : 4;
    const bt = await page.evaluate(() => document.querySelector('.fa-banner.on')?.innerText || '');
    if (bt && !banner) { banner = bt; await shot('banner'); }
    if (t.tier >= 2 && banner) break;
    await wait(300);
  }
  check('two (and more) sites finished', finished >= 2, String(finished));
  L1 = await landing();
  check('the last stage done: the Landing is tier 2 (Camp)', L1.tier === 2 && !L1.build, JSON.stringify({ tier: L1.tier, build: !!L1.build }));
  check('a banner shows when the tier and its services open', /is (now a Camp|open)/.test(banner), banner.replace(/\n/g, ' | '));
  await wait(9000);                                                      // (the banners pass)
  await overview('landing-tier2');

  // ---------------------------------------------------------------- the workshop's window: vehicles + parts; buy a motorbike
  const ws = L.services.workshop;
  await stand(ws[0], ws[2], [b[0], b[2]], -0.2, 6);
  await settle(800);
  const tg2 = (await S()).target;
  check('at the workshop door, Use is on the Workshop', tg2?.kind === 'thing' && /svc:landing:workshop/.test(tg2?.id || ''), JSON.stringify(tg2));
  await use();
  await page.waitForSelector('.fa-town-win', { timeout: 5000 }).catch(() => {});
  const wsText = await page.evaluate(() => document.querySelector('.fa-town-win')?.innerText || '');
  check('the workshop\'s window: motorbikes for sale, 5 % off in town', /Motorbike/.test(wsText) && /5 % off/.test(wsText), wsText.slice(0, 220).replace(/\n/g, ' | '));
  await send('grantCredits', { n: 900 });
  await wait(400);
  await shot('service-workshop');
  await tap('.fa-town-win [data-vbuy=motorbike]');
  await wait(900);
  const vs = (await S()).vehicles;
  check('a motorbike bought at the workshop waits on the garage pad', vs.some(v => v.kind === 'motorbike'), JSON.stringify(vs.map(v => v.kind)));
  // the parts tab
  await tap('.fa-town-win .uk-tab[data-tab=buy]'); await wait(400);
  const buyText = await page.evaluate(() => document.querySelector('.fa-town-win')?.innerText || '');
  check('the workshop sells fittings and gear sets with price and today\'s stock', /Fittings/.test(buyText) && /left today/.test(buyText), buyText.slice(0, 160).replace(/\n/g, ' | '));
  await shot('service-workshop-buy');
  // a toast while the window is open never covers its title (phone leftover from H8)
  await page.evaluate(() => window.gameEye.app.toast('A test toast while a window is open.', 'info', 4000));
  await wait(300);
  const cover = await page.evaluate(() => { const t = document.querySelector('.uk-toast')?.getBoundingClientRect(), h = document.querySelector('.fa-town-win .uk-win-head')?.getBoundingClientRect(); return t && h ? { overlap: !(t.bottom <= h.top || t.top >= h.bottom || t.right <= h.left || t.left >= h.right), t: [t.top, t.bottom], h: [h.top, h.bottom] } : null; });
  check('a toast does not cover the window\'s title', cover && !cover.overlap, JSON.stringify(cover));
  await shot('toast-over-window');
  await closeWin();

  // ---------------------------------------------------------------- the trading post: sell logs (the Camp pays 10 % more)
  await send('grant', { item: 'log', n: 10 });
  const tp = L.services['trading-post'];
  await stand(tp[0], tp[2], [b[0], b[2]], -0.2, 6); await settle(600);
  await use(); await page.waitForSelector('.fa-town-win', { timeout: 5000 }).catch(() => {});
  await tap('.fa-town-win .uk-tab[data-tab=sell]'); await wait(400);
  const sellText = await page.evaluate(() => document.querySelector('.fa-town-win')?.innerText || '');
  check('the trading post pays 3.3 credits a log at the Camp (+10 %)', /Pays 3\.3 credits each/.test(sellText), sellText.slice(0, 200).replace(/\n/g, ' | '));
  const cr0 = (await S()).credits;
  await tap('.fa-town-win [data-sell=log][data-n="10"]'); await wait(600);
  check('10 logs sold for 33 credits', (await S()).credits === cr0 + 33, `${cr0} → ${(await S()).credits}`);
  await shot('service-trading-sell');
  await closeWin();

  // ---------------------------------------------------------------- the map: town pins; Go home clear of the bar
  await page.evaluate(() => window.gameEye.app.toggleMap());
  await wait(1500);
  if ((await S()).map) {
    const gh = await page.evaluate(() => { const r = e => e?.getBoundingClientRect(); const g = r(document.querySelector('.fa-map-home')); const bars = [...document.querySelectorAll('.rk-fm-tools, .rk-fm-scale, .rk-fm-card')].filter(e => e.offsetParent).map(r); return { g: g && [g.top, g.bottom, g.left, g.right], hit: g ? bars.some(b => !(g.bottom <= b.top || g.top >= b.bottom || g.right <= b.left || g.left >= b.right)) : null }; });
    check('the map\'s Go home button clears the map\'s bottom bar and scale', gh.hit === false, JSON.stringify(gh));
    await shot('map');
    await page.evaluate(() => window.gameEye.app.toggleMap()); await wait(600);
  } else check('the map opens', false);

  const sx = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('no sideways scroll', !sx);
} catch (e) { check('the run finished', false, String(e?.stack || e)); }
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' || '));
writeFileSync(`${out}/h10-${tag}.json`, JSON.stringify({ results, errors, numbers }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await ctx.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
