// O17 (2026-12-06): the beard under an OPEN face cover (visor raised, mask pulled down) + the throat under the collar.
// Owner report (phone, Highmoor set, sallet visor raised): pale streaks and a dark ragged band in the beard, a skin
// rectangle at the throat. Phone-size close-ups the way he saw it (head and shoulders, 3/4 front), each case its own
// picture, plus a sheet of every beard under every openable item (open):
//   <out>/<tag>_<case>.jpg and <out>/<tag>_sheet_<body>.jpg
// Usage: node avatar-3d/tabard/tests/beard-visor.mjs [tag=after] [port=8401]   (ONLY=cases|sheet)
//   For "before" pictures run it on the old code with tag=before; window.__tabardO17Off = 1 (OFF=1) turns the throat off.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [tag = 'after', port = '8401'] = process.argv.slice(2);
const out = 'avatar-3d/tabard/shots/beard-visor';
mkdirSync(out, { recursive: true });
// [name, body, set, head, open, beard, camera degrees]
const CASES = [
  ['owner_sallet_open', 'male', 'highmoor', 'sallet_highmoor', true, 'full', 22],
  ['owner_sallet_shut', 'male', 'highmoor', 'sallet_highmoor', false, 'full', 22],
  ['sallet_open_side', 'male', 'highmoor', 'sallet_highmoor', true, 'full', 62],
  ['bare_head', 'male', 'highmoor', null, true, 'full', 22],
  ['bascinet_open', 'male', 'blackthorn', 'blackthorn_head', true, 'full', 28],
  ['ironjaw_open', 'male', 'knight', 'helm_ironjaw', true, 'long_full', 28],
  ['mask_open', 'male', 'nightjar', 'mask_nightjar', true, 'short_boxed', 25],
  ['woman_sallet_open', 'female', 'highmoor', 'sallet_highmoor', true, 'full', 22],
  ['woman_bascinet_open', 'female', 'blackthorn', 'blackthorn_head', true, 'goatee', 28],
];
const ITEMS = ['sallet_highmoor', 'blackthorn_head', 'helm_ironjaw', 'mask_nightjar', 'mask_nightjar_face'];
const BEARDS = ['full', 'long_full', 'short_boxed', 'forked', 'mutton_chops', 'goatee', 'van_dyke', 'braided'];
const ONLY = process.env.ONLY || '';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 520 }, deviceScaleFactor: 2 });
if (process.env.OFF) await page.addInitScript(() => { globalThis.__tabardO17Off = 1; });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
let bodyNow = null;
async function open(body) {
  if (bodyNow === body) return;
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,.tb-stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  bodyNow = body;
}
const pose = (set, head, faceOpen, beard, body) => page.evaluate(async ([set, head, faceOpen, beard, body]) => {
  const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
  if (set) await a.wearSet(set);
  await a.equip('head', head);
  await a.setDisplay({ faceOpen, showHelm: true });
  await a.setLook({ ...(a.look || {}), facialHair: { id: beard }, hair: { id: body === 'male' ? 'short' : 'ponytail', color: '#4a3020' }, hairExtra: { id: 'none' } });
  await a.layers.hair.ready;
  a._mixer.stopAllAction(); a.play('idle', 0); a._mixer.setTime(0.3); a.layers.hair.settle();
  for (let i = 0; i < 60; i++) a.update(1 / 60);
  return { ...a.layers.hair.stats(), rule: a.layers.hair.beardRule };
}, [set, head, faceOpen, beard, body]);
const cam = (deg, d = 0.3) => page.evaluate(([deg, d]) => { const v = window.__tabard.view, a = window.__tabard.actors[0], p = new (a.bones.Head.position.constructor)();
  a.bones.Head.getWorldPosition(p); const r = deg * Math.PI / 180;
  v.controls.target.set(p.x, p.y - 0.04, p.z); v.camera.position.set(p.x + Math.sin(r) * d, p.y - 0.01, p.z + Math.cos(r) * d); v.controls.update(); }, [deg, d]);
if (ONLY !== 'sheet') for (const [name, body, set, head, faceOpen, beard, deg] of CASES) {
  await open(body);
  const st = await pose(set, head, faceOpen, beard, body);
  await cam(deg); await page.waitForTimeout(120);
  await page.screenshot({ path: `${out}/${tag}_${name}.jpg`, type: 'jpeg', quality: 88 });
  console.log(name, JSON.stringify({ rule: st.rule, beardTrimmed: st.beardTrimmed }));
}
if (ONLY !== 'cases') for (const body of ['male', 'female']) {
  await open(body);
  const cells = [];
  for (const head of ITEMS) for (const beard of BEARDS) {
    const st = await pose('bare', head, true, beard, body);
    await cam(25, 0.34); await page.waitForTimeout(60);
    cells.push({ label: `${beard} · ${head} · trimmed ${st.beardTrimmed}`, b64: (await page.screenshot({ type: 'jpeg', quality: 80, clip: { x: 60, y: 60, width: 270, height: 330 } })).toString('base64') });
  }
  const html = `<body style="margin:0;background:#111;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(${BEARDS.length},270px);gap:3px">${cells.map(c =>
    `<div style="position:relative"><img src="data:image/jpeg;base64,${c.b64}" width=270 height=330><span style="position:absolute;left:3px;top:3px;background:#000b;padding:1px 5px">${c.label}</span></div>`).join('')}</body>`;
  const p = await browser.newPage({ viewport: { width: BEARDS.length * 273, height: 400 } });
  await p.setContent(html); await p.screenshot({ path: `${out}/${tag}_sheet_${body}.jpg`, type: 'jpeg', quality: 88, fullPage: true }); await p.close();
  console.log('sheet', `${out}/${tag}_sheet_${body}.jpg`);
}
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
