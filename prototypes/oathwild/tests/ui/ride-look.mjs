// Rider on the saddle + saved look in a real browser (2026-12-03). Seeds a hero who owns a horse and carries a banner
// (saved Tabard look preset) into a throw-away saves folder, starts this tree's world server on it, then on desktop and
// phone: the creator's "My saved look" (the shared traveller), the character list, the world, mount with R, and measures
// how far the sitting rider's pelvis is from the saddle point on the horse's back (Fauna Kit attachRider). Screenshots
// in shots/ride/. Zero console errors.
//   node prototypes/oathwild/tests/ui/ride-look.mjs [--base http://localhost:8401]   (page server 8401 up; starts its own world server on 8661)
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
import { lookFromPreset } from '../../js/game/tabard-look.js';
import { normalizePreset, presetJSON } from '../../../../avatar-3d/tabard/js/preset.js';
import { generateBanner } from '../../../../avatar-3d/tabard/js/banner.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(GAME, 'shots', 'ride'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-ride-check'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const DEVICE = 'ride-check-00000001';

// ---- the hero: a warrior with a horse, wearing the traveller's look + banner
const TRAVELLER = normalizePreset({ format: 'tabard-look', v: 2, name: 'Wren', body: 'female', skin: '#c98e66',
  face: { eyes: 'sharp', eyeColor: '#4a7a4a', brows: 'arched', marks: 'freckles', beard: 'none' }, hair: { id: 'long_braid', color: '#8a3a20' },
  slots: { chest: { item: 'hauberk_ironlink' } }, banner: generateBanner('Wren of Larkford'), bannerOn: ['offhand', 'back', 'tabard', 'chest'] });
const rules = await bootRules({ seed: 7 });
const look = lookFromPreset(TRAVELLER);
const made = createCharacter(rules, { id: 'cride1', name: 'Wren', look, background: 'farmhand', attributes: suggestedSpread(rules, classDef(rules, 'warrior').primary.slice(0, 3)), cls: 'warrior' }, makeRng(5));
made.char.horse = true; made.char.preset = JSON.parse(presetJSON(TRAVELLER)); made.char.created = new Date().toISOString();
writeFileSync(join(SAVES, 'players', `dev_${DEVICE}.json`), JSON.stringify({ key: `dev:${DEVICE}`, name: null, chars: [made.char], worlds: [] }));

const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', '8661', '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

