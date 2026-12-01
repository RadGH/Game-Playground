// Rarity glow (owner report #172, 2026-11-28: "rarity indicator chest and loot bags"): a world chest and the bodies of
// kills glow in the colour of the best item inside, and the Use prompt takes the same colour. Also checks the fallen
// panel no longer mentions gold (#173). Pictures → shots/loot-glow/.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/loot-glow.mjs [--desktop] [--base http://localhost:8401]   (needs oathwild-dev)
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const desktop = process.argv.includes('--desktop');
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/loot-glow/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [], fails = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const tag = desktop ? 'desktop' : 'phone';
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png` });
const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
const tapAt = async (x, y) => { if (desktop) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y); };
const tapSel = async s => { const b = await page.locator(s).first().boundingBox(); if (!b) throw new Error('no ' + s); await tapAt(b.x + b.width / 2, b.y + b.height / 2); };
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const goNear = async (x, z, off = 3) => {
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), [x, z + off]); await page.waitForTimeout(1500);
  await page.evaluate(([x, z]) => { const me = window.gameEye.state().me; window.app.play.cam.setYaw(Math.atan2(x - me.x, z - me.z)); }, [x, z]); await page.waitForTimeout(900);
};
try {
  await page.goto(`${base}/prototypes/oathwild/`);
  await screen('title'); await tapSel('[data-act="play"]'); await screen('chars');
  await tapSel('[data-act="new"]'); await screen('creator');
  await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
  await page.fill('#scr-creator-name-in', 'Glow' + Math.floor(Math.random() * 900));
  await tapSel('[data-go="attributes"]'); await page.waitForTimeout(500); await tapSel('[data-act="next"]');
  await screen('worlds'); await tapSel('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tapSel('[data-make]');
  await screen('play'); await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  // 1. the nearest chest: glows in the colour of its best item; the prompt has the same colour
  const chest = await page.evaluate(() => { const me = window.gameEye.state().me; return [...window.app.W.data.placements.chests].sort((a, b) => Math.hypot(a.at[0] - me.x, a.at[1] - me.z) - Math.hypot(b.at[0] - me.x, b.at[1] - me.z))[0]; });
  await goNear(chest.at[0], chest.at[1], 2.6);
  await page.waitForTimeout(1500);
  const c1 = await page.evaluate(id => ({ best: window.app.play.S.chestBest?.get(id), glows: window.app.lootBags.glows, rar: document.querySelector('.hud-prompt')?.dataset.rar, text: document.querySelector('.hud-prompt')?.getAttribute('aria-label') }), chest.id);
  log(`chest ${chest.name}: ${JSON.stringify(c1)}`);
  check(c1.best !== undefined, 'the server says what the chest holds for me');
  if (c1.best) {
    check(c1.glows.some(g => g.kind === 'chest' && g.id === chest.id && g.rarity === c1.best), `the chest glows ${c1.best}`);
    check(c1.rar === c1.best, `the prompt takes the chest's colour (${c1.rar})`);
    const col = await page.evaluate(() => getComputedStyle(document.querySelector('.hud-prompt')).borderColor);
    log(`prompt border ${col}`);
  }
  await shot('1-chest');
  // 2. the chest opened and emptied: the glow goes
  await page.evaluate(id => window.app.act('chest', { id }), chest.id); await page.waitForTimeout(1500);
  // a locked chest: pick it until it opens (the odds are shown; a slip just tries again)
  for (let i = 0; i < 8 && !(await page.evaluate(() => window.app.lastLoot?.id)); i++) { await page.evaluate(id => window.app.act('chest', { id }), chest.id); await page.waitForTimeout(1200); }
  const opened = await page.evaluate(() => ({ id: window.app.lastLoot?.id, items: (window.app.lastLoot?.items || []).length, gold: window.app.lastLoot?.gold, why: window.app.lastLoot?.why }));
  log(`chest window: ${JSON.stringify(opened)}`);
  await shot('1b-chest-open');
  await page.evaluate(id => window.app.act('loot-all', { id }), opened.id); await page.waitForTimeout(1800);
  await page.evaluate(() => window.app.closeAll()); await page.waitForTimeout(1200);
  const c2 = await page.evaluate(id => window.app.lootBags.glows.filter(g => g.id === id), chest.id);
  check(c2.length === 0, `an emptied chest stops glowing (${JSON.stringify(c2)})`);
  // 3. kill weak wolves: each body glows in the colour of the best thing it holds (none when only gold or goods)
  await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 8, hp: 1 })); await page.waitForTimeout(1500);
  const wolves = await page.evaluate(() => window.app.play.unitsState().filter(u => u.k === 'monster' && u.hp <= 1));
  log(`${wolves.length} weak wolves`);
  for (const w of wolves) {
    await goNear(w.x, w.z, 1.6);
    for (let i = 0; i < 6 && await page.evaluate(id => window.app.play.S.units.has(id), w.id); i++) { await page.evaluate(() => window.app.input.touch.presses.add('attackTap')); await page.waitForTimeout(800); }
  }
  await page.waitForTimeout(2000);
  const boxes = await page.evaluate(() => ({ lb: window.app.play.S.lootBoxes.map(b => ({ id: b.id, best: b.best })), glows: window.app.lootBags.glows }));
  log(`bodies: ${JSON.stringify(boxes.lb)}`);
  check(boxes.lb.length >= Math.min(3, wolves.length), `the wolves left bodies (${boxes.lb.length})`);
  for (const b of boxes.lb) {
    const g = boxes.glows.find(x => x.id === b.id);
    check(b.best ? g?.rarity === b.best : !g, `body ${b.id}: ${b.best || 'gold / goods only'} → glow ${g?.rarity || 'none'}`);
  }
  const lit = boxes.lb.find(b => b.best);
  if (lit) {
    const at = await page.evaluate(id => window.app.play.S.lootBoxes.find(b => b.id === id), lit.id);
    await goNear(at.x, at.z, 0.9);
    await page.waitForTimeout(800);
    // the prompt names the nearest body (another may be closer): its colour is that body's own
    const pr = await page.evaluate(() => { const it = window.app.play.S.interact; return { id: it?.id, rar: document.querySelector('.hud-prompt')?.dataset.rar, best: window.app.play.S.lootBoxes.find(b => b.id === it?.id)?.best || '' }; });
    check(pr.rar === pr.best, `the prompt takes the colour of the body it names (${JSON.stringify(pr)})`);
    await shot('2-body');
    // the loot window lists the goods with a sell line
    await page.evaluate(() => window.app.act('loot-open', { id: window.app.play.S.lootBoxes[0].id })); await page.waitForTimeout(1500);
    await shot('3-loot-window');
    await page.evaluate(() => window.app.closeAll()); await page.waitForTimeout(500);
  } else log('(no body held gear this time: nothing to glow)');
  // 4. the fallen panel: no gold lost
  await page.evaluate(() => window.app.net.send({ t: 'devDown' })); await page.waitForTimeout(2500);
  const fallen = await page.evaluate(() => document.querySelector('.hud-down')?.textContent || '');
  check(/keep all your gold/i.test(fallen) && !/costs a little gold/i.test(fallen), `the fallen panel says no gold is lost: "${fallen.slice(0, 160)}"`);
  await shot('4-fallen');
} catch (e) { console.log('FAILED', e.message); fails.push('FAILED ' + e.message); await shot('fail').catch(() => {}); }
console.log('console errors:', errors.length); for (const e of errors.slice(0, 10)) console.log('  ', e.slice(0, 300));
console.log(fails.length ? `${fails.length} failed` : 'all passed');
await browser.close();
process.exit(errors.length || fails.length ? 1 : 0);
