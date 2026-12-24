// Deepmark round D14 in a browser — what the fresh-eyes walk (tests/d14-eyes.mjs) found, fixed and held here:
//   guide   a new hero in Millbridge: the HUD's guide line says the next step, a gold pointer at the screen's edge shows
//           where (with the metres), a tap on it walks there, it sits over the reeve once he is in view; the task taken, it
//           points at the cellar door; below, the line stays and the pointer goes; nothing of it covers the HUD
//   toast   crowned depth 25: "The crowned depth wakes…" and the guardian's shouts never cover the boss bar or the target's frame
//   floor   a click on a pile of gold's label walks there and the gold is gained (it threw and the gold was lost); goods have no
//           Wear button and no words about Speech or weight; a skill pressed a second early says nothing, the draught speaks
//           once; fallen, the floor's labels do not show through the panel
// Fails on any console error. Pictures in shots/d14/, numbers in shots/d14/flow-<dev>.json.
//   node prototypes/deepmark/tests/d14-flow.mjs [--desktop|--phone] [--only guide|toast|floor]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d14/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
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
  const phone = dev === 'phone';
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const playIn = kind => page.waitForFunction(k => window.gameEye?.state().mode === 'play' && window.deepmark.play?.S.kind === k && window.deepmark.play?.started(), kind, { timeout: 300000 });
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const guide = () => page.evaluate(() => window.deepmark.hud.guide());
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.uk-toasts > *')].map(t => t.textContent).join(' | '));
  /** Boxes of the HUD's pieces as laid out, and which of them overlap `sel`. */
  const overlaps = sel => page.evaluate(sel => {
    const box = e => { const b = e.getBoundingClientRect(); return b.width && b.height && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none' ? b : null; };
    const me = [...document.querySelectorAll(sel)].map(box).filter(Boolean);
    const others = ['.dm-frames', '.dm-corner', '.dm-mm', '.dm-target', '.dm-bossbar', '.dm-deepbar', '.dm-bottom', '.dm-skills', '.dm-potion', '.dm-stick', '.dm-tbtns', '.uk-toasts > *', '.dm-netpill'].filter(s => s !== sel);
    const hit = [];
    for (const a of me) for (const s of others) for (const e of document.querySelectorAll(s)) { const b = box(e); if (b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) hit.push(s); }
    return { n: me.length, hit: [...new Set(hit)], inside: me.every(a => a.left >= 0 && a.top >= 0 && a.right <= innerWidth + 0.5 && a.bottom <= innerHeight + 0.5), boxes: me.map(a => [Math.round(a.left), Math.round(a.top), Math.round(a.width), Math.round(a.height)]) };
  }, sel);
  const tapEl = async sel => { const e = page.locator(sel).first(); if (phone) await e.tap(); else await e.click(); };

  if (want('guide')) {
    await page.goto(`${BASE}?go=town&cls=warrior&town=7`);
    await playIn('town'); await page.waitForTimeout(1500);
    let g = await guide();
    check(r, g.line && g.step?.kind === 'take' && /Reeve Aldous has work for you/.test(g.step.text), `a new hero's first line: "${g.step?.text}"`);
    const far = await page.evaluate(() => { const P = window.deepmark.play, t = window.deepmark.hud.guide().step.to; return Math.round(Math.hypot(t.x - P.hero.x, t.z - P.hero.z)); });
    const ptr = await page.evaluate(() => { const e = document.querySelector('.dm-gptr'); return { mode: e.dataset.mode, hidden: e.hidden, text: e.innerText.trim() }; });
    check(r, far > 20 && g.pointer === 'edge' && new RegExp(`${far} m`).test(ptr.text), `the reeve is ${far} m off, out of view: a pointer at the screen's edge says "${ptr.text}"`);
    const lineText = await page.evaluate(() => document.querySelector('.dm-guide').innerText.replace(/\s+/g, ' '));
    check(r, new RegExp(`${far} m`).test(lineText), `the line carries the metres too ("${lineText}")`);
    let o = await overlaps('.dm-guide'), op = await overlaps('.dm-gptr');
    check(r, o.n === 1 && !o.hit.length && o.inside, `the line covers nothing of the HUD (${o.hit.join(', ') || 'clear'}; box ${o.boxes[0]})`);
    check(r, op.n === 1 && !op.hit.length && op.inside, `nor does the pointer (${op.hit.join(', ') || 'clear'}; box ${op.boxes[0]})`);
    await shot('01-guide-new-hero');
    // a tap on the pointer walks towards him
    const at0 = await page.evaluate(() => [window.deepmark.play.hero.x, window.deepmark.play.hero.z]);
    await tapEl('.dm-gptr');
    await page.waitForFunction(() => { const P = window.deepmark.play, t = window.deepmark.hud.guide().step?.to; return t && Math.hypot(t.x - P.hero.x, t.z - P.hero.z) < 9; }, null, { timeout: 40000 }).catch(() => {});
    const walked = await page.evaluate(a => { const P = window.deepmark.play, t = window.deepmark.hud.guide().step.to; return { moved: Math.round(Math.hypot(P.hero.x - a[0], P.hero.z - a[1])), left: Math.round(Math.hypot(t.x - P.hero.x, t.z - P.hero.z)) }; }, at0);
    check(r, walked.moved > 15 && walked.left < 10, `a tap on the pointer walks there (${walked.moved} m walked, ${walked.left} m left)`);
    // (round D15: the tap goes on to talk to him — d15-flow holds that; here his talk is closed again)
    await page.waitForSelector('.dm-talkwin', { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => window.deepmark.windows.closeAll());
    await page.waitForTimeout(1200);
    g = await guide();
    check(r, g.pointer === 'over' || g.pointer === null, `in view, the pointer stands over him (${g.pointer})`);
    await shot('02-guide-at-the-reeve');
    // take the task (the reeve's own words are town-flow's business)
    await page.evaluate(async () => { const { takeQuest } = await import(new URL('js/rules/quests.js', location.href).href); const A = window.deepmark; takeQuest(A.D, A.TOWN, A.play.char, 'cellar'); A.play.input.moveTo = null; A.play.char.dm.told = { points: true };   /* (round D15: the one-time skill-point line is d15-flow's business) */ });
    await page.waitForTimeout(900);
    g = await guide();
    check(r, g.step?.kind === 'goal' && /cellar/i.test(g.step.text) && g.step.to?.name === 'The old granary cellar' && g.pointer === 'edge', `the task taken: "${g.step?.text}" → ${g.step?.to?.name} (${g.pointer})`);
    o = await overlaps('.dm-guide');
    check(r, !o.hit.length && o.inside, `the longer line still covers nothing (${o.hit.join(', ') || 'clear'}; box ${o.boxes[0]})`);
    await shot('03-guide-task-taken');
    // a tap on the line opens the quest log at that quest
    await tapEl('.dm-guide'); await page.waitForTimeout(700);
    const ql = await page.evaluate(() => ({ wins: window.gameEye.state().windows, text: document.querySelector('.uk-win')?.innerText.replace(/\s+/g, ' ').slice(0, 200) || '', guide: getComputedStyle(document.querySelector('.dm-guide')).visibility }));
    check(r, ql.wins.includes('Quests') && /granary cellar/i.test(ql.text) && ql.guide === 'hidden', 'a tap on the line opens the quest log at that task (the line steps back behind the window)');
    await page.evaluate(() => window.deepmark.windows.closeAll());
    // down the cellar: the line stays, no pointer (finding the way is the game); its master beaten, it points at the way out
    await page.evaluate(() => window.deepmark.enterCellar());
    await playIn('dungeon'); await safe(); await page.waitForTimeout(1200);
    g = await guide();
    check(r, g.line && g.step?.kind === 'goal' && g.pointer === null && /Fight down to the master of/.test(g.step.text), `in the cellar: "${g.step?.text}", no pointer`);
    o = await overlaps('.dm-guide');
    check(r, !o.hit.length && o.inside, `covering nothing (${o.hit.join(', ') || 'clear'})`);
    await shot('04-guide-in-the-cellar');
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; if (b) { P.hero.x = b.x + 1.5; P.hero.z = b.z; b.hp = 1; P.hero.safeUntil = 0; P.input.followTarget = b.id; } });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1300);
    g = await guide();
    check(r, /leave by the way in/.test(g.step?.text || '') && g.step.to?.name === 'The way out' && !!g.pointer, `its master beaten: "${g.step?.text}" → ${g.step?.to?.name}`);
    await shot('05-guide-cellar-cleared');
    r.numbers.guide = { far, walked };
  }

  if (want('toast')) {
    await page.goto(`${BASE}?go=deep&cls=warrior&depth=25&lvl=30&seed=3`);
    await playIn('dungeon'); await safe();
    await page.evaluate(() => { const c = window.deepmark.play.char; c.dm.deep = { best: 24, runs: 24, times: {} }; });
    for (let i = 0; i < 260; i++) {
      const s = await page.evaluate(() => window.gameEye.state().play.deep); if (s.phase !== 'hunt') break;
      await page.evaluate(() => { const P = window.deepmark.play; const m = [...P.world.units.values()].find(u => u.kind === 'monster' && u.alive && u.hp > 0); if (m) m.hp = 0; P.hero.safeUntil = 1e9; P.hero.hp = P.hero.maxHp; });
      await page.waitForTimeout(90);
    }
    // the guardian comes to the hero and is the target while the wake toast is still up
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; b.aggroRange = 30; P.hero.safeUntil = 0; P.input.followTarget = b.id; P.S.target = b.id; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 20000 }).catch(() => {});
    await page.evaluate(() => { const P = window.deepmark.play; P.hero.safeUntil = 1e9; P.hero.hp = P.hero.maxHp; window.deepmark.toast('The crowned depth wakes: Varnoth Unburied rises from the dust.', 'bad', 6000); });
    const look = async () => page.evaluate(() => {
      const box = e => { if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width && b.height && getComputedStyle(e).display !== 'none' ? b : null; };
      const bar = box(document.querySelector('.dm-bossbar')), tg = box(document.querySelector('.dm-target'));
      const ts = [...document.querySelectorAll('.uk-toasts > *')].map(box).filter(Boolean);
      const over = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      return { toasts: ts.length, bar: !!bar, target: !!tg, overBar: ts.filter(t => over(t, bar)).length, overTarget: ts.filter(t => over(t, tg)).length, top: ts[0] ? Math.round(ts[0].top) : null, barBottom: bar ? Math.round(bar.bottom) : null, targetBottom: tg ? Math.round(tg.bottom) : null };
    });
    let worst = { overBar: 0, overTarget: 0 }, seen = null;
    for (let i = 0; i < 12; i++) { await page.waitForTimeout(250); const l = await look(); if (l.toasts) { seen = l; worst.overBar = Math.max(worst.overBar, l.overBar); worst.overTarget = Math.max(worst.overTarget, l.overTarget); } if (i === 5) await shot('06-crowned-wake-toast'); }
    check(r, seen?.toasts > 0 && seen.bar, `the wake's words are up with the boss bar (${seen?.toasts} shown)`);
    check(r, seen && (phone ? true : seen.target), phone ? 'on a phone the boss bar stands for the target\'s frame' : 'and the target\'s frame under the bar');
    check(r, worst.overBar === 0 && worst.overTarget === 0, `no toast over the boss bar (${worst.overBar}) or the target's frame (${worst.overTarget}); toasts from ${seen?.top} px, bar to ${seen?.barBottom}, frame to ${seen?.targetBottom}`);
    // a phase change's shout: the same
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * 0.55); P.hero.hp = P.hero.maxHp; });
    worst = { overBar: 0, overTarget: 0 };
    for (let i = 0; i < 10; i++) { await page.waitForTimeout(280); const l = await look(); worst.overBar = Math.max(worst.overBar, l.overBar); worst.overTarget = Math.max(worst.overTarget, l.overTarget); if (i === 6) await shot('07-crowned-phase-shout'); }
    check(r, worst.overBar === 0 && worst.overTarget === 0, `his shout at the next phase: over the bar ${worst.overBar}, over the frame ${worst.overTarget}`);
    r.numbers.toast = seen;
  }

  if (want('floor')) {
    await page.goto(`${BASE}?go=town&cls=warrior&town=7`);
    await playIn('town'); await page.waitForTimeout(800);
    await page.evaluate(() => window.deepmark.enterCellar());
    await playIn('dungeon'); await safe(); await page.waitForTimeout(800);
    // a pile of gold 5 m off: a click / tap on its label
    const gold0 = await page.evaluate(() => { const P = window.deepmark.play; const p = P.walk.standAt(P.hero.x + 4, P.hero.z + 3); P.drops.add({ gold: 37 }, { x: p.x, z: p.z }, P.walk, 0); return P.char.gold || 0; });
    await page.waitForTimeout(700);
    const lab = page.locator('#labels [data-drop]').first();
    check(r, await lab.count() === 1, 'a pile of gold lies on the floor with its label');
    await shot('08-gold-on-the-floor');
    if (phone) await lab.tap(); else await lab.click();
    await page.waitForFunction(g => (window.deepmark.play.char.gold || 0) >= g + 37, gold0, { timeout: 15000 }).catch(() => {});
    const gold1 = await page.evaluate(() => window.deepmark.play.char.gold || 0);
    check(r, gold1 === gold0 + 37 && errors.length === 0, `a ${phone ? 'tap' : 'click'} on the label walks there and the gold is yours (${gold0} → ${gold1}; errors: ${errors.length})`);
    // goods in the bag: nothing to wear
    await page.evaluate(async () => { const A = window.deepmark, P = A.play; const { makeTrophy, stackInto } = await import(new URL('../oathwild/js/rules/loot.js', location.href).href); const id = Object.keys(A.rules.data.lootTables.trophies)[0]; const it = makeTrophy(A.rules, id, 1); P.char.bag = P.char.bag || []; stackInto(P.char.bag, it); A.bag(); });
    await page.waitForSelector('[data-bi]', { timeout: 8000 }).catch(() => {});
    await tapEl('[data-bi]'); await page.waitForTimeout(500);
    const card = await page.evaluate(() => { const c = document.querySelector('.dm-sel-card'); return { text: c?.innerText.replace(/\s+/g, ' ') || '', buttons: [...(c?.querySelectorAll('button') || [])].map(b => b.innerText.trim()) }; });
    check(r, /Goods/.test(card.text) && !card.buttons.includes('Wear') && card.buttons.includes('Leave it here'), `goods have no Wear button (${card.buttons.join(', ')})`);
    check(r, !/Speech|Weight|kg/.test(card.text) && /Sell it at any shop/.test(card.text), `and no words about Speech or weight ("${card.text.slice(0, 90)}")`);
    await shot('09-goods-card');
    await page.evaluate(() => window.deepmark.windows.closeAll());
    // a skill pressed while it is a second from ready says nothing; the draught speaks once, not every second
    await page.evaluate(() => { const P = window.deepmark.play; P.hero.hp = Math.round(P.hero.maxHp * 0.5); P.hero.safeUntil = 1e9; });
    const said = [];
    for (let i = 0; i < 16; i++) { await page.evaluate(i => { const P = window.deepmark.play; P.input.casts.push(0); if (i > 1) P.drink(); }, i); await page.waitForTimeout(260); const t = await toasts(); if (t) said.push(...t.split(' | ')); }
    const uniq = [...new Set(said)];
    check(r, !uniq.some(t => /not ready \([12]s\)/.test(t)) && uniq.filter(t => /Cleave is not ready/.test(t)).length <= 2, `Cleave pressed 16 times in 4 s: nothing said for a wait of a second or two, once for a longer one (${uniq.join(' / ') || 'silence'})`);
    check(r, uniq.filter(t => /Draught is not ready/.test(t)).length <= 1, `the draught says it once in 4 s (${uniq.filter(t => /Draught/.test(t)).length} different lines)`);
    // the level card beside the guide line: neither covers the other
    await page.waitForTimeout(1600);
    await page.evaluate(() => window.deepmark.hud.levelCard(3, ['hands']));
    await page.waitForTimeout(500);
    const lc = await overlaps('.dm-level');
    check(r, lc.n === 1 && lc.inside && !lc.hit.length, `a level card (new gear slot) covers nothing of the HUD (${lc.hit.join(', ') || 'clear'}; box ${lc.boxes[0]})`);
    const lg = await page.evaluate(() => { const a = document.querySelector('.dm-level').getBoundingClientRect(), b = document.querySelector('.dm-guide').getBoundingClientRect(); return !(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top); });
    check(r, lg, 'nor the guide line');
    await shot('09b-level-card');
    // fallen: the floor's labels step back
    await page.evaluate(() => { const P = window.deepmark.play; const p = P.walk.standAt(P.hero.x + 1.2, P.hero.z + 0.5); P.drops.add({ gold: 5 }, { x: p.x, z: p.z }, P.walk, 0); const q = P.walk.standAt(P.hero.x - 1.5, P.hero.z); P.drops.add({ gold: 500 }, { x: q.x + 2.5, z: q.z + 2.5 }, P.walk, 0); P.hero.safeUntil = 0; P.hero.hp = 1; const m = [...P.world.units.values()].find(u => u.kind === 'monster' && u.alive); if (m) { m.x = P.hero.x + 1.2; m.z = P.hero.z - 1; m.aggroRange = 20; } });
    await page.waitForFunction(() => window.deepmark.play.S.dead, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(900);
    const dead = await page.evaluate(() => ({ dead: !!window.deepmark.play.S.dead, panel: !document.querySelector('.dm-fallen').hidden, labels: getComputedStyle(document.getElementById('labels')).visibility, guide: getComputedStyle(document.querySelector('.dm-guide')).visibility }));
    check(r, dead.dead && dead.panel && dead.labels === 'hidden' && dead.guide === 'hidden', `fallen: the panel is up, the floor's labels (${dead.labels}) and the guide (${dead.guide}) step back`);
    await shot('10-fallen');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