const browser = await chromium.launch();
const results = [];
let failed = 0;
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(([dev, t]) => { try { localStorage.setItem('oathwild.device', dev); localStorage.setItem('tabard.look', t); } catch { /* */ } }, [DEVICE, presetJSON(TRAVELLER)]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });   // failed files: requestfailed below names them
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });   // the account service (8600) is not run on this PC
  const shot = n => page.screenshot({ path: join(OUT, `${tag}-${n}.png`) });
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  try {
    await page.goto(`${base}/prototypes/oathwild/`);
    await screen('title'); await tap('[data-act="play"]'); await screen('chars');
    // the creator offers the traveller
    await tap('[data-act="new"]'); await screen('creator');
    await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 90000 });
    await tap('[data-act="traveller"]'); await page.waitForTimeout(2500);
    const cr = await page.evaluate(() => ({ name: document.querySelector('#scr-creator-name-in')?.value, msg: document.querySelector('.scr-creator-msg')?.textContent }));
    results.push(`${tag} creator: name "${cr.name}", note "${cr.msg}"`);
    if (cr.name !== 'Wren') errors.push('creator did not load the traveller name');
    await shot('1-creator-traveller');
    await tap('[data-back]'); await screen('chars'); await page.waitForTimeout(2500); await shot('2-chars');
    await tap('[data-act="play"]'); await screen('worlds');
    await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
    await screen('play');
    await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 60000 });
    await page.waitForFunction(() => { const s = window.gameEye.state(); const a = window.app.actors.get(s.me.id); return a?.body?.isTabard; }, null, { timeout: 60000 });
    await page.waitForTimeout(3000); await shot('3-world');
    const banner = await page.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return !!a.body.banner; });
    results.push(`${tag} world: hero banner ${banner ? 'shown' : 'MISSING'}`);
    if (!banner) errors.push('no banner on the hero in the world');
    // mount
    if (!phone) { await page.mouse.click(640, 400); await page.keyboard.press('KeyR'); }
    else await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' })); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR', key: 'r' })), 120); });
    await page.waitForFunction(() => window.gameEye.state().me?.mounted, null, { timeout: 20000 });
    await page.waitForFunction(() => { const a = window.app.actors.get(window.gameEye.state().me.id); return a.mountBody && a.seat; }, null, { timeout: 60000 });
    const sample = () => page.evaluate(() => {
      const a = window.app.actors.get(window.gameEye.state().me.id);
      let pel = null; a.body.group.traverse(o => { if (!pel && o.isBone && o.name === 'pelvis') pel = o; });
      const P = pel.getWorldPosition(a.seat.seatWorld.clone()), S = a.seat.seatWorld;
      let sp = null; a.mountBody.group.traverse(o => { if (!sp && o.isBone && o.name === 'spine_2') sp = o; });
      const B = sp ? sp.getWorldPosition(S.clone()) : null;
      return { off: P.distanceTo(S), dy: P.y - S.y, aboveSpine: B ? P.y - B.y : null, bone: !!a.seat.bone };
    });
    await page.waitForTimeout(1500);
    const still = await sample();
    // ride forward a little
    if (!phone) { await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); }
    const moving = await sample();
    await shot('4-riding');
    if (!phone) await page.keyboard.up('KeyW');
    await page.waitForTimeout(800);
    // a side look at the rider: turn the camera by moving the hero's actor root view (screenshot as the player sees it)
    await shot('5-mounted');
    // side views straight from the renderer: the old fixed seat (before) and the saddle seat (after)
    const side = old => page.evaluate(old => {
      const a = window.app.actors.get(window.gameEye.state().me.id), V = window.app.view, r = a.body.group;
      const keep = [r.position.clone(), r.quaternion.clone()];
      if (old) { const S = a.mountSeat || [0, 0.875, 0.5]; r.position.set(S[0] || 0, (S[1] || 0.875) * 0.98, (S[2] || 0.5) * 0.4); r.quaternion.identity(); r.updateMatrixWorld(true); }
      const c = V.camera.clone(), p = a.root.position, q = a.root.getWorldQuaternion(c.quaternion.clone());
      const right = c.position.clone().set(1, 0, 0).applyQuaternion(q);
      c.position.set(p.x - right.x * 3.6, p.y + 1.5, p.z - right.z * 3.6); c.lookAt(p.x, p.y + 1.3, p.z); c.updateMatrixWorld(true);
      V.renderer.render(V.scene, c);
      const url = V.renderer.domElement.toDataURL('image/png');
      r.position.copy(keep[0]); r.quaternion.copy(keep[1]); r.updateMatrixWorld(true);
      return url;
    }, old);
    for (const [n, old] of [['6-side-old-seat', true], ['7-side-saddle', false]]) writeFileSync(join(OUT, `${tag}-${n}.png`), Buffer.from((await side(old)).split(',')[1], 'base64'));
    const f = v => (v == null ? '-' : (v * 100).toFixed(1) + ' cm');
    results.push(`${tag} mounted: saddle bone ${still.bone ? 'found' : 'MISSING'}; pelvis off the saddle point still ${f(still.off)} (${f(still.dy)} up), riding ${f(moving.off)}; pelvis above the spine_2 bone ${f(still.aboveSpine)}`);
    if (!still.bone || still.off > 0.12 || moving.off > 0.12) errors.push('the rider is not on the saddle');
  } catch (e) { errors.push('FAILED ' + e.message); await shot('fail').catch(() => {}); }
  results.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 10)) results.push('   ' + e.slice(0, 300));
  failed += errors.length;
  await ctx.close();
}
await browser.close();
server.kill();
console.log(results.join('\n'));
process.exit(failed ? 1 : 0);
