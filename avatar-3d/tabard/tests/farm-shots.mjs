// Farm & town wardrobe sheets (2026-12-03, checklist item 10; Larkfield T3 / T4 / T5 / T7) from the Farm & town tab.
//   node avatar-3d/tabard/tests/farm-shots.mjs <what…> [--out=dir] [--port=8401]
//   what: outfits | extras | tools | clips | dye | look   (default: all but look)
//   outfits  every outfit on both bodies, front + back                  -> outfits_<n>.png
//            --only=farm_a,farm_b: just those outfits                    -> outfit_<ids joined by +>.png
//   extras   hats, glasses, scarf, belts + seed bag (close)              -> extras_<n>.png
//   tools    each tool in hand at idle and mid-clip, the four tiers      -> tools_<n>.png
//   clips    a frame strip of every farm & home clip, both bodies       -> clip_<name>.png (+ clips_all.png)
//   dye      the T7 dye test: as painted | made ahead | dyed at load    -> dye_test.png + dye_numbers.json
//   look     one quick picture of the tab as a person sees it (desktop + phone) -> page_<size>.png
// Heavy job: takes the machine-wide browser lock (tools/browser-guard.cjs via the patched Playwright).
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2), opt = k => args.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const what = args.filter(a => !a.startsWith('--')); if (!what.length) what.push('outfits', 'extras', 'tools', 'clips', 'dye');
const out = opt('out') || 'avatar-3d/tabard/shots/farm-wardrobe', port = opt('port') || '8401';
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const dyeJ = JSON.parse(readFileSync(new URL('../data/dye.json', import.meta.url), 'utf8'));
const ONLY = opt('only')?.split(',');
const OUTFITS = Object.entries(items.sets).filter(([id, s]) => s.category === 'farm' && !s.wip && (!ONLY || ONLY.includes(id)));   // (an outfit still waiting for a painting is left out)
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
const errs = [];
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
async function open(w, h, extra = '') {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${PAGE}?tab=farm&wip=1${extra}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 180000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  return page;
}
/** dress (T.farmSet), pose both at a moment of a clip (seconds, or a share of its length), aim the camera */
async function pose(page, patch, { clip = 'idle', at = 0.05, yaw = 0, cam = [0, 1.15, 3.3], target = [0, 0.95, 0] } = {}) {
  await page.evaluate(async ([patch, clip, at, yaw, cam, target]) => {
    const T = window.__tabard; T.__freeze = true;
    if (patch) await T.farmSet({ clip, ...patch });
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
const base = { hat: 'set', glasses: null, scarf: 'set', belt: 'set', tool: null, tier: 'basic', colour: null, dye: 'variant' };

if (what.includes('outfits')) {
  const page = await open(520, 420), tiles = [];
  for (const [id, s] of OUTFITS) for (const [yaw, side] of [[0, 'front'], [Math.PI, 'back']])
    tiles.push({ label: `${s.name} · ${side}`, b64: await pose(page, { ...base, outfit: id }, { yaw, cam: [0, 1.1, 3.1] }) });
  for (let i = 0; i * 16 < tiles.length; i++) await sheet(tiles.slice(i * 16, i * 16 + 16), Math.min(4, tiles.length), 390, 315, ONLY ? `${out}/outfit_${ONLY.join('+')}${i ? '_' + (i + 1) : ''}.png` : `${out}/outfits_${i + 1}.png`, `Farm &amp; town outfits ${i + 1} — man and woman, front and back`);
  await page.close();
}
if (what.includes('extras')) {
  const page = await open(520, 360), tiles = [];
  const head = { cam: [0, 1.6, 1.75], target: [0, 1.52, 0] }, waist = { cam: [0, 1.05, 2.1], target: [0, 0.95, 0] };
  const of = slot => Object.entries(items.items).filter(([, it]) => it.slot === slot && it.farm && !it.reskinOf);
  for (const [id, it] of of('head')) tiles.push({ label: it.name, b64: await pose(page, { ...base, outfit: 'farm_linen', hat: id }, head) });
  for (const [id, it] of of('eyes')) tiles.push({ label: it.name, b64: await pose(page, { ...base, outfit: 'farm_waistcoat', hat: null, glasses: id }, head) });
  for (const [id, it] of of('neck')) tiles.push({ label: it.name, b64: await pose(page, { ...base, outfit: 'farm_sweater', hat: null, scarf: id }, { cam: [0, 1.4, 2.0], target: [0, 1.3, 0] }) });
  for (const [id, it] of of('belt')) tiles.push({ label: it.name, b64: await pose(page, { ...base, outfit: 'farm_flannel', belt: id }, waist) });
  await sheet(tiles, 4, 390, 270, `${out}/extras_1.png`, 'Hats, glasses, scarf, belts and the seed bag');
  await page.close();
}
if (what.includes('tools')) {
  const page = await open(520, 420), tiles = [];
  const TOOLS = { hoe: 'hoeChop', can: 'water', axe: 'axeChop', maul: 'splitMaul', scythe: 'scytheSweep', rod: 'rodCast' };
  for (const [tool, clip] of Object.entries(TOOLS)) {
    tiles.push({ label: `${tool} · standing`, b64: await pose(page, { ...base, outfit: 'farm_overalls', tool }, { clip: 'idle', cam: [0.6, 1.15, 3.2] }) });
    tiles.push({ label: `${tool} · ${clip}`, b64: await pose(page, { ...base, outfit: 'farm_overalls', tool }, { clip, at: 0.55, cam: [0.6, 1.15, 3.2] }) });
    tiles.push({ label: `${tool} · walk`, b64: await pose(page, { ...base, outfit: 'farm_overalls', tool }, { clip: 'walk', at: 0.3, yaw: -0.6, cam: [0.6, 1.15, 3.2] }) });
    for (const tier of ['copper', 'iron', 'gold']) tiles.push({ label: `${tool} · ${tier}`, b64: await pose(page, { ...base, outfit: 'farm_overalls', tool, tier }, { clip: 'idle', cam: [0.4, 1.4, 3.0], target: [0, 1.2, 0] }) });
  }
  for (let i = 0; i * 18 < tiles.length; i++) await sheet(tiles.slice(i * 18, i * 18 + 18), 6, 300, 242, `${out}/tools_${i + 1}.png`, `Farm tools in hand ${i + 1}: standing, working, walking; basic / copper / iron / gold`);
  await page.close();
}
if (what.includes('clips')) {
  const page = await open(520, 400);
  const CL = { hoeChop: 'hoe', water: 'can', axeChop: 'axe', splitMaul: 'maul', scytheSweep: 'scythe', rodCast: 'rod', rodWait: 'rod', rodReel: 'rod',
    carryBox: null, carryBoxWalk: null, carrySack: null, carrySackWalk: null, eat: null, sitEat: null, read: null, sitRead: null, sit: null };
  const all = [];
  const only = opt('clips')?.split(',');
  for (const [clip, tool] of Object.entries(CL).filter(([c]) => !only || only.includes(c))) {
    const tiles = [];
    for (const k of [0.0, 0.2, 0.4, 0.55, 0.7, 0.9]) {
      const b64 = await pose(page, k === 0 ? { ...base, outfit: 'farm_jerkin', hat: null, tool } : null, { clip, at: k + 0.001, yaw: -0.5, cam: [0.4, 1.1, 3.3] });
      tiles.push({ label: `${clip} · ${Math.round(k * 100)}%`, b64 });
    }
    await sheet(tiles, 6, 260, 200, `${out}/clip_${clip}.png`, `${clip} — man and woman, six moments`);
    all.push(tiles[3]);
  }
  await sheet(all, 6, 260, 200, `${out}/clips_all.png`, 'Every farm &amp; home clip, middle moment');
  await page.close();
}
if (what.includes('dye')) {
  const page = await open(420, 420), tiles = [], numbers = {};
  for (const [outfit, sp] of Object.entries(dyeJ.outfits)) {
    tiles.push({ label: `${items.sets[outfit].name} · as painted`, b64: await pose(page, { ...base, outfit, hat: null }, { cam: [0, 1.2, 2.6], target: [0, 1.15, 0] }) });
    if (outfit === 'farm_flannel') tiles.push({ label: 'green · PAINTED by Codex (b+)', b64: await pose(page, { ...base, outfit, hat: null, colour: 'handgreen', dye: 'variant' }, { cam: [0, 1.2, 2.6], target: [0, 1.15, 0] }) });
    else tiles.push({ label: '(no painted colour)', b64: tiles[tiles.length - 1].b64 });
    for (const way of ['variant', 'mask']) for (const c of sp.variants) {
      tiles.push({ label: `${c} · ${way === 'mask' ? 'dyed at load (a)' : 'made ahead (b)'}`, b64: await pose(page, { ...base, outfit, hat: null, colour: c, dye: way }, { cam: [0, 1.2, 2.6], target: [0, 1.15, 0] }) });
      if (way === 'mask') (numbers[outfit] ||= []).push(...await page.evaluate(() => window.__tabard.farm.dyeMs.map(d => ({ body: d.body, ms: d.ms, bytes: d.bytes }))));
    }
  }
  await sheet(tiles, 8, 250, 250, `${out}/dye_test.png`, 'T7 dye test — as painted | (flannel: a green painted by Codex) | 3 colours recoloured ahead as files (b) | the same 3 dyed in the browser from a mask (a)');
  writeFileSync(`${out}/dye_numbers.json`, JSON.stringify(numbers, null, 1) + '\n');
  await page.close();
}
if (what.includes('look')) {
  for (const [w, h, n] of [[1366, 860, 'desktop'], [390, 844, 'phone']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(`${PAGE}?tab=farm&fo=farm_flannel&ftool=hoe`); await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 180000 });
    await page.waitForTimeout(600);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (wide) errs.push(`${n}: sideways scroll`);
    await page.screenshot({ path: `${out}/page_${n}.png` }); console.log('shot', `${out}/page_${n}.png`); await page.close();
  }
}
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
