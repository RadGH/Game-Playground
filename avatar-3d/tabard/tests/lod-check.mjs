// P2 far LOD check (2026-12-05): Tabard characters with `lod` in the dressing-room page.
//   node avatar-3d/tabard/tests/lod-check.mjs [outDir] [tier]
// For a spread of outfits (armour with helm + cape + weapons, town clothes with a hat, a robe, long hair) on both bodies:
//   - draws / triangles near and far (one character, its own counts), the far build time;
//   - the switch: near → far at `far` m, back only inside `far - band`, the crossfade frames (no frame with neither drawn);
//   - pictures: each character at the switch distance near and far side by side (same camera), and a 6-frame strip of
//     the crossfade, at 1920×1080 (what a player sees at 25-35 m) and cropped -> <outDir>/lod_<set>_<body>.png;
//   - gear / look change while far: back to near at once, far rebuilt.
// Writes <outDir>/lod-check.json. Dev server 8401.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/tabard-lod', tier = 'medium'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SETS = (process.env.LOD_SETS || 'goldmane,trade_merchant,moonquill,farm_ranch,duskhound').split(',');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=male&set=bare&clip=idle');
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,#stage-pause{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
await page.evaluate(() => window.dispatchEvent(new Event('resize')));
const sets = await page.evaluate(() => Object.keys(window.__tabard.D?.sets || {}));
const rows = [];
for (const set of SETS) for (const body of ['male', 'female']) {
  const r = await page.evaluate(async ([set, body, tier]) => {
    const T = window.__tabard, v = T.view; T.__freeze = true;
    for (const a of T.actors) a.group.visible = false;
    const { createTabard } = await import('/avatar-3d/tabard/js/tabard.js');
    const { LOD_TIERS } = await import('/avatar-3d/tabard/js/lod.js');
    const far = LOD_TIERS[tier].far;
    const hair = body === 'male' ? { id: 'wild_mane', color: '#4a2e1a' } : { id: 'long', color: '#7a5030' };
    const t = await createTabard({ body, clip: 'idle', lod: tier, look: { body, hair } });
    await t.wearSet(set).catch(() => {});
    v.scene.add(t.group);
    const camAt = (d) => { v.controls.target.set(0, 0.9, 0); v.camera.position.set(Math.sin(0.6) * d, 1.6, Math.cos(0.6) * d); v.controls.update(); v.camera.updateMatrixWorld(); };
    const draw = () => v.renderer.render(v.scene, v.camera);
    // the character's own draws: its visible meshes (main pass; the far-warm pair is gone after the first frame drawn)
    const counts = () => { draw(); let calls = 0, tris = 0; t.group.traverse(m => { if (!m.isMesh || m.name === 'tabard-far-warm') return; for (let q = m; q; q = q.parent) if (!q.visible) return; calls++; tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return { calls, tris }; };
    const step = (d, n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { t.setLodDistance(d); t.update(dt); } };
    // near
    step(far - 5, 30); camAt(far - 1);
    const near = counts(), nearStats = t.stats(); draw();
    const prog0 = v.renderer.info.programs.length;   // every shader this character needs is built by now (warm())
    // to far: time the build
    const t0 = performance.now(); step(far + 1, 1); const buildMs = performance.now() - t0;
    const fade = [];
    for (let i = 0; i < 30 && t.lodLevel !== 'far'; i++) { step(far + 1, 1); fade.push(t.lodLevel); draw(); }
    const farC = counts(), farStats = t.lod.stats();
    const farList = []; v.scene.traverse(m => { if (!m.isMesh) return; for (let p = m; p; p = p.parent) if (!p.visible) return; farList.push((m.name || m.parent?.name) + ':' + (m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3)); });
    // the band: back to near only inside far - band
    step(far - 1, 5); const inBand = t.lodLevel;
    step(far - 4, 1); const backIn = t.lodLevel;
    for (let i = 0; i < 30 && t.lodLevel !== 'near'; i++) { step(far - 4, 1); draw(); }
    const near2 = t.lodLevel; draw();
    const newPrograms = v.renderer.info.programs.length - prog0;   // shaders compiled by the fades (must be 0: no stall)
    // a gear change while far: near at once, far rebuilt after
    step(far + 1, 30);
    const wasFar = t.lodLevel;
    const pr = t.equip('head', null); const atOnce = t.lodLevel; await pr; step(far + 1, 40); const after = t.lodLevel;
    await t.wearSet(set).catch(() => {});
    window.__lod = t;
    return { set, body, far, newPrograms, farList, near, nearStats, buildMs: +buildMs.toFixed(1), fade, farC, farStats, inBand, backIn, near2, wasFar, atOnce, after };
  }, [set, body, tier]);
  // pictures: near / far at the switch distance, then the crossfade strip; crop round the character
  const shots = [];
  const snap = async (lodD, label, n = 40) => {
    await page.evaluate(([lodD, n]) => { const t = window.__lod; for (let i = 0; i < n; i++) { t.setLodDistance(lodD); t.update(1 / 60); } }, [lodD, n]);
    await page.evaluate(([d]) => { const v = window.__tabard.view; v.controls.target.set(0, 0.9, 0); v.camera.position.set(Math.sin(0.6) * d, 1.6, Math.cos(0.6) * d); v.controls.update(); v.renderer.render(v.scene, v.camera); }, [r.far]);
    shots.push({ label, img: (await page.screenshot({ type: 'png', clip: { x: 960 - 70, y: 540 - 110, width: 140, height: 200 } })).toString('base64') });
  };
  await snap(r.far - 6, 'near @ ' + r.far + ' m');
  await snap(r.far + 2, 'mid-fade', 9);
  await snap(r.far + 2, 'far @ ' + r.far + ' m');
  // close-up of the far meshes (what a big screen at 25 m could show): camera at 4 m
  const close = async (lodD, label) => {
    await page.evaluate(([lodD]) => { const t = window.__lod; for (let i = 0; i < 40; i++) { t.setLodDistance(lodD); t.update(1 / 60); } const v = window.__tabard.view; v.controls.target.set(0, 1.0, 0); v.camera.position.set(Math.sin(0.6) * 3.2, 1.4, Math.cos(0.6) * 3.2); v.controls.update(); v.renderer.render(v.scene, v.camera); }, [lodD]);
    shots.push({ label, img: (await page.screenshot({ type: 'png', clip: { x: 960 - 260, y: 540 - 420, width: 520, height: 840 } })).toString('base64'), big: true });
  };
  await close(r.far - 6, 'near, close');
  await close(r.far + 2, 'far, close');
  const html = `<body style="margin:0;background:#111;color:#fff;font:13px sans-serif;display:flex;gap:4px;align-items:flex-start">${shots.map(s => `<div style="position:relative"><img src="data:image/png;base64,${s.img}" width=${s.big ? 260 : 140} height=${s.big ? 420 : 200}><span style="position:absolute;left:3px;bottom:3px;background:#000b;padding:0 4px">${s.label}</span></div>`).join('')}<span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${body} · ${set} · ${tier}: ${r.near.calls} → ${r.farC.calls} draws, ${r.near.tris} → ${r.farC.tris} tris</span></body>`;
  const sheet = await browser.newPage({ viewport: { width: 4 + shots.reduce((s, x) => s + (x.big ? 264 : 144), 0), height: 424 } });
  await sheet.setContent(html); await sheet.screenshot({ path: `${out}/lod_${set}_${body}.png` }); await sheet.close();
  await page.evaluate(() => { const t = window.__lod; t.group.parent.remove(t.group); t.dispose(); });
  rows.push(r);
  console.log(`${body} ${set}: new shaders in fades ${r.newPrograms}, draws ${r.near.calls} -> ${r.farC.calls}, tris ${r.near.tris} -> ${r.farC.tris}, build ${r.buildMs} ms, fade ${r.fade.length} frames, band ${r.inBand}/${r.backIn}/${r.near2}, change ${r.wasFar}->${r.atOnce}->${r.after}`);
}
const ok = rows.every(r => r.farC.calls < r.near.calls && r.newPrograms === 0 && r.inBand === 'far' && r.near2 === 'near' && r.atOnce === 'near' && r.after === 'far') && !errs.length;
writeFileSync(`${out}/lod-check.json`, JSON.stringify({ ok, tier, rows, errors: errs.slice(0, 10), sets }, null, 1));
console.log(ok ? 'lod OK' : 'lod FAIL', errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors');
await browser.close();
