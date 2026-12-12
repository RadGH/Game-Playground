// Farhaul H11 — levels and blueprints in the browser (desktop 1366 × 860, or --phone 390 × 664): a new debug world
// (seed 4242) grows the Landing to tier 3 and is given 50 iron bars and some credits, then plays by the NORMAL rules
// (debugEnd: tier locks and blueprints on); the level chip on the HUD; hand the bars in at the board → the level-up
// moment (the banner, the chip); a vehicle pad refused without its blueprint (named); the blueprint tree opened with B
// (desktop) or by tapping the chip (phone): six branches, tier rows, cards with their state, lines between; the
// Vehicles branch, the Bicycle card's detail (numbers), Learn; the keyboard / controller menu navigation moves between
// cards; tier 4 cards say which tier opens them; the survey office's Blueprints tab: give them back (free today), the
// points return; the second change costs 50 credits; no sideways scroll; 0 console errors.
//   node prototypes/farhaul/tools/h11-check.mjs [--phone] [--seed 4242] [--fresh]
// → prototypes/farhaul/shots/h11/<device>-*.png + h11-<device>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farhaul/shots/h11';
const seed = opt('seed') || '4242';
mkdirSync(out, { recursive: true });
const results = [], errors = [], numbers = {};
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const profile = `test-results/farhaul/profile-h11-${tag}`;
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
const stand = (x, z, f, pitch = null, dist = null) => page.evaluate(async ([x, z, f, pitch, dist]) => {
  const app = window.gameEye.app, w = app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], { face: f });
  if (pitch != null) w.ctl.walker.camPitch = pitch; if (dist != null) w.ctl.walker.camDist = dist;
  await app.link.send('move', { at: [x, w.realm.groundAt(x, z), z] });
}, [x, z, f, pitch, dist]);
const text = sel => page.evaluate(s => document.querySelector(s)?.innerText || '', sel);
const closeAll = () => page.evaluate(() => window.gameEye.app.windows.closeAll());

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

  // ---------------------------------------------------------------- set up, then the normal rules
  await send('grantTown', { town: 'landing', tier: 3 });
  await send('grant', { item: 'iron_bar', n: 50 });
  await send('grant', { item: 'plank', n: 10 }); await send('grant', { item: 'stone', n: 30 });
  await send('grantCredits', { n: 200 });
  const end = await send('debugEnd');
  const st0 = await S();
  check('a normal world from here: level 1, no points, the Landing at tier 3', end.some(e => e.type === 'debugEnded') && st0.level === 1 && st0.points === 0 && st0.towns.landing.tier === 3, JSON.stringify([st0.level, st0.points, st0.towns.landing.tier]));
  const chip = await text('.fa-level');
  check('the HUD shows the level chip', /1/.test(chip) && await page.locator('.fa-level').isVisible(), chip);

  // a vehicle pad without its blueprint: refused, the blueprint named
  const L = st0.places.landing, b = L.board;
  const pad = await send('place', { kind: 'vehicle_pad', at: [st0.at[0] + 12, st0.at[1], st0.at[2] + 12], yaw: 0 });
  const pr = pad.find(e => e.type === 'refused');
  check('placing a vehicle pad needs the Bicycle blueprint (refused, named)', pr?.reason === 'needBlueprint' && pr.blueprint === 'bicycle', JSON.stringify(pr));

  // ---------------------------------------------------------------- the level-up moment: hand in the bars at the board
  const B = await page.evaluate(() => window.gameEye.app.board);
  const fx = -Math.sin(B.yaw), fz = -Math.cos(B.yaw);
  await stand(b[0] + fx * 2.6, b[2] + fz * 2.6, [b[0], b[2]], -0.25, 7);
  await settle(1500);
  const xpBefore = (await S()).xp;
  const ev = await send('townDeliver', { town: 'landing', from: 'bag' });
  const ups = ev.filter(e => e.type === 'levelUp');
  await wait(3100);                                                    // (the hand-in toasts pass; the banner stays 4 s)
  await shot('levelup');
  const st1 = await S();
  numbers.handIn = { before: xpBefore, xp: st1.xp, level: st1.level, points: st1.points, ups: ups.map(u => u.level), xpEvents: ev.filter(e => e.type === 'xp') };
  const dv = ev.find(e => e.type === 'delivered'), worth = await page.evaluate(d => Object.entries({ ...d.list }).concat(Object.entries(d.ask)).reduce((s, [g, n]) => s + window.gameEye.app.data.towns.prices[g] * n, 0), dv);
  numbers.handIn.delivered = dv; numbers.handIn.worth = worth;
  check('50 iron bars (and 10 planks to the weekly ask) handed in: +1 XP a credit of worth, level 3, 2 points (two level-ups)', dv?.list?.iron_bar === 50 && st1.xp - xpBefore === worth && st1.level === 3 && st1.points === 2 && ups.length === 2, JSON.stringify(numbers.handIn));
  const banner = await text('.fa-banner.on');
  check('the level-up banner says the level and the points', /Level [23]/.test(banner) && /point/.test(banner), banner.replace(/\n/g, ' | '));
  check('the chip shows level 3 and 2 points to spend', /3/.test(await text('.fa-level .fa-level-n')) && (await text('.fa-level .fa-level-pts')) === '2');
  await wait(2500);                                                    // (the banner passes)

  // ---------------------------------------------------------------- the tree
  if (phone) await tap('.fa-level'); else await page.keyboard.press('KeyB');
  await page.waitForSelector('.fa-bp-win', { timeout: 5000 }).catch(() => {});
  await wait(600);
  const tabs = await page.locator('.fa-bp-win .uk-tab').count();
  check(`Blueprints opens (${phone ? 'a tap on the chip' : 'B'}): six branches`, tabs === 6, `${tabs} tabs`);
  const tree = await page.evaluate(() => ({ rows: document.querySelectorAll('.fa-bp-row').length, cards: document.querySelectorAll('.fa-bp-node').length, links: document.querySelectorAll('.fa-bp-links path').length, head: document.querySelector('.fa-bp-head')?.innerText }));
  check('the Build branch: tier rows, cards, lines between them; the head says level, XP and points', tree.rows >= 3 && tree.cards === 6 && tree.links >= 3 && /Level 3/.test(tree.head) && /2\s*points to spend/.test(tree.head), JSON.stringify(tree));
  await shot('tree-build');
  await tap('.fa-bp-win .uk-tab[data-tab=vehicles]'); await wait(500);
  const cards = await page.evaluate(() => [...document.querySelectorAll('.fa-bp-node')].map(n => [n.dataset.node, n.className.match(/is-(\w+)/)[1], n.querySelector('.fa-bp-st').textContent]));
  numbers.vehicleCards = cards;
  const card = id => cards.find(c => c[0] === id);
  check('Vehicles: Bicycle ready, Motorbike after it, Truck opens at tier 4', card('bicycle')?.[1] === 'ready' && card('motorbike')?.[1] === 'needs' && /After Bicycle/.test(card('motorbike')?.[2]) && card('truck')?.[1] === 'tier' && /Opens at tier 4/.test(card('truck')?.[2]), JSON.stringify(cards));
  await shot('tree-vehicles');
  await tap('.fa-bp-node[data-node=bicycle]'); await wait(400);
  const det = await text('.fa-bp-detail');
  check('the Bicycle card\'s detail: what it opens in numbers, the cost, Learn', /km\/h/.test(det) && /cargo slots/.test(det) && /Vehicle Pad/i.test(det) && /Learn: 1 point/.test(det), det.slice(0, 300).replace(/\n/g, ' | '));
  await page.locator('.fa-bp-detail').scrollIntoViewIfNeeded();
  await shot('node-detail');
  await tap('.fa-bp-detail [data-learn]'); await wait(700);
  const st2 = await S();
  check('Learn: Bicycle learned, 1 point left', st2.blueprints.includes('bicycle') && st2.points === 1, JSON.stringify([st2.blueprints, st2.points]));
  const pad2 = await send('place', { kind: 'vehicle_pad', at: [st2.at[0] + 14, st2.at[1], st2.at[2] + 14], yaw: 0 });
  check('the vehicle pad is no longer refused for its blueprint', !pad2.some(e => e.type === 'refused' && e.reason === 'needBlueprint'), JSON.stringify(pad2.find(e => e.type === 'refused') || 'placed'));
  // the menu navigation (arrow keys here; a controller's d-pad runs the same code) moves between the cards
  if (!phone) {
    await page.evaluate(() => document.activeElement?.blur());
    const before = await page.evaluate(() => window.gameEye.state().blueprintSel);
    const ring = () => page.evaluate(() => document.querySelector('.pad-focus')?.dataset?.node || null);
    let a = null;
    const trail = [];
    for (let k = 0; k < 12 && !a; k++) { await page.keyboard.press('ArrowDown'); await wait(120); a = await ring(); trail.push(await page.evaluate(() => { const e = document.querySelector('.pad-focus'); return e ? (e.dataset.node || e.dataset.tab || e.textContent.trim().slice(0, 16)) : '-'; })); }
    numbers.navTrail = trail;
    await page.keyboard.press('ArrowLeft'); await wait(150);           // (the card beside it in its tier row)
    const c = await ring();
    await page.keyboard.press('Enter'); await wait(600);
    const after = await page.evaluate(() => window.gameEye.state().blueprintSel);
    check('the menu navigation walks the cards and presses one (keys, same as the controller)', a && c && a !== c && after === c, JSON.stringify({ before, ring: [a, c], after, trail }));
  }
  await tap('.fa-bp-win .uk-tab[data-tab=industry]'); await wait(500);
  const later = await page.evaluate(() => document.querySelector('.fa-bp-node[data-node=miner1]')?.innerText || '');
  check('coming-update blueprints are shown and say so', /Coming update/.test(later), later.replace(/\n/g, ' | '));
  await shot('tree-industry');
  await closeAll(); await wait(300);

  // ---------------------------------------------------------------- respec at the survey office
  await send('learnBlueprint', { node: 'mod1' });
  const so = L.services['survey-office'];
  await stand(so[0], so[2], [b[0], b[2]], -0.2, 6); await settle(800);
  await page.evaluate(() => window.gameEye.app.townUI.service('landing', 'survey-office'));
  await page.waitForSelector('.fa-town-win', { timeout: 5000 }).catch(() => {});
  await wait(500);
  const sv = await text('.fa-town-win');
  check('the survey office\'s Blueprints tab: what you learned, give back 2 points free today', /Bicycle and vehicle pad/.test(sv) && /Modules I/.test(sv) && /Give back 2 points: free/.test(sv), sv.slice(0, 400).replace(/\n/g, ' | '));
  await shot('respec-before');
  await tap('.fa-town-win [data-respec]'); await wait(500);
  if (await page.locator('.gdlg-ok').count()) await tap('.gdlg-ok');
  await wait(900);
  const st3 = await S();
  check('given back: no blueprints, 2 points to spend again, credits untouched', st3.blueprints.length === 0 && st3.points === 2 && st3.credits === st2.credits, JSON.stringify([st3.blueprints, st3.points, st3.credits]));
  check('the tree opens after the change', st3.blueprintsOpen);
  await shot('respec-after');
  await closeAll(); await wait(300);
  await send('learnBlueprint', { node: 'bicycle' });
  await page.evaluate(() => window.gameEye.app.townUI.service('landing', 'survey-office')); await wait(600);
  const sv2 = await text('.fa-town-win');
  check('a second change the same day costs 50 credits', /Give back 1 point: 50 credits/.test(sv2), sv2.slice(0, 400).replace(/\n/g, ' | '));
  await shot('respec-paid');
  await closeAll();

  const sx = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('no sideways scroll', !sx);
} catch (e) { check('the run finished', false, String(e?.stack || e)); }
check('0 console errors', errors.length === 0, errors.slice(0, 5).join(' || '));
writeFileSync(`${out}/h11-${tag}.json`, JSON.stringify({ results, errors, numbers }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await ctx.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
