// S5b (2026-12-11, owner: "the Stormvane set has mismatched head/shoulders (black) compared to the armor (blue)"):
// do a set's helmet and shoulder pieces LOOK the colour of its body armour, as drawn (the props and the body are lit and
// shaded differently, so the painted textures alone do not tell — tools/set_colour_check.py compares those)?
// Per armour set, the dressing room, front three-quarter, phone-size viewport:
//   R1 = the set with its head + shoulder props hidden, R2 = shown. Pixels that differ = the head / shoulder props (their
//   colour in R2); the body armour = R1 in a box round the chest (spine_02 → spine_03, projected), skin-coloured pixels
//   left out. Median colour of each in Lab; dE / dL between them. A set is flagged when dE > 22 or dL < -18 (darker).
//   node avatar-3d/tabard/tests/set-colour-shots.mjs [sets,…|all] [outDir] [port]
//   -> <outDir>/set-colour.json + a contact sheet <outDir>/set-colour.jpg (each set: the shot + its two colour chips)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [setsArg = 'all', out = 'test-results/tabard-s5/set-colour', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errs = []; page.on('pageerror', e => errs.push(e.message));
if (process.env.KNOBS) await page.addInitScript(k => Object.assign(window, JSON.parse(k)), process.env.KNOBS);
await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${process.env.BODY || 'male'}&set=bare&clip=idle`);
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,.tb-pause,button{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
await page.evaluate(() => { window.__tabard.__freeze = true; window.dispatchEvent(new Event('resize')); });
const sets = await page.evaluate(arg => {
  const D = window.__tabard.data.items, want = arg === 'all' ? null : arg.split(',');
  return Object.entries(D.sets).filter(([id, s]) => (!want || want.includes(id)) && ['head', 'shoulders', 'chest'].every(sl => s.items.some(i => D.items[i]?.slot === sl && (sl !== 'chest' || D.items[i].paint)))).map(([id, s]) => [id, s.name]);
}, setsArg);
const rows = [], shots = [];
for (const [id, name] of sets) {
  const box = await page.evaluate(async id => {
    const THREE = await import('three'), Tb = window.__tabard, a = Tb.actors[0], v = Tb.view;
    await a.wearSet(id); a.sheathe(false);
    a._mixer.stopAllAction(); a.play('idle', 0); a._mixer.setTime(0); for (let i = 0; i < 20; i++) a.update(1 / 60);
    a.group.rotation.y = 0; a.group.updateMatrixWorld(true);
    const t = a.bones.spine_03.getWorldPosition(new THREE.Vector3());
    v.camera.fov = 30; v.camera.updateProjectionMatrix(); v.controls.target.set(0, t.y - 0.05, 0); v.camera.position.set(0.9, t.y + 0.25, 2.6); v.controls.update();
    v.renderer?.render?.(v.scene, v.camera);
    const p2 = a.bones.spine_02.getWorldPosition(new THREE.Vector3()).project(v.camera), p3 = t.clone().project(v.camera);
    const W = innerWidth, H = innerHeight, sx = x => (x + 1) / 2 * W, sy = y => (1 - y) / 2 * H;
    const cx = (sx(p2.x) + sx(p3.x)) / 2, y0 = sy(p3.y), y1 = sy(p2.y);
    return { x0: Math.round(cx - 0.11 * W), x1: Math.round(cx + 0.11 * W), y0: Math.round(Math.min(y0, y1) - 10), y1: Math.round(Math.max(y0, y1) + 20) };
  }, id);
  const show = on => page.evaluate(on => {   // the holders of the worn head + shoulder items' props
    const Tb = window.__tabard, a = Tb.actors[0], I = Tb.data.items.items, pids = new Set(['head', 'shoulders'].flatMap(sl => [].concat(I[a.worn[sl]]?.attach || [])));
    a.group.traverse(o => { if (o.name?.includes('@') && o.parent?.isBone && pids.has(o.name.split('@')[0])) o.visible = on; });
  }, on);
  await show(false); await page.waitForTimeout(120); const r1 = await page.screenshot({ type: 'png' });
  await show(true); await page.waitForTimeout(120); const r2 = await page.screenshot({ type: 'png' });
  const m = await page.evaluate(async ([a64, b64, box]) => {
    const load = s => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = 'data:image/png;base64,' + s; });
    const [A, B] = await Promise.all([load(a64), load(b64)]), c = document.createElement('canvas'); c.width = A.width; c.height = A.height;
    const g = c.getContext('2d'); g.drawImage(A, 0, 0); const a = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(B, 0, 0); const b = g.getImageData(0, 0, c.width, c.height).data;
    const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, f = t => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
    const lab = (r, gg, bb) => { const R = lin(r), G = lin(gg), Bb = lin(bb); const X = (0.4124 * R + 0.3576 * G + 0.1805 * Bb) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * Bb, Z = (0.0193 * R + 0.1192 * G + 0.9505 * Bb) / 1.08883; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
    const skin = (r, gg, bb) => r > 150 && r > gg + 25 && gg > bb && r - bb > 50;   // the painted skin tones
    const med = l => { if (!l.length) return null; const o = [0, 1, 2].map(k => { const s = l.map(x => x[k]).sort((x, y) => x - y); return s[s.length >> 1]; }); return o; };
    const prop = [], body = [];
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      if (d > 30) prop.push(lab(b[i], b[i + 1], b[i + 2]));
    }
    for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
      const i = (y * c.width + x) * 4; if (skin(a[i], a[i + 1], a[i + 2])) continue;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) continue;   // a prop over the chest
      body.push(lab(a[i], a[i + 1], a[i + 2]));
    }
    const P = med(prop), Bd = med(body);
    return { prop: P, body: Bd, nProp: prop.length, nBody: body.length };
  }, [r1.toString('base64'), r2.toString('base64'), box]);
  if (!m.prop || !m.body) continue;
  const dE = Math.hypot(m.prop[0] - m.body[0], m.prop[1] - m.body[1], m.prop[2] - m.body[2]), dL = m.prop[0] - m.body[0];
  const row = { set: id, name, propLab: m.prop.map(v => +v.toFixed(1)), bodyLab: m.body.map(v => +v.toFixed(1)), dE: +dE.toFixed(1), dL: +dL.toFixed(1), flag: dE > 22 || dL < -18 };
  rows.push(row); shots.push([id, name, r2.toString('base64'), row]);
  console.log(id.padEnd(24), 'dE', row.dE, 'dL', row.dL, row.flag ? 'FLAG' : '');
}
rows.sort((a, b) => b.dE - a.dE);
writeFileSync(join(out, 'set-colour.json'), JSON.stringify({ _doc: 'tests/set-colour-shots.mjs (S5b): head + shoulder props vs the chest armour as drawn (median Lab); flag = dE > 22 or dL < -18', rows }, null, 1));
// contact sheet of the flagged sets (all of them when asked for by name)
const show = shots.filter(s => setsArg !== 'all' || s[3].flag);
if (show.length) {
  const lab2css = l => `lab(${l[0]}% ${l[1]} ${l[2]})`;
  const html = `<body style="margin:0;background:#15161a;color:#eee;font:14px sans-serif;display:flex;flex-wrap:wrap;gap:4px;width:${Math.min(show.length, 6) * 264}px">${show.map(([id, name, img, r]) => `<div style="position:relative;width:260px;height:563px;overflow:hidden"><img src="data:image/png;base64,${img}" width=260><div style="position:absolute;left:4px;top:4px;background:#000c;padding:2px 6px">${name}<br>dE ${r.dE} · dL ${r.dL}</div><div style="position:absolute;right:4px;top:4px;display:flex;gap:2px"><span style="width:22px;height:22px;background:${lab2css(r.propLab)}" title=props></span><span style="width:22px;height:22px;background:${lab2css(r.bodyLab)}" title=body></span></div></div>`).join('')}</body>`;
  const sp = await browser.newPage({ viewport: { width: Math.min(show.length, 6) * 264, height: 600 } });
  await sp.setContent(html); await sp.screenshot({ path: join(out, 'set-colour.jpg'), type: 'jpeg', quality: 80, fullPage: true }); await sp.close();
}
console.log(rows.length, 'sets;', rows.filter(r => r.flag).length, 'flagged ->', out, errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
