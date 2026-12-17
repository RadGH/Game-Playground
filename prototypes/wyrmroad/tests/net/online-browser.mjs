#!/usr/bin/env node
// Two real browsers play online through the real play screen: a desktop host and a phone guest who joins with the
// ?code= link. Needs the dev page server (8401) and the dev room server (tools/game-servers.sh start wyrmroad-dev).
//   node prototypes/wyrmroad/tests/net/online-browser.mjs [http://localhost:8401]
// (Windows, R10: start the dev room server by hand — `node prototypes/wyrmroad/server/main.mjs --port 8641` — and stop it after.)
// Checks: both reach the play screen with two heroes, the host's keys move the host's hero on BOTH screens, the guest's
// stick moves the guest's hero, the guest's FOUR BUTTONS (R10: Light, Heavy, Defend, Spell — tapped on the phone) each
// start their move and both screens see it, zero console errors. Shots land in tests/shots/online/.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { newHero, freshSave, SAVE_KEY } from '../../js/save.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] || 'http://localhost:8401';
const URL0 = `${BASE}/prototypes/wyrmroad/`;
const SHOTS = resolve(HERE, '../shots/online'); mkdirSync(SHOTS, { recursive: true });
const D = resolve(HERE, '../../data');
const data = Object.fromEntries(['classes', 'enemies', 'chapters', 'items', 'story', 'acts'].map(k => [k, JSON.parse(readFileSync(`${D}/${k}.json`, 'utf8'))]));
data.storyActs = JSON.parse(readFileSync(`${D}/story-acts.json`, 'utf8'));
(await import('../../js/sim/route.js')).mergeActs(data);
const saveWith = (name, cls) => { const s = freshSave(); const h = newHero(data, { name, cls }); s.heroes.push(h); s.lastHero = h.id; s.playedAt = Date.now(); return JSON.stringify(s); };

const errors = [];
const fail = m => { console.error('FAIL', m); process.exitCode = 1; };
const ok = m => console.log('ok  ', m);
const browser = await chromium.launch();
async function open(name, cls, viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  await ctx.addInitScript(([k, v]) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } } catch { /* fine */ } }, [SAVE_KEY, saveWith(name, cls)]);
 
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  return page;
}
const state = p => p.evaluate(() => window.gameEye?.state?.() || null);
async function until(p, fn, what, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const s = await state(p); if (s && fn(s)) return s; await p.waitForTimeout(250); }
  throw new Error(`timed out: ${what} (last ${JSON.stringify(await state(p))?.slice(0, 300)})`);
}
const click = async (p, sel) => { const b = p.locator(sel).first(); await b.waitFor({ state: 'visible', timeout: 20000 }); await b.click(); };

