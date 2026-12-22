#!/usr/bin/env node
// R10 in a real browser, desktop and phone: long sessions. Solo — a town played by the bot at 12× for a few minutes, then
// Repair (a hurt barracks: its card's repair line, workers sent to it mending it), the world's story (☰ This world's story,
// its filter chips), the win screen with the story. Together (the dev room server, run at 4× so "a minute away" is 15 s:
// node server/main.mjs --speed 4) — New game with the pace (Long world, its numbers), the host's tools with the pace, a
// second player who leaves and comes back to the "While you were away" card, Your games with each world's day.
// Zero console errors, no sideways scroll. Pictures in tests/shots/r10/. Browsers take the heavy lock (browser-guard).
//   node prototypes/crownmarch/tests/r10-shots.mjs [--base http://localhost:8401] [--only desktop|phone] [--part playas,repair,story,win,together]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), ONLY = flag('--only', null), PARTS = flag('--part', null)?.split(',') || null;
const OUT = join(HERE, 'shots', 'r10'); mkdirSync(OUT, { recursive: true });
const VIEWS = [{ id: 'desktop', w: 1366, h: 820, mobile: false }, { id: 'phone', w: 390, h: 844, mobile: true }].filter(v => !ONLY || v.id === ONLY);
const fail = [], report = {};
const check = (ok, what) => { if (!ok) fail.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const want = p => !PARTS || PARTS.includes(p);

const browser = await chromium.launch();
try {
  for (const V of VIEWS) {
    const errors = [];
    const R = report[V.id] = {};
    const context = () => browser.newContext({ viewport: { width: V.w, height: V.h }, isMobile: V.mobile, hasTouch: V.mobile, deviceScaleFactor: V.mobile ? 2 : 1 });
    const watch = page => { page.on('pageerror', e => errors.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); }); };
    const open = async (q = '', mode = 'play') => {
      const ctx = await context(); const page = await ctx.newPage(); watch(page);
      await page.goto(`${BASE}/prototypes/crownmarch/${q}`);
      await page.waitForFunction(m => window.gameEye?.state().mode === m, mode, { timeout: 300000 });
      await page.waitForTimeout(1500);
      return { ctx, page };
    };
    const shot = (page, name) => page.screenshot({ path: join(OUT, `${V.id}-${name}.png`) });
    const press = async (page, sel) => { const l = page.locator(sel).first(); if (V.mobile) await l.tap(); else await l.click(); };
    const ev = (page, f, a) => page.evaluate(f, a);
    const test = (page, m) => page.evaluate(m => window.crownmarch.units.test(m), m);
    const look = (page, x, z, dist = 60, yaw = null) => ev(page, ([x, z, d, y]) => { const a = window.crownmarch; a.jumpTo(x, z); a.cam.dist = d; if (y != null) a.cam.yaw = y; }, [x, z, dist, yaw]);
    const noScroll = async (page, what) => { const w = await ev(page, () => document.documentElement.scrollWidth - window.innerWidth); check(w <= 1, `${V.id}: no sideways scroll (${what}: ${w})`); };
    const esc = async page => { for (let i = 0; i < 4 && await ev(page, () => !!document.querySelector('.uk-shade')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };

    // ---------------------------------------------------------------- solo "Play as" (the owner, 12-18: "How do I play as an empire?")
    // Play → Play as (Empire and hero / Empire / Hero + the Keep's army) → [data-go]; Empire starts at once (no hero, the
    // wagon chosen); Hero goes on to the hero chooser → [data-go] Begin (no wagon, the hero in a trader town)
    if (want('playas')) {
      for (const role of ['empire', 'hero']) {
        const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}`, 'title');
        await press(page, '[data-act=play]');
        await page.waitForSelector('.cm-playas .cm-pa-role', { timeout: 20000 }); await page.waitForTimeout(400);
        if (role === 'empire') await shot(page, '00-play-as');
        await press(page, `.cm-playas [data-role=${role}]`); await page.waitForTimeout(300);
        const go = await ev(page, () => document.querySelector('.cm-playas [data-go]')?.textContent.trim());
        check(role === 'empire' ? /Begin/.test(go) : /hero/i.test(go), `${V.id}: Play as ${role}: the button says "${go}"`);
        if (role === 'empire') await shot(page, '00-play-as-empire');
        await noScroll(page, 'play as');
        await press(page, '.cm-playas [data-go]');
        if (role === 'hero') {
          await page.waitForSelector('.cm-hu-choose [data-go]', { timeout: 20000 }); await page.waitForTimeout(400);
          await shot(page, '00-hero-chooser');
          await press(page, '.cm-hu-choose [data-go]');
        }
        await page.waitForFunction(() => window.gameEye.state().mode === 'play', null, { timeout: 120000 });
        await page.waitForTimeout(role === 'hero' ? 4000 : 3000);
        const st = await ev(page, () => { const a = window.crownmarch; return { hero: a.heroId != null && !!a.units.byId.get(a.heroId), wagon: a.units.list.some(r => r && r.draw === 'wagon' && r.seat === 0 && !r.gone && !r.dead), heroOnly: !!a.empire?.heroOnly, chosen: a.units.selected?.size || 0 }; });
        R['playas-' + role] = st;
        if (role === 'empire') check(!st.hero && st.wagon && !st.heroOnly, `${V.id}: an empire alone: the wagon, no hero (${JSON.stringify(st)})`);
        else check(st.hero && !st.wagon && st.heroOnly, `${V.id}: a hero alone: the hero, no wagon, no town (${JSON.stringify(st)})`);
        await shot(page, `00-start-${role}`);
        await noScroll(page, 'start ' + role);
        await ctx.close();
      }
    }

    // ---------------------------------------------------------------- solo: a town grown by the bot, Repair, the story, the win
    if (want('repair') || want('story') || want('win')) {
      const { ctx, page } = await open(`?q=${V.mobile ? 'low' : 'medium'}&play=1&bot=1&speed=12`);
      await test(page, { what: 'tune', values: { grace: 1e6 } });
      // let the bot build for a while (ages, buildings)
      await page.waitForFunction(() => { const a = window.crownmarch; return [...a.town.buildings.values()].filter(b => b.seat === 0 && b.kind === 'barracks' && !b.site).length >= 1 && (a.empire?.age || 1) >= 3; }, null, { timeout: 240000, polling: 2000 }).catch(() => {});
      await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
      R.age = await ev(page, () => window.crownmarch.empire?.age);
      if (want('repair')) {
        const b = await ev(page, () => { const a = window.crownmarch; const b = [...a.town.buildings.values()].find(q => q.seat === 0 && q.kind === 'barracks' && !q.site); return b ? { id: b.id, x: b.x, z: b.z } : null; });
        check(!!b, `${V.id}: a barracks stands`);
        if (b) {
          await test(page, { what: 'hurtB', id: b.id, share: 0.35 });
          await look(page, b.x, b.z, V.mobile ? 34 : 30, 0.5);
          await page.waitForTimeout(1600);
          await ev(page, id => { const a = window.crownmarch; a.select(new Set()); a.chooseBuilding(a.town.buildings.get(id)); }, b.id);
          await page.waitForTimeout(700);
          const line = await ev(page, () => [...document.querySelectorAll('#hud .cm-card-line')].map(n => n.textContent).find(t => /repair/i.test(t)) || '');
          check(/Hurt: choose workers/.test(line), `${V.id}: the barracks card says how to repair it (${line})`);
          await shot(page, '01-repair-card');
          // workers chosen and sent to it (the same as a tap on it with them chosen)
          const ws = await ev(page, () => [...window.crownmarch.units.list.filter(r => r && !r.dead && r.seat === 0 && r.kind === 'worker')].slice(0, 3).map(r => r.id));
          const res = await ev(page, ([id, ws]) => window.crownmarch.units.cmd(0, { t: 'mend', id, ids: ws }), [b.id, ws]);
          check(!!res?.ok, `${V.id}: three workers sent to repair it (${res?.reason || ''})`);
          await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 4 }));
          await page.waitForTimeout(6000);
          await ev(page, () => window.crownmarch.units.worker.postMessage({ t: 'speed', speed: 1 }));
          await ev(page, id => { const a = window.crownmarch; a.chooseBuilding(a.town.buildings.get(id)); }, b.id);
          await page.waitForTimeout(900);
          const life = await ev(page, id => { const b = window.crownmarch.town.buildings.get(id); return b.life / b.maxLife; }, b.id);
          R.repairedTo = Math.round(life * 100);
          check(life > 0.4, `${V.id}: it mends (${Math.round(life * 100)} %)`);
          await shot(page, '02-repairing');
          await noScroll(page, 'repair');
        }
      }
      if (want('story')) {
        await esc(page);
        await ev(page, () => { window.crownmarch.select(new Set()); window.crownmarch.chooseBuilding(null); window.crownmarch.menu(); });
        await press(page, '[data-m=story]');
        await page.waitForSelector('.cm-tl-list .cm-tl-row', { timeout: 15000 });
        await page.waitForTimeout(500);
        const rows = await ev(page, () => [...document.querySelectorAll('.cm-tl-row span')].map(n => n.textContent));
        R.storyRows = rows.length;
        check(rows.some(t => /reached the/.test(t)), `${V.id}: the story has the ages reached (${rows.length} rows)`);
        await shot(page, '03-story');
        await press(page, '[data-tl=town]'); await page.waitForTimeout(400);
        await shot(page, '04-story-towns');
        await noScroll(page, 'story');
        await esc(page);
      }
      if (want('win')) {
        await test(page, { what: 'win' });
        await page.waitForSelector('.cm-end-win', { timeout: 20000 });
        await page.waitForSelector('.cm-end-story .cm-tl-row', { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(800);
        check(await ev(page, () => !!document.querySelector('.cm-end-story .cm-tl-row')), `${V.id}: the win screen tells the world's story`);
        await shot(page, '05-win');
        await ev(page, () => document.querySelector('.cm-end-story')?.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(400);
        await shot(page, '06-win-story');
        await noScroll(page, 'win');
      }
      await ctx.close();
    }

    // ---------------------------------------------------------------- together: pace, host tools, away and back, your games
    if (want('together')) {
      const A = await open('?together', 'lobby');
      await A.page.waitForSelector('[data-tg=new]:not([disabled])', { timeout: 30000 });
      await A.page.fill('[data-tg-f=name]', V.mobile ? 'Bryn' : 'Ann');
      await press(A.page, '[data-tg=new]');
      await A.page.waitForSelector('[data-ng=go]');
      await press(A.page, '[data-ng=pace][data-v=long]');
      await A.page.waitForSelector('.cm-pace'); await A.page.waitForTimeout(400);
      const tbl = await ev(A.page, () => document.querySelector('.cm-pace')?.textContent || '');
      check(/16 min|16\.\d min/.test(tbl) && /8 min/.test(tbl), `${V.id}: the pace says its numbers (${tbl.replace(/\s+/g, ' ').slice(0, 120)})`);
      await ev(A.page, () => document.querySelector('.cm-pace')?.scrollIntoView({ block: 'center' }));
      await shot(A.page, '07-new-game-pace');
      await press(A.page, '[data-ng=go]');
      await A.page.waitForFunction(() => window.gameEye.state().mode === 'play' && window.crownmarch.together.room, null, { timeout: 60000 });
      await A.page.waitForTimeout(3000);
      const code = await ev(A.page, () => window.crownmarch.together.room.code);
      R.code = code;
      check((await ev(A.page, () => window.crownmarch.together.room.pace)) === 'long', `${V.id}: the game plays at the long pace`);
      // the host's tools: the pace there too
      await ev(A.page, () => window.crownmarch.together.open('players'));
      await A.page.waitForSelector('[data-tab=host]'); await press(A.page, '[data-tab=host]');
      await A.page.waitForSelector('[data-tp=opt][data-k=pace]'); await A.page.waitForTimeout(300);
      await ev(A.page, () => document.querySelector('[data-k=pace]')?.scrollIntoView({ block: 'center' }));
      await shot(A.page, '08-host-pace');
      await esc(A.page);
      // a friend joins by the link, plays a moment, leaves; after "a minute" (the server at 4×) the helper takes the town; back
      const B = await (async () => { const ctx = await context(); const page = await ctx.newPage(); watch(page); return { ctx, page }; })();
      await B.page.goto(`${BASE}/prototypes/crownmarch/?join=${code}`);
      await B.page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.crownmarch.together?.room, null, { timeout: 300000 });
      await B.page.waitForTimeout(2500);
      await B.page.goto('about:blank');
      await A.page.waitForTimeout(30000);
      await B.page.goto(`${BASE}/prototypes/crownmarch/?join=${code}`);
      await B.page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.crownmarch.together?.room, null, { timeout: 300000 });
      const card = await B.page.waitForSelector('[data-aw=ok]', { timeout: 30000 }).then(() => true).catch(() => false);
      check(card, `${V.id}: the friend back gets "While you were away"`);
      await B.page.waitForTimeout(500);
      R.away = await ev(B.page, () => document.querySelector('.cm-aw')?.textContent.replace(/\s+/g, ' ').slice(0, 240));
      await shot(B.page, '09-away');
      await noScroll(B.page, 'away');
      if (card) await press(B.page, '[data-aw=ok]');
      // the world's story online: Ann's join, the friend's join, away and back
      await ev(B.page, () => window.crownmarch.menu()); await press(B.page, '[data-m=story]');
      await B.page.waitForSelector('.cm-tl-list .cm-tl-row', { timeout: 15000 });
      await press(B.page, '[data-tl=people]'); await B.page.waitForTimeout(500);
      const people = await ev(B.page, () => [...document.querySelectorAll('.cm-tl-row span')].map(n => n.textContent));
      check(people.some(t => /went away/.test(t)) && people.some(t => /came back/.test(t)), `${V.id}: the story has the away and the back (${people.length} rows)`);
      await shot(B.page, '10-story-online');
      await B.ctx.close();
      // Your games: each world's day and pace
      await A.page.goto(`${BASE}/prototypes/crownmarch/?together`);
      await A.page.waitForFunction(() => window.gameEye?.state().mode === 'lobby', null, { timeout: 120000 });
      await A.page.waitForSelector('[data-tg=resume]', { timeout: 30000 });
      await A.page.waitForTimeout(600);
      const gl = await ev(A.page, () => document.querySelector('.cm-tg-game')?.textContent.replace(/\s+/g, ' ') || '');
      check(/Day \d/.test(gl) && /long world/.test(gl), `${V.id}: Your games shows the day and the pace (${gl.slice(0, 140)})`);
      await ev(A.page, () => document.querySelector('[data-tg=resume]')?.scrollIntoView({ block: 'center' }));
      await shot(A.page, '11-your-games');
      // end it (the host's tool) so the dev saves stay tidy
      await press(A.page, '[data-tg=resume]');
      await A.page.waitForFunction(() => window.gameEye.state().mode === 'play' && window.crownmarch.together.room, null, { timeout: 60000 }).catch(() => {});
      await ev(A.page, () => window.crownmarch.together.net.send({ t: 'end' }));
      await A.page.waitForTimeout(1500);
      await A.ctx.close();
    }
    R.errors = errors;
    check(errors.length === 0, `${V.id}: no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  }
} finally { await browser.close(); }
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ report, fail }, null, 1));
console.log(fail.length ? `${fail.length} FAILED` : 'all passed');
process.exitCode = fail.length ? 1 : 0;
