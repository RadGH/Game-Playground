// Far Wilds R1 — a browser look at the reports of 2026-12-29: Jump and Dodge as two buttons, the stable and calling your
// horse, a spell that lands on its mark while you walk, the cast bar, the Ultimate with nobody near, short mana, looking
// up, the grass, the forge's wear tags, a dust storm. Phone 390 x 844 with real touches, or a computer with keys + mouse.
// Pictures and numbers in prototypes/farwilds/shots/r1/.   node prototypes/farwilds/tests/r1look.mjs [--phone] [--seed 4242]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/r1';
const seed = opt('seed', '4242'), only = opt('only', '');
const want = k => !only || only.split(',').includes(k);
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail)); };

const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
const wait = ms => page.waitForTimeout(ms);
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const ev = (fn, a) => page.evaluate(fn, a);
const cdp = phone ? await ctx.newCDPSession(page) : null;
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p[0], y: p[1], id: p[2] })) });
const box = async sel => page.locator(sel).first().boundingBox();
const centre = b => [b.x + b.width / 2, b.y + b.height / 2];
const KEY = { '[data-a=attack]': 'KeyJ', '[data-skill]': 'KeyK', '[data-a=dodge]': 'ShiftLeft', '[data-a=jump]': 'Space', '[data-use]': 'KeyF' };
async function press(sel, ms = 90) {
  if (!phone) { await page.keyboard.down(KEY[sel]); await wait(ms); await page.keyboard.up(KEY[sel]); await wait(150); return; }
  const b = await box(sel); if (!b) return false;
  const [x, y] = centre(b); await touch('touchStart', [[x, y, 9]]); await wait(ms); await touch('touchEnd', []); await wait(150);
  return true;
}
async function forward(ms, side = 0) {
  if (!phone) { await page.keyboard.down('KeyW'); if (side) await page.keyboard.down(side > 0 ? 'KeyD' : 'KeyA'); await wait(ms); await page.keyboard.up('KeyW'); if (side) await page.keyboard.up(side > 0 ? 'KeyD' : 'KeyA'); return; }
  const [x, y] = centre(await box('.fw-stick'));
  await touch('touchStart', [[x, y, 3]]); await wait(40);
  await touch('touchMove', [[x + side * 50, y - 60, 3]]); await wait(ms);
  await touch('touchEnd', []);
}
const app = fn => ev(fn);
/** Stand at (x, z) facing along (dx, dz), the camera behind (the realm or the dungeon's ground). */
const standAt = (x, z, dx = 0, dz = 1) => ev(([x, z, dx, dz]) => { const A = window.gameEye.app, P = A.play; P.travel?.reset?.(); P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); }, [x, z, dx, dz]);
const sideways = () => ev(() => document.documentElement.scrollWidth > innerWidth + 1);
const useLabel = () => ev(() => document.querySelector('[data-use]:not([hidden]) [data-uselabel]')?.textContent || null);

