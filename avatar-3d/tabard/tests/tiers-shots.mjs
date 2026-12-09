// Civilian clothing tier sheets (O20, 2026-12-08) from the Clothing tiers tab and the crowd test.
//   node avatar-3d/tabard/tests/tiers-shots.mjs <what…> [--out=dir] [--port=8401]
//   ladder   one outfit of every tier, both bodies, front + back                         -> ladder_front.png, ladder_back.png
//   lineup   every finished outfit of each tier, man row + woman row, front + back       -> tier_<n>_<name>.png
//   colours  each new outfit in its colours (the woman for gowns)                        -> colours_<n>.png
//   close    close-ups: the tier hats, neck pieces, belts and capes, worn                 -> close_hats.png, close_neck.png, close_belts.png, close_capes.png
//   crowd    60 townsfolk dressed by wealth (crowd tab, outfits=wealth: Plain at the front, Splendid at the back) + frame time -> crowd_wealth.png + crowd.json
//   look     the tab as a person sees it (desktop + phone)                                -> page_<size>.png
// Heavy job: takes the machine-wide browser lock (tools/browser-guard.cjs via the patched Playwright).
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2), opt = k => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const what = args.filter(a => !a.startsWith('--')); if (!what.length) what.push('ladder', 'lineup', 'colours', 'close', 'crowd', 'look');
const out = opt('out') || 'avatar-3d/tabard/shots/clothing-tiers', port = opt('port') || '8401';
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const W = JSON.parse(readFileSync(new URL('../data/trades.json', import.meta.url), 'utf8'));
const NAMES = W.tiers.levels.map(l => l.name);
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
const errs = [];
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs,.stage-tools{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
async function open(w, h, extra = '', hide = true) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${PAGE}?tab=tiers${extra}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 240000 });
  if (hide) { await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); }
  return page;
}
/** dress (T.tiersSet), hold everyone at a moment of the idle, turn them, aim the camera (null = the tab's own framing) */
async function pose(page, patch, { yaw = 0, cam = null, target = null } = {}) {
  await page.evaluate(async ([patch, yaw, cam, target]) => {
    const T = window.__tabard; T.__freeze = true;
    if (patch) await T.tiersSet(patch);
    for (const a of T.actors) { a.group.rotation.y = yaw; a.play('idle', 0); a.update(0.001); let t = 0; while (t < 0.1) { a.update(1 / 60); t += 1 / 60; } }
    if (cam) { T.view.controls.target.set(...target); T.view.camera.position.set(...cam); T.view.controls.update(); }
  }, [patch, yaw, cam, target]);
  await page.waitForTimeout(250);
  return (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64');
}
async function sheet(tiles, cols, w, h, path, title = '') {
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:12px sans-serif">${title ? `<div style="padding:6px 8px;font-size:14px">${title}</div>` : ''}<div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:3px;top:3px;right:3px;background:#000b;padding:1px 4px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path, fullPage: true }); await p.close(); console.log('shot', path);
}
const finished = (t, body) => Object.entries(W.outfits).filter(([id, o]) => o.tier === t && !o.wip && items.sets[id] && !items.sets[id].wip && (body === 'female' || !o.dress)).map(([id]) => id);

if (what.includes('ladder')) {
  const page = await open(1800, 640);
  for (const [yaw, side] of [[0, 'front'], [Math.PI, 'back']]) {
    await pose(page, { mode: 'ladder', extras: true }, { yaw });
    await page.screenshot({ path: `${out}/ladder_${side}.png` }); console.log('shot', `${out}/ladder_${side}.png`);
  }
  await page.close();
}
if (what.includes('lineup')) {
  const page = await open(1500, 620);
  for (let t = 1; t <= 5; t++) {
    const tiles = [];
    for (const body of ['male', 'female']) for (const [yaw, side] of [[0, 'front'], [Math.PI, 'back']]) {
      if (!finished(t, body).length) continue;
      tiles.push({ label: `${NAMES[t - 1]} · ${body === 'male' ? 'man' : 'woman'} · ${side} · ${finished(t, body).map(id => W.outfits[id].name).join(', ')}`, b64: await pose(page, { mode: 'tier', tier: t, body, extras: true }, { yaw }) });
    }
    await sheet(tiles, 1, 1500, 620, `${out}/tier_${t}_${NAMES[t - 1].toLowerCase()}.png`, `${NAMES[t - 1]} — ${W.tiers.levels[t - 1].look} Every finished outfit, with the tier's extras.`);
  }
  await page.close();
}
if (what.includes('colours')) {
  const page = await open(560, 460), tiles = [];
  for (const [id, o] of Object.entries(W.outfits).filter(([, o]) => o.category === 'civil' && !o.wip)) for (const c of [null, ...(o.colours || [])])
    tiles.push({ label: `${NAMES[o.tier - 1]} · ${o.name} · ${c ? W.palette[c].name : 'as painted'}`, b64: await pose(page, { mode: 'outfit', outfit: id, colour: c, extras: false }) });
  for (let i = 0; i * 24 < tiles.length; i++) await sheet(tiles.slice(i * 24, i * 24 + 24), 6, 300, 246, `${out}/colours_${i + 1}.png`, `Colours made ahead ${i + 1} — the new tier outfits, man and woman`);
  await page.close();
}
if (what.includes('close')) {
  const page = await open(520, 360);
  const groups = [['hats', 'head', [0, 1.62, 1.6], [0, 1.55, 0]], ['neck', 'neck', [0, 1.42, 1.25], [0, 1.36, 0]], ['belts', 'belt', [0, 1.05, 1.3], [0, 1.0, 0]], ['capes', 'back', [0, 1.3, -2.6], [0, 1.15, 0]]];
  const civ = Object.entries(items.items).filter(([, it]) => it.round === 'civil-2026-12-08' && !it.paint && !it.wip);
  for (const [name, slot, cam, target] of groups) {
    const tiles = [];
    for (const [id, it] of civ.filter(([, it]) => it.slot === slot)) {
      // worn over an outfit of its own tier (the first finished one), with nothing else of the tier's extras
      const t = it.tier, host = finished(t, 'male')[0] || finished(Math.max(1, t - 1), 'male')[0];
      await page.evaluate(async ([host]) => { await window.__tabard.tiersSet({ mode: 'outfit', outfit: host, colour: null, extras: false }); }, [host]);
      await page.evaluate(async ([id, slot]) => { for (const a of window.__tabard.actors) await a.equip(slot, id); }, [id, slot]);
      tiles.push({ label: `${NAMES[t - 1]} · ${it.name}`, b64: await pose(page, null, { cam, target }) });
    }
    if (tiles.length) await sheet(tiles, 4, 390, 270, `${out}/close_${name}.png`, `Tier ${name}: man and woman`);
  }
  await page.close();
}
if (what.includes('crowd')) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(`${PAGE}?tab=crowd&n=60&outfits=wealth&share=1`);
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.crowdMs > 0, null, { timeout: 400000 });
  await page.waitForTimeout(2500);
  const res = await page.evaluate(async () => {
    const T = window.__tabard, dts = []; let last = performance.now();
    await new Promise(r => { const f = () => { const n = performance.now(); dts.push(n - last); last = n; if (dts.length < 360) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
    dts.sort((a, b) => a - b);
    return { meanMs: +(dts.reduce((s, x) => s + x, 0) / dts.length).toFixed(2), p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2), dressS: +(T.crowdMs / 1000).toFixed(1), tiers: T.crowdTiers, ...T.crowdStats };
  });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(() => { const T = window.__tabard; T.__freeze = true; T.view.controls.target.set(0, 0.8, -0.5); T.view.camera.position.set(0, 3.2, 8.6); T.view.controls.update(); });
  await page.waitForTimeout(600); await page.screenshot({ path: `${out}/crowd_wealth.png` }); console.log('shot', `${out}/crowd_wealth.png`);
  writeFileSync(`${out}/crowd.json`, JSON.stringify(res, null, 1) + '\n'); console.log(JSON.stringify(res));
  await page.close();
}
if (what.includes('look')) {
  for (const [w, h, n] of [[1366, 860, 'desktop'], [390, 844, 'phone']]) {
    const page = await open(w, h, '', false);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (sideways) errs.push(`${n}: sideways scroll`);
    await page.screenshot({ path: `${out}/page_${n}.png` }); console.log('shot', `${out}/page_${n}.png`);
    await page.close();
  }
}
await browser.close();
console.log(errs.length ? 'ERRORS ' + JSON.stringify([...new Set(errs)].slice(0, 12)) : 'no page errors');
