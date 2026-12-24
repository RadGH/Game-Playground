// Deepmark round D14 — fresh eyes. Plays the game the way a new player would, with REAL input only (mouse clicks and keys
// on desktop, taps on a phone), and takes a picture at every step for a person (or Claude) to look at. It asserts little:
// its job is the pictures in shots/d14/eyes/ and the notes in shots/d14/eyes/<dev>-<part>.json. The hero is kept between
// parts in a saved browser state (--state <file>), so a part can pick up where the last one stopped.
//   node prototypes/deepmark/tests/d14-eyes.mjs --dev desktop|phone --part open|town|cellar|... [--state file] [--cls warrior]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const arg = (k, d) => (args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : d);
const dev = arg('dev', 'desktop'), part = arg('part', 'open'), cls = arg('cls', 'warrior');
const OUT = fileURLToPath(new URL(`../shots/${arg('out', 'd14/eyes')}/`, import.meta.url));   // (round D15: --out d15/eyes) mkdirSync(OUT, { recursive: true });
const STATE = arg('state', `${OUT}.state-${dev}.json`);
const DEV = {
  desktop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = arg('base', 'http://localhost:8401/prototypes/deepmark/index.html');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...DEV[dev], ...(existsSync(STATE) && part !== 'open' ? { storageState: STATE } : {}) });
const page = await ctx.newPage();
const errors = [], notes = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
let n = 0;
const shot = async name => { const f = `${dev}-${part}-${String(++n).padStart(2, '0')}-${name}.png`; await page.screenshot({ path: OUT + f }); return f; };
const note = (k, v) => { notes.push({ k, v }); console.log(dev, part, k, typeof v === 'string' ? v : JSON.stringify(v)); };
const wait = ms => page.waitForTimeout(ms);
const st = () => page.evaluate(() => window.gameEye?.state());
const P = fn => page.evaluate(fn);
const W = DEV[dev].viewport.width, H = DEV[dev].viewport.height;
const phone = dev === 'phone';

