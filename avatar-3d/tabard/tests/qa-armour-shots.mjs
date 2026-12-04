// Tabard armour pilot (2026-12-02): pictures of the new armour sets for the owner's look.
//   node avatar-3d/tabard/tests/qa-armour-shots.mjs [outDir] [sets] [port]      (dev server 8401)
// Per set: <set>_views.png (both bodies: front, 3/4, side, back, back 3/4 + a close-up of the head and of the boots),
// <set>_turntable.png (8 angles per body), <set>_before_after.png (old set of the same type | new, both bodies, front + back),
// <set>_motion.png (walk, run, attack frames, both bodies); plus page_sets_desktop.png / page_sets_phone.png.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/armour-pilot', setList = '', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const URL = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 600 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
async function open(body, set) {
  await page.goto(`${URL}?tab=dress&body=${body}&set=${set}`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(500);
}
async function pose(clip, f) {
  await page.evaluate(([clip, f]) => {
    const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
    a.play(clip, 0); a._upd(0.001); const dur = a.duration(); let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
  }, [clip, f]);
}
async function shot(cam, tgt, label) {
  await page.evaluate(([c, t]) => { const v = window.__tabard.view; v.controls.target.set(...t); v.camera.position.set(...c); v.controls.update(); }, [cam, tgt]);
  await page.waitForTimeout(220);
  return { label, b64: (await page.screenshot({ type: 'jpeg', quality: 84 })).toString('base64') };
}
const orbit = (deg, d = 3.0, y = 1.25, ty = 0.95) => { const r = deg * Math.PI / 180; return [[Math.sin(r) * d, y, Math.cos(r) * d], [0, ty, 0]]; };
async function sheet(tiles, cols, w, h, file, title) {
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:13px sans-serif">${title ? `<div style="padding:6px 8px;font:15px Georgia;color:#f3d38c">${title}</div>` : ''}<div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:4px;top:3px;background:#000b;padding:1px 6px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path: `${out}/${file}`, fullPage: true }); await p.close(); console.log('shot', file);
}
const data = await (async () => { await open('male', 'bare'); return page.evaluate(() => window.__tabard.data.items); })();
const sets = (setList ? setList.split(',') : Object.keys(data.sets).filter(id => data.sets[id].pilot || data.sets[id].before));
for (const set of sets) {
  const S = data.sets[set], name = S.name;
  // the old presets made complete (G17) carry their old pieces as `before`: worn piece by piece on a bare body
  const oldName = S.before ? S.name.replace(/ \([^)]*\)$/, '') + ' as it was' : data.sets[S.pilot].name;
  const views = [], turn = [], motion = [], ba = [];
  for (const body of ['male', 'female']) {
    const B = body === 'male' ? 'Man' : 'Woman';
    await open(body, set); await pose('idle', 0.1);
    for (const [deg, l] of [[0, 'front'], [40, '3/4'], [90, 'side'], [180, 'back'], [220, 'back 3/4']]) views.push(await shot(...orbit(deg), `${B} · ${l}`));
    views.push(await shot([0.35, 1.72, 0.85], [0, 1.58, 0], `${B} · head`));
    views.push(await shot([0.7, 0.55, 1.2], [0, 0.42, 0], `${B} · boots + gloves`));
    for (let k = 0; k < 8; k++) turn.push(await shot(...orbit(k * 45, 2.8), `${B} · ${k * 45}°`));
    for (const [clip, f] of [['walk', 0.3], ['run', 0.2], ['run', 0.7], ['attack', 0.45]]) {
      await pose(clip, f); motion.push(await shot(...orbit(30, 3.0), `${B} · ${clip} ${Math.round(f * 100)}%`));
      motion.push(await shot(...orbit(210, 3.0), `${B} · ${clip} back`));
    }
    for (const [s, l] of [[S.before ? null : S.pilot, `Before: ${oldName}`], [set, `After: ${name}`]]) {
      if (s === null) {
        await open(body, 'bare');
        await page.evaluate(async list => { const T = window.__tabard, a = T.actors[0]; for (const id of list) await a.equip(T.data.items.items[id].slot, id); }, S.before);
      } else await open(body, s);
      await pose('idle', 0.1);
      ba.push(await shot(...orbit(15), `${B} · ${l}`)); ba.push(await shot(...orbit(195), `${B} · back`));
    }
  }
  await sheet(views, 7, 250, 312, `${set}_views.png`, `${name} — both bodies`);
  await sheet(turn, 8, 200, 250, `${set}_turntable.png`, `${name} — turntable`);
  await sheet(motion, 8, 200, 250, `${set}_motion.png`, `${name} — walk, run, attack`);
  await sheet(ba, 4, 260, 325, `${set}_before_after.png`, `${name} — before (${S.before ? oldName : 'old ' + oldName}) and after`);
}
// the review page itself, desktop + phone
for (const [w, h, f] of [[1366, 860, 'page_sets_desktop.png'], [390, 844, 'page_sets_phone.png']]) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(`${URL}?tab=sets&pilot=${sets[0]}&mode=both&view=front`);
  await p.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${f}`, fullPage: w < 600 }); await p.close(); console.log('shot', f);
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
