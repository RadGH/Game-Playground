// O14a (2026-12-06): Larkford's named people dressed by their job (js/game/npc-dress.js → Tabard js/trades.js), in a real
// browser, desktop + phone, on this tree's world server with a throw-away saves folder. A fresh hero walks (devTp) to the
// smithy, the inn and the Watch; each person's drawn body must wear what npcClothes says (the Blacksmith's apron, the
// Innkeeper's, the Minstrel's doublet), the Watch captain her armour, and the same person must wear the same on both
// devices. Screenshots shots/townsfolk-dress/. Zero errors.
//   node prototypes/oathwild/tests/ui/townsfolk-dress.mjs [--base http://localhost:8401]   (page server 8401; own world server on 8662)
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { bootRules } from '../../js/rules/boot.js';
import { createCharacter } from '../../js/rules/levels.js';
import { suggestedSpread } from '../../js/rules/attributes.js';
import { classDef } from '../../js/rules/classes.js';
import { makeRng } from '../../js/rules/farhold.js';
import { npcClothes } from '../../js/game/npc-dress.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const GAME = fileURLToPath(new URL('../../', import.meta.url));
const J = p => JSON.parse(readFileSync(join(GAME, p), 'utf8'));
const NPCS = J('data/npcs.json').npcs, W = J('../../avatar-3d/tabard/data/trades.json'), I = J('../../avatar-3d/tabard/data/items.json');
const OUT = join(GAME, 'shots', 'townsfolk-dress'); mkdirSync(OUT, { recursive: true });
const SAVES = join(tmpdir(), 'oathwild-townsfolk-dress'); rmSync(SAVES, { recursive: true, force: true }); mkdirSync(join(SAVES, 'players'), { recursive: true });
const DEVICE = 'townsfolk-dress-00001', PORT = 8662;
const rules = await bootRules({ seed: 7 });
const made = createCharacter(rules, { id: 'ctown1', name: 'Tess Cobb', look: { body: 'female' }, background: 'farmhand', attributes: suggestedSpread(rules, classDef(rules, 'warrior').primary.slice(0, 3)), cls: 'warrior' }, makeRng(5));
made.char.created = new Date().toISOString();
const server = spawn(process.execPath, [join(GAME, 'server', 'main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--build', 'dev', '--saves', SAVES], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; server.stdout.on('data', d => { serverLog += d; }); server.stderr.on('data', d => { serverLog += d; });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start: ' + serverLog.slice(-400))), 90000); const iv = setInterval(() => { if (/ on ws:\/\//.test(serverLog)) { clearTimeout(t); clearInterval(iv); res(); } }, 200); });

// stops: where the hero stands, who must be drawn there, where the camera looks
const STOPS = [
  { name: 'smithy', who: ['smith_ulla', 'captain_edda'] },
  { name: 'inn', who: ['innkeeper_josse', 'lark_minstrel', 'merchant_pell'] },
  { name: 'elder', who: ['elder_maren', 'magister_oriel'] },
];
const want = id => { const c = npcClothes({ ...NPCS[id], id }, W, I); return c ? JSON.stringify(c) : null; };

const browser = await chromium.launch();
const lines = []; let bad = 0; const seen = {};
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  writeFileSync(join(SAVES, 'players', `dev_${DEVICE}.json`), JSON.stringify({ key: `dev:${DEVICE}`, name: null, chars: [made.char], worlds: [] }));
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(dev => { try { localStorage.setItem('oathwild.device', dev); } catch { /* */ } }, DEVICE);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!/:8600\/api\//.test(r.url())) errors.push('request failed: ' + r.url()); });
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 90000 });
  const tap = s => (phone ? page.locator(s).first().tap() : page.locator(s).first().click());
  try {
    await page.goto(`${base}/prototypes/oathwild/?server=${encodeURIComponent(`ws://localhost:${PORT}/ws`)}&quality=medium`);
    await screen('title'); await tap('[data-act="play"]'); await screen('chars');
    await tap('[data-act="play"]'); await screen('worlds');
    await tap('[data-act="new"]'); await page.waitForSelector('[data-make]'); await tap('[data-make]');
    await screen('play');
    await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
    for (const stop of STOPS) {
      const at = await page.evaluate(id => { const n = window.app.W.book.npcs[id]; return n?.at; }, stop.who[0]);
      await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x: x + 3, z: z + 3 }), at);
      // every person of this stop drawn with a Tabard body
      await page.waitForFunction(ids => ids.every(id => window.app.actors.get('npc:' + id)?.body?.isTabard), stop.who, { timeout: 90000 }).catch(() => {});
      const got = await page.evaluate(ids => Object.fromEntries(ids.map(id => { const a = window.app.actors.get('npc:' + id); return [id, a?.body?.isTabard ? a.gearKey : null]; })), stop.who);
      // face the first person: the camera's forward is (sin yaw, cos yaw)
      // (the person's drawn spot: towns can move people from npcs.json's at); the hero steps 3 m off them, the camera behind the hero
      const p = await page.evaluate(id => { const a = window.app.actors.get('npc:' + id); return a ? [a.root.position.x, a.root.position.z] : null; }, stop.who[0]) || at;
      await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x: x + 2.4, z: z + 2.4 }), p);
      await page.waitForTimeout(1500);
      await page.evaluate(([x, z]) => { const c = window.app.play.cam; const me = window.gameEye.state().me; c.setYaw(Math.atan2(x - me.x, z - me.z)); c.state.pitch = 0.1; c.state.wantDist = 3.2; c.state.dist = 3.2; }, p);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: join(OUT, `o14_${tag}-${stop.name}.png`) });
      for (const id of stop.who) {
        const w = want(id), g = got[id];
        const ok = g && (w ? g === w : !/trade_|town_/.test(g));
        lines.push(`${tag} ${stop.name}: ${id} ${g ? (w ? 'job clothes' : 'armour') : 'NOT DRAWN'} → ${ok ? 'OK' : 'WRONG ' + (g || '').slice(0, 160)}`);
        if (!ok) errors.push(`${id}: wrong clothes`);
        if (g) { if (seen[id] && seen[id] !== g) errors.push(`${id}: not the same clothes on both devices`); seen[id] = g; }
      }
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 0) errors.push(`sideways scroll ${wide}px`);
  } catch (e) { errors.push('FAILED ' + e.message); await page.screenshot({ path: join(OUT, `o14_${tag}-fail.png`) }).catch(() => {}); }
  lines.push(`${tag}: ${errors.length} console errors / failures`); for (const e of errors.slice(0, 8)) lines.push('   ' + e.slice(0, 300));
  bad += errors.length; await ctx.close();
}
await browser.close(); server.kill();
console.log(lines.join('\n'));
process.exit(bad ? 1 : 0);
