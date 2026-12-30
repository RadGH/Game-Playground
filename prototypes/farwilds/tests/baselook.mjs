// Far Wilds — one browser look at the player's base and the town portal (#362), played through the real buttons:
//   found (☰ → Your base → Choose a spot → Place), the catalogue, a cottage placed and walked into, furniture against its
//   walls, a forge used at the base, a pasture with a bought pair that is fed and has young, taking a piece back, the town
//   portal home and back to the same spot, the game closed and opened again, the map, the waystone's row.
// Desktop 1366 × 860 (keys + mouse) or phone 390 × 844 (touch); --small 360 × 640. Pictures: shots/r1/base-*.jpg.
//   node prototypes/farwilds/tests/baselook.mjs [--phone] [--small] [--base http://localhost:8401] [--seed 4242]
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const small = has('small'), phone = has('phone') || small, tag = small ? 'small' : phone ? 'phone' : 'desktop', out = 'prototypes/farwilds/shots/r1', base = opt('base', 'http://localhost:8401'), seed = opt('seed', '4242');
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a), results = [], errors = [], numbers = {};
const check = (name, ok, detail = '') => { const d = typeof detail === 'string' ? detail : JSON.stringify(detail); results.push({ name, ok: !!ok, detail: d }); log(ok ? 'PASS' : 'FAIL', name, d.slice(0, 400)); };
const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: small ? { width: 360, height: 640 } : { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('console', m => { if (/error|warning/.test(m.type()) && /farwilds\]|realmkit|housekit/.test(m.text()) || m.type() === 'error' && !/api\/|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
await page.route(/\/api\//, r => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":{"code":"signed_out","message":"Not signed in"}}' }));
const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms), shot = n => page.screenshot({ path: `${out}/base-${tag}-${n}.jpg`, type: 'jpeg', quality: 84 });
const tap = async sel => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); if (phone) await l.tap({ timeout: 6000 }); else await l.click({ timeout: 6000 }); await wait(250); };
const S = () => ev(() => window.gameEye.app.base.state());
const calm = () => ev(() => { const A = window.gameEye.app, P = A.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.hero.maxHp = 99999; P.hero.hp = 99999; P.hero.safeUntil = P.world.t + 9e5; A.sky.forceWeather?.('clear'); A.boards?.ui?.hidePrompt?.(); });
const stand = (x, z, yaw, dist) => ev(([x, z, yaw]) => { const P = window.gameEye.app.play; P.teleport(x, z); P.hero.facing = yaw; P.cam.snap({ x, y: P.heightAt(x, z), z }, yaw + Math.PI); }, [x, z, yaw]);
// where a spot of the base's own frame lies in the world
const spot = (dx, dz) => ev(([dx, dz]) => { const b = window.gameEye.app.base.live; return [b.x + dx, b.z + dz]; }, [dx, dz]);
const fits = async name => { const r = await ev(() => { const w = [...document.querySelectorAll('.uk-win')].pop(), b = w && [...w.querySelectorAll('button')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 40 && !x.closest('.uk-tabs')).map(x => x.textContent.trim().slice(0, 20)); return { side: document.documentElement.scrollWidth > innerWidth + 1, inner: w ? [...w.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible' && !/tabs/.test(e.className)).length : 0, small: b || [] }; }); check(`${name}: fits, no sideways scroll, tap targets ≥ 40`, !r.side && !r.inner && !r.small.length, r); };
async function openMenu() { if (phone) await tap('.fw-corner [data-act=menu]'); else { await page.keyboard.press('Escape'); await wait(250); } }
/** Stand so the piece in hand lies at (dx, dz), then press the real Place button. */
async function put(k, dx, dz, f) {
  await ev(k => { const A = window.gameEye.app; A.act('base-pieces'); }, k);
  const g = await ev(k => window.gameEye.app.D.base.pieces[k].group, k);
  await tap(`.fw-piecewin [data-tab=${g}]`); await tap(`.fw-piecewin [data-k="${k}"]`);
  if (['cottage', 'bed', 'pasture'].includes(k)) { await shot('pieces-' + g); await fits('pieces ' + g); }
  await tap('.fw-piecewin [data-place]');
  const [x, z] = await spot(dx, dz);
  await ev(([x, z, f]) => { const A = window.gameEye.app, B = A.base.buildState, h = A.play.hero, d = Math.hypot(x - h.x, z - h.z); if (d > 11) { const q = 9 / d; A.play.teleport(x + (h.x - x) * q, z + (h.z - z) * q); } A.controls.state.cursor = null; B.spot = { x, z, hx: h.x, hz: h.z }; if (f != null) { B.f = f; B.turned = true; } }, [x, z, f ?? null]);
  await wait(400);
  const st = await S(); if (['cottage', 'bed', 'pasture'].includes(k)) await shot('ghost-' + k);
  if (st.build?.why) { check('place ' + k, false, st.build.why); await tap('.fw-bbar2 [data-b=done]'); return false; }
  await tap('.fw-bbar2 [data-b=place]'); await wait(200);
  if ((await S()).build) await tap('.fw-bbar2 [data-b=done]');
  return true;
}
const boot = async url => { await page.goto(url); await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 }); await wait(2000); await calm(); };

try {
  await page.goto(`${base}/prototypes/farwilds/`); await ev(() => localStorage.clear());
  await boot(`${base}/prototypes/farwilds/?go=play&cls=warrior&seed=${seed}&lvl=20${phone ? '&shadows=low' : ''}`);
  numbers.load = await ev(() => ({ times: window.gameEye.app.loadTimes, pics: window.gameEye.app.base?.pics.ms })); log('load', JSON.stringify(numbers.load));
  if (!(await ev(() => !!window.gameEye.app.base))) throw new Error('no base system');
  if (!phone) { await page.mouse.move(500, 300); await page.keyboard.press('KeyW'); }
  const portalPress = async () => { if (phone) await tap('.fw-portalbtn'); else { const key = await ev(() => window.gameEye.app.controls.bindings.portal?.keys?.[0] || null); numbers.portalKey = key; if (key) await page.keyboard.press(key); else { await openMenu(); await tap('.uk-win [data-act=portal]'); } } };
  const heroAt = () => ev(() => { const h = window.gameEye.app.play.hero, s = window.gameEye.app.play.start; return { x: h.x, z: h.z, far: Math.hypot(h.x - s[0], h.z - s[1]), inside: !!window.gameEye.app.dungeons.inside }; });
  // ---------------------------------------------------------------- the portal without a base: Hearthstead and back
  { const s = await ev(() => window.gameEye.app.play.start); await stand(s[0] + 420, s[1], 1); await wait(1200); await calm(); const a = await heroAt(); await portalPress(); await wait(4200); const b = await heroAt(); await shot('portal-hearthstead'); await calm(); await portalPress(); await wait(4200); const c = await heroAt();
    check('without a base the portal goes to Hearthstead and back', a.far > 300 && b.far < 120 && Math.hypot(c.x - a.x, c.z - a.z) < 1.5, { a, b, c }); }
  // ---------------------------------------------------------------- found it
  await openMenu(); await wait(300); await shot('menu'); await tap('.uk-win [data-act=base]'); await wait(300); await shot('found-poor'); await fits('founding card');
  check('without materials the button is off and says why', await page.locator('.uk-win [data-do=found]').isDisabled() && /You lack/.test(await page.locator('.uk-win .fw-why').innerText()));
  await ev(() => { const A = window.gameEye.app, m = (A.char.fw.mats ||= {}); void m; }); await ev(async () => { const g = await import('/prototypes/farwilds/js/rules/gather.js'); g.addMats(window.gameEye.app.char.fw, { wood0: 700, ore0: 500, herb0: 200, hide0: 80, crystal0: 40 }); window.gameEye.app.char.gold = 3000; window.gameEye.app.windows.closeAll(); });
  // the nearest good ground outside Hearthstead (the rules' own answer), and stand before it
  const land = await ev(async () => { const R = await import('/prototypes/farwilds/js/rules/base.js'), A = window.gameEye.app, s = A.play.start, why = {}; let n = 0, ok = 0, best = null; for (let r = 130; r < 900; r += 20) for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, x = s[0] + Math.cos(a) * r, z = s[1] + Math.sin(a) * r, c = { ...A.base.ctx(x, z), foes: [], hero: null }, w = R.siteRefusal(A.D, x, z, c); n++; if (w) why[w] = (why[w] || 0) + 1; else { ok++; const g = R.groundUnder(c.ground, { x, z, w: 40, d: 40, f: 0 }).range; if ((!best || g < best[3] - 0.5) && r < 800) best = [x, z, r, g]; } } return { n, ok, why, best }; });
  numbers.land = land; log('land', JSON.stringify(land)); const site = land.best;
  check('there is ground for a base near the start', !!site, site); await stand(site[0], site[1] - 6, 0); await wait(6000); await calm();
  await openMenu(); await tap('.uk-win [data-act=base]'); await shot('found'); await tap('.uk-win [data-do=found]');
  await ev(([x, z]) => { const A = window.gameEye.app, h = A.play.hero; A.controls.state.cursor = null; A.base.buildState.spot = { x, z, hx: h.x, hz: h.z }; }, site); await wait(600); await shot("ghost-beacon"); log("ghost", JSON.stringify((await S()).build));
  await tap('.fw-bbar2 [data-b=place]'); await wait(2500); let st = await S(); check('the beacon stone stands', !!st.base, st);
  // ---------------------------------------------------------------- build
  const ok = []; const P = async (...a) => ok.push([a[0], await put(...a)]);
  await P('cottage', 12, 4, Math.PI / 2); await P('forge', -7, 9, 0); await P('pasture', -12, -8, -Math.PI / 2);
  const cot = await ev(() => { const b = window.gameEye.app.base.live, p = b.pieces.find(q => q.k === 'cottage'); return [p.x, p.z, p.f]; });
  const inC = (lx, lz) => { const c = Math.cos(cot[2]), s = Math.sin(cot[2]); return [cot[0] + lx * c + lz * s, cot[1] - lx * s + lz * c]; };
  { const [x, z] = await spot(...inC(0.6, -0.4)); await stand(x, z, cot[2]); await wait(800); }
  for (const [k, lx, lz] of [['bed', -2.9, 1.4], ['shelves', -0.6, 2.2], ['hearth', 3, 0.9], ['rug', 0.4, 0.2], ['chest', -3, -1.6], ['floor-lamp', 1.6, 2]]) await P(k, ...inC(lx, lz));
  for (const [k, x, z, f] of [['campfire', 3, -9], ['bench', -6, -7.5, 2.6], ['well', -4, 15], ['haystack', -5, -14], ['lamp', 6, 0.5], ['flowers', 7.4, 8.6, Math.PI / 2], ['workshop', 2, 12, 0], ['fence', 14, -9, 0], ['fence', 17, -9, 0]]) await P(k, x, z, f);
  check('every piece was placed through the buttons', ok.every(o => o[1]), ok.filter(o => !o[1]));
  // ---------------------------------------------------------------- animals
  { const [x, z] = await spot(-6.6, -8); await stand(x, z, -Math.PI / 2); await wait(600); } await calm();
  const useLabel = () => ev(() => window.gameEye.app.town.reach?.label || null); check('Use names the pen', /Pasture|Tend/.test(await useLabel() || ''), await useLabel() || '');
  if (phone) await tap('.fw-use'); else { await page.keyboard.press('KeyF'); await wait(300); } await shot('pen-empty'); await fits('empty pen');
  await tap('.uk-win [data-buy=sheep]'); await tap('.uk-win [data-buy=sheep]'); await tap('.uk-win [data-feed="999"]'); await ev(() => { const p = window.gameEye.app.base.live.pieces.find(q => q.pen); p.pen.t -= 3600e3 * 2.2; window.gameEye.app.windows.find('pen').render(); }); await shot('pen'); await fits('pen'); st = await ev(() => window.gameEye.app.base.live.pieces.find(q => q.pen).pen); check('a fed herd has young after a while', st.list.length > 4 && st.list.some(a => a.grown < 1), { n: st.list.length, feed: st.feed });
  await ev(() => window.gameEye.app.windows.closeAll()); await wait(7000); await calm(); await shot('pasture'); st = await S(); check('the animals walk in the pen', st.animals > 4, st);
  // ---------------------------------------------------------------- the house: walk in, look round
  { const [x, z] = await spot(...inC(0, -6.5)); await stand(x, z, cot[2]); await wait(2500); await shot('house'); }
  await ev(() => { const A = window.gameEye.app; A.__m = A.controls.keyMove; A.controls.keyMove = () => ({ x: 0, y: 1 }); }); await wait(1500); await ev(() => { const A = window.gameEye.app; A.controls.keyMove = A.__m; }); await wait(900);
  st = await S(); check('you walk in through the door and the walls open', st.cut != null, st); await shot('inside');
  numbers.floor = await ev(async ([dx, dz]) => { const T = await import('/vendor/three/three.module.js').catch(() => import('three')), A = window.gameEye.app, b = A.base.live, x = b.x + dx + 0.9, z = b.z + dz - 0.9, r = new T.Raycaster(new T.Vector3(x, b.y + 30, z), new T.Vector3(0, -1, 0), 0, 60); r.camera = A.play.cam.camera || undefined; const hits = [], E = A.world.realm.edits.toJSON(), W = A.world, prof = []; for (let q = -6; q <= 6; q += 1.5) prof.push([q, +(W.ground(b.x + dx + q, b.z + dz) - b.y).toFixed(2), +(W.ground(b.x + dx, b.z + dz + q) - b.y).toFixed(2)]); A.world.view.scene.traverse(o => { if (o.isMesh && o.visible && !o.isInstancedMesh && !o.isSkinnedMesh) { try { for (const h of r.intersectObject(o, false)) hits.push([o.name || o.parent?.name || '?', +(h.point.y - b.y).toFixed(3)]); } catch { /* not a mesh a ray can test */ } } }); return { prof, edits: JSON.stringify(E).slice(0, 1500), at: [b.x, b.y, b.z], rule: b.pieces.filter(p => p.y != null).map(p => [p.k, +(p.y - b.y).toFixed(3)]), ground: +(A.play.heightAt(x, z) - b.y).toFixed(3), hits: hits.slice(0, 14) }; }, inC(0, 0)); log('floor', JSON.stringify(numbers.floor)); { const F = numbers.floor, y = F.rule[0][1] + 0.14; check('the house floor is drawn where you stand, above the ground', F.hits.some(h => /base/.test(h[0]) && Math.abs(h[1] - y) < 0.02) && Math.abs(F.ground - y) < 0.02, F.hits); } const at = await ev(() => [window.gameEye.app.play.hero.x, window.gameEye.app.play.hero.z]);
  { const [x, z] = await spot(...inC(0, 0)); await stand(x, z, cot[2] + 2.4); await wait(800); await shot('inside-2'); }
  void at;
  // ---------------------------------------------------------------- a wide look
  const wide = async n => { await ev(() => { const A = window.gameEye.app, b = A.base.live; A.play.cam.hold({ pos: [b.x + 6, b.y + 20, b.z - 33], at: [b.x, b.y, b.z + 1] }); }); await wait(1500); await shot(n); };
  { const [x, z] = await spot(0, -7); await stand(x, z, 0); await wait(2500); await calm(); await shot('front'); await wide('wide'); await ev(() => { const A = window.gameEye.app; A.play.cam.hold(null); }); }
  // ---------------------------------------------------------------- the forge at home, the base window
  { const [x, z] = await spot(-7, 6.4); await stand(x, z, 0); await wait(700); } check('Use names the forge', /[Ff]orge/.test(await useLabel() || ''), await useLabel() || ''); if (phone) await tap('.fw-use'); else { await page.keyboard.press('KeyF'); await wait(400); } await wait(300); check('the forge window opens at the base', await ev(() => !!document.querySelector('.uk-win'))); await shot('forge-window'); await ev(() => window.gameEye.app.windows.closeAll());
  { const [x, z] = await spot(0, -2.3); await stand(x, z, 0); await wait(700); } if (phone) await tap('.fw-use'); else { await page.keyboard.press('KeyF'); await wait(400); } await wait(300); await shot('window'); await fits('base window'); await ev(() => window.gameEye.app.windows.closeAll());
  // ---------------------------------------------------------------- pick up, take back
  { const [x, z] = await spot(3, -11); await stand(x, z, 0); await wait(400); const n = await ev(() => window.gameEye.app.char.fw.gather?.mats?.wood0 ?? -1); await ev(() => { window.gameEye.app.base.startBuild(null); window.gameEye.app.controls.state.cursor = null; }); await wait(500); log('edit', JSON.stringify((await S()).build)); await shot('edit'); await tap('.fw-bbar2 [data-b=cancel]'); await wait(300); check('a piece taken back returns its wood', (await ev(() => window.gameEye.app.char.fw.gather?.mats?.wood0 ?? -1)) > n); if ((await S()).build) await tap('.fw-bbar2 [data-b=done]'); }
  // ---------------------------------------------------------------- the portal: out, home, back
  const far = await ev(([x, z]) => { const A = window.gameEye.app; for (let k = 0; k < 40; k++) { const a = k * 0.7, q = A.play.spotNear(x + Math.cos(a) * (300 + k * 8), z + Math.sin(a) * (300 + k * 8)); if (q && !A.base.near(q[0], q[1], 200)) return q; } return null; }, site);
  await stand(far[0], far[1], 1); await wait(5000); await calm(); await wait(300);
  if (phone) { await ev(() => { const A = window.gameEye.app; A.__belt = document.querySelector('.fw-belt'); A.__belt.hidden = false; }); const hit = await ev(() => { const L = [...document.querySelectorAll('.fw-portalbtn, .fw-belt, .fw-stick, .fw-tb:not([hidden]), .fw-tb-mount, .fw-use')].map(e => { const was = e.hidden; e.hidden = false; const r = e.getBoundingClientRect(); e.hidden = was; return { c: e.className, x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }; }); const p = L.find(q => /portalbtn/.test(q.c)); return L.filter(q => q !== p && q.x0 < p.x1 && q.x1 > p.x0 && q.y0 < p.y1 && q.y1 > p.y0).map(q => q.c); }); check('Home stands clear of the potion belt and every button', !hit.length, hit); await shot('buttons'); }
  const p0 = await ev(() => { const h = window.gameEye.app.play.hero; return [h.x, h.z]; });
  if (!phone) await page.mouse.move(700, 300); await portalPress(); await wait(1300); await shot('cast'); await wait(2200); await calm(); st = await S();
  const homeD = await ev(() => { const A = window.gameEye.app, b = A.base.live, h = A.play.hero; return Math.hypot(b.x - h.x, b.z - h.z); }); check('the portal takes you to the beacon', homeD < 9 && !!st.portal, { homeD, portal: st.portal }); await wait(4500); await shot('portal-home');
  // the game closed and opened again: base, animals and the way back are there
  await ev(() => { window.gameEye.app.save(); sessionStorage.setItem('farwilds.go', 'continue'); }); await boot(`${base}/prototypes/farwilds/`); st = await S(); check('after closing the game: the base, its pieces and the open portal', st.base?.pieces >= 15 && !!st.portal, st); await wait(3000); await shot('again');
  await portalPress(); await wait(4200); const p1 = await ev(() => { const h = window.gameEye.app.play.hero; return [h.x, h.z]; }); st = await S(); check('and it brings you back to the very spot, then closes', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 1.5 && !st.portal, { p0, p1 }); await shot('back');
  // ---------------------------------------------------------------- the map, the waystone's row
  await ev(() => window.gameEye.app.act('map')); await wait(2500); await shot('map'); await ev(() => window.gameEye.app.closeMap()); await wait(400);
  await ev(() => { const A = window.gameEye.app, s = A.town.stones.find(q => A.char.fw.lit.includes(q.id)) || A.town.stones[0]; if (!A.char.fw.lit.includes(s.id)) A.char.fw.lit.push(s.id); A.play.teleport(s.x + 2.5, s.z + 2.5); A.openWaystone(s); }); await wait(500); await shot('waystone'); await tap('.uk-win [data-gobase]'); await wait(800); check('a waystone travels to the base', await ev(() => window.gameEye.app.base.near(window.gameEye.app.play.hero.x, window.gameEye.app.play.hero.z, 12)));
  numbers.frame = await ev(async () => { const L = []; let p = performance.now(); for (let i = 0; i < 150; i++) { await new Promise(r => requestAnimationFrame(r)); const t = performance.now(); L.push(t - p); p = t; } L.sort((a, b) => a - b); return { median: +L[75].toFixed(1), p90: +L[135].toFixed(1) }; }); numbers.state = await S();
  // ---------------------------------------------------------------- out of a dungeon: home, and back to its door
  { await ev(async () => { const A = window.gameEye.app; A.windows.closeAll(); A.closeMap?.(); const s = [...A.dungeons.sites].sort((p, q) => p.level - q.level)[0]; await A.dungeons.enter(s.id); }); await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 60000 }); await wait(1500); await calm();
    const a = await heroAt(); await portalPress(); await wait(4600); const b = await heroAt(), sb = await S(); await shot('portal-dungeon'); await calm(); await portalPress(); await wait(4600); const c = await heroAt(), door = await ev(() => { const A = window.gameEye.app, h = A.play.hero; return Math.min(...A.dungeons.sites.map(s => Math.hypot(s.x - h.x, s.z - h.z))); });
    check('from a dungeon the portal goes home, then back to its door', a.inside && !b.inside && !!sb.portal && door < 25, { a, b, c, door }); }
} catch (e) { check('the run finished', false, e.message.slice(0, 600)); await shot('stopped').catch(() => {}); }
check('no errors in the console', !errors.length, errors.slice(0, 8));
writeFileSync(`${out}/base-${tag}.json`, JSON.stringify({ results, numbers, errors }, null, 1));
log('numbers', JSON.stringify(numbers)); log(`${results.filter(r => r.ok).length} of ${results.length} passed`);
await browser.close(); process.exit(results.every(r => r.ok) ? 0 : 1);
