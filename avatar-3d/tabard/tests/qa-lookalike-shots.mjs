// P1d look-alike sets: the four sets side by side at game distance, before (the old paintings, from each item's
// `recolouredFrom` / the copy's `reskinOf`) and after — Wanderer, Hooded pilgrim, Ironjaw knight, Tower banneret.
//   node avatar-3d/tabard/tests/qa-lookalike-shots.mjs [outDir]   (dev server 8401; takes the browser lock)
//   -> <outDir>/lineup_<view>.png (before on top, after below), view = front34 (7 m, Wyrmroad-ish) | back (Oathwild's camera)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'avatar-3d/tabard/shots/lookalike';
mkdirSync(out, { recursive: true });
const SETS = [['cloth', 'Wanderer'], ['pilgrim', 'Hooded pilgrim'], ['knight', 'Ironjaw knight'], ['banneret', 'Tower banneret']];
const VIEWS = { front34: { from: [3.2, 3.2, 7.4], at: [0, 1.0, 0] }, back: { from: [-1.0, 2.1, -6.2], at: [0, 1.1, 0] }, side: { from: [9, 1.6, 0.6], at: [0, 1.0, 0] } };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 420 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const shots = {};
for (const phase of ['before', 'after']) {
  // a fresh page per phase: composed paintings are cached by item, and 'before' borrows the same item ids
  await page.goto('http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=male&set=bare');
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors?.[0], null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(async ([SETS, phase]) => {
    const T = window.__tabard, { createTabard, loadTabardData } = await import('./js/tabard.js'), D = await loadTabardData();
    for (const a of T._line || []) { T.view.scene.remove(a.group); a.dispose(); }
    T.actors[0].group.visible = false;
    const old = id => { const it = D.items.items[id]; return it.reskinOf && D.items.items[it.reskinOf] && !it.faction ? it.reskinOf : id; };
    const saved = {};
    if (phase === 'before') for (const [id, it] of Object.entries(D.items.items)) if (it.recolouredFrom) { saved[id] = { ...it }; Object.assign(it, it.recolouredFrom); }
    T._line = [];
    let x = -3.3;
    for (const [i, [sid]] of SETS.entries()) for (const body of ['male', 'female']) {
      const items = D.items.sets[sid].items.map(id => phase === 'before' ? old(id) : id);
      const t = await createTabard({ body, items, clip: 'idle', calm: 0.6, texSize: 1024 });
      t.group.position.x = x; x += 0.95 + (body === 'female' ? 0.35 : 0);
      T.view.scene.add(t.group); T._line.push(t);
      t.play('idle', 0); for (let k = 0; k < 20; k++) t.update(1 / 30);
    }
    for (const [id, it] of Object.entries(saved)) D.items.items[id] = it;
    T.__freeze = true;
  }, [SETS, phase]);
  for (const [v, cam] of Object.entries(VIEWS)) {
    await page.evaluate(cam => { const V = window.__tabard.view; V.controls.target.set(...cam.at); V.camera.position.set(...cam.from); V.controls.update(); }, cam);
    await page.waitForTimeout(400);
    (shots[v] ||= {})[phase] = (await page.screenshot({ type: 'png' })).toString('base64');
  }
}
for (const [v, s] of Object.entries(shots)) {
  const p2 = await browser.newPage({ viewport: { width: 960, height: 900 } });
  await p2.setContent(`<body style="margin:0;background:#111;color:#eee;font:14px system-ui">
    <div style="padding:4px 8px">Before — ${SETS.map(s => s[1]).join(' · ')} (man, woman each)</div><img src="data:image/png;base64,${s.before}">
    <div style="padding:4px 8px">After — Hooded pilgrim in undyed wool + muted green, Ironjaw knight in dark gunmetal + brass</div><img src="data:image/png;base64,${s.after}"></body>`);
  await p2.screenshot({ path: `${out}/lineup_${v}.png`, fullPage: true }); await p2.close();
  console.log(`${out}/lineup_${v}.png`);
}
console.log(errs.length ? errs : 'no errors');
await browser.close();
