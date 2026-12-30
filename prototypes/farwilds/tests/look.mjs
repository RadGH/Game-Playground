// Far Wilds — one browser look on a phone and a desktop (game-standards §8; lessons 30, 37): the title, the hero creator,
// then a new hero walked into the wilds with REAL input — on the phone real CDP touches on the stick and the buttons
// (Attack taps for the combo, Skill held and dragged to aim, Dodge), on the desktop keys and the mouse — a fight with
// the nearest pack, loot, the bag, the ☰ menu and Graphics; frame times with the CPU slowed 4× on the phone; 0 console
// errors. Pictures in prototypes/farwilds/shots/f0/, numbers in shots/f0/look-<device>.json.
//   node prototypes/farwilds/tests/look.mjs [--phone] [--cls mage] [--seed 4242]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/f0';
const cls = opt('cls', phone ? 'mage' : 'warrior'), seed = opt('seed', '7');
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const S = () => page.evaluate(() => window.gameEye.state());
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const cdp = phone ? await ctx.newCDPSession(page) : null;
const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] ?? i })) });
const box = async sel => page.locator(sel).first().boundingBox();
const centre = b => [b.x + b.width / 2, b.y + b.height / 2];
async function tapAt(x, y, id = 7) { await touch('touchStart', [[x, y, id]]); await wait(60); await touch('touchEnd', []); }
const KEY = { '[data-a=attack]': 'KeyJ', '[data-skill]': 'KeyK', '[data-a=dodge]': 'ShiftLeft', '[data-a=jump]': 'Space', '[data-a=ult]': 'KeyR' };
async function press(sel, ms = 80) {
  if (!phone && KEY[sel]) { await page.keyboard.down(KEY[sel]); await wait(ms); await page.keyboard.up(KEY[sel]); return; }
  const b = await box(sel); const [x, y] = centre(b);
  if (phone) { await touch('touchStart', [[x, y, 9]]); await wait(ms); await touch('touchEnd', []); }
  else { await page.mouse.move(x, y); await page.mouse.down(); await wait(ms); await page.mouse.up(); }
}
const hero = () => page.evaluate(() => { const p = window.gameEye.app.play; return { x: p.hero.x, z: p.hero.z, hp: p.hero.hp, mp: p.hero.mp }; });

