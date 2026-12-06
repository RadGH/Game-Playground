// Deepmark — round D2's whole loop in a browser: wake in Millbridge, talk to the reeve (task taken), the smith (buy a
// draught, sell, gamble), the healer, walk the cellar door, the cellar, come back up cleared (waystone), choose the
// reeve's reward, die below and wake in the chapel, reload and continue in town. Fails on any console error. Pictures in
// shots/town/, numbers in shots/town/flow-<dev>.json.
//   node prototypes/deepmark/tests/town-flow.mjs [--desktop|--phone]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const OUT = fileURLToPath(new URL('../shots/town/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
let bad = false;
const check = (r, ok, what) => { r.checks.push({ what, ok: !!ok }); if (!ok) { bad = true; console.log('FAIL', what); } };
for (const dev of devs) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  const r = { dev, checks: [] };
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const play = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  const clickText = async (t) => { await page.waitForTimeout(400); await page.locator('.uk-win button', { hasText: t }).first().click(); await page.waitForTimeout(250); };
  const skipTalk = async () => {
    for (let i = 0; i < 40; i++) {
      if (await page.locator('.dm-talkwin [data-rep]:not([data-rep="skip"]):not([data-rep="next"])').count()) return;
      const s = page.locator('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]').first();
      if (await s.count()) { await page.waitForTimeout(400); await s.click().catch(() => {}); }
      await page.waitForTimeout(120);
    }
  };

  await page.goto('http://localhost:8401/prototypes/deepmark/index.html?go=town&cls=warrior&town=7');
  await play();
  await page.waitForTimeout(1200);
  let st = await page.evaluate(() => window.gameEye.state().play);
  check(r, st.kind === 'town' && st.monsters === 0, 'starts in Millbridge with no monsters');
  await shot('1-town');
  // the reeve
  await page.evaluate(() => { const P = window.deepmark.play; window.deepmark.talk(P.npcs.find(n => n.id === 'reeve')); });
  await page.waitForTimeout(600);
  await skipTalk();
  await shot('2-reeve');
  await clickText('I will clear the cellar');
  await skipTalk();
  await clickText('Leave');
  check(r, await page.evaluate(() => window.deepmark.char.dm.trip.quests.cellar?.state === 'active'), 'the reeve gives the task');
  // the smith: buy a draught, sell, gamble
  await page.evaluate(() => { window.deepmark.char.gold = 400; window.deepmark.char.bag.push(...window.deepmark.char.bag.slice(0, 0)); });
  await page.evaluate(() => { const P = window.deepmark.play; window.deepmark.talk(P.npcs.find(n => n.id === 'smith')); });
  await page.waitForTimeout(500); await skipTalk();
  await clickText('Show me your wares');
  await page.locator('[data-tr="draught"]').click(); await page.waitForTimeout(200);
  const d0 = await page.evaluate(() => window.deepmark.char.dm.trip.draughts);
  await page.locator('[data-tdo="draught"]').click(); await page.waitForTimeout(250);
  check(r, await page.evaluate(d0 => window.deepmark.char.dm.trip.draughts === d0 + 1, d0), 'buys a spare draught');
  await page.locator('.dm-tr-row[data-tr^="shop-"]').first().click(); await page.waitForTimeout(250);
  await shot('3-buy');
  await page.locator('.uk-tab[data-tab="gamble"]').click(); await page.waitForTimeout(200);
  await page.locator('[data-tr="weapon"]').click(); await page.waitForTimeout(200);
  const bag0 = await page.evaluate(() => window.deepmark.char.bag.length);
  await page.locator('[data-tdo="gamble"]').click(); await page.waitForTimeout(400);
  check(r, await page.evaluate(b => window.deepmark.char.bag.length === b + 1 && ['magic', 'rare', 'legendary'].includes(window.deepmark.char.bag.at(-1).rarity), bag0), 'a gamble gives a magic-or-better piece');
  await shot('4-gamble');
  await page.locator('.uk-tab[data-tab="sell"]').click(); await page.waitForTimeout(200);
  await page.locator('.dm-tr-row').first().click(); await page.waitForTimeout(200);
  const g0 = await page.evaluate(() => window.deepmark.char.gold);
  await shot('5-sell');
  await page.locator('[data-tdo="sell"]').click(); await page.waitForTimeout(250);
  check(r, await page.evaluate(g => window.deepmark.char.gold > g, g0), 'sells for gold');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // the bag (reports #281 / #282): one thin rarity border per piece, drag a piece onto its slot (mouse on desktop; on a
  // phone hold then drag), and back to the bag
  await page.evaluate(() => { const A = window.deepmark, it = A.rules.rpg.loot.generate('sword', 'magic', 'medium', { ilvl: 1, level: 1, rng: () => 0.42 }); it.id = 'test-sword'; A.char.bag.push(it); A.bag(); });
  await page.waitForTimeout(500);
  await shot('5b-bag');
  {
    const w = 'test-sword';
    if (w) {
      const from = await page.locator(`[data-bi="${w}"]`).boundingBox(), to = await page.locator('[data-gs="weapon"]').boundingBox();
      if (dev === 'desktop') {
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2); await page.mouse.down();
        await page.mouse.move(from.x + 30, from.y + 30, { steps: 4 }); await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 }); await page.mouse.up();
      } else {
        const cdp = await page.context().newCDPSession(page);
        const pt = (b, dx = 0) => [{ x: b.x + b.width / 2 + dx, y: b.y + b.height / 2 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) }); await page.waitForTimeout(500);
        for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + from.width / 2 + (to.x - from.x) * i / 8, y: from.y + from.height / 2 + (to.y - from.y) * i / 8 }] }); await page.waitForTimeout(30); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await page.waitForTimeout(400);
      check(r, await page.evaluate(id => window.deepmark.char.gear.weapon?.id === id, w), 'a weapon dragged onto the main hand is worn');
      await shot('5c-bag-dragged');
    }
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // the healer
  await page.evaluate(() => { const P = window.deepmark.play; P.hero.hp = Math.round(P.hero.maxHp / 2); P.hero.potion.left = 0; window.deepmark.talk(P.npcs.find(n => n.id === 'healer')); });
  await page.waitForTimeout(500); await skipTalk();
  await clickText('Please tend me');
  check(r, await page.evaluate(() => { const h = window.deepmark.play.hero; return h.hp === h.maxHp && h.potion.left === h.potion.max; }), 'the healer heals and fills the flask');
  await skipTalk();
  await shot('6-healer');
  await clickText('Thank you');
  // walk to the cellar door and use it (the spot's own walk: moveTo with the spot)
  await page.evaluate(() => { const P = window.deepmark.play, sp = P.place.spots.find(s => s.id === 'cellar'); const s = P.walk.standAt(sp.x + 3, sp.z - 3); P.hero.x = s.x; P.hero.z = s.z; P.input.moveTo = { x: sp.x, z: sp.z, spot: sp }; });
  await page.waitForFunction(() => window.gameEye.state().mode === 'loading' || window.gameEye.state().play?.kind === 'dungeon', null, { timeout: 20000 });
  await play();
  st = await page.evaluate(() => window.gameEye.state().play);
  check(r, st.kind === 'dungeon' && st.monsters > 0, 'the cellar door leads down into a cellar');
  await page.waitForTimeout(800);
  await shot('7-cellar');
  // cleared → the button → back by the waystone, the task done
  await page.evaluate(() => { window.deepmark.play.S.cleared = true; });
  await page.waitForTimeout(400);
  check(r, await page.locator('.dm-gotown').isVisible(), 'a cleared cellar shows Return to Millbridge');
  await page.locator('.dm-gotown').click();
  await page.waitForFunction(() => window.gameEye.state().play?.kind === 'town' && window.gameEye.state().mode === 'play', null, { timeout: 300000 });
  st = await page.evaluate(() => ({ ...window.gameEye.state().play, q: window.deepmark.char.dm.trip.quests.cellar?.state, way: window.deepmark.play.place.plan.waystone.at }));
  check(r, st.q === 'done' && Math.hypot(st.at[0] - st.way[0], st.at[1] - st.way[1]) < 9, 'back by the waystone, task done');
  // the reward
  await page.evaluate(() => { const P = window.deepmark.play; window.deepmark.talk(P.npcs.find(n => n.id === 'reeve')); });
  await page.waitForTimeout(500); await skipTalk();
  await clickText('Show me the rewards');
  await page.waitForTimeout(300);
  await page.locator('.dm-rw').first().click(); await page.waitForTimeout(250);
  await shot('8-reward');
  const b1 = await page.evaluate(() => window.deepmark.char.bag.length);
  await page.locator('[data-rwtake]').click(); await page.waitForTimeout(300);
  check(r, await page.evaluate(b => window.deepmark.char.dm.trip.quests.cellar.state === 'rewarded' && window.deepmark.char.bag.length === b + 1, b1), 'a reward chosen and in the bag');
  // die below → the chapel
  await page.evaluate(() => window.deepmark.enterCellar());
  await page.waitForFunction(() => window.gameEye.state().play?.kind === 'dungeon' && window.gameEye.state().mode === 'play', null, { timeout: 300000 });
  await page.evaluate(() => window.deepmark.toTown('died'));
  await page.waitForFunction(() => window.gameEye.state().play?.kind === 'town' && window.gameEye.state().mode === 'play', null, { timeout: 300000 });
  st = await page.evaluate(() => ({ ...window.gameEye.state().play, ch: window.deepmark.play.place.plan.arrive.died.at }));
  check(r, Math.hypot(st.at[0] - st.ch[0], st.at[1] - st.ch[1]) < 6, 'dying below wakes you at the chapel');
  // reload → Continue → town, bag and gold kept
  const keep = await page.evaluate(() => ({ gold: window.deepmark.char.gold, bag: window.deepmark.char.bag.length }));
  await page.evaluate(() => window.deepmark.save());
  await page.goto('http://localhost:8401/prototypes/deepmark/index.html');
  await page.locator('[data-act="continue"]').click();
  await play();
  const back = await page.evaluate(() => ({ kind: window.gameEye.state().play.kind, gold: window.deepmark.char.gold, bag: window.deepmark.char.bag.length, q: window.deepmark.char.dm.trip.quests.cellar.state }));
  check(r, back.kind === 'town' && back.gold === keep.gold && back.bag === keep.bag && back.q === 'rewarded', 'Continue starts in town with the bag, gold and task kept');
  r.errors = errors;
  if (errors.length) bad = true;
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  console.log(dev, r.checks.filter(c => c.ok).length, '/', r.checks.length, 'checks', 'errors', errors.length, errors.slice(0, 5));
  await browser.close();
}
process.exit(bad ? 1 : 0);
