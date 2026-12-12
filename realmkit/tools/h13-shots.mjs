// Realm Kit H13 (2026-12-12, for Farhaul's map) — map layers on the review page in the browser: the realm's places as
// layers (towns, summits and passes, waterfalls, lakes as areas), the built-in roads by surface, the filter chips with
// counts (every chip hides and shows its layer; roads counted as drawn), a pin's card opened by a tap at its drawn
// centre at three window sizes (lessons 69), a custom pin made in the editor (name, star, teal) and kept after a reload,
// the corner map with the pins; a controller (a test pad the page reads): Y filters, d-pad + A a chip, B back, A the card
// under the crosshair, X a new pin, the d-pad onto the map's buttons; the map closed by ✕, Esc and B; 0 console errors.
//   node realmkit/tools/h13-shots.mjs      PHONE=1 (390 × 664, touch)   SEED=1   SIZE=8192
// → realmkit/shots/h13/<desk|phone>-*.jpg + numbers-<desk|phone>.json. Takes the heavy-job lock (Playwright).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../shots/h13/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const phone = !!process.env.PHONE, seed = +(process.env.SEED || 1), size = +(process.env.SIZE || 8192), tag = phone ? 'phone' : 'desk';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 664 } : { width: 1366, height: 860 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
await ctx.addInitScript(() => {
  const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; window.__padOn = false;
  navigator.getGamepads = () => (window.__padOn ? [pad] : []);
});
const page = await ctx.newPage();
const errs = [], results = [];
page.on('pageerror', e => errs.push('PAGE ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const N = { phone, seed, size, errors: errs, results };
const URL0 = `http://localhost:8401/realmkit/?seed=${seed}&size=${size}&time=11&day=0&clock=0&wx=clear&fauna=0&view=walk`;
const wait = ms => page.waitForTimeout(ms);
const shot = async name => { await page.screenshot({ path: `${OUT}${tag}-${name}.jpg`, type: 'jpeg', quality: 88 }); console.log('shot', tag, name); };
const M = (fn, arg) => page.evaluate(fn, arg);
const mapSettle = async () => { for (let k = 0; k < 60; k++) { if (await M(() => window.realmkit.maps.busy === 0)) break; await wait(250); } await wait(400); };
const tapAt = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const tapSel = async sel => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
/** Press a pad button for a few frames. */
const press = async (k, ms = 120) => { await M(k => { window.__padOn = true; window.__pad.buttons[k].pressed = true; window.__pad.timestamp++; }, k); await wait(ms); await M(k => { window.__pad.buttons[k].pressed = false; window.__pad.timestamp++; }, k); await wait(120); };
const isOpen = () => M(() => window.realmkit.maps.full.isOpen);
const openMap = async () => { if (await isOpen()) return; if (phone) await tapSel('.rk-mini'); else await page.keyboard.press('Digit2'); await wait(500); await mapSettle(); };
const layerIn = id => M(id => { const p = window.realmkit.maps.full.plan; return !!p && [...p.pins, ...p.dots, ...p.areas, ...p.lines].some(x => x.layer.id === id); }, id);
try {
  const t0 = Date.now();
  await page.goto(URL0);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  await M(() => { localStorage.removeItem('realmkit.pins.1'); localStorage.removeItem('realmkit.mapHidden'); });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  await M(() => { const p = document.getElementById('panel'); if (p && !p.hidden) document.getElementById('panel-btn').click(); });
  N.readyS = +((Date.now() - t0) / 1000).toFixed(1);
  for (let k = 0; k < 80; k++) { if (await M(() => window.realmkit.settled)) break; await wait(300); }
  await wait(1500);

  // ---------------------------------------------------------------- the map with every layer
  await openMap();
  check('the map opens', await isOpen());
  await M(() => { const m = window.realmkit.maps, t = window.realm.startTown?.() || window.realm.net.towns[0]; m.full.go({ x: t.x, z: t.z, mpp: 9 }); });
  await mapSettle();
  const chips = await M(() => window.realmkit.maps.layers.chips());
  N.chips = chips.map(c => `${c.label} ${c.count}`);
  check('filter chips with counts (places, your pins, roads by surface)', chips.length >= 9 && chips.some(c => c.id === 'roads.dirt') && chips.some(c => c.id === 'towns' && c.count > 0), N.chips.join(' · '));
  await shot('map-layers');

  // ---------------------------------------------------------------- lessons 69: a tap at a pin's drawn centre opens it, at three window sizes
  const sizes = phone ? [[390, 664], [664, 390], [430, 900]] : [[1366, 860], [1024, 700], [1600, 900]];
  let hits = 0, tries = 0;
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h }); await wait(500);
    await M(() => window.realmkit.maps.refresh()); await wait(300);
    const t = await M(() => {
      const m = window.realmkit.maps, p = m.full.plan; if (!p) return null;
      const r = document.querySelector('.rk-fullmap').getBoundingClientRect();
      const pin = p.pins.find(q => q.layer.id === 'towns' && q.px > 60 && q.py > 120 && q.px < r.width - 60 && q.py < r.height - 140);
      if (!pin) return null;
      const [sx, sy] = m.full.screenOf(pin.item.x, pin.item.z);
      return { x: r.left + sx, y: r.top + sy, label: pin.item.card?.title || pin.item.label, dx: sx - pin.px, dy: sy - pin.py };
    });
    if (!t) continue;
    tries++;
    await tapAt(t.x, t.y); await wait(300);
    const title = await M(() => document.querySelector('.rk-fm-card:not([hidden]) b')?.textContent || '');
    if (title === t.label && Math.abs(t.dx) < 0.01 && Math.abs(t.dy) < 0.01) hits++;
    if (w === sizes[0][0]) await shot('pin-card');
    await M(() => document.querySelector('.rk-fm-card [data-go="close"]')?.click());
  }
  await page.setViewportSize(phone ? { width: 390, height: 664 } : { width: 1366, height: 860 }); await wait(500);
  check('a tap on a pin\'s drawn centre opens that pin\'s card at every window size (lessons 69)', tries >= 2 && hits === tries, `${hits}/${tries}`);

  // ---------------------------------------------------------------- the filters: every chip hides and shows its layer
  await tapSel('[data-fm="layers"]'); await wait(300);
  check('Filters opens the chips', await M(() => window.realmkit.maps.full.filtersOpen));
  await shot('filters');
  const bad = [];
  for (const c of chips) {
    // (the layer's first item in the middle of the map, so it is in view)
    await M(id => { const m = window.realmkit.maps, it = m.layers.items(id)[0]; if (it) m.full.go({ x: it.x, z: it.z, mpp: 9 }); }, c.id); await wait(200);
    const before = c.id.startsWith('roads.') ? await M(() => window.realmkit.maps.stats.roadsDrawn) : await layerIn(c.id);
    await tapSel(`.rk-chip[data-layer="${c.id}"]`); await wait(200);
    await M(() => window.realmkit.maps.refresh()); await wait(150);
    const off = c.id.startsWith('roads.') ? await M(() => window.realmkit.maps.stats.roadsDrawn) : await layerIn(c.id);
    const pressed = await M(id => document.querySelector(`.rk-chip[data-layer="${id}"]`).getAttribute('aria-pressed'), c.id);
    await tapSel(`.rk-chip[data-layer="${c.id}"]`); await wait(200);
    await M(() => window.realmkit.maps.refresh()); await wait(150);
    const back = c.id.startsWith('roads.') ? await M(() => window.realmkit.maps.stats.roadsDrawn) : await layerIn(c.id);
    const ok = c.id.startsWith('roads.') ? (off <= before && back === before && pressed === 'false') : (c.count === 0 || (before && !off && back && pressed === 'false'));
    if (!ok) bad.push(`${c.id} ${before}/${off}/${back}/${pressed}`);
  }
  check('every chip hides and shows its layer', !bad.length, bad.join(', ') || `${chips.length} chips`);
  await tapSel('[data-lf="done"]'); await wait(200);

  // ---------------------------------------------------------------- a custom pin: tap open ground, Add pin, name / shape / colour
  // (open ground: nothing of a layer under the tap)
  const spot = await M(() => {
    const m = window.realmkit.maps, r = document.querySelector('.rk-fullmap').getBoundingClientRect();
    for (let k = 0; k < 60; k++) { const x = r.width * (0.3 + (k % 6) * 0.06), y = r.height * (0.3 + Math.floor(k / 6) * 0.04); if (!m.full.hit(x, y, 30)) return { x: r.left + x, y: r.top + y }; }
    return { x: r.left + r.width * 0.36, y: r.top + r.height * 0.42 };
  });
  await tapAt(spot.x, spot.y); await wait(300);
  await tapSel('.rk-fm-card [data-go="pin"]'); await wait(300);
  check('Add pin opens the editor inside the map', await M(() => window.realmkit.maps.full.editorOpen));
  await page.locator('.rk-fm-edit input').fill('Camp by the ridge');
  await tapSel('.rk-fm-edit [data-shape="star"]'); await tapSel('.rk-fm-edit [data-color="4"]'); await wait(200);
  await shot('pin-editor');
  await tapSel('.rk-fm-edit [data-pe="save"]'); await wait(400);
  const pin = await M(() => window.realmkit.maps.pins.list[0]);
  check('the pin is made (name, star, teal)', pin && pin.label === 'Camp by the ridge' && pin.shape === 'star' && pin.color === 4, JSON.stringify(pin));
  const pp = await M(p => { const m = window.realmkit.maps, r = document.querySelector('.rk-fullmap').getBoundingClientRect(), [x, y] = m.full.screenOf(p.x, p.z); return { x: r.left + x, y: r.top + y }; }, pin);
  await tapAt(pp.x, pp.y); await wait(300);
  check('a tap on the new pin opens its card (Edit, Remove, Mark route)', await M(() => { const c = document.querySelector('.rk-fm-card:not([hidden])'); return !!c && c.querySelector('b').textContent === 'Camp by the ridge' && !!c.querySelector('[data-go="edit"]') && !!c.querySelector('[data-go="route"]'); }));
  await tapSel('.rk-fm-card [data-go="route"]'); await wait(300);
  check('Mark route draws a line to the pin', await M(() => window.realmkit.maps.route?.layer === 'pins'));
  await shot('custom-pin');
  await M(() => document.querySelector('.rk-fm-card [data-go="close"]')?.click());

  // ---------------------------------------------------------------- the controller
  await M(() => { window.__padOn = true; });
  await press(3);
  check('pad Y opens the filters', await M(() => window.realmkit.maps.full.filtersOpen));
  await press(15); await press(15);
  const focused = await M(() => document.querySelector('.rk-fm-layers .rk-pad-focus')?.dataset.layer || document.querySelector('.rk-fm-layers .rk-pad-focus')?.dataset.lf || '');
  const was = await M(id => document.querySelector(`.rk-chip[data-layer="${id}"]`)?.getAttribute('aria-pressed'), focused);
  await press(0);
  const now = await M(id => document.querySelector(`.rk-chip[data-layer="${id}"]`)?.getAttribute('aria-pressed'), focused);
  check('pad d-pad walks the chips and A toggles one', !!focused && was !== now, `${focused} ${was} → ${now}`);
  await press(0);
  await shot('pad-filters');
  await press(1);
  check('pad B closes the filters (the map stays)', !(await M(() => window.realmkit.maps.full.filtersOpen)) && await isOpen());
  // the crosshair onto a town pin, A opens its card
  await M(() => { const m = window.realmkit.maps, t = m.layers.items('towns')[0]; m.full.go({ x: t.x + 3, z: t.z - 2, mpp: 6 }); });
  await wait(500);
  check('pad: a crosshair, the pin under it ringed', await M(() => !document.querySelector('.rk-fm-cross').hidden && !!window.realmkit.maps.full.focusItem));
  await shot('pad-crosshair');
  await press(0); await wait(200);
  const padTitle = await M(() => document.querySelector('.rk-fm-card:not([hidden]) b')?.textContent || '');
  const townName = await M(() => (t => t.card?.title || t.label)(window.realmkit.maps.layers.items('towns')[0]));
  check('pad A opens the card of the pin under the crosshair', padTitle === townName, `${padTitle} / ${townName}`);
  await press(1);
  check('pad B closes the card', !(await M(() => window.realmkit.maps.full.cardOpen)) && await isOpen());
  await press(2);
  check('pad X opens a new pin\'s editor', await M(() => window.realmkit.maps.full.editorOpen));
  await press(1);
  check('pad B closes the editor', !(await M(() => window.realmkit.maps.full.editorOpen)) && await isOpen());
  await press(13);
  check('pad d-pad moves onto the map\'s buttons', await M(() => !!document.querySelector('.rk-fm-tools .rk-pad-focus, .rk-fm-game .rk-pad-focus')));
  await press(1);
  check('pad B leaves the buttons (the map stays)', await isOpen());
  await press(1);
  check('the map closes with pad B', !(await isOpen()));
  await M(() => { window.__padOn = false; });
  await wait(4300);   // the pad goes quiet: no crosshair next time

  // ---------------------------------------------------------------- close by ✕ and by Esc
  await openMap();
  await tapSel('[data-fm="close"]'); await wait(300);
  check('the map closes with ✕ Close', !(await isOpen()));
  if (!phone) { await openMap(); await page.keyboard.press('Escape'); await wait(300); check('the map closes with Esc', !(await isOpen())); }

  // ---------------------------------------------------------------- the corner map with the pins; the pin after a reload
  await wait(1200);
  N.miniPins = await M(() => window.realmkit.maps.stats.miniPins);
  check('the corner map draws the pins near you', N.miniPins >= 1, `${N.miniPins}`);
  await shot('minimap');
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  const kept = await M(() => window.realmkit.maps.pins.list);
  check('the custom pin is kept after a reload', kept.length === 1 && kept[0].label === 'Camp by the ridge');
  await M(() => { localStorage.removeItem('realmkit.pins.1'); localStorage.removeItem('realmkit.mapHidden'); });   // the page as it was
  const sideways = await M(() => document.documentElement.scrollWidth > innerWidth + 1);
  check('no sideways scroll', !sideways);
  check('0 console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { errs.push('TOOL ' + (e.stack || e.message)); console.error(e); }
finally {
  N.pass = results.filter(r => r.ok).length; N.of = results.length;
  writeFileSync(`${OUT}numbers-${tag}.json`, JSON.stringify(N, null, 1));
  console.log(`${tag}: ${N.pass}/${N.of}`, errs.length ? errs : '');
  await browser.close();
}