try {
  const host = await open('Hostia', 'vanguard', { width: 1280, height: 720 }, false);
  const guest = await open('Guesto', 'arcanist', { width: 402, height: 780 }, true);
  await host.goto(URL0); await click(host, '[data-act="online"]');
  await click(host, '[data-act="host"]');
  const roomCode = await host.waitForFunction(() => (document.body.innerHTML.match(/\?code=([A-Z]{4})/) || [])[1] || null, null, { timeout: 20000 }).then(h => h.jsonValue());
  ok(`room ${roomCode}`);
  await guest.goto(`${URL0}?code=${roomCode}`);
  // the guest page loads its 3D street first (~8 s in headless software GL), then joins: wait for that, not a fixed time
  await guest.waitForSelector('.wo-room', { timeout: 40000 });
  await host.waitForFunction(() => document.querySelectorAll('.wo-seat:not(.wo-seat-open)').length >= 2, null, { timeout: 10000 })
    .then(() => ok('the host sees the guest join')).catch(() => fail("the host's list never showed the guest"));
  await host.screenshot({ path: `${SHOTS}/host-room.png` }); await guest.screenshot({ path: `${SHOTS}/guest-room.png` });
  // both ready (the guest first so the host's button becomes Start)
  await click(guest, '[data-act="go"]'); await host.waitForTimeout(800);
  await click(host, '[data-act="go"]'); await host.waitForTimeout(800);
  const goBtn = host.locator('[data-act="go"]');
  if (await goBtn.isVisible().catch(() => false)) await goBtn.click().catch(() => {});
  // the intro scene is staged in the street (js/render/stage.js) on every device: the party walks on, then skip on both
  for (const [p, who] of [[host, 'host'], [guest, 'guest']]) {
    const cast = await p.waitForFunction(() => window.app?.storyStage?.acting && window.app.storyStage.cast(), null, { timeout: 30000 })
      .then(h => h.jsonValue()).catch(() => null);
    if (cast && cast.filter(c => c.built).length >= 2) ok(`${who}: the intro scene is staged (${cast.length} on stage)`);
    else fail(`${who}: the online intro scene has no staged cast`);
    await p.screenshot({ path: `${SHOTS}/${who}-scene.png` });
  }
  // the intro scene: skip on both
  for (const p of [host, guest]) { await p.waitForTimeout(1500); const sk = p.locator('[data-act="skip"]'); if (await sk.isVisible().catch(() => false)) await sk.click(); }
  const hs = await until(host, s => s.screen === 'play' && (s.players?.length || 0) >= 2, 'host on the play screen with 2 heroes', 60000);
  const gs = await until(guest, s => s.screen === 'play' && (s.players?.length || 0) >= 2, 'guest on the play screen with 2 heroes', 60000);
  ok(`both playing: ${hs.players.map(h => h.name).join(' + ')}`);
  // R10: every hero drawn with its real body on both screens (never left on the stand-in capsule); anything still on one is listed
  for (const [p, who] of [[host, 'host'], [guest, 'guest']]) {
    const res = await p.waitForFunction(() => { const A = [...(window.app.view.actors?.actors?.values() || [])]; const heroes = A.filter(a => a.hero); return heroes.length >= 2 && heroes.every(a => a.body && a.body.kind !== 'stand') ? true : null; }, null, { timeout: 45000 }).then(() => true).catch(() => false);
    const stand = await p.evaluate(() => [...window.app.view.actors.actors.values()].filter(a => !a.body || a.body.kind === 'stand').map(a => `${a.id}:${a.side}:${a.kind || a.e?.speaker || a.e?.who || ''}`));
    if (res) ok(`${who}: both heroes drawn with their own bodies`); else fail(`${who}: a hero is still a stand-in capsule`);
    if (stand.length) console.log(`  note ${who}: still on a stand-in: ${stand.join(', ')}`);
  }
  const hx = s => s.players.find(h => h.name === 'Hostia')?.x, gx = s => s.players.find(h => h.name === 'Guesto')?.x;
  const h0 = hx(await state(host));
  await host.keyboard.down('KeyD'); await host.waitForTimeout(1500); await host.keyboard.up('KeyD');
  await host.waitForTimeout(500);
  const h1h = hx(await state(host)), h1g = hx(await state(guest));
  if (h1h > h0 + 2) ok(`host walked right on the host screen (${h0?.toFixed(1)} → ${h1h?.toFixed(1)})`); else fail(`host did not move (${h0} → ${h1h})`);
  if (Math.abs(h1g - h1h) < 1.0) ok(`the guest sees the host in the same place (${h1g?.toFixed(1)})`); else fail(`guest sees host at ${h1g}, host at ${h1h}`);
  // guest: drag the touch stick right
  const g0 = gx(await state(guest));
  const stick = guest.locator('.wr-stick, [data-stick], .stick').first();
  const box = await stick.boundingBox().catch(() => null);
  if (!box) fail('no touch stick on the guest phone');
  else {
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const cdp = await guest.context().newCDPSession(guest);
    const tp = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: cy, id: 1 }] });
    await tp('touchStart', cx); for (let i = 1; i <= 6; i++) { await tp('touchMove', cx + i * 8); await guest.waitForTimeout(30); }
    await guest.waitForTimeout(1500); await tp('touchEnd', cx);
    await guest.waitForTimeout(500);
    const g1 = gx(await state(guest)), g1h = gx(await state(host));
    if (g1 > g0 + 1.5) ok(`guest walked right with the stick (${g0?.toFixed(1)} → ${g1?.toFixed(1)})`); else fail(`guest did not move (${g0} → ${g1})`);
    if (Math.abs(g1 - g1h) < 1.0) ok('the host sees the guest in the same place'); else fail(`host sees guest at ${g1h}, guest at ${g1}`);
  }
  // R10: the phone guest plays with the four buttons; each move must start (a 'move' event of its kind for the guest's
  // hero) and the host's screen must see it too
  for (const p of [host, guest]) await p.evaluate(() => { window.__mv = []; const v = window.app.view, h = v.handle.bind(v); v.handle = evs => { for (const e of evs || []) if (e.type === 'move') window.__mv.push([e.id, e.kind || e.anim]); return h(evs); }; });
  const gid = await guest.evaluate(() => window.app.session?.G?.heroes.find(h => h.name === 'Guesto')?.id);
  const tapBtn = async (sel, after) => { const b = guest.locator(sel).first(); await b.waitFor({ state: 'visible', timeout: 10000 }); await b.tap(); await guest.waitForTimeout(after); };
  await tapBtn('.wr-tb-attack', 700);
  await tapBtn('.wr-tb-heavy', 1300);
  await tapBtn('.wr-tb-defend', 1000);
  await guest.waitForSelector('.wr-tb-spell:not(.wr-tb-off)', { timeout: 20000 }).catch(() => {});
  await tapBtn('.wr-tb-spell', 1500);
  await guest.screenshot({ path: `${SHOTS}/guest-four-buttons.png` }); await host.screenshot({ path: `${SHOTS}/host-sees-guest-buttons.png` });
  for (const [p, who] of [[guest, 'guest'], [host, 'host']]) {
    const kinds = new Set((await p.evaluate(() => window.__mv)).filter(([id]) => id === gid).map(([, k]) => k));
    for (const [k, name] of [['combo', 'Light'], ['heavy', 'Heavy'], ['dodge', 'Defend (dodge)'], ['spell', 'Spell']])
      if (kinds.has(k)) ok(`${who} screen: the guest's ${name} button started its move`); else fail(`${who} screen: no ${name} move from the guest (saw ${[...kinds].join(', ') || 'nothing'})`);
  }
  // fight a little: host swings
  for (let i = 0; i < 8; i++) { await host.keyboard.press('KeyJ'); await host.waitForTimeout(250); }
  await host.screenshot({ path: `${SHOTS}/host-play.png` }); await guest.screenshot({ path: `${SHOTS}/guest-play.png` });
  ok('shots in tests/shots/online/');
} catch (e) { fail(e.message); }
await browser.close();
if (errors.length) { fail(`${errors.length} console errors`); for (const e of errors.slice(0, 10)) console.error('  ', e); } else ok('zero console errors');
