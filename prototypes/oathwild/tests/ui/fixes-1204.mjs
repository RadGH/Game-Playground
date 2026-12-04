// The 2026-12-04 feedback fixes in a real page, desktop + phone, on this tree's world server (own port 8687, throw-away saves):
//   #244 a sale behind the "Sell it?" question sells; #243 the shop's sort chips and "Sell all" by rarity;
//   #253 an emptied chest is not drawn and offers nothing; #262 the Fauna Kit's birds are in the sky (no triangles);
//   #252 / #246 / #249 / #250 pictures of the training yard, the bell by Lark Bridge, a banner, the smith's anvil.
// Zero page errors. Screenshots shots/fixes-1204/.
//   node prototypes/oathwild/tests/ui/fixes-1204.mjs [--base http://localhost:8401] [--only desktop|phone]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), PORT = 8687;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'fixes-1204'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-fixes-1204'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const fails = [];
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

const browser = await chromium.launch();
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  if (only && only !== tag) continue;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.png` ) });
  const tp = (x, z) => page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), [x, z]);
  const near = (x, z, r = 3) => page.waitForFunction(([x, z, r]) => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - x, m.z - z) < r; }, [x, z, r], { timeout: 30000 });
  const click = async sel => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); };
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    await page.evaluate(async () => {
      const app = window.app;
      const c = (await app.net.request({ t: 'charNew', name: 'Fix Checker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars')).made;
      const w = (await app.net.request({ t: 'worldNew', name: 'Fixes', public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
    });
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.waitForTimeout(2500);

    // #262 birds: Fauna Kit flocks, drawn
    const birds = await page.evaluate(() => { const names = []; window.app.view.scene.traverse(o => { if (/^ambient birds/.test(o.name)) names.push(o.name); if (o.name === 'ambient birds') names.push('OLD TRIANGLES'); }); return { names, n: window.app.play.ambient?.stats?.birds }; });
    check(birds.names.length >= 1 && !birds.names.includes('OLD TRIANGLES') && birds.n > 0, `#262 Fauna Kit birds in the sky: ${JSON.stringify(birds)}`);

    // #243 / #244 the shop: gold, magic items and a unique (a rare find: the sale asks first)
    await page.evaluate(() => window.app.net.send({ t: 'devGold', n: 3000, magic: 4, uniques: ['forkflame'] }));
    await page.waitForFunction(() => window.app.me.char.bag.length >= 4, null, { timeout: 10000 });
    const smith = await page.evaluate(() => window.app.W.book.npcs.smith_ulla.at);
    await tp(smith[0], smith[1] + 1.6); await near(smith[0], smith[1] + 1.6);
    await page.waitForTimeout(800);
    await page.evaluate(() => window.app.act('talk', { npc: 'smith_ulla' }));
    await page.waitForSelector('.ow-talk [data-opt]', { state: 'attached', timeout: 30000 }); await page.waitForTimeout(500);
    await click('.ow-talk [data-opt]:has-text("sell")');
    await page.waitForSelector('.ow-shop [data-sort]', { timeout: 30000 }); await page.waitForTimeout(500);
    check(await page.locator('.ow-shop [data-sort]').count() === 5, '#243 five sort chips');
    await click('.ow-shop [data-sort="rarity"]'); await page.waitForTimeout(400);
    const firstRar = await page.evaluate(() => [...document.querySelectorAll('.ow-shop-col:nth-child(2) [data-pick^="sell:"]')].map(b => [...b.classList].find(c => c.startsWith('rar-'))));
    check(firstRar.length >= 4 && firstRar[0] !== 'rar-normal', `#243 the bag sorted by rarity, rarest first: ${firstRar.slice(0, 5).join(' ')}`);
    await shot('1-shop-sorted');
    // #244: the rare find asks; "Sell it" sells
    const uniq = await page.evaluate(() => window.app.me.char.bag.find(i => i.uniqueId || i.isUnique || i.rarity === 'unique')?.id);
    if (uniq) {
      await click(`.ow-shop [data-pick="sell:bag:${uniq}"]`); await page.waitForTimeout(400);
      await click('.ow-shop [data-commit]');
      await page.waitForSelector('.gdlg-ok', { timeout: 10000 }); await page.waitForTimeout(500);
      await shot('2-sell-ask');
      await page.evaluate(() => document.querySelector('.gdlg-ok').click());
      const gone = await page.waitForFunction(id => !window.app.me.char.bag.some(i => i.id === id), uniq, { timeout: 10000 }).then(() => true).catch(() => false);
      check(gone, '#244 the rare find sold after "Sell it"');
    } else check(false, '#244 no unique item to sell (devGold uniques)');
    // #243 sell all magic
    const magicN = await page.evaluate(() => window.app.me.char.bag.filter(i => i.rarity === 'magic').length);
    if (await page.locator('.ow-shop [data-sellall="magic"]').count()) {
      await click('.ow-shop [data-sellall="magic"]');
      await page.waitForSelector('.gdlg-ok', { timeout: 10000 }); await page.waitForTimeout(500);
      await shot('3-sell-all');
      await page.evaluate(() => document.querySelector('.gdlg-ok').click());
      await page.waitForTimeout(1500);
      const left = await page.evaluate(() => window.app.me.char.bag.filter(i => i.rarity === 'magic').length);
      check(left < magicN, `#243 sell all magic: ${magicN} → ${left} (upgrades stay)`);
    } else check(false, '#243 no "Sell all magic" chip');
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(sideways <= 1, `shop: no sideways scroll (${sideways})`);
    await page.keyboard.press('Escape'); await page.evaluate(() => { for (const b of document.querySelectorAll('.ow-win [data-close], .win-close')) b.click(); });
    await page.waitForTimeout(500);

    // #253 an emptied chest: hidden, nothing to open
    const chest = await page.evaluate(() => window.app.W.data.placements.chests.find(c => c.id === 'mill_cellar'));
    await tp(chest.at[0] + 1.2, chest.at[1]); await near(chest.at[0] + 1.2, chest.at[1]); await page.waitForTimeout(800);
    await page.evaluate(() => window.app.act('chest', { id: 'mill_cellar' }));
    await page.waitForSelector('.win-loot [data-act="all"]', { state: 'attached', timeout: 15000 });
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('.win-loot [data-act="all"]').click());
    await page.waitForTimeout(2500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('.win-loot [data-act="close"]')) b.click(); });
    const ch = await page.evaluate(() => ({ drawn: window.app.worldView.chestMeshes.get('mill_cellar')?.visible, gone: [...(window.app.play.S.chestGone || [])], offered: !!(window.app.play.S.interact?.kind === 'chest') }));
    check(ch.drawn === false && ch.gone.includes('mill_cellar') && !ch.offered, `#253 the emptied chest is not drawn and not offered: ${JSON.stringify(ch)}`);
    await shot('4-chest-gone');

    // pictures: the training yard (#252), the bell by Lark Bridge (#246), the town banner (#249), the anvil (#250)
    for (const [n, x, z] of [['5-training-yard', -210, 40], ['6-bell-bridge', -199, 12], ['7-banner', -247, -6], ['8-anvil', -206, -5]]) {
      await tp(x, z); await near(x, z, 4).catch(() => {}); await page.waitForTimeout(2200); await shot(n);
    }
    // #247 after the arena: does anyone shake left / right? (my hero standing and walking; the townsfolk walking)
    const gate = await page.evaluate(() => window.app.play.S.points.find(p => p.id === 'larkford-arena-gate').at);
    await tp(gate[0], gate[1]); await near(gate[0], gate[1], 6);
    await page.evaluate(() => window.app.act('goto', { id: 'larkford-arena-gate' }));
    await page.waitForFunction(() => window.app.place === 'arena' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.waitForTimeout(2000);
    const road = await page.evaluate(() => window.app.play.S.points.find(p => p.id === 'arena-court-road').at);
    await tp(road[0], road[1]); await near(road[0], road[1], 6);
    await page.evaluate(() => window.app.act('goto', { id: 'arena-court-road' }));
    await page.waitForFunction(() => (window.app.place || 'world') === 'world' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    const shake = async () => page.evaluate(() => new Promise(res => {
      const S = window.app.play.S, A = window.app.actors, rows = new Map();
      const ids = [S.meId, ...[...A.actors.values()].filter(a => a.villager || a.npc?.villager).slice(0, 6).map(a => a.id)];
      let n = 0;
      const tick = () => {
        for (const id of ids) { const a = A.get(id); if (!a) continue; const r = rows.get(id) || []; r.push([a.root.position.x, a.root.position.z]); rows.set(id, r); }
        if (++n < 150) requestAnimationFrame(tick); else {
          // a shake: the sideways step (across the way it is going over 10 frames) changes side with more than 2 cm
          const out = {};
          for (const [id, r] of rows) {
            let flips = 0, last = 0;
            for (let i = 10; i < r.length; i++) {
              const dx = r[i][0] - r[i - 10][0], dz = r[i][1] - r[i - 10][1], L = Math.hypot(dx, dz);
              if (L < 0.05) continue;
              const sx = r[i][0] - r[i - 1][0], sz = r[i][1] - r[i - 1][1], side = (sx * -dz + sz * dx) / L;
              if (Math.abs(side) > 0.02) { if (last && Math.sign(side) !== last) flips++; last = Math.sign(side); }
            }
            out[id === S.meId ? 'me' : id] = flips;
          }
          res(out);
        }
      };
      requestAnimationFrame(tick);
    }));
    const still = await shake();
    if (!phone) await page.keyboard.down('w');
    else await page.evaluate(() => { window.__stick = true; });
    const walking = await shake();
    if (!phone) await page.keyboard.up('w');
    log(`#247 sideways shakes after the arena — standing ${JSON.stringify(still)}, walking ${JSON.stringify(walking)}`);
    check(Object.values(still).every(v => v <= 2) && Object.values(walking).every(v => v <= 3), '#247 nobody shakes left / right after the arena');
    await shot('9-after-arena');
    check(errors.length === 0, `no page errors (${errors.slice(0, 4).join(' | ')})`);
  } catch (e) {
    check(false, `${tag}: ${e.message}`);
    await shot('fail').catch(() => {});
  }
  await ctx.close();
}
await browser.close();
server.kill();
console.log(fails.length ? `FAILED: ${fails.length}\n - ${fails.join('\n - ')}` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
