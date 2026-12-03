// Tabard fal rebuild (2026-12-03): every held item in the hand, both bodies — idle from the front-right and the attack /
// cast moment, so grips, sizes and which way blades and shields face can be judged next to the body.
//   node avatar-3d/tabard/tests/qa-held-shots.mjs [outDir] [ids] [port]   -> <outDir>/held_in_hand_<n>.png (dev server 8401)
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
const [out = 'avatar-3d/tabard/shots/fal-rebuild', idList = '', port = '8401'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const props = JSON.parse(readFileSync(new URL('../data/props.json', import.meta.url), 'utf8')).props;
const ids = idList ? idList.split(',') : Object.keys(props).filter(k => k.startsWith('held_')).map(k => k.slice(5));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 300, height: 380 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
const tiles = [];
for (const body of ['male', 'female']) {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=ranger`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  for (const id of ids) {
    const slot = props['held_' + id].place.grip === 'forearm_l' ? 'offhand' : 'mainhand';   // tabard.js GRIP_SLOT
    await page.evaluate(async ([slot, id]) => {
      const a = window.__tabard.actors[0];
      await a.equip('mainhand', null); await a.equip('offhand', null);
      const I = window.__tabard.data.items.items;   // an item that names this fal id (bow_horn, mace_thornhead…) or the automatic one
      const tid = Object.keys(I).find(k => I[k].fal === id && !I[k].auto) || 'fal:' + id;
      await a.equip(I[tid].slot, tid);
    }, [slot, id]);
    // cam: [side, height, distance] in the body's OWN frame at that moment (its facing is measured from the shoulders):
    // the attack clip turns the body, and a fixed camera showed the character's back (chunky pass 2026-12-03)
    for (const [clip, f, cam, l] of [['idle', 0.1, [1.3, 1.5, 3.8], 'idle'], ['attack', 0.4, [1.0, 1.35, 4.0], 'attack']]) {
      await page.evaluate(([clip, f, cam]) => {
        const a = window.__tabard.actors[0]; if (!a._upd) { a._upd = a.update.bind(a); a.update = () => {}; }
        a.play(clip, 0); a._upd(0.001); const dur = a.duration(); let t = 0; while (t < f * dur) { a._upd(1 / 60); t += 1 / 60; }
        const v = window.__tabard.view, B = {}; a.group.traverse(o => { if (o.isBone) B[o.name] = o; });
        const P = n => { const e = B[n].matrixWorld.elements; return [e[12], e[13], e[14]]; };
        const l = P('upperarm_l'), r = P('upperarm_r'), c = P('spine_03');
        let fx = -(l[2] - r[2]), fz = l[0] - r[0]; const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;   // (left - right) × up = forward
        const sx = -fz, sz = fx;                                                                          // the body's right
        v.controls.target.set(c[0], 1.12, c[2]);
        v.camera.position.set(c[0] + fx * cam[2] + sx * cam[0], cam[1], c[2] + fz * cam[2] + sz * cam[0]); v.controls.update();
      }, [clip, f, cam]);
      await page.waitForTimeout(250);
      tiles.push({ label: `${props['held_' + id].name} · ${body === 'male' ? 'man' : 'woman'} · ${l}`, b64: (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64') });
    }
  }
}
// one sheet per 24 tiles (12 items × idle + attack for one body), 8 columns
const cols = 8, w = 200, h = 253, per = 48;
for (let s = 0; s * per < tiles.length; s++) {
  const part = tiles.slice(s * per, (s + 1) * per);
  const p = await browser.newPage({ viewport: { width: cols * (w + 2), height: 100 } });
  await p.setContent(`<body style="margin:0;background:#111;color:#fff;font:11px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:2px">${part.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=${w} height=${h}><span style="position:absolute;left:3px;top:3px;right:3px;background:#000b;padding:1px 4px">${t.label}</span></div>`).join('')}</div></body>`);
  await p.screenshot({ path: `${out}/held_in_hand_${s + 1}.png`, fullPage: true }); await p.close(); console.log('shot', `held_in_hand_${s + 1}.png`);
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
