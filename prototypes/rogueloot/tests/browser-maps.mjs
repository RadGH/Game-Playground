// The minimap and the region map (live report #2, 2026-11-16), on desktop and a 390 px phone (plus a 360 px phone for
// the corner): the minimap draws the hero and an exit, M opens the region map with the exits named, Esc / M close it,
// Tab and the tab button reach the world map and come back, the minimap can be hidden and that sticks, and explored
// cells survive a reload. Needs the DEV server: node prototypes/rogueloot/tests/browser-maps.mjs <shotDir> [base]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const SP = process.argv[2] || 'test-results/rogueloot-maps', BASE = process.argv[3] || 'http://localhost:8581';
mkdirSync(SP, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0;
const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) fails++; };
const overlap = (a, c) => a && c && a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;

async function run(name, w, h, mobile) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/prototypes/rogueloot/?zone=kings_road');
  await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Mapa'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on'); await p.click('#solo');
  await p.waitForFunction(() => window.gameEye?.state().screen === 'game' && window.gameEye.state().area === 'kings_road', null, { timeout: 30000 });
  await p.waitForFunction(() => window.gameEye.maps().pins.some(x => x.kind === 'me'), null, { timeout: 15000 });
  // walk west a little toward the Thornwood exit (start is at -142, 70; the exit at -154, 70) so it is on the minimap
  await p.keyboard.down('KeyA'); await p.waitForTimeout(700); await p.keyboard.up('KeyA'); await p.waitForTimeout(500);
  const mm = await p.evaluate(() => window.gameEye.maps());
  ok(mm.pins.some(x => x.kind === 'me'), `${name}: minimap shows the hero`);
  ok(mm.pins.some(x => x.kind === 'exit' && /Thornwood/.test(x.name)), `${name}: minimap shows the Thornwood exit`);
  ok(mm.fog, `${name}: fog of war is on in a field zone`);
  // the minimap keeps clear of the other HUD pieces
  const boxes = await p.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; }; return { mm: r('.minimap'), me: r('.me-frame'), tg: r('.tg-frame'), bag: r('.bag-btn'), menu: r('.menu-btn'), quest: r('.quest-track'), arc: r('#fight.touch .arc-btn.recall'), party: r('.party') }; });
  ok(boxes.mm && boxes.mm.right <= w && boxes.mm.left >= 0, `${name}: minimap on screen (${boxes.mm && Math.round(boxes.mm.right - boxes.mm.left)} px)`);
  for (const k of ['me', 'bag', 'menu', 'quest', 'arc', 'party']) ok(!overlap(boxes.mm, boxes[k]), `${name}: minimap does not cover ${k}`);
  await p.screenshot({ path: `${SP}/${name}-minimap.png` });
  // M opens the region map (a phone has no M: it taps the minimap instead)
  if (mobile) await p.tap('.mm-canvas'); else await p.keyboard.press('KeyM');
  await p.waitForSelector('.rmap'); await p.waitForTimeout(400);
  const rm = await p.evaluate(() => window.gameEye.maps().region);
  ok(rm.open, `${name}: region map opens`);
  ok(rm.places.some(x => x.kind === 'exit' && /Thornwood/.test(x.name)) && rm.places.some(x => x.kind === 'entrance' && /Barrow/.test(x.name)), `${name}: region map lists the Thornwood exit and the Old Barrow entrance`);
  ok(rm.places.some(x => x.kind === 'waypoint'), `${name}: region map lists the waypoint`);
  ok(rm.pins.includes('me'), `${name}: region map draws the hero`);
  await p.screenshot({ path: `${SP}/${name}-region.png` });
  // zoom in with the button, then a place in the list centres the map on it
  await p.click('.rm-zoom [data-z="1"]'); const z1 = await p.evaluate(() => window.gameEye.maps().region.scale);
  ok(z1 > rm.scale, `${name}: zoom in (${rm.scale} -> ${z1})`);
  await p.click('.rm-row:has-text("Old Barrow")'); await p.waitForTimeout(200);
  const rm2 = await p.evaluate(() => window.gameEye.maps().region);
  ok(Math.abs(rm2.cx - 109) < 3 && Math.abs(rm2.cz - 44) < 3, `${name}: pressing a place centres the map on it (${rm2.cx}, ${rm2.cz})`);
  ok(await p.isVisible('.rm-card'), `${name}: the place's card shows`);
  await p.screenshot({ path: `${SP}/${name}-region-place.png` });
  if (!mobile) {
    // drag pans
    const box = await p.locator('.rm-view canvas').boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 6 }); await p.mouse.up();
    const rm3 = await p.evaluate(() => window.gameEye.maps().region);
    ok(rm3.cx < rm2.cx - 5, `${name}: dragging pans the map (${rm2.cx} -> ${rm3.cx})`);
    // Tab -> world map, Tab -> back, Esc closes, M again opens and M closes
    await p.keyboard.press('Tab'); await p.waitForSelector('.map-modal');
    ok(await p.isVisible('.map-tabs [data-region]'), `${name}: the world map has the This area tab`);
    await p.screenshot({ path: `${SP}/${name}-world.png` });
    await p.keyboard.press('Tab'); await p.waitForSelector('.rmap');
    ok(!(await p.$('.map-modal')), `${name}: Tab comes back to the region map`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    ok(!(await p.$('.rmap')) && !(await p.isVisible('.modal:not(.rmap) .panel h2:has-text("Menu")').catch(() => false)), `${name}: Esc closes the region map (and does not open the menu)`);
    await p.keyboard.press('KeyM'); await p.waitForSelector('.rmap'); await p.keyboard.press('KeyM'); await p.waitForTimeout(150);
    ok(!(await p.$('.rmap')), `${name}: M closes the region map`);
  } else {
    await p.click('.rm-tabs [data-tab="world"]'); await p.waitForSelector('.map-modal');
    await p.screenshot({ path: `${SP}/${name}-world.png` });
    await p.click('.map-tabs [data-region]'); await p.waitForSelector('.rmap');
    ok(true, `${name}: the tab buttons switch world <-> region`);
    await p.click('.rm-x'); await p.waitForTimeout(150);
    ok(!(await p.$('.rmap')), `${name}: the close button closes the region map`);
  }
  // hide the minimap; it stays hidden after a reload; explored cells survive the reload too
  await p.click('.mm-hide'); ok(await p.isVisible('.mm-open') && !(await p.isVisible('.minimap')), `${name}: the minimap hides to a button`);
  const seenBefore = await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('rogueloot.explored.v1') || '{}'); return Object.keys(a).length; });
  await p.evaluate(() => dispatchEvent(new Event('pagehide')));
  const saved = await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('rogueloot.explored.v1') || '{}'); const h = Object.values(a)[0] || {}; return h.kings_road || ''; });
  ok(/^\d+x\d+:/.test(saved), `${name}: explored cells saved for this hero (${saved.length} chars, ${seenBefore} hero before flush)`);
  await p.reload(); await p.waitForSelector('.hero.on'); await p.click('#solo');
  await p.waitForFunction(() => window.gameEye?.state().area === 'kings_road', null, { timeout: 30000 }).catch(async e => { await p.screenshot({ path: `${SP}/${name}-reload-fail.png` }); console.log(JSON.stringify(await p.evaluate(() => ({ s: window.gameEye?.state?.().screen, a: window.gameEye?.state?.().area, msg: document.querySelector('#title-msg')?.textContent })))); throw e; }); await p.waitForTimeout(800);
  ok(await p.isVisible('.mm-open') && !(await p.isVisible('.minimap')), `${name}: hidden stays hidden after a reload`);
  await p.click('.mm-open'); ok(await p.isVisible('.minimap'), `${name}: the button brings the minimap back`);
  ok(errs.length === 0, `${name}: no console errors${errs.length ? ' — ' + errs.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}
await run('desktop', 1280, 720, false);
await run('phone390', 390, 844, true);
await run('phone360', 360, 640, true);
await b.close();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
