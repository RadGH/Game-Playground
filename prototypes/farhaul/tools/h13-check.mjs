// Farhaul H13 — the map in the browser (desktop 1366 × 860, or --phone 390 × 664): a new debug world (seed 4242, carried
// goods drop on death) with every layer filled — scan results (a tier-3 pulse from two spots), a jeep, a sack, the towns
// with their tier, the stand-in outposts, route, creature areas and boss (debug worlds only); the full map with every
// layer, the filters panel (every chip hides and shows its layer; roads counted as drawn), a pin's card from a tap at its
// drawn centre (lessons 69, three window sizes), a custom pin made in the editor and kept after Save → reload → Continue,
// the corner map (lessons 67: home on its rim, creature areas only when near); a controller (a test pad the page reads:
// Y filters, d-pad + A a chip, A the card under the crosshair, X a new pin, the d-pad onto Go home); Go home clears the
// tools and the card on phones; the map closes by ✕, Esc, M and pad B; no sideways scroll; 0 console errors.
//   node prototypes/farhaul/tools/h13-check.mjs [--phone] [--seed 4242] [--fresh]
// → prototypes/farhaul/shots/h13/<device>-*.png + h13-<device>.json. Takes the heavy-job lock (Playwright is hooked).
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = 'prototypes/farhaul/shots/h13';
const seed = opt('seed') || '4242';
mkdirSync(out, { recursive: true });
const results = [], errors = [], numbers = {};
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

const profile = `test-results/farhaul/profile-h13-${tag}`;
if (has('fresh')) rmSync(profile, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(profile, phone
  ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1366, height: 860 } });
await ctx.addInitScript(() => {
  const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; window.__padOn = false;
  navigator.getGamepads = () => (window.__padOn ? [pad] : []);
});
const page = ctx.pages()[0] || await ctx.newPage();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const S = () => page.evaluate(() => window.gameEye.state());
const tap = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const shot = name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
const send = (type, fields = {}) => page.evaluate(([t, f]) => window.gameEye.app.link.send(t, f), [type, fields]);
const wait = ms => page.waitForTimeout(ms);
const M = (fn, arg) => page.evaluate(fn, arg);
const maps = 'window.gameEye.app.world.maps';
const stand = (x, z) => page.evaluate(async ([x, z]) => {
  const app = window.gameEye.app, w = app.world; w.placeWalker([x, w.realm.groundAt(x, z), z], {});
  await app.link.send('move', { at: [x, w.realm.groundAt(x, z), z] });
}, [x, z]);
const isOpen = () => M(() => window.gameEye.app.world.maps.full.isOpen);
const mapSettle = async () => { for (let k = 0; k < 60; k++) { if (await M(() => window.gameEye.app.world.maps.busy === 0)) break; await wait(250); } await wait(500); };
const openMap = async () => { if (await isOpen()) return; await M(() => window.gameEye.app.toggleMap()); await wait(400); await mapSettle(); };
const press = async (k, ms = 120) => { await M(k => { window.__padOn = true; window.__pad.buttons[k].pressed = true; window.__pad.timestamp++; }, k); await wait(ms); await M(k => { window.__pad.buttons[k].pressed = false; window.__pad.timestamp++; }, k); await wait(150); };
const layerIn = id => M(id => { const p = window.gameEye.app.world.maps.full.plan; return !!p && [...p.pins, ...p.dots, ...p.areas, ...p.lines].some(x => x.layer.id === id); }, id);
const boxes = sels => M(sels => sels.map(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })[0] || null), sels);
const overlap = (a, b) => !!a && !!b && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

