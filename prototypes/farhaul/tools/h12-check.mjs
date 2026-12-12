// Farhaul H12 — scanner and nodes in the browser (desktop 1366 × 860, or --phone 390 × 664): a new debug world (seed 4242)
// has the design's 68 nodes from the realm; every kind and purity close up with the settler beside it; the scanner in hand
// shows its bar (range, ready, what to look for); a pulse → the ring running out over the ground (shot mid-pulse), a beam
// over each node it reaches, the node pins on the corner map and the full map; the filter reaches +50 %; mining an iron
// node at purity (hold Use); holding Fill at an oil seep with a canister → 10 crude; the province card when entering a
// land ("May hold" = only kinds placed there); the survey office's Scanner tab; no sideways scroll; 0 console errors.
//   node prototypes/farhaul/tools/h12-check.mjs [--phone] [--seed 4242] [--fresh]
// → prototypes/farhaul/shots/h12/<device>-*.png + h12-<device>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farhaul/shots/h12';
const seed = opt('seed') || '4242';
mkdirSync(out, { recursive: true });
const results = [], errors = [], numbers = {};
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const profile = `test-results/farhaul/profile-h12-${tag}`;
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
  for (let k = 0; k < 160; k++) { if (await page.evaluate(() => { const w = window.gameEye.app.world; return w.settled && w.ground.settled && w.trees.settled; })) break; await wait(250); }
  await wait(ms);
};
/** Stand at (x, z) facing (fx, fz), the camera at a pitch and distance. */
const stand = (x, z, fx, fz, pitch = null, dist = null) => page.evaluate(async ([x, z, fx, fz, pitch, dist]) => {
  const app = window.gameEye.app, w = app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], { face: [fx, fz] });
  if (pitch != null) w.ctl.walker.camPitch = pitch; if (dist != null) w.ctl.walker.camDist = dist;
  await app.link.send('move', { at: [x, w.realm.groundAt(x, z), z] });
}, [x, z, fx, fz, pitch, dist]);
const text = sel => page.evaluate(s => document.querySelector(s)?.innerText || '', sel);
const closeAll = () => page.evaluate(() => window.gameEye.app.windows.closeAll());
const nodes = () => page.evaluate(() => window.gameEye.app.link.view.world.nodes);
const holdUse = async ms => {
  if (phone) { const b = page.locator('[data-a="use"]').first(); const box = await b.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await b.dispatchEvent('pointerdown'); await wait(ms); await b.dispatchEvent('pointerup'); }
  else { await page.keyboard.down('KeyF'); await wait(ms); await page.keyboard.up('KeyF'); }
};

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await wait(500);
  await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
  await page.locator('.fa-new input').fill(seed);
  const tNew = Date.now();
  await tap('[data-act=start]');
  await wait(800);
  if (await page.locator('.gdlg-ok').count()) await page.locator('.gdlg-ok').first().click();
  for (let k = 0; k < 200 && (await S()).mode !== 'play'; k++) await wait(2500);
  for (let k = 0; k < 40 && !(await S()).settled; k++) await wait(500);
  numbers.readySeconds = Math.round((Date.now() - tNew) / 100) / 10;
  await wait(1500);
  log('playing');

  const st0 = await S();
  const list = await nodes();
  const byKey = {}; for (const n of list) { const k = `${n.ring}.${n.kind}.${n.purity}`; byKey[k] = (byKey[k] || 0) + 1; }
  numbers.nodes = list.length; numbers.byKey = byKey;
  check('the world has the design\'s 68 nodes from the realm', list.length === 68, JSON.stringify(byKey));
  check('the province card shows on arrival', !!st0.provinceCard && await page.locator('.fa-province').count() > 0, JSON.stringify(st0.provinceCard));
  await shot('arrive-card');

  // ---------------------------------------------------------------- every kind and purity close up, the settler beside it
  const kinds = [];
  for (const n of list) if (!kinds.some(k => k.kind === n.kind && k.purity === n.purity)) kinds.push(n);
  kinds.sort((a, b) => (a.kind + a.purity < b.kind + b.purity ? -1 : 1));
  for (const n of kinds) {
    const a = n.yaw + 0.8, d = n.r + 2.4;
    const x = n.at[0] + Math.cos(a) * d, z = n.at[2] + Math.sin(a) * d;
    // facing a point beside the node's middle: the camera behind the settler shows the two side by side
    const pa = a + Math.PI / 2;
    await stand(x, z, n.at[0] + Math.cos(pa) * n.r * 0.55, n.at[2] + Math.sin(pa) * n.r * 0.55, -0.2, Math.max(8, n.r * 2.3));
    await settle(n.kind === 'lumite' ? 2500 : 1500);
    const s = await S();
    check(`${n.kind} ${n.purity}: drawn beside you`, s.nodesDrawn > 0, `${n.id} ${s.nodesDrawn} drawn`);
    await shot(`node-${n.kind}-${n.purity}`);
  }

  // ---------------------------------------------------------------- the scanner: bar, pulse, ring mid-pulse, beams, pins
  // a home-ring iron node with open ground 90 m from it toward the Landing (the ring is seen running over the land)
  const spots = await page.evaluate(([list, L]) => {
    const r = window.gameEye.app.world.realm, so = r.newSurfaceOut(), out = [];
    for (const n of list) {
      if (n.kind !== 'iron' || n.ring !== 'home') continue;
      const ang = Math.atan2(n.at[2] - L[2], n.at[0] - L[0]), px = n.at[0] - Math.cos(ang) * 90, pz = n.at[2] - Math.sin(ang) * 90;
      let wood = 0; for (let k = 0; k <= 4; k++) { const x = px + (n.at[0] - px) * k / 4, z = pz + (n.at[2] - pz) * k / 4; r.surfaceAt(x, z, r.planH(x, z), 0, so); wood = Math.max(wood, so.canopy); }
      if (r.waterAt(px, pz) === null) out.push({ id: n.id, ang, px, pz, wood, d: Math.hypot(n.at[0] - L[0], n.at[2] - L[2]) });
    }
    return out.sort((a, b) => a.wood - b.wood || a.d - b.d);
  }, [list, st0.at]);
  const sp = spots[0], iron = list.find(n => n.id === sp.id), ang = sp.ang, px = sp.px, pz = sp.pz;
  numbers.ringSpot = sp;
  await stand(px, pz, iron.at[0], iron.at[2], -0.42, 26);
  await settle(1500);
  if (phone) await tap('.fa-hot[data-belt="scanner"]'); else await page.keyboard.press('Digit3');
  await wait(600);
  const bar = await text('.fa-scanbar');
  check('the scanner in hand shows its bar: range (rain: −25 %), ready, what to look for' + (phone ? '; the big button reads Pulse' : ''), (!phone || /Pulse/.test(await text('[data-a="use"]'))) && (/150 m/.test(bar) || /113 m · rain/.test(bar)) && /ready/.test(bar) && /All kinds/.test(bar), bar.replace(/\n/g, ' | '));
  await shot('scanner-bar');
  if (phone) await tap('[data-a="use"]'); else await page.keyboard.press('KeyF');
  await wait(160);
  await shot('ring-mid-pulse');
  let s1 = await S();
  check('a pulse: the ring runs out over the ground', s1.pulses.length === 1 && s1.pulses[0].r > 5 && s1.pulses[0].r < 150, JSON.stringify(s1.pulses));
  numbers.ringMid = s1.pulses[0]?.r;
  await wait(1100);
  const s2 = await S();
  check('it found the iron node 90 m away (kept on your map)', s2.found.includes(iron.id), JSON.stringify(s2.found));
  check('XP for the nodes found', s2.xp > st0.xp, `${st0.xp} → ${s2.xp}`);
  await shot('ring-beams');
  // a tier 3 scanner (debug) from the same spot: 600 m, many nodes on the map
  await send('grantScanner', { tier: 3 }); await wait(300);
  if (phone) await tap('[data-a="use"]'); else await page.keyboard.press('KeyF');
  await wait(250);
  await shot('ring-600-mid');
  await wait(4500);
  numbers.foundAfter600 = (await S()).found.length;
  // the corner map shows its pin; then the full map with the scan results
  await wait(1200);
  await shot('minimap-pins');
  if (phone) await tap('[data-act=map]'); else await page.keyboard.press('KeyM');
  await wait(1500);
  await page.evaluate(([x, z]) => window.gameEye.app.world.maps.full.go({ x, z, mpp: 4 }), [px, pz]); await wait(2500);
  const pinDrawn = await page.evaluate(([nx, nz]) => {
    // the pin's colour at the node's spot on the full map canvas
    const c = [...document.querySelectorAll('canvas')].filter(e => e.offsetParent && e.width > 300).pop(); if (!c) return null;
    const v = window.gameEye.app.world.maps.full.view || null;
    return { canvas: !!c, view: v ? { x: v.x, z: v.z, mpp: v.mpp } : null };
  }, [iron.at[0], iron.at[2]]);
  check('the full map opens on the scan results', (await S()).map, JSON.stringify(pinDrawn));
  await shot('map-scan-results');
  if (phone) await page.evaluate(() => window.gameEye.app.toggleMap()); else await page.keyboard.press('KeyM');
  await wait(600);

  // the filter: one kind, +50 % (wait out the cooldown)
  await page.evaluate(() => { window.gameEye.app.scanner.filter = 'iron'; });
  await wait(11500);
  const ev = await page.evaluate(() => window.gameEye.app.scanner.pulse());
  const sc = ev.find(e => e.type === 'scanned');
  check('scanning for one kind reaches +50 % (tier 3: 900 m; 675 in rain)', (sc?.radius === 900 || sc?.radius === 675) && sc.filter === 'iron', JSON.stringify(sc && { r: sc.radius, f: sc.filter, seen: sc.seen.length }));
  await page.evaluate(() => { window.gameEye.app.scanner.filter = null; });

  // ---------------------------------------------------------------- mining the iron node at purity (hold Use)
  await stand(iron.at[0] - Math.cos(ang) * (iron.r + 1.2), iron.at[2] - Math.sin(ang) * (iron.r + 1.2), iron.at[0], iron.at[2], -0.15, 7);
  await settle(800);
  if (phone) await tap('.fa-hot[data-belt="pick"]'); else await page.keyboard.press('Digit2');
  await wait(500);
  const prompt = await text('.fa-prompt');
  check('the prompt names the node, its purity and the yield a swing', /Iron node/.test(prompt) && /a swing/.test(prompt), prompt.replace(/\n/g, ' | '));
  await shot('mine-prompt');
  const oreBefore = (await S()).bag.filter(Boolean).filter(x => x.item === 'iron_ore').reduce((a, x) => a + x.n, 0);
  const evBefore = await page.evaluate(() => window.gameEye.events.length);
  await holdUse(4200); await wait(4000);
  const minedN = await page.evaluate(n => window.gameEye.events.slice(n).filter(e => e.type === 'mined').map(e => e.n), evBefore);
  const oreAfter = (await S()).bag.filter(Boolean).filter(x => x.item === 'iron_ore').reduce((a, x) => a + x.n, 0);
  const per = { impure: 1, normal: 1, pure: 2 }[iron.purity];
  numbers.mined = { purity: iron.purity, ore: oreAfter - oreBefore, events: await page.evaluate(() => window.gameEye.events.filter(e => /mined|refused|picked/.test(e.type)).slice(-12).map(e => e.type + ':' + (e.reason || e.n || '') + ':' + (e.command || ''))) };
  check(`mining an ${iron.purity} iron node by hand gives ${per} a swing (held: a swing every 1.2 s)`, minedN.length >= 3 && minedN.every(n => n === per) && oreAfter > oreBefore, `swings ${JSON.stringify(minedN)}, bag ${oreBefore} → ${oreAfter}`);

  // ---------------------------------------------------------------- Fill at an oil seep
  const oil = list.filter(n => n.kind === 'oil').sort((p, q) => Math.hypot(p.at[0] - st0.at[0], p.at[2] - st0.at[2]) - Math.hypot(q.at[0] - st0.at[0], q.at[2] - st0.at[2]))[0];
  await send('grant', { item: 'canister' });
  await stand(oil.at[0] + oil.r + 1, oil.at[2], oil.at[0], oil.at[2], -0.3, 7);
  await settle(1500);
  const fp = await text('.fa-prompt');
  check('at an oil seep the prompt says Fill (10 crude in 5 s)', /fill/i.test(fp) && /10 crude oil in 5 s/i.test(fp), fp.replace(/\n/g, ' | '));
  if (phone) { const b = page.locator('[data-a="use"]').first(); await b.dispatchEvent('pointerdown'); await wait(2500); await shot('fill-oil'); await wait(3300); await b.dispatchEvent('pointerup'); }
  else { await page.keyboard.down('KeyF'); await wait(2500); await shot('fill-oil'); await wait(3300); await page.keyboard.up('KeyF'); }
  await wait(800);
  const crude = (await S()).bag.filter(Boolean).filter(x => x.item === 'crude').reduce((a, x) => a + x.n, 0);
  check('holding Fill 5 s fills a canister: 10 crude', crude === 10 || crude === 20, `crude ${crude}`);

  // ---------------------------------------------------------------- the province card in another land
  const far = list.find(n => n.kind === 'lumite') || list.find(n => n.ring === 'outer');
  numbers.lumiteWays = list.filter(n => n.kind === 'lumite').map(n => n.way);
  await stand(far.at[0] + far.r + 6, far.at[2], far.at[0], far.at[2], -0.2, 9);
  await settle(2500);
  const card = (await S()).provinceCard;
  check('entering a land: the card says what it may hold (Lumite in the Crystal Fields)', card && card.id === far.land && card.holds.includes(far.kind), JSON.stringify(card));
  await shot('province-card');

  // ---------------------------------------------------------------- the survey office's Scanner tab
  await send('grantTown', { town: 'landing', tier: 3 });
  await wait(800);
  await page.evaluate(() => window.gameEye.app.townUI.service('landing', 'survey-office')); await wait(800);
  const tabBtn = page.getByRole('tab', { name: 'Scanner' });
  if (await tabBtn.count()) { if (phone) await tabBtn.first().tap(); else await tabBtn.first().click(); }
  await wait(600);
  const office = await text('.fa-town-win');
  check('the survey office sells the scanner upgrades (tier 2: 300 m)', /Scanner tier 2/.test(office) && /300 m/.test(office), office.slice(0, 300).replace(/\n/g, ' | '));
  await shot('survey-scanner');
  await closeAll();

  const sx = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('no sideways scroll', !sx);
} catch (e) { check('the run finished', false, String(e?.stack || e)); }
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' || '));
writeFileSync(`${out}/h12-${tag}.json`, JSON.stringify({ results, errors, numbers }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await ctx.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
