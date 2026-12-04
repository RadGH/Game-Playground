// The Glowroot Caverns (Dungeon Kit K1/K4, 2026-12-04) in a real page, desktop + phone, on this tree's world server (own
// port 8688, throw-away saves): in through the cave mouth on Ogre Hill, the painted dungeon drawn (the kit branch of
// render/dungeon-draw.js), fight a pack until it falls, pull the lever with E (the troll's gate rises for everyone),
// walk into the boss's hollow (the gate seals behind, Old Rootjaw wakes), frame times at the mouth, in a fight and in
// the boss room. Zero page errors. Screenshots shots/dungeon-k1/.
//   node prototypes/oathwild/tests/ui/glowroot-walk.mjs [--base http://localhost:8401] [--only desktop|phone]
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', null), PORT = 8688;
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'dungeon-k1'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-glowroot'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const fails = [], report = {};
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

const browser = await chromium.launch();
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  if (only && only !== tag) continue;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.png`), timeout: 120000 });
  const tp = (x, z) => page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), [x, z]);
  const near = (x, z, r = 3) => page.waitForFunction(([x, z, r]) => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - x, m.z - z) < r; }, [x, z, r], { timeout: 30000 });
  const look = (x, z, pitch = 0.18) => page.evaluate(([x, z, p]) => { const me = window.gameEye.state().me, c = window.app.play.cam; c.setYaw(Math.atan2(x - me.x, z - me.z)); c.setPitch?.(p); }, [x, z, pitch]);
  // frame times over a few seconds (requestAnimationFrame gaps): median and the 95th
  const frames = (ms = 3000) => page.evaluate(ms => new Promise(res => { const d = []; let last = performance.now(); const end = last + ms; const f = now => { d.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { d.sort((a, b) => a - b); res({ n: d.length, median: +d[Math.floor(d.length / 2)].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d.at(-1).toFixed(1) }); } }; requestAnimationFrame(f); }), ms);
  const R = report[tag] = {};
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}`);
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
    await page.evaluate(async () => {
      const app = window.app;
      const c = (await app.net.request({ t: 'charNew', name: 'Deep Walker', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars')).made;
      const w = (await app.net.request({ t: 'worldNew', name: 'Glowroot', public: false }, 'worlds')).made;
      app.net.world = w; app.net.char = c;
      const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
      app.go('play', { enter: e });
    });
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.waitForFunction(() => !document.querySelector('.ow-chap'), null, { timeout: 60000, polling: 250 }).catch(() => {});
    // the story up to Ogre Hill's chapter (dev builds: devQuest), five levels taken through the real level-up, an axe
    await page.evaluate(async () => {
      const app = window.app;
      for (const id of ['silent_bell', 'tracks_by_the_river', 'the_ford_road', 'the_hollow_choir', 'through_the_gate', 'words_of_the_grove', 'lost_in_the_mire']) app.net.send({ t: 'devQuest', id });
      app.net.send({ t: 'devXp', levels: 5 }); app.net.send({ t: 'devGear', base: 'battleaxe' });
      await new Promise(r => setTimeout(r, 800));
      for (let i = 0; i < 5; i++) { app.act('levelup', { cls: app.me.char.classOrder?.[0] || 'warrior' }); await new Promise(r => setTimeout(r, 250)); }
    });
    await page.waitForTimeout(1500);
    log(`${tag}: hero level ${await page.evaluate(() => window.app.me.char.level)}`);

    // the cave mouth on Ogre Hill (the Vale side)
    await tp(507.5, 104); await near(507.5, 104); await page.waitForTimeout(2500);
    await page.waitForFunction(() => !document.querySelector('.ow-chap'), null, { timeout: 60000, polling: 250 }).catch(() => {});
    await page.evaluate(() => { const c = window.app.play.cam; c.setYaw(Math.atan2(509.5 - 507.5, 94.5 - 104)); c.state.wantDist = c.state.dist = 9; c.setPitch?.(0.12); });
    await page.waitForTimeout(1200);
    await shot('0-cave-mouth');
    // in: the travel point (standing in its circle)
    await page.evaluate(() => window.app.act('goto', { id: 'vale-glowroot' }));
    await page.waitForFunction(() => window.app.place === 'glowroot' && window.app.worldView?.dungeon && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
    await page.evaluate(() => window.app.worldView.ready());
    await page.waitForTimeout(2500);
    const st = await page.evaluate(() => ({ stats: window.app.worldView.stats, calls: window.app.view.renderer.info.render.calls, tris: window.app.view.renderer.info.render.triangles }));
    log(`${tag}: in the caverns ${JSON.stringify(st)}`);
    check(st.stats.pieces > 50, `${tag}: the painted pieces are drawn (${st.stats.pieces})`);
    R.mouth = await frames(); log(`${tag}: frames at the mouth ${JSON.stringify(R.mouth)}`);
    await shot('1-inside');

    // fight a pack: the nearest plain pack from the plan, teleported close (devTp: the hero is spared for a while)
    const pack = await page.evaluate(() => { const D = window.app.W.dungeon; const p = D.encounters.packs.filter(x => x.kind === 'pack' && x.members.length >= 2)[0]; const s = D.walk.standAt(p.home[0] + 5, p.home[1] + 2); return { id: p.id, home: p.home, at: [s.x, s.z], n: p.members.length }; });
    await tp(pack.at[0], pack.at[1]); await near(pack.at[0], pack.at[1], 4); await page.waitForTimeout(1500);
    const alive = () => page.evaluate(home => window.app.play.unitsState().filter(u => u.hostile && u.hp > 0 && Math.hypot(u.x - home[0], u.z - home[1]) < 16).length, pack.home);
    const before = await alive();
    if (!phone) { await page.mouse.click(683, 200); await page.waitForTimeout(200); }
    let shotFight = false;
    for (let i = 0; i < 200 && (await alive()) > 0; i++) {
      const foe = await page.evaluate(home => { const me = window.gameEye.state().me; return window.app.play.unitsState().filter(u => u.hostile && u.hp > 0 && Math.hypot(u.x - home[0], u.z - home[1]) < 16).map(u => ({ ...u, d: Math.hypot(u.x - me.x, u.z - me.z) })).sort((a, b) => a.d - b.d)[0]; }, pack.home);
      if (!foe) break;
      if (foe.d > 3) await tp(foe.x + 1.6, foe.z + 0.8);
      await look(foe.x, foe.z, 0.25);
      if (phone) { const b = await page.$('[data-tb="attack"]'); const bx = await b?.boundingBox(); if (bx) for (let k = 0; k < 3; k++) { await page.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.waitForTimeout(150); } }
      else { await page.mouse.down(); await page.waitForTimeout(450); await page.mouse.up(); }
      if (!shotFight && i === 4) { await shot('2-fight'); R.fight = await frames(2000); log(`${tag}: frames in the fight ${JSON.stringify(R.fight)}`); shotFight = true; }
      await page.waitForTimeout(150);
    }
    const after = await alive();
    check(before >= 2 && after === 0, `${tag}: fought the pack ${pack.id} (${before} -> ${after} standing)`);

    // the lever: walk up to it, E (desktop) / the Use button (phone)
    const lev = await page.evaluate(() => { const D = window.app.W.dungeon; const g = D.plan.features.find(f => f.kind === 'gate' && f.opens === 'lever'); const l = D.plan.features.find(f => f.id === g.lever); const s = D.walk.standAt(l.at[0] + Math.sin(l.facing) * 1.6, l.at[1] + Math.cos(l.facing) * 1.6); return { gate: g.id, gateAt: g.at, at: l.at, stand: [s.x, s.z], id: l.id }; });
    await tp(lev.stand[0], lev.stand[1]); await near(lev.stand[0], lev.stand[1]); await page.waitForTimeout(1200);
    await look(lev.at[0], lev.at[1], 0.3); await page.waitForTimeout(500);
    // desktop: the line under the crosshair; phone: the round button says "Pull" (its full line is its label)
    const prompt = await page.evaluate(() => { const p = document.querySelector('.hud-prompt'); return p && !p.hidden ? { text: p.innerText, label: p.getAttribute('aria-label') } : null; });
    check(prompt?.label === 'Pull the lever' && (phone ? /Pull/.test(prompt.text) : /Pull the lever/.test(prompt.text)), `${tag}: the prompt offers to pull the lever (${JSON.stringify(prompt)})`);
    await shot('3-lever');
    if (phone) await page.locator('.hud-prompt').tap();
    else await page.keyboard.press('KeyE');
    const opened = await page.waitForFunction(g => window.app.ws?.dg?.open?.[g] === true, lev.gate, { timeout: 10000 }).then(() => true).catch(() => false);
    check(opened, `${tag}: the lever opened ${lev.gate}`);
    await page.waitForTimeout(2500);
    await shot('4-lever-pulled');

    // the boss: through the open gate into the hollow
    const boss = await page.evaluate(() => { const D = window.app.W.dungeon; const b = D.kit.encounters.find(e => e.kind === 'boss'); const r = D.plan.rooms.find(x => x.id === b.area); const s = D.walk.standAt(b.home[0] - Math.sin(b.members[0].facing) * -9, b.home[2] - Math.cos(b.members[0].facing) * -9); return { home: [b.home[0], b.home[2]], at: [s.x, s.z], rect: r.rect }; });
    await tp(boss.at[0], boss.at[1]); await near(boss.at[0], boss.at[1], 4); await page.waitForTimeout(1500);
    await look(boss.home[0], boss.home[1], 0.15); await page.waitForTimeout(1200);
    const woke = await page.waitForFunction(() => (window.app.ws?.dg?.fight || 0) > 0, null, { timeout: 15000 }).then(() => true).catch(() => false);
    check(woke, `${tag}: Old Rootjaw wakes when we come in`);
    const sealed = await page.evaluate(() => window.app.ws?.dg?.sealed || []);
    check(sealed.length === 1, `${tag}: the gate sealed behind (${sealed})`);
    R.boss = await frames(); log(`${tag}: frames in the boss room ${JSON.stringify(R.boss)}`);
    await shot('5-boss');
    check(errors.length === 0, `${tag}: 0 page errors (${errors.slice(0, 3).join(' | ')})`);
  } catch (e) { check(false, `${tag}: ${e.message.split('\n')[0]}`); await shot('fail').catch(() => {}); }
  await ctx.close();
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
server.kill();
console.log(fails.length ? `FAILED ${fails.length}:\n  ${fails.join('\n  ')}` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