try {
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await wait(500);
  await tap('[data-act=new]'); await page.waitForSelector('.fa-new');
  await tap('[data-act=drop]'); await wait(200);
  await page.locator('.fa-new input').fill(seed);
  await tap('[data-act=start]');
  await wait(800);
  if (await page.locator('.gdlg-ok').count()) await page.locator('.gdlg-ok').first().click();
  for (let k = 0; k < 200 && (await S()).mode !== 'play'; k++) await wait(2500);
  for (let k = 0; k < 40 && !(await S()).settled; k++) await wait(500);
  await wait(1500);
  log('playing');

  // ---------------------------------------------------------------- fill every layer: scans, a jeep, a sack
  const home = await M(() => { const W = window.gameEye.app.world.ctl.walker; return [W.x, W.z]; });
  await send('grantScanner', { tier: 3 });
  await send('beltSelect', { slot: 'scanner' }); await wait(200);
  await send('scan', {}); await wait(600);
  // (a pulse from a few nodes out in the middle ring: more of the map filled)
  const fars = await M(() => window.gameEye.app.link.view.world.nodes.filter(n => n.ring === 'middle').filter((n, i) => i % 7 === 0).slice(0, 4).map(n => [n.at[0], n.at[2]]));
  for (const f of fars) { await stand(f[0] + 8, f[1] + 8); await send('grantScanner', { tier: 3 }); const ev = await send('scan', {}); if (ev.some(e => e.type === 'refused')) log('scan refused', JSON.stringify(ev.find(e => e.type === 'refused'))); await wait(500); }
  await stand(home[0], home[1]); await wait(400);
  const W0 = await M(() => { const W = window.gameEye.app.world.ctl.walker; return [W.x, window.gameEye.app.world.realm.groundAt(W.x, W.z), W.z]; });
  await send('grantVehicle', { kind: 'jeep', at: [W0[0] + 30, W0[1], W0[2] + 40], yaw: 0 }); await wait(1500);
  await send('grant', { item: 'log', n: 10 });
  await stand(home[0] + 60, home[1] - 40);
  await send('die'); await wait(9500);
  await stand(home[0], home[1]); await wait(800);
  const st = await M(() => { const v = window.gameEye.app.link.view; return { found: v.me.found.length, vehicles: Object.keys(v.vehicles).length, sacks: v.sacks.length }; });
  numbers.filled = st;
  check('layers filled: nodes found, a jeep, a sack', st.found >= 8 && st.vehicles >= 1 && st.sacks >= 1, JSON.stringify(st));

  // ---------------------------------------------------------------- the corner map
  await wait(1500);
  numbers.miniPins = await M(() => window.gameEye.app.world.maps.stats.miniPins);
  check('the corner map shows pins (lessons 67)', numbers.miniPins >= 3, `${numbers.miniPins}`);
  await shot('minimap');

  // ---------------------------------------------------------------- the full map with every layer
  await openMap();
  check('the map opens (M)', await isOpen());
  await M(([x, z, ph]) => window.gameEye.app.world.maps.full.go({ x: x + 300, z: z - 300, mpp: ph ? 9 : 5.5 }), [...home, phone]); await mapSettle();
  const chips = await M(() => window.gameEye.app.world.maps.layers.chips());
  numbers.chips = chips.map(c => `${c.label} ${c.count}`);
  const want = ['home', 'players', 'vehicles', 'sacks', 'towns', 'outposts', 'routes', 'node.iron', 'node.stone', 'spawns', 'bosses', 'pins', 'roads.dirt', 'roads.trail'];
  check('filter chips with counts for every layer', want.every(id => chips.some(c => c.id === id)), numbers.chips.join(' · '));
  numbers.pinsDrawn = await M(() => window.gameEye.app.world.maps.stats.pinsDrawn);
  await shot('map-layers');
  await M(() => window.gameEye.app.world.maps.full.go({ mpp: 14 })); await mapSettle();
  await shot('map-wide');
  check('Go home sits clear of the tools and the scale', await (async () => { const [g, t, s, z] = await boxes(['.fa-map-home', '.rk-fm-tools', '.rk-fm-scale', '.rk-fm-zoom']); return g && !overlap(g, t) && !overlap(g, s) && !overlap(g, z); })());

  // ---------------------------------------------------------------- lessons 69: a tap at a pin's drawn centre opens it
  const sizes = phone ? [[390, 664], [664, 390], [430, 900]] : [[1366, 860], [1024, 700], [1600, 900]];
  let hits = 0, tries = 0;
  await M(([x, z]) => window.gameEye.app.world.maps.full.go({ x, z, mpp: 3 }), home);
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h }); await wait(600);
    await M(() => window.gameEye.app.world.maps.refresh()); await wait(300);
    const t = await M(() => {
      const m = window.gameEye.app.world.maps, p = m.full.plan; if (!p) return null;
      const r = document.querySelector('.rk-fullmap').getBoundingClientRect();
      const pin = p.pins.find(q => ['vehicles', 'towns', 'node.stone', 'node.iron', 'node.water'].includes(q.layer.id) && q.px > 70 && q.py > 140 && q.px < r.width - 70 && q.py < r.height - 200 && m.full.hit(q.px, q.py, 8)?.item === q.item);
      if (!pin) return null;
      const [sx, sy] = m.full.screenOf(pin.item.x, pin.item.z);
      return { x: r.left + sx, y: r.top + sy, title: pin.item.card?.title || pin.item.label, d: Math.hypot(sx - pin.px, sy - pin.py), layer: pin.layer.id };
    });
    if (!t) continue;
    tries++;
    await tapAt(t.x, t.y); await wait(300);
    const title = await M(() => document.querySelector('.rk-fm-card:not([hidden]) b')?.textContent || '');
    if (title === t.title && t.d < 0.01) hits++; else log('miss', JSON.stringify(t), title);
    if (w === sizes[0][0]) {
      await shot('pin-card');
      if (phone) check('phone: the card hides Go home (nothing under it)', !(await boxes(['.fa-map-home']))[0]);
    }
    await M(() => document.querySelector('.rk-fm-card [data-go="close"]')?.click());
  }
  await page.setViewportSize(phone ? { width: 390, height: 664 } : { width: 1366, height: 860 }); await wait(600);
  check('a tap on a pin\'s drawn centre opens that pin\'s card at every window size (lessons 69)', tries >= 2 && hits === tries, `${hits}/${tries}`);

  // the boss card and a creature area card
  await M(() => { const m = window.gameEye.app.world.maps, b = m.layers.items('bosses')[0]; m.full.go({ x: b.x, z: b.z, mpp: 8 }); m.full.openItem('bosses', b.id); }); await mapSettle();
  check('the boss pin\'s card', /Crystal Titan/.test(await M(() => document.querySelector('.rk-fm-card:not([hidden]) b')?.textContent || '')));
  await shot('boss-card');
  await M(() => { const m = window.gameEye.app.world.maps, s = m.layers.items('spawns')[0]; m.full.go({ x: s.x, z: s.z, mpp: 6 }); m.full.openItem('spawns', s.id); }); await mapSettle();
  await shot('spawn-card');
  await M(() => document.querySelector('.rk-fm-card [data-go="close"]')?.click());

  // ---------------------------------------------------------------- filters: every chip hides and shows its layer
  await M(([x, z]) => window.gameEye.app.world.maps.full.go({ x, z, mpp: 6 }), home); await mapSettle();
  await tap('[data-fm="layers"]'); await wait(300);
  check('Filters opens the chips', await M(() => window.gameEye.app.world.maps.full.filtersOpen));
  await shot('filters');
  const bad = [];
  for (const c of chips) {
    if (!c.count || c.count === '0 m') continue;
    const road = c.id.startsWith('roads.');
    await M(id => { const m = window.gameEye.app.world.maps, it = m.layers.items(id)[0]; if (it) m.full.go({ x: it.x, z: it.z, mpp: 6 }); }, c.id); await wait(250);
    const val = () => (road ? M(() => window.gameEye.app.world.maps.stats.roadsDrawn) : layerIn(c.id));
    const before = await val();
    await tap(`.rk-chip[data-layer="${c.id}"]`); await wait(250);
    const off = await val();
    await tap(`.rk-chip[data-layer="${c.id}"]`); await wait(250);
    const back = await val();
    const ok = road ? (off < before && back === before) : (before && !off && back);
    if (!ok) bad.push(`${c.id} ${before}/${off}/${back}`);
  }
  check('every chip hides and shows its layer', !bad.length, bad.join(', ') || 'all');
  await tap('[data-layer="spawns"]'); await wait(250);     // one off: kept in the save
  await tap('[data-lf="done"]'); await wait(300);

  // ---------------------------------------------------------------- a custom pin
  await M(([x, z]) => window.gameEye.app.world.maps.full.go({ x: x - 200, z: z + 150, mpp: 4 }), home); await mapSettle();
  const spot = await M(() => {
    const m = window.gameEye.app.world.maps, r = document.querySelector('.rk-fullmap').getBoundingClientRect();
    for (let k = 0; k < 60; k++) { const x = r.width * (0.3 + (k % 6) * 0.07), y = r.height * (0.3 + Math.floor(k / 6) * 0.04); if (!m.full.hit(x, y, 30)) return { x: r.left + x, y: r.top + y }; }
    return null;
  });
  await tapAt(spot.x, spot.y); await wait(300);
  await tap('.rk-fm-card [data-go="pin"]'); await wait(300);
  await page.locator('.rk-fm-edit input').fill('Iron camp');
  await tap('.rk-fm-edit [data-shape="star"]'); await tap('.rk-fm-edit [data-color="4"]'); await wait(200);
  await shot('pin-editor');
  await tap('.rk-fm-edit [data-pe="save"]'); await wait(800);
  const saved = await M(() => window.gameEye.app.link.view.me.pins);
  check('the pin goes into the save (the sim has it)', saved.length === 1 && saved[0].label === 'Iron camp' && saved[0].shape === 'star' && saved[0].color === 4, JSON.stringify(saved));
  const pp = await M(p => { const m = window.gameEye.app.world.maps, r = document.querySelector('.rk-fullmap').getBoundingClientRect(), [x, y] = m.full.screenOf(p.x, p.z); return { x: r.left + x, y: r.top + y }; }, saved[0]);
  await tapAt(pp.x, pp.y); await wait(300);
  await tap('.rk-fm-card [data-go="route"]'); await wait(400);
  await shot('custom-pin');
  check('Mark route on the pin', await M(() => window.gameEye.app.world.maps.route?.layer === 'pins'));
  await M(() => document.querySelector('.rk-fm-card [data-go="close"]')?.click());

  // ---------------------------------------------------------------- the controller
  await press(3);
  check('pad Y opens the filters', await M(() => window.gameEye.app.world.maps.full.filtersOpen));
  await press(15); await press(15);
  const focused = await M(() => document.querySelector('.rk-fm-layers .rk-pad-focus')?.dataset.layer || '');
  const was = await M(id => document.querySelector(`.rk-chip[data-layer="${id}"]`)?.getAttribute('aria-pressed'), focused);
  await press(0);
  const now = await M(id => document.querySelector(`.rk-chip[data-layer="${id}"]`)?.getAttribute('aria-pressed'), focused);
  check('pad d-pad walks the chips, A toggles one', !!focused && was !== now, `${focused} ${was} → ${now}`);
  await shot('pad-filters');
  await press(0);                                           // back as it was
  await press(1);
  check('pad B closes the filters (the map stays)', !(await M(() => window.gameEye.app.world.maps.full.filtersOpen)) && await isOpen());
  await M(() => { const m = window.gameEye.app.world.maps, t = m.layers.items('towns')[0]; m.full.go({ x: t.x + 2, z: t.z - 1, mpp: 4 }); }); await wait(600);
  check('pad: the crosshair rings the pin under it', await M(() => !document.querySelector('.rk-fm-cross').hidden && !!window.gameEye.app.world.maps.full.focusItem));
  await shot('pad-crosshair');
  await press(0); await wait(200);
  const padTitle = await M(() => document.querySelector('.rk-fm-card:not([hidden]) b')?.textContent || '');
  const townTitle = await M(() => window.gameEye.app.world.maps.layers.items('towns')[0].card.title);
  check('pad A opens the card of the pin under the crosshair', padTitle === townTitle, `${padTitle} / ${townTitle}`);
  await press(1);
  await press(2);
  check('pad X opens a new pin\'s editor', await M(() => window.gameEye.app.world.maps.full.editorOpen));
  await press(1);
  check('pad B closes the editor (the map stays)', !(await M(() => window.gameEye.app.world.maps.full.editorOpen)) && await isOpen());
  let onHome = false;
  for (let k = 0; k < 12 && !onHome; k++) { await press(k < 1 ? 13 : 14); onHome = await M(() => !!document.querySelector('.fa-map-home.rk-pad-focus')); }
  if (!onHome) for (let k = 0; k < 12 && !onHome; k++) { await press(15); onHome = await M(() => !!document.querySelector('.fa-map-home.rk-pad-focus')); }
  check('pad d-pad reaches Go home inside the map', onHome);
  await shot('pad-gohome');
  await press(1); await press(1);
  check('the map closes with pad B', !(await isOpen()));
  await M(() => { window.__padOn = false; }); await wait(4300);

  // ---------------------------------------------------------------- the other ways out: ✕, Esc, M
  await openMap(); await tap('[data-fm="close"]'); await wait(300);
  check('the map closes with ✕ Close', !(await isOpen()));
  if (!phone) {
    await page.keyboard.press('KeyM'); await wait(500); check('M opens the map', await isOpen());
    await page.keyboard.press('KeyM'); await wait(400); check('the map closes with M', !(await isOpen()));
    await page.keyboard.press('KeyM'); await wait(500); await page.keyboard.press('Escape'); await wait(400);
    check('the map closes with Esc', !(await isOpen()));
  }

  // ---------------------------------------------------------------- the save: Save → reload → Continue keeps the pin and the filter
  await M(() => window.gameEye.saveNow());
  await wait(800);
  await page.goto('http://localhost:8401/prototypes/farhaul/?debug=1&continue=1');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 500000, polling: 500 });
  await wait(2500);
  const kept = await M(() => ({ pins: window.gameEye.app.world.maps.pins.list, hidden: window.gameEye.app.world.maps.layers.hidden() }));
  check('after Save → reload → Continue: the pin and the filter are back', kept.pins.length === 1 && kept.pins[0].label === 'Iron camp' && kept.hidden.includes('spawns'), JSON.stringify(kept));
  check('no sideways scroll', !(await M(() => document.documentElement.scrollWidth > innerWidth + 1)));
} catch (e) { errors.push('TOOL ' + (e.stack || e.message)); console.error(e); }
finally {
  check('0 console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  const pass = results.filter(r => r.ok).length;
  writeFileSync(`${out}/h13-${tag}.json`, JSON.stringify({ pass, of: results.length, results, numbers, errors }, null, 1));
  log(`${tag}: ${pass}/${results.length}`);
  await ctx.close();
}
