// Farhaul H3 — base, bed, crafting in the browser (desktop 1366 × 860, or --phone 390 × 664): a new debug world (seed
// 4242, ?debug=1 for the grant command), goods granted; the Builder in hand shows the piece menu and the ghost; a first
// foundation placed through the crosshair (Use); a 3-wall hut with a flat roof and a bed (the same sim commands the
// builder sends, each with its height patch); die → wake beside the bed inside the hut; a workbench makes planks; a
// sawmill yard (crate + sawmill + a smelter with no fuel showing its sign) runs; Return home from 40 m out (key H on
// desktop, the ☰ row on a phone, and the full map's Go home button), a cancelled wind-up; the Landing's board opens with
// its first ask; the tool in hand follows the belt; 0 console errors.
//   node prototypes/farhaul/tools/h3-check.mjs [--phone] [--seed 4242]
// → prototypes/farhaul/shots/h3/<device>-{builder,hut,hut-inside,workbench,sawmill-yard,machine,return-windup,map-home,board}.png
//   + h3-<device>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farhaul/shots/h3';
const seed = opt('seed') || '4242';
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const profile = `test-results/farhaul/profile-h3-${tag}`;
rmSync(profile, { recursive: true, force: true });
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
const refused = ev => ev.find(e => e.type === 'refused');

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
  await page.locator('.fa-new input').fill(seed);
  await tap('[data-act=start]');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 500000, polling: 500 });
  for (let k = 0; k < 40 && !(await S()).settled; k++) await page.waitForTimeout(500);
  await page.waitForTimeout(1500);
  log('playing');

  // ---------------------------------------------------------------- a flat, open spot near the Landing (hut + yard)
  const spot = await page.evaluate(() => {
    const w = window.gameEye.app.world, R = w.realm, L = w.landing(), t = R.startTown();
    const flat = (x, z) => { let lo = Infinity, hi = -Infinity; for (let a = -10; a <= 12; a += 2) for (let b = -6; b <= 8; b += 2) { if (R.waterAt(x + a, z + b) !== null) return null; const h = R.groundAt(x + a, z + b); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo; };
    const clear = (x, z) => [...w.trees.colliders(x + 1, z + 1, 11), ...(w.detail?.colliders(x + 1, z + 1, 11) || [])].length === 0;
    const onRoad = (x, z) => { const n = R.netAt?.(x, z); return !!(n && (n.road < 8 || n.trail < 4 || n.town)); };
    let best = null; const why = { town: 0, road: 0, flat: 0, clear: 0 };
    for (let r = 20; r < 260 && !best; r += 6) for (let a = 0; a < 24 && !best; a++) {
      const x = L[0] + Math.cos(a / 24 * 6.283) * r, z = L[2] + Math.sin(a / 24 * 6.283) * r;
      if (Math.hypot(x - t.x, z - t.z) < t.R + 25) { why.town++; continue; }
      if (onRoad(x, z) || onRoad(x + 10, z) || onRoad(x, z + 8)) { why.road++; continue; }
      const f = flat(x, z); if (f == null || f > 1.2) { why.flat++; continue; }
      if (!clear(x, z)) { why.clear++; continue; }
      best = [x, R.groundAt(x, z), z];
    }
    return best || why;
  });
  check('a flat open spot near the Landing', Array.isArray(spot), JSON.stringify(spot));
  const placeAt = (x, z, yawTo = null) => page.evaluate(([x, z, f]) => { const w = window.gameEye.app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], f ? { face: f } : {}); }, [x, z, yawTo]);
  await placeAt(spot[0] + 1, spot[2] + 9, [spot[0], spot[2]]);
  await page.waitForTimeout(1200);
  for (const [item, n] of [['plank', 200], ['log', 60], ['stone', 120], ['iron_ore', 30]]) await send('grant', { item, n });

  // ---------------------------------------------------------------- the Builder: menu + ghost + a foundation by the crosshair
  if (phone) await tap('.fa-hot[data-belt=builder]'); else await page.keyboard.press('Digit4');
  await page.waitForTimeout(400);
  await page.waitForSelector('.fa-buildbar:not([hidden])', { timeout: 5000 });
  const st0 = await S();
  check('the Builder in hand shows the piece menu and a hammer in the hand', st0.held === 'builder' && st0.inHand === 'tool_hammer', JSON.stringify({ held: st0.held, inHand: st0.inHand }));
  // look down at the ground in front (camera pitch) until the ghost fits
  let ok = false;
  for (let k = 0; k < 14 && !ok; k++) {
    await page.evaluate(() => { const W = window.gameEye.app.world.ctl.walker; W.camPitch = Math.max(-1.2, W.camPitch - 0.06); });
    await page.waitForTimeout(250);
    const a = (await S()).aim; ok = !!a?.ok;
  }
  const aim0 = (await S()).aim;
  await shot('builder');
  check('the ghost fits on open ground (green, with its cost)', aim0?.ok, JSON.stringify(aim0));
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyF');
  await page.waitForTimeout(800);
  let st = await S();
  check('Use places the first foundation: a new base', st.bases.length === 1 && st.bases[0].pieces === 1, JSON.stringify(st.bases));
  // take it down again (refund), then build the hut where we want it with the builder's own commands
  if (st.bases.length) {
    if (phone) await tap('.fa-buildbar [data-act=remove]'); else await page.keyboard.press('KeyX');
    await page.waitForTimeout(800);
    st = await S();
    check('Take down removes it and refunds the planks', st.bases.length === 0, JSON.stringify(st.bases));
  }

  // ---------------------------------------------------------------- the hut: 3 walls, a flat roof, a bed
  await placeAt(spot[0] + 1, spot[2] + 5, [spot[0], spot[2]]);
  await page.waitForTimeout(600);
  const hut = await page.evaluate(async ([x, z]) => {
    const app = window.gameEye.app, R = app.world.realm, B = app.builder;
    const W = app.world.ctl.walker; await app.link.send('move', { at: [W.x, W.y, W.z] });
    let lo = Infinity, hi = -Infinity; for (const a of [-2, 0, 2]) for (const b of [-2, 0, 2]) { const h = R.groundAt(x + a, z + b); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const floor = Math.round(Math.max(lo + 0.5, hi) * 1000) / 1000;
    const refusals = [];
    const ev0 = await app.link.send('build', { at: [x, floor, z], yaw: 0, row: [0, 0, 0, 0, 'foundation-low', 'timber'], patch: B.patchAt(x, z) });
    const base = ev0.find(e => e.type === 'built')?.base; if (!base) return { refusals: [ev0.find(e => e.type === 'refused')] };
    for (const row of [[0, 0, 0, 0, 'wall', 'timber'], [0, 0, 0, 1, 'wall', 'timber'], [0, 0, 0, 3, 'wall', 'timber'], [0, 0, 1, 0, 'roof-flat', 'timber']]) {
      const ev = await app.link.send('build', { base, row, patch: B.patchAt(x, z) }); const r = ev.find(e => e.type === 'refused'); if (r) refusals.push(r);
    }
    const evb = await app.link.send('place', { kind: 'bed', at: [x + 0.9, floor, z - 0.3], yaw: Math.PI, patch: B.patchAt(x, z) });   // head to the back wall
    const r = evb.find(e => e.type === 'refused'); if (r) refusals.push(r);
    return { base, floor, refusals, bed: app.link.view.me.bed };
  }, [spot[0], spot[2]]);
  st = await S();
  check('a 3-wall hut with a flat roof (5 pieces) and a bed', st.bases[0]?.pieces === 5 && hut.bed && !hut.refusals.length, JSON.stringify(hut));
  await page.waitForTimeout(800);
  // the hut from the open side
  // the ghost of a doorway on the hut's open side
  await page.evaluate(([x, z]) => { const w = window.gameEye.app.world, px = x - 3.5, pz = z + 6.5; w.placeWalker([px, w.realm.groundAt(px, pz), pz], { face: [x, z + 2] }); window.gameEye.app.builder.pick('wall-door'); }, [spot[0], spot[2]]);
  await page.waitForTimeout(600);
  ok = false;
  for (let k = 0; k < 24 && !ok; k++) {
    await page.evaluate(k => { const W = window.gameEye.app.world.ctl.walker; W.camPitch = 0.1 - k * 0.05; }, k);
    await page.waitForTimeout(250);
    const a = (await S()).aim; ok = !!a?.ok && a.row?.[0] === 0 && a.row?.[1] === 1 && a.row?.[2] === 0 && a.row?.[3] === 0 && a.base === hut.base;   // the south edge of the hut's square
  }
  await page.waitForTimeout(500);
  await shot('builder-wall');
  check('aiming at the open side of the hut: a doorway fits there', ok, JSON.stringify((await S()).aim));
  await page.evaluate(([x, z]) => { const w = window.gameEye.app.world, px = x - 6, pz = z + 5; w.placeWalker([px, w.realm.groundAt(px, pz), pz], { face: [x + 0.3, z] }); w.ctl.walker.camPitch = -0.42; w.ctl.walker.camDist = 5.5; }, [spot[0], spot[2]]);
  if (phone) await tap('.fa-hot[data-belt=axe]'); else await page.keyboard.press('Digit1');
  await page.waitForTimeout(1800);
  await shot('hut');

  // ---------------------------------------------------------------- die → wake at the bed, inside the hut
  const bag0 = JSON.stringify((await S()).bag);
  await send('die');
  await page.waitForTimeout(9000);
  st = await S();
  const wake = st.bed?.at;
  const dWake = wake ? Math.hypot(st.at[0] - wake[0], st.at[2] - wake[2]) : null;
  check('after a fall you wake beside the bed, on the hut floor', wake && dWake < 0.8 && Math.abs(st.at[1] - hut.floor) < 0.3, `${dWake?.toFixed(2)} m from the wake spot, feet ${st.at[1]} vs floor ${hut.floor}`);
  check('dying kept the whole bag (setting off)', JSON.stringify(st.bag) === bag0);
  await page.waitForTimeout(1500);
  await shot('hut-inside');

  // ---------------------------------------------------------------- workbench, crate, the sawmill yard
  await placeAt(spot[0] + 4, spot[2] + 6, [spot[0] + 6, spot[2]]);
  await page.waitForTimeout(500);
  const yard = await page.evaluate(async ([x, z]) => {
    const app = window.gameEye.app, R = app.world.realm, B = app.builder, W = app.world.ctl.walker;
    await app.link.send('move', { at: [W.x, W.y, W.z] });
    const put = async (kind, dx, dz, yaw) => { const px = x + dx, pz = z + dz; const ev = await app.link.send('place', { kind, at: [px, R.groundAt(px, pz), pz], yaw, patch: B.patchAt(px, pz) }); return ev.find(e => e.type === 'refused') || ev.find(e => e.type === 'placed')?.fixture; };
    return { bench: await put('workbench', 4, 6.5, Math.PI), crate: await put('crate', 6.5, 2, 0), mill: await put('sawmill', 9.5, 2, -Math.PI / 2), smelter: await put('smelter', 6.5, -2.5, Math.PI) };
  }, [spot[0], spot[2]]);
  check('workbench, crate, sawmill and smelter placed', ['bench', 'crate', 'mill', 'smelter'].every(k => typeof yard[k] === 'string'), JSON.stringify(yard));
  // the workbench: open it with Use, make 2 planks by hand
  await placeAt(spot[0] + 4, spot[2] + 5.2, [spot[0] + 4, spot[2] + 6.5]);
  await page.waitForTimeout(700);
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyF');
  await page.waitForSelector('.fa-station-win', { timeout: 5000 }).catch(() => {});
  const benchOpen = await page.evaluate(() => !!document.querySelector('.fa-station-win .fa-recipes'));
  check('Use at the workbench opens its recipes', benchOpen);
  const planks0 = (await S()).bag.filter(s => s?.item === 'plank').reduce((n, s) => n + s.n, 0);
  if (benchOpen) await tap('.fa-station-win [data-make=planks][data-n="1"]');
  await page.waitForTimeout(600);
  await shot('workbench');
  await page.waitForTimeout(2200);
  const planks1 = (await S()).bag.filter(s => s?.item === 'plank').reduce((n, s) => n + s.n, 0);
  check('Planks by hand: 1 log → 2 planks in 2 s', planks1 === planks0 + 2, `${planks0} → ${planks1}`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  if (await page.evaluate(() => !!document.querySelector('.fa-station-win'))) await page.evaluate(() => window.gameEye.app.windows.closeAll());
  // logs and iron ore into the crate (through the crate's own window)
  await placeAt(spot[0] + 6.5, spot[2] + 3.4, [spot[0] + 6.5, spot[2] + 2]);
  await page.waitForTimeout(700);
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyF');
  await page.waitForSelector('.fa-station-win [data-all=in]', { timeout: 5000 }).catch(() => {});
  if (await page.evaluate(() => !!document.querySelector('.fa-station-win [data-all=in]'))) await tap('.fa-station-win [data-all=in]');
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.gameEye.app.windows.closeAll());
  st = await S();
  const crateHas = await page.evaluate(id => window.gameEye.app.link.view.containers[id]?.slots.filter(Boolean).map(s => s.item + ' ' + s.n), yard.crate);
  check('"Put all goods in" filled the crate from the bag', crateHas?.some(s => s.startsWith('log')), JSON.stringify(crateHas));
  await page.waitForTimeout(11000);   // two sawmill batches
  st = await S();
  const mill = st.things.find(t => t.id === yard.mill), smelter = st.things.find(t => t.id === yard.smelter);
  const crateNow = await page.evaluate(id => window.gameEye.app.link.view.containers[id]?.slots.filter(Boolean).reduce((o, s) => ((o[s.item] = (o[s.item] || 0) + s.n), o), {}), yard.crate);
  check('the sawmill works the yard: planks into the crate', mill?.status === 'working' && crateNow.plank >= 8, JSON.stringify({ mill, crateNow }));
  check('the smelter shows its sign: out of fuel', smelter?.status === 'noFuel' && (await page.evaluate(() => window.gameEye.app.fx.signCount)) >= 1, JSON.stringify(smelter));
  await page.evaluate(([x, z]) => { const w = window.gameEye.app.world, px = x + 3.5, pz = z + 9.5; w.placeWalker([px, w.realm.groundAt(px, pz), pz], { face: [x + 8, z + 0.5] }); w.ctl.walker.camPitch = -0.5; w.ctl.walker.camDist = 7; }, [spot[0], spot[2]]);
  await page.waitForTimeout(1800);
  await shot('sawmill-yard');
  // the machine's window
  await placeAt(spot[0] + 9.5, spot[2] + 4.1, [spot[0] + 9.5, spot[2] + 2]);
  await page.waitForTimeout(700);
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyF');
  await page.waitForSelector('.fa-station-win .fa-sign', { timeout: 5000 }).catch(() => {});
  const machineWin = await page.evaluate(() => document.querySelector('.fa-station-win')?.innerText || '');
  check('the sawmill window: sign, rate (48 planks a minute), the storage it uses', /Working/.test(machineWin) && /48 Planks a minute/.test(machineWin) && /Crate/.test(machineWin), machineWin.slice(0, 200).replace(/\s+/g, ' '));
  await shot('machine');
  await page.evaluate(() => window.gameEye.app.windows.closeAll());

  // ---------------------------------------------------------------- Return home: a cancelled wind-up, then home to the bed
  await page.evaluate(() => { const W = window.gameEye.app.world.ctl.walker; W.camDist = 7.5; W.camPitch = -0.28; });
  await placeAt(spot[0] + 40, spot[2] + 30, null);
  await page.waitForTimeout(1200);
  const startReturn = async () => {
    if (phone) { await tap('.fa-menu-btn'); await page.waitForSelector('[data-m=home]'); await tap('[data-m=home]'); }
    else await page.keyboard.press('KeyH');
  };
  await startReturn();
  await page.waitForTimeout(700);
  // walk: cancels
  await page.evaluate(() => { const w = window.gameEye.app.world, W = w.ctl.walker; w.placeWalker([W.x + 3, W.y, W.z + 3]); });
  await page.waitForTimeout(800);
  st = await S();
  check('moving cancels the wind-up', !(await page.evaluate(() => window.gameEye.app.link.view.me.returning)), '');
  // the full map's Go home button
  if (phone) await tap('[data-act=map]'); else await page.keyboard.press('KeyM');
  await page.waitForSelector('.fa-map-home', { timeout: 5000 }).catch(() => {});
  const mapBtn = await page.evaluate(() => document.querySelector('.fa-map-home')?.innerText || '');
  check('the full map has a Go home button', /Go home/.test(mapBtn), mapBtn.replace(/\s+/g, ' '));
  await shot('map-home');
  if (mapBtn) await tap('.fa-map-home'); else await startReturn();
  await page.waitForTimeout(1500);
  await shot('return-windup');
  st = await S();
  check('the wind-up runs (the bar and the ring)', !!(await page.evaluate(() => window.gameEye.app.link.view.me.returning)) && await page.evaluate(() => !document.querySelector('.fa-return')?.hidden));
  await page.waitForTimeout(2600);
  st = await S();
  const d2 = wake ? Math.hypot(st.at[0] - wake[0], st.at[2] - wake[2]) : null;
  check('Return home lands beside the bed', d2 != null && d2 < 0.8, `${d2?.toFixed(2)} m`);
  // the cooldown is on the menu row
  await tap('.fa-menu-btn'); await page.waitForSelector('[data-m=home]');
  const row = await page.evaluate(() => document.querySelector('[data-m=home]').innerText);
  check('the cooldown shows on the menu row (2 min)', /ready in 1\d\d s|ready in 120 s/.test(row.replace(/,/g, '')), row.replace(/\s+/g, ' '));
  await page.evaluate(() => window.gameEye.app.windows.closeAll());

  // ---------------------------------------------------------------- the Landing's board
  const board = await page.evaluate(() => window.gameEye.app.board);
  await page.evaluate(b => { const w = window.gameEye.app.world; const x = b.at[0] - Math.sin(b.yaw) * 2.2, z = b.at[2] - Math.cos(b.yaw) * 2.2; w.placeWalker([x, w.realm.groundAt(x, z), z], { face: [b.at[0], b.at[2]] }); }, board);
  await page.waitForTimeout(1500);
  await shot('board-world');
  if (phone) await page.locator('.uk-touch [data-a=use]').tap(); else await page.keyboard.press('KeyF');
  await page.waitForSelector('.fa-station-win .fa-board-ask', { timeout: 5000 }).catch(() => {});
  const boardText = await page.evaluate(() => document.querySelector('.fa-station-win')?.innerText || '');
  check('the Landing board: tier 1 and the first ask (60 logs · 40 stone · 10 iron ore)', /Tier 1/.test(boardText) && /Logs 0 \/ 60/.test(boardText) && /Stone 0 \/ 40/.test(boardText) && /Iron Ore 0 \/ 10/.test(boardText), boardText.slice(0, 220).replace(/\s+/g, ' '));
  await shot('board');
  await page.evaluate(() => window.gameEye.app.windows.closeAll());

  // ---------------------------------------------------------------- the tool in hand follows the belt
  if (phone) await tap('.fa-hot[data-belt=pick]'); else await page.keyboard.press('Digit2');
  await page.waitForTimeout(600);
  check('the pick in hand when the pick is picked', (await S()).inHand === 'tool_pick');
  // no sideways scroll on the page
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('no sideways scroll', wide <= 0, String(wide));
} catch (e) {
  log('FAILED', e.stack || e.message);
  results.push({ name: 'run finished', ok: false, detail: e.message });
  await shot('failed').catch(() => {});
}
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await ctx.close();
writeFileSync(`${out}/h3-${tag}.json`, JSON.stringify({ tag, seed, results, errors }, null, 1));
const bad = results.filter(r => !r.ok).length;
log(`${results.length - bad}/${results.length} passed`);
process.exit(bad ? 1 : 0);
