// Far Wilds — the owner's 2026-12-28 reports, looked at in a real page (phone 390 × 844 or desktop):
//   messages: in-play messages (a boss's words, a town's news, a land entered, a dungeon's name) in the corner feed,
//             never over the middle of the view; LEVEL UP / Finisher small and high. --tag before draws the old CSS on top
//             (the feed in the middle, 64 px moments) for the before picture;
//   dodge:    every class's dodge style (blink, shadow step, charge, leap, dash, roll): the hero's body stays drawn the
//             whole dodge (sampled every frame);
//   shadows:  real sun shadows (Low on a phone, Medium on a computer) vs Off, the soft contact shadow under every body,
//             and the phone frame each way.
//   node prototypes/farwilds/tests/fixes-look.mjs [--phone] [--tag before|after] [--only messages,dodge,shadows]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = args.includes('--phone'), tag = opt('tag', 'after'), only = opt('only', ''), want = k => !only || only.split(',').includes(k);
const out = 'prototypes/farwilds/shots/c2', dev = phone ? 'phone' : 'desktop';
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(detail).slice(0, 300)); };
const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push(e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
const shot = n => page.screenshot({ path: `${out}/fix-${tag}-${dev}-${n}.png` });
const cdp = await ctx.newCDPSession(page);

async function boot(cls = 'mage', extra = '') {
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=${cls}&seed=4242&lvl=20${extra}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(2500);
  await ev(() => { const A = window.gameEye.app, P = A.play, st = P.start, x = st[0] + 420, z = st[1] + 160; A.T.maxMonsters = 0; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.teleport(x, z); P.hero.facing = 0; P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.PI); P.hero.maxHp = P.hero.hp = 99999; A.sky.forceWeather('clear'); A.sky.setHour(9.5); });
  await wait(4000);
}
async function frame() {
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await ev(async () => { const t = []; let last = performance.now(); for (let k = 0; k < 150; k++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: +t[75].toFixed(1), p95: +t[142].toFixed(1) }; });
  if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return r;
}
const pack = (n = 3) => ev(n => { const P = window.gameEye.app.play, h = P.hero, pk = { id: 'fx', home: [h.x, h.z + 7], ring: 'greenfold', night: false }, us = []; for (let i = 0; i < n; i++) { const s = P.spotNear(h.x + (i - 1) * 2.5, h.z + 7 + (i % 2)); const u = P.spawnMember({ monster: 'goblin_warrior', level: 20 }, s, pk, null); if (u) { u.maxHp = u.hp = 9e6; u.speed = 0.01; u.swingAt = 1e9; us.push(u); } } P.adopt(us, pk.id, pk.home); }, n);

