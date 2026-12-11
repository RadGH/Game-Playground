// O18 combo sheets: the worst combos of tests/qa-combos.mjs as pictures — for each, a phone-size close-up (390×844
// viewport, the camera on the worst crossing point, looking at it from outside the character) and the same moment at
// game distance (8 m, three-quarter back), BEFORE (window.__tabardO18Off = 1: the O18 rules off) and AFTER.
//   node avatar-3d/tabard/tests/combo-shots.mjs [report.json] [n] [outDir] [port]
//   env: MODES=before,after (default both; before19 = only the O19 cape cloth rules off; before5 = only S5's back-gear seat off)  PICK=i,j (rows of the report's worst list)
//        PREFIX=o19_ (file names: <PREFIX>NN_<body>.jpg, <PREFIX>index.json)
// -> <outDir>/combo_<k>_<body>.jpg (one sheet per combo: before close-up | after close-up | before far | after far)
//    + <outDir>/index.json (which combo, clip, pair, numbers before / after when the report has them)
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const [repPath = join(T, 'build', 'qa_combos.json'), nArg = '20', out = join(T, 'shots', 'combos'), port = '8401'] = process.argv.slice(2);
const rep = JSON.parse(readFileSync(repPath, 'utf8'));
const MODES = (process.env.MODES || 'before,after').split(',');
let list = rep.picks || rep.worst;
if (process.env.PICK) list = process.env.PICK.split(',').map(i => list[+i]);
list = list.slice(0, +nArg);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errs = [];
const shots = {}, camAt = {};   // shots: `${k}|${mode}` -> { near, far, numbers }; camAt: k -> the close-up point (same before / after)
for (const mode of MODES) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message));
  if (mode === 'before') await page.addInitScript(() => { window.__tabardO18Off = 1; });
  if (mode === 'before19') await page.addInitScript(() => { window.__tabardO19Off = 1; });   // O19: the cape cloth rules off (O18 on)
  if (mode === 'before5') await page.addInitScript(() => { window.__tabardS5Off = 1; });   // S5: back gear seated as before (O18 + O19 on)
  if (process.env.KNOBS) await page.addInitScript(k => Object.assign(window, JSON.parse(k)), process.env.KNOBS);   // experiments: page switches
  let body0 = null;
  for (const [k, w] of list.entries()) {
    if (w.body !== body0) {
      await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${w.body}&set=bare&clip=idle`);
      await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
      await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,.tb-pause,button{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
      await page.evaluate(async () => { window.__probe = await import('/avatar-3d/tabard/tests/combo-probe.js'); window.__tabard.__freeze = true; window.dispatchEvent(new Event('resize')); });
      body0 = w.body;
    }
    const clip = (w.worst || '').split('@')[1] || 'idle', pair = (w.worst || '').split('@')[0];
    const r = await page.evaluate(async ([c, clip, pair, force, force2]) => {
      const THREE = await import('three');
      const P = window.__probe, Tb = window.__tabard, a = Tb.actors[0];
      a.sheathe(false);
      const gear = c.gear || '', sh = gear.startsWith('sheathe:') ? gear.slice(8) : null;
      await a.equip('offhand', !sh && gear ? gear : null); await a.equip('mainhand', sh);
      for (const s of ['head', 'shoulders', 'back', 'neck']) await a.equip(s, c[s] || null);
      await a.setDisplay({ faceOpen: !!c.open });
      await a.setLook({ ...(a.look || {}), hair: { id: c.hair || 'none', color: '#5a3a22' }, facialHair: { id: c.beard || 'none' }, hairExtra: { id: c.extra || 'none', color: '#d9a441' } });
      await a.layers.hair.ready; if (sh) a.sheathe(true); P.keepRest(a);
      a.group.rotation.y = 0; a.group.position.set(0, 0, 0);
      a._mixer.stopAllAction(); a.play(clip, 0); a._mixer.setTime(0); a.layers.hair.settle(); for (const c of a.debugCloths()) c.reset();
      let best = null;
      for (const n of [40, 35]) {   // the two moments qa-combos measures: keep the worse one for this pair
        for (let i = 0; i < n; i++) a.update(1 / 60);
        const m = P.measure(a, Tb.data, { flicker: false });
        const p = m.pairs.filter(q => (`${q.a}×${q.b}` === pair || `${q.b}×${q.a}` === pair)).sort((x, y) => y.mm - x.mm)[0];
        if (p && (!best || p.mm > best.p.mm)) best = { p, n };
      }
      // replay to the moment kept
      a._mixer.stopAllAction(); a.play(clip, 0); a._mixer.setTime(0); a.layers.hair.settle(); for (const c of a.debugCloths()) c.reset();
      const frames = force || (best?.n === 35 ? 75 : 40); for (let i = 0; i < frames; i++) a.update(1 / 60);   // force: the moment the first mode kept (the same pose before and after)
      const m = P.measure(a, Tb.data, { flicker: false }), p = m.pairs.filter(q => (`${q.a}×${q.b}` === pair || `${q.b}×${q.a}` === pair)).sort((x, y) => y.mm - x.mm)[0];
      const F = P.frame(a); let at = force2 || p?.at;   // force2: the crossing point the sweep recorded
      if (!at) { a.group.updateMatrixWorld(true); const v = new THREE.Vector3(); a.bones.spine_03.getWorldPosition(v); at = [v.x, v.y, v.z]; }
      // look at the point from outside: away from the spine line / skull, 0.55 m out
      const s = F.skull, d0 = Math.hypot(at[0] - s[0], at[1] - s[1], at[2] - s[2]);
      let ref = s; if (d0 > F.skullR) { let bd = Infinity; for (let i = 0; i + 1 < F.line.length; i++) { const A = F.line[i], B = F.line[i + 1]; const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]; const t = Math.max(0, Math.min(1, ((at[0] - A[0]) * e[0] + (at[1] - A[1]) * e[1] + (at[2] - A[2]) * e[2]) / (e[0] ** 2 + e[1] ** 2 + e[2] ** 2))); const q = [A[0] + e[0] * t, A[1] + e[1] * t, A[2] + e[2] * t]; const dd = Math.hypot(at[0] - q[0], at[1] - q[1], at[2] - q[2]); if (dd < bd) { bd = dd; ref = q; } } }
      const dir = new THREE.Vector3(at[0] - ref[0], (at[1] - ref[1]) * 0.6 + 0.05, at[2] - ref[2]).normalize();
      return { at, dir: [dir.x, dir.y, dir.z], frames, mm: p?.mm ?? 0, edges: p?.edges ?? 0, all: m.pairs.filter(q => q.mm > 3).map(q => `${q.a}×${q.b} ${q.mm}`) };
    }, [w.combo, clip, pair, camAt[k]?.frames || 0, w.at || null]);
    const cam = async (pos, tgt, fov) => page.evaluate(([pos, tgt, fov]) => { const v = window.__tabard.view; v.camera.fov = fov; v.camera.updateProjectionMatrix(); v.controls.target.set(...tgt); v.camera.position.set(...pos); v.controls.update(); }, [pos, tgt, fov]);
    const view = camAt[k] ||= { at: w.at || r.at, dir: r.dir, frames: r.frames };   // w.at: the crossing point the sweep recorded   // the same close-up before and after (the first mode's worst point)
    await cam(view.at.map((x, i) => x + view.dir[i] * 0.55), view.at, 40); await page.waitForTimeout(120);
    const near = (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64');
    await cam([5.2, 2.6, -6.2], [0, 1.0, 0], 30); await page.waitForTimeout(120);
    const far = (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64');
    shots[`${k}|${mode}`] = { near, far, mm: r.mm, edges: r.edges, all: r.all };
    console.log(mode, k, w.body, w.id, clip, pair, r.mm + 'mm');
  }
  await page.close();
}
const index = [];
for (const [k, w] of list.entries()) {
  const clip = (w.worst || '').split('@')[1] || 'idle', pair = (w.worst || '').split('@')[0];
  const cells = MODES.flatMap(m => shots[`${k}|${m}`] ? [[`${m} · close`, shots[`${k}|${m}`].near, shots[`${k}|${m}`].mm], [`${m} · game distance`, shots[`${k}|${m}`].far, null]] : []);
  const order = [...cells.filter(c => c[0].endsWith('close')), ...cells.filter(c => !c[0].endsWith('close'))];
  const html = `<body style="margin:0;background:#15161a;color:#eee;font:15px sans-serif"><div style="padding:8px 10px">${k + 1}. ${w.body} · ${w.id.replace(/,/g, ' · ')} · <b>${clip}</b> · ${pair}</div>
    <div style="display:flex;gap:4px">${order.map(([t, img, mm]) => `<div style="position:relative"><img src="data:image/jpeg;base64,${img}" width=390 height=844><span style="position:absolute;left:6px;top:6px;background:#000c;padding:2px 8px">${t}${mm != null ? ` · ${mm} mm` : ''}</span></div>`).join('')}</div></body>`;
  const sp = await browser.newPage({ viewport: { width: order.length * 394, height: 880 } });
  await sp.setContent(html); await sp.screenshot({ path: join(out, `${process.env.PREFIX || 'combo_'}${String(k + 1).padStart(2, '0')}_${w.body}.jpg`), type: 'jpeg', quality: 80, fullPage: true }); await sp.close();
  index.push({ k: k + 1, body: w.body, combo: w.combo, clip, pair, ...Object.fromEntries(MODES.map(m => [m, shots[`${k}|${m}`] && { mm: shots[`${k}|${m}`].mm, over3mm: shots[`${k}|${m}`].all }])) });
}
writeFileSync(join(out, (process.env.PREFIX || '') + 'index.json'), JSON.stringify(index, null, 1));
console.log('sheets ->', out, errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
