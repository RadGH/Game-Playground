// Live reports #231-#234 (2026-12-01, phone) in a real browser:
//   #233 nothing may eat touches round the left stick: an elementFromPoint sweep over the phone's lower-left quarter
//        (portrait and landscape) — every point is the stick, the look area or the 3D view, never a HUD box lying over it
//   #231 Start on the Bracket Board closes the board, even when an older "open the board" answer arrives after Start
//        (a second tap on the board / E before the reply) and when ANOTHER hero starts the match while yours is open
//   #232/#234 a match's monsters are always sent to you (whatever the distance) and the edge markers point at the last
//        ones with how far they are
//   node prototypes/oathwild/tests/ui/arena-reports.mjs [--base http://localhost:8401] [--server ws://localhost:8674/ws] [--only sweep]
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), server = arg('server', 'ws://localhost:8674/ws'), only = arg('only', '');
const OUT = fileURLToPath(new URL('../../shots/arena/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

/** A hero in a world (made by this page, or joining `code`), walked through the Grand Arena's gate. → { page, code } */
async function intoArena(ctx, name, code = null) {
  const page = await ctx.newPage();
  page.on('pageerror', e => fails.push(`${name}: page error ${e.message}`));
  await page.goto(`${base}/prototypes/oathwild/?lite&server=${encodeURIComponent(server)}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  const made = await page.evaluate(async ({ name, code }) => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name, cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars');
    let w = code;
    if (!w) w = (await app.net.request({ t: 'worldNew', name: 'Arena reports', public: false }, 'worlds')).made;
    app.net.world = w; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c.made }); });
    app.go('play', { enter: e });
    return { code: w, gate: e.points.find(p => p.id === 'larkford-arena-gate') };
  }, { name, code });
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 300000 });
  await page.evaluate(g => window.app.net.send({ t: 'devTp', x: g.at[0], z: g.at[1] }), made.gate);
  await page.waitForFunction(g => { const m = window.gameEye.state().me; return m && Math.hypot(m.x - g.at[0], m.z - g.at[1]) < 6; }, made.gate, { timeout: 30000 });
  await page.evaluate(() => window.app.act('goto', { id: 'larkford-arena-gate' }));
  await page.waitForFunction(() => window.app.place === 'arena' && window.gameEye.state().screen === 'play' && window.gameEye.state().me && window.app.worldView?.arena, null, { timeout: 300000 });
  await page.waitForTimeout(2500);
  log(`${name} in the arena`);
  return { page, code: made.code };
}

// ---------------------------------------------------------------- #233 the sweep round the left stick
async function sweep(page, tag) {
  const r = await page.evaluate(() => {
    const W = innerWidth, H = innerHeight, bad = new Map();
    const stick = document.querySelector('.hud-stick')?.getBoundingClientRect();
    // the lower-left quarter + a band above the stick: where a left thumb moves or a right thumb reaches to turn
    for (let y = Math.round(H * 0.35); y < H - 4; y += 8) for (let x = 4; x < W * 0.55; x += 8) {
      const e = document.elementFromPoint(x, y);
      if (!e) continue;
      const ok = e.tagName === 'CANVAS' || e.closest('.hud-stick, .hud-look, .hud-slot, .hud-attack, .hud-potion, .hud-btn, button, a, [role="button"]');
      if (ok) continue;
      const k = (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : e.tagName) + (e.parentElement?.className ? ` < .${String(e.parentElement.className).trim().split(/\s+/)[0]}` : '');
      const b = bad.get(k) || { n: 0, x0: x, y0: y, x1: x, y1: y }; b.n++; b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); bad.set(k, b);
    }
    return { W, H, stick: stick && [Math.round(stick.x), Math.round(stick.y), Math.round(stick.width), Math.round(stick.height)], bad: [...bad.entries()] };
  });
  // … and the look area under them never covers a HUD control (every visible button / slot / stick is on top at its middle)
  const covered = await page.evaluate(() => [...document.querySelectorAll('#hud button, #hud .hud-slot:not(.empty), #hud .hud-stick, #hud canvas')].filter(b => {
    const r = b.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden' || getComputedStyle(b).pointerEvents === 'none' || r.bottom < 0 || r.top > innerHeight) return false;
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return e && e !== b && !b.contains(e) && e.closest('.hud-look');
  }).map(b => b.className || b.tagName));
  for (const c of covered) fails.push(`#233 ${tag}: the look area covers ${c}`);
  console.log(`  sweep ${tag} ${r.W}x${r.H} stick ${JSON.stringify(r.stick)} controls under the look area: ${covered.length}`);
  for (const [k, b] of r.bad) { console.log(`    eats touches: ${k} ×${b.n} (${b.x0},${b.y0})-(${b.x1},${b.y1})`); fails.push(`#233 ${tag}: ${k} eats touches at (${b.x0},${b.y0})-(${b.x1},${b.y1})`); }
  return r;
}
/** a real touch drag starting just above the stick must turn the camera (the look area takes it) */
async function dragAboveStick(page, tag) {
  const st = await page.evaluate(() => { const r = document.querySelector('.hud-stick').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y - 40 }; });
  const before = await page.evaluate(() => window.app.play.cam?.forward?.());
  const cdp = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x, y, id: 7 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(st.x, st.y) });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(st.x + i * 14, st.y) }); await page.waitForTimeout(40); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => window.app.play.cam?.forward?.());
  const turned = before && after && Math.hypot(after.x - before.x, after.z - before.z) > 0.02;
  console.log(`  drag above the stick (${tag}): camera ${turned ? 'turned' : 'did NOT turn'}`);
  if (!turned) fails.push(`#233 ${tag}: a drag just above the stick does not turn the camera`);
}

