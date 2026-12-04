// High-detail heroes with Tabard's extra clips in a real browser (2026-12-03): for each class (desktop: all four; phone:
// the Duelist) a new hero in high detail, chapter one, real inputs — walk, dash (the new run), three light attacks, a
// heavy attack — and the Tabard clips each plays are read back from the body: the Vanguard's great sword swings
// two-handed, the Duelist's two blades take turns, the Arcanist's staff sweeps and casts, the Warden chops and bashes.
// Frame time from the view's own timing (actors ms per frame). Screenshots tests/shots/hero-anims/. Zero errors.
//   node prototypes/wyrmroad/tests/ui/hero-anims.mjs [--base http://localhost:8401]
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { chooseModels } from '../models-choice.mjs';
import { EXTRA } from '../../../../avatar-3d/tabard/js/anims-catalog.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../shots/hero-anims/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const lines = [], perf = {}; let bad = 0;
const RUNS = [['desktop', 'vanguard'], ['desktop', 'duelist'], ['desktop', 'arcanist'], ['desktop', 'warden'], ['phone', 'duelist']];
for (const [tag, cls] of RUNS) {
  const phone = tag === 'phone';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  await chooseModels(ctx, 'hd');
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.removeItem('wyrmroad.save.v1'); sessionStorage.setItem('seeded', '1'); } } catch { /* */ } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  const st = () => page.evaluate(() => window.gameEye.state());
  // every Tabard clip the hero's body starts, in order (wrapping the body's play once it exists)
  const watch = () => page.evaluate(() => {
    const G = window.app.session.G, a = window.app.view.actors.get(G.heroes[0].id), t = a?.body?.tabard;
    if (!t) return false;
    if (!t.__seen) { t.__seen = []; const p = t.play; t.play = (n, f) => { t.__seen.push(n); return p(n, f); }; }
    return true;
  });
  const seen = () => page.evaluate(() => { const G = window.app.session.G, t = window.app.view.actors.get(G.heroes[0].id).body.tabard; const s = t.__seen.slice(); t.__seen.length = 0; return { s, worn: t.worn, extra: !!t._extra }; });
  try {
    await page.goto(`${base}/prototypes/wyrmroad/`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
    await tap('[data-act="new"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
    await tap('[data-tab="class"]'); await tap(`[data-cls="${cls}"]`); await page.waitForTimeout(800);
    await tap('[data-act="create"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'map', null, { timeout: 60000 });
    await tap('[data-act="start"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'story', null, { timeout: 60000 });
    await tap('[data-act="skip"]');
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().players.length > 0, null, { timeout: 90000 });
    await page.waitForFunction(() => { const G = window.app.session?.G; const a = G && window.app.view.actors.get(G.heroes[0].id); return a?.body?.tabard?._extra; }, null, { timeout: 90000 });
    await watch(); await page.waitForTimeout(2500); await seen();
    // walk right, then dash (Q) for the run
    if (!phone) { await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.press('KeyQ'); await page.waitForTimeout(250); await page.keyboard.up('KeyD'); }
    else {
      const t = page.locator('.wr-stick'), box = await t.boundingBox();
      await t.dispatchEvent('pointerdown', { pointerId: 7, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, isPrimary: true, pointerType: 'touch' });
      await t.dispatchEvent('pointermove', { pointerId: 7, clientX: box.x + box.width, clientY: box.y + box.height / 2, isPrimary: true, pointerType: 'touch' });
      await page.waitForTimeout(700);
      await page.evaluate(() => { window.app.session.G.heroes[0].vx = 0; });
      await t.dispatchEvent('pointerup', { pointerId: 7, isPrimary: true, pointerType: 'touch' });
    }
    await page.waitForTimeout(400);
    const move = await seen();
    // three light attacks and a heavy (desktop: mouse; phone: the on-screen buttons)
    for (let i = 0; i < 3; i++) {
      if (!phone) { await page.mouse.click(683, 430); } else { const b = page.locator('.wr-tb[data-a="attack"]'); await b.dispatchEvent('pointerdown', { pointerId: 9, isPrimary: false, pointerType: 'touch' }); await page.waitForTimeout(90); await b.dispatchEvent('pointerup', { pointerId: 9, isPrimary: false, pointerType: 'touch' }); }
      await page.waitForTimeout(phone ? 420 : 380);
      if (i === 1) await page.screenshot({ path: join(OUT, `${tag}-${cls}-attack.png`) });
    }
    await page.waitForTimeout(500);
    if (!phone) { await page.mouse.click(683, 430, { button: 'right' }); await page.waitForTimeout(700); await page.screenshot({ path: join(OUT, `${tag}-${cls}-heavy.png`) }); }
    const atk = await seen();
    const timing = await page.evaluate(() => window.app.view.stats().timing);
    const extras = atk.s.filter(n => EXTRA[n]);
    lines.push(`${tag} ${cls.padEnd(9)} holds ${atk.worn.mainhand}${atk.worn.offhand ? ' + ' + atk.worn.offhand : ''}: move ${[...new Set(move.s)].join(',')} | attacks ${atk.s.join(' -> ')} | actors ${timing.actors?.toFixed?.(2)} ms, render ${timing.render?.toFixed?.(2)} ms a frame`);
    perf[`${tag}-${cls}`] = timing;
    if (!move.s.some(n => n === 'run' || n === 'walk')) errors.push('no walk / run clip while moving: ' + move.s.join(','));
    if (extras.length < 2) errors.push(`attacks did not use Tabard's extra clips: ${atk.s.join(',')}`);
    // the Duelist's second blade is its own off-hand weapon (Tabard P1a 'off:<id>'), held in the left fist — not a mirrored copy
    if (cls === 'duelist') {
      const left = await page.evaluate(() => { const G = window.app.session.G, t = window.app.view.actors.get(G.heroes[0].id).body.tabard; return t.bones.hand_l.children.filter(c => !c.isBone && c.visible !== false).map(c => (c.userData.tbExtra === 'offcopy' ? 'copy' : c.name)); });
      lines.push(`${tag} duelist left hand: ${left.join(', ') || 'empty'}`);
      if (!atk.worn.offhand?.startsWith('off:') || left.includes('copy') || !left.some(n => n.endsWith('@hand_l'))) errors.push(`the Duelist's off hand should hold its own blade: worn ${atk.worn.offhand}, left hand ${left.join(',')}`);
    }
    // standing still afterwards: a great sword or a staff hero stands with that weapon's own idle (Tabard
    // js/anims-stance.js, 2026-12-03: played for 'idle' / 'ready' by what is held); blades and axes keep the plain one
    await page.waitForTimeout(1600);
    const stand = await page.evaluate(() => { const G = window.app.session.G, t = window.app.view.actors.get(G.heroes[0].id).body.tabard; return { clip: t.clip, stance: t._extra.current }; });
    await page.screenshot({ path: join(OUT, `${tag}-${cls}-stand.png`) });
    const wantStance = { vanguard: 'twohandIdle', arcanist: 'poleIdle' }[cls] || null;
    lines.push(`${tag} ${cls.padEnd(9)} standing: ${stand.clip} -> ${stand.stance || 'plain idle'}`);
    if (wantStance && stand.stance !== wantStance) errors.push(`standing: ${JSON.stringify(stand)} instead of ${wantStance}`);
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `${tag}-${cls}-fail.png`) }).catch(() => {}); }
  lines.push(`${tag} ${cls}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 8)) lines.push('   ' + e.slice(0, 300));
  bad += errors.length; await ctx.close();
}
await browser.close();
writeFileSync(join(OUT, 'perf.json'), JSON.stringify(perf, null, 1));
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
