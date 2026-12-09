// Deepmark round D8 in a browser: the Endless Deep. Millbridge after Lord Hadric — Ione the stone-reader by the waystone,
// her talk, the Endless Deep's window (record, stepper, recommended level, modifiers), down to a depth (its bar and time
// over the play), the bar filled → the guardian rises with its boss bar, beaten → its reward on the floor, the record, Go
// deeper → the next depth; the old ?depth=odd (caverns) now builds. Fails on any console error. Pictures in shots/d8/,
// numbers in shots/d8/flow-<dev>.json.
//   node prototypes/deepmark/tests/d8-flow.mjs [--desktop|--phone] [--only town|depth|odd]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d8/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = 'http://localhost:8401/prototypes/deepmark/index.html';
let bad = false;
const check = (r, ok, what) => { r.checks.push({ what, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', r.dev, what); if (!ok) bad = true; };
for (const dev of devs) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  const r = { dev, checks: [], numbers: {} };
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const play = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const tap = sel => (dev === 'phone' ? page.tap(sel) : page.click(sel));
  const frames = ms => page.evaluate(ms => new Promise(done => { let last = performance.now(), worst = 0; const t0 = last; const f = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (n - t0 > ms) done(Math.round(worst)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
  const deep = () => page.evaluate(() => window.gameEye.state().play?.deep || null);

  if (want('town') || want('depth')) {
    // a hero past the act (open=1: Lord Hadric fallen) with depths 1-4 behind them
    await page.goto(`${BASE}?go=town&cls=warrior&town=7&lvl=14&open=1&best=4`);
    await play(); await safe();
    const ione = await page.evaluate(() => { const n = window.deepmark.play.npcs.find(q => q.id === 'deepkeeper'); return n && { name: n.name, x: n.x, z: n.z }; });
    check(r, ione?.name === 'Ione the stone-reader', `Ione stands by the waystone once the act is done (${ione?.name})`);
    await page.evaluate(([x, z]) => { const P = window.deepmark.play; const s = P.walk.standAt(x + 1.2, z + 1.2); P.hero.x = s.x; P.hero.z = s.z; }, [ione.x, ione.z]);
    await page.waitForTimeout(1400); await shot('01-ione');
    await page.evaluate(() => window.deepmark.talk(window.deepmark.play.npcs.find(q => q.id === 'deepkeeper')));
    await page.waitForSelector('.dm-talkwin [data-rep]');
    await tap('.dm-talkwin [data-rep="skip"]').catch(() => {});
    await page.waitForTimeout(300);
    await tap('.dm-talkwin [data-rep]');                                    // "Go on" (her second line)
    await page.waitForTimeout(300);
    await tap('.dm-talkwin [data-rep="skip"]').catch(() => {});
    await page.waitForTimeout(400); await shot('02-ione-talk');
    await page.locator('.dm-talkwin [data-rep]', { hasText: 'Show me the way down' }).click();
    await page.waitForSelector('.dm-deepwin');
    await page.waitForTimeout(500);
    const w = await page.evaluate(() => { const el = document.querySelector('.dm-deepwin'); return { text: el.textContent, num: el.querySelector('.dm-dp-num b')?.textContent, scroll: document.documentElement.scrollWidth > innerWidth + 1, notButtons: [...el.querySelectorAll('[data-dp],[data-dp-step],[data-dp-go]')].filter(b => b.tagName !== 'BUTTON').length }; });
    check(r, /Best depth/.test(w.text) && /Recommended level/.test(w.text) && /Modifiers/.test(w.text) && /Open to/.test(w.text), 'the window: best depth, open to, recommended level, modifiers');
    check(r, w.num === '5' && w.notButtons === 0 && !w.scroll, `it starts at the newest open depth (${w.num}); every control a button (controller / keys); no sideways scroll`);
    await shot('03-deep-window');
    // a step up and down; the stepper never passes best + 1
    await tap('.dm-deepwin [data-dp-step="1"]').catch(() => {});
    const top = await page.evaluate(() => document.querySelector('.dm-dp-num b').textContent);
    check(r, top === '5', `best + 1 is as deep as you may choose (${top})`);
    await tap('.dm-deepwin [data-dp-step="-1"]'); await tap('.dm-deepwin [data-dp-step="-1"]');
    const at3 = await page.evaluate(() => ({ n: document.querySelector('.dm-dp-num b').textContent, mods: [...document.querySelectorAll('.dm-dp-mods li')].map(l => l.textContent) }));
    check(r, at3.n === '3' && at3.mods.length === 1, `depth 3: one modifier (${at3.mods.join(' | ')})`);
    await page.keyboard.press('Tab');                                       // (keys reach it like a controller does through the UI Kit)
    await shot('04-deep-window-3');
    await tap('.dm-deepwin [data-dp-go]');
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'dungeon' && window.deepmark.play?.started(), null, { timeout: 300000 });
    await safe();
    const st = await deep(), name = await page.evaluate(() => window.deepmark.play.S.name);
    check(r, st?.depth === 3 && st.phase === 'hunt' && st.goal > 0 && /depth 3/.test(name), `down at ${name}: the bar 0 of ${st?.goal}`);
    r.numbers.depth3 = { worstFrameMs: await frames(2500), monsters: await page.evaluate(() => window.gameEye.state().play.monsters) };
    check(r, await page.evaluate(() => !document.querySelector('.dm-deepbar').hidden), 'the depth\'s bar and time over the play');
    await page.waitForTimeout(600); await shot('05-depth-3');
    // fill the bar: monsters fall one by one until the guardian rises
    for (let i = 0; i < 200; i++) {
      const s = await deep(); if (s.phase !== 'hunt') break;
      await page.evaluate(() => { const P = window.deepmark.play; const m = [...P.world.units.values()].find(u => u.kind === 'monster' && u.alive && u.hp > 0); if (m) m.hp = 0; P.hero.safeUntil = 1e9; P.hero.hp = P.hero.maxHp; });
      await page.waitForTimeout(90);
    }
    await page.waitForTimeout(1200);
    const g = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); const h = Array.isArray(b?.home) ? { x: b.home[0], z: b.home[1] } : Number.isFinite(b?.home?.x) ? b.home : b; return b && { name: b.name, level: b.level, d: Math.hypot(h.x - P.hero.x, h.z - P.hero.z) }; });   // (D8b: where it rose — its home — not where it has walked to since)
    check(r, (await deep()).phase === 'guardian' && g && g.d >= 3.9 && g.d <= 10.6, `the bar is full: ${g?.name} (level ${g?.level}) rises ${g ? g.d.toFixed(1) : '?'} m from the hero`);
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.aggroRange = 30; P.hero.safeUntil = 0; P.input.followTarget = b.id; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 20000 }).catch(() => {});
    check(r, await page.evaluate(() => !document.querySelector('.dm-bossbar').hidden && document.querySelector('.dm-deepbar').hidden), 'its boss bar takes the top');
    await page.evaluate(() => { const P = window.deepmark.play; P.hero.safeUntil = 1e9; P.hero.hp = P.hero.maxHp; });
    await page.waitForTimeout(800); await shot('06-guardian');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(1600);
    const end = await page.evaluate(() => ({ cleared: window.deepmark.play.S.cleared, drops: window.gameEye.state().play.drops, rec: window.deepmark.play.char.dm.deep, deeper: !document.querySelector('.dm-deeper').hidden, out: !document.querySelector('.dm-gotown').hidden, st: window.gameEye.state().play.deep }));
    check(r, end.cleared && end.drops >= 3 && end.st.phase === 'done', `beaten in ${end.st.seconds} s: ${end.drops} drops on the floor`);
    check(r, end.rec.best === 4 && end.rec.times[3] != null, `the record: best still 4, depth 3's time kept (${end.rec.times[3]} s)`);
    check(r, end.deeper && end.out, 'Go deeper and Return to Millbridge');
    // (round D8b) the two buttons never sit over the skill bar, the draught or the experience bar (nor the phone's sticks)
    const lap = await page.evaluate(() => { const r = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const btns = [...document.querySelectorAll('.dm-leave .dm-btn')].filter(b => !b.hidden).map(r), under = [...document.querySelectorAll('.dm-skills, .dm-potion, .dm-xp, .dm-stick, .dm-tb')].filter(e => e.offsetParent).map(r);
      return btns.some(b => under.some(u => hit(b, u))); });
    check(r, !lap, 'the buttons keep off the skill bar, the draught, the experience bar and the sticks');
    await shot('07-guardian-beaten');
    await tap('.dm-deeper');
    await page.waitForFunction(() => window.gameEye.state().play?.deep?.depth === 4 && window.deepmark.play?.started(), null, { timeout: 300000 });
    check(r, (await deep()).depth === 4, 'Go deeper: depth 4');
    await safe(); await page.waitForTimeout(600); await shot('08-depth-4');
    // back up: Ione is still there and the window remembers
    await page.evaluate(() => window.deepmark.toTown('cleared'));
    await page.waitForFunction(() => window.gameEye.state().play?.kind === 'town' && window.deepmark.play?.started(), null, { timeout: 300000 });
    check(r, await page.evaluate(() => !!window.deepmark.play.npcs.find(q => q.id === 'deepkeeper')), 'back in Millbridge');
  }

  if (want('odd')) {
    // the old bug (checklist, round D1b): ?depth=odd (a caverns depth) never built a layout
    for (const d of [3, 7]) {
      await page.goto(`${BASE}?go=1&cls=mage&town=7&depth=${d}&seed=${11 + d}`);
      await page.waitForFunction(() => window.gameEye?.state().mode === 'play' || window.gameEye?.state().mode === 'title', null, { timeout: 300000 });
      const s = await page.evaluate(() => window.gameEye.state());
      check(r, s.mode === 'play' && s.play?.deep?.depth === d, `?depth=${d} builds (${s.play?.zone || s.mode})`);
    }
    await shot('09-depth-odd');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
