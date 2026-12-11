// S5 (2026-12-11) before / after sheets: a character in a given outfit at a given moment of a clip, from the back
// three-quarter and the side, phone size (390×844) and desktop size (1366×860), BEFORE (window.__tabardS5Off = 1: back gear
// seated as before S5) and AFTER. One sheet per case.
//   node avatar-3d/tabard/tests/s5-shots.mjs <cases.json> <outDir> [port]
//   cases.json: [{ name, body, combo: { back, gear, head, shoulders, set }, clip, frames, views?: ['back','side','front'] }]
//     combo.set = an armour set id (data/items.json sets) worn first; combo.gear = 'wpn_quiver_*' (off hand, on the back) or
//     'sheathe:<item>' (main hand, sheathed); frames = 1/60 s steps into the clip (the moment shown)
//   env: MODES=before,after (default both); SIZES=phone,desktop; KNOBS=<json of window switches> (experiments)
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [casesPath, out, port = '8401'] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(casesPath, 'utf8'));
const MODES = (process.env.MODES || 'before,after').split(',');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errs = [], shots = {};
const VIEWS = {
  back: { pos: [1.25, 1.75, -2.0], tgt: [0, 1.25, 0], fov: 34 },
  side: { pos: [2.5, 1.45, -0.25], tgt: [0, 1.2, 0], fov: 34 },
  front: { pos: [0.9, 1.6, 2.3], tgt: [0, 1.25, 0], fov: 34 },
};
const SIZES = (process.env.SIZES || 'phone,desktop').split(',');
for (const mode of MODES) for (const [size, vp] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1366, height: 860 }]].filter(([s]) => SIZES.includes(s))) {
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message));
  if (mode === 'before') await page.addInitScript(() => { window.__tabardS5Off = 1; });
  if (process.env.KNOBS) await page.addInitScript(k => Object.assign(window, JSON.parse(k)), process.env.KNOBS);   // experiments: page switches
  let body0 = null;
  for (const [k, c] of cases.entries()) {
    if (c.body !== body0) {
      await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=${c.body}&set=bare&clip=idle`);
      await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
      await page.addStyleTag({ content: '.tb-side,header,nav,#loading,.tb-tabs,.tb-pause,button{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
      await page.evaluate(() => { window.__tabard.__freeze = true; window.dispatchEvent(new Event('resize')); });
      body0 = c.body;
    }
    await page.evaluate(async ([c]) => {
      const Tb = window.__tabard, a = Tb.actors[0], combo = c.combo || {};
      a.sheathe(false);
            await a.wearSet(combo.set || 'bare');
      const gear = combo.gear || '', sh = gear.startsWith('sheathe:') ? gear.slice(8) : null;
      await a.equip('offhand', !sh && gear ? gear : null); await a.equip('mainhand', sh);
      for (const s of ['head', 'shoulders', 'back']) if (s in combo) await a.equip(s, combo[s] || null);
      await a.setLook({ ...(a.look || {}), hair: { id: c.hair || 'none', color: '#5a3a22' } });
      await a.layers.hair.ready; if (sh) a.sheathe(true);
      a.group.rotation.y = 0; a.group.position.set(0, 0, 0);
      a._mixer.stopAllAction(); a.play(c.clip || 'idle', 0); a._mixer.setTime(0); a.layers.hair.settle(); for (const cl of a.debugCloths()) cl.reset();
      for (let i = 0; i < (c.frames || 40); i++) a.update(1 / 60);
    }, [c]);
    for (const v of c.views || ['back', 'side']) {
      const V = VIEWS[v];
      // the view in the body's own frame (it turns and moves in a clip): aimed at the upper back, from behind / the side
      await page.evaluate(async ([V]) => {
        const THREE = await import('three'), w = window.__tabard.view, a = window.__tabard.actors[0];
        a.group.updateMatrixWorld(true);
        const t = a.bones.spine_02.getWorldPosition(new THREE.Vector3()), q = a.bones.pelvis.getWorldQuaternion(new THREE.Quaternion());
        const f = new THREE.Vector3(0, 0, 1).applyQuaternion(a.group.getWorldQuaternion(new THREE.Quaternion())); void q;
        f.y = 0; f.normalize(); const left = new THREE.Vector3(f.z, 0, -f.x);
        const pos = t.clone().addScaledVector(f, V.pos[2]).addScaledVector(left, V.pos[0]).add(new THREE.Vector3(0, V.pos[1] - V.tgt[1], 0));
        w.camera.fov = V.fov; w.camera.updateProjectionMatrix(); w.controls.target.copy(t); w.camera.position.copy(pos); w.controls.update();
      }, [V]);
      await page.waitForTimeout(150);
      shots[`${k}|${mode}|${size}|${v}`] = (await page.screenshot({ type: 'jpeg', quality: 82 })).toString('base64');
    }
    console.log(mode, size, k, c.name);
  }
  await page.close();
}
const index = [];
for (const [k, c] of cases.entries()) {
  const cells = [];
  for (const size of ['phone', 'desktop']) for (const v of c.views || ['back', 'side']) for (const mode of MODES) {
    const img = shots[`${k}|${mode}|${size}|${v}`]; if (img) cells.push({ t: `${mode} · ${v} · ${size}`, img, w: size === 'phone' ? 390 : 683, h: size === 'phone' ? 844 : 430 });
  }
  const phone = cells.filter(x => x.w === 390), desk = cells.filter(x => x.w !== 390);
  const cell = x => `<div style="position:relative"><img src="data:image/jpeg;base64,${x.img}" width=${x.w} height=${x.h}><span style="position:absolute;left:6px;top:6px;background:#000c;padding:2px 8px">${x.t}</span></div>`;
  const html = `<body style="margin:0;background:#15161a;color:#eee;font:15px sans-serif"><div style="padding:8px 10px">${k + 1}. ${c.name} · ${c.body} · ${c.clip || 'idle'}</div>
    <div style="display:flex;gap:4px">${phone.map(cell).join('')}</div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;width:${Math.max(phone.length * 394, 1374)}px">${desk.map(cell).join('')}</div></body>`;
  const sp = await browser.newPage({ viewport: { width: Math.max(phone.length * 394, 1374), height: 900 } });
  await sp.setContent(html);
  const file = `${String(k + 1).padStart(2, '0')}_${c.name}.jpg`;
  await sp.screenshot({ path: join(out, file), type: 'jpeg', quality: 80, fullPage: true }); await sp.close();
  index.push({ k: k + 1, file, ...c });
}
writeFileSync(join(out, 'index.json'), JSON.stringify(index, null, 1));
console.log('sheets ->', out, errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no page errors');
await browser.close();
