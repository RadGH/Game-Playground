// Deepmark round D15 in a browser — the fresh-eyes list's leftovers, held here:
//   talk    the reeve's first task: pressed through the old way (a press finishes the line, a press goes on) the presses
//           are counted; with "Skip all" the whole talk is one card and the task is taken in 3 presses; a press on the
//           words themselves works like the button
//   points  unspent skill points: the Skills button glows; at the first level gained the older point goes into the starter
//           by itself (a toast says so), the guide line says "You have 1 skill point — tap ★" once and a press on it opens
//           Skills; after that the line is the quest's again
//   look    the hero's gold outline and stronger ring (town, cellar); the Reedwater: the hero off the causeway among reeds
//   icons   the skills window: every passive of the class wears its own glyph
//   arrow   found by the D15 eyes pass: a tap on the guide's arrow walks there AND talks / takes the road; a long walk on one
//           tap ends at the first blow taken; the fallen panel's words out of doors
// Fails on any console error. Pictures in shots/d15/, numbers in shots/d15/flow-<dev>.json.
//   node prototypes/deepmark/tests/d15-flow.mjs [--desktop|--phone] [--only talk|points|look|icons|arrow]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d15/', import.meta.url)); mkdirSync(OUT, { recursive: true });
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
  const press = async sel => { const e = page.locator(sel).first(); if (phone) await e.tap(); else await e.click(); };
  const inView = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].every(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.left >= 0 && b.right <= innerWidth + 0.5 && b.top >= 0 && b.bottom <= innerHeight + 0.5; }), sel);
  const talkTo = id => page.evaluate(id => { const P = window.deepmark.play; window.deepmark.talk(P.npcs.find(n => n.id === id)); }, id);

  if (want('talk')) {
    // ---- the old way: press through every line
    await page.goto(`${BASE}?go=town&cls=warrior&town=7`);
    await playIn('town'); await page.waitForTimeout(1200);
    await talkTo('reeve'); await page.waitForSelector('.dm-talkwin .dm-words');
    await page.waitForTimeout(300);
    check(r, await page.locator('.dm-talkwin [data-talk="all"]').count() === 1 && await inView('.dm-talkwin .dm-btn'), 'the talk shows Skip and Skip all, both on the screen');
    await shot('01-talk-line');
    let n = 0, onWords = 0;
    for (let i = 0; i < 40; i++) {
      if (!(await page.locator('.dm-talkwin').count())) break;
      // a line: the words themselves take the press every other time, the button the rest
      const step = page.locator('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]');
      if (await step.count()) { if (i % 2 === 0) { await press('.dm-talkwin .dm-words[data-talk]'); onWords++; } else await press('.dm-talkwin [data-rep="skip"], .dm-talkwin [data-rep="next"]'); n++; await page.waitForTimeout(120); continue; }
      await press('.dm-talkwin .dm-replies [data-rep]'); n++; await page.waitForTimeout(200);
    }
    const old = await page.evaluate(() => ({ taps: window.deepmark.talkTaps, quest: !!window.deepmark.play.char.dm.trip?.quests?.cellar || /cellar/i.test(window.deepmark.hud.guide().step?.text || '') }));
    check(r, old.quest && old.taps === n && onWords >= 3, `pressed through line by line: ${n} presses to take the task and leave (${onWords} of them on the words themselves)`);
    // ---- Skip all: a new hero
    await page.goto(`${BASE}?go=town&cls=mage&town=7`);
    await playIn('town'); await page.waitForTimeout(1200);
    await talkTo('reeve'); await page.waitForSelector('.dm-talkwin [data-talk="all"]');
    await press('.dm-talkwin [data-talk="all"]'); await page.waitForTimeout(250);
    const card = await page.evaluate(() => ({ lines: document.querySelectorAll('.dm-talkwin .dm-aline').length, text: document.querySelector('.dm-talkwin .dm-allwords')?.innerText.replace(/\s+/g, ' ') || '', replies: [...document.querySelectorAll('.dm-talkwin .dm-replies [data-rep]')].map(b => b.textContent) }));
    check(r, card.lines === 3 && /call fire/.test(card.text) && /granary/.test(card.text) && /rewarded/.test(card.text) && card.replies.length === 2, `Skip all: the whole talk as one card (${card.lines} lines, nothing lost), the replies under it (${card.replies.join(' / ')})`);
    check(r, await inView('.dm-talkwin .dm-btn') && await inView('.dm-talkwin .dm-allwords'), 'the card and its buttons are on the screen');
    await shot('02-talk-skip-all');
    await press('.dm-talkwin .dm-replies [data-rep="0"]'); await page.waitForTimeout(300);
    const card2 = await page.evaluate(() => ({ lines: document.querySelectorAll('.dm-talkwin .dm-aline').length, replies: [...document.querySelectorAll('.dm-talkwin .dm-replies [data-rep]')].map(b => b.textContent) }));
    check(r, card2.lines === 2 && card2.replies.length === 1, `the next part comes whole too (${card2.lines} lines, ${card2.replies.join('')})`);
    await press('.dm-talkwin .dm-replies [data-rep="0"]'); await page.waitForTimeout(900);
    const quick = await page.evaluate(() => ({ taps: window.deepmark.talkTaps, open: !!document.querySelector('.dm-talkwin'), step: window.deepmark.hud.guide().step?.text || '' }));
    check(r, quick.taps === 3 && !quick.open && /cellar/i.test(quick.step), `the task taken in ${quick.taps} presses (were ${n}); the guide: "${quick.step}"`);
    r.numbers.talk = { before: n, after: quick.taps };
  }

  if (want('points')) {
    await page.goto(`${BASE}?go=town&cls=warrior&town=7`);
    await playIn('town'); await page.waitForTimeout(1200);
    let s = await page.evaluate(() => ({ glow: document.querySelector('.dm-round[data-act=skills]').classList.contains('dm-glow'), step: window.deepmark.hud.guide().step }));
    check(r, s.glow && s.step?.kind === 'take', `a new hero (1 point): the Skills button glows; the guide stays on the reeve ("${s.step?.text}")`);
    await page.evaluate(async () => { const { takeQuest } = await import(new URL('js/rules/quests.js', location.href).href); const A = window.deepmark; takeQuest(A.D, A.TOWN, A.play.char, 'cellar'); });
    await page.evaluate(() => window.deepmark.enterCellar());
    await playIn('dungeon'); await safe(); await page.waitForTimeout(1000);
    // the first level: one more kill is enough
    await page.evaluate(async () => {
      const { xpToReach } = await import(new URL('../oathwild/js/rules/levels.js', location.href).href);
      const A = window.deepmark, P = A.play; P.char.xp = xpToReach(A.rules, 2) - 1;
      const m = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive && u.id !== P.S.boss).sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0];
      P.hero.x = m.x + 1.4; P.hero.z = m.z; m.hp = 1; P.input.followTarget = m.id;
    });
    await page.waitForFunction(() => window.deepmark.play.char.level >= 2, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(900); await shot('03a-level-card');
    const t = await page.evaluate(() => document.querySelector('[data-f=levelcard]')?.innerText.replace(/\s+/g, ' ') || '');
    s = await page.evaluate(async () => { const { pointsLeft, hardRank } = await import(new URL('js/rules/ranks.js', location.href).href); const A = window.deepmark, c = A.play.char; return { level: c.level, left: pointsLeft(A.D, c), rank: hardRank(c, c.dm.free), glow: document.querySelector('.dm-round[data-act=skills]').classList.contains('dm-glow'), step: A.hud.guide().step, line: document.querySelector('.dm-guide').innerText.replace(/\s+/g, ' '), kind: document.querySelector('.dm-guide').dataset.kind }; });
    check(r, s.level === 2 && s.rank === 2 && s.left === 1 && /A point placed for you Cleave rank 2/i.test(t), `level 2 with points never touched: one went into Cleave by itself (rank ${s.rank}, ${s.left} left); the level card says so — "${t.slice(0, 140)}"`);
    await page.evaluate(() => { window.deepmark.play.S.target = null; }); await page.waitForTimeout(700);
    s = await page.evaluate(() => ({ step: window.deepmark.hud.guide().step, line: document.querySelector('.dm-guide').innerText.replace(/\s+/g, ' '), kind: document.querySelector('.dm-guide').dataset.kind, glow: document.querySelector('.dm-round[data-act=skills]').classList.contains('dm-glow') }));
    check(r, s.step?.kind === 'tip' && /You have 1 skill point — tap ★/.test(s.line) && s.glow, `the guide's one-time line: "${s.line}" (the button glows)`);
    check(r, await inView('.dm-guide'), 'the line is on the screen');
    await shot('03-points-tip');
    await press('.dm-guide'); await page.waitForTimeout(700);
    const w = await page.evaluate(() => ({ wins: window.gameEye.state().windows, told: !!window.deepmark.play.char.dm.told?.points }));
    check(r, w.wins.includes('Skills') && w.told, 'a press on the line opens Skills; the line is answered for good');
    await shot('04-skills-after-tip');
    await page.evaluate(() => window.deepmark.windows.closeAll()); await page.waitForTimeout(900);
    s = await page.evaluate(() => window.deepmark.hud.guide().step);
    check(r, s?.kind === 'goal', `the line is the task's again ("${s?.text}")`);
  }

  if (want('look')) {
    const heroLook = () => page.evaluate(() => { const P = window.deepmark.play, a = P.actors.get('hero'); let out = 0, ring = null; (a.root || a.body.group).traverse(o => { if (o.userData?.dmOutline) out++; }); window.deepmark.view.scene.traverse(o => { if (o.name === 'hero ring') ring = { visible: o.visible, parts: o.children.length, size: o.children[0].geometry.parameters.width }; }); return { out, ring }; });
    await page.goto(`${BASE}?go=town&cls=mage&town=7`);
    await playIn('town'); await page.waitForTimeout(2500);
    let h = await heroLook();
    check(r, h.out > 0 && h.ring?.visible && h.ring.parts === 2 && (phone ? h.ring.size > 2.4 : h.ring.size < 2), `in town: a gold outline on the hero (${h.out} parts) and the two-part ring (${h.ring?.size?.toFixed(2)} m)`);
    await shot('05-hero-town');
    await page.goto(`${BASE}?go=1&cls=mage&seed=59222&town=7`);
    await playIn('dungeon'); await safe(); await page.waitForTimeout(2500);
    h = await heroLook();
    check(r, h.out > 0 && h.ring?.visible, `in the cellar too (${h.out} parts)`);
    await shot('06-hero-cellar');
    await page.goto(`${BASE}?go=reedwater&open=1&lvl=11&cls=warrior&town=7`);
    await playIn('fields'); await safe(); await page.waitForTimeout(1500);
    // off the causeway, where the packs stand: 9 m to the side
    const at = await page.evaluate(() => { const P = window.deepmark.play, F = P.place.plan, pts = F.road.pts; const i = Math.floor(pts.length * 0.22), a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; const st = P.walk.standAt(a[0] - dz / l * 9, a[1] + dx / l * 9); P.hero.x = st.x; P.hero.z = st.z; P.input.moveTo = null; return { x: st.x, z: st.z, cover: F.cover, reeds: F.biome.props.filter(p => p.kind === 'reeds').length }; });
    await page.waitForTimeout(2500);
    h = await heroLook();
    check(r, at.cover?.scale < 0.8 && h.out > 0, `the Reedwater, 9 m off the causeway: low cover (× ${at.cover?.scale}), ${at.reeds} reed clumps, the hero outlined`);
    await shot('07-reedwater-hero');
    const foe = await page.evaluate(() => { const P = window.deepmark.play; const m = [...P.world.units.values()].filter(u => u.kind === 'monster' && u.alive).sort((a, b) => Math.hypot(a.x - P.hero.x, a.z - P.hero.z) - Math.hypot(b.x - P.hero.x, b.z - P.hero.z))[0]; if (!m) return null; const st = P.walk.standAt(m.x + 3, m.z + 1); P.hero.x = st.x; P.hero.z = st.z; return m.name; });
    await page.waitForTimeout(2500);
    await shot('08-reedwater-foes');
    r.numbers.look = { hero: h, reedwater: at, foe };
  }

  if (want('icons')) {
    for (const cls of ['warrior', 'bard']) {
      await page.goto(`${BASE}?go=town&cls=${cls}&town=7&lvl=12`);
      await playIn('town'); await page.waitForTimeout(1200);
      await page.evaluate(() => window.deepmark.skills()); await page.waitForTimeout(900);
      const ic = await page.evaluate(() => { const nodes = [...document.querySelectorAll('.dm-skillwin .dm-pnode')]; const srcs = nodes.map(n => [...n.querySelectorAll('img')].map(i => i.getAttribute('src')).join('|') + '|' + (n.querySelector('.ik')?.getAttribute('style') || n.innerHTML.match(/--ik-tint:[^;]+/)?.[0] || '')); return { n: nodes.length, distinct: new Set(srcs).size, fallback: nodes.filter(n => n.querySelector('.dm-ico-fallback')).length }; });
      check(r, ic.n === 6 && ic.distinct === 6 && !ic.fallback, `${cls}: ${ic.n} passives, ${ic.distinct} different pictures`);
      await shot(`09-skills-${cls}`);
      await page.evaluate(() => window.deepmark.windows.closeAll());
    }
  }

  if (want('arrow')) {
    // act 2's town: one tap on the gold arrow walks to the marshal AND opens his talk; the task taken, a tap takes the road out
    await page.goto(`${BASE}?go=stonecross&cls=warrior&town=7&lvl=11&open=1`);
    await playIn('town'); await page.waitForTimeout(1500);
    await page.evaluate(() => { const c = window.deepmark.play.char; c.dm.told = { points: true }; });
    await page.waitForTimeout(700);
    await press('.dm-gptr');
    await page.waitForSelector('.dm-talkwin', { timeout: 30000 }).catch(() => {});
    const who = await page.evaluate(() => document.querySelector('.dm-talkwin .uk-win-title, .dm-talkwin h2, .dm-talkwin header')?.innerText || document.querySelector('.dm-talkwin')?.innerText.slice(0, 40) || '');
    check(r, /Marshal Hesketh/i.test(who), `a tap on the arrow walks to the marshal and opens his talk ("${who.replace(/\s+/g, ' ').slice(0, 40)}")`);
    await press('.dm-talkwin [data-talk="all"]'); await page.waitForTimeout(250);
    await press('.dm-talkwin .dm-replies [data-rep="0"]'); await page.waitForTimeout(300);
    await press('.dm-talkwin .dm-replies [data-rep="0"]'); await page.waitForTimeout(1200);
    await press('.dm-gptr');
    await playIn('fields').catch(() => {});
    await page.waitForTimeout(2500);
    let w = await page.evaluate(() => ({ kind: window.deepmark.play.S.kind, name: window.deepmark.play.S.name, to: window.deepmark.hud.guide().step?.to?.name }));
    check(r, w.kind === 'fields' && /Reedwater/.test(w.name), `the task taken, a tap on the arrow walks out by the road: ${w.name}`);
    await shot('10-reedwater-arrive');
    // a tap on the arrow down the causeway: the walk ends at the first blow, the hero turns on who struck
    await press('.dm-gptr');
    const hit = await page.waitForFunction(() => { const P = window.deepmark.play; return P.hero.hp < P.hero.maxHp || P.S.dead; }, null, { timeout: 60000 }).then(() => true).catch(() => false);
    await page.waitForTimeout(400);
    w = await page.evaluate(() => { const P = window.deepmark.play; return { moveTo: P.input.moveTo, follow: !!P.input.followTarget, hp: Math.round(P.hero.hp), max: P.hero.maxHp, dead: !!P.S.dead, x: Math.round(P.hero.x) }; });
    check(r, hit && !w.moveTo && w.follow && !w.dead && w.hp > w.max * 0.6, `struck on the way (${w.x} m along), the walk stops and the hero fights back (health ${w.hp} of ${w.max}; it used to walk on to its death)`);
    await shot('11-walk-stopped');
    const t = await toasts();
    check(r, /under attack/.test(t), `and says so ("${t.slice(0, 80)}")`);
    await page.evaluate(() => { const P = window.deepmark.play; P.hero.safeUntil = 0; P.hero.hp = 0; });
    await page.waitForFunction(() => window.deepmark.play.S.dead, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout((await page.evaluate(() => window.deepmark.T.respawnSeconds?.value ?? window.deepmark.T.respawnSeconds ?? 3)) * 1000 + 1200);
    const fallen = await page.evaluate(() => document.querySelector('[data-f=fallenp]')?.textContent || '');
    check(r, /packs out here will be back/.test(fallen) && !/cellar/.test(fallen), `fallen out on the fens: "${fallen}"`);
  }

  const side = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  check(r, !side, 'no sideways scroll');
  check(r, errors.length === 0, `no errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
  r.errors = errors;
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
