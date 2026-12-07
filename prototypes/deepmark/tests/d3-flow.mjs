// Deepmark round D3 in a browser: Millbridge's new people and places (Odile the enchanter: disenchant + enchant; the
// strongbox; the character sheet; toasts beside a window), then the road out to the Mill Fields: a fight with a pack, the
// waystone found, back to Millbridge by the waystone and out again by the town's waystone. Fails on any console error.
// Pictures in shots/d3/, numbers in shots/d3/flow-<dev>.json.
//   node prototypes/deepmark/tests/d3-flow.mjs [--desktop|--phone]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--fields') ? 'fields' : null;
const OUT = fileURLToPath(new URL('../shots/d3/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
let bad = false;
const check = (r, ok, what) => { r.checks.push({ what, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', r.dev, what); if (!ok) bad = true; };
for (const dev of devs) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  const r = { dev, checks: [] };
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const play = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
  const win = id => page.waitForSelector(`.uk-win.${id}`, { timeout: 20000 });
  const closeAll = () => page.evaluate(() => window.deepmark.windows.closeAll());
  const walkTo = (x, z, ms = 60000) => page.evaluate(([x, z, ms]) => new Promise(done => {
    const P = window.deepmark.play; P.input.moveTo = { x, z }; const t0 = performance.now();
    const f = () => { const d = Math.hypot(P.hero.x - x, P.hero.z - z); if (d < 1.2 || performance.now() - t0 > ms) done(Math.round(d * 10) / 10); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }), [x, z, ms]);

  if (only !== 'fields') {
    await page.goto('http://localhost:8401/prototypes/deepmark/index.html?go=town&cls=mage&town=7');
    await play();
    // gear to work with: three pieces in the bag (magic, rare, a common one) and some gold
    await page.evaluate(async () => {
      const app = window.deepmark, c = app.play.char;
      const { makePiece } = await import('./js/rules/shop.js');
      const { makeRng } = await import('../oathwild/js/rules/farhold.js');
      const rng = makeRng(5);
      c.bag.push(makePiece(app.rules, app.D, c, 'wand', 'magic', 3, rng, 't-wand'), makePiece(app.rules, app.D, c, 'ring', 'rare', 6, rng, 't-ring'), makePiece(app.rules, app.D, c, 'dagger', 'magic', 2, rng, 't-dag'), makePiece(app.rules, app.D, c, 'dagger', 'normal', 2, rng, 't-plain'));
      c.gold = 900;
    });
    // Odile: walk over, talk, Disenchant a magic dagger
    const odile = await page.evaluate(() => { const n = window.deepmark.play.npcs.find(q => q.id === 'enchanter'); return n && [n.x, n.z]; });
    check(r, !!odile, 'Odile the enchanter stands in Millbridge');
    await page.evaluate(() => { const P = window.deepmark.play; const n = P.npcs.find(q => q.id === 'enchanter'); P.input.moveTo = { x: n.x, z: n.z, talk: n.id }; });
    await win('dm-talkwin');
    await shot('01-odile-talk');
    for (let i = 0; i < 30 && !(await page.locator('.dm-talkwin [data-rep]', { hasText: 'Break pieces' }).count()); i++) { await page.locator('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]').first().click().catch(() => {}); await page.waitForTimeout(200); }
    await page.locator('.dm-talkwin [data-rep]', { hasText: 'Break pieces' }).click();
    await win('dm-enchwin');
    await page.locator('.dm-enchwin [data-en="t-dag"]').click();
    await page.waitForTimeout(300);
    await shot('02-disenchant-preview');
    const dust0 = await page.evaluate(() => window.deepmark.play.char.dm.mats?.dust || 0);
    await page.locator('[data-endo="break"]').click();
    await page.waitForTimeout(400);
    const dust1 = await page.evaluate(() => window.deepmark.play.char.dm.mats?.dust || 0);
    check(r, dust1 > dust0, `a magic dagger broke into dust (${dust0} → ${dust1})`);
    await shot('03-disenchant-got');
    // the rare ring asks first (the game's own question, never a browser popup)
    await page.locator('.dm-enchwin [data-en="t-ring"]').click(); await page.locator('[data-endo="break"]').click();
    const asked = await page.waitForSelector('.gdlg', { timeout: 4000 }).then(() => true).catch(() => false); await page.waitForTimeout(700);
    check(r, asked, 'breaking a rare piece asks first');
    await shot('04-disenchant-ask');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check(r, await page.evaluate(() => window.deepmark.play.char.bag.some(i => i.id === 't-ring')), 'no answer, nothing broken');
    // Enchant: give materials, add a line to the magic wand
    await page.evaluate(() => { const c = window.deepmark.play.char; c.dm.mats = { dust: 60, shard: 6, heart: 1 }; });
    await page.locator('.uk-win.dm-enchwin button', { hasText: /^\s*Enchant\s*$/ }).first().click();
    await page.waitForTimeout(300);
    await page.locator('.dm-enchwin [data-en="t-wand"]').click(); await page.waitForTimeout(300);
    await shot('05-enchant-options');
    const before = await page.evaluate(() => window.deepmark.play.char.bag.find(i => i.id === 't-wand').affixes.length);
    const addBtn = page.locator('[data-endo="enchant"]');
    if (await page.locator('[data-ens="add"]:not([disabled])').count()) await page.locator('[data-ens="add"]').click();
    await addBtn.click(); await page.waitForTimeout(400);
    const after = await page.evaluate(() => window.deepmark.play.char.bag.find(i => i.id === 't-wand').affixes.length);
    check(r, after === before + 1, `a line added to the wand (${before} → ${after} lines)`);
    await shot('06-enchant-added');
    await page.locator('[data-ens="reroll"]').click(); await page.waitForTimeout(250);
    await shot('07-enchant-reroll');
    await closeAll();
    // the strongbox: put the ring in
    await page.evaluate(() => window.deepmark.stash());
    await win('dm-stashwin');
    await page.locator('.dm-stashwin [data-st="bag:t-ring"]').click(); await page.locator('[data-stdo="move"]').click(); await page.waitForTimeout(300);
    check(r, await page.evaluate(() => window.deepmark.play.char.dm.stash.items.some(i => i.id === 't-ring')), 'the ring went into the strongbox');
    await shot('08-stash');
    await closeAll();
    // the character sheet (C)
    if (dev === 'desktop') await page.keyboard.press('KeyC'); else await page.evaluate(() => window.deepmark.sheet?.());
    const sheet = await page.waitForSelector('.uk-win.dm-sheetwin', { timeout: 5000 }).then(() => true).catch(() => false);
    check(r, sheet, 'the character sheet opens');
    await shot('09-sheet');
    await closeAll();
    // a toast while a window is open sits above or below it (or waits), never over it
    await page.evaluate(() => { window.deepmark.bag(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.deepmark.toast('The granary cellar: done. Tell the reeve.', 'good', 4000));
    await page.waitForTimeout(250);
    const over = await page.evaluate(() => {
      const t = document.querySelector('.uk-toasts'), w = document.querySelector('.uk-win'); if (!w) return 'no window';
      if (!t || !t.children.length || t.style.visibility === 'hidden') return 'waits';
      const a = t.getBoundingClientRect(), b = w.getBoundingClientRect();
      return a.bottom <= b.top + 1 || a.top >= b.bottom - 1 ? 'clear' : 'OVER';
    });
    check(r, over === 'clear' || over === 'waits', `a toast beside an open window: ${over}`);
    await shot('10-toast-window');
    await closeAll(); await page.waitForTimeout(500);
    check(r, await page.evaluate(() => !!document.querySelector('.uk-toasts')?.children.length), 'the waiting toast shows once the window closes');
    // out to the fields by the road
    const road = await page.evaluate(() => { const s = window.deepmark.play.place.spots.find(q => q.id === 'road'); return [s.x, s.z]; });
    await walkTo(road[0] - 3, road[1], 90000);
    await page.evaluate(() => window.deepmark.play.place.spots.find(q => q.id === 'road').use());
    await play();
  } else {
    await page.goto('http://localhost:8401/prototypes/deepmark/index.html?go=fields&cls=mage&town=7');
    await play();
  }
  const S0 = await page.evaluate(() => window.gameEye.state().play);
  check(r, S0.kind === 'fields' && S0.monsters >= 8, `in the Mill Fields with ${S0.monsters} monsters`);
  await page.waitForTimeout(1500);
  await shot('11-fields-arrive');
  // the camera stands further back outdoors
  const span = await page.evaluate(() => Math.round(window.deepmark.play.cam.span() * 10) / 10);
  r.fieldsSpan = span;
  // walk east along the road until something notices; fight with the attack key held
  const fight = await page.evaluate(() => new Promise(done => {
    const P = window.deepmark.play, t0 = performance.now(), k0 = P.S.killed;
    const f = () => {
      const near = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive).sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0];
      if (near) { P.input.followTarget = near.id; P.S.target = near.id; }
      if (P.hero.hp < P.hero.maxHp * 0.4) P.drink();
      if (P.S.killed - k0 >= 3 || performance.now() - t0 > 45000 || P.S.dead) done({ killed: P.S.killed - k0, dead: !!P.S.dead, hp: Math.round(P.hero.hp) });
      else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }));
  check(r, fight.killed >= 1, `a fight in the fields: ${JSON.stringify(fight)}`);
  await shot('12-fields-fight');
  // to the waystone: found by walking up to it
  await page.evaluate(() => { const P = window.deepmark.play; P.input.followTarget = null; const w = P.place.spots.find(s => s.id === 'waystone'); P.hero.x = w.x - 10; P.hero.z = w.z; for (const u of P.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const ws = await page.evaluate(() => { const s = window.deepmark.play.place.spots.find(q => q.id === 'waystone'); return [s.x, s.z]; });
  await walkTo(ws[0], ws[1], 20000);
  await page.waitForTimeout(400);
  check(r, await page.evaluate(() => (window.deepmark.play.char.dm.trip.waystones || []).includes('mill-fields')), 'the fields waystone is found');
  await shot('13-fields-waystone');
  // back to Millbridge by the waystone (the game's own question)
  page.evaluate(() => window.deepmark.useWaystone('mill-fields')).catch(() => {});
  await page.waitForSelector('.gdlg', { timeout: 5000 }); await page.waitForTimeout(700);   // (the dialog's tap guard: lessons 86)
  await page.locator('.gdlg button', { hasText: 'Travel to Millbridge' }).click();
  await page.waitForFunction(() => window.gameEye.state().play?.kind === 'town' && window.deepmark.play.started(), null, { timeout: 300000 });
  check(r, true, 'the fields waystone brought the hero to Millbridge');
  await page.waitForTimeout(1200);
  await shot('14-town-by-waystone');
  page.evaluate(() => window.deepmark.useWaystone('millbridge')).catch(() => {});
  await page.waitForSelector('.gdlg', { timeout: 5000 }); await page.waitForTimeout(700);   // (the dialog's tap guard: lessons 86)
  await page.locator('.gdlg button', { hasText: 'Travel to the Mill Fields' }).click();
  await page.waitForFunction(() => window.gameEye.state().play?.kind === 'fields' && window.deepmark.play.started(), null, { timeout: 300000 });
  const P2 = await page.evaluate(() => { const P = window.deepmark.play, w = P.place.spots.find(s => s.id === 'waystone'); return Math.round(Math.hypot(P.hero.x - w.x, P.hero.z - w.z)); });
  check(r, P2 < 8, `Millbridge's waystone brought the hero to the fields waystone (${P2} m)`);
  await page.waitForTimeout(1000);
  await shot('15-fields-by-waystone');
  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.length})${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
