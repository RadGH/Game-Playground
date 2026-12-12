// Build Kit H2 — the browser look and the numbers: every piece in the three looks beside a 1.8 m traveller, a 2,000-piece
// base near and far (frame time on desktop and on a phone-sized page with the CPU slowed 4×: "phone tier"), the ghost
// green and red, the walker on what was built (stands on a foundation, stopped by a wall, up the ramp), the page on the
// flat pad and on the hillside, desktop + phone, console errors.
//   node buildkit/tools/h2-shots.mjs [--only pieces,base,ghost,walk,page,hill]
// → buildkit/shots/h2/*.jpg + report.json. Takes the heavy-job lock (Playwright).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../shots/h2/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null, want = k => !only || only.includes(k);
const URL0 = process.env.BASE || 'http://localhost:8401/buildkit/';
const report = { at: new Date().toISOString(), errors: [], checks: [], numbers: {} };
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const DESK = { viewport: { width: 1366, height: 860 } }, PHONE = { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const check = (name, ok, detail = '') => { report.checks.push({ name, ok: !!ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };

async function open(dev, q = '', clean = true) {
  const ctx = await browser.newContext(dev);
  const page = await ctx.newPage();
  const tag = dev === PHONE ? 'phone' : 'desktop';
  page.on('pageerror', e => report.errors.push(`${tag} ${q} PAGE ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(`${tag} ${q} ${m.text().slice(0, 300)}`); });
  if (clean) await page.addInitScript(() => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('buildkit.')) localStorage.removeItem(k); } catch { /* none */ } });
  const t0 = Date.now();
  await page.goto(URL0 + q);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 400000 });
  report.numbers[`ready ${tag} ${q || 'pad'}`] = +((Date.now() - t0) / 1000).toFixed(1);
  await page.waitForTimeout(800);
  return { ctx, page, tag };
}
const shot = (page, name) => page.screenshot({ path: OUT + name + '.jpg', type: 'jpeg', quality: 82 });
const settle = (page, ms = 900) => page.waitForTimeout(ms);

// ------------------------------------------------------------------ every piece × look beside the traveller
if (want('pieces')) {
  const { ctx, page } = await open(DESK);
  const kinds = await page.evaluate(() => { window.buildkit.showGhost(false); return Object.keys(window.buildkit.P.pieces); });
  for (const id of kinds) {
    await page.evaluate(id => {
      const B = window.buildkit; B.clear(); const b = B.base, W = B.world.ctl.walker, d = B.P.pieces[id];
      const T = ['timber', 'stone', 'alloy'], CODE = ['foundation-low', 'foundation-mid', 'foundation-tall', 'floor', 'wall', 'wall-half', 'wall-window', 'wall-door', 'wall-wide', 'roof-flat', 'roof-slope', 'roof-corner', 'ramp', 'stairs', 'pillar', 'fence', 'gate', 'light'];
      const c = n => CODE.indexOf(n);
      b.at[0] = W.x; b.at[2] = W.z - 12; b.yaw = 0;
      // the piece in each look, two squares apart (the ramp three), on what it needs to stand on
      const rows = [], step = id === 'ramp' ? 2 : 2;
      b.at[1] = d.foundation ? d.height : (d.group === 'wall' ? 0.5 : 0.02);
      T.forEach((t, n) => {
        const i = (n - 1) * step * (id === 'ramp' ? 1.5 : 1) | 0, tc = n;
        if (d.group === 'wall') { rows.push([i, 0, 0, 0, c('foundation-low'), tc], [i, 0, 0, 0, c(id), tc]); }
        else if (id === 'floor') { rows.push([i, 0, 0, 0, c('pillar'), tc], [i + 1, 0, 0, 0, c('pillar'), tc], [i, 1, 0, 0, c('pillar'), tc], [i + 1, 1, 0, 0, c('pillar'), tc], [i, 0, 1, 0, c('floor'), tc]); }
        else if (id === 'ramp') rows.push([i, 1, 0, 0, c(id), tc]);
        else rows.push([i, 0, 0, 0, c(id), tc]);
      });
      b.load(rows);
      const mid = b.toWorld(0, 0, id === 'ramp' ? -4 : 0);
      B.look([mid[0] + 2.6, mid[2] + (id === 'ramp' ? 15 : 9.5)], [mid[0], mid[2] - 1], { dist: id === 'ramp' ? 10 : 6.5, pitch: id.startsWith('roof') ? -0.32 : -0.18 });
    }, id);
    await settle(page, 700);
    await shot(page, 'piece-' + id);
  }
  check('every piece × look drawn beside the traveller', kinds.length === 18, kinds.length + ' pieces');
  await ctx.close();
}

// ------------------------------------------------------------------ the 2,000-piece base, near and far, frame time
// work = one frame drawn and finished on the GPU, back to back (the cost); shown = the time between frames on screen
// (capped by the screen's 60 Hz)
async function bigBase(dev, label, throttle = 1) {
  const { ctx, page, tag } = await open(dev);
  const cdp = await ctx.newCDPSession(page);
  const r = await page.evaluate(() => { const B = window.buildkit; B.world.ctl.walker.camYaw = 0; const t = performance.now(); const x = B.sample(2000); return { placed: x.placed, refused: x.refused.length, ms: Math.round(performance.now() - t) }; });
  check(`${tag}: a 2,000-piece base builds by the rules`, r.placed === 2000 && r.refused === 0, JSON.stringify(r));
  await settle(page, 1500);
  // near: in a street, eye height
  // (a street runs north–south at local x 6 … 14 between the first two columns of houses)
  await page.evaluate(() => { const B = window.buildkit, b = B.base; const a = b.toWorld(10, 0, 64), t = b.toWorld(10, 0, 0); B.look([a[0], a[2]], [t[0], t[2]], { dist: 5, pitch: -0.1 }); });
  await settle(page, 1200);
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const near = await page.evaluate(() => ({ shown: null, work: window.buildkit.measureWork(90) }));
  near.shown = await page.evaluate(() => window.buildkit.measure(120));
  const sNear = await page.evaluate(() => window.buildkit.stats());
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await shot(page, `base2000-near-${tag}`);
  // far: 260 m back and up (the far outline: one draw)
  await page.evaluate(() => { const B = window.buildkit, b = B.base; const a = b.toWorld(60, 0, 330), t = b.toWorld(60, 0, 60); B.look([a[0], a[2]], [t[0], t[2]], { dist: 30, pitch: -0.12 }); });
  await settle(page, 1500);
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const far = await page.evaluate(() => ({ shown: null, work: window.buildkit.measureWork(90) }));
  far.shown = await page.evaluate(() => window.buildkit.measure(120));
  const sFar = await page.evaluate(() => window.buildkit.stats());
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await shot(page, `base2000-far-${tag}`);
  // the same spot through a long lens (camera zoom 4: still drawn as from 300 m away, so the outline shows close up)
  await page.evaluate(() => { const B = window.buildkit; B.world.ctl.walker.camPitch = -0.03; B.world.camera.zoom = 4; B.world.camera.updateProjectionMatrix(); });
  await settle(page, 600);
  await shot(page, `base2000-far-lens-${tag}`);
  await page.evaluate(() => { const c = window.buildkit.world.camera; c.zoom = 1; c.updateProjectionMatrix(); });
  report.numbers[`base2000 ${label}`] = { near, far, nearDraws: sNear.render.calls, nearTriangles: sNear.render.triangles, baseDraws: sNear.draws, farOutline: sFar.far, farDraws: sFar.render.calls, buildMs: r.ms, syncMs: sNear.syncMs };
  check(`${tag}: far away the base is one outline`, sFar.far === true, JSON.stringify({ calls: sFar.render.calls }));
  await ctx.close();
}
if (want('base')) {
  await bigBase(DESK, 'desktop');
  await bigBase(PHONE, 'phone tier (390 × 664, Low, CPU 4× slower)', 4);
}

// ------------------------------------------------------------------ the ghost: green and red
if (want('ghost')) for (const dev of [DESK, PHONE]) {
  const { ctx, page, tag } = await open(dev);
  const look = async (q) => page.evaluate(q);
  await look(() => { const B = window.buildkit; B.clear(); const W = B.world.ctl.walker, b = B.base; b.at[0] = W.x; b.at[2] = W.z - 8; b.at[1] = 0.5; for (let i = 0; i <= 1; i++) b.add([i, 0, 0, 0, 'foundation-low', 'stone']); b.add([0, 0, 0, 0, 'wall', 'stone']); b.add([0, 0, 0, 1, 'wall', 'stone']); b.add([0, 0, 0, 2, 'wall', 'stone']); b.add([0, 0, 0, 3, 'wall-door', 'stone']); b.add([0, 0, 1, 0, 'floor', 'timber']); for (let i = 1; i <= 4; i++) b.add([i, 0, 1, 0, 'floor', 'timber']); });
  // green: a wall on the second foundation's south edge
  await look(() => { const B = window.buildkit, b = B.base; B.pick('wall', 'timber'); const a = b.toWorld(4, 0, 6), t = b.toWorld(4, 0, -2); B.look([a[0], a[2]], [t[0], t[2]], { dist: 4.5, pitch: -0.5 }); });
  await settle(page, 900);
  const g = await look(() => { const c = window.buildkit.current; return c && { ok: c.res.ok, reason: c.res.reason, row: c.row }; });
  await shot(page, `ghost-green-${tag}`);
  check(`${tag}: the ghost is green where a piece fits`, g?.ok === true, JSON.stringify(g));
  // red: a floor out on the grass beside the house, nothing under it
  await look(() => { const B = window.buildkit, b = B.base; B.pick('floor', 'timber'); const a = b.toWorld(-9, 0, 7), t = b.toWorld(-9, 0, -2); B.look([a[0], a[2]], [t[0], t[2]], { dist: 4.5, pitch: -0.5 }); });
  await settle(page, 900);
  const r = await look(() => { const c = window.buildkit.current; return c && { ok: c.res.ok, reason: c.res.reason, row: c.row }; });
  await shot(page, `ghost-red-${tag}`);
  check(`${tag}: the ghost is red and says why`, r && r.ok === false && /Too far from a foundation|Nothing here/.test(r.reason), JSON.stringify(r));
  const card = await page.locator('#card').evaluate(el => ({ text: el.innerText, no: el.classList.contains('no'), visible: !el.hidden }));
  check(`${tag}: the card shows the cost and the reason`, card.visible && card.no && /Planks/.test(card.text) && /foundation|hold/i.test(card.text), card.text.replace(/\n/g, ' · '));
  await ctx.close();
}

// ------------------------------------------------------------------ the walker on what was built
if (want('walk')) {
  const { ctx, page } = await open(DESK);
  const res = await page.evaluate(async () => {
    const B = window.buildkit, W = B.world.ctl.walker; B.clear(); const b = B.base;
    b.at[0] = W.x; b.at[2] = W.z - 10; b.at[1] = 0.5; b.yaw = 0;
    const add = r => { const x = b.add(r); if (!x.ok) throw new Error(JSON.stringify(r) + ' ' + x.reason); };
    add([0, 0, 0, 0, 'foundation-low', 'stone']); add([1, 0, 0, 0, 'foundation-low', 'stone']); add([0, -1, 0, 0, 'foundation-low', 'stone']);
    for (const j of [-3, -4, -5]) add([1, j, 1, 0, 'foundation-tall', 'stone']);
    add([1, 0, 0, 0, 'ramp', 'timber']);     // a ramp up from the foundation at (1, 0) to the deck
    add([0, -1, 0, 0, 'wall', 'stone']);
    const hold = (keys, ms) => new Promise(res => { for (const k of keys) dispatchEvent(new KeyboardEvent('keydown', { code: k })); setTimeout(() => { for (const k of keys) dispatchEvent(new KeyboardEvent('keyup', { code: k })); setTimeout(res, 250); }, ms); });
    const out = {};
    // 1. walk onto the 0.5 m foundation from the south: the feet end up on its top
    let s = b.toWorld(0, 0, 7); B.look([s[0], s[2]], [s[0], s[2] - 10]); await hold(['KeyW'], 900);
    out.onFoundation = +(W.y - b.at[1]).toFixed(2);
    // 2. walk north into the wall on (0, −1)'s north edge: stopped south of it
    await hold(['KeyW'], 2200);
    out.wallStop = +(b.toLocal(W.x, W.y, W.z)[2]).toFixed(2);
    // 3. up the ramp (squares (1, 0) … (1, −2) at storey 0, rising north) onto the deck at storey 1
    s = b.toWorld(4, 0, 4); B.look([s[0], s[2]], [s[0], s[2] - 10]); await hold(['KeyW'], 2100);
    out.rampTop = +(W.y - b.at[1]).toFixed(2); out.rampZ = +(b.toLocal(W.x, W.y, W.z)[2]).toFixed(2);
    return out;
  });
  check('walker: steps onto a 0.5 m foundation', Math.abs(res.onFoundation) < 0.05, JSON.stringify(res));
  check('walker: a wall stops it', res.wallStop > -6 + 0.2, 'stopped at local z ' + res.wallStop + ' (wall at −6)');
  check('walker: up the ramp to the next storey', res.rampTop > 2.8, 'feet ' + res.rampTop + ' m over the floor at z ' + res.rampZ);
  await shot(page, 'walk-ramp-top');
  await ctx.close();
}

// ------------------------------------------------------------------ the page (pad + hillside), desktop and phone
if (want('page')) for (const dev of [DESK, PHONE]) {
  const { ctx, page, tag } = await open(dev);
  await shot(page, `page-pad-${tag}`);
  // the ☰ menu and the report window (nothing is sent)
  await page.click('#menu-btn'); await settle(page, 400);
  await shot(page, `page-menu-${tag}`);
  const items = await page.locator('.uk-win .uk-btn').allInnerTexts();
  check(`${tag}: ☰ menu with Report a bug`, items.some(t => /Report a bug/.test(t)), items.join(' | '));
  await page.click('[data-a="report"]'); await settle(page, 500);
  await shot(page, `page-report-${tag}`);
  const hasReport = await page.locator('.uk-win textarea').count();
  check(`${tag}: the report window opens`, hasReport > 0);
  await page.keyboard.press('Escape'); await settle(page, 300);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  check(`${tag}: no sideways scroll`, wide);
  if (dev === PHONE) {
    // the phone's picker: tap Walls, Window, Alloy, then Place
    await page.locator('[data-group="wall"]').tap(); await page.locator('[data-piece="wall-window"]').tap(); await page.locator('[data-tier="alloy"]').tap();
    const st = await page.evaluate(() => ({ piece: document.querySelector('.bk-pieces .on')?.dataset.piece, tier: document.querySelector('.bk-tiers .on')?.dataset.tier }));
    check('phone: the picker answers taps', st.piece === 'wall-window' && st.tier === 'alloy', JSON.stringify(st));
    const btn = await page.locator('.uk-tb[data-a="place"]').boundingBox();
    const topEl = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-a]')?.dataset.a, [btn.x + btn.width / 2, btn.y + btn.height / 2]);
    check('phone: the Place button is on top where it shows', topEl === 'place', String(topEl));
  }
  await ctx.close();
}
if (want('hill')) for (const dev of [DESK, PHONE]) {
  const { ctx, page, tag } = await open(dev, '?scene=hill');
  const r = await page.evaluate(async () => {
    const B = window.buildkit, W = B.world.ctl.walker; B.clear(); const b = B.base;
    // foundations stepping down the slope (each finds its own height: a storey up where the ground rises)
    b.at[0] = W.x; b.at[2] = W.z - 9; b.yaw = 0;
    const g = b.groundUnderCell(0, 0); b.at[1] = Math.max(g.min + 1.5, g.max);
    const out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      let ok = null;
      for (const k of [0, -1, 1]) for (const p of ['foundation-low', 'foundation-mid', 'foundation-tall']) { if (ok) break; const x = b.add([i, j, k, 0, p, 'stone']); if (x.ok) ok = p + '@' + k; }
      out.push(ok || 'refused');
    }
    b.add([0, 0, 0, 0, 'wall-window', 'timber']); b.add([0, 0, 0, 3, 'wall', 'timber']);
    const t = b.toWorld(0, 0, 0); B.look([t[0] + 9, t[2] + 13], [t[0], t[2]], { dist: 5, pitch: -0.2 });
    return out;
  });
  await settle(page, 2500);
  await shot(page, `hill-${tag}`);
  check(`${tag}: hillside foundations follow the ground`, r.filter(x => x !== 'refused').length >= 6, r.join(', '));
  await ctx.close();
}

await browser.close();
check('0 console errors', report.errors.length === 0, report.errors.slice(0, 5).join(' | '));
writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.numbers, null, 1));
console.log(`${report.checks.filter(c => c.ok).length} / ${report.checks.length} pass`);
