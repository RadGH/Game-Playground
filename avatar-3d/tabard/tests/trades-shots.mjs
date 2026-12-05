// Town & trades wardrobe sheets (O6, 2026-12-04) from the Town & trades tab and the crowd test.
//   node avatar-3d/tabard/tests/trades-shots.mjs <what…> [--out=dir] [--port=8401] [--only=trade_a,town_b]
//   lineup   every profession (then every town outfit) on both bodies, front + back      -> trades_<n>.png, town_<n>.png
//   colours  each outfit's colours side by side (man)                                     -> colours_<n>.png
//   props    the new hats (close) and hand tools (in the hand)                           -> hats.png, tools.png
//   crowd    100 townsfolk dressed by job (crowd tab, outfits=town) from above + frame time -> crowd_town.png + crowd.json
//   look     the tab as a person sees it (desktop + phone)                                -> page_<size>.png
// Heavy job: takes the machine-wide browser lock (tools/browser-guard.cjs via the patched Playwright).
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2), opt = k => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const what = args.filter(a => !a.startsWith('--')); if (!what.length) what.push('lineup', 'colours', 'props', 'look');
const out = opt('out') || 'avatar-3d/tabard/shots/trades', port = opt('port') || '8401';
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const W = JSON.parse(readFileSync(new URL('../data/trades.json', import.meta.url), 'utf8'));
const ONLY = opt('only')?.split(',');
const SETS = cat => Object.entries(items.sets).filter(([id, s]) => s.category === cat && (!s.wip || args.includes('--wip')) && (!ONLY || ONLY.includes(id)));
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
const errs = [];
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
async function open(w, h, extra = '', hide = true) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${PAGE}?tab=trades${extra}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 180000 });
  if (hide) { await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); }
  return page;
}
/** dress (T.tradesSet), pose both at a moment of a clip, aim the camera */
async function pose(page, patch, { clip = 'idle', at = 0.05, yaw = 0, cam = [0, 1.15, 3.3], target = [0, 0.95, 0] } = {}) {
  await page.evaluate(async ([patch, clip, at, yaw, cam, target]) => {
    const T = window.__tabard; T.__freeze = true;
    if (patch) await T.tradesSet({ clip, ...patch });
    for (const a of T.actors) {
      a.group.rotation.y = yaw; a.play(clip, 0); a.update(0.001);
      const dur = a.duration(), stop = at < 1 ? at * dur : at; let t = 0; while (t < stop) { a.update(1 / 60); t += 1 / 60; }
    }
    T.view.controls.target.set(...target); T.view.camera.position.set(...cam); T.view.controls.update();
  }, [patch, clip, at, yaw, cam, target]);
  await page.waitForTimeout(200);
  return (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64');
}
async function sheet(tiles, cols, w, h, path, title = '') {
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:12px sans-serif">${title ? `<div style="padding:6px 8px;font-size:14px">${title}</div>` : ''}<div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:3px;top:3px;right:3px;background:#000b;padding:1px 4px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path, fullPage: true }); await p.close(); console.log('shot', path);
}
const base = { hat: 'set', hand: 'set', cloak: null, colour: null, role: 'all' };

if (what.includes('lineup')) {
  const page = await open(520, 420, '&wip=1');
  for (const [cat, label] of [['trade', 'Professions'], ['town', 'Town clothes']]) {
    const tiles = [];
    for (const [id, s] of SETS(cat)) for (const [yaw, side] of [[0, 'front'], [Math.PI, 'back']])
      tiles.push({ label: `${s.name}${W.outfits[id]?.made === 'reskin' ? ' (recoloured)' : ''} · ${side}`, b64: await pose(page, { ...base, outfit: id }, { yaw, cam: [0, 1.1, 3.1] }) });
    for (let i = 0; i * 16 < tiles.length; i++) await sheet(tiles.slice(i * 16, i * 16 + 16), 4, 390, 315, `${out}/${cat === 'trade' ? 'trades' : 'town'}_${i + 1}${ONLY ? '_only' : ''}.png`, `${label} ${i + 1} — man and woman, front and back`);
  }
  await page.close();
}
if (what.includes('colours')) {
  const page = await open(520, 420, '&wip=1'), tiles = [];
  for (const [id, s] of [...SETS('trade'), ...SETS('town')]) for (const c of [null, ...(W.outfits[id]?.colours || [])])
    tiles.push({ label: `${s.name} · ${c ? W.palette[c].name : 'as painted'}`, b64: await pose(page, { ...base, outfit: id, colour: c }, { cam: [0, 1.1, 3.1] }) });
  for (let i = 0; i * 24 < tiles.length; i++) await sheet(tiles.slice(i * 24, i * 24 + 24), 6, 300, 242, `${out}/colours_${i + 1}.png`, `Colours made ahead ${i + 1} — so a crowd doesn't look cloned`);
  await page.close();
}
if (what.includes('props')) {
  const page = await open(520, 360, '&wip=1');
  const hats = Object.entries(items.items).filter(([, it]) => it.slot === 'head' && it.trade === 'hats' && !it.wip);
  const tools = Object.entries(items.items).filter(([, it]) => it.slot === 'mainhand' && it.trade === 'tools' && !it.wip);
  const tiles = [];
  for (const [id, it] of hats) tiles.push({ label: it.name, b64: await pose(page, { ...base, outfit: 'town_linen', hat: id }, { cam: [0, 1.6, 1.75], target: [0, 1.52, 0] }) });
  await sheet(tiles, 4, 390, 270, `${out}/hats.png`, 'Town &amp; trades hats, hoods and caps');
  const tt = [];
  for (const [id, it] of tools) tt.push({ label: it.name, b64: await pose(page, { ...base, outfit: 'town_linen', hand: id }, { cam: [0.9, 1.2, 2.6], target: [0, 0.95, 0] }) });
  await sheet(tt, 4, 390, 270, `${out}/tools.png`, 'Hand tools (in the right hand, standing)');
  await page.close();
}
if (what.includes('crowd')) {
  // 100 townsfolk, shared textures on (as games run it); frame time over 8 s for the job-dressed crowd vs the repeated one
  const res = {};
  for (const mode of ['repeat', 'town']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(`${PAGE}?tab=crowd&n=100&outfits=${mode}&share=1`);
    await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.crowdMs > 0, null, { timeout: 400000 });
    await page.waitForTimeout(2500);
    res[mode] = await page.evaluate(async () => {
      const T = window.__tabard, dts = []; let last = performance.now();
      await new Promise(r => { const f = () => { const n = performance.now(); dts.push(n - last); last = n; if (dts.length < 480) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      dts.sort((a, b) => a - b);
      return { meanMs: +(dts.reduce((s, x) => s + x, 0) / dts.length).toFixed(2), p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2), dressS: +(T.crowdMs / 1000).toFixed(1), ...T.crowdStats };
    });
    if (mode === 'town') {
      await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await page.evaluate(() => { const T = window.__tabard; T.view.controls.target.set(0, 0.8, -1); T.view.camera.position.set(0, 5.5, 9.5); T.view.controls.update(); });
      await page.waitForTimeout(600); await page.screenshot({ path: `${out}/crowd_town.png` }); console.log('shot', `${out}/crowd_town.png`);
    }
    await page.close();
  }
  writeFileSync(`${out}/crowd.json`, JSON.stringify(res, null, 1) + '\n'); console.log(JSON.stringify(res));
}
if (what.includes('look')) {
  for (const [w, h, n] of [[1366, 860, 'desktop'], [390, 844, 'phone']]) {
    const page = await open(w, h, '&to=trade_smith', false);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (sideways) errs.push(`${n}: sideways scroll`);
    await page.screenshot({ path: `${out}/page_${n}.png` }); console.log('shot', `${out}/page_${n}.png`);
    await page.close();
  }
}
await browser.close();
console.log(errs.length ? 'ERRORS ' + JSON.stringify([...new Set(errs)].slice(0, 12)) : 'no page errors');
