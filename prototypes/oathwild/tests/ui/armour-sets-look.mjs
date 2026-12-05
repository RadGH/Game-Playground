// Named armour sets in a real browser (Tabard F9, 2026-12-03). Seeds two level-7 heroes into a throw-away saves folder,
// starts this tree's world server on it, then on desktop and phone: the hero equips set pieces from the bag through the
// game's own Equip action (the server checks level and training), and the hero in the world is checked for the set's
// Tabard pieces — the warrior in Highmoor (plate), Stonereach (mail) and Bellflower (cloth), the ranger in Nightjar
// (leather) with a bow and a quiver, who also shoots (the quiver stays on the back through the attack). Front and back
// renders of each in shots/armour-sets/. Zero console errors.
// --mid: the four mid-game sets (Tabard O5, 2026-12-04) instead — the warrior in Ironoak (plate), Hawkridge (mail) and
// Lanternwick (cloth), the ranger in Duskhound (leather); renders in shots/armour-sets-mid/.
// --end: the four endgame sets (Tabard O7, 2026-12-05) on level-10 heroes — the warrior in Goldmane (plate), Gryphonmark
// (mail) and Glasswing (cloth), the ranger in Drakehide (leather); renders in shots/armour-sets-end/.
//   node prototypes/oathwild/tests/ui/armour-sets-look.mjs [--base http://localhost:8401] [--mid | --end]   (page server 8401 up; starts its own world server on 8669)
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { bootRules } from '../../js/rules/boot.js';
import { buildCharacter } from '../../js/rules/hero-ai.js';
import { makeRng } from '../../js/rules/farhold.js';
import { tabardItems } from '../../js/game/gear.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const MID = process.argv.includes('--mid'), END = process.argv.includes('--end');
const LV = END ? 10 : 7;
const OUT = join(GAME, 'shots', END ? 'armour-sets-end' : MID ? 'armour-sets-mid' : 'armour-sets'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-sets-check'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const rules = await bootRules({ seed: 7 });
const PIECES = ['helm', 'chest', 'gauntlets', 'legs', 'boots'];

function hero(cls, id, sets) {
  const c = buildCharacter(rules, Array(LV).fill(cls), { seed: 3, id, name: cls === 'warrior' ? 'Brannoc' : 'Ysolde' });
  const rng = makeRng(9);
  c.bag = c.bag || [];
  for (const set of sets) for (const p of PIECES) {
    const it = rules.rpg.loot.generate(`${set}_${p}`, 'magic', 'medium', { rng, ilvl: LV, level: LV });
    it.id = `t_${set}_${p}`; c.bag.push(it);
  }
  c.created = new Date().toISOString();
  return c;
}
const HEROES = [
  { cls: 'warrior', dev: 'sets-check-warrior01', sets: END ? ['goldmane', 'gryphonmark', 'glasswing'] : MID ? ['ironoak', 'hawkridge', 'lanternwick'] : ['highmoor', 'stonereach', 'bellflower'] },
  { cls: 'ranger', dev: 'sets-check-ranger001', sets: END ? ['drakehide'] : MID ? ['duskhound'] : ['nightjar'] },
];
for (const h of HEROES) {
  h.char = hero(h.cls, `c_${h.cls}`, h.sets);
  writeFileSync(join(SAVES, 'players', `dev_${h.dev}.json`), JSON.stringify({ key: `dev:${h.dev}`, name: null, chars: [h.char], worlds: [] }));
}

const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', '8669', '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

const browser = await chromium.launch();
const results = [];
let failed = 0;
for (const phone of [false, true]) for (const h of HEROES) {
  const tag = `${phone ? 'phone' : 'desktop'}-${h.cls}`;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(dev => { try { localStorage.setItem('oathwild.device', dev); } catch { /* */ } }, h.dev);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  // a render of the hero from the front (or back) straight from the game's renderer
  const render = (name, back = false) => page.evaluate(back => {
    const a = window.app.actors.get(window.gameEye.state().me.id), V = window.app.view;
    const c = V.camera.clone(), p = a.root.position, q = a.root.getWorldQuaternion(c.quaternion.clone());
    const fwd = c.position.clone().set(0, 0, 1).applyQuaternion(q), s = back ? -1 : 1;
    c.position.set(p.x + fwd.x * 3.1 * s, p.y + 1.35, p.z + fwd.z * 3.1 * s); c.lookAt(p.x, p.y + 1.0, p.z); c.updateMatrixWorld(true);
    V.renderer.render(V.scene, c);
    return V.renderer.domElement.toDataURL('image/png');
  }, back).then(url => writeFileSync(join(OUT, `${tag}-${name}.png`), Buffer.from(url.split(',')[1], 'base64')));
  const worn = () => page.evaluate(() => Object.values(window.app.actors.get(window.gameEye.state().me.id).body.worn || {}));
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=ws://127.0.0.1:8669/ws`);
    await screen('title'); await tap('[data-act="play"]'); await screen('chars');
    await tap('[data-act="play"]'); await screen('worlds');
    await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
    await screen('play');
    await page.waitForFunction(() => { const s = window.gameEye.state(); const a = s.me && window.app.actors.get(s.me.id); return a?.body?.isTabard; }, null, { timeout: 90000 });
    await page.waitForTimeout(2500);
    for (const set of h.sets) {
      for (const p of PIECES) await page.evaluate(id => window.app.act('equip', { item: id }), `t_${set}_${p}`);
      // what the server says is worn, then what the hero draws
      await page.waitForFunction(set => { const g = window.gameEye.state().me?.gear || window.app.me?.gear; return !g || Object.values(g).filter(x => (x?.b || x?.baseKey || '').startsWith(set + '_')).length >= 5; }, set, { timeout: 15000 }).catch(() => {});
      const want = tabardItems(rules, { gear: Object.fromEntries(PIECES.map(p => { const it = h.char.bag.find(x => x.id === `t_${set}_${p}`); return [it.slot, it]; })) });
      let got = [];
      for (let i = 0; i < 40; i++) { got = await worn(); if (want.every(id => got.includes(id))) break; await page.waitForTimeout(500); }
      const missing = want.filter(id => !got.includes(id));
      results.push(`${tag} ${set}: ${missing.length ? 'MISSING ' + missing.join(', ') : 'all ' + want.length + ' Tabard pieces drawn'}`);
      if (missing.length) errors.push(`${set}: not drawn ${missing.join(', ')}`);
      await page.waitForTimeout(800);
      await render(`${set}-front`); await render(`${set}-back`, true);
    }
    await page.screenshot({ path: join(OUT, `${tag}-screen.png`) });
    if (h.cls === 'ranger') {
      // the quiver beside the bow: at the hip while the bow is put away, on the back from the shot on (the hero takes the
      // bow out), never left in the air
      const quiverOn = () => page.evaluate(() => { const a = window.app.actors.get(window.gameEye.state().me.id); let q = null; a.body.group.traverse(o => { if (!q && /quiver/.test(o.name)) q = o; }); if (!q) return null; const p = q.getWorldPosition(q.position.clone()); const r = a.root.position; return { y: +(p.y - r.y).toFixed(2), d: +Math.hypot(p.x - r.x, p.z - r.z).toFixed(2), visible: q.visible }; });
      const before = await quiverOn();
      if (!phone) { await page.mouse.click(640, 400); await page.mouse.down(); await page.waitForTimeout(350); await render('shot-draw', true); await page.mouse.up(); }
      else { const b = page.locator('[data-tb="attack"]').first(); await b.dispatchEvent('pointerdown', { pointerId: 7, isPrimary: true }); await page.waitForTimeout(350); await render('shot-draw', true); await b.dispatchEvent('pointerup', { pointerId: 7 }); }   // the touch Attack button
      const during = await quiverOn();
      await page.waitForTimeout(900); const after = await quiverOn();
      results.push(`${tag} quiver: before ${JSON.stringify(before)}, during the shot ${JSON.stringify(during)}, after ${JSON.stringify(after)}`);
      if (!before || !during || !during.visible || during.y < 1.0 || during.d > 0.6 || before.d > 0.6) errors.push('quiver not on the back during the shot');
    }
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `${tag}-fail.png`) }).catch(() => {}); }
  results.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 10)) results.push('   ' + e.slice(0, 300));
  failed += errors.length;
  await ctx.close();
}
await browser.close();
server.kill();
console.log(results.join('\n'));
console.log(failed ? `FAILED (${failed})` : 'armour sets drawn on desktop and phone, no errors');
process.exit(failed ? 1 : 0);