try {
  // ---------------------------------------------------------------- messages out of the middle
  if (want('messages')) {
    await boot('mage');
    if (tag === 'before') await page.addStyleTag({ content: 'body[data-mode="play"] .uk-toasts { top: calc(306px) !important; left: 50% !important; right: auto !important; transform: translateX(-50%) !important; width: auto !important; align-items: center !important; } body[data-mode="play"] .uk-toast { font-size: 14px !important; padding: 9px 16px !important; text-align: center !important; } .fw-moment { top: 34% !important; } .fw-moment b { font-size: 64px !important; }' });
    await pack();
    await ev(() => { const A = window.gameEye.app; A.toast('Scorchwing takes to the air! Watch the ground for its fire.', 'bad', 6000); A.toast('Hearthstead is a town now: its workshops and a bigger inn are open.', 'good', 6000); A.toast('Mossgate Keep, level 9. Use the way you came in to leave.', '', 6000); A.hud.levelCard(21); });
    await wait(500);
    const box = await ev(() => { const r = [...document.querySelectorAll('.uk-toast')].map(e => e.getBoundingClientRect()); const hero = (() => { const A = window.gameEye.app, P = A.play, v = P.cam.project?.(P.hero.x, P.heightAt(P.hero.x, P.hero.z) + 1, P.hero.z); return v ? { x: v.x ?? v[0], y: v.y ?? v[1] } : null; })(); return { toasts: r.map(b => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) })), hero, w: innerWidth, h: innerHeight }; });
    const mid = b => b.x < box.w * 0.62 && b.x + b.w > box.w * 0.38 && b.y + b.h > box.h * 0.33 && b.y < box.h * 0.67;
    numbers.messages = box;
    if (tag !== 'before') check('in-play messages sit in the corner feed, none over the middle third of the view', box.toasts.length >= 3 && !box.toasts.some(mid), box.toasts);
    await shot('messages');
  }
  // ---------------------------------------------------------------- every dodge keeps the hero drawn
  if (want('dodge')) {
    const STYLES = { mage: 'blink', rogue: 'shadowstep', warrior: 'charge', stormcaller: 'leap', ranger: 'dash', cleric: 'blink' };
    for (const [cls, style] of Object.entries(STYLES)) {
      await boot(cls);
      const real = await ev(() => window.gameEye.app.play.loadout.dodge.style);
      await ev(() => { window.__hid = 0; window.__seen = 0; const A = window.gameEye.app, a = A.play.actors.get('hero'); const tick = () => { if (!window.__dodgeWatch) return; window.__seen++; let vis = !!a?.root?.visible; for (let o = a?.root; o; o = o.parent) if (o.visible === false) vis = false; if (!vis) window.__hid++; requestAnimationFrame(tick); }; window.__dodgeWatch = true; requestAnimationFrame(tick); });
      await ev(() => { const P = window.gameEye.app.play; P.act('dodge', 'down'); P.act('dodge', 'up'); });
      await wait(140); await shot(`dodge-${cls}`);
      await wait(700);
      const r = await ev(() => { window.__dodgeWatch = false; return { hid: window.__hid, seen: window.__seen }; });
      check(`${cls} (${real}): the hero stays drawn through the dodge`, r.seen > 10 && r.hid === 0, r);
    }
  }
  // ---------------------------------------------------------------- shadows: off vs the device's level
  if (want('shadows')) {
    const lv = phone ? 'low' : 'medium';
    for (const sh of tag === 'before' ? ['off'] : ['off', lv]) {
      await boot('warrior', `&shadows=${sh}`);
      await pack(3); await wait(2500);
      const st = await ev(() => { const V = window.gameEye.app.world.view; return { on: !!V.shadows?.on, stats: V.shadows?.stats, blobs: V.scene.getObjectByName('contact shadows')?.count ?? null, actorsCast: (() => { let n = 0; window.gameEye.app.play.actors.get('hero')?.root?.traverse(o => { if (o.isMesh && o.castShadow) n++; }); return n; })() }; });
      numbers[`shadows-${sh}`] = { ...st, frame: await frame() };
      log('shadows', sh, JSON.stringify(numbers[`shadows-${sh}`]));
      if (sh !== 'off') check(`shadows ${sh}: the sun's map is on and the hero casts into it`, st.on && st.actorsCast > 0, st);
      check(`shadows ${sh}: a contact shadow under every body`, st.blobs >= 4, st.blobs);
      await ev(() => { const P = window.gameEye.app.play, h = P.hero; P.cam.hold({ pos: [h.x + 5, P.heightAt(h.x, h.z) + 5, h.z - 6], at: [h.x, P.heightAt(h.x, h.z) + 0.8, h.z + 3] }); });
      await wait(2500); await shot(`shadows-${sh}`);
      await ev(() => window.gameEye.app.play.cam.hold(null));
    }
  }
} catch (e) { errors.push('TEST ' + (e.stack || e.message).slice(0, 500)); }
check('0 page errors', errors.length === 0, errors.slice(0, 5));
writeFileSync(`${out}/fix-${tag}-${dev}.json`, JSON.stringify({ when: new Date().toISOString(), results, numbers, errors }, null, 1));
log(`${results.filter(r => r.ok).length}/${results.length} passed`);
await browser.close();
process.exit(results.some(r => !r.ok) ? 1 : 0);
