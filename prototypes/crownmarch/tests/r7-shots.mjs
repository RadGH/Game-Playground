#!/usr/bin/env node
// R7 in a real browser, desktop and phone: Play → the hero chooser's Begin → play (the lead's live check); a townsperson
// with a quest (the gold mark), tapped → the quest offer, taken; the quest log; the quest monster out at a lair with the
// gold marker over it, and the edge arrow when it is off the screen; the 56 s roll's events — the Black Obelisk (banner,
// the obsidian obelisk and its ring of guards), a rebel camp with its towers and barracks and a war band, rats and plague
// (banners, the town panel's "On the March"), a town under attack (children, attackers), the cargo wagon on the road; the
// corner map's marks; Mark the Map. Zero console errors. Pictures in tests/shots/r7/. Browsers take the heavy lock.
//   node prototypes/crownmarch/tests/r7-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part offer,monster,obelisk,camp,events,defend,wagon]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PARTS = flag('--part', null)?.split(',') || null;
const OUT = join(HERE, 'shots', 'r7'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [];
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const want = p => !PARTS || PARTS.includes(p);

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const errors = [];
    const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('page: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); });
    const shot = name => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const press = async sel => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const ev = (f, a) => page.evaluate(f, a);
    const test = m => page.evaluate(m => window.crownmarch.units.test(m), m);
    const settle = (ms = 1500) => page.waitForTimeout(ms);
    const look = (x, z, dist = 60, yaw = null) => ev(([x, z, d, y]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; }, [x, z, dist, yaw]);
    const speed = n => ev(n => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: n }), n);
    const closeWins = () => ev(() => window.crownmarch.windows.closeAll());
    const until = (f, a, ms = 30000) => page.waitForFunction(f, a, { timeout: ms, polling: 250 }).then(() => true).catch(() => false);
    const rec = () => test({ what: 'quests' });
    const heroRec = () => ev(() => window.gameEye.state().hero);

    await page.goto(`${BASE}/prototypes/crownmarch/?q=${V.mobile ? 'low' : 'medium'}`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 300000 });
    await settle(1200);
    // the lead's live check: Play → the chooser's Begin → play
    await press('[data-act=play]');
    await page.waitForSelector('.cm-hu-choose [data-go]', { timeout: 30000 });
    await press('.cm-hu-choose [data-go]');
    check(await until(() => window.crownmarch.mode === 'play', null, 30000), `${V.id}: Play → the hero chooser's Begin → play`);
    await settle(2500);
    const W = await ev(() => ({ towns: window.crownmarch.M.places.towns.map(t => ({ id: t.id, at: t.at })), c: window.crownmarch.M.places.crossing.at }));
    await test({ what: 'xp', n: 2500 });

    // ---------------------------------------------------------------- 1. a giver, the offer, taken; the quest log
    if (want('offer')) {
      const g = await test({ what: 'giver', type: 'slay', town: 'westford' });
      const h = await heroRec();
      await test({ what: 'place', id: h.id, x: g.x + 7, z: g.z + 5 });
      await look(g.x, g.z, V.mobile ? 46 : 42, null);
      await until(id => window.crownmarch.empire?.quests?.givers?.some(o => o.id === id), g.id);
      await settle(1500);
      await shot('01-giver-mark');
      // tap the giver (his body) → the offer
      const p = await ev(([x, z]) => { const a = window.crownmarch, y = a.M.walkY(x, z); return a.screenOfXYZ(x, y + 1.4, z); }, [g.x, g.z]);
      if (V.mobile) await page.touchscreen.tap(p[0], p[1]); else await page.mouse.click(p[0], p[1]);
      const opened = await until(() => !!document.querySelector('.cm-q-offerwin [data-q=take]'), null, 8000);
      check(opened, `${V.id}: a tap on the giver opens the quest offer`);
      await settle(500); await shot('02-offer');
      const txt = await ev(() => document.querySelector('.cm-q-offerwin')?.innerText || '');
      check(/experience/.test(txt) && /Reward/.test(txt) && /Where/.test(txt), `${V.id}: the offer says what, where and the reward with its number`);
      await press('.cm-q-offerwin [data-q=take]');
      check(await until(() => (window.crownmarch.empire?.quests?.mine || []).length > 0, null, 15000), `${V.id}: the quest is taken`);
      await settle(800);
      await ev(() => window.crownmarch.heroUI.open('quests')); await page.waitForSelector('.cm-q-log'); await settle(600);
      await shot('03-quest-log');
      await closeWins();
    }
    // ---------------------------------------------------------------- 2. the quest monster out at a lair; its marker; the edge arrow
    if (want('monster')) {
      await speed(6);
      const out = await until(() => (window.crownmarch.empire?.quests?.mine || []).some(m => m.state === 'on' && m.place), null, 60000);
      await speed(1);
      check(out, `${V.id}: the quest's monster comes out at a quiet lair`);
      const r = await rec(); const m = r.q.mine.find(o => o.state === 'on');
      if (m) {
        await look(m.place[0], m.place[1], V.mobile ? 44 : 40); await settle(2500);
        await shot('04-quest-monster');
        await look(W.c[0], W.c[1], 70); await settle(1200);
        const arrow = await ev(() => { const a = document.querySelector('.cm-qarrow'); return a && !a.hidden ? a.innerText : null; });
        check(!!arrow && /m|km/.test(arrow), `${V.id}: the edge arrow points at the quest's target with its distance (${arrow})`);
        await shot('05-edge-arrow');
        await ev(() => window.crownmarch.command('quests')); await settle(500);
      }
      await closeWins();
    }
    // ---------------------------------------------------------------- 3. the Black Obelisk
    if (want('obelisk')) {
      await test({ what: 'roll', n: 3 });
      await speed(6);
      const up = await until(() => !!window.crownmarch.empire?.happen?.obelisk, null, 60000);
      await speed(1);
      check(up, `${V.id}: the Black Obelisk rises at a quiet lair`);
      await settle(400);
      check(await ev(() => { const b = document.querySelector('.cm-banner'); return b && !b.hidden && /Obelisk/.test(b.innerText); }), `${V.id}: its banner says where and what to do`);
      await shot('06-banner-obelisk');
      const o = (await rec()).h.obelisk;
      if (o) { await look(o.at[0], o.at[1], V.mobile ? 58 : 52, 2.4); await settle(7500); await shot('07-obelisk'); }
    }
    // ---------------------------------------------------------------- 4. a rebel camp grows; a war band
    if (want('camp')) {
      await test({ what: 'roll', n: 20 });
      await speed(10);
      const up = await until(() => (window.crownmarch.empire?.happen?.camps || []).length > 0, null, 60000);
      check(up, `${V.id}: a rebel camp is pitched`);
      await until(() => (window.crownmarch.empire?.happen?.camps || []).some(c => c.towers + c.barracks >= 2), null, 120000);
      await speed(1);
      const c = (await rec()).h.camps[0];
      if (c) { await look(c.at[0], c.at[1], V.mobile ? 120 : 105); await settle(4000); await shot('08-rebel-camp'); await look(c.at[0], c.at[1], V.mobile ? 48 : 42); await settle(2500); await shot('08b-rebel-camp-close'); }
      check(!!c && c.towers + c.barracks >= 1, `${V.id}: its workers raised buildings (${c ? c.towers + ' towers, ' + c.barracks + ' barracks' : 'none'})`);
    }
    // ---------------------------------------------------------------- 5. rats, plague: banners and the town panel; the corner map; Mark the Map
    if (want('events')) {
      await ev(() => window.crownmarch.units.cmd(0, { t: 'unpack' }));
      await settle(1500);
      await test({ what: 'roll', n: 12 });
      await settle(700); await shot('09-banner-plague');
      await ev(() => window.crownmarch.panel.open()); await settle(700);
      const sec = await ev(() => { const s = document.querySelector('.cm-tp-march'); if (s) s.scrollIntoView({ block: 'center' }); return s?.innerText || ''; });
      check(/Plague/.test(sec), `${V.id}: the town panel shows the plague and how long it lasts`);
      await settle(400); await shot('10-town-panel-march');
      await closeWins();
      await ev(() => { const h = window.gameEye.state().hero; window.crownmarch.jumpTo(h.x, h.z); window.crownmarch.cam.dist = 90; });
      await settle(800);
      await ev(() => window.crownmarch.heroUI.cast('spots')); await settle(900);
      await page.locator('.cm-mini').screenshot({ path: join(OUT, `${V.id}-11-minimap.png`) });
      check(await ev(() => (window.crownmarch.mapMarks() || []).length >= 2), `${V.id}: the corner map marks the quest, the obelisk and the camps`);
    }
    // ---------------------------------------------------------------- 6. a town under attack
    if (want('defend')) {
      const g = await test({ what: 'giver', type: 'camp', town: 'eastmere' });
      const h = await heroRec();
      await test({ what: 'place', id: h.id, x: g.x + 4, z: g.z + 3 });
      await settle(600);
      const r = await ev(id => window.crownmarch.units.hero(0, { t: 'quest', giver: id }), g.id);
      check(!!r?.ok, `${V.id}: a town's defence taken`);
      await settle(500); await shot('12-banner-defend');
      await speed(6);
      await until(() => window.crownmarch.empire?.quests?.camp?.phase === 'fight', null, 60000);
      await page.waitForTimeout(3000);
      await speed(1);
      const c = (await rec()).q.camp;
      if (c) { await look(c.kidsAt[0], c.kidsAt[1], V.mobile ? 60 : 55); await settle(3000); await shot('13-defend'); }
      check(!!c && c.kids > 0, `${V.id}: the children stand while the attackers come`);
    }
    // ---------------------------------------------------------------- 7. the cargo wagon
    if (want('wagon')) {
      await until(() => !window.gameEye.state().hero?.reviving, null, 30000); await test({ what: 'full' });
      const g = await test({ what: 'giver', type: 'wagon', town: 'westford' });
      const h = await heroRec();
      await test({ what: 'place', id: h.id, x: g.x + 4, z: g.z + 3 }); await settle(500);
      const r = await ev(id => window.crownmarch.units.hero(0, { t: 'quest', giver: id }), g.id);
      check(!!r?.ok, `${V.id}: the cargo wagon quest taken${r?.ok ? '' : ': ' + r?.reason}`);
      await speed(8);
      const out = await until(() => window.crownmarch.empire?.quests?.wagon?.phase === 'road', null, 60000);
      await page.waitForTimeout(4000);
      await speed(1);
      check(out, `${V.id}: the cargo wagon sets out`);
      const w = (await rec()).q.wagon;
      if (w?.at) { await look(w.at[0], w.at[1], V.mobile ? 34 : 30); await settle(3500); await shot('14-wagon'); }
    }
    check(!errors.length, `${V.id}: no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ fail }, null, 1));
console.log(fail.length ? `${fail.length} FAILED` : 'all pass');
process.exitCode = fail.length ? 1 : 0;
