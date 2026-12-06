// Deepmark — one browser look at round 0 on a desktop and a phone (game-standards §8): the title, the hero creator,
// a descent (walk with W = up the screen, a click on a foe, skills on the bar, loot on the floor), the bag, the skills,
// the talk window with both portraits, the menu. Fails on any console error. Screenshots in shots/.
//   node prototypes/deepmark/tests/look.mjs [--phone] [--desktop] [--base http://localhost:8401]
// Takes the machine-wide heavy-job lock through the Playwright hook (tools/browser-guard.cjs): wait, never bypass.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401';
const OUT = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const which = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const DEV = {
  desktop: { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const report = { at: new Date().toISOString(), runs: {} };
let failed = false;
for (const dev of which) {
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(`console: ${m.text()}`); });
  const shot = async name => page.screenshot({ path: `${OUT}${dev}-${name}.png` });
  const state = () => page.evaluate(() => window.gameEye?.state());
  const R = report.runs[dev] = { steps: [] };
  const step = (k, v) => { R.steps.push({ k, ...v }); console.log(dev, k, JSON.stringify(v)); };
  try {
    await page.goto(`${base}/prototypes/deepmark/index.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
    await page.waitForTimeout(800); await shot('1-title');
    await page.locator('[data-act=new]').click();
    await page.waitForFunction(() => window.gameEye.state().mode === 'create');
    await page.locator('[data-cls=mage]').click();
    await page.waitForTimeout(4500); await shot('2-create');
    const t0 = Date.now();
    await page.locator('[data-act=go]').click();
    await page.waitForFunction(() => window.gameEye.state().mode === 'play', null, { timeout: 180000 });
    step('town', { seconds: Math.round((Date.now() - t0) / 100) / 10 });
    // round D2: a new hero wakes in Millbridge; down the cellar door for the rest of the look
    await page.waitForTimeout(2000); await shot('2b-town');
    await page.evaluate(() => window.deepmark.enterCellar());
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'dungeon' && window.gameEye.state().mode === 'play', null, { timeout: 180000 });
    step('descent', { seconds: Math.round((Date.now() - t0) / 100) / 10 });
    await page.waitForTimeout(3500);
    let s = await state();
    step('start', s.play);
    await shot('3-play');
    // W is up the screen: the hero's drawn position moves up (screen y falls)
    const before0 = (await state()).play.at;
    const before = await page.evaluate(() => { const P = window.deepmark.play, u = P.S.units.get('hero'); return P.cam.project(u.x, u.y, u.z); });
    if (dev === 'desktop') { await page.keyboard.down('KeyW'); await page.waitForTimeout(900); await page.keyboard.up('KeyW'); }
    else { await page.evaluate(() => { window.deepmark.play.input.stick = { x: 0, z: 1 }; }); await page.waitForTimeout(900); await page.evaluate(() => { window.deepmark.play.input.stick = null; }); }
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => { const P = window.deepmark.play, u = P.S.units.get('hero'), c = P.cam.project(u.x, u.y, u.z); return { hero: c, moved: P.state().at }; });
    const heroScreenMoved = await page.evaluate(() => { const P = window.deepmark.play; return [P.cam.state.x, P.cam.state.z]; });
    const up = await page.evaluate(() => window.deepmark.play.cam.screenDirs().up);
    const st0 = before0, st1 = after.moved, dx = st1[0] - st0[0], dz = st1[1] - st0[1], l = Math.hypot(dx, dz) || 1;
    const along = (dx * up.x + dz * up.z) / l;
    step('W', { before, after, cam: heroScreenMoved, metres: Math.round(l * 10) / 10, alongUp: Math.round(along * 100) / 100 });
    if (!(l > 1 && along > 0.95)) errors.push(`W did not walk up the screen (moved ${l} m, ${along} along up)`);
    // walk to the nearest foe and fight it with the bar's first skill + the basic attack
    const fight = await page.evaluate(async () => {
      const P = window.deepmark.play;
      const foes = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive);
      foes.sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z));
      const f = foes[0]; if (!f) return { none: true };
      // (test shortcut: stand 8 m from it, where it can be seen)
      const { lineOfSight } = await import(new URL('../oathwild/js/world/dungeon/sight.js', location.href).href);
      let spot = null;
      for (let k = 0; k < 16 && !spot; k++) { const a = k * Math.PI / 8, p = P.walk.standAt(f.x + Math.sin(a) * 8, f.z + Math.cos(a) * 8); if (Math.hypot(p.x - f.x, p.z - f.z) > 5 && lineOfSight(P.walk, p, f)) spot = p; }
      if (spot) { P.hero.x = spot.x; P.hero.z = spot.z; }
      P.input.followTarget = f.id; P.S.target = f.id;
      return { foe: f.name, hp: f.hp, seen: !!spot, mp: P.hero.mp };
    });
    step('fight', fight);
    for (let i = 0; i < 6; i++) { await page.evaluate(() => window.deepmark.play.input.casts.push(0)); await page.waitForTimeout(700); }
    await page.waitForTimeout(1500); await shot('4-fight');
    s = await state(); if (!s.play.killed) errors.push('the fight killed nothing'); step('after fight', { mp: await page.evaluate(() => window.deepmark.play.hero.mp), killed: s.play.killed, drops: s.play.drops, hp: s.play.hp, level: s.play.level, portraits: s.portraits });
    // put a guaranteed drop on the floor next to the hero, so the label and the bag are seen
    await page.evaluate(() => {
      const P = window.deepmark.play, app = window.deepmark;
      const it = app.rules.rpg.loot.generate('wand', 'rare', 'high', { ilvl: 6, level: 6, rng: Math.random });   // lint-ok: a test item
      P.drops.add({ item: it }, { x: P.hero.x + 1.5, z: P.hero.z }, P.walk, 0.3);
    });
    await page.waitForTimeout(500); await shot('5-loot');
    await page.evaluate(() => { const P = window.deepmark.play; const d = P.drops.list().find(x => x.item); if (d) { P.drops.take(d.id); P.char.bag.push(d.item); } });
    await page.evaluate(() => window.deepmark.bag()); await page.waitForTimeout(700);
    await page.locator('[data-bi]').first().click(); await page.waitForTimeout(500); await shot('6-bag');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.deepmark.skills()); await page.waitForTimeout(700); await shot('7-skills');
    await page.keyboard.press('Escape');
    // a fallen hero rises first (talking is refused from the floor)
    await page.evaluate(async () => { const P = window.deepmark.play; if (P.S.dead) { await new Promise(r => setTimeout(r, window.deepmark.T.respawnSeconds * 1000 + 200)); P.respawn(); } });
    await page.waitForTimeout(600);
    await page.evaluate(() => { const P = window.deepmark.play; P.hero.x = P.npc.x + 1.5; P.hero.z = P.npc.z; });
    await page.waitForTimeout(800);
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.npc));
    await page.waitForTimeout(1200); await shot('8-talk');
    s = await state(); step('talk', { portraits: s.portraits });
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.deepmark.menu()); await page.waitForTimeout(500); await shot('9-menu');
    await page.keyboard.press('Escape');
    // frame pacing: 3 s of frames, the worst gap
    const gaps = await page.evaluate(() => new Promise(res => { const out = []; let last = performance.now(); const end = last + 3000; const f = t => { out.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else res({ frames: out.length, worst: Math.round(Math.max(...out)), median: Math.round(out.sort((a, b) => a - b)[out.length >> 1] * 10) / 10 }); }; requestAnimationFrame(f); }));
    step('frames', gaps);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    step('sideways scroll', { wide });
  } catch (e) { errors.push(`script: ${e.message}`); await shot('x-fail').catch(() => {}); }
  R.errors = errors;
  if (errors.length) { failed = true; console.log(dev, 'ERRORS', errors.slice(0, 12)); } else console.log(dev, '0 errors');
  await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}look-report.json`, JSON.stringify(report, null, 1));
process.exit(failed ? 1 : 0);
