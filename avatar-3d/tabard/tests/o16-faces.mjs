// O16a (2026-12-06): face variety sheets — every face paint design, lip colour, eye paint and age, several marks at once,
// a few combined looks; both bodies; each at close range (the face) and at game distance (~3.6 m, head to knees in a phone-sized tile).
//   node avatar-3d/tabard/tests/o16-faces.mjs [outDir] [what: paint,lips,eyes,age,marks,combos,far]
//   → <outDir>/<what>_<body>.png (close) and far_<body>.png (game distance)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/faces', what = 'paint,lips,eyes,age,marks,combos,far'] = process.argv.slice(2);
const WHAT = new Set(what.split(','));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 260, height: 300 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
async function sheet(name, cells, cols) {
  const tw = cells[0].tiles.length;
  const html = `<body style="margin:0;background:#111;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(${cols},${tw * 261}px);gap:4px">${cells.map(c =>
    `<div style="position:relative;display:flex;gap:1px">${c.tiles.map(t => `<img src="data:image/jpeg;base64,${t}" width=260 height=300>`).join('')}<span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${c.label}</span></div>`).join('')}</body>`;
  const p = await browser.newPage({ viewport: { width: cols * tw * 265, height: 300 } });
  await p.setContent(html); await p.screenshot({ path: `${out}/${name}.png`, fullPage: true }); await p.close();
  console.log('sheet', `${out}/${name}.png`);
}
const BASE = {
  male: { hair: { id: 'short', color: '#3b2618' }, facialHair: { id: 'none' }, eyes: { id: 'round', color: '#5a3a22' }, brows: { id: 'straight' } },
  female: { hair: { id: 'ponytail', color: '#5a3a22' }, facialHair: { id: 'none' }, eyes: { id: 'almond', color: '#5a3a22' }, brows: { id: 'soft' } },
};
const CLEAR = { extras: { id: 'none' }, paint: null, lips: null, eyePaint: null, age: null, hairExtra: { id: 'none' } };
for (const body of ['male', 'female']) {
  await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare&clip=idle`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,.tb-stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const shot = async (look, views) => {
    await page.evaluate(async look => {
      const T = window.__tabard, a = T.actors[0]; T.__freeze = true;
      const L = { ...(a.look || {}), ...look }; for (const k of Object.keys(L)) if (L[k] === null) delete L[k];
      await a.setLook(L); await a.layers.hair.ready;
      a._mixer.stopAllAction(); a.play('idle', 0); a._mixer.setTime(0.3); a.layers.hair.settle();
      for (let i = 0; i < 30; i++) a.update(1 / 60);
    }, look);
    const tiles = [];
    for (const [deg, d, ty, dy = 0] of views) {
      await page.evaluate(([deg, d, ty, dy]) => { const v = window.__tabard.view, a = window.__tabard.actors[0], p = a.bones.Head.position.clone(); a.bones.Head.getWorldPosition(p); const r = deg * Math.PI / 180;
        const t = ty == null ? [p.x, p.y + 0.085 + dy, p.z] : [p.x, ty, p.z]; v.controls.minDistance = 0.05; v.controls.maxDistance = 50; v.controls.target.set(...t); v.camera.position.set(t[0] + Math.sin(r) * d, t[1] + 0.03, t[2] + Math.cos(r) * d); v.controls.update(); }, [deg, d, ty, dy]);
      await page.waitForTimeout(80); tiles.push((await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64'));
    }
    return tiles;
  };
  const CLOSE = [[0, 0.32], [35, 0.32]], FAR = [[20, 3.6, 1.2]];
  const opts = await page.evaluate(async () => { const m = await import('/avatar-3d/tabard/js/face.js'); return m.FACE_OPTIONS; });
  const B = { ...BASE[body], ...CLEAR };
  if (WHAT.has('paint')) {
    const cells = [];
    opts.paint.filter(o => o[0] !== 'none').forEach(([id, name], i) => cells.push({ id, name, color: opts.paintColor[i % opts.paintColor.length] }));
    const out2 = [];
    for (const c of cells) out2.push({ label: `${c.name} · ${c.color[1]}`, tiles: await shot({ ...B, paint: { id: c.id, color: c.color[0] } }, CLOSE) });
    await sheet(`paint_${body}`, out2, 2);
  }
  if (WHAT.has('lips')) {
    const out2 = [];
    for (const [hex, name] of opts.lips) out2.push({ label: `Lips · ${name}`, tiles: await shot({ ...B, lips: hex === 'none' ? null : { color: hex } }, [[0, 0.26, null, -0.055], [30, 0.26, null, -0.055]]) });
    await sheet(`lips_${body}`, out2, 3);
  }
  if (WHAT.has('eyes')) {
    const out2 = [];
    for (const [id, name] of opts.eyePaint) for (const [hex, cn] of id === 'none' ? [opts.eyePaintColor[0]] : [opts.eyePaintColor[0], opts.eyePaintColor[3]]) out2.push({ label: `Eyes · ${name}${id === 'none' ? '' : ' · ' + cn}`, tiles: await shot({ ...B, eyePaint: id === 'none' ? null : { id, color: hex } }, [[0, 0.3], [40, 0.3]]) });
    await sheet(`eyes_${body}`, out2, 3);
  }
  if (WHAT.has('age')) {
    const out2 = [];
    for (const beard of body === 'male' ? ['none', 'full'] : ['none']) for (const [id, name] of opts.age) out2.push({ label: `Age · ${name}${beard !== 'none' ? ' · full beard' : ''}`, tiles: await shot({ ...B, facialHair: { id: beard }, hair: { id: body === 'male' ? 'side_part' : 'bob', color: '#3b2618' }, age: id === 'none' ? null : { id } }, [[0, 0.42], [70, 0.42]]) });
    await sheet(`age_${body}`, out2, 3);
  }
  if (WHAT.has('marks')) {
    const out2 = [];
    for (const list of [['freckles', 'scar'], ['freckles_nose', 'beauty_mark', 'scar_brow'], ['blush_soft', 'freckles', 'star_mark'], ['freckles', 'freckles_nose'], ['warpaint', 'scar', 'beauty_mark']])
      out2.push({ label: `Marks · ${list.join(' + ')}`, tiles: await shot({ ...B, extras: { id: list[0], list } }, CLOSE) });
    await sheet(`marks_${body}`, out2, 2);
  }
  const COMBOS = body === 'male'
    ? [['Veteran', { age: { id: 'older' }, facialHair: { id: 'full' }, extras: { id: 'scar', list: ['scar', 'scar_brow'] }, hair: { id: 'side_part', color: '#4a3020' } }],
       ['Raider', { paint: { id: 'eye_band', color: '#1f1c20' }, facialHair: { id: 'braided' }, extras: { id: 'scar', list: ['scar'] }, hair: { id: 'warrior_topknot', color: '#7a4f2a' } }],
       ['Druid', { paint: { id: 'leaf', color: '#3d6b3a' }, eyePaint: { id: 'liner', color: '#4a2e1e' }, age: { id: 'lines' }, facialHair: { id: 'short_beard' }, hair: { id: 'long', color: '#5a3a22' } }],
       ['Elder sage', { age: { id: 'older' }, facialHair: { id: 'long_full' }, paint: { id: 'brow_sigil', color: '#2a4a8a' }, hair: { id: 'short', color: '#3b2618' } }]]
    : [['Duelist', { eyePaint: { id: 'winged', color: '#1d1a1f' }, lips: { color: '#a8121e' }, extras: { id: 'beauty_mark', list: ['beauty_mark'] }, hair: { id: 'high_ponytail', color: '#1f1712' } }],
       ['Scout', { paint: { id: 'twin_stripes', color: '#a3302a' }, extras: { id: 'freckles', list: ['freckles', 'scar_brow'] }, hair: { id: 'braids', color: '#9a3a22' } }],
       ['Mystic', { paint: { id: 'chevrons', color: '#c9a13a' }, eyePaint: { id: 'smoky', color: '#5e2a5a' }, lips: { color: '#5e2a42' }, hair: { id: 'elven_long', color: '#e8d29a' } }],
       ['Matron', { age: { id: 'older' }, lips: { color: '#b5605e' }, extras: { id: 'blush_soft', list: ['blush_soft'] }, hair: { id: 'bun', color: '#5a3a22' } }]];
  if (WHAT.has('combos')) {
    const out2 = [];
    for (const [name, look] of COMBOS) out2.push({ label: name, tiles: await shot({ ...B, ...look }, [[0, 0.45], [35, 0.45], [20, 3.6, 1.2]]) });
    await sheet(`combos_${body}`, out2, 2);
  }
  if (WHAT.has('far')) {   // game distance: every design + the combos, one tile each, the whole person ~9 m away
    const out2 = [];
    for (const [id, name] of opts.paint.filter(o => o[0] !== 'none')) out2.push({ label: name, tiles: await shot({ ...B, paint: { id, color: '#2a4a8a' } }, FAR) });
    out2.push({ label: 'Liner and shadow', tiles: await shot({ ...B, eyePaint: { id: 'smoky', color: '#1d1a1f' } }, FAR) });
    out2.push({ label: 'Crimson lips', tiles: await shot({ ...B, lips: { color: '#a8121e' } }, FAR) });
    out2.push({ label: 'Older', tiles: await shot({ ...B, age: { id: 'older' }, hair: { id: 'side_part', color: '#3b2618' } }, FAR) });
    for (const [name, look] of COMBOS) out2.push({ label: name, tiles: await shot({ ...B, ...look }, FAR) });
    await sheet(`far_${body}`, out2, 5);
  }
}
console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
