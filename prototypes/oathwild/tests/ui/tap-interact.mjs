// Phone taps reach the world: tap an NPC to talk, tap a corpse to loot, hold the prompt (revive), and after a fall tap
// "Wake at the shrine". (Owner 2026-11-24: "I cannot click to interact with npcs or loot corpses on mobile. I also
// cannot click to revive at the shrine.")  Real touch taps (page.touchscreen), not synthetic clicks.
//   node prototypes/oathwild/tests/ui/tap-interact.mjs [--desktop] [--base http://localhost:8401]   (needs oathwild-dev)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const desktop = process.argv.includes('--desktop');
const only = arg('only', '');   // 'fall' = just the fallen panel
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/tap/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [], fails = [];
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });   // (the shared accounts server is off on a dev PC: same filter as controls.mjs)
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const tag = desktop ? 'desktop' : 'phone';
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png` });
const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
const tapAt = async (x, y) => { if (desktop) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y); };
const tapSel = async s => { const b = await page.locator(s).first().boundingBox(); if (!b) throw new Error('no ' + s); await tapAt(b.x + b.width / 2, b.y + b.height / 2); };
const wins = () => page.evaluate(() => [...document.querySelectorAll('.ow-win')].map(w => w.className + ' ' + (w.getAttribute('aria-label') || '')).join(' | '));
const closeWins = () => page.evaluate(() => window.app.closeAll());
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await screen('title'); await tapSel('[data-act="play"]'); await screen('chars');
  await tapSel('[data-act="new"]'); await screen('creator');
  await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
  await page.fill('#scr-creator-name-in', 'Tapper' + Math.floor(Math.random() * 900));
  await tapSel('[data-go="attributes"]'); await page.waitForTimeout(500); await tapSel('[data-act="next"]');
  await screen('worlds'); await tapSel('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tapSel('[data-make]');
  await screen('play'); await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 60000 });
  await page.waitForFunction(() => window.app.play?.S.npcs.length > 0, null, { timeout: 30000 }); await page.waitForTimeout(1500);
  if (only !== 'fall') {
  // 1. an NPC: stand 3 m off, tap the person on screen
  const npc = await page.evaluate(() => { const S = window.app.play.S, me = window.gameEye.state().me; return [...S.npcs].sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; });
  log(`npc ${npc?.name} at ${npc?.x?.toFixed(0)},${npc?.z?.toFixed(0)}`);
  const goNear = async (x, z, off = 3) => { await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), [x, z + off]); await page.waitForTimeout(1500); await page.evaluate(([x, z]) => { const me = window.gameEye.state().me; window.app.play.cam.setYaw(Math.atan2(x - me.x, z - me.z)); }, [x, z]); await page.waitForTimeout(800); };
  const onScreen = (x, z, h = 1.0) => page.evaluate(([x, z, h]) => window.app.play.screenOf?.(x, z, h), [x, z, h]);
  await goNear(npc.x, npc.z);
  const p = await onScreen(npc.x, npc.z, 1.0);
  log(`npc on screen ${JSON.stringify(p)}`); await shot('1-npc');
  if (p) { await tapAt(p.x, p.y); await page.waitForTimeout(1500); }
  let w = await wins(); check(/talk/.test(w), `tap the NPC opens talk (windows: ${w})`); await shot('2-npc-tapped');
  await closeWins(); await page.waitForTimeout(600);
  // 2. the prompt itself is a button on a phone
  await page.waitForSelector('.hud-prompt:not([hidden])', { timeout: 5000 }).catch(() => {});
  if (await page.locator('.hud-prompt:not([hidden])').count()) { await tapSel('.hud-prompt'); await page.waitForTimeout(1200); w = await wins(); check(/talk/.test(w), `tap the prompt opens talk (windows: ${w})`); await closeWins(); await page.waitForTimeout(600); }
  else check(false, 'the interact prompt shows next to an NPC');
  // 3. no separate Use button (owner 2026-11-26: every interaction has its own prompt); holding the prompt is the held
  //    use the revive reads (input.held('interact')), so a fallen friend can still be brought back on a phone
  if (!desktop) {
    check(await page.locator('[data-tb="interact"]').count() === 0, 'no Use button on the phone (the prompt is the button)');
    await page.waitForSelector('.hud-prompt:not([hidden])', { timeout: 5000 }).catch(() => {});
    const held = await page.evaluate(() => { const el = document.querySelector('.hud-prompt'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })); const on = window.app.input.held('interact'); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })); return { on, off: window.app.input.held('interact') }; });
    check(held.on && !held.off, `holding the prompt holds Use (revive) and letting go releases it (${JSON.stringify(held)})`);
    await page.waitForTimeout(1200); await closeWins(); await page.waitForTimeout(600);   // (the press opened talk again: close it)
  }
  // 4. a corpse: dummies ahead, kill one with a dev-strong hit? use a real fight is slow — spawn a wolf, let the sim kill it
  // 4. a chest 9 m away, tapped from the right half of the screen (the drag-to-look area): the hero walks over and opens it
  const chest = await page.evaluate(() => { const me = window.gameEye.state().me; return [...window.app.W.data.placements.chests].sort((a, b) => Math.hypot(a.at[0] - me.x, a.at[1] - me.z) - Math.hypot(b.at[0] - me.x, b.at[1] - me.z))[0]; });
  await goNear(chest.at[0], chest.at[1], 9);
  await page.evaluate(([x, z]) => { const me = window.gameEye.state().me; window.app.play.cam.setYaw(Math.atan2(x - me.x, z - me.z) + 0.3); }, chest.at);   // put it right of centre
  await page.waitForTimeout(600);
  const cp = await onScreen(chest.at[0], chest.at[1], 0.5); log(`chest ${chest.name} on screen ${JSON.stringify(cp)}`); if (cp && cp.x < 390 * 0.5) log('  (note: chest is on the left half)'); await shot('4-chest');
  // a Barn Rat stands right beside this chest: the tap must still pick the chest (js/client/play/tap-pick.js)
  if (cp) { const pk = await page.evaluate(([x, y]) => window.app.play.tapPick(x, y), [cp.x, cp.y]); check(pk?.kind === 'thing' && pk.id === chest.id, `the tap point picks the chest, not a monster beside it (${JSON.stringify(pk)})`); }
  // (the chapter card may still show from arriving: the tap goes through it; a hedge stands between this spot and the
  //  Old Mill Cellar: the hero walks round it, so allow up to 12 s)
  if (cp) { await tapAt(cp.x, cp.y); await page.waitForFunction(() => document.querySelector('.ow-win'), null, { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(500); }
  w = await wins(); check(w.includes(chest.name || '§') || /loot/.test(w), `tap a far chest walks there and opens it (windows: ${w})`); await shot('4-chest-open');
  await closeWins(); await page.waitForTimeout(600);
  // 5. a corpse: a weak still wolf, killed with the Attack button, then its remains tapped on screen
  await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 1, hp: 1 })); await page.waitForTimeout(1500);
  const wolf = await page.evaluate(() => window.app.play.unitsState().find(u => u.k === 'monster' && u.hp <= 1));
  if (!wolf) check(false, 'a weak wolf to kill');
  else {
    await goNear(wolf.x, wolf.z, 1.6);
    for (let i = 0; i < 6 && await page.evaluate(id => window.app.play.S.units.has(id), wolf.id); i++) { if (desktop) await page.evaluate(() => window.app.input.touch.presses.add('attackTap')); else await tapSel('[data-tb="attack"]'); await page.waitForTimeout(900); }
    await page.waitForFunction(() => window.app.play.S.lootBoxes.length > 0, null, { timeout: 8000 }).catch(() => {});
    const lb = await page.evaluate(([x, z]) => window.app.play.S.lootBoxes.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0], [wolf.x, wolf.z]);
    if (!lb) check(false, 'the wolf left remains to search');
    else {
      await goNear(lb.x, lb.z, 3.5);
      const p2 = await onScreen(lb.x, lb.z, 0.3); log(`remains on screen ${JSON.stringify(p2)}`); await shot('5-corpse');
      if (p2) { await tapAt(p2.x, p2.y); await page.waitForTimeout(1800); }
      w = await wins(); check(/loot/.test(w), `tap the remains opens the loot window (windows: ${w})`); await shot('5-corpse-open');
      await closeWins(); await page.waitForTimeout(600);
    }
  }
  }
  // 6. fall, then tap Wake at the shrine
  const before = await page.evaluate(() => window.gameEye.state().me);
  await page.evaluate(() => window.app.net.send({ t: 'devDown' })); await page.waitForTimeout(2500);
  await shot('5-fallen');
  check(await page.locator('.hud-down:not([hidden]) [data-act="respawn"]').count() > 0, 'the fallen panel shows Wake at the shrine');
  await tapSel('.hud-down [data-act="respawn"]'); await page.waitForTimeout(2500);
  const after = await page.evaluate(() => window.gameEye.state().me);
  check(!after.downed, `tapping Wake at the shrine gets you up (downed ${after.downed}, moved ${Math.hypot(after.x - before.x, after.z - before.z).toFixed(0)} m)`);
  await shot('6-woke');
} catch (e) { console.log('FAILED', e.message); fails.push('FAILED ' + e.message); await shot('fail').catch(() => {}); }
console.log('console errors:', errors.length); for (const e of errors.slice(0, 10)) console.log('  ', e.slice(0, 300));
console.log(fails.length ? `${fails.length} failed` : 'all passed');
await browser.close();
process.exit(errors.length || fails.length ? 1 : 0);
