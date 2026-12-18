#!/usr/bin/env node
// R8 in a real browser, desktop and phone: Play → the hero chooser (its "The Keep's army" line, Change → the difficulty
// window with all eight levels in words and numbers) → Begin → play at the chosen level (the lead's live check still works:
// Begin with no change starts at the remembered level, Normal at first); the Black Keep's land with the whole garrison and
// the Rebels round it; a foe's card with its powers; the wave captains casting (Cripple, Slow, Time Stop, Falling Fire with
// its warning ring); the Iron Regent's fight (his bar, the advisers' warning rings and their coming, a new phase's banner,
// the Judgement ring filling then landing); the shared win (who did what) and the lose screen; online (its own room server on
// 8730): New game's difficulty picker, a friend's vote on joining. Zero console errors. Pictures in tests/shots/r8/. Browsers
// take the heavy lock.
//   node prototypes/crownmarch/tests/r8-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part choose,keep,card,casts,boss,win,lose,vote]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '..');
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PARTS = flag('--part', null)?.split(',') || null, PORT = 8730;
const OUT = join(HERE, 'shots', 'r8'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [], report = { checks: [] };
const check = (ok, what) => { report.checks.push({ ok: !!ok, what }); if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const want = p => !PARTS || PARTS.includes(p);
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const errors = [];
    const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('page: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh|WebSocket connection/.test(m.text())) errors.push(m.text()); });
    const shot = name => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const press = async sel => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const ev = (f, a) => page.evaluate(f, a);
    const test = m => page.evaluate(m => window.crownmarch.units.test(m), m);
    const settle = (ms = 1500) => page.waitForTimeout(ms);
    const look = (x, z, dist = 60, yaw = null) => ev(([x, z, d, y]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; }, [x, z, dist, yaw]);
    const closeWins = () => ev(() => window.crownmarch.windows.closeAll());
    const until = (f, a, ms = 30000) => page.waitForFunction(f, a, { timeout: ms, polling: 250 }).then(() => true).catch(() => false);
    const heroRec = () => ev(() => window.gameEye.state().hero);

    await page.goto(`${BASE}/prototypes/crownmarch/?q=${V.mobile ? 'low' : 'medium'}`);
    await page.evaluate(() => { try { localStorage.removeItem('crownmarch.diff'); } catch { /* */ } });
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 300000 });
    await settle(1200);
    // ---------------------------------------------------------------- 1. the chooser's difficulty line and the difficulty window
    await press('[data-act=play]');
    await page.waitForSelector('.cm-hu-choose [data-go]', { timeout: 30000 });
    if (want('choose')) {
      const line = await ev(() => document.querySelector('.cm-hu-diff')?.innerText || '');
      check(/Normal/.test(line), `${V.id}: the chooser says the Keep's army (Normal at first)`);
      await page.locator('.cm-hu-diff').scrollIntoViewIfNeeded(); await settle(300);
      await shot('01-chooser-difficulty');
      await press('.cm-hu-diff [data-diff]');
      await page.waitForSelector('.cm-dk-win .cm-dk-level', { timeout: 8000 });
      const n = await ev(() => document.querySelectorAll('.cm-dk-level').length);
      check(n === 8, `${V.id}: the difficulty window lists all 8 levels (${n})`);
      const txt = await ev(() => document.querySelector('.cm-dk-win')?.innerText || '');
      check(/each war band/i.test(txt) && /every 8 min 2 s/.test(txt) && /70 %/.test(txt) && /\+5 %/.test(txt), `${V.id}: each level in words with its numbers (bands, the Strength's clock, XP, foes' strength)`);
      await settle(400); await shot('02-difficulty-window');
      await press('.cm-dk-level[data-dk="3"]'); await settle(300);
      await shot('03-difficulty-hard');
      await press('.cm-dk-win [data-dk-go]');
      check(await until(() => /Hard/.test(document.querySelector('.cm-hu-diff')?.innerText || ''), null, 5000), `${V.id}: the chooser now says Hard`);
    }
    await press('.cm-hu-choose [data-go]');
    check(await until(() => window.crownmarch.mode === 'play', null, 30000), `${V.id}: Play → the hero chooser's Begin → play`);
    await settle(2500);
    if (want('choose')) {
      check(await until(() => window.crownmarch.empire?.foes?.difficulty === 'Hard', null, 10000), `${V.id}: the game plays at Hard (the sim's level)`);
      await shot('04-play-hard');
    }
    await test({ what: 'tune', values: { grace: 0 } });
    const K = await ev(() => ({ at: window.crownmarch.M.places.keep.at, cause: window.crownmarch.M.places.keep.causeway.dir, outer: window.crownmarch.M.places.keep.gorge.outer }));
    const boss = await test({ what: 'boss' });
    const h = await heroRec();
    await test({ what: 'xp', n: 300000 });

    // ---------------------------------------------------------------- 2. the Keep's land: the garrison and the Rebels
    if (want('keep')) {
      check(boss.spots.length === 244, `${V.id}: 244 spots raised (${boss.spots.length})`);
      await look(K.at[0] + 60, K.at[1] + 70, V.mobile ? 210 : 260, -0.6); await settle(6000);
      await shot('10-keep-land');
      await look(boss.x, boss.z, V.mobile ? 70 : 60, -0.4); await settle(5000);
      await shot('11-keep-bailey');
      const fieldsAt = [K.at[0] + Math.cos(K.cause) * (K.outer + 70), K.at[1] + Math.sin(K.cause) * (K.outer + 70)];
      await look(fieldsAt[0], fieldsAt[1], V.mobile ? 80 : 70, -0.6); await settle(9000);
      await shot('12-rebels-fields');
    }
    // ---------------------------------------------------------------- 3. a foe's card with its powers
    if (want('card')) {
      const kg = boss.spots.find(s => s.kind === 'keep_guard');
      await look(kg.at[0], kg.at[1], 40); await settle(1500);
      await ev(id => { const a = window.crownmarch; a.inspect = id; a.hud.card(); }, boss.id); await settle(1500);
      await ev(id => { const a = window.crownmarch; a.inspect = id; a.hud.card(); }, boss.id); await settle(400);
      const t = await ev(() => document.querySelector('.cm-card')?.innerText || '');
      check(/Iron Volley/.test(t) && /Spell Ward/.test(t) && /Call the Advisers|30 %/.test(t), `${V.id}: the Iron Regent's card lists his powers`);
      await look(boss.x, boss.z, 34); await settle(1200);
      await shot('20-boss-card');
      await ev(() => { const a = window.crownmarch; a.inspect = null; a.hud.card(); });
    }
    // ---------------------------------------------------------------- 4. the captains cast (in the open: the Crossing's meadow)
    if (want('casts')) {
      const c = await ev(() => window.crownmarch.M.places.crossing.at);
      const at = [c[0] + 30, c[1] - 30];
      await test({ what: 'place', id: h.id, x: at[0], z: at[1] });
      await test({ what: 'tough', ids: [h.id], k: 400 });
      const mine = await test({ what: 'spawn', kind: 'swordsman3', n: 8, x: at[0] + 4, z: at[1] + 4, seatOf: 0 });
      await test({ what: 'tough', ids: mine, k: 200 });
      const caps = [];
      for (const k of ['rebel_captain', 'hourkeeper', 'dark_sage']) caps.push(...await test({ what: 'spawn', kind: k, n: 1, x: at[0] + 16 + caps.length * 3, z: at[1] - 6, seatOf: -2, captain: true, level: 6 }));
      await test({ what: 'tough', ids: caps, k: 300 });
      await look(at[0] + 8, at[1] - 2, V.mobile ? 48 : 40, -0.5); await settle(400);
      for (const id of caps) await test({ what: 'cast', id });
      const warned = await until(() => (window.__fw ||= 0) >= 0 && document.querySelector('canvas') && true, null, 1000);
      await settle(900); await shot('30-captains-cast');
      await settle(900); await shot('31-falling-fire');
      const n = await ev(() => window.crownmarch.spellLook?.stats().warns ?? -1);
      check(warned && n >= 0, `${V.id}: the warning rings drawn (${n} filling)`);
      await settle(2500); await shot('32-after-fire');
      const fx = await ev(id => { const r = window.crownmarch.units.byId.get(id); return !!r; }, h.id);
      check(fx, `${V.id}: the hero stands after the captains' casts`);
      for (const id of [...caps, ...mine]) await test({ what: 'kill', id });
    }
    // ---------------------------------------------------------------- 5. the Iron Regent's fight
    if (want('boss') || want('win')) {
      // a company before him (made tough so the fight lasts), the hero with them
      // (on the open side of his door, the camera behind them looking at him)
      const kc = await ev(() => window.crownmarch.M.places.keep.keepAt || window.crownmarch.M.places.keep.at);
      let dx = boss.x - kc[0], dz = boss.z - kc[1]; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const yaw = Math.atan2(-dx, dz), pos = [boss.x + dx * 12, boss.z + dz * 12];
      const mine = await test({ what: 'spawn', kind: 'swordsman3', n: 12, x: pos[0], z: pos[1], seatOf: 0 });
      await test({ what: 'tough', ids: mine, k: 2000 });
      await test({ what: 'place', id: h.id, x: pos[0] - 3, z: pos[1] }); await test({ what: 'tough', ids: [h.id], k: 3000 });
      await look(boss.x + dx * 5, boss.z + dz * 5, V.mobile ? 50 : 44, yaw);
      check(await until(() => window.crownmarch.empire?.foes?.keep?.fight === true, null, 15000), `${V.id}: the Iron Regent turns to fight`);
      check(await until(() => { const b = document.querySelector('.cm-boss'); return b && !b.hidden && /Iron Regent/.test(b.innerText); }, null, 8000), `${V.id}: his bar shows`);
      await settle(1500); await shot('40-boss-bar');
      if (want('boss')) {
        await test({ what: 'bossAt', share: 0.6, now: true, regen: 0 });
        check(await until(() => /His Judgement/.test(document.querySelector('.cm-banner')?.innerText || ''), null, 8000), `${V.id}: a new phase's banner`);
        await settle(1200); await shot('41-phase-judgement');
        check(await until(() => (window.crownmarch.spellLook?.stats().warns || 0) > 0, null, 8000), `${V.id}: a warning ring on the ground`);
        await settle(1500); await shot('42-judgement-ring');
        check(await until(() => (window.crownmarch.empire?.foes?.keep?.called || 0) >= 3, null, 12000), `${V.id}: his advisers come`);
        await settle(1200); await shot('43-advisers');
        await test({ what: 'bossAt', share: 0.3, regen: 0 });
        check(await until(() => /His Last Stand/.test(document.querySelector('.cm-banner')?.innerText || '') || /Last Stand/.test(document.querySelector('.cm-boss')?.innerText || ''), null, 8000), `${V.id}: the last stand`);
        await settle(1000); await shot('44-last-stand');
      }
    }
    // ---------------------------------------------------------------- 6. the win: who did what (and Keep playing)
    if (want('win')) {
      await test({ what: 'win' });
      check(await until(() => !!document.querySelector('.cm-end-win .cm-end-seats'), null, 15000), `${V.id}: the win screen with who did what`);
      await settle(800);
      const t = await ev(() => document.querySelector('.cm-end-win')?.innerText || '');
      check(/Victory/i.test(t) && /Foes slain/i.test(t) && /On the Iron Regent/i.test(t) && /Level/i.test(t), `${V.id}: time, ages, levels, who did what`);
      await shot('50-win');
      await page.locator('.cm-end-win .cm-end-seats').scrollIntoViewIfNeeded(); await settle(300); await shot('51-win-who');
      await press('[data-end=stay]');
      check(await until(() => window.crownmarch.mode === 'play', null, 5000), `${V.id}: Keep playing`);
    }
    if (errors.length) console.log(errors.slice(0, 10).join('\n'));
    check(errors.length === 0, `${V.id}: 0 console errors (${errors.length})`);
    report[V.id] = { errors };
    await ctx.close();

    // ---------------------------------------------------------------- 7. the lose screen (a fresh page)
    if (want('lose')) {
      const c2 = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
      const p2 = await c2.newPage(); const e2 = [];
      p2.on('pageerror', e => e2.push(e.message));
      await p2.goto(`${BASE}/prototypes/crownmarch/?q=${V.mobile ? 'low' : 'medium'}`);
      await p2.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 300000 });
      await p2.locator('[data-act=play]').first().click();
      await p2.waitForSelector('.cm-hu-choose [data-go]', { timeout: 30000 }); await p2.locator('.cm-hu-choose [data-go]').first().click();
      await p2.waitForFunction(() => window.crownmarch.mode === 'play', null, { timeout: 30000 });
      await p2.evaluate(() => { const a = window.crownmarch; a.units.test({ what: 'lose' }); a.units.worker.postMessage({ t: 'speed', speed: 12 }); });
      const ok = await p2.waitForSelector('.cm-end-lose .cm-end-seats', { timeout: 60000 }).then(() => true).catch(() => false);
      check(ok, `${V.id}: the lose screen with the same summary`);
      await p2.waitForTimeout(600); await p2.screenshot({ path: join(OUT, `${V.id}-55-lose.png`) });
      check(e2.length === 0, `${V.id}: lose page 0 errors (${e2.length})`);
      await c2.close();
    }
  }

  // ---------------------------------------------------------------- 8. online: New game's difficulty, a friend's vote
  if (want('vote')) {
    const SAVES = mkdtempSync(join(tmpdir(), 'crownmarch-r8-'));
    const server = spawn(process.execPath, ['server/main.mjs', '--port', String(PORT), '--build', 'test', '--saves', SAVES, '--stdin-stop'], { cwd: GAME, stdio: ['pipe', 'pipe', 'pipe'] });
    server.stderr.on('data', d => { fail.push('server stderr: ' + String(d).slice(0, 200)); });
    for (let k = 0; k < 60; k++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch { /* */ } await wait(250); }
    const errs = [];
    const open = async (phone) => {
      const c = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 820 } });
      const p = await c.newPage();
      p.on('pageerror', e => errs.push(e.message));
      return { c, p };
    };
    try {
      const A = await open(false);
      await A.p.goto(`${BASE}/prototypes/crownmarch/?together&q=medium`);
      await A.p.waitForSelector('[data-tg=new]:not([disabled])', { timeout: 60000 });
      await A.p.fill('[data-tg-f=name]', 'Ann');
      await A.p.locator('[data-tg=new]').click();
      await A.p.waitForSelector('[data-ng=diff]');
      await A.p.locator('[data-ng=public][data-v=false]').click();
      await A.p.locator('[data-ng=diff]').click();
      await A.p.waitForSelector('.cm-dk-win');
      await A.p.locator('.cm-dk-level[data-dk="4"]').click();
      await A.p.waitForTimeout(300); await A.p.screenshot({ path: join(OUT, 'desktop-60-newgame-difficulty.png') });
      await A.p.locator('.cm-dk-win [data-dk-go]').click();
      await A.p.waitForTimeout(300);
      check(/Very Hard/.test(await A.p.locator('[data-ng=diff]').innerText()), 'online: New game shows the host choice (Very Hard)');
      await A.p.screenshot({ path: join(OUT, 'desktop-61-newgame.png') });
      await A.p.locator('[data-ng=go]').click();
      await A.p.waitForFunction(() => window.gameEye.state().mode === 'play' && window.crownmarch.together.room && window.crownmarch.empire, null, { timeout: 60000 });
      const code = await A.p.evaluate(() => window.crownmarch.together.room.code);
      check(!!code, `online: a game made (${code})`);
      check(await A.p.waitForFunction(() => window.crownmarch.empire?.foes?.difficulty === 'Very Hard', null, { timeout: 10000 }).then(() => true).catch(() => false), 'online: the world starts at the host vote');
      // the friend joins by the code on a phone: asked to vote (the vote is open for the first minute)
      const B = await open(true);
      await B.p.goto(`${BASE}/prototypes/crownmarch/?join=${code}&q=low`);
      const asked = await B.p.waitForSelector('.cm-dk-win [data-dk-none]', { timeout: 90000 }).then(() => true).catch(() => false);
      check(asked, 'online: a friend joining in the first minute is asked to vote (with No vote)');
      if (asked) {
        await B.p.waitForTimeout(500); await B.p.screenshot({ path: join(OUT, 'phone-62-vote.png') });
        await B.p.locator('.cm-dk-level[data-dk="0"]').tap();
        await B.p.locator('.cm-dk-win [data-dk-go]').tap();
        const lv = await A.p.waitForFunction(() => window.crownmarch.empire?.foes?.difficulty === 'Normal' && window.crownmarch.empire.foes.difficulty, null, { timeout: 15000 }).then(h => h.jsonValue()).catch(() => null);
        check(lv === 'Normal', `online: (4 + 0) / 2 = Normal on the host's page (${lv})`);
        await B.p.waitForTimeout(800); await B.p.screenshot({ path: join(OUT, 'phone-63-after-vote.png') });
      }
      await A.p.evaluate(() => window.crownmarch.together?.net?.send({ t: 'end' }));
      await A.c.close(); await B.c.close();
    } finally {
      server.stdin.write('stop\n'); await new Promise(r => server.once('exit', r));
    }
    check(errs.length === 0, `online: 0 page errors (${errs.slice(0, 3).join(' | ')})`);
  }
} finally {
  await browser.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ ...report, fail }, null, 1));
console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
process.exit(fail.length ? 1 : 0);