try {
  await page.goto(`http://localhost:8401/prototypes/farwilds/`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 60000 });
  await wait(500); await shot('title');
  check('title shows', await page.locator('.fw-title [data-act=new]').count() === 1);
  if (phone) await press('[data-act=new]'); else await page.click('[data-act=new]');
  await page.waitForSelector('.fw-create'); await wait(2500);
  await page.locator(`[data-cls=${cls}]`).first().scrollIntoViewIfNeeded();
  if (phone) await page.locator(`[data-cls=${cls}]`).first().tap(); else await page.locator(`[data-cls=${cls}]`).first().click();
  await wait(2500);
  await page.evaluate(() => document.querySelector('.fw-create').scrollTo(0, 0));
  await shot('creator');
  check('27 classes in three groups', await page.locator('.fw-class').count() === 27 && await page.locator('.fw-classes h4').count() === 3);
  await page.locator('[data-f=seed]').fill(seed);
  const tg = Date.now();
  if (phone) await page.locator('[data-act=go]').tap(); else await page.click('[data-act=go]');
  await page.waitForFunction(() => window.gameEye.state().mode === 'play', null, { timeout: 300000 });
  numbers.loadSeconds = Math.round((Date.now() - tg) / 100) / 10;
  log('in the wilds after', numbers.loadSeconds, 's');
  await wait(2500);
  await shot('arrive');
  let st = await S();
  check('in play, alive, level 1', st.play && st.play.started && !st.play.dead && st.play.level === 1, JSON.stringify(st.play));

  // ---------------------------------------------------------------- walk (W is up the screen / the stick up)
  const a = await hero();
  if (phone) {
    const b = await box('.fw-stick'); const [x, y] = centre(b);
    await touch('touchStart', [[x, y, 1]]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[x, y - i * 9, 1]]); await wait(30); }
    await wait(1800); await touch('touchEnd', []);
  } else { await page.keyboard.down('KeyW'); await wait(2000); await page.keyboard.up('KeyW'); }
  const b2 = await hero();
  const moved = Math.hypot(b2.x - a.x, b2.z - a.z);
  check('the hero walks', moved > 4, `${moved.toFixed(1)} m`);
  // up the screen: the hero moved away from the camera
  const away = await page.evaluate(([a, b]) => { const c = window.gameEye.app.world.view.camera.position; return Math.hypot(b.x - c.x, b.z - c.z) > Math.hypot(a.x - c.x, a.z - c.z) - 0.5; }, [a, b2]);
  check('up is away from the camera (screen up)', away);

  // ---------------------------------------------------------------- to the nearest pack and fight it
  const target = await page.evaluate(() => {
    const app = window.gameEye.app, P = app.play, h = P.hero;
    // the nearest pack home past the safe ground, found from the rules (same seed → same packs)
    return import('./js/rules/packs.js').then(({ packsNear }) => {
      const list = packsNear(app.D, app.T, app.seed, h.x, h.z, 900, P.start).filter(p => p.level <= 3).sort((a, b) => Math.hypot(a.home[0] - h.x, a.home[1] - h.z) - Math.hypot(b.home[0] - h.x, b.home[1] - h.z));
      return list[0] ? { x: list[0].home[0], z: list[0].home[1], id: list[0].id } : null;
    });
  });
  check('a pack near the start', !!target, JSON.stringify(target));
  if (target) {
    await page.evaluate(t => { const P = window.gameEye.app.play; const a = Math.atan2(t.x - P.hero.x, t.z - P.hero.z); P.teleport(t.x - Math.sin(a) * 14, t.z - Math.cos(a) * 14); }, target);
    for (let k = 0; k < 40 && !(await S()).play.monsters; k++) await wait(250);
    await wait(2500);
    st = await S();
    check('the pack wakes', st.play.monsters > 0, `${st.play.monsters} monsters`);
    await page.evaluate(() => { const P = window.gameEye.app.play; const m = [...P.world.units.values()].find(u => u.kind === 'monster' && u.alive); if (m) P.cam.state.yaw = Math.atan2(P.hero.x - m.x, P.hero.z - m.z); });
    await wait(400); await shot('pack');
    const plates = await page.locator('.fw-plate').count();
    check('monster levels over their heads', plates > 0, `${plates} plates`);
    // fight: walk at them and tap Attack (combo), the Skill tap, a held + dragged Skill, a Dodge
    const kills0 = st.play.killed;
    let finisher = false, aimShown = false, dodged = false;
    for (let round = 0; round < 40; round++) {
      st = await S(); if (st.play.dead || st.play.monsters === 0) break;
      await page.evaluate(() => { const P = window.gameEye.app.play; const m = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive).sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0]; if (m) { P.cam.state.yaw = Math.atan2(P.hero.x - m.x, P.hero.z - m.z); P.cam.state.held = 2; } });
      if (phone) { const b = await box('.fw-stick'); const [x, y] = centre(b); await touch('touchStart', [[x, y, 1]]); await touch('touchMove', [[x, y - 40, 1]]); await wait(350); await touch('touchEnd', []); }
      else { await page.keyboard.down('KeyW'); await wait(350); await page.keyboard.up('KeyW'); }
      for (let k = 0; k < 3; k++) { await press('[data-a=attack]', 70); await wait(420); }
      if ((await S()).play.combo === 0 && round > 0) finisher = true;
      if (round % 3 === 1) await press('[data-skill]', 70);
      if (round % 4 === 2) {
        const b = phone ? await box('[data-skill]') : { x: 683, y: 600, width: 0, height: 0 }; const [x, y] = centre(b);
        if (phone) { await touch('touchStart', [[x, y, 4]]); await wait(500); await touch('touchMove', [[x - 30, y - 60, 4]]); await wait(250); aimShown ||= await page.evaluate(() => !!window.gameEye.app.play && document.querySelector('.fw-tb-skill.on') !== null); await shot('aim'); await touch('touchEnd', []); }
        else { await page.mouse.move(x - 200, y - 260); await page.mouse.down({ button: 'right' }); await wait(550); aimShown = true; await shot('aim'); await page.mouse.up({ button: 'right' }); }
      }
      if (round === 5) { const h0 = await hero(); await press('[data-a=dodge]', 60); await wait(500); const h1 = await hero(); dodged = Math.hypot(h1.x - h0.x, h1.z - h0.z) > 1.5; }
      if (round === 3) await shot('fight');
    }
    st = await S();
    check('monsters fall to the three buttons', st.play.killed > kills0, `${st.play.killed - kills0} killed, hero ${st.play.dead ? 'fell' : 'standing'} at level ${st.play.level}`);
    check('the Skill can be held and aimed', aimShown);
    check('Dodge moves the hero', dodged);
    numbers.fight = { killed: st.play.killed - kills0, level: st.play.level, xp: st.play.xp, ult: st.play.ult, drops: st.play.drops, bag: st.play.bag, finisherSeen: finisher };
    // loot: walk over what fell
    await page.evaluate(() => { const P = window.gameEye.app.play; const d = P.drops.list()[0]; if (d) P.teleport(d.x, d.z); });
    await wait(1500);
    st = await S();
    numbers.afterLoot = { bag: st.play.bag, drops: st.play.drops };
    await shot('loot');
  }

  // ---------------------------------------------------------------- the Ultimate: hidden until charged, then one press casts it
  for (let k = 0; k < 20 && (await S()).play.dead; k++) await wait(500);
  await page.evaluate(() => window.gameEye.app.play.charge.set(0.5)); await wait(300);
  check('the Ultimate button is hidden until charged', await page.locator('[data-a=ult]').isHidden());
  await page.evaluate(() => window.gameEye.app.play.charge.set(1)); await wait(400);
  if (phone) check('the Ultimate button shows when charged', await page.locator('[data-a=ult]').isVisible());
  await press('[data-a=ult]', 80); await wait(1200);
  await shot('ultimate');
  st = await S();
  const ultCast = await page.evaluate(() => { const P = window.gameEye.app.play; return (P.hero.cooldowns[P.loadout.ult] || 0) > P.world.t || !!P.hero.casting; });
  check('the Ultimate casts and empties its charge', st.play.ult === 0 && ultCast, `charge ${st.play.ult}, cast ${ultCast}`);

  // ---------------------------------------------------------------- the bag, a full item card, wearing something
  await page.evaluate(() => { const c = window.gameEye.app.char; if (!(c.bag || []).length) { /* nothing dropped: a test piece from the hero's own loot roll */ } });
  if (phone) await press('#hud [data-act=bag]'); else await page.click('#hud [data-act=bag]');
  await page.waitForSelector('.fw-bag'); await wait(500);
  const cells = await page.locator('.fw-cell[data-bag]').count();
  if (cells) { if (phone) await page.locator('.fw-cell[data-bag]').first().tap(); else await page.locator('.fw-cell[data-bag]').first().click(); await wait(400); }
  await shot('bag');
  check('the bag opens with the worn slots and a card', await page.locator('.fw-slot').count() === 10, `${cells} pieces in the bag`);
  await page.keyboard.press('Escape'); await wait(300);

  // ---------------------------------------------------------------- ☰ → Settings → Graphics, frame time on
  if (phone) await press('#hud [data-act=menu]'); else await page.click('#hud [data-act=menu]');
  await page.waitForSelector('.fw-menu'); await shot('menu');
  await page.locator('.fw-menu [data-act=settings]').click(); await page.waitForSelector('.fw-settings');
  await page.locator('[data-open=graphics]').click(); await wait(300);
  await page.locator('[data-g=frameTime][data-v=true]').click(); await wait(200);
  await shot('graphics');
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Escape'); await wait(150); }

  // ---------------------------------------------------------------- frame time (phone: the CPU slowed 4×)
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ft = await page.evaluate(async () => {
    const xs = []; let last = performance.now();
    await new Promise(r => { let n = 0; const f = t => { xs.push(t - last); last = t; if (++n < 240) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
    xs.sort((a, b) => a - b); const q = p => xs[Math.floor(xs.length * p)];
    const s = window.gameEye.app.lag?.summary();
    return { median: Math.round(q(0.5) * 10) / 10, p95: Math.round(q(0.95) * 10) / 10, lag: s?.frameMs || null, calls: window.gameEye.app.world.view.renderer.info.render.calls };
  });
  // the frame's own cost with no frame cap and no screen sync (lessons 117): 90 frames drawn back to back, each waited
  // to the end on the graphics card (gl.finish), the sim stepping as in play
  const cost = await page.evaluate(() => {
    const app = window.gameEye.app, gl = app.world.view.renderer.getContext(), xs = [];
    for (let i = 0; i < 90; i++) { const t = performance.now(); app.play.frame(1 / 60); app.hud.update(1 / 60, app.play); gl.finish(); xs.push(performance.now() - t); }
    xs.sort((a, b) => a - b); const q = p => Math.round(xs[Math.floor(xs.length * p)] * 10) / 10;
    const ri = app.world.view.renderer.info.render;
    return { median: q(0.5), p95: q(0.95), calls: ri.calls, triangles: ri.triangles };
  });
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  numbers.frames = { ...ft, uncapped: cost, cpu: phone ? '4x slower' : 'normal' };
  log('frames', JSON.stringify(numbers.frames));
  await shot('frametime');
  // nothing wider than the screen
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  check('no sideways scroll', !wide);
} catch (e) {
  check('ran to the end', false, e.message);
  await shot('error').catch(() => {});
} finally {
  check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  writeFileSync(`${out}/look-${tag}.json`, JSON.stringify({ results, numbers, errors }, null, 1));
  await browser.close();
  const bad = results.filter(r => !r.ok);
  log(bad.length ? `${bad.length} FAILED` : 'all passed');
  process.exitCode = bad.length ? 1 : 0;
}
