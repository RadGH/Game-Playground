// Tabard: face close-ups (round G, G8: the mouth on the lips, beards above the lip) — one row per look, one tile per
// view (front, three-quarter, side), bare body, no helmet.
//   node avatar-3d/tabard/tests/qa-face-shots.mjs <out.png> '<json>'            (dev server 8401; takes the browser lock)
//   json: { rows: [{ body, label, look }], views: [yaw…], dist, ty, tz, lift, size,
//           swap: { male: <png/webp path>, female: … } }   a row may also carry equip: { head: <item id>, … },
//           expression: <js/face.js EXPRESSIONS id>, mouthOpen: 0–1 (P1c expressions; tests/qa-expression-shots.mjs)   swap = draw with another face picture (checks: stripes, lines)
// Default rows: every beard on the man in several skin tones + the woman in three.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/face-fix/after.png', json = '{}'] = process.argv.slice(2);
const O = JSON.parse(json);
const SKINS = { fair: '#f6d7bd', warm: '#e7b48f', olive: '#c98e66', brown: '#8d5a3c', deep: '#5e3b28' };
const man = (beard, skin, hair = 'short') => ({ body: 'male', label: `Man · ${beard} · ${skin}`, look: { skin: { color: SKINS[skin] }, hair: { id: hair, color: '#3b2618' }, facialHair: { id: beard }, brows: { id: 'straight' }, eyes: { id: 'round', color: '#5a3a22' } } });
const woman = skin => ({ body: 'female', label: `Woman · ${skin}`, look: { skin: { color: SKINS[skin] }, hair: { id: 'ponytail', color: '#5a3a22' }, facialHair: { id: 'none' }, brows: { id: 'soft' }, eyes: { id: 'almond', color: '#5a3a22' } } });
const rows = O.rows || [man('none', 'warm'), man('stubble', 'fair'), man('short_beard', 'warm'), man('full', 'olive'), man('goatee', 'brown'),
  man('mustache', 'fair'), man('mutton_chops', 'deep'), woman('fair'), woman('olive'), woman('deep')];
const views = O.views || [0, 0.7, Math.PI / 2], SZ = O.size || 300;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SZ, height: SZ } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
if (O.swap) await page.route(/models\/(male|female)\/face\.webp/, (r, req) => { const b = /models\/(male|female)\//.exec(req.url())[1]; if (!O.swap[b]) return r.continue(); r.fulfill({ body: readFileSync(O.swap[b]), contentType: O.swap[b].endsWith('.png') ? 'image/png' : 'image/webp' }); });
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = []; let body = null;
for (const row of rows) {
  if (row.body !== body) {
    body = row.body;
    await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=bare`);
    await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors?.[0], null, { timeout: 120000 }).catch(e => { console.log('page errors', errs); throw e; });
    await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  }
  await page.evaluate(async ([look, eq, ex]) => { const a = window.__tabard.actors[0]; a._undoFace?.(); a._undoFace = null; for (const s of ['head', 'back', 'mainhand', 'offhand']) await a.equip(s, eq[s] || null).catch(() => {}); if (look) await a.setLook(look); await a.layers.hair?.ready; a.layers.hair?.settle();
    if (ex) a._undoFace = a.layers.face.freeze(ex.expression || 'neutral', ex.mouthOpen || 0); }, [row.look || null, row.equip || {}, row.expression || row.mouthOpen ? { expression: row.expression, mouthOpen: row.mouthOpen } : null]);
  for (const yaw of views) {
    await page.evaluate(([yaw, O]) => {
      const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
      a.play('idle', 0); for (let i = 0; i < 20; i++) a._upd(1 / 30);
      const h = a.bones.Head.getWorldPosition(new (window.__tabard.view.camera.position.constructor)());
      const v = window.__tabard.view, dist = O.dist || 0.3; v.controls.minDistance = 0.05;
      const ty = h.y + (O.ty ?? 0.05), tz = h.z + (O.tz ?? 0.07); v.controls.target.set(h.x, ty, tz);
      v.camera.position.set(h.x + Math.sin(yaw) * dist, ty + (O.lift ?? 0.01), tz + Math.cos(yaw) * dist); v.controls.update();
    }, [yaw, O]);
    await page.waitForTimeout(200);
    tiles.push({ label: row.label || '', b64: (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') });
  }
}
const per = views.length;
await page.setViewportSize({ width: SZ * per, height: SZ });
await page.setContent(`<body style="margin:0;background:#111;font:13px system-ui;color:#eee;display:grid;grid-template-columns:repeat(${per},${SZ}px)">${tiles.map((t, i) =>
  `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" style="display:block">${i % per === 0 ? `<span style="position:absolute;left:6px;top:4px;background:#000a;padding:1px 5px">${t.label}</span>` : ''}</div>`).join('')}</body>`);
await page.screenshot({ path: out, fullPage: true });
console.log(out, errs.length ? errs : 'no errors');
await browser.close();
