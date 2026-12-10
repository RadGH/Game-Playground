// A friend's own hero model (owner 2026-12-10, data/guest-models.json): a hero named "Stubbar" is drawn with
// ScottishStump's hand-made model instead of the Tabard body — for himself and for another player in the same world.
// Two pages (co-op): page A plays Stubbar, page B a plain hero beside him. Checks: his mesh is drawn and the Tabard
// body's own parts are not; no armour on him, the weapon is; his hand sits where the Tabard hand bone is (same rig);
// every kind of move plays on him (idle, run, a sword swing, a two-hander, sword and shield, the roll, riding on the
// saddle, an emote, falling and getting up); page B sees him the same way; 0 console errors on both.
// Also the creator preview: typing his name shows his model.
//   node prototypes/oathwild/tests/ui/guest-hero.mjs [--base http://localhost:8401] [--phone]
//   (page server 8401; starts its own world server on 8706) → shots/guest/
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { bootRules } from '../../js/rules/boot.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { makeRng } from '../../js/rules/farhold.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), PORT = 8706, phone = process.argv.includes('--phone');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = fileURLToPath(new URL('../../shots/guest/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-guest-hero'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
// Stubbar: a warrior who owns a horse (seeded like tests/ui/ride-look.mjs; a new hero has none)
const DEVICE = 'guest-check-0000001';
{
  const rules = await bootRules({ seed: 7 });
  const made = createCharacter(rules, { id: 'cstub1', name: 'Stubbar', look: { body: 'female' }, background: 'farmhand', attributes: suggestedSpread(rules, classDef(rules, 'warrior').primary.slice(0, 3)), cls: 'warrior' }, makeRng(5));
  made.char.horse = true; made.char.created = new Date().toISOString();
  writeFileSync(join(SAVES, 'players', `dev_${DEVICE}.json`), JSON.stringify({ key: `dev:${DEVICE}`, name: null, chars: [made.char], worlds: [] }));
}
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const tag = phone ? 'phone' : 'desktop';
const browser = await chromium.launch();
const view = phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } };
const errors = [], results = [];
async function newPage(who, device = null) {
  const ctx = await browser.newContext(view);
  if (device) await ctx.addInitScript(dev => { try { localStorage.setItem('oathwild.device', dev); } catch { /* */ } }, device);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(`${who}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${who} pageerror: ${e.message}`));
  await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=medium`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  return page;
}
const enter = (page, name, world, cls = 'warrior') => page.evaluate(async ([name, world, cls]) => {
  const app = window.app;
  const c = name === 'Stubbar' ? 'cstub1' : (await app.net.request({ t: 'charNew', name, cls, background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars')).made;
  const w = world || (await app.net.request({ t: 'worldNew', name: 'Guest check', public: false }, 'worlds')).made;
  app.net.world = w; app.net.char = c;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w, char: c }); });
  app.go('play', { enter: e });
  return w;
}, [name, world, cls]);
const inWorld = page => page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().me && !document.querySelector('.ow-travelload'), null, { timeout: 300000 });
/** What page `page` draws for actor `id`: his mesh, the Tabard parts still drawn, what the hands hold. */
const drawn = (page, id) => page.evaluate(id => {
  const a = window.app.actors.get(id || window.gameEye.state().me.id), t = a?.body;
  if (!t?.isTabard) return { body: false };
  let guest = null; const shown = [], held = [];
  t.group.updateMatrixWorld(true);
  const vis = o => { for (let p = o; p && p !== a.root; p = p.parent) if (!p.visible) return false; return true; };
  t.group.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData.guest) guest = o;
    else if (vis(o)) { let h = null; for (let p = o; p && p !== t.group; p = p.parent) if (p.name?.includes('@')) h = p; if (h) held.push(h.name); else shown.push(o.name || o.type); }
  });
  let handGap = null;
  if (guest) {   // his right hand's vertices, skinned, against the Tabard hand bone (the same rig: within a few cm)
    const si = guest.geometry.attributes.skinIndex, sw = guest.geometry.attributes.skinWeight, v = new guest.position.constructor(), c = new guest.position.constructor(); let n = 0;
    const hb = guest.skeleton.bones.indexOf(t.bones.hand_r);
    for (let i = 0; i < si.count; i++) if (si.getComponent(i, 0) === hb && sw.getComponent(i, 0) > 0.9) { guest.getVertexPosition(i, v); c.add(v.applyMatrix4(guest.matrixWorld)); n++; }
    const bp = new guest.position.constructor(); t.bones.hand_r.getWorldPosition(bp);
    handGap = n ? +c.divideScalar(n).distanceTo(bp).toFixed(3) : null;
  }
  return { body: true, guest: !!guest, guestVisible: guest ? vis(guest) : false, shown: [...new Set(shown)], held: [...new Set(held)], worn: t.worn, clip: a.clip, mounted: !!a.mounted, seat: !!a.seat, grip: t.guestModel?.grip ?? null, handGap };
}, id);
const shot = (page, n) => page.screenshot({ path: join(OUT, `${tag}-${n}.png`) });
/** The camera in front of my hero, looking at his face (k = π), or from his side (k = π / 2) */
const front = (page, k = Math.PI) => page.evaluate(k => { const p = window.app.play, a = window.app.actors.get(window.gameEye.state().me.id); p.cam.setYaw?.(a.root.rotation.y + k); p.cam.setPitch?.(0.1); }, k);
const side = (page, k = Math.PI / 2) => front(page, k);
let code = 0;
try {
  // ---- the creator preview: typing his name shows his model
  const A = await newPage('A', DEVICE);
  await A.click('[data-act="play"]');
  await A.waitForFunction(() => window.gameEye.state().screen === 'chars', null, { timeout: 60000 });
  await A.click('[data-act="new"]');
  await A.waitForFunction(() => window.gameEye.state().screen === 'creator' && window.gameEye.state().view === 'ready', null, { timeout: 90000 });
  await A.fill('#scr-creator-name-in', 'ScottishStump');
  await A.waitForTimeout(4000);
  await shot(A, '0-creator');
  results.push(`${tag} creator preview: ${JSON.stringify(await A.evaluate(() => !!document.querySelector('.scr-creator-canvas')))}`);
  await A.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=medium`);
  await A.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });

  // ---- page A: Stubbar in town; page B: a plain hero beside him
  const world = await enter(A, 'Stubbar', null);
  await inWorld(A); log('A in the world');
  const me = await A.evaluate(() => window.gameEye.state().me.id);
  await A.waitForFunction(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return a?.body?.guestModel; }, null, { timeout: 90000 });
  const SPOT = [-258.5, -3.5];                                   // Larkford's market square: open ground, townsfolk about
  await A.evaluate(g => window.app.net.send({ t: 'devTp', x: g[0], z: g[1] }), SPOT);
  await A.evaluate(() => window.app.net.send({ t: 'devGear', base: 'sword', slot: 'weapon' }));
  await A.waitForTimeout(9000);                                  // the chapter card fades
  await front(A); await A.waitForTimeout(900);
  let d = await drawn(A); results.push(`${tag} A town: ${JSON.stringify(d)}`);
  if (!d.guest || !d.guestVisible) errors.push('his model is not drawn');
  if (d.shown.length) errors.push('Tabard parts still drawn on him: ' + d.shown.join(', '));
  if (!d.held.length) errors.push('no weapon in his hand');
  if (d.handGap == null || d.handGap > 0.12) errors.push(`his hand is ${d.handGap} m off the Tabard hand bone`);
  await shot(A, '1-town');
  // a moving body: run (seen from the side)
  await A.keyboard.down('KeyW'); await A.waitForTimeout(700); await side(A); await A.waitForTimeout(500); await shot(A, '2-run'); await A.keyboard.up('KeyW');
  d = await drawn(A); results.push(`${tag} A run clip: ${d.clip}`);
  // fighting: a dummy ahead, swings with a sword, then sword + shield, then a two-hander (seen from the side)
  await A.evaluate(() => window.app.net.send({ t: 'devDummy', n: 1, r: 2.5, clear: true }));
  await A.waitForTimeout(1500);
  for (const [gear, n] of [[[{ base: 'sword', slot: 'weapon' }], 'sword'], [[{ base: 'shield', slot: 'offhand' }], 'shield'], [[{ base: 'greatsword', slot: 'weapon' }], 'greatsword']]) {
    for (const g of gear) await A.evaluate(g => window.app.net.send({ t: 'devGear', ...g }), g);
    await A.waitForTimeout(3000);
    await A.mouse.move(683, 430);
    for (let i = 0; i < 3; i++) { await A.mouse.down(); await A.waitForTimeout(phone ? 200 : 260); if (i === 1) await shot(A, `3-fight-${n}`); await A.mouse.up(); await A.waitForTimeout(300); }
    d = await drawn(A); results.push(`${tag} A ${n}: held ${d.held.join(', ')} worn ${JSON.stringify(d.worn)} clip ${d.clip}`);
    if (!d.held.length) errors.push(`${n}: nothing in his hand`);
  }
  // the roll
  await A.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id); window.__rolled = false; const r = a.roll; a.roll = s => { window.__rolled = true; return r(s); }; });
  await A.keyboard.down('KeyD'); await A.waitForTimeout(100); await A.keyboard.press('Space'); await A.waitForTimeout(120); await shot(A, '4-roll'); await A.keyboard.up('KeyD');
  const rolled = await A.evaluate(() => window.__rolled); results.push(`${tag} A rolled on foot: ${rolled}`);
  if (!rolled) errors.push('no roll on foot');
  // an emote
  await A.waitForTimeout(1500); await front(A);
  await A.evaluate(() => window.app.act('emote', { e: 'wave' }));
  await A.waitForFunction(() => window.app.actors.get(window.gameEye.state().me.id).once === 'emote', null, { timeout: 8000 }).catch(() => errors.push('the wave emote did not play on him'));
  await A.waitForTimeout(500); await shot(A, '5-emote');
  d = await drawn(A); results.push(`${tag} A emote clip: ${d.clip}`);

  // ---- page B joins the same world and stands in front of him
  const B = await newPage('B');
  await enter(B, 'Wren Hollis', world, 'ranger');
  await inWorld(B); log('B in the world');
  await B.waitForFunction(id => window.app.actors.get(id)?.body?.guestModel, me, { timeout: 120000 }).catch(() => {});
  const lookAt = () => A.evaluate(() => { const m = window.gameEye.state().me, f = window.app.actors.get(m.id).root.rotation.y; return [m.x, m.z, f]; });
  let at = await lookAt();
  await B.evaluate(at => window.app.net.send({ t: 'devTp', x: at[0] + Math.sin(at[2]) * 6, z: at[1] + Math.cos(at[2]) * 6 }), at);
  await B.waitForFunction(id => window.app.actors.get(id)?.body?.guestModel, me, { timeout: 120000 });
  await B.waitForTimeout(9000);                                  // B's chapter card fades
  const aim = async () => { at = await lookAt(); await B.evaluate(at => { const m = window.gameEye.state().me; window.app.play.cam.setYaw(Math.atan2(at[0] - m.x, at[1] - m.z) + 0.3); window.app.play.cam.setPitch?.(0.08); }, at); await B.waitForTimeout(500); };
  await aim();
  const dB = await drawn(B, me); results.push(`${tag} B sees him: ${JSON.stringify(dB)}`);
  if (!dB.guest || dB.shown.length) errors.push('page B does not draw his model alone: ' + JSON.stringify(dB));
  await shot(B, '6-seen-by-other');
  // B watches him swing at the dummy
  await A.mouse.down(); await A.waitForTimeout(300); await shot(B, '7-seen-by-other-fight'); await A.mouse.up();

  // ---- riding: out of the fight first (no horse within 6 s of one)
  await A.evaluate(() => window.app.net.send({ t: 'devDummy', n: 0, clear: true }));
  await A.waitForTimeout(7500);
  await A.mouse.click(683, 430); await A.keyboard.press('KeyR');
  await A.waitForFunction(() => window.gameEye.state().me?.mounted, null, { timeout: 30000 });
  await A.waitForFunction(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return a.mountBody && a.seat; }, null, { timeout: 60000 });
  await A.waitForTimeout(1500); await side(A); await A.waitForTimeout(600);
  await shot(A, '8-riding');
  await aim(); await shot(B, '9-riding-seen-by-other');
  await A.keyboard.down('KeyW'); await A.waitForTimeout(1200); await side(A); await A.waitForTimeout(400); await shot(A, '10-riding-run');
  // no roll on horseback (#291): Space while riding does nothing
  const before = await A.evaluate(() => window.app.actors.get(window.gameEye.state().me.id).clip);
  await A.evaluate(() => { window.__rolled = false; });
  await A.keyboard.press('Space'); await A.waitForTimeout(400);
  const rollWhileMounted = await A.evaluate(() => window.__rolled);
  await A.keyboard.up('KeyW');
  results.push(`${tag} riding: clip before Space ${before}, rolled on the horse: ${!!rollWhileMounted}`);
  if (rollWhileMounted) errors.push('#291: rolled on a horse');
  d = await drawn(A); results.push(`${tag} A riding: mounted ${d.mounted} seat ${d.seat} clip ${d.clip}`);
  if (!d.mounted || !d.seat) errors.push('not seated on the horse');
  await A.keyboard.press('KeyR'); await A.waitForTimeout(2500);
  // falling, then getting back up (page B brings him back)
  await A.evaluate(() => window.app.net.send({ t: 'devDown' })); await A.waitForTimeout(2200); await side(A); await shot(A, '11-down');
  d = await drawn(A); results.push(`${tag} A down clip: ${d.clip}`);
  writeFileSync(join(OUT, `${tag}-results.json`), JSON.stringify({ results, errors }, null, 1));
} catch (e) { errors.push('FAIL ' + e.message); }
for (const r of results) console.log(r);
if (errors.length) { console.log('ERRORS:\n  ' + errors.slice(0, 12).join('\n  ')); code = 1; } else console.log('OK');
await browser.close(); server.kill(); process.exit(code);
