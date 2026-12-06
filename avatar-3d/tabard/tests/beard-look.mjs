// O15 beard + hair extras look: every beard × body (front, 3/4, side) -> <out>/beards_<body>.png; extras sheet; quick dev look.
// Usage: node avatar-3d/tabard/tests/beard-look.mjs [outDir] [bodies] [beards|extras|all] [port]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/beards', bodies = 'male,female', mode = 'all', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 300, height: 320 } });
// BEFORE=1: the beards as they were (painted only, no hair extras): window.__tabardO15Off; sheets get a _before suffix
const SUF = process.env.BEFORE ? '_before' : '';
if (SUF) await page.addInitScript(() => { globalThis.__tabardO15Off = 1; });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
const ONLY = process.env.BEARDS ? process.env.BEARDS.split(',') : null;
async function sheet(name, cells, cols = 3) {
  const html = `<body style="margin:0;background:#111;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:repeat(${cols},${cells[0].tiles.length * 301}px);gap:4px">${cells.map(c =>
    `<div style="position:relative;display:flex;gap:1px">${c.tiles.map(t => `<img src="data:image/jpeg;base64,${t}" width=300 height=320>`).join('')}<span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${c.label}</span></div>`).join('')}</body>`;
  const p = await browser.newPage({ viewport: { width: cols * cells[0].tiles.length * 305, height: 320 } });
  await p.setContent(html); await p.screenshot({ path: `${out}/${name}.png`, fullPage: true }); await p.close();
  console.log('sheet', `${out}/${name}.png`);
}
const cam = deg => page.evaluate(deg => { const v = window.__tabard.view, r = deg * Math.PI / 180, d = 0.55, t = [0, 1.6, 0];
  v.controls.target.set(...t); v.camera.position.set(Math.sin(r) * d, t[1] + 0.04, Math.cos(r) * d); v.controls.update(); }, deg);
for (const body of bodies.split(',')) {
  await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,.tb-stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const pose = (look, head = null, clip = 'idle', t = 0.3, open = false) => page.evaluate(async ([look, head, clip, t, open]) => {
    const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
    if ((a.worn?.head || null) !== head) await a.equip('head', head);
    if (a.setDisplay) await a.setDisplay({ faceOpen: open });
    await a.setLook({ ...(a.look || {}), ...look }); await a.layers.hair.ready;
    a._mixer.stopAllAction(); a.play(clip, 0); a._mixer.setTime(t); a.layers.hair.settle();
    for (let i = 0; i < 60; i++) a.update(1 / 60);
    return a.layers.hair.stats();
  }, [look, head, clip, t, open]);
  if (mode === 'hats' || mode === 'all') {
    // under six head-item families (hood, mail coif, kettle helm, nasal helm, straw hat, visor up) + a closed face cover
    const HATS = (process.env.HATS || 'hood_wanderer,coif_ironlink,helm_kettle,helm_northwatch,hat_farm_straw,sallet_highmoor:open,helm_ironjaw').split(',');
    const cells = [];
    for (const beard of (process.env.HAT_BEARDS || 'full,long_full,forked,handlebar').split(',')) for (const h of HATS) {
      const [head, open] = h.split(':');
      const st = await pose({ facialHair: { id: beard }, hair: { id: body === 'male' ? 'short' : 'ponytail', color: '#5a3a22' }, hairExtra: { id: 'none' } }, head, 'idle', 0.3, open === 'open');
      const tiles = [];
      for (const deg of [0, 40, 90]) { await cam(deg); await page.waitForTimeout(60); tiles.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64')); }
      cells.push({ label: `${beard} · ${head}${open ? ' (open)' : ''} · beard trimmed ${st.beardTrimmed}`, tiles });
    }
    await sheet(`hats_${body}${SUF}`, cells, 2);
    await pose({ hairExtra: { id: 'none' } }, null, 'idle', 0.3, false);
  }
  if (mode === 'clips' || mode === 'all') {
    // the beard on the jaw through talk / drink / attack / run (three moments each, the 3/4 front, framed on the head)
    const cells = [];
    for (const beard of (process.env.CLIP_BEARDS || 'full,long_full,braided,van_dyke').split(',')) for (const clip of ['talk', 'drink', 'attack', 'run']) {
      const tiles = [];
      for (const t of [0.15, 0.45, 0.8]) {
        await pose({ facialHair: { id: beard }, hair: { id: body === 'male' ? 'short' : 'ponytail', color: '#5a3a22' }, hairExtra: { id: 'none' } }, null, clip, t);
        await page.evaluate(() => { const v = window.__tabard.view, a = window.__tabard.actors[0], p = a.bones.Head.position.clone(); a.bones.Head.getWorldPosition(p);
          v.controls.target.set(p.x, p.y - 0.02, p.z); v.camera.position.set(p.x + 0.4, p.y + 0.05, p.z + 0.5); v.controls.update(); });
        await page.waitForTimeout(60); tiles.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'));
      }
      cells.push({ label: `${beard} · ${clip}`, tiles });
    }
    await sheet(`clips_${body}${SUF}`, cells, 2);
  }
  if (mode === 'beards' || mode === 'all') {
    const ids = await page.evaluate(async () => (await import('/avatar-3d/tabard/js/face.js')).FACE_OPTIONS.facialHair.map(o => o));
    const cells = [];
    for (const [id, name] of ids) {
      if (ONLY && !ONLY.includes(id)) continue;
      const st = await pose({ facialHair: { id }, hair: { id: body === 'male' ? 'short' : 'ponytail', color: '#5a3a22' } });
      const tiles = [];
      for (const deg of [0, 40, 90]) { await cam(deg); await page.waitForTimeout(60); tiles.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64')); }
      cells.push({ label: `${name} · ${st.triangles} tris · ${st.draws} draw`, tiles });
    }
    await sheet(`beards_${body}${SUF}`, cells, 2);
  }
  if (mode === 'extras' || mode === 'all') {
    const cells = [];
    for (const hair of ['long_braid', 'short', 'twin_tails']) for (const [id, color] of [['ribbon', '#b8323a'], ['beads', '#d9a441'], ['flower', '#7b4aa0'], ['headband', '#3d6fb6'], ['rings', '#d9a441']]) {
      const st = await pose({ facialHair: { id: 'none' }, hair: { id: hair, color: '#6a4426' }, hairExtra: { id, color } });
      const tiles = [];
      for (const deg of [30, 120, 180]) { await cam(deg); await page.waitForTimeout(60); tiles.push((await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64')); }
      cells.push({ label: `${hair} + ${id} · ${st.triangles} tris · ${st.draws} draw`, tiles });
    }
    await sheet(`extras_${body}${SUF}`, cells, 3);
  }
}
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
