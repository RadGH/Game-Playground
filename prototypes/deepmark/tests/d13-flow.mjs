// Deepmark round D13 in a browser — the endgame after act 3: the town's notice board with the hero's depth record (shut
// before the deep opens, then the deepest depth, the crowned guardians beaten and still to beat), the same record on the
// character sheet, Ione's window on a crowned depth (who guards it, its hoard) and on the depth after (where the next one
// is), then crowned depth 25 itself: dug as the dust tombs, the bar that names its guardian, Varnoth Unburied rising in
// his new colours and size, the boss bar, his three phases, his fall, the hoard (a legendary the first time), the record,
// Go deeper. Fails on any console error. Pictures in shots/d13/, numbers in shots/d13/flow-<dev>.json.
//   node prototypes/deepmark/tests/d13-flow.mjs [--desktop|--phone] [--only board|window|crowned]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const want = part => !only || only === part;
const OUT = fileURLToPath(new URL('../shots/d13/', import.meta.url)); mkdirSync(OUT, { recursive: true });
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
  const playIn = kind => page.waitForFunction(k => window.gameEye?.state().mode === 'play' && window.deepmark.play?.S.kind === k && window.deepmark.play?.started(), kind, { timeout: 300000 });
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const useSpot = id => page.evaluate(id => { const P = window.deepmark.play; const sp = P.place.spots.find(s => s.id === id); const s = P.walk.standAt(sp.x, sp.z); P.hero.x = s.x; P.hero.z = s.z; P.input.pickup = true; }, id);
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('.uk-toast, .uk-toasts > *')].map(t => t.textContent).join(' | '));
  const frames = ms => page.evaluate(ms => new Promise(done => { let last = performance.now(), worst = 0; const t0 = last; const f = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (n - t0 > ms) done(Math.round(worst)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
  const closeWins = () => page.evaluate(() => window.deepmark.windows.closeAll());
  const deep = () => page.evaluate(() => window.gameEye.state().play.deep);
  // a window as laid out: its words, inside the screen, nothing wider than it (no sideways scroll)
  const winLook = sel => page.evaluate(sel => { const w = document.querySelector(sel); if (!w) return null; const b = w.getBoundingClientRect(), body = w.querySelector('.uk-win-body, [class*=body]') || w; return { text: w.innerText.replace(/\s+/g, ' '), inside: b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5, wide: [...w.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'hidden' && getComputedStyle(e).overflowX !== 'visible' && e.clientWidth > 0 && e.scrollWidth - e.clientWidth > 4), page: document.documentElement.scrollWidth > innerWidth + 1, h: Math.round(body.scrollHeight) }; }, sel);
  const bossLook = () => page.evaluate(() => { const P = window.deepmark.play, A = window.deepmark.rk.actors, a = A.get(P.S.boss), h = A.get(P.hero.id); let n = 0; a?.body?.group?.traverse(o => { for (const m of [].concat(o.material || [])) if (m?.userData?.dmRecol) n++; }); return { n, scale: a?.baseScale || 1, tall: Math.round((a?.height || 0) * (a?.baseScale || 1) * 100) / 100, hero: Math.round((h?.height || 1.8) * 100) / 100 }; });
  const barLook = () => page.evaluate(() => { const bb = document.querySelector('.dm-bossbar'), nm = bb.querySelector('[data-f=bbname]'), hp = bb.querySelector('[data-f=bbhp]'), bar = bb.querySelector('.dm-bar'); const B = bb.getBoundingClientRect(), N = nm.getBoundingClientRect(), H = hp.getBoundingClientRect(), R = bar.getBoundingClientRect(); const ts = [...document.querySelectorAll('.uk-toasts > *')].map(t => t.getBoundingClientRect()).filter(t => t.height); return { name: nm.textContent, oneLine: N.height < parseFloat(getComputedStyle(nm).fontSize) * 1.7, hpIn: H.top >= R.top - 1 && H.bottom <= R.bottom + 1, toasts: ts.length, over: ts.filter(t => t.top < B.bottom && t.bottom > B.top && t.left < B.right && t.right > B.left).length, inside: B.left >= 0 && B.right <= innerWidth + 0.5 }; });

  if (want('board')) {
    // Millbridge before the deep is open: the board is there and says what opens it
    await page.goto(`${BASE}?go=town&cls=bard&town=7&lvl=9`);
    await playIn('town'); await safe();
    const sp = await page.evaluate(() => { const s = window.deepmark.play.place.spots.find(s => s.id === 'board'); return s && { name: s.name, x: s.x, z: s.z }; });
    check(r, sp?.name === 'Notice board', `Millbridge: a notice board to walk up to (${sp?.name})`);
    await useSpot('board'); await page.waitForSelector('.dm-recwin', { timeout: 8000 }).catch(() => {});
    let w = await winLook('.dm-recwin');
    check(r, /Lord Hadric/.test(w?.text || '') && w.inside && !w.page, `shut before the deep opens: "${(w?.text || '').slice(0, 110)}"`);
    await shot('01-board-shut'); await closeWins();
    // after the act, 27 depths down, two crowned guardians' worth of record (one beaten, one waiting)
    await page.goto(`${BASE}?go=town&cls=warrior&town=7&lvl=30&open=1&best=27`);
    await playIn('town'); await safe();
    await page.evaluate(() => { const c = window.deepmark.play.char, R = c.dm.deep; R.swift = 9; R.times = { 23: 512, 24: 498, 25: 431, 26: 540, 27: 566 }; R.crowns = { crown_dust: { n: 2, depth: 25, time: 431 } }; });
    await page.evaluate(() => { const P = window.deepmark.play, s = P.place.spots.find(s => s.id === 'board'); const q = P.walk.standAt(s.x + 0.4, s.z - 2.2); P.hero.x = q.x; P.hero.z = q.z; });
    await page.waitForTimeout(1200); await shot('02-board-in-town');
    await useSpot('board'); await page.waitForSelector('.dm-recwin', { timeout: 8000 }).catch(() => {});
    w = await winLook('.dm-recwin');
    check(r, /27/.test(w?.text || '') && /Deepest depth/.test(w.text) && /Varnoth Unburied/.test(w.text) && /Beaten 2 times/.test(w.text) && /best time 7:11/.test(w.text), `the record: deepest 27, Varnoth Unburied beaten twice (best 7:11)`);
    check(r, /Hrimmar the Thawed/.test(w.text) && /Guards depth 30/.test(w.text) && /Ordrun the Hollow Star/.test(w.text) && /next crowned depth is 30/i.test(w.text), 'the four still to beat, and where the next one waits');
    check(r, w.inside && !w.wide && !w.page, 'the window fits the screen, nothing scrolls sideways');
    const rows = await page.evaluate(() => [...document.querySelectorAll('.dm-rec-crown')].map(e => e.className.replace(/.*dm-rec-(done|open|far).*/, '$1')));
    check(r, rows.join() === 'done,far,far,far,far', `five crowned guardians listed (${rows.join(' ')})`);
    await shot('03-board-record');
    if (dev === 'phone') { await page.evaluate(() => { const b = document.querySelector('.dm-recwin .uk-win-body, .dm-recwin [class*=body]'); if (b) b.scrollTop = b.scrollHeight; }); await page.waitForTimeout(300); await shot('03b-board-record-lower'); }
    await closeWins();
    // the same record on the character sheet
    await page.evaluate(() => window.deepmark.sheet()); await page.waitForSelector('.dm-sheetwin [data-shdeep]', { timeout: 8000 }).catch(() => {});
    const sh = await page.evaluate(() => document.querySelector('[data-shdeep]')?.innerText.replace(/\s+/g, ' ') || '');
    check(r, /Deepest depth 27/.test(sh) && /Crowned guardians 1 of 5/.test(sh) && /Swift depths 9/.test(sh), `the character sheet: ${sh}`);
    await page.evaluate(() => document.querySelector('[data-shdeep]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
    const sw = await winLook('.dm-sheetwin'); check(r, sw.inside && !sw.page, 'the sheet still fits');
    await shot('04-sheet-record'); await closeWins();
    // Highmere has the board too
    await page.goto(`${BASE}?go=highmere&cls=warrior&town=7&lvl=30&open=1&best=3`);
    await playIn('town'); await safe();
    await useSpot('board'); await page.waitForSelector('.dm-recwin', { timeout: 8000 }).catch(() => {});
    w = await winLook('.dm-recwin');
    check(r, /Deepest depth/.test(w?.text || '') && /Waiting for you|Guards depth 25/.test(w.text), 'Highmere\'s board reads the same record');
    await closeWins();
  }

  if (want('window')) {
    await page.goto(`${BASE}?go=town&cls=warrior&town=7&lvl=30&open=1&best=27`);
    await playIn('town'); await safe();
    await page.evaluate(() => { const R = window.deepmark.play.char.dm.deep; R.last = 25; window.deepmark.deep(); });
    await page.waitForSelector('.dm-deepwin', { timeout: 8000 });
    let w = await winLook('.dm-deepwin');
    check(r, /Crowned depth 25/.test(w.text) && /Varnoth Unburied/.test(w.text) && /always legendary/.test(w.text) && /3 item levels higher \(item level 37\)/.test(w.text), 'Ione\'s window on depth 25: crowned, who guards it, its hoard');
    check(r, w.inside && !w.wide && !w.page, 'it fits');
    await shot('05-deep-window-crowned');
    await page.click('.dm-deepwin [data-dp-step="1"]'); await page.waitForTimeout(250);
    w = await winLook('.dm-deepwin');
    check(r, /Next crowned depth: 30/.test(w.text) && /Hrimmar the Thawed/.test(w.text) && /Beat depth 29 to open it/.test(w.text), 'depth 26: the next crowned depth and what opens it');
    await shot('06-deep-window-next'); await closeWins();
  }

  if (want('crowned')) {
    await page.goto(`${BASE}?go=deep&cls=warrior&depth=25&lvl=30&seed=3`);
    await playIn('dungeon'); await safe();
    await page.evaluate(() => { const c = window.deepmark.play.char; c.dm.deep = { best: 24, runs: 24, times: {} }; });
    const d0 = await page.evaluate(() => ({ tpl: window.deepmark.play.place.template, bar: document.querySelector('.dm-deepbar').innerText.replace(/\s+/g, ' '), fits: (() => { const t = document.querySelector('[data-f=dbtext]'), b = t.parentElement.getBoundingClientRect(), q = t.getBoundingClientRect(); return t.scrollWidth <= t.clientWidth + 1 && q.left >= b.left - 1 && q.right <= b.right + 1; })() }));
    check(r, d0.tpl === 'dusttombs', `crowned depth 25 is dug as the dust tombs (${d0.tpl})`);
    check(r, /Crowned depth 25/.test(d0.bar) && /wake Varnoth Unburied/.test(d0.bar), `the bar names its guardian: ${d0.bar}`);
    check(r, d0.fits, 'the bar\'s words fit the bar');
    r.numbers.depth25 = { worstFrameMs: await frames(2500) };
    await page.waitForTimeout(500); await shot('07-crowned-depth');
    for (let i = 0; i < 260; i++) {
      const s = await deep(); if (s.phase !== 'hunt') break;
      await page.evaluate(() => { const P = window.deepmark.play; const m = [...P.world.units.values()].find(u => u.kind === 'monster' && u.alive && u.hp > 0); if (m) m.hp = 0; P.hero.safeUntil = 1e9; P.hero.hp = P.hero.maxHp; });
      await page.waitForTimeout(90);
    }
    await page.waitForTimeout(900);
    const rise = await toasts();
    const g = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return b && { name: b.name, def: b.defId, level: b.level, crown: b.dmCrown }; });
    check(r, (await deep()).phase === 'guardian' && g?.def === 'crown_dust' && g.name === 'Varnoth Unburied', `the bar is full: ${g?.name} (level ${g?.level}) rises`);
    check(r, /crowned depth wakes/i.test(rise), `the game says so ("${rise.slice(0, 80)}")`);
    // clear the floor round him, bring him to the hero and look
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; b.aggroRange = 30; P.hero.safeUntil = 0; P.input.followTarget = b.id; });
    await page.waitForFunction(() => !document.querySelector('.dm-bossbar').hidden, null, { timeout: 20000 }).catch(() => {});
    await page.waitForFunction(() => !!window.deepmark.rk.actors.get(window.deepmark.play.S.boss)?.body, null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => { const P = window.deepmark.play; P.hero.safeUntil = 1e9; P.hero.hp = P.hero.maxHp; });
    await page.waitForTimeout(1500);
    const look = await bossLook(), kb0 = await barLook();
    check(r, look.n > 0 && look.scale >= 1.2 && look.tall > look.hero * 1.2, `in his new colours (${look.n} recoloured materials), drawn ${look.scale} times his body: ${look.tall} m against the hero's ${look.hero} m`);
    check(r, kb0.name === 'Varnoth Unburied' && kb0.oneLine && kb0.hpIn && kb0.inside, 'his boss bar: the name on one line, the health number in the bar');
    await shot('08-varnoth-unburied');
    await page.waitForFunction(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); P.hero.hp = P.hero.maxHp; return !!b?.windup?.tg; }, null, { timeout: 20000 }).catch(() => {});
    const tell = await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); return b?.windup?.sp ? { name: b.windup.sp.name, shape: b.windup.tg.shape } : null; });
    await page.waitForTimeout(400);
    check(r, !!tell, `a marked blow: ${tell?.name} (${tell?.shape})`);
    await shot('09-marked-blow');
    for (const [k, share, n] of [['10-phase-2', 0.55, 2], ['11-phase-3', 0.25, 3]]) {
      await page.evaluate(s => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = Math.round(b.maxHp * s); P.hero.hp = P.hero.maxHp; }, share);
      await page.waitForTimeout(2600);
      const p = await page.evaluate(() => ({ bar: document.querySelector('.dm-bossbar span')?.textContent || '', adds: [...window.deepmark.play.world.units.values()].filter(u => u.kind === 'monster' && u.alive && u.hp > 0).length - 1 }));
      const kb = await barLook();
      check(r, new RegExp('phase ' + n).test(p.bar) && p.adds >= 1, `down to ${Math.round(share * 100)} %: ${p.bar}; ${p.adds} called in`);
      check(r, kb.oneLine && kb.hpIn && kb.over === 0 && kb.inside, `phase ${n}: the bar holds, his shout under it (${kb.toasts} shown, ${kb.over} over the bar)`);
      await shot(k);
      await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); for (const u of P.world.units.values()) if (u.kind === 'monster' && u !== b) u.hp = 0; P.hero.hp = P.hero.maxHp; });
    }
    await page.evaluate(() => { const P = window.deepmark.play, b = P.world.units.get(P.S.boss); b.hp = 1; P.hero.safeUntil = 0; P.input.followTarget = b.id; });
    await page.waitForFunction(() => window.deepmark.play.S.cleared, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(700);
    const said = await toasts();
    await page.waitForTimeout(900);
    const end = await page.evaluate(() => { const P = window.deepmark.play; return { cleared: P.S.cleared, drops: window.gameEye.state().play.drops, rec: P.char.dm.deep, deeper: !document.querySelector('.dm-deeper').hidden, deepert: document.querySelector('[data-f=deepert]').textContent, st: window.gameEye.state().play.deep }; });
    check(r, end.cleared && end.st.phase === 'done' && end.drops >= 5, `beaten: ${end.drops} drops on the floor (an ordinary depth leaves 3 or 4)`);
    check(r, /Varnoth Unburied is beaten for the first time/.test(said) && /legendary|dropped/.test(said) , `the game says so ("${said.slice(0, 160)}")`);
    check(r, end.rec.best === 25 && end.rec.crowns?.crown_dust?.n === 1 && end.rec.crowns.crown_dust.depth === 25, `the record: best 25, Varnoth Unburied beaten once (${JSON.stringify(end.rec.crowns)})`);
    check(r, end.deeper && /26/.test(end.deepert), 'Go deeper: depth 26');
    await shot('12-beaten-hoard');
  }

  r.errors = errors;
  check(r, errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 1));
  await browser.close();
}
process.exit(bad ? 1 : 0);