const phone = { viewport: { width: 402, height: 684 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
if (!only || only === 'sweep') {
  const ctx = await browser.newContext(phone);
  const { page } = await intoArena(ctx, 'Sweeper');
  await sweep(page, 'portrait');
  await dragAboveStick(page, 'portrait');
  await page.screenshot({ path: `${OUT}reports-233-portrait.png` });
  await page.setViewportSize({ width: 684, height: 402 }); await page.waitForTimeout(1500);
  await sweep(page, 'landscape');
  await dragAboveStick(page, 'landscape');
  await page.screenshot({ path: `${OUT}reports-233-landscape.png` });
  await ctx.close();
}

if (!only || only === 'arena') {
  // A on a desktop, B on a phone, in the same world's arena
  const browserB = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });   // (its own GPU process: two pages drawing in one is too slow here)
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } }), ctxB = await browserB.newContext(phone);
  const { page: A, code } = await intoArena(ctxA, 'Starter');
  const { page: B } = await intoArena(ctxB, 'Friend', code);
  const toBoard = P => P.evaluate(() => { const b = window.app.arenaUi.spots()[0]; window.app.net.send({ t: 'devTp', x: b.x - 2, z: b.z + 2 }); });
  const arena = P => P.evaluate(() => window.app.arena);
  // #231 co-op: B's board is open when A starts → it closes
  await toBoard(B); await B.waitForTimeout(800);
  await B.evaluate(() => { window.__wins = []; window.app.on('win', m => window.__wins.push(m.kind)); window.app.on('err', m => window.__wins.push('err:' + m.msg)); window.app.act('arena-board'); });
  await B.waitForSelector('.win-arena', { state: 'attached', timeout: 60000 }).catch(async e => { console.log('B board did not open; messages:', JSON.stringify(await B.evaluate(() => [window.__wins, window.app.arena?.state, window.app.place, window.app.net?.state]))); throw e; });
  await A.evaluate(() => window.app.act('arena-start', { bracket: 'b1' }));
  await B.waitForFunction(() => window.app.arena?.state === 'gather', null, { timeout: 15000 });
  await B.waitForTimeout(2500);
  if (await B.$('.win-arena')) fails.push('#231 co-op: the friend\'s board stayed open when another hero started the match');
  else log('#231 co-op: the friend\'s board closed when the match began');
  // #232: every enemy of the wave is sent to both, however far; the last few get a marker with their distance
  await A.waitForFunction(() => window.app.arena?.state === 'wave' && window.app.arena.foes?.length, null, { timeout: 30000 });
  await A.waitForTimeout(1500);
  for (const [P, who] of [[A, 'A'], [B, 'B']]) {
    const r = await P.evaluate(() => { const v = window.app.arena, S = window.app.play.S, me = window.app.play.meState(); const got = v.foes.filter(id => S.units.has(id)); return { foes: v.foes.length, got: got.length, far: Math.round(Math.max(0, ...got.map(id => { const u = S.units.get(id); return Math.hypot(u.x - me.x, u.z - me.z); }))) }; });
    log(`#232 ${who}: ${r.got}/${r.foes} enemies sent, furthest ${r.far} m`);
    if (r.got !== r.foes) fails.push(`#232 ${who}: only ${r.got} of ${r.foes} enemies are sent to the browser`);
  }
  // the last one left, far away (the panel's view narrowed to the furthest enemy on B's page): a marker with its distance
  await B.evaluate(() => { const v = window.app.arena, S = window.app.play.S, me = window.app.play.meState(); const far = v.foes.map(id => S.units.get(id)).filter(Boolean).sort((a, b) => Math.hypot(b.x - me.x, b.z - me.z) - Math.hypot(a.x - me.x, a.z - me.z))[0]; window.app.arenaUi.preview({ ...v, foes: [far.id], left: 1 }); });
  // (software drawing is slow here and the server's next view replaces the narrowed one: narrow it again until a frame drew)
  let marks = [];
  for (let k = 0; k < 40 && !marks.length; k++) {
    marks = await B.evaluate(() => { const v = window.app.arena, S = window.app.play.S, me = window.app.play.meState(); const far = v.foes.map(id => S.units.get(id)).filter(Boolean).sort((a, b) => Math.hypot(b.x - me.x, b.z - me.z) - Math.hypot(a.x - me.x, a.z - me.z))[0]; if (far) window.app.arenaUi.preview({ ...v, foes: [far.id], left: 1 }); return [...document.querySelectorAll('.arena-mark span')].map(s => s.textContent); });
    if (!marks.length) await B.waitForTimeout(100);
  }
  await B.screenshot({ path: `${OUT}reports-232-phone.png` });
  log(`#232 phone, one far enemy left: markers ${JSON.stringify(marks)}`);
  if (!marks.some(t => / m$/.test(t))) fails.push('#232: the last enemy shows no marker with its distance');
  // end the match (dev clears), then #231 on the desktop: a stale "open the board" answer after Start must not reopen it
  for (let k = 0; k < 60; k++) {
    const s = (await arena(A))?.state; if (s === 'idle') break;
    if (s === 'wave') await A.evaluate(() => window.app.net.send({ t: 'devArena', clear: true }));
    await A.waitForTimeout(1200);
  }
  log(`match over: ${(await arena(A))?.state}`);
  await toBoard(A); await A.waitForTimeout(1000);
  await A.evaluate(() => window.app.act('arena-board')); await A.waitForSelector('.win-arena .ar-card', { timeout: 60000 });
  // the race: two more board asks in flight (a double tap / E), then Start before their answers are back
  await A.evaluate(() => { window.app.act('arena-board'); window.app.act('arena-ladder'); document.querySelector('.win-arena [data-act="start"]').click(); });
  await A.waitForFunction(() => window.app.arena?.state === 'gather', null, { timeout: 15000 });
  await A.waitForTimeout(2500);
  if (await A.$('.win-arena')) fails.push('#231 desktop: the board is open again after Start (a late board answer reopened it)');
  else log('#231 desktop: the board stays closed after Start with late answers in flight');
  await A.screenshot({ path: `${OUT}reports-231-desktop.png`, timeout: 90000 }).catch(() => log("(the desktop picture timed out: software drawing)"));
  await ctxA.close(); await ctxB.close(); await browserB.close();
}

await browser.close();
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'ok');
process.exit(fails.length ? 1 : 0);