// ---- what a player's eyes and hands can do
const hero = () => P(() => { const p = window.deepmark.play; return p && { x: p.hero.x, z: p.hero.z, hp: p.hero.hp, maxHp: p.hero.maxHp, mp: p.hero.mp, level: p.char.level, dead: !!p.S.dead }; });
const proj = (x, z) => page.evaluate(([x, z]) => { const p = window.deepmark.play; const y = p.walk?.y ? p.walk.y(x, z) : 0; return p.cam.project(x, Number.isFinite(y) ? y : 0, z); }, [x, z]);
/** A tap / click on the screen at a world point (pulled inside the play area, off the HUD). */
async function pressWorld(x, z, opts = {}) {
  const h = await hero(); let s = await proj(x, z);
  const cx = W / 2, cy = H * 0.45, lim = { l: phone ? 60 : 140, r: W - (phone ? 60 : 140), t: phone ? 150 : 120, b: H - (phone ? 300 : 190) };
  if (s.x < lim.l || s.x > lim.r || s.y < lim.t || s.y > lim.b || !s.on) {
    const hs = await proj(h.x, h.z); let dx = s.x - hs.x, dy = s.y - hs.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    let k = Math.min(phone ? 150 : 260, l); s = { x: hs.x + dx * k, y: hs.y + dy * k };
    s.x = Math.max(lim.l, Math.min(lim.r, s.x)); s.y = Math.max(lim.t, Math.min(lim.b, s.y));
  }
  if (phone) await page.touchscreen.tap(s.x, s.y); else await page.mouse.click(s.x, s.y, opts);
  return s;
}
/** Walk to a world point the way a player does: keep clicking / tapping towards it. */
async function walkTo(x, z, r = 1.5, secs = 40) {
  const t0 = Date.now(); let last = null, stuck = 0;
  while (Date.now() - t0 < secs * 1000) {
    const h = await hero(); if (!h) return false;
    const d = Math.hypot(h.x - x, h.z - z); if (d <= r) return true;
    if (last && Math.hypot(h.x - last.x, h.z - last.z) < 0.15) stuck++; else stuck = 0;
    last = h;
    if (stuck > 8) { note('stuck', { at: [h.x, h.z], to: [x, z], d }); return false; }
    await pressWorld(x, z); await wait(450);
  }
  return false;
}
const spots = () => P(() => window.deepmark.play.place.spots?.map(s => ({ id: s.id, name: s.name, x: s.x, z: s.z, r: s.r })) || []);
const npcs = () => P(() => { const p = window.deepmark.play; const out = []; for (const [id, a] of window.deepmark.rk.actors.entries?.() || []) if (String(id).startsWith('npc:')) out.push({ id }); return out; });
const foes = () => P(() => { const p = window.deepmark.play; return [...p.world.units.values()].filter(u => u.kind === 'monster' && u.alive && u.hp > 0).map(u => ({ id: u.id, name: u.name, x: u.x, z: u.z, hp: u.hp, level: u.level, d: Math.hypot(u.x - p.hero.x, u.z - p.hero.z) })).sort((a, b) => a.d - b.d); });
const texts = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || e.getClientRects().length).map(e => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean), sel);
const hudWords = () => page.evaluate(() => { const out = {}; for (const e of document.querySelectorAll('#hud > *, #hud [class]')) { const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; const t = [...e.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent.trim()).join(' ').trim(); if (t) out[e.className.split(' ')[0] + '@' + Math.round(r.left) + ',' + Math.round(r.top)] = t.slice(0, 90); } return out; });
const toasts = () => texts('.uk-toast, .uk-toasts > *');
/** Fight what is near with the buttons a player has: the attack and the bar. Returns when nothing is within `reach`. */
async function fight(reach = 12, secs = 60) {
  const t0 = Date.now(); let k = 0;
  while (Date.now() - t0 < secs * 1000) {
    const h = await hero(); if (!h || h.dead) return 'dead';
    const f = (await foes()).filter(f => f.d < reach); if (!f.length) return 'clear';
    const s = await proj(f[0].x, f[0].z);
    if (phone) {
      // a phone: the skill buttons, and a tap on the foe
      const btns = await page.$$('.dm-skill:not([disabled]), [data-slot-i]');
      if (s.on && s.y > 150 && s.y < H - 300) await page.touchscreen.tap(s.x, s.y);
      if (btns.length) { const b = btns[k % Math.min(btns.length, 3)]; const bb = await b.boundingBox(); if (bb) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); }
    } else {
      if (s.on) { await page.mouse.move(s.x, s.y); await page.mouse.down(); await wait(350); await page.mouse.up(); }
      await page.keyboard.press(['Digit1', 'Digit2', 'Digit3'][k % 3]);
    }
    if (h.hp < h.maxHp * 0.4) { if (phone) { const q = await page.$('[data-act=potion], .dm-potion'); if (q) await q.tap().catch(() => {}); } else await page.keyboard.press('KeyQ'); }
    k++; await wait(350);
  }
  return 'time';
}
const save = async () => { await ctx.storageState({ path: STATE }); };
const done = async () => {
  note('errors', errors.slice(0, 10));
  writeFileSync(`${OUT}${dev}-${part}.json`, JSON.stringify({ dev, part, notes, errors }, null, 1));
  await save().catch(() => {}); await browser.close(); process.exit(errors.length ? 1 : 0);
};
const tap = async sel => { const e = page.locator(sel).first(); if (phone) await e.tap(); else await e.click(); };
const toPlay = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
const resume = async () => { await page.goto(BASE); await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 }); await wait(500); await tap('[data-act=continue]'); await toPlay(); await wait(1500); };

const PARTS = {
  // the title, the creator, the first minute in town with no input at all: what does the game tell a new player?
  async open() {
    await page.goto(BASE);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
    await wait(1200); await shot('title');
    await tap('[data-act=new]'); await page.waitForFunction(() => window.gameEye.state().mode === 'create');
    await wait(3500); await shot('create-default');
    note('create words', await texts('.dm-create-head, .dm-class, .dm-create-foot, .dm-create [class*=about], .dm-create p'));
    await tap(`[data-cls=${cls}]`); await wait(3500); await shot('create-' + cls);
    if (phone) { await page.evaluate(() => { const s = document.querySelector('#screens > *'); const sc = [...document.querySelectorAll('#screens *')].find(e => e.scrollHeight > e.clientHeight + 20); if (sc) sc.scrollTop = sc.scrollHeight; }); await wait(400); await shot('create-scrolled'); }
    const t0 = Date.now();
    await tap('[data-act=go]'); await wait(700); await shot('loading');
    await toPlay(); note('seconds to town', (Date.now() - t0) / 1000);
    await wait(800); await shot('town-first-second');
    await wait(4000); await shot('town-5s'); note('toasts 5s', await toasts()); note('hud words', await hudWords());
    await wait(8000); await shot('town-13s'); note('toasts 13s', await toasts());
    note('state', (await st()).play); note('spots', await spots());
  },
};
// more parts are added below as the walk goes on
const more = await import('./d14-eyes-parts.mjs').catch(e => { if (!/Cannot find module/.test(e.message)) throw e; return null; });
if (more) Object.assign(PARTS, more.parts({ page, ctx, dev, phone, W, H, shot, note, wait, st, P, hero, proj, pressWorld, walkTo, spots, foes, texts, hudWords, toasts, fight, tap, toPlay, resume, save, BASE, cls, arg }));
try { await PARTS[part](); } catch (e) { errors.push('script: ' + e.message); await shot('x-fail').catch(() => {}); }
await done();
