// The map and quest guidance (docs/BRAINSTORM-2026-11-27-regions.md §4; owner 2026-11-27: "improve the map and minimap
// to have quest waypoints, better quest tracker that also shows what region, and a 'map' is actually just a list of
// places you can go …"). On a desktop (1280×800) and a 360×740 phone, a new hero takes the starting quests, then:
//  · the tracker lists ≤ 3 quests with their region, step and distance; the marked one has the gold diamond; on the
//    phone it sits clear of the stick and Attack, above the touch layer (elementFromPoint), and a real tap re-marks;
//  · the marked quest has a spot (app.play.hud.guide) and the floating marker shows; the choice is saved on the device;
//  · a goal in another region (the quest given `region: 'ashfield'` in the page) points to the travel point that leads
//    there and the tracker says "→ Ashfield via The road to Ashfield";
//  · Places (M) lists regions with how to get there, sorts by name, filters to quests; This region shows the diamond;
//  · tapping a quest in the Quests window marks it.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/map-guide.mjs [--base http://localhost:8401]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const OUT = fileURLToPath(new URL('../../shots/map-guide/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  const fail = s => { fails.push(`${tag}: ${s}`); console.log('  FAIL', s); };
  const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 90000 });
  // close every window without Escape (Escape with nothing open brings up the ☰ menu)
  const closeWins = () => page.evaluate(async () => { for (let i = 0; i < 6; i++) { const x = document.querySelector('.ow-win [data-close]'); if (!x) break; x.click(); await new Promise(r => setTimeout(r, 150)); } });
  const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
  try {
    await page.goto(`${base}/prototypes/oathwild/`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    await page.evaluate(async () => {
      const app = window.app;
      const c = await app.net.request({ t: 'charNew', name: 'Map Walker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
      const w = await app.net.request({ t: 'worldNew', name: 'Maps', public: false }, 'worlds');
      app.net.world = w.made; app.net.char = c.made;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
      app.go('play', { enter: e });
    });
    await page.waitForFunction(() => window.gameEye.state().me && window.app.ws, null, { timeout: 120000 });
    log(`${tag}: in the world`);
    // take every quest a level-1 hero is offered (walk = a dev teleport next to the giver, then talk + accept)
    const taken = await page.evaluate(async () => {
      const app = window.app, B = app.W.book, wait = ms => new Promise(r => setTimeout(r, ms));
      const { questLog } = await import('./js/world/quests.js');
      const ws = () => ({ quests: app.ws?.quests || {}, flags: app.ws?.flags || [], playerFlags: { [app.me.char.id]: app.ws?.my || [] } });
      const avail = questLog(B, ws(), { playerId: app.me.char.id, level: 1, flags: [] }).available.filter(q => q.giver).slice(0, 4);
      for (const q of avail) {
        const at = q.giver.at;
        app.net.send({ t: 'devTp', x: at[0] + 1.5, z: at[1] + 1.5 }); await wait(700);
        app.act('talk', { npc: q.giver.id }); await wait(300);
        app.act('choose', { npc: q.giver.id, option: `offer:${q.id}` }); await wait(300);
        app.act('choose', { npc: q.giver.id, option: `accept:${q.id}` }); await wait(500);
      }
      app.act('choose', { npc: avail[0]?.giver.id, option: 'bye' });
      return Object.keys(app.ws?.quests || {});
    });
    log(`${tag}: quests ${taken.join(', ')}`);
    if (taken.length < 2) fail(`only ${taken.length} quests taken`);
    await closeWins();
    // step away from the giver so the goal is a few metres off (the marker fades within ~8 m)
    await page.waitForFunction(() => window.app.play.hud.guide?.at, null, { timeout: 20000 });
    await page.evaluate(() => { const g = window.app.play.hud.guide.at; window.app.net.send({ t: 'devTp', x: g[0] + 22, z: g[1] + 18 }); });
    await page.waitForFunction(() => { const g = window.app.play.hud.guide; return g?.dist > 15; }, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await closeWins();
    const hud = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.hud-tracker .hud-q')];
      const g = window.app.play.hud.guide, goal = document.querySelector('.hud-goal');
      return { n: rows.length, on: rows.filter(r => r.classList.contains('on')).length, text: rows.map(r => r.innerText.replace(/\s+/g, ' ')), guide: g, goal: goal && !goal.hidden, visible: getComputedStyle(document.querySelector('.hud-tracker')).display !== 'none' };
    });
    console.log('  tracker', JSON.stringify(hud.text));
    if (!hud.visible) fail('the tracker is hidden');
    if (hud.n < 1 || hud.n > 3) fail(`tracker rows ${hud.n}`);
    if (hud.on !== 1) fail(`marked rows ${hud.on}`);
    if (!hud.guide?.at) fail('no guide spot for the marked quest'); else if (!hud.goal) fail('the floating goal marker is hidden');
    if (!hud.text.some(t => /Brightwater Vale/.test(t)) && !phone) fail('no region name in the tracker');
    if (!hud.text.some(t => /\d m/.test(t)) && !phone) fail('no distance in the tracker');
    await shot('1-hud');
    // phone: rows clear of the stick and the Attack / Dodge buttons, on top of the touch layer, and a real tap re-marks
    if (phone) {
      const lay = await page.evaluate(() => {
        const box = el => el?.getBoundingClientRect();
        const hit = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const tr = box(document.querySelector('.hud-tracker'));
        const stick = box(document.querySelector('.hud-stick')), btns = box(document.querySelector('.hud-tbtns')), mini = box(document.querySelector('.hud-mini'));
        const tops = [...document.querySelectorAll('.hud-tracker .hud-q')].map(r => { const b = r.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!e?.closest('.hud-tracker'); });
        return { tr: [tr.left, tr.top, tr.right, tr.bottom].map(Math.round), stick: hit(tr, stick), btns: hit(tr, btns), mini: hit(tr, mini), tops, right: tr.right <= innerWidth };
      });
      console.log('  phone tracker box', JSON.stringify(lay));
      if (lay.stick || lay.btns || lay.mini) fail(`tracker overlaps ${lay.stick ? 'stick ' : ''}${lay.btns ? 'buttons ' : ''}${lay.mini ? 'minimap' : ''}`);
      if (lay.tops.some(x => !x)) fail('a tracker row is under the touch layer');
      if (!lay.right) fail('tracker runs off the screen');
    }
    const rows = await page.locator('.hud-tracker .hud-q').count();
    if (rows >= 2) {
      const other = await page.locator('.hud-tracker .hud-q:not(.on)').first().getAttribute('data-mark');
      await tap('.hud-tracker .hud-q:not(.on)');
      await page.waitForFunction(id => document.querySelector('.hud-tracker .hud-q.on')?.dataset.mark === id, other, { timeout: 8000 }).catch(() => {});
      const now = await page.evaluate(() => ({ marked: window.app.settings.marked, saved: JSON.parse(localStorage.getItem('oathwild.settings') || '{}').marked, on: document.querySelector('.hud-tracker .hud-q.on')?.dataset.mark }));
      if (now.marked !== other || now.on !== other) fail(`tap did not mark ${other} (${JSON.stringify(now)})`);
      if (now.saved !== other) fail('the marked quest was not saved on the device');
      await shot('2-remarked');
    }
    // the marked quest's goal moves to another region: the guide points at the road there
    const far = await page.evaluate(async () => {
      const app = window.app, id = app.settings.marked || document.querySelector('.hud-tracker .hud-q.on')?.dataset.mark;
      app.W.book.quests[id].region = 'ashfield';
      await new Promise(r => setTimeout(r, 900));
      const g = app.play.hud.guide;
      return { id, g, text: document.querySelector('.hud-tracker .hud-q.on')?.innerText.replace(/\s+/g, ' '), pts: app.play.S.points };
    });
    console.log('  far guide', JSON.stringify({ via: far.g?.via, at: far.g?.at, text: far.text }));
    if (!far.g?.far) fail('a goal in Ashfield is not marked as far');
    if (!/→ Ashfield via The road to Ashfield/.test(far.g?.via || '')) fail(`far guide words: ${far.g?.via}`);
    const pt = far.pts.find(p => p.id === 'vale-east-road');
    if (pt && JSON.stringify(far.g?.at) !== JSON.stringify(pt.at)) fail(`far guide spot ${far.g?.at} is not the road at ${pt.at}`);
    if (!phone && !/Ashfield/.test(far.text || '')) fail('the tracker does not name Ashfield');
    await shot('3-far-goal');
    // the map: Places
    await page.evaluate(() => window.app.openWindow('map'));
    await page.waitForSelector('.ow-map .ow-pl-list');
    await page.waitForTimeout(900);
    const pl = await page.evaluate(() => [...document.querySelectorAll('.ow-pl-row')].map(r => r.innerText.replace(/\s+/g, ' ')));
    console.log('  places', pl.length, JSON.stringify(pl.slice(0, 6)));
    if (!pl.some(t => /Ashfield.*Not found yet — take The road to Ashfield/.test(t))) fail('Ashfield row has no way there');
    if (!pl.some(t => /Brightwater Vale.*You are here/.test(t))) fail('Vale row is not "You are here"');
    if (!pl.some(t => /Catacombs.*Not found yet/.test(t))) fail('Catacombs row missing');
    await shot('4-places');
    await tap('.ow-map [data-sort="name"]'); await page.waitForTimeout(300);
    const names = await page.evaluate(() => [...document.querySelectorAll('.ow-pl-row .ow-pl-top b')].map(b => b.textContent));
    if (names.join('|') !== [...names].sort((a, b) => a.localeCompare(b)).join('|')) fail('sort by name is not sorted');
    await tap('.ow-map [data-filter="quests"]'); await page.waitForTimeout(300);
    const withQ = await page.evaluate(() => [...document.querySelectorAll('.ow-pl-row')].map(r => r.innerText.replace(/\s+/g, ' ')));
    if (!withQ.length || !withQ.some(t => /Ashfield/.test(t))) fail('With quests filter lost the Ashfield quest');
    await shot('5-places-quests');
    // This region: the diamond
    await tap('.ow-map [data-tab="region"]');
    await page.waitForSelector('.ow-map [data-mapview] .ow-map-mark'); await page.waitForTimeout(800);
    if (!await page.$('.ow-map .ow-map-guide')) fail('no marked-quest diamond on the region map');
    if (!await page.$('.ow-map .ow-map-gate')) fail('no travel point on the region map');
    await shot('6-region');
    await closeWins();
    // the Quests window: tapping a quest marks it
    await page.evaluate(() => window.app.openWindow('quests'));
    await page.waitForSelector('.ow-q .ow-q-item');
    const cand = await page.evaluate(() => [...document.querySelectorAll('.ow-q .ow-q-item')].map(b => b.dataset.q).find(id => id !== window.app.settings.marked));
    if (cand) {
      await tap(`.ow-q .ow-q-item[data-q="${cand}"]`); await page.waitForTimeout(500);
      const mk = await page.evaluate(() => window.app.settings.marked);
      if (mk !== cand) fail(`Quests window tap did not mark (${mk} vs ${cand})`);
      if (!await page.$(`.ow-q .ow-q-item[data-q="${cand}"] .ow-q-mk`)) fail('the marked quest has no diamond in the list');
    }
    await shot('7-quests');
  } catch (e) { fail('FAILED ' + e.message); await shot('fail').catch(() => {}); }
  for (const e of errors) fail('console: ' + e.slice(0, 240));
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `${fails.length} failures` : 'all good');
process.exit(fails.length ? 1 : 0);