try {
  await page.goto('http://localhost:8401/prototypes/farwilds/');
  await ev(() => { localStorage.removeItem('farwilds.save'); localStorage.removeItem('farwilds.profile'); });
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=stormcaller&seed=${seed}&lvl=9`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 240000 });
  await ev(() => { const P = window.gameEye.app.play; P.hero.maxHp = P.hero.hp = 1e6; }); await wait(1500);
  const hero = () => ev(() => { const h = window.gameEye.app.play.hero; return { x: h.x, z: h.z, mp: h.mp, maxMp: h.maxMp, cast: h.casting?.spell || null }; });
  const tr = () => ev(() => window.gameEye.app.play.travel.state());
  const home = await hero();
  await shot('01-town');
  // the buttons do not cover each other
  if (phone) {
    await ev(() => window.gameEye.app.controls.setUlt(true)); await wait(200);
    const bs = await ev(() => [...document.querySelectorAll('.fw-tb:not([hidden]), .fw-stick, .fw-use:not([hidden]), .fw-belt:not([hidden])')].map(e => { const r = e.getBoundingClientRect(); return { n: e.className, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2, l: r.left, t: r.top, R: r.right, b: r.bottom }; }));
    const over = []; for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const p = bs[i], q = bs[j]; if (/fw-use/.test(p.n + q.n) ? p.l < q.R && q.l < p.R && p.t < q.b && q.t < p.b : Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r - 3) over.push(p.n + ' / ' + q.n); }
    check('no two touch buttons overlap, all on screen', !over.length && bs.every(q => q.l >= 0 && q.R <= 391 && q.b <= 845), over.join(', '));
  } else {
    const st = await ev(() => window.gameEye.app.desk.state()); check('the action bar: Jump, Dodge, the big spell and Mount have their own slots', ['hold', 'jump', 'dodge', 'mount'].every(k => st.slots.some(q => q.id === k && q.key)), st.slots.map(q => q.id + ':' + q.key).join(' '));
  }
  // ------------------------------------------------ the stable
  const sp = await ev(() => { const p = window.gameEye.app.town.posts.find(q => q.kind === 'stable'); return p && { x: p.x, z: p.z, f: p.facing, a: p.anchor }; });
  check('a stable master stands in Hearthstead', !!sp, sp);
  await standAt(sp.x + Math.sin(sp.f) * 2, sp.z + Math.cos(sp.f) * 2, -Math.sin(sp.f), -Math.cos(sp.f)); await wait(2500);
  check('Use offers the stable', /stable/i.test(await useLabel() || ''), await useLabel()); await shot('02-stable-master');
  await ev(() => { window.gameEye.app.char.gold = 500; }); await press('[data-use]'); await wait(700); await shot('03-stable-window');
  check('the tap that opened the stable did not buy anything', !(await tr()).pets.includes('horse'));
  await page.locator('[data-buy]').click(); await wait(900); await shot('04-stable-bought');
  check('the horse is bought', (await tr()).pets.includes('horse')); await ev(() => window.gameEye.app.windows.closeAll?.() ?? document.querySelector('.uk-win [data-close], .uk-win .uk-x')?.click()); await page.keyboard.press('Escape'); await wait(400);
  if (await ev(() => window.gameEye.app.windows.count())) await ev(() => { for (const w of ['stable', 'menu']) window.gameEye.app.windows.find(w)?.close(); });
  // out in the open
  await standAt(home.x + 420, home.z + 160); await wait(3500);
  if (phone) { const b = await box('[data-mount]'); check('the Mount button shows', !!b); if (b) { const [x, y] = centre(b); await touch('touchStart', [[x, y, 9]]); await wait(80); await touch('touchEnd', []); } } else await page.keyboard.press('KeyG');
  await wait(1500); await forward(900); await shot('05-riding'); check('called, the horse comes and you ride', (await tr()).ride === 'horse');
  if (phone) { const [x, y] = centre(await box('[data-mount]')); await touch('touchStart', [[x, y, 9]]); await wait(80); await touch('touchEnd', []); } else await page.keyboard.press('KeyG');
  await wait(500); check('called again you get off', !(await tr()).ride);
  await ev(() => { window.gameEye.app.play.travel.setActive(null); });
  // ------------------------------------------------ jump and dodge
  const g0 = await tr(); let top = 0; await press('[data-a=jump]', 60); for (let i = 0; i < 6; i++) { const s = await tr(); top = Math.max(top, s.y - s.ground); if (i === 1) await shot('06-jump'); await wait(70); }
  await wait(900); check('Jump hops on open ground', top > 0.5 && (await tr()).mode === 'ground', { top, g0: g0.mode });
  const d0 = await hero(); await press('[data-a=dodge]', 60); await wait(600); const d1 = await hero(); check('Dodge still rolls, and does not jump', Math.hypot(d1.x - d0.x, d1.z - d0.z) > 1.5, { m: Math.hypot(d1.x - d0.x, d1.z - d0.z) });
  // ------------------------------------------------ a spell lands where it was put
  await ev(() => { const P = window.gameEye.app.play; window.__casts = []; const f = P.look.cast; P.look.cast = e => { if (e.who === 'hero') window.__casts.push({ spell: e.spell, at: e.at, dir: e.dir }); return f(e); }; P.hero.mp = P.hero.maxMp = 9999;
    const L = P.loadout; window.__hold = L.hold; L.hold = 'thunderstorm'; });
  const setGround = await ev(() => { const P = window.gameEye.app.play, r = P.rowOf('thunderstorm', 'hero'); return { shape: r?.shape, cast: r?.cast, mp: r?.mp }; });
  log('test spell', JSON.stringify(setGround));
  let marked;
  if (phone) {
    const [x, y] = centre(await box('[data-skill]')); await touch('touchStart', [[x, y, 9]]); await wait(300); await touch('touchMove', [[x - 40, y - 70, 9]]); await wait(400); await shot('07-aiming');
    marked = await ev(() => { const P = window.gameEye.app.play; return P.aimNow?.(); }); await touch('touchEnd', []); await wait(120); await forward(500, 1);
  } else {
    await page.mouse.move(820, 420); await page.keyboard.down('KeyK'); await wait(700); await shot('07-aiming'); marked = await ev(() => window.gameEye.app.play.aimNow?.()); await page.keyboard.up('KeyK'); await wait(60);
    await page.mouse.move(300, 640); await page.keyboard.down('KeyD'); await wait(500);
  }
  const c = await ev(() => ({ cast: window.gameEye.app.play.casting, bar: !document.querySelector('[data-cast]').hidden, name: document.querySelector('[data-castname]').textContent })); await shot('08-casting-walking');
  check('a cast bar shows the spell being cast while you walk', c.cast && c.bar && c.name, c);
  await wait(1700); if (!phone) await page.keyboard.up('KeyD');
  const landed = await ev(() => window.__casts.filter(e => e.spell === 'thunderstorm').at(-1));
  check('the spell lands on its mark though you walked and the aim moved', landed?.at && marked && Math.hypot(landed.at[0] - marked.x, (landed.at[2] ?? landed.at[1]) - marked.z) < 0.7, { marked, at: landed?.at });
  await wait(600); await shot('09-landed');
  // ------------------------------------------------ the Ultimate with nobody there, on the move
  await wait(1500); await ev(() => window.gameEye.app.play.charge.set(1)); await wait(300);
  if (phone) { const [x, y] = centre(await box('[data-a=ult]')); await touch('touchStart', [[x, y, 9]]); await wait(80); await touch('touchEnd', []); } else await page.keyboard.press('KeyR');
  await wait(100); await forward(700); await wait(1500); await shot('10-thunderstorm'); check('the Ultimate goes off with no foe near and while moving', await ev(() => window.__casts.some(e => e.spell === window.gameEye.app.play.loadout.ult)));
  // no mana
  await wait(3500); await ev(() => { const P = window.gameEye.app.play; P.hero.mp = 0; P.hero.maxMp = 100; }); const nb = await ev(() => window.__casts.length); await press('[data-skill]', 60); await wait(300); await shot('11-no-mana');
  check('short of mana: the button says so', (await ev(() => window.__casts.length)) === nb && await ev(() => /Not enough mana/.test(document.body.innerText)));
  // ------------------------------------------------ looking up
  await ev(() => { window.gameEye.app.controls.state.look[1] = -900; }); await wait(600); await shot('12-look-up'); 
  const up = await ev(() => { const cam = window.gameEye.app.world.view.camera, e = cam.matrixWorld.elements, P = window.gameEye.app.play; return { up: -e[9], above: cam.position.y - P.heightAt(cam.position.x, cam.position.z) }; });
  check('the view tips up to the sky, the camera stays above the ground', up.up > 0.6 && up.above > 0.4, up);
  await ev(() => { window.gameEye.app.controls.state.look[1] = 330; }); await wait(500); await shot('13-grass');
  // ------------------------------------------------ the crafting window
  await ev(() => window.gameEye.app.openStation('forge', window.gameEye.app.homestead.home)); await wait(800);
  const tags = await ev(() => ({ yes: document.querySelectorAll('.fw-wear:not(.fw-no)').length, no: document.querySelectorAll('.fw-wear.fw-no').length })); await shot('14-forge');
  check('each recipe says if your class can wear it', tags.yes + tags.no > 0, tags);
  if (await page.locator('[data-mine]').count()) { await page.locator('[data-mine]').click(); await wait(300); check('Only what I can wear hides the rest', !(await ev(() => document.querySelectorAll('.fw-wear.fw-no').length))); }
  if (await page.locator('[data-recipe]').count()) { await page.locator('[data-recipe]').first().click(); await wait(400); await shot('15-forge-card'); }
  check('nothing scrolls sideways', !(await sideways())); await ev(() => window.gameEye.app.windows.find('station')?.close());
  // ------------------------------------------------ a dust storm
  await ev(([x, z]) => window.gameEye.app.play.travelTo(x, z), [home.x + 2450, home.z + 2450]); await wait(3000); await ev(() => window.gameEye.app.sky.forceWeather('dust')); await wait(6000); await shot('16-dust');
  check('no errors on the page', !errors.length, errors.slice(0, 3).join(' || '));
} catch (e) { check('the look ran to its end', false, e.message.slice(0, 400)); await shot('99-stopped').catch(() => {}); } finally { await browser.close(); }
writeFileSync(`${out}/look-${tag}.json`, JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok); log(`${results.length - bad.length} of ${results.length} passed`); process.exit(bad.length ? 1 : 0);
